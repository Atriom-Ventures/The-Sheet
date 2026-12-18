// Sidework: which opening, shift-change and closing jobs each position does, and who covers when a
// position is out. The plan lives in the Training repo's sidework.json:
//   positions:  { id, name, start, end, sure, note, order }   a slot on the schedule (times HH:MM), never a person
//   procedures: { id, name, start, end, owner, checker, note, order, draft }
//               a block of the day; `owner` runs it and `checker` checks it (position ids). `draft` keeps
//               it, and its tasks, off staff printouts until it's approved.
//   tasks:      { id, name, how, proc, due, freq, days, prio, pos, backups, mins, note, ok, order }
//               `pos` owns it, `backups` cover it in order, `due` is its done-by time (the procedure's end
//               if empty), `ok` means its details have been confirmed.
//   lineups:    { id, name, on, order }                       which positions are on, saved for reuse
// Every item also carries the book's `updated` and `by`. A deleted item leaves a deletion marker.
//
// Priorities: always (food safety: never skipped), must, should (waits for the next shift when nobody is
//   free), time ("If time": skipped when nobody is free). Anything else counts as must.
// How often: shift (every shift), daily (once a day), weekly and days (only on the weekdays in `days`,
//   0 is Sunday), needed (when it comes up: never planned).
// Coverage is the sidework planner's rule, unchanged. A position can take a task if it's on, arrives
//   before the task's done-by time and is still there when its procedure starts. The owner first, then
//   the backups in order. Always and Must then go to whoever runs the procedure, then whoever checks it.
//   Still nobody: the earliest of those arriving later takes it late; otherwise it needs someone.
//   Should waits for the next shift. If time is skipped.
// Times run from midnight to midnight: a shift that ends after midnight isn't handled.
// The plan names no people. Who's on comes from a lineup, or from the Floor board, which stays on the phone.
// Nothing here escapes anything: screens put every name and note through esc().

import { W, edit, whoAmI } from './state.js';
import { markGone } from './merge.js';
import { blanksIn, todayKey, dateOf, nowMin, clone } from './util.js';

export const PRIOS = ['always', 'must', 'should', 'time'];
export const FREQS = ['shift', 'daily', 'weekly', 'days', 'needed'];
export const KINDS = ['positions', 'procedures', 'tasks', 'lineups'];
const FIELDS = {
  positions: ['name', 'start', 'end', 'sure', 'note', 'order'],
  procedures: ['name', 'start', 'end', 'owner', 'checker', 'note', 'order', 'draft'],
  tasks: ['name', 'how', 'proc', 'due', 'freq', 'days', 'prio', 'pos', 'backups', 'mins', 'note', 'ok', 'order'],
  lineups: ['name', 'on', 'order']
};
const ONE = { positions: 'Position', procedures: 'Procedure', tasks: 'Task', lineups: 'Lineup' };
const ID_RE = /^[A-Za-z0-9_.~:@+-]{1,120}$/;
const RESERVED = new Set(['__proto__', 'constructor', 'prototype', 'hasOwnProperty', 'toString', 'valueOf']);

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => isObj(o) && Object.prototype.hasOwnProperty.call(o, k);
const items = (d, k) => (isObj(d) && Array.isArray(d[k]) ? d[k].filter((x) => isObj(x) && typeof x.id === 'string') : []);

/* ---------- times and days ---------- */
/* HH:MM as minutes after midnight, or null. Strict, as the planner was: 0:00 to 23:59. */
export const hm = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(typeof t === 'string' ? t : ''); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
const big = (v) => (v == null ? 1e9 : v);
const nm = (x) => String(x && x.name != null ? x.name : '');
const ord = (v) => +v || 0;
/* The weekday (0 is Sunday) of a YYYY-MM-DD key on the phone's own calendar; today's without one. */
export const weekday = (key) => dateOf(typeof key === 'string' && /^\d{4}-\d\d-\d\d$/.test(key) ? key : todayKey()).getDay();
/* A day asked for: a weekday number, a YYYY-MM-DD key, or nothing for today. */
const dayOf = (day) => (Number.isInteger(day) && day >= 0 && day < 7 ? day : weekday(day));
export const daysOf = (t) => (isObj(t) && Array.isArray(t.days) ? t.days.filter((d) => Number.isInteger(d) && d >= 0 && d < 7) : []);
const timed = (t) => t.freq === 'weekly' || t.freq === 'days';
const hard = (t) => t.prio === 'always' || t.prio === 'must' || !PRIOS.includes(t.prio);

