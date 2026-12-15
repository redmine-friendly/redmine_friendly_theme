import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { loadPage } from './helpers.mjs';

const THEME = readFileSync(new URL('../javascripts/theme.js', import.meta.url), 'utf8');
const FIXTURE = readFileSync(new URL('./fixtures/issues_gantt.html', import.meta.url), 'utf8');
const URL_ = 'http://localhost/projects/it/issues/gantt';

function loadVariant(edit) {
  const dom = new JSDOM(edit(FIXTURE), { url: URL_, runScripts: 'outside-only' });
  dom.window.eval(THEME);
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  return dom;
}
const page = () => loadPage('issues_gantt', { url: URL_ }).window.document;

test('gantt module runs and flags the root', () => {
  const dom = loadPage('issues_gantt', { url: URL_ });
  assert.equal(dom.window.RF.modules.find((x) => x.name === 'gantt').status, 'ok');
  assert.ok(dom.window.document.documentElement.classList.contains('rf-gantt'));
});

test('header shows the displayed range from the core month/year/months fields', () => {
  const head = page().querySelector('#content .rf-cal-head');
  assert.ok(head);
  assert.equal(head.querySelector('.rf-cal-title').textContent, 'Září 2026 – Únor 2027');
});

test('range title wraps into the next year correctly', () => {
  const d = loadVariant((h) => h.replace('value="6" min="1"', 'value="18" min="1"')).window.document;
  assert.equal(d.querySelector('.rf-cal-title').textContent, 'Září 2026 – Únor 2028');
});

test('prev/next month reuse core links with accessible names and accesskeys', () => {
  const [prev, next] = page().querySelectorAll('.rf-cal-head .rf-cal-navs:not(.rf-gantt-zoom) a.rf-cal-nav');
  assert.equal(prev.getAttribute('href'), '/projects/it/issues/gantt?month=8&months=6&year=2026&zoom=2');
  assert.equal(next.getAttribute('href'), '/projects/it/issues/gantt?month=10&months=6&year=2026&zoom=2');
  assert.equal(prev.getAttribute('aria-label'), 'Srpen');
  assert.equal(next.getAttribute('aria-label'), 'Říjen');
  assert.equal(prev.getAttribute('accesskey'), 'p');
});

test('zoom out/in buttons clone the core zoom links', () => {
  const [out, zin] = page().querySelectorAll('.rf-gantt-zoom .rf-cal-nav');
  assert.equal(out.getAttribute('href'), '/projects/it/issues/gantt?month=9&months=6&year=2026&zoom=1');
  assert.equal(out.getAttribute('aria-label'), 'Oddálit');
  assert.equal(zin.getAttribute('href'), '/projects/it/issues/gantt?month=9&months=6&year=2026&zoom=3');
  assert.equal(zin.getAttribute('aria-label'), 'Přiblížit');
  assert.ok(out.querySelector('svg') && zin.querySelector('svg'));
});

test('a disabled core zoom (span, max zoom) becomes a disabled button', () => {
  const d = loadVariant((h) => h.replace(/<a class="icon icon-zoom-in" href="[^"]*">([\s\S]*?)<\/a>/, '<span class="icon icon-zoom-in">$1</span>')).window.document;
  const zin = d.querySelectorAll('.rf-gantt-zoom .rf-cal-nav')[1];
  assert.equal(zin.tagName, 'SPAN');
  assert.ok(zin.classList.contains('rf-disabled'));
  assert.equal(zin.getAttribute('aria-disabled'), 'true');
});

test('no Today link while today is inside the chart, one when it is not', () => {
  assert.equal(page().querySelector('.rf-cal-today'), null);
  const d = loadVariant((h) => h.replace(/<div style="[^"]*" id="today_line">&nbsp;<\/div>/, '')).window.document;
  const a = d.querySelector('.rf-cal-head a.rf-cal-today');
  assert.ok(a);
  const u = new URL(a.getAttribute('href'), 'http://localhost');
  const now = new Date();
  assert.equal(u.searchParams.get('month'), String(now.getMonth() + 1));
  assert.equal(u.searchParams.get('year'), String(now.getFullYear()));
  assert.equal(u.searchParams.get('months'), '6', 'keeps the range length');
  assert.equal(u.searchParams.get('zoom'), '2', 'keeps the zoom');
});

test('filter toggle moves into the gantt header', () => {
  const d = page();
  assert.ok(d.querySelector('button.rf-qt-btn').closest('.rf-cal-head'));
  assert.equal(d.querySelector('.rf-qt-bar'), null);
});

test('gantt bars and subjects keep their core inline geometry', () => {
  const before = new JSDOM(FIXTURE).window.document;
  const after = page();
  const geo = (d) => [...d.querySelectorAll('#gantt_area .task, .gantt_subjects .issue-subject, #today_line')].map((e) => e.getAttribute('style')).join('|');
  assert.equal(geo(after), geo(before));
});

test('gantt module skips other pages; calendar keeps a single-month title', () => {
  const dom = loadPage('issues_index');
  assert.equal(dom.window.RF.modules.find((x) => x.name === 'gantt').status, 'skipped');
  const cal = loadPage('issues_calendar', { url: 'http://localhost/issues/calendar' });
  assert.equal(cal.window.RF.modules.find((x) => x.name === 'gantt').status, 'skipped');
  assert.equal(cal.window.document.querySelector('.rf-cal-title').textContent, 'Září 2026');
});
