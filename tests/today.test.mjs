// Now (js/today.js and js/views/now.js, since 1.23), on the made-up book, with the clock fixed at a Monday on the
// phone's own calendar. today() gives the one time block that's on with the checks of this phone's role (the lead's
// unless another is picked), the any-time checks, and the earlier blocks with what's left in them. The screen: Note
// and Order at the top, that block, one line for what's left from earlier that opens to the items, one line for an
// earlier shift's notes, and nothing else: no later block, no job from the assignment sheet, and nothing of the
// sidework plan. Also the quick view's next check, and the role in More. run-all runs it in three time zones. Ticks
// changing the counts in place, and ordering from the pad, are in now-phone.py (real Chrome).
import path from 'node:path';
import { makePhone, outDir, checker } from './lib/phone.mjs';
import { fullPhone } from './lib/fixtures.mjs';

const T = checker();
const check = T.check;

/* A fixed clock: Monday 19 January 2026, local time. at(h, m, day) moves it within January 2026. */
const RealDate = Date;
let NOW = new RealDate(2026, 0, 19, 10, 40).getTime();
const at = (h, m, d = 19) => { NOW = new RealDate(2026, 0, d, h, m).getTime(); };
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };

const els = {}, handlers = {}, focused = [];
const mk = (id) => (els[id] = els[id] || { id, innerHTML: '', textContent: '', value: '', checked: false, dataset: {}, style: { setProperty() {} }, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, focus() { focused.push(id); }, scrollIntoView() {}, remove() {}, appendChild() {}, querySelector: () => null, querySelectorAll: () => [], closest: () => null, addEventListener() {} });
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

const seed = fullPhone({ clash: false }); // the Server role is picked, and the shift has one note
globalThis.__mem_Today = seed;
const dir = makePhone('Today', outDir());
const errors = [];
console.error = (...a) => { errors.push(a.map(String).join(' ')); };
await import(path.join(dir, 'js/main.js'));
await new Promise((r) => setTimeout(r, 200));
const { app } = await import(path.join(dir, 'js/app.js'));
const { S, rollDay } = await import(path.join(dir, 'js/state.js'));
const { setSetup, SETUP_ONLY, SETUP_FIELDS } = await import(path.join(dir, 'js/mode.js'));
const { closeSheet } = await import(path.join(dir, 'js/ui.js'));
const { orderList, setFlag } = await import(path.join(dir, 'js/stock.js'));
const td = await import(path.join(dir, 'js/today.js'));

const fake = (data, extra) => Object.assign({ dataset: data || {}, disabled: false, innerHTML: '', textContent: '', value: '', type: 'text', checked: false, id: '', classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, focus() {} }, extra || {});
const act = (a, data) => app.acts[a](fake(data));
const go = async (h) => { location.hash = h; await new Promise((r) => setTimeout(r, 5)); app.renderView(); return mk('view').innerHTML; };
const view = () => { app.renderView(); return mk('view').innerHTML; };
const N = () => td.today(new Date());
const ids = (g) => (g ? g.items.map((i) => i.id).join() : '');
const early = (n) => n.earlier.map((g) => g.id + ':' + ids(g)).join(' ');
const setTicks = (list) => { S.day = { date: '2026-01-19', ticks: list.slice(), mine: [] }; };
const text = (v) => v.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
/* The current block's own part of the screen, and the leftovers' part. */
const blk = (v) => { const i = v.indexOf('<section class="now-blk"'); return i < 0 ? '' : v.slice(i, v.indexOf('</section>', i)); };
const left = (v) => { const i = v.indexOf('data-id="left"'); return i < 0 ? '' : v.slice(v.lastIndexOf('<section', i), v.indexOf('</section>', i)); };
const isOpen = (s) => /aria-expanded="true"/.test(s) && !/id="now-left" hidden/.test(s);
const isShut = (s) => /aria-expanded="false"/.test(s) && /id="now-left" hidden/.test(s);
const ticksIn = (s) => Array.from(s.matchAll(/data-act="tick" data-id="([^"]*)"/g)).map((m) => m[1]).join();

