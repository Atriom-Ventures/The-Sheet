// The sidework plan's screens (js/views/side.js), in setup mode only since 1.23, on the made-up plan in
// tests/fixtures/sidework.json: the plan parked (no daily screen draws any of it, its actions do nothing in daily
// mode, and Crew has no positions), Book → Sidework (the note that says it's parked, the filters, Plan a day; edits
// written field by field, so a sync that lands while a sheet is open isn't undone; delete with undo; reorder;
// duplicate), the How sheet, a view-only key (no edit buttons anywhere), and printing (one card per procedure, drafts
// left out unless asked, the rev stamp, the printed log flagging a changed card). The clock is fixed at a Monday, on
// the phone's own calendar.
import path from 'node:path';
import { makePhone, outDir, checker } from './lib/phone.mjs';
import { fullPhone } from './lib/fixtures.mjs';

const T = checker();
const check = T.check;

/* A fixed clock: Monday 19 January 2026, 6:35 in the morning, local time. */
const RealDate = Date;
let NOW = new RealDate(2026, 0, 19, 6, 35).getTime();
const at = (h, m) => { NOW = new RealDate(2026, 0, 19, h, m).getTime(); };
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };

const els = {}, handlers = {};
const mk = (id) => (els[id] = els[id] || { id, innerHTML: '', textContent: '', value: '', checked: false, dataset: {}, style: { setProperty() {} }, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, focus() {}, remove() {}, appendChild() {}, querySelector: () => null, querySelectorAll: () => [], closest: () => null, addEventListener() {} });
globalThis.window = globalThis;
globalThis.document = { querySelector: (s) => (s.startsWith('#') && !s.includes(' ') ? mk(s.slice(1)) : null), querySelectorAll: () => [], getElementById: (id) => mk(id), createElement: () => mk('x' + Math.random()), body: mk('body'), head: mk('head'), documentElement: mk('html'), activeElement: null, contains: () => false, visibilityState: 'visible', addEventListener: (t, f) => { (handlers['doc:' + t] = handlers['doc:' + t] || []).push(f); } };
globalThis.addEventListener = (t, f) => { (handlers['win:' + t] = handlers['win:' + t] || []).push(f); };
globalThis.removeEventListener = () => {};
globalThis.scrollTo = () => {}; globalThis.print = () => {}; globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
let hash = '';
globalThis.location = { get hash() { return hash; }, set hash(h) { hash = h.startsWith('#') ? h : '#' + h; (handlers['win:hashchange'] || []).forEach((f) => f()); }, replace(h) { hash = h; }, reload() {} };
globalThis.history = { state: null, replaceState: (a, b, h) => { hash = h; }, pushState() {}, back() {} };
let copied = '';
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', platform: 'Linux', maxTouchPoints: 0, onLine: false, storage: null, clipboard: { writeText: async (t) => { copied = t; } } } });
globalThis.fetch = async () => { throw new TypeError('offline'); };

const seed = fullPhone({ clash: false });
delete seed.day.pos; seed.day.ticks = ['t-brew'];
seed.floor.people.forEach((p) => { delete p.pos; });
globalThis.__mem_Scr = seed;
const dir = makePhone('Scr', outDir());
const errors = [];
console.error = (...a) => { errors.push(a.map(String).join(' ')); };
await import(path.join(dir, 'js/main.js'));
await new Promise((r) => setTimeout(r, 200));
const { app } = await import(path.join(dir, 'js/app.js'));
const { S, W, L } = await import(path.join(dir, 'js/state.js'));
const { isStale } = await import(path.join(dir, 'js/print.js'));
const { closeSheet } = await import(path.join(dir, 'js/ui.js'));
const { setSetup } = await import(path.join(dir, 'js/mode.js'));

const fake = (data, extra) => Object.assign({ dataset: data || {}, disabled: false, innerHTML: '', textContent: '', value: '', type: 'text', checked: false, id: '', classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, focus() {} }, extra || {});
const act = (a, data) => app.acts[a](fake(data));
const input = (data, extra) => { const el = fake(data, extra); for (const fn of app.inputs) if (fn(el)) return; };
const go = async (h) => { location.hash = h; await new Promise((r) => setTimeout(r, 5)); app.renderView(); return mk('view').innerHTML; };
const view = () => { app.renderView(); return mk('view').innerHTML; };
const sheetHTML = () => mk('sheet-root').innerHTML;
const toastText = () => mk('toast').textContent;
const task = (id) => (W().tasks || []).find((t) => t.id === id);
const order = (html, ...names) => names.map((n) => html.indexOf(n)).every((x, i, a) => x >= 0 && (i === 0 || x > a[i - 1]));
const twice = (a) => { const el = fake({}); app.acts[a](el); app.acts[a](el); };

