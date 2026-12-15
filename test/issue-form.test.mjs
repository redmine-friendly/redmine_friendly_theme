import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPage } from './helpers.mjs';

const MAIN = ['issue_subject', 'issue_description'];
const SIDE = ['issue_due_date', 'my_work_plan_date', 'issue_project_id', 'issue_assigned_to_id',
              'issue_status_id', 'issue_tracker_id', 'issue_priority_id', 'issue_custom_field_values_2'];
const FOLDED = ['issue_start_date', 'issue_estimated_hours', 'friendly_recurrence_mode', 'issue_is_private',
                'issue_author_id', 'issue_category_id', 'issue_fixed_version_id', 'issue_parent_issue_id',
                'issue_done_ratio', 'issue_custom_field_values_1'];

function colOf(d, i) { return d.querySelectorAll('#issue-form .rf-form-grid .rf-form-col')[i]; }
const idsIn = (root) => [...root.querySelectorAll('input, select, textarea')]
  .filter((f) => !f.closest('details.rf-adv')).map((f) => f.id).filter(Boolean);

function loadWithError() {
  const dom = loadPage('issue_edit', { theme: false });
  const d = dom.window.document;
  const err = d.createElement('div');
  err.id = 'errorExplanation';
  d.querySelector('#issue-form').prepend(err);
  dom.window.eval(readFileSync(new URL('../javascripts/theme.js', import.meta.url), 'utf8'));
  d.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  return d;
}

test('content goes to the main column, attributes to the side panel', () => {
  const d = loadPage('issue_edit').window.document;
  assert.ok(d.querySelector('#issue-form .rf-form-grid'), 'grid missing');
  assert.ok(colOf(d, 1).classList.contains('rf-form-side'), 'second column is not the side panel');
  assert.deepEqual(idsIn(colOf(d, 0)).slice(0, 2), MAIN, 'main column order wrong');
  assert.deepEqual(idsIn(colOf(d, 1)), SIDE, 'side panel order/content wrong');
});

test('the checklist editor sits in the main column under the description', () => {
  const d = loadPage('issue_edit').window.document;
  const fcl = colOf(d, 0).querySelector('.fcl-editor');
  assert.ok(fcl, 'checklist not in main column');
  assert.equal(fcl.previousElementSibling, d.querySelector('#issue_description').closest('p'));
});

test('subject is the first field, top-left', () => {
  const d = loadPage('issue_edit').window.document;
  const first = colOf(d, 0).querySelector('input, select, textarea');
  assert.equal(first.id, 'issue_subject');
});

test('the rest folds into a collapsed details at the foot of the side panel', () => {
  const d = loadPage('issue_edit').window.document;
  const adv = d.querySelector('#issue-form details.rf-adv');
  assert.ok(adv);
  assert.equal(adv.parentNode, colOf(d, 1), 'fold is not in the side panel');
  assert.equal(colOf(d, 1).lastElementChild, adv, 'fold is not last in the panel');
  const folded = [...adv.querySelectorAll('input, select, textarea')].map((f) => f.id);
  for (const id of FOLDED) assert.ok(folded.includes(id), id + ' not folded');
  assert.ok(!adv.open, 'collapsed by default');
  assert.equal(adv.querySelector('summary').textContent, 'Dal\u0161\u00ed mo\u017enosti');
});

test('a required custom field is never folded away', () => {
  const d = loadPage('issue_edit').window.document;
  assert.ok(!d.querySelector('#issue_custom_field_values_2').closest('details'));
});

test('the fold opens when the form comes back with errors', () => {
  const d = loadWithError();
  assert.ok(d.querySelector('#issue-form details.rf-adv').open);
});

test('fields stay in the form (submit still posts them)', () => {
  const d = loadPage('issue_edit').window.document;
  for (const id of [...MAIN, ...SIDE, ...FOLDED]) {
    assert.ok(d.querySelector('#issue-form #' + id).closest('form'), id + ' left the form');
  }
});