console.log('\n1. The one block that’s on, through a day (the Server role)');
setTicks([]);
at(10, 40); let n = N();
check(n.when === 'now' && n.block.id === 'open' && ids(n.block) === 't1,t2,t3' && !n.earlier.length && n.left === 0, '10:40: the Open block, its three checks, nothing earlier');
check(Object.keys(n).join() === 'block,when,any,earlier,left' && Object.keys(n.block).join() === 'id,name,start,end,items' && Object.keys(n.block.items[0]).join() === 'id,text,card,done', 'the shape: { block: { id, name, start, end, items }, when, any, earlier, left }, an item { id, text, card, done }');
check(n.block.name === 'Open' && n.block.start === 420 && n.block.end === 660 && n.block.items[1].text === 'Coffee brewing' && n.block.items[1].card === 'opening-solo' && n.block.items[0].card === '', 'its name, its times in minutes, and each check’s words and How-to card');
at(6, 30); n = N();
check(n.when === 'before' && n.block.id === 'open' && !n.earlier.length, '6:30, before the first block: the first block, waiting');
at(11, 0); n = N();
check(n.when === 'now' && n.block.id === 'lunch' && !n.block.items.length && early(n) === 'open:t1,t2,t3' && n.left === 3, '11:00 on the dot: Lunch, with nothing to check, and Open’s three left from earlier');
at(15, 0); n = N();
check(n.block.id === 'pm' && ids(n.block) === 't4,t5' && early(n) === 'open:t1,t2,t3', '3:00: Afternoon, its two from the list that goes by block');
at(20, 30); n = N();
check(n.block.id === 'close' && ids(n.block) === 't6' && early(n) === 'open:t1,t2,t3 pm:t4,t5' && n.left === 5, '8:30: Close, and what’s left from two earlier blocks, in the day’s order');
for (const [h, m] of [[21, 0], [23, 59]]) { at(h, m); n = N(); check(n.when === 'after' && n.block.id === 'close' && ids(n.block) === 't6' && n.left === 5, h + ':' + String(m).padStart(2, '0') + ', after the last block: Close stays up, because closing runs late'); }
at(0, 1, 20); n = N();
check(n.when === 'before' && n.block.id === 'open' && !n.earlier.length && n.left === 0, '12:01 the next day: the first block again, nothing left over');
check(!/t(7|8|11)\b/.test([6, 8, 12, 15, 18, 20, 22].map((h) => { at(h, 30); const x = N(); return ids(x.block) + early(x); }).join()), 'the standards list and a draft list never show');

console.log('\n2. Whose checks: the lead’s, unless another role is picked');
at(20, 30);
S.settings.role = '';
check(td.nowRole() === 'lead' && ids(N().block) === 't9,t10' && !N().earlier.length, 'no role picked: the lead’s');
S.settings.role = 'lead'; check(ids(N().block) === 't9,t10', 'the lead role picked: the same');
S.settings.role = 'floor'; check(td.nowRole() === 'floor' && ids(N().block) === 't6', 'another role with a list for Now: that role’s');
const drafted = S.book.local.lists.filter((l) => l.role === 'floor' && !l.standards); const was = drafted.map((l) => l.draft);
drafted.forEach((l) => { l.draft = true; });
check(td.nowRole() === 'lead' && ids(N().block) === 't9,t10' && td.nowRoles().map((r) => r.id).join() === 'lead', 'every list of the picked role retired as a draft: back to the lead’s, not an empty screen');
drafted.forEach((l, i) => { if (was[i]) l.draft = was[i]; else delete l.draft; });
S.book.local.lists.push({ id: 'orphan', name: 'Orphan', role: 'gone', blocks: ['close'] }); S.book.local.tasks.push({ id: 't13', list: 'orphan', text: 'Stray item' });
S.settings.role = 'gone'; check(td.nowRole() === 'lead' && !/t13/.test(ids(N().block)), 'a role the book doesn’t have, even with a list naming it: the lead’s');
S.book.local.lists.pop(); S.book.local.tasks.pop();
const roles0 = S.book.local.roles; S.book.local.roles = [{ id: 'floor', name: 'Server' }]; S.settings.role = '';
check(td.nowRole() === '' && !N().block.items.length, 'no lead role in the book and none picked: nobody’s');
check(/No checks to show yet/.test(text(await go('#now'))) && /data-act="notes"/.test(view()), '…the screen says so, and Note still works');
S.book.local.roles = roles0; S.settings.role = 'floor';

