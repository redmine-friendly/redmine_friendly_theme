import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';

const THEME = readFileSync(new URL('../javascripts/theme.js', import.meta.url), 'utf8');

export function loadPage(fixture, { theme = true, storage = null, url = 'http://localhost/', media = null, before = null } = {}) {
  const html = readFileSync(new URL(`./fixtures/${fixture}.html`, import.meta.url), 'utf8');
  const dom = new JSDOM(html, { url, runScripts: 'outside-only' });
  // Each JSDOM gets its own localStorage, so anything the theme remembers
  // across page loads (the New issue label) has to be seeded per fixture.
  if (storage) {
    for (const [key, value] of Object.entries(storage)) {
      dom.window.localStorage.setItem(key, value);
    }
  }
  if (media) {
    dom.window.matchMedia = (q) => ({ matches: !!media(q), media: q, addEventListener() {}, removeEventListener() {} });
  }
  if (before) before(dom.window);
  if (theme) {
    dom.window.eval(THEME);
    // Dispatch DOMContentLoaded to trigger theme.js module runner synchronously
    // theme.js listens with {once: true}, so even if jsdom fires it again later, run() executes exactly once
    dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  }
  return dom;
}
