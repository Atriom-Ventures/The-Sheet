// Daily mode and setup mode. Daily mode records the day: ticks, notes, follow-ups, the Crew board, counting,
// ordering, printing, looking things up. Setup mode changes how things are done: every editor of the book,
// the sidework plan, the floor plans, the training packet, the allergen card and the inventory items.
//
// Setup mode is one switch, kept in memory only: off when the app opens and never saved, so a reload or a
// closed app always opens in daily mode. While it's on, a bar sits under the header on every screen and the
// editors show. A view-only key still sees none of them: each screen checks its own file's access, as before.
// Done, in the bar, saves whatever is open the way its own Save does, closes it, and turns setup mode off.
// Closing an editor by hand while setup mode is on (a tap outside it, its close button, Escape, Back) keeps
// what's typed the same way, and leaves setup mode on (dismissSheet in ui.js).
//
// A floor pack phone (staff mode, floorpack.js) can't use setup mode at all, and nor can a phone while See it as
// staff is on: canSetup() says no, and everything below follows.
//
// A new editor: draw it only when setupOn() (and its file's write access) allows, put its actions in
// SETUP_ONLY and any field or handle that writes without a Save in SETUP_FIELDS, and give its sheet a `keep`
// (see keepSheet in ui.js). tests/setup.test.mjs sweeps every screen and sheet against these two lists.

import { app } from './app.js';
import { isSheetOpen, closeSheet, keepSheet, keepsOnClose, sheetTop, toast } from './ui.js';
import { appMode } from './sync.js';

/* Every action (data-act) that only setup mode draws. Daily screens draw none of them, and app.register
   makes each one do nothing while setup mode is off, however it's reached. */
export const SETUP_ONLY = Object.freeze([
  // The book: checklists and their items, cards, the assignment sheet's jobs, the day's blocks, the skills list.
  'list-new', 'list-edit', 'list-save', 'list-del', 'task-add', 'task-edit', 'task-save', 'task-move', 'task-del',
  'card-new', 'card-edit', 'card-save', 'card-del', 'asg-new', 'asg-edit', 'asg-save', 'asg-del',
  'blocks-edit', 'blk-add', 'blk-del', 'blk-save', 'skills-edit', 'sk-add', 'sk-del', 'sk-save',
  // Sidework, the parked plan: its tabs, a task's How sheet, its blanks in Follow-ups, tasks, procedures, positions,
  // lineups, Plan a day, and the filters that go with them. No daily screen draws any of it.
  'sw-sub', 'sw-how', 'sw-blank', 'sw-task', 'sw-proc', 'sw-pos-edit', 'sw-lu', 'sw-save', 'sw-del', 'sw-dup', 'sw-undo', 'sw-day', 'sw-bk', 'sw-lu-tog',
  'sw-mv', 'sw-reorder', 'sw-ptog', 'sw-plu-upd', 'sw-plu-del', 'sw-fprio', 'sw-funsure', 'sw-fclear',
  // Floor plans: drafts, going live, rooms, walls and everything in them.
  'map-start', 'map-draft', 'map-live', 'map-ver-edit', 'map-ver-save', 'map-ver-del', 'map-room-add', 'map-room-edit', 'map-room-save',
  'map-room-del', 'map-walls-reset', 'map-add', 'map-sel', 'map-desel', 'map-nudge', 'map-size', 'map-turn', 'map-dup', 'map-del',
  'map-walls', 'map-corner', 'map-corner-add', 'map-corner-del',
  // The training packet: a card's name and colour, its blocks, approvals.
  'pk-card', 'pk-block', 'pk-add', 'pk-add-kind', 'pk-save', 'pk-del', 'pk-move', 'pk-up', 'pk-down', 'pk-li-add', 'pk-li-del',
  'pk-approve', 'pk-approve-save', 'pk-unapprove', 'pk-undo',
  // The allergen card: rows (their allergens, diet boxes and words), shared equipment, notes by allergen, Kitchen checked.
  'c3-start', 'c3-row-new', 'c3-row-save', 'c3-row-del', 'c3-ent-add', 'c3-ent-del', 'c3-ref-add', 'c3-ref-del', 'c3-diet', 'c3-word',
  'c3-kit', 'c3-kit-new', 'c3-kit-save', 'c3-kit-del', 'c3-note', 'c3-note-save', 'c3-stamp', 'c3-stamp-save', 'c3-stamp-clear', 'c3-clash-clear',
  // Inventory: lines, how they're counted, products, sections, How often; deleting saved counts and orders.
  'item-add', 'item-del', 'item-freq', 'inv-how', 'pc-step', 'prod-add', 'prod-del', 'cat-new', 'cat-rename', 'cat-save', 'cat-del', 'hist-del'
]);
/* Fields and drag handles (by attribute) that only setup mode draws. Some write as they change, with no Save. */
export const SETUP_FIELDS = Object.freeze(['data-swf', 'data-swfilter', 'data-swplan', 'data-map-f', 'data-map-item', 'data-map-corner',
  'data-pkf', 'data-pkl', 'data-ie', 'data-pe', 'data-pref', 'data-pmove']);
