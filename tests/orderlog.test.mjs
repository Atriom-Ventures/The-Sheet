// The order log (js/orderlog.js): the numbers behind Buy again, History and the item page, worked out
// from the orders filed in counts.json. All made up: the sample inventory in tests/fixtures and orders
// from orderHistory in tests/lib/fixtures.mjs. run-all runs this in three time zones, like sync: an
// order's day is the phone's own day when it was filed, never the UTC one.
import path from 'node:path';
import { makePhone, checker } from './lib/phone.mjs';
import { invPhone, fixture, orderHistory } from './lib/fixtures.mjs';

const T = checker();
const check = T.check;

/* ---------- browser stubs ---------- */
const el = () => ({ classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, style: {}, setAttribute() {}, removeAttribute() {}, remove() {}, querySelector: () => null, closest: () => null, appendChild() {}, innerHTML: '', textContent: '', value: '' });
globalThis.window = globalThis;
globalThis.document = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: el, body: el(), activeElement: null, contains: () => false, addEventListener() {} };
globalThis.addEventListener = () => {};
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', platform: 'Linux', maxTouchPoints: 0, onLine: false, storage: null } });
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
globalThis.location = { hash: '' };
globalThis.fetch = async () => { throw new TypeError('offline'); };

const slot = (doc) => ({ base: JSON.parse(JSON.stringify(doc)), local: JSON.parse(JSON.stringify(doc)), sha: 'x', src: 'id:1' });
/* A phone with the sample inventory (changed by `change`) and the orders given (see orderHistory). */
async function phone(name, orders, change) {
  const dir = makePhone(name);
  const inv = fixture('inventory.json'); if (change) change(inv);
  globalThis['__mem_' + name] = Object.assign(invPhone(), { inv: slot(inv), counts: slot(orderHistory(orders || [])), count: { id: 'c', started: new Date().toISOString(), counts: {}, orders: {} } });
  const st = await import(path.join(dir, 'js/state.js'));
  const stock = await import(path.join(dir, 'js/stock.js'));
  const log = await import(path.join(dir, 'js/orderlog.js'));
  await st.load();
  return { st, S: st.S, stock, log, line: (id) => st.I().lines.find((l) => l.id === id) };
}

/* Equal as data, whatever order the keys come in. */
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x));
const eq = (a, b) => canon(a) === canon(b);
const show = (v) => JSON.stringify(v);
const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
/* Order days that end on `last`, with these gaps between them, oldest first. */
const endingOn = (last, gaps) => gaps.slice().reverse().reduce((ds, g) => [addDays(ds[0], -g)].concat(ds), [last]);
/* One order per day, each with just this line. `n` is one amount for all, or one per day. */
const series = (line, unit, days, n) => days.map((date, i) => ({ date, lines: [[line, Array.isArray(n) ? n[i] : (n || 1), unit]] }));
const ids = (list) => list.map((x) => x.l.id);
const tryAll = (label, fn) => { try { fn(); return true; } catch (e) { console.log('  threw: ' + label + ': ' + (e && e.stack || e)); return false; } };

const TODAY = '2026-11-25'; // a Wednesday

console.log('\n1. No orders yet');
{
  const P = await phone('Zero', []), L = P.log;
  check(eq(L.lineLog('ln-cups'), []), 'a line with no orders has an empty log');
  check(eq(L.lineStats('ln-cups', TODAY), { orders6w: 0, last: null, gaps: [], rhythm: null, usual: { n: 1, unit: 'case' }, topUps: [], trend: null }), 'its numbers: nothing ordered, no rhythm, and the usual amount is 1 in the unit it’s ordered in (cups come 20 a case, so 1 case): ' + show(L.lineStats('ln-cups', TODAY)));
  check(eq(L.lineStats('ln-lids', TODAY).usual, { n: 1, unit: 'sleeve' }), '…and 1 sleeve for lids, which have no case size');
  check(eq(L.buyAgain(10, TODAY), []) && eq(L.fastest(6, TODAY), []) && eq(L.worthALook(TODAY), []), 'Buy again (no how-often set either), Goes fastest and Worth a look are empty');
  check(eq(L.monthSummary(TODAY), { orders: 0, lines: 0, weekdays: [], total: 0 }), 'the month: no orders, no lines, no usual days, and no orders at all');
  const cal = L.calendar('ln-cups', 6, TODAY);
  check(cal.length === 6 && cal.every((w) => w.length === 7 && w.every((d) => d.n === null && d.orders === 0)), 'the calendar has 6 weeks of 7 days, none with an order');
}