/* ---------- reading the plan ---------- */
function index(d) {
  const P = items(d, 'positions'), R = items(d, 'procedures'), T = items(d, 'tasks'), L = items(d, 'lineups');
  return { P, R, T, L, pos: new Map(P.map((x) => [x.id, x])), proc: new Map(R.map((x) => [x.id, x])) };
}
const byOrder = (a, b) => ord(a.order) - ord(b.order) || big(hm(a.due)) - big(hm(b.due)) || nm(a).localeCompare(nm(b));
const posSort = (a, b) => big(hm(a.start)) - big(hm(b.start)) || ord(a.order) - ord(b.order) || nm(a).localeCompare(nm(b));
const procSort = (a, b) => big(hm(a.start)) - big(hm(b.start)) || ord(a.order) - ord(b.order);
const byProc = (ix) => (a, b) => {
  const pa = ix.proc.get(a.proc), pb = ix.proc.get(b.proc);
  return big(hm(pa && pa.start)) - big(hm(pb && pb.start)) || (+(pa && pa.order) || 99) - (+(pb && pb.order) || 99) || byOrder(a, b);
};

/* Positions by start time, procedures by start time, lineups in their order. */
export const positions = (d = W()) => index(d).P.sort(posSort);
export const procedures = (d = W()) => index(d).R.sort(procSort);
export const lineups = (d = W()) => index(d).L.sort((a, b) => ord(a.order) - ord(b.order) || nm(a).localeCompare(nm(b)));
/* A procedure's tasks in their order. An empty id: the tasks with no procedure (or one that's gone). */
export function tasksOf(procId, d = W()) {
  const ix = index(d);
  return ix.T.filter((t) => (ix.proc.has(t.proc) ? t.proc : '') === (procId || '')).sort(byOrder);
}

/* The tasks that apply on a day, in procedure order; the "when needed" ones apart. */
export function tasksForDay(day, d = W()) {
  const ix = index(d), dd = dayOf(day), tasks = [], needed = [];
  for (const t of ix.T) {
    if (t.freq === 'needed') needed.push(t);
    else if (!timed(t) || daysOf(t).includes(dd)) tasks.push(t);
  }
  return { tasks: tasks.sort(byProc(ix)), needed: needed.sort(byOrder) };
}

/* The positions a saved lineup has on (ones that still exist). */
export function lineupOn(id, d = W()) {
  const ix = index(d), l = ix.L.find((x) => x.id === id);
  return l && Array.isArray(l.on) ? l.on.filter((p, i, a) => typeof p === 'string' && ix.pos.has(p) && a.indexOf(p) === i) : [];
}

/* The positions on from the Floor board's people (phone only): each person given a position. Their own
   in and out times, where set, are that position's times today: pass `times` on to coverage. When two
   people have the same position, the first one's times count. */
export function fromBoard(people, d = W()) {
  const ix = index(d), on = [], times = Object.create(null);
  for (const p of Array.isArray(people) ? people : []) {
    if (!isObj(p) || typeof p.pos !== 'string' || !ix.pos.has(p.pos) || on.includes(p.pos)) continue;
    on.push(p.pos);
    const t = {};
    if (hm(p.in) != null) t.start = p.in;
    if (hm(p.out) != null) t.end = p.out;
    if (Object.keys(t).length) times[p.pos] = t;
  }
  return { on, times };
}

/* Who does what on a day, with `on` (position ids) on. opts.times: { positionId: { start, end } } to use
   instead of a position's own times (someone in late today); opts.doc: a plan other than this phone's.
   Each entry: { task, proc, due (minutes), who (position id, or ''), how }. how is owner, backup, runs,
   checks or late for a task someone takes; nobody for a must-do nobody can take (with onThen: the
   positions on during it); waits (Should) or skipped (If time) for one that can wait. */
