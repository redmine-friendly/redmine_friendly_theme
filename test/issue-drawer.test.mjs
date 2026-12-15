import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPage } from './helpers.mjs';

const PANEL_HTML =
  '<div class="rf-drawer-inner" data-issue-id="579">' +
  '<button class="rf-drawer-close" aria-label="Close">x</button>' +
  '<h2 class="rf-drawer-title">Hello</h2>' +
  '<span class="rf-avatar" data-name="Martin Kral"></span>' +
  '</div>';

function withDrawerConfig(dom) {
  dom.window.RedmineFriendlySupportConfig = {
    drawer: {
      enabled: true,
      urls: {
        showTemplate: '/friendly/issue_drawer/__ID__',
        toggleTemplate: '/friendly/issue_drawer/__ID__/checklist/__ITEM__/toggle',
        issueTemplate: '/issues/__ID__'
      },
      i18n: { loading: 'Loading...', error: 'Error' }
    }
  };
}

function fakeFetch(dom, body) {
  const calls = [];
  dom.window.fetch = (url, opts) => {
    calls.push({ url, opts });
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(body) });
  };
  return calls;
}

test('clicking the subject LINK (not just the cell) opens the drawer', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withDrawerConfig(dom);
  const calls = fakeFetch(dom, PANEL_HTML);
  const link = d.querySelector('tr#issue-579 td.subject a');
  link.addEventListener('click', e => e.preventDefault()); // stop jsdom navigation
  link.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
  await new Promise(r => setTimeout(r, 0));
  assert.equal(calls.length, 1, 'clicking the subject link fetches the drawer panel');
  assert.match(calls[0].url, /\/friendly\/issue_drawer\/579$/);
  assert.equal(d.querySelector('#rf-drawer').classList.contains('rf-drawer-open'), true);
});

test('subject click opens the drawer and fetches the panel', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withDrawerConfig(dom);
  const calls = fakeFetch(dom, PANEL_HTML);
  // prevent real navigation
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/friendly\/issue_drawer\/579$/);
  assert.equal(calls[0].opts.credentials, 'same-origin', 'drawer fetch sends cookies');
  const panel = d.querySelector('.rf-drawer-panel .rf-drawer-inner');
  assert.ok(panel, 'panel injected');
  assert.equal(d.querySelector('#rf-drawer').classList.contains('rf-drawer-open'), true);
});

test('injected avatar placeholders get initials + color', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withDrawerConfig(dom);
  fakeFetch(dom, PANEL_HTML);
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  const av = d.querySelector('.rf-drawer-panel .rf-avatar[data-name="Martin Kral"]');
  assert.equal(av.textContent, 'MK');
  assert.ok(av.style.background, 'avatar has a color');
});

test('close button, Escape key, and overlay click all close the drawer', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withDrawerConfig(dom);
  fakeFetch(dom, PANEL_HTML);
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  const overlay = d.querySelector('#rf-drawer');

  function openDrawer() {
    d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
    return new Promise(r => setTimeout(r, 0));
  }

  await openDrawer();
  d.querySelector('.rf-drawer-close').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.equal(overlay.classList.contains('rf-drawer-open'), false, 'close button closes');

  await openDrawer();
  d.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(overlay.classList.contains('rf-drawer-open'), false, 'Escape key closes');

  await openDrawer();
  overlay.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.equal(overlay.classList.contains('rf-drawer-open'), false, 'clicking the overlay itself closes');
});

test('with the drawer disabled, row click still navigates (no fetch)', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  // no config -> feature off
  let navigated = false;
  const calls = fakeFetch(dom, PANEL_HTML);
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => { navigated = true; e.preventDefault(); });
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  assert.equal(navigated, true, 'native link click happened');
  assert.equal(calls.length, 0, 'no drawer fetch');
});

