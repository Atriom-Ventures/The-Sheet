// The training packet: the new-hire pocket cards as data, in the Training repo's packet.json. One set of
// words prints every copy, and a card's approval clears the moment its words change.
//
// The file: { type: 'the-sheet-packet', schema: 1, updated, cards: [card, …], gone }
//   card:  { id, name, eyebrow, accent, sides: { front: [block, …], back: [block, …] }, approval, updated, by }
//          name is what the app calls the card; eyebrow prints above the title in the card's heading
//          blocks; accent is the card's colour (#RRGGBB). A card with nothing on its back is one-sided.
//   block: { id, kind, panel, …the fields KINDS gives its kind, accent, always, bottom }
//          A side is a Letter page folded in quarters. Its panels are numbered in the order the card
//          reads, down the left half and then down the right: 1 top left (the cover), 2 bottom left,
//          3 top right, 4 bottom right (a 2×2 grid filled with grid-auto-flow: column). A block prints in
//          its panel, in the order its side lists it. Each side keeps its blocks in one list with the panel
//          as a field, so a move is one field changing: a merge can't leave a block in two panels, or none.
//          Flags: accent (its title in the card's colour), always (the set's ALWAYS tag), bottom (it, and
//          the blocks after it in its panel, sit at the bottom of the panel).
//   approval: { name, date, by, hash }  "Approved by name, date". hash is the card's fingerprint when it was
//          approved. Once any word changes it no longer matches, and the card reads as not approved wherever
//          it's read, whether the change came from an edit, another phone, a merge or a hand edit.
// Points (kind 'point') are numbered across the card in printed order: the front, then the back, panel 1 to 4.
// Ids (cards and blocks) are unique in the file: a deletion marker names one thing only.
// A field left empty or false is left out of the file, so a field never set and one emptied read the same.
// Only replacePacket, approve, unapprove, removeItem and putBack write to this phone's packet. setField,
// addBlock, moveBlock and dropStale change a document they're given: call them inside edit('packet', …).
// Nothing here touches the page. Everything read from the file is untrusted (it can be edited by hand): the
// readers skip what they can't use, issues() says what, and the screens put every value through esc().

import { K, P, edit, whoAmI } from './state.js';
import { markGone } from './merge.js';
import { blanksIn, todayKey, clone, uid, same } from './util.js';

export const FILE_TYPE = 'the-sheet-packet';
export const SIDES = ['front', 'back'];
export const PANELS = [1, 2, 3, 4];
export const PANEL_NAMES = { 1: 'Top left', 2: 'Bottom left', 3: 'Top right', 4: 'Bottom right' };

/* ---------- the kinds of block ----------
   Each kind's fields, in the order an editor shows them. Types: text (a line of words), lines (a list of
   lines), bool, count (a whole number from min to max), room (a room id from the floor plans) and list
   (lines with fields of their own, each text or bool). A list is one value: two phones changing the same
   block's list keep one phone's list whole, never a mix. */
const text = (key, label) => ({ key, type: 'text', label });
const yes = (key, label) => ({ key, type: 'bool', label });
const LINE = [text('lead', 'Bold start'), text('text', 'The rest')];
const CHIP = [text('t', 'Words'), yes('solid', 'Filled in')];
export const FLAGS = [yes('accent', 'Title in the card’s colour'), yes('always', 'ALWAYS tag'), yes('bottom', 'At the bottom of its panel, with what follows it')];
const FLAG_KEYS = FLAGS.map((f) => f.key);
export const KINDS = {
  head: { label: 'Heading', fields: [{ key: 'title', type: 'lines', label: 'Title, a line each' }, { key: 'writeins', type: 'list', label: 'Lines to write on', of: [text('label', 'Label'), yes('half', 'Half width, two to a line')] }] },
  box: { label: 'Box', fields: [text('title', 'Title'), { key: 'lines', type: 'list', label: 'Lines', of: LINE }, text('quiet', 'Grey line at the end')] },
  bullets: { label: 'Bullets', fields: [text('title', 'Title'), { key: 'items', type: 'list', label: 'Bullets', of: LINE }] },
  steps: { label: 'Numbered steps', fields: [text('title', 'Title'), { key: 'items', type: 'list', label: 'Steps', of: LINE }] },
  order: { label: 'Numbered order', fields: [text('title', 'Title'), { key: 'items', type: 'list', label: 'In order', of: LINE }] },
  tags: { label: 'Tags', fields: [text('title', 'Title'), { key: 'chips', type: 'list', label: 'Tags', of: CHIP }, text('line', 'Line under them')] },
  times: { label: 'Times', fields: [text('title', 'Title'), { key: 'items', type: 'list', label: 'Times', of: [text('time', 'Time'), text('text', 'What happens')] }] },
  terms: { label: 'Words and meanings', fields: [text('title', 'Title'), { key: 'items', type: 'list', label: 'Words', of: [text('term', 'Word'), text('text', 'What it means')] }] },
  group: { label: 'Group heading', fields: [text('title', 'Title')] },
  point: { label: 'Point', fields: [text('title', 'Title'), text('tag', 'Tag before the title'), { key: 'chips', type: 'list', label: 'Tags in a row, arrows between', of: CHIP }, yes('banner', 'Title as a banner'), text('trigger', 'The “If…”, in bold'), text('action', 'What to do'), text('because', 'Why, in grey')] },
  writein: { label: 'Write-in sets', fields: [text('title', 'Title'), text('note', 'Grey note beside the title'), { key: 'labels', type: 'lines', label: 'Labels in a set, a line each' }, { key: 'pairs', type: 'count', label: 'Sets', min: 1, max: 6 }] },
  map: { label: 'Floor plan', fields: [text('title', 'Title'), { key: 'room', type: 'room', label: 'Room', need: true }, text('caption', 'Key under it')] },
  codes: { label: 'Codes', fields: [text('title', 'Title'), { key: 'items', type: 'list', label: 'Codes', of: [text('code', 'Code'), text('text', 'What it means'), yes('solid', 'Filled in')] }] },
  info: { label: 'Info box', fields: [text('title', 'Title'), { key: 'items', type: 'list', label: 'Labelled values', of: [text('label', 'Label'), text('value', 'Value'), yes('big', 'Big'), yes('sub', 'Small, under the one before')] }] }
};

