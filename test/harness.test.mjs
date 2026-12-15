import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers.mjs';

test('fixtures load and expose vanilla layout', () => {
  for (const f of ['issues_index', 'issue_show', 'issue_edit', 'my_page', 'projects', 'login']) {
    const dom = loadPage(f, { theme: false });
    assert.ok(dom.window.document.querySelector('#wrapper'), `${f}: #wrapper`);
    assert.ok(dom.window.document.querySelector('#content'), `${f}: #content`);
  }
});