export function coverage(day, on, opts = {}) {
  const ix = index(opts.doc || W()), dd = dayOf(day);
  const times = isObj(opts.times) ? opts.times : {};
  const onSet = new Set((Array.isArray(on) ? on : []).filter((id) => ix.pos.has(id)));
  const when = (id) => {
    const p = ix.pos.get(id), o = own(times, id) && isObj(times[id]) ? times[id] : {};
    return { a: hm(o.start) != null ? hm(o.start) : hm(p.start), b: hm(o.end) != null ? hm(o.end) : hm(p.end) };
  };
  const can = (id, s, due) => { if (!onSet.has(id)) return false; const { a, b } = when(id); return a != null && b != null && a < due && b >= s; };
  const sorted = ix.P.slice().sort(posSort);
  const out = { day: dd, on: [], off: [], by: Object.create(null), gaps: [], late: [], moved: [], wait: [], untimed: [], needed: [] };
  for (const t of ix.T) {
    if (t.freq === 'needed') { out.needed.push(t); continue; }
    if (timed(t)) {
      const ds = daysOf(t);
      // No day picked (a hand edit can leave one): it applies on no day, so it's listed apart with the
      // tasks that have no time, every day, instead of dropping out of sight.
      if (!ds.length) { out.untimed.push(t); continue; }
      if (!ds.includes(dd)) continue;
    }
    const pr = ix.proc.get(t.proc) || null;
    const s = pr ? hm(pr.start) : null, due = hm(t.due) != null ? hm(t.due) : (pr ? hm(pr.end) : null);
    if (s == null || due == null) { out.untimed.push(t); continue; }
    const chain = [t.pos].concat(Array.isArray(t.backups) ? t.backups : []).filter((x, i, a) => typeof x === 'string' && ix.pos.has(x) && a.indexOf(x) === i);
    const must = hard(t), x = { task: t, proc: pr, due, who: '', how: '' };
    let who = chain.find((y) => can(y, s, due)) || '', how = who ? (who === t.pos ? 'owner' : 'backup') : '';
    if (!who && must) {
      const fb = [pr.owner, pr.checker].filter((y, i, a) => typeof y === 'string' && ix.pos.has(y) && a.indexOf(y) === i && !chain.includes(y));
      who = fb.find((y) => can(y, s, due)) || '';
      if (who) how = who === pr.owner ? 'runs' : 'checks';
      else {
        const later = chain.concat(fb).filter((y) => onSet.has(y)).map((y) => Object.assign({ id: y }, when(y)))
          .filter((p) => p.a != null && p.a >= due && big(p.b) > p.a).sort((p, q) => p.a - q.a)[0];
        if (later) { who = later.id; how = 'late'; }
      }
    }
    if (!who) {
      if (must) { x.how = 'nobody'; x.onThen = sorted.filter((p) => can(p.id, s, due)).map((p) => p.id); out.gaps.push(x); }
      else { x.how = t.prio === 'should' ? 'waits' : 'skipped'; out.wait.push(x); }
      continue;
    }
    x.who = who; x.how = how;
    (out.by[who] = out.by[who] || []).push(x);
    if (how === 'backup' || how === 'runs' || how === 'checks') out.moved.push(x);
    if (how === 'late') out.late.push(x);
  }
  const srt = (a, b) => big(hm(a.proc && a.proc.start)) - big(hm(b.proc && b.proc.start)) || a.due - b.due || byOrder(a.task, b.task);
  for (const k of Object.keys(out.by)) out.by[k].sort(srt);
  for (const k of ['gaps', 'late', 'moved', 'wait']) out[k].sort(srt);
  out.on = sorted.filter((p) => onSet.has(p.id)).map((p) => p.id);
  out.off = sorted.filter((p) => !onSet.has(p.id)).map((p) => p.id);
  out.counts = { gaps: out.gaps.length, late: out.late.length, moved: out.moved.length, wait: out.wait.length };
  return out;
}

/* The procedures running at a time (minutes after midnight; now without one), earliest first. */
export function procedureAt(min, d = W()) {
  const t = Number.isFinite(min) ? min : nowMin();
  return procedures(d).filter((p) => { const s = hm(p.start), e = hm(p.end); return s != null && e != null && s <= t && t < e; });
}

/* Like My jobs on the Now tab: 'late' once the done-by time has passed, 'soon' within 30 minutes of it,
   'due' (shown as Now) while its procedure is running, '' before then or with no time. Ticks are the
   screen's business. */
export function dueState(task, min, d = W()) {
  if (!isObj(task)) return '';
  const pr = index(d).proc.get(task.proc), t = Number.isFinite(min) ? min : nowMin();
  const due = hm(task.due) != null ? hm(task.due) : (pr ? hm(pr.end) : null);
  if (due == null) return '';
  if (t > due) return 'late';
  if (due - t <= 30) return 'soon';
  const s = pr ? hm(pr.start) : null;
  return s != null && t >= s ? 'due' : '';
}