console.log('\n3. A check with no block shows all day, so none goes missing');
S.book.local.tasks.push({ id: 'x1', list: 'side-work', block: 'gone', text: 'Its block was deleted' }, { id: 'x2', list: 'side-work', text: 'Never had one' });
S.book.local.lists.push({ id: 'loose', name: 'Loose', role: 'floor', blocks: [] }); S.book.local.tasks.push({ id: 'x3', list: 'loose', text: 'A list with no time' });
check([5, 10, 15, 22].every((h) => { at(h, 0); return N().any.map((i) => i.id).join() === 'x1,x2,x3'; }), 'an item whose block is gone, one that never had one, and a list with no blocks: any-time checks, at every hour');
at(10, 40); let v = await go('#now');
check(/>Any time today</.test(v) && v.indexOf('data-id="x1"') > v.indexOf('data-id="t3"') && !/data-id="x1"/.test(blk(v)), '…under Any time today, after the block');
S.book.local.lists.push({ id: 'two-blocks', name: 'Two blocks', role: 'floor', blocks: ['dinner', 'lunch'] }); S.book.local.tasks.push({ id: 'x4', list: 'two-blocks', text: 'Check the menus' });
at(12, 0); check(ids(N().block) === 'x4', 'a list for two blocks sits in the first of them…');
at(17, 0); check(!ids(N().block) && /lunch:x4/.test(early(N())), '…once');
S.book.local.lists.splice(-2, 2); S.book.local.tasks.splice(-4, 4);

console.log('\n4. Ticks');
setTicks(['t1', 't4', 'sw:t-brew', 'a1']);
at(15, 0); n = N();
check(n.block.items.map((i) => i.done).join() === 'true,false' && n.left === 2, 'an item ticks by its own id; one ticked earlier isn’t left over; a tick for anything else changes nothing');
S.day.date = '2026-01-18';
check(N().block.items.every((i) => !i.done) && N().left === 3, 'yesterday’s ticks never count today, even before the day rolls over');
S.day.date = '2026-01-19';
const before = JSON.stringify([S.day, S.floor, S.settings, S.side, S.book]);
for (const [h, m, d] of [[5, 30, 19], [10, 40, 19], [23, 59, 19], [0, 1, 20]]) { at(h, m, d); N(); }
check(JSON.stringify([S.day, S.floor, S.settings, S.side, S.book]) === before, 'today() only reads: nothing on the phone changes, at any hour');
const day0 = S.book.local.day; S.book.local.day = {};
check(N().block === null && N().when === '' && N().any.length === 6, 'a book with no blocks: no block, and every check is an any-time one'); S.book.local.day = day0;

