// The new Now (js/today.js and js/views/now.js), on the made-up book and sidework plan, with the clock fixed
// at a Monday on the phone's own calendar. today() gives the day's groups in time order: a procedure takes
// the first time block that starts while it runs, a block no procedure takes is a group of its own when the
// phone's role list has items in it, then the groups with no time, then As needed. Which group is open
// (now, next, earlier ones with leftovers), the day's tasks (weekly and some-days ones on their days), names
// from today's Crew board by the coverage rule (no labels), drafts, markup, ticks from 1.17, and the screen:
// folding rows, ticks in place, folds that survive a tick and a sync, the shift-notes line, and nothing left
// of the old Now (the block hero, tiles, role chips, My jobs, the weekend banner). run-all runs it in three
// time zones.
import path from 'node:path';
import { makePhone, outDir, checker } from './lib/phone.mjs';
import { fullPhone } from './lib/fixtures.mjs';

const T = checker();
const check = T.check;

/* A fixed clock: Monday 19 January 2026, local time. at(h, m, day) moves it within January 2026. */
const RealDate = Date;
let NOW = new RealDate(2026, 0, 19, 6, 30).getTime();
const at = (h, m, d = 19) => { NOW = new RealDate(2026, 0, d, h, m).getTime(); };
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
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', platform: 'Linux', maxTouchPoints: 0, onLine: false, storage: null, clipboard: { writeText: async () => {} } } });
globalThis.fetch = async () => { throw new TypeError('offline'); };

// The sample phone, as 1.17 left it: today's ticks ('t1' on a checklist, 'sw:t-reset' on sidework), a position
// picked on the old Now, the Server role, and a Crew board with nobody given a sidework position yet.
const seed = fullPhone({ clash: false });
seed.day.pos = 'p-open-a';
seed.floor.people.forEach((p) => { delete p.pos; });
globalThis.__mem_Today = seed;
const dir = makePhone('Today', outDir());
const errors = [];
console.error = (...a) => { errors.push(a.map(String).join(' ')); };
await import(path.join(dir, 'js/main.js'));
await new Promise((r) => setTimeout(r, 200));
const { app } = await import(path.join(dir, 'js/app.js'));
const { S, rollDay } = await import(path.join(dir, 'js/state.js'));
const { setSetup, SETUP_ONLY, SETUP_FIELDS } = await import(path.join(dir, 'js/mode.js'));
const td = await import(path.join(dir, 'js/today.js'));

const fake = (data, extra) => Object.assign({ dataset: data || {}, disabled: false, innerHTML: '', textContent: '', value: '', type: 'text', checked: false, id: '', classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, focus() {} }, extra || {});
const act = (a, data) => app.acts[a](fake(data));
const go = async (h) => { location.hash = h; await new Promise((r) => setTimeout(r, 5)); app.renderView(); return mk('view').innerHTML; };
const view = () => { app.renderView(); return mk('view').innerHTML; };
const G = () => td.today(new Date());
const grp = (gs, id) => gs.find((g) => g.id === id) || null;
const ids = (gs) => gs.map((g) => g.id).join(',');
const its = (g) => (g ? g.items.map((i) => i.id).join(',') : '');
const sec = (v, id) => { const i = v.indexOf('data-grp="' + id + '"'); return i < 0 ? '' : v.slice(v.lastIndexOf('<section', i), v.indexOf('</section>', i)); };
const isOpen = (s) => /aria-expanded="true"/.test(s) && !/<ul[^>]* hidden/.test(s);
const isShut = (s) => /aria-expanded="false"/.test(s) && /<ul[^>]* hidden/.test(s);
const states = (gs) => gs.map((g) => g.id.replace(/^\w+:/, '') + '=' + g.state + (g.open ? '+' : '-')).join(' ');
const swTicks = (ids2) => ids2.map((x) => 'sw:' + x);
const setTicks = (list) => { S.day.ticks = list.slice(); };
const ALL = 'proc:pr-open,block:open,proc:pr-switch,proc:pr-handoff,proc:pr-close,proc:,needed';

