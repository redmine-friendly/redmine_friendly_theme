import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { loadPage } from './helpers.mjs';

const THEME = readFileSync(new URL('../javascripts/theme.js', import.meta.url), 'utf8');

function loadHtml(body, bodyClass = 'controller-timelog action-index') {
  const dom = new JSDOM(`<!doctype html><html><body class="${bodyClass}"><div id="main"><div id="content">${body}</div></div></body></html>`,
    { url: 'http://localhost/', runScripts: 'outside-only' });
  dom.window.eval(THEME);
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  return dom;
}

const FORM = '<form id="query_form"><div id="query_form_with_buttons"><div id="query_form_content"><div id="filters-table"></div></div><p class="buttons"></p></div></form>';

test('query form starts collapsed behind a toggle button in the contextual bar', () => {
  const d = loadPage('issues_index').window.document;
  const form = d.querySelector('#query_form');
  const btn = d.querySelector('#content > .contextual button.rf-qt-btn');
  assert.ok(btn, 'toggle button in the contextual bar');
  assert.equal(btn.parentNode.firstElementChild, btn, 'toggle is the first action');
  assert.ok(form.classList.contains('rf-qt'));
  assert.ok(!form.classList.contains('rf-qt-open'));
  assert.equal(btn.getAttribute('aria-expanded'), 'false');
  assert.equal(btn.getAttribute('aria-controls'), 'query_form_with_buttons');
  assert.match(btn.textContent, /Filtry a mo\u017enosti/);
});

test('toggle button badge counts checked filters', () => {
  const d = loadPage('issues_index').window.document;
  const n = d.querySelector('.rf-qt-btn .rf-qt-n');
  assert.equal(n.textContent, '2');
  assert.ok(!n.hidden);
});

test('clicking the toggle opens and closes the form', () => {
  const d = loadPage('issues_index').window.document;
  const form = d.querySelector('#query_form');
  const btn = d.querySelector('.rf-qt-btn');
  btn.click();
  assert.ok(form.classList.contains('rf-qt-open'));
  assert.equal(btn.getAttribute('aria-expanded'), 'true');
  btn.click();
  assert.ok(!form.classList.contains('rf-qt-open'));
  assert.equal(btn.getAttribute('aria-expanded'), 'false');
});

test('opening the panel expands a filters fieldset core collapsed for a saved query', () => {
  const dom = loadHtml(`<div class="contextual"></div>${FORM.replace('<div id="filters-table"></div>',
    '<fieldset id="filters" class="collapsible collapsed"><legend>Filtry</legend><div><div id="filters-table"></div></div></fieldset>')}`);
  const d = dom.window.document;
  let toggled = 0;
  d.querySelector('#filters > legend').addEventListener('click', e => { toggled++; e.currentTarget.parentNode.classList.toggle('collapsed'); });
  const btn = d.querySelector('.rf-qt-btn');
  btn.click();
  assert.equal(toggled, 1);
  btn.click();
  btn.click();
  assert.equal(toggled, 1, 'already expanded filters are not toggled again');
});

test('badge follows filter rows added later by core and unchecked by the user', async () => {
  const dom = loadHtml(`<div class="contextual"></div>${FORM}`);
  const d = dom.window.document;
  const n = d.querySelector('.rf-qt-n');
  assert.ok(n.hidden, 'no active filter, no badge');
  d.querySelector('#filters-table').insertAdjacentHTML('beforeend',
    '<div class="filter"><div class="field"><input type="checkbox" name="f[]" value="status_id" checked></div></div>');
  await new Promise(r => setTimeout(r, 0));
  assert.equal(n.textContent, '1');
  assert.ok(!n.hidden);
  const cb = d.querySelector('#filters-table input');
  cb.checked = false;
  cb.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.ok(n.hidden);
});

test('query validation errors keep the form open', () => {
  const d = loadHtml(`<div class="contextual"></div>${FORM.replace('</form>', '<div id="errorExplanation"><ul><li>x</li></ul></div></form>')}`).window.document;
  assert.ok(d.querySelector('#query_form').classList.contains('rf-qt-open'));
  assert.equal(d.querySelector('.rf-qt-btn').getAttribute('aria-expanded'), 'true');
});

test('without a contextual bar the toggle goes right before the form', () => {
  const d = loadHtml(`<h2>Kalendar</h2>${FORM}`, 'controller-calendars action-show').window.document;
  const btn = d.querySelector('.rf-qt-btn');
  assert.ok(btn);
  assert.equal(btn.parentNode.nextElementSibling.id, 'query_form');
});

test('a query form without the core button wrapper is left alone', () => {
  const d = loadPage('projects').window.document;
  assert.equal(d.querySelector('.rf-qt-btn'), null);
  assert.ok(!d.querySelector('#query_form').classList.contains('rf-qt'));
});
