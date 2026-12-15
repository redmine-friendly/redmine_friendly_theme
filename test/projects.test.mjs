import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPage } from './helpers.mjs';

test('every project entry (root, child, grandchild) gets an initials mark', () => {
  const d = loadPage('projects').window.document;
  const marks = d.querySelectorAll('#projects-index .rf-proj-mark');
  const links = d.querySelectorAll('#projects-index a.project');
  assert.equal(marks.length, links.length, 'one mark per project link');
  assert.equal(marks.length, 10);
});

test('initials are token-based (two-word) and keep short all-caps names', () => {
  const d = loadPage('projects').window.document;
  const byName = (name) => [...d.querySelectorAll('#projects-index a.project')]
    .find((a) => a.textContent.trim() === name).parentElement.querySelector('.rf-proj-mark').textContent;
  assert.equal(byName('Analytika a evaluace'), 'Aa');
  assert.equal(byName('IT'), 'IT');
});

test('root cards show their direct subproject count; leaf roots show none', () => {
  const d = loadPage('projects').window.document;
  const meta = (name) => {
    const a = [...d.querySelectorAll('#projects-index > ul.projects > li.root > div a.project')]
      .find((x) => x.textContent.trim() === name);
    return a.closest('li.root').querySelector('.rf-proj-meta');
  };
  assert.equal(meta('Analytika a evaluace').textContent, '2 podprojekty');
  assert.equal(meta('Omega').textContent, '3 podprojekty');
  assert.equal(meta('HUB'), null);
});

test('each root card gets a bookmark star, filled only for bookmarked roots', () => {
  const d = loadPage('projects').window.document;
  const roots = [...d.querySelectorAll('#projects-index > ul.projects > li.root')];
  assert.equal(roots.length, 3);
  roots.forEach((li) => assert.ok(li.querySelector('.rf-proj-star'), 'root has a star'));
  const starOf = (name) => [...d.querySelectorAll('#projects-index > ul.projects > li.root')]
    .find((li) => li.querySelector('a.project').textContent.trim() === name)
    .querySelector('.rf-proj-star');
  assert.ok(starOf('HUB').classList.contains('rf-proj-star-on'), 'bookmarked root is filled');
  assert.ok(!starOf('Analytika a evaluace').classList.contains('rf-proj-star-on'), 'non-bookmarked root is not filled');
});

const THEME = readFileSync(new URL('../javascripts/theme.js', import.meta.url), 'utf8');
const rootStar = (d, name) => [...d.querySelectorAll('#projects-index > ul.projects > li.root')]
  .find((li) => li.querySelector('a.project').textContent.trim() === name)
  .querySelector('.rf-proj-star');
const tick = () => new Promise((r) => setTimeout(r, 0));
function starFetch(dom, res) {
  const calls = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  dom.window.fetch = (url, opts) => {
    calls.push({ url, opts });
    return gate.then(() => (res instanceof Error ? Promise.reject(res) : res));
  };
  return { calls, release };
}
function clickStar(dom, star) {
  const ev = new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
  let bubbled = false;
  const spy = () => { bubbled = true; };
  dom.window.document.addEventListener('click', spy);
  star.dispatchEvent(ev);
  dom.window.document.removeEventListener('click', spy);
  return { prevented: ev.defaultPrevented, bubbled };
}

test('logged-in users get a pressable star button; anonymous users keep a plain span', () => {
  const d = loadPage('projects').window.document;
  const on = rootStar(d, 'HUB');
  const off = rootStar(d, 'Analytika a evaluace');
  assert.equal(on.tagName, 'BUTTON');
  assert.equal(on.getAttribute('type'), 'button');
  assert.equal(on.getAttribute('aria-pressed'), 'true');
  assert.equal(off.getAttribute('aria-pressed'), 'false');
  assert.match(on.getAttribute('aria-label'), /HUB$/, 'label names the project');
  assert.ok(on.title && off.title && on.title !== off.title, 'title states the action');

  const dom = loadPage('projects', { theme: false });
  dom.window.document.getElementById('loggedas').remove();
  dom.window.eval(THEME);
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  const anon = rootStar(dom.window.document, 'HUB');
  assert.equal(anon.tagName, 'SPAN');
  assert.equal(anon.getAttribute('aria-hidden'), 'true');
  assert.ok(anon.classList.contains('rf-proj-star-on'));
});