console.log('\n1. The day’s groups, in time order (Monday, the Server role)');
at(6, 30);
let gs = G();
check(ids(gs) === ALL, 'Opening, the Open block, the midday switch, Handoff, Closing, then no set time, then As needed: ' + ids(gs));
check(gs.every((g) => Object.keys(g).join() === 'id,kind,name,start,end,state,open,items,done,total'), 'a group is { id, kind, name, start, end, state, open, items, done, total }');
check(gs.every((g) => g.items.every((i) => Object.keys(i).join() === 'id,tick,name,how,always,who,pos,done')), 'an item is { id, tick, name, how, always, who, pos, done }');
const byId = (id) => gs.flatMap((x) => x.items).find((i) => i.id === id);
check(byId('t-brew').pos === 'p-open-a' && byId('t-reset').pos === 'p-server-am' && byId('t-spill').pos === '' && byId('t1').pos === '', 'pos: the position that owns the task (since 1.21, for the floor pack’s Now); none for a task nobody owns or a checklist item');
let g = grp(gs, 'proc:pr-open');
check(g.kind === 'proc' && g.name === 'Opening' && g.start === 360 && g.end === 420 && its(g) === 't-brew,t-ice,t-temps,t-tables,t-menus', 'a procedure: its name, its times (in minutes) and its tasks for today, in the plan’s order');
check(g.items[0].tick === 'sw:t-brew' && g.items[2].always === true && g.items[0].always === false, 'sidework ticks are sw: plus the task id; the Always task is marked');
check(JSON.stringify(g.items[0].how) === '{"act":"sw-how","id":"t-brew"}' && g.items[1].how === null, 'a task with a how gets the How sheet; one without gets nothing');
g = grp(gs, 'block:open');
check(g.kind === 'list' && g.name === 'Open' && g.start === 420 && g.end === 660 && its(g) === 't1,t2,t3', 'a block no procedure takes, with the role list’s items in it, is a group of its own: its name and times');
check(g.items.map((i) => i.tick).join() === 't1,t2,t3' && g.items.every((i) => i.who === '' && i.always === false), 'list items tick by their own id, and carry no name');
check(JSON.stringify(g.items[1].how) === '{"act":"open-card","id":"opening-solo"}' && g.items[0].how === null, 'a list item with a card opens it as its How');
check(its(grp(gs, 'proc:pr-handoff')) === 't-chairs,t-handoff,t4,t5' && grp(gs, 'proc:pr-handoff').start === 780 && grp(gs, 'proc:pr-handoff').end === 900, 'a procedure takes the first block that starts while it runs (Afternoon, at 2:00): its tasks, then the block’s items, under the procedure’s name and times');
check(its(grp(gs, 'proc:pr-close')) === 't-lights,t6' && grp(gs, 'proc:pr-close').name === 'Closing', 'Closing (7:00 to 9:00) takes the Close block (8:00): the block’s item joins it');
check(!['block:lunch', 'block:dinner', 'block:pm', 'block:close'].some((x) => grp(gs, x)) && !/\bt(7|8|11)\b/.test(gs.map(its).join()), 'blocks taken by a procedure or with nothing on the role list aren’t groups; the standards list and a draft list never show');
check(its(grp(gs, 'proc:')) === 't-float' && grp(gs, 'proc:').name === 'Any time today' && grp(gs, 'proc:').start === null, 'a task with no procedure sits under Any time today, with no time');
check(its(grp(gs, 'needed')) === 't-spill' && grp(gs, 'needed').kind === 'needed' && gs[gs.length - 1].id === 'needed', 'As needed comes last, apart');

console.log('\n2. Which group is open, through a weekday');
setTicks(['t1', 'sw:t-reset']);
at(5, 30); gs = G();
check(states(gs) === 'pr-open=next+ open=later- pr-switch=later- pr-handoff=later- pr-close=later- =later- needed=later-', '5:30, before anything: Opening is next and open, the rest folded: ' + states(gs));
at(6, 30); gs = G();
check(states(gs) === 'pr-open=now+ open=later- pr-switch=later- pr-handoff=later- pr-close=later- =later- needed=later-', '6:30: Opening is on now; nothing is “next” while something runs: ' + states(gs));
at(10, 40); gs = G();
check(states(gs) === 'pr-open=past+ open=running+ pr-switch=now+ pr-handoff=later- pr-close=later- =later- needed=later-', '10:40: Opening is over but open (nothing ticked); the switch is on now, and the Open block, running too, stays open without being now: ' + states(gs));
check(grp(gs, 'proc:pr-switch').done === 1 && grp(gs, 'proc:pr-switch').total === 1 && grp(gs, 'proc:pr-switch').open, '…the switch stays open while it runs, though its one task is ticked');
at(11, 30); gs = G();
check(states(gs) === 'pr-open=past+ open=past+ pr-switch=past- pr-handoff=next+ pr-close=later- =later- needed=later-', '11:30, between procedures: earlier groups with leftovers stay open, the finished switch folds, Handoff is next and open: ' + states(gs));
at(15, 0); gs = G();
check(states(gs) === 'pr-open=past+ open=past+ pr-switch=past- pr-handoff=past+ pr-close=next+ =later- needed=later-', '3:00: Handoff has just ended (leftovers keep it open), Closing is next: ' + states(gs));
at(21, 0); gs = G();
check(gs.filter((x) => x.start != null).every((x) => x.state === 'past') && !gs.some((x) => x.state === 'now' || x.state === 'next'), '9:00 at night, after the last block: every timed group is over, nothing is now or next');
check(grp(gs, 'proc:pr-close').open && !grp(gs, 'proc:pr-switch').open && grp(gs, 'needed').state === 'later' && !grp(gs, 'needed').open, '…the day stays up: Closing open with its leftovers, the finished switch folded, As needed folded');

