// The Book: the day (its blocks and the assignment sheet's jobs), Sidework with the checklists its procedures leave
// over, How-to cards, floor plans and the packet. Editable in place in setup mode (mode.js).

import { app } from '../app.js';
import { S, B, save, tasksOf, blocks, isTicked, card, allCards, catName, roleName, hasBook, revOf } from '../state.js';
import { esc, fmt12, toMin, joinAnd, withBlanks, hasBlank, copyText, dayLabel, fmtRev, $ } from '../util.js';
import { ICON, chip, seg, empty, openSheet, closeSheet, toast, armed } from '../ui.js';
import { taskRow, stdRow, countText, howBtn } from './now.js';
import * as maps from './maps.js';
import * as c3 from './card.js';
import * as side from './side.js';
import * as pack from './pack.js';
import { cards as packetCards } from '../packet.js';
import { setupOn } from '../mode.js';
import { appMode } from '../sync.js';

/* A floor pack phone (staff mode) reads the book and prints nothing: no Print, no Blank sheet, no Drafts. */
const staff = () => appMode() === 'staff';

let q = '', cat = 'all', sheetShift = 'am';

// Five sections, on one row. Checklists live in Sidework (the leftovers at its end; a tab of their own in setup
// mode), the old Cards are How-to, and the old Sheet is Day → Jobs. Old links land there (MOVED in main.js).
const SUBS = [['day', 'Day'], ['sidework', 'Sidework'], ['howto', 'How-to'], ['maps', 'Maps'], ['packet', 'Packet']];

function topBar(sub) {
  return '<div class="view-top book-top">' + seg('go-sub', SUBS, sub === 'allergens' ? 'packet' : sub) +
    (staff() ? '' : '<div class="view-acts"><button class="pill-b" data-act="print-menu">' + ICON.print + ' Print</button></div>') + '</div>';
}
export function whenText(l) {
  if (l.byBlock) return 'Through the day, by time.';
  const names = blocks().filter((b) => (l.blocks || []).indexOf(b.id) >= 0).map((b) => b.name + ' (' + fmt12(b.s) + ')');
  return names.length ? joinAnd(names) : 'Not tied to a time of day.';
}

/* ---------- checklists ---------- */
/* The book's checklists by role. Daily: after the sidework, the lists the procedures leave over, without drafts
   (the lists the procedures replaced are retired as drafts). Setup mode's Checklists tab: every list, drafts marked.
   `lvl` is the role headings' level, so the page's headings never skip one. */
export function listsView(daily) {
  const ls = B().lists.filter((l) => !daily || !l.draft), lvl = daily ? 3 : 2;
  let h = '';
  B().roles.forEach((r) => {
    const mine = ls.filter((l) => l.role === r.id);
    if (!mine.length) return;
    h += '<h' + lvl + ' class="sec-h">' + esc(r.name) + '</h' + lvl + '><ul class="card-list">' + mine.map((l) => {
      const its = tasksOf(l.id), done = its.filter((t) => isTicked(t.id)).length;
      return '<li><button class="card-row" data-act="go" data-id="#book/list/' + esc(l.id) + '"><span class="cat">' + esc(l.byBlock ? 'By time' : whenText(l)) + (l.draft && !daily ? ' · Draft' : '') + '</span><span class="c-title">' + esc(l.name) + '</span>' +
        '<span class="c-why">' + (l.standards ? its.length + ' standards' : its.length + ' items' + (done ? ' · ' + done + ' done today' : '')) + '</span></button></li>';
    }).join('') + '</ul>';
  });
  const orphan = ls.filter((l) => !B().roles.some((r) => r.id === l.role));
  if (orphan.length) h += '<h' + lvl + ' class="sec-h">Other</h' + lvl + '><ul class="card-list">' + orphan.map((l) => '<li><button class="card-row" data-act="go" data-id="#book/list/' + esc(l.id) + '"><span class="c-title">' + esc(l.name) + '</span></button></li>').join('') + '</ul>';
  if (!ls.length && !daily) h += empty('No checklists yet.');
  if (setupOn() && !daily) h += '<div class="edit-row"><button class="btn small" data-act="list-new">' + ICON.plus + ' New checklist</button></div>';
  return h;
}
/* Daily Sidework's last part: the lists the procedures leave over, or nothing when there are none. */
export function leftoverLists() {
  const h = listsView(true);
  return h ? '<h2 class="sec-h" id="sw-checklists" tabindex="-1">Checklists</h2><p class="hint">Lists the procedures don’t cover. Ticks reset daily.</p>' + h : '';
}
/* Where the lists are listed, and where a checklist's Back goes: Sidework's Checklists tab in setup mode, and in
   daily mode the same address, which is the end of Sidework, scrolled to (LANDS in main.js). */
