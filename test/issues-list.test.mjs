import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers.mjs';

test('chips row built from sidebar saved queries', () => {
  const d = loadPage('issues_index').window.document;
  const chips = d.querySelector('#content .rf-chips');
  assert.ok(chips);
  assert.equal(chips.nextElementSibling.id, 'query_form');
  const labels = [...chips.querySelectorAll('a')].map(a => a.textContent);
  assert.ok(labels.includes('Me ukoly'));
  assert.ok(chips.querySelector('a.rf-chip-active'), 'active saved query marked');
});

test('assignee cells get initials avatar', () => {
  const d = loadPage('issues_index').window.document;
  const av = d.querySelector('table.issues td.assigned_to .rf-av');
  assert.ok(av);
  assert.equal(av.textContent, 'MK');
});

test('click in the subject cell navigates to the issue', () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  const row = d.querySelector('tr#issue-579');
  let clicked = null;
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => { clicked = e.currentTarget.href; e.preventDefault(); });
  row.querySelector('td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.match(String(clicked), /\/issues\/579$/);
});

test('click on a link or checkbox does NOT trigger row navigation', () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  let navClicks = 0;
  d.querySelector('tr#issue-575 td.subject a').addEventListener('click', e => { navClicks++; e.preventDefault(); });
  d.querySelector('tr#issue-575 input[type=checkbox]').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  d.querySelector('tr#issue-575 td.id a').addEventListener('click', e => e.preventDefault());
  d.querySelector('tr#issue-575 td.id a').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.equal(navClicks, 0);
});

test('modifier-key click on a row does NOT trigger row navigation', () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  let navClicks = 0;
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', e => { navClicks++; e.preventDefault(); });
  d.querySelector('tr#issue-579 td.status').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, ctrlKey: true }));
  assert.equal(navClicks, 0);
});

test('due-soon parser tolerates both cz and iso formats', () => {
  const w = loadPage('issues_index').window;
  assert.equal(typeof w.RF.parseDueDate, 'function');
  assert.equal(w.RF.parseDueDate('04.09.2026').getTime(), new Date(2026, 8, 4).getTime());
  assert.equal(w.RF.parseDueDate('2026-09-04').getTime(), new Date(2026, 8, 4).getTime());
  assert.equal(w.RF.parseDueDate('nonsense'), null);
});

test('status cell carries data-rf-st for the CSS pill', () => {
  const d = loadPage('issues_index').window.document;
  assert.equal(d.querySelector('tr#issue-579 td.status').getAttribute('data-rf-st'), 'Novy');
});

test('every status cell in the issues-index table gets data-rf-st (attribute-keyed CSS pill covers the whole table)', () => {
  const d = loadPage('issues_index').window.document;
  const cells = [...d.querySelectorAll('#content table.list.issues tbody tr.issue td.status')];
  assert.ok(cells.length > 0, 'fixture has status cells to check');
  assert.ok(cells.every(td => td.hasAttribute('data-rf-st')), 'every status cell in the instrumented table carries data-rf-st');
});

test('the issuesList module is scoped to the issues index and skips My Page', () => {
  // issuesList is gated to controller-issues + action-index. My Page issue blocks are
  // instrumented by the myPage module instead (see my-page.test.mjs); issuesList must not run here.
  const w = loadPage('my_page').window;
  assert.equal(w.RF.modules.find(m => m.name === 'issuesList').status, 'skipped');
});

test('elevated priority becomes a pill next to the subject; normal is dropped', () => {
  const d = loadPage('issues_index').window.document;
  // #560 is priority-high in the fixture
  const high = d.querySelector('tr#issue-560 td.subject .rf-prio');
  assert.ok(high, 'no priority pill on the elevated row');
  assert.equal(high.textContent, 'Vysoka');
  // normal-priority rows get nothing
  assert.equal(d.querySelector('tr#issue-579 td.subject .rf-prio'), null,
    'normal priority should not be rendered');
});

test('assignee avatar carries the name so the hidden text stays reachable', () => {
  const d = loadPage('issues_index').window.document;
  const td = d.querySelector('tr#issue-579 td.assigned_to');
  assert.ok(td.classList.contains('rf-has-av'), 'cell not marked as carrying an avatar');
  assert.equal(td.querySelector('.rf-av').title, 'Martin Kral');
  // the core link (and its text) must survive - it is what screen readers read
  assert.ok(td.querySelector('a.user'), 'assignee link removed');
});


test('clicking outside the subject cell leaves the click to Redmine', () => {
  // Redmine selects a row on click (context menu, bulk edit). The theme must
  // not hijack that, or picking an issue out of the list becomes a fight.
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  let opened = 0;
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', (e) => {
    opened++;
    e.preventDefault();
  });
  for (const cell of ['td.status', 'td.assigned_to', 'td.due_date']) {
    const el = d.querySelector(`tr#issue-579 ${cell}`);
    if (!el) continue;
    el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  }
  assert.equal(opened, 0, 'a click outside the subject cell still opened the issue');
});