test('a stale (superseded) response does not overwrite a newer selection', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withDrawerConfig(dom);
  // First fetch never resolves until after the second; simulate out-of-order.
  const resolvers = [];
  dom.window.fetch = (url) => new Promise(res => resolvers.push(() => res({
    ok: true, status: 200,
    text: () => Promise.resolve('<div class="rf-drawer-inner" data-issue-id="' + url.match(/(\d+)$/)[1] + '">' + url.match(/(\d+)$/)[1] + '</div>')
  })));
  d.querySelectorAll('td.subject a').forEach(a => a.addEventListener('click', e => e.preventDefault()));
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  d.querySelector('tr#issue-575 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  // resolve the FIRST (stale) request last
  resolvers[1]();
  await new Promise(r => setTimeout(r, 0));
  resolvers[0]();
  await new Promise(r => setTimeout(r, 0));
  const inner = d.querySelector('.rf-drawer-panel .rf-drawer-inner');
  assert.equal(inner.getAttribute('data-issue-id'), '575', 'newer selection wins');
});

test('composer submit posts issue[notes] to core with method override and csrf', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  d.head.insertAdjacentHTML('beforeend', '<meta name="csrf-token" content="tok123">');
  dom.window.RedmineFriendlySupportConfig = {
    drawer: { enabled: true, urls: {
      showTemplate: '/friendly/issue_drawer/__ID__',
      toggleTemplate: '/friendly/issue_drawer/__ID__/checklist/__ITEM__/toggle',
      issueTemplate: '/issues/__ID__'
    }, i18n: { loading: 'L', error: 'E' } }
  };
  const composer = '<form class="rf-drawer-composer" data-update-url="/issues/579">' +
    '<input name="authenticity_token" value="ftok">' +
    '<textarea name="issue[notes]"></textarea>' +
    '<button type="submit" class="rf-drawer-send">Send</button></form>';
  const calls = [];
  let step = 0;
  dom.window.fetch = (url, opts) => {
    calls.push({ url, opts });
    // first = show; second = comment POST; third = show refresh
    const body = step === 0 ? '<div class="rf-drawer-inner" data-issue-id="579">' + composer + '</div>' : '<div class="rf-drawer-inner" data-issue-id="579">refreshed</div>';
    step++;
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(body) });
  };
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  const ta = d.querySelector('.rf-drawer-panel textarea[name="issue[notes]"]');
  ta.value = 'my note';
  d.querySelector('.rf-drawer-panel form.rf-drawer-composer').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 0));
  const post = calls[1];
  assert.match(post.url, /\/issues\/579$/);
  assert.equal(post.opts.method, 'POST');
  assert.equal(post.opts.headers['X-CSRF-Token'], 'tok123');
  assert.match(post.opts.headers['Content-Type'], /application\/x-www-form-urlencoded/);
  assert.match(post.opts.body, /_method=patch/);
  assert.match(post.opts.body, /issue%5Bnotes%5D=my\+note/);
});

test('empty comment does not post', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  d.head.insertAdjacentHTML('beforeend', '<meta name="csrf-token" content="tok">');
  dom.window.RedmineFriendlySupportConfig = { drawer: { enabled: true, urls: {
    showTemplate: '/friendly/issue_drawer/__ID__', toggleTemplate: '/x/__ID__/__ITEM__', issueTemplate: '/issues/__ID__'
  }, i18n: {} } };
  const composer = '<form class="rf-drawer-composer" data-update-url="/issues/579"><input name="authenticity_token" value="f"><textarea name="issue[notes]"></textarea><button type="submit">Send</button></form>';
  const calls = [];
  dom.window.fetch = (url) => { calls.push(url); return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('<div class="rf-drawer-inner">' + composer + '</div>') }); };
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  d.querySelector('.rf-drawer-panel form.rf-drawer-composer').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 0));
  assert.equal(calls.length, 1, 'only the initial show fetch; no empty POST');
});