const listsHome = () => '#book/sidework/checklists';
function listView(id) {
  const l = B().lists.find((x) => x.id === id);
  if (!l) return empty('That checklist isn’t in the book anymore. <button class="link inline" data-act="go" data-id="' + listsHome() + '">All checklists</button>');
  const its = tasksOf(l.id), done = its.filter((t) => isTicked(t.id)).length;
  let h = '<button class="back" data-act="go" data-id="' + listsHome() + '">' + ICON.chevL + ' Checklists</button>';
  h += '<h2 class="list-h">' + esc(l.name) + (l.draft ? ' <span class="badge">Draft</span>' : '') + '</h2><p class="when-line">' + esc(whenText(l)) + ' · ' + esc(roleName(l.role)) + '</p>';
  if (l.note) h += '<p class="note">' + withBlanks(l.note) + '</p>';
  if (!l.standards) {
    h += '<div class="sum"><div class="sum-n" id="sum-n">' + done + '<span>/' + its.length + '</span></div><div class="sum-t">Done today<span>Ticks reset at midnight. They stay on this phone.</span></div><div class="sum-bar"><span id="sum-bar" style="width:' + (its.length ? done / its.length * 100 : 0).toFixed(1) + '%"></span></div></div>';
  }
  h += '<div class="row-actions">' + (l.standards ? '' : '<button class="btn small ghost" data-act="list-clear" data-id="' + esc(l.id) + '">Clear ticks</button><button class="btn small ghost" data-act="list-copy" data-id="' + esc(l.id) + '">' + ICON.copy + ' Status</button>') +
    (staff() ? '' : '<button class="btn small ghost" data-act="print" data-kind="list" data-id="' + esc(l.id) + '">' + ICON.print + ' Print</button>') +
    (setupOn() ? '<button class="btn small" data-act="list-edit" data-id="' + esc(l.id) + '">' + ICON.pencil + ' List</button>' : '') + '</div>';
  const ed = setupOn(), row = (t) => (l.standards ? stdRow : taskRow)(t, ed);
  if (l.byBlock) {
    const known = new Set();
    blocks().forEach((b) => {
      known.add(b.id);
      const g = its.filter((t) => t.block === b.id);
      if (!g.length && !ed) return;
      h += '<div class="row-h"><h3 class="sec-h">' + esc(b.name) + ' <span class="mono small">' + fmt12(b.s) + '</span></h3><span class="mono cnt" data-cnt="' + esc(l.id) + '">' + (l.standards ? '' : countText(g)) + '</span></div>';
      h += g.length ? '<ul class="tasks">' + g.map(row).join('') + '</ul>' : '';
      if (ed) h += '<div class="edit-row"><button class="btn small" data-act="task-add" data-list="' + esc(l.id) + '" data-block="' + esc(b.id) + '">' + ICON.plus + ' Add to ' + esc(b.name) + '</button></div>';
    });
    const other = its.filter((t) => !known.has(t.block));
    if (other.length) h += '<div class="row-h"><h3 class="sec-h">Any time</h3><span class="mono cnt" data-cnt="' + esc(l.id) + '">' + countText(other) + '</span></div><ul class="tasks">' + other.map(row).join('') + '</ul>';
  } else {
    h += its.length ? '<div class="row-h sr"><span data-cnt="' + esc(l.id) + '"></span></div><ul class="tasks">' + its.map(row).join('') + '</ul>' : empty('No items yet.');
    if (ed) h += '<div class="edit-row"><button class="btn small" data-act="task-add" data-list="' + esc(l.id) + '">' + ICON.plus + ' Add item</button></div>';
  }
  return h;
}
function listStatusText(l) {
  const its = tasksOf(l.id), left = its.filter((t) => !isTicked(t.id));
  const out = [l.name + ' · ' + dayLabel() + ' · ' + (its.length - left.length) + '/' + its.length];
  if (left.length) { out.push('', 'Not done:'); left.forEach((t) => out.push('• ' + t.text)); } else out.push('', 'All done ✓');
  const n = String(S.settings.name || '').trim(); if (n) out.push('', '— ' + n);
  return out.join('\n');
}