const TOP_KEYS = new Set(['type', 'schema', 'updated', 'cards', 'gone']);
const CARD_KEYS = new Set(['id', 'name', 'eyebrow', 'accent', 'sides', 'approval', 'updated', 'by']);
const BASE_KEYS = ['id', 'kind', 'panel'];
const ID_RE = /^[A-Za-z0-9_.~:@+-]{1,120}$/;
const RESERVED = new Set(['__proto__', 'constructor', 'prototype', 'hasOwnProperty', 'toString', 'valueOf']);

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => isObj(o) && Object.prototype.hasOwnProperty.call(o, k);
const arr = (v) => (Array.isArray(v) ? v : []);
const okId = (v) => typeof v === 'string' && ID_RE.test(v) && !/^\.+$/.test(v) && !RESERVED.has(v);
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
const okColor = (v) => typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v);
const okPanel = (v) => Number.isInteger(v) && v >= 1 && v <= 4;
/* A panel as the readers take it: 1 to 4, or the same written as text. 0 when it isn't one. */
const toPanel = (v) => { const n = typeof v === 'string' && /^\s*[1-4]\s*$/.test(v) ? +v : v; return okPanel(n) ? n : 0; };
/* Words as the readers take them: text trimmed, a number as text, anything else empty. */
const txt = (v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
const short = (v) => String(v).slice(0, 30);
const an = (label) => (/^[aeiou]/i.test(label) ? 'An ' : 'A ') + label.toLowerCase();
/* "Card 1, front block 3 has no usable id" but "…(b-x): title isn't text". */
const join = (who, p) => who + (/^(has|names|is|isn’t) /.test(p) ? ' ' : ': ') + p;

/* ---------- checking a value against its field ---------- */
function typeError(f, v) {
  const k = f.key;
  if (f.type === 'text') return typeof v === 'string' ? '' : k + ' isn’t text';
  if (f.type === 'bool') return typeof v === 'boolean' ? '' : k + ' isn’t yes or no';
  if (f.type === 'room') return okId(v) ? '' : k + ' isn’t a room id';
  if (f.type === 'count') return Number.isInteger(v) && v >= f.min && v <= f.max ? '' : k + ' isn’t a whole number from ' + f.min + ' to ' + f.max;
  if (f.type === 'lines') return Array.isArray(v) && v.every((s) => typeof s === 'string') ? '' : k + ' isn’t a list of lines';
  if (f.type === 'list') {
    if (!Array.isArray(v)) return k + ' isn’t a list';
    const keys = new Set(f.of.map((g) => g.key));
    for (let i = 0; i < v.length; i++) {
      const x = v[i], at = k + ': line ' + (i + 1);
      if (!isObj(x)) return at + ' isn’t readable';
      for (const key of Object.keys(x)) if (!keys.has(key)) return at + ' has a field the packet doesn’t use: ' + short(key);
      for (const g of f.of) if (own(x, g.key)) { const e = typeError(g, x[g.key]); if (e) return at + ': ' + e; }
    }
    return '';
  }
  return k + ' isn’t readable';
}
/* What a block's fields have wrong, as an import sees it (its id, kind and panel checked apart). */
function fieldProblems(b, k) {
  const out = [];
  const allowed = new Set(BASE_KEYS.concat(FLAG_KEYS, k.fields.map((f) => f.key)));
  for (const key of Object.keys(b)) if (!allowed.has(key)) out.push('has a field the packet doesn’t use: ' + short(key));
  for (const f of FLAGS.concat(k.fields)) {
    if (own(b, f.key)) { const e = typeError(f, b[f.key]); if (e) out.push(e); }
    else if (f.need) out.push('names no ' + f.label.toLowerCase());
  }
  return out;
}
function hasWords(b, k) {
  return k.fields.some((f) => {
    const v = b[f.key];
    if (f.type === 'text') return txt(v) !== '';
    if (f.type === 'room') return okId(v);
    if (f.type === 'lines') return arr(v).some((s) => txt(s) !== '');
    if (f.type === 'list') return arr(v).some((x) => isObj(x) && f.of.some((g) => g.type === 'text' && txt(x[g.key]) !== ''));
    return false;
  });
}
/* The first thing wrong with a block, as an import sees it; '' when nothing is. */
function blockError(b) {
  if (!isObj(b)) return 'isn’t readable';
  if (!okId(b.id)) return 'has no usable id';
  const k = KINDS[b.kind];
  if (!k) return 'is a kind the packet doesn’t use: ' + short(b.kind);
  if (!okPanel(b.panel)) return 'has no panel 1 to 4';
  const p = fieldProblems(b, k);
  if (p.length) return p[0];
  return hasWords(b, k) ? '' : 'has no words';
}
/* For a screen, before it writes: '' when value suits that field of that kind, else why not. */
export function fieldError(kind, key, value) {
  const k = KINDS[kind];
  if (!k) return 'The packet doesn’t have that kind of block.';
  if (key === 'panel') return okPanel(value) ? '' : 'panel isn’t 1 to 4';
  const f = FLAGS.find((x) => x.key === key) || k.fields.find((x) => x.key === key);
  return f ? typeError(f, value) : an(k.label) + ' doesn’t have ' + short(key) + '.';
}

/* ---------- reading the cards ---------- */
function normField(f, v) {
  if (f.type === 'text') return txt(v);
  if (f.type === 'room') return okId(v) ? v : '';
  if (f.type === 'bool') return v === true;
  if (f.type === 'count') { const n = typeof v === 'string' && /^\s*\d+\s*$/.test(v) ? +v : v; return Number.isInteger(n) ? Math.min(f.max, Math.max(f.min, n)) : f.min; }
  if (f.type === 'lines') return arr(v).filter((s) => typeof s === 'string' || (typeof s === 'number' && Number.isFinite(s))).map(txt);
  if (f.type === 'list') return arr(v).filter(isObj).map((x) => { const o = {}; f.of.forEach((g) => { o[g.key] = normField(g, x[g.key]); }); return o; });
  return '';
}
/* A block as the screens get it: every field of its kind present, of its type. null when it can't print. */
function normBlock(b, used) {
  if (!isObj(b) || !okId(b.id) || used.has(b.id)) return null;
  const k = KINDS[b.kind], panel = toPanel(b.panel);
  if (!k || !panel) return null;
  used.add(b.id);
  const o = { id: b.id, kind: b.kind, panel };
  FLAG_KEYS.forEach((f) => { o[f] = b[f] === true; });
  k.fields.forEach((f) => { o[f.key] = normField(f, b[f.key]); });
  return o;
}
/* The file's cards that can be read: objects with a usable id not used before. */
function cardList(doc) {
  const list = [], seen = new Set();
  for (const c of arr(isObj(doc) ? doc.cards : null)) {
    if (!isObj(c) || !okId(c.id) || seen.has(c.id)) continue;
    seen.add(c.id); list.push(c);
  }
  return { list, seen };
}
function normCard(c, used) {
  const sides = {};
  for (const s of SIDES) {
    const kept = [];
    arr(isObj(c.sides) ? c.sides[s] : null).forEach((b) => { const nb = normBlock(b, used); if (nb) kept.push(nb); });
    sides[s] = kept.map((b, i) => [b, i]).sort((x, y) => x[0].panel - y[0].panel || x[1] - y[1]).map((x) => x[0]);
  }
  let n = 0;
  SIDES.forEach((s) => sides[s].forEach((b) => { if (b.kind === 'point') b.n = ++n; }));
  return { id: c.id, name: txt(c.name), eyebrow: txt(c.eyebrow), accent: okColor(c.accent) ? c.accent : '', sides, approval: approvalOf(c), updated: isDay(c.updated) ? c.updated : '', by: txt(c.by) };
}
/* Every card, in the file's order. Each side's blocks come in printed order (panel 1 to 4, then as
   listed), points carry their number n, and approval is { name, date, by } or null. Fresh copies: change
   the packet through the writers below, never through these. */
export function cards(doc = K()) {
  const { list, seen } = cardList(doc);
  const used = new Set(seen);
  return list.map((c) => normCard(c, used));
}
export const card = (id, doc = K()) => cards(doc).find((c) => c.id === id) || null;
/* A block, with the card, side and panel it's on. null for a card's id or anything else. */
export function findBlock(id, doc = K()) {
  for (const c of cards(doc)) for (const s of SIDES) { const b = c.sides[s].find((x) => x.id === id); if (b) return { card: c, side: s, panel: b.panel, block: b }; }
  return null;
}
/* A side of a card from cards(), as four panels: [[blocks of panel 1], …, [panel 4]]. */
export function panelsOf(c, side) {
  const out = [[], [], [], []];
  const list = isObj(c) && isObj(c.sides) ? arr(c.sides[side]) : [];
  list.forEach((b) => { const p = isObj(b) ? toPanel(b.panel) : 0; if (p) out[p - 1].push(b); });
  return out;
}
/* A card's points in printed order: [{ block, n, side, panel }]. Takes an id or a card from cards(). */
export function points(cardOrId, doc = K()) {
  const c = typeof cardOrId === 'string' ? card(cardOrId, doc) : cardOrId;
  if (!isObj(c) || !isObj(c.sides)) return [];
  const out = [];
  SIDES.forEach((s) => arr(c.sides[s]).forEach((b) => { if (isObj(b) && b.kind === 'point') out.push({ block: b, n: b.n, side: s, panel: b.panel }); }));
  return out;
}
/* One thing a day for the huddle, in card order: each card's points, or, for a card with none, its
   titled sections (a heading or group heading isn't one). [{ card, block, side, panel, n }], n counting
   within the card. */
export function huddleList(doc = K()) {
  const out = [];
  for (const c of cards(doc)) {
    const all = SIDES.flatMap((s) => c.sides[s].map((b) => ({ b, s })));
    const pts = all.filter((x) => x.b.kind === 'point');
    const use = pts.length ? pts : all.filter((x) => x.b.kind !== 'head' && x.b.kind !== 'group' && typeof x.b.title === 'string' && x.b.title !== '');
    use.forEach((x, i) => out.push({ card: c, block: x.b, side: x.s, panel: x.b.panel, n: i + 1 }));
  }
  return out;
}
/* A short name for a block in lists and Follow-ups: its title, else its first words, else its kind. */
export function blockLabel(b) {
  if (!isObj(b)) return '';
  const t = Array.isArray(b.title) ? b.title.map(txt).filter(Boolean).join(' ') : txt(b.title);
  if (t) return t;
  if (txt(b.trigger)) return txt(b.trigger);
  for (const key of ['items', 'lines', 'chips', 'writeins', 'labels']) {
    for (const x of arr(b[key])) {
      if (!isObj(x)) { if (txt(x)) return txt(x); continue; }
      for (const f of ['lead', 'text', 'term', 'code', 'label', 'value', 't', 'time']) if (txt(x[f])) return txt(x[f]);
    }
  }
  if (txt(b.caption)) return txt(b.caption);
  return KINDS[b.kind] ? KINDS[b.kind].label : 'Block';
}
/* Every word a block from cards() prints. */
function wordsOf(b) {
  const k = KINDS[b.kind];
  if (!k) return [];
  return k.fields.flatMap((f) => {
    const v = b[f.key];
    if (f.type === 'text') return [v];
    if (f.type === 'lines') return arr(v);
    if (f.type === 'list') return arr(v).flatMap((x) => f.of.filter((g) => g.type === 'text').map((g) => x[g.key]));
    return [];
  }).filter((s) => typeof s === 'string' && s);
}

/* ---------- the fingerprint and approvals ----------
   The fingerprint covers everything stored on the card (every block, every word, flag, number, panel and
   their order; its name, eyebrow and colour), but not updated, by or the approval itself. The stored card is
   used, not the readers' copy, so a hand edit the readers would tidy away still counts as a change. */
const SKIP = new Set(['updated', 'by']);
function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (isObj(v)) return '{' + Object.keys(v).filter((k) => !SKIP.has(k)).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
function fnv(s, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return ('0000000' + h.toString(16)).slice(-8);
}
const rawCard = (doc, id) => arr(isObj(doc) ? doc.cards : null).find((c) => isObj(c) && c.id === id) || null;
/* Takes a card's id, or a card as stored (not a copy from cards()). */
export function fingerprint(cardOrId, doc = K()) {
  const c = typeof cardOrId === 'string' ? rawCard(doc, cardOrId) : cardOrId;
  const bare = isObj(c) ? Object.assign({}, c) : null;
  if (bare) delete bare.approval;
  const s = canon(bare);
  return fnv(s, 2166136261) + fnv(s, 3323198485);
}
/* { name, date, by } while the approval matches the card as it is now; otherwise null. Takes a card's id,
   or a card as stored. A card from cards() already carries this as its approval. */
export function approvalOf(cardOrId, doc = K()) {
  const c = typeof cardOrId === 'string' ? rawCard(doc, cardOrId) : cardOrId;
  if (!isObj(c) || !isObj(c.approval)) return null;
  const a = c.approval, name = txt(a.name);
  if (!name || !isDay(a.date) || typeof a.hash !== 'string' || !a.hash || a.hash !== fingerprint(c)) return null;
  return { name, date: a.date, by: txt(a.by) };
}
export const isApproved = (cardOrId, doc = K()) => !!approvalOf(cardOrId, doc);
/* Takes off approvals that no longer match their card, so an undone change can't bring one back. Changes
   the document it's given; returns how many it took off. */
export function dropStale(doc) {
  let n = 0;
  arr(isObj(doc) ? doc.cards : null).forEach((c) => { if (own(c, 'approval') && !approvalOf(c)) { delete c.approval; n++; } });
  return n;
}

/* ---------- a packet from a file ---------- */
export const isPacket = (j) => isObj(j) && (j.type === FILE_TYPE || (Array.isArray(j.cards) && j.cards.length > 0 && !Array.isArray(j.lists) && j.cards.every((c) => isObj(c) && isObj(c.sides))));
/* Reads a packet.json and checks all of it before anything changes: { ok: true, doc, counts: { cards,
   blocks, points } } or { ok: false, error }. Unique ids, known kinds, panels 1 to 4, every field of the
   right type and nothing the packet doesn't use, a room for every floor plan, words on every block.
   Nothing comes in approved: approvals in the file are left out, and so are deletion markers. Everything
   else comes back exactly as the file has it. */
export function readPacket(json) {
  const bad = (error) => ({ ok: false, error });
  if (!isObj(json) || (own(json, 'type') && json.type !== FILE_TYPE)) return bad('That file isn’t a training packet.');
  if (own(json, 'schema') && json.schema !== 1) return bad(typeof json.schema === 'number' && json.schema > 1 ? 'That packet was made by a newer version of the app. Check for an app update in More, then try again.' : 'That file’s schema isn’t one the app knows.');
  if (!Array.isArray(json.cards)) return bad('That file has no cards list, so it isn’t a training packet.');
  for (const k of Object.keys(json)) if (!TOP_KEYS.has(k)) return bad('That file has something the packet doesn’t use: ' + short(k) + '.');
  if (own(json, 'updated') && json.updated !== null && !isDay(json.updated)) return bad('The file’s updated isn’t a date (YYYY-MM-DD).');
  if (!json.cards.length) return bad('That packet has no cards.');
  const seen = new Set(), doc = { type: FILE_TYPE, schema: 1, updated: isDay(json.updated) ? json.updated : todayKey(), cards: [] };
  let blocks = 0, pts = 0;
  for (let ci = 0; ci < json.cards.length; ci++) {
    const c = json.cards[ci], cn = 'Card ' + (ci + 1) + (isObj(c) && txt(c.name) ? ' (' + txt(c.name).slice(0, 40) + ')' : '');
    if (!isObj(c)) return bad(cn + ' isn’t readable.');
    if (!okId(c.id)) return bad(cn + ' has no usable id.');
    if (seen.has(c.id)) return bad(cn + ' has the same id as something else in the file: ' + c.id + '.');
    seen.add(c.id);
    for (const k of Object.keys(c)) if (!CARD_KEYS.has(k)) return bad(cn + ' has a field the packet doesn’t use: ' + short(k) + '.');
    if (!txt(c.name) || typeof c.name !== 'string') return bad(cn + ' has no name.');
    if (own(c, 'eyebrow') && typeof c.eyebrow !== 'string') return bad(cn + ': eyebrow isn’t text.');
    if (own(c, 'accent') && !okColor(c.accent)) return bad(cn + ': accent isn’t a colour like #1F5FCC.');
    if (own(c, 'updated') && !isDay(c.updated)) return bad(cn + ': updated isn’t a date (YYYY-MM-DD).');
    if (own(c, 'by') && typeof c.by !== 'string') return bad(cn + ': by isn’t text.');
    if (!isObj(c.sides)) return bad(cn + ' has no sides.');
    for (const s of Object.keys(c.sides)) if (!SIDES.includes(s)) return bad(cn + ' has a side the packet doesn’t use: ' + short(s) + '. Sides are front and back.');
    let n = 0;
    for (const s of SIDES) {
      if (!own(c.sides, s)) continue;
      if (!Array.isArray(c.sides[s])) return bad(cn + ': the ' + s + ' isn’t a list of blocks.');
      for (let bi = 0; bi < c.sides[s].length; bi++) {
        const b = c.sides[s][bi], bn = cn + ', ' + s + ' block ' + (bi + 1) + (isObj(b) && okId(b.id) ? ' (' + b.id + ')' : '');
        const e = blockError(b);
        if (e) return bad(join(bn, e) + '.');
        if (seen.has(b.id)) return bad(bn + ' has the same id as something else in the file.');
        seen.add(b.id); n++; blocks++;
        if (b.kind === 'point') pts++;
      }
    }
    if (!n) return bad(cn + ' has nothing on it.');
    const kept = clone(c); delete kept.approval;
    doc.cards.push(kept);
  }
  return { ok: true, doc, counts: { cards: doc.cards.length, blocks, points: pts } };
}

/* ---------- things worth a look ----------
   Not errors the app fixes: a list for whoever keeps the packet, of what the readers skip (it doesn't
   print) or can't use. [{ card, id, text }]: the card's id and the block's, where there is one. */
export function issues(doc = K()) {
  const out = [], add = (c, id, t) => { out.push({ card: c, id, text: t }); };
  if (!isObj(doc)) return out;
  if (own(doc, 'cards') && !Array.isArray(doc.cards)) { add('', '', 'The packet’s cards aren’t a list, so nothing prints. Fix the file.'); return out; }
  const seen = new Set(), good = [];
  arr(doc.cards).forEach((c, ci) => {
    const cn = 'Card ' + (ci + 1) + (isObj(c) && txt(c.name) ? ' (' + txt(c.name).slice(0, 40) + ')' : '');
    if (!isObj(c)) return add('', '', cn + ' isn’t readable, so it doesn’t print.');
    if (!okId(c.id)) return add('', '', cn + ' has no usable id, so it doesn’t print.');
    if (seen.has(c.id)) return add(c.id, '', cn + ' has the same id as another card, so it doesn’t print.');
    seen.add(c.id); good.push([c, cn]);
  });
  for (const [c, cn] of good) {
    if (!txt(c.name)) add(c.id, '', cn + ' has no name.');
    for (const k of Object.keys(c)) if (!CARD_KEYS.has(k)) add(c.id, '', cn + ' has a field the packet doesn’t use: ' + short(k) + '.');
    if (own(c, 'accent') && !okColor(c.accent)) add(c.id, '', cn + ': its colour isn’t one the app can use (#RRGGBB), so it’s left out.');
    if (!isObj(c.sides)) { add(c.id, '', cn + ' has no sides, so nothing on it prints.'); continue; }
    for (const s of Object.keys(c.sides)) if (!SIDES.includes(s)) add(c.id, '', cn + ' has a side the packet doesn’t use (' + short(s) + '), so it doesn’t print.');
    for (const s of SIDES) {
      const v = c.sides[s];
      if (v == null) continue;
      if (!Array.isArray(v)) { add(c.id, '', cn + ': the ' + s + ' isn’t a list of blocks, so it doesn’t print.'); continue; }
      v.forEach((b, bi) => {
        const bn = cn + ', ' + s + ' block ' + (bi + 1);
        if (!isObj(b)) return add(c.id, '', bn + ' isn’t readable, so it doesn’t print.');
        if (!okId(b.id)) return add(c.id, '', bn + ' has no usable id, so it doesn’t print.');
        const lbl = bn + ' (' + b.id + ')';
        if (seen.has(b.id)) return add(c.id, b.id, lbl + ' has the same id as something else in the packet, so it doesn’t print.');
        const k = KINDS[b.kind];
        if (!k) return add(c.id, b.id, lbl + ' is a kind the app doesn’t know (' + short(b.kind) + '), so it doesn’t print.');
        if (!toPanel(b.panel)) return add(c.id, b.id, lbl + ' has no panel 1 to 4, so it doesn’t print.');
        seen.add(b.id);
        fieldProblems(b, k).forEach((p) => add(c.id, b.id, join(lbl, p) + '.'));
      });
    }
  }
  return out;
}

/* Anything in [brackets] in the packet's words, for Lead → Follow-ups:
   [{ kind: 'packet', card, id, title, blanks }]. id is the block's, or the card's for its own words. */
export function blanks(doc = K()) {
  const out = [];
  const plain = (s) => s.replace(/\[[^\]]*\]/g, '___');
  for (const c of cards(doc)) {
    const name = c.name || 'Card';
    const own2 = blanksIn(c.name).concat(blanksIn(c.eyebrow));
    if (own2.length) out.push({ kind: 'packet', card: c.id, id: c.id, title: plain(name), blanks: own2 });
    for (const s of SIDES) for (const b of c.sides[s]) {
      const bs = wordsOf(b).flatMap((w) => blanksIn(w));
      if (bs.length) out.push({ kind: 'packet', card: c.id, id: b.id, title: plain(name + ': ' + blockLabel(b)), blanks: bs });
    }
  }
  return out;
}

