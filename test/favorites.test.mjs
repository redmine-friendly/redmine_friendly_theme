import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers.mjs';

test('renders a favorites section listing only the bookmarked projects', () => {
  const d = loadPage('favorites').window.document;
  const fav = d.querySelector('#rf-sidebar .rf-favorites');
  assert.ok(fav, 'favorites section exists');
  const hrefs = [...fav.querySelectorAll('a.rf-fav-link')].map((a) => a.getAttribute('href'));
  assert.deepEqual(hrefs, [
    '/projects/it?jump=issues',
    '/projects/digitalizace?jump=issues',
    '/projects/it-interni?jump=issues'
  ], 'only bookmarks, in order, jump param preserved');
});

test('excludes the recently-used and all-projects groups', () => {
  const d = loadPage('favorites').window.document;
  const names = [...d.querySelectorAll('#rf-sidebar .rf-favorites .rf-fav-name')]
    .map((s) => s.textContent);
  assert.ok(!names.includes('Marketing'), 'recently-used excluded');
  assert.ok(!names.includes('Omega'), 'all-projects excluded');
  assert.ok(!names.includes('Finance'), 'all-projects excluded');
});

test('uses the core bookmarks label as the section heading', () => {
  const d = loadPage('favorites').window.document;
  const head = d.querySelector('#rf-sidebar .rf-favorites .rf-fav-head');
  assert.ok(head, 'heading present');
  assert.equal(head.textContent, 'Záložky');
});

test('matches the English Bookmarks label too', () => {
  const d = loadPage('favorites_en').window.document;
  const fav = d.querySelector('#rf-sidebar .rf-favorites');
  assert.ok(fav, 'favorites section exists for the English jump box');
  const hrefs = [...fav.querySelectorAll('a.rf-fav-link')].map((a) => a.getAttribute('href'));
  assert.deepEqual(hrefs, [
    '/projects/it?jump=issues',
    '/projects/digitalizace?jump=issues'
  ]);
});

test('no favorites section when the page has no project-jump', () => {
  const d = loadPage('issues_index').window.document;
  assert.equal(d.querySelector('#rf-sidebar .rf-favorites'), null);
});

test('each favorite carries its palette color as a CSS variable next to a dot', () => {
  const dom = loadPage('favorites');
  const d = dom.window.document;
  const item = d.querySelector('#rf-sidebar .rf-favorites a.rf-fav-link');
  assert.ok(item.querySelector('.rf-fav-dot'), 'dot element present');
  const name = item.querySelector('.rf-fav-name').textContent;
  assert.equal(item.style.getPropertyValue('--rf-fav-dot'), dom.window.RF.avColor(name));
});

test('marks the current project (core selected) as active', () => {
  const d = loadPage('favorites').window.document;
  const active = d.querySelector('#rf-sidebar .rf-favorites a.rf-fav-active');
  assert.ok(active, 'active favorite present');
  assert.equal(active.getAttribute('href'), '/projects/it?jump=issues');
});

test('does not repeat the all-projects link under bookmarks', () => {
  const d = loadPage('favorites').window.document;
  assert.equal(d.querySelector('#rf-sidebar .rf-favorites a.rf-fav-all'), null);
});

test('does not modify the original project-jump links', () => {
  const d = loadPage('favorites').window.document;
  assert.equal(d.querySelectorAll('#project-jump a').length, 6, 'jump links untouched');
  assert.ok(d.querySelector('#project-jump a.selected'), 'core selected class kept');
});
