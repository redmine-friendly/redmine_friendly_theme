// Redmine 7 moved the user links to a dropdown in #top-menu and wrapped the top menu list.
// The fixture is the HTML of a real Redmine 7.0.4 issue list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPage } from './helpers.mjs';

const page = () => loadPage('issues_index_rm7', { url: 'http://localhost/projects/website-relaunch/issues' }).window.document;

test('Redmine 7: sidebar, project navigation and the New issue button are built', () => {
  const d = page();
  assert.ok(d.documentElement.classList.contains('rf-nav'));
  for (const s of ['#rf-sidebar', '#rf-projectnav', '#header a.rf-new-issue', '#rf-mobilebar', '.rf-slim-toggle']) assert.ok(d.querySelector(s), s);
});

test('Redmine 7: the full user name comes from the account menu and links to the profile', () => {
  const name = page().querySelector('.rf-user-name');
  assert.equal(name.textContent, 'Emma Clark');
  assert.equal(name.getAttribute('href'), '/users/5');
});

test('Redmine 7: the user links are account, sign out and help, without the avatar trigger and profile', () => {
  const links = [...page().querySelectorAll('.rf-user-links a')].map((a) => a.textContent.trim());
  assert.deepEqual(links, ['My account', 'Sign out', 'Help']);
});

test('Redmine 7: entries promoted by plugins stay in the main navigation under My page', () => {
  const d = page();
  const items = [...d.querySelectorAll('.rf-navlist .rf-nav-label')].map((a) => a.textContent.trim());
  assert.deepEqual(items.slice(0, 2), ['My page', 'My work']);
  assert.ok(![...d.querySelectorAll('.rf-nav-more a')].some((a) => /Profile|Sign out|My work/.test(a.textContent)));
});

test('signed-out styles do not depend only on #loggedas, which Redmine 7 removed', () => {
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.ok(!css.includes(':has(#loggedas)'));
  assert.ok(css.includes(':has(#loggedas, #account.dropdown)'));
});
