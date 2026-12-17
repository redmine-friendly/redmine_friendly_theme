import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { loadPage } from './helpers.mjs';

test('theme.js under 76 kB and ASCII-only', () => {
  const size = statSync(new URL('../javascripts/theme.js', import.meta.url)).size;
  assert.ok(size < 76 * 1024, `theme.js is ${size} bytes`);
  const src = readFileSync(new URL('../javascripts/theme.js', import.meta.url), 'utf8');
  assert.ok(!/[^\x00-\x7F]/.test(src), 'non-ASCII byte in theme.js');
});

test('application.css is ASCII-only and references no external hosts', () => {
  const src = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.ok(!/[^\x00-\x7F]/.test(src), 'non-ASCII in application.css');
  assert.ok(!/https?:\/\//.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'external URL in application.css');
});

test('responsive.css imports core and its additions are ASCII-only with no external hosts', () => {
  // A theme's responsive.css replaces core's in the layout just like
  // application.css does, so it must import core's rather than ship only
  // additions. Propshaft rewrites the logical path at precompile.
  const full = readFileSync(new URL('../stylesheets/responsive.css', import.meta.url), 'utf8');
  assert.match(
    full,
    /@import\s+url\(\/responsive\.css\);/,
    'core responsive.css is not imported - the theme would drop core mobile rules'
  );
  const bare = full.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  assert.equal(
    bare.indexOf('@import'),
    bare.search(/\S/),
    '@import of core responsive.css must be the first statement, before any rule'
  );
  assert.ok(!/[^\x00-\x7F]/.test(full), 'non-ASCII in responsive.css');
  assert.ok(!/https?:\/\//.test(bare), 'external URL in responsive.css');
});

test('application.css pulls core Redmine CSS in before its own overrides', () => {
  // In Redmine 6 a theme's stylesheets/application.css REPLACES core's
  // application.css in the layout (lib/redmine/themes.rb: "A theme should at
  // least override application.css"), so a theme made of overrides alone
  // leaves the page with no core styling at all. The bundled `classic` theme's
  // pattern is an @import of the logical path /application.css, which Propshaft
  // rewrites to the digested /assets/application-<digest>.css at precompile.
  // Redmine 6 uses Propshaft, so Sprockets `*= require` directives are ignored.
  const src = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(
    src,
    /@import\s+url\(\/application\.css\);/,
    'core CSS is not imported by application.css - the theme would render an unstyled page'
  );
  // @import must precede every rule or the browser drops it. Blank out comments
  // first (keeping offsets) so prose inside them is not mistaken for a rule.
  const bare = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  assert.equal(
    bare.indexOf('@import'),
    bare.search(/\S/),
    '@import of core CSS must be the first statement in application.css, before any rule'
  );
});

test('component overrides remain compatible with Redmine 6 control geometry', () => {
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');

  const submits = css.match(/\.rf-btn, input\[type=submit\], button\[type=submit\] \{[^}]*\}/);
  assert.ok(submits, 'shared submit-button rule missing');
  assert.match(submits[0], /height:\s*auto/, 'core 28px submit height is not reset');
  assert.match(submits[0], /line-height:\s*1\.2/, 'submit labels have no stable vertical centring');

  const flash = css.match(/div\.flash \{[^}]*\}/);
  assert.ok(flash, 'flash-message rule missing');
  assert.match(
    flash[0],
    /padding:\s*10px\s+14px\s+10px\s+40px/,
    'flash has no left gutter for the core status icon'
  );
});

test('page stays hidden until theme.js finished, with a CSS failsafe reveal', () => {
  // theme.js builds the sidebar/topbar after DOMContentLoaded, so without this
  // the core layout paints first and visibly reflows into ours on slow
  // connections (SPEC 6: "bez viditelneho preblikavani"). html.rf is set
  // synchronously in <head>; rf-ready is set once the modules have run.
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(
    css,
    /html\.rf:not\(\.rf-ready\)\s+body\s*\{[^}]*visibility:\s*hidden/,
    'no critical rule hiding the body until theme.js is ready'
  );
  assert.match(css, /@keyframes\s+rf-reveal/, 'no CSS failsafe reveal animation');
  assert.match(
    css,
    /html\.rf:not\(\.rf-ready\)\s+body\s*\{[^}]*animation:[^}]*rf-reveal/,
    'the hide rule does not arm the failsafe animation - a theme.js that never finishes would leave a blank page'
  );

  // Behaviour: the class actually lands once the modules have run.
  const dom = loadPage('issues_index');
  const root = dom.window.document.documentElement;
  assert.ok(root.classList.contains('rf'), 'rf gate class missing');
  assert.ok(root.classList.contains('rf-ready'), 'rf-ready not set after modules ran');
});

test('every injected interactive element keeps an accessible name', () => {
  // Real spot-check (not a placeholder): loads a fixture with theme.js applied and
  // asserts actual accessible-name attributes on the two nav landmarks theme.js
  // injects, plus every icon-only control inside the mobile bar.
  const d = loadPage('issues_index').window.document;

  const sidebarNav = d.querySelector('#rf-sidebar nav.rf-navlist');
  assert.ok(sidebarNav, 'sidebar nav landmark missing');
  assert.ok(sidebarNav.getAttribute('aria-label'), 'sidebar nav has no accessible name');

  const mobileBar = d.querySelector('#rf-mobilebar');
  assert.ok(mobileBar, 'mobile bar missing');
  assert.ok(mobileBar.getAttribute('aria-label'), 'mobile bar nav has no accessible name');

  const items = [...mobileBar.querySelectorAll('a')];
  assert.ok(items.length > 0, 'mobile bar has no items to check');
  for (const a of items) {
    assert.ok(
      (a.getAttribute('aria-label') || '').trim().length > 0,
      `mobile bar item (href=${a.getAttribute('href')}) has no accessible name`
    );
  }
});

