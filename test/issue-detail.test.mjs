import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPage } from './helpers.mjs';

test('detail: assignee attribute gets avatar', () => {
  const d = loadPage('issue_show').window.document;
  assert.ok(d.querySelector('.issue.details .attribute.assigned-to .value .rf-av'));
});

test('detail: attributes block marked for grid styling', () => {
  const d = loadPage('issue_show').window.document;
  assert.ok(d.querySelector('.issue.details .attributes.rf-meta'));
});

test('detail module skips silently on non-detail pages', () => {
  const w = loadPage('issues_index').window;
  const m = w.RF.modules.find(m => m.name === 'issueDetail');
  assert.equal(m.status, 'skipped');
});

test('detail: subtasks and related issues get status pills and row navigation', () => {
  const d = loadPage('issue_show').window.document;
  for (const id of ['issue_tree', 'relations']) {
    const table = d.querySelector(`#${id} table.issues`);
    assert.equal(table.dataset.rfNav, '1', `${id} rows not wired`);
    for (const st of table.querySelectorAll('tr.issue td.status')) {
      assert.equal(st.getAttribute('data-rf-st'), st.textContent.trim(), `${id} status pill missing`);
    }
  }
});

test('mobile: subtasks and related issues render as cards, gated by html.rf', () => {
  const css = readFileSync(new URL('../stylesheets/responsive.css', import.meta.url), 'utf8');
  const mobile = css.split('@media all and (max-width: 900px)').slice(1).join('\n');
  for (const id of ['issue_tree', 'relations']) {
    assert.match(mobile, new RegExp(`html\\.rf #${id} table\\.issues tr\\.issue(,[^{]*)? \\{[^}]*display: block`), `${id} rows are not cards`);
    assert.match(mobile, new RegExp(`html\\.rf #${id} table\\.issues tr\\.issue > td\\.subject`), `${id} subject not full width`);
  }
  assert.ok(!/(^|[^.\w])#(issue_tree|relations)[^{]*\{/m.test(mobile.replace(/html\.rf #(issue_tree|relations)/g, '')), 'ungated subtask/relation rule');
});

test('detail: rf:issue-detail-updated re-decorates replaced attributes idempotently', () => {
  const w = loadPage('issue_show').window;
  const d = w.document;
  const root = d.querySelector('.issue.details');
  const old = root.querySelector('.attributes');
  const fresh = d.createElement('div');
  fresh.className = 'attributes';
  fresh.innerHTML = old.innerHTML;
  fresh.querySelectorAll('.rf-av').forEach(n => n.remove());
  old.replaceWith(fresh);
  assert.ok(!fresh.classList.contains('rf-meta'));
  const fire = () => d.dispatchEvent(new w.CustomEvent('rf:issue-detail-updated', { detail: { issueId: 1, root } }));
  fire();
  fire();
  assert.ok(fresh.classList.contains('rf-meta'));
  assert.equal(fresh.querySelectorAll('.attribute.assigned-to .value .rf-av').length, 1);
});