/* Anything in [brackets] in the plan, for Lead → Follow-ups: { kind: 'side', what, id, title, blanks, draft }. */
export function blanks(d = W()) {
  const ix = index(d), out = [];
  const plain = (s) => s.replace(/\[[^\]]*\]/g, '___');
  const add = (what, x, fields, title, draft) => {
    const bs = fields.flatMap((f) => blanksIn(typeof x[f] === 'string' ? x[f] : ''));
    if (bs.length) out.push({ kind: 'side', what, id: x.id, title, blanks: bs, draft: !!draft });
  };
  ix.R.slice().sort(procSort).forEach((p) => add('procedure', p, ['name', 'note'], 'Sidework: ' + plain(nm(p)), p.draft));
  ix.P.slice().sort(posSort).forEach((p) => add('position', p, ['name', 'note'], 'Position: ' + plain(nm(p)), false));
  ix.T.slice().sort(byProc(ix)).forEach((t) => {
    const pr = ix.proc.get(t.proc);
    add('task', t, ['name', 'how', 'note'], (pr ? plain(nm(pr)) : 'Sidework') + ': ' + plain(nm(t)), pr && pr.draft);
  });
  return out;
}

/* ---------- a plan from a file ---------- */
/* Reads the sidework planner's backup (app 'sidework-planner') or a sidework.json, and checks all of it
   before anything changes: { ok: true, doc, counts } or { ok: false, error }. Only the fields above are
   kept. From the planner, every procedure comes in as a draft (nothing reaches a staff printout until
   it's approved) and every item is stamped `updated` today, `by` whoever imports it. */
export function readPlan(json, opts = {}) {
  const who = typeof opts.who === 'string' ? opts.who : '', today = typeof opts.today === 'string' ? opts.today : todayKey();
  const bad = (error) => ({ ok: false, error });
  if (!isObj(json)) return bad('That file isn’t a sidework plan.');
  const planner = json.app === 'sidework-planner';
  for (const k of KINDS) if (!Array.isArray(json[k])) return bad('That file has no ' + k + ' list, so it isn’t a sidework plan.');
  const doc = { schema: 1, updated: today, positions: [], procedures: [], tasks: [], lineups: [] };
  const seen = new Map(); // id → kind: an id names one item only, so a deletion marker can't take another
  const say = (k, i, x) => ONE[k] + ' ' + (i + 1) + (isObj(x) && typeof x.name === 'string' && x.name.trim() ? ' (' + x.name.trim().slice(0, 40) + ')' : '');
  for (const k of KINDS) {
    for (let i = 0; i < json[k].length; i++) {
      const x = json[k][i];
      if (!isObj(x)) return bad(say(k, i) + ' isn’t readable.');
      if (typeof x.id !== 'string' || !ID_RE.test(x.id) || /^\.+$/.test(x.id) || RESERVED.has(x.id)) return bad(say(k, i, x) + ' has no usable id.');
      if (seen.has(x.id)) return bad(say(k, i, x) + ' has the same id as another item: ' + x.id + '.');
      seen.set(x.id, k);
      if (typeof x.name !== 'string' || !x.name.trim()) return bad(say(k, i, x) + ' has no name.');
      const item = { id: x.id };
      const keep = planner ? FIELDS[k] : FIELDS[k].concat(['updated', 'by']);
      for (const f of keep) if (own(x, f) && x[f] != null && x[f] !== '') item[f] = clone(x[f]);
      for (const f of ['name', 'note', 'how', 'pos', 'proc', 'owner', 'checker', 'updated', 'by']) if (f in item && typeof item[f] !== 'string') return bad(say(k, i, x) + ': ' + f + ' isn’t text.');
      for (const f of ['start', 'end', 'due']) if (f in item && hm(item[f]) == null) return bad(say(k, i, x) + ' has a time that isn’t HH:MM (' + f + ': ' + String(item[f]).slice(0, 12) + ').');
      for (const f of ['sure', 'ok', 'draft']) if (f in item && typeof item[f] !== 'boolean') return bad(say(k, i, x) + ': ' + f + ' isn’t yes or no.');
      for (const f of ['order', 'mins']) {
        if (!(f in item)) continue;
        const n = typeof item[f] === 'string' && item[f].trim() ? Number(item[f]) : item[f];
        if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return bad(say(k, i, x) + ': ' + f + ' isn’t a number.');
        item[f] = n;
      }
      if ('prio' in item && !PRIOS.includes(item.prio)) return bad(say(k, i, x) + ' has a priority the plan doesn’t use: ' + String(item.prio).slice(0, 20) + '.');
      if ('freq' in item && !FREQS.includes(item.freq)) return bad(say(k, i, x) + ' has a how-often the plan doesn’t use: ' + String(item.freq).slice(0, 20) + '.');
      if ('days' in item && !(Array.isArray(item.days) && item.days.every((n) => Number.isInteger(n) && n >= 0 && n < 7))) return bad(say(k, i, x) + ' has days that aren’t 0 (Sunday) to 6.');
      for (const f of ['backups', 'on']) if (f in item && !(Array.isArray(item[f]) && item[f].every((v) => typeof v === 'string'))) return bad(say(k, i, x) + ': ' + f + ' isn’t a list of positions.');
      if (planner) { if (k === 'procedures') item.draft = true; item.updated = today; if (who) item.by = who; }
      doc[k].push(item);
    }
  }
  // Every position, procedure or backup named must be in the file.
  const isPos = (id) => seen.get(id) === 'positions', isProc = (id) => seen.get(id) === 'procedures';
  const refs = [];
  doc.tasks.forEach((t, i) => {
    if (t.pos && !isPos(t.pos)) refs.push(say('tasks', i, t) + ' is owned by a position that isn’t in the file');
    if (t.proc && !isProc(t.proc)) refs.push(say('tasks', i, t) + ' is in a procedure that isn’t in the file');
    (t.backups || []).forEach((b) => { if (!isPos(b)) refs.push(say('tasks', i, t) + ' has a backup that isn’t in the file'); });
  });
  doc.procedures.forEach((p, i) => { for (const f of ['owner', 'checker']) if (p[f] && !isPos(p[f])) refs.push(say('procedures', i, p) + ' names a position that isn’t in the file'); });
  doc.lineups.forEach((l, i) => { (l.on || []).forEach((p) => { if (!isPos(p)) refs.push(say('lineups', i, l) + ' has a position that isn’t in the file'); }); });
  if (refs.length) return bad(refs[0] + (refs.length > 1 ? ' (and ' + (refs.length - 1) + ' more like it)' : '') + '.');
  const counts = {}; KINDS.forEach((k) => { counts[k] = doc[k].length; });
  return { ok: true, doc, counts };
}