test('the width toggle can actually lift every reading-width cap', () => {
  // Two ways this silently broke: a margin shorthand after margin-inline (which
  // resets the auto margins that centre the content), and per-page caps written
  // as #content selectors, which outrank html.rf-wide #content.
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');

  const base = css.match(/html\.rf-nav #content \{[^}]*\}/);
  assert.ok(base, 'base content rule missing');
  const marginInline = base[0].lastIndexOf('margin-inline');
  const shorthand = base[0].lastIndexOf('margin:');
  assert.ok(marginInline > shorthand, 'a margin shorthand after margin-inline resets the auto margins');

  // no page-specific rule may set max-width on #content - use --rf-page-max.
  // Comments are blanked first, or a comment above a rule lands in the selector.
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, ' ');
  const offenders = [...bare.matchAll(/([^{}]*#content[^{}]*)\{([^}]*)\}/g)]
    .filter(([, sel, body]) => /max-width/.test(body) && !/^\s*html\.rf(-nav|-wide)? #content\s*$/.test(sel))
    .map(([, sel]) => sel.trim());
  assert.deepEqual(offenders, [], `page caps must use --rf-page-max: ${offenders.join(' | ')}`);

  assert.match(css, /html\.rf-wide #content \{[^}]*max-width:\s*none/, 'wide mode does not lift the cap');
  assert.ok(
    bare.indexOf('html.rf-wide #content') > bare.indexOf('html.rf-nav #content'),
    'the wide rule must come after the base rule to win by order'
  );
});

test('injected accessible names and tooltips follow the interface language', () => {
  const texts = (lang) => {
    const d = loadPage('issues_index', { before: (w) => w.document.documentElement.setAttribute('lang', lang) }).window.document;
    const btn = d.querySelector('#header button.rf-width-toggle');
    return [btn.getAttribute('aria-label'), btn.title, d.querySelector('#rf-mobilebar').getAttribute('aria-label'),
      d.querySelector('.rf-qt-btn span').textContent];
  };
  assert.deepEqual(texts('cs'), ['Šířka obsahu', 'Šířka obsahu: pohodlná', 'Mobilní navigace', 'Filtry a možnosti']);
  const english = ['Content width', 'Content width: comfortable', 'Mobile navigation', 'Filters and options'];
  assert.deepEqual(texts('en'), english);
  assert.deepEqual(texts('de'), english, 'other languages get English');
});

test('My page greeting and date are English in the English interface', () => {
  const d = loadPage('my_page', { before: (w) => w.document.documentElement.setAttribute('lang', 'en') }).window.document;
  assert.match(d.querySelector('.rf-greeting-title').textContent, /^Good (morning|afternoon|evening), /);
  assert.match(d.querySelector('.rf-greeting-sub').textContent, /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, /);
});

test('every Czech text in theme.js has an English counterpart', () => {
  const src = readFileSync(new URL('../javascripts/theme.js', import.meta.url), 'utf8');
  const rest = src.replace(/^\s*\/\/.*$/gm, '')
    .replace(/tr2\('(?:[^'\\]|\\.)*',\s*(?:'(?:[^'\\]|\\.)*'|root\.getAttribute\('lang'\) \|\| 'en')\)/g, '');
  const left = (rest.match(/'(?:[^'\\\n]|\\.)*'/g) || []).filter((t) => /\\u0(?:0[c-f][0-9a-f]|1[0-7][0-9a-f])/i.test(t));
  assert.deepEqual(left, [], 'wrap the text in tr2(cs, en)');
});

test('reduced motion drops transitions but keeps the rf-reveal failsafe animation', () => {
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  const m = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?\})\s*\}/.exec(css);
  assert.ok(m, 'no prefers-reduced-motion block');
  assert.match(m[1], /transition-duration:\s*0s\s*!important/);
  assert.ok(!/animation/.test(m[1]), 'reduced-motion must not touch animations (rf-reveal failsafe)');
});

test('status pill text is not announced twice (generated content has empty alt text)', () => {
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  const rule = /html\.rf table\.issues tr\.issue td\.status\[data-rf-st\]::before \{([^}]*)\}/.exec(css);
  assert.ok(rule, 'pill rule missing');
  assert.match(rule[1], /content: attr\(data-rf-st\);\s*content: attr\(data-rf-st\) \/ "";/);
  assert.equal((css.match(/content: attr\(data-rf-st\)/g) || []).length, 2, 'content repeated in per-status rules would drop the alt text');
});

test('colors live in --rf-* tokens only (no hex/rgb outside :root)', () => {
  for (const f of ['application.css', 'responsive.css']) {
    const css = readFileSync(new URL('../stylesheets/' + f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const i = css.indexOf(':root');
    const body = i >= 0 ? css.slice(0, i) + css.slice(css.indexOf('}', i) + 1) : css;
    const hits = body.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) || [];
    assert.deepEqual(hits, [], `${f}: hardcoded colors ${hits.join(' ')}`);
  }
});

test('wiki text wraps long strings without spaces', () => {
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(css, /^div\.wiki \{ overflow-wrap: break-word; \}$/m);
});

test('the edit form fieldset without a box is not a size container', () => {
  // With container-type left on it, the one-column rule for narrow screens never applies to the edit form.
  const src = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(src, /fieldset\.tabular:has\(> #all_attributes\) \{ display: contents; container-type: normal; \}/);
});
