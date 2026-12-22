// The Order home: what Now's Order button opens. A pad of the lines ordered most, then the rest of the order sheet, a
// search box, and a bar with what's on the order and one Ordered button. Ordering here is daily; nothing on this
// screen edits an item. The list is the shared flags (stock.js), the numbers come from filed orders (orderlog.js),
// and the frame around it (the Order, History, Stock and Items row) is count.js's.
//
// Every value from a synced file goes through esc().

import { app } from '../app.js';
import { I } from '../state.js';
import { flagOf, setFlag, setFlagAmount, orderList, byName, freqOf, freqName, fmtQty, prefProduct } from '../stock.js';
import { buyAgain, lineStats, searchLines } from '../orderlog.js';
import { esc, dateOf, daysSince, cssEsc, $ } from '../util.js';
import { ICON, empty, toast, announce } from '../ui.js';
import { pad, ro, NO_FLAG, orderStepper, refreshFlag, stateTag, sections, inSection, openOrders, orderState } from './count.js';

const PAD = 10; // how many lines Buy again holds
let q = '';

const lines = () => I().lines;
const lineById = (id) => lines().find((l) => l.id === id);

/* "today", a weekday within the last week, else the date. */
function whenWords(key) {
  const n = daysSince(key);
  if (n === 0) return 'today';
  return dateOf(key).toLocaleDateString('en-US', n > 0 && n < 7 ? { weekday: 'short' } : { month: 'short', day: 'numeric' });
}
/* A row's second line: how often it has been ordered and when last, or why it's on the pad. */
function rhythmWords(stats, l, seed) {
  if (seed) return 'From How often: ' + freqName(freqOf(l));
  if (!stats.last) return '';
  const r = stats.rhythm == null ? 0 : Math.round(stats.rhythm);
  return r ? (r <= 1 ? 'Every day' : 'Every ~' + r + ' days') + ' · last ' + whenWords(stats.last.date) : 'Last ordered ' + whenWords(stats.last.date);
}
/* In search results: what matched, or the product to order. */
function whyWords(l, why) {
  if (why.field === 'section') return 'Section: ' + why.text;
  if (why.field === 'note') return 'Note: ' + why.text;
  const p = why.pid ? l.products.find((x) => x.id === why.pid) : prefProduct(l);
  return p ? [why.field === 'product' ? p.name : '', p.brand, p.code].filter(Boolean).join(' · ') : '';
}

/* A row's right side: "+ 2 cases" (the usual amount), or the amount's stepper once it's on the order. */
function ctlHTML(l, stats) {
  const f = flagOf(l);
  if (l.state !== 'active') return stateTag(l.state) + '<button class="link" data-act="go" data-id="#count/items">Change in Items</button>';
  if (ro()) return f ? '<span class="ltotal">' + esc(fmtQty(f.n, f.unit)) + '</span>' : '';
  if (f) return orderStepper(l, f, true, 'h');
  const words = fmtQty(stats.usual.n, stats.usual.unit);
  return '<button class="btn po-add" data-act="ord-usual" data-line="' + esc(l.id) + '" aria-label="' + esc('+ ' + words + ', ' + l.name) + '">+ ' + esc(words) + '</button>';
}
function rowHTML(l, meta, stats) {
  const id = esc(l.id);
  return '<li class="po-row' + (flagOf(l) ? ' on' : '') + '" id="H-' + id + '"><div class="po-info"><button class="po-name" id="HN-' + id + '" data-act="item-open" data-id="' + id + '">' + esc(l.name) + '</button>' +
    (meta ? '<div class="lmeta">' + esc(meta) + '</div>' : '') + '</div><div class="po-ctl" id="HC-' + id + '">' + ctlHTML(l, stats) + '</div></li>';
}