test('a click that ends a text selection does not navigate', () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  let opened = 0;
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', (e) => {
    opened++;
    e.preventDefault();
  });
  // pretend the user just drag-selected the subject text
  dom.window.getSelection = () => ({ toString: () => 'test dilci' });
  d.querySelector('tr#issue-579 td.subject')
    .dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.equal(opened, 0, 'navigated away while the user was selecting text');
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('inline mode: subject click opens drawer after a delay, double-click never', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  const table = d.querySelector('table.issues');
  table.setAttribute('data-rf-inline', '1');
  const nav = [];
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', (e) => { nav.push(e.detail); e.preventDefault(); });
  const cell = d.querySelector('tr#issue-579 td.subject');
  cell.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  assert.equal(nav.length, 0, 'nothing immediately');
  await wait(300);
  assert.equal(nav.length, 1, 'navigates once after the delay (no recursion)');
  nav.length = 0;
  cell.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  cell.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 }));
  await wait(300);
  assert.equal(nav.length, 0, 'double-click cancels');
});

test('inline mode: second click with a text selection still cancels', async () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  d.querySelector('table.issues').setAttribute('data-rf-inline', '1');
  const nav = [];
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', (e) => { nav.push(1); e.preventDefault(); });
  const cell = d.querySelector('tr#issue-579 td.subject');
  cell.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  const range = d.createRange(); range.selectNodeContents(cell);
  dom.window.getSelection().addRange(range);
  cell.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 }));
  await wait(300);
  assert.equal(nav.length, 0);
});

test('without inline mode the subject click is immediate (unchanged)', () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  let clicked = 0;
  d.querySelector('tr#issue-579 td.subject a').addEventListener('click', (e) => { clicked++; e.preventDefault(); });
  d.querySelector('tr#issue-579 td.subject').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.equal(clicked, 1);
});

test('rf:issue-row-updated re-decorates the row idempotently', () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  const tr = d.querySelector('tr#issue-579');
  const as = tr.querySelector('td.assigned_to');
  const fire = () => tr.dispatchEvent(new dom.window.CustomEvent('rf:issue-row-updated', { bubbles: true, detail: { field: 'x', issueId: '579' } }));
  fire(); fire();
  assert.equal(as.querySelectorAll('.rf-av').length, as.textContent.trim() ? 1 : 0);
  as.innerHTML = '<a class="user active" href="/users/9">Zed Zulu</a>';
  fire();
  assert.equal(as.querySelector('.rf-av').textContent, 'ZZ');
  as.innerHTML = '';
  fire();
  assert.equal(as.querySelectorAll('.rf-av').length, 0);
  assert.ok(!as.classList.contains('rf-has-av'));
  const st = tr.querySelector('td.status');
  st.textContent = 'Resolved';
  fire();
  assert.equal(st.getAttribute('data-rf-st'), 'Resolved');
  const due = tr.querySelector('td.due_date');
  const soon = new Date(); soon.setDate(soon.getDate() + 2);
  due.textContent = soon.toISOString().slice(0, 10);
  fire();
  assert.ok(tr.classList.contains('rf-due-soon'));
  due.textContent = '';
  fire();
  assert.ok(!tr.classList.contains('rf-due-soon'));
});

test('high priority badge is re-added once after a subject refresh', () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  const tr = d.querySelector('tr#issue-560');
  const subject = tr.querySelector('td.subject');
  assert.equal(subject.querySelectorAll('.rf-prio').length, 1);
  subject.innerHTML = '<a href="/issues/560">Renamed</a>';
  tr.dispatchEvent(new dom.window.CustomEvent('rf:issue-row-updated', { bubbles: true }));
  tr.dispatchEvent(new dom.window.CustomEvent('rf:issue-row-updated', { bubbles: true }));
  assert.equal(subject.querySelectorAll('.rf-prio').length, 1);
});

test('sidebar tag links (additional_tags) never become chips', () => {
  const d = loadPage('issues_index', {
    before: (w) => {
      const wrap = w.document.getElementById('sidebar-wrapper');
      wrap.querySelector('h3').nextElementSibling.remove();
      wrap.querySelector('h3').remove();
      wrap.insertAdjacentHTML('afterbegin', '<div class="sidebar-tags"><h3>Tags</h3><ul class="tags-cloud"><li><a href="/issues?f%5B%5D=tags&amp;op%5Btags%5D=%3D&amp;set_filter=1&amp;v%5Btags%5D%5B%5D=test">test</a></li></ul></div>');
    }
  }).window.document;
  const hrefs = [...d.querySelectorAll('#content .rf-chips a')].map(a => a.getAttribute('href'));
  assert.ok(!hrefs.some(h => /tags/.test(h)), 'no tag chip');
  assert.equal(hrefs.length, 2);
});

test('core "all issues" link still becomes the first chip', () => {
  const d = loadPage('issues_index').window.document;
  assert.equal(d.querySelector('#content .rf-chips a').getAttribute('href'), '/projects/it/issues?set_filter=1');
});
