// Sidework screens: your list on Now, who covers what on Lead → Floor, the plan in Book → Sidework with
// its editors, and the printed procedure cards and day sheet. Every rule lives in sidework.js (the
// Contract); this file only draws what it returns and writes edits field by field. The editors, the filters
// and Plan a day are setup mode's (mode.js).
//
// The plan names positions, never people. People come from today's Floor board, stay on this phone and
// clear overnight with it. Your own position for the day is kept with today's ticks (S.day.pos).
// Everything read from sidework.json goes through esc(): the file can be edited by hand.

import { app } from '../app.js';
import { S, B, W, edit, save, whoAmI, isTicked, sign } from '../state.js';
import { esc, fmt12, todayKey, uid, clone, same, withBlanks, copyText, dayLabel, fmtRev, $ } from '../util.js';
import { ICON, chip, seg, empty, openSheet, closeSheet, setSheetBody, toast, armed, announce, field, input, textarea, opts } from '../ui.js';
import { canWrite, connOf } from '../sync.js';
import { PRIOS, FREQS, KINDS, hm, weekday, daysOf, positions, procedures, lineups, tasksOf, tasksForDay, lineupOn, fromBoard, coverage, dueState, removeItem } from '../sidework.js';
import { setupOn, setSetup } from '../mode.js';

/* ---------- words ---------- */
const PRIO = {
  always: ['Always', 'Food safety. Never skipped, even short-staffed.'],
  must: ['Must', 'Happens every time. If the owner is out, a backup or whoever runs the procedure takes it.'],
  should: ['Should', 'Done when someone is free; otherwise it waits for the next shift.'],
  time: ['If time', 'Only when there’s room.']
};
const FREQ = { shift: 'Every shift', daily: 'Once a day', weekly: 'Weekly', days: 'Some days', needed: 'When needed' };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ONE = { positions: 'Position', procedures: 'Procedure', tasks: 'Task', lineups: 'Lineup' };
const PREFIX = { positions: 'p-', procedures: 'pr-', tasks: 't-', lineups: 'l-' };

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (v == null || typeof v === 'object' ? '' : String(v));
const nm = (x) => str(x && x.name);
const prioOf = (t) => (PRIOS.includes(t && t.prio) ? t.prio : 'must');
const freqOf = (t) => (FREQS.includes(t && t.freq) ? t.freq : 'daily');
const timed = (f) => f === 'weekly' || f === 'days';
const tag = (t) => { const p = prioOf(t); return '<span class="swtag p-' + p + '">' + PRIO[p][0] + '</span>'; };
const tm = (t) => (hm(t) != null ? fmt12(hm(t)) : '');
const span = (a, b) => (hm(a) != null && hm(b) != null ? tm(a) + '–' + tm(b) : 'No set time');
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
function freqText(t) {
  const f = freqOf(t);
  if (!timed(f)) return FREQ[f];
  const d = daysOf(t).slice().sort((a, b) => a - b);
  if (!d.length) return FREQ[f] + ', no day picked';
  return f === 'weekly' && d.length === 1 ? DAYS[d[0]] + 's' : d.map((x) => DAYS[x].slice(0, 3)).join(', ');
}
const posMap = () => new Map(positions().map((p) => [p.id, p]));
const procMap = () => new Map(procedures().map((p) => [p.id, p]));
const allTasks = () => (Array.isArray(W().tasks) ? W().tasks.filter((t) => isObj(t) && typeof t.id === 'string') : []);
const findIn = (d, kind, id) => (isObj(d) && Array.isArray(d[kind]) ? d[kind].find((x) => isObj(x) && x.id === id) || null : null);
const ro = () => !canWrite('side');
const ed = () => setupOn() && !ro();
const hasPlan = () => KINDS.some((k) => Array.isArray(W()[k]) && W()[k].length);
const touch = (x) => { x.updated = todayKey(); const w = whoAmI(); if (w) x.by = w; };
const isDraft = (p) => !!(p && p.draft === true);

/* ---------- writing: one field at a time ---------- */
/* Only the fields that changed since a sheet opened are written, so whatever a sync brought in meanwhile
   (another field, another item) stays. Returns false when the item is gone (deleted on another phone). */
function writeFields(kind, id, changes, also) {
  let found = false;
  edit('side', (d) => {
    const x = findIn(d, kind, id);
    if (!x) return;
    found = true;
    for (const k of Object.keys(changes)) {
      const v = changes[k];
      if (v === '' || v == null || (Array.isArray(v) && !v.length && k !== 'on')) delete x[k];
      else x[k] = clone(v);
    }
    touch(x);
    if (also) also(d);
  });
  return found;
}
function addItem(kind, item) {
  edit('side', (d) => { if (!Array.isArray(d[kind])) d[kind] = []; touch(item); d[kind].push(item); });
}
const nextOrder = (procId) => Math.max(0, ...tasksOf(procId).map((t) => +t.order || 0)) + 1;
const nextOrderOf = (kind) => Math.max(0, ...(Array.isArray(W()[kind]) ? W()[kind] : []).map((x) => +(x && x.order) || 0)) + 1;
const changed = (base, vals) => { const c = {}; for (const k of Object.keys(vals)) if (!same(base[k], vals[k])) c[k] = vals[k]; return c; };
const clean = (o) => { const c = {}; for (const k of Object.keys(o)) { const v = o[k]; if (!(v === '' || v == null || (Array.isArray(v) && !v.length && k !== 'on'))) c[k] = v; } return c; };

/* An undo for the last delete, shown at the top of Book → Sidework until something else replaces it.
   No time limit (WCAG 2.2.1). */
let undo = null;
/* Leaving Book → Sidework drops the undo, so an old one doesn't wait there for days. */
export function leave() { undo = null; reorder = ''; }
function undoBar() {
  if (!undo || !ed()) return '';
  return '<div class="sw-undo" role="status"><span>' + esc(undo.text) + '</span><button class="btn small" data-act="sw-undo">Undo</button></div>';
}

/* ---------- shared pieces ---------- */
function howBtn(t) {
  if (!str(t.how).trim() && !str(t.note).trim()) return '';
  return '<button class="how" data-act="sw-how" data-id="' + esc(t.id) + '" aria-label="How to do this">How</button>';
}
/* The board's people by position, for labels. Names stay on this phone. */
function peopleBy() {
  const by = new Map();
  (S.floor && Array.isArray(S.floor.people) ? S.floor.people : []).forEach((p) => {
    if (!isObj(p) || typeof p.pos !== 'string') return;
    if (!by.has(p.pos)) by.set(p.pos, []);
    by.get(p.pos).push(str(p.name) || 'Someone');
  });
  return by;
}
function labeler(names) {
  const pm = posMap();
  return (id) => {
    const p = pm.get(id), n = names && names.get(id);
    return (n && n.length ? n.join(' & ') + ' · ' : '') + (p ? nm(p) : 'A deleted position');
  };
}

/* One coverage, drawn: the summary, what needs a hand, and each position's list. Used by Lead → Floor
   (today, from the board) and Book → Sidework → Plan a day (any day, from a lineup). */
