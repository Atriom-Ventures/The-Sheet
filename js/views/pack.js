// The training packet's screens: Book → Packet (each card, with its approval), a card's own screen (its four
// panels in the order the card reads), the pages as they print, a sheet to edit each block, approvals and
// printing. Every rule lives in packet.js (the Contract) and every word on a page comes from the file; this
// file only draws what they hand back and writes edits one field at a time.
//
// A sheet works on a copy and writes back only the fields that changed (setField), so a sync that lands while
// it's open is never undone. Anything read from the file goes into the page through esc(). Editing and approving
// are setup mode's (mode.js).

import { app } from '../app.js';
import { K, M, edit as stateEdit } from '../state.js';
import { esc, fmtRev, fmtShort, todayKey, clone, same, withBlanks, $, $$ } from '../util.js';
import { ICON, seg, empty, openSheet, closeSheet, setSheetBody, toast, armed, announce, field, input, textarea, opts } from '../ui.js';
import { canWrite, appMode } from '../sync.js';
import { packApproval, packChecked } from '../floorpack.js';
import * as pk from '../packet.js';
import { pageHTML, blankPage, sidesOf, SIDE_NAME, measure, loadFonts, cardRev } from '../packetpages.js';
import * as c3 from '../card3pages.js';
import { liveId, findV, roomsOf } from './maps.js';
import { setupOn, setSetup } from '../mode.js';

const str = (v) => (v == null || typeof v === 'object' ? '' : String(v));
const ro = () => !canWrite('packet');
const ed = () => setupOn() && !ro();
const VIEW_ONLY = 'View only: your access to the training repo can’t change the packet.';
const isDay = (v) => /^\d{4}-\d\d-\d\d$/.test(str(v));
const nameOf = (c) => c.name || 'Untitled card';
/* A floor pack phone (staff mode) reads the packet: no Print, and approvals as a date alone (packApproval). */
const staff = () => appMode() === 'staff';
const routeCard = () => String(app.route.id || '').split('/')[0];

/* Card 3 is the allergen card. It prints with the packet once it's in the new layout (schema 2). */
const withCard3 = () => c3.hasCard() && Number(M().schema) >= 2;

/* ---------- what the screens remember ---------- */
let side = 'front'; // the side the card screen lists
let ES = null; // the open editor: { type: 'block' | 'card', id, kind, base, cur }
let undo = null; // the last delete: { text, fn }
let ADD = null; // where an Add is going: { card, side, panel }
let AP = null; // an approval sheet: { id, fp }
export function leave() { undo = null; side = 'front'; ES = null; ADD = null; AP = null; }

/* ---------- does each panel fit on the paper? ----------
   Measured in the browser with the real fonts, a moment after a screen draws, and kept against the card's
   fingerprint (and what its floor plans look like now), so a change throws the old answer away. */
const fit = {}; // card id → { key, over: [{ side, panel, px }] }
let measuring = false;
const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
function mapSig(c) {
  return pk.SIDES.flatMap((s) => c.sides[s]).filter((b) => b.kind === 'map').map((b) => { const m = pk.mapRoom(b); return b.id + ':' + m.state + ':' + (m.room ? hash(JSON.stringify(m.room)) : ''); }).join('|');
}
const fitKey = (id) => { const c = pk.card(id); return c ? pk.fingerprint(id) + '|' + mapSig(c) : ''; };
const known = (id) => !!fit[id] && fit[id].key === fitKey(id);
export const overOf = (id) => (known(id) ? fit[id].over : []);
/* For tests: the measurement a browser would have made. */
export function setFit(id, over) { fit[id] = { key: fitKey(id), over: (over || []).map((o) => ({ side: o.side, panel: o.panel, px: o.px, wide: !!o.wide })) }; }
function checkFit() {
  if (measuring || typeof document === 'undefined' || !document.body || !document.body.appendChild || !document.createElement) return;
  const todo = pk.cards().filter((c) => !known(c.id));
  if (!todo.length) return;
  const probe = document.createElement('div');
  if (!probe || typeof probe.getBoundingClientRect !== 'function') return; // nothing can be laid out here (a test harness)
  measuring = true;
  const go = () => {
    try {
      const keys = {}, box = document.createElement('div');
      todo.forEach((c) => { keys[c.id] = fitKey(c.id); });
      box.className = 'pk-measure'; box.setAttribute('aria-hidden', 'true');
      box.innerHTML = todo.map((c) => sidesOf(c).map((s) => pageHTML(c, s)).join('')).join('');
      document.body.appendChild(box);
      const over = measure(box); box.remove();
      let changed = false;
      todo.forEach((c) => {
        const mine = over.filter((o) => o.card === c.id).map((o) => ({ side: o.side, panel: o.panel, px: o.px, wide: !!o.wide }));
        if (!fit[c.id] || !same(fit[c.id].over, mine)) changed = true;
        fit[c.id] = { key: keys[c.id], over: mine };
      });
      if (changed && app.route.tab === 'book' && app.route.sub === 'packet' && !document.querySelector('#sheet-root .sheet')) app.renderView();
    } catch (e) { console.warn(e); } finally { measuring = false; }
  };
  loadFonts().then(() => requestAnimationFrame(go)).catch(() => { measuring = false; });
}
const where = (o) => SIDE_NAME[o.side] + ', panel ' + o.panel;
const lines = (px) => { const n = Math.max(1, Math.ceil(px / 20)); return n + (n === 1 ? ' line' : ' lines'); };
function fitBanner(c) {
  const o = overOf(c.id);
  if (!o.length) return '';
  return '<div class="banner warn static" role="status"><strong>' + (o.length === 1 ? 'One panel is' : o.length + ' panels are') + ' too big to print.</strong>' +
    o.map((x) => esc(where(x)) + (x.wide ? ' is about ' + Math.round(x.px) + ' px wider than its panel' : ' runs about ' + lines(x.px) + ' past the bottom of its panel')).join('; ') + '. The end would be cut off. Shorten a line, or move a block to a panel with room.</div>';
}