console.log('\n5. The screen at 3:00');
setTicks(['t1', 't4']); at(15, 0);
S.shift.key = '2026-01-19|PM'; S.shift.notes = [{ id: 'n1', t: '14:15', tag: '86', text: 'Out of oat milk' }]; S.shift.held = [];
v = await go('#now');
const order = ['data-act="notes"', 'data-act="now-order"', 'data-act="now-crew"', 'class="now-blk"', 'data-id="left"'].map((x) => v.indexOf(x));
check(order.every((x, i) => x >= 0 && (!i || x > order[i - 1])), 'from the top: Note, Order, Crew, the block that’s on, then what’s left from earlier');
check(/<b>Note<\/b><span class="na-l">1 note · not sent<\/span>/.test(v) && /<b>Order<\/b><span class="na-l">1 on the list<\/span>/.test(v), 'Note says how many notes there are and that they aren’t sent; Order, how many are on the list');
let s = blk(v);
check(/<section class="now-blk" data-when="now"><div class="row-h"><h2 class="sec-h">Afternoon<\/h2><span class="mono cnt" id="now-cnt">1 of 2 done<\/span>/.test(s) && /2:00p–4:30p/.test(s) && ticksIn(s) === 't4,t5', 'the block: its name, its times, how many are done, and only its own checks');
check(/<li class="task done" data-tid="t4"><button class="tick" data-act="tick" data-id="t4" aria-pressed="true">/.test(s) && /data-id="t5" aria-pressed="false"/.test(s), '…the ticked one ticked');
check((v.match(/<section class="now-blk"/g) || []).length === 1 && !/>Open<|>Lunch<|>Dinner<|>Close</.test(v.slice(0, v.indexOf('data-id="left"'))) && !/data-id="t6"/.test(v), 'no other block, and nothing from later');
s = left(v);
check(/<span class="g-left" id="now-left-n">2 left from earlier<\/span>/.test(s) && isShut(s) && ticksIn(s) === 't2,t3', 'one line, folded: 2 left from earlier, only the ones not done');
check(!/class="(hero|swtag|badge|pill|banner)|g-now|\b(late|soon|needs someone|overdue)\b/i.test(v), 'no hero panel, no tags, badges or flags, and no banner');
check(!/data-act="notes" data-seg|class="nc-held"/.test(v), 'no line for earlier notes when there are none');
const setupIn = (html) => SETUP_ONLY.filter((a) => html.includes('data-act="' + a + '"')).concat(SETUP_FIELDS.filter((f) => html.includes(f + '=')));
setSetup(true); const vs = await go('#now'); setSetup(false);
check(!setupIn(v).length && !setupIn(vs).length && blk(vs) === blk(v), 'no editors, in daily mode or setup mode');
at(10, 40); v = view();
check(/data-act="open-card" data-id="opening-solo"/.test(blk(v)) && !/id="now-left"/.test(v), 'How opens the check’s card; with nothing left from earlier, no line');
setTicks(['t1', 't2', 't3']); check(/id="now-cnt">All done</.test(view()), 'every check ticked: All done');
at(6, 30); check(/Starts at 7:00a/.test(blk(view())) && /data-when="before"/.test(blk(view())), 'before the day starts: the first block, and when it starts');
at(21, 30); check(/>Close</.test(blk(view())) && /data-when="after"/.test(blk(view())), 'after it ends: Close, still there');
at(11, 30); check(/>Lunch</.test(blk(view())) && /Nothing to check in this block/.test(blk(view())), 'a block with no checks says so');
S.settings.lastSync = '2026-01-01T09:00:00Z'; S.settings.lastExport = null;
check(/^<h1[^>]*>Now<\/h1><button class="banner warn"[^>]*><strong>Last backup 18 days ago\./.test(await go('#now')), 'the 7-day backup banner stays, on top');
S.settings.lastSync = '2026-01-19T08:00:00Z';

console.log('\n6. Nothing of the sidework plan, or of the assignment sheet');
setTicks([]); S.floor.people.forEach((p, i) => { p.pos = ['p-open-a', 'p-server-am'][i]; });
const own = new Set(S.book.local.tasks.map((t) => t.text)); // a word both the plan and a checklist have proves nothing
const planWords = [].concat(S.side.local.procedures, S.side.local.tasks, S.side.local.positions).map((x) => x.name).filter((x) => !own.has(x));
const jobs = S.book.local.assignments.map((a) => a.text), seen = [];
for (const role of ['floor', 'lead']) for (let h = 0; h < 24; h++) { S.settings.role = role; at(h, 45); const t = text(view()); seen.push(...planWords.concat(jobs, ['As needed', 'Sam', 'Riley']).filter((w) => t.includes(w)).map((w) => h + ':45 ' + w)); }
check(planWords.length > 15 && !seen.length, 'at every hour, for both roles: no procedure, task, position or job, and nobody’s name while no break is scheduled (Crew’s line: crew.test.mjs)' + (seen.length ? ': ' + seen.slice(0, 4).join(' | ') : ''));
S.settings.role = 'floor'; S.floor.people.forEach((p) => { delete p.pos; });

console.log('\n7. What’s left from earlier: a line that opens to the items');
setTicks([]); at(15, 0); await go('#more'); v = await go('#now');
check(isShut(left(v)) && /3 left from earlier/.test(left(v)), 'folded to start');
act('now-fold', { id: 'left' }); v = view(); s = left(v);
check(isOpen(s) && /<h3 class="e-proc">Open · <span class="mono">7:00a–11:00a<\/span><\/h3>/.test(s) && ticksIn(s) === 't1,t2,t3', 'a tap opens it: the items, under their block’s name and times');
mk('view').innerHTML += '<!--drawn-->';
act('tick', { id: 't2' });
check(S.day.ticks.join() === 't2' && mk('view').innerHTML.endsWith('<!--drawn-->'), 'a tick is kept, and the screen isn’t redrawn');
s = left(view());
check(isOpen(s) && ticksIn(s) === 't1,t2,t3' && /2 left from earlier/.test(s), '…and when it is (the minute, a sync), the ticked one stays where it was and the line says 2');
at(16, 30); s = left(view());
check(isOpen(s) && ticksIn(s) === 't1,t2,t3,t4,t5' && /4 left from earlier/.test(s) && />Dinner</.test(blk(view())), 'the next block starts: what the last one left joins it, still open');
await go('#more'); s = left(await go('#now'));
check(isOpen(s) && ticksIn(s) === 't1,t3,t4,t5', 'back from another tab: still open, without the ticked one');
act('now-fold', { id: 'left' }); check(isShut(left(view())), 'a tap folds it again');
['t1', 't3', 't4'].forEach((id) => act('tick', { id })); check(/1 left from earlier/.test(left(view())), 'one left');
act('now-fold', { id: 'left' }); act('tick', { id: 't5' }); v = view();
check(/Nothing left from earlier/.test(left(v)) && isOpen(left(v)), 'the last one ticked while it’s open: it says so, and doesn’t vanish under your thumb');
act('now-fold', { id: 'left' }); check(!left(view()), 'folded, or back on Now later: the line is gone');
at(20, 0); S.day.ticks = S.day.ticks.filter((x) => x !== 't5'); check(isShut(left(view())), 'when something is left again, it starts folded');
act('now-fold', { id: 'left' }); at(20, 0, 20); rollDay(); check(isShut(left(view())) && /5 left/.test(left(view())), 'a new day starts folded, with nothing ticked');

console.log('\n8. Note and Order');
at(15, 0); setTicks([]); S.shift.key = '2026-01-19|PM'; S.shift.notes = []; S.shift.sentAt = null; S.shift.held = [];
check(/<b>Note<\/b><span class="na-l">Jot it down</.test(await go('#now')), 'no notes yet: Jot it down');
S.shift.notes = [{ id: 'a', t: '14:00', tag: 'next', text: 'x' }, { id: 'b', t: '14:05', tag: 'next', text: 'y' }]; S.shift.sentAt = '14:30';
check(/2 notes · sent</.test(view()), 'sent: 2 notes · sent');
act('notes', {}); check(/id="note-text"/.test(mk('sheet-root').innerHTML) && /data-act="notes-seg" data-id="report"/.test(mk('sheet-root').innerHTML), 'Note opens the notes, with Report one tap inside');
closeSheet(true);
S.shift.held = [{ key: '2026-01-18|PM', notes: [{ id: 'h', t: '20:00', tag: 'next', text: 'z' }], f: {}, sentAt: null }];
v = view(); check(/<button class="nc-held" data-act="notes" data-seg="earlier">Notes from PM · [^<]*18[^<]* not sent yet<\/button>$/.test(v), 'an earlier shift’s notes that never went out: one line, last on the screen');
S.shift.held.push({ key: '2026-01-19|AM', notes: [{ id: 'h2', t: '09:00', tag: 'next', text: 'w' }], f: {}, sentAt: null });
check(/Notes from 2 earlier shifts not sent yet/.test(view()), '…and still one line for two shifts'); S.shift.held = [];
orderList().forEach((o) => setFlag(o.l.id, false)); check(/<b>Order<\/b><span class="na-l">Start a list</.test(view()), 'an empty order list: Start a list');
app.route = { tab: 'now', sub: '', id: '' }; await go('#count'); app.inputs.some((fn) => fn(fake({ search: 'ord' }, { value: 'zzz' }), { type: 'input' }));
await go('#now'); focused.length = 0; act('now-order', {}); await new Promise((r) => setTimeout(r, 90)); v = mk('view').innerHTML;
check(location.hash === '#count' && /id="po-list"/.test(v) && !focused.includes('ord-q'), 'Order goes to the order pad, without opening the keyboard');
check(/id="ord-q"[^>]* value=""/.test(v) && /data-act="ord-usual"/.test(v), '…with an old search cleared');
const inv0 = S.inv; S.inv = { base: null, local: null, sha: null, syncedAt: null };
v = await go('#now'); check(!/now-order/.test(v) && /data-act="notes"/.test(v), 'no inventory on this phone: no Order button'); check(/data-act="now-crew"/.test(v), '…and Crew is still there'); S.inv = inv0;

console.log('\n9. A book shaped like the real one: nine blocks, a lead’s list with checks in every one');
const B1 = JSON.stringify(S.book.local), role1 = S.settings.role;
const BL = [['b-open', 'Open', '06:00'], ['b-bfast', 'Breakfast', '07:00'], ['b-morn', 'Mid-morning', '09:30'], ['b-turn', 'Switch', '10:30'], ['b-lunch', 'Lunch', '11:00'],
  ['b-hand', 'Handover', '13:00'], ['b-aft', 'Afternoon', '14:00'], ['b-dinner', 'Dinner', '16:00'], ['b-close', 'Close', '19:30']];
S.book.local.day = { end: '21:00', pmStart: '13:00', blocks: BL.map(([id, name, start]) => ({ id, name, start })) };
S.book.local.lists = S.book.local.lists.filter((l) => l.role !== 'lead').concat([{ id: 'duties', name: 'Duties', role: 'lead', byBlock: true }]);
S.book.local.tasks = S.book.local.tasks.concat(BL.flatMap(([id, name], i) => Array.from({ length: 1 + i % 3 }, (_, k) => ({ id: id + k, list: 'duties', block: id, text: 'Walk the room (' + name + ' ' + k + ')' }))));
S.settings.role = ''; setTicks([]);
const bad = [], mins = (x) => +x.slice(0, 2) * 60 + +x.slice(3);
for (let m = 0; m < 24 * 60; m += 5) {
  at(Math.floor(m / 60), m % 60); n = N();
  const i = Math.max(0, BL.filter((b) => mins(b[2]) <= m).length - 1), want = BL[i][0], when = m < 360 ? 'before' : m >= 1260 ? 'after' : 'now';
  if (n.block.id !== want || n.when !== when || n.earlier.map((g) => g.id).join() !== BL.slice(0, i).map((b) => b[0]).join() || n.left !== n.earlier.reduce((a, g) => a + g.items.length, 0) || !n.block.items.length || n.any.length) bad.push(Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ' ' + n.block.id);
}
check(!bad.length, 'every five minutes of the day: the right block, everything before it (and nothing after) under earlier' + (bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''));
at(8, 0); v = await go('#now');
check(/>Breakfast</.test(blk(v)) && ticksIn(blk(v)) === 'b-bfast0,b-bfast1' && /1 left from earlier/.test(left(v)), 'someone in at 8:00: Breakfast, and one line for what the opening left');
S.book.local = JSON.parse(B1); S.settings.role = role1;

console.log('\n10. The role, in More → This phone');
v = await go('#more');
const sel = (h) => (/<select id="st-role" data-setting="role">([\s\S]*?)<\/select>/.exec(h) || [])[1] || '';
check(/<option value="floor" selected>Server<\/option>/.test(sel(v)) && /<option value="lead">Lead<\/option>/.test(sel(v)) && !/None|sidework/i.test(sel(v)), 'each role with a list for Now, the picked one selected; there’s no None');
for (const fn of app.inputs) { try { if (fn(fake({ setting: 'role' }, { value: 'lead', id: 'st-role' }), { type: 'change' })) break; } catch (e) { /* the page is fake */ } }
at(20, 30); check(S.settings.role === 'lead' && ids(N().block) === 't9,t10', 'picking one changes what Now shows');
S.settings.role = ''; check(/<option value="lead" selected>/.test(sel(await go('#more'))), 'nothing picked: it shows the lead’s as the one in use');
S.settings.role = 'floor';

console.log('\n11. The quick view’s next check is Now’s');
setTicks(['t4']); at(15, 0); v = await go('#quick');
check(/data-act="tick" data-id="t5" data-quick="1"/.test(v) && /Server · 1 left · tap when done/.test(v), 'the first one not done in the block that’s on');
S.settings.role = ''; at(20, 30); v = await go('#quick');
check(/data-id="t9" data-quick="1"/.test(v) && /Lead · 2 left/.test(v), 'no role picked: the lead’s');
at(12, 0); check(/All caught up/.test(await go('#quick')), 'nothing to check in this block: All caught up');
S.settings.role = 'floor';

console.log('\n12. Markup in every word shows as text');
const MARK = '<img src=x onerror=alert(1)>', B0 = JSON.stringify(S.book.local);
S.book.local.day.blocks.forEach((b) => { b.name += MARK; }); S.book.local.tasks.forEach((t) => { t.text += MARK; }); S.book.local.roles.forEach((r) => { r.name += MARK; });
S.book.local.tasks.push({ id: 'x"' + MARK, list: 'side-work', text: 'Any ' + MARK });
setTicks([]); at(15, 0); check(N().block.name === 'Afternoon' + MARK, 'today() hands words over as they are: escaping is the screen’s job');
await go('#now'); if (!isOpen(left(view()))) act('now-fold', { id: 'left' }); v = view();
check(!v.includes('<img') && (v.match(/&lt;img src=x onerror=alert\(1\)&gt;/g) || []).length >= 8, 'on the screen: the block, its checks, what’s left from earlier and an any-time check');
check(!(await go('#quick')).includes('<img') && !(await go('#more')).includes('<img'), 'in the quick view and More too');
S.book.local = JSON.parse(B0);

check(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
T.done();
