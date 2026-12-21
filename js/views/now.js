// The Now screen: today's sidework as one checklist (today.js works out what's on it), then the shift notes.
// No editors here, in daily mode or setup mode. Every name comes from a synced file or the Crew board, so
// every one goes through esc() (withBlanks escapes too).

import { app } from '../app.js';
import { S, B, hasBook, isTicked, toggleTick, card } from '../state.js';
import { esc, fmt12, keyOf, daysSince, withBlanks, cssEsc } from '../util.js';
import { ICON, empty } from '../ui.js';
import { notesCard } from '../shift.js';
import { today } from '../today.js';
import { appMode } from '../sync.js';
import { staffNow, pickPos, pickedPos } from '../floorpack.js';

/* Book's checklist screens draw their rows with these. */
export function howBtn(cardId) {
  if (!cardId || !card(cardId)) return '';
  return '<button class="how" data-act="open-card" data-id="' + esc(cardId) + '" aria-label="How to do this">How</button>';
}
/* A checklist item. `edit`: its pencil, in setup mode on Book's checklist screen. */
export function taskRow(t, edit) {
  const done = isTicked(t.id);
  return '<li class="task' + (done ? ' done' : '') + '" data-tid="' + esc(t.id) + '"><button class="tick" data-act="tick" data-id="' + esc(t.id) + '" aria-pressed="' + done + '"><span class="box" aria-hidden="true"></span><span class="t-text">' + withBlanks(t.text) + '</span></button>' + howBtn(t.card) +
    (edit === true ? '<button class="icon-b" data-act="task-edit" data-id="' + esc(t.id) + '" aria-label="Edit">' + ICON.pencil + '</button>' : '') + '</li>';
}
export function stdRow(t, edit) {
  return '<li class="task"><span class="stdrow"><span class="std-mark" aria-hidden="true"></span><span class="t-text">' + withBlanks(t.text) + '</span></span>' + howBtn(t.card) +
    (edit === true ? '<button class="icon-b" data-act="task-edit" data-id="' + esc(t.id) + '" aria-label="Edit">' + ICON.pencil + '</button>' : '') + '</li>';
}
export function countText(items) { const done = items.filter((t) => isTicked(t.id)).length; return done + '/' + items.length; }

/* ---------- which groups are open ----------
   Each group keeps how it was last drawn, or how the person left it, for as long as its state (past, now,
   next, later) stays the same: a tick, a sync or the minute's redraw never folds or opens a group. When time
   moves a group on, today.js decides again. A group that runs is one stretch, whether it's the Now group or
   running beside it ('running', as a procedure starts inside its block), so a fold made on it lasts until it
   ends. Opening Now from another tab drops what the person didn't do themselves, so a group finished meanwhile
   folds; a new day drops everything. Kept in memory only. */
let shown = { date: '', by: Object.create(null) };
const phase = (s) => (s === 'running' ? 'now' : s);
function openOf(g, date) {
  if (shown.date !== date) shown = { date, by: Object.create(null) };
  const was = shown.by[g.id];
  if (was && phase(was.state) === phase(g.state)) return was.open;
  shown.by[g.id] = { state: g.state, open: g.open, mine: false };
  return g.open;
}
/* Forget every fold, the person's own too: a new pick, or See it as staff starting or ending. */
export function forgetFolds() { shown = { date: '', by: Object.create(null) }; }
export function resetNow() { for (const k of Object.keys(shown.by)) if (!shown.by[k].mine) delete shown.by[k]; }

/* What a group's count says. */
export function cntText(kind, state, done, total) {
  if (kind === 'needed') return 'When it comes up';
  if (kind === 'others') return total + (total === 1 ? ' task' : ' tasks');
  if (done >= total) return 'All done';
  if (state === 'later' && !done) return total + ' to do';
  return done + ' of ' + total + ' done';
}
const dayText = (done, total) => done + ' of ' + total + ' done';
const timeText = (g) => (g.start != null && g.end != null ? fmt12(g.start) + '–' + fmt12(g.end) : '');