/* ---------- small pieces ---------- */
const stateHTML = (c) => {
  if (staff()) { const a = packApproval(c.id); return a ? '<span class="pk-state ok">Approved ' + esc(fmtShort(a.date)) + '</span>' : '<span class="pk-state draft">Draft</span>'; }
  return c.approval ? '<span class="pk-state ok">Approved by ' + esc(c.approval.name) + ', ' + esc(fmtRev(c.approval.date)) + '</span>' : '<span class="pk-state draft">Draft</span>';
};
const swatch = (c) => '<span class="pk-sw" style="background:' + (c.accent ? esc(c.accent) : 'var(--line-strong)') + '" aria-hidden="true"></span>';
const viewOnlyNote = () => '<p class="note pk-ro"><b>View only.</b> Your access to the training repo can’t change the packet. You can still look at the cards and print them.</p>';
const undoBar = () => (undo && ed() ? '<div class="undo-bar" role="status"><span>' + esc(undo.text) + '</span><button class="btn small" data-act="pk-undo">Undo</button></div>' : '');
const noCard = () => empty('That card isn’t in the packet anymore. <button class="link inline" data-act="go" data-id="#book/packet">Packet</button>');

/* ---------- Book → Packet ---------- */
function homeView() {
  checkFit();
  const cs = pk.cards();
  let h = ro() ? viewOnlyNote() : '';
  h += '<div class="row-h"><h2 class="sec-h">Cards</h2></div>';
  if (!cs.length) h += empty('There are no cards in the packet yet. They arrive with the training files.', true);
  else {
    h += '<ul class="card-list pk-list">' + cs.map((c) => {
      const n = sidesOf(c).length;
      return '<li><button class="card-row pk-row" data-act="pk-open" data-id="' + esc(c.id) + '"><span class="pk-rowh">' + swatch(c) + '<span class="cat">' + withBlanks(c.eyebrow) + '</span></span>' +
        '<span class="c-title">' + withBlanks(nameOf(c)) + '</span><span class="c-why">' + n + (n === 1 ? ' side' : ' sides') + ' · ' + stateHTML(c) + (overOf(c.id).length ? ' <span class="pk-state over">Won’t fit</span>' : '') + '</span></button></li>';
    }).join('') + '</ul>';
    if (!staff()) h += '<div class="row-actions"><button class="btn" data-act="print" data-kind="packet">' + ICON.print + ' Print the packet</button></div>';
  }
  if (staff()) return h + staffCard3();
  h += '<div class="row-h"><h2 class="sec-h">Allergen card</h2></div><ul class="card-list pk-list"><li><button class="card-row pk-row" data-act="go" data-id="#book/allergens"><span class="cat">Card 3 · allergen card</span><span class="c-title">Rows, pages and the kitchen check</span>' +
    '<span class="c-why">' + (withCard3() ? 'Prints after Card 2, front and back. Its menu pages print from its own screens.' : 'Card 3 isn’t in the printed packet yet: ' + (c3.hasCard() ? 'the allergen card is still the first layout.' : 'there’s no allergen card yet.')) + '</span></button></li></ul>';
  return h;
}

