import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { loadPage } from './helpers.mjs';

test('builds sidebar with primary nav cloned from core menus', () => {
  const d = loadPage('issues_index').window.document;
  const sb = d.querySelector('#rf-sidebar');
  assert.ok(sb, 'sidebar exists');
  assert.equal(sb.parentElement.id, 'wrapper');
  assert.equal(sb, d.querySelector('#wrapper').firstElementChild);
  const hrefs = [...sb.querySelectorAll('.rf-navlist a')].map(a => a.getAttribute('href'));
  assert.ok(hrefs.includes('/my/page'), 'my page');
  assert.ok(hrefs.includes('/issues'), 'global issues');
  assert.ok(hrefs.includes('/issues/calendar'), 'calendar');
  assert.ok(hrefs.includes('/projects'), 'projects');
  assert.ok(d.documentElement.classList.contains('rf-nav'), 'gate class set');
});

test('logout stays reachable in the sidebar user block', () => {
  const d = loadPage('issues_index').window.document;
  assert.ok(d.querySelector('#rf-sidebar .rf-user a.logout'), 'cloned logout link');
});

test('project selection belongs to chips; global sidebar uses the current route', () => {
  const d = loadPage('issues_index', { url: 'http://localhost/projects/it/issues' }).window.document;
  assert.equal(d.querySelector('#rf-sidebar .rf-navlist a.rf-active'), null);
  assert.equal(d.querySelector('#rf-projectnav a.rf-active').getAttribute('href'), '/projects/it/issues');
});

test('topbar gets a new-issue button when core offers one', () => {
  const d = loadPage('issues_index').window.document;
  const btn = d.querySelector('#header a.rf-btn-new');
  assert.ok(btn);
  assert.equal(btn.getAttribute('href'), '/projects/it/issues/new');
});

test('nav list class does not collide with the html gate class', () => {
  const d = loadPage('issues_index').window.document;
  assert.ok(d.querySelector('html.rf-nav'), 'gate class on <html>');
  assert.ok(d.querySelector('#rf-sidebar nav.rf-navlist'), 'nav element carries the renamed list class, not rf-nav');
});

test('sidebar clones are invisible to document-wide plugin selectors on core menu classes', () => {
  // additionals injects its help submenu from a body-bottom snippet:
  //   $('a.help').parent().append('<ul class="menu-children">...</ul>')
  // That selector is document-wide, so a clone that still carries the core
  // `help` class gets the submenu dumped into our sidebar user block.
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  const sb = d.querySelector('#rf-sidebar');

  assert.equal(sb.querySelector('a.help'), null, 'cloned help link still matches a.help');

  // The link itself must survive, pointing where core pointed it.
  const help = [...sb.querySelectorAll('.rf-user-link')]
    .find((a) => a.getAttribute('href') === 'https://www.redmine.org/guide');
  assert.ok(help, 'help link missing from the sidebar user block');
  // Classes we rely on ourselves must NOT be stripped.
  assert.ok(sb.querySelector('a.logout'), 'logout clone lost its class');

  // Replay what additionals does and prove nothing lands in the sidebar.
  for (const a of d.querySelectorAll('a.help')) {
    const ul = d.createElement('ul');
    ul.className = 'menu-children';
    a.parentNode.appendChild(ul);
  }
  assert.equal(
    sb.querySelector('ul.menu-children'),
    null,
    'plugin submenu landed inside the sidebar'
  );
});

test('login page (no menus): no sidebar, no gate class, page intact', () => {
  const d = loadPage('login').window.document;
  assert.equal(d.querySelector('#rf-sidebar'), null);
  assert.ok(!d.documentElement.classList.contains('rf-nav'));
  assert.ok(d.querySelector('#login-form'));
});

test('anonymous account page: header title gets the brand mark', () => {
  const d = loadPage('login').window.document;
  const mark = d.querySelector('#header h1 .rf-brand-mark');
  assert.ok(mark, 'brand mark inserted');
  assert.equal(mark.textContent, 'I');
  assert.equal(d.querySelector('#header h1').textContent.replace(mark.textContent, '').trim(), 'IT');
});