console.log('\n2. One, two, three and many orders of a line');
{
  let P = await phone('One', [{ date: '2026-11-23', lines: [['ln-cups', 2, 'case']] }]);
  check(eq(P.log.lineLog('ln-cups'), [{ id: 'o1', date: '2026-11-23', n: 2, unit: 'case', nNow: 2, status: 'placed' }]), 'one order: the log has it, with its day, amount, the amount today and its status: ' + show(P.log.lineLog('ln-cups')));
  check(eq(P.log.lineStats('ln-cups', TODAY), { orders6w: 1, last: { date: '2026-11-23', n: 2, unit: 'case' }, gaps: [], rhythm: null, usual: { n: 2, unit: 'case' }, topUps: [], trend: null }), '…one order in 6 weeks, the last one, no rhythm yet, and its amount is the usual: ' + show(P.log.lineStats('ln-cups', TODAY)));

  // Filed newest first (as a sync can leave them): the log still runs oldest first.
  P = await phone('Two', [{ date: '2026-11-23', lines: [['ln-cups', 2, 'case']], status: 'received' }, { date: '2026-11-16', lines: [['ln-cups', 1, 'case']], status: 'received' }]);
  check(eq(P.log.lineLog('ln-cups').map((x) => [x.date, x.n]), [['2026-11-16', 1], ['2026-11-23', 2]]) && P.log.lineLog('ln-cups')[1].status === 'received', 'two orders: oldest first, whatever order the file has them in');
  let s = P.log.lineStats('ln-cups', TODAY);
  check(eq(s.gaps, [7]) && s.rhythm === null && s.usual.n === 2, 'two order days: one gap of 7, still no rhythm (it needs 3 order days), and the usual is a tie between 1 and 2 that goes to the most recent, 2: ' + show(s));

  P = await phone('Three', series('ln-cups', 'case', ['2026-11-09', '2026-11-16', '2026-11-23'], [1, 2, 1]));
  s = P.log.lineStats('ln-cups', TODAY);
  check(eq(s.gaps, [7, 7]) && s.rhythm === 7 && eq(s.usual, { n: 1, unit: 'case' }) && s.orders6w === 3, 'three orders a week apart: rhythm 7 days, usual 1 case (twice out of three): ' + show(s));

  P = await phone('Tie', series('ln-cups', 'case', endingOn(TODAY, [7, 7, 7]), [3, 3, 2, 2]));
  check(P.log.lineStats('ln-cups', TODAY).usual.n === 2, 'a tie for the usual amount (3, 3, then 2, 2) goes to the most recent: 2');

  P = await phone('Ten', series('ln-cups', 'case', endingOn(TODAY, [7, 7, 7, 7, 7, 7, 7, 7, 7]), [4, 4, 4, 4, 4, 1, 1, 1, 2, 2]));
  s = P.log.lineStats('ln-cups', TODAY);
  check(s.usual.n === 1, 'the usual comes from the last 8 orders only: 4, 4, 4, 1, 1, 1, 2, 2 is a tie of 4 and 1, so 1 (all ten would say 4): ' + s.usual.n);
  check(s.orders6w === 6 && s.last.date === TODAY && s.last.n === 2, 'orders in 6 weeks counts the 42 days ending today: 6 of the ten weekly orders: ' + s.orders6w);

  P = await phone('Gaps', [
    ...series('ln-cups', 'case', endingOn(TODAY, [20, 2, 9, 4, 7])),
    ...series('ln-lids', 'sleeve', endingOn(TODAY, [5, 9]))
  ]);
  s = P.log.lineStats('ln-cups', TODAY);
  check(eq(s.gaps, [20, 2, 9, 4, 7]) && s.rhythm === 5.5, 'rhythm is the middle of the last 4 gaps (2, 9, 4, 7 → 5.5), so an old gap of 20 doesn’t count: ' + show(s.gaps) + ' → ' + s.rhythm);
  check(P.log.lineStats('ln-lids', TODAY).rhythm === 7, 'with 3 order days, the middle of its two gaps (5 and 9 → 7)');
  check(P.log.lineStats('nope', TODAY) === null && eq(P.log.lineLog('nope'), []), 'a line id that isn’t in the inventory: no numbers, an empty log');
}

console.log('\n3. Going faster, going slower, and top-ups');
{
  const P = await phone('Trends', [
    ...series('ln-cups', 'case', endingOn(TODAY, [10, 10, 7, 7, 7, 7])),
    ...series('ln-lids', 'sleeve', endingOn(TODAY, [10, 10, 8, 7, 7, 8])),
    ...series('ln-coffee', 'case', endingOn(TODAY, [4, 4, 6, 6, 6, 6])),
    ...series('ln-decaf', 'case', endingOn(TODAY, [4, 4, 6, 5, 5, 6])),
    ...series('ln-tea', 'box', endingOn(TODAY, [7, 3, 4, 3, 4])),
    ...series('ln-napkins', 'case', endingOn(TODAY, [7, 2, 5, 3])),
    ...series('ln-soap', 'each', endingOn(TODAY, [1]))
  ]);
  const st = (id) => P.log.lineStats(id, TODAY);
  const cupsStart = endingOn(TODAY, [10, 10, 7, 7, 7, 7])[2];
  check(eq(st('ln-cups').trend, { kind: 'faster', was: 10, now: 7, since: cupsStart }), 'every 10 days, then every 7: the last 4 gaps are 70% of the ones before, which is going faster, since the day they start from: ' + show(st('ln-cups').trend));
  check(st('ln-lids').trend === null, '…at 75% (7.5 after 10) it isn’t');
  check(eq(st('ln-coffee').trend, { kind: 'slower', was: 4, now: 6, since: endingOn(TODAY, [4, 4, 6, 6, 6, 6])[2] }), 'every 4 days, then every 6: 150% is going slower: ' + show(st('ln-coffee').trend));
  check(st('ln-decaf').trend === null, '…at 137.5% (5.5 after 4) it isn’t');
  check(st('ln-tea').trend === null && st('ln-tea').rhythm === 3.5, 'a line with only one gap before its last 4 has no trend yet (it needs 2), though its rhythm is 3.5');
  const nap = endingOn(TODAY, [7, 2, 5, 3]);
  check(eq(st('ln-napkins').topUps, [nap[2]]), 'two order days 2 days apart: the second is a top-up; 3 days apart isn’t: ' + show(st('ln-napkins').topUps));
  check(eq(st('ln-soap').topUps, [TODAY]) && st('ln-soap').rhythm === null, 'a day apart is a top-up too; two order days still make no rhythm');
}

