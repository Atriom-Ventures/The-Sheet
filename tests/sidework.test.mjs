// Sidework (js/sidework.js): the sidework planner's coverage rule (who takes a task when its owner is out),
// the day's tasks, what's running, Late/Now/Soon, blanks for Follow-ups, and reading a plan from a file
// (the planner's backup or a sidework.json) through Import a file. All made up: the sample plan in
// tests/fixtures/sidework.json. run-all runs this in three time zones, like sync: a weekly task's day is
// the phone's own weekday.
import path from 'node:path';
import { makePhone, checker } from './lib/phone.mjs';
import { fullPhone, fixture } from './lib/fixtures.mjs';

const T = checker();
const check = T.check;

/* ---------- browser stubs ---------- */
const el = () => ({ classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, style: {}, setAttribute() {}, removeAttribute() {}, remove() {}, querySelector: () => null, closest: () => null, appendChild() {}, innerHTML: '', textContent: '', value: '' });
const toastEl = el();
globalThis.window = globalThis;
globalThis.document = { querySelector: (s) => (s === '#toast' ? toastEl : null), querySelectorAll: () => [], getElementById: () => null, createElement: el, body: el(), activeElement: null, contains: () => false, addEventListener() {} };
globalThis.addEventListener = () => {};
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', platform: 'Linux', maxTouchPoints: 0, onLine: false, storage: null } });
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
globalThis.location = { hash: '' };
globalThis.fetch = async () => { throw new TypeError('offline'); };
let answer = true;
globalThis.confirm = () => answer;

const dir = makePhone('Sw');
globalThis.__mem_Sw = fullPhone({ clash: false });
const st = await import(path.join(dir, 'js/state.js'));
const sw = await import(path.join(dir, 'js/sidework.js'));
const more = await import(path.join(dir, 'js/views/more.js'));
const lead = await import(path.join(dir, 'js/views/lead.js'));
const mode = await import(path.join(dir, 'js/mode.js'));
await st.load();

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const idl = (list) => (list || []).map((x) => (x.task || x).id);
const ids = (list) => idl(list).join(',');
/* Who took a task, and how: "position/how", "/waits" for one that waits, "absent" if it isn't planned that day. */
function who(c, id) {
  const all = [].concat(c.gaps, c.wait, ...Object.values(c.by));
  const x = all.find((e) => e.task.id === id);
  return x ? x.who + '/' + x.how : 'absent';
}
const task = (id) => st.W().tasks.find((t) => t.id === id);
const localKey = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const USUAL = sw.lineupOn('l-usual'), SHORT = sw.lineupOn('l-short');
const MON = 1, TUE = 2, THU = 4;

console.log('\n1. A usual weekday (' + process.env.TZ + ')');
let c = sw.coverage(MON, USUAL);
check(USUAL.length === 6 && SHORT.length === 5, 'the sample lineups: six positions on usually, five on a short morning');
check(same(c.counts, { gaps: 0, late: 0, moved: 0, wait: 0 }), 'a usual Monday: every must-do has someone; nothing moved, late or waiting');
check(who(c, 't-brew') === 'p-open-a/owner' && who(c, 't-ice') === 'p-open-b/owner' && who(c, 't-temps') === 'p-open-a/owner' && who(c, 't-reset') === 'p-server-am/owner' && who(c, 't-handoff') === 'p-lead-am/owner' && who(c, 't-lights') === 'p-server-pm/owner', '…each task with its owner');
check(who(c, 't-chairs') === 'p-server-pm/owner' && who(c, 't-shelves') === 'absent', '…Monday’s weekly job is on; the Tuesday and Thursday one isn’t');
check(ids(c.untimed) === 't-float' && ids(c.needed) === 't-spill', 'a task with no time is listed apart, and so is a when-needed one');
check(c.on.join(',') === 'p-open-a,p-open-b,p-server-am,p-lead-am,p-lead-pm,p-server-pm' && c.off.length === 0, 'positions on, by start time');
check(ids(c.by['p-open-a']) === 't-brew,t-temps', 'a position’s list runs in procedure order, then by done-by time');

