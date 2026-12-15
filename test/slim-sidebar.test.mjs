import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPage } from './helpers.mjs';

test('sidebar has a slim-mode toggle that persists per browser', () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  const btn = d.querySelector('#rf-sidebar button.rf-slim-toggle');
  assert.ok(btn, 'no slim toggle in the sidebar');
  assert.equal(btn.getAttribute('aria-pressed'), 'false');
  assert.equal(btn.getAttribute('aria-label'), 'Sbalit menu');
  assert.ok(btn.compareDocumentPosition(d.querySelector('#rf-sidebar .rf-user')) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING, 'toggle should sit above the user block');

  btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.ok(d.documentElement.classList.contains('rf-slim'));
  assert.equal(btn.getAttribute('aria-pressed'), 'true');
  assert.equal(btn.getAttribute('aria-label'), 'Rozbalit menu');
  assert.equal(dom.window.localStorage.getItem('rf.slim'), '1');

  btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.ok(!d.documentElement.classList.contains('rf-slim'));
  assert.equal(dom.window.localStorage.getItem('rf.slim'), '0');
});

test('stored slim preference is applied before the page is built', () => {
  const d = loadPage('issues_index', { storage: { 'rf.slim': '1' } }).window.document;
  assert.ok(d.documentElement.classList.contains('rf-slim'));
  assert.equal(d.querySelector('button.rf-slim-toggle').getAttribute('aria-pressed'), 'true');
});

test('slim CSS: desktop only, labels visually hidden (not display:none), expands on hover/focus', () => {
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  const i = css.indexOf('@media (min-width: 901px)');
  assert.ok(i >= 0, 'slim rules must be gated to desktop widths');
  const block = css.slice(i, css.indexOf('\n}\n', i));
  assert.match(block, /html\.rf-nav\.rf-slim \{[^}]*--rf-sidebar-w: var\(--rf-sidebar-slim\)/);
  assert.match(block, /:not\(:hover\):not\(:focus-within\)/, 'no hover/focus expansion');
  assert.match(block, /\.rf-nav-label[^{]*\{[^}]*clip-path: inset\(50%\)/, 'labels must stay in the a11y tree');
  assert.ok(!/rf-nav-label[^{]*\{[^}]*display: none/.test(block), 'labels hidden with display:none');
});

test('collapsing does not leave the sidebar hover/focus-expanded until the pointer leaves', () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  const sb = d.querySelector('#rf-sidebar');
  const btn = sb.querySelector('button.rf-slim-toggle');
  btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.ok(sb.classList.contains('rf-slim-hold'), 'expansion not suppressed right after collapsing');
  sb.dispatchEvent(new dom.window.MouseEvent('mouseleave'));
  assert.ok(!sb.classList.contains('rf-slim-hold'), 'hold not released when the pointer leaves');

  btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.ok(sb.classList.contains('rf-slim-hold'));
  sb.querySelector('a.rf-nav-item').dispatchEvent(new dom.window.FocusEvent('focusin', { bubbles: true }));
  assert.ok(!sb.classList.contains('rf-slim-hold'), 'hold not released when keyboard focus moves on');

  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(css, /#rf-sidebar:not\(\.rf-slim-hold\):hover/, 'hover expansion ignores the hold');
});

test('mouse click on the toggle drops focus so :focus-within cannot re-expand after mouseleave', () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  const btn = d.querySelector('#rf-sidebar button.rf-slim-toggle');
  btn.focus();
  btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, detail: 1 }));
  assert.ok(d.documentElement.classList.contains('rf-slim'));
  assert.notEqual(d.activeElement, btn, 'toggle kept focus after a mouse click');

  btn.focus();
  btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, detail: 0 }));
  btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, detail: 0 }));
  assert.equal(d.activeElement, btn, 'keyboard activation must keep focus on the toggle');
});

test('leaving the slim sidebar drops mouse focus inside it but keeps keyboard focus', () => {
  const dom = loadPage('issues_index', { storage: { 'rf.slim': '1' } });
  const d = dom.window.document;
  const sb = d.querySelector('#rf-sidebar');
  const link = sb.querySelector('a.rf-nav-item');
  link.focus();
  link.matches = (sel) => sel === ':focus-visible' ? false : dom.window.Element.prototype.matches.call(link, sel);
  sb.dispatchEvent(new dom.window.MouseEvent('mouseleave'));
  assert.notEqual(d.activeElement, link, 'mouse focus kept the slim sidebar expanded');

  link.focus();
  link.matches = (sel) => sel === ':focus-visible' ? true : dom.window.Element.prototype.matches.call(link, sel);
  sb.dispatchEvent(new dom.window.MouseEvent('mouseleave'));
  assert.equal(d.activeElement, link, 'keyboard focus must stay');
});

test('small laptop widths start slim when the user has no stored choice', () => {
  const laptop = (q) => /min-width: 901px\) and \(max-width: 1200px/.test(q);
  let d = loadPage('issues_index', { media: laptop }).window.document;
  assert.ok(d.documentElement.classList.contains('rf-slim'), 'no automatic slim mode at 901-1200px');
  assert.equal(d.querySelector('button.rf-slim-toggle').getAttribute('aria-pressed'), 'true');

  d = loadPage('issues_index', { media: laptop, storage: { 'rf.slim': '0' } }).window.document;
  assert.ok(!d.documentElement.classList.contains('rf-slim'), 'an explicit wide choice must win');

  d = loadPage('issues_index', { media: () => false }).window.document;
  assert.ok(!d.documentElement.classList.contains('rf-slim'), 'wide screens stay full width');
});