/* Puts a plan from readPlan on this phone in place of the sidework there. Whatever the file leaves out is
   deleted on purpose, so it gets a deletion marker as removeItem gives: an old copy of the plan (a backup
   from before the Training repo was connected, say) can't bring it back. Markers for anything the file
   brings back are lifted; the rest stay. */
export function replacePlan(doc) {
  edit('side', (d) => {
    const gone = isObj(d.gone) ? Object.assign({}, d.gone) : {};
    const keep = new Set(KINDS.flatMap((k) => items(doc, k).map((x) => x.id)));
    const when = new Date().toISOString();
    for (const k of KINDS) items(d, k).forEach((x) => { if (!keep.has(x.id) && !own(gone, x.id)) gone[x.id] = when; });
    keep.forEach((id) => { delete gone[id]; });
    for (const k of Object.keys(d)) delete d[k];
    Object.assign(d, clone(doc));
    if (Object.keys(gone).length) d.gone = gone;
  });
}

/* Deletes one item and leaves a deletion marker, so an old phone or an old backup can't bring it back.
   Deleting a position takes it off every task, procedure and lineup naming it; deleting a procedure
   leaves its tasks with no procedure. False when there's no such item. */
export function removeItem(kind, id) {
  if (!KINDS.includes(kind) || typeof id !== 'string' || !items(W(), kind).some((x) => x.id === id)) return false;
  const who = whoAmI(), today = todayKey();
  const touch = (x) => { x.updated = today; if (who) x.by = who; };
  edit('side', (d) => {
    d[kind] = d[kind].filter((x) => !(isObj(x) && x.id === id));
    markGone(d, id);
    if (kind === 'positions') {
      items(d, 'tasks').forEach((t) => {
        let ch = false;
        if (t.pos === id) { t.pos = ''; ch = true; }
        if (Array.isArray(t.backups) && t.backups.includes(id)) { t.backups = t.backups.filter((b) => b !== id); ch = true; }
        if (ch) touch(t);
      });
      items(d, 'procedures').forEach((p) => {
        let ch = false;
        for (const f of ['owner', 'checker']) if (p[f] === id) { p[f] = ''; ch = true; }
        if (ch) touch(p);
      });
      items(d, 'lineups').forEach((l) => { if (Array.isArray(l.on) && l.on.includes(id)) { l.on = l.on.filter((p) => p !== id); touch(l); } });
    }
    if (kind === 'procedures') items(d, 'tasks').forEach((t) => { if (t.proc === id) { t.proc = ''; touch(t); } });
  });
  return true;
}