console.log('\n2. A position out: backups, and what can wait');
c = sw.coverage(MON, SHORT);
check(who(c, 't-ice') === 'p-open-a/backup' && c.counts.moved === 1, 'second opener out: the ice goes to the first backup that’s on');
check(who(c, 't-tables') === '/waits' && who(c, 't-menus') === '/skipped' && c.counts.wait === 2, '…a Should waits for the next shift; an If time is skipped');
check(c.counts.gaps === 0 && c.counts.late === 0, '…and nothing needs someone');

console.log('\n3. Whoever runs or checks the procedure');
c = sw.coverage(MON, ['p-server-am', 'p-lead-am', 'p-lead-pm', 'p-server-pm']);
check(who(c, 't-brew') === 'p-server-am/late', 'both openers out: a backup who arrives after the done-by time takes it, late');
check(who(c, 't-ice') === 'p-lead-am/late' && who(c, 't-temps') === 'p-lead-am/late', '…with no backup on, an Always or a Must goes to whoever checks the procedure, late');
check(c.counts.late === 3 && c.counts.gaps === 0 && c.counts.wait === 2, '…three late, none with nobody, two that wait');
c = sw.coverage(MON, ['p-open-a', 'p-lead-am', 'p-lead-pm', 'p-server-pm']);
check(who(c, 't-reset') === 'p-open-a/runs', 'morning server out: their Must goes to whoever runs the procedure');
c = sw.coverage(MON, ['p-lead-am', 'p-lead-pm', 'p-server-pm']);
check(who(c, 't-reset') === 'p-lead-am/checks', '…with that person out too, to whoever checks it');

console.log('\n4. In and out times');
c = sw.coverage(MON, USUAL, { times: { 'p-lead-am': { end: '12:30' } } });
check(who(c, 't-handoff') === 'p-lead-pm/backup', 'someone leaving before a procedure starts can’t take its task: it goes to the backup');
c = sw.coverage(MON, USUAL, { times: { 'p-lead-am': { end: '13:00' } } });
check(who(c, 't-handoff') === 'p-lead-am/owner', '…leaving just as it starts still counts (it’s done on the way out)');
c = sw.coverage(MON, ['p-lead-pm'], { times: { 'p-lead-pm': { start: '14:15' } } });
check(who(c, 't-handoff') === 'p-lead-pm/late', 'arriving right at the done-by time is late');
c = sw.coverage(MON, USUAL.filter((p) => p !== 'p-lead-pm'), { times: { 'p-lead-am': { end: '12:30' } } });
check(who(c, 't-handoff') === '/nobody', '…and someone who left before it started isn’t put down as late: it needs someone');
c = sw.coverage(MON, USUAL, { times: { 'p-lead-am': { end: 'soon' }, 'p-lead-pm': null } });
check(who(c, 't-handoff') === 'p-lead-am/owner', 'a time that isn’t HH:MM is ignored: the position’s own times count');
const board = sw.fromBoard([{ id: 'f1', name: 'Sam', pos: 'p-open-a', in: '06:15', out: '14:00' }, { id: 'f2', name: 'Riley', pos: 'p-open-a', in: '05:00' }, { id: 'f3', name: 'Jo', pos: 'p-gone' }, { id: 'f4', name: 'Ash' }, null]);
check(board.on.join(',') === 'p-open-a' && board.times['p-open-a'].start === '06:15' && board.times['p-open-a'].end === '14:00', 'the Floor board: a person with a position puts it on, with their own times; the first person in a position counts; an unknown or missing position doesn’t');
c = sw.coverage(MON, board.on, { times: board.times });
check(who(c, 't-brew') === 'p-open-a/owner' && who(c, 't-ice') === 'p-open-a/backup', '…and coverage uses them');

