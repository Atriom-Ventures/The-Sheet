// The allergen card's five Letter pages, built from the rows (see card3.js): the front (what's in it), the back
// (can't leave it out), and one menu page each for breakfast, lunch and dinner, for expo. The same markup is used
// for the preview on the phone, for printing, and for the training packet (pageHTML(doc, 'front' | 'back')).
// Layout only: every word about a menu comes from the file, and every value from the file goes through esc().
// The look is the card set's style guide: ink for everything but the three diet colours, which mean one thing
// each, and never work alone (fill, outline, dashes and words say the same).
//
// Printing the card lives here too (the print screen and the packet use it, not the card's own screen):
// whether it has a card to print, its label and revision, the note on the print sheet, the pages, and the fit
// check that measures them with the app's fonts.

import { app } from './app.js';
import { S, M } from './state.js';
import { esc, todayKey } from './util.js';
import { appMode } from './sync.js';
import { packChecked } from './floorpack.js';
import { ALLERGENS, PAGES, DIETS, cardOf, guideOf, kitchenOf, backPage, frontLines, menuPage, stampOf, isChecked, rowsOf, fingerprint, exampleWords, howLines, schemaOf } from './card3.js';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (v == null || typeof v === 'object' ? '' : String(v));
const day = (k) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(k || ''); return m ? (+m[2]) + '/' + (+m[3]) + '/' + m[1].slice(2) : ''; };
const TICK = '<svg class="c3-tick" width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><polyline points="2.5,6.5 5,9 9.5,3" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></polyline></svg>';
const chip = (c, lg) => '<span class="c3-chip' + (lg ? ' lg' : '') + (c.dashed ? ' c3-q' : '') + '">' + esc(c.code) + (c.dashed ? '?' : '') + '</span>';
const xchip = (c, lg) => '<span class="c3-chip x' + (lg ? ' lg' : '') + '">' + esc(c.chip) + '</span>';
const mealCols = (on) => '<span class="c3-meals">' + ['B', 'L', 'D'].map((m) => '<span>' + (on.includes(m) ? m : '') + '</span>').join('') + '</span>';

/* A diet box: solid as served, outlined with the words to say, dashed when not confirmed, nothing when blank.
   `grow` fills its cell on the menu pages; the legends use a box the size of its words. */
export function dietBox(k, state, lines, grow) {
  const c = 'c3-dbox ' + k + (grow ? ' grow' : '');
  if (state === 'yes') return '<span class="' + c + ' yes">' + TICK + 'Yes</span>';
  if (state === 'opt') return '<span class="' + c + ' opt">' + (lines || []).map(esc).join('<br>') + '</span>';
  if (state === 'ask') return '<span class="' + c + ' ask">ask</span>';
  return '<span class="c3-dbox ' + k + ' none' + (grow ? ' grow' : '') + '"></span>';
}

/* What the pages say about the kitchen's check. On a floor pack phone (staff mode) it's the pack's own record: a
   date, never a name (floorpack.js packChecked). Everywhere else it's the card's stamp, as before. */
const staff = () => appMode() === 'staff';
function checkedOf(doc) {
  if (staff()) { const k = packChecked(); return k ? { name: '', date: k.date } : null; }
  return isChecked(doc) ? stampOf(doc) : null;
}
function draftTag(doc) {
  return checkedOf(doc) ? '<span class="c3-draft ok">Kitchen checked</span>' : '<span class="c3-draft">Draft · kitchen to check</span>';
}
function signLine(doc) {
  const s = checkedOf(doc);
  if (s) return '<div class="c3-sign">Kitchen checked: ' + (s.name ? esc(s.name) + ' · ' : '') + esc(day(s.date)) + '</div>';
  return '<div class="c3-sign"><span>Kitchen checked <i class="c3-rule w84"></i></span><span>Date <i class="c3-rule w52"></i></span></div>';
}
function head(doc, eyebrow, title, right, big) {
  return '<header class="c3-head"><div class="c3-head-l"><div class="c3-eb">' + esc(eyebrow) + '</div><h2 class="c3-h1' + (big ? ' xl' : '') + '">' + esc(title) + '</h2></div>' +
    '<div class="c3-head-r">' + draftTag(doc) + right + '</div></header>';
}
const DIET_KEY = (doc) => {
  const ex = exampleWords(doc);
  return [['veg', 'yes', [], 'as served'], ['gf', 'opt', ex ? howLines('gf', ex) : ['the words'], 'ask for it this way'], ['df', 'ask', [], 'not confirmed: ask expo']];
};

