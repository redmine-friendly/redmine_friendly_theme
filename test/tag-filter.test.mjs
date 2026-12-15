import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers.mjs';

const CLOUD = '<div class="sidebar-tags"><h3>Tags</h3><ul class="tags-cloud">' +
  ['test', 'ui'].map(t => `<li><span class="additional-tag-label-color"><a href="/issues/calendar?f%5B%5D=tags&amp;op%5Btags%5D=%3D&amp;set_filter=1&amp;v%5Btags%5D%5B%5D=${t}">${t}</a></span></li>`).join('') +
  '</ul></div>';

const page = (url) => loadPage('issues_index', {
  url,
  before: (w) => w.document.getElementById('sidebar-wrapper').insertAdjacentHTML('afterbegin', CLOUD)
}).window.document;

const link = (d, t) => [...d.querySelectorAll('ul.tags-cloud a')].find(a => a.textContent === t);
const params = (a) => new URL(a.href).searchParams;

test('active tag is marked and its link drops the tag filter, keeping the rest', () => {
  const d = page('http://localhost/issues/calendar?set_filter=1&f%5B%5D=status_id&op%5Bstatus_id%5D=o&f%5B%5D=tags&op%5Btags%5D=%3D&v%5Btags%5D%5B%5D=test&month=10&year=2026');
  const a = link(d, 'test');
  assert.ok(a.classList.contains('rf-tag-on'));
  const p = params(a);
  assert.equal(new URL(a.href).pathname, '/issues/calendar');
  assert.deepEqual(p.getAll('f[]'), ['status_id']);
  assert.equal(p.get('op[tags]'), null);
  assert.equal(p.getAll('v[tags][]').length, 0);
  assert.equal(p.get('month'), '10');
  assert.equal(p.get('set_filter'), '1');
  assert.ok(!link(d, 'ui').classList.contains('rf-tag-on'));
  assert.match(link(d, 'ui').getAttribute('href'), /v%5Btags%5D%5B%5D=ui/);
});

test('removing the only filter falls back to the default query', () => {
  const d = page('http://localhost/issues/calendar?f%5B%5D=tags&op%5Btags%5D=%3D&set_filter=1&v%5Btags%5D%5B%5D=test');
  const p = params(link(d, 'test'));
  assert.deepEqual(p.getAll('f[]'), []);
  assert.equal(p.get('set_filter'), '1');
});

test('with two active tags only the clicked one is removed', () => {
  const d = page('http://localhost/issues?set_filter=1&f%5B%5D=tags&op%5Btags%5D=%3D&v%5Btags%5D%5B%5D=test&v%5Btags%5D%5B%5D=ui');
  const p = params(link(d, 'ui'));
  assert.deepEqual(p.getAll('v[tags][]'), ['test']);
  assert.deepEqual(p.getAll('f[]'), ['tags']);
  assert.ok(link(d, 'test').classList.contains('rf-tag-on'));
});

test('no tag filter in the URL leaves the cloud untouched', () => {
  const d = page('http://localhost/issues?set_filter=1&f%5B%5D=status_id&op%5Bstatus_id%5D=o');
  assert.equal(d.querySelectorAll('.rf-tag-on').length, 0);
});