test('logged-in pages get no header brand mark', () => {
  const d = loadPage('issues_index').window.document;
  assert.equal(d.querySelector('#header h1 .rf-brand-mark'), null);
});

test('help submenu becomes its own sidebar section once the plugin fills it', async () => {
  // additionals turns the help entry into an icon-only anchor to '#' and fills
  // its submenu from a body-bottom handler that runs after ours, so the theme
  // has to pick the items up on the next task.
  const dom = loadPage('issues_index');
  const d = dom.window.document;

  // Replay the plugin: submenu injected next to the core help link.
  const coreHelp = d.querySelector('#top-menu a.help');
  const ul = d.createElement('ul');
  ul.className = 'menu-children';
  ul.innerHTML =
    '<li><a class="help_item_agile external" href="https://www.redmineup.com/pages/help/agile">Redmine Agile</a></li>' +
    '<li><hr></li>' +
    '<li><a class="help_item_macros" href="/help/macros">Redmine Makra</a></li>';
  coreHelp.parentNode.appendChild(ul);

  await new Promise((r) => setTimeout(r, 0));

  const details = d.querySelector('#rf-sidebar details.rf-help');
  assert.ok(details, 'help section not built');
  assert.equal(d.querySelector('#rf-sidebar .rf-help-link'), null, 'dead help anchor left in place');
  assert.ok(!details.open, 'help section should start collapsed');

  const summary = details.querySelector('summary');
  assert.ok((summary.getAttribute('aria-label') || '').trim(), 'help disclosure has no accessible name');

  const items = [...details.querySelectorAll('.rf-help-items a')];
  assert.equal(items.length, 2, 'expected the two real links, separators skipped');
  assert.deepEqual(items.map((a) => a.textContent), ['Redmine Agile', 'Redmine Makra']);
  assert.equal(items[0].getAttribute('href'), 'https://www.redmineup.com/pages/help/agile');
});

test('without the plugin submenu the plain help link is left alone', async () => {
  const d = loadPage('issues_index').window.document;
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(d.querySelector('#rf-sidebar details.rf-help'), null, 'built an empty help section');
  const link = d.querySelector('#rf-sidebar .rf-help-link');
  assert.ok(link, 'plain help link disappeared');
  assert.equal(link.getAttribute('href'), 'https://www.redmine.org/guide');
});

test('admin page: menu entries this instance offers are not dropped', async () => {
  // Real instance top menu: home/projects/contacts/deals/custom_link/questions,
  // no my_page at all, and no #main-menu on admin pages. The curated primary
  // list only matches "projects" there, so everything else must still reach
  // the sidebar instead of being silently dropped.
  const d = loadPage('admin').window.document;
  const sb = d.querySelector('#rf-sidebar');
  assert.ok(sb, 'sidebar not built on admin page');

  const hrefs = [...sb.querySelectorAll('.rf-navlist a, .rf-nav-more a')].map((a) =>
    a.getAttribute('href')
  );
  assert.ok(hrefs.includes('/projects'), 'projects missing');
  assert.equal(sb.querySelector('a.rf-brand').getAttribute('href'), '/', 'home moved off the brand');
  for (const href of ['/contacts', '/questions']) {
    assert.ok(hrefs.includes(href), `instance menu entry ${href} was dropped`);
  }
  // administration and help belong to the user block, not the nav
  assert.ok(!hrefs.includes('/admin'), 'administration leaked into the nav');
  assert.ok(sb.querySelector('.rf-user-links a.administration'), 'administration missing from user block');
});

test('an entry present in both menus appears once', () => {
  // On global pages the application menu repeats :projects, which the top menu
  // also carries - the sidebar listed it twice before the dedupe.
  const d = loadPage('projects').window.document;
  const sb = d.querySelector('#rf-sidebar');
  const hrefs = [...sb.querySelectorAll('.rf-navlist a, .rf-nav-more a')].map((a) =>
    a.getAttribute('href')
  );
  const dupes = hrefs.filter((h, i) => hrefs.indexOf(h) !== i);
  assert.deepEqual(dupes, [], `duplicated sidebar entries: ${dupes.join(', ')}`);
});


