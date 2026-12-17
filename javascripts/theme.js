(function () {
  'use strict';
  var doc = document;
  var root = doc.documentElement;
  root.classList.add('rf');
  try {
    if (window.localStorage.getItem('rf.wide') === '1') root.classList.add('rf-wide');
    var slimPref = window.localStorage.getItem('rf.slim');
    if (slimPref === '1' || (slimPref === null && window.matchMedia &&
        window.matchMedia('(min-width: 901px) and (max-width: 1200px)').matches)) root.classList.add('rf-slim');
  } catch (e) {}

  var MODULES = [];
  function register(name, fn) { MODULES.push({ name: name, fn: fn }); }

  var drawer = null;
  function drawerEnabled() {
    var c = window.RedmineFriendlySupportConfig;
    return !!(c && c.drawer && c.drawer.enabled);
  }
  function replaceUrlTemplate(tpl, id, itemId) {
    return String(tpl).replace('__ID__', id).replace('__ITEM__', itemId);
  }
  function drawerCsrfHeaders() {
    var meta = doc.querySelector('meta[name="csrf-token"]');
    var h = { 'X-Requested-With': 'XMLHttpRequest' };
    if (meta) h['X-CSRF-Token'] = meta.getAttribute('content');
    return h;
  }

  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  // Texts added by the theme: Czech in the Czech interface, English in every other language.
  var CS = /^cs/i.test(root.getAttribute('lang') || '');
  function tr2(cs, en) { return CS ? cs : en; }
  var rfOvRolesSeq = 0;

  var ICONS = {
    home: 'M3 9.5 12 3l9 6.5V21H3zM9 21v-9h6v9',
    tasks: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
    kanban: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v7h-4z',
    calendar: 'M3 5h18v16H3zM3 9h18M8 3v4M16 3v4',
    gantt: 'M3 5h10M7 12h12M5 19h8',
    overview: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    projects: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    plus: 'M12 4v16M4 12h16',
    minus: 'M4 12h16',
    search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM21 21l-4.8-4.8',
    width: 'M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4',
    collapse: 'M11 17l-5-5 5-5M18 17l-5-5 5-5',
    star: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
    filter: 'M3 5h18l-7 8.5V19l-4 2v-7.5z',
    check: 'M4 12.5l5 5L20 6.5',
    chevL: 'M15 18l-6-6 6-6',
    chevR: 'M9 18l6-6-6-6',
    dot: 'M12 11a1 1 0 1 1 0 2 1 1 0 0 1 0-2z'
  };
  var SVG_NS = 'http://www.w3.org/2000/svg';
  function svg(name, size) {
    var s = doc.createElementNS(SVG_NS, 'svg');
    s.setAttribute('width', size || 16);
    s.setAttribute('height', size || 16);
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    var p = doc.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', ICONS[name] || ICONS.dot);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-width', '1.8');
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
    s.appendChild(p);
    return s;
  }

  var AV_PALETTE = ['#295ea3', '#0d9488', '#db2777', '#f59e0b', '#334155',
                    '#be185d', '#0369a1', '#7c3aed', '#15803d'];
  function initials(name) {
    var parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    var s = parts[0].charAt(0);
    if (parts.length > 1) s += parts[parts.length - 1].charAt(0);
    return s.toUpperCase();
  }
  function avColor(name) {
    var h = 0, s = String(name || '');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return AV_PALETTE[h % AV_PALETTE.length];
  }
  function subLabel(n) {
    if (!CS) return n + (n === 1 ? ' subproject' : ' subprojects');
    return n === 1 ? '1 podprojekt' : (n >= 2 && n <= 4) ? n + ' podprojekty' : n + ' podprojekt' + String.fromCharCode(367);
  }
  function subKey(href) {
    try {
      var p = new URL(href, doc.baseURI).pathname.replace(/\/+$/, '');
      return decodeURIComponent(p.slice(p.lastIndexOf('/') + 1));
    } catch (e) { return null; }
  }
  function avatarEl(name) {
    var a = el('span', 'rf-av', initials(name));
    a.style.background = avColor(name);
    a.setAttribute('aria-hidden', 'true');
    return a;
  }

  // Redmine 7 has no #loggedas; the mobile menu carries the same link in both versions.
  function userLink() { return $('#loggedas a.user') || $('.flyout-menu__avatar a.user'); }
  // Redmine 7 wraps the top menu list.
  var TOP_LINKS = '#top-menu > ul > li > a, #top-menu .general-menu .top-menu__links > ul > li > a';
  function currentUserName(loggedAs) {
    var c = window.RedmineFriendlySupportConfig;
    var img = $('.flyout-menu__avatar img[title]');
    var full = $('#account .user-name');
    return (c && c.currentUserName) || (img && img.getAttribute('title').trim()) || (full || loggedAs).textContent.trim();
  }
  function currentUserFirst(loggedAs) {
    var c = window.RedmineFriendlySupportConfig;
    if (c && c.currentUserFirstname) return c.currentUserFirstname;
    var name = currentUserName(loggedAs);
    if (name.indexOf('@') < 0) return name.split(/\s+/)[0] || '';
    var w = name.split('@')[0].split(/[._-]+/)[0] || '';
    return w.charAt(0).toUpperCase() + w.slice(1);
  }

  function parseDueDate(text) {
    var t = (text || '').trim();
    var m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(t);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    return null;
  }

  function decorateIssueRow(tr, full) {
    if (!tr) return;
    var now = new Date(); now.setHours(0, 0, 0, 0);
    var st = $('td.status', tr);
    if (st) st.setAttribute('data-rf-st', st.textContent.trim());
    if (full) {
      var as = $('td.assigned_to', tr);
      if (as) {
        $$('.rf-av', as).forEach(function (n) { n.remove(); });
        as.classList.remove('rf-has-av');
        var name = as.textContent.trim();
        if (name) {
          var av = avatarEl(name);
          av.title = name;
          as.insertBefore(av, as.firstChild);
          as.classList.add('rf-has-av');
        }
      }
      var subject = $('td.subject', tr);
      if (subject) {
        $$('.rf-prio', subject).forEach(function (n) { n.remove(); });
        var cell = $('td.priority', tr);
        var text = cell && cell.textContent.trim();
        if (text && /(^|\s)priority-(high|highest)(\s|$)/.test(tr.className)) subject.appendChild(el('span', 'rf-prio', text));
      }
    }
    tr.classList.remove('rf-due-soon');
    var td = $('td.due_date', tr);
    if (td && !tr.classList.contains('overdue')) {
      var d = parseDueDate(td.textContent);
      if (d && (d - now) / 864e5 <= 7 && d >= now) tr.classList.add('rf-due-soon');
    }
  }

  function markIssueTable(table, full) {
    if (!table) return;
    $$('tbody tr.issue', table).forEach(function (tr) { decorateIssueRow(tr, full); });
    if (table.dataset.rfNav) return;
    table.dataset.rfNav = '1';
    table.addEventListener('rf:issue-row-updated', function (e) {
      decorateIssueRow(e.target.closest('tr.issue'), full);
    });
    var pend = null, pass = null;
    table.addEventListener('click', function (e) {
      if (pass && e.target === pass) { pass = null; return; }
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
      if (e.target.closest('input, select, button, label, .contextual')) return;
      var cell = e.target.closest('td.subject');
      if (!cell) return;
      var inline = table.getAttribute('data-rf-inline') === '1';
      if (inline) {
        e.preventDefault();
        if (pend) { clearTimeout(pend); pend = null; }
        if (e.detail >= 2) return;
      }
      var sel = window.getSelection && window.getSelection();
      if (sel && String(sel).trim()) return;
      var tr = cell.closest('tr.issue');
      var link = tr && ($('td.subject a', tr) || $('td.id a', tr));
      if (!link) return;
      var m = /\/issues\/(\d+)/.exec(link.getAttribute('href') || '');
      var useDrawer = !!(m && drawer && drawerEnabled());
      if (!inline) {
        if (useDrawer) { e.preventDefault(); drawer.open(m[1]); return; }
        if (!e.target.closest('a')) link.click();
        return;
      }
      pend = setTimeout(function () {
        pend = null;
        if (useDrawer && drawer && drawerEnabled()) { drawer.open(m[1]); return; }
        pass = link;
        link.click();
      }, 250);
    });
  }

  function queryChips(srcs, form) {
    if (!srcs.length) return;
    var chips = el('div', 'rf-chips');
    srcs.forEach(function (src) {
      var a = src.cloneNode(true);
      a.className = 'rf-chip' + (src.classList.contains('selected') ? ' rf-chip-active' : '');
      chips.appendChild(a);
    });
    form.parentNode.insertBefore(chips, form);
  }

  function run() {
    var report = [];
    try {
      MODULES.forEach(function (m) {
        try {
          var r = m.fn();
          report.push({ name: m.name, status: r === false ? 'skipped' : 'ok' });
        } catch (e) {
          report.push({ name: m.name, status: 'error', error: String(e) });
        }
      });
      window.RF = {
        version: '0.2.0',
        modules: report,
        initials: initials,
        avColor: avColor,
        parseDueDate: parseDueDate,
        issueDrawer: drawer
      };
    } finally {
      root.classList.add('rf-ready');
    }
  }

  var NEW_ISSUE_SEL = '#main-menu a.new-issue-sub, #main-menu a.new-issue, ' +
    '#content .contextual a.new-issue, .flyout-menu a.new-issue-sub, .flyout-menu a.new-issue';
  function newIssueTarget() {
    var key = 'rf.newIssueLabel.' + (root.getAttribute('lang') || '');
    var live = $(NEW_ISSUE_SEL);
    if (live) {
      var label = live.textContent.trim();
      if (label) { try { window.localStorage.setItem(key, label); } catch (e) {} }
      return { el: live, href: live.getAttribute('href'), label: label };
    }
    var cached = null;
    try { cached = window.localStorage.getItem(key); } catch (e) {}
    return cached ? { el: null, href: '/issues/new', label: cached } : null;
  }

  function navActive(key, path) {
    if (key === 'home') return /^\/my\/page/.test(path);
    if (key === 'projects') return /^\/projects\/?$/.test(path);
    if (key === 'calendar') return /^\/issues\/calendar(?:\/|$)/.test(path);
    if (key === 'gantt') return /^\/issues\/gantt(?:\/|$)/.test(path);
    if (key === 'issues') {
      return /^\/issues(\/|$|\?)/.test(path) && !/\/issues\/(calendar|gantt)/.test(path);
    }
    return false;
  }

  function globalKanban() {
    try { return localStorage.getItem('rf.navHref.' + (root.lang || '') + '.kanban'); }
    catch (e) { return null; }
  }

  function normalizeKanbanHref(href) {
    return href === '/agile' ? '/agile/board' : href;
  }

  function projectSlugFromPath() {
    var match = /^\/projects\/([^\/?#]+)(?:\/|$)/.exec(doc.location.pathname || '');
    return match ? match[1] : null;
  }

  register('nav', function () {
    var wrapper = $('#wrapper');
    var topMenu = $('#top-menu');
    var loggedAs = userLink();
    if (!wrapper || !topMenu || !loggedAs) return false;

    var projLink = $('#main-menu a[href*="/projects/"]');
    var slugM = projLink && /\/projects\/([^\/?#]+)/.exec(projLink.getAttribute('href') || '');
    var slug = slugM ? slugM[1] : null;
    var proj = slug ? '/projects/' + slug : null;
    var navLang = root.getAttribute('lang') || '';
    var NAV_DEFAULT = {
      home: tr2('Moje str\u00e1nka', 'My page'), issues: tr2('\u00dakoly', 'Issues'), kanban: 'Kanban',
      calendar: tr2('Kalend\u00e1\u0159', 'Calendar'), gantt: tr2('Gantt\u016fv diagram', 'Gantt'),
      overview: tr2('P\u0159ehled projektu', 'Overview'), projects: tr2('Projekty', 'Projects')
    };
    function navLabel(key, live) {
      var storeKey = 'rf.navLabel.' + navLang + '.' + key;
      try {
        if (live) { localStorage.setItem(storeKey, live); return live; }
        return localStorage.getItem(storeKey) || NAV_DEFAULT[key];
      } catch (e) { return live || NAV_DEFAULT[key]; }
    }
    function navGlobalHref(key, live) {
      var sk = 'rf.navHref.' + navLang + '.' + key;
      try {
        if (live) { localStorage.setItem(sk, live); return live; }
        return localStorage.getItem(sk);
      } catch (e) { return live || null; }
    }
    function readGlobalMenu() {
      try { return JSON.parse(localStorage.getItem('rf.globalMenu.' + navLang) || '{}'); }
      catch (e) { return {}; }
    }
    function writeGlobalMenu(map) {
      try { localStorage.setItem('rf.globalMenu.' + navLang, JSON.stringify(map)); } catch (e) {}
    }
    var PRIMARY = [
      { key: 'home', icon: 'home', sel: '#top-menu a.my-page', href: '/my/page' },
      { key: 'issues', icon: 'tasks', sel: '#main-menu a.issues',
        href: proj ? proj + '/issues' : '/issues' },
      { key: 'kanban', icon: 'kanban', sel: '#main-menu a.agile, #main-menu a.kanban',
        global: true },
      { key: 'calendar', icon: 'calendar', sel: '#main-menu a.calendar',
        href: proj ? proj + '/issues/calendar' : '/issues/calendar' },
      { key: 'gantt', icon: 'gantt', sel: '#main-menu a.gantt',
        href: proj ? proj + '/issues/gantt' : '/issues/gantt' },
      { key: 'projects', icon: 'projects', sel: '#top-menu a.projects', href: '/projects' },
      { key: 'overview', icon: 'overview', sel: '#main-menu a.overview',
        href: proj }
    ];

    var aside = el('aside', 'rf-sidebar');
    aside.id = 'rf-sidebar';

    var taken = [];
    var seen = {};
    var seenLabel = {};

    var brandName = (doc.title.split(' - ').pop() || 'Redmine').trim();
    var homeLink = $('#top-menu a.home');
    var brand = el(homeLink ? 'a' : 'div', 'rf-brand');
    if (homeLink) {
      var homeHref = homeLink.getAttribute('href');
      if (homeHref) { brand.setAttribute('href', homeHref); seen[homeHref] = 1; }
      var homeLabel = homeLink.textContent.trim();
      if (homeLabel) brand.title = homeLabel;
      taken.push(homeLink);
    }
    var mark = el('span', 'rf-brand-mark', brandName.charAt(0).toUpperCase());
    brand.appendChild(mark);
    brand.appendChild(el('span', 'rf-brand-name', brandName));
    aside.appendChild(brand);

    var nav = el('nav', 'rf-navlist');
    nav.setAttribute('aria-label', 'Redmine');
    var here = (root.ownerDocument.location && root.ownerDocument.location.pathname) || '';
    var added = 0;
    PRIMARY.forEach(function (def) {
      var src = $(def.sel);
      var href;
      if (def.global) {
        if (src) {
          href = normalizeKanbanHref(src.getAttribute('href'));
          if (!slug && href) navGlobalHref(def.key, href);
        } else {
          href = navGlobalHref(def.key);
        }
      } else {
        href = def.href;
      }
      if (!href) return;
      if (seen[href]) return;
      var live = src && src.textContent.trim();
      var a = el('a', 'rf-nav-item');
      a.setAttribute('href', href);
      a.setAttribute('data-rf-nav-key', def.key);
      var active = src ? src.classList.contains('selected') : navActive(def.key, here);
      if (active) a.classList.add('rf-active');
      a.appendChild(svg(def.icon));
      a.appendChild(el('span', 'rf-nav-label', navLabel(def.key, live)));
      nav.appendChild(a);
      if (src) taken.push(src);
      seen[href] = 1;
      added++;
    });
    var promoteAfter = $('[data-rf-nav-key="home"]', nav);
    $$(TOP_LINKS).filter(function (a) { return a.getAttribute('data-rf-primary') === '1'; }).forEach(function (src) {
      var href = src.getAttribute('href');
      if (!href || seen[href]) return;
      var a = el('a', 'rf-nav-item');
      a.setAttribute('href', href);
      if (src.classList.contains('selected')) a.classList.add('rf-active');
      a.appendChild(svg(src.getAttribute('data-rf-icon')));
      a.appendChild(el('span', 'rf-nav-label', src.textContent.trim()));
      seenLabel[src.textContent.trim().toLowerCase()] = 1;
      nav.insertBefore(a, promoteAfter ? promoteAfter.nextSibling : nav.firstChild);
      promoteAfter = a;
      taken.push(src);
      seen[href] = 1;
      added++;
    });
    if (!added) return false;
    aside.appendChild(nav);

    var USER_BLOCK = /(^|\s)(administration|help|new-object)(\s|$)/;
    var newIssue = $(NEW_ISSUE_SEL);
    if (newIssue) taken.push(newIssue);
    var rest = $$(TOP_LINKS).concat($$('#main-menu > ul > li > a'))
      .filter(function (a) {
        if (taken.indexOf(a) !== -1) return false;
        if (USER_BLOCK.test(a.className) || a.matches(NEW_ISSUE_SEL)) return false;
        if (a.closest && a.closest('#account')) return false;
        var href = a.getAttribute('href');
        if (!href || seen[href]) return false;
        var label = (a.textContent || '').trim().toLowerCase();
        if (label && seenLabel[label]) return false;
        if (label) seenLabel[label] = 1;
        seen[href] = 1;
        return true;
      });
    var gmenu = readGlobalMenu();
    var globalSrc = $$(TOP_LINKS);
    if (!slug) globalSrc = globalSrc.concat($$('#main-menu > ul > li > a'));
    globalSrc.forEach(function (a) {
      if (USER_BLOCK.test(a.className) || (a.closest && a.closest('#account'))) return;
      var href = a.getAttribute('href');
      if (a.matches('.agile, .kanban')) href = normalizeKanbanHref(href);
      var label = (a.textContent || '').trim();
      if (href && label && href.charAt(0) === '/') gmenu[href] = label;
    });
    writeGlobalMenu(gmenu);

    var cachedExtra = [];
    var primaryGlobal = ['/my/page', '/issues', '/issues/calendar', '/issues/gantt', '/projects', navGlobalHref('kanban')];
    Object.keys(gmenu).forEach(function (href) {
      if (seen[href] || primaryGlobal.indexOf(href) !== -1) return;
      var label = gmenu[href];
      var lk = label.toLowerCase();
      if (seenLabel[lk]) return;
      seen[href] = 1; seenLabel[lk] = 1;
      cachedExtra.push({ href: href, label: label });
    });

    if (rest.length || cachedExtra.length) {
      var more = el('div', 'rf-nav-more');
      rest.forEach(function (src) {
        var a = src.cloneNode(true);
        a.className = 'rf-nav-item rf-nav-item-sub';
        if (slug && src.closest('#main-menu')) a.setAttribute('data-rf-project-link', '1');
        if (src.classList.contains('selected')) a.classList.add('rf-active');
        more.appendChild(a);
      });
      cachedExtra.forEach(function (it) {
        var a = el('a', 'rf-nav-item rf-nav-item-sub');
        a.setAttribute('href', it.href);
        a.textContent = it.label;
        more.appendChild(a);
      });
      aside.appendChild(more);
    }

    aside.appendChild(el('div', 'rf-sidebar-spacer'));

    var user = el('div', 'rf-user');
    var userName = currentUserName(loggedAs);
    user.appendChild(avatarEl(userName));
    var uCol = el('div', 'rf-user-col');
    var uName = loggedAs.cloneNode(true);
    uName.className = 'rf-user-name';
    uName.textContent = userName;
    var flyUser = $('.flyout-menu__avatar a.user');
    if (flyUser) flyUser.textContent = userName;
    uCol.appendChild(uName);
    var uLinks = el('div', 'rf-user-links');
    var STRIP_FROM_CLONE = { help: 1 };
    function cloneUserLink(src) {
      var a = src.cloneNode(true);
      var kept = String(src.className || '').split(/\s+/).filter(function (c) {
        return c && !STRIP_FROM_CLONE[c];
      });
      if (src.classList.contains('help')) kept.push('rf-help-link');
      a.className = ['rf-user-link'].concat(kept).join(' ');
      uLinks.appendChild(a);
    }
    $$('#top-menu #account ul a:not(.my-profile)').forEach(cloneUserLink);
    $$(TOP_LINKS).filter(function (a) { return a.matches('.administration, .help'); }).forEach(cloneUserLink);
    uCol.appendChild(uLinks);
    user.appendChild(uCol);
    aside.appendChild(user);

    wrapper.insertBefore(aside, wrapper.firstChild);
    root.classList.add('rf-nav');

    try {
      var header = $('#header');
      var target = newIssueTarget();
      if (header && target && target.href && target.label) {
        var btn = target.el ? target.el.cloneNode(true) : el('a');
        btn.className = 'rf-btn rf-btn-new rf-new-issue';
        btn.setAttribute('href', target.href);
        btn.textContent = '';
        btn.appendChild(svg('plus', 13));
        btn.appendChild(el('span', null, target.label));
        header.appendChild(btn);
      }
    } catch (e) {}
  });

  var BOOKMARK_STEMS = ['bookmark', 'zalozk'];
  function deaccent(s) {
    return String(s || '').normalize('NFD').replace(new RegExp('[\\u0300-\\u036f]', 'g'), '').toLowerCase();
  }
  register('projectNav', function () {
    var sidebar = $('#rf-sidebar'), header = $('#header');
    var overview = $('#main-menu a.overview');
    var slug = projectSlugFromPath();
    if (!sidebar || !header || (!overview && !slug)) return false;
    var bar = el('nav');
    bar.id = 'rf-projectnav';
    bar.setAttribute('aria-label', tr2('Sekce projektu', 'Project sections'));
    var primary = el('div', 'rf-projectnav-primary');
    var more = el('details', 'rf-more');
    var summary = el('summary', 'rf-projectnav-chip', tr2('\u2026 V\u00edce', '\u2026 More'));
    summary.setAttribute('aria-label', tr2('Dal\u0161\u00ed sekce projektu', 'More project sections'));
    var overflow = el('div', 'rf-projectnav-overflow');
    more.appendChild(summary); more.appendChild(overflow);
    var groups = {}, settings;
    var sources = $$('#main-menu > ul > li > a');
    if (slug && !overview) {
      var projectRoot = '/projects/' + slug;
      var synthetic = [
        ['overview', projectRoot, tr2('P\u0159ehled', 'Overview')],
        ['issues', projectRoot + '/issues', tr2('\u00dakoly', 'Issues')],
        ['activity', projectRoot + '/activity', tr2('Aktivita', 'Activity')],
        ['calendar', projectRoot + '/issues/calendar', tr2('Kalend\u00e1\u0159', 'Calendar')],
        ['gantt', projectRoot + '/issues/gantt', tr2('Gantt\u016fv diagram', 'Gantt')],
        ['settings', projectRoot + '/settings', tr2('Nastaven\u00ed', 'Settings')]
      ];
      if (globalKanban()) synthetic.splice(2, 0, ['agile', projectRoot + '/agile/board', 'Agile']);
      synthetic.forEach(function (item) {
        var src = el('a');
        src.className = item[0];
        src.setAttribute('href', item[1]);
        src.textContent = item[2];
        if (item[0] === 'activity' || doc.location.pathname === item[1]) src.classList.add('selected');
        sources.push(src);
      });
    }
    sources.forEach(function (src) {
      if (src.matches(NEW_ISSUE_SEL) || src.matches('.new-object, #new-object')) return;
      var a = src.cloneNode(true);
      [a].concat($$('[id]', a)).forEach(function (node) { node.removeAttribute('id'); });
      a.className = 'rf-projectnav-chip';
      a.removeAttribute('aria-current');
      if (src.classList.contains('selected')) {
        a.classList.add('rf-active'); a.setAttribute('aria-current', 'page');
      }
      var key = ['overview', 'issues', 'agile', 'kanban', 'activity', 'calendar', 'gantt', 'settings']
        .filter(function (k) { return src.classList.contains(k); })[0];
      if (slug && key) {
        var projectRoot = '/projects/' + slug;
        var projectRoutes = {
          overview: projectRoot,
          issues: projectRoot + '/issues',
          agile: projectRoot + '/agile/board',
          kanban: projectRoot + '/agile/board',
          activity: projectRoot + '/activity',
          calendar: projectRoot + '/issues/calendar',
          gantt: projectRoot + '/issues/gantt',
          settings: projectRoot + '/settings'
        };
        if (projectRoutes[key]) a.setAttribute('href', projectRoutes[key]);
      }
      if (key === 'settings') {
        a.classList.add('rf-projectnav-settings');
        a.setAttribute('aria-label', src.textContent.trim() || src.title);
        a.textContent = '\u2699'; settings = a;
      } else if (key) {
        key = key === 'agile' ? 'kanban' : key;
        if (!groups[key]) groups[key] = a;
      } else {
        overflow.appendChild(a);
        if (a.classList.contains('rf-active')) {
          summary.classList.add('rf-active'); summary.setAttribute('aria-current', 'page');
        }
      }
    });
    ['overview', 'issues', 'kanban', 'activity', 'calendar', 'gantt'].forEach(function (k) {
      if (groups[k]) primary.appendChild(groups[k]);
    });
    bar.appendChild(primary);
    if (overflow.children.length) bar.appendChild(more);
    if (settings) bar.appendChild(settings);
    doc.addEventListener('click', function (e) {
      if (more.open && !more.contains(e.target)) more.open = false;
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && more.open) { more.open = false; summary.focus(); }
    });
    header.parentNode.insertBefore(bar, header.nextSibling);
    root.classList.add('rf-projectnav');
    try {
      var routes = { issues: '/issues', calendar: '/issues/calendar', gantt: '/issues/gantt', kanban: globalKanban() };
      $$('[data-rf-nav-key]', sidebar).forEach(function (a) {
        var key = a.getAttribute('data-rf-nav-key');
        if (key === 'overview' || (key === 'kanban' && !routes.kanban)) { a.remove(); return; }
        if (routes[key]) a.setAttribute('href', routes[key]);
        var active = navActive(key, location.pathname);
        if (key === 'kanban') active = location.pathname === new URL(routes.kanban, location.href).pathname;
        a.classList.toggle('rf-active', active);
        if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
      $$('[data-rf-project-link]', sidebar).forEach(function (a) { a.remove(); });
      var cached = JSON.parse(localStorage.getItem('rf.globalMenu.' + (root.lang || '')) || '{}');
      var links = $$('a', sidebar), extra = $('.rf-nav-more', sidebar);
      Object.keys(cached).forEach(function (href) {
        if (links.some(function (a) { return a.getAttribute('href') === href || a.textContent.trim() === cached[href]; })) return;
        if (!extra) { extra = el('div', 'rf-nav-more'); sidebar.insertBefore(extra, $('.rf-sidebar-spacer', sidebar)); }
        var a = el('a', 'rf-nav-item rf-nav-item-sub', cached[href]);
        a.setAttribute('href', href); extra.appendChild(a); links.push(a);
      });
    } catch (e) {}
  });

  register('favorites', function () {
    var sidebar = $('#rf-sidebar');
    var jump = $('#project-jump');
    if (!sidebar || !jump) return false;

    var heads = $$('strong', jump);
    var head = null;
    for (var i = 0; i < heads.length && !head; i++) {
      var t = deaccent(heads[i].textContent);
      if (BOOKMARK_STEMS.some(function (stem) { return t.indexOf(stem) !== -1; })) head = heads[i];
    }
    if (!head) return false;

    var links = [];
    for (var node = head.nextElementSibling; node && node.tagName !== 'STRONG'; node = node.nextElementSibling) {
      if (node.tagName === 'A') links.push(node);
      else $$('a', node).forEach(function (a) { links.push(a); });
    }
    if (!links.length) return false;

    var section = favSection(sidebar, head.textContent.trim());
    links.forEach(function (src) {
      var href = src.getAttribute('href');
      if (!href) return;
      var a = section.appendChild(favLink(href, src.textContent.trim()));
      var title = src.getAttribute('title');
      if (title) a.title = title;
      if (src.classList.contains('selected')) a.classList.add('rf-fav-active');
    });
    return true;
  });

  function favLink(href, name) {
    var a = el('a', 'rf-fav-link');
    a.setAttribute('href', href);
    a.style.setProperty('--rf-fav-dot', avColor(name));
    var dot = a.appendChild(el('span', 'rf-fav-dot'));
    dot.setAttribute('aria-hidden', 'true');
    a.appendChild(el('span', 'rf-fav-name', name));
    return a;
  }
  function favSection(sidebar, label) {
    var section = el('div', 'rf-favorites');
    section.appendChild(el('div', 'rf-fav-head', label));
    var navlist = $('.rf-navlist', sidebar);
    return sidebar.insertBefore(section, navlist ? navlist.nextSibling : sidebar.firstChild);
  }
  function favToggle(link, on) {
    var sidebar = $('#rf-sidebar');
    if (!sidebar) return;
    var section = $('.rf-favorites', sidebar);
    var cur = section && $$('a.rf-fav-link', section).filter(function (a) {
      return a.pathname === link.pathname;
    })[0];
    if (on) {
      if (cur) return;
      section = section || favSection(sidebar, tr2('Z\u00e1lo\u017eky', 'Bookmarks'));
      var name = link.textContent.trim();
      section.appendChild(favLink(link.getAttribute('href'), name)).title = name;
    } else if (cur) {
      cur.remove();
      if (!$('a.rf-fav-link', section)) section.remove();
    }
  }

  register('topbarSearch', function () {
    var qs = $('#quick-search');
    if (!qs) return false;
    if (!$('svg.rf-search-icon', qs)) {
      var icon = svg('search', 15);
      icon.setAttribute('class', 'rf-search-icon');
      qs.insertBefore(icon, qs.firstChild);
    }
    var input = $('#q', qs);
    if (input) input.setAttribute('placeholder', tr2('Hledat \u00fakol nebo projekt\u2026', 'Search issue or project\u2026'));
    return true;
  });

  register('tagFilter', function () {
    var links = $$('#sidebar ul.tags-cloud a');
    if (!links.length || !window.URLSearchParams) return false;
    var cur = new URLSearchParams(doc.location.search);
    if (cur.getAll('f[]').indexOf('tags') < 0 || cur.get('op[tags]') !== '=') return;
    var on = cur.getAll('v[tags][]');
    links.forEach(function (a) {
      var name = new URLSearchParams(a.search).get('v[tags][]');
      if (on.indexOf(name) < 0) return;
      var p = new URLSearchParams(doc.location.search);
      var rest = on.filter(function (t) { return t !== name; });
      p.delete('v[tags][]');
      rest.forEach(function (t) { p.append('v[tags][]', t); });
      if (!rest.length) {
        var f = p.getAll('f[]').filter(function (x) { return x !== 'tags'; });
        p.delete('f[]'); p.delete('op[tags]');
        f.forEach(function (x) { p.append('f[]', x); });
      }
      a.href = doc.location.pathname + '?' + p.toString();
      a.classList.add('rf-tag-on');
    });
  });

  register('plainExcerpts', function () {
    $$('#search-results dt > a').forEach(function (a) {
      var n = a.firstChild, m = n && n.nodeType === 3 && /^(.*? #\d+) \(([^)]+)\):/.exec(n.data);
      if (!m) return;
      n.data = m[1] + ':' + n.data.slice(m[0].length);
      var s = el('span', 'rf-st', m[2]);
      s.setAttribute('data-rf-st', m[2]);
      a.parentNode.insertBefore(s, a);
    });
    var ds = $$('#search-results dd .description, #activity dd .description');
    if (!ds.length) return false;
    var inl = /^(a|b|i|u|s|em|strong|span|code|sub|sup|mark|small|del|ins|font)$/i;
    var ta = doc.createElement('textarea');
    function dec(t) { ta.innerHTML = t.replace(/</g, '&lt;'); return ta.value; }
    ds.forEach(function (d) {
      var open = false, sp = true, last = null;
      Array.prototype.slice.call(d.childNodes).forEach(function (n) {
        var t = n.textContent, j;
        if (open) {
          j = t.indexOf('>');
          if (j < 0) { d.removeChild(n); return; }
          t = t.slice(j + 1); open = false;
        }
        t = t.replace(/<\/?([a-z][\w-]*|!--)[^<>]*>/gi, function (m, g) { return inl.test(g) ? '' : ' '; });
        j = t.search(/<\/?([a-z!][^<>]*)?$/i);
        if (j >= 0) { t = t.slice(0, j); open = true; }
        t = dec(t).replace(/[ \t\r\n]+/g, ' ');
        if (sp) t = t.replace(/^ /, '');
        if (!t) { d.removeChild(n); return; }
        n.textContent = t; sp = t.slice(-1) === ' '; last = n;
      });
      if (last) last.textContent = last.textContent.replace(/ $/, '');
      if (!d.textContent) d.hidden = true;
    });
  });

  register('issuesList', function () {
    if (!/\bcontroller-issues\b/.test(doc.body.className) ||
        !/\baction-index\b/.test(doc.body.className)) return false;
    var table = $('#content table.list.issues');
    var queryForm = $('#content #query_form');

    if (queryForm) {
      queryChips($$('#sidebar a[href$="issues?set_filter=1"]').slice(0, 1)
        .concat($$('#sidebar ul.queries a.query')), queryForm);
    }

    if (!table) return;

    markIssueTable(table, true);
  });

  function decorateIssueDetail(details) {
    var attrs = $('.attributes', details);
    if (attrs) attrs.classList.add('rf-meta');
    var as = $('.attribute.assigned-to .value', details);
    if (as && !$('.rf-av', as)) {
      var name = as.textContent.trim();
      if (name && name !== '-') as.insertBefore(avatarEl(name), as.firstChild);
    }
  }

  register('issueDetail', function () {
    if (!/\bcontroller-issues\b/.test(doc.body.className) ||
        !/\baction-show\b/.test(doc.body.className)) return false;
    var details = $('#content .issue.details');
    if (!details) return false;
    decorateIssueDetail(details);
    $$('#issue_tree table.issues, #relations table.issues').forEach(function (t) { markIssueTable(t); });
    doc.addEventListener('rf:issue-detail-updated', function (e) {
      var r = e.detail && e.detail.root;
      if (r) decorateIssueDetail(r);
    });
  });

  register('issueForm', function () {
    if (!/\bcontroller-issues\b/.test(doc.body.className) ||
        !/\baction-(edit|new|update|create|show)\b/.test(doc.body.className)) return false;
    var form = $('#issue-form');
    if (!form) return false;

    var MAIN = ['#issue_subject', '#issue_description', '#issue_tag_list', '.fcl-editor'];
    var SIDE = ['#issue_due_date', '#mw-form-plan', '#issue_project_id', '#project_id', '#issue_assigned_to_id',
                '#issue_status_id', '#issue_tracker_id', '#issue_priority_id'];
    var FIELD = 'input:not([type=hidden]), select, textarea';
    var obs = null;

    function blk(f) { return f && (f.closest('.frt-field, .fcl') || f.closest('p')); }

    function apply() {
      if (obs) obs.disconnect();
      try {
        var allAttr = $('#all_attributes', form);
        if (!allAttr) return;

        var grid = $('.rf-form-grid', form);
        if (!grid) {
          grid = el('div', 'rf-form-grid');
          grid.appendChild(el('div', 'rf-form-col'));
          grid.appendChild(el('div', 'rf-form-col rf-form-side'));
          allAttr.insertBefore(grid, allAttr.firstChild);
        }
        var main = grid.children[0], side = grid.children[1];
        function place(list, col) {
          list.forEach(function (sel) {
            var b = blk($(sel, form));
            if (b && !grid.contains(b)) col.appendChild(b);
          });
        }
        place(MAIN, main);
        place(SIDE, side);

        var details = $('details.rf-adv', form);
        if (!details) {
          details = el('details', 'rf-adv');
          details.appendChild(el('summary', null, tr2('Dal\u0161\u00ed mo\u017enosti', 'More options')));
        }
        $$('p, .frt-field', allAttr).forEach(function (n) {
          var b = blk(n);
          if (!b || grid.contains(b) || !$(FIELD, b)) return;
          ($('label .required', b) ? side : details).appendChild(b);
        });
        if (details.querySelector(FIELD)) {
          side.appendChild(details);
          if ($('#errorExplanation')) details.open = true;
        }
        var desc = $('#issue_description_and_toolbar', form);
        if (desc && desc.style.display === 'none') {
          desc.style.display = '';
          $$('a[onclick*="issue_description_and_toolbar"]', form).forEach(function (a) { a.style.display = 'none'; });
        }
      } finally {
        if (obs) obs.observe(form, { childList: true, subtree: true });
      }
    }

    if (window.MutationObserver) {
      obs = new MutationObserver(function () {
        if (!$('.rf-form-grid', form)) return apply();
        var due = blk($('.rf-form-side #issue_due_date', form)), mw = $('#mw-form-plan', form);
        if (due && mw && due.nextElementSibling !== mw) due.after(mw);
      });
    }
    apply();

    var folds = {};
    ['log_time', 'add_notes'].forEach(function (id) {
      var fs = $('#' + id, form), lg = fs && $(':scope > legend', fs);
      if (!lg) return;
      var set = folds[id] = function (o) {
        fs.classList.toggle('rf-open', o);
        lg.setAttribute('aria-expanded', String(o));
      };
      fs.classList.add('rf-fold');
      lg.tabIndex = 0;
      lg.setAttribute('role', 'button');
      set($$('input[type=text], textarea', fs).some(function (f) { return f.value; }));
      var flip = function () { set(!fs.classList.contains('rf-open')); };
      lg.addEventListener('click', flip);
      lg.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); }
      });
    });

    var upd = $('#update'), card = $('#content > .issue.details');
    if (upd && upd.contains(form) && card) {
      var hist = $('#history'), viaEdit = false, mark = doc.createComment('');
      if (hist && hist.compareDocumentPosition(upd) & 4) upd.after(hist);
      var cl = function () { return $('#friendly-checklist') || $('[data-fcl-block]'); };
      if (cl() && card.contains(cl())) cl().before(mark);
      var editing = function () {
        var on = upd.style.display !== 'none', c = cl(), fs = $('#all_attributes', form);
        doc.body.classList.toggle('rf-editing', on);
        if (on && !viaEdit && folds.add_notes) folds.add_notes(true);
        if (!on) viaEdit = false;
        if (!c || !mark.parentNode) return;
        if (on && fs) (fs.closest('fieldset') || fs).after(c);
        else if (!on) mark.after(c);
      };
      editing();
      if (window.MutationObserver) new MutationObserver(editing).observe(upd, { attributes: true, attributeFilter: ['style'] });
      doc.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a[onclick*="showAndScrollTo"]');
        if (!a || !/update/.test(a.getAttribute('onclick'))) return;
        e.preventDefault();
        e.stopPropagation();
        viaEdit = true;
        doc.body.classList.add('rf-editing');
        upd.style.display = '';
        window.scrollTo(0, 0);
      }, true);
    }

    (function buildActionBar() {
      if ($('.rf-actionbar', form)) return;
      var submits = $$('input[type=submit]', form);
      if (!submits.length) return;
      var bar = el('div', 'rf-actionbar');
      submits.forEach(function (s) { bar.appendChild(s); });
      $$(':scope > a', form).forEach(function (a) { bar.appendChild(a); });
      form.appendChild(bar);
    })();
  });

  register('myPage', function () {
    if (!/\bcontroller-my\b/.test(doc.body.className) ||
        !/\baction-page\b/.test(doc.body.className)) return false;
    var myPage = $('#my-page');
    var loggedAs = userLink();
    if (!myPage || !loggedAs) return false;
    var first = currentUserFirst(loggedAs);
    var h = new Date().getHours();
    var word = h < (CS ? 10 : 12) ? tr2('Dobr\u00e9 r\u00e1no', 'Good morning') : h < 18 ? tr2('Dobr\u00fd den', 'Good afternoon') : tr2('Dobr\u00fd ve\u010der', 'Good evening');
    var g = el('div', 'rf-greeting');
    g.appendChild(el('div', 'rf-greeting-title', word + ', ' + first + ' \ud83d\udc4b'));
    var today = new Date().toLocaleDateString(tr2('cs-CZ', 'en'), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    g.appendChild(el('div', 'rf-greeting-sub', today));
    myPage.parentNode.insertBefore(g, myPage);
    var mark = function () { $$('#my-page table.list.issues').forEach(function (t) { markIssueTable(t); }); };
    mark();
    if (window.MutationObserver) new MutationObserver(mark).observe(myPage, { childList: true, subtree: true });
  });

  function treeLevel(tr) {
    var m = /\bidnt-(\d+)/.exec(tr.className);
    return m ? +m[1] : 0;
  }
  function projectTree(table) {
    var rows = $$('tbody tr', table);
    rows.forEach(function (tr, i) {
      var cell = $('td.name', tr);
      if (!cell || !tr.classList.contains('parent')) return;
      var btn = el('button', 'rf-tree-toggle');
      btn.type = 'button';
      btn.setAttribute('aria-expanded', 'true');
      btn.setAttribute('aria-label', tr2('Podprojekty', 'Subprojects'));
      btn.addEventListener('click', function () {
        var open = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', String(open));
        var base = treeLevel(tr), skip = Infinity;
        for (var j = i + 1; j < rows.length && treeLevel(rows[j]) > base; j++) {
          var lv = treeLevel(rows[j]);
          if (lv > skip) continue;
          skip = Infinity;
          rows[j].hidden = !open;
          var inner = open && $('.rf-tree-toggle', rows[j]);
          if (inner && inner.getAttribute('aria-expanded') === 'false') skip = lv;
        }
      });
      cell.insertBefore(btn, cell.firstChild);
    });
  }

  register('projects', function () {
    if (!/\bcontroller-projects\b/.test(doc.body.className) ||
        !/\baction-index\b/.test(doc.body.className)) return false;
    var index = $('#projects-index');

    var queryForm = $('#content #query_form');
    if (queryForm && !$('#content .rf-chips')) {
      var search = (doc.location && doc.location.search) || '';
      var filterOn = !!$('#sidebar ul.queries a.query.selected')
        || /[?&]query_id=/.test(search)
        || /[?&]f(?:%5B%5D|\[\])=/.test(search);
      var reset = filterOn ? $('#content #query_form a.icon-reload') : null;
      queryChips((reset ? [reset] : []).concat($$('#sidebar ul.queries a.query')), queryForm);
    }
    var tree = $('#content table.list.projects');
    if (tree) projectTree(tree);
    if (!index) return;

    $$('a.project', index).forEach(function (a) {
      var box = a.parentElement;
      if ($('.rf-proj-mark', box)) return;
      var n = a.textContent.trim();
      var tokens = n.split(/[^\p{L}\p{N}_]+/u).filter(Boolean);
      var ini = '?';
      if (tokens.length) {
        if (n === n.toUpperCase() && n.length <= 3) {
          ini = n;
        } else {
          ini = tokens[0].charAt(0).toUpperCase();
          if (tokens.length > 1) {
            ini += tokens[1].charAt(0);
          } else if (tokens[0].length > 1) {
            ini += tokens[0].charAt(1);
          }
        }
      }
      var mark = el('span', 'rf-proj-mark', ini);
      var c = avColor(n);
      mark.style.color = c;
      mark.style.background = c + '18';
      box.insertBefore(mark, box.firstChild);
    });

    function starSet(b, on) {
      b.classList.toggle('rf-proj-star-on', !!on);
      if (b.tagName !== 'BUTTON') return;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.title = on ? tr2('Odebrat ze z\u00e1lo\u017eek', 'Remove bookmark') : tr2('P\u0159idat do z\u00e1lo\u017eek', 'Add bookmark');
    }
    function starClick(e) {
      var b = this, was = b.classList.contains('rf-proj-star-on');
      e.preventDefault();
      e.stopPropagation();
      if (b.disabled || !window.fetch) return;
      var old = $('.rf-proj-alert');
      if (old) old.remove();
      var f = doc.activeElement === b;
      b.disabled = true;
      starSet(b, !was);
      var h = drawerCsrfHeaders();
      h.Accept = 'text/javascript';
      window.fetch(b.getAttribute('data-url'), { method: was ? 'DELETE' : 'POST', credentials: 'same-origin', headers: h })
        .then(function (r) {
          if (!r.ok) throw r;
          var link = $('a.project', b.parentNode.firstElementChild);
          try { if (link) favToggle(link, !was); } catch (e) {}
        })
        .catch(function () {
          starSet(b, was);
          var a = el('div', 'flash error rf-proj-alert', tr2('Z\u00e1lo\u017eku se nepoda\u0159ilo zm\u011bnit. Zkuste to pros\u00edm znovu.', 'The bookmark could not be changed. Please try again.'));
          a.setAttribute('role', 'alert');
          index.parentNode.insertBefore(a, index);
        })
        .then(function () { b.disabled = false; if (f && (!doc.activeElement || doc.activeElement === doc.body)) b.focus(); });
    }

    $$('#projects-index > ul.projects > li.root').forEach(function (li) {
      var box = li.firstElementChild;
      if (!box) return;

      if (!$('.rf-proj-star', li)) {
        var rootLink = $('a.project', box);
        var on = rootLink && rootLink.classList.contains('icon-bookmarked-project');
        var live = rootLink && userLink();
        var star = el(live ? 'button' : 'span', 'rf-proj-star');
        if (live) {
          star.type = 'button';
          star.setAttribute('aria-label', tr2('Z\u00e1lo\u017eka ', 'Bookmark ') + rootLink.textContent.trim());
          star.setAttribute('data-url', rootLink.getAttribute('href') + '/bookmark');
          star.addEventListener('click', starClick);
        } else star.setAttribute('aria-hidden', 'true');
        starSet(star, on);
        star.appendChild(svg('star', 16));
        li.appendChild(star);
      }

      if (!$('.rf-proj-meta', li)) {
        var sub = null, kids = li.children;
        for (var i = 0; i < kids.length; i++) {
          if (kids[i].tagName === 'UL' && kids[i].classList.contains('projects')) { sub = kids[i]; break; }
        }
        if (sub) {
          var n = 0, items = sub.children;
          for (var j = 0; j < items.length; j++) if (items[j].tagName === 'LI') n++;
          if (n) li.appendChild(el('div', 'rf-proj-meta', subLabel(n)));
        }
      }
    });
  });

  register('queryToggle', function () {
    var form = $('#content #query_form');
    var box = form && $('#query_form_with_buttons', form);
    if (!box || $('.rf-qt-btn')) return false;
    var btn = el('button', 'rf-qt-btn');
    btn.setAttribute('aria-controls', box.id);
    btn.appendChild(svg('filter', 15));
    btn.appendChild(el('span', null, tr2('Filtry a mo\u017enosti', 'Filters and options')));
    var n = btn.appendChild(el('span', 'rf-qt-n'));
    function count() {
      var c = $$('#filters-table input:checked', form).length;
      n.textContent = c;
      n.hidden = !c;
    }
    function set(open) {
      form.classList.toggle('rf-qt-open', open);
      btn.setAttribute('aria-expanded', String(open));
    }
    btn.addEventListener('click', function () {
      var open = !form.classList.contains('rf-qt-open');
      set(open);
      var lg = open && $('#filters.collapsed > legend', form);
      if (lg) lg.click();
    });
    form.addEventListener('change', count);
    var table = $('#filters-table', form);
    if (table && window.MutationObserver) new MutationObserver(count).observe(table, { childList: true });
    count();
    form.classList.add('rf-qt');
    set(!!$('#errorExplanation', form));
    var bar = $('#content > .contextual');
    if (bar) bar.insertBefore(btn, bar.firstChild);
    else form.parentNode.insertBefore(el('div', 'rf-qt-bar'), form).appendChild(btn);
  });

  function periodHead(form, prev, next, showToday, extra) {
    var head = el('div', 'rf-cal-head');
    var ms = $('select#month', form), ys = $('select#year', form), mn = $('input#months', form);
    var title = '';
    if (ms && ys) {
      var m = ms.selectedIndex, y = +ys.value, n = mn ? Math.max(1, +mn.value || 1) : 1;
      var name = function (i) { return ms.options[i].textContent.trim(); };
      title = name(m) + ' ' + y;
      if (n > 1) { var e = m + n - 1; title += ' \u2013 ' + name(e % 12) + ' ' + (y + Math.floor(e / 12)); }
    }
    head.appendChild(el('div', 'rf-cal-title', title));
    var navs = head.appendChild(el('div', 'rf-cal-navs'));
    [[prev, 'chevL'], [next, 'chevR']].forEach(function (p) {
      if (!p[0]) return;
      var a = p[0].cloneNode(false);
      var label = p[0].textContent.replace(/[\u00ab\u00bb|]/g, '').trim();
      a.className = 'rf-cal-nav';
      a.setAttribute('aria-label', label);
      a.title = label;
      a.appendChild(svg(p[1], 16));
      navs.appendChild(a);
      p[0].removeAttribute('accesskey');
    });
    (extra || []).forEach(function (x) { head.appendChild(x); });
    var ref = prev || next;
    if (ref && showToday) {
      var now = new Date(), u = new URL(ref.href, window.location.href);
      u.searchParams.set('month', now.getMonth() + 1);
      u.searchParams.set('year', now.getFullYear());
      var t = head.appendChild(el('a', 'rf-cal-today', tr2('Dnes', 'Today')));
      t.href = u.pathname + u.search;
    }
    var btn = $('#content button.rf-qt-btn');
    if (btn) {
      var bar = btn.parentNode;
      head.appendChild(btn);
      if (bar.classList.contains('rf-qt-bar') && !bar.children.length) bar.parentNode.removeChild(bar);
    }
    form.parentNode.insertBefore(head, form);
    return head;
  }

  register('calendar', function () {
    var cal = $('#content ul.cal');
    var form = $('#content #query_form');
    var pager = form && $('.contextual.pagination', form);
    if (!cal || !pager) return false;
    periodHead(form, $('.previous a', pager), $('.next a', pager), !$('.calbody.today', cal));
    $$('div.issue', cal).forEach(function (ev) {
      var a = $('a.issue', ev);
      if (!a) return;
      ev.classList.add('rf-cal-ev');
      var n = a.nextSibling, subj = '';
      if (n && n.nodeType === 3) { subj = n.nodeValue.replace(/^\s*:\s*/, '').trim(); ev.removeChild(n); }
      Array.prototype.slice.call(ev.childNodes).forEach(function (c) {
        var txt = c.nodeType === 3 && c.nodeValue.replace(/\s*-\s*$/, '').trim();
        if (txt && (c.compareDocumentPosition(a) & 4)) ev.replaceChild(el('span', 'rf-cal-proj', txt), c);
      });
      var id = (a.textContent.match(/#\d+/) || [''])[0];
      a.textContent = '';
      a.appendChild(el('span', 'rf-cal-id', id));
      a.appendChild(doc.createTextNode(' ' + subj));
    });
    cal.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
      var ev = e.target.closest('div.rf-cal-ev');
      if (!ev || e.target.closest('.tip, input')) return;
      var a = $('a.issue', ev);
      if (drawer && drawerEnabled()) {
        var m = /\/issues\/(\d+)/.exec(a.getAttribute('href') || '');
        if (m) { e.preventDefault(); drawer.open(m[1]); return; }
      }
      if (!e.target.closest('a')) a.click();
    });
    root.classList.add('rf-cal');
  });

  register('gantt', function () {
    var area = $('#content #gantt_area');
    var form = $('#content #query_form');
    var bar = form && $('#query_form_with_buttons > p.contextual', form);
    if (!area || !bar) return false;
    var spans = $$(':scope > span', bar);
    var months = spans[1] ? $$('a', spans[1]) : [];
    var zoom = el('div', 'rf-cal-navs rf-gantt-zoom');
    [['.icon-zoom-out', 'minus'], ['.icon-zoom-in', 'plus']].forEach(function (z) {
      var src = spans[0] && $(z[0], spans[0]);
      if (!src) return;
      var lab = src.textContent.trim();
      var b = src.tagName === 'A' ? src.cloneNode(false) : el('span');
      b.className = 'rf-cal-nav' + (src.tagName === 'A' ? '' : ' rf-disabled');
      if (src.tagName !== 'A') b.setAttribute('aria-disabled', 'true');
      b.setAttribute('aria-label', lab);
      b.title = lab;
      b.appendChild(svg(z[1], 16));
      zoom.appendChild(b);
    });
    periodHead(form, months[0], months[1], !$('#today_line', area), zoom.children.length ? [zoom] : []);
    var table = area.closest('table.gantt-table');
    if (table) table.parentNode.insertBefore(el('div', 'rf-gantt-card'), table).appendChild(table);
    $$('.gantt_hdr > a[title]', area).forEach(function (a) {
      if (parseInt(a.parentNode.style.width, 10) >= 70) a.textContent = a.title;
    });
    root.classList.add('rf-gantt');
  });

  register('overview', function () {
    var body = doc.body;
    if (!body ||
        body.className.indexOf('controller-projects') < 0 ||
        body.className.indexOf('action-show') < 0) return false;
    var content = $('#content');
    if (!content) return false;

    var h1 = $('#header h1');
    var name = ((h1 ? h1.textContent : doc.title) || '').trim();
    if (!name) return false;

    var hero = el('div', 'rf-overview-hero');
    var mark = el('div', 'rf-ov-mark', initials(name));
    var mc = avColor(name);
    mark.style.color = mc;
    mark.style.background = mc + '18';
    hero.appendChild(mark);

    var head = el('div', 'rf-ov-head');
    head.appendChild(el('div', 'rf-ov-name', name));
    var wiki = $('.wiki', content);
    var desc = wiki ? wiki.textContent.trim() : '';
    if (desc) head.appendChild(el('div', 'rf-ov-desc', desc));
    hero.appendChild(head);

    var open = 0, total = 0, haveNums = false;
    $$('table.issue-report tbody tr', content).forEach(function (tr) {
      var tds = $$('td', tr);
      if (tds.length < 4) return;
      var o = parseInt((tds[1].textContent || '').replace(/[^0-9]/g, ''), 10);
      var t = parseInt((tds[3].textContent || '').replace(/[^0-9]/g, ''), 10);
      if (!isNaN(o)) { open += o; haveNums = true; }
      if (!isNaN(t)) { total += t; }
    });
    if (haveNums && total > 0) {
      var closed = total - open;
      if (closed < 0) closed = 0;
      var pct = Math.round(closed / total * 100);
      var prog = el('div', 'rf-ov-progress');
      prog.appendChild(el('div', 'rf-ov-progress-label',
        open + tr2(' otev\u0159en\u00fdch / ', ' open / ') + total + tr2(' celkem', ' total')));
      var track = el('div', 'rf-ov-track');
      track.setAttribute('role', 'progressbar');
      track.setAttribute('aria-valuenow', String(pct));
      track.setAttribute('aria-valuemin', '0');
      track.setAttribute('aria-valuemax', '100');
      track.setAttribute('aria-label', tr2('Hotovo ', 'Done ') + pct + '%');
      var fill = el('div', 'rf-ov-fill');
      fill.style.width = pct + '%';
      track.appendChild(fill);
      prog.appendChild(track);
      hero.appendChild(prog);
    }

    var grid = el('div', 'rf-ov-grid');

    var membersBox = $('.members.box', content) || $('.block-projectmembers', content);
    if (membersBox) {
      var byHref = {}, order = [];
      $$('a[href^="/users/"]', membersBox).forEach(function (a) {
        var href = a.getAttribute('href');
        if (byHref[href]) return;
        byHref[href] = a.textContent.trim();
        order.push(href);
      });
      if (order.length) {
        var mcard = el('div', 'rf-ov-card');
        var mhead = el('div', 'rf-ov-card-head');
        mhead.appendChild(doc.createTextNode(tr2('\u010clenov\u00e9 t\u00fdmu ', 'Team members ')));
        mhead.appendChild(el('span', 'rf-ov-count', String(order.length)));
        mcard.appendChild(mhead);
        var avs = el('div', 'rf-ov-avatars');
        var MAX = 6;
        order.slice(0, MAX).forEach(function (href) {
          var nm = byHref[href];
          var a = avatarEl(nm);
          a.classList.add('rf-ov-av');
          a.setAttribute('aria-label', nm);
          a.removeAttribute('aria-hidden');
          a.setAttribute('role', 'img');
          avs.appendChild(a);
        });
        var rolePs = $$('p', membersBox);
        var roles = null;
        if (rolePs.length) {
          roles = el('div', 'rf-ov-roles');
          roles.id = 'rf-ov-roles-' + (++rfOvRolesSeq);
          rolePs.forEach(function (p) {
            var line = p.cloneNode(true);
            line.className = 'rf-ov-role';
            roles.appendChild(line);
          });
        }

        if (order.length > MAX) {
          var extra = order.length - MAX;
          if (roles) {
            var moreBtn = el('button', 'rf-ov-av rf-ov-av-more', '+' + extra);
            moreBtn.type = 'button';
            moreBtn.setAttribute('aria-expanded', 'false');
            moreBtn.setAttribute('aria-controls', roles.id);
            moreBtn.setAttribute('aria-label', tr2('Zobrazit v\u0161echny \u010dleny', 'Show all members'));
            roles.hidden = true;
            moreBtn.addEventListener('click', function () {
              var open = roles.hidden;
              roles.hidden = !open;
              moreBtn.setAttribute('aria-expanded', String(open));
            });
            avs.appendChild(moreBtn);
          } else {
            avs.appendChild(el('span', 'rf-ov-av rf-ov-av-more', '+' + extra));
          }
        }

        mcard.appendChild(avs);
        if (roles) mcard.appendChild(roles);
        grid.appendChild(mcard);
      }
    }

    var subList = $('.projects.box ul.subprojects', content) || $('ul.subprojects', content);
    if (subList) {
      var links = $$('li a', subList);
      if (links.length) {
        var subCounts = null, dataNode = $('script[data-rf-subproject-counts]');
        if (dataNode) { try { subCounts = JSON.parse(dataNode.textContent); } catch (e) { subCounts = null; } }
        var scard = el('div', 'rf-ov-card');
        scard.appendChild(el('div', 'rf-ov-card-head', tr2('Podprojekty', 'Subprojects')));
        var list = el('div', 'rf-ov-sublist');
        links.forEach(function (a) {
          var row = el('a', 'rf-ov-subitem');
          row.setAttribute('href', a.getAttribute('href'));
          var dot = el('span', 'rf-ov-dot');
          var nm = a.textContent.trim();
          dot.style.background = avColor(nm);
          row.appendChild(dot);
          row.appendChild(el('span', 'rf-ov-subname', nm));
          var key = subCounts && subKey(a.getAttribute('href'));
          var cnt = key && Object.prototype.hasOwnProperty.call(subCounts, key) ? subCounts[key] : 0;
          if (typeof cnt === 'number' && cnt > 0) {
            var badge = el('span', 'rf-ov-subcount', '+' + cnt);
            badge.setAttribute('title', subLabel(cnt));
            badge.setAttribute('aria-hidden', 'true');
            row.setAttribute('aria-label', nm + ', ' + subLabel(cnt));
            row.appendChild(badge);
          }
          list.appendChild(row);
        });
        scard.appendChild(list);
        grid.appendChild(scard);
      }
    }

    var ctx = $('.contextual', content);
    if (ctx) content.insertBefore(hero, ctx.nextSibling);
    else content.insertBefore(hero, content.firstChild);

    var extras = $$('[data-rf-ov-extra]', content);
    extras.forEach(function (node) { grid.insertBefore(node, grid.firstChild); });
    if (grid.childNodes.length) content.insertBefore(grid, hero.nextSibling);

    root.classList.add('rf-overview');
  });

  function buildHelpSection(link, coreHelp) {
    var list = coreHelp.parentNode && $('ul.menu-children', coreHelp.parentNode);
    var items = list ? $$('a', list) : [];
    if (!items.length) return;

    var details = el('details', 'rf-help');
    var summary = el('summary', 'rf-user-link rf-help-summary');
    while (link.firstChild) summary.appendChild(link.firstChild);
    var label = (link.getAttribute('title') || summary.textContent || '').trim();
    summary.setAttribute('aria-label', label || coreHelp.textContent.trim() || tr2('N\u00e1pov\u011bda', 'Help'));
    details.appendChild(summary);

    var box = el('div', 'rf-help-items');
    items.forEach(function (src) {
      var a = src.cloneNode(true);
      a.className = 'rf-help-item';
      box.appendChild(a);
    });
    details.appendChild(box);
    link.parentNode.replaceChild(details, link);
  }

  register('authBrand', function () {
    var h1 = $('body.controller-account #header h1');
    if (!h1 || userLink() || $('.rf-brand-mark', h1)) return false;
    var name = h1.textContent.trim();
    if (!name) return false;
    h1.insertBefore(el('span', 'rf-brand-mark', name.charAt(0).toUpperCase()), h1.firstChild);
  });

  register('helpMenu', function () {
    var link = $('#rf-sidebar .rf-help-link');
    var coreHelp = $('#top-menu a.help');
    if (!link || !coreHelp) return false;
    setTimeout(function () {
      try {
        buildHelpSection(link, coreHelp);
      } catch (e) {
      }
    }, 0);
  });

  register('newObjectMenu', function () {
    var header = $('#header');
    var trigger = $('#main-menu #new-object') || $('#main-menu a.new-object');
    var list = trigger && trigger.parentNode && $('ul.menu-children', trigger.parentNode);
    var items = list ? $$('a', list) : [];
    if (!header || !items.length) return false;

    var primary = $('#header a.rf-btn-new');
    var primaryHref = primary && primary.getAttribute('href');
    var box = el('div', 'rf-new-items');
    var kept = 0;

    var fullFormTarget = newIssueTarget();
    if (fullFormTarget && fullFormTarget.href && fullFormTarget.label) {
      var fullFormItem = fullFormTarget.el ? fullFormTarget.el.cloneNode(true) : el('a');
      fullFormItem.className = 'rf-new-item';
      fullFormItem.setAttribute('href', fullFormTarget.href);
      if (!fullFormTarget.el) fullFormItem.textContent = fullFormTarget.label;
      box.appendChild(fullFormItem);
      kept++;
    }

    items.forEach(function (src) {
      var href = src.getAttribute('href');
      if (!href || href === primaryHref) return;
      var a = src.cloneNode(true);
      a.className = 'rf-new-item';
      a.setAttribute('href', href);
      box.appendChild(a);
      kept++;
    });
    if (!kept) return false;

    var details = el('details', 'rf-new');
    var summary = el('summary', 'rf-new-summary');
    summary.appendChild(svg('plus', 14));
    summary.setAttribute('aria-label', (trigger.getAttribute('title') || '').trim() || tr2('P\u0159idat', 'Add'));
    details.appendChild(summary);
    details.appendChild(box);
    if (primary && primary.parentNode === header) header.insertBefore(details, primary.nextSibling);
    else header.appendChild(details);

    doc.addEventListener('click', function (e) {
      if (details.open && !details.contains(e.target)) details.open = false;
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && details.open) details.open = false;
    });
  });

  register('widthToggle', function () {
    var header = $('#header');
    if (!header || !root.classList.contains('rf-nav')) return false;
    var btn = el('button', 'rf-width-toggle');
    btn.type = 'button';
    btn.appendChild(svg('width', 15));
    function sync() {
      var wide = root.classList.contains('rf-wide');
      btn.setAttribute('aria-pressed', wide ? 'true' : 'false');
      var w = tr2('\u0160\u00ed\u0159ka obsahu', 'Content width');
      btn.setAttribute('aria-label', w);
      btn.title = w + (wide ? tr2(': pln\u00e1', ': full') : tr2(': pohodln\u00e1', ': comfortable'));
    }
    sync();
    btn.addEventListener('click', function () {
      var wide = root.classList.toggle('rf-wide');
      try { window.localStorage.setItem('rf.wide', wide ? '1' : '0'); } catch (e) {}
      sync();
    });
    header.appendChild(btn);
  });

  register('slimSidebar', function () {
    var sidebar = $('#rf-sidebar');
    var user = sidebar && $('.rf-user', sidebar);
    if (!user) return false;
    var btn = el('button', 'rf-slim-toggle');
    btn.type = 'button';
    btn.appendChild(svg('collapse', 16));
    function sync() {
      var slim = root.classList.contains('rf-slim');
      var label = slim ? 'Rozbalit menu' : 'Sbalit menu';
      btn.setAttribute('aria-pressed', String(slim));
      btn.setAttribute('aria-label', label);
      btn.title = label;
    }
    sync();
    btn.addEventListener('click', function (e) {
      var slim = root.classList.toggle('rf-slim');
      sidebar.classList.toggle('rf-slim-hold', slim);
      if (e.detail) btn.blur();
      try { window.localStorage.setItem('rf.slim', slim ? '1' : '0'); } catch (e) {}
      sync();
    });
    function release() { sidebar.classList.remove('rf-slim-hold'); }
    sidebar.addEventListener('mouseleave', function () {
      release();
      var a = doc.activeElement;
      if (!root.classList.contains('rf-slim') || !sidebar.contains(a)) return;
      try { if (!a.matches(':focus-visible')) a.blur(); } catch (e) {}
    });
    sidebar.addEventListener('focusin', function (e) { if (e.target !== btn) release(); });
    user.parentNode.insertBefore(btn, user);
  });

  register('mobileBar', function () {
    if (!$('#rf-sidebar') && !userLink()) return false;
    var DEFS = [
      ['#top-menu a.my-page, #rf-sidebar [data-rf-nav-key="home"]', 'home'],
      ['#main-menu a.issues', 'tasks'],
      [NEW_ISSUE_SEL, 'plus'],
      ['#main-menu a.agile, #main-menu a.kanban', 'kanban'],
      ['#main-menu a.calendar', 'calendar']
    ];
    var bar = el('nav', 'rf-mobilebar');
    bar.id = 'rf-mobilebar';
    bar.setAttribute('aria-label', tr2('Mobiln\u00ed navigace', 'Mobile navigation'));
    var added = 0;
    DEFS.forEach(function (def) {
      var src = $(def[0]);
      var key = def[1] === 'tasks' ? 'issues' : def[1];
      var target = key === 'plus' ? newIssueTarget() : null;
      var globalHref = key === 'issues' ? '/issues' : key === 'calendar' ? '/issues/calendar' : key === 'kanban' ? globalKanban() : null;
      if (key === 'kanban' && !globalHref) return;
      if (!src && !globalHref && !(target && target.href)) return;
      var a = el('a');
      a.setAttribute('href', globalHref || (target && target.href) || src.getAttribute('href'));
      var side = $('#rf-sidebar [data-rf-nav-key="' + key + '"] .rf-nav-label');
      var label = src ? src.textContent.trim() : target ? target.label : side ? side.textContent : '';
      if (!label) {
        try { label = localStorage.getItem('rf.navLabel.' + (root.lang || '') + '.' + key); } catch (e) {}
        label = label || (key === 'issues' ? tr2('\u00dakoly', 'Issues') : key === 'calendar' ? tr2('Kalend\u00e1\u0159', 'Calendar') : 'Kanban');
      }
      a.className = def[1] === 'plus' ? 'rf-mob-item rf-mob-new' : 'rf-mob-item';
      a.setAttribute('aria-label', label);
      a.textContent = '';
      a.appendChild(svg(def[1], def[1] === 'plus' ? 19 : 17));
      if (def[1] !== 'plus') a.appendChild(el('span', 'rf-mob-label', label));
      bar.appendChild(a);
      added++;
    });
    if (added < 2) return false;
    doc.body.appendChild(bar);
  });

  register('issueDrawer', function () {
    var bc = doc.body.className;
    if (!(/\bcontroller-issues\b/.test(bc) && /\baction-index\b/.test(bc)) &&
        !(/\bcontroller-calendars\b/.test(bc) && $('#content ul.cal')) &&
        !(/\bcontroller-my\b/.test(bc) && /\baction-page\b/.test(bc)) &&
        !/\bcontroller-my_work\b/.test(bc)) return false;

    var overlay = el('div');
    overlay.id = 'rf-drawer';
    var panel = el('div', 'rf-drawer-panel');
    overlay.appendChild(panel);
    doc.body.appendChild(overlay);

    var reqSeq = 0;
    var openId = null;
    var loadingId = null;
    var reloadPending = false;

    function guard(kind) {
      if (!overlay.classList.contains('rf-drawer-open')) return true;
      return overlay.dispatchEvent(new CustomEvent('rf:drawer-before-replace', { cancelable: true, detail: { kind: kind } }));
    }

    function fillAvatars(scope) {
      $$('.rf-avatar[data-name]', scope || panel).forEach(function (a) {
        if (a.textContent.trim()) return;
        var name = a.getAttribute('data-name');
        a.textContent = initials(name);
        a.style.background = avColor(name);
      });
    }

    function relTime(date) {
      var s = (Date.now() - date.getTime()) / 1000;
      if (s < 45) return tr2('pr\u00e1v\u011b te\u010f', 'just now');
      if (s < 90) return tr2('p\u0159ed minutou', 'a minute ago');
      if (s < 2700) return tr2('p\u0159ed ', '') + Math.round(s / 60) + tr2(' minutami', ' minutes ago');
      if (s < 5400) return tr2('p\u0159ed hodinou', 'an hour ago');
      if (s < 79200) return tr2('p\u0159ed ', '') + Math.round(s / 3600) + tr2(' hodinami', ' hours ago');
      if (s < 129600) return tr2('v\u010dera', 'yesterday');
      if (s < 2592000) return tr2('p\u0159ed ', '') + Math.round(s / 86400) + tr2(' dny', ' days ago');
      return date.toLocaleDateString(tr2('cs-CZ', root.getAttribute('lang') || 'en'));
    }

    function relTimes() {
      $$('.rf-journal-time time[datetime]', panel).forEach(function (t) {
        var date = new Date(t.getAttribute('datetime'));
        if (isNaN(date)) return;
        if (!t.title) t.title = t.textContent.trim();
        t.textContent = relTime(date);
      });
    }

    function clampBlocks(scope) {
      var cfg = window.RedmineFriendlySupportConfig.drawer;
      var i18n = (cfg && cfg.i18n) || {};
      var s = scope || panel;
      var sel = '.rf-drawer-desc, .rf-journal-notes';
      var blocks = s.matches && s.matches(sel) ? [s] : $$(sel, s);
      blocks.forEach(function (block) {
        var next = block.nextElementSibling;
        if (next && next.classList.contains('rf-clamp-toggle')) next.remove();
        block.classList.remove('rf-clamp', 'rf-clamp-open');
        block.classList.add('rf-clamp');
        if (block.scrollHeight - block.clientHeight <= 2) {
          block.classList.remove('rf-clamp');
          return;
        }
        var btn = el('button', 'rf-clamp-toggle');
        btn.type = 'button';
        btn.textContent = i18n.showMore || 'more';
        btn.addEventListener('click', function () {
          var opened = block.classList.toggle('rf-clamp-open');
          btn.textContent = opened ? (i18n.showLess || 'less') : (i18n.showMore || 'more');
        });
        block.parentNode.insertBefore(btn, block.nextSibling);
      });
    }

    function close() {
      if (!guard('close')) return;
      overlay.classList.remove('rf-drawer-open');
      root.classList.remove('rf-drawer-lock');
    }

    function open(id) {
      if (!guard('open')) return;
      load(id);
    }

    function load(id) {
      var seq = ++reqSeq;
      openId = id;
      loadingId = id;
      reloadPending = false;
      var cfg = window.RedmineFriendlySupportConfig.drawer;
      overlay.classList.add('rf-drawer-open');
      root.classList.add('rf-drawer-lock');
      panel.setAttribute('data-issue-id', id);
      panel.innerHTML = '<div class="rf-drawer-loading">' + (cfg.i18n.loading || '') + '</div>';
      var url = replaceUrlTemplate(cfg.urls.showTemplate, id, '');
      window.fetch(url, { credentials: 'same-origin', headers: { 'Accept': 'text/html' } })
        .then(function (r) {
          if (!r.ok) { throw new Error('http ' + r.status); }
          return r.text();
        })
        .then(function (html) {
          if (seq !== reqSeq) return;
          loadingId = null;
          panel.innerHTML = html;
          fillAvatars();
          relTimes();
          clampBlocks();
          wirePanel(id);
          panel.dispatchEvent(new CustomEvent('rf:drawer-loaded', { bubbles: true }));
          if (reloadPending) { reloadPending = false; load(id); }
        })
        .catch(function () {
          if (seq !== reqSeq) return;
          loadingId = null;
          reloadPending = false;
          panel.innerHTML = '<div class="rf-drawer-error">' + (cfg.i18n.error || '') + '</div>';
        });
    }

    function refresh(id) {
      if (!guard('refresh')) {
        var ta = $('.rf-drawer-composer textarea', panel);
        if (ta) ta.value = '';
        return;
      }
      load(id);
    }

    function showError(host) {
      var i18n = window.RedmineFriendlySupportConfig.drawer.i18n || {};
      var box = $('.rf-drawer-alert', panel);
      if (!box) {
        box = el('div', 'rf-drawer-alert');
        box.setAttribute('role', 'alert');
      }
      var composer = $('.rf-drawer-composer', panel);
      if (host) host.appendChild(box);
      else if (composer) composer.parentNode.insertBefore(box, composer);
      else ($('.rf-drawer-scroll', panel) || $('.rf-drawer-inner', panel) || panel).appendChild(box);
      box.textContent = i18n.saveError || tr2('Nepoda\u0159ilo se ulo\u017eit. Zkuste to pros\u00edm znovu.', 'Could not save. Please try again.');
    }

    function submitComment(id, form) {
      var ta = $('textarea[name="issue[notes]"]', form);
      var notes = ta ? ta.value.trim() : '';
      if (!notes) return;
      var tokenEl = $('input[name="authenticity_token"]', form);
      var url = form.getAttribute('data-update-url') ||
                replaceUrlTemplate(window.RedmineFriendlySupportConfig.drawer.urls.issueTemplate, id, '');
      var body = new URLSearchParams();
      body.append('_method', 'patch');
      body.append('issue[notes]', notes);
      if (tokenEl) body.append('authenticity_token', tokenEl.value);
      var headers = drawerCsrfHeaders();
      headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8';
      headers['Accept'] = 'text/html';
      window.fetch(url, { method: 'POST', credentials: 'same-origin', headers: headers, body: body.toString() })
        .then(function (r) {
          if (!r.ok) { showError(); return; }
          refresh(id);
        })
        .catch(function () { showError(); });
    }

    function toggleChecklist(id, item) {
      var section = item.closest('.rf-drawer-checklist');
      if (!section) return;
      var box = $('.rf-check-toggle', item);
      function revert() { if (box) box.checked = !box.checked; }
      var tpl = section.getAttribute('data-toggle-url-template');
      var url = tpl.replace('__ITEM__', item.getAttribute('data-item-id'));
      var headers = drawerCsrfHeaders();
      headers['Accept'] = 'text/html';
      window.fetch(url, { method: 'POST', credentials: 'same-origin', headers: headers })
        .then(function (r) {
          if (!r.ok) { revert(); showError(section); return; }
          return r.text().then(function (html) {
            var host = $('.rf-drawer-checklist', panel);
            if (host) host.outerHTML = html;
          });
        })
        .catch(function () { revert(); showError(section); });
    }

    function wirePanel(id) {
      var form = $('.rf-drawer-composer', panel);
      if (form) {
        form.addEventListener('submit', function (e) { e.preventDefault(); submitComment(id, form); });
      }
    }

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) close();
    });
    panel.addEventListener('click', function (e) {
      if (e.target.closest('.rf-drawer-close')) close();
    });
    panel.addEventListener('click', function (e) {
      var toggle = e.target.closest('.rf-check-toggle');
      if (!toggle || toggle.disabled) return;
      var item = toggle.closest('.rf-check-item');
      if (!item) return;
      toggleChecklist(openId, item);
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && overlay.classList.contains('rf-drawer-open')) close();
    });

    doc.addEventListener('rf:drawer-reload', function (e) {
      var d = e.detail || {};
      if (overlay.classList.contains('rf-drawer-open') && String(d.issueId) === String(openId)) load(openId);
    });
    doc.addEventListener('rf:issue-updated', function (e) {
      var d = e.detail || {};
      if (loadingId != null && String(d.issueId) === String(loadingId)) reloadPending = true;
    });
    panel.addEventListener('rf:drawer-field-updated', function (e) {
      fillAvatars(e.target);
      clampBlocks(e.target.querySelector('.rf-drawer-desc') || e.target);
    });

    drawer = { open: open, close: close };
    return drawer;
  });


  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', run, { once: true });
  else run();
})();