/* ---------- front: what's in it ---------- */
function front(doc) {
  const c = cardOf(doc), g = guideOf(doc), lines = frontLines(doc), kitchen = kitchenOf(doc).filter((k) => k.chip);
  let h = head(doc, c.eyebrow, c.title, c.sub ? '<p class="c3-head-sub">' + esc(c.sub) + '</p>' : '', true);
  h += '<div class="c3-two"><section class="c3-box strong"><h3 class="c3-h2">' + esc(g.rule.title) + '</h3>' + (g.rule.sub ? '<p class="c3-p soft">' + esc(g.rule.sub) + '</p>' : '') +
    '<div class="c3-steps">' + g.rule.steps.map((s, i) => '<div class="c3-step"><span class="c3-num">' + (i + 1) + '</span><p><b>' + esc(s.b) + '</b> ' + esc(s.t) + '</p></div>').join('') + '</div></section>' +
    '<section class="c3-box"><h3 class="c3-h2">' + esc(g.react.title) + '</h3><p class="c3-p13"><b>' + esc(g.react.lead) + '</b> ' + esc(g.react.text) + '</p>' + (g.react.note ? '<p class="c3-p grey">' + esc(g.react.note) + '</p>' : '') + '</section></div>';
  h += '<div class="c3-nine">' + ALLERGENS.map((a) => {
    const v = g.allergens[a.id];
    return '<div class="c3-al"><div class="c3-al-h">' + chip(a, true) + '<h4 class="c3-h3">' + esc(a.name) + '</h4></div>' +
      (v.what ? '<p class="c3-p">' + esc(v.what) + '</p>' : '') + (v.hides ? '<p class="c3-s"><b>Hides in</b> ' + esc(v.hides) + '</p>' : '') +
      (lines[a.id] ? '<p class="c3-s soft"><b class="ink">On our menu</b> ' + esc(lines[a.id]) + '</p>' : '') + '</div>';
  }).join('') + '</div>';
  const item = (mark, text) => '<div class="c3-leg"><span class="c3-leg-m">' + mark + '</span><span>' + text + '</span></div>';
  const key = DIET_KEY(doc);
  h += '<section class="c3-legend"><h3 class="c3-h2 sm">Reading the menu pages</h3><div class="c3-leg-grid">' +
    item(dietBox(key[0][0], key[0][1], key[0][2]), 'As served.') + item(dietBox(key[1][0], key[1][1], key[1][2]), 'Ask for it this way.') + item(dietBox(key[2][0], key[2][1], key[2][2]), 'Not confirmed: ask expo.') +
    item(chip({ code: 'DAI' }, true), 'In it as served.') + item(chip({ code: 'EGG', dashed: true }, true), 'Unconfirmed: treat as in it.') + '<div class="c3-leg-t"><b>No box:</b> don’t promise it.</div>' +
    kitchen.map((k) => item(xchip(k, true), esc((k.legend || (k.title ? k.title + ': ' : '') + k.foot).replace(/\.$/, '')) + '.')).join('') +
    '<div class="c3-leg-t"><b>Sauces and add-ons</b> carry their own.' + (g.stripNote ? ' ' + esc(g.stripNote) : '') + '</div></div>' +
    '<div class="c3-dietline">' + DIETS.map((x) => '<span class="c3-dlab ' + x.id + '">' + esc(x.head) + '</span>').join('') + '<span><b>Vegetarian:</b> ' + esc(g.vegNote || 'no meat, fish or shellfish.') + '</span></div></section>';
  h += '<footer class="c3-foot row"><span>' + esc(c.footer) + '</span>' + signLine(doc) + '</footer>';
  return h;
}