console.log('\n3. Weekly and some-days tasks on their days; As needed apart');
at(10, 40);
check(/t-chairs/.test(its(grp(G(), 'proc:pr-handoff'))) && !/t-shelves/.test(G().map(its).join()), 'Monday: the Monday weekly task shows, the Tuesday and Thursday one doesn’t');
at(10, 40, 20);
check(/t-shelves/.test(its(grp(G(), 'proc:pr-handoff'))) && !/t-chairs/.test(G().map(its).join()), 'Tuesday: the some-days task shows, the Monday one doesn’t');
at(10, 40, 22);
check(/t-shelves/.test(G().map(its).join()), 'Thursday: the some-days task again');
at(10, 40, 25);
check(!/t-shelves|t-chairs/.test(G().map(its).join()), 'Sunday: neither');
at(10, 40);
check(G().filter((x) => /t-spill/.test(its(x))).map((x) => x.id).join() === 'needed', 'a when-needed task is only under As needed');
S.side.local.tasks.push({ id: 't-noday', name: 'Deep clean, no day picked', proc: 'pr-close', freq: 'weekly', prio: 'always', pos: 'p-server-pm', order: 9 });
check(![19, 20, 21, 22, 23, 24, 25].some((d) => { at(10, 40, d); return /t-noday/.test(G().map(its).join()); }), 'a weekly task with no day picked shows on no day (Plan a day lists it, since 1.14.1)');
S.side.local.tasks = S.side.local.tasks.filter((t) => t.id !== 't-noday');
at(10, 40);

console.log('\n4. Leftovers keep an earlier group open, and it folds once they’re ticked');
setTicks(['t1', 'sw:t-reset', 'sw:t-brew', 'sw:t-ice']);
g = grp(G(), 'proc:pr-open');
check(g.state === 'past' && g.open && g.done === 2 && g.total === 5, '10:40: Opening, 2 of 5 done, stays open (no red, no flag)');
setTicks(['t1', 'sw:t-reset'].concat(swTicks(['t-brew', 't-ice', 't-temps', 't-tables', 't-menus'])));
g = grp(G(), 'proc:pr-open');
check(g.state === 'past' && !g.open && g.done === 5, '…all five ticked: it folds');
setTicks(['t1', 'sw:t-reset'].concat(swTicks(['t-brew', 't-ice', 't-temps', 't-tables'])));
check(grp(G(), 'proc:pr-open').open, '…untick one and it’s open again');

console.log('\n5. Ticks made on 1.17 still count');
setTicks(['sw:t-brew', 't2', 't-temps']);
gs = G();
const item = (id) => gs.flatMap((x) => x.items).find((i) => i.id === id);
check(item('t-brew').done && item('t2').done, 'a sidework tick (sw:t-brew) and a checklist tick (t2) from before the update both count');
check(!item('t-temps').done, 'a checklist-style tick with a task’s id (t-temps) doesn’t tick the task: sidework ticks stay apart');
check(grp(gs, 'block:open').done === 1 && grp(gs, 'proc:pr-open').done === 1, '…and the counts follow');
S.day.date = '2026-01-18';
check(G().every((x) => x.done === 0), 'yesterday’s ticks never count today, even before the day rolls over');
S.day.date = '2026-01-19';

console.log('\n6. Names from today’s Crew board (D6)');
setTicks([]);
const ppl = S.floor.people;
ppl.forEach((p) => { delete p.pos; });
gs = G();
const who = (id) => (gs.flatMap((x) => x.items).find((i) => i.id === id) || {}).who;
check(who('t-brew') === 'Opener' && who('t-ice') === 'Second opener' && who('t-float') === 'Morning lead' && who('t-spill') === '', 'nobody on the board has a position: each task shows its owner position’s name, or nothing with no owner');
check(!gs.some((x) => x.items.some((i) => /Sam|Riley/.test(i.who))), '…and no person’s name');
ppl[0].name = 'Sam Lee'; ppl[0].pos = 'p-open-a'; ppl[0].in = '06:00'; ppl[0].out = '14:00';
ppl[1].name = 'Riley'; ppl[1].pos = 'p-lead-pm'; ppl[1].in = '14:00'; ppl[1].out = '21:00';
gs = G();
check(who('t-brew') === 'Sam' && who('t-temps') === 'Sam', 'the board’s person in the owning position, by first name');
check(who('t-ice') === 'Sam', 'with the second opener off, the opener covers the ice well as its backup: Sam');
check(who('t-reset') === 'Sam' && who('t-chairs') === 'Riley' && who('t-handoff') === 'Riley' && who('t-lights') === 'Riley', 'whoever covers by the coverage rule: runs it, checks it, or backs it up');
check(who('t-tables') === 'Second opener' && who('t-float') === 'Morning lead' && who('t-spill') === '', 'nobody covering (a Should that waits, a task with no time): the owner position’s name');
ppl.push({ id: 'fp3', name: 'Jo Park', station: 'Patio', in: '06:00', out: '14:00', pos: 'p-open-a', breaks: [] });
check((G().flatMap((x) => x.items).find((i) => i.id === 't-brew') || {}).who === 'Sam', 'two people in one position: the first one’s name');
ppl.pop();
ppl[1].in = '15:00';
gs = G();
check(who('t-handoff') === 'Riley', 'someone in after a task is due still gets it by the rule, with no “late”');
ppl[1].in = '14:00';
S.floor.date = '2026-01-18';
check(!G().some((x) => x.items.some((i) => /Sam|Riley/.test(i.who))), 'yesterday’s board gives no names');
S.floor.date = '2026-01-19';