function coverageHTML(cov, o) {
  const pm = posMap(), who = o.label, times = o.times || {};
  const startOf = (id) => (times[id] && hm(times[id].start) != null ? times[id].start : (pm.get(id) || {}).start);
  const n = cov.counts.gaps;
  let h = '<div class="sw-sum' + (n ? ' bad' : cov.counts.late ? ' warn' : '') + '"><b>' + (n ? plural(n, 'must-do') + ' with nobody on' : 'Every must-do has someone') + '</b><span>' +
    esc(DAYS[cov.day]) + ' · ' + cov.counts.moved + ' moved to a backup · ' + cov.counts.late + ' late · ' + cov.counts.wait + ' can wait</span></div>';
  const line = (x, why) => '<li><button class="sw-line" data-act="sw-how" data-id="' + esc(x.task.id) + '">' + tag(x.task) + '<span class="main"><b>' + withBlanks(nm(x.task)) + '</b><span class="sub">' + esc(nm(x.proc)) + ' · by ' + fmt12(x.due) + ' · ' + why + '</span></span></button></li>';
  const sec = (title, list) => '<div class="row-h"><h3 class="sec-h">' + esc(title) + ' <span class="mono small">' + list.length + '</span></h3></div><ul class="sw-lines">' + list.join('') + '</ul>';
  if (cov.gaps.length) h += sec('Needs someone', cov.gaps.map((x) => line(x, '<span class="warn-t">' + (x.onThen && x.onThen.length ? 'On then: ' + x.onThen.map((id) => esc(who(id))).join(', ') : 'Nobody is on then') + '</span>')));
  if (cov.late.length) h += sec('Late', cov.late.map((x) => line(x, esc(who(x.who)) + ' isn’t in until ' + esc(tm(startOf(x.who))))));
  if (cov.moved.length) h += sec('Moved to a backup', cov.moved.map((x) => line(x, (pm.has(x.task.pos) ? esc(nm(pm.get(x.task.pos))) + ' is out' : 'No owner') + ' → ' + esc(who(x.who)) + (x.how === 'runs' ? ' (runs it)' : x.how === 'checks' ? ' (checks it)' : ''))));
  if (cov.wait.length) h += sec('Can wait', cov.wait.map((x) => line(x, x.how === 'waits' ? 'Waits for the next shift' : 'Skip today')));
  h += '<div class="row-h"><h3 class="sec-h">' + esc(o.byTitle || 'By position') + '</h3></div>';
  h += cov.on.length ? '<div class="sw-pcs">' + cov.on.map((id) => posCard(id, cov.by[id] || [], who, times)).join('') + '</div>' : empty('Nobody is on.', true);
  if (cov.off.length) h += '<p class="hint">Not on: ' + cov.off.map((id) => esc(nm(pm.get(id)))).join(', ') + '.</p>';
  if (cov.untimed.length) h += '<p class="hint">' + (cov.untimed.length === 1 ? '1 task has' : cov.untimed.length + ' tasks have') + ' no time or day yet: ' + cov.untimed.map((t) => esc(nm(t))).join(', ') + '.</p>';
  return h;
}
function posCard(id, list, who, times) {
  const p = posMap().get(id) || {}, t = times[id] || {};
  const mins = list.reduce((n, x) => n + (+x.task.mins || 0), 0), groups = [];
  list.forEach((x) => { const g = groups[groups.length - 1]; if (g && g.proc === x.proc) g.items.push(x); else groups.push({ proc: x.proc, items: [x] }); });
  const pm = posMap();
  return '<section class="sw-pc"><h4 class="sw-pc-h">' + esc(who(id)) + '</h4><p class="hint">' + esc(span(t.start || p.start, t.end || p.end)) + ' · ' + plural(list.length, 'task') + (mins ? ' · about ' + mins + ' min' : '') + '</p>' +
    (groups.length ? groups.map((g) => '<p class="sw-pg">' + esc(nm(g.proc)) + ' <span class="mono">' + esc(span(g.proc && g.proc.start, g.proc && g.proc.end)) + '</span></p><ul class="sw-pl">' +
      g.items.map((x) => '<li>' + tag(x.task) + '<span>' + withBlanks(nm(x.task)) + (x.how === 'backup' || x.how === 'runs' || x.how === 'checks' ? ' <span class="sw-for">for ' + esc(pm.has(x.task.pos) ? nm(pm.get(x.task.pos)) : 'no owner') + '</span>' : '') + (x.how === 'late' ? ' <span class="sw-late">late</span>' : '') + '</span></li>').join('') + '</ul>').join('')
      : '<p class="hint">Nothing assigned.</p>') + '</section>';
}
function coverageText(cov, who, title, times) {
  const pm = posMap(), out = [title];
  cov.on.forEach((id) => {
    const it = cov.by[id] || []; if (!it.length) return;
    const p = pm.get(id) || {}, t = (times || {})[id] || {};
    out.push('', who(id) + ', ' + span(t.start || p.start, t.end || p.end));
    it.forEach((x) => out.push('- ' + nm(x.task) + (x.how === 'backup' || x.how === 'runs' || x.how === 'checks' ? ' (for ' + (pm.has(x.task.pos) ? nm(pm.get(x.task.pos)) : 'no owner') + ')' : '') + (x.how === 'late' ? ' (late)' : '')));
  });
  if (cov.gaps.length) { out.push('', 'Needs someone'); cov.gaps.forEach((x) => out.push('- ' + nm(x.task) + ' (' + nm(x.proc) + ', by ' + fmt12(x.due) + ')')); }
  sign(out); return out.join('\n');
}

/* ---------- Now ---------- */
const myPos = () => { const id = S.day && typeof S.day.pos === 'string' ? S.day.pos : ''; return id && posMap().has(id) ? id : ''; };
/* The procedures that touch a block. Live, from now on, so the first block also picks up a procedure
   that runs before it starts (opening before the doors). */
function blockProcs(b, live, t) {
  const lo = live ? Math.min(t, b.s) : b.s;
  return procedures().filter((p) => { const s = hm(p.start), e = hm(p.end); return s != null && e != null && s < b.e && e > lo; });
}
/* Today's coverage: from the Floor board when anyone on it has a position, otherwise the plan as written
   (every position on). Your own position always counts as on. */
function todayCov(mine) {
  const board = fromBoard(S.floor && S.floor.people);
  const fromB = board.on.length > 0;
  const on = fromB ? board.on.slice() : positions().map((p) => p.id);
  if (mine && !on.includes(mine)) on.push(mine);
  return { cov: coverage(todayKey(), on, { times: board.times }), fromB, times: board.times };
}
/* The block's sidework for Now: null when no procedure with tasks today touches it. `replaces`: you have
   tasks in the block's own procedures, and they stand in for its checklists (which stay one tap away).
   Live, a job of yours coming due within half an hour (or past due) also brings its procedure in until the
   procedure ends, though it belongs to the next block: a station reset done on the way out, due as shift
   change starts, would otherwise never show before it's due. That heads-up doesn't fold the checklists. */
export function nowBlock(b, live, t) {
  if (!b || !positions().length) return null;
  const me = myPos(), here = new Set(blockProcs(b, live, t).map((p) => p.id)), tc = me ? todayCov(me) : null;
  const soon = new Set(live && tc ? (tc.cov.by[me] || []).filter((x) => x.proc && !here.has(x.proc.id) && !isTicked('sw:' + x.task.id) && x.due - t <= 30 && hm(x.proc.end) != null && t < hm(x.proc.end)).map((x) => x.proc.id) : []);
  const procs = procedures().filter((p) => here.has(p.id) || soon.has(p.id)), ids = new Set(procs.map((p) => p.id));
  if (!procs.length) return null;
  const todays = tasksForDay(todayKey()).tasks.filter((x) => ids.has(x.proc));
  if (!todays.length) return null;
  const pm = posMap(), multi = procs.length > 1;
  const names = procs.map((p) => nm(p)).join(' · ');
  let h = '<section class="block sw-now" id="sw-now"><div class="row-h"><h3 class="sec-h">Sidework <span class="sw-pn">' + esc(names) + '</span>' + (procs.some(isDraft) ? ' <span class="badge">Draft</span>' : '') + '</h3>';
  const rot = todays.filter((x) => timed(x.freq));
  const rotHTML = rot.length ? '<p class="sw-rot"><span class="lbl">On the rotation today</span>' + rot.map((x) => withBlanks(nm(x)) + (pm.has(x.pos) ? ' <span class="muted">(' + esc(nm(pm.get(x.pos))) + ')</span>' : '')).join('<br>') + '</p>' : '';
  if (!me) {
    h += '</div><p class="hint">Pick your position today to see your own sidework here.</p><div class="chips" role="group" aria-label="Your position today">' +
      positions().map((p) => chip('sw-pos', p.id, nm(p), false)).join('') + '</div>' + rotHTML;
    return { html: h + '</section>', replaces: false };
  }
  const { cov, fromB, times } = tc;
  const mine = (cov.by[me] || []).filter((x) => x.proc && ids.has(x.proc.id));
  mine.sort((a, c) => (prioOf(a.task) === 'always' ? 0 : 1) - (prioOf(c.task) === 'always' ? 0 : 1)); // Always first; otherwise as the plan runs
  const done = mine.filter((x) => isTicked('sw:' + x.task.id)).length;
  h += (mine.length ? '<span class="mono cnt" data-swcnt="1">' + done + '/' + mine.length + '</span>' : '') + '</div>';
  const p = pm.get(me), tt = times[me] || {};
  h += '<p class="sw-as">As <b>' + esc(nm(p)) + '</b> <span class="mono">' + esc(span(tt.start || p.start, tt.end || p.end)) + '</span> <button class="link inline" data-act="sw-pos-pick">Change</button></p>';
  h += '<p class="hint">' + (fromB ? 'From today’s Floor board, so it includes anything moved to you.' : 'As planned, with every position on. Give people positions on <button class="link inline" data-act="go" data-id="#lead/floor">Lead → Floor</button> to see who covers whom.') + '</p>';
  h += mine.length ? '<ul class="tasks">' + mine.map((x) => nowRow(x, live, t, multi, pm)).join('') + '</ul>' : empty('Nothing for ' + esc(nm(p)) + ' here today.', true);
  const gaps = cov.gaps.filter((x) => x.proc && ids.has(x.proc.id)).length;
  if (gaps) h += '<button class="link warn-t" data-act="go" data-id="#lead/floor">' + (gaps === 1 ? '1 must-do has' : gaps + ' must-dos have') + ' nobody on. See Lead → Floor.</button>';
  h += rotHTML;
  return { html: h + '</section>', replaces: mine.some((x) => here.has(x.proc.id)) }; // nothing of yours in the block's own procedures: the checklist stays as it is
}
function nowRow(x, live, t, multi, pm) {
  const id = 'sw:' + x.task.id, done = isTicked(id);
  const st = live && !done ? dueState(x.task, t) : '';
  const pill = st === 'late' ? '<span class="pill late">Late</span>' : st === 'soon' ? '<span class="pill soon">Soon</span>' : st === 'due' ? '<span class="pill soon">Now</span>' : '';
  const bits = [];
  if (multi) bits.push(esc(nm(x.proc)));
  bits.push('by ' + fmt12(x.due));
  if (x.how === 'backup' || x.how === 'runs' || x.how === 'checks') bits.push(pm.has(x.task.pos) ? 'for ' + esc(nm(pm.get(x.task.pos))) : 'no owner');
  if (x.how === 'late') bits.push('you’re in after it’s due');
  return '<li class="task' + (done ? ' done' : '') + '"><button class="tick" data-act="tick" data-id="' + esc(id) + '" aria-pressed="' + done + '"><span class="box" aria-hidden="true"></span><span class="t-text">' + tag(x.task) + ' ' + withBlanks(nm(x.task)) +
    '<span class="t-meta"><span class="when mono' + (st === 'late' ? ' late' : st ? ' soon' : '') + '">' + bits.join(' · ') + '</span>' + pill + '</span></span></button>' + howBtn(x.task) + '</li>';
}
function posPicker() {
  const me = myPos();
  return '<ul class="tasks">' + positions().map((p) => '<li class="task' + (p.id === me ? ' on' : '') + '"><button class="tick" data-act="sw-pos" data-id="' + esc(p.id) + '" aria-pressed="' + (p.id === me) + '"><span class="box" aria-hidden="true"></span><span class="t-text">' + esc(nm(p)) + '<span class="t-meta"><span class="when mono">' + esc(span(p.start, p.end)) + '</span></span></span></button></li>').join('') +
    '<li class="task' + (me ? '' : ' on') + '"><button class="tick" data-act="sw-pos" data-id="" aria-pressed="' + !me + '"><span class="box" aria-hidden="true"></span><span class="t-text">Not today</span></button></li></ul>';
}

