import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers.mjs';

test('adds rf class to <html> and exposes RF namespace', () => {
  const dom = loadPage('issues_index');
  assert.ok(dom.window.document.documentElement.classList.contains('rf'));
  assert.equal(typeof dom.window.RF, 'object');
  assert.ok(Array.isArray(dom.window.RF.modules));
});

test('a throwing module does not break the others', () => {
  const dom = loadPage('issues_index');
  // every registered module ran (ok or error recorded), none aborted the loop
  assert.ok(dom.window.RF.modules.every(m => m.status === 'ok' || m.status === 'error' || m.status === 'skipped'));
});

test('initials and color helpers', () => {
  const dom = loadPage('issues_index');
  assert.equal(dom.window.RF.initials('Martin Kral'), 'MK');
  assert.equal(dom.window.RF.initials('Nepr'), 'N');
  assert.match(dom.window.RF.avColor('Martin Kral'), /^#[0-9a-f]{6}$/);
  assert.equal(dom.window.RF.avColor('Martin Kral'), dom.window.RF.avColor('Martin Kral'));
});

test('run() executes exactly once (DOMContentLoaded fired only once)', async () => {
  const dom = loadPage('issues_index');
  const rf1 = dom.window.RF;
  const modulesCount1 = rf1.modules.length;

  // Wait for any pending events in jsdom
  await new Promise(resolve => setTimeout(resolve, 150));

  const rf2 = dom.window.RF;
  const modulesCount2 = rf2.modules.length;

  // RF object should not be recreated (same identity, proves run() not re-executed)
  assert.strictEqual(rf1, rf2);
  // modules array should not grow (no re-execution)
  assert.equal(modulesCount1, modulesCount2);
});