console.log('\n7. Drafts show; no labels anywhere on Now');
ppl[1].pos = 'p-lead-am'; ppl[1].in = '15:00'; ppl[1].out = '21:00'; // the morning lead in late: a must-do with nobody, and one late
let v = await go('#now');
check(!!sec(v, 'proc:pr-open') && !!sec(v, 'proc:pr-switch') && !!sec(v, 'proc:pr-handoff'), 'the draft procedures are on Now');
check(!/\b(late|soon|needs someone|no owner|to confirm|draft|nobody)\b/i.test(v.replace(/<[^>]+>/g, ' ')) && !/class="(pill|badge)/.test(v), 'no Late, Soon, Needs someone, No owner, to confirm or Draft anywhere, and no pills or badges');
check((v.match(/class="swtag p-always"/g) || []).length === 1 && !/swtag p-(must|should|time)/.test(v), 'only the Always tag stays');
ppl[1].pos = 'p-lead-pm'; ppl[1].in = '14:00';

console.log('\n8. The screen at 10:40');
setTicks(['t1', 'sw:t-reset']);
at(10, 40);
v = await go('#now');
check(/<h2 class="sec-h">Today’s sidework<\/h2><span class="mono cnt" id="now-cnt">2 of 16 done<\/span>/.test(v), 'Today’s sidework, with a done count (As needed isn’t counted)');
let s = sec(v, 'proc:pr-open');
check(/<h3[^>]*><button class="grp-b" data-act="now-fold" data-id="proc:pr-open" aria-expanded="true" aria-controls="grp-0">/.test(s) && />Opening</.test(s) && /6:00a–7:00a/.test(s) && /0 of 5 done/.test(s) && !/g-now/.test(s) && isOpen(s), 'a folding row: the name, the times and a count; Opening is over but open');
s = sec(v, 'block:open');
check(/>Open<\/span>/.test(s) && !/g-now/.test(s) && /7:00a–11:00a/.test(s) && /1 of 3 done/.test(s) && isOpen(s) && /data-state="running"/.test(s), 'a role-list block running while a procedure runs: open, with its times and count, but no Now marker');
check(/>Midday switch<span class="g-now">Now<\/span>/.test(sec(v, 'proc:pr-switch')) && (v.match(/class="g-now"/g) || []).length === 1, 'the procedure running now has the Now marker, and it’s the only one');
check(/All done/.test(sec(v, 'proc:pr-switch')) && isOpen(sec(v, 'proc:pr-switch')), 'every item ticked: All done');
s = sec(v, 'proc:pr-handoff');
check(/4 to do/.test(s) && isShut(s) && /1:00p–3:00p/.test(s), 'a later group is folded, with N to do');
check(/When it comes up/.test(sec(v, 'needed')) && isShut(sec(v, 'needed')) && /As needed/.test(sec(v, 'needed')) && /Any time today/.test(sec(v, 'proc:')), 'As needed: folded, when it comes up');
s = sec(v, 'proc:pr-open');
check(/data-act="tick" data-id="sw:t-brew" aria-pressed="false"/.test(s) && /<span class="t-who">Sam<\/span>/.test(s), 'items are tick rows, with who');
check(/data-act="sw-how" data-id="t-brew"/.test(s) && /data-act="open-card" data-id="opening-solo"/.test(sec(v, 'block:open')), 'How opens the task’s How sheet, or a list item’s card');
check(/<li class="task done"><button class="tick" data-act="tick" data-id="t1" aria-pressed="true"/.test(sec(v, 'block:open')) && /data-id="sw:t-reset" aria-pressed="true"/.test(sec(v, 'proc:pr-switch')), 'ticks made before the update show ticked');
check(!/class="hero"|data-act="blk|class="glance|data-act="role"|data-act="pick|My jobs|Weekend morning|This block’s checklists|data-act="sw-pos|All checklists/.test(v), 'gone: the block hero and its arrows, the Floor and Count tiles, the role chips, My jobs, the weekend banner, the block’s checklists');
const notesAt = v.indexOf('id="notes-card"');
check(notesAt > v.indexOf('data-grp="needed"') && /<h2 class="sec-h">Shift notes<\/h2>/.test(v.slice(notesAt)) && /data-act="notes" data-seg="report"/.test(v.slice(notesAt)) && /data-act="notes">/.test(v.slice(notesAt)), 'the shift-notes line is at the bottom, with Note and Report');
check(/<p class="hint nc-line">1 note · report not sent yet<\/p>/.test(v), '…one line: 1 note · report not sent yet');
const setupIn = (html) => SETUP_ONLY.filter((a) => html.includes('data-act="' + a + '"')).concat(SETUP_FIELDS.filter((f) => html.includes(f + '=')));
setSetup(true); const vs = await go('#now'); setSetup(false);
check(!setupIn(v).length && !setupIn(vs).length, 'no editors on Now, in daily mode or setup mode');
S.settings.lastSync = '2026-01-01T09:00:00Z'; S.settings.lastExport = null;
check(/class="banner warn"[^>]*><strong>Last backup 18 days ago\./.test(await go('#now')), 'the 7-day backup banner stays');
S.settings.lastSync = '2026-01-19T08:00:00Z';
at(8, 0, 24);
v = await go('#now');
check(!/class="banner/.test(v) && !/Weekend morning/.test(v), 'a Saturday morning: no weekend banner');
at(10, 40);

console.log('\n9. Ticks and folds on the screen');
setTicks(['t1', 'sw:t-reset']); at(10, 40);
v = await go('#now');
mk('view').innerHTML += '<!--drawn-->';
act('tick', { id: 'sw:t-brew' });
check(S.day.ticks.includes('sw:t-brew') && mk('view').innerHTML.endsWith('<!--drawn-->'), 'a tick is kept, and changes its row in place: the screen isn’t redrawn');
act('now-fold', { id: 'proc:pr-open' });
check(isShut(sec(view(), 'proc:pr-open')), 'folding a group: it stays folded when the screen is drawn again (the minute’s redraw)');
act('tick', { id: 'sw:t-ice' });
check(isShut(sec(view(), 'proc:pr-open')) && /2 of 5 done/.test(sec(view(), 'proc:pr-open')), '…after a tick');
S.side.local.tasks.push({ id: 't-synced', name: 'Synced in from the other phone', proc: 'pr-open', freq: 'shift', prio: 'must', pos: 'p-open-a', order: 9 });
check(isShut(sec(view(), 'proc:pr-open')) && /2 of 6 done/.test(sec(view(), 'proc:pr-open')), '…and after a sync brings a new task into it');
S.side.local.tasks = S.side.local.tasks.filter((t) => t.id !== 't-synced');
act('now-fold', { id: 'proc:pr-handoff' });
check(isOpen(sec(view(), 'proc:pr-handoff')) && isOpen(sec(view(), 'proc:pr-handoff')), 'unfolding a later group: it stays open');
act('now-fold', { id: 'block:open' });
check(isShut(sec(view(), 'block:open')), 'folding the group that’s running now…');
at(11, 30); v = view();
check(isOpen(sec(v, 'block:open')), '…lasts while it runs: at 11:30 it’s over, with leftovers, so it opens again');
check(isShut(sec(v, 'proc:pr-open')), 'a fold made on an earlier group stays while it’s still over');
act('tick', { id: 't2' }); act('tick', { id: 't3' });
check(isOpen(sec(view(), 'block:open')) && /All done/.test(sec(view(), 'block:open')), 'ticking the last of an earlier group while it’s on screen doesn’t snap it shut');
act('now-fold', { id: 'proc:pr-close' });
await go('#lead'); v = await go('#now');
check(isShut(sec(v, 'block:open')) && isOpen(sec(v, 'proc:pr-close')), '…coming back to Now from another tab, it’s folded; a later group the person opened stays open');
at(6, 30, 20);
rollDay();
check(isShut(sec(view(), 'proc:pr-close')), 'a new day starts with nothing the person folded or opened');
at(10, 40);
S.day = { date: '2026-01-19', ticks: ['t1', 'sw:t-reset'], mine: [] };
S.floor = Object.assign({}, S.floor, { date: '2026-01-19', people: ppl });

console.log('\n10. Heads-up: a job due as its procedure starts (since 1.14.1)');
S.side.local.procedures.push({ id: 'pr-pm', name: 'Afternoon reset', start: '14:00', end: '15:00', owner: 'p-lead-am', checker: 'p-lead-am', order: 5 });
S.side.local.tasks.push({ id: 't-out', name: 'Station wiped on the way out', proc: 'pr-pm', due: '14:00', freq: 'shift', prio: 'always', pos: 'p-open-a', order: 1 });
at(13, 20); g = grp(G(), 'proc:pr-pm');
check(g && g.state === 'later' && !g.open && its(g) === 't-out,t4,t5' && its(grp(G(), 'proc:pr-handoff')) === 't-chairs,t-handoff', '1:20: the afternoon reset (2:00) is later and folded; it takes the Afternoon block, which starts with it, though Handoff runs then too');
at(13, 40); gs = G(); g = grp(gs, 'proc:pr-pm');
check(g.state === 'next' && g.open && grp(gs, 'proc:pr-handoff').state === 'now', '1:40: a job in it is due at 2:00, as it starts, so it’s next and open while Handoff runs');
setTicks(['sw:t-out']);
check(grp(G(), 'proc:pr-pm').open, '…and ticking that job doesn’t fold it back while it waits to start');
S.side.local.procedures = S.side.local.procedures.filter((p) => p.id !== 'pr-pm');
S.side.local.tasks = S.side.local.tasks.filter((t) => t.id !== 't-out');
S.side.local.procedures.push({ id: 'pr-mid', name: 'Late morning', start: '11:00', end: '12:00', owner: 'p-lead-am', checker: 'p-lead-am', order: 7 });
S.side.local.tasks.push({ id: 't-mid', name: 'Menu board updated', proc: 'pr-mid', due: '11:20', freq: 'shift', prio: 'must', pos: 'p-lead-am', order: 1 });
at(10, 55); g = grp(G(), 'proc:pr-mid');
check(g && g.state === 'later' && !g.open, '10:55: a job due after its procedure starts doesn’t bring it in early while other groups run');
S.side.local.procedures = S.side.local.procedures.filter((p) => p.id !== 'pr-mid');
S.side.local.tasks = S.side.local.tasks.filter((t) => t.id !== 't-mid');
setTicks(['t1', 'sw:t-reset']);
at(10, 40);

console.log('\n11. The phone’s role (More → This phone)');
S.settings.role = '';
gs = G();
check(ids(gs) === 'proc:pr-open,proc:pr-switch,proc:pr-handoff,proc:pr-close,proc:,needed' && its(grp(gs, 'proc:pr-handoff')) === 't-chairs,t-handoff', 'no role picked: sidework only');
S.settings.role = 'not-a-role';
S.book.local.lists.push({ id: 'orphan', name: 'Orphan', role: 'not-a-role', blocks: ['open'] }); S.book.local.tasks.push({ id: 't13', list: 'orphan', text: 'Stray item' });
check(!G().some((x) => x.kind === 'list') && G().every((x) => x.items.every((i) => i.tick.startsWith('sw:'))), 'a role the book doesn’t have, even with a list naming it: sidework only (More offers the book’s roles only)');
S.book.local.lists.pop(); S.book.local.tasks.pop();
S.settings.role = 'lead';
gs = G();
check(its(grp(gs, 'proc:pr-close')) === 't-lights,t9,t10' && !grp(gs, 'block:open'), 'the Lead role: its closing list sits in the Close block, under Closing');
S.settings.role = 'floor';
S.book.local.lists.push({ id: 'two-blocks', name: 'Two blocks', role: 'floor', blocks: ['dinner', 'lunch'] });
S.book.local.tasks.push({ id: 't12', list: 'two-blocks', text: 'Check the menus' });
gs = G();
check(its(grp(gs, 'block:lunch')) === 't12' && !grp(gs, 'block:dinner'), 'a list for two blocks sits in the first of them, once');
S.book.local.lists.pop(); S.book.local.tasks.pop();
v = await go('#more');
const sel = (/<select id="st-role" data-setting="role">([\s\S]*?)<\/select>/.exec(v) || [])[1] || '';
check(/<option value="">None: sidework only<\/option>/.test(sel) && /<option value="floor" selected>Server<\/option>/.test(sel) && /<option value="lead">Lead<\/option>/.test(sel), 'More → This phone picks the role: None, or each role with a list for Now');
for (const fn of app.inputs) { try { if (fn(fake({ setting: 'role' }, { value: 'lead', id: 'st-role' }), { type: 'change' })) break; } catch (e) { /* the page is fake */ } }
check(S.settings.role === 'lead' && /t9/.test(its(grp(G(), 'proc:pr-close'))), 'picking one there changes what Now shows');
check(!/st-jobs|My jobs on Now/.test(await go('#more')), 'My jobs’ setting is gone with My jobs');
S.settings.role = 'floor';

console.log('\n12. A procedure with no set time');
S.side.local.procedures.push({ id: 'pr-rot', name: 'Odd jobs', order: 6 });
S.side.local.tasks.push({ id: 't-rot', name: 'Polish the brass', proc: 'pr-rot', freq: 'shift', prio: 'must', pos: 'p-lead-am', order: 1 });
gs = G(); g = grp(gs, 'proc:pr-rot');
check(g && g.start === null && g.state === 'later' && !g.open && ids(gs).endsWith('proc:pr-rot,proc:,needed'), 'its own group after the timed ones, before As needed, folded');
S.side.local.procedures.pop(); S.side.local.tasks.pop();

console.log('\n13. Markup in every name shows as text');
const MARK = '<img/src=x/onerror=alert(1)>'; // no spaces: a person's first name is their name up to the first space
const W0 = JSON.stringify(S.side.local), B0 = JSON.stringify(S.book.local), F0 = JSON.stringify(S.floor);
S.side.local.procedures.forEach((p) => { p.name += MARK; });
S.side.local.tasks.forEach((t) => { t.name += MARK; });
S.side.local.positions.forEach((p) => { p.name += MARK; });
S.book.local.day.blocks.forEach((b) => { b.name += MARK; });
S.book.local.tasks.forEach((t) => { t.text += MARK; });
S.floor.people.forEach((p) => { p.name = MARK + ' ' + p.name; });
gs = G();
check(grp(gs, 'proc:pr-open').name === 'Opening' + MARK && grp(gs, 'proc:pr-open').items[0].who === MARK, 'today() hands names over as they are (the first name here is the markup): escaping is the screen’s job');
at(6, 30); v = await go('#now');
check(!v.includes(MARK) && (v.match(/&lt;img\/src=x\/onerror=alert\(1\)&gt;/g) || []).length >= 12, 'on the screen, every procedure, block, task, item, position and person’s name shows the markup as text');
at(10, 40);
S.side.local = JSON.parse(W0); S.book.local = JSON.parse(B0); S.floor = JSON.parse(F0);

console.log('\n14. today() only reads');
const before = JSON.stringify([S.day, S.floor, S.settings, S.side, S.book]);
for (const [h, m, d] of [[5, 30, 19], [10, 40, 19], [23, 59, 19], [0, 1, 20]]) { at(h, m, d); G(); }
check(JSON.stringify([S.day, S.floor, S.settings, S.side, S.book]) === before, 'nothing on the phone changes, at any hour');
check(typeof td.today === 'function' && G().length > 0 && td.today(new Date(2026, 0, 19, 6, 30), { positions: [], procedures: [], tasks: [], lineups: [] }).every((x) => x.kind === 'list'), 'another plan can be passed in (with none, only the role list shows)');

console.log('\n15. After the last block, and the date rolling over');
setTicks(['t1', 'sw:t-reset', 'sw:t-brew']);
at(23, 59);
gs = G();
check(gs.filter((x) => x.start != null).every((x) => x.state === 'past') && /t-chairs/.test(gs.map(its).join()) && grp(gs, 'proc:pr-open').done === 1, '11:59 at night: still Monday’s list, every group over, the ticks still there');
v = await go('#now');
check(/3 of 16 done/.test(v) && isOpen(sec(v, 'proc:pr-close')), '…on the screen too, with Closing’s leftovers open');
at(0, 1, 20);
gs = G();
check(gs.every((x) => x.done === 0) && /t-shelves/.test(gs.map(its).join()) && !/t-chairs/.test(gs.map(its).join()) && grp(gs, 'proc:pr-open').state === 'next', '12:01, Tuesday: Tuesday’s list, nothing ticked, Opening next (before the phone rolls the day over)');
rollDay();
check(S.day.date === '2026-01-20' && !S.day.ticks.length && /0 of 16 done/.test(await go('#now')), '…and once it does, the same: a fresh day');

console.log('\n16. A book shaped like the real one: one group says Now');
// Nine blocks through the day, and a role list with an item in every one of them (a lead's list is like that).
// Shift change runs over the Afternoon block, and Closing starts at 7:00 inside Dinner (4:00 to 7:30).
const B1 = JSON.stringify(S.book.local), W1 = JSON.stringify(S.side.local), role1 = S.settings.role;
const BL = [['b-open', 'Open', '06:00'], ['b-bfast', 'Breakfast', '07:00'], ['b-morn', 'Mid-morning', '09:30'], ['b-turn', 'Switch', '10:30'], ['b-lunch', 'Lunch', '11:00'],
  ['b-hand', 'Handover', '13:00'], ['b-aft', 'Afternoon', '14:00'], ['b-dinner', 'Dinner', '16:00'], ['b-close', 'Close', '19:30']];
S.book.local.day = { end: '21:00', pmStart: '13:00', blocks: BL.map(([id, name, start]) => ({ id, name, start })) };
S.book.local.lists = S.book.local.lists.filter((l) => l.role !== 'lead').concat([{ id: 'duties', name: 'Duties', role: 'lead', byBlock: true }]);
S.book.local.tasks = S.book.local.tasks.concat(BL.map(([id, name]) => ({ id: 'k-' + id, list: 'duties', block: id, text: 'Walk the room (' + name + ')' })));
S.side.local.procedures = [['pr-o', 'Opening', '06:00', '07:00'], ['pr-sw', 'Midday switch', '10:30', '11:00'], ['pr-sc', 'Shift change', '13:00', '15:00'], ['pr-cl', 'Closing', '19:00', '21:00']]
  .map(([id, name, start, end], i) => ({ id, name, start, end, owner: 'p-lead-am', checker: 'p-lead-pm', order: i + 1 }));
S.side.local.tasks = S.side.local.procedures.map((p, i) => ({ id: 't-' + p.id, name: 'Sidework for ' + p.name, proc: p.id, freq: 'shift', prio: 'must', pos: 'p-lead-am', order: i + 1 }));
S.settings.role = 'lead';
setTicks([]);
const st = (gs2, id) => { const x = grp(gs2, id); return x ? x.state + (x.open ? '+' : '-') : 'none'; };
const nows = (gs2) => gs2.filter((x) => x.state === 'now');
at(5, 30); gs = G();
check(ids(gs) === 'proc:pr-o,block:b-bfast,block:b-morn,proc:pr-sw,block:b-lunch,proc:pr-sc,block:b-aft,block:b-dinner,proc:pr-cl', 'the groups: each procedure with the block it takes, then the blocks no procedure takes (' + ids(gs) + ')');
check(st(gs, 'proc:pr-o') === 'next+' && !nows(gs).length, '5:30, before anything: Opening is next and open');
at(19, 10); gs = G();
check(st(gs, 'proc:pr-cl') === 'now+' && nows(gs).length === 1, '7:10pm: Closing (7:00 to 9:00) is the one group that’s now');
check(st(gs, 'block:b-dinner') === 'running+', '…Dinner (4:00 to 7:30) runs too: it stays open, its items current, but isn’t now');
v = await go('#now');
check((v.match(/class="g-now"/g) || []).length === 1 && /g-now/.test(sec(v, 'proc:pr-cl')) && isOpen(sec(v, 'block:b-dinner')) && !/g-now/.test(sec(v, 'block:b-dinner')), '…on the screen: one Now marker, on Closing; Dinner open without one');
at(13, 30); gs = G();
check(st(gs, 'proc:pr-sc') === 'now+' && nows(gs).length === 1 && st(gs, 'block:b-aft') === 'later-' && st(gs, 'block:b-lunch') === 'past+', '1:30pm: Shift change is now; Afternoon (2:00) is folded until it starts; Lunch is over, open with its leftovers');
check((await go('#now')).match(/class="g-now"/g).length === 1, '…one Now marker on the screen');
at(14, 30); gs = G();
check(st(gs, 'proc:pr-sc') === 'now+' && st(gs, 'block:b-aft') === 'running+' && nows(gs).length === 1, '2:30pm: Shift change runs over Afternoon: Shift change is now, Afternoon open but not now');
check((await go('#now')).match(/class="g-now"/g).length === 1, '…one Now marker on the screen');
at(16, 30); gs = G();
check(st(gs, 'block:b-dinner') === 'now+' && nows(gs).length === 1, '4:30pm, no procedure running: Dinner, the block running, is now');
check(st(gs, 'proc:pr-cl') === 'next+', '…and Closing, the next procedure, opens as next while Dinner runs');
at(11, 30); gs = G();
check(st(gs, 'block:b-lunch') === 'now+' && st(gs, 'proc:pr-sc') === 'next+' && st(gs, 'block:b-aft') === 'later-', '11:30: Lunch is now, Shift change is next and open, Afternoon (a block, not a procedure) stays folded');
at(8, 0); gs = G();
check(st(gs, 'block:b-bfast') === 'now+' && st(gs, 'proc:pr-sw') === 'next+' && gs.filter((x) => x.state === 'next').length === 1, '8:00: Breakfast is now and the midday switch is next: one next, a procedure');
at(21, 30); gs = G();
check(gs.every((x) => x.state === 'past') && !nows(gs).length, '9:30pm: everything is over');
const bad = [];
for (let m = 0; m < 24 * 60; m += 5) {
  at(Math.floor(m / 60), m % 60); const g2 = G(), n2 = nows(g2), on = g2.filter((x) => x.start != null && x.start <= m && m < x.end), procOn = on.some((x) => x.kind === 'proc');
  if (n2.length > 1 || (on.length && n2.length !== 1) || (procOn && n2[0].kind !== 'proc') || on.some((x) => !x.open) || g2.filter((x) => x.state === 'next').some((x) => x.kind !== 'proc')) bad.push(Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ' ' + states(g2));
}
check(!bad.length, 'every five minutes of the day: one group is now whenever any runs, a procedure when one runs, every running group is open, and only procedures are next' + (bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''));
at(16, 30); view();
act('now-fold', { id: 'block:b-dinner' });
check(isShut(sec(view(), 'block:b-dinner')), 'folding Dinner while it’s now…');
at(19, 10);
check(isShut(sec(view(), 'block:b-dinner')), '…it stays folded when Closing starts inside it: it’s still running');
at(19, 30);
check(isOpen(sec(view(), 'block:b-dinner')), '…and once it’s over, with leftovers, it opens again');
S.side.local.procedures.push({ id: 'pr-x', name: 'Overlap', start: '18:45', end: '19:15', owner: 'p-lead-am', checker: 'p-lead-pm', order: 9 });
S.side.local.tasks.push({ id: 't-pr-x', name: 'Sidework for overlap', proc: 'pr-x', freq: 'shift', prio: 'must', pos: 'p-lead-am', order: 9 });
at(19, 10); gs = G();
check(st(gs, 'proc:pr-cl') === 'now+' && st(gs, 'proc:pr-x') === 'running+' && nows(gs).length === 1, 'two procedures at once: the one that started last is now, the other stays open');
S.book.local = JSON.parse(B1); S.side.local = JSON.parse(W1); S.settings.role = role1;
setTicks(['t1', 'sw:t-reset']);
at(10, 40);

check(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
T.done();