/* ---------- back: can't leave it out ---------- */
// Balanced by height, not strictly A to Z: dairy and egg carry the longest lists.
const COLS = [['dairy', 'gluten'], ['egg', 'fish', 'peanuts'], ['sesame', 'shellfish', 'soy', 'nuts']];
const tag = (t, dashed) => '<b class="c3-lt' + (dashed ? ' dash' : '') + '">' + t + '</b>';
function back(doc) {
  const c = cardOf(doc), b = backPage(doc);
  let h = head(doc, c.eyebrow + (c.eyebrow ? ' · ' : '') + 'Back', c.backTitle, c.backSub ? '<div class="c3-head-mono">' + esc(c.backSub) + '</div>' : '');
  h += '<section class="c3-rulebox"><p><b>Listed.</b> The allergen is the dish, or holds it together.</p><p><b>Leave off.</b> The kitchen can make it without. Put it on the ticket. Never pick it off.</p>' +
    '<p><b>Ask.</b> Might be in it. Check with the kitchen through expo or the PIC.</p></section>';
  if (b.kitchen.length) h += '<section class="c3-eqbox">' + b.kitchen.map((k) => '<p><b>' + esc(k.title || k.chip) + '.</b> ' + esc(k.text) + '</p>').join('') + '</section>';
  const tile = (a) => {
    const rows = a.listed.map((l) => '<div class="c3-li"><div class="c3-li-t"><div class="c3-li-n">' + esc(l.label) + '</div>' + (l.sub ? '<div class="c3-li-s">' + esc(l.sub) + '</div>' : '') + '</div>' + mealCols(l.meals) + '</div>').join('');
    let body = rows ? '<div class="c3-list">' + rows + '</div>' : (a.note ? '<p class="c3-p13">' + esc(a.note) + '</p>' : '');
    if (!rows && !a.note && !a.off.length && !a.ask.length) body = '<p class="c3-p13">None listed on the menus.</p>';
    return '<div class="c3-ab"><div class="c3-ab-h">' + chip(a, true) + '<h3 class="c3-h3">' + esc(a.name) + '</h3></div>' + body +
      (a.off.length ? '<p class="c3-s soft">' + tag('Leave off') + esc(a.off.join(', ')) + (a.offNote ? ' ' + esc(a.offNote) : '') + '</p>' : '') +
      (rows && a.note ? '<p class="c3-s soft">' + esc(a.note) + '</p>' : '') +
      (a.ask.length ? '<p class="c3-s soft">' + tag('Ask', true) + esc(a.ask.join(', ')) + '</p>' : '') + '</div>';
  };
  const by = new Map(b.allergens.map((a) => [a.id, a]));
  h += '<div class="c3-cols">' + COLS.map((col) => '<div class="c3-col">' + col.map((id) => tile(by.get(id))).join('') + '</div>').join('') + '</div>';
  if (b.daily.length || c.packaged) h += '<div class="c3-greybox"><p>' + (b.daily.length ? '<b>Changes daily:</b> ' + esc(b.daily.join(', ')) + '. Ask expo.' : '') + '</p><p>' + (c.packaged ? '<b>Packaged:</b> ' + esc(c.packaged) : '') + '</p></div>';
  h += '<footer class="c3-foot row"><span><b class="mono">B</b> breakfast · <b class="mono">L</b> lunch · <b class="mono">D</b> dinner</span>' + signLine(doc) + '</footer>';
  return h;
}

/* ---------- menu pages: one per meal, for expo ----------
   Three diet boxes first (the most-asked answer), then the dish, then what's in it: allergen chips, shared
   equipment, and a short note. Dishes A to Z, then sides. Sauces and add-ons in a strip at the foot. */