console.log('\n4. Units: an order is read in the unit the line is ordered in today');
{
  const P = await phone('Units', [
    ...series('ln-lids', 'sleeve', ['2026-11-16', '2026-11-19', '2026-11-23'], [20, 25, 20]),
    ...series('ln-napkins', 'sleeve', ['2026-11-02', '2026-11-09', '2026-11-16'], 5),
    ...series('ln-napkins', 'case', ['2026-11-23'], 2)
  ]);
  const L = P.log;
  check(eq(L.lineLog('ln-lids').map((x) => x.nNow), [20, 25, 20]) && eq(L.lineStats('ln-lids', TODAY).usual, { n: 20, unit: 'sleeve' }), 'lids ordered in sleeves, no case size: read as they are, usual 20 sleeves');
  P.st.edit('inv', (inv) => { inv.lines.find((l) => l.id === 'ln-lids').products[0].perCase = 20; });
  check(eq(L.lineLog('ln-lids').map((x) => [x.n, x.unit, x.nNow]), [[20, 'sleeve', 1], [25, 'sleeve', 2], [20, 'sleeve', 1]]), 'once lids come 20 a case, the same orders read 1, 2 (25 rounds up) and 1 case, and the log keeps what was ordered: ' + show(L.lineLog('ln-lids').map((x) => [x.n, x.unit, x.nNow])));
  check(eq(L.lineStats('ln-lids', TODAY).usual, { n: 1, unit: 'case' }), '…and the usual is 1 case');
  check(eq(L.lineLog('ln-napkins').map((x) => x.nNow), [null, null, null, 2]), 'napkins, counted in cases with no case size, can’t read the old orders in sleeves');
  check(eq(L.lineStats('ln-napkins', TODAY).usual, { n: 2, unit: 'case' }) && L.lineStats('ln-napkins', TODAY).orders6w === 4, '…so those are left out of the usual (2 cases, not 5), but still count as orders');
  const day = L.calendar('ln-napkins', 4, TODAY).flat().find((d) => d.date === '2026-11-02');
  check(day && day.orders === 1 && day.n === null, 'on the calendar, a day with an order that can’t be read has the order but no amount');
  P.stock.setFlag('ln-tea', true); P.stock.setFlagAmount('ln-tea', 3);
  P.st.edit('inv', (inv) => { inv.lines.find((l) => l.id === 'ln-tea').unit = 'roll'; }); // a hand edit: boxes can't be read as rolls
  check(P.stock.flagOf(P.line('ln-tea')).n === 1, 'a flag set in a unit that can’t be read today still reads as 1, as before (the same conversion, shared)');
}

console.log('\n5. Which orders count: twins once, orders marked not placed and old counts not at all');
{
  const P = await phone('Twins', [
    { date: '2026-11-16', lines: [['ln-cups', 2, 'case'], ['ln-lids', 4, 'sleeve']], id: 'o-week-before' },
    { date: '2026-11-23', at: '09:00', by: 'AA', lines: [['ln-cups', 2, 'case'], ['ln-lids', 4, 'sleeve']], id: 'o-mine' },
    { date: '2026-11-23', at: '09:05', by: 'BB', lines: [['ln-lids', 4, 'sleeve'], ['ln-cups', 2, 'case']], status: 'received', id: 'o-theirs' },
    { date: '2026-11-23', at: '15:00', lines: [['ln-cups', 1, 'case']], id: 'o-later' },
    { date: '2026-11-20', lines: [['ln-cups', 5, 'case']], status: 'saved', id: 'o-not-placed' }
  ]);
  P.st.edit('counts', (c) => { c.history.push({ id: 'h-old', date: '2026-11-18', savedAt: '2026-11-18T18:00:00.000Z', by: 'AA', counts: { 'p-cups': 1 }, orders: {}, orderCount: 2, text: 'x', order: { status: 'placed', placedAt: '2026-11-18T18:00:00.000Z', placedBy: 'AA' }, updated: '2026-11-18' }); });
  const log = P.log.lineLog('ln-cups');
  check(eq(log.map((x) => [x.id, x.date, x.n]), [['o-week-before', '2026-11-16', 2], ['o-theirs', '2026-11-23', 2], ['o-later', '2026-11-23', 1]]), 'two phones filing one order (same day, same lines and amounts) count once; the same order a week before, and a different one the same day, count: ' + show(log.map((x) => x.id)));
  check(log[1].status === 'received', '…the one of the two that was marked received is the one shown');
  check(!log.some((x) => x.id === 'o-not-placed' || x.id === 'h-old'), 'an order marked not placed, and an order riding on a count from before 1.8 (no list of lines), are left out');
  check(eq(P.log.monthSummary(TODAY), { orders: 3, lines: 5, weekdays: [1], total: 3 }), 'the month counts 3 orders with 5 lines: ' + show(P.log.monthSummary(TODAY)));
  check(P.log.lineStats('ln-cups', TODAY).orders6w === 3 && eq(P.log.lineStats('ln-cups', TODAY).gaps, [7]), 'cups were on 3 orders, but on 2 order days a week apart: rhythm and gaps count days, not orders');
  const day = P.log.calendar('ln-cups', 1, TODAY)[0][0];
  check(day.date === '2026-11-23' && day.orders === 2 && day.n === 3, 'on the calendar, that Monday has 2 orders of cups, 3 cases in all: ' + show(day));
  const Q = await phone('Twins2', [
    { date: '2026-11-23', at: '09:10', by: 'BB', lines: [['ln-tea', 2, 'box']], id: 'o-second' },
    { date: '2026-11-23', at: '09:00', by: 'AA', lines: [['ln-tea', 2, 'box']], id: 'o-first' }
  ]);
  check(eq(Q.log.lineLog('ln-tea').map((x) => x.id), ['o-first']), 'two placed twins: the one filed first is the one shown, whatever order the file has them in');
}