test('the "+" submenu is not flattened into the sidebar', () => {
  // Core renders the new-object button as <a class="new-object">+</a> plus a
  // <ul class="menu-children"> of "Novy ukol / Pridat cas / ..." links. A
  // descendant selector pulled every one of them into the nav.
  const d = loadPage('issues_index').window.document;
  const sb = d.querySelector('#rf-sidebar');
  const hrefs = [...sb.querySelectorAll('.rf-navlist a, .rf-nav-more a')].map((a) =>
    a.getAttribute('href')
  );
  for (const href of ['/projects/it/time_entries/new', '/projects/it/news/new']) {
    assert.ok(!hrefs.includes(href), `submenu entry ${href} leaked into the sidebar`);
  }
  assert.ok(!hrefs.includes('#'), 'the "+" trigger itself became a nav entry');
  // it still feeds the topbar button
  assert.equal(
    d.querySelector('#header a.rf-btn-new').getAttribute('href'),
    '/projects/it/issues/new'
  );
});

test('brand links to the start page instead of burying it in the menu', () => {
  const d = loadPage('issues_index').window.document;
  const brand = d.querySelector('#rf-sidebar a.rf-brand');
  assert.ok(brand, 'brand is not a link');
  assert.equal(brand.getAttribute('href'), '/');
  assert.equal(brand.title, 'Uvodni', 'brand lost the start page label');
  assert.ok(brand.querySelector('.rf-brand-name'), 'brand lost the instance name');
  const hrefs = [...d.querySelectorAll('#rf-sidebar .rf-navlist a, #rf-sidebar .rf-nav-more a')]
    .map((a) => a.getAttribute('href'));
  assert.ok(!hrefs.includes('/'), 'start page repeated in the nav list');
});


test('the rest of the "+" menu becomes a topbar dropdown', () => {
  // #main-menu is hidden by the theme, so New category / New version / Log time
  // would otherwise be unreachable.
  const d = loadPage('issues_index').window.document;
  const details = d.querySelector('#header details.rf-new');
  assert.ok(details, 'no "+" dropdown in the topbar');
  assert.ok(!details.open, 'dropdown should start closed');
  assert.ok(
    (details.querySelector('summary').getAttribute('aria-label') || '').trim(),
    'dropdown has no accessible name'
  );

  const hrefs = [...details.querySelectorAll('.rf-new-item')].map((a) => a.getAttribute('href'));
  for (const href of [
    '/projects/it/issue_categories/new',
    '/projects/it/versions/new',
    '/projects/it/time_entries/new'
  ]) {
    assert.ok(hrefs.includes(href), `${href} missing from the dropdown`);
  }
  // the full-form item (below) reuses the same href as the topbar button, but
  // it is our own deliberate entry - core's own "Novy ukol" menu-children
  // link must still be deduped against it, so that href appears exactly once.
  assert.equal(
    hrefs.filter((h) => h === '/projects/it/issues/new').length,
    1,
    'full-form link should appear exactly once, not duplicated with core\'s own menu entry'
  );
  assert.equal(
    d.querySelector('#header a.rf-btn-new').getAttribute('href'),
    '/projects/it/issues/new'
  );
  // the dropdown sits right after the button
  assert.equal(d.querySelector('#header a.rf-btn-new').nextElementSibling, details);
});

test('"+" menu leads with a direct link to the full new-issue form', () => {
  // The topbar "+" button opens the quick-issue popup once the support
  // plugin is installed (it hijacks clicks on a.rf-new-issue), so this
  // dropdown item is the only remaining direct path to the full form.
  const d = loadPage('issues_index').window.document;
  const details = d.querySelector('#header details.rf-new');
  assert.ok(details, 'no "+" dropdown in the topbar');
  const first = details.querySelector('.rf-new-items > :first-child');
  assert.ok(first, 'dropdown has no items');
  assert.equal(first.getAttribute('href'), '/projects/it/issues/new');
  assert.equal(first.textContent.trim(), 'Novy ukol', 'full-form item should carry core\'s localized label');
  assert.ok(first.classList.contains('rf-new-item'), 'full-form item does not match native item markup');
});

