// Today's sidework for Now, as one checklist. Read only: nothing here writes, and nothing here escapes
// anything, so the screen (views/now.js) puts every name through esc(). The rules are D4 to D6 of the
// daily-mode plan:
//
// Groups follow the book's time blocks (Book → Day), in time order.
//   - A procedure with tasks today takes the block that starts with it or, failing that, the first block
//     that starts while it runs. The group has the procedure's name and times, its tasks for today in the
//     plan's order, then that block's items from the phone's role list.
//   - A block no procedure takes is a group of its own when the role list has items in it.
//   - Then the procedures with no set time, then the tasks with no procedure (Any time today), then the
//     when-needed tasks (As needed).
// Today's tasks: every-shift and once-a-day ones, and weekly and some-days ones on their days
//   (tasksForDay, on the phone's own calendar). Drafts show: a draft only stays off staff printouts.
// The role list: this phone's role, picked in More → This phone (S.settings.role). Its lists, leaving out
//   standards lists and drafts (the lists the procedures replaced are drafts). A by-block list's items sit in
//   their own blocks; any other list sits in the first of its blocks. No role, or one the book doesn't have:
//   sidework only.
// Ticks are the ids the phone already ticks: 'sw:' + the task's id for sidework, the item's own id for a
//   list. Ticks and the Crew board count only on the day they were made.
// Who: a first name from today's Crew board, for the position the coverage rule gives the task (backups,
//   whoever runs or checks it, someone in late); otherwise the owner position's name; otherwise nothing.
//   No labels: no Late, Soon, Needs someone, No owner or to confirm.
// State: one group at a time is 'now': the procedure running (the one that started last, if two run) or,
//   while no procedure runs, the role-list block running. Any other group running at the same time (a block
//   that a procedure runs over, as Closing starts inside Dinner) is 'running': its items are current, so it's
//   open, but it isn't marked Now. 'past' once a group has ended. Before it starts: 'next' for the first
//   procedure coming up while no procedure runs (even while a role-list block does), and for a group with a
//   job due as it starts (or before), from 30 minutes before that job is due, so the job shows in time;
//   otherwise 'later'. Groups with no time are 'later'.
// Open: 'now', 'running' and 'next' groups; a 'past' group while it holds an unticked item; never a 'later' one.
// Pos (since 1.21): each item says which position owns it, so a floor pack phone's Now (floorpack.js) can show a
//   position its own tasks first, under these same rules, by asking for only those (opts below).

import { S, B, W, blocks, card, tasksOf as listItems } from './state.js';
import { keyOf } from './util.js';
import { hm, positions, procedures, tasksForDay, fromBoard, coverage } from './sidework.js';

const HEADS_UP = 30; // minutes before a job due as its procedure starts
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (v == null || typeof v === 'object' ? '' : String(v));
const arr = (v) => (Array.isArray(v) ? v.filter(isObj) : []);

/* The book's lists for a role that can show on Now: not a standards list, not a draft. A role the book
   doesn't have (or none) has none. */
export function roleLists(role = S.settings.role) {
  if (typeof role !== 'string' || !role || !arr(B().roles).some((r) => r.id === role)) return [];
  return arr(B().lists).filter((l) => l.role === role && !l.standards && !l.draft);
}
/* The roles More → This phone offers: each with a list that can show on Now. */
export const nowRoles = () => arr(B().roles).filter((r) => roleLists(r.id).some((l) => listItems(l.id).length));

/* Who does each of today's tasks, by name: the board's first name for the covering position, else the owner
   position's name, else ''. */
function namer(wd, people, plan) {
  const pos = new Map(positions(plan).map((p) => [p.id, p]));
  const posName = (id) => (typeof id === 'string' && pos.has(id) ? str(pos.get(id).name) : '');
  const board = fromBoard(people, plan), by = new Map(), first = new Map();
  if (board.on.length) {
    const cov = coverage(wd, board.on, { times: board.times, doc: plan });
    for (const id of Object.keys(cov.by)) cov.by[id].forEach((x) => by.set(x.task.id, id));
  }
  // The first person in each position, as fromBoard counts them.
  people.forEach((p) => { if (isObj(p) && typeof p.pos === 'string' && pos.has(p.pos) && !first.has(p.pos)) first.set(p.pos, str(p.name).trim().split(/\s+/)[0] || ''); });
  return (task) => {
    const c = by.get(task.id);
    if (c) return first.get(c) || posName(c);
    return posName(task.pos);
  };
}

/* Today's groups, in time order, for the moment `now` (a Date; now without one). `doc`: a sidework plan other
   than this phone's. Each group: { id, kind: 'proc' | 'list' | 'needed', name, start, end (minutes after
   midnight, or null), state: 'past' | 'now' | 'running' | 'next' | 'later', open, items, done, total }. Each item:
   { id, tick, name, how, always, who, pos, done }; how is { act, id } for the How button (the task's How sheet,
   or a list item's card), or null; pos is the id of the position that owns the task ('' for none, or for a list
   item).
   `opts` (all optional): tasks, a function given each of today's tasks that says which to keep (the rest are
   left out before anything is worked out, so the groups, their states and counts are those of the tasks kept);
   lists: false leaves out the role list; board: false leaves out today's Crew board, so `who` is never a name,
   only the owner position's. */