/* The allergen card on a staff phone: it opens when the pack holds it as the kitchen checked it, and until then
   says it isn't in the pack yet (D3). */
function staffCard3() {
  const k = c3.hasCard() ? packChecked() : null;
  return '<div class="row-h"><h2 class="sec-h">Allergen card</h2></div><ul class="card-list pk-list"><li>' + (k
    ? '<button class="card-row pk-row" data-act="go" data-id="#book/allergens"><span class="cat">Card 3 · allergen card</span><span class="c-title">The menu pages</span><span class="c-why"><span class="pk-state ok">Kitchen checked ' + esc(fmtShort(k.date)) + '</span></span></button>'
    : '<div class="card-row"><span class="cat">Card 3 · allergen card</span><span class="c-title">Not in the floor pack yet</span><span class="c-why">It joins once the kitchen checks it. Until then, ask expo or the PIC.</span></div>') + '</li></ul>';
}

/* ---------- a card's screen ---------- */
function rowInner(b) {
  return '<span class="pk-lead">' + (b.kind === 'point' ? '<span class="pk-n">' + esc(b.n) + '</span> ' : '') + '<span class="pk-k">' + esc(pk.KINDS[b.kind].label) + '</span></span> <span class="pk-bt">' + withBlanks(pk.blockLabel(b)) + '</span>';
}
function cardView(id) {
  const c = pk.card(id);
  if (!c) return noCard();
  checkFit();
  const two = sidesOf(c).length > 1, e = ed();
  const cur = side === 'back' && (two || e) ? 'back' : 'front';
  const panels = pk.panelsOf(c, cur);
  const a = pk.approvalOf(c.id);
  let h = undoBar() + '<button class="back" data-act="go" data-id="#book/packet">' + ICON.chevL + ' Packet</button>' +
    '<div class="pk-hd">' + swatch(c) + '<div><p class="cat pk-eb">' + withBlanks(c.eyebrow) + '</p><h2 class="list-h">' + withBlanks(nameOf(c)) + '</h2></div></div>' +
    '<p class="pk-st">' + stateHTML(c) + (overOf(c.id).length ? ' <span class="pk-state over">Won’t fit</span>' : '') + ' <span class="hint">Rev ' + esc(fmtRev(cardRev(c) || todayKey())) + '</span></p>';
  if (ro()) h += viewOnlyNote();
  h += fitBanner(c);
  h += '<div class="row-actions"><button class="btn small" data-act="go" data-id="#book/packet/' + esc(c.id) + '/pages">Pages</button>' +
    (staff() ? '' : '<button class="btn small" data-act="print" data-kind="pcard" data-id="' + esc(c.id) + '">' + ICON.print + ' Print</button>') +
    (e ? '<button class="btn small" data-act="pk-card" data-id="' + esc(c.id) + '">' + ICON.pencil + ' Name and colour</button>' : '') + '</div>';
  if (e) {
    h += '<div class="row-actions">' + (a ? '<button class="btn small danger" data-act="pk-unapprove" data-id="' + esc(c.id) + '">Take the approval off</button>' : '<button class="btn small" data-act="pk-approve" data-id="' + esc(c.id) + '">' + ICON.check + ' Approve</button>') + '</div>' +
      '<p class="hint">Approving records who checked the card and when. Any change to its words takes the approval off.</p>';
  }
  if (two || e) h += seg('pk-side', [['front', 'Front'], ['back', 'Back']], cur);
  h += pk.PANELS.map((n) => {
    const bl = panels[n - 1];
    return '<section class="pk-pn" data-panel="' + n + '"><div class="row-h"><h3 class="sec-h">' + esc(pk.PANEL_NAMES[n]) + '</h3>' +
      (e ? '<button class="btn small ghost" data-act="pk-add" data-side="' + cur + '" data-panel="' + n + '" aria-label="Add a block, ' + esc(pk.PANEL_NAMES[n]).toLowerCase() + '">' + ICON.plus + ' Add</button>' : '') + '</div>' +
      (bl.length ? '<ul class="pk-bl">' + bl.map((b) => (e ? '<li><button class="pk-block" data-act="pk-block" data-id="' + esc(b.id) + '">' + rowInner(b) + '</button></li>' : '<li class="pk-bp">' + rowInner(b) + '</li>')).join('') + '</ul>' : '<p class="hint pk-none">Nothing here.</p>') + '</section>';
  }).join('');
  return h;
}