/* The How sheet: what a task is, how it's done, and who covers it. */
function openHow(id) {
  const t = allTasks().find((x) => x.id === id);
  if (!t) { toast('That task isn’t in the plan anymore.'); return; }
  const pm = posMap(), pr = procMap().get(t.proc), bk = (Array.isArray(t.backups) ? t.backups : []).filter((b) => pm.has(b));
  let b = '<p class="sw-howtop">' + tag(t) + ' <span class="muted">' + esc(PRIO[prioOf(t)][1]) + '</span></p>';
  if (str(t.how).trim()) b += '<div class="why"><span class="lbl">How, or what done looks like</span>' + withBlanks(t.how) + '</div>';
  b += '<ul class="plain-list">' +
    '<li>' + esc(freqText(t)) + (hm(t.due) != null ? ', done by ' + esc(tm(t.due)) : pr && hm(pr.end) != null ? ', done by ' + esc(tm(pr.end)) + ' (the end of ' + esc(nm(pr)) + ')' : '') + '.</li>' +
    '<li>' + (pm.has(t.pos) ? 'Owner: ' + esc(nm(pm.get(t.pos))) : 'No owner yet') + (bk.length ? '. If out: ' + bk.map((x) => esc(nm(pm.get(x)))).join(', then ') : '') + '.</li>' +
    (+t.mins > 0 ? '<li>About ' + esc(+t.mins) + ' min.</li>' : '') + '</ul>';
  if (str(t.note).trim()) b += '<div class="watch"><span class="lbl">Notes</span><p>' + withBlanks(t.note) + '</p></div>';
  b += '<p class="hint">' + (t.ok === true ? 'Confirmed: this is how it’s done.' : 'Not confirmed yet.') + (pr && isDraft(pr) ? ' Its procedure is a draft.' : '') + '</p>';
  openSheet({ eyebrow: (pr ? nm(pr) + ' · ' + span(pr.start, pr.end) : 'No procedure yet'), title: nm(t) || 'Task', body: b,
    foot: (ed() ? '<button class="btn ghost" data-act="sw-task" data-id="' + esc(t.id) + '">' + ICON.pencil + ' Edit</button>' : '') + '<button class="btn primary" data-act="sheet-close">Done</button>' });
}

/* ---------- Lead → Floor ---------- */
export const posOptions = (cur) => '<option value="">None</option>' + opts(positions().map((p) => [p.id, nm(p) + ' · ' + span(p.start, p.end)]), cur);
export const posLabel = (id) => { const p = posMap().get(id); return p ? nm(p) : ''; };
export const hasPositions = () => positions().length > 0;
/* Today's board, and its print id: the weekday, the positions on and, when anyone's in or out times differ
   from their position's, each position's times today (start-end, blank for its own), so the printed day
   sheet says what the screen says and a reprint from Lead → Printed matches the first print. */
function boardDay() {
  const board = fromBoard(S.floor && S.floor.people);
  const tt = board.on.map((p) => { const t = board.times[p] || {}; return (t.start || '') + '-' + (t.end || ''); });
  return { board, id: weekday() + '|' + board.on.join(',') + (tt.some((x) => x !== '-') ? '|' + tt.join(',') : '') };
}
export function floorPanel() {
  if (!positions().length) return '';
  const { board, id } = boardDay();
  let h = '<section class="sw-floor" aria-labelledby="sw-floor-h"><div class="row-h"><h2 class="sec-h" id="sw-floor-h">Sidework today</h2>' +
    (board.on.length ? '<div class="row-acts"><button class="btn small ghost" data-act="print" data-kind="swday" data-id="' + esc(id) + '" aria-label="Print today’s sidework sheet">' + ICON.print + '</button></div>' : '') + '</div>';
  if (!board.on.length) return h + empty('Give people a sidework position (the pencil beside each name) to see who covers what today.', true) + '</section>';
  const cov = coverage(todayKey(), board.on, { times: board.times }), who = labeler(peopleBy());
  h += coverageHTML(cov, { label: who, times: board.times, byTitle: 'Each person’s list' });
  const none = (S.floor.people || []).filter((p) => !board.on.includes(p.pos)).map((p) => str(p.name) || 'Someone');
  if (none.length) h += '<p class="hint">No position yet: ' + none.map(esc).join(', ') + '.</p>';
  h += '<div class="row-actions"><button class="btn" data-act="sw-floor-copy">' + ICON.copy + ' Copy for ' + esc(B().messaging || 'team chat') + '</button></div>';
  return h + '</section>';
}

/* ---------- Book → Sidework ---------- */
let fq = { prio: [], pos: '', freq: '', unsure: false }, reorder = '';
let plan = { day: null, lineup: null, on: null };
/* The filters are setup mode's: in daily mode every task shows, whatever was picked before. */
const filtering = () => ed() && !!(fq.prio.length || fq.pos || fq.freq || fq.unsure);
const match = (t) => !ed() || ((!fq.prio.length || fq.prio.includes(prioOf(t))) && (!fq.unsure || t.ok !== true) && (!fq.freq || freqOf(t) === fq.freq) &&
  (!fq.pos || (fq.pos === '-' ? !posMap().has(t.pos) : t.pos === fq.pos || (Array.isArray(t.backups) && t.backups.includes(fq.pos)))));