/* The floor plans' room a map block names, in the version in use: { state, room }. state is ok, closed
   (closed for work) or missing (no such room, no room named, or no version in use); room is the floor
   plans' own room, or null. Takes a block or a room id; plans for tests (this phone's by default). */
export function mapRoom(block, plans) {
  const pl = isObj(plans) ? plans : P();
  const id = typeof block === 'string' ? block : (isObj(block) ? block.room : '');
  if (!okId(id)) return { state: 'missing', room: null };
  const live = typeof pl.live === 'string' ? pl.live : null;
  const v = live == null ? null : arr(pl.versions).find((x) => isObj(x) && x.id === live);
  const r = v ? arr(v.rooms).find((x) => isObj(x) && x.id === id) : null;
  if (!r) return { state: 'missing', room: null };
  return { state: r.closed === true ? 'closed' : 'ok', room: r };
}

/* ---------- helpers that change a document they're given ----------
   For screens, inside edit('packet', (d) => …). Each change marks its card changed (updated today, by
   this phone) and takes off an approval it made stale. A change to nothing (the same value) changes
   nothing, not even the date. */
function locate(doc, id) {
  if (!okId(id)) return null;
  for (const c of arr(isObj(doc) ? doc.cards : null)) {
    if (!isObj(c) || !isObj(c.sides)) continue;
    for (const s of SIDES) {
      const list = c.sides[s];
      if (!Array.isArray(list)) continue;
      const i = list.findIndex((b) => isObj(b) && b.id === id);
      if (i >= 0) return { card: c, side: s, list, index: i };
    }
  }
  return null;
}
function idsOf(doc) {
  const out = new Set();
  for (const c of arr(isObj(doc) ? doc.cards : null)) {
    if (!isObj(c)) continue;
    if (okId(c.id)) out.add(c.id);
    if (isObj(c.sides)) for (const s of Object.keys(c.sides)) for (const b of arr(c.sides[s])) if (isObj(b) && okId(b.id)) out.add(b.id);
  }
  return out;
}
function touch(c) { c.updated = todayKey(); const who = whoAmI(); if (who) c.by = who; }
const isEmpty = (f, v) => v == null || v === '' || v === false || (Array.isArray(v) && !v.length) || (f.type === 'count' && v === f.min);
/* A value as it's stored: text trimmed, empty lines dropped, list fields that are empty or false left out. */
function pruned(f, v) {
  if (f.type === 'text') return v.trim();
  if (f.type === 'lines') return v.map((s) => s.trim()).filter(Boolean);
  if (f.type === 'list') return v.map((x) => { const o = {}; f.of.forEach((g) => { if (!own(x, g.key)) return; const y = g.type === 'text' ? x[g.key].trim() : x[g.key]; if (y !== '' && y !== false) o[g.key] = y; }); return o; });
  return v;
}
function setOne(c, holder, key, v, f) {
  if (isEmpty(f, v)) { if (!own(holder, key)) return; delete holder[key]; }
  else { if (own(holder, key) && same(holder[key], v)) return; holder[key] = v; }
  touch(c);
}
/* Writes one field of a block, or a card's name, eyebrow or accent. '' when done (or nothing to change),
   else why not. A block's id, kind and panel aren't fields: moveBlock moves a block. */