// A line the app can't read isn't shown as a chip, so the row says so instead of looking complete.
const UNREAD = '<span class="c3-gt"><b>Check:</b> an allergen line can’t be read</span>';
function menuRow(r) {
  const cells = DIETS.map((x) => { const d = r.diet[x.id]; return '<div class="c3-dc">' + dietBox(x.id, d.state, d.lines, true) + '</div>'; }).join('');
  const inner = r.al.map((c) => chip(c)).join('') + r.cross.map((c) => xchip(c)).join('') + (r.bad ? UNREAD : '') +
    r.missing.map((m) => '<span class="c3-gt"><b>Check:</b> ' + esc(m) + ' was deleted</span>').join('') + (r.tail ? '<span class="c3-gt">' + esc(r.tail) + '</span>' : '');
  return '<div class="c3-gr">' + cells + '<div class="c3-gi"><div class="c3-gn' + (r.kind === 'side' ? ' side' : '') + '">' + esc(r.name) + '</div></div><div class="c3-gw">' + inner + '</div></div>';
}
function menu(doc, which) {
  const c = cardOf(doc), p = menuPage(doc, which), g = guideOf(doc), kitchen = kitchenOf(doc);
  let h = head(doc, c.expoEyebrow || c.eyebrow, p.title, '<div class="c3-head-mono">' + esc(p.hours) + '</div>');
  h += '<div class="c3-table"><div class="c3-gr c3-gh">' + DIETS.map((x) => '<div class="c3-dh ' + x.id + '">' + esc(x.head) + '</div>').join('') + '<div class="c3-gl">Item</div><div class="c3-gl">What’s in it</div></div>' +
    p.rows.map(menuRow).join('') +
    (p.sides.length ? '<div class="c3-sides-h"><span>Sides</span></div>' + p.sides.map(menuRow).join('') : '') + '</div>';
  const key = DIET_KEY(doc), ki = (mark, text) => '<span class="c3-ki">' + mark + ' ' + text + '</span>';
  h += '<footer class="c3-foot"><div class="c3-key">' + key.map((x) => ki(dietBox(x[0], x[1], x[2]), x[3])).join('') + '<span class="c3-ki"><b>Blank:</b> don’t promise it</span>' +
    ki(chip({ code: 'DAI' }), 'in it') + ki(chip({ code: 'EGG', dashed: true }), 'unconfirmed: treat as in it') + '</div>' +
    (p.strip.length ? '<div class="c3-strip"><b>Sauces and add-ons carry their own:</b>' + p.strip.map((x) => '<span class="c3-si">' + esc(x.name) + ' ' + x.al.map((y) => chip(y)).join('') + x.cross.map((y) => xchip(y)).join('') + (x.bad ? UNREAD : '') + '</span>').join('') + '</div>' : '') +
    (kitchen.length ? '<div class="c3-eqn">' + kitchen.map((k) => '<b>' + esc(k.chip || k.title) + ':</b> ' + esc(k.foot)).join(' · ') + '</div>' : '') +
    '<div class="c3-vegrow"><span><b>Vegetarian:</b> ' + esc(g.vegNote || 'no meat, fish or shellfish.') + ' A diet option holds at every meal.</span>' + signLine(doc) + '</div></footer>';
  return h;
}

export function pageHTML(doc, id) {
  const inner = id === 'front' ? front(doc) : id === 'back' ? back(doc) : menu(doc, id);
  return '<section class="c3-page" data-page="' + esc(id) + '">' + inner + '</section>';
}
export const allPages = (doc) => PAGES.map((p) => pageHTML(doc, p.id)).join('');

/* The pages are measured and printed with the fonts that ship with the app. A font the screen hasn't
   needed yet isn't loaded yet, and measuring before it is gives the wrong answer, so ask for each one. */
const FACES = ['400 14px "Atkinson Hyperlegible"', '700 14px "Atkinson Hyperlegible"', '600 12px "IBM Plex Mono"', '800 44px "Sofia Sans Extra Condensed"'];
export function loadFonts() {
  if (typeof document === 'undefined' || !document.fonts || !document.fonts.load) return Promise.resolve();
  return Promise.all(FACES.map((f) => document.fonts.load(f).catch(() => null)));
}

/* How far past the bottom of the sheet each page runs, in page pixels (0 = it fits), and anything wider
   than its column (a dish name, a word in a diet box) so it would run into the next. Needs a real browser,
   with the pages laid out at full size inside `root`. A page that runs sideways counts as not fitting. */
export function measure(root) {
  const out = {};
  Array.from(root.querySelectorAll('.c3-page')).forEach((pg) => {
    const r = pg.getBoundingClientRect(), scale = r.width / 816 || 1;
    const last = pg.lastElementChild, inner = r.bottom - 40 * scale;
    const bottom = last ? last.getBoundingClientRect().bottom : r.top;
    // The footer is pushed to the bottom; if the content above it is too tall, it gets pushed past it.
    let px = Math.max(0, Math.round((bottom - inner) / scale));
    Array.from(pg.querySelectorAll('.c3-gn, .c3-dbox, .c3-li-n, .c3-gw')).forEach((el) => { if (el.scrollWidth > el.clientWidth + 1) px = Math.max(px, 1); });
    out[pg.dataset.page] = px;
  });
  return out;
}

