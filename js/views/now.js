// The Now screen. No editors here, in daily mode or setup mode.
//
// On a lead's phone, from the top: Note and Order, and Crew under them; the time block that's on, with this phone's own
// checks and nothing else (today.js works out what's on it); one line for whatever is left from earlier, which opens to
// the items themselves; and one line for an earlier shift's notes that never went out. The day's jobs aren't here:
// they're on the assignment sheet, which says who has each one.
// On a floor pack phone: that sheet's jobs, the shift that's on first (floorpack.js staffNow).
//
// Every word comes from a synced file, so every one goes through esc() (withBlanks escapes too).

import { app } from '../app.js';
import { S, B, hasBook, hasInv, isTicked, toggleTick, card } from '../state.js';
import { esc, fmt12, toMin, keyOf, daysSince, withBlanks, cssEsc } from '../util.js';
import { ICON, empty } from '../ui.js';
import { noteLine, heldLine } from '../shift.js';
import { today, nowRole } from '../today.js';
import { appMode } from '../sync.js';
import { orderList } from '../stock.js';
import { staffNow } from '../floorpack.js';
import { openPad } from './order.js';
import { openCrew, crewLine } from './crew.js';

/* Book's checklist screens draw their rows with these. */
export function howBtn(cardId) {
  if (!cardId || !card(cardId)) return '';
  return '<button class="how" data-act="open-card" data-id="' + esc(cardId) + '" aria-label="How to do this">How</button>';
}
/* A checklist item. `edit`: its pencil, in setup mode on Book's checklist screen. */
export function taskRow(t, edit) {
  return tickRow(t.id, withBlanks(t.text), t.card, isTicked(t.id), edit === true ? '<button class="icon-b" data-act="task-edit" data-id="' + esc(t.id) + '" aria-label="Edit">' + ICON.pencil + '</button>' : '');
}
/* One tick row. `inner` is markup already escaped. */
const tickRow = (id, inner, cardId, done, extra = '') => '<li class="task' + (done ? ' done' : '') + '" data-tid="' + esc(id) + '"><button class="tick" data-act="tick" data-id="' + esc(id) + '" aria-pressed="' + done + '"><span class="box" aria-hidden="true"></span><span class="t-text">' + inner + '</span></button>' + howBtn(cardId) + extra + '</li>';
export function stdRow(t, edit) {
  return '<li class="task"><span class="stdrow"><span class="std-mark" aria-hidden="true"></span><span class="t-text">' + withBlanks(t.text) + '</span></span>' + howBtn(t.card) +
    (edit === true ? '<button class="icon-b" data-act="task-edit" data-id="' + esc(t.id) + '" aria-label="Edit">' + ICON.pencil + '</button>' : '') + '</li>';
}
export function countText(items) { const done = items.filter((t) => isTicked(t.id)).length; return done + '/' + items.length; }

/* ---------- what's folded ----------
   Two things fold: the line for what's left from earlier, and a floor pack phone's groups of jobs. Each keeps how it
   was last drawn, or how the person left it, for as long as its state stays the same: a tick, a sync or the minute's
   redraw never folds or opens anything. Opening Now from another tab drops what the person didn't do themselves; a
   new day drops everything. Kept in memory only. */
let shown = { date: '', by: Object.create(null) };
function openOf(g, date) {
  if (shown.date !== date) shown = { date, by: Object.create(null) };
  const was = shown.by[g.id];
  if (was && was.state === g.state) return was.open;
  shown.by[g.id] = { state: g.state, open: g.open, mine: false };
  return g.open;
}
/* The items the open line for earlier shows: those not ticked when it opened, plus any that join. One ticked there
   stays where it is until the line is folded or Now is opened again, so nothing moves under a thumb. */
let kept = new Set();
/* Forget every fold, the person's own too: See it as staff starting or ending. */
export function forgetFolds() { shown = { date: '', by: Object.create(null) }; kept = new Set(); }
export function resetNow() { kept = new Set(); for (const k of Object.keys(shown.by)) if (!shown.by[k].mine) delete shown.by[k]; }

const doneText = (done, total) => (done >= total ? 'All done' : done + ' of ' + total + ' done');
const leftText = (n) => (n ? n + ' left from earlier' : 'Nothing left from earlier');
const spanText = (g) => fmt12(g.start) + '–' + fmt12(g.end);
const checkRow = (i) => tickRow(i.id, withBlanks(i.text), i.card, i.done);

