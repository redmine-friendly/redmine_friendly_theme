import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers.mjs';

const DRAWER_CFG = {
  drawer: {
    enabled: true,
    urls: { showTemplate: '/friendly/issue_drawer/__ID__', toggleTemplate: '/x/__ID__/__ITEM__', issueTemplate: '/issues/__ID__' },
    i18n: { loading: 'Loading...', error: 'Error' }
  }
};

test('drawer module runs on My work so the plugin can open issues in it', async () => {
  const dom = loadPage('my_work');
  const w = dom.window;
  w.RedmineFriendlySupportConfig = DRAWER_CFG;
  const calls = [];
  w.fetch = (url) => { calls.push(url); return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('<div class="rf-drawer-inner"></div>') }); };
  assert.equal(w.RF.modules.find((x) => x.name === 'issueDrawer').status, 'ok');
  assert.equal(typeof w.RF.issueDrawer.open, 'function');
  w.RF.issueDrawer.open('579');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(calls.length, 1);
  assert.match(String(calls[0]), /\/friendly\/issue_drawer\/579$/);
});

test('drawer module stays off on unrelated pages', () => {
  const w = loadPage('login').window;
  assert.equal(w.RF.modules.find((x) => x.name === 'issueDrawer').status, 'skipped');
});