/* ---------- printing ---------- */
export const hasCard = () => !!S.menu.local && (rowsOf(M()).length > 0 || isObj(M().guide) && Object.keys(M().guide).length > 0);

/* Does it fit on the paper? Measured in the browser with the real fonts, a moment after a screen draws, and
   kept against the card's fingerprint, so any change throws the old answer away. */
let fit = { key: '', over: {} }, measuring = false;
const fitKey = () => fingerprint(M()) + '|' + (isChecked(M()) ? 1 : 0);
export function checkFit() {
  if (measuring || fit.key === fitKey() || !hasCard() || typeof document === 'undefined' || !document.body || !document.body.appendChild || !document.createElement) return;
  measuring = true;
  const go = () => {
    try {
      const key = fitKey(), box = document.createElement('div');
      box.className = 'c3-measure'; box.setAttribute('aria-hidden', 'true'); box.innerHTML = allPages(M());
      document.body.appendChild(box);
      const over = measure(box); box.remove();
      const changed = JSON.stringify(over) !== JSON.stringify(fit.over) || fit.key === '';
      fit = { key, over };
      if (changed && app.route.tab === 'book' && app.route.sub === 'allergens' && !document.querySelector('#sheet-root .sheet')) app.renderView();
    } catch (e) { console.warn(e); } finally { measuring = false; }
  };
  loadFonts().then(() => requestAnimationFrame(go)).catch(() => { measuring = false; });
}
export const fitKnown = () => fit.key === fitKey();
export const overPx = (id) => (fitKnown() ? fit.over[id] || 0 : 0);
export const overPages = () => (fitKnown() ? PAGES.filter((p) => fit.over[p.id] > 0).map((p) => ({ id: p.id, name: p.name, px: fit.over[p.id] })) : []);
/* For tests: the measurement a browser would have made. */
export function setFit(over) { fit = { key: fitKey(), over: Object.assign({}, over) }; }
const lines = (px) => { const n = Math.max(1, Math.ceil(px / 20)); return n + (n === 1 ? ' line' : ' lines'); };
export function fitWarning() {
  const o = overPages();
  if (!o.length) return '';
  return '<div class="banner warn static" role="status"><strong>' + (o.length === 1 ? 'One page is' : o.length + ' pages are') + ' too long to print.</strong>' +
    o.map((p) => esc(p.name) + ' runs about ' + lines(p.px) + ' past the bottom of the sheet, or something on it is wider than its column').join('; ') + '. It would be cut off. Shorten a name, a note or a box’s words, or move an item, then look again.</div>';
}
export function printNote() {
  loadFonts(); checkFit(); // so the print uses the card's own fonts, and the fit is known
  const o = overPages(), d = M();
  return (o.length ? '<p class="note"><b class="warn-t">Won’t fit:</b> ' + esc(o.map((p) => p.name).join(', ')) + (o.length === 1 ? ' runs' : ' run') + ' past the bottom of the sheet or past a column, and would be cut off.</p>' : '') +
    (isChecked(d) ? '' : '<p class="note">This prints as a <b>draft</b>: the kitchen hasn’t checked the card as it is now.</p>') +
    (schemaOf(d) < 2 ? '<p class="note">This is the first layout’s card. Its old lunch-only and dinner-only marks print as <b>Ask</b> until someone picks each one. Import the redesign file to replace it.</p>' : '') +
    '<p class="hint">In the print screen choose Letter paper, margins <b>None</b> and scale 100%.</p>';
}
export function printTarget() { return hasCard() ? { label: 'Allergen card' + (isChecked(M()) ? '' : ' (draft)'), rev: /^\d{4}-\d\d-\d\d/.test(str(M().updated)) ? str(M().updated).slice(0, 10) : todayKey() } : null; }
export function printHTML() { loadFonts(); return allPages(M()); }