test('checklist toggle posts to the plugin toggle url', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  d.head.insertAdjacentHTML('beforeend', '<meta name="csrf-token" content="tok">');
  dom.window.RedmineFriendlySupportConfig = { drawer: { enabled: true, urls: {
    showTemplate: '/friendly/issue_drawer/__ID__', toggleTemplate: '/friendly/issue_drawer/__ID__/checklist/__ITEM__/toggle', issueTemplate: '/issues/__ID__'
  }, i18n: {} } };
  const section = '<div class="rf-drawer-checklist" data-toggle-url-template="/friendly/issue_drawer/579/checklist/__ITEM__/toggle">' +
    '<label class="rf-check-item" data-item-id="42"><input type="checkbox" class="rf-check-toggle"></label></div>';
  const calls = [];
  let step = 0;
  dom.window.fetch = (url, opts) => {
    calls.push({ url, opts });
    const body = step === 0 ? '<div class="rf-drawer-inner" data-issue-id="579">' + section + '</div>' : section;
    step++;
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(body) });
  };
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  d.querySelector('.rf-drawer-panel .rf-check-toggle').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  const post = calls[1];
  assert.match(post.url, /\/friendly\/issue_drawer\/579\/checklist\/42\/toggle$/);
  assert.equal(post.opts.method, 'POST');
  assert.equal(post.opts.headers['X-CSRF-Token'], 'tok');
});

test('checklist toggle failure (403) reverts the checkbox and does not swap html', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  d.head.insertAdjacentHTML('beforeend', '<meta name="csrf-token" content="tok">');
  dom.window.RedmineFriendlySupportConfig = { drawer: { enabled: true, urls: {
    showTemplate: '/friendly/issue_drawer/__ID__', toggleTemplate: '/friendly/issue_drawer/__ID__/checklist/__ITEM__/toggle', issueTemplate: '/issues/__ID__'
  }, i18n: {} } };
  const section = '<div class="rf-drawer-checklist" data-toggle-url-template="/friendly/issue_drawer/579/checklist/__ITEM__/toggle">' +
    '<label class="rf-check-item" data-item-id="42"><input type="checkbox" class="rf-check-toggle"></label></div>';
  const calls = [];
  let step = 0;
  dom.window.fetch = (url, opts) => {
    calls.push({ url, opts });
    if (step === 0) {
      step++;
      return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('<div class="rf-drawer-inner" data-issue-id="579">' + section + '</div>') });
    }
    return Promise.resolve({ ok: false, status: 403, text: () => Promise.resolve('forbidden') });
  };
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  const box = d.querySelector('.rf-drawer-panel .rf-check-toggle');
  const before = box.checked;
  box.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  assert.equal(calls.length, 2, 'show fetch + failed toggle POST, no further fetch');
  assert.equal(box.checked, before, 'checkbox reverted to its pre-click state on a non-ok response');
  const host = d.querySelector('.rf-drawer-panel .rf-drawer-checklist');
  assert.ok(host, 'checklist section still present');
  assert.equal(host.textContent.includes('forbidden'), false, 'error body was not swapped into the checklist section');
  const alert = d.querySelector('.rf-drawer-panel .rf-drawer-alert[role=alert]');
  assert.ok(alert && alert.textContent.trim(), 'failed toggle must show a visible error');
  assert.ok(alert.closest('.rf-drawer-checklist'), 'toggle error must sit in the checklist section, next to what failed');
});

test('a non-ok show response renders the error branch, not the raw error page', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withDrawerConfig(dom);
  dom.window.fetch = () => Promise.resolve({
    ok: false, status: 404, text: () => Promise.resolve('<html>error page</html>')
  });
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  const panelHtml = d.querySelector('.rf-drawer-panel').innerHTML;
  assert.match(panelHtml, /rf-drawer-error/, 'error branch rendered');
  assert.match(panelHtml, /Error/, 'configured i18n.error text shown');
  assert.equal(panelHtml.includes('error page'), false, 'raw error page body must not be injected');
});