function resultsHTML() {
  const hits = searchLines(q);
  if (!hits.length) return empty('Nothing matches.');
  return '<ul class="po-list sheet-l found">' + hits.map(({ l, why }) => rowHTML(l, whyWords(l, why), lineStats(l.id))).join('') + '</ul>';
}
function listHTML() {
  if (q.trim()) return resultsHTML();
  const top = buyAgain(PAD), onPad = new Set(top.map((x) => x.l.id));
  let h = top.length ? '<h2 class="sub-title">Buy again</h2><ul class="po-list sheet-l found">' + top.map((x) => rowHTML(x.l, rhythmWords(x.stats, x.l, x.seed), x.stats)).join('') + '</ul>'
    : '<p class="hint">The lines you order most will show up here.</p>';
  let rest = '';
  sections().forEach((c) => {
    const ls = lines().filter((l) => inSection(l, c) && l.state === 'active' && !onPad.has(l.id)).sort(byName);
    if (ls.length) rest += '<section class="inv-cat"><h3 class="band">' + esc(c.name) + '</h3><ul class="po-list sheet-l">' + ls.map((l) => { const s = lineStats(l.id); return rowHTML(l, rhythmWords(s, l), s); }).join('') + '</ul></section>';
  });
  if (rest) h += '<h2 class="sub-title">Everything else</h2>' + rest;
  return h;
}
/* The newest order that hasn't arrived, in one line, so Ordered can be checked and taken back from History. */
function onItsWayHTML() {
  const e = openOrders()[0];
  if (!e) return '';
  const n = e.orderCount, words = orderState(e) === 'placed' ? 'Ordered ' + whenWords(e.date) + ' · ' + n + (n === 1 ? ' item' : ' items') + ', not received yet.' : 'A saved order hasn’t been placed.';
  return '<p class="po-open">' + esc(words) + ' <button class="link inline" data-act="go" data-id="#count/history">See it</button></p>';
}
function barHTML() {
  const list = orderList();
  if (!list.length) return '';
  return '<div class="po-bar"><div class="po-bar-in wrap"><p class="po-sum"><b>' + list.length + ' on this order</b><span>' + esc(list.map((o) => o.l.name).join(', ')) + '</span></p>' +
    '<div class="po-acts"><button class="btn" data-act="go" data-id="#count/order">Review</button>' +
    (ro() ? '' : '<button class="btn primary" data-act="order-place" data-arm="Tap again: ordered">' + ICON.check + ' Ordered</button>') + '</div></div></div>';
}

function homeHTML() {
  return onItsWayHTML() + '<div class="po-tools"><label class="sr" for="ord-q">Search items to order</label><input id="ord-q" class="search-in" type="search" data-search="ord" placeholder="Name, brand or item #" value="' + esc(q) + '" autocomplete="off" enterkeyhint="search">' +
    '<button class="icon-b" id="ord-qx" data-act="ord-clear-search" aria-label="Clear search"' + (q ? '' : ' hidden') + '>' + ICON.close + '</button></div>' +
    '<div id="po-list">' + listHTML() + '</div><div id="po-barbox">' + barHTML() + '</div>';
}
/* After a line goes on or off the order: its row's right side, without drawing the screen again, so nothing moves. */
function drawRow(id) {
  const box = document.getElementById('HC-' + id), l = lineById(id);
  if (!box || !l) return;
  box.innerHTML = ctlHTML(l, lineStats(id));
  const row = document.getElementById('H-' + id); if (row) row.classList.toggle('on', !!flagOf(l));
}
const drawBar = () => { const b = document.getElementById('po-barbox'); if (b) b.innerHTML = barHTML(); };
function focusRow(id, act) {
  const b = document.querySelector('#HC-' + cssEsc(id) + ' [data-act="' + act + '"]');
  if (b) try { b.focus(); } catch (e) { /* ignore */ }
}
Object.assign(pad, { render: homeHTML, draw: drawRow, bar: drawBar, focus: focusRow });

function drawList() {
  const list = $('#po-list'); if (list) list.innerHTML = listHTML();
  const x = $('#ord-qx'); if (x) x.hidden = !q;
}
/* Forget the search: coming to the tab from another one starts at the pad. */
export function reset() { q = ''; }
/* Now's Order button: the pad, from the top. */
export function openPad() { q = ''; app.go('#count'); }

export function onInput(el) {
  if (el.dataset.search !== 'ord') return false;
  // Leaving the box fires a change with nothing new in it, in the middle of the tap that left it: redrawing then
  // would take the button out from under the finger.
  if (el.value === q) return true;
  q = el.value; drawList();
  if (q.trim()) { const n = searchLines(q).length; announce(n + (n === 1 ? ' line found' : ' lines found')); }
  return true;
}

export const acts = {
  // "+ 2 cases": on the order, in the amount it's usually ordered in.
  'ord-usual': (el) => {
    if (ro()) { toast(NO_FLAG); return; }
    const id = el.dataset.line, s = lineStats(id);
    if (!s || !setFlag(id, true)) return;
    if (s.usual.n > 1) setFlagAmount(id, s.usual.n);
    refreshFlag(id);
    focusRow(id, 'ord-inc');
    const n = orderList().length; announce(n + ' on this order');
  },
  'ord-clear-search': () => {
    q = ''; const box = $('#ord-q'); if (box) box.value = '';
    drawList();
    if (box) try { box.focus(); } catch (e) { /* ignore */ }
  }
};