export function bookView(id) {
  const sub = id === 'setup' || id === 'plan' ? id : 'tasks';
  let h = '';
  if (!connOf('side')) h += '<p class="note">Sidework is kept on this phone only for now. Connect the Training repo in <button class="link inline" data-act="tab" data-id="more">More → Sync</button> to keep it safe and share it.</p>';
  else if (ro()) h += '<p class="note">View only. Your access to the training repo can’t change the sidework, but you can look and print.</p>';
  h += seg('sw-sub', [['tasks', 'Tasks'], ['setup', 'Setup'], ['plan', 'Plan a day']], sub);
  h += undoBar();
  if (!hasPlan()) {
    h += empty('No sidework plan yet. To bring in the sidework planner’s plan, save its backup there, then use <button class="link inline" data-act="tab" data-id="more">More → Import a file</button>.');
    if (ed()) h += '<div class="edit-row"><button class="btn small" data-act="sw-pos-edit">' + ICON.plus + ' Position</button><button class="btn small" data-act="sw-proc">' + ICON.plus + ' Procedure</button></div>';
    else if (!ro()) h += '<p class="hint">Or start one here in setup mode (More → Setup mode).</p>';
    return h;
  }
  h += sub === 'setup' ? setupView() : sub === 'plan' ? planView() : tasksView();
  h += '<p class="foot-note mono">Sidework · rev ' + esc(fmtRev(revOf(KINDS.flatMap((k) => (Array.isArray(W()[k]) ? W()[k] : []))))) + '</p>';
  return h;
}
function draftNote() {
  const ps = procedures(), d = ps.filter(isDraft).length;
  if (!d) return '';
  return '<p class="note">' + (d === ps.length ? 'Every procedure is a draft' : d + ' of ' + ps.length + ' procedures are drafts') + ': drafts stay off staff printouts until they’re approved. To approve one, turn Draft off in its settings.</p>';
}
function tasksView() {
  const all = allTasks(), pm = posMap(), editing = ed();
  let h = draftNote();
  if (editing) {
    h += '<div class="chips" role="group" aria-label="Filter by priority">' + PRIOS.map((p) => chip('sw-fprio', p, PRIO[p][0], fq.prio.includes(p))).join('') + chip('sw-funsure', '1', 'To confirm', fq.unsure) + '</div>';
    h += '<div class="form sw-filters">' + field('sw-fpos', 'Position', '<select id="sw-fpos" data-swfilter="pos"><option value="">Any position</option>' + opts(positions().map((p) => [p.id, nm(p)]), fq.pos) + '<option value="-"' + (fq.pos === '-' ? ' selected' : '') + '>No owner</option></select>', '', 'half') +
      field('sw-ffreq', 'How often', '<select id="sw-ffreq" data-swfilter="freq"><option value="">Any</option>' + opts(FREQS.map((f) => [f, FREQ[f]]), fq.freq) + '</select>', '', 'half') + '</div>';
  }
  const shown = all.filter(match), todo = all.filter((t) => t.ok !== true).length;
  h += '<p class="hint" aria-live="polite">' + (shown.length === all.length ? plural(all.length, 'task') : shown.length + ' of ' + all.length + ' tasks') + ' · ' + todo + ' to confirm' + (filtering() ? ' · <button class="link inline" data-act="sw-fclear">Clear filters</button>' : '') + '</p>';
  const group = (p, pid) => {
    const ts = tasksOf(pid).filter(match);
    if (!ts.length && (filtering() || !editing || !p)) return '';
    const canMove = editing && !filtering() && ts.length > 1, moving = canMove && reorder === pid;
    let g = '<section class="sw-grp"><div class="row-h"><h2 class="sec-h">' + esc(p ? nm(p) : 'No procedure') + (p && isDraft(p) ? ' <span class="badge">Draft</span>' : '') + '</h2><div class="row-acts">' +
      (p && hm(p.start) != null && tasksOf(pid).length ? '<button class="btn small ghost" data-act="print" data-kind="swcard" data-id="' + esc(pid) + '"' + (isDraft(p) ? ' data-drafts="1"' : '') + ' aria-label="Print the ' + esc(nm(p)) + ' card">' + ICON.print + '</button>' : '') +
      (canMove ? '<button class="btn small ghost" data-act="sw-reorder" data-id="' + esc(pid) + '" aria-pressed="' + moving + '">' + (moving ? 'Done' : 'Reorder') + '</button>' : '') +
      (editing && p ? '<button class="icon-b" data-act="sw-proc" data-id="' + esc(pid) + '" aria-label="Edit ' + esc(nm(p)) + '">' + ICON.pencil + '</button>' : '') + '</div></div>';
    g += '<p class="when-line">' + (p ? esc(span(p.start, p.end)) + (pm.has(p.owner) ? ' · runs it: ' + esc(nm(pm.get(p.owner))) : '') + (pm.has(p.checker) ? ' · checked by: ' + esc(nm(pm.get(p.checker))) : '') : 'Pick a time and a home') + '</p>';
    if (p && str(p.note).trim()) g += '<p class="hint">' + withBlanks(p.note) + '</p>';
    if (ts.length) g += '<ul class="sw-rows">' + ts.map((t, i) => taskRow(t, pm, moving, i, ts.length)).join('') + '</ul>';
    if (editing) g += '<div class="edit-row"><button class="btn small" data-act="sw-task" data-proc="' + esc(pid) + '">' + ICON.plus + ' Task</button></div>';
    return g + '</section>';
  };
  let body = procedures().map((p) => group(p, p.id)).join('') + group(null, '');
  if (!body && all.length && filtering()) body = '<div class="empty small">No tasks match. <button class="link inline" data-act="sw-fclear">Clear filters</button></div>';
  h += body;
  if (editing && !filtering()) h += '<div class="edit-row"><button class="btn small" data-act="sw-proc">' + ICON.plus + ' Procedure</button></div>';
  return h;
}
function taskRow(t, pm, moving, i, n) {
  const bk = (Array.isArray(t.backups) ? t.backups : []).filter((b) => pm.has(b)).map((b) => esc(nm(pm.get(b))));
  const bits = [pm.has(t.pos) ? esc(nm(pm.get(t.pos))) + (bk.length ? ', backup' + (bk.length > 1 ? 's ' : ' ') + bk.join(', ') : '') : '<span class="warn-t">No owner</span>', esc(freqText(t))];
  if (hm(t.due) != null) bits.push('by ' + esc(tm(t.due)));
  bits.push(t.ok === true ? '✓ confirmed' : 'to confirm');
  const inner = tag(t) + '<span class="main"><b>' + withBlanks(nm(t)) + '</b><span class="sub">' + bits.join(' · ') + '</span></span>';
  if (moving) return '<li class="sw-row">' + inner + '<span class="sw-mv"><button class="icon-b" data-act="sw-mv" data-id="' + esc(t.id) + '" data-d="-1" aria-label="Move ' + esc(nm(t)) + ' earlier"' + (i ? '' : ' disabled') + '>' + ICON.up + '</button><button class="icon-b" data-act="sw-mv" data-id="' + esc(t.id) + '" data-d="1" aria-label="Move ' + esc(nm(t)) + ' later"' + (i < n - 1 ? '' : ' disabled') + '>' + ICON.down + '</button></span></li>';
  return '<li><button class="sw-row" data-act="' + (ed() ? 'sw-task' : 'sw-how') + '" data-id="' + esc(t.id) + '">' + inner + '</button></li>';
}
function setupView() {
  const pm = posMap(), editing = ed(), all = allTasks();
  const row = (act, id, inner) => (editing ? '<li><button class="sw-row" data-act="' + act + '" data-id="' + esc(id) + '"><span class="main">' + inner + '</span></button></li>' : '<li class="sw-row"><span class="main">' + inner + '</span></li>');
  let h = '<div class="row-h"><h2 class="sec-h">Positions</h2></div><p class="hint">Slots on the schedule with their in and out times. Never people.</p>';
  const ps = positions();
  h += ps.length ? '<ul class="sw-rows">' + ps.map((p) => {
    const own = all.filter((t) => t.pos === p.id).length, bk = all.filter((t) => Array.isArray(t.backups) && t.backups.includes(p.id)).length;
    return row('sw-pos-edit', p.id, '<b>' + withBlanks(nm(p)) + '</b><span class="sub">' + esc(span(p.start, p.end)) + (p.sure === true ? '' : ' · <span class="warn-t">times to confirm</span>') + ' · owns ' + own + ' · backs up ' + bk + '</span>');
  }).join('') + '</ul>' : empty('No positions yet.', true);
  if (editing) h += '<div class="edit-row"><button class="btn small" data-act="sw-pos-edit">' + ICON.plus + ' Position</button></div>';
  h += '<div class="row-h"><h2 class="sec-h">Procedures</h2></div><p class="hint">Blocks of the day, with who runs each one and who checks it.</p>';
  const rs = procedures();
  h += rs.length ? '<ul class="sw-rows">' + rs.map((r) => row('sw-proc', r.id, '<b>' + withBlanks(nm(r)) + (isDraft(r) ? ' <span class="badge">Draft</span>' : '') + '</b><span class="sub">' + esc(span(r.start, r.end)) + (pm.has(r.owner) ? ' · runs it: ' + esc(nm(pm.get(r.owner))) : '') + (pm.has(r.checker) ? ' · checked by: ' + esc(nm(pm.get(r.checker))) : '') + ' · ' + plural(tasksOf(r.id).length, 'task') + '</span>')).join('') + '</ul>' : empty('No procedures yet.', true);
  if (editing) h += '<div class="edit-row"><button class="btn small" data-act="sw-proc">' + ICON.plus + ' Procedure</button></div>';
  h += '<div class="row-h"><h2 class="sec-h">Lineups</h2></div><p class="hint">Which positions are on, saved for reuse in Plan a day.</p>';
  const ls = lineups();
  h += ls.length ? '<ul class="sw-rows">' + ls.map((l) => row('sw-lu', l.id, '<b>' + esc(nm(l)) + '</b><span class="sub">' + (lineupOn(l.id).map((id) => esc(nm(pm.get(id)))).join(', ') || 'Nobody on') + '</span>')).join('') + '</ul>' : empty('No lineups yet. Save one from Plan a day.', true);
  if (!editing && !ro()) h += '<p class="hint">These change in setup mode (More → Setup mode).</p>';
  return h;
}
function ensurePlan() {
  if (plan.day == null) plan.day = weekday();
  const ids = new Set(positions().map((p) => p.id));
  if (plan.on) { plan.on = plan.on.filter((id) => ids.has(id)); return; }
  const l = lineups().find((x) => x.id === plan.lineup) || lineups()[0];
  if (l) { plan.lineup = l.id; plan.on = lineupOn(l.id); } else { plan.lineup = null; plan.on = positions().map((p) => p.id); }
}
function planView() {
  if (!ed()) return '<p class="hint">' + (ro() ? 'Plan a day is part of setup mode, which needs access that can change the sidework.' : 'Plan a day is part of setup mode. Turn it on in More to try a day before it happens.') + '</p>';
  ensurePlan();
  const L = lineups(), cur = L.find((l) => l.id === plan.lineup) || null, today = weekday();
  const changedL = !!cur && !same(lineupOn(cur.id).slice().sort(), plan.on.slice().sort());
  let h = '<p class="hint">Try a day before it happens: pick the day and who’s on. Nothing here changes today’s Floor board.</p>';
  h += '<div class="form">' + field('sw-pday', 'Day', '<select id="sw-pday" data-swplan="day">' + opts(DAYS.map((d, i) => [i, d + (i === today ? ' (today)' : '')]), plan.day) + '</select>', '', 'half') +
    field('sw-plu', 'Lineup', '<select id="sw-plu" data-swplan="lineup">' + opts(L.map((l) => [l.id, nm(l) + (l === cur && changedL ? ' (changed)' : '')]), cur ? cur.id : '') + '<option value=""' + (cur ? '' : ' selected') + '>Custom</option></select>', '', 'half') + '</div>';
  h += '<p class="lbl" id="sw-on-l">On shift. Tap a position to take it off.</p><div class="chips" role="group" aria-labelledby="sw-on-l">' + positions().map((p) => chip('sw-ptog', p.id, nm(p) + ' · ' + span(p.start, p.end), plan.on.includes(p.id))).join('') + '</div>';
  if (ed()) h += '<div class="edit-row">' + (changedL ? '<button class="btn small" data-act="sw-plu-upd">Update “' + esc(nm(cur)) + '”</button>' : '') + '<button class="btn small" data-act="sw-lu" data-new="1">' + ICON.plus + ' Save as a lineup</button>' + (cur ? '<button class="btn small danger" data-act="sw-plu-del">' + ICON.trash + ' Delete lineup</button>' : '') + '</div>';
  const cov = coverage(plan.day, plan.on);
  h += '<h2 class="sec-h">Who covers what</h2>' + coverageHTML(cov, { label: labeler(null) });
  h += '<div class="row-actions"><button class="btn small ghost" data-act="print" data-kind="swday" data-id="' + esc(plan.day + '|' + plan.on.join(',')) + '">' + ICON.print + ' Print this day’s sheet</button></div>';
  return h;
}