test('checklist toggle keeps working for the second item after a re-render (delegation)', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  d.head.insertAdjacentHTML('beforeend', '<meta name="csrf-token" content="tok">');
  dom.window.RedmineFriendlySupportConfig = { drawer: { enabled: true, urls: {
    showTemplate: '/friendly/issue_drawer/__ID__', toggleTemplate: '/friendly/issue_drawer/__ID__/checklist/__ITEM__/toggle', issueTemplate: '/issues/__ID__'
  }, i18n: {} } };
  const section = '<div class="rf-drawer-checklist" data-toggle-url-template="/friendly/issue_drawer/579/checklist/__ITEM__/toggle">' +
    '<label class="rf-check-item" data-item-id="42"><input type="checkbox" class="rf-check-toggle"></label>' +
    '<label class="rf-check-item" data-item-id="43"><input type="checkbox" class="rf-check-toggle"></label>' +
    '</div>';
  const calls = [];
  let step = 0;
  dom.window.fetch = (url, opts) => {
    calls.push({ url, opts });
    const body = step === 0 ? '<div class="rf-drawer-inner" data-issue-id="579">' + section + '</div>' : section;
    step++;
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(body) });
  };
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));

  d.querySelectorAll('.rf-drawer-panel .rf-check-toggle')[0]
    .dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  assert.equal(calls.length, 2, 'first toggle posts');
  assert.match(calls[1].url, /checklist\/42\/toggle$/, 'first toggle hits item A url');

  // The section was swapped in wholesale; these are new DOM nodes.
  d.querySelectorAll('.rf-drawer-panel .rf-check-toggle')[1]
    .dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  assert.equal(calls.length, 3, 'second toggle (on the re-rendered section) also posts');
  assert.match(calls[2].url, /checklist\/43\/toggle$/, 'second toggle hits item B url');
});

test('comment submit failure (422) does not refresh and keeps the typed note', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  d.head.insertAdjacentHTML('beforeend', '<meta name="csrf-token" content="tok123">');
  dom.window.RedmineFriendlySupportConfig = {
    drawer: { enabled: true, urls: {
      showTemplate: '/friendly/issue_drawer/__ID__',
      toggleTemplate: '/friendly/issue_drawer/__ID__/checklist/__ITEM__/toggle',
      issueTemplate: '/issues/__ID__'
    }, i18n: { loading: 'L', error: 'E' } }
  };
  const composer = '<form class="rf-drawer-composer" data-update-url="/issues/579">' +
    '<input name="authenticity_token" value="ftok">' +
    '<textarea name="issue[notes]"></textarea>' +
    '<button type="submit" class="rf-drawer-send">Send</button></form>';
  const calls = [];
  let step = 0;
  dom.window.fetch = (url, opts) => {
    calls.push({ url, opts });
    if (step === 0) {
      step++;
      return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('<div class="rf-drawer-inner" data-issue-id="579">' + composer + '</div>') });
    }
    return Promise.resolve({ ok: false, status: 422, text: () => Promise.resolve('err') });
  };
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  const ta = d.querySelector('.rf-drawer-panel textarea[name="issue[notes]"]');
  ta.value = 'my note';
  d.querySelector('.rf-drawer-panel form.rf-drawer-composer').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 0));
  assert.equal(calls.length, 2, 'only the initial show fetch and the failed POST; no refresh fetch');
  assert.equal(ta.value, 'my note', 'typed note preserved so the user can retry');
  const alert = d.querySelector('.rf-drawer-panel .rf-drawer-alert[role=alert]');
  assert.ok(alert && alert.textContent.trim(), 'failed comment must show a visible error');
  assert.ok(alert.compareDocumentPosition(d.querySelector('.rf-drawer-composer')) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING, 'error sits right above the composer');
});

test('comment submit network failure shows the error once, with the i18n text', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  dom.window.RedmineFriendlySupportConfig = { drawer: { enabled: true, urls: {
    showTemplate: '/friendly/issue_drawer/__ID__', toggleTemplate: '/x/__ID__/__ITEM__', issueTemplate: '/issues/__ID__'
  }, i18n: { saveError: 'Ulozeni selhalo' } } };
  const composer = '<form class="rf-drawer-composer" data-update-url="/issues/579"><textarea name="issue[notes]"></textarea><button type="submit">Send</button></form>';
  let step = 0;
  dom.window.fetch = () => step++ === 0
    ? Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('<div class="rf-drawer-inner">' + composer + '</div>') })
    : Promise.reject(new Error('offline'));
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  d.querySelector('.rf-drawer-panel textarea').value = 'x';
  for (let i = 0; i < 2; i++) {
    d.querySelector('.rf-drawer-panel form.rf-drawer-composer').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 0));
  }
  const alerts = d.querySelectorAll('.rf-drawer-panel .rf-drawer-alert');
  assert.equal(alerts.length, 1, 'repeated failures reuse one alert');
  assert.equal(alerts[0].textContent, 'Ulozeni selhalo');
});

