import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPage } from './helpers.mjs';

const theme = readFileSync(new URL('../javascripts/theme.js', import.meta.url), 'utf8');
const storage = {
  'rf.navHref.cs.kanban': '/agile/board',
  'rf.globalMenu.cs': JSON.stringify({ '/global-wiki': 'Wiki', '/plugin': 'Plugin' }),
};

function page(fixture = 'project_nav', change = () => {}, options = {}) {
  const dom = loadPage(fixture, { theme: false, storage, ...options });
  change(dom.window.document, dom.window);
  dom.window.eval(theme);
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  return dom;
}

const hrefs = (d, selector) => [...d.querySelectorAll(selector)].map(a => a.getAttribute('href'));

test('project sections use curated order, independent clones, localized settings and selected state', () => {
  const d = page().window.document;
  assert.deepEqual(hrefs(d, '#rf-projectnav .rf-projectnav-primary a'), [
    '/projects/it', '/projects/it/issues', '/projects/it/agile/board',
    '/projects/it/activity', '/projects/it/issues/calendar', '/projects/it/issues/gantt',
  ]);
  assert.equal(d.querySelector('#header').nextElementSibling.id, 'rf-projectnav');
  assert.equal(d.querySelector('#rf-projectnav .rf-projectnav-settings').getAttribute('aria-label'), 'Nastaveni');
  assert.equal(d.querySelector('#rf-projectnav a.rf-active').getAttribute('aria-current'), 'page');
  assert.equal(d.querySelectorAll('#project-wiki').length, 1);
  assert.equal(d.querySelectorAll('#rf-projectnav .selected, #rf-projectnav .issues').length, 0);
  assert.deepEqual(hrefs(d, '#rf-projectnav .rf-more a'), [
    '/projects/it/news', '/projects/it/wiki', '/projects/it/time_entries', '/projects/it/pomoc',
  ]);
});

test('sidebar is global and preserves colliding live and cached plugin labels', () => {
  const d = page().window.document;
  const links = hrefs(d, '#rf-sidebar a');
  for (const href of ['/issues', '/issues/calendar', '/issues/gantt', '/agile/board', '/pomoc', '/global-wiki', '/plugin']) {
    assert.ok(links.includes(href), href);
  }
  assert.ok(!links.some(href => href.startsWith('/projects/it')));
  assert.equal(d.querySelectorAll('#rf-sidebar .rf-active').length, 0);
});

test('overflow selection, outside click and Escape with focus return', () => {
  const dom = page('project_nav', d => {
    d.querySelector('a.issues').classList.remove('selected');
    d.querySelector('a.wiki').classList.add('selected');
  });
  const d = dom.window.document;
  const details = d.querySelector('#rf-projectnav details');
  const summary = details.querySelector('summary');
  assert.equal(summary.getAttribute('aria-current'), 'page');
  assert.ok(summary.classList.contains('rf-active'));
  assert.equal(details.querySelector('a.rf-active').getAttribute('aria-current'), 'page');
  details.open = true;
  d.body.click();
  assert.equal(details.open, false);
  details.open = true;
  details.querySelector('a').focus();
  d.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.equal(details.open, false);
  assert.equal(d.activeElement, summary);
});

for (const fixture of ['issues_index', 'issue_show']) {
  test('persistent sections and single creation actions: ' + fixture, () => {
    const d = page(fixture).window.document;
    assert.ok(d.querySelector('#rf-projectnav'));
    assert.equal(d.querySelectorAll('#header .rf-btn-new').length, 1);
    assert.equal(d.querySelectorAll('#rf-projectnav a[href$="/new"], #rf-projectnav a[href="#"]').length, 0);
    assert.ok(d.querySelector('#main-menu a.overview'));
  });
}

test('excludes all top-level creation variants while retaining new-object menu', () => {
  const d = page('project_nav', d => {
    d.querySelector('#main-menu > ul').insertAdjacentHTML('beforeend',
      '<li><a class="new-issue" href="/issues/new">New</a></li>' +
      '<li><a class="new-issue-sub" href="/issues/new">New</a></li>');
  }).window.document;
  assert.equal(d.querySelectorAll('#rf-projectnav a[href$="/new"]').length, 0);
  assert.equal(d.querySelectorAll('#header .rf-new').length, 1);
});

for (const mode of ['missing', 'denied']) {
  test('global Kanban omitted with ' + mode + ' cache; project chip remains', () => {
    const d = page('project_nav', (d, w) => {
      if (mode === 'denied') {
        Object.defineProperty(w, 'localStorage', { get() { throw Error('denied'); } });
      }
    }, { storage: null }).window.document;
    assert.ok(d.querySelector('#rf-projectnav a[href="/projects/it/agile/board"]'));
    assert.equal(d.querySelectorAll('#rf-sidebar a[href*="agile"], #rf-mobilebar a[href*="agile"]').length, 0);
  });
}