console.log('\n6. Junk in a hand-edited file is skipped, never thrown');
{
  const P = await phone('Junk', [], (inv) => {
    inv.lines.push(null, 'a line', { id: 'ln-bare', name: 'No products' }, { id: 'ln-odd', cat: 'paper', name: 'Odd cups', unit: 'sleeve', state: 'active', products: [{ id: 'p-odd', name: 7, brand: null, code: 12 }], note: { x: 1 } });
  });
  const placed = { status: 'placed' };
  P.st.edit('counts', (c) => { c.history = [null, 'an order', 7, [],
    { id: 'j1', kind: 'order', date: '2026-11-20', order: placed },
    { id: 'j2', kind: 'order', date: '2026-11-20', lines: 'cups', order: placed },
    { id: 'j3', kind: 'order', date: '2026-11-20', lines: [{ line: 'ln-cups', n: 'two', unit: 'case' }, { line: 'ln-lids', n: 3, unit: 'sleeve' }, null, 7, { line: 5, n: 2 }, { n: 2 }, { line: 'ln-tea', n: -1, unit: 'box' }], order: placed },
    { id: 'j4', kind: 'order', date: '2026-11-20', lines: [{ line: 'ln-gone', n: 2, unit: 'case' }], order: placed },
    { id: 'j5', kind: 'order', date: 'yesterday', lines: [{ line: 'ln-cups', n: 2, unit: 'case' }], order: placed },
    { id: 'j6', kind: 'order', date: '2026-02-30', lines: [{ line: 'ln-cups', n: 2, unit: 'case' }], order: placed },
    { id: 'j7', kind: 'order', date: '2026-11-21', lines: [{ line: 'ln-cups', n: 2, unit: 'case' }], order: 'placed' },
    { id: 'j8', kind: 'order', date: '2026-11-21', lines: [{ line: 'ln-cups', n: 2, unit: { x: 1 } }], order: { status: 'received' } },
    { id: 'j9', kind: 'order', date: '2026-11-22', lines: [{ line: 'ln-bare', n: 1, unit: 'each' }, { line: 'ln-odd', n: 2, unit: 'sleeve' }], order: placed },
    { id: 'j10', kind: 'order', date: '2026-11-22', lines: [{ line: 'ln-lids', n: 1, unit: 'sleeve' }, { line: 'ln-lids', n: 9, unit: 'sleeve' }], order: placed }]; });
  const L = P.log;
  let ok = true;
  for (const id of ['ln-cups', 'ln-lids', 'ln-tea', 'ln-gone', 'ln-bare', 'ln-odd', undefined, null, 5]) {
    ok = tryAll('lineLog ' + id, () => L.lineLog(id)) && tryAll('lineStats ' + id, () => L.lineStats(id, TODAY)) && tryAll('calendar ' + id, () => L.calendar(id, 6, TODAY)) && ok;
  }
  for (const q of ['cups', 'odd 12', '7', '', null, undefined, 42, {}]) ok = tryAll('search ' + q, () => L.searchLines(q)) && ok;
  ok = tryAll('the rest', () => { L.buyAgain(10, TODAY); L.fastest(6, TODAY); L.monthSummary(TODAY); L.worthALook(TODAY); L.buyAgain('x', 'soon'); L.fastest(-3, 'soon'); L.calendar('ln-cups', 'x', 'soon'); L.lineStats('ln-cups', 'soon'); L.monthSummary(); L.worthALook(); }) && ok;
  check(ok, 'no call throws on junk records, junk lines or junk arguments');
  check(eq(L.lineLog('ln-cups').map((x) => [x.id, x.nNow]), [['j8', null]]), 'cups: only the order with a readable amount and a real day counts; a unit that isn’t one can’t be read: ' + show(L.lineLog('ln-cups').map((x) => x.id)));
  check(eq(L.lineLog('ln-lids').map((x) => [x.id, x.n]), [['j3', 3], ['j10', 1]]) && eq(L.lineLog('ln-tea'), []), 'an order with one bad line still counts for its good ones; a line listed twice counts once; an amount that isn’t above 0 doesn’t count');
  check(eq(L.lineLog('ln-gone'), []) && L.lineStats('ln-gone', TODAY) === null, 'a line that’s gone from the inventory has no log and no numbers');
  check(eq(L.monthSummary(TODAY), { orders: 4, lines: 4, weekdays: [0], total: 4 }), 'the month counts the 4 orders with a line still in the inventory, not the one whose only line is gone: ' + show(L.monthSummary(TODAY)));
  const d = new Date(), localToday = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  check(eq(ids(L.searchLines('odd 12')), ['ln-odd']) && eq(L.lineStats('ln-cups', 'soon'), L.lineStats('ln-cups', localToday)) && L.calendar('ln-cups', 'x', TODAY).length === 6, 'a product with numbers for text is still found by them; a day that isn’t one reads as today; a number of weeks that isn’t one reads as 6');
}