test('star click POSTs/DELETEs the core bookmark endpoint with CSRF and toggles state', async () => {
  const dom = loadPage('projects');
  const d = dom.window.document;
  const f = starFetch(dom, { ok: true, status: 200 });
  const off = rootStar(d, 'Analytika a evaluace');
  const r = clickStar(dom, off);
  assert.ok(r.prevented, 'default prevented');
  assert.ok(!r.bubbled, 'click does not reach the card');
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, '/projects/analytika-a-evaluace/bookmark');
  assert.equal(f.calls[0].opts.method, 'POST');
  assert.equal(f.calls[0].opts.credentials, 'same-origin');
  assert.equal(f.calls[0].opts.headers['X-CSRF-Token'], 'tok123');
  assert.equal(f.calls[0].opts.headers['X-Requested-With'], 'XMLHttpRequest');
  assert.equal(f.calls[0].opts.headers['Accept'], 'text/javascript');
  assert.ok(off.classList.contains('rf-proj-star-on'), 'optimistic fill');
  assert.equal(off.getAttribute('aria-pressed'), 'true');
  f.release();
  await tick();
  assert.ok(off.classList.contains('rf-proj-star-on'));
  assert.ok(!off.disabled);

  const on = rootStar(d, 'HUB');
  clickStar(dom, on);
  assert.equal(f.calls[1].url, '/projects/hub/bookmark');
  assert.equal(f.calls[1].opts.method, 'DELETE');
  await tick();
  assert.ok(!on.classList.contains('rf-proj-star-on'));
  assert.equal(on.getAttribute('aria-pressed'), 'false');
});

test('star is disabled while its request is in flight (no double submit)', async () => {
  const dom = loadPage('projects');
  const f = starFetch(dom, { ok: true, status: 200 });
  const star = rootStar(dom.window.document, 'HUB');
  clickStar(dom, star);
  assert.ok(star.disabled, 'disabled during request');
  star.click();
  assert.equal(f.calls.length, 1, 'second click ignored');
  f.release();
  await tick();
  assert.ok(!star.disabled, 're-enabled after response');
  star.focus();
  clickStar(dom, star);
  const tmp = dom.window.document.body.appendChild(dom.window.document.createElement('input'));
  tmp.focus();
  tmp.remove();
  assert.notEqual(dom.window.document.activeElement, star, 'focus dropped while disabled');
  f.release();
  await tick();
  assert.equal(dom.window.document.activeElement, star, 'keyboard focus restored after re-enable');
});

for (const [label, res] of [['HTTP error', { ok: false, status: 403 }], ['network error', new Error('down')]]) {
  test(`star ${label} reverts the state and shows an alert`, async () => {
    const dom = loadPage('projects');
    const d = dom.window.document;
    const f = starFetch(dom, res);
    const star = rootStar(d, 'HUB');
    clickStar(dom, star);
    assert.ok(!star.classList.contains('rf-proj-star-on'));
    f.release();
    await tick();
    await tick();
    assert.ok(star.classList.contains('rf-proj-star-on'), 'state reverted');
    assert.equal(star.getAttribute('aria-pressed'), 'true');
    assert.ok(!star.disabled);
    const alert = d.querySelector('.rf-proj-alert[role="alert"]');
    assert.ok(alert && alert.textContent.trim(), 'alert with text');
  });
}

