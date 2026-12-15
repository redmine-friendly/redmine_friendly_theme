import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { loadPage } from './helpers.mjs';

const THEME = readFileSync(new URL('../javascripts/theme.js', import.meta.url), 'utf8');
const FIXTURE = readFileSync(new URL('./fixtures/issues_calendar.html', import.meta.url), 'utf8');

function loadVariant(edit) {
  const dom = new JSDOM(edit(FIXTURE), { url: 'http://localhost/issues/calendar', runScripts: 'outside-only' });
  dom.window.eval(THEME);
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  return dom;
}

const page = () => loadPage('issues_calendar', { url: 'http://localhost/issues/calendar' }).window.document;

test('calendar module runs without error and flags the root', () => {
  const dom = loadPage('issues_calendar', { url: 'http://localhost/issues/calendar' });
  const m = dom.window.RF.modules.find((x) => x.name === 'calendar');
  assert.equal(m.status, 'ok');
  assert.ok(dom.window.document.documentElement.classList.contains('rf-cal'));
});

test('month header shows the displayed month and year taken from the core selects', () => {
  const d = page();
  const head = d.querySelector('#content .rf-cal-head');
  assert.ok(head, 'header present');
  assert.equal(head.querySelector('.rf-cal-title').textContent, 'Září 2026');
  const form = d.querySelector('#content ul.cal').closest('form');
  assert.ok(head.compareDocumentPosition(form) & 4, 'header sits above the grid');
});

test('prev/next reuse the core month links with an accessible month name', () => {
  const d = page();
  const [prev, next] = d.querySelectorAll('.rf-cal-head a.rf-cal-nav');
  assert.equal(prev.getAttribute('href'), '/projects/it/issues/calendar?month=8&year=2026');
  assert.equal(next.getAttribute('href'), '/projects/it/issues/calendar?month=10&year=2026');
  assert.equal(prev.getAttribute('aria-label'), 'Srpen');
  assert.equal(next.getAttribute('aria-label'), 'Říjen');
  assert.equal(prev.getAttribute('accesskey'), 'p');
  assert.ok(prev.querySelector('svg') && next.querySelector('svg'));
});

test('no Today link when the current month is shown', () => {
  assert.equal(page().querySelector('.rf-cal-today'), null);
});

test('Today link jumps to the current month when another month is shown', () => {
  const d = loadVariant((h) => h.replace('nwday today calbody', 'nwday calbody').replace('this-month today calbody', 'this-month calbody')).window.document;
  const a = d.querySelector('.rf-cal-head a.rf-cal-today');
  assert.ok(a, 'today link present');
  const now = new Date();
  const u = new URL(a.getAttribute('href'), 'http://localhost');
  assert.equal(u.searchParams.get('month'), String(now.getMonth() + 1));
  assert.equal(u.searchParams.get('year'), String(now.getFullYear()));
  assert.equal(u.pathname, '/projects/it/issues/calendar');
});

test('filter toggle moves into the month header', () => {
  const d = page();
  const btn = d.querySelector('button.rf-qt-btn');
  assert.ok(btn.closest('.rf-cal-head'), 'toggle lives in the header');
  assert.equal(d.querySelector('.rf-qt-bar'), null, 'empty bar removed');
});

test('issue events become chips linking id and subject', () => {
  const d = page();
  const evs = d.querySelectorAll('.cal div.issue.rf-cal-ev');
  assert.equal(evs.length, 5);
  const a = evs[0].querySelector('a.issue');
  assert.equal(a.querySelector('.rf-cal-id').textContent, '#579');
  assert.equal(a.textContent.replace(/\s+/g, ' ').trim(), '#579 test dílčí');
  assert.ok(!/:\s*test/.test(evs[0].textContent.replace(a.textContent, '').replace(evs[0].querySelector('.tip').textContent, '')), 'loose ": subject" text removed');
  assert.ok(evs[0].querySelector('span.tip'), 'core tooltip kept');
  assert.ok(evs[0].querySelector('input[name="ids[]"]'), 'context-menu checkbox kept');
});

test('project prefix of foreign-project events is kept in its own span', () => {
  const d = page();
  const ev = [...d.querySelectorAll('.cal div.rf-cal-ev')].find((e) => /#583/.test(e.textContent));
  assert.equal(ev.querySelector('.rf-cal-proj').textContent, 'Správa sítě');
});

test('calendar module skips pages without a calendar', () => {
  const dom = loadPage('issues_index');
  const m = dom.window.RF.modules.find((x) => x.name === 'calendar');
  assert.equal(m.status, 'skipped');
  assert.ok(!dom.window.document.documentElement.classList.contains('rf-cal'));
});

const DRAWER_CFG = {
  drawer: {
    enabled: true,
    urls: { showTemplate: '/friendly/issue_drawer/__ID__', toggleTemplate: '/x/__ID__/__ITEM__', issueTemplate: '/issues/__ID__' },
    i18n: { loading: 'Loading...', error: 'Error' }
  }
};

function calDom({ drawer = true } = {}) {
  const dom = loadPage('issues_calendar', { url: 'http://localhost/issues/calendar' });
  if (drawer) dom.window.RedmineFriendlySupportConfig = DRAWER_CFG;
  const calls = [];
  dom.window.fetch = (url, opts) => { calls.push({ url, opts }); return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('<div class="rf-drawer-inner"></div>') }); };
  return { dom, d: dom.window.document, calls };
}
const click = (dom, node, init = {}) => node.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init }));
const tick = () => new Promise((r) => setTimeout(r, 0));
const chip = (d, id) => [...d.querySelectorAll('.cal div.rf-cal-ev')].find((e) => e.querySelector(`a.issue[href="/issues/${id}"]`));

test('drawer module runs on the calendar', () => {
  const { dom } = calDom();
  assert.equal(dom.window.RF.modules.find((x) => x.name === 'issueDrawer').status, 'ok');
  assert.ok(dom.window.document.querySelector('#rf-drawer'));
});

test('clicking a calendar chip link opens the drawer', async () => {
  const { dom, d, calls } = calDom();
  const a = chip(d, 579).querySelector('a.issue');
  click(dom, a);
  await tick();
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/friendly\/issue_drawer\/579$/);
  assert.ok(d.querySelector('#rf-drawer').classList.contains('rf-drawer-open'));
});

test('clicking the chip body (outside the link) opens the drawer too', async () => {
  const { dom, d, calls } = calDom();
  click(dom, chip(d, 584));
  await tick();
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/584$/);
});

test('modified clicks and tooltip clicks keep native behaviour', async () => {
  const { dom, d, calls } = calDom();
  const a = chip(d, 579).querySelector('a.issue');
  a.addEventListener('click', (e) => e.preventDefault());
  click(dom, a, { ctrlKey: true });
  click(dom, a, { metaKey: true });
  click(dom, chip(d, 579).querySelector('.tip'));
  await tick();
  assert.equal(calls.length, 0);
});

test('without the drawer a chip body click follows the issue link', async () => {
  const { dom, d, calls } = calDom({ drawer: false });
  let navigated = false;
  const a = chip(d, 584).querySelector('a.issue');
  a.addEventListener('click', (e) => { navigated = true; e.preventDefault(); });
  click(dom, chip(d, 584));
  await tick();
  assert.ok(navigated);
  assert.equal(calls.length, 0);
});