/* ---------- the pages ---------- */
function pagesView(id) {
  const c = pk.card(id);
  if (!c) return noCard();
  loadFonts(); checkFit();
  const k = known(id), o = overOf(id);
  let h = '<button class="back" data-act="go" data-id="#book/packet/' + esc(c.id) + '">' + ICON.chevL + ' ' + esc(nameOf(c)) + '</button>' + fitBanner(c) +
    (staff() ? '' : '<div class="row-actions"><button class="btn small" data-act="print" data-kind="pcard" data-id="' + esc(c.id) + '">' + ICON.print + ' Print</button></div>');
  sidesOf(c).forEach((s) => {
    const px = o.filter((x) => x.side === s).reduce((m, x) => Math.max(m, x.px), 0);
    h += '<div class="c3-pg-h"><h2>' + esc(SIDE_NAME[s]) + '</h2><span class="hint">' + (!k ? 'Checking the fit…' : px > 0 ? '<b class="warn-t">Too long for the sheet</b>' : 'Fits on Letter') + '</span></div>' +
      '<div class="pk-frame' + (px > 0 ? ' over' : '') + '" role="img" aria-label="' + esc(SIDE_NAME[s] + ' of ' + nameOf(c) + ', as it prints') + '">' + pageHTML(c, s, { fold: true }) + '</div>';
  });
  setTimeout(scaleFrames, 0);
  return h;
}
function scaleFrames() {
  try { $$('.pk-frame').forEach((f) => { const w = f.clientWidth; if (w) f.style.setProperty('--pk-s', String(w / 816)); }); } catch (e) { /* not in a browser */ }
}
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', scaleFrames);

export function render(route, top) {
  const [id, what] = String(route.id || '').split('/');
  if (!id) return top + homeView();
  if (what === 'pages') return pagesView(id);
  return top + cardView(id);
}

/* ---------- editing: a copy, written back field by field ---------- */
function valOf(f, x) {
  if (f.type === 'text' || f.type === 'room') return str(x);
  if (f.type === 'bool') return x === true;
  if (f.type === 'count') return Number.isInteger(x) ? x : f.min;
  if (f.type === 'lines') return (Array.isArray(x) ? x : []).map(str);
  if (f.type === 'list') return (Array.isArray(x) ? x : []).map((it) => { const o = {}; f.of.forEach((g) => { o[g.key] = valOf(g, it && it[g.key]); }); return o; });
  return '';
}
function blockVals(b) {
  const v = {};
  pk.FLAGS.forEach((f) => { v[f.key] = b[f.key] === true; });
  pk.KINDS[b.kind].fields.forEach((f) => { v[f.key] = valOf(f, b[f.key]); });
  return v;
}
const cardVals = (c) => ({ name: c.name, eyebrow: c.eyebrow, accent: c.accent });
const fieldsOf = () => (ES.type === 'card' ? [] : pk.FLAGS.concat(pk.KINDS[ES.kind].fields));
const fieldOf = (key) => fieldsOf().find((f) => f.key === key) || null;
/* What writing this value would say, without writing it: '' when it's fine. */
const dry = (id, key, v) => pk.setField(clone(K()), id, key, clone(v));
function message(key, v) {
  const f = fieldOf(key), e = dry(ES.id, key, v);
  if (!e) return '';
  return f && f.type === 'count' ? f.label + ' needs a whole number from ' + f.min + ' to ' + f.max + '.' : e;
}
const errP = (key) => '<p class="field-err" id="pk-err-' + key + '" role="alert"></p>';
const LONG = ['action', 'because', 'trigger', 'quiet', 'caption', 'note', 'line'];