/* ---------- a lead's phone ---------- */
/* Note, Order and Crew. Each one's second line says where it stands. No Order without an inventory to order from. */
function actsHTML() {
  const b = (act, icon, name, line, cls = '') => '<button class="now-act' + cls + '" data-act="' + act + '">' + icon + '<span class="na-t"><b>' + name + '</b><span class="na-l">' + esc(line) + '</span></span></button>';
  const n = hasInv() ? orderList().length : 0;
  return '<div class="now-acts">' + b('notes', ICON.note, 'Note', noteLine()) + (hasInv() ? b('now-order', ICON.count, 'Order', n ? n + ' on the list' : 'Start a list') : '') + b('now-crew', ICON.people, 'Crew', crewLine(), ' wide') + '</div>';
}
/* The block that's on, with its checks. */
function blockHTML(t) {
  const b = t.block;
  if (!nowRole()) return empty('No checks to show yet. Now follows the lead’s checklist in Book → Day → Checklists.');
  if (!b) return t.any.length ? '' : empty('The book has no time blocks yet. They’re in Book → Day.');
  const n = b.items.length;
  return '<section class="now-blk" data-when="' + t.when + '"><div class="row-h"><h2 class="sec-h">' + withBlanks(b.name) + '</h2>' + (n ? '<span class="mono cnt" id="now-cnt">' + doneText(b.items.filter((i) => i.done).length, n) + '</span>' : '') + '</div>' +
    '<p class="nb-time mono">' + (t.when === 'before' ? 'Starts at ' + fmt12(b.start) : spanText(b)) + '</p>' +
    (n ? '<ul class="tasks" id="now-list">' + b.items.map(checkRow).join('') + '</ul>' : empty('Nothing to check in this block.', true)) + '</section>';
}
const anyHTML = (t) => (t.any.length ? '<section class="now-any"><h2 class="sub-h">Any time today</h2><ul class="tasks">' + t.any.map(checkRow).join('') + '</ul></section>' : '');
/* What's left from the blocks before this one: one line, with no red and no flag. It opens to the items, by block. */
function leftHTML(t, date) {
  const open = openOf({ id: 'left', state: 'left', open: false }, date);
  const ids = t.earlier.flatMap((g) => g.items.filter((i) => !i.done).map((i) => i.id));
  if (open) ids.forEach((id) => kept.add(id)); else kept = new Set(ids);
  const gs = t.earlier.map((g) => ({ g, items: g.items.filter((i) => kept.has(i.id)) })).filter((x) => x.items.length);
  if (!gs.length) { delete shown.by.left; return ''; }
  return '<section class="grp' + (open ? ' open' : '') + '"><h2 class="grp-h"><button class="grp-b" data-act="now-fold" data-id="left" aria-expanded="' + open + '" aria-controls="now-left">' + ICON.chevR + '<span class="g-left" id="now-left-n">' + leftText(t.left) + '</span></button></h2>' +
    '<div class="grp-body" id="now-left"' + (open ? '' : ' hidden') + '>' + gs.map(({ g, items }) => '<h3 class="e-proc">' + withBlanks(g.name) + ' · <span class="mono">' + spanText(g) + '</span></h3><ul class="tasks">' + items.map(checkRow).join('') + '</ul>').join('') + '</div></section>';
}
function backupBanner() {
  const last = [S.settings.lastSync, S.settings.lastExport].filter(Boolean).sort().pop();
  const age = last ? daysSince(last.slice(0, 10)) : daysSince((S.settings.created || '').slice(0, 10));
  if (age < 7) return '';
  return '<button class="banner warn" data-act="tab" data-id="more"><strong>' + (last ? 'Last backup ' + age + ' days ago.' : 'Nothing’s backed up yet.') + '</strong>Sync or export a backup so a lost phone doesn’t take your edits with it.</button>';
}

/* ---------- a floor pack phone ----------
   The assignment sheet's jobs, in the sheet's order: the shift that's on, then everyone's, then the other shift's,
   folded. Nobody's name: the sheet on paper says who has each one. Ticks are today's, on this phone only. */