console.log('\n5. The day’s tasks, and the phone’s own weekday');
check(ids(sw.tasksForDay(MON).tasks) === 't-brew,t-ice,t-temps,t-tables,t-menus,t-reset,t-chairs,t-handoff,t-lights,t-float', 'Monday’s tasks, in procedure order (a task with no procedure last)');
check(idl(sw.tasksForDay(TUE).tasks).includes('t-shelves') && !idl(sw.tasksForDay(TUE).tasks).includes('t-chairs') && idl(sw.tasksForDay(THU).tasks).includes('t-shelves'), 'a some-days task shows on its days only (Tuesday and Thursday)');
check(ids(sw.tasksForDay(MON).needed) === 't-spill' && !idl(sw.tasksForDay(MON).tasks).includes('t-spill'), 'when-needed tasks are listed apart');
check(sw.weekday('2026-12-21') === MON && sw.weekday('2026-12-27') === 0 && ids(sw.tasksForDay('2026-12-21').tasks) === ids(sw.tasksForDay(MON).tasks), 'a date’s weekday is the phone’s own: Mon 12/21, Sun 12/27');
check(sw.coverage(undefined, USUAL).day === new Date().getDay() && sw.weekday() === new Date().getDay() && sw.weekday('not a date') === new Date().getDay(), 'with no day (or a bad one), today’s weekday on the phone’s clock');

console.log('\n6. A must-do nobody can take');
c = sw.coverage(MON, ['p-open-b', 'p-lead-pm', 'p-server-pm']);
const gap = c.gaps.find((e) => e.task.id === 't-temps');
check(!!gap && gap.how === 'nobody' && gap.onThen.join(',') === 'p-open-b', 'an Always nobody can take needs someone, and says who is on then');
check(ids(c.gaps) === 't-temps,t-reset' && c.counts.gaps === 2, '…listed in procedure order with the other one');
c = sw.coverage(MON, []);
check(c.counts.gaps === 7 && c.gaps.every((e) => e.onThen.length === 0) && c.counts.wait === 2, 'nobody on: all seven of Monday’s Always and Must tasks need someone, and nobody is on then');
c = sw.coverage(MON, ['p-gone', 'p-open-a', 'p-open-a']);
check(c.on.join(',') === 'p-open-a', 'a position that isn’t in the plan, or one named twice, counts once or not at all');
check(sw.lineupOn('l-x', { positions: [{ id: 'p1', name: 'A' }], lineups: [{ id: 'l-x', name: 'X', on: ['p1', 'p-gone', 'p1'] }] }).join(',') === 'p1' && sw.lineupOn('l-none').length === 0, '…the same for a saved lineup, and a lineup that isn’t there has nobody on');
// A weekly or some-days task with no day picked (a hand edit can leave one; the editors won't) applies on
// no day at all. It's listed apart every day, like a task with no time, instead of dropping out of sight.
const noDay = fixture('sidework.json');
noDay.tasks.push({ id: 't-noday', name: 'Deep clean, no day picked', proc: 'pr-close', freq: 'weekly', prio: 'always', pos: 'p-server-pm' }, { id: 't-noday2', name: 'Some days, none usable', proc: 'pr-close', freq: 'days', days: [9], prio: 'must', pos: 'p-server-pm' });
check([0, 1, 2, 3, 4, 5, 6].every((d) => { const u = idl(sw.coverage(d, USUAL, { doc: noDay }).untimed); return u.includes('t-noday') && u.includes('t-noday2'); }), 'a weekly or some-days task with no day picked is listed with the tasks that have no time, every day (since 1.14.1)');

