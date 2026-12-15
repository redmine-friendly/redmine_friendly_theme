import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPage } from './helpers.mjs';

test('overview: plugin cards move into the grid first and preserve tile links', () => {
  const { window } = loadPage('project_overview', { theme: false });
  const doc = window.document;
  doc.querySelector('#content').insertAdjacentHTML('beforeend',
    '<section class="rf-ov-card" data-rf-ov-extra><h3 class="rf-ov-card-head" id="rf-ov-tiles-head">S</h3><ul class="rf-ov-tiles"><li><a class="rf-ov-tile" href="/projects/x/issues?set_filter=1"><span class="rf-ov-tile__value">3</span><span class="rf-ov-tile__label">New</span></a></li></ul></section>');
  const card = doc.querySelector('[data-rf-ov-extra]');
  window.eval(readFileSync(new URL('../javascripts/theme.js', import.meta.url), 'utf8'));
  doc.dispatchEvent(new window.Event('DOMContentLoaded'));
  const grid = doc.querySelector('.rf-ov-grid');
  assert.ok(grid, 'grid exists');
  assert.ok(grid.querySelector('[data-rf-ov-extra]'), 'plugin card is inside grid');
  assert.equal(grid.firstElementChild, card, 'original plugin card leads the grid');
  assert.equal(doc.querySelector('#content > [data-rf-ov-extra]'), null, 'no plugin card left outside');
  const link = card.querySelector('a.rf-ov-tile[href*="set_filter=1"]');
  assert.ok(link, 'tile retains its filter link');
  assert.equal(link.getAttribute('href'), '/projects/x/issues?set_filter=1');
});

test('overview: hero card is inserted with name, initials mark and description', () => {
  const { window } = loadPage('project_overview');
  const doc = window.document;
  const hero = doc.querySelector('#content .rf-overview-hero');
  assert.ok(hero, 'hero card exists');
  assert.equal(doc.querySelector('.rf-ov-name').textContent.trim(), 'IT');
  assert.equal(doc.querySelector('.rf-ov-mark').textContent.trim(), 'I');
  assert.match(doc.querySelector('.rf-ov-desc').textContent, /provoz, weby/);
  // inserted right after the core contextual bar (core actions stay on top)
  const ctx = doc.querySelector('#content .contextual');
  assert.equal(ctx.nextElementSibling, hero, 'hero sits after contextual');
  // gate class is set on <html> so CSS can suppress the core boxes
  assert.ok(doc.documentElement.classList.contains('rf-overview'));
});

test('overview: minimal page gets a hero without progress or grid, no error', () => {
  const { window } = loadPage('project_overview_min');
  const doc = window.document;
  assert.ok(doc.querySelector('.rf-overview-hero'), 'hero exists');
  assert.equal(doc.querySelector('.rf-ov-name').textContent.trim(), 'Solo');
  assert.equal(doc.querySelector('.rf-ov-progress'), null, 'no progress');
  assert.equal(doc.querySelector('.rf-ov-grid'), null, 'no grid');
  assert.ok(doc.documentElement.classList.contains('rf-overview'));
});

test('overview: module skips non-overview pages', () => {
  const { window } = loadPage('projects'); // controller-projects action-index
  const doc = window.document;
  assert.equal(doc.querySelector('.rf-overview-hero'), null);
  assert.ok(!doc.documentElement.classList.contains('rf-overview'));
});

test('overview: progress sums open/total across trackers, fill is completion %', () => {
  const { window } = loadPage('project_overview');
  const doc = window.document;
  const prog = doc.querySelector('.rf-overview-hero .rf-ov-progress');
  assert.ok(prog, 'progress exists');
  // open 30+80=110, total 50+157=207, closed=97 -> 47%
  assert.match(prog.querySelector('.rf-ov-progress-label').textContent, /110/);
  assert.match(prog.querySelector('.rf-ov-progress-label').textContent, /207/);
  const track = prog.querySelector('.rf-ov-track');
  assert.equal(track.getAttribute('role'), 'progressbar');
  assert.equal(track.getAttribute('aria-valuenow'), '47');
  assert.equal(track.querySelector('.rf-ov-fill').style.width, '47%');
});