export function setField(doc, id, key, value) {
  const c = rawCard(doc, id);
  if (c) {
    if (key === 'name') { if (typeof value !== 'string' || !value.trim()) return 'A card needs a name.'; setOne(c, c, key, value.trim(), { type: 'text' }); }
    else if (key === 'eyebrow') { if (value != null && typeof value !== 'string') return 'eyebrow isn’t text'; setOne(c, c, key, value == null ? '' : value.trim(), { type: 'text' }); }
    else if (key === 'accent') { if (value != null && value !== '' && !okColor(value)) return 'accent isn’t a colour like #1F5FCC'; setOne(c, c, key, value || '', { type: 'text' }); }
    else return 'A card’s ' + short(key) + ' isn’t something to change here.';
    dropStale(doc);
    return '';
  }
  const at = locate(doc, id);
  if (!at) return 'Nothing with that id.';
  const b = at.list[at.index], k = KINDS[b.kind];
  if (!k) return 'The packet doesn’t have that kind of block.';
  if (BASE_KEYS.includes(key)) return key === 'panel' ? 'A block moves with moveBlock.' : 'A block’s ' + key + ' doesn’t change.';
  const f = FLAGS.find((x) => x.key === key) || k.fields.find((x) => x.key === key);
  if (!f) return an(k.label) + ' doesn’t have ' + short(key) + '.';
  const blank = value == null || value === '' || (Array.isArray(value) && !value.length);
  if (blank) { if (f.need) return an(k.label) + ' block needs a ' + f.label.toLowerCase() + '.'; }
  else { const e = typeError(f, value); if (e) return e; }
  const v = blank ? '' : pruned(f, value);
  setOne(at.card, b, key, v, f);
  dropStale(doc);
  return '';
}
/* Adds an empty block of a kind to a card's side, in a panel: at the end of the panel, or before a block
   on the same side. Returns its new id, or '' when it can't. */