test('a clear chip plus the project queries appear above the query form', () => {
  const d = loadPage('projects').window.document;
  const chips = [...d.querySelectorAll('#content .rf-chips a.rf-chip')];
  assert.equal(chips.length, 3, 'clear + Moje projekty + Moje zalozky');
  assert.equal(chips[0].getAttribute('href'), '/projects?set_filter=1&sort=', 'clear chip is first');
  assert.deepEqual(chips.slice(1).map((c) => c.getAttribute('href')),
    ['/projects?query_id=5', '/projects?query_id=6']);
});

test('no clear chip when no query/filter is active', () => {
  const d = loadPage('projects_default').window.document;
  const chips = [...d.querySelectorAll('#content .rf-chips a.rf-chip')];
  assert.equal(chips.length, 2, 'only the two query chips, no clear');
  assert.ok(!chips.some((c) => /set_filter=1/.test(c.getAttribute('href'))), 'no reset chip');
});

test('the selected project query chip is marked active', () => {
  const d = loadPage('projects').window.document;
  const active = d.querySelector('#content .rf-chips a.rf-chip-active');
  assert.ok(active, 'an active chip exists');
  assert.equal(active.getAttribute('href'), '/projects?query_id=6');
});

test('chips are inserted before the query form, not after', () => {
  const d = loadPage('projects').window.document;
  const chips = d.querySelector('#content .rf-chips');
  const form = d.querySelector('#content #query_form');
  assert.ok(chips && form);
  const rel = chips.compareDocumentPosition(form);
  assert.ok(rel & d.defaultView.Node.DOCUMENT_POSITION_FOLLOWING,
    'query form follows the chips');
});

test('list view: query chips appear above the query form too', () => {
  const d = loadPage('projects_list').window.document;
  const chips = [...d.querySelectorAll('#content .rf-chips a.rf-chip')];
  assert.deepEqual(chips.map((c) => c.textContent.trim()).filter((t) => t !== 'Smazat'), ['Moje projekty', 'Moje zalozky']);
  assert.equal(d.querySelector('#content .rf-chips').nextElementSibling.id, 'query_form');
});