console.log('\n7. What’s running, and Late, Now, Soon');
check(ids(sw.procedureAt(6 * 60 + 15)) === 'pr-open' && sw.procedureAt(12 * 60).length === 0 && ids(sw.procedureAt(13 * 60 + 30)) === 'pr-handoff' && sw.procedureAt(7 * 60).length === 0, 'opening at 6:15, nothing at noon or at 7:00 sharp, the handoff at 1:30');
const ds = (id, h, m) => sw.dueState(task(id), h * 60 + m);
check(ds('t-tables', 5, 50) === '' && ds('t-tables', 6, 10) === 'due' && ds('t-tables', 6, 24) === 'due' && ds('t-tables', 6, 25) === 'soon' && ds('t-tables', 6, 30) === 'soon' && ds('t-tables', 6, 55) === 'soon' && ds('t-tables', 6, 56) === 'late', 'like My jobs: nothing before its procedure, Now while it runs, Soon in the last half hour, Late after');
check(ds('t-spill', 12, 0) === '' && ds('t-menus', 7, 1) === 'late' && sw.dueState(null, 600) === '', 'no time: nothing; no done-by time: the procedure’s end counts');

console.log('\n8. Blanks for Follow-ups (in setup mode only since 1.23: the plan is parked)');
const bl = sw.blanks(), tb = bl.find((b) => b.id === 't-temps');
check(bl.length === 1 && !!tb && tb.kind === 'side' && tb.what === 'task' && tb.blanks.join('|') === 'where?' && tb.title === 'Opening: Fridge temps logged ___' && tb.draft === true, 'a blank in a task is listed under its procedure, marked draft while the procedure is');
check(!/Fridge temps|data-act="sw-blank"|>Sidework/.test(lead.render({ sub: 'asks' })), 'in daily mode, Lead → Follow-ups doesn’t ask about it');
mode.setSetup(true); const asks = lead.render({ sub: 'asks' }); mode.setSetup(false);
check(asks.includes('Opening: Fridge temps logged ___') && asks.includes('<mark class="blank">where?</mark>') && asks.includes('>Sidework · Draft<'), 'in setup mode it’s there, under Blanks');
check(/<button class="card-row" data-act="sw-blank" data-what="task" data-id="t-temps"><span class="cat">Sidework/.test(asks), '…as a button that opens the task’s editor (since 1.14)');

