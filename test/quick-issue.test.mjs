import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers.mjs';

/* Task 9: the support plugin hijacks the topbar new-issue link when it is
   installed, using a.rf-new-issue as its hook selector. Without the plugin
   theme.js must still ship that class, and the link must keep working as a
   plain link (graceful degradation). */

test('topbar new-issue link carries the rf-new-issue hook class and stays a plain link', () => {
  const d = loadPage('issue_edit').window.document;
  const link = d.querySelector('#header a.rf-new-issue');
  assert.ok(link, 'new-issue link is missing the rf-new-issue hook class');
  assert.equal(link.getAttribute('href'), '/projects/it/issues/new');
  assert.ok(link.getAttribute('href').includes('/issues/new'), 'href should still point at /issues/new');
});

test('rf-new-issue also lands on the button built from a cached label (no core link on this page)', () => {
  const first = loadPage('issues_index').window; // caches the label
  const cached = first.localStorage.getItem('rf.newIssueLabel.cs');
  const dom = loadPage('admin', { storage: { 'rf.newIssueLabel.cs': cached } });
  const d = dom.window.document;
  const link = d.querySelector('#header a.rf-new-issue');
  assert.ok(link, 'rf-new-issue missing on the cached-label button');
  assert.equal(link.getAttribute('href'), '/issues/new');
});