const DESC_PANEL =
  '<div class="rf-drawer-inner" data-issue-id="579">' +
  '<div class="rf-drawer-scroll">' +
  '<div class="rf-drawer-desc">line1 line2 line3 line4 line5</div>' +
  '</div></div>';

function withClampConfig(dom) {
  dom.window.RedmineFriendlySupportConfig = {
    drawer: {
      enabled: true,
      urls: { showTemplate: '/friendly/issue_drawer/__ID__', toggleTemplate: '/x/__ID__/__ITEM__', issueTemplate: '/issues/__ID__' },
      i18n: { loading: 'L', error: 'E', showMore: 'Show more', showLess: 'Show less' }
    }
  };
}

test('a description that fits within the clamp gets no toggle', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withClampConfig(dom);
  fakeFetch(dom, DESC_PANEL); // jsdom reports scrollHeight/clientHeight 0 -> fits
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  assert.equal(d.querySelector('.rf-drawer-panel .rf-clamp-toggle'), null, 'no toggle when content fits');
  assert.equal(d.querySelector('.rf-drawer-desc').classList.contains('rf-clamp'), false, 'clamp class removed when it fits');
});

test('an overflowing description gets a show-more/less toggle', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withClampConfig(dom);
  // Simulate a clamped box that hides content: scrollHeight > clientHeight.
  Object.defineProperty(dom.window.HTMLElement.prototype, 'scrollHeight', { configurable: true, get() { return this.classList && this.classList.contains('rf-clamp') ? 100 : 0; } });
  Object.defineProperty(dom.window.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return 0; } });
  fakeFetch(dom, DESC_PANEL);
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  const desc = d.querySelector('.rf-drawer-desc');
  const toggle = d.querySelector('.rf-drawer-panel .rf-clamp-toggle');
  assert.ok(toggle, 'toggle added when content overflows');
  assert.equal(desc.classList.contains('rf-clamp'), true);
  assert.equal(toggle.textContent, 'Show more');
  toggle.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.equal(desc.classList.contains('rf-clamp-open'), true, 'expands on click');
  assert.equal(toggle.textContent, 'Show less');
  toggle.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.equal(desc.classList.contains('rf-clamp-open'), false, 'collapses again');
  assert.equal(toggle.textContent, 'Show more');
});

test('drawer comment times read as Czech relative time, exact time kept in the tooltip', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withDrawerConfig(dom);
  const now = Date.now();
  const iso = (ms) => new Date(now - ms).toISOString();
  const cases = [
    [20e3, 'právě teď'],
    [60e3, 'před minutou'],
    [5 * 60e3, 'před 5 minutami'],
    [3600e3, 'před hodinou'],
    [3 * 3600e3, 'před 3 hodinami'],
    [3 * 864e5, 'před 3 dny'],
  ];
  const journals = cases.map(([ms], i) =>
    `<div class="rf-journal"><div class="rf-journal-body"><div class="rf-journal-meta"><span class="rf-journal-author">A</span> <span class="rf-journal-time"><time id="t${i}" datetime="${iso(ms)}">September 29, 2026 07:17</time></span></div></div></div>`).join('');
  fakeFetch(dom, '<div class="rf-drawer-inner">' + journals + '<time id="old" datetime="2020-01-02T10:00:00Z">x</time></div>');
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 0));
  cases.forEach(([, want], i) => {
    const t = d.getElementById('t' + i);
    assert.equal(t.textContent, want);
    assert.equal(t.title, 'September 29, 2026 07:17', 'exact time must stay available');
  });
  assert.equal(d.getElementById('old').textContent, 'x', 'only journal times are rewritten');
});