console.log('\n9. Reading a plan from a file');
const PLAN = fixture('sidework.json');
// The planner's backup: no updated, by or draft; a number written as text; a field the plan doesn't use.
const planner = { app: 'sidework-planner', saved: '2026-12-17' };
for (const k of sw.KINDS) planner[k] = PLAN[k].map((x) => { const o = Object.assign({}, x); delete o.updated; delete o.by; delete o.draft; return o; });
planner.tasks[1].mins = '5'; planner.tasks[0].colour = 'red';
let r = sw.readPlan(planner, { who: 'AA', today: '2026-12-17' });
check(r.ok && same(r.counts, { positions: 6, procedures: 4, tasks: 12, lineups: 2 }), 'the planner’s backup reads: 6 positions, 4 procedures, 12 tasks, 2 lineups' + (r.ok ? '' : ': ' + r.error));
check(r.ok && r.doc.procedures.every((p) => p.draft === true), '…every procedure comes in as a draft');
check(r.ok && r.doc.tasks.every((t) => t.updated === '2026-12-17' && t.by === 'AA') && r.doc.updated === '2026-12-17', '…stamped with the day and the initials of whoever loads it');
check(r.ok && r.doc.tasks.find((t) => t.id === 't-ice').mins === 5 && !('colour' in r.doc.tasks[0]) && !('app' in r.doc), '…a number written as text becomes a number; anything the plan doesn’t use is left out');
r = sw.readPlan(PLAN);
check(r.ok && !r.doc.procedures.find((p) => p.id === 'pr-close').draft && r.doc.procedures.find((p) => p.id === 'pr-open').draft === true && r.doc.tasks.find((t) => t.id === 't-lights').by === 'BB', 'a sidework.json reads as it is: an approved procedure stays approved, and who changed what is kept');
const badCase = (label, change, re) => {
  const j = JSON.parse(JSON.stringify(planner)); change(j);
  const res = sw.readPlan(j);
  check(!res.ok && re.test(res.error), label + ': ' + (res.ok ? 'read anyway' : res.error));
};
badCase('no tasks list', (j) => { delete j.tasks; }, /no tasks list/);
badCase('an id with a space', (j) => { j.tasks[0].id = 'has space'; }, /Task 1 \(Brew station on\) has no usable id/);
badCase('a reserved id', (j) => { j.positions[0].id = '__proto__'; }, /no usable id/);
badCase('one id on two items', (j) => { j.tasks[0].id = 'p-open-a'; }, /same id as another item: p-open-a/);
badCase('a task with no name', (j) => { j.tasks[1].name = '  '; }, /Task 2 has no name/);
badCase('a time that isn’t one', (j) => { j.positions[0].start = '25:00'; }, /time that isn’t HH:MM \(start: 25:00\)/);
badCase('a time that’s a number', (j) => { j.tasks[0].due = 390; }, /isn’t HH:MM/);
badCase('a priority the plan doesn’t use', (j) => { j.tasks[0].prio = 'urgent'; }, /priority the plan doesn’t use: urgent/);
badCase('a how-often it doesn’t use', (j) => { j.tasks[0].freq = 'hourly'; }, /how-often/);
badCase('a day after Saturday', (j) => { j.tasks[6].days = [7]; }, /days that aren’t 0/);
badCase('backups that aren’t a list', (j) => { j.tasks[0].backups = 'p-open-b'; }, /isn’t a list of positions/);
badCase('a yes or no that isn’t', (j) => { j.tasks[0].ok = 'yes'; }, /isn’t yes or no/);
badCase('a negative number', (j) => { j.tasks[0].mins = -5; }, /isn’t a number/);
badCase('a position that isn’t in the file', (j) => { j.tasks[0].pos = 'p-nobody'; j.tasks[1].backups = ['p-nobody']; }, /owned by a position that isn’t in the file \(and 1 more like it\)/);
badCase('a procedure that isn’t in the file', (j) => { j.tasks[0].proc = 'pr-nobody'; }, /in a procedure that isn’t in the file/);
badCase('a lineup with a position that isn’t', (j) => { j.lineups[0].on.push('p-nobody'); }, /Lineup 1 \(Usual weekday\) has a position/);
check(!sw.readPlan(null).ok && !sw.readPlan([]).ok && !sw.readPlan('text').ok, 'nothing, a list or text: not a plan');
const marked = JSON.parse(JSON.stringify(planner)); marked.tasks[0].name = '<img src=x onerror=alert(1)> Brew';
r = sw.readPlan(marked);
check(r.ok && r.doc.tasks[0].name === '<img src=x onerror=alert(1)> Brew', 'markup in a name comes back as it is: escaping is the screen’s job');

