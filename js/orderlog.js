// The order log: the numbers behind Buy again, History and the item page, worked out from the orders
// filed in counts.json. It only reads. Nothing here edits or saves, and nothing new is stored, so a
// phone on an older version has nothing to misread.
//
// Which orders count: those Order placed filed (kind 'order') that are placed or received. Saved
//   counts, orders riding on counts from before 1.8 (they have no list of lines) and orders marked not
//   placed are left out. Two filed the same day with the same lines and amounts count once: that's two
//   phones placing one order before syncing. Both stay in History.
// Days: an order's day is its `date`, the phone's own day when it was filed, never `savedAt` (UTC), so
//   an evening order can't land on tomorrow. Days are counted as plain dates, never in a time zone.
//   "6 weeks" is the 42 days ending today. Orders after today don't count yet.
// Amounts are read in the unit each line is ordered in today (amountNow in stock.js), and left out
//   where they can't be. The files can be edited by hand: anything unreadable is skipped, never thrown on.
// Nothing here escapes anything. Names and notes come back as they are; screens put them through esc().
// Every call that looks at a window of time takes an optional `today` (a YYYY-MM-DD key), for tests.

import { I, C } from './state.js';
import { orderUnit, amountNow, freqOf, byName } from './stock.js';
import { todayKey } from './util.js';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
/* A count asked for: a whole number of 0 or more, or `dflt` when none (or no number) is given. */
const countOf = (v, dflt) => (v == null || v === '' || !Number.isFinite(Number(v)) ? dflt : Math.max(0, Math.floor(Number(v))));

/* ---------- days ---------- */
const DAY = 864e5, SIX_WEEKS = 42, TOP_UP = 2, RECENT_TOP_UP = 14;
/* A YYYY-MM-DD key as a day number (days since 1970-01-01), or null when it isn't a real date. */
function dayNum(k) {
  const m = typeof k === 'string' && /^(\d{4})-(\d\d)-(\d\d)$/.exec(k);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? Math.round(d.getTime() / DAY) : null;
}
const keyOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const weekday = (n) => (((n + 4) % 7) + 7) % 7; // 0 Sunday to 6 Saturday, as Date's getDay() numbers them
const dayOf = (today) => { const n = dayNum(today); return n == null ? dayNum(todayKey()) : n; };

/* The inventory's lines, leaving out any a hand edit has broken. */
const lines = () => (Array.isArray(I().lines) ? I().lines : []).filter((l) => isObj(l) && typeof l.id === 'string' && Array.isArray(l.products));
const lineOf = (id) => (typeof id === 'string' && lines().find((l) => l.id === id)) || null;

/* ---------- the orders that count ---------- */
/* One line of a filed order, or null when it can't be used: it needs a line id and an amount above 0. */
function entryOf(x) {
  if (!isObj(x) || typeof x.line !== 'string' || !x.line || typeof x.n !== 'number' || !Number.isFinite(x.n) || x.n <= 0) return null;
  return { line: x.line, n: x.n, unit: x.unit == null ? '' : String(x.unit) };
}
const statusOf = (h) => (isObj(h.order) ? h.order.status : undefined);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const older = (a, b) => a.day - b.day || cmp(a.at, b.at) || cmp(a.id, b.id);
/* The history read into the orders that count, oldest first: { id, date, day, at, status, lines }. */
function readOrders(H) {
  const kept = [];
  for (const h of H) {
    if (!isObj(h) || h.kind !== 'order' || !Array.isArray(h.lines)) continue;
    const status = statusOf(h), day = dayNum(h.date);
    if ((status !== 'placed' && status !== 'received') || day == null) continue;
    const seen = new Set(), ls = [];
    for (const x of h.lines) { const e = entryOf(x); if (e && !seen.has(e.line)) { seen.add(e.line); ls.push(e); } }
    if (ls.length) kept.push({ id: str(h.id), date: h.date, day, at: str(h.savedAt), status, lines: ls });
  }
  // Two phones filing one order: the same day, the same lines and amounts. One counts: the received
  // one if either is, else the first filed.
  const one = new Map();
  for (const o of kept) {
    const key = o.day + ' ' + o.lines.map((e) => JSON.stringify([e.line, e.n, e.unit])).sort().join();
    const had = one.get(key);
    if (!had || (o.status === 'received' && had.status !== 'received') || (o.status === had.status && older(o, had) < 0)) one.set(key, o);
  }
  return [...one.values()].sort(older);
}
/* The orders that count, and each line's share of them, read once and kept until the history changes.
   A sync, and every order filed or deleted, leaves a new list; moving old history in adds to the same
   one. The one change made in place is an order's status (marked placed or received, or "Use theirs"
   on a clash), so statuses are checked each time. Nothing else in a filed order is ever edited. */