test('overview: members card shows unique-user avatars with overflow', () => {
  const { window } = loadPage('project_overview');
  const doc = window.document;
  const card = doc.querySelector('.rf-ov-grid .rf-ov-card');
  assert.ok(card, 'members card exists');
  assert.equal(card.querySelector('.rf-ov-count').textContent.trim(), '8');
  const avs = card.querySelectorAll('.rf-ov-avatars .rf-ov-av:not(.rf-ov-av-more)');
  assert.equal(avs.length, 6, 'caps visible avatars at 6');
  assert.equal(avs[0].getAttribute('role'), 'img');
  assert.equal(avs[0].getAttribute('aria-label'), 'Martin Kral');
  // overflow chip is now a toggle button controlling the collapsed roles region
  const moreBtn = card.querySelector('button.rf-ov-av-more');
  assert.ok(moreBtn, '+K is a button');
  assert.equal(moreBtn.textContent.trim(), '+2');
  assert.equal(moreBtn.getAttribute('aria-expanded'), 'false');
  const roles = card.querySelector('.rf-ov-roles');
  assert.ok(roles, 'roles region exists');
  assert.equal(moreBtn.getAttribute('aria-controls'), roles.id);
  assert.ok(roles.hasAttribute('hidden'), 'roles collapsed by default when overflow');
  const roleLines = roles.querySelectorAll('.rf-ov-role');
  assert.equal(roleLines.length, 2, 'one line per role');
  assert.match(roles.textContent, /Spravce/);
  // clicking the button expands
  moreBtn.click();
  assert.equal(roles.hasAttribute('hidden'), false, 'expanded after click');
  assert.equal(moreBtn.getAttribute('aria-expanded'), 'true');
  moreBtn.click();
  assert.equal(roles.hasAttribute('hidden'), true, 'collapses again');
  assert.equal(moreBtn.getAttribute('aria-expanded'), 'false');
});

test('overview: subprojects card lists subprojects and preserves hrefs', () => {
  const { window } = loadPage('project_overview');
  const doc = window.document;
  const cards = doc.querySelectorAll('.rf-ov-grid .rf-ov-card');
  assert.equal(cards.length, 2, 'members + subprojects cards');
  const items = doc.querySelectorAll('.rf-ov-sublist .rf-ov-subitem');
  assert.equal(items.length, 2);
  assert.equal(items[0].getAttribute('href'), '/projects/digi');
  assert.equal(items[0].querySelector('.rf-ov-subname').textContent.trim(), 'Digitalizace');
  assert.ok(items[0].querySelector('.rf-ov-dot'), 'has a color dot');
});

test('overview: no subprojects card when the box is absent (minimal page)', () => {
  const { window } = loadPage('project_overview_min');
  assert.equal(window.document.querySelector('.rf-ov-sublist'), null);
});