export function today(now, doc, opts) {
  const d = now && typeof now.getTime === 'function' && !isNaN(now.getTime()) ? now : new Date();
  const plan = doc || W();
  const o = opts && typeof opts === 'object' ? opts : {};
  const key = keyOf(d), t = d.getHours() * 60 + d.getMinutes(), wd = d.getDay();
  const ticks = new Set(S.day && S.day.date === key && Array.isArray(S.day.ticks) ? S.day.ticks : []);
  const people = o.board !== false && S.floor && S.floor.date === key && Array.isArray(S.floor.people) ? S.floor.people : [];
  const who = namer(wd, people, plan);
  const owners = new Set(positions(plan).map((p) => p.id));

  // Today's sidework, by procedure.
  const procs = procedures(plan), known = new Set(procs.map((p) => p.id));
  const day = tasksForDay(wd, plan), keep = typeof o.tasks === 'function' ? o.tasks : () => true;
  const tasks = day.tasks.filter((x) => keep(x)), needed = day.needed.filter((x) => keep(x));
  const byProc = new Map(), loose = [];
  tasks.forEach((x) => { if (known.has(x.proc)) { if (!byProc.has(x.proc)) byProc.set(x.proc, []); byProc.get(x.proc).push(x); } else loose.push(x); });
  const swItem = (x) => ({ id: x.id, tick: 'sw:' + x.id, name: str(x.name), how: str(x.how).trim() || str(x.note).trim() ? { act: 'sw-how', id: x.id } : null, always: x.prio === 'always', who: who(x), pos: typeof x.pos === 'string' && owners.has(x.pos) ? x.pos : '', done: ticks.has('sw:' + x.id) });
  const listItem = (x) => ({ id: x.id, tick: x.id, name: str(x.text), how: typeof x.card === 'string' && card(x.card) ? { act: 'open-card', id: x.card } : null, always: false, who: '', pos: '', done: ticks.has(x.id) });

  // The role list's items, by block.
  const bl = blocks(), inBlock = new Map();
  const put = (bid, x) => { if (!bl.some((b) => b.id === bid)) return; if (!inBlock.has(bid)) inBlock.set(bid, []); inBlock.get(bid).push(x); };
  (o.lists === false ? [] : roleLists()).forEach((l) => {
    const xs = listItems(l.id).filter((x) => isObj(x) && typeof x.id === 'string');
    if (l.byBlock) xs.forEach((x) => put(x.block, x));
    else { const b = bl.find((y) => Array.isArray(l.blocks) && l.blocks.includes(y.id)); if (b) xs.forEach((x) => put(b.id, x)); }
  });

  // Procedures with times, each taking one block: the one starting with it, else the first starting while it runs.
  const span = (p) => { const s = hm(p.start), e = hm(p.end); return s != null && e != null && e > s ? { s, e } : null; };
  const timed = procs.filter((p) => byProc.has(p.id) && span(p)), takes = new Map(), taken = new Set();
  const take = (p, ok) => { if (takes.has(p.id)) return; const { s, e } = span(p), b = bl.find((y) => !taken.has(y.id) && ok(y.s, s, e)); if (b) { takes.set(p.id, b.id); taken.add(b.id); } };
  timed.forEach((p) => take(p, (bs, s) => bs === s));
  timed.forEach((p) => take(p, (bs, s, e) => bs >= s && bs < e));
  const due = new Map(); // a group's earliest job due as it starts (or before): its heads-up
  const groups = timed.map((p) => {
    const { s, e } = span(p), xs = byProc.get(p.id), b = takes.get(p.id);
    const early = xs.map((x) => (hm(x.due) != null ? hm(x.due) : e)).filter((m) => m <= s);
    const g = { id: 'proc:' + p.id, kind: 'proc', name: str(p.name), start: s, end: e, items: xs.map(swItem).concat(b ? (inBlock.get(b) || []).map(listItem) : []) };
    if (early.length) due.set(g, Math.min(...early));
    return g;
  });
  bl.forEach((b) => { if (!taken.has(b.id) && inBlock.has(b.id)) groups.push({ id: 'block:' + b.id, kind: 'list', name: str(b.name), start: b.s, end: b.e, items: inBlock.get(b.id).map(listItem) }); });
  groups.sort((a, c) => a.start - c.start || a.end - c.end);

  // When each timed group stands. One group is now: a procedure running (the latest to start) wins over a
  // role-list block running alongside it. Between procedures, the next procedure is next.
  const on = (g) => g.start <= t && t < g.end;
  const runs = groups.filter(on), procsOn = runs.filter((g) => g.kind === 'proc');
  const lead = (procsOn.length ? procsOn : runs).reduce((a, g) => (!a || g.start > a.start ? g : a), null);
  const first = procsOn.length ? Infinity : groups.filter((g) => g.kind === 'proc' && t < g.start).reduce((m, g) => Math.min(m, g.start), Infinity);
  groups.forEach((g) => {
    g.state = g === lead ? 'now' : on(g) ? 'running' : g.end <= t ? 'past'
      : g.start === first || (due.has(g) && t >= due.get(g) - HEADS_UP) ? 'next' : 'later';
  });

  // The rest have no time.
  procs.forEach((p) => { if (byProc.has(p.id) && !span(p)) groups.push({ id: 'proc:' + p.id, kind: 'proc', name: str(p.name), start: null, end: null, state: 'later', items: byProc.get(p.id).map(swItem) }); });
  if (loose.length) groups.push({ id: 'proc:', kind: 'proc', name: 'Any time today', start: null, end: null, state: 'later', items: loose.map(swItem) });
  if (needed.length) groups.push({ id: 'needed', kind: 'needed', name: 'As needed', start: null, end: null, state: 'later', items: needed.map(swItem) });

  return groups.map((g) => {
    const done = g.items.filter((i) => i.done).length, total = g.items.length;
    const open = g.state === 'now' || g.state === 'running' || g.state === 'next' || (g.state === 'past' && done < total);
    return { id: g.id, kind: g.kind, name: g.name, start: g.start, end: g.end, state: g.state, open, items: g.items, done, total };
  });
}