test('drawer comment bubble matches the issue-page bubble', () => {
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  const rule = /\.rf-journal-body \{[^}]*\}/.exec(css)[0];
  for (const decl of ['border: 1px solid var(--rf-border-inner)', 'border-radius: 0 12px 12px 12px', 'padding: 10px 14px']) {
    assert.ok(rule.includes(decl), `drawer bubble lacks ${decl}`);
  }
  assert.match(css, /\.rf-journal-time::before \{[^}]*content: "\\00b7\\00a0"/, "separator needs a non-breaking space (a plain space after a CSS escape is swallowed)");
});

const tick = () => new Promise(r => setTimeout(r, 0));

async function openWith(body) {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withDrawerConfig(dom);
  const calls = fakeFetch(dom, body);
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await tick();
  return { dom, d, calls, overlay: d.querySelector('#rf-drawer'), panel: d.querySelector('.rf-drawer-panel') };
}

test('before-replace guard: close button, Escape and overlay click honor preventDefault', async () => {
  const { dom, d, overlay, panel } = await openWith(PANEL_HTML);
  const kinds = [];
  let prevent = true;
  overlay.addEventListener('rf:drawer-before-replace', e => { kinds.push(e.detail.kind); if (prevent) e.preventDefault(); });
  const closers = [
    () => panel.querySelector('.rf-drawer-close').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })),
    () => d.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
    () => overlay.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  ];
  closers.forEach(f => { f(); assert.equal(overlay.classList.contains('rf-drawer-open'), true, 'kept open'); });
  assert.deepEqual(kinds, ['close', 'close', 'close']);
  prevent = false;
  closers[0]();
  assert.equal(overlay.classList.contains('rf-drawer-open'), false);
});

test('before-replace guard on open of another issue while open', async () => {
  const { dom, d, calls, overlay, panel } = await openWith(PANEL_HTML);
  const kinds = [];
  overlay.addEventListener('rf:drawer-before-replace', e => { kinds.push(e.detail.kind); e.preventDefault(); });
  const before = panel.innerHTML;
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await tick();
  assert.deepEqual(kinds, ['open']);
  assert.equal(calls.length, 1, 'no new fetch');
  assert.equal(panel.innerHTML, before);
});

test('comment success with a preventing listener clears textarea and does not refetch', async () => {
  const composer = '<form class="rf-drawer-composer" data-update-url="/issues/579"><textarea name="issue[notes]"></textarea></form>';
  const { dom, d, calls, overlay, panel } = await openWith('<div class="rf-drawer-inner">' + composer + '</div>');
  const kinds = [];
  overlay.addEventListener('rf:drawer-before-replace', e => { kinds.push(e.detail.kind); e.preventDefault(); });
  const ta = panel.querySelector('textarea');
  ta.value = 'note';
  panel.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(); await tick();
  assert.equal(calls.length, 2, 'show + comment POST only');
  assert.deepEqual(kinds, ['refresh']);
  assert.equal(panel.querySelector('textarea').value, '');
});

test('rf:drawer-loaded fires once, after avatars are filled', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withDrawerConfig(dom);
  fakeFetch(dom, PANEL_HTML);
  const seen = [];
  d.addEventListener('rf:drawer-loaded', () => seen.push(d.querySelector('.rf-drawer-panel .rf-avatar').textContent));
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await tick();
  assert.deepEqual(seen, ['MK']);
});

test('rf:drawer-reload refetches only for the open issue', async () => {
  const { dom, d, calls } = await openWith(PANEL_HTML);
  d.dispatchEvent(new dom.window.CustomEvent('rf:drawer-reload', { detail: { issueId: 999 } }));
  await tick();
  assert.equal(calls.length, 1);
  d.dispatchEvent(new dom.window.CustomEvent('rf:drawer-reload', { detail: { issueId: '579' } }));
  await tick();
  assert.equal(calls.length, 2);
});