const SET = new Set(SETUP_ONLY);
export const isSetupAct = (a) => SET.has(a);

let on = false; // never saved anywhere: the app always opens in daily mode

/* Whether this phone may use setup mode at all: not on a floor pack phone, and not while See it as staff is on
   (both are staff mode). Everything below follows. */
export const canSetup = () => appMode() !== 'staff';
export const setupOn = () => on && canSetup();

/* Turn setup mode on or off and draw the app again. Returns whether it's on. */
export function setSetup(v) {
  const want = !!v && canSetup();
  if (want !== on) { on = want; app.render(); }
  return setupOn();
}

/* Done. Keeps what's typed in an open sheet (keepSheet in ui.js), closes it, and turns setup mode off.
   Returns 'kept' when an open sheet was saved, true when there was nothing to save, and false when what's
   open can't be saved as it is: then it stays open, setup mode stays on, and a message says why. */
export function finishSetup() {
  let r = true;
  if (isSheetOpen()) {
    r = keepSheet();
    if (!r) return false;
    if (isSheetOpen()) closeSheet(); // whatever a save showed afterwards (a card, after its editor)
  }
  setSetup(false);
  return r;
}

/* While setup mode is on, closing a sheet by hand keeps what's typed, as Done does. */
keepsOnClose(() => setupOn());
/* After Done the bar is gone, and the screen is drawn again: focus goes to the screen's heading, so a screen
   reader or keyboard carries on from the top of the screen instead of from nowhere. */
function landFocus() {
  const h = document.getElementById('screen-h');
  if (h && typeof h.focus === 'function') { try { h.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
}

/* The bar. main.js draws it under the header while setup mode is on. While a sheet is open, a copy goes over
   the sheet's backdrop in the same place, inside the sheet's dialog, so Done stays in reach for a finger and
   for a screen reader; `at` is where the bar is on screen. */
const inner = '<p class="setup-t"><b>Setup mode</b> <span>Changes save as you go.</span></p><button class="btn small primary" data-act="setup-done">Done</button>';
export const barHTML = () => '<div class="setup-bar" id="setup-bar">' + inner + '</div>';
const px = (n) => Math.round(n * 10) / 10 + 'px';
function overHTML(at) {
  return '<div class="setup-bar setup-over"' + (at ? ' style="top:' + px(at.top) + ';left:' + px(at.left) + ';width:' + px(at.width) + '"' : '') + '>' + inner + '</div>';
}
sheetTop(() => {
  if (!setupOn()) return null;
  const b = document.getElementById('setup-bar');
  const r = b && typeof b.getBoundingClientRect === 'function' ? b.getBoundingClientRect() : null;
  if (r && !r.height) return null; // no bar on screen (the quick view)
  return { html: overHTML(r), bottom: r ? r.bottom : 0 };
});

export const acts = {
  'setup-on': () => { if (setSetup(true)) toast('Setup mode is on. Tap Done at the top when you’re finished.', 3500); },
  'setup-done': () => { const r = finishSetup(); if (r) { toast(r === 'kept' ? 'Saved. Back to daily mode.' : 'Back to daily mode.'); landFocus(); } }
};