/* ---------- editors ---------- */
let ES = null; // the open editor: { kind, id, base, cur }
function taskVals(x) {
  const t = x || {}, f = freqOf(t);
  return { name: str(t.name).trim(), how: str(t.how).trim(), proc: str(t.proc), due: hm(t.due) != null ? t.due : '', freq: f, days: timed(f) ? Array.from(new Set(daysOf(t))).sort((a, b) => a - b) : [],
    prio: prioOf(t), pos: str(t.pos), backups: (Array.isArray(t.backups) ? t.backups : []).filter((b, i, a) => typeof b === 'string' && b && b !== str(t.pos) && a.indexOf(b) === i),
    mins: +t.mins > 0 ? Math.round(+t.mins) : null, note: str(t.note).trim(), ok: t.ok === true };
}
const posVals = (x) => { const p = x || {}; return { name: str(p.name).trim(), start: hm(p.start) != null ? p.start : '', end: hm(p.end) != null ? p.end : '', sure: p.sure === true, note: str(p.note).trim() }; };
const procVals = (x) => { const p = x || {}; return { name: str(p.name).trim(), start: hm(p.start) != null ? p.start : '', end: hm(p.end) != null ? p.end : '', owner: str(p.owner), checker: str(p.checker), note: str(p.note).trim(), draft: p.draft === true }; };
const luVals = (x) => { const l = x || {}; return { name: str(l.name).trim(), on: (Array.isArray(l.on) ? l.on : []).filter((p, i, a) => typeof p === 'string' && a.indexOf(p) === i) }; };
const VALS = { tasks: taskVals, positions: posVals, procedures: procVals, lineups: luVals };

