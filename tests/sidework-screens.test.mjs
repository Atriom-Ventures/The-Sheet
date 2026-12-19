// The sidework screens (js/views/side.js), on the made-up plan in tests/fixtures/sidework.json:
// Now (your position's tasks in place of the block's checklists, Always first, Late/Now/Soon, ticks kept
// apart from checklist ticks, the day's rotation), Lead → Floor (a position per person, who covers what,
// Copy; names never reach the plan), Book → Sidework (filters; edits written field by field, so a sync
// that lands while a sheet is open isn't undone; delete with undo; reorder; duplicate), a view-only key
// (no edit buttons anywhere), and printing (one card per procedure, drafts left out unless asked, the
// rev stamp, the printed log flagging a changed card). The clock is fixed at a Monday, on the phone's
// own calendar.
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
const swNow = (v) => { const i = v.indexOf('id="sw-now"'); return i < 0 ? '' : v.slice(i, v.indexOf('</section>', i)); };
const order = (html, ...names) => names.map((n) => html.indexOf(n)).every((x, i, a) => x >= 0 && (i === 0 || x > a[i - 1]));
const twice = (a) => { const el = fake({}); app.acts[a](el); app.acts[a](el); };

console.log('\n1. Now, before a position is picked (Monday 6:35, before the first block)');
let v = await go('#now'), s = swNow(v);
check(!!s && /Pick your position today/.test(s) && /data-act="sw-pos" data-id="p-open-a"/.test(s), 'the block shows its sidework, asking for your position');
check(/data-cnt="opening"/.test(v) && !/class="sw-old"/.test(v), '…and the block’s checklist stays as it is');

console.log('\n2. Your position picked: your tasks stand in for the checklist');
act('sw-pos', { id: 'p-open-a' });
v = view(); s = swNow(v);
check(S.day.pos === 'p-open-a', 'the position is kept with today’s ticks, on this phone');
check(/As <b>Opener<\/b>/.test(s) && order(s, 'Fridge temps logged', 'Brew station on'), 'Always comes first: the temps before the brew station, though the brew is due sooner');
check(!/Ice well full|Station reset/.test(s), 'other positions’ tasks aren’t on your list');
check(/swtag p-always/.test(s) && /As planned, with every position on/.test(s), 'the Always tag shows, and it says the list is the plan as written (nobody on the board has a position yet)');
const brew = s.slice(s.indexOf('data-id="sw:t-brew"')), temps = s.slice(s.indexOf('data-id="sw:t-temps"'));
check(/pill late">Late/.test(brew.slice(0, brew.indexOf('</li>'))) && /pill soon">Soon/.test(temps.slice(0, temps.indexOf('</li>'))), 'Late (done by 6:30) and Soon (done by 6:50) flags');
check(/class="sw-old"><summary>This block’s checklists/.test(v) && v.indexOf('data-cnt="opening"') > v.indexOf('class="sw-old"'), 'the block’s checklist is folded away, one tap from view');
check(/<b>Opener<\/b>/.test(s) && /data-swcnt="1">0\/2/.test(s), 'its count: none of two done (a checklist tick on a task with the same id doesn’t count)');

console.log('\n3. Ticks');
act('tick', { id: 'sw:t-brew' });
check(S.day.ticks.includes('sw:t-brew') && S.day.ticks.includes('t-brew'), 'a sidework tick is kept as sw: plus its id, apart from a checklist item with the same id');
s = swNow(view());
const brew2 = s.slice(s.lastIndexOf('<li', s.indexOf('data-id="sw:t-brew"')));
check(/^<li class="task done"/.test(brew2) && !/pill late/.test(brew2.slice(0, brew2.indexOf('</li>'))) && /data-swcnt="1">1\/2/.test(s), 'a ticked task shows done, loses its Late flag, and the count moves');
check(/data-act="sw-how" data-id="t-brew"/.test(s), 'a task with a how gets a How button');
act('sw-how', { id: 't-brew' });
check(/Two rounds/.test(sheetHTML()) && /If out: Second opener, then Morning server/.test(sheetHTML()) && !/data-act="sw-task"/.test(sheetHTML()), 'How opens the task: how it’s done and who covers it, with no Edit in daily mode');
closeSheet(true);
setSetup(true); act('sw-how', { id: 't-brew' });
check(/data-act="sw-task"/.test(sheetHTML()), '…and with Edit in setup mode');
closeSheet(true); setSetup(false);

