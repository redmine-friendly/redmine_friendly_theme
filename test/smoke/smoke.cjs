const pw = require(process.env.RF_PLAYWRIGHT || 'playwright');
const ENGINE = process.env.RF_BROWSER || 'chromium';
const fs = require('fs');
const path = require('path');

const BASE = process.env.RF_BASE;
if (!BASE) { console.error('RF_BASE=http://host:port is required'); process.exit(2); }
const DIR = process.env.RF_SMOKE_DIR || process.cwd();
const SHOTS = path.join(DIR, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const PASS = process.env.RF_PASS || fs.readFileSync(path.join(DIR, '.pass'), 'utf8').trim();
const P = JSON.parse(fs.readFileSync(path.join(DIR, 'params.json'), 'utf8'));
const report = [];

function note(r) { report.push(r); console.log(JSON.stringify(r)); }

async function inspect(page) {
  return page.evaluate(async () => {
    const root = document.documentElement;
    try { await document.fonts.ready; } catch (e) {}
    const faces = [];
    try { document.fonts.forEach((f) => { if (/figtree/i.test(f.family)) faces.push(f.status); }); } catch (e) {}
    const mods = (window.RF && window.RF.modules) || [];
    return {
      rfNav: root.classList.contains('rf-nav'),
      rfReady: root.classList.contains('rf-ready'),
      overflowX: root.scrollWidth - root.clientWidth,
      figtree: faces.includes('loaded'),
      bodyFont: getComputedStyle(document.body).fontFamily.split(',')[0],
      moduleErrors: mods.filter((m) => m.status === 'error').map((m) => m.name + ': ' + m.error),
      navDupes: (() => { const seen = {}, d = []; document.querySelectorAll('#rf-sidebar a').forEach((a) => { const t = a.textContent.trim().toLowerCase(); if (!t) return; if (seen[t]) d.push(t); seen[t] = 1; }); return d; })(),
      widthToggle: !!document.querySelector('.rf-width-toggle') && getComputedStyle(document.querySelector('.rf-width-toggle')).display !== 'none',
      title: document.title,
      flash: [...document.querySelectorAll('#flash_error, #errorExplanation')].map((e) => e.textContent.trim().slice(0, 120)),
    };
  });
}

async function visit(page, label, url, width, shot = true) {
  const errors = [];
  const onErr = (e) => errors.push(String(e.message || e) + (e.stack ? ' @ ' + String(e.stack).split('\n').slice(0, 2).join(' < ') : ''));
  const onCon = (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160)); };
  page.on('pageerror', onErr);
  page.on('console', onCon);
  await page.setViewportSize({ width, height: 900 });
  let status = 0;
  try {
    const resp = await page.goto(BASE + url, { waitUntil: 'load', timeout: 45000 });
    status = resp ? resp.status() : 0;
    await page.waitForTimeout(400);
  } catch (e) { errors.push('goto: ' + e.message.split('\n')[0]); }
  const info = await inspect(page).catch((e) => ({ inspectError: e.message }));
  const file = `${ENGINE}-${label}-${width}.png`.replace(/[^\w.-]+/g, '_');
  if (shot) await page.screenshot({ path: path.join(SHOTS, file), fullPage: false }).catch(() => {});
  page.off('pageerror', onErr);
  page.off('console', onCon);
  note({ label, url, width, status, errors, ...info, shot: shot ? file : null });
  return info;
}

async function login(context, user) {
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(45000);
  await page.goto(BASE + '/login');
  if (!(await page.locator('#username').isVisible())) await page.click('legend.oauth_legend');
  await page.fill('#username', user);
  await page.fill('#password', PASS);
  await Promise.all([page.waitForLoadState('load'), page.click('#login-submit')]);
  const ok = await page.locator('.rf-user-name, #loggedas a.user').first().waitFor({ timeout: 10000 }).then(() => 1, () => 0);
  note({ label: 'login', user, ok: ok > 0, url: page.url() });
  return page;
}