function jobRow(j) {
  const m = toMin(j.time);
  return tickRow(j.id, withBlanks(j.text) + (m != null ? '<span class="t-meta"><span class="when mono">' + (j.by ? 'by ' : '') + fmt12(m) + '</span></span>' : ''), j.card, j.done);
}
function jobsHTML(g, date) {
  const open = openOf(g, date), n = g.items.length;
  return '<section class="grp' + (open ? ' open' : '') + '" data-grp="' + g.id + '"><h3 class="grp-h"><button class="grp-b" data-act="now-fold" data-id="' + g.id + '" aria-expanded="' + open + '" aria-controls="grp-' + g.id + '">' + ICON.chevR +
    '<span class="g-head"><span class="g-name">' + g.name + '</span></span><span class="g-cnt mono">' + n + (n === 1 ? ' job' : ' jobs') + '</span></button></h3>' +
    '<div class="grp-body" id="grp-' + g.id + '"' + (open ? '' : ' hidden') + '><ul class="tasks">' + g.items.map(jobRow).join('') + '</ul></div></section>';
}
function staffRender() {
  const now = new Date(), date = keyOf(now), gs = staffNow(now).groups;
  const h = '<div class="row-h"><h2 class="sec-h">Today’s jobs</h2></div>';
  if (!gs.length) return h + empty('There are no jobs in this floor pack. Ask your lead for a newer one.');
  return h + '<p class="hint jobs-l">The assignment sheet says who has each one.</p><div class="grps">' + gs.map((g) => jobsHTML(g, date)).join('') + '</div>';
}

export function render() {
  if (appMode() === 'staff') return staffRender();
  if (!hasBook()) return '<section class="hero"><div class="eyebrow">Welcome</div><h2 class="block-name">The Sheet</h2><p class="focus">Nothing is loaded yet. Connect your book or import a backup to get started.</p><div class="blk-nav"><button class="now-b" data-act="tab" data-id="more">Set up</button></div></section>';
  const now = new Date(), t = today(now);
  return backupBanner() + actsHTML() + blockHTML(t) + anyHTML(t) + leftHTML(t, keyOf(now)) + heldLine();
}

/* A tick changes its row and the counts in place, so nothing moves. */
export function tickInPlace(id) {
  const on = isTicked(id), ids = (el) => Array.from(el.querySelectorAll('[data-act="tick"]')).map((b) => b.dataset.id);
  document.querySelectorAll('.task [data-act="tick"][data-id="' + cssEsc(id) + '"]').forEach((b) => { b.setAttribute('aria-pressed', on); b.closest('.task').classList.toggle('done', on); });
  // Book's checklist screen: each block's count.
  document.querySelectorAll('[data-cnt]').forEach((el) => {
    const l = B().lists.find((x) => x.id === el.dataset.cnt); if (!l || l.standards) return;
    const ul = el.closest('.row-h') && el.closest('.row-h').nextElementSibling; if (!ul) return;
    const all = ids(ul);
    el.textContent = all.filter(isTicked).length + '/' + all.length;
  });
  // Now: the block's count, and how many are left from earlier.
  const list = document.getElementById('now-list'), cnt = document.getElementById('now-cnt');
  if (list && cnt) { const all = ids(list); cnt.textContent = doneText(all.filter(isTicked).length, all.length); }
  const left = document.getElementById('now-left'), name = document.getElementById('now-left-n');
  if (left && name) name.textContent = leftText(ids(left).filter((x) => !isTicked(x)).length);
}

export const acts = {
  'tick': (el) => { toggleTick(el.dataset.id); tickInPlace(el.dataset.id); if (navigator.vibrate) try { navigator.vibrate(8); } catch (e) { /* ignore */ } },
  // Order: the pad of lines ordered most.
  'now-order': () => openPad(),
  // Crew: who's on today and their breaks, in a sheet over Now.
  'now-crew': () => { if (appMode() !== 'staff') openCrew(); },
  // Fold or unfold. The person's choice holds while the group's state does (see openOf).
  'now-fold': (el) => {
    const id = el.dataset.id, was = shown.by[id];
    if (!was) { app.renderView(); return; }
    const open = !was.open;
    shown.by[id] = { state: was.state, open, mine: true };
    if (typeof el.setAttribute === 'function') el.setAttribute('aria-expanded', String(open));
    const sec = typeof el.closest === 'function' ? el.closest('.grp') : null, body = sec && sec.querySelector('.grp-body');
    if (body) body.hidden = !open;
    if (sec) sec.classList.toggle('open', open);
  }
};