console.log('\n7. A Monday order filed at 11pm counts on Monday (time zone: ' + (process.env.TZ || 'the system’s') + ')');
{
  // Order placed, with the phone's clock set to a given local time.
  const RealDate = Date;
  const at = (local, fn) => {
    const t = new RealDate(local).getTime();
    class Frozen extends RealDate { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } }
    globalThis.Date = Frozen;
    try { return fn(); } finally { globalThis.Date = RealDate; }
  };
  const P = await phone('Late', []);
  const file = (local, id, n) => at(local, () => { P.stock.setFlag(id, true); if (n > 1) P.stock.setFlagAmount(id, n); return P.stock.placeOrder('Sample order'); });
  const recs = [file('2026-11-09T23:00', 'ln-cups', 2), file('2026-11-16T23:00', 'ln-cups', 2), file('2026-11-23T23:00', 'ln-cups', 1), file('2026-11-23T00:30', 'ln-tea', 3)];
  console.log('  info saved at (UTC): ' + recs.map((r) => r.savedAt.slice(0, 16)).join(', '));
  check(eq(recs.map((r) => r.date), ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-23']), '(setup: four orders filed on Mondays, three at 11pm and one at 12:30am)');
  const L = P.log;
  check(eq(L.lineLog('ln-cups').map((x) => x.date), ['2026-11-09', '2026-11-16', '2026-11-23']) && L.lineLog('ln-tea')[0].date === '2026-11-23', 'the log puts every one on its Monday');
  check(eq(L.lineStats('ln-cups', TODAY).gaps, [7, 7]) && L.lineStats('ln-cups', TODAY).rhythm === 7, '…a week apart: rhythm 7');
  const cal = L.calendar('ln-cups', 3, TODAY);
  check(eq(cal.map((w) => w.map((d) => d.n)), [[2, null, null, null, null, null, null], [2, null, null, null, null, null, null], [1, null, null, null, null, null, null]]) && L.calendar('ln-tea', 1, TODAY)[0][0].n === 3, 'the calendar has them in the Monday column, the 12:30am one too: ' + show(cal.map((w) => w.map((d) => d.n))));
  check(L.lineStats('ln-tea', '2026-11-22').last === null && L.lineStats('ln-cups', '2026-11-23').orders6w === 3, 'on the Sunday before, the Monday order hasn’t happened yet; on the Monday it has');
  check(eq(L.monthSummary(TODAY).weekdays, [1]), 'and Monday is the usual order day');
}

/* ---------- 8: six weeks of made-up orders, today a Wednesday ---------- */
const WORLD = [
  ['2026-10-12', [['ln-coffee', 1, 'case']]],
  ['2026-10-14', [['ln-decaf', 1, 'case']]],
  ['2026-10-15', [['ln-coffee', 1, 'case'], ['ln-tea', 2, 'box']]],
  ['2026-10-19', [['ln-cups', 1, 'case'], ['ln-coffee', 1, 'case']]],
  ['2026-10-22', [['ln-coffee', 1, 'case']]],
  ['2026-10-26', [['ln-cups', 1, 'case'], ['ln-coffee', 1, 'case'], ['ln-napkins', 1, 'case']]],
  ['2026-10-28', [['ln-lids', 4, 'sleeve']]],
  ['2026-11-02', [['ln-cups', 1, 'case'], ['ln-coffee', 1, 'case'], ['ln-old-cups', 10, 'sleeve']]],
  ['2026-11-04', [['ln-lids', 4, 'sleeve']]],
  ['2026-11-09', [['ln-cups', 1, 'case'], ['ln-coffee', 1, 'case'], ['ln-old-cups', 10, 'sleeve']]],
  ['2026-11-11', [['ln-lids', 4, 'sleeve']]],
  ['2026-11-12', [['ln-cups', 1, 'case'], ['ln-napkins', 1, 'case']]],
  ['2026-11-16', [['ln-cups', 1, 'case'], ['ln-coffee', 1, 'case'], ['ln-old-cups', 10, 'sleeve']]],
  ['2026-11-19', [['ln-cups', 1, 'case']]],
  ['2026-11-20', [['ln-lids', 4, 'sleeve'], ['ln-old-cups', 10, 'sleeve']]],
  ['2026-11-23', [['ln-cups', 2, 'case'], ['ln-coffee', 1, 'case'], ['ln-napkins', 1, 'case']]],
  ['2026-11-25', [['ln-napkins', 1, 'case']]]
].map(([date, lines]) => ({ date, lines, status: date < '2026-11-23' ? 'received' : 'placed' }));
const often = (inv) => { // two more made-up lines, and how often, set by hand
  inv.lines.push({ id: 'ln-sugar', cat: 'coffee', name: 'Sugar packets', unit: 'box', step: 1, state: 'active', note: '', products: [{ id: 'p-sugar', name: '', brand: 'Acme', code: 'A-sugar' }] });
  inv.lines.push({ id: 'ln-spoons', cat: 'coffee', name: 'Teaspoons', unit: 'box', step: 1, state: 'active', note: '', products: [{ id: 'p-spoons', name: '', brand: 'Acme', code: 'A-spoons' }] });
  const set = { 'ln-boxes': 'few', 'ln-decaf': 'few', 'ln-wipes': 'few', 'ln-sugar': 'few', 'ln-soap': 'week', 'ln-straws': 'week', 'ln-spoons': 'week', 'ln-tea': 'week', 'ln-napkins': 'month' };
  for (const l of inv.lines) if (set[l.id]) l.freq = set[l.id];
};

console.log('\n8. Six weeks of orders: Buy again, Goes fastest, the month, Worth a look, the calendar');
{
  const P = await phone('World', WORLD, often), L = P.log;
  const ba = L.buyAgain(20, TODAY);
  check(eq(ba.map((x) => [x.l.id, x.stats.orders6w, x.seed]), [['ln-coffee', 8, false], ['ln-cups', 8, false], ['ln-napkins', 4, false], ['ln-lids', 4, false], ['ln-tea', 1, false], ['ln-decaf', 0, true], ['ln-sugar', 0, true], ['ln-boxes', 0, true], ['ln-soap', 0, true], ['ln-straws', 0, true], ['ln-spoons', 0, true]]),
    'Buy again: the lines on the most orders in 6 weeks (a tie goes to the most recent, then A to Z), then lines set to Every few days, then Weekly (A to Z in each), marked as from How often: ' + show(ba.map((x) => x.l.id)));
  check(!ids(ba).includes('ln-old-cups') && !ids(ba).includes('ln-wipes'), '…only lines on the order sheet: not foam cups (crossed off, though ordered 4 times) or wipes (ask first)');
  check(ids(L.buyAgain(3, TODAY)).join() === 'ln-coffee,ln-cups,ln-napkins' && L.buyAgain(0, TODAY).length === 0 && ids(L.buyAgain(undefined, TODAY)).join() === ids(ba.slice(0, 10)).join(), 'up to the number asked for, 10 when none is given');
  check(eq(ba[0].stats, L.lineStats('ln-coffee', TODAY)) && eq(ba[5].stats.last, { date: '2026-10-14', n: 1, unit: 'case' }), 'each comes with its numbers; decaf, last ordered 6 weeks and a day ago, is a how-often line with that order still its last');
  check(eq(L.lineStats('ln-tea', TODAY).orders6w, 1) && eq(L.lineStats('ln-decaf', TODAY).orders6w, 0), '6 weeks is the 42 days ending today: an order 41 days ago counts, 42 days ago doesn’t');

  check(eq(L.fastest(6, TODAY).map((x) => [x.l.id, x.orders]), [['ln-coffee', 8], ['ln-cups', 8], ['ln-napkins', 4], ['ln-lids', 4], ['ln-old-cups', 4]]), 'Goes fastest: lines on 2 or more orders in 6 weeks, whatever their status, ties to the most recent: ' + show(L.fastest(6, TODAY).map((x) => x.l.id)));
  check(ids(L.fastest(2, TODAY)).join() === 'ln-coffee,ln-cups' && !ids(L.fastest(10, TODAY)).includes('ln-tea'), '…up to the number asked for, and a line on one order isn’t there');

  check(eq(L.monthSummary(TODAY), { orders: 10, lines: 20, weekdays: [1], total: 17 }), 'the month: 10 orders in November with 20 lines on them; Monday holds a third of the last 6 weeks’ orders, no other day does; 17 orders in all: ' + show(L.monthSummary(TODAY)));
  check(eq(L.monthSummary('2026-10-31'), { orders: 7, lines: 11, weekdays: [1], total: 7 }), 'on Oct 31: 7 October orders with 11 lines, and only those so far: ' + show(L.monthSummary('2026-10-31')));

  const notes = L.worthALook(TODAY);
  check(eq(notes.map((x) => [x.kind, x.l.id, x.date]), [['topup', 'ln-napkins', '2026-11-25'], ['trend', 'ln-cups', '2026-11-09'], ['trend', 'ln-coffee', '2026-10-26']]), 'Worth a look: the top-up first, then the trends, newest first: ' + show(notes.map((x) => [x.kind, x.l.id, x.date])));
  check(eq(notes[0], { kind: 'topup', l: P.line('ln-napkins'), date: '2026-11-25', prev: '2026-11-23', n: 2, unit: 'case', gaps: [17, 11, 2] }), '…the top-up says when, the order day before it, both days’ amounts added up, and the gaps: ' + show(Object.assign({}, notes[0], { l: undefined })));
  check(eq(notes[1].trend, { kind: 'faster', was: 7, now: 3.5, since: '2026-11-09' }) && eq(notes[1].gaps, [7, 7, 7, 3, 4, 3, 4]) && eq(notes[2].trend, { kind: 'slower', was: 3.5, now: 7, since: '2026-10-26' }), '…cups going faster since Nov 9 (every 3.5 days, every 7 before), coffee slower since Oct 26');
  check(eq(L.worthALook('2026-12-08').map((x) => x.kind), ['topup', 'trend', 'trend']) && eq(L.worthALook('2026-12-09').map((x) => x.kind), ['trend', 'trend']), 'a top-up shows for 14 days, today included');
  check(L.worthALook('2027-01-15').length === 0, 'trends of lines not ordered in the last 6 weeks aren’t news');
  const Q = await phone('Notes', [
    ...series('ln-cups', 'case', endingOn(TODAY, [10, 10, 3, 3, 3, 3])),         // going faster since 12 days ago
    ...series('ln-napkins', 'case', endingOn(addDays(TODAY, -13), [7, 2])),     // topped up 13 days ago
    ...series('ln-lids', 'sleeve', endingOn(TODAY, [9, 2, 5, 1]))               // topped up 6 days ago, and again today
  ]);
  check(eq(Q.log.worthALook(TODAY).map((x) => [x.kind, x.l.id, x.date]), [['topup', 'ln-lids', TODAY], ['topup', 'ln-napkins', addDays(TODAY, -13)], ['trend', 'ln-cups', addDays(TODAY, -12)]]), 'top-ups come before trends, even an older one; a line with two top-ups shows its newest: ' + show(Q.log.worthALook(TODAY).map((x) => [x.kind, x.l.id, x.date])));

  const cal = L.calendar('ln-napkins', 6, TODAY), days = cal.flat();
  check(cal.length === 6 && cal.every((w) => w.length === 7) && days[0].date === '2026-10-19' && days[41].date === '2026-11-29', 'the calendar: 6 Monday-to-Sunday weeks ending with this one (Oct 19 to Nov 29)');
  check(eq(days.filter((d) => d.orders).map((d) => [d.date, d.n]), [['2026-10-26', 1], ['2026-11-12', 1], ['2026-11-23', 1], ['2026-11-25', 1]]), '…with the amount on each order day');
  check(eq(days.filter((d) => d.today).map((d) => d.date), [TODAY]) && eq(days.filter((d) => d.future).map((d) => d.date), ['2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']), '…today marked, and the days after it marked as still to come');
  const sun = L.calendar('ln-napkins', 1, '2026-11-29')[0], mon = L.calendar('ln-napkins', 1, '2026-11-23')[0];
  check(sun[0].date === '2026-11-23' && sun[6].today && !sun.some((d) => d.future) && mon[0].today && mon.filter((d) => d.future).length === 6, 'on a Sunday the week ends today; on a Monday it starts today');
  check(L.calendar('ln-napkins', 100, TODAY).length === 52 && L.calendar('ln-napkins', 0, TODAY).length === 1 && eq(L.calendar('nope', 6, TODAY), []), 'a calendar is 1 to 52 weeks long; none for a line that isn’t there');

  check(eq(L.lineLog('ln-napkins').map((x) => x.status), ['received', 'received', 'placed', 'placed']), 'each order in a line’s log says whether it was received');
}
{
  const mon = ['2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'], thu = ['2026-10-15', '2026-10-22', '2026-10-29', '2026-11-05', '2026-11-12', '2026-11-19'];
  let P = await phone('Days', series('ln-cups', 'case', thu.concat(mon, [TODAY])));
  check(eq(P.log.monthSummary(TODAY).weekdays, [1, 4]), 'Mondays and Thursdays, each with at least a third of the last 6 weeks’ orders, are the usual days; one Wednesday isn’t');
  P = await phone('Days3', series('ln-cups', 'case', ['2026-11-19', '2026-11-23', TODAY]));
  check(eq(P.log.monthSummary(TODAY).weekdays, [1, 3, 4]), 'with 3 orders on 3 days, each holds a third: all three');
  P = await phone('Days2', series('ln-cups', 'case', ['2026-11-23', TODAY]));
  check(eq(P.log.monthSummary(TODAY).weekdays, []) && P.log.monthSummary(TODAY).total === 2, 'with 2 orders, no usual days yet');
}

console.log('\n9. Search');
{
  const P = await phone('Search', [], (inv) => {
    inv.lines.push({ id: 'ln-sauce', cat: 'paper', name: 'Sauce cups, 4 oz', unit: 'sleeve', step: 1, state: 'active', note: '', products: [{ id: 'p-sauce', name: '', brand: 'Acme', code: 'A-SC4' }] });
    inv.lines.push({ id: 'ln-slids', cat: 'paper', name: 'Sauce lids, 4oz', unit: 'sleeve', step: 1, state: 'active', note: '', products: [{ id: 'p-slids', name: '', brand: 'Acme', code: 'A-SL4' }] });
    inv.lines.push({ id: 'ln-mark', cat: 'paper', name: '<b>Bowls</b> & lids', unit: 'sleeve', step: 1, state: 'active', note: '<i>shelf</i>', products: [{ id: 'p-mark', name: '', brand: '<i>Acme</i>', code: 'A-<u>9</u>' }] });
    inv.lines.push({ id: 'ln-lids16', cat: 'paper', name: 'Lids, 16 oz', unit: 'sleeve', step: 1, state: 'active', note: '', products: [{ id: 'p-lids16', name: '', brand: 'Acme', code: 'A-L16' }] });
    inv.lines.find((l) => l.id === 'ln-coffee').note = 'By the cup rack';
  });
  const L = P.log, find = (q) => ids(L.searchLines(q)), why = (q, id) => (L.searchLines(q).find((x) => x.l.id === id) || {}).why;
  check(find('cups paper')[0] === 'ln-cups' && find('paper cups')[0] === 'ln-cups', 'words in any order: “cups paper” finds Paper cups first');
  check(eq(find('4oz'), ['ln-sauce', 'ln-slids']) && eq(find('4 oz'), ['ln-sauce', 'ln-slids']), '“4oz” finds “4 oz”, and “4 oz” finds “4oz”: ' + show(find('4oz')));
  check(eq(find('A-80'), ['ln-boxes']) && eq(why('A-80', 'ln-boxes'), { field: 'code', text: 'A-80', pid: 'p-box-a' }), 'an item number finds its line, and says which product: ' + show(why('A-80', 'ln-boxes')));
  check(eq(why('o-80', 'ln-boxes'), { field: 'code', text: 'O-80', pid: 'p-box-b' }), '…whatever the case');
  check(eq(find('other co'), ['ln-straws', 'ln-boxes']) && eq(why('other co', 'ln-straws'), { field: 'brand', text: 'Other Co', pid: 'p-straw-b' }), 'a brand finds every line with a product of that brand');
  check(eq(find('kraft'), ['ln-boxes']) && eq(why('kraft', 'ln-boxes'), { field: 'product', text: 'Kraft box, large', pid: 'p-box-a' }), 'a product’s name finds its line');
  check(eq(find('foam'), ['ln-old-cups']) && eq(find('cocoa'), ['ln-cocoa']) && eq(find('wipes'), ['ln-wipes']), 'lines off the order sheet are found too (crossed off, use up, ask first)');
  check(eq(find('cleaning'), ['ln-soap', 'ln-wipes']) && eq(why('cleaning', 'ln-soap'), { field: 'section', text: 'Cleaning', pid: null }), 'a section finds its lines');
  check(eq(find('rack'), ['ln-coffee']) && eq(why('rack', 'ln-coffee'), { field: 'note', text: 'By the cup rack', pid: null }), 'a note finds its line');
  check(eq(find('cup'), ['ln-lids', 'ln-old-cups', 'ln-cups', 'ln-sauce', 'ln-coffee']), 'ranked: the name starts with it, then the name has it, then the rest, A to Z within each: ' + show(find('cup')));
  check(find('lids')[0] === 'ln-lids16' && find('lids').length === 4, '…so “lids” puts Lids, 16 oz before Cup lids and the others: ' + show(find('lids')));
  check(eq(why('cup', 'ln-lids'), { field: 'name', text: 'Cup lids', pid: null }) && why('cup', 'ln-coffee').field === 'note', '…and each says what matched');
  check(eq(why('paper', 'ln-straws'), { field: 'product', text: 'Paper straws', pid: 'p-straw-a' }), 'a word in a product and in the section shows the product');
  check(eq(find('NAPKINS'), ['ln-napkins']) && eq(find('paper soap'), []) && eq(find(''), []) && eq(find('   '), []), 'case doesn’t matter; every word must match; no words, no results');
  const hit = L.searchLines('bowls')[0];
  check(hit && hit.l.name === '<b>Bowls</b> & lids' && eq(why('acme bowls', 'ln-mark'), { field: 'brand', text: '<i>Acme</i>', pid: 'p-mark' }) && why('shelf', 'ln-mark').text === '<i>shelf</i>', 'markup in names, brands and notes comes back as it is: showing it as text is the screen’s job');
}

console.log('\n10. The numbers follow every change at once');
{
  const P = await phone('Fresh', WORLD, often), L = P.log, last = () => L.lineLog('ln-napkins').slice(-1)[0];
  check(last().status === 'placed' && last().date === TODAY, '(setup: napkins were last ordered today, not received yet)');
  P.st.edit('counts', (c) => { const e = c.history.find((h) => h.date === TODAY); e.order = Object.assign({}, e.order, { status: 'received' }); }); // Mark received
  check(last().status === 'received', 'an order marked received reads received straight away');
  P.S.counts.local.history.find((h) => h.date === TODAY).order.status = 'placed'; // changed in place, as “Use theirs” on a clash does
  check(last().status === 'placed', '…and a status changed in place is seen too');
  const has = (id) => L.lineLog('ln-napkins').find((x) => x.id === id);
  P.stock.setFlag('ln-napkins', true); P.stock.setFlagAmount('ln-napkins', 3);
  const rec = P.stock.placeOrder('Sample order');
  check(has(rec.id) && has(rec.id).n === 3 && L.lineStats('ln-napkins', rec.date).orders6w >= 1, 'an order just filed is in the log at once');
  P.st.edit('counts', (c) => { c.history = c.history.filter((h) => h.id !== rec.id); });
  check(!has(rec.id), 'an order deleted is gone at once');
  const synced = JSON.parse(JSON.stringify(P.S.counts.local));
  synced.history.push({ id: 'o-synced', kind: 'order', date: TODAY, savedAt: '2026-11-25T20:00:00.000Z', by: 'CC', lines: [{ line: 'ln-napkins', name: 'Napkins', n: 5, unit: 'case' }], orderCount: 1, text: 'x', order: { status: 'placed', placedAt: '2026-11-25T20:00:00.000Z', placedBy: 'CC' }, updated: TODAY });
  P.S.counts.local = synced; // a sync brings the other phone's order
  check(has('o-synced') && has('o-synced').n === 5, 'an order that arrives by sync is there at once');
  const edited = JSON.parse(JSON.stringify(P.S.counts.local));
  edited.history.find((h) => h.id === 'o-synced').lines[0].n = 6;
  P.S.counts.local = edited; // the same orders, one amount changed by hand on GitHub
  check(has('o-synced').n === 6, '…and so is an amount changed by hand on GitHub, though the list is as long as before');
  P.S.counts.local.history.push({ id: 'o-moved', kind: 'order', date: TODAY, savedAt: '2026-11-25T21:00:00.000Z', by: 'CC', lines: [{ line: 'ln-napkins', name: 'Napkins', n: 7, unit: 'case' }], orderCount: 1, text: 'x', order: { status: 'received' }, updated: TODAY });
  check(has('o-moved') && has('o-moved').n === 7, 'an order added to the same list, as moving old history in does, is there at once');
  P.st.edit('inv', (inv) => { inv.lines.find((l) => l.id === 'ln-lids').products[0].perCase = 2; });
  check(eq(L.lineStats('ln-lids', TODAY).usual, { n: 2, unit: 'case' }), 'a case size set on a line changes how its orders read at once (4 sleeves at 2 a case: 2 cases)');
  const back = P.stock.unplaceOrder('o-synced');
  check(back && !has('o-synced'), 'an order marked not placed after all leaves the log at once');
}

console.log('\n11. A long history stays quick');
{
  // Two years of twice-weekly orders of 40 made-up lines, 10 lines an order.
  const many = [], start = '2024-12-02';
  for (let i = 0; i < 104 * 2; i++) {
    const date = addDays(start, Math.floor(i / 2) * 7 + (i % 2 ? 3 : 0));
    many.push({ date, lines: Array.from({ length: 10 }, (_, k) => ['ln-x' + ((i * 7 + k) % 40), 1 + (k % 3), 'case']) });
  }
  const P = await phone('Long', many, (inv) => {
    for (let k = 0; k < 40; k++) inv.lines.push({ id: 'ln-x' + k, cat: 'paper', name: 'Made-up line ' + k, unit: 'case', step: 1, state: 'active', note: '', freq: k % 2 ? 'week' : 'few', products: [{ id: 'p-x' + k, name: '', brand: 'Acme', code: 'X-' + k }] });
  });
  const L = P.log, today = many[many.length - 1].date, t0 = performance.now();
  L.buyAgain(10, today);
  for (const l of P.st.I().lines) L.lineStats(l.id, today);
  L.fastest(6, today); L.monthSummary(today); L.worthALook(today);
  const ms = Math.round(performance.now() - t0);
  console.log('  info Buy again, numbers for all ' + P.st.I().lines.length + ' lines and History’s tiles over ' + many.length + ' orders: ' + ms + ' ms');
  check(ms < 1500, 'the Order home’s numbers for every line over two years of orders take well under a second and a half (' + ms + ' ms)');
  check(L.buyAgain(undefined, today).length === 10 && L.fastest(undefined, today).length === 6, 'Buy again lists 10 and Goes fastest 6 when no number is given');
}

T.done();
