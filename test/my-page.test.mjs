import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers.mjs';

test('greeting inserted with first name from loggedas', () => {
  const d = loadPage('my_page').window.document;
  const g = d.querySelector('.rf-greeting');
  assert.ok(g);
  assert.match(g.querySelector('.rf-greeting-title').textContent, /Martin/);
  assert.equal(g.nextElementSibling.id, 'my-page');
});

test('greeting skipped when loggedas missing', () => {
  const w = loadPage('login').window;
  assert.equal(w.RF.modules.find(m => m.name === 'myPage').status, 'skipped');
});

test('My Page issue blocks get the status pill attribute (data-rf-st)', () => {
  const d = loadPage('my_page').window.document;
  const td = d.querySelector('#block-issuesassignedtome table.list.issues td.status');
  assert.ok(td, 'my_page fixture has a td.status cell to check');
  assert.equal(td.getAttribute('data-rf-st'), 'Novy');
});

test('the activity block is left intact for the CSS-only restyle', () => {
  const w = loadPage('my_page').window;
  const d = w.document;
  assert.equal(w.RF.modules.find(m => m.name === 'myPage').status, 'ok');
  const act = d.querySelector('#my-page #activity');
  assert.ok(act, 'activity block present');
  assert.equal(act.querySelectorAll('dl dt').length, 2, 'JS must not add or drop activity entries');
});

test('clicking a subject cell in a My Page block navigates to the issue', () => {
  const dom = loadPage('my_page');
  const d = dom.window.document;
  let clicked = null;
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => { clicked = e.currentTarget.href; e.preventDefault(); });
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.match(String(clicked), /\/issues\/579$/);
});

const DRAWER_CFG = {
  drawer: {
    enabled: true,
    urls: { showTemplate: '/friendly/issue_drawer/__ID__', toggleTemplate: '/x/__ID__/__ITEM__', issueTemplate: '/issues/__ID__' },
    i18n: { loading: 'Loading...', error: 'Error' }
  }
};

function myPageDom(drawer = true) {
  const dom = loadPage('my_page');
  if (drawer) dom.window.RedmineFriendlySupportConfig = DRAWER_CFG;
  const calls = [];
  dom.window.fetch = (url) => { calls.push(url); return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('<div class="rf-drawer-inner"></div>') }); };
  return { dom, d: dom.window.document, calls };
}

test('drawer module runs on My page', () => {
  const { dom } = myPageDom();
  assert.equal(dom.window.RF.modules.find((x) => x.name === 'issueDrawer').status, 'ok');
});

test('clicking an issue subject on My page opens the drawer', async () => {
  const { dom, d, calls } = myPageDom();
  const a = d.querySelector('#my-page tr#issue-579 td.subject a');
  a.addEventListener('click', (e) => e.preventDefault());
  a.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(calls.length, 1);
  assert.match(calls[0], /\/friendly\/issue_drawer\/579$/);
  assert.ok(d.querySelector('#rf-drawer').classList.contains('rf-drawer-open'));
});

test('without the drawer My page subject click navigates', async () => {
  const { dom, d, calls } = myPageDom(false);
  let navigated = false;
  const a = d.querySelector('#my-page tr#issue-579 td.subject a');
  a.addEventListener('click', (e) => { navigated = true; e.preventDefault(); });
  d.querySelector('#my-page tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(navigated);
  assert.equal(calls.length, 0);
});

test('a My Page block replaced by AJAX is instrumented again', async () => {
  const dom = loadPage('my_page');
  const d = dom.window.document;
  const box = d.querySelector('#block-issuesassignedtome');
  const fresh = box.cloneNode(true);
  fresh.querySelectorAll('[data-rf-st]').forEach(n => n.removeAttribute('data-rf-st'));
  fresh.querySelectorAll('table').forEach(t => delete t.dataset.rfNav);
  box.replaceWith(fresh);
  await new Promise(r => setTimeout(r, 0));
  const td = d.querySelector('#block-issuesassignedtome table.list.issues td.status');
  assert.equal(td.getAttribute('data-rf-st'), 'Novy');
  let clicked = null;
  d.querySelector('#block-issuesassignedtome tr#issue-579 td.subject a').addEventListener('click', e => { clicked = e.currentTarget.href; e.preventDefault(); });
  d.querySelector('#block-issuesassignedtome tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.match(String(clicked), /\/issues\/579$/);
});

const emailLogin = (w) => {
  w.document.querySelector('#loggedas a.user').textContent = 'jiri.novak@example.com';
};

test('greeting and sidebar prefer the plugin-provided user name over the login', () => {
  const d = loadPage('my_page', {
    before: (w) => {
      emailLogin(w);
      w.RedmineFriendlySupportConfig = { currentUserName: 'Ji\u0159\u00ed Nov\u00e1k', currentUserFirstname: 'Ji\u0159\u00ed' };
    }
  }).window.document;
  assert.match(d.querySelector('.rf-greeting-title').textContent, /, Ji\u0159\u00ed /);
  const name = d.querySelector('#rf-sidebar .rf-user-name');
  assert.equal(name.textContent, 'Ji\u0159\u00ed Nov\u00e1k');
  assert.equal(name.getAttribute('href'), '/users/1');
  assert.equal(d.querySelector('#rf-sidebar .rf-user .rf-av').textContent, 'JN');
});

test('greeting falls back to the gravatar title when the plugin is absent', () => {
  const d = loadPage('my_page', {
    before: (w) => {
      emailLogin(w);
      w.document.querySelector('.flyout-menu').insertAdjacentHTML('afterbegin',
        '<div class="flyout-menu__avatar"><a href="/users/1"><img class="gravatar avatar" title="Petr Svoboda" alt=""></a></div>');
    }
  }).window.document;
  assert.match(d.querySelector('.rf-greeting-title').textContent, /, Petr /);
  assert.equal(d.querySelector('#rf-sidebar .rf-user-name').textContent, 'Petr Svoboda');
});

test('email login without a name source greets by the capitalised local part', () => {
  const d = loadPage('my_page', { before: emailLogin }).window.document;
  assert.match(d.querySelector('.rf-greeting-title').textContent, /, Jiri /);
  assert.equal(d.querySelector('#rf-sidebar .rf-user-name').textContent, 'jiri.novak@example.com');
});

test('mobile flyout user link shows the full name, not the login', () => {
  const d = loadPage('my_page', {
    before: (w) => {
      emailLogin(w);
      w.RedmineFriendlySupportConfig = { currentUserName: 'Ji\u0159\u00ed Nov\u00e1k' };
      w.document.querySelector('.flyout-menu').insertAdjacentHTML('afterbegin',
        '<div class="flyout-menu__avatar"><a href="/users/1"><span class="avatar">JN</span></a><a class="user active" href="/users/1">jiri.novak@example.com</a></div>');
    }
  }).window.document;
  const a = d.querySelector('.flyout-menu__avatar a.user');
  assert.equal(a.textContent, 'Ji\u0159\u00ed Nov\u00e1k');
  assert.equal(a.getAttribute('href'), '/users/1');
});