test('overview (dashboard): hero, progress, members and subprojects built from redmine_dashboard blocks', () => {
  const { window } = loadPage('project_overview_dashboard');
  const doc = window.document;
  // hero + description from .wiki.project-description
  assert.ok(doc.querySelector('.rf-overview-hero'), 'hero exists');
  assert.equal(doc.querySelector('.rf-ov-name').textContent.trim(), 'Omega');
  assert.match(doc.querySelector('.rf-ov-desc').textContent, /Omegy/);
  // progress from table.issue-report (no .issues.box wrapper): open 120 / total 200 -> 40%
  const prog = doc.querySelector('.rf-overview-hero .rf-ov-progress');
  assert.ok(prog, 'progress built without .issues.box wrapper');
  assert.match(prog.querySelector('.rf-ov-progress-label').textContent, /120/);
  assert.match(prog.querySelector('.rf-ov-progress-label').textContent, /200/);
  assert.equal(prog.querySelector('.rf-ov-track').getAttribute('aria-valuenow'), '40');
  assert.equal(prog.querySelector('.rf-ov-fill').style.width, '40%');
  // members from .block-projectmembers: 2 unique users, group excluded
  const cards = doc.querySelectorAll('.rf-ov-grid .rf-ov-card');
  assert.equal(cards.length, 2, 'members + subprojects cards');
  const membersCard = cards[0];
  assert.equal(membersCard.querySelector('.rf-ov-count').textContent.trim(), '2');
  const avs = membersCard.querySelectorAll('.rf-ov-avatars .rf-ov-av:not(.rf-ov-av-more)');
  assert.equal(avs.length, 2);
  assert.equal(avs[0].getAttribute('role'), 'img');
  // no overflow -> roles shown inline, no toggle button
  assert.equal(membersCard.querySelector('button.rf-ov-av-more'), null, 'no overflow button for small team');
  const dashRoles = membersCard.querySelector('.rf-ov-roles');
  assert.ok(dashRoles && !dashRoles.hasAttribute('hidden'), 'roles shown when no overflow');
  assert.equal(dashRoles.querySelectorAll('.rf-ov-role').length, 2);
  // subprojects from ul.subprojects (no .projects.box wrapper)
  assert.equal(doc.querySelectorAll('.rf-ov-sublist .rf-ov-subitem').length, 2);
  // gate class set so CSS suppression of the dashboard blocks applies
  assert.ok(doc.documentElement.classList.contains('rf-overview'));
});

function overviewWithCounts(json, hrefs) {
  const { window } = loadPage('project_overview', { theme: false });
  const doc = window.document;
  if (hrefs) doc.querySelectorAll('ul.subprojects li a').forEach((a, i) => { if (hrefs[i]) a.setAttribute('href', hrefs[i]); });
  if (json !== null) doc.querySelector('#content').insertAdjacentHTML('beforeend', `<script type="application/json" data-rf-subproject-counts>${json}</script>`);
  window.eval(readFileSync(new URL('../javascripts/theme.js', import.meta.url), 'utf8'));
  doc.dispatchEvent(new window.Event('DOMContentLoaded'));
  return window;
}
const badges = (w) => [...w.document.querySelectorAll('.rf-ov-subitem')].map(r => {
  const b = r.querySelector('.rf-ov-subcount');
  return b ? [b.textContent, b.getAttribute('title')] : null;
});

test('overview: subproject badge shows direct child count with plural title', () => {
  assert.deepEqual(badges(overviewWithCounts('{"digi":3,"it-int":1}')), [['+3', '3 podprojekty'], ['+1', '1 podprojekt']]);
  assert.deepEqual(badges(overviewWithCounts('{"digi":5}')), [['+5', '5 podprojektů'], null]);
});

test('overview: no badges without the data node or with invalid JSON', () => {
  assert.deepEqual(badges(overviewWithCounts(null)), [null, null]);
  const w = overviewWithCounts('{not json');
  assert.deepEqual(badges(w), [null, null]);
  assert.equal(w.RF.modules.find(m => m.name === 'overview').status, 'ok');
});

test('overview: badge key is the last path segment of any href shape', () => {
  const w = overviewWithCounts('{"digi":2,"it int":4}', ['/redmine/projects/digi/?a=1#x', 'http://localhost/projects/it%20int']);
  assert.deepEqual(badges(w), [['+2', '2 podprojekty'], ['+4', '4 podprojekty']]);
});

test('overview: malformed percent escape skips the badge and keeps the module ok', () => {
  const w = overviewWithCounts('{"digi":2}', ['/projects/%E0%A4%A', null]);
  assert.deepEqual(badges(w), [null, null]);
  assert.equal(w.RF.modules.find(m => m.name === 'overview').status, 'ok');
});

test('overview: subproject row with a badge has an accessible name', () => {
  const w = overviewWithCounts('{"digi":3}');
  const rows = w.document.querySelectorAll('.rf-ov-subitem');
  assert.equal(rows[0].getAttribute('aria-label'), 'Digitalizace, 3 podprojekty');
  assert.equal(rows[0].querySelector('.rf-ov-subcount').getAttribute('aria-hidden'), 'true');
  assert.equal(rows[1].hasAttribute('aria-label'), false);
});