test('the form submit/cancel controls move into a sticky action bar', () => {
  // Core drops the submit button(s) and the cancel link loose at the very
  // foot of the form, so they scroll out of reach and the cancel link keeps
  // core's unstyled look. Gather them into one bar, pinned to the bottom.
  const d = loadPage('issue_edit').window.document;
  const bar = d.querySelector('#issue-form .rf-actionbar');
  assert.ok(bar, 'no action bar');
  const submits = bar.querySelectorAll('input[type=submit]');
  assert.equal(submits.length, 2, 'both submit buttons should be in the bar');
  assert.equal(d.querySelector('#issue-form').lastElementChild, bar, 'bar must be the last child for sticky bottom');
  // no submit button left loose outside the bar
  assert.equal(d.querySelectorAll('#issue-form > input[type=submit]').length, 0);
});

test('#content overflow is freed on the form pages so the bar can stick', () => {
  // Core sets #content{overflow-x:auto}; because one axis is auto the other
  // computes to auto too, making #content a scroll container that traps
  // position:sticky. Free it on the issue form pages (no wide tables there).
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(
    css,
    /action-show #content[^{]*\{[^}]*overflow:\s*visible/,
    '#content overflow is not freed on the detail/edit page; sticky bar will not pin'
  );
});

test('the cancel link joins the bar with its behaviour intact', () => {
  const d = loadPage('issue_show').window.document;
  const bar = d.querySelector('#update #issue-form .rf-actionbar');
  assert.ok(bar, 'no action bar on the update form');
  const cancel = bar.querySelector('a');
  assert.ok(cancel, 'cancel link not in the bar');
  assert.match(cancel.getAttribute('onclick') || '', /#update/, 'cancel onclick (hide #update) must be preserved');
  assert.ok(bar.querySelector('input[type=submit]'), 'submit missing from the update bar');
});

test('the inline update form on the detail page gets the same grid', () => {
  // The "Upravit" block at the foot of the issue detail page (action-show) is
  // the same #issue-form, so it must be restructured too - not left in core's
  // original layout.
  const d = loadPage('issue_show').window.document;
  assert.match(d.body.className, /action-show/, 'fixture is the detail page');
  const grid = d.querySelector('#update #issue-form .rf-form-grid');
  assert.ok(grid, 'update form was not restructured');
  assert.equal(grid.querySelector('input, select, textarea').id, 'issue_subject',
    'subject is not first in the update form grid');
  assert.ok(d.querySelector('#update #issue-form details.rf-adv'), 'update form has no fold');
});

test('the layout survives a core AJAX reload of #all_attributes', async () => {
  // Changing project/tracker makes core replace #all_attributes over AJAX,
  // which wipes the grid and the fold. A MutationObserver must rebuild them.
  // Simulate the reload by pasting the untouched markup back in.
  const dom = loadPage('issue_edit');
  const d = dom.window.document;
  const flat = loadPage('issue_edit', { theme: false })
    .window.document.querySelector('#all_attributes').innerHTML;
  d.querySelector('#all_attributes').innerHTML = flat; // core's AJAX swap
  assert.ok(!d.querySelector('.rf-form-grid'), 'precondition: reload drops the grid');
  await new Promise((r) => setTimeout(r, 0)); // let the observer run
  assert.ok(d.querySelector('#issue-form .rf-form-grid'), 'grid not rebuilt after reload');
  assert.ok(d.querySelector('#issue-form details.rf-adv'), 'fold not restored after reload');
  assert.equal(colOf(d, 0).querySelector('input, select, textarea').id, 'issue_subject',
    'subject not back in the top-left after reload');
  assert.deepEqual(idsIn(colOf(d, 1)), SIDE, 'side panel not rebuilt after reload');
});

test('form captions sit above their field, not in core gutter', () => {
  // Core floats the caption into a 180px gutter, right-aligned; the theme
  // stacks it above the field. Leaving any of the three core rules in place
  // pushed the caption to the far end of the row.
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  const label = css.match(/#issue-form label(?::not\(\.ck\))? \{[^}]*\}/);
  assert.ok(label, 'label rule missing');
  for (const decl of ['display: block', 'float: none', 'text-align: left']) {
    assert.ok(label[0].includes(decl), `label rule does not reset ${decl}`);
  }
  assert.match(
    css,
    /#issue-form \.box\.tabular p[^{]*\{[^}]*padding-left:\s*0/,
    'core 180px caption gutter is still reserved on every row'
  );
});

test('meta-grid controls fill their cell instead of a small cap', () => {
  // In the two-column meta grid a 360px cap leaves dead space to the right of
  // each control, so they read as small floating fields rather than card
  // cells. Controls inside .splitcontent must drop the cap and fill the cell.
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(
    css,
    /#issue-form \.splitcontent[\s\S]*?\{[^}]*max-width:\s*none/,
    'meta-grid controls still capped; they should fill the grid cell'
  );
});

test('subject field reserves line height so the large bold text is not clipped', () => {
  // #issue_subject is 20px/800; with the default (normal) line height the
  // descenders of the bold value were clipped at the bottom of the input.
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(
    css,
    /#issue-form #issue_subject \{[^}]*line-height:/,
    'subject field has no explicit line-height; bold text clips'
  );
  // Core sets a global `input, select, button { height: 24px }`; combined with
  // the subject's border-box that 24px is the whole field, so the 20px text is
  // clipped top and bottom. The theme must free the height.
  assert.match(
    css,
    /#issue-form #issue_subject \{[^}]*height:\s*auto/,
    'subject field still inherits the core 24px height and clips'
  );
});

test('select2 widgets (searchable_selectbox) get the themed card look', () => {
  // The searchable_selectbox plugin swaps native selects for a select2 widget
  // (.select2-selection--single) and hides the real <select>, so styling
  // <select> alone leaves status/priority/project/author/tracker looking like
  // select2's square 24px default. The theme must style the widget itself.
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(
    css,
    /\.select2-selection--single \{[^}]*border-radius:\s*var\(--rf-radius-sm\)/,
    'select2 single widget is not given the themed radius'
  );
  assert.match(
    css,
    /\.select2-dropdown \{[^}]*border-radius:/,
    'select2 dropdown is not themed'
  );
  // The plugin paints a magnifier at the left of the dropdown search field; the
  // theme's padding must leave room or the typed text runs under the icon.
  assert.match(
    css,
    /select2-search--dropdown \.select2-search__field \{[^}]*padding:\s*7px 12px 7px 30px/,
    'select2 search field has no left room for the magnifier'
  );
});

test('description editor height is constrained', () => {
  // The default editor stretches to half the screen. Cap the textarea (plain /
  // jstEditor) and the CKEditor contents so the form stays compact.
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(
    css,
    /#issue-form textarea \{[^}]*max-height:/,
    'textarea editor height is not capped'
  );
  assert.match(
    css,
    /#issue-form \.cke_contents \{[^}]*height:/,
    'CKEditor contents height is not capped'
  );
});

test('my plan returns under the due date when its plugin re-places it after start date', async () => {
  const d = loadPage('issue_edit').window.document;
  const start = d.querySelector('#issue_start_date').closest('p');
  start.after(d.querySelector('#mw-form-plan'));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(d.querySelector('#issue_due_date').closest('p').nextElementSibling,
    d.querySelector('#mw-form-plan'));
});

test('attachments and watchers share one compact row on the new-issue form', () => {
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(css, /#issue-form > \.box > #attachments_form[^{]*\{[^}]*display:\s*inline-flex/, 'attachments not inline');
  assert.match(css, /#issue-form > \.box > #watchers_form_container[^{]*\{[^}]*display:\s*inline-flex/, 'watchers not inline');
});

test('detail page: the edit form is not moved (CKEditor iframes reload on a DOM move)', () => {
  const plain = loadPage('issue_show', { theme: false }).window.document;
  const d = loadPage('issue_show').window.document;
  const before = (doc, id) => doc.getElementById(id).previousElementSibling.className;
  assert.equal(before(d, 'update'), before(plain, 'history'), '#update itself was moved');
});

test('detail page: opening the edit form swaps out the card, cancelling brings it back', async () => {
  const d = loadPage('issue_show').window.document;
  const upd = d.querySelector('#update');
  upd.style.display = 'block';
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(d.body.classList.contains('rf-editing'), 'no editing state while the form is open');
  upd.style.display = 'none';
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(!d.body.classList.contains('rf-editing'), 'editing state stuck after cancel');
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(css, /body\.rf-editing #content > \.issue\.details[^{]*\{[^}]*display:\s*none/);
});

test('the description editor is open on edit, its reveal link hidden', () => {
  const d = loadPage('issue_show').window.document;
  assert.notEqual(d.querySelector('#issue_description_and_toolbar').style.display, 'none', 'editor still collapsed');
  assert.equal(d.querySelector('a[onclick*="issue_description_and_toolbar"]').style.display, 'none', 'reveal link still shown');
});

test('my plan chips stay on one line in the side panel', () => {
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(css, /\.rf-form-side \.mw-form-plan-chips \{[^}]*flex-wrap:\s*nowrap/);
});

test('detail page: Upravit opens the form in place of the card, at the top', () => {
  const w = loadPage('issue_show').window, d = w.document;
  let scrolled = null;
  w.scrollTo = (x, y) => { scrolled = y; };
  const a = d.createElement('a');
  a.setAttribute('onclick', 'showAndScrollTo("update", "issue_notes"); return false;');
  d.querySelector('#content > .contextual').appendChild(a);
  a.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.ok(d.body.classList.contains('rf-editing'), 'card not swapped out');
  assert.notEqual(d.querySelector('#update').style.display, 'none', 'form not shown');
  assert.equal(scrolled, 0, 'page not scrolled to the top');
});

test('detail page: the in-place edit form takes the full width the card had', () => {
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(css, /html body\.rf-editing #content > #update \{[^}]*margin-right:\s*0/);
});

function openEdit(w) {
  const d = w.document;
  w.scrollTo = () => {};
  const a = d.createElement('a');
  a.setAttribute('onclick', 'showAndScrollTo("update", "issue_notes"); return false;');
  d.querySelector('#content > .contextual').appendChild(a);
  a.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test('detail page: the history goes below the edit form', () => {
  const d = loadPage('issue_show').window.document;
  const upd = d.querySelector('#update'), hist = d.querySelector('#history');
  assert.ok(upd.compareDocumentPosition(hist) & 4, 'history still above the form');
});

test('time and notes fold behind their legend, collapsed by default', () => {
  const d = loadPage('issue_show').window.document;
  for (const id of ['log_time', 'add_notes']) {
    const fs = d.getElementById(id), lg = fs.querySelector('legend');
    assert.ok(fs.classList.contains('rf-fold'), id + ' not foldable');
    assert.ok(!fs.classList.contains('rf-open'), id + ' open by default');
    assert.equal(lg.getAttribute('role'), 'button');
    assert.equal(lg.getAttribute('aria-expanded'), 'false');
    lg.click();
    assert.ok(fs.classList.contains('rf-open'), id + ' does not open on click');
    assert.equal(lg.getAttribute('aria-expanded'), 'true');
  }
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(css, /fieldset\.rf-fold:not\(\.rf-open\) > :not\(legend\)[^{]*\{[^}]*display:\s*none/);
});

test('notes open when the form is opened by a quote (not Upravit)', async () => {
  const d = loadPage('issue_show').window.document;
  d.querySelector('#update').style.display = 'block';
  await tick();
  assert.ok(d.getElementById('add_notes').classList.contains('rf-open'));
});

test('notes stay collapsed when the form is opened by Upravit', async () => {
  const w = loadPage('issue_show').window;
  openEdit(w);
  await tick();
  assert.ok(!w.document.getElementById('add_notes').classList.contains('rf-open'));
});

test('editing moves the live checklist into the form, cancelling moves it back', async () => {
  const w = loadPage('issue_show').window, d = w.document;
  const home = d.querySelector('#friendly-checklist').previousElementSibling;
  openEdit(w);
  await tick();
  const cl = d.querySelector('#friendly-checklist');
  assert.ok(cl.closest('#issue-form'), 'checklist not in the form');
  assert.ok(!cl.closest('#all_attributes'), 'checklist must stay outside #all_attributes (core AJAX reload empties it)');
  assert.ok(cl.compareDocumentPosition(d.getElementById('log_time')) & 4, 'checklist not above the time section');
  assert.ok(d.getElementById('all_attributes').compareDocumentPosition(cl) & 4, 'checklist not below the attributes');
  d.querySelector('#update').style.display = 'none';
  await tick();
  assert.equal(d.querySelector('#friendly-checklist').previousElementSibling, home, 'checklist not back in the card');
});

test('detail page: no duplicate action bar shows up once the card is hidden', () => {
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(css, /body\.rf-editing #content > \.issue\.details ~ \.contextual \{[^}]*display:\s*none/);
});

test('edit form: the attribute fieldset lets its columns float out so checklist/time/notes flow beside the panel', () => {
  const css = readFileSync(new URL('../stylesheets/application.css', import.meta.url), 'utf8');
  assert.match(css, /#issue-form > \.box > fieldset\.tabular:has\(> #all_attributes\) \{[^}]*display:\s*contents/);
});
