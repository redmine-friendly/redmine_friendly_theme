import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPage } from './helpers.mjs';

const app = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
const resp = readFileSync(new URL('../stylesheets/responsive.css', import.meta.url), 'utf8');

test('project pages: cached global menu does not duplicate primary sidebar items', () => {
  const menu = JSON.stringify({ '/issues': 'Ukoly', '/issues/gantt': 'Gantt', '/issues/calendar': 'Kalendar', '/activity': 'Aktivita' });
  const d = loadPage('issue_show', { storage: { 'rf.globalMenu.cs': menu } }).window.document;
  const more = [...d.querySelectorAll('#rf-sidebar .rf-nav-more a')].map((a) => a.getAttribute('href'));
  for (const href of ['/issues', '/issues/gantt', '/issues/calendar']) {
    assert.ok(!more.includes(href), `${href} duplicated in the secondary sidebar list`);
  }
  assert.ok(more.includes('/activity'), 'a genuinely extra global item must stay');
});

test('issue edit form: core fieldset.tabular loses its 180px gutter like the new-issue box', () => {
  assert.match(app, /#issue-form fieldset\.tabular p[^{]*\{[^}]*padding-left: 0/);
  assert.match(app, /#issue-form > \.box \{[^}]*border-radius: var\(--rf-radius\)/, 'edit box lost the card look');
  const d = loadPage('issue_edit').window.document;
  assert.ok(d.querySelector('fieldset.tabular .rf-form-grid'), 'grid not built inside the edit fieldset');
});

test('mobile issue-list cards: left aligned and no leftover cell borders', () => {
  assert.match(resp, /body\.controller-issues\.action-index table\.issues tbody tr\.issue \{[^}]*text-align: left/);
  assert.match(resp, /html\.rf body\.controller-issues\.action-index #content table\.issues td \{[^}]*border: 0/);
  for (const col of ['id', 'priority', 'checkbox', 'buttons']) {
    assert.match(resp, new RegExp(`#content table\\.issues td\\.${col}[,\\s][^{]*\\{ display: none; \\}`), `${col} column reappears on mobile cards`);
  }
});

test('width toggle only with the theme layout, and not on mobile', () => {
  const d = loadPage('login').window.document;
  assert.equal(d.querySelector('.rf-width-toggle'), null, 'width toggle on the login page');
  assert.match(resp, /@media all and \(max-width: 900px\) \{[\s\S]*?\.rf-width-toggle \{ display: none; \}/);
});

test('new-issue button does not wrap in the mobile header', () => {
  assert.match(app, /a\.rf-btn-new \{[^}]*white-space: nowrap/);
});