for (const fixture of ['project_nav', 'my_page', 'activity']) {
  test('mobile global destinations: ' + fixture, () => {
    const d = page(fixture).window.document;
    const links = hrefs(d, '#rf-mobilebar a');
    for (const path of ['/issues', '/issues/calendar', '/agile/board']) {
      assert.ok(links.includes(path), path);
    }
    assert.ok(!links.some(path => path.startsWith('/projects/') && !path.endsWith('/new')));
  });
}

test('optional sections absent without placeholders', () => {
  const d = page('project_nav', d => {
    d.querySelectorAll('#main-menu a.agile, #main-menu a.settings, #main-menu a.news, ' +
      '#main-menu a.wiki, #main-menu a.time-entries, #main-menu a.support').forEach(a => a.remove());
  }).window.document;
  assert.equal(d.querySelectorAll('#rf-projectnav details, #rf-projectnav .rf-projectnav-settings').length, 0);
});

for (const mode of ['overview', 'nav', 'header', 'construction']) {
  test('safe skip or failure: ' + mode, () => {
    const dom = page('project_nav', d => {
      if (mode === 'overview') d.querySelector('a.overview').remove();
      if (mode === 'nav') d.querySelector('#loggedas').remove();
      if (mode === 'header') {
        d.body.append(d.querySelector('#main-menu'));
        d.querySelector('#header').remove();
      }
      if (mode === 'construction') {
        const create = d.createElement.bind(d);
        d.createElement = tag => {
          const element = create(tag);
          if (tag === 'nav') {
            const set = element.setAttribute.bind(element);
            element.setAttribute = (key, value) => {
              if (value === 'Sekce projektu') throw Error('injected');
              set(key, value);
            };
          }
          return element;
        };
      }
    });
    const d = dom.window.document;
    assert.equal(d.querySelector('#rf-projectnav'), null);
    assert.equal(d.documentElement.classList.contains('rf-projectnav'), false);
    if (mode !== 'nav') {
      assert.ok(d.querySelector('#rf-sidebar a[href="/projects/it/issues"]'));
    } else {
      assert.equal(d.documentElement.classList.contains('rf-nav'), false);
    }
  });
}

test('mutation failure retains the inserted strip and navigable sidebar', () => {
  const dom = page('project_nav', (d, w) => {
    const set = w.Element.prototype.setAttribute;
    w.Element.prototype.setAttribute = function (key, value) {
      if (this.closest('#rf-sidebar') && key === 'href' && value === '/issues/calendar') {
        throw Error('injected mutation');
      }
      return set.call(this, key, value);
    };
  });
  const d = dom.window.document;
  assert.ok(d.querySelector('#rf-projectnav a[href="/projects/it/issues/calendar"]'));
  assert.ok(d.querySelector('#rf-sidebar a[href="/projects/it/issues/calendar"]'));
  assert.equal(dom.window.RF.modules.find(m => m.name === 'projectNav').status, 'ok');
});

test('without JS core remains untouched', () => {
  const d = loadPage('project_nav', { theme: false }).window.document;
  assert.ok(d.querySelector('#main-menu a.overview'));
  assert.equal(d.querySelector('#rf-projectnav'), null);
  assert.equal(d.documentElement.classList.contains('rf-nav'), false);
});

test('My page skips project navigation and retains a functional sidebar', () => {
  const d = page('my_page').window.document;
  assert.equal(d.querySelector('#rf-projectnav'), null);
  assert.ok(d.querySelector('#rf-sidebar a[href="/issues"]'));
});

test('project activity URL gets the project strip when core omits overview', () => {
  const d = page('activity', () => {}, {
    url: 'http://localhost/projects/it/activity'
  }).window.document;
  assert.ok(d.querySelector('#rf-projectnav'));
  assert.deepEqual(hrefs(d, '#rf-projectnav .rf-projectnav-primary a').slice(0, 2),
    ['/projects/it', '/projects/it/issues']);
  assert.ok(hrefs(d, '#rf-projectnav .rf-projectnav-primary a').includes('/projects/it/activity'));
  assert.ok(d.querySelector('#rf-projectnav a.rf-active[href="/projects/it/activity"]'));
});

for (const route of ['/issues', '/issues/calendar', '/issues/gantt', '/projects/it/issues/calendar']) {
  test('global sidebar selection uses anchored route: ' + route, () => {
    const d = page('project_nav', () => {}, { url: 'http://localhost' + route }).window.document;
    assert.deepEqual(hrefs(d, '#rf-sidebar .rf-navlist a.rf-active'),
      route.startsWith('/projects/') ? [] : [route]);
  });
}
