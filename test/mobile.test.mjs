import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers.mjs';

test('mobile bar built with cloned primary links', () => {
  const d = loadPage('issues_index').window.document;
  const bar = d.querySelector('#rf-mobilebar');
  assert.ok(bar);
  const hrefs = [...bar.querySelectorAll('a')].map(a => a.getAttribute('href'));
  assert.ok(hrefs.includes('/my/page'));
  assert.ok(hrefs.includes('/projects/it/issues/new'));
  assert.ok(bar.querySelector('a.rf-mob-new'), 'center plus button');
});

test('mobile bar skipped without menus (login)', () => {
  const d = loadPage('login').window.document;
  assert.equal(d.querySelector('#rf-mobilebar'), null);
});