function itemRow(i) {
  const how = i.how && i.how.act === 'sw-how' ? '<button class="how" data-act="sw-how" data-id="' + esc(i.how.id) + '" aria-label="How to do this">How</button>' : i.how ? howBtn(i.how.id) : '';
  return '<li class="task' + (i.done ? ' done' : '') + '"><button class="tick" data-act="tick" data-id="' + esc(i.tick) + '" aria-pressed="' + i.done + '"><span class="box" aria-hidden="true"></span>' +
    '<span class="t-text">' + withBlanks(i.name) + (i.always ? ' <span class="swtag p-always">Always</span>' : '') + '</span>' +
    (i.who ? '<span class="t-who">' + esc(i.who) + '</span>' : '') + '</button>' + how + '</li>';
}
function groupHTML(g, n, open) {
  const time = timeText(g);
  return '<section class="grp' + (open ? ' open' : '') + '" data-grp="' + esc(g.id) + '" data-kind="' + esc(g.kind) + '" data-state="' + esc(g.state) + '">' +
    '<h3 class="grp-h"><button class="grp-b" data-act="now-fold" data-id="' + esc(g.id) + '" aria-expanded="' + open + '" aria-controls="grp-' + n + '">' + ICON.chevR +
    '<span class="g-head"><span class="g-name">' + withBlanks(g.name) + (g.state === 'now' ? '<span class="g-now">Now</span>' : '') + '</span>' + (time ? '<span class="g-time mono">' + esc(time) + '</span>' : '') + '</span>' +
    '<span class="g-cnt mono">' + esc(cntText(g.kind, g.state, g.done, g.total)) + '</span></button></h3>' +
    '<ul class="tasks" id="grp-' + n + '"' + (open ? '' : ' hidden') + '>' + g.items.map(itemRow).join('') + '</ul></section>';
}

function backupBanner() {
  const last = [S.settings.lastSync, S.settings.lastExport].filter(Boolean).sort().pop();
  const age = last ? daysSince(last.slice(0, 10)) : daysSince((S.settings.created || '').slice(0, 10));
  if (age < 7) return '';
  return '<button class="banner warn" data-act="tab" data-id="more"><strong>' + (last ? 'Last backup ' + age + ' days ago.' : 'Nothing’s backed up yet.') + '</strong>Sync or export a backup so a lost phone doesn’t take your edits with it.</button>';
}

/* ---------- a floor pack phone's Now (floorpack.js staffNow) ----------
   "I'm on today" picks a position (a second tap clears it). Its tasks come first, by the same rules as above;
   As needed follows, then everyone else's by procedure, folded, each with its position's name and no one's. The
   groups of "your sidework" carry a key of their own (mine:), because the same procedure is in Everyone else too.
   Ticks are today's, on this phone only. Every word goes through esc() or withBlanks(). */
function othersHTML(sn, date) {
  const total = sn.others.reduce((n, g) => n + g.items.length, 0);
  if (!total) return '';
  const open = openOf({ id: 'others', state: 'x', open: false }, date);
  const body = sn.others.map((g) => { const time = timeText(g); return '<h4 class="e-proc">' + withBlanks(g.name) + (time ? ' · <span class="mono">' + esc(time) + '</span>' : '') + '</h4><ul class="tasks">' + g.items.map(itemRow).join('') + '</ul>'; }).join('');
  return '<section class="grp' + (open ? ' open' : '') + '" data-grp="others" data-kind="others" data-state="x"><h3 class="grp-h"><button class="grp-b" data-act="now-fold" data-id="others" aria-expanded="' + open + '" aria-controls="grp-others">' + ICON.chevR +
    '<span class="g-head"><span class="g-name">' + (sn.pos ? 'Everyone else' : 'All sidework') + '</span><span class="g-time mono">By position, no names</span></span><span class="g-cnt mono">' + esc(cntText('others', 'x', 0, total)) + '</span></button></h3>' +
    '<div class="grp-body" id="grp-others"' + (open ? '' : ' hidden') + '>' + body + '</div></section>';
}
function staffRender() {
  const now = new Date(), date = keyOf(now), sn = staffNow(now);
  let h = '<div class="row-h"><h2 class="sec-h">Your sidework</h2>' + (sn.total ? '<span class="mono cnt" id="now-cnt">' + esc(dayText(sn.done, sn.total)) + '</span>' : '') + '</div>';
  if (!sn.positions.length) return h + empty('There’s no sidework in this floor pack. Ask your lead for a newer one.');
  h += '<p class="pick-l">I’m on today</p><div class="chips pick-chips" role="group" aria-label="I’m on today">' +
    sn.positions.map((p) => '<button class="chip" data-act="pick-pos" data-id="' + esc(p.id) + '" aria-pressed="' + (p.id === sn.pos) + '">' + esc(p.name) + '</button>').join('') + '</div>';
  const mine = sn.mine.map((g) => Object.assign({}, g, { id: 'mine:' + g.id }));
  if (!sn.pos) h += '<p class="hint">Pick your position to see your sidework first.</p>';
  else if (!mine.length) h += empty('Nothing on today’s list for this position.', true);
  const groups = mine.concat(sn.needed ? [sn.needed] : []);
  h += '<div class="grps">' + groups.map((g, n) => groupHTML(g, n, openOf(g, date))).join('') + othersHTML(sn, date) + '</div>';
  return h;
}