export function addBlock(doc, cardId, side, panel, kind, before) {
  const c = rawCard(doc, cardId);
  if (!c || !SIDES.includes(side) || !KINDS[kind] || !okPanel(panel)) return '';
  const list = isObj(c.sides) && Array.isArray(c.sides[side]) ? c.sides[side] : [];
  let at = list.length;
  if (before != null && before !== '') { at = list.findIndex((b) => isObj(b) && b.id === before); if (at < 0) return ''; }
  const taken = idsOf(doc);
  let id = uid('b');
  while (taken.has(id) || !okId(id)) id = uid('b');
  if (!isObj(c.sides)) c.sides = {};
  if (!Array.isArray(c.sides[side])) c.sides[side] = list;
  c.sides[side].splice(at, 0, { id, kind, panel });
  touch(c);
  dropStale(doc);
  return id;
}
/* Moves a block to a panel on its own side: before a block there, or to the end of the panel. True when
   it's where it was asked to be (a move to where it already is changes nothing); false when it can't. */
export function moveBlock(doc, id, panel, before) {
  const at = locate(doc, id);
  if (!at || !okPanel(panel)) return false;
  const list = at.list, b = list[at.index];
  if (before != null && before !== '') {
    if (before === id || !list.some((x) => isObj(x) && x.id === before)) return false;
  } else if (toPanel(b.panel) === panel && !list.slice(at.index + 1).some((x) => isObj(x) && toPanel(x.panel) === panel)) {
    return true; // already the last in that panel
  }
  const next = list.filter((x) => x !== b);
  const k = before != null && before !== '' ? next.findIndex((x) => isObj(x) && x.id === before) : next.length;
  next.splice(k, 0, b);
  if (b.panel === panel && next.every((x, i) => x === list[i])) return true;
  list.splice(0, list.length, ...next);
  b.panel = panel;
  touch(at.card);
  dropStale(doc);
  return true;
}