test('rf:issue-updated during an in-flight fetch triggers one more fetch', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withDrawerConfig(dom);
  const calls = [];
  let release;
  dom.window.fetch = (url) => {
    calls.push(url);
    const gate = calls.length === 1 ? new Promise(r => { release = r; }) : Promise.resolve();
    return gate.then(() => ({ ok: true, status: 200, text: () => Promise.resolve(PANEL_HTML) }));
  };
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await tick();
  d.dispatchEvent(new dom.window.CustomEvent('rf:issue-updated', { detail: { issueId: 579 } }));
  release();
  await tick(); await tick(); await tick();
  assert.equal(calls.length, 2);
  await tick(); await tick();
  assert.equal(calls.length, 2, 'only once more');
});

test('a failed fetch clears the pending reload (no extra fetch on the next open)', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withDrawerConfig(dom);
  const calls = [];
  let release;
  dom.window.fetch = (url) => {
    calls.push(url);
    if (calls.length === 1) return new Promise(r => { release = r; }).then(() => ({ ok: false, status: 500, text: () => Promise.resolve('') }));
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(PANEL_HTML) });
  };
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await tick();
  d.dispatchEvent(new dom.window.CustomEvent('rf:issue-updated', { detail: { issueId: 579 } }));
  release();
  await tick(); await tick(); await tick();
  assert.equal(calls.length, 1);
  assert.ok(d.querySelector('.rf-drawer-panel .rf-drawer-error'));
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await tick(); await tick(); await tick(); await tick();
  assert.equal(calls.length, 2, 'no stale reload after the failed fetch');
});

test('a new load clears a pending reload from a superseded fetch', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withDrawerConfig(dom);
  const calls = [];
  const gates = [];
  dom.window.fetch = (url) => {
    calls.push(url);
    return new Promise(r => { gates.push(r); }).then(() => ({ ok: true, status: 200, text: () => Promise.resolve(PANEL_HTML) }));
  };
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await tick();
  d.dispatchEvent(new dom.window.CustomEvent('rf:issue-updated', { detail: { issueId: 579 } }));
  d.dispatchEvent(new dom.window.CustomEvent('rf:drawer-reload', { detail: { issueId: 579 } }));
  await tick();
  assert.equal(calls.length, 2);
  gates[0](); gates[1]();
  await tick(); await tick(); await tick(); await tick();
  assert.equal(calls.length, 2, 'the fresh load already reflects the update');
});

test('rf:drawer-field-updated fills avatars of a replaced slot once', async () => {
  const { dom, panel } = await openWith(PANEL_HTML);
  panel.insertAdjacentHTML('beforeend', '<div class="rf-drawer-card-value" data-rf-slot="assigned_to_id"><span class="rf-avatar" data-name="Zed Zulu"> </span></div>');
  const slot = panel.lastElementChild;
  slot.dispatchEvent(new dom.window.CustomEvent('rf:drawer-field-updated', { bubbles: true }));
  slot.dispatchEvent(new dom.window.CustomEvent('rf:drawer-field-updated', { bubbles: true }));
  assert.equal(slot.querySelector('.rf-avatar').textContent, 'ZZ');
});

test('rf:drawer-field-updated on a description slot does not duplicate clamp toggles', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  withClampConfig(dom);
  Object.defineProperty(dom.window.HTMLElement.prototype, 'scrollHeight', { configurable: true, get() { return this.classList && this.classList.contains('rf-clamp') ? 100 : 0; } });
  Object.defineProperty(dom.window.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return 0; } });
  fakeFetch(dom, '<div class="rf-drawer-inner"><div class="rf-drawer-desc-field" data-rf-slot="description"><div class="rf-drawer-desc">x</div></div><div class="rf-journal-notes">n</div></div>');
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await tick();
  const panel = d.querySelector('.rf-drawer-panel');
  const slot = panel.querySelector('.rf-drawer-desc-field');
  slot.dispatchEvent(new dom.window.CustomEvent('rf:drawer-field-updated', { bubbles: true }));
  slot.dispatchEvent(new dom.window.CustomEvent('rf:drawer-field-updated', { bubbles: true }));
  assert.equal(slot.querySelectorAll('.rf-clamp-toggle').length, 1);
  assert.equal(panel.querySelectorAll('.rf-clamp-toggle').length, 2, 'journal keeps its own toggle');
});