console.log('\n10. Loading, and deleting with a marker');
sw.replacePlan(sw.readPlan(planner, { who: 'AA', today: '2026-01-01' }).doc);
check(st.W().tasks.length === 12 && st.W().procedures.every((p) => p.draft === true) && st.S.side.local.updated === localKey(), 'loading puts the plan on the phone, dated today');
check(sw.removeItem('positions', 'p-open-b') === true, 'deleting a position…');
let W = st.W();
check(!W.positions.some((p) => p.id === 'p-open-b') && !!(W.gone || {})['p-open-b'], '…takes it out and leaves a deletion marker');
check(W.tasks.find((t) => t.id === 't-ice').pos === '' && !W.tasks.find((t) => t.id === 't-brew').backups.includes('p-open-b') && !W.lineups.find((l) => l.id === 'l-usual').on.includes('p-open-b'), '…and takes it off the tasks it owned or backed up, and off the lineups');
check(W.tasks.find((t) => t.id === 't-ice').updated === localKey() && W.tasks.find((t) => t.id === 't-ice').by === st.whoAmI() && W.tasks.find((t) => t.id === 't-temps').updated === '2026-01-01', '…marking the tasks it changed, and only those');
const before = JSON.stringify(st.S.side.local);
check(sw.removeItem('tasks', 'no-such') === false && sw.removeItem('nothing', 't-ice') === false && JSON.stringify(st.S.side.local) === before, 'deleting something that isn’t there changes nothing');
check(sw.removeItem('procedures', 'pr-switch') && st.W().tasks.find((t) => t.id === 't-reset').proc === '', 'deleting a procedure leaves its tasks with none');
st.edit('side', (d) => { d.tasks.push({ id: 't-extra', name: 'Extra job', prio: 'should' }); });
sw.removeItem('tasks', 't-extra');
sw.replacePlan(sw.readPlan(planner).doc);
const marks = st.S.side.local.gone || {};
check(st.W().positions.some((p) => p.id === 'p-open-b') && !marks['p-open-b'] && !marks['pr-switch'] && !!marks['t-extra'], 'loading a plan again lifts the markers for what it brings back, and keeps the rest');
// What a loaded file leaves out is deleted on purpose, so it gets a marker too: an old copy of the plan
// (a backup from before the Training repo was connected, say) can't bring it back.
const lessDoc = sw.readPlan(planner).doc; lessDoc.tasks = lessDoc.tasks.filter((t) => t.id !== 't-menus');
sw.replacePlan(lessDoc);
const marks2 = st.S.side.local.gone || {};
check(!st.W().tasks.some((t) => t.id === 't-menus') && !!marks2['t-menus'] && !!marks2['t-extra'] && !marks2['t-brew'], 'a task the loaded file leaves out is deleted with a marker, as a delete does; nothing else is marked (since 1.14.1)');
sw.replacePlan(sw.readPlan(planner).doc);
check(st.W().tasks.some((t) => t.id === 't-menus') && !(st.S.side.local.gone || {})['t-menus'], '…and a file that has it again brings it back');

console.log('\n11. Import a file');
st.S.side.local = null; st.S.side.base = null;
answer = true;
await more.importText(JSON.stringify(planner));
check(st.W().tasks.length === 12 && st.W().procedures.every((p) => p.draft === true) && /Sidework plan loaded: 12 tasks\. It’s in Book → Sidework while setup mode is on\./.test(toastEl.textContent), 'Import a file takes the planner’s backup, and says where the plan is');
const kept = JSON.stringify(st.S.side.local);
const broken = JSON.parse(JSON.stringify(planner)); broken.tasks[0].pos = 'p-nobody';
await more.importText(JSON.stringify(broken));
check(JSON.stringify(st.S.side.local) === kept && /^Not loaded\. Task 1 \(Brew station on\) is owned by a position/.test(toastEl.textContent), '…a file that doesn’t add up changes nothing, and says what’s wrong');
const fewer = JSON.parse(JSON.stringify(planner)); fewer.tasks.pop();
answer = false;
await more.importText(JSON.stringify(fewer));
check(JSON.stringify(st.S.side.local) === kept, '…saying no to the question changes nothing');
answer = true;
st.S.settings.perm = Object.assign({}, st.S.settings.perm, { train: { push: false } });
await more.importText(JSON.stringify(fewer));
check(JSON.stringify(st.S.side.local) === kept && /can only view the training repo/.test(toastEl.textContent), '…nor does it on a phone whose key can only view the training repo');
st.S.settings.perm.train = { push: true };
await more.importText(JSON.stringify(PLAN));
check(st.W().tasks.length === 12 && !st.W().procedures.find((p) => p.id === 'pr-close').draft, 'a sidework.json loads too, as it is');
const json = JSON.parse(more.backupJSON());
check(json.data.side && json.data.side.local && json.data.side.local.tasks.length === 12, 'a backup file carries the sidework');

T.done();