/* ---------- writing to this phone's packet ---------- */
/* Puts a packet from readPacket on this phone in place of the one there. Whatever it leaves out (a card, a
   block) is deleted on purpose, so it gets a deletion marker, as removeItem gives: an old copy of the
   packet can't bring it back. Markers for anything it brings back are lifted; the rest stay. Nothing comes
   in approved. */
export function replacePacket(doc) {
  edit('packet', (d) => {
    const gone = isObj(d.gone) ? Object.assign({}, d.gone) : {};
    const keep = idsOf(doc), when = new Date().toISOString();
    idsOf(d).forEach((id) => { if (!keep.has(id) && !own(gone, id)) gone[id] = when; });
    keep.forEach((id) => { delete gone[id]; });
    for (const k of Object.keys(d)) delete d[k];
    Object.assign(d, clone(doc));
    delete d.gone;
    arr(d.cards).forEach((c) => { if (isObj(c)) delete c.approval; });
    if (Object.keys(gone).length) d.gone = gone;
  });
}
/* Records "Approved by name, date" on a card (Day One, Card 2), tied to its words as they are now. Any
   later change clears it. False for no name, a date that isn't YYYY-MM-DD, or no such card. */
export function approve(cardId, name, date) {
  const nm = typeof name === 'string' ? name.trim() : '';
  if (!nm || !isDay(date) || !rawCard(K(), cardId)) return false;
  const by = whoAmI() || '';
  edit('packet', (d) => {
    const c = rawCard(d, cardId);
    if (c) c.approval = { name: nm, date, by, hash: fingerprint(c) };
  });
  return true;
}
export function unapprove(cardId) {
  const c0 = rawCard(K(), cardId);
  if (!c0) return false;
  if (own(c0, 'approval')) edit('packet', (d) => { const c = rawCard(d, cardId); if (c) delete c.approval; });
  return true;
}
/* Deletes a block and leaves a deletion marker, so an old phone or an old backup can't bring it back.
   Returns what it took and where from, { card, side, index, after, block } for putBack, or null when
   there's no such block (a card isn't deleted this way). */