export function render() {
  if (appMode() === 'staff') return staffRender();
  if (!hasBook()) return '<section class="hero"><div class="eyebrow">Welcome</div><h2 class="block-name">The Sheet</h2><p class="focus">Nothing is loaded yet. Connect your book or import a backup to get started.</p><div class="blk-nav"><button class="now-b" data-act="tab" data-id="more">Set up</button></div></section>';
  const now = new Date(), date = keyOf(now), gs = today(now);
  const counted = gs.filter((g) => g.kind !== 'needed');
  const done = counted.reduce((n, g) => n + g.done, 0), total = counted.reduce((n, g) => n + g.total, 0);
  let h = backupBanner();
  h += '<div class="row-h"><h2 class="sec-h">Today’s sidework</h2>' + (total ? '<span class="mono cnt" id="now-cnt">' + esc(dayText(done, total)) + '</span>' : '') + '</div>';
  h += gs.length ? '<div class="grps">' + gs.map((g, n) => groupHTML(g, n, openOf(g, date))).join('') + '</div>'
    : empty('Nothing on today’s list. The sidework plan is in Book → Sidework; pick your role’s list in More → This phone.');
  h += '<section class="block now-notes" id="notes-card">' + notesCard() + '</section>';
  return h;
}

/* A tick changes its row and the counts in place, so nothing moves. */
export function tickInPlace(id) {
  const on = isTicked(id);
  document.querySelectorAll('.task [data-act="tick"][data-id="' + cssEsc(id) + '"]').forEach((b) => { b.setAttribute('aria-pressed', on); b.closest('.task').classList.toggle('done', on); });
  // Book's checklist screen: each block's count.
  document.querySelectorAll('[data-cnt]').forEach((el) => {
    const l = B().lists.find((x) => x.id === el.dataset.cnt); if (!l || l.standards) return;
    const ul = el.closest('.row-h') && el.closest('.row-h').nextElementSibling; if (!ul) return;
    const ids = Array.from(ul.querySelectorAll('[data-act="tick"]')).map((b) => b.dataset.id);
    el.textContent = ids.filter(isTicked).length + '/' + ids.length;
  });
  // Now: each group's count, and the day's.
  let done = 0, total = 0;
  document.querySelectorAll('.grp[data-grp]').forEach((sec) => {
    const ids = Array.from(sec.querySelectorAll('[data-act="tick"]')).map((b) => b.dataset.id), n = ids.filter(isTicked).length;
    const c = sec.querySelector('.g-cnt'); if (c) c.textContent = cntText(sec.dataset.kind, sec.dataset.state, n, ids.length);
    if (sec.dataset.kind !== 'needed' && sec.dataset.kind !== 'others') { done += n; total += ids.length; }
  });
  const all = document.getElementById('now-cnt'); if (all && total) all.textContent = dayText(done, total);
}

export const acts = {
  // I'm on today: a second tap on the same position clears it. A new pick starts with every group as it should be.
  'pick-pos': (el) => { pickPos(pickedPos() === el.dataset.id ? '' : el.dataset.id); forgetFolds(); app.renderView(); },
  'tick': (el) => { toggleTick(el.dataset.id); tickInPlace(el.dataset.id); if (navigator.vibrate) try { navigator.vibrate(8); } catch (e) { /* ignore */ } },
  // Fold or unfold a group. The person's choice holds while the group's state does (see openOf).
  'now-fold': (el) => {
    const id = el.dataset.id, was = shown.by[id];
    if (!was) { app.renderView(); return; }
    const open = !was.open;
    shown.by[id] = { state: was.state, open, mine: true };
    if (typeof el.setAttribute === 'function') el.setAttribute('aria-expanded', String(open));
    const sec = typeof el.closest === 'function' ? el.closest('.grp') : null;
    const ul = sec && (sec.querySelector('.grp-body') || sec.querySelector('ul.tasks'));
    if (ul) ul.hidden = !open;
    if (sec) sec.classList.toggle('open', open);
  }
};