test('new-issue button also appears where core offers no link (cached label)', () => {
  // The link exists only on issue lists and in the project "+" menu; the button
  // must still be there on My page, admin, calendar...
  const first = loadPage('issues_index').window;      // caches the label
  const cached = first.localStorage.getItem('rf.newIssueLabel.cs');
  assert.equal(cached, 'Novy ukol', 'label not cached from the core link');

  // jsdom gives every page its own localStorage, so hand the cache over
  const dom = loadPage('admin', { storage: { 'rf.newIssueLabel.cs': cached } });
  const d = dom.window.document;
  const btn = d.querySelector('#header a.rf-btn-new');
  assert.ok(btn, 'no new-issue button on a page without a core link');
  assert.equal(btn.getAttribute('href'), '/issues/new', 'should use the global route');
  assert.equal(btn.textContent.trim(), 'Novy ukol', 'label lost its translation');
});

test('content width is a per-browser preference', () => {
  const dom = loadPage('issues_index');
  const d = dom.window.document;
  const btn = d.querySelector('#header button.rf-width-toggle');
  assert.ok(btn, 'no width toggle in the topbar');
  assert.equal(btn.getAttribute('aria-pressed'), 'false', 'should start at the capped width');
  assert.ok((btn.getAttribute('aria-label') || '').trim(), 'toggle has no accessible name');

  btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.ok(d.documentElement.classList.contains('rf-wide'), 'full width not applied');
  assert.equal(btn.getAttribute('aria-pressed'), 'true');
  assert.equal(dom.window.localStorage.getItem('rf.wide'), '1', 'preference not stored');

  btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.ok(!d.documentElement.classList.contains('rf-wide'), 'not switched back');
  assert.equal(dom.window.localStorage.getItem('rf.wide'), '0');
});

test('a stored full-width preference is applied before paint', () => {
  // set in the synchronous head script, so the page never jumps
  const d = loadPage('issues_index', { storage: { 'rf.wide': '1' } }).window.document;
  assert.ok(d.documentElement.classList.contains('rf-wide'), 'preference not restored');
  assert.equal(
    d.querySelector('#header button.rf-width-toggle').getAttribute('aria-pressed'),
    'true'
  );
});

test('topbar search becomes one clean field with an icon and a placeholder', () => {
  const d = loadPage('issue_edit').window.document;
  const qs = d.querySelector('#quick-search');
  assert.ok(qs.querySelector('svg.rf-search-icon'), 'search icon not added');
  const input = qs.querySelector('#q');
  assert.match(input.getAttribute('placeholder') || '', /projekt/, 'placeholder not set');
});

test('topbar search placeholder follows the page language', () => {
  const html = readFileSync(new URL('./fixtures/issue_edit.html', import.meta.url), 'utf8').replace('<html lang="cs">', '<html lang="en">');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only' });
  dom.window.eval(readFileSync(new URL('../javascripts/theme.js', import.meta.url), 'utf8'));
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  const input = dom.window.document.querySelector('#quick-search #q');
  assert.match(input.getAttribute('placeholder') || '', /^Search issue or project/, 'English page must get an English placeholder');
});