let memo = null;
const statusIn = (h) => (isObj(h) ? statusOf(h) : undefined);
function log() {
  const H = Array.isArray(C().history) ? C().history : [];
  if (memo && memo.H === H && memo.statuses.length === H.length && memo.statuses.every((s, i) => s === statusIn(H[i]))) return memo;
  const list = readOrders(H), byLine = new Map();
  for (const o of list) for (const e of o.lines) { if (!byLine.has(e.line)) byLine.set(e.line, []); byLine.get(e.line).push({ o, n: e.n, unit: e.unit }); }
  memo = { H, statuses: H.map(statusIn), list, byLine };
  return memo;
}

/* ---------- one line ---------- */
/* Every order that counts with the line on it, oldest first: [{ id, date, n, unit, nNow, status }].
   n and unit are what was ordered; nNow is that amount in the unit the line is ordered in today, or
   null when it can't be read in it. status is 'placed' or 'received'. [] for a line that isn't there. */
export function lineLog(lineId) {
  const line = lineOf(lineId);
  if (!line) return [];
  return (log().byLine.get(line.id) || []).map((x) => ({ id: x.o.id, date: x.o.date, n: x.n, unit: x.unit, nNow: amountNow(line, x.n, x.unit), status: x.o.status }));
}

const median = (xs) => { const a = xs.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
/* A line's orders up to today, and the days they were on (each day once). */
function ordersOf(line, T, L) {
  const all = (L.byLine.get(line.id) || []).filter((x) => x.o.day <= T), days = [];
  for (const x of all) if (days[days.length - 1] !== x.o.day) days.push(x.o.day);
  return { all, days };
}
/* The amount used most often in the last 8 orders, in today's unit; a tie goes to the most recent.
   Amounts that can't be read in today's unit are left out. None: 1. */
function usualOf(line, all) {
  const votes = all.slice(-8).reverse().map((x) => amountNow(line, x.n, x.unit)).filter((n) => n != null), times = new Map();
  for (const n of votes) times.set(n, (times.get(n) || 0) + 1);
  let best = votes.length ? votes[0] : 1;
  for (const n of votes) if (times.get(n) > times.get(best)) best = n;
  return { n: best, unit: orderUnit(line) };
}
/* The middle of the last 4 gaps against the middle of the gaps before them (at least 2): at most 70%
   is going faster, at least 150% going slower. since: the order day the last 4 gaps run from. */
function trendOf(days, gaps) {
  if (gaps.length < 6) return null;
  const now = median(gaps.slice(-4)), was = median(gaps.slice(0, -4)), since = keyOf(days[days.length - 5]);
  if (now * 10 <= was * 7) return { kind: 'faster', was, now, since };
  if (now * 2 >= was * 3) return { kind: 'slower', was, now, since };
  return null;
}
function statsOf(line, T, L) {
  const { all, days } = ordersOf(line, T, L), gaps = days.slice(1).map((d, i) => d - days[i]), last = all[all.length - 1];
  return {
    orders6w: all.filter((x) => x.o.day > T - SIX_WEEKS).length,
    last: last ? { date: last.o.date, n: last.n, unit: last.unit } : null,
    gaps,
    rhythm: days.length >= 3 ? median(gaps.slice(-4)) : null,
    usual: usualOf(line, all),
    topUps: days.filter((d, i) => i > 0 && d - days[i - 1] <= TOP_UP).map(keyOf),
    trend: trendOf(days, gaps)
  };
}
/* A line's numbers, from its orders up to today, or null for a line that isn't there:
   orders6w  how many orders it was on in the last 6 weeks (orders, not days)
   last      { date, n, unit } of its newest order, as ordered, or null
   gaps      days between the days it was ordered, oldest first
   rhythm    the middle of the last 4 gaps (with an even number, halfway between the middle two), in
             days; null until it has been ordered on 3 days
   usual     { n, unit }: the amount it's usually ordered in, in today's unit (see usualOf)
   topUps    the order days that came 2 days or less after the one before, oldest first
   trend     { kind: 'faster' | 'slower', was, now, since } or null (see trendOf)
   Rhythm, top-ups and trends count days, not orders: two orders on one day are one order day. */
export function lineStats(lineId, today) {
  const line = lineOf(lineId);
  return line ? statsOf(line, dayOf(today), log()) : null;
}

/* ---------- lists of lines ---------- */
const lastDate = (s) => (s.last ? s.last.date : '');
const busiest = (a, b) => b.stats.orders6w - a.stats.orders6w || cmp(lastDate(b.stats), lastDate(a.stats)) || byName(a.l, b.l);
const SEEDS = ['few', 'week'];
/* Buy again: up to `limit` lines on the order sheet (10 if not given). First the lines on the most
   orders in the last 6 weeks (a tie goes to the most recently ordered, then A to Z). Then, to fill it
   out, lines set to Every few days, then Weekly, A to Z, marked seed: they're there from How often.
   [{ l, stats, seed }], stats as lineStats gives them. */
export function buyAgain(limit, today) {
  const max = countOf(limit, 10), T = dayOf(today), L = log();
  const rows = lines().filter((l) => l.state === 'active').map((l) => ({ l, stats: statsOf(l, T, L) }));
  const top = rows.filter((x) => x.stats.orders6w > 0).sort(busiest).map((x) => ({ l: x.l, stats: x.stats, seed: false }));
  const seeds = rows.filter((x) => !x.stats.orders6w && SEEDS.includes(freqOf(x.l))).sort((a, b) => SEEDS.indexOf(freqOf(a.l)) - SEEDS.indexOf(freqOf(b.l)) || byName(a.l, b.l)).map((x) => ({ l: x.l, stats: x.stats, seed: true }));
  return top.concat(seeds).slice(0, max);
}
/* Goes fastest: the lines on the most orders in the last 6 weeks, 2 or more, whatever their status; a
   tie goes to the most recently ordered, then A to Z. Up to n (6 if not given): [{ l, orders }]. */
export function fastest(n, today) {
  const max = countOf(n, 6), T = dayOf(today), L = log();
  return lines().map((l) => ({ l, stats: statsOf(l, T, L) })).filter((x) => x.stats.orders6w >= 2).sort(busiest).slice(0, max).map((x) => ({ l: x.l, orders: x.stats.orders6w }));
}

/* ---------- search ---------- */
/* Text as search compares it: lower case, no accents, single spaces, and a number joined to the word
   after it, so "4oz" finds "4 oz" and "4 oz" finds "4oz". */
const norm = (s) => str(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').replace(/(\d) (?=[a-z])/g, '$1').trim();
/* Every line, whatever its status, whose name, section, products (name, brand, item #) or note hold
   every word searched for, in any order, case aside. Ranked: the name starts with what was typed, then
   the name has every word, then the rest; A to Z within each. why says what matched, for a second line
   on screen: { field, text, pid }. field is 'name' when the name has every word; otherwise where the
   first word the name doesn't have was found: 'product' (a product's name), 'brand', 'code' (item #),
   'section' or 'note', products first. text is that field as it is; pid is the product's id for
   product, brand and code, else null. [{ l, why }]; [] when nothing was typed. */
export function searchLines(q) {
  const query = norm(typeof q === 'string' || typeof q === 'number' ? q : ''), words = query.split(' ').filter(Boolean);
  if (!words.length) return [];
  const cats = new Map((Array.isArray(I().cats) ? I().cats : []).filter(isObj).map((c) => [c.id, c.name]));
  const hits = [];
  for (const l of lines()) {
    const name = norm(l.name), fields = [];
    for (const p of l.products) if (isObj(p)) for (const [k, field] of [['name', 'product'], ['brand', 'brand'], ['code', 'code']]) fields.push({ field, text: str(p[k]), pid: str(p.id) || null, n: norm(p[k]) });
    fields.push({ field: 'section', text: str(cats.get(l.cat)), pid: null, n: norm(cats.get(l.cat)) }, { field: 'note', text: str(l.note), pid: null, n: norm(l.note) });
    if (!words.every((w) => name.includes(w) || fields.some((f) => f.n.includes(w)))) continue;
    const rank = name.startsWith(query) ? 0 : words.every((w) => name.includes(w)) ? 1 : 2;
    let why = { field: 'name', text: str(l.name), pid: null };
    if (rank === 2) { const w = words.find((x) => !name.includes(x)), f = fields.find((x) => x.n.includes(w)); why = { field: f.field, text: f.text, pid: f.pid }; }
    hits.push({ l, why, rank });
  }
  return hits.sort((a, b) => a.rank - b.rank || byName(a.l, b.l)).map((x) => ({ l: x.l, why: x.why }));
}

/* ---------- History ---------- */
/* History's tiles: { orders, lines, weekdays, total }. orders: the orders filed this month, up to
   today; lines: the lines on them. weekdays: the usual order days, each holding at least a third of the
   last 6 weeks' orders (none until there are 3), as Date's getDay() numbers them (0 Sunday), Monday
   first. total: every order that counts, up to today, any month. A line gone from the inventory isn't
   counted, nor an order left with no line. */
export function monthSummary(today) {
  const T = dayOf(today), month = keyOf(T).slice(0, 7), known = new Set(lines().map((l) => l.id)), recent = [];
  let orders = 0, n = 0, total = 0;
  for (const o of log().list) {
    const k = o.day <= T ? o.lines.filter((e) => known.has(e.line)).length : 0;
    if (!k) continue;
    total++;
    if (o.date.slice(0, 7) === month) { orders++; n += k; }
    if (o.day > T - SIX_WEEKS) recent.push(o);
  }
  const per = [0, 0, 0, 0, 0, 0, 0];
  for (const o of recent) per[weekday(o.day)]++;
  return { orders, lines: n, weekdays: recent.length >= 3 ? [1, 2, 3, 4, 5, 6, 0].filter((d) => per[d] && per[d] * 3 >= recent.length) : [], total };
}
/* Worth a look: up to 3 notes, values only (the screen writes the words). First top-ups from the last
   14 days, a line's newest one, then lines going faster or slower that were ordered in the last 6
   weeks; each newest first, then A to Z.
   { kind: 'topup', l, date, prev, n, unit, gaps }: date is the top-up's order day, prev the order day
     before it; n is both days' amounts added up, in unit (the line's order unit today), or null when
     one can't be read in it.
   { kind: 'trend', l, date, trend, gaps }: trend as lineStats gives it; date is trend.since.
   gaps: the line's gaps between order days, oldest first, as lineStats gives them. */
export function worthALook(today) {
  const T = dayOf(today), L = log(), ups = [], trends = [];
  for (const l of lines()) {
    const { all, days } = ordersOf(l, T, L);
    if (!all.length) continue;
    const s = statsOf(l, T, L);
    for (let i = days.length - 1; i > 0 && days[i] > T - RECENT_TOP_UP; i--) {
      if (days[i] - days[i - 1] > TOP_UP) continue;
      const amounts = all.filter((x) => x.o.day === days[i] || x.o.day === days[i - 1]).map((x) => amountNow(l, x.n, x.unit));
      ups.push({ kind: 'topup', l, date: keyOf(days[i]), prev: keyOf(days[i - 1]), n: amounts.includes(null) ? null : amounts.reduce((a, b) => a + b, 0), unit: orderUnit(l), gaps: s.gaps });
      break;
    }
    if (s.trend && s.orders6w) trends.push({ kind: 'trend', l, date: s.trend.since, trend: s.trend, gaps: s.gaps });
  }
  const newest = (a, b) => cmp(b.date, a.date) || byName(a.l, b.l);
  return ups.sort(newest).concat(trends.sort(newest)).slice(0, 3);
}

/* ---------- the item page ---------- */
/* The calendar: `weeks` Monday-to-Sunday weeks (6 if not given) ending with this one, oldest first,
   each 7 days of { date, n, orders, today, future }. orders: how many orders that day had the line on
   them; n: their amounts added up, in the line's order unit today, or null when there were none or
   none can be read. Days after today are future, and empty. [] for a line that isn't there. */
export function calendar(lineId, weeks, today) {
  const line = lineOf(lineId);
  if (!line) return [];
  const W = Math.min(52, Math.max(1, countOf(weeks, 6))), T = dayOf(today), start = T - ((weekday(T) + 6) % 7) - 7 * (W - 1), on = new Map();
  for (const x of log().byLine.get(line.id) || []) {
    if (x.o.day < start || x.o.day > T) continue;
    const c = on.get(x.o.day) || { n: null, orders: 0 }, a = amountNow(line, x.n, x.unit);
    c.orders++;
    if (a != null) c.n = (c.n || 0) + a;
    on.set(x.o.day, c);
  }
  const out = [];
  for (let w = 0; w < W; w++) {
    const week = [];
    for (let i = 0; i < 7; i++) { const d = start + w * 7 + i, c = on.get(d) || { n: null, orders: 0 }; week.push({ date: keyOf(d), n: c.n, orders: c.orders, today: d === T, future: d > T }); }
    out.push(week);
  }
  return out;
}