console.log('\n4. Today’s Floor board gives people positions');
S.floor.people[0].pos = 'p-open-a'; S.floor.people[0].in = '06:00'; S.floor.people[0].out = '14:00';
S.floor.people[1].pos = 'p-server-am'; S.floor.people[1].in = '07:00'; S.floor.people[1].out = '15:00';
s = swNow(view());
check(/From today’s Floor board/.test(s) && /Ice well full/.test(s) && /for Second opener/.test(s), 'with the second opener off, the ice well moves to you, marked for whom');
v = await go('#lead/floor');
const fl = v.slice(v.indexOf('id="sw-floor-h"'));
check(/Sidework today/.test(v) && /Sam · Opener/.test(fl) && /Riley · Morning server/.test(fl), 'Lead → Floor: who covers what, by person and position');
check(/Moved to a backup/.test(fl) && /Second opener is out → Sam · Opener/.test(fl), '…what moved to a backup, and to whom');
check(/Needs someone/.test(fl) && /Lead-to-lead handoff/.test(fl) && /Can wait/.test(fl) && /Tables set/.test(fl), '…what needs someone and what can wait');
check(/must-dos? with nobody on/.test(fl) && /Not on: /.test(fl), '…the summary, and the positions not on');
check(/Copy for team chat/.test(fl), 'Copy is named for the book’s chat app');
await app.acts['sw-floor-copy'](fake({}));
check(/^Sidework · /.test(copied) && /Sam · Opener, 6:00a–2:00p/.test(copied) && /- Ice well full \(for Second opener\)/.test(copied) && /\nNeeds someone\n/.test(copied) && /Paste it into team chat/.test(toastText()), 'the copied text: each person’s list, what moved, what needs someone');
check(!/Sam|Riley/.test(JSON.stringify(S.side.local)), 'names never reach the sidework plan');
act('fp-edit', { id: 'fp1' });
check(/id="fp-pos"/.test(sheetHTML()) && /<option value="p-open-a" selected>/.test(sheetHTML()), 'a person’s editor has their sidework position');
mk('fp-name').value = 'Sam'; mk('fp-station').value = 'Dining room'; mk('fp-in').value = '06:00'; mk('fp-out').value = '14:00'; mk('fp-pos').value = 'p-lead-am';
act('fp-save', { id: 'fp1' });
check(S.floor.people[0].pos === 'p-lead-am', '…and saving it changes their position for today');
S.floor.people[0].pos = 'p-open-a';

console.log('\n5. The day’s rotation, at shift change (2:30)');
at(14, 30);
s = swNow(await go('#now'));
check(/On the rotation today/.test(s) && /Chairs wiped down/.test(s) && !/Shelves dusted/.test(s), 'Monday’s weekly job shows; the Tuesday and Thursday one doesn’t');
check(/2 must-dos have nobody on/.test(s), 'must-dos with nobody on during the block are pointed out, with a way to the Floor board');
v = view();
check(/Nothing for Opener here today/.test(s) && !/class="sw-old"/.test(v), 'with nothing of yours in the block, its checklist stays as it is');
at(6, 35);

console.log('\n6. Book → Sidework: looking, and in setup mode its filters and Plan a day');
setSetup(false);
v = await go('#book/sidework');
check(/data-act="sw-how" data-id="t-brew"/.test(v) && !/data-act="sw-task"/.test(v) && !/data-act="sw-mv"/.test(v), 'in daily mode, a task opens its How sheet; no editors, no reordering');
check(/12 tasks · 11 to confirm/.test(v) && /Every procedure is a draft|procedures are drafts/.test(v), 'the count, how many are still to confirm, and a note on drafts');
check(!/data-act="sw-fprio"/.test(v) && !/data-swfilter/.test(v), 'no filters in daily mode');
v = await go('#book/sidework/plan');
check(/Plan a day is part of setup mode/.test(v) && !/id="sw-pday"/.test(v) && !/data-act="sw-ptog"/.test(v), 'Plan a day says it’s part of setup mode, and shows nothing to change');
setSetup(true);
v = await go('#book/sidework');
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
check(/Moved to a backup/.test(v) && /Second opener is out → Opener/.test(v), '…and taking a position off shows what moves');
act('sw-fprio', { id: 'should' }); setSetup(false); v = await go('#book/sidework');
check(/12 tasks · 11 to confirm/.test(v) && /Shelves dusted/.test(v) && /Fridge temps logged/.test(v), 'a filter picked in setup mode doesn’t hide anything in daily mode');
setSetup(true); act('sw-fclear', {}); setSetup(false);