function openEditor(kind, id, pre) {
  if (ro()) { toast('View only: your access to the training repo can’t change the sidework.'); return; }
  const x = id ? findIn(W(), kind, id) : null;
  if (id && !x) { toast('That isn’t in the plan anymore.'); return; }
  const base = VALS[kind](x || pre);
  if (!x && kind === 'tasks') base.freq = 'shift';
  if (!x && kind === 'positions') base.sure = true;
  if (!x && kind === 'procedures') base.draft = true;
  ES = { kind, id: x ? x.id : '', base: clone(base), cur: clone(base) };
  const title = (x ? 'Edit ' : 'New ') + ONE[kind].toLowerCase();
  const del = x ? '<button class="btn danger" data-act="sw-del" aria-label="Delete">' + ICON.trash + '</button>' : '';
  const dup = x && kind === 'tasks' ? '<button class="btn ghost" data-act="sw-dup">' + ICON.copy + ' Duplicate</button>' : '';
  openSheet({ eyebrow: 'Sidework', title, body: form(), foot: del + dup + '<button class="btn primary" data-act="sw-save">Save</button>', keep: () => saveEditor() });
}
function form() { return { tasks: taskForm, positions: posForm, procedures: procForm, lineups: luForm }[ES.kind](ES.cur); }
function redraw(focusId) {
  setSheetBody(form());
  const el = focusId && document.getElementById(focusId);
  if (el && el.focus) { try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
}
const sel = (id, k, list, cur, none) => '<select id="' + id + '" data-swf="' + k + '">' + (none != null ? '<option value="">' + esc(none) + '</option>' : '') + opts(list, cur) + '</select>';
function taskForm(d) {
  const pm = posMap(), pr = procMap().get(d.proc), ps = positions();
  let h = '<div class="form">' + field('sw-t-name', 'Task', input('sw-t-name', d.name, 'data-swf="name" autocomplete="off" placeholder="What gets done"')) +
    field('sw-t-how', 'How, or what done looks like', textarea('sw-t-how', d.how, 2, 'data-swf="how"')) +
    field('sw-t-proc', 'Procedure', sel('sw-t-proc', 'proc', procedures().map((p) => [p.id, nm(p)]), pr ? d.proc : '', 'No procedure yet'), '', 'half') +
    field('sw-t-due', 'Done by', '<input id="sw-t-due" type="time" data-swf="due" value="' + esc(d.due) + '">', pr && hm(pr.end) != null ? 'Blank: the end, ' + tm(pr.end) : 'Blank: no set time', 'half') +
    '<fieldset class="field sw-fs"><legend class="l">Priority</legend><div class="sw-opts">' + PRIOS.map((p) => '<label class="sw-opt"><input type="radio" id="sw-t-prio-' + p + '" name="sw-t-prio" data-swf="prio" value="' + p + '"' + (d.prio === p ? ' checked' : '') + '>' + tag({ prio: p }) + '</label>').join('') + '</div><span class="hint">' + esc(PRIO[d.prio][1]) + '</span></fieldset>' +
    field('sw-t-freq', 'How often', sel('sw-t-freq', 'freq', FREQS.map((f) => [f, FREQ[f]]), d.freq), '', 'half') +
    field('sw-t-mins', 'Minutes, roughly', '<input id="sw-t-mins" type="number" min="0" max="600" inputmode="numeric" data-swf="mins" value="' + esc(d.mins == null ? '' : d.mins) + '" placeholder="Optional">', '', 'half');
  if (timed(d.freq)) h += '<fieldset class="field sw-fs"><legend class="l">' + (d.freq === 'weekly' ? 'Which day' : 'Which days') + '</legend><div class="sw-days">' + DAYS.map((n, i) => '<button type="button" class="sw-day" data-act="sw-day" data-d="' + i + '" aria-pressed="' + d.days.includes(i) + '" aria-label="' + n + '">' + n.slice(0, 3) + '</button>').join('') + '</div></fieldset>';
  h += field('sw-t-pos', 'Owner', sel('sw-t-pos', 'pos', ps.map((p) => [p.id, nm(p) + ' · ' + span(p.start, p.end)]), pm.has(d.pos) ? d.pos : '', 'No owner yet'));
  const bk = d.backups;
  h += '<fieldset class="field sw-fs"><legend class="l">Backups, in order</legend>' + (bk.length ? '<ol class="sw-bk">' + bk.map((b, i) => '<li><span>' + (i + 1) + '. ' + esc(pm.has(b) ? nm(pm.get(b)) : 'A deleted position') + '</span>' +
    '<button type="button" class="icon-b" data-act="sw-bk" data-i="' + i + '" data-d="-1" aria-label="Move ' + esc(nm(pm.get(b))) + ' up"' + (i ? '' : ' disabled') + '>' + ICON.up + '</button>' +
    '<button type="button" class="icon-b" data-act="sw-bk" data-i="' + i + '" data-d="1" aria-label="Move ' + esc(nm(pm.get(b))) + ' down"' + (i < bk.length - 1 ? '' : ' disabled') + '>' + ICON.down + '</button>' +
    '<button type="button" class="icon-b" data-act="sw-bk" data-i="' + i + '" data-d="0" aria-label="Take ' + esc(nm(pm.get(b))) + ' off">' + ICON.close + '</button></li>').join('') + '</ol>' : '') +
    '<label class="sr" for="sw-t-bk">Add a backup</label><select id="sw-t-bk" data-swf="addbk"><option value="">+ Add a backup</option>' + opts(ps.filter((p) => p.id !== d.pos && !bk.includes(p.id)).map((p) => [p.id, nm(p) + ' · ' + span(p.start, p.end)]), '') + '</select>' +
    '<span class="hint">If the owner is out, the first backup on shift takes it. A Must or Always task nobody can cover goes to whoever runs the procedure, then whoever checks it.</span></fieldset>';
  h += field('sw-t-note', 'Notes and open questions', textarea('sw-t-note', d.note, 2, 'data-swf="note"'), 'Anything in [brackets] shows up in Lead → Follow-ups.') +
    '<label class="checkline"><input type="checkbox" id="sw-t-ok" data-swf="ok"' + (d.ok ? ' checked' : '') + '><span>Confirmed: this is how we do it</span></label></div>';
  return h;
}
function posForm(d) {
  const all = allTasks(), id = ES.id, own = id ? all.filter((t) => t.pos === id).length : 0, bk = id ? all.filter((t) => Array.isArray(t.backups) && t.backups.includes(id)).length : 0;
  return '<div class="form">' + field('sw-p-name', 'Position', input('sw-p-name', d.name, 'data-swf="name" autocomplete="off" placeholder="Opening server"'), 'A slot on the schedule, not a person.') +
    field('sw-p-start', 'In', '<input id="sw-p-start" type="time" data-swf="start" value="' + esc(d.start) + '">', '', 'half') + field('sw-p-end', 'Out', '<input id="sw-p-end" type="time" data-swf="end" value="' + esc(d.end) + '">', '', 'half') +
    '<label class="checkline"><input type="checkbox" id="sw-p-sure" data-swf="sure"' + (d.sure ? ' checked' : '') + '><span>These times are right</span></label>' +
    field('sw-p-note', 'Notes', textarea('sw-p-note', d.note, 2, 'data-swf="note"')) + '</div>' +
    (id ? '<p class="hint">Owns ' + plural(own, 'task') + ' and backs up ' + bk + '. Deleting it leaves those tasks with no owner, and takes it off every lineup.</p>' : '');
}
function procForm(d) {
  const ps = positions(), n = ES.id ? tasksOf(ES.id).length : 0, pm = posMap();
  return '<div class="form">' + field('sw-r-name', 'Procedure', input('sw-r-name', d.name, 'data-swf="name" autocomplete="off" placeholder="Opening"')) +
    field('sw-r-start', 'Starts', '<input id="sw-r-start" type="time" data-swf="start" value="' + esc(d.start) + '">', '', 'half') + field('sw-r-end', 'Ends', '<input id="sw-r-end" type="time" data-swf="end" value="' + esc(d.end) + '">', '', 'half') +
    '<p class="hint full">Leave both blank for jobs with no set time.</p>' +
    field('sw-r-owner', 'Runs it', sel('sw-r-owner', 'owner', ps.map((p) => [p.id, nm(p)]), pm.has(d.owner) ? d.owner : '', 'Nobody yet'), '', 'half') +
    field('sw-r-checker', 'Checked by', sel('sw-r-checker', 'checker', ps.map((p) => [p.id, nm(p)]), pm.has(d.checker) ? d.checker : '', 'Nobody yet'), '', 'half') +
    field('sw-r-note', 'Notes', textarea('sw-r-note', d.note, 2, 'data-swf="note"')) +
    '<label class="checkline"><input type="checkbox" id="sw-r-draft" data-swf="draft"' + (d.draft ? ' checked' : '') + '><span>Draft: keep it and its tasks off staff printouts until it’s approved</span></label></div>' +
    (ES.id && n ? '<p class="hint">' + (n === 1 ? '1 task is' : n + ' tasks are') + ' here. Deleting it moves them to No procedure.</p>' : '');
}
function luForm(d) {
  return '<div class="form">' + field('sw-l-name', 'Lineup', input('sw-l-name', d.name, 'data-swf="name" autocomplete="off" placeholder="Weekend"')) + '</div>' +
    '<p class="lbl" id="sw-l-on">On</p><div class="chips" role="group" aria-labelledby="sw-l-on">' + positions().map((p) => chip('sw-lu-tog', p.id, nm(p), d.on.includes(p.id))).join('') + '</div>';
}
function need(id, msg) {
  toast(msg);
  const el = id && document.getElementById(id);
  if (el) { el.setAttribute('aria-invalid', 'true'); if (el.focus) el.focus(); }
}
function saveEditor() {
  if (!ES || ro()) return;
  const { kind, id } = ES, c = ES.cur, pm = posMap(), prm = procMap();
  let vals;
  if (kind === 'tasks') {
    vals = taskVals(c);
    if (!vals.name) return need('sw-t-name', 'Give the task a name.');
    if (str(c.due) && hm(c.due) == null) return need('sw-t-due', 'Use a time like 6:55.');
    if (timed(vals.freq) && !vals.days.length) return need(null, 'Pick at least one day.');
    if (!prm.has(vals.proc)) vals.proc = '';
    if (!pm.has(vals.pos)) vals.pos = '';
    vals.backups = vals.backups.filter((b) => pm.has(b) && b !== vals.pos);
  } else if (kind === 'positions') {
    vals = posVals(c);
    if (!vals.name) return need('sw-p-name', 'Give the position a name.');
    if (!vals.start) return need('sw-p-start', 'Add an in time.');
    if (!vals.end) return need('sw-p-end', 'Add an out time.');
    if (hm(vals.end) <= hm(vals.start)) return need('sw-p-end', 'Out has to be after in. A shift past midnight isn’t handled.');
  } else if (kind === 'procedures') {
    vals = procVals(c);
    if (!vals.name) return need('sw-r-name', 'Name the procedure.');
    if ((str(c.start) || str(c.end)) && (!vals.start || !vals.end)) return need(vals.start ? 'sw-r-end' : 'sw-r-start', 'Add both times, or leave both blank.');
    if (vals.start && hm(vals.end) <= hm(vals.start)) return need('sw-r-end', 'It has to end after it starts.');
    if (!pm.has(vals.owner)) vals.owner = '';
    if (!pm.has(vals.checker)) vals.checker = '';
  } else {
    vals = luVals(c);
    if (!vals.name) return need('sw-l-name', 'Name the lineup.');
    vals.on = vals.on.filter((p) => pm.has(p));
  }
  if (!id) {
    const nid = PREFIX[kind] + uid(), item = Object.assign({ id: nid }, clean(vals), { order: kind === 'tasks' ? nextOrder(vals.proc) : nextOrderOf(kind) });
    if (kind === 'lineups') item.on = vals.on;
    addItem(kind, item);
    if (kind === 'lineups') { plan.lineup = nid; plan.on = vals.on.slice(); }
    ES = null; closeSheet(); app.renderView(); toast(ONE[kind] + ' added.');
    return;
  }
  const ch = changed(VALS[kind](ES.base), vals);
  if (!Object.keys(ch).length) { ES = null; closeSheet(); return; }
  const oldProc = ES.base.proc;
  if (kind === 'tasks' && 'proc' in ch) ch.order = nextOrder(vals.proc);
  const ok = writeFields(kind, id, ch, (d) => {
    // A task leaving a procedure changes that procedure's printed card too.
    if (kind === 'tasks' && 'proc' in ch && oldProc) { const p = findIn(d, 'procedures', oldProc); if (p) touch(p); }
  });
  ES = null; closeSheet(); app.renderView();
  toast(ok ? 'Saved.' : 'That was deleted on another phone, so nothing was saved.');
}
/* Deleting goes through removeItem (it leaves a deletion marker and clears every reference). Undo puts
   the item back, and its id back wherever removeItem took it off, but only where nothing has changed
   that spot since: a sync may have landed in between, and Undo must not undo the other phone's change. */
function deleteItem(kind, id) {
  if (ro()) return;
  const before = clone(W()), item = findIn(before, kind, id);
  if (!item || !removeItem(kind, id)) { toast('That isn’t in the plan anymore.'); return; }
  if (kind === 'tasks' && item.proc && procMap().has(item.proc)) writeFields('procedures', item.proc, {}); // its printed card is out of date now
  const refs = [];
  for (const k of KINDS) for (const x of (Array.isArray(W()[k]) ? W()[k] : [])) { const b = isObj(x) ? findIn(before, k, x.id) : null; if (b && !same(b, x)) refs.push([k, b]); }
  if (kind === 'lineups' && plan.lineup === id) plan.lineup = null;
  undo = { where: 'book', text: ONE[kind] + ' deleted: ' + (nm(item) || 'untitled') + '.', fn: () => restore(kind, item, refs) };
  ES = null; closeSheet(); app.renderView(); announce(undo.text + ' Undo is at the top of the list.');
}
function restore(kind, item, refs) {
  const id = item.id;
  edit('side', (d) => {
    if (!Array.isArray(d[kind])) d[kind] = [];
    if (!findIn(d, kind, id)) { const it = clone(item); touch(it); d[kind].push(it); }
    if (isObj(d.gone)) delete d.gone[id];
    for (const [k, b] of refs) {
      const x = findIn(d, k, b.id); if (!x) continue;
      let ch = false;
      // An owner, runs-it, checked-by or procedure removeItem emptied: back, unless it's been set since.
      for (const f of ['pos', 'owner', 'checker', 'proc']) if (b[f] === id && !str(x[f])) { x[f] = id; ch = true; }
      // A list removeItem took it out of: back in its old place, around whatever the list holds now.
      for (const f of ['backups', 'on']) {
        const was = Array.isArray(b[f]) ? b[f].indexOf(id) : -1;
        const now = Array.isArray(x[f]) ? x[f].slice() : [];
        if (was < 0 || now.includes(id)) continue;
        now.splice(Math.min(was, now.length), 0, id); x[f] = now; ch = true;
      }
      if (ch) touch(x);
    }
  });
}
function dupTask() {
  if (!ES || ES.kind !== 'tasks' || ro()) return;
  const src = findIn(W(), 'tasks', ES.id); if (!src) return;
  const id = 't-' + uid(), copy = clone(src);
  copy.id = id; copy.name = nm(src) + ' (copy)'; copy.ok = false; copy.order = nextOrder(procMap().has(src.proc) ? src.proc : '');
  delete copy.updated; delete copy.by;
  addItem('tasks', copy);
  undo = { where: 'book', text: 'Copy made: ' + copy.name + '.', fn: () => removeItem('tasks', id) };
  ES = null; closeSheet(); app.renderView();
  openEditor('tasks', id); toast('Copied. Here’s the copy.');
}

/* ---------- printouts ---------- */
const revOf = (xs) => { let r = ''; (xs || []).forEach((x) => { if (isObj(x) && typeof x.updated === 'string' && x.updated > r) r = x.updated; }); return r || (typeof W().updated === 'string' && W().updated) || todayKey(); };
/* Procedures that get a posted card: a set time and at least one task. Drafts only when asked. */
export const cardProcs = (drafts) => procedures().filter((p) => (drafts || !isDraft(p)) && hm(p.start) != null && tasksOf(p.id).length);
function cardItems(p) {
  const ts = tasksOf(p.id), pm = posMap(), ids = new Set([p.owner, p.checker]);
  ts.forEach((t) => { ids.add(t.pos); (Array.isArray(t.backups) ? t.backups : []).forEach((b) => ids.add(b)); });
  return [p].concat(ts, Array.from(ids).filter((id) => pm.has(id)).map((id) => pm.get(id)));
}
function dayOfId(id) {
  const [d, on, tt] = str(id).split('|'), n = +d;
  const ids = new Set(positions().map((p) => p.id)), raw = str(on).split(','), tl = str(tt).split(','), times = Object.create(null);
  // Times only when they line up one to one with the positions (a hand-edited id with a comma can't shift them).
  if (tt && tl.length === raw.length) {
    raw.forEach((p, i) => {
      if (!ids.has(p)) return;
      const [a, b] = tl[i].split('-'), t = {};
      if (hm(a) != null) t.start = a;
      if (hm(b) != null) t.end = b;
      if (t.start || t.end) times[p] = t;
    });
  }
  return { day: Number.isInteger(n) && n >= 0 && n < 7 ? n : weekday(), on: raw.filter((x) => ids.has(x)), times };
}
function lineupName(on) { const l = lineups().find((x) => same(lineupOn(x.id).slice().sort(), on.slice().sort())); return l ? nm(l) : ''; }
export function printTarget(t) {
  if (t.kind === 'swcard') { const p = procMap().get(t.id); return p ? { label: 'Sidework card: ' + nm(p), rev: revOf(cardItems(p)) } : null; }
  if (t.kind === 'swcards') return { label: 'Sidework cards' + (t.drafts ? ' with drafts' : ''), rev: revOf(cardProcs(t.drafts).flatMap(cardItems)) };
  if (t.kind === 'swday') { const { day, on } = dayOfId(t.id), ln = lineupName(on); return { label: 'Sidework day sheet: ' + DAYS[day] + (ln ? ' (' + ln + ')' : ''), rev: revOf(KINDS.flatMap((k) => (Array.isArray(W()[k]) ? W()[k] : []))) }; }
  return null;
}
export function printNote(t) {
  const d = procedures().filter(isDraft).length;
  if (t.kind === 'swday') return '<p class="hint">Each position’s list for the day, with boxes to tick. Tasks in draft procedures stay out unless you include drafts.</p>';
  return '<p class="hint">One Letter page per procedure, to post where the work happens. Printed in the sidework planner’s layout until the posted-card design is ready.' + (d ? ' ' + (d === 1 ? '1 procedure is a draft' : d + ' procedures are drafts') + ': drafts stay out unless you include them.' : '') + '</p>';
}
export const nothingNote = (t) => (t.kind === 'swday' ? 'Nothing to print for that day.' : 'Nothing to print: ' + (procedures().some(isDraft) ? 'it’s still a draft. Tick Include drafts for a review copy.' : 'no procedure has a set time and tasks yet.'));
const pblank = (s) => esc(s).replace(/\[([^\]]{1,120})\]/g, '<span class="pv-blank">$1</span>');
const ptag = (t) => { const p = prioOf(t); return '<span class="pv-tag p-' + p + '">' + PRIO[p][0] + '</span>'; };
function cardHTML(p, stamp) {
  const pm = posMap(), ts = tasksOf(p.id);
  const groups = positions().map((x) => [nm(x), ts.filter((t) => t.pos === x.id)]).filter((g) => g[1].length);
  const un = ts.filter((t) => !pm.has(t.pos)); if (un.length) groups.push(['No owner yet', un]);
  let n = 0;
  return '<section class="pv-sw"><div class="pv-sw-h"><h2 class="pv-sw-t">' + esc(nm(p)) + (isDraft(p) ? ' <span class="pv-draft">Draft</span>' : '') + '</h2><p class="pv-sw-when">' + esc(span(p.start, p.end)) + '</p></div>' +
    '<p class="pv-sw-who">Runs it: ' + esc(pm.has(p.owner) ? nm(pm.get(p.owner)) : 'not set') + ' · Checked by: ' + esc(pm.has(p.checker) ? nm(pm.get(p.checker)) : 'not set') + '</p>' +
    (str(p.note).trim() ? '<p class="pv-sw-note">' + pblank(p.note) + '</p>' : '') +
    '<div class="pv-sw-cols">' + groups.map(([name, list]) => '<div class="pv-sw-g"><h3>' + esc(name) + '</h3><ol start="' + (n + 1) + '">' + list.map((t) => {
      n++;
      const bk = (Array.isArray(t.backups) ? t.backups : []).filter((b) => pm.has(b)).map((b) => esc(nm(pm.get(b))));
      return '<li>' + ptag(t) + ' <b>' + pblank(nm(t)) + '</b>' + (timed(freqOf(t)) ? ' <span class="pv-sw-d">' + esc(freqText(t)) + '</span>' : '') + (hm(t.due) != null ? ' <span class="pv-sw-d">by ' + esc(tm(t.due)) + '</span>' : '') +
        (str(t.how).trim() ? '<span class="pv-sw-how">' + pblank(t.how) + '</span>' : '') + (bk.length ? '<span class="pv-sw-bk">If out: ' + bk.join(', then ') + '</span>' : '') + '</li>';
    }).join('') + '</ol></div>').join('') + '</div>' +
    '<div class="pv-sw-f"><span>Initials ________ Time ________</span><span>Checked by ________</span></div>' + stamp() + '</section>';
}
function dayHTML(id, drafts, stamp) {
  const { day, on, times } = dayOfId(id), cov = coverage(day, on, { times }), pm = posMap(), ln = lineupName(on);
  const keep = (x) => drafts || !isDraft(x.proc);
  const gaps = cov.gaps.filter(keep);
  const entries = cov.on.map((pid) => [pid, (cov.by[pid] || []).filter(keep)]);
  if (!gaps.length && !entries.some((e) => e[1].length)) return '';
  const item = (x, extra) => '<li><span class="pv-box"></span><span>' + ptag(x.task) + ' ' + pblank(nm(x.task)) + ' <span class="pv-small">' + esc(nm(x.proc)) + ', by ' + fmt12(x.due) + extra + '</span></span></li>';
  let h = '<section class="pv-sec pv-swday"><h2 class="pv-h">Sidework · ' + esc(DAYS[day]) + '</h2>' + stamp() + '<p class="pv-when">' + (ln ? 'Lineup: ' + esc(ln) + ' · ' : '') + 'Date ______________ &nbsp; PIC ______________</p>';
  if (gaps.length) h += '<h3 class="pv-h3">Needs someone</h3><ul class="pv-checks">' + gaps.map((x) => item(x, '')).join('') + '</ul>';
  entries.forEach(([pid, list]) => {
    const p = pm.get(pid) || {}, t = times[pid] || {};
    h += '<h3 class="pv-h3">' + esc(nm(p)) + '<span class="mono">' + esc(span(t.start || p.start, t.end || p.end)) + '</span></h3>' + (list.length ? '<ul class="pv-checks">' + list.map((x) => item(x, (x.how === 'backup' || x.how === 'runs' || x.how === 'checks' ? ', for ' + esc(pm.has(x.task.pos) ? nm(pm.get(x.task.pos)) : 'no owner') : '') + (x.how === 'late' ? ', late' : ''))).join('') + '</ul>' : '<p class="pv-when">Nothing assigned.</p>');
  });
  return h + '</section>';
}
/* What goes into the print area. '' when there's nothing staff-safe to print. */
export function printHTML(t, stamp) {
  if (t.kind === 'swcard') { const p = procMap().get(t.id); return p && (t.drafts || !isDraft(p)) && tasksOf(p.id).length ? cardHTML(p, stamp) : ''; }
  if (t.kind === 'swcards') return cardProcs(t.drafts).map((p) => cardHTML(p, stamp)).join('');
  if (t.kind === 'swday') return dayHTML(t.id, t.drafts, stamp);
  return '';
}