/* ---------- cards ---------- */
function cardsView() {
  let h = '<div class="search"><label class="sr" for="card-q">Search cards</label><input id="card-q" type="search" data-search="cards" placeholder="Search cards" value="' + esc(q) + '" autocomplete="off"></div>';
  h += '<div class="chips">' + chip('card-cat', 'all', 'All', cat === 'all') + B().cats.map((c) => chip('card-cat', c.id, c.name, cat === c.id)).join('') + (staff() ? '' : chip('card-cat', 'draft', 'Drafts', cat === 'draft')) + '</div>';
  h += '<ul class="card-list" id="card-list">' + cardRows() + '</ul>';
  if (setupOn()) h += '<div class="edit-row"><button class="btn small" data-act="card-new" data-cat="' + esc(cat !== 'all' && cat !== 'draft' ? cat : '') + '">' + ICON.plus + ' New card</button></div>';
  return h;
}
function cardRows() {
  const needle = q.trim().toLowerCase();
  const cs = allCards().filter((c) => (cat === 'all' || (cat === 'draft' ? c.draft : c.cat === cat)) &&
    (!needle || [c.title, c.why].concat(c.steps || [], c.watch || []).join(' ').toLowerCase().indexOf(needle) >= 0));
  if (!cs.length) return '<li>' + empty('No cards match.', true) + '</li>';
  return cs.map((c) => '<li><button class="card-row" data-act="open-card" data-id="' + esc(c.id) + '"><span class="cat">' + esc(catName(c.cat)) + (c.draft ? ' · Draft' : '') + (c.private ? ' · Phone only' : '') + ([c.why].concat(c.steps || []).some(hasBlank) ? ' · Has blanks' : '') + '</span><span class="c-title">' + esc(c.title) + '</span>' + (c.why ? '<span class="c-why">' + esc(c.why) + '</span>' : '') + '</button></li>').join('');
}

/* ---------- assignment sheet (Day → Jobs) ---------- */
function jobsView() {
  const items = B().assignments.filter((a) => a.shift === sheetShift), ed = setupOn();
  let h = '<p class="muted">The jobs on the daily assignment sheet.' + (staff() ? '' : ' Print a blank one for the lead to fill in.') + '</p>';
  h += seg('sheet-shift', [['am', 'AM'], ['pm', 'PM'], ['all', 'Everyone']], sheetShift);
  h += items.length ? '<ul class="tasks">' + items.map((a) => '<li class="task"><span class="stdrow"><span class="std-mark"></span><span class="t-text">' + withBlanks(a.text) + (a.time ? '<span class="t-meta"><span class="when mono">' + (a.by ? 'by ' : '') + fmt12(toMin(a.time)) + '</span></span>' : '') + '</span></span>' + howBtn(a.card) + (ed ? '<button class="icon-b" data-act="asg-edit" data-id="' + esc(a.id) + '" aria-label="Edit">' + ICON.pencil + '</button>' : '') + '</li>').join('') + '</ul>' : empty('No jobs here yet.', true);
  h += '<div class="row-actions">' + (ed ? '<button class="btn small" data-act="asg-new" data-shift="' + sheetShift + '">' + ICON.plus + ' Add job</button>' : '') + (staff() ? '' : '<button class="btn small ghost" data-act="print" data-kind="sheet">' + ICON.print + ' Blank sheet</button>') + '</div>';
  return h;
}

/* ---------- the day ---------- */
function dayView(id) {
  const jobs = id === 'jobs';
  let h = seg('go-dsub', [['blocks', 'Blocks'], ['jobs', 'Jobs']], jobs ? 'jobs' : 'blocks');
  return h + (jobs ? jobsView() : blocksView());
}
function blocksView() {
  const bl = blocks();
  let h = '<p class="muted">The shape of the day. The Now screen follows it.</p>';
  h += bl.length ? '<ol class="day-list">' + bl.map((b) => '<li><span class="mono day-t">' + fmt12(b.s) + '</span><div><b>' + esc(b.name) + '</b>' + (b.focus ? '<p>' + esc(b.focus) + '</p>' : '') + '</div></li>').join('') + '</ol>' : empty('No time blocks yet.');
  h += '<p class="hint">PM shift starts at ' + fmt12(toMin((B().day || {}).pmStart) || 780) + '. Day ends at ' + fmt12(toMin((B().day || {}).end) || 1260) + '.</p>';
  if (setupOn()) h += '<div class="edit-row"><button class="btn small" data-act="blocks-edit">' + ICON.pencil + ' Edit the day</button></div>';
  return h;
}

export function render(route) {
  if (!hasBook()) return empty('No book loaded yet. <button class="link inline" data-act="tab" data-id="more">Set up</button>');
  const sub = route.sub || 'day';
  if (sub === 'list') return listView(route.id);
  if (sub === 'map') return maps.roomView(route.id);
  let h = topBar(sub);
  if (sub === 'maps') return h + maps.mapsView();
  if (sub === 'sidework') return h + side.bookView(route.id, { lists: listsView, leftover: leftoverLists });
  if (sub === 'packet') return pack.render(route, h);
  // The allergen card is Card 3 of the packet: its own screens stay where they were, with Packet lit above them.
  if (sub === 'allergens' && staff()) return c3.staffView(); // the pages as the kitchen checked them, read only
  if (sub === 'allergens') return route.id === 'preview' ? '<button class="back" data-act="go" data-id="#book/packet">' + ICON.chevL + ' Packet</button>' + c3.previewView() : h + c3.cardView();
  if (sub === 'howto') h += cardsView();
  else h += dayView(route.id);
  h += '<p class="foot-note mono">' + esc(B().title || 'Book') + ' · rev ' + esc(fmtRev(revOf(B().cards.concat(B().tasks, B().lists, B().assignments)))) + '</p>';
  return h;
}

