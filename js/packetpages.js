// The training packet's pages: each card drawn on Letter paper (816×1056 px), four panels in a 2×2 grid that
// fills down the left, then down the right, from the cards the packet readers hand back (js/packet.js).
// This file holds layout only. Every word on a page comes from the file; nothing is typed in here.
//
// A page is drawn for the screen (scaled into a frame, with fold lines) and for paper (full size, no fold
// lines, no margin of its own). Its colours are fixed, not the app's theme, so a page looks like paper in the
// dark theme too: the stylesheet sets the page's own colour variables, which the floor plans' drawing uses.

import { esc, fmtRev } from './util.js';
import { mapRoom } from './packet.js';
import { roomSVG } from './views/maps.js';
import { appMode } from './sync.js';
import { packApproval } from './floorpack.js';
export { loadFonts } from './card3pages.js';

const arr = (v) => (Array.isArray(v) ? v : []);
/* Words on a page. [Brackets] are blanks still to fill in: they print as a ruled gap, so they show. */
const words = (s) => esc(s).replace(/\[([^\]]{1,120})\]/g, '<span class="pk-blank">$1</span>');
const hex = (c) => (/^#[0-9A-Fa-f]{6}$/.test(c || '') ? c : '#15202A');

/* A card's revision: the day of its latest change or approval. Printed copies are compared with it. */
export function cardRev(c) {
  const u = /^\d{4}-\d\d-\d\d/.test(c.updated || '') ? c.updated.slice(0, 10) : '';
  const a = c.approval && /^\d{4}-\d\d-\d\d$/.test(c.approval.date || '') ? c.approval.date : '';
  return a > u ? a : u;
}

const lead = (o) => (o.lead ? '<b>' + words(o.lead) + '</b> ' : '') + words(o.text);
const alwaysTag = (b) => (b.always ? ' <span class="pk-always">ALWAYS</span>' : '');
const title = (b) => (b.title ? '<p class="pk-h2' + (b.accent ? ' acc' : '') + '">' + words(b.title) + alwaysTag(b) + '</p>' : (b.always ? '<p class="pk-h2">' + alwaysTag(b).trim() + '</p>' : ''));
const chips = (list, cls) => arr(list).map((c) => '<span class="pk-chip' + (c.solid ? ' solid' : '') + (cls ? ' ' + cls : '') + '">' + esc(c.t) + '</span>');

function head(b, card) {
  const ws = arr(b.writeins), rows = [];
  for (let i = 0; i < ws.length; i++) {
    if (ws[i].half && ws[i + 1] && ws[i + 1].half) { rows.push('<div class="pk-wi2"><div class="pk-wi"><span>' + words(ws[i].label) + '</span></div><div class="pk-wi"><span>' + words(ws[i + 1].label) + '</span></div></div>'); i++; }
    else if (ws[i].half) rows.push('<div class="pk-wi2"><div class="pk-wi"><span>' + words(ws[i].label) + '</span></div></div>');
    else rows.push('<div class="pk-wi"><span>' + words(ws[i].label) + '</span></div>');
  }
  return (card.eyebrow ? '<p class="pk-eb">' + words(card.eyebrow) + '</p>' : '') +
    '<p class="pk-h1">' + arr(b.title).map((t) => '<span>' + words(t) + '</span>').join('') + '</p>' + (rows.length ? '<div class="pk-wis">' + rows.join('') + '</div>' : '');
}
function point(b) {
  let top = '';
  if (b.banner && b.title) top = '<div class="pk-ptb">' + words(b.title) + '</div>';
  else if (arr(b.chips).length) top = '<div class="pk-chips">' + chips(b.chips).join('<span class="pk-arrow" aria-hidden="true">→</span>') + '</div>' + (b.title ? '<p class="pk-pt-h">' + words(b.title) + '</p>' : '');
  else if (b.tag || b.title) top = '<div class="pk-pth">' + (b.tag ? '<span class="pk-chip">' + words(b.tag) + '</span>' : '') + (b.title ? '<p class="pk-pt-h">' + words(b.title) + '</p>' : '') + '</div>';
  return '<span class="pk-n">' + esc(b.n) + '</span><div class="pk-pb">' + top +
    '<p class="pk-ptx">' + (b.trigger ? '<b>' + words(b.trigger) + '</b> ' : '') + words(b.action) + (b.because ? ' <span class="pk-bc">' + words(b.because) + '</span>' : '') + '</p></div>';
}
function mapBlock(b) {
  const m = mapRoom(b);
  let inner;
  if (m.state === 'missing' || !m.room) inner = '<p class="pk-gone">' + (b.room ? 'This room isn’t in the floor plans.' : 'No room picked yet.') + '</p>';
  else inner = roomSVG(m.room, {}) + (m.state === 'closed' ? '<p class="pk-closed"><b>Closed.</b> ' + words(m.room.closedNote || '') + '</p>' : '');
  return title(b) + '<div class="pk-mapbox">' + inner + '</div>' + (b.caption ? '<p class="pk-cap">' + words(b.caption) + '</p>' : '');
}
function info(b) {
  const cols = [];
  arr(b.items).forEach((it) => { if (it.sub && cols.length) cols[cols.length - 1].push(it); else cols.push([it]); });
  return title(b) + '<div class="pk-info">' + cols.map((col) => '<div class="pk-col">' + col.map((it) => '<span class="pk-lb' + (it.sub ? ' sub' : '') + '">' + words(it.label) + '</span><span class="pk-val' + (it.big ? ' pk-big' : '') + (it.sub ? ' sm' : '') + '">' + words(it.value) + '</span>').join('') + '</div>').join('') + '</div>';
}
const BODY = {
  box: (b) => title(b) + arr(b.lines).map((l) => '<p class="pk-ln">' + lead(l) + '</p>').join('') + (b.quiet ? '<p class="pk-quiet">' + words(b.quiet) + '</p>' : ''),
  bullets: (b) => title(b) + '<ul class="pk-bul">' + arr(b.items).map((i) => '<li>' + lead(i) + '</li>').join('') + '</ul>',
  steps: (b) => title(b) + '<ol class="pk-steps">' + arr(b.items).map((i, n) => '<li><span class="pk-disc">' + (n + 1) + '</span><span>' + lead(i) + '</span></li>').join('') + '</ol>',
  order: (b) => title(b) + '<ol class="pk-ord">' + arr(b.items).map((i, n) => '<li><span class="pk-on">' + (n + 1) + '</span><span>' + lead(i) + '</span></li>').join('') + '</ol>',
  tags: (b) => title(b) + '<div class="pk-chips">' + chips(b.chips).join('') + '</div>' + (b.line ? '<p class="pk-line">' + words(b.line) + '</p>' : ''),
  times: (b) => title(b) + '<p class="pk-times">' + arr(b.items).map((i) => '<span><b class="pk-tm">' + words(i.time) + '</b> ' + words(i.text) + '</span>').join('<span class="pk-dot"> ·</span> ') + '</p>',
  terms: (b) => title(b) + '<dl class="pk-terms">' + arr(b.items).map((i) => '<dt class="pk-term">' + words(i.term) + '</dt><dd>' + words(i.text) + '</dd>').join('') + '</dl>',
  group: (b) => '<p class="pk-group' + (b.accent ? ' acc' : '') + '">' + words(b.title) + alwaysTag(b) + '</p>',
  point: point,
  writein: (b) => '<div class="pk-wt">' + title(b) + (b.note ? '<span class="pk-note">' + words(b.note) + '</span>' : '') + '</div>' +
    Array.from({ length: Math.max(1, b.pairs || 1) }, () => '<div class="pk-pair">' + (arr(b.labels).length ? arr(b.labels).map((l) => '<div class="pk-wl"><span>' + words(l) + '</span></div>').join('') : '<div class="pk-wl"></div>') + '</div>').join(''),
  map: mapBlock,
  codes: (b) => title(b) + '<ul class="pk-codes">' + arr(b.items).map((i) => '<li><span class="pk-code' + (i.solid ? ' solid' : '') + '">' + words(i.code) + '</span><span>' + words(i.text) + '</span></li>').join('') + '</ul>',
  info: info
};
function blockHTML(b, card) {
  const flags = b.bottom ? ' pk-bot' : '';
  if (b.kind === 'point') return '<div class="pk-pt' + (b.banner ? ' pk-banner' : '') + flags + '">' + point(b) + '</div>';
  return '<div class="pk-bk k-' + esc(b.kind) + flags + '">' + (b.kind === 'head' ? head(b, card) : BODY[b.kind] ? BODY[b.kind](b) : '') + '</div>';
}

/* The line at the foot of a page, in the margin: the card, its revision, and whether it's approved. */
function footer(card) {
  // On a floor pack phone (staff mode) an approval is a date alone, from the pack's own record (floorpack.js).
  const a = appMode() === 'staff' ? packApproval(card.id) : card.approval;
  return '<footer class="pk-stamp"><span>' + words(card.name) + (cardRev(card) ? ' · Rev ' + esc(fmtRev(cardRev(card))) : '') + '</span>' +
    (a ? '<span class="pk-tag ok">Approved ' + (a.name ? 'by ' + words(a.name) + ', ' : '') + esc(fmtRev(a.date)) + '</span>' : '<span class="pk-tag draft">Draft</span>') + '</footer>';
}

/* One side of a card: its four panels. `fold` adds the screen's fold lines. */
export function pageHTML(card, side, o = {}) {
  const panels = [1, 2, 3, 4].map((n) => '<section class="pk-p" data-panel="' + n + '">' + arr(card.sides[side]).filter((b) => b.panel === n).map((b) => blockHTML(b, card)).join('') + '</section>');
  return '<section class="pk-page" data-card="' + esc(card.id) + '" data-side="' + esc(side) + '" style="--acc:' + esc(hex(card.accent)) + '">' +
    (o.fold ? '<i class="pk-fold v" aria-hidden="true"></i><i class="pk-fold h" aria-hidden="true"></i>' : '') +
    '<div class="pk-grid">' + panels.join('') + '</div>' + footer(card) + '</section>';
}
/* A page left empty, so a one-sided card can sit on the front of a sheet and leave its back blank. */
export const blankPage = (card) => '<section class="pk-page blank" data-card="' + esc(card.id) + '" data-side="blank" aria-hidden="true"></section>';
/* The sides a card prints: its front, and its back if it has one. */
export const sidesOf = (card) => (arr(card.sides.back).length ? ['front', 'back'] : ['front']);
export const SIDE_NAME = { front: 'Front', back: 'Back' };

/* How far each panel runs past the bottom (or the side) of its page, in page pixels: [{ card, side, panel, px }],
   only the ones that do. Needs a real browser, with the pages laid out at full size inside `root`. */
export function measure(root) {
  const out = [];
  Array.from(root.querySelectorAll('.pk-page')).forEach((pg) => {
    Array.from(pg.querySelectorAll('.pk-p')).forEach((p) => {
      const down = p.scrollHeight - p.clientHeight, across = p.scrollWidth - p.clientWidth;
      const wide = across > 1 && across >= down, px = wide ? across : down > 1 ? down : 0;
      if (px > 0) out.push({ card: pg.dataset.card, side: pg.dataset.side, panel: +p.dataset.panel, px, wide });
    });
  });
  return out;
}