(async () => {
  const browser = await pw[ENGINE].launch(ENGINE === 'chromium' ? { channel: 'chrome' } : {});

  const anon = await browser.newContext();
  const lp = await anon.newPage();
  for (const w of [360, 1280]) await visit(lp, 'login', '/login', w);
  await anon.close();

  const ctx = await browser.newContext();
  const page = await login(ctx, 'rf_smoke_user');
  const pr = '/projects/' + P.project;
  const pages = [
    ['mypage', '/my/page', [360, 768, 1280, 1920]],
    ['issues', '/issues', [360, 768, 1280, 1920]],
    ['issues-project', pr + '/issues', [1280]],
    ['issues-sorted', pr + '/issues?sort=due_date:desc&set_filter=1', [1280]],
    ['issue-detail', '/issues/' + P.issue, [360, 768, 1280, 1920]],
    ['issue-edit', '/issues/' + P.issue + '/edit', [360, 1280]],
    ['issue-new', pr + '/issues/new', [360, 1280]],
    ['calendar', pr + '/issues/calendar', [360, 1280]],
    ['gantt', pr + '/issues/gantt', [1280]],
    ['projects', '/projects', [360, 1280]],
    ['projects-list', '/projects?display_type=list', [360, 1280]],
    ['overview', pr, [360, 1280]],
    ['activity', pr + '/activity', [1280]],
    ['agile', pr + '/agile/board', [1280]],
    ['my-account', '/my/account', [1280]],
  ];
  if (P.issue2) pages.push(['issue-relations', '/issues/' + P.issue2, [360, 1280]]);
  if (P.query) pages.push(['issues-query', '/issues?query_id=' + P.query, [1280]]);
  for (const [label, url, widths] of pages) for (const w of widths) await visit(page, label, url, w);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(BASE + pr + '/issues');
  const a11y = {};
  try {
    const st = page.locator('table.issues tr.issue td.status[data-rf-st]').first();
    a11y.statusData = await st.getAttribute('data-rf-st');
    a11y.statusAria = (await st.ariaSnapshot()).trim();
    a11y.statusVisibleText = await st.evaluate((e) => getComputedStyle(e).fontSize);
    const av = page.locator('table.issues td.assigned_to.rf-has-av').first();
    a11y.assigneeAria = (await av.ariaSnapshot()).trim();
    const prio = page.locator('table.issues .rf-prio').first();
    if (await prio.count()) a11y.prioAria = (await prio.ariaSnapshot()).trim();
  } catch (e) { a11y.error = e.message.split('\n')[0]; }
  note({ label: 'a11y', ...a11y });

  await page.goto(BASE + '/issues/' + P.issue + '/edit');
  note({ label: 'ckeditor', iframe: await page.locator('#issue_description_and_toolbar iframe, .cke iframe').count(),
         textarea: await page.locator('#issue_description').count() });

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(BASE + '/my/page');
  const mob = { mobilebar: await page.locator('#rf-mobilebar a').count() };
  try {
    await page.click('#header .mobile-toggle-button', { timeout: 5000 });
    await page.waitForTimeout(400);
    mob.logoutVisible = await page.locator('.flyout-menu a.logout').isVisible();
  } catch (e) { mob.flyoutError = e.message.split('\n')[0]; }
  await page.screenshot({ path: path.join(SHOTS, ENGINE + '-mobile-flyout-360.png') });
  note({ label: 'mobile-logout', ...mob });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(BASE + pr + '/issues/new');
  const subject = '[RF smoke] ' + new Date().toISOString();
  let created = null;
  try {
    await page.fill('#issue_subject', subject);
    await Promise.all([page.waitForLoadState('load'), page.click('#issue-form input[name=commit]')]);
    const m = /\/issues\/(\d+)/.exec(page.url());
    created = m ? m[1] : null;
    await visit(page, 'issue-created', '/issues/' + created, 1280);
    await page.click('#content > .contextual a.icon-edit');
    await page.waitForTimeout(600);
    const cke = page.frameLocator('iframe[title*="issue_notes"]');
    if (await page.locator('iframe[title*="issue_notes"]').count()) {
      await cke.locator('body').click();
      await page.keyboard.type('RF smoke komentar');
    } else {
      await page.fill('#issue_notes', 'RF smoke komentar');
    }
    await Promise.all([page.waitForLoadState('load'), page.click('#issue-form input[name=commit] >> nth=0')]);
    await page.waitForTimeout(800);
    const journals = await page.locator('#history .journal.has-notes').count();
    note({ label: 'create+comment', created, journals, url: page.url() });
    await page.screenshot({ path: path.join(SHOTS, ENGINE + '-issue-commented-1280.png') });
  } catch (e) { note({ label: 'create+comment', created, error: e.message.split('\n')[0] }); }
  await ctx.close();

  if (ENGINE === 'chromium') {
  const noJs = await browser.newContext({ javaScriptEnabled: false });
  const nj = await noJs.newPage();
  await nj.goto(BASE + '/login');
  await nj.fill('#username', 'rf_smoke_user');
  await nj.fill('#password', PASS);
  await Promise.all([nj.waitForLoadState('load'), nj.click('#login-submit')]);
  for (const [label, url] of [['nojs-mypage', '/my/page'], ['nojs-issues', '/issues'], ['nojs-detail', '/issues/' + P.issue]]) {
    await nj.setViewportSize({ width: 1280, height: 900 });
    await nj.goto(BASE + url);
    const vis = await nj.evaluate(() => ({
      bodyVisible: getComputedStyle(document.body).visibility,
      topMenu: !!document.querySelector('#top-menu'),
      content: (document.querySelector('#content') || {}).innerText ? document.querySelector('#content').innerText.length : 0,
    }));
    await nj.screenshot({ path: path.join(SHOTS, ENGINE + '-' + label + '-1280.png') });
    note({ label, url, ...vis, shot: label + '-1280.png' });
  }
  await noJs.close();
  }

  const actx = await browser.newContext();
  const ap = await login(actx, 'rf_smoke_admin');
  for (const [label, url] of [['admin', '/admin'], ['admin-settings', '/settings'], ['admin-users', '/users'], ['admin-projects', '/admin/projects']]) {
    await visit(ap, label, url, 1280);
  }
  await visit(ap, 'admin', '/admin', 360);
  if (created) {
    try {
      await ap.goto(BASE + '/issues/' + created);
      ap.once('dialog', (d) => d.accept());
      await Promise.all([ap.waitForLoadState('load'), ap.click('a.icon-del >> nth=0')]);
      note({ label: 'cleanup', deleted: created, url: ap.url() });
    } catch (e) { note({ label: 'cleanup', created, error: e.message.split('\n')[0] }); }
  }
  await actx.close();
  await browser.close();
  fs.writeFileSync(path.join(DIR, 'report-' + ENGINE + '.json'), JSON.stringify(report, null, 2));
})();