test('the separate project-jump switcher is hidden (projects live in the sidebar)', () => {
  // render_project_jump_box is a div#project-jump.drdn, not a <select>, so the
  // old `#quick-search select{display:none}` never hid it.
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(css, /#project-jump[^{]*\{[^}]*display:\s*none/, 'project-jump not hidden');
});

test('the search field is flattened into the pill (no inner box)', () => {
  // Core's #quick-search #q (two ids) draws a border + 3px radius inside the
  // pill and caps the width at 130px; the theme must beat that specificity and
  // strip it, or the double box and cut-off placeholder come back.
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  const rule = css.match(/#quick-search #q \{[^}]*\}/);
  assert.ok(rule, '#quick-search #q rule missing (needed to beat core specificity)');
  assert.match(rule[0], /border:\s*0/, 'inner border not removed');
  assert.match(rule[0], /border-radius:\s*0/, 'inner rounding not removed');
});

test('primary nav stays full off-project (My page) with global hrefs', () => {
  // Core only renders the project menu inside a project, so off-project the
  // sidebar used to collapse to a couple of items. The theme must still show
  // the full primary nav, pointing at the global views.
  const d = loadPage('my_page').window.document;
  const nav = d.querySelector('#rf-sidebar nav.rf-navlist');
  const hrefs = [...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'));
  for (const h of ['/my/page', '/issues', '/issues/calendar', '/issues/gantt', '/projects']) {
    assert.ok(hrefs.includes(h), `off-project nav missing ${h}`);
  }
  // project-only entries (kanban, project overview) have no global route
  assert.ok(!hrefs.some((h) => /^\/projects\/[^/]+$/.test(h)), 'project overview leaked off-project');
});

test('a support link duplicated across both menus appears once', () => {
  // The same "Pomoc & Podpora" custom link can sit in the project menu and the
  // top menu with different hrefs; the href dedupe misses it, the label dedupe
  // catches it.
  const d = loadPage('issues_index').window.document;
  const sb = d.querySelector('#rf-sidebar');
  const support = [...sb.querySelectorAll('a')].filter((a) => /Podpora/.test(a.textContent));
  assert.equal(support.length, 1, `expected one support link, got ${support.length}`);
});

test('My page entry shows on a global app-menu page (activity)', () => {
  // Global pages like /activity render the application menu as #main-menu
  // (issues/gantt/calendar/agile as global links). "Moje stranka" must still
  // appear - it is not part of that menu and is added by the theme.
  const d = loadPage('activity').window.document;
  const nav = d.querySelector('#rf-sidebar nav.rf-navlist');
  const hrefs = [...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'));
  assert.ok(hrefs.includes('/my/page'), 'My page entry missing on /activity');
  assert.ok(hrefs.includes('/issues'), 'global issues missing');
  assert.ok(hrefs.includes('/projects'), 'projects missing');
});

test('on the global calendar only Calendar is active, not Issues too', () => {
  // Core marks the real menu item (#main-menu a.calendar.selected); the theme
  // must trust that and not also light up Issues from a loose /issues* match.
  const d = loadPage('issues_calendar', { url: 'http://localhost/issues/calendar' }).window.document;
  const nav = d.querySelector('#rf-sidebar nav.rf-navlist');
  const active = [...nav.querySelectorAll('a.rf-active')].map((a) => a.getAttribute('href'));
  assert.deepEqual(active, ['/issues/calendar'], `expected only calendar active, got ${active.join(', ')}`);
});

test('project overview is reachable in chips and absent from the global sidebar', () => {
  const d = loadPage('issues_index').window.document;
  assert.equal(d.querySelector('#rf-sidebar a[href="/projects/it"]'), null);
  assert.ok(d.querySelector('#rf-projectnav a[href="/projects/it"]'));
});

test('global menu items are cached from a page that renders the application menu', () => {
  // /activity renders the application menu (agile lives there as a global link).
  // The theme remembers global items so they survive on pages without that menu.
  const dom = loadPage('activity');
  const store = JSON.parse(dom.window.localStorage.getItem('rf.globalMenu.cs') || '{}');
  assert.equal(store['/agile/board'], 'Agile', 'agile not remembered from the application menu');
});

test('a cached plugin primary item (agile) reappears where its menu is absent', () => {
  // MyController disables the main menu, so /my/page renders no #main-menu and
  // agile would vanish; the cached global href brings it back into the nav.
  const d = loadPage('my_page', {
    storage: { 'rf.navHref.cs.kanban': '/agile/board', 'rf.navLabel.cs.kanban': 'Agile' },
  }).window.document;
  const hrefs = [...d.querySelectorAll('#rf-sidebar nav.rf-navlist a')].map((a) => a.getAttribute('href'));
  assert.ok(hrefs.includes('/agile/board'), 'agile not restored on My page from cache');
});

test('a cached secondary item reappears where its menu is absent', () => {
  const d = loadPage('my_page', {
    storage: { 'rf.globalMenu.cs': JSON.stringify({ '/some-plugin': 'Muj Plugin' }) },
  }).window.document;
  const links = [...d.querySelectorAll('#rf-sidebar .rf-nav-more a')].map((a) => a.getAttribute('href'));
  assert.ok(links.includes('/some-plugin'), 'cached plugin item not restored in the secondary list');
});

function loadWithTopItems(items, storage) {
  const html = readFileSync(new URL('./fixtures/my_page.html', import.meta.url), 'utf8')
    .replace('<li><a class="projects" href="/projects">Projekty</a></li>', items + '\n    <li><a class="projects" href="/projects">Projekty</a></li>');
  const dom = new JSDOM(html, { url: 'http://localhost/my/page', runScripts: 'outside-only' });
  for (const [k, v] of Object.entries(storage || {})) dom.window.localStorage.setItem(k, v);
  dom.window.eval(readFileSync(new URL('../javascripts/theme.js', import.meta.url), 'utf8'));
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  return dom.window.document;
}

test('a top-menu item flagged data-rf-primary joins the primary nav right after My page', () => {
  const d = loadWithTopItems(
    '<li><a class="my-work selected" data-rf-primary="1" data-rf-icon="check" href="/my-work">Moje prace</a></li>',
    { 'rf.globalMenu.cs': JSON.stringify({ '/my-work': 'Moje prace' }) });
  const nav = [...d.querySelectorAll('#rf-sidebar nav.rf-navlist a')];
  const hrefs = nav.map((a) => a.getAttribute('href'));
  assert.equal(hrefs.indexOf('/my-work'), hrefs.indexOf('/my/page') + 1, 'not right after My page');
  const item = nav[hrefs.indexOf('/my-work')];
  assert.equal(item.textContent.trim(), 'Moje prace');
  assert.ok(item.classList.contains('rf-active'), 'selected state not carried over');
  assert.ok(item.querySelector('svg path[d]'), 'icon missing');
  const more = [...d.querySelectorAll('#rf-sidebar .rf-nav-more a')].map((a) => a.getAttribute('href'));
  assert.ok(!more.includes('/my-work'), 'promoted item still listed with plugins');
});

test('a promoted item is not repeated by a cached menu entry with the same label', () => {
  const d = loadWithTopItems(
    '<li><a class="my-work selected" data-rf-primary="1" href="/my-work">Moje prace</a></li>',
    { 'rf.globalMenu.cs': JSON.stringify({ '/my-work/today': 'Moje prace' }) });
  const labels = [...d.querySelectorAll('#rf-sidebar .rf-nav-more a')].map((a) => a.textContent.trim());
  assert.ok(!labels.includes('Moje prace'), 'promoted item repeated in secondary list');
});

test('data-rf-primary="0" keeps the item in the secondary list', () => {
  const d = loadWithTopItems('<li><a class="my-work" data-rf-primary="0" href="/my-work">Moje prace</a></li>');
  const nav = [...d.querySelectorAll('#rf-sidebar nav.rf-navlist a')].map((a) => a.getAttribute('href'));
  const more = [...d.querySelectorAll('#rf-sidebar .rf-nav-more a')].map((a) => a.getAttribute('href'));
  assert.ok(!nav.includes('/my-work'));
  assert.ok(more.includes('/my-work'));
});

test('several promoted items keep their menu order after My page', () => {
  const d = loadWithTopItems(
    '<li><a class="a1" data-rf-primary="1" href="/a1">A1</a></li><li><a class="a2" data-rf-primary="1" href="/a2">A2</a></li>');
  const hrefs = [...d.querySelectorAll('#rf-sidebar nav.rf-navlist a')].map((a) => a.getAttribute('href'));
  const i = hrefs.indexOf('/my/page');
  assert.deepEqual(hrefs.slice(i, i + 3), ['/my/page', '/a1', '/a2']);
});