export function removeItem(id) {
  if (!locate(K(), id)) return null;
  let out = null;
  edit('packet', (d) => {
    const at = locate(d, id);
    if (!at) return;
    const prev = at.index > 0 ? at.list[at.index - 1] : null;
    const [b] = at.list.splice(at.index, 1);
    out = { card: at.card.id, side: at.side, index: at.index, after: isObj(prev) && typeof prev.id === 'string' ? prev.id : '', block: clone(b) };
    markGone(d, id);
    touch(at.card);
    dropStale(d);
  });
  return out;
}
/* Undo for removeItem: puts the block back after the block it followed (or at the same place in the list,
   if that one's gone too) and lifts its deletion marker. Only the block: an approval the delete took off
   stays off. False when its card is gone or something with its id is already there. */
export function putBack(rec) {
  if (!isObj(rec) || !isObj(rec.block) || !okId(rec.block.id) || !SIDES.includes(rec.side) || typeof rec.card !== 'string') return false;
  const d0 = K();
  if (!rawCard(d0, rec.card) || idsOf(d0).has(rec.block.id)) return false;
  let ok = false;
  edit('packet', (d) => {
    const c = rawCard(d, rec.card);
    if (!c || idsOf(d).has(rec.block.id)) return;
    if (!isObj(c.sides)) c.sides = {};
    if (!Array.isArray(c.sides[rec.side])) c.sides[rec.side] = [];
    const list = c.sides[rec.side];
    const j = rec.after ? list.findIndex((b) => isObj(b) && b.id === rec.after) : -1;
    const at = !rec.after ? 0 : j >= 0 ? j + 1 : Math.min(list.length, Math.max(0, Number.isInteger(rec.index) ? rec.index : list.length));
    list.splice(at, 0, clone(rec.block));
    if (isObj(d.gone)) { delete d.gone[rec.block.id]; if (!Object.keys(d.gone).length) delete d.gone; }
    touch(c);
    dropStale(d);
    ok = true;
  });
  return ok;
}