test('list view: project hierarchy is indented per core idnt level', () => {
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  for (let n = 1; n <= 9; n++) {
    assert.match(css, new RegExp(`tr\\.idnt-${n}[^{]*\\{[^}]*--rf-idnt: ${n};`), `idnt-${n} level missing`);
  }
  assert.match(css, /html\.rf #content table\.list\.projects tr\.idnt td\.name \{[^}]*padding-left: calc\([^}]*var\(--rf-idnt\)/);
  const d = loadPage('projects_list').window.document;
  assert.equal(d.querySelectorAll('table.list.projects tr.idnt-2').length, 1, 'fixture lost its grandchild row');
});

test('list view: parent projects collapse and expand their subtree', () => {
  const dom = loadPage('projects_list');
  const d = dom.window.document;
  const row = (id) => d.getElementById('project-' + id);
  const toggle = (id) => row(id).querySelector('button.rf-tree-toggle');
  assert.ok(toggle(1) && toggle(3), 'parents need a toggle');
  assert.equal(toggle(2), null, 'leaves have no toggle');
  assert.equal(toggle(1).getAttribute('aria-expanded'), 'true');

  toggle(1).click();
  assert.deepEqual([2, 3, 4].map((i) => row(i).hidden), [true, true, true]);
  assert.equal(row(5).hidden, false, 'next root stays visible');
  assert.equal(toggle(1).getAttribute('aria-expanded'), 'false');

  toggle(1).click();
  toggle(3).click();
  assert.equal(row(4).hidden, true);
  toggle(1).click();
  toggle(1).click();
  assert.deepEqual([2, 3, 4].map((i) => row(i).hidden), [false, false, true], 'collapsed nested branch must stay collapsed');
});

function withJump(links) {
  const dom = loadPage('projects', { theme: false });
  const d = dom.window.document;
  const jump = d.createElement('div');
  jump.id = 'project-jump';
  jump.innerHTML = '<div class="drdn-items projects"><strong>Záložky</strong>' +
    links.map(([href, name]) => `<a href="${href}" title="${name}">${name}</a>`).join('') +
    '<strong>Projekty</strong><a href="/projects/omega?jump=issues">Omega</a></div>';
  d.getElementById('top-menu').appendChild(jump);
  dom.window.eval(THEME);
  d.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  return dom;
}
const favHrefs = (d) => [...d.querySelectorAll('#rf-sidebar .rf-favorites a.rf-fav-link')].map((a) => a.getAttribute('href'));

test('starring a project with no favorites section creates it in the sidebar', async () => {
  const dom = loadPage('projects');
  const d = dom.window.document;
  assert.equal(d.querySelector('.rf-favorites'), null);
  const f = starFetch(dom, { ok: true, status: 200 });
  clickStar(dom, rootStar(d, 'Analytika a evaluace'));
  assert.equal(d.querySelector('.rf-favorites'), null, 'sidebar changes only after success');
  f.release();
  await tick();
  const fav = d.querySelector('#rf-sidebar .rf-favorites');
  assert.ok(fav, 'section created');
  assert.equal(fav.previousElementSibling.className, 'rf-navlist');
  assert.equal(fav.querySelector('.rf-fav-head').textContent, 'Záložky');
  assert.deepEqual(favHrefs(d), ['/projects/analytika-a-evaluace']);
  assert.equal(fav.querySelector('.rf-fav-name').textContent, 'Analytika a evaluace');
  assert.ok(fav.querySelector('a.rf-fav-link').style.getPropertyValue('--rf-fav-dot'), 'dot colour set');
  assert.equal(fav.querySelector('a.rf-fav-link').title, 'Analytika a evaluace');
});

test('starring appends to the existing section; unstarring removes only that project', async () => {
  const dom = withJump([['/projects/hub?jump=issues', 'HUB'], ['/projects/it?jump=issues', 'IT']]);
  const d = dom.window.document;
  assert.deepEqual(favHrefs(d), ['/projects/hub?jump=issues', '/projects/it?jump=issues']);
  const f = starFetch(dom, { ok: true, status: 200 });
  clickStar(dom, rootStar(d, 'Analytika a evaluace'));
  f.release();
  await tick();
  assert.equal(d.querySelectorAll('.rf-favorites').length, 1, 'no second section');
  assert.deepEqual(favHrefs(d), ['/projects/hub?jump=issues', '/projects/it?jump=issues', '/projects/analytika-a-evaluace']);
  clickStar(dom, rootStar(d, 'HUB'));
  await tick();
  assert.deepEqual(favHrefs(d), ['/projects/it?jump=issues', '/projects/analytika-a-evaluace']);
});

test('unstarring the last favorite removes the section', async () => {
  const dom = withJump([['/projects/hub?jump=issues', 'HUB']]);
  const d = dom.window.document;
  assert.ok(d.querySelector('.rf-favorites'));
  const f = starFetch(dom, { ok: true, status: 200 });
  clickStar(dom, rootStar(d, 'HUB'));
  f.release();
  await tick();
  assert.equal(d.querySelector('.rf-favorites'), null);
});

test('a failed star request leaves the favorites section untouched', async () => {
  const dom = withJump([['/projects/hub?jump=issues', 'HUB']]);
  const d = dom.window.document;
  const f = starFetch(dom, { ok: false, status: 403 });
  clickStar(dom, rootStar(d, 'HUB'));
  f.release();
  await tick();
  await tick();
  assert.deepEqual(favHrefs(d), ['/projects/hub?jump=issues']);
});

test('a sidebar update failure does not revert a saved star', async () => {
  const dom = loadPage('projects');
  const d = dom.window.document;
  d.getElementById('rf-sidebar').querySelector = () => { throw new Error('boom'); };
  const f = starFetch(dom, { ok: true, status: 200 });
  const star = rootStar(d, 'Analytika a evaluace');
  clickStar(dom, star);
  f.release();
  await tick();
  await tick();
  assert.ok(star.classList.contains('rf-proj-star-on'), 'star stays on');
  assert.equal(d.querySelector('.rf-proj-alert'), null, 'no error shown');
});
