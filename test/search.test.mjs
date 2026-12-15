import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers.mjs';

const descs = () => [...loadPage('search').window.document.querySelectorAll('#search-results dd .description')];

test('HTML tags from rich-text descriptions are stripped from search excerpts', () => {
  const d = descs();
  assert.equal(d[0].textContent, 'S dodavatelem jsme se domluvili ... instalovano ale viz stejne co minule');
});

test('entities are decoded, block tags become spaces, highlights survive', () => {
  const d = descs()[1];
  assert.equal(d.textContent, 'Ve firme je ... E Faze: 1. zprovoznit server');
  const hl = d.querySelector('.highlight');
  assert.equal(hl.textContent, 'provoz');
});

test('highlights inside a tag are dropped with the tag', () => {
  const d = descs()[2];
  assert.equal(d.textContent, 'Dobry den & 5 < 6');
  assert.equal(d.querySelectorAll('.highlight').length, 0);
});

test('plain text with a lone < is left alone', () => {
  assert.equal(descs()[3].textContent, 'a < b and plain text');
});

test('empty excerpt is hidden, dangling tag at the end is cut', () => {
  const d = descs();
  assert.equal(d[4].textContent, '');
  assert.ok(d[4].hidden);
  assert.equal(d[5].textContent, 'konec');
});

test('issue status moves from the title into a pill before the link', () => {
  const d = loadPage('search').window.document;
  const dts = d.querySelectorAll('#search-results dt');
  const pill = dts[0].querySelector('.rf-st');
  assert.equal(pill.textContent, 'Vyreseny');
  assert.equal(pill.getAttribute('data-rf-st'), 'Vyreseny');
  assert.equal(pill.nextElementSibling.tagName, 'A');
  assert.equal(dts[0].querySelector('a').textContent, 'Ukol #279: Priprava');
  assert.equal(dts[1].querySelector('a').textContent, 'Ukol #268: AI provoz');
  assert.ok(dts[1].querySelector('a .highlight'));
  assert.equal(dts[2].querySelector('.rf-st'), null);
});