console.log('\n7. Printing');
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
// The Floor's day sheet: today's in and out times go to paper too, so it says what the screen says.
S.floor.people[0].in = '07:00';
v = await go('#lead/floor');
const fl7 = v.slice(v.indexOf('id="sw-floor-h"')), fid = (/data-kind="swday" data-id="([^"]+)"/.exec(fl7) || [])[1] || '';
check(/<b>Brew station on<\/b><span class="sub">[^<]*Sam · Opener isn’t in until 7:00a/.test(fl7), '(on screen: Sam is in at 7:00 today, so the brew station, due 6:30, is late)');
mk('pr-drafts').checked = true; mk('pr-where').value = '';
act('print-go', { kind: 'swday', id: fid });
pr = mk('print-root').innerHTML;
check(/Opener<span class="mono">7:00a–2:00p<\/span>/.test(pr) && /Brew station on <span class="pv-small">Opening, by 6:30a, late<\/span>/.test(pr), 'the day sheet printed from Lead → Floor matches: Opener 7:00a–2:00p, the brew station late (since 1.14.1)');
S.floor.people[0].in = '06:00'; mk('pr-drafts').checked = false;

console.log('\n8. Editing, field by field');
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

console.log('\n9. Delete with undo, duplicate, reorder');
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

console.log('\n10. Follow-ups');
setSetup(false);
v = await go('#lead');
check(/data-act="sw-blank" data-what="task" data-id="t-temps"/.test(v), 'a [bracket] in the plan is a button in Follow-ups');
act('sw-blank', { what: 'task', id: 't-temps' });
check(/sw-save/.test(sheetHTML()) && /Fridge temps logged/.test(sheetHTML()), '…that turns setup mode on and opens the task’s editor');
mk('sheet-root').innerHTML = '';

console.log('\n11. A key that can only read the Training repo');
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

console.log('\n12. Nothing staff-safe to print');
S.side.local.procedures.find((p) => p.id === 'pr-close').draft = true;
const before = L().printed.length;
mk('print-root').innerHTML = ''; mk('pr-drafts').checked = false; mk('pr-where').value = 'Wall';
act('print-go', { kind: 'swcards' });
check(mk('print-root').innerHTML === '' && L().printed.length === before && /still a draft/.test(toastText()), 'every procedure a draft: nothing prints, nothing is logged, and it says why');

console.log('\n13. Undo after a sync has landed (since 1.14.1)');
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

console.log('\n14. After the last block (10 pm)');
setSetup(false);
S.day.pos = 'p-server-pm';
at(22, 0);
v = await go('#now');
check(/Done for today/.test(v) && !/id="sw-now"/.test(v), 'Now looks ahead to tomorrow’s first block and shows no sidework there: today’s position, ticks and rotation aren’t tomorrow’s (since 1.14.1)');
act('blk', { id: '4' }); v = view();
check(/Lights down/.test(swNow(v)), '…going back to today’s Close block still shows today’s closing sidework, to tick what got done');
act('blk-now', {});

console.log('\n15. A job due just as the next block starts (since 1.14.1)');
S.side.local.procedures.push({ id: 'pr-pm', name: 'Afternoon reset', start: '14:00', end: '15:00', owner: 'p-lead-am', checker: 'p-lead-am', order: 5 });
S.side.local.tasks.push({ id: 't-out', name: 'Station wiped on the way out', proc: 'pr-pm', due: '14:00', freq: 'shift', prio: 'always', pos: 'p-open-a', order: 1 });
S.day.pos = 'p-open-a';
at(13, 40); // the Lunch block runs to 2:00, when Afternoon and this procedure start
v = await go('#now'); s = swNow(v);
const wipe = s.slice(s.lastIndexOf('<li', s.indexOf('data-id="sw:t-out"')));
check(s.includes('data-id="sw:t-out"') && /pill soon">Soon/.test(wipe.slice(0, wipe.indexOf('</li>'))), 'at 1:40, a job due at 2:00, as its procedure and the next block start, already shows on Now as Soon');
check(!/class="sw-old"/.test(v), '…as a heads-up: the Lunch block’s checklists stay as they are');
act('tick', { id: 'sw:t-out' });
s = swNow(view());
check(!s.includes('data-id="sw:t-out"'), '…and once it’s ticked, it waits for its own block');
S.side.local.procedures = S.side.local.procedures.filter((p) => p.id !== 'pr-pm');
S.side.local.tasks = S.side.local.tasks.filter((t) => t.id !== 't-out');

console.log('\n16. A weekly task with no day picked (since 1.14.1)');
S.side.local.tasks.push({ id: 't-noday', name: 'Deep clean, no day picked', proc: 'pr-close', freq: 'weekly', prio: 'always', pos: 'p-server-pm', order: 9 });
setSetup(true);
v = await go('#book/sidework/plan');
check(/tasks have no time or day yet: [^<]*Deep clean, no day picked/.test(v), 'Plan a day lists it with the tasks that have no time, instead of dropping it');
setSetup(false);
S.side.local.tasks = S.side.local.tasks.filter((t) => t.id !== 't-noday');
at(6, 35);

check(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
T.done();