console.log('\n1. Parked: nothing of the plan in daily mode');
let v, s;
const elsewhere = JSON.stringify([S.book.local, S.state.local, S.packet.local]); // a word they share with the plan proves nothing
const planWords = ['procedures', 'tasks', 'positions'].flatMap((k) => W()[k].map((x) => x.name.replace(/ ?\[.*/, ''))).filter((w) => !elsewhere.includes(w));
S.floor.people[0].pos = 'p-open-a'; S.floor.people[1].pos = 'p-server-am'; // as a phone on 1.22 left them this morning
const daily = [];
for (const h of ['#now', '#quick', '#book', '#book/day', '#book/day/jobs', '#book/day/checklists', '#book/sidework', '#book/sidework/setup', '#book/sidework/plan', '#book/howto', '#lead', '#lead/crew', '#lead/msgs', '#more']) {
  v = await go(h); const t = v.replace(/<[^>]+>/g, ' '), hit = planWords.filter((w) => t.includes(w)).concat(/data-act="sw-|data-kind="sw/.test(v) ? ['a sidework button'] : []);
  if (hit.length) daily.push(h + ': ' + hit.slice(0, 3).join(', '));
}
check(planWords.length > 15 && !daily.length, 'none of its words or buttons on Now, the quick view, Book, Lead or More' + (daily.length ? ': ' + daily.join(' | ') : ''));
v = await go('#book/sidework');
check(app.route.sub === 'day' && app.route.id === 'jobs' && /The jobs on the daily assignment sheet\./.test(v), 'its old address shows the day’s real sidework: the assignment sheet’s jobs');
at(8, 0); v = await go('#lead/crew'); at(6, 35);
check(/class="fp-n">Sam /.test(v) && /data-act="brk-start"/.test(v) && !/Sidework today|Opener|Morning server/.test(v), 'Crew: who’s on and their breaks, with no positions and no lists');
act('fp-edit', { id: 'fp1' });
check(/id="fp-station"/.test(sheetHTML()) && !/fp-pos|Sidework position/.test(sheetHTML()), '…and a person’s editor asks for no position');
mk('fp-name').value = 'Sam'; mk('fp-station').value = 'Patio'; mk('fp-in').value = '06:00'; mk('fp-out').value = '14:00';
act('fp-save', { id: 'fp1' });
check(S.floor.people[0].station === 'Patio' && S.floor.people[0].in === '06:00', '…and still saves the rest');
act('print-menu', {}); check(!/swcards|Sidework cards/.test(sheetHTML()), 'Print doesn’t offer its cards'); closeSheet(true);
v = await go('#lead'); check(!/data-act="sw-blank"|where\?/.test(v), 'its open questions aren’t in Follow-ups');
act('sw-how', { id: 't-brew' }); act('sw-blank', { what: 'task', id: 't-temps' }); act('sw-task', { id: 't-brew' });
check(!/Brew station|Fridge temps/.test(sheetHTML()), 'and none of its actions does anything');
check(!app.acts['sw-pos'] && !app.acts['sw-pos-pick'] && !app.acts['sw-floor-copy'] && !app.acts['pick-pos'], 'the position picks and Crew’s Copy are gone');

console.log('\n2. The How sheet, in setup mode');
setSetup(true); act('sw-how', { id: 't-brew' });
check(/Two rounds/.test(sheetHTML()) && /If out: Second opener, then Morning server/.test(sheetHTML()) && /data-act="sw-task"/.test(sheetHTML()), 'how it’s done, who covers it, and Edit');
closeSheet(true);

console.log('\n3. Book → Sidework in setup mode: the note, the filters and Plan a day');
v = await go('#book/sidework');
check(app.route.sub === 'sidework' && /This plan is parked\./.test(v) && /data-act="go" data-id="#book\/day\/jobs"/.test(v), 'it says the plan is parked, and where the real jobs are');
check(/data-act="sw-sub"/.test(v) && /12 tasks · 11 to confirm/.test(v) && /Every procedure is a draft|procedures are drafts/.test(v), 'the tabs, the count, how many are still to confirm, and a note on drafts');
act('sw-fprio', { id: 'always' }); v = view();
check(/1 of 12 tasks/.test(v) && /Fridge temps logged/.test(v) && !/Brew station on/.test(v), 'priority filter: Always only');
act('sw-fprio', { id: 'always' });
input({ swfilter: 'pos' }, { value: 'p-open-b', id: 'sw-fpos' }); v = view();
check(/Ice well full/.test(v) && /Brew station on/.test(v) && !/Station reset/.test(v), 'position filter: what it owns and what it backs up');
input({ swfilter: 'pos' }, { value: '', id: 'sw-fpos' }); input({ swfilter: 'freq' }, { value: 'weekly', id: 'sw-ffreq' }); v = view();
check(/Chairs wiped down/.test(v) && !/Shelves dusted/.test(v) && /1 of 12 tasks/.test(v), 'how-often filter: weekly');
act('sw-fclear', {});
v = await go('#book/sidework/plan');
check(/Plan a day|Who covers what/.test(v) && /id="sw-pday"/.test(v) && /Every must-do has someone/.test(v), 'Plan a day: the usual lineup on a Monday covers every must-do');
act('sw-ptog', { id: 'p-open-b' }); v = view();
check(/Moved to a backup/.test(v) && /Second opener is out → Opener/.test(v) && /Ice well full<\/b>/.test(v) && /Ice well full <span class="sw-for">for Second opener<\/span>/.test(v), '…and taking a position off shows what moves, and whose it was on the backup’s list');
check(!/Sam|Riley/.test(v.replace(/<[^>]+>/g, ' ')), '…by position, never a person');
act('print-menu', {}); check(/data-kind="swcards"/.test(sheetHTML()), 'Print offers its cards here'); closeSheet(true);
S.floor.people.forEach((p) => { delete p.pos; });
await go('#book/sidework'); setSetup(false);
check(app.route.id === 'jobs' && /The jobs on the daily assignment sheet\./.test(mk('view').innerHTML) && !/data-act="sw-/.test(mk('view').innerHTML), 'Done, while on it: the sheet’s jobs take its place at once');

console.log('\n4. Printing');
mk('pr-where').value = 'Closing station'; mk('pr-drafts').checked = false;
act('print-go', { kind: 'swcards' });
let pr = mk('print-root').innerHTML;
check((pr.match(/class="pv-sw"/g) || []).length === 1 && /Lights down/.test(pr) && !/Brew station on/.test(pr), 'staff-safe: only the procedure that isn’t a draft gets a card');
check(/class="pv-rev">[^<]*Sidework cards · Rev 1\/12\/26/.test(pr) && /Initials ________/.test(pr), 'each card carries the rev stamp and the initials line');
mk('pr-drafts').checked = true; mk('pr-where').value = '';
act('print-go', { kind: 'swcards' });
pr = mk('print-root').innerHTML;
check((pr.match(/class="pv-sw"/g) || []).length === 4 && /pv-draft/.test(pr) && /pv-tag p-always">Always/.test(pr), 'with drafts: a card for every procedure with tasks, drafts marked, the plum Always tag');
check(/If out: Second opener, then Morning server/.test(pr) && /<span class="pv-blank">where\?<\/span>/.test(pr), 'backups in order, and a [blank] as a line to write on');
mk('pr-drafts').checked = false; mk('pr-where').value = 'Closing station';
act('print-go', { kind: 'swcard', id: 'pr-close' });
const rec = L().printed.find((p) => p.what === 'swcard' && p.ref === 'pr-close');
check(!!rec && rec.where === 'Closing station' && !isStale(rec).stale, 'a card printed with a place is logged in Printed, current');
mk('pr-where').value = '';
act('print-go', { kind: 'swday', id: '1|p-open-a,p-server-am' });
pr = mk('print-root').innerHTML;
check(/Sidework · Monday/.test(pr) && /Lights down/.test(pr) && !/Brew station on/.test(pr), 'a day sheet leaves out tasks in draft procedures');
// A day sheet logged by Crew before 1.23 carries that day's in and out times in its id: a reprint still reads them.
mk('pr-drafts').checked = true; mk('pr-where').value = '';
act('print-go', { kind: 'swday', id: '1|p-open-a,p-server-am|07:00-14:00,-' });
pr = mk('print-root').innerHTML;
check(/Opener<span class="mono">7:00a–2:00p<\/span>/.test(pr) && /Brew station on <span class="pv-small">Opening, by 6:30a, late<\/span>/.test(pr), 'an old day sheet, reprinted, keeps the times it was printed with: Opener 7:00a–2:00p, the brew station late');
mk('pr-drafts').checked = false;

console.log('\n5. Editing, field by field');
setSetup(true);
v = await go('#book/sidework');
check(/data-act="sw-task" data-id="t-brew"/.test(v) && /data-act="sw-task" data-proc="pr-open"/.test(v) && /data-act="sw-reorder"/.test(v), 'in setup mode: tasks open their editor, + Task and Reorder show');
act('sw-task', { id: 't-lights' });
input({ swf: 'name' }, { value: 'Lights down, fans off' });
act('sw-save', {});
check(task('t-lights').name === 'Lights down, fans off' && task('t-lights').updated === '2026-01-19' && task('t-lights').by === 'AA', 'a change is saved, stamped with today and who');
check(isStale(rec).stale, '…and the printed Closing card now shows as out of date');
act('sw-task', { id: 't-brew' });
input({ swf: 'name' }, { value: 'Brew both urns' });
task('t-brew').note = 'From the other phone'; // a sync lands while the sheet is open
act('sw-save', {});
check(task('t-brew').name === 'Brew both urns' && task('t-brew').note === 'From the other phone', 'saving writes only what changed: a note synced in meanwhile stays');
act('sw-task', { id: 't-ice' });
input({ swf: 'name' }, { value: 'Ice' });
S.side.local.tasks = S.side.local.tasks.filter((t) => t.id !== 't-ice'); // deleted on another phone meanwhile
act('sw-save', {});
check(!task('t-ice') && /deleted on another phone/.test(toastText()), 'a task deleted on another phone isn’t brought back by a save');
act('sw-task', { proc: 'pr-open' });
input({ swf: 'name' }, { value: 'Napkins folded' });
input({ swf: 'freq' }, { value: 'weekly', id: 'sw-t-freq' });
act('sw-save', {});
check(!(W().tasks || []).some((t) => t.name === 'Napkins folded') && /Pick at least one day/.test(toastText()), 'a weekly task needs its day before it saves');
act('sw-day', { d: '3' });
input({ swf: 'prio' }, { value: 'always', type: 'radio', checked: true });
act('sw-save', {});
const nap = (W().tasks || []).find((t) => t.name === 'Napkins folded');
check(!!nap && /^t-/.test(nap.id) && nap.proc === 'pr-open' && nap.prio === 'always' && nap.freq === 'weekly' && JSON.stringify(nap.days) === '[3]' && nap.order === 6, 'a new task: its own id, its procedure, priority, day, and last in the order');

console.log('\n6. Delete with undo, duplicate, reorder');
act('sw-task', { id: 't-lights' });
twice('sw-del');
check(!task('t-lights') && W().gone && 't-lights' in W().gone && /Task deleted: Lights down, fans off/.test(view()), 'two taps delete it, with a deletion marker, and an undo shows');
check((W().procedures || []).find((p) => p.id === 'pr-close').updated === '2026-01-19', '…and its procedure is stamped, so a posted Closing card shows as out of date');
act('sw-undo', {});
check(!!task('t-lights') && !('t-lights' in (W().gone || {})), 'Undo puts it back and lifts the marker');
act('sw-pos-edit', { id: 'p-open-b' });
twice('sw-del');
const lu = () => (W().lineups || []).find((l) => l.id === 'l-usual').on;
check(!(W().positions || []).some((p) => p.id === 'p-open-b') && !task('t-brew').backups.includes('p-open-b') && !lu().includes('p-open-b'), 'deleting a position takes it off every task and lineup');
act('sw-undo', {});
check((W().positions || []).some((p) => p.id === 'p-open-b') && task('t-brew').backups[0] === 'p-open-b' && lu().includes('p-open-b') && task('t-tables').pos === 'p-open-b', '…and Undo puts every one back');
act('sw-task', { id: 't-temps' }); act('sw-dup', {});
const cp = (W().tasks || []).find((t) => t.name === 'Fridge temps logged [where?] (copy)');
check(!!cp && cp.ok === false && cp.id !== 't-temps' && /sw-save/.test(sheetHTML()), 'Duplicate makes an unconfirmed copy and opens it');
mk('sheet-root').innerHTML = '';
act('sw-reorder', { id: 'pr-open' }); v = view();
check(/data-act="sw-mv" data-id="t-brew" data-d="-1"[^>]*disabled/.test(v), 'Reorder: the first task can’t move earlier');
act('sw-mv', { id: 't-tables', d: '-1' });
check(task('t-tables').order === 2 && task('t-temps').order === 3, 'moving a task up swaps its place, written as each one’s order');

console.log('\n7. Follow-ups');
v = await go('#lead');
check(/data-act="sw-blank" data-what="task" data-id="t-temps"/.test(v) && /or in the sidework plan/.test(v), 'in setup mode, a [bracket] in the plan is a button in Follow-ups');
act('sw-blank', { what: 'task', id: 't-temps' });
check(/sw-save/.test(sheetHTML()) && /Fridge temps logged/.test(sheetHTML()), '…that opens the task’s editor');
closeSheet(true); setSetup(false);

console.log('\n8. A key that can only read the Training repo');
S.settings.perm.train = { push: false };
setSetup(true);
v = await go('#book/sidework');
check(/View only/.test(v) && !/data-act="sw-task"/.test(v) && !/data-act="sw-reorder"/.test(v) && !/data-act="sw-proc"/.test(v), 'no editors, no + Task, no Reorder, even in setup mode');
v = await go('#book/sidework/setup');
check(!/data-act="sw-pos-edit"/.test(v) && !/data-act="sw-lu"/.test(v), 'Setup: nothing to tap into an editor');
v = await go('#book/sidework/plan');
check(!/Save as a lineup/.test(v) && !/sw-plu-del/.test(v), 'Plan a day: no saving or deleting lineups');
act('sw-task', { id: 't-brew' });
check(!/sw-save/.test(sheetHTML()) && /View only/.test(toastText()), 'an editor won’t open');
act('sw-how', { id: 't-brew' });
check(!/data-act="sw-task"/.test(sheetHTML()), 'the How sheet has no Edit button');
act('sw-blank', { what: 'task', id: 't-temps' });
check(!/sw-save/.test(sheetHTML()) && /How, or what done looks like|Not confirmed yet/.test(sheetHTML()), 'a Follow-ups blank opens the How sheet instead');
S.settings.perm.train = { push: true };

console.log('\n9. Nothing staff-safe to print');
S.side.local.procedures.find((p) => p.id === 'pr-close').draft = true;
const before = L().printed.length;
mk('print-root').innerHTML = ''; mk('pr-drafts').checked = false; mk('pr-where').value = 'Wall';
act('print-go', { kind: 'swcards' });
check(mk('print-root').innerHTML === '' && L().printed.length === before && /still a draft/.test(toastText()), 'every procedure a draft: nothing prints, nothing is logged, and it says why');

console.log('\n10. Undo after a sync has landed (since 1.14.1)');
setSetup(true);
await go('#book/sidework');
act('sw-pos-edit', { id: 'p-open-b' });
twice('sw-del');
check(!task('t-brew').backups.includes('p-open-b') && !task('t-tables').pos && !lu().includes('p-open-b'), '(the second opener is deleted)');
// Before Undo, a sync brings in the other phone's changes to the same tasks.
task('t-brew').backups = ['p-server-am', 'p-lead-am']; task('t-tables').pos = 'p-lead-am';
act('sw-undo', {});
check(JSON.stringify(task('t-brew').backups) === '["p-open-b","p-server-am","p-lead-am"]', 'Undo puts the position back in its place among the backups, keeping the one the other phone added');
check(task('t-tables').pos === 'p-lead-am' && task('t-menus').pos === 'p-open-b' && lu().indexOf('p-open-b') === 1, '…keeps the owner the other phone gave the tables, and puts it back wherever nothing changed');
act('sw-proc', { id: 'pr-handoff' });
twice('sw-del');
check(!task('t-handoff').proc && !task('t-chairs').proc, '(the handoff procedure is deleted, leaving its tasks with none)');
task('t-chairs').proc = 'pr-close'; // a sync moves one of them meanwhile
act('sw-undo', {});
check(task('t-handoff').proc === 'pr-handoff' && task('t-chairs').proc === 'pr-close', 'undoing a procedure’s delete gives its tasks back, except one moved since');

console.log('\n11. A weekly task with no day picked (since 1.14.1)');
S.side.local.tasks.push({ id: 't-noday', name: 'Deep clean, no day picked', proc: 'pr-close', freq: 'weekly', prio: 'always', pos: 'p-server-pm', order: 9 });
setSetup(true);
v = await go('#book/sidework/plan');
check(/tasks have no time or day yet: [^<]*Deep clean, no day picked/.test(v), 'Plan a day lists it with the tasks that have no time, instead of dropping it');
setSetup(false);
S.side.local.tasks = S.side.local.tasks.filter((t) => t.id !== 't-noday');
at(6, 35);

check(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
T.done();