function printMenu() {
  const lists = B().lists.filter((l) => !l.draft && tasksOf(l.id).length);
  openSheet({
    eyebrow: 'Print', title: 'What to print',
    body: '<ul class="tmpl-list">' +
      '<li><button class="tmpl" data-act="print" data-kind="book"><span class="tmpl-t">Full book</span><span class="tmpl-b">Cover, the day, every checklist, a blank assignment sheet and all finished cards. Drafts and phone-only cards stay out.</span></button></li>' +
      '<li><button class="tmpl" data-act="print" data-kind="cards"><span class="tmpl-t">All cards</span><span class="tmpl-b">Two columns, grouped by category.</span></button></li>' +
      '<li><button class="tmpl" data-act="print" data-kind="sheet"><span class="tmpl-t">Blank assignment sheet</span><span class="tmpl-b">AM, PM and all-day jobs with a line for a name.</span></button></li>' +
      '<li><button class="tmpl" data-act="print" data-kind="count"><span class="tmpl-t">Blank count sheet</span><span class="tmpl-b">Every line on the order sheet, with a column for each room and one for what to order.</span></button></li>' +
      (maps.findV(maps.liveId()) ? '<li><button class="tmpl" data-act="print" data-kind="maps" data-id="' + esc(maps.liveId()) + '"><span class="tmpl-t">Floor plans</span><span class="tmpl-b">Every room in the layout in use, one per page, with the date it went into use.</span></button></li>' : '') +
      (side.cardProcs(true).length ? '<li><button class="tmpl" data-act="print" data-kind="swcards"><span class="tmpl-t">Sidework cards</span><span class="tmpl-b">One Letter page per procedure, to post where the work happens. Drafts stay out unless you include them.</span></button></li>' : '') +
      (packetCards().length ? '<li><button class="tmpl" data-act="print" data-kind="packet"><span class="tmpl-t">Training packet</span><span class="tmpl-b">Every card, front and back, paired for a two-sided printer. Cards that aren’t approved print with a Draft tag.</span></button></li>' : '') +
      (c3.hasCard() ? '<li><button class="tmpl" data-act="print" data-kind="card3"><span class="tmpl-t">Allergen card</span><span class="tmpl-b">Five Letter pages: the guide, what can’t be left out, and a menu page each for breakfast, lunch and dinner, for expo.</span></button></li>' : '') +
      '</ul><h3 class="sub-h">One checklist</h3><div class="chips">' + lists.map((l) => '<button class="chip" data-act="print" data-kind="list" data-id="' + esc(l.id) + '">' + esc(l.short || l.name) + '</button>').join('') + '</div>'
  });
}

export const acts = {
  'go-sub': (el) => app.go('#book/' + el.dataset.id),
  'go-dsub': (el) => app.go('#book/day' + (el.dataset.id === 'jobs' ? '/jobs' : '')),
  'card-cat': (el) => { cat = el.dataset.id; app.renderView(); },
  'sheet-shift': (el) => { sheetShift = el.dataset.id; app.renderView(); },
  'print-menu': () => { if (!staff()) printMenu(); },
  'list-clear': (el) => { if (!armed(el, 'Clear all ticks?')) return; const ids = tasksOf(el.dataset.id).map((t) => t.id); S.day.ticks = S.day.ticks.filter((x) => ids.indexOf(x) < 0); save('day'); app.renderView(); toast('Ticks cleared.'); },
  'list-copy': async (el) => { const l = B().lists.find((x) => x.id === el.dataset.id); if (l && await copyText(listStatusText(l))) toast('Status copied.'); }
};
export function onInput(el) {
  if (el.dataset.search !== 'cards') return false;
  q = el.value; const ul = $('#card-list'); if (ul) ul.innerHTML = cardRows(); return true;
}
export function refreshListSummary() {
  const n = $('#sum-n'); if (!n || app.route.sub !== 'list') return;
  const its = tasksOf(app.route.id), done = its.filter((t) => isTicked(t.id)).length;
  n.innerHTML = done + '<span>/' + its.length + '</span>';
  const bar = $('#sum-bar'); if (bar) bar.style.width = (its.length ? done / its.length * 100 : 0).toFixed(1) + '%';
}