function textCtl(f, v) {
  const id = 'pk-f-' + f.key, at = 'data-pkf="' + f.key + '" aria-describedby="pk-err-' + f.key + '"';
  return LONG.includes(f.key) ? textarea(id, v, 2, at) : input(id, v, at + ' autocomplete="off"');
}
function listCtl(f, rows) {
  const word = f.label.toLowerCase();
  return '<fieldset class="field pk-lf" data-pkl="' + f.key + '"><legend class="l">' + esc(f.label) + '</legend>' +
    rows.map((it, i) => '<div class="pk-li"><div class="pk-lif">' + f.of.map((g) => {
      const at = 'data-pkl="' + f.key + '" data-i="' + i + '" data-k="' + g.key + '"', id = 'pk-l-' + f.key + '-' + i + '-' + g.key;
      if (g.type === 'bool') return '<label class="checkline half"><input type="checkbox" id="' + id + '" ' + at + (it[g.key] ? ' checked' : '') + '><span>' + esc(g.label) + '</span></label>';
      return '<div class="field"><label for="' + id + '"><span class="l">' + esc(g.label) + '</span></label><input id="' + id + '" ' + at + ' value="' + esc(it[g.key]) + '" autocomplete="off"></div>';
    }).join('') + '</div><button class="icon-b" data-act="pk-li-del" data-key="' + f.key + '" data-i="' + i + '" aria-label="Remove row ' + (i + 1) + ' of ' + esc(word) + '">' + ICON.trash + '</button></div>').join('') +
    '<button class="btn small" data-act="pk-li-add" data-key="' + f.key + '">' + ICON.plus + ' Add a row</button>' + errP(f.key) + '</fieldset>';
}
function roomCtl(f, v) {
  const rooms = roomsOf(findV(liveId())), inList = rooms.some((r) => r.id === v);
  return '<select id="pk-f-' + f.key + '" data-pkf="' + f.key + '" aria-describedby="pk-err-' + f.key + '"><option value=""' + (v ? '' : ' selected') + '>Pick a room</option>' +
    (v && !inList ? '<option value="' + esc(v) + '" selected>Not in the floor plans</option>' : '') + opts(rooms.map((r) => [r.id, str(r.name) || 'Room']), v) + '</select>';
}
function ctl(f, v) {
  const id = 'pk-f-' + f.key;
  if (f.type === 'bool') return '<label class="checkline"><input type="checkbox" id="' + id + '" data-pkf="' + f.key + '"' + (v ? ' checked' : '') + '><span>' + esc(f.label) + '</span></label>';
  if (f.type === 'list') return listCtl(f, v);
  if (f.type === 'lines') return field(id, f.label, textarea(id, v.join('\n'), Math.max(2, Math.min(5, v.length + 1)), 'data-pkf="' + f.key + '" aria-describedby="pk-err-' + f.key + '"') + errP(f.key), 'One line each. Blank lines are left out.');
  if (f.type === 'count') return field(id, f.label, '<input id="' + id + '" type="number" inputmode="numeric" min="' + f.min + '" max="' + f.max + '" data-pkf="' + f.key + '" aria-describedby="pk-err-' + f.key + '" value="' + esc(v) + '">' + errP(f.key));
  if (f.type === 'room') return field(id, f.label, roomCtl(f, v) + errP(f.key));
  return field(id, f.label, textCtl(f, v) + errP(f.key));
}
function blockForm() {
  const k = pk.KINDS[ES.kind], at = pk.findBlock(ES.id);
  let h = '<div class="form">' + k.fields.map((f) => ctl(f, ES.cur[f.key])).join('');
  h += '<fieldset class="field pk-fl"><legend class="l">Look</legend>' + pk.FLAGS.map((f) => ctl(f, ES.cur[f.key])).join('') + '</fieldset>';
  if (at) {
    h += '<fieldset class="field"><legend class="l">Where it goes</legend><div class="chips">' +
      pk.PANELS.map((n) => '<button class="chip" data-act="pk-move" data-panel="' + n + '" aria-pressed="' + (at.panel === n ? 'true' : 'false') + '">' + esc(pk.PANEL_NAMES[n]) + '</button>').join('') + '</div>' +
      '<div class="row-actions"><button class="btn small ghost" data-act="pk-up" aria-label="Move up in its panel">' + ICON.up + ' Up</button><button class="btn small ghost" data-act="pk-down" aria-label="Move down in its panel">' + ICON.down + ' Down</button></div></fieldset>';
  }
  return h + '</div>';
}
function cardForm() {
  return '<div class="form">' + field('pk-f-name', 'Name', input('pk-f-name', ES.cur.name, 'data-pkf="name" autocomplete="off" aria-describedby="pk-err-name"') + errP('name')) +
    field('pk-f-eyebrow', 'Line above the title', input('pk-f-eyebrow', ES.cur.eyebrow, 'data-pkf="eyebrow" autocomplete="off" aria-describedby="pk-err-eyebrow"') + errP('eyebrow')) +
    field('pk-f-accent', 'Colour', input('pk-f-accent', ES.cur.accent, 'data-pkf="accent" autocomplete="off" placeholder="#RRGGBB" aria-describedby="pk-err-accent"') + errP('accent'), 'Six digits after the #. Titles and marks on the card use it. Pick one that reads on white.') + '</div>';
}
function redraw(focusId) {
  setSheetBody(ES.type === 'card' ? cardForm() : blockForm());
  const el = focusId && document.getElementById(focusId);
  if (el && el.focus) { try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
}

function openBlock(id) {
  if (ro()) { toast(VIEW_ONLY); return; }
  const at = pk.findBlock(id);
  if (!at) { toast('That block isn’t in the packet anymore.'); return; }
  const base = blockVals(at.block);
  ES = { type: 'block', id, kind: at.block.kind, base: clone(base), cur: clone(base) };
  openSheet({
    eyebrow: nameOf(at.card) + ' · ' + SIDE_NAME[at.side] + ', ' + pk.PANEL_NAMES[at.panel].toLowerCase(), title: pk.KINDS[at.block.kind].label, body: blockForm(),
    foot: '<button class="btn danger" data-act="pk-del" data-id="' + esc(id) + '" aria-label="Delete this block">' + ICON.trash + '</button><button class="btn primary" data-act="pk-save" data-id="' + esc(id) + '">Save</button>',
    keep: () => save()
  });
}
function openCard(id) {
  if (ro()) { toast(VIEW_ONLY); return; }
  const c = pk.card(id);
  if (!c) { toast('That card isn’t in the packet anymore.'); return; }
  const base = cardVals(c);
  ES = { type: 'card', id, kind: '', base: clone(base), cur: clone(base) };
  openSheet({ eyebrow: 'Card', title: nameOf(c), body: cardForm(), foot: '<button class="btn primary" data-act="pk-save" data-id="' + esc(id) + '">Save</button>', keep: () => save() });
}
function save() {
  if (ro()) { toast(VIEW_ONLY); return; }
  if (!ES) return;
  const { type, id } = ES;
  const keys = Object.keys(ES.cur).filter((k) => !same(ES.base[k], ES.cur[k]));
  // Gone on another phone while the sheet was open: nothing is written, and nothing is brought back.
  if (!(type === 'card' ? pk.card(id) : pk.findBlock(id))) { ES = null; closeSheet(); app.renderView(); toast('That was deleted on another phone, so nothing was saved.', 4500); return; }
  for (const k of keys) {
    const e = message(k, ES.cur[k]);
    if (e) { toast('Fix this first: ' + e, 4500); const el = $('#pk-f-' + k); if (el && el.focus) { try { el.focus(); } catch (x) { /* ignore */ } } return; }
  }
  if (keys.length) writeFields(id, keys);
  ES = null; closeSheet(); app.renderView();
  if (keys.length) toast('Saved.');
}
/* The only place a sheet writes: just the fields that changed, each through setField. */
function writeFields(id, keys) {
  const vals = {};
  keys.forEach((k) => { vals[k] = clone(ES.cur[k]); });
  stateEdit('packet', (d) => { keys.forEach((k) => { pk.setField(d, id, k, vals[k]); }); });
}

/* ---------- list rows, moves, add, delete ---------- */
function rowsOf(key) { return Array.isArray(ES.cur[key]) ? ES.cur[key] : []; }
const emptyRow = (f) => { const o = {}; f.of.forEach((g) => { o[g.key] = g.type === 'bool' ? false : ''; }); return o; };
function showError(key, el) {
  const m = message(key, ES.cur[key]), p = $('#pk-err-' + key);
  if (p) p.textContent = m;
  if (el && el.setAttribute) { if (m) el.setAttribute('aria-invalid', 'true'); else if (el.removeAttribute) el.removeAttribute('aria-invalid'); }
}
export function onInput(el) {
  const d = el.dataset || {};
  if (d.pkf != null && ES) {
    const key = d.pkf, f = fieldOf(key);
    let v;
    if (el.type === 'checkbox') v = !!el.checked;
    else if (f && f.type === 'count') v = String(el.value).trim() === '' ? '' : /^\s*-?\d+\s*$/.test(el.value) ? +el.value : el.value;
    else if (f && f.type === 'lines') v = String(el.value).split('\n').map((s) => s.trim()).filter(Boolean);
    else v = el.value;
    ES.cur[key] = v;
    showError(key, el);
    return true;
  }
  if (d.pkl != null && ES) {
    const rows = rowsOf(d.pkl), i = +d.i, row = rows[i];
    if (row && d.k in row) { row[d.k] = el.type === 'checkbox' ? !!el.checked : el.value; showError(d.pkl); }
    return true;
  }
  return false;
}
function moveTo(panel, before) {
  if (ro() || !ES || ES.type !== 'block') return;
  let ok = false;
  stateEdit('packet', (d) => { ok = pk.moveBlock(d, ES.id, panel, before); });
  if (!ok) { toast('That block isn’t in the packet anymore.'); return; }
  app.renderView(); redraw(); announce('Moved.');
}
function step(dir) {
  if (ro() || !ES || ES.type !== 'block') return;
  const at = pk.findBlock(ES.id);
  if (!at) { toast('That block isn’t in the packet anymore.'); return; }
  const list = pk.panelsOf(at.card, at.side)[at.panel - 1], i = list.findIndex((b) => b.id === ES.id);
  if (dir < 0) { if (i > 0) moveTo(at.panel, list[i - 1].id); return; }
  if (i < 0 || i >= list.length - 1) return;
  moveTo(at.panel, i + 2 < list.length ? list[i + 2].id : '');
}
function deleteBlock(el) {
  if (ro() || !ES || ES.type !== 'block' || !armed(el, 'Delete?')) return;
  const at = pk.findBlock(ES.id), label = at ? pk.blockLabel(at.block) : 'block';
  const rec = pk.removeItem(ES.id);
  ES = null; closeSheet();
  if (!rec) { app.renderView(); toast('That block was already gone.'); return; }
  undo = { text: 'Block deleted: ' + label + '.', fn: () => pk.putBack(rec) };
  app.renderView(); announce(undo.text + ' Undo is at the top of the card.');
}
function addKind(kind) {
  if (ro() || !ADD || !pk.KINDS[kind]) return;
  let id = '';
  stateEdit('packet', (d) => { id = pk.addBlock(d, ADD.card, ADD.side, ADD.panel, kind); });
  if (!id) { toast('That card isn’t in the packet anymore.'); return; }
  app.renderView(); openBlock(id);
}

/* ---------- approvals ---------- */
function openApprove(id) {
  if (ro()) { toast(VIEW_ONLY); return; }
  const c = pk.card(id);
  if (!c) { toast('That card isn’t in the packet anymore.'); return; }
  AP = { id, fp: pk.fingerprint(id) };
  openSheet({
    eyebrow: 'Approve', title: nameOf(c),
    body: '<p class="muted" style="margin-top:0">This records who checked the card as it is now. Any change to its words takes the approval off, and it prints as a Draft again.</p><div class="form">' +
      field('pk-ap-name', 'Approved by', input('pk-ap-name', '', 'autocomplete="off"')) +
      field('pk-ap-date', 'Date', input('pk-ap-date', todayKey(), 'type="date"')) + '</div>',
    foot: '<button class="btn primary" data-act="pk-approve-save" data-id="' + esc(id) + '">Approve</button>'
  });
}
function saveApprove(id) {
  if (ro()) { toast(VIEW_ONLY); return; }
  const name = str($('#pk-ap-name') && $('#pk-ap-name').value).trim(), date = str($('#pk-ap-date') && $('#pk-ap-date').value).trim();
  if (!name) { toast('Add the name of who approved it.'); return; }
  if (!isDay(date)) { toast('Pick the date it was approved.'); return; }
  if (AP && AP.id === id && AP.fp !== pk.fingerprint(id)) { AP = null; closeSheet(); app.renderView(); toast('The card changed while this was open. Look it over again, then approve.', 5000); return; }
  if (!pk.approve(id, name, date)) { toast('That card isn’t in the packet anymore.'); return; }
  AP = null; closeSheet(); app.renderView(); toast('Approved.');
}

/* ---------- printing ---------- */
const printCards = (t) => (t.kind === 'pcard' ? [pk.card(t.id)].filter(Boolean) : pk.cards());
const rv = (c) => cardRev(c) || todayKey();
export function printTarget(t) {
  const cs = printCards(t);
  if (!cs.length) return null;
  const logs = cs.map((c) => ({ what: 'pcard', ref: c.id, label: nameOf(c), rev: rv(c) }));
  if (t.kind === 'pcard') return { label: logs[0].label, rev: logs[0].rev, logs };
  const t3 = withCard3() ? c3.printTarget() : null;
  if (t3) logs.push({ what: 'card3', ref: '', label: t3.label, rev: t3.rev });
  return { label: 'Training packet', rev: logs.reduce((m, x) => (x.rev > m ? x.rev : m), ''), logs };
}
export function printNote(t) {
  loadFonts(); checkFit();
  const cs = printCards(t), packet = t.kind === 'packet';
  let h = '';
  const over = cs.filter((c) => overOf(c.id).length);
  if (over.length) h += '<p class="note"><b class="warn-t">Won’t fit:</b> ' + over.map((c) => esc(nameOf(c)) + ': ' + overOf(c.id).map((o) => esc(where(o))).join(' and ')).join('; ') + ' don’t fit their panels, and the end would be cut off.</p>';
  const drafts = cs.filter((c) => !pk.isApproved(c.id));
  if (drafts.length) h += '<p class="note">' + (packet ? (drafts.length === cs.length ? 'None of the cards is approved' : esc(drafts.map(nameOf).join(', ')) + (drafts.length === 1 ? ' isn’t approved' : ' aren’t approved')) : '<b>' + esc(nameOf(drafts[0])) + '</b> isn’t approved') + ', so ' + (drafts.length === 1 && !packet ? 'it prints' : 'they print') + ' with a small Draft tag on every page until ' + (drafts.length === 1 && !packet ? 'it is' : 'they are') + '.</p>';
  if (cs.some((c) => sidesOf(c).length === 1)) h += '<label class="checkline"><input type="checkbox" id="pr-blank"><span>Leave a blank back after each one-sided card, so a two-sided printer keeps the cards paired</span></label>';
  if (packet) {
    if (withCard3()) h += '<p class="note"><b>Card 3, the allergen card,</b> prints after Card 2: its front and back. Its menu pages print from its own screens.</p>' + c3.printNote();
    else h += '<p class="note">Card 3 (the allergen card) isn’t in this print: it’s still the first layout. Print it from its own screens.</p>';
  }
  if (!packet || !withCard3()) h += '<p class="hint">In the print screen choose Letter paper, margins <b>None</b> and scale 100%.</p>';
  return h;
}
export function printHTML(t) {
  loadFonts();
  let h = '';
  printCards(t).forEach((c) => {
    const sides = sidesOf(c);
    h += sides.map((s) => pageHTML(c, s)).join('');
    if (sides.length === 1 && t.blank) h += blankPage(c);
  });
  if (t.kind === 'packet' && withCard3()) h += c3.pageHTML(M(), 'front') + c3.pageHTML(M(), 'back');
  return h;
}

/* ---------- acts ---------- */
export const acts = {
  'pk-open': (el) => app.go('#book/packet/' + el.dataset.id),
  'pk-side': (el) => { side = el.dataset.id === 'back' ? 'back' : 'front'; app.renderView(); },
  'pk-block': (el) => openBlock(el.dataset.id),
  'pk-card': (el) => openCard(el.dataset.id),
  // A [bracket] blank, from Lead → Follow-ups: setup mode turns on and the editor opens (not with a view-only key).
  'pk-blank': (el) => { if (ro()) { toast(VIEW_ONLY); return; } if (!setSetup(true)) return; if (el.dataset.id === el.dataset.card) openCard(el.dataset.id); else openBlock(el.dataset.id); },
  'pk-save': () => save(),
  'pk-del': (el) => deleteBlock(el),
  'pk-move': (el) => moveTo(+el.dataset.panel),
  'pk-up': () => step(-1),
  'pk-down': () => step(1),
  'pk-li-add': (el) => { if (!ES) return; const f = fieldOf(el.dataset.key); if (!f || f.type !== 'list') return; rowsOf(f.key).push(emptyRow(f)); redraw(); },
  'pk-li-del': (el) => { if (!ES) return; const rows = rowsOf(el.dataset.key), i = +el.dataset.i; if (rows[i]) { rows.splice(i, 1); redraw(); } },
  'pk-add': (el) => {
    if (ro()) { toast(VIEW_ONLY); return; }
    ADD = { card: routeCard(), side: el.dataset.side === 'back' ? 'back' : 'front', panel: +el.dataset.panel };
    openSheet({ eyebrow: 'Add', title: 'Which kind of block?', body: '<ul class="tmpl-list">' + Object.keys(pk.KINDS).map((k) => '<li><button class="tmpl" data-act="pk-add-kind" data-kind="' + k + '"><span class="tmpl-t">' + esc(pk.KINDS[k].label) + '</span></button></li>').join('') + '</ul>' });
  },
  'pk-add-kind': (el) => addKind(el.dataset.kind),
  'pk-approve': (el) => openApprove(el.dataset.id),
  'pk-approve-save': (el) => saveApprove(el.dataset.id),
  'pk-unapprove': (el) => { if (ro() || !armed(el, 'Take it off?')) return; pk.unapprove(el.dataset.id); app.renderView(); toast('Approval taken off.'); },
  'pk-undo': () => { const u = undo; undo = null; if (u && !ro()) { if (u.fn()) toast('Undone.'); else toast('It couldn’t be put back.'); } app.renderView(); }
};