/* ---------- Follow-ups ---------- */
/* A [bracket] blank in the plan turns setup mode on and opens the editor for what it's in (its How sheet when
   view only, and setup mode stays off). */
function openBlank(what, id) {
  const kind = what === 'task' ? 'tasks' : what === 'procedure' ? 'procedures' : what === 'position' ? 'positions' : '';
  if (!kind) return;
  if (ro()) { if (kind === 'tasks') openHow(id); else toast('View only: your access to the training repo can’t change the sidework.'); return; }
  if (!setSetup(true)) return;
  openEditor(kind, id);
}

/* ---------- actions ---------- */
const refocus = (sel2) => requestAnimationFrame(() => { const el = document.querySelector(sel2); if (el && el.focus) { try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } });
export const acts = {
  'sw-pos': (el) => { S.day.pos = el.dataset.id || ''; if (!S.day.pos) delete S.day.pos; save('day'); closeSheet(); app.renderView(); },
  'sw-pos-pick': () => openSheet({ eyebrow: 'Sidework', title: 'Your position today', body: '<p class="muted" style="margin-top:0">Kept for today only, on this phone.</p>' + posPicker() }),
  'sw-how': (el) => openHow(el.dataset.id),
  'sw-floor-copy': async () => {
    const { board } = boardDay(); if (!board.on.length) return;
    const cov = coverage(todayKey(), board.on, { times: board.times });
    if (await copyText(coverageText(cov, labeler(peopleBy()), 'Sidework · ' + dayLabel(), board.times))) toast('Copied. Paste it into ' + (B().messaging || 'your team chat') + '.');
  },
  'sw-blank': (el) => openBlank(el.dataset.what, el.dataset.id),
  'sw-sub': (el) => { reorder = ''; app.go('#book/sidework' + (el.dataset.id === 'tasks' ? '' : '/' + el.dataset.id)); },
  'sw-fprio': (el) => { const p = el.dataset.id; fq.prio = fq.prio.includes(p) ? fq.prio.filter((x) => x !== p) : fq.prio.concat([p]); app.renderView(); refocus('[data-act="sw-fprio"][data-id="' + p + '"]'); },
  'sw-funsure': () => { fq.unsure = !fq.unsure; app.renderView(); refocus('[data-act="sw-funsure"]'); },
  'sw-fclear': () => { fq = { prio: [], pos: '', freq: '', unsure: false }; app.renderView(); },
  'sw-reorder': (el) => { reorder = reorder === el.dataset.id ? '' : el.dataset.id; app.renderView(); },
  'sw-mv': (el) => {
    if (!ed()) return;
    const t = findIn(W(), 'tasks', el.dataset.id); if (!t) return;
    const pid = procMap().has(t.proc) ? t.proc : '', list = tasksOf(pid), i = list.findIndex((x) => x.id === t.id), j = i + (+el.dataset.d);
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    edit('side', (d) => { list.forEach((x, k) => { const y = findIn(d, 'tasks', x.id); if (y && +y.order !== k + 1) { y.order = k + 1; touch(y); } }); });
    app.renderView();
    const d = +el.dataset.d, edge = (d < 0 && j === 0) || (d > 0 && j === list.length - 1);
    refocus('[data-act="sw-mv"][data-id="' + el.dataset.id + '"][data-d="' + (edge ? -d : d) + '"]');
    announce('Moved to ' + (j + 1) + ' of ' + list.length + '.');
  },
  'sw-task': (el) => openEditor('tasks', el.dataset.id || '', el.dataset.id ? null : { proc: el.dataset.proc || '' }),
  'sw-pos-edit': (el) => openEditor('positions', el.dataset.id || ''),
  'sw-proc': (el) => openEditor('procedures', el.dataset.id || ''),
  'sw-lu': (el) => (el.dataset.new ? openEditor('lineups', '', { name: '', on: (ensurePlan(), plan.on.slice()) }) : openEditor('lineups', el.dataset.id || '', { name: '', on: [] })),
  'sw-save': () => saveEditor(),
  'sw-del': (el) => { if (!ES || !armed(el, 'Delete?')) return; deleteItem(ES.kind, ES.id); },
  'sw-dup': () => dupTask(),
  'sw-undo': () => { const u = undo; undo = null; if (u && !ro()) { u.fn(); toast('Undone.'); } app.renderView(); },
  'sw-day': (el) => {
    if (!ES) return; const d = +el.dataset.d, days = ES.cur.days;
    ES.cur.days = ES.cur.freq === 'weekly' ? (days.includes(d) ? [] : [d]) : (days.includes(d) ? days.filter((x) => x !== d) : days.concat([d]));
    redraw(); refocus('[data-act="sw-day"][data-d="' + d + '"]');
  },
  'sw-bk': (el) => {
    if (!ES) return; const i = +el.dataset.i, d = +el.dataset.d, b = ES.cur.backups.slice();
    if (d === 0) b.splice(i, 1); else { const j = i + d; if (j < 0 || j >= b.length) return; [b[i], b[j]] = [b[j], b[i]]; }
    ES.cur.backups = b; redraw('sw-t-bk');
  },
  'sw-lu-tog': (el) => { if (!ES) return; const id = el.dataset.id, on = ES.cur.on; ES.cur.on = on.includes(id) ? on.filter((x) => x !== id) : on.concat([id]); redraw(); refocus('[data-act="sw-lu-tog"][data-id="' + id + '"]'); },
  'sw-ptog': (el) => { ensurePlan(); const id = el.dataset.id; plan.on = plan.on.includes(id) ? plan.on.filter((x) => x !== id) : plan.on.concat([id]); app.renderView(); refocus('[data-act="sw-ptog"][data-id="' + id + '"]'); },
  'sw-plu-upd': () => { if (!ed() || !plan.lineup) return; if (writeFields('lineups', plan.lineup, { on: plan.on.slice() })) toast('Lineup updated.'); app.renderView(); },
  'sw-plu-del': (el) => { if (!ed() || !plan.lineup || !armed(el, 'Delete lineup?')) return; deleteItem('lineups', plan.lineup); plan.on = plan.on || []; }
};
/* Form fields (the open editor), the filters and Plan a day's choices. */
export function onInput(el) {
  if (el.dataset.swf && ES) {
    const k = el.dataset.swf;
    if (el.type === 'radio' && !el.checked) return true;
    if (k === 'addbk') { if (el.value && !ES.cur.backups.includes(el.value)) ES.cur.backups = ES.cur.backups.concat([el.value]); redraw('sw-t-bk'); return true; }
    ES.cur[k] = el.type === 'checkbox' ? !!el.checked : el.type === 'number' ? (el.value === '' || isNaN(+el.value) ? null : Math.max(0, Math.round(+el.value))) : el.value;
    if (el.removeAttribute) el.removeAttribute('aria-invalid');
    if (k === 'pos') ES.cur.backups = ES.cur.backups.filter((b) => b !== el.value);
    if (k === 'freq' && el.value === 'weekly' && ES.cur.days.length > 1) ES.cur.days = ES.cur.days.slice(0, 1);
    if (ev(k)) redraw(el.id);
    return true;
  }
  if (el.dataset.swfilter) { fq[el.dataset.swfilter] = el.value; app.renderView(); refocus('#' + el.id); return true; }
  if (el.dataset.swplan) {
    ensurePlan();
    if (el.dataset.swplan === 'day') plan.day = +el.value;
    else { const l = lineups().find((x) => x.id === el.value); plan.lineup = l ? l.id : null; if (l) plan.on = lineupOn(l.id); }
    app.renderView(); refocus('#' + el.id); return true;
  }
  return false;
}
/* Changing these redraws the form (the done-by hint, the days, the backups to choose from, the priority's words). */
const ev = (k) => k === 'proc' || k === 'freq' || k === 'pos' || k === 'prio';
