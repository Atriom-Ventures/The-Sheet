// The allergen card on the phone: the rows, the kitchen's check, a preview of the printed pages, and
// editing (in setup mode: mode.js). Lives in the Training repo as card3.json, with the same rules as floor plans: a view-only
// key can look and print, and nothing here is sent anywhere else.
// The pages themselves are worked out in card3.js and drawn in card3pages.js, which also does the printing.

import { app } from '../app.js';
import { M, S, edit, save, whoAmI, signName } from '../state.js';
import { esc, uid, todayKey, clone, same, fmtRev, $, $$ } from '../util.js';
import { ICON, empty, openSheet, closeSheet, setSheetBody, toast, armed, field, input, textarea, opts, chip } from '../ui.js';
import { canWrite, connOf, trimNotes } from '../sync.js';
import { mergeDoc } from '../merge.js';
import { ALLERGENS, STATUS, MEALS, MEAL_NAME, KINDS, PAGES, DIETS, DIET_IDS, STATES, STATE_NAME, STATE_SAYS, how, conditions, howLines, rowsOf, kitchenOf, notesOf, stampOf, isChecked, setStamp, dropStaleStamp, problems, blocking, openCount, todo, checkRow, wordsFor, schemaOf, emptyCard, MERGE } from '../card3.js';
import { pageHTML, checkFit, fitWarning, fitKnown, overPx, overPages, hasCard, dietBox } from '../card3pages.js';
import { setupOn } from '../mode.js';
import { packChecked } from '../floorpack.js';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (v == null || typeof v === 'object' ? '' : String(v));
const az = (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true });
export { hasCard };
const roNow = () => !canWrite('menu');
const ro = () => { if (!roNow()) return false; toast('View only: your access to the training repo can’t change the card.'); return true; };

/* Every change goes through here, so a kitchen check that no longer matches is cleared at once. */
function editCard(fn) {
  edit('menu', (d) => {
    const was = stampOf(d);
    fn(d);
    if (dropStaleStamp(d) && was) d.checkedBefore = { name: was.name, date: was.date };
  });
}
/* A sheet shows a copy of a row, and Save writes that copy back. If the row changed underneath while the
   sheet was open (a sync brought in another phone's edit), writing the copy back whole would undo that
   edit, and could take an allergen off the card with nothing to show for it. So the save is merged with
   what's there now, by the same rules as a sync: allergen lists keep every entry from both, and the
   card says which rows to check.
   `wrap` puts one item where it lives in the file, so merge notes carry the usual paths. */
function saveOver(wrap, base, mine, cur) {
  if (base == null || cur == null || same(cur, base)) return wrap(mine);
  const m = mergeDoc(wrap(base), wrap(mine), wrap(cur), MERGE);
  if (m.conflicts.length) {
    const at = new Date().toISOString();
    S.conflicts = trimNotes((S.conflicts || []).concat(m.conflicts.map((cf) => Object.assign({ id: uid('cf'), key: 'menu', file: 'card3.json', at, review: false, who: '' }, cf))));
    save('conflicts');
  }
  return m.doc;
}
const rawRow = (id) => (Array.isArray(M().rows) ? M().rows.find((r) => isObj(r) && r.id === id) : null) || null;

/* ---------- the card screen ---------- */
let filter = 'all';
const FILTERS = [['all', 'All'], ['B', 'Breakfast'], ['L', 'Lunch'], ['D', 'Dinner'], ['extra', 'Sauces and parts'], ['ask', 'Ask'], ['check', 'To check']];
function tags(r, kitchen) {
  let h = '';
  ALLERGENS.forEach((a) => {
    const es = r.entries.filter((e) => e.a === a.id);
    if (!es.length) return;
    const st = es.some((e) => e.s === 'in') ? 'in' : es.some((e) => e.s === 'opt') ? 'opt' : 'ask';
    h += '<span class="c3-tag c3-' + st + '">' + a.code + (st === 'ask' ? '?' : '') + '<span class="sr"> ' + esc(a.name) + (st === 'in' ? ', in it' : st === 'opt' ? ', can be made without' : ', ask') + '</span></span>';
  });
  kitchen.filter((k) => k.chip && r.cross.includes(k.id)).forEach((k) => { h += '<span class="c3-tag x">' + esc(k.chip) + '</span>'; });
  return h || '<span class="hint">None listed</span>';
}
/* The three boxes in a line, as words: "Veg yes · GF: GF roll · DF ask". */
const SHORT = { veg: 'Veg', gf: 'GF', df: 'DF' };
function dietLine(r) {
  if (r.kind === 'extra' || r.daily) return '';
  const bits = DIET_IDS.filter((k) => r.diet[k]).map((k) => SHORT[k] + (r.diet[k] === 'opt' ? ': ' + esc(r.dietHow[k]) : ' ' + (r.diet[k] === 'yes' ? 'yes' : 'ask')));
  return bits.length ? '<span class="c3-dl">' + bits.join(' · ') + '</span>' : '';
}
function stateBox(d) {
  const s = stampOf(d), ok = isChecked(d), open = openCount(d), t = todo(d), was = isObj(d.checkedBefore) ? d.checkedBefore : null;
  let line;
  if (ok) line = '<b>Kitchen checked</b><span>' + esc(s.name) + ', ' + esc(fmtRev(s.date)) + '. Any change to a row clears this.</span>';
  else line = '<b>Draft: kitchen to check</b><span>' + (was && str(was.name) ? 'Changed since ' + esc(str(was.name)) + ' checked it' + (/^\d{4}-\d\d-\d\d$/.test(str(was.date)) ? ' on ' + esc(fmtRev(str(was.date))) : '') + '. ' : '') + 'Every page prints with a Draft tag until the kitchen checks the card as it is now.</span>';
  return '<div class="c3-state' + (ok ? ' ok' : '') + '">' + line + (open ? '<span class="hint">' + open + (open === 1 ? ' allergen call still says' : ' allergen calls still say') + ' Ask. They print as dashed chips: treat as in it.</span>' : '') +
    (t.diet ? '<span class="hint">' + t.diet + (t.diet === 1 ? ' diet box prints' : ' diet boxes print') + ' as Ask: not confirmed.</span>' : '') + '</div>';
}
/* Two phones changed the same row between syncs. Nothing was dropped from an allergen list, but a person
   should look: the notes stay here until someone taps Got it. */
const FIELD = { allergens: 'allergens', cross: 'shared equipment marks', with: 'goes-out-with list', parts: 'choices', veg: 'vegetarian box', gf: 'gluten-free box', df: 'dairy-free box', vegHow: 'vegetarian box’s words', gfHow: 'gluten-free box’s words', dfHow: 'dairy-free box’s words', name: 'name', meals: 'meals', kind: 'kind' };
const clashes = () => (S.conflicts || []).filter((c) => isObj(c) && c.key === 'menu');
function clashBox(rows, ed) {
  const list = clashes();
  if (!list.length) return '';
  const byId = new Map(rows.map((r) => [r.id, r])), seen = new Set(), lines = [];
  list.forEach((c) => {
    const m = /^\.rows\[([^\]]*)\](?:\.([A-Za-z]+))?/.exec(str(c.path)), row = m ? byId.get(m[1]) : null;
    const what = m ? (row ? row.name || '(no name)' : 'A row that’s gone now') : 'The card’s other words or shared equipment';
    const text = c.kept === 'both' ? 'its ' + (FIELD[m && m[2]] || 'details') + ' changed on two phones at once. Everything from both was kept.'
      : c.kept === 'neither' ? 'its ' + (FIELD[m && m[2]] || 'details') + ' changed on two phones at once, to different things. It was left blank: ask the kitchen which is right.'
      : 'changed on two phones at once. ' + (c.kept === 'github' ? 'The other phone’s' : 'This phone’s') + ' version' + (m && m[2] ? ' of its ' + (FIELD[m[2]] || 'details') : '') + ' was kept.';
    const k = what + '|' + text; if (seen.has(k)) return; seen.add(k);
    lines.push('<li><b>' + esc(what) + ':</b> ' + esc(text) + '</li>');
  });
  return '<div class="banner warn static" role="status"><strong>Check ' + (lines.length === 1 ? 'this' : 'these') + ' before trusting the card.</strong><ul class="c3-issues">' + lines.join('') + '</ul>' +
    (ed ? '<button class="btn small ghost" data-act="c3-clash-clear">Got it, I’ve checked</button>' : '') + '</div>';
}
const flaggedRow = (r) => r.problems.some((p) => p.level === 'error' || p.level === 'warn');
export function cardView() {
  const d = M(), view = roNow(), ed = setupOn() && !view;
  let h = '';
  if (!connOf('menu')) h += '<p class="note">The allergen card is kept on this phone only for now. Connect the Training repo in <button class="link inline" data-act="tab" data-id="more">More → Sync</button> to share it and keep it safe.</p>';
  else if (view) h += '<p class="note">View only. Your access to the training repo can’t change the card, but you can look and print.</p>';
  if (!hasCard()) {
    return h + empty('No allergen card yet. If you were given a starting file, bring it in with More → Import a file.' + (ed || view ? '' : ' An empty one can be started in setup mode.')) +
      (ed ? '<div class="row-actions"><button class="btn" data-act="c3-start">' + ICON.plus + ' Start an empty card</button></div>' : '');
  }
  checkFit();
  const rows = rowsOf(d), kitchen = kitchenOf(d), probs = problems(d);
  if (schemaOf(d) < 2) h += '<p class="note"><b>First layout.</b> This card is from before the redesign. Its lunch-only and dinner-only marks print as Ask until someone picks each one. To replace it, import the redesign file (More → Import a file).</p>';
  h += stateBox(d) + clashBox(rows, ed) + fitWarning();
  h += '<div class="row-actions"><button class="btn small" data-act="go" data-id="#book/allergens/preview">Look at the pages</button><button class="btn small ghost" data-act="print" data-kind="card3">' + ICON.print + ' Print</button>' +
    (ed ? '<button class="btn small ghost" data-act="c3-stamp">' + ICON.check + (isChecked(d) ? ' Kitchen checked…' : ' Mark kitchen checked') + '</button>' : '') + '</div>';
  const iss = probs.filter((i) => i.level !== 'warn'), warns = probs.filter((i) => i.level === 'warn');
  if (iss.length) h += '<h2 class="sec-h">Worth a look</h2><ul class="c3-issues">' + iss.map((i) => '<li>' + (i.level === 'error' ? '<b class="warn-t">Fix:</b> ' : '') + esc(i.text) + '</li>').join('') + '</ul>' +
    (iss.some((i) => i.level === 'error') ? '<p class="hint">Anything marked Fix keeps the card from being marked kitchen checked, and a diet box with one prints as Ask until it’s fixed.</p>' : '');
  if (warns.length) h += '<details class="c3-warns"><summary>' + warns.length + (warns.length === 1 ? ' thing' : ' things') + ' to look at</summary><ul class="c3-issues">' + warns.map((i) => '<li>' + esc(i.text) + '</li>').join('') + '</ul></details>';
  h += '<div class="chips" role="group" aria-label="Show">' + FILTERS.map(([id, label]) => chip('c3-filter', id, label, filter === id)).join('') + '</div>';
  const show = rows.filter((r) => filter === 'all' ? true : filter === 'extra' ? r.kind === 'extra' : filter === 'ask' ? r.entries.some((e) => e.s === 'ask' || e.s === 'label') || DIET_IDS.some((k) => r.diet[k] === 'ask') : filter === 'check' ? flaggedRow(r) : r.kind !== 'extra' && r.meals.includes(filter)).sort(az);
  if (ed) h += '<div class="edit-row"><button class="btn small" data-act="c3-row-new">' + ICON.plus + ' Add a dish</button></div>';
  h += show.length ? '<ul class="c3-rowlist">' + show.map((r) => '<li><button class="c3-rowb" data-act="c3-row" data-id="' + esc(r.id) + '"><span class="cat">' + esc(KINDS[r.kind]) + (r.meals.length ? ' · ' + r.meals.join(' ') : '') + (r.packaged ? ' · packaged' : '') + (r.daily ? ' · changes daily' : '') + (r.problems.some((p) => p.level === 'error') ? ' · <b class="warn-t">fix</b>' : flaggedRow(r) ? ' · to check' : '') + '</span><span class="c-title">' + esc(r.name || '(no name)') + '</span><span class="c3-tags">' + tags(r, kitchen) + '</span>' + dietLine(r) + '</button></li>').join('') + '</ul>' : empty('Nothing here.', true);
  if (ed) {
    h += '<h2 class="sec-h">Shared equipment</h2><p class="hint">A shared fryer or flat-top carries allergens onto everything cooked on it. Rows marked for one get its chip, and the back page lists it.</p><ul class="c3-rowlist">' +
      kitchen.map((k) => '<li><button class="c3-rowb" data-act="c3-kit" data-id="' + esc(k.id) + '"><span class="c-title">' + esc(k.title || k.chip || 'Untitled') + '</span><span class="hint">' + esc(k.text) + '</span></button></li>').join('') + '</ul>' +
      '<div class="edit-row"><button class="btn small" data-act="c3-kit-new">' + ICON.plus + ' Add shared equipment</button></div>';
    h += '<h2 class="sec-h">Notes by allergen</h2><p class="hint">A line for the back page, and questions to ask that aren’t about one row.</p><div class="chips">' + ALLERGENS.map((a) => '<button class="chip" data-act="c3-note" data-id="' + a.id + '">' + esc(a.name) + '</button>').join('') + '</div>';
  } else if (!view) h += '<p class="hint">Tap a row to see it. Rows, diet boxes, shared equipment, notes and Kitchen checked change in setup mode (More → Setup mode). The card’s other words (titles, the routine on the front, the word list for the diet boxes) are changed in the file.</p>';
  h += '<p class="foot-note mono">' + rows.length + ' rows' + (str(d.updated) ? ' · changed ' + esc(fmtRev(str(d.updated).slice(0, 10))) : '') + '</p>';
  return h;
}

/* ---------- the card on a floor pack phone ----------
   Read only: the pages as the kitchen checked them (the pack holds the card only then), with the date and no
   name. Every page is worked out from the rows, as everywhere (card3pages.js). Nothing to print, edit or fit. */
export function staffView() {
  const back = '<button class="back" data-act="go" data-id="#book/packet">' + ICON.chevL + ' Packet</button>', k = hasCard() ? packChecked() : null;
  if (!k) return back + empty('The allergen card isn’t in the floor pack yet. It joins once the kitchen checks it. Until then, ask expo or the PIC.');
  const d = M();
  let h = back + '<div class="c3-state ok"><b>Kitchen checked</b><span>' + esc(fmtRev(k.date)) + '. When the card changes, a newer floor pack replaces this one.</span></div>';
  PAGES.forEach((p, i) => {
    h += '<div class="c3-pg-h"><h2>Page ' + (i + 1) + ': ' + esc(p.name) + '</h2></div><div class="c3-frame" role="img" aria-label="' + esc(p.name) + ' page as it prints">' + pageHTML(d, p.id) + '</div>';
  });
  setTimeout(scaleFrames, 0);
  return h;
}

/* ---------- looking at the pages ---------- */
export function previewView() {
  if (!hasCard()) return empty('No allergen card yet. <button class="link inline" data-act="go" data-id="#book/allergens">Back</button>');
  checkFit();
  const d = M(), known = fitKnown();
  let h = '<button class="back" data-act="go" data-id="#book/allergens">' + ICON.chevL + ' Allergen card</button>' + fitWarning() +
    '<div class="row-actions"><button class="btn small" data-act="print" data-kind="card3">' + ICON.print + ' Print</button></div>';
  PAGES.forEach((p, i) => {
    const px = overPx(p.id);
    h += '<div class="c3-pg-h"><h2>Page ' + (i + 1) + ': ' + esc(p.name) + '</h2><span class="hint">' + (!known ? 'Checking the fit…' : px > 0 ? '<b class="warn-t">Too long for the sheet</b>' : 'Fits on Letter') + '</span></div>' +
      '<div class="c3-frame' + (px > 0 ? ' over' : '') + '" role="img" aria-label="' + esc(p.name) + ' page as it prints">' + pageHTML(d, p.id) + '</div>';
  });
  setTimeout(scaleFrames, 0);
  return h;
}
function scaleFrames() {
  try { $$('.c3-frame').forEach((f) => { const w = f.clientWidth; if (w) f.style.setProperty('--c3-s', String(w / 816)); }); } catch (e) { /* not in a browser */ }
}
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', scaleFrames);

/* ---------- one row ----------
   Laid out for adding a dish on a phone in the order the kitchen's slip gives it: name and meals, the
   allergens (a tap each), shared equipment, what goes out with it, then the three diet boxes, worked out from
   all that. The checks show as you go, at the box they're about. */
let draft = null, draftBase = null, isNew = false;
const known = (a) => ALLERGENS.some((x) => x.id === a);
const val = (id) => { const el = $('#' + id); return el ? String(el.value || '').trim() : ''; };
const on = (id) => { const el = $('#' + id); return !!(el && el.checked); };
function refList(key, title, hint) {
  const rows = rowsOf(M()), byId = new Map(rows.map((r) => [r.id, r]));
  const list = Array.isArray(draft[key]) ? draft[key] : [];
  const pick = rows.filter((r) => r.id !== draft.id && (key === 'parts' ? r.kind === 'extra' : true) && !list.some((x) => isObj(x) && x.ref === r.id)).sort((a, b) => (a.kind === 'extra' ? 0 : 1) - (b.kind === 'extra' ? 0 : 1) || az(a, b));
  return '<h3 class="sub-h">' + title + '</h3><p class="hint" style="margin-top:0">' + hint + '</p>' +
    (list.length ? '<ul class="c3-refs">' + list.map((x, i) => {
      const o = isObj(x) ? x : { t: str(x) }, t = o.ref ? byId.get(o.ref) : null;
      return '<li><span>' + esc(str(o.t) || (t ? t.name : 'Deleted row')) + (o.ref && t && str(o.t) ? ' <span class="hint">(' + esc(t.name) + ')</span>' : '') + (o.ref && !t ? ' <b class="warn-t">deleted</b>' : '') + (Array.isArray(o.meals) && o.meals.length ? ' <span class="mono">' + esc(o.meals.join(' ')) + '</span>' : '') + (o.ref ? '' : ' <span class="hint">plain text, no allergens</span>') + '</span>' +
        '<button class="icon-b" data-act="c3-ref-del" data-key="' + key + '" data-id="' + i + '" aria-label="Remove ' + esc(str(o.t) || (t ? t.name : 'this')) + '">' + ICON.close + '</button></li>';
    }).join('') + '</ul>' : '') +
    '<div class="form">' + field('c3-' + key + '-pick', 'Add a row', '<select id="c3-' + key + '-pick"><option value="">Choose…</option>' + pick.map((r) => '<option value="' + esc(r.id) + '">' + esc(r.name) + '</option>').join('') + '</select>', 'Its allergens show beside it.', 'half') +
    field('c3-' + key + '-text', 'Or plain text', input('c3-' + key + '-text', '', 'autocomplete="off" maxlength="40"'), 'No allergens. Like a garnish.', 'half') +
    field('c3-' + key + '-meals', 'Only at', '<select id="c3-' + key + '-meals">' + opts([['', 'Every meal it’s on'], ['B', 'Breakfast'], ['L', 'Lunch'], ['D', 'Dinner']], '') + '</select>', '', 'half') + '</div>' +
    '<div class="edit-row"><button class="btn small" data-act="c3-ref-add" data-key="' + key + '">' + ICON.plus + ' Add</button></div>';
}
/* What the checks say about the row as it is in the editor: errors stop the Save (a box that breaks a rule
   would be a false promise); warnings are for a person to weigh. */
const draftChecks = () => (draft ? checkRow(M(), draft) : []);
function checksHTML(list) {
  if (!list.length) return '';
  return '<ul class="c3-chk">' + list.map((p) => '<li class="' + (p.level === 'error' ? 'err' : 'warn') + '"><b>' + (p.level === 'error' ? 'Fix' : 'Check') + ':</b> ' + esc(p.text) + '</li>').join('') + '</ul>';
}
const OLD = { L: 'lunch menu only', D: 'dinner menu only' };
function dietHTML(k, list) {
  const D = DIETS.find((x) => x.id === k), v = typeof draft[k] === 'string' ? draft[k].trim() : (draft[k] == null ? '' : JSON.stringify(draft[k])), w = str(draft[how(k)]);
  const odd = !STATES.includes(v);
  let h = '<fieldset class="c3-diet ' + k + '"><legend class="l">' + esc(D.name) + '</legend>' +
    (odd ? '<p class="note" style="margin:0 0 8px">The file says “' + esc(v) + '”' + (OLD[v] ? ' (' + OLD[v] + ', from the first layout)' : '') + ', which the card can’t print. It prints as Ask until you pick one.</p>' : '') +
    '<div class="seg-c c3-pick" role="group" aria-label="' + esc(D.name) + '">' + STATES.map((s) => '<button data-act="c3-diet" data-k="' + k + '" data-id="' + s + '" aria-pressed="' + (!odd && v === s ? 'true' : 'false') + '">' + esc(STATE_NAME[s]) + '</button>').join('') + '</div>' +
    '<p class="hint c3-says">' + (odd ? 'Pick one.' : esc(STATE_SAYS[v])) + ' <span class="c3-mini">' + dietBox(k, odd ? 'ask' : v, v === 'opt' ? howLines(k, w) : []) + '</span></p>';
  if (v === 'opt') {
    const taps = wordsFor(M(), k), mine = conditions(w);
    h += '<div class="form">' + field('c3-' + how(k), 'The words to say', input('c3-' + how(k), w, 'autocomplete="off" maxlength="40"'), 'At most two conditions, with a comma between. They must take away every source, shared equipment too.') + '</div>' +
      (taps.length ? '<div class="chips c3-words" role="group" aria-label="Words for ' + esc(D.name.toLowerCase()) + '">' + taps.map((t) => '<button class="chip" data-act="c3-word" data-k="' + k + '" data-w="' + esc(t) + '" aria-pressed="' + (mine.includes(t) ? 'true' : 'false') + '">' + esc(t) + '</button>').join('') + '</div>' : '');
  }
  return h + '<div class="c3-chk-at" id="c3-chk-' + k + '" aria-live="polite">' + checksHTML(list.filter((p) => p.key === k)) + '</div></fieldset>';
}
function rowBody() {
  const r = draft, kitchen = kitchenOf(M()), es = Array.isArray(r.allergens) ? r.allergens : [], list = draftChecks();
  let h = '<div class="form">' + field('c3-name', 'Name', input('c3-name', str(r.name), 'autocomplete="off" maxlength="60"'), 'As the menu says it') +
    field('c3-kind', 'What it is', '<select id="c3-kind">' + opts(Object.entries(KINDS), KINDS[r.kind] ? r.kind : 'dish') + '</select>', 'Sauces, toppings and parts don’t get their own line on the menu pages.', 'half') +
    field('c3-short', 'Short name', input('c3-short', str(r.short), 'autocomplete="off" maxlength="40"'), 'Optional. Used in lists.', 'half') + '</div>' +
    '<fieldset class="c3-checks"><legend class="l">On the menu at</legend>' + MEALS.map((m) => '<label class="checkline half"><input type="checkbox" id="c3-m-' + m + '"' + ((r.meals || []).includes(m) ? ' checked' : '') + '><span>' + MEAL_NAME[m] + '</span></label>').join('') + '</fieldset>';
  h += '<h3 class="sub-h">Allergens</h3><p class="hint" style="margin-top:0">' + (es.length ? 'One line for each allergen in it, or that might be. ' : 'None listed yet. ') + 'Not sure? Leave it on Ask: an allergen left off reads as “none”.</p>';
  es.forEach((e, i) => {
    const o = isObj(e) ? e : {};
    h += '<div class="c3-ent"><div class="c3-ent-h"><b>' + (known(o.a) ? esc(ALLERGENS.find((a) => a.id === o.a).name) : 'Allergen ' + (i + 1)) + '</b><button class="icon-b" data-act="c3-ent-del" data-id="' + i + '" aria-label="Remove allergen ' + (i + 1) + '">' + ICON.trash + '</button></div><div class="form">' +
      field('c3-e' + i + '-a', 'Allergen', '<select id="c3-e' + i + '-a">' + (known(o.a) ? '' : '<option value="" selected>Pick one</option>') + opts(ALLERGENS.map((a) => [a.id, a.name]), o.a) + '</select>', known(o.a) ? '' : (str(o.a) ? 'The file says “' + str(o.a) + '”, which the app can’t read. ' : '') + 'Pick one to save the row.', 'half') +
      field('c3-e' + i + '-s', 'How sure', '<select id="c3-e' + i + '-s">' + opts(Object.entries(STATUS), STATUS[o.s] ? o.s : 'ask') + '</select>', '', 'half') +
      field('c3-e' + i + '-from', 'Comes from', input('c3-e' + i + '-from', str(o.from), 'autocomplete="off" maxlength="40"'), 'The ingredient, like cheese or the bun. It’s what the back page says to leave off or ask about.') +
      field('c3-e' + i + '-list', 'List on the back as', input('c3-e' + i + '-list', str(o.list), 'autocomplete="off" maxlength="40"'), 'Optional. Rows with the same words share a line.', 'half') +
      field('c3-e' + i + '-sub', 'Small print', input('c3-e' + i + '-sub', str(o.sub), 'autocomplete="off" maxlength="40"'), 'Optional', 'half') + '</div></div>';
  });
  h += '<div class="c3-addal" role="group" aria-label="Add an allergen">' + ALLERGENS.map((a) => '<button class="btn small" data-act="c3-ent-add" data-id="' + a.id + '">' + ICON.plus + ' ' + esc(a.name) + '</button>').join('') + '</div>';
  h += '<fieldset class="c3-checks"><legend class="l">Cooked on or in, and also</legend>' +
    kitchen.map((k) => '<label class="checkline half"><input type="checkbox" data-x="' + esc(k.id) + '"' + ((r.cross || []).includes(k.id) ? ' checked' : '') + '><span>' + esc(k.title || k.chip || 'Shared equipment') + '</span></label>').join('') +
    '<label class="checkline half"><input type="checkbox" id="c3-packaged"' + (r.packaged === true ? ' checked' : '') + '><span>Packaged (check the label)</span></label>' +
    '<label class="checkline half"><input type="checkbox" id="c3-daily"' + (r.daily === true ? ' checked' : '') + '><span>Changes daily</span></label></fieldset>';
  h += refList('with', 'Goes out with', 'Sauces and sides that leave the kitchen with it. Link them rather than copying their allergens.') + refList('parts', 'Choices inside it', 'For a build-your-own plate: each choice shows with its own allergens.');
  h += '<h3 class="sub-h">Diet boxes</h3><p class="hint" style="margin-top:0">Each box is a promise. Work it out from the allergens, the equipment and what goes out with it: Yes only if it’s so as served; Ask for it with the words that make it so; Ask when not sure; Blank to promise nothing.</p>' +
    DIET_IDS.map((k) => dietHTML(k, list)).join('');
  h += '<div class="c3-chk-at" id="c3-chk-row" aria-live="polite">' + checksHTML(list.filter((p) => !DIET_IDS.includes(p.key))) + '</div>';
  h += '<div class="form">' + field('c3-check', 'Still to check', input('c3-check', str(r.check), 'autocomplete="off" maxlength="60"'), 'Optional. A question for the kitchen, like the slip’s “not sure”.') + '</div>';
  h += '<details class="c3-more"><summary>More about it</summary><div class="form">' +
    field('c3-desc', 'What comes on it', input('c3-desc', str(r.desc), 'autocomplete="off" maxlength="80"'), 'Optional. For the card’s own lists.') +
    field('c3-tail', 'Note after the chips', input('c3-tail', str(r.tail), 'autocomplete="off" maxlength="50"'), 'Optional. Like “ask expo”.') + '</div></details>';
  if (!isNew) h += '<div class="row-actions"><button class="btn small danger" data-act="c3-row-del">' + ICON.trash + ' Delete this row</button></div>';
  return h;
}
/* Read the form back into the draft, so adding an allergen line doesn't lose what was typed. The diet boxes
   themselves are set by their buttons (c3-diet); their words are read here. */
function pull() {
  if (!draft || !$('#c3-name')) return;
  const r = draft, put = (k, v) => { if (v === '' || v === false || (Array.isArray(v) && !v.length)) delete r[k]; else r[k] = v; };
  r.name = val('c3-name'); r.kind = KINDS[val('c3-kind')] ? val('c3-kind') : 'dish';
  put('short', val('c3-short')); r.meals = MEALS.filter((m) => on('c3-m-' + m));
  put('desc', val('c3-desc')); put('check', val('c3-check'));
  r.allergens = (Array.isArray(r.allergens) ? r.allergens : []).map((e, i) => {
    if (!$('#c3-e' + i + '-a')) return e;
    // A line nobody has picked an allergen for keeps what it had, so it can't turn into the first one on the list.
    const o = Object.assign({}, isObj(e) ? e : {}, { a: val('c3-e' + i + '-a') || (isObj(e) ? str(e.a) : ''), s: val('c3-e' + i + '-s') });
    ['from', 'list', 'sub'].forEach((k) => { const v = val('c3-e' + i + '-' + k); if (v) o[k] = v; else delete o[k]; });
    return o;
  });
  put('cross', $$('#sheet-b input[data-x]').filter((el) => el.checked).map((el) => el.dataset.x));
  put('packaged', on('c3-packaged')); put('daily', on('c3-daily')); put('tail', val('c3-tail'));
  DIET_IDS.forEach((k) => { if (r[k] === 'opt' && $('#c3-' + how(k))) put(how(k), conditions(val('c3-' + how(k))).join(', ')); });
}
/* As fields change, the checks under each box are worked out again (without drawing the sheet again, so
   typing isn't interrupted). */
export function onInput(el) {
  if (!draft || !el || !String(el.id || '').startsWith('c3-') && !(el.dataset && el.dataset.x)) return false;
  if (!$('#c3-name')) return false;
  pull();
  const list = draftChecks();
  DIET_IDS.forEach((k) => { const box = $('#c3-chk-' + k); if (box) box.innerHTML = checksHTML(list.filter((p) => p.key === k)); });
  const rb = $('#c3-chk-row'); if (rb) rb.innerHTML = checksHTML(list.filter((p) => !DIET_IDS.includes(p.key)));
  return true;
}
function openRow(r, fresh) {
  const view = roNow() || !setupOn();
  draft = view ? null : clone(r); draftBase = fresh || view ? null : clone(r); isNew = !!fresh;
  if (view) {
    const n = rowsOf(M()).find((x) => x.id === r.id) || rowsOf({ rows: [r] })[0], kitchen = kitchenOf(M()), full = n;
    openSheet({
      eyebrow: KINDS[n.kind] + (n.meals.length ? ' · ' + n.meals.map((m) => MEAL_NAME[m]).join(', ') : ''), title: n.name || 'Row',
      body: (n.desc ? '<p class="muted" style="margin-top:0">' + esc(n.desc) + '</p>' : '') + (n.check ? '<p class="note"><b>Check:</b> ' + esc(n.check) + '</p>' : '') +
        (n.entries.length ? '<ul class="plain-list">' + n.entries.map((e) => '<li><b>' + esc(ALLERGENS.find((a) => a.id === e.a).name) + ':</b> ' + esc(STATUS[e.s]) + (e.from ? ' (' + esc(e.from) + ')' : '') + '</li>').join('') + '</ul>' : '<p>No allergens listed.</p>') +
        '<p class="c3-tags" style="margin-top:12px">' + tags(n, kitchen) + '</p>' + (n.packaged ? '<p class="hint">Packaged: check the label.</p>' : '') +
        (n.kind !== 'extra' && !n.daily ? '<ul class="plain-list c3-diets">' + DIETS.map((D) => '<li><span class="c3-mini">' + dietBox(D.id, full.diet[D.id], full.diet[D.id] === 'opt' ? howLines(D.id, full.dietHow[D.id]) : []) + '</span> <b>' + esc(D.name) + ':</b> ' + esc(STATE_SAYS[full.diet[D.id]]) + (full.diet[D.id] === 'opt' ? ', “' + esc(full.dietHow[D.id]) + '”' : '') + '</li>').join('') + '</ul>' : '') +
        (roNow() ? '' : '<p class="hint">Rows change in setup mode (More → Setup mode).</p>')
    });
    return;
  }
  openSheet({ eyebrow: fresh ? 'Allergen card' : 'Row', title: str(r.name) || 'New dish', wide: true, body: rowBody(), foot: '<button class="btn primary" data-act="c3-row-save">Save</button>', keep: () => saveRow(), onClose: () => { draft = null; draftBase = null; } });
}
const reSheet = () => setSheetBody(rowBody()); // the row's copy changed: Done keeps it (keepSheet in ui.js)

/* ---------- shared equipment, notes, the kitchen's check ---------- */
let kitBase = null, noteBase;
function kitSheet(k, fresh) {
  kitBase = fresh ? null : clone(k);
  openSheet({
    eyebrow: 'Shared equipment', title: str(k.title) || 'New', wide: true,
    body: '<div class="form">' + field('ck-title', 'Name', input('ck-title', str(k.title), 'autocomplete="off" maxlength="30"'), 'Like “Shared fryer”') +
      field('ck-text', 'What to know', textarea('ck-text', str(k.text), 2, 'maxlength="140"'), 'Prints in the box of shared equipment on the back page.') +
      field('ck-chip', 'Chip', input('ck-chip', str(k.chip), 'autocomplete="off" maxlength="10"'), 'Short, in capitals. Blank for none.', 'half') +
      field('ck-foot', 'Chip means', input('ck-foot', str(k.foot), 'autocomplete="off" maxlength="40"'), 'For the key at the foot of the menu pages.', 'half') +
      field('ck-legend', 'Longer meaning', input('ck-legend', str(k.legend), 'autocomplete="off" maxlength="50"'), 'For the key on the front page. Blank: its name and what the chip means.') + '</div>' +
      '<fieldset class="c3-checks"><legend class="l">Carries</legend>' + ALLERGENS.map((a) => '<label class="checkline half"><input type="checkbox" data-c="' + a.id + '"' + ((k.carries || []).includes(a.id) ? ' checked' : '') + '><span>' + esc(a.name) + '</span></label>').join('') + '</fieldset>' +
      '<div class="form">' + field('ck-list', 'List on the back as', input('ck-list', str(k.listAs), 'autocomplete="off" maxlength="40"'), 'Like “Everything from the fryer”.', 'half') +
      field('ck-sub', 'Small print', input('ck-sub', str(k.sub), 'autocomplete="off" maxlength="50"'), 'Optional', 'half') +
      field('ck-word', 'On the front as', input('ck-word', str(k.menuWord), 'autocomplete="off" maxlength="30"'), 'Like “deep-fried items”. Optional.') +
      field('ck-off', 'Words that keep a dish off it', input('ck-off', (Array.isArray(k.offWords) ? k.offWords.map(str).filter(Boolean) : []).join(', '), 'autocomplete="off" maxlength="120"'), 'For gluten-free boxes, with a comma between: what a box’s words must say so a dish stays clear of it. The checks look for one of them.') + '</div>' +
      (fresh ? '' : '<div class="row-actions"><button class="btn small danger" data-act="c3-kit-del" data-id="' + esc(k.id) + '">' + ICON.trash + ' Delete</button></div>'),
    foot: '<button class="btn primary" data-act="c3-kit-save" data-id="' + esc(fresh ? '' : k.id) + '">Save</button>',
    keep: () => saveKit(fresh ? '' : k.id)
  });
}
const rawNote = (id) => { const n = M().notes; return isObj(n) && isObj(n[id]) ? n[id] : {}; };
function noteSheet(a) {
  const n = notesOf(M(), a.id);
  noteBase = { id: a.id, was: clone(rawNote(a.id)) };
  openSheet({
    eyebrow: 'Notes', title: a.name,
    body: '<div class="form">' + field('cn-back', 'A line for the back page', textarea('cn-back', n.back, 2, 'maxlength="140"'), 'Optional.') +
      field('cn-ask', 'More to ask', textarea('cn-ask', n.ask.join('\n'), 3, 'maxlength="300"'), 'One per line. Questions that aren’t about a single row.') +
      field('cn-off', 'After “Leave off”', input('cn-off', n.off, 'autocomplete="off" maxlength="40"'), 'Optional. Like “(other versions exist)”.') +
      field('cn-menu', 'On the front, under “On our menu”', input('cn-menu', n.menu, 'autocomplete="off" maxlength="60"'), 'Optional. Printed after what the rows name.') + '</div>',
    foot: '<button class="btn primary" data-act="c3-note-save" data-id="' + a.id + '">Save</button>',
    keep: () => saveNote(a.id)
  });
}
function stampSheet() {
  const d = M(), ok = isChecked(d), s = stampOf(d), open = openCount(d), t = todo(d), over = overPages();
  openSheet({
    eyebrow: 'Allergen card', title: 'Kitchen checked',
    body: (ok ? '<p class="note">Checked by <b>' + esc(s.name) + '</b> on ' + esc(fmtRev(s.date)) + '. It covers the card exactly as it is now.</p>' : '<p style="margin-top:0">Fill this in once someone in the kitchen has gone through the printed draft and agrees with every line and every diet box. It covers the card exactly as it is now: change any row afterwards and the card goes back to a draft.</p>') +
      (open ? '<p class="note">' + open + (open === 1 ? ' allergen call still says' : ' allergen calls still say') + ' <b>Ask</b>. That’s fine if the kitchen agrees they’re unknown: they stay dashed and staff treat them as in it.</p>' : '') +
      (t.diet ? '<p class="note">' + t.diet + (t.diet === 1 ? ' diet box prints' : ' diet boxes print') + ' as <b>Ask</b>: not confirmed.</p>' : '') +
      (over.length ? '<p class="note"><b class="warn-t">' + esc(over.map((p) => p.name).join(', ')) + '</b> won’t fit on the sheet yet.</p>' : '') +
      '<div class="form">' + field('cs-name', 'Who checked it', input('cs-name', ok ? s.name : '', 'autocomplete="off" maxlength="40"'), 'Their name, as it should print') +
      field('cs-date', 'When', input('cs-date', ok ? s.date : todayKey(), 'type="date" max="' + todayKey() + '"')) + '</div>' +
      (ok ? '<div class="row-actions"><button class="btn small danger" data-act="c3-stamp-clear">Take the check off</button></div>' : ''),
    foot: '<button class="btn primary" data-act="c3-stamp-save">' + (ok ? 'Save' : 'Mark kitchen checked') + '</button>'
  });
}

export const acts = {
  'c3-filter': (el) => { filter = el.dataset.id; app.renderView(); },
  'c3-start': () => { if (ro()) return; edit('menu', (d) => { Object.assign(d, emptyCard(), { updated: d.updated }); }); app.renderView(); toast('Empty card started. Add a dish.'); },
  'c3-row': (el) => { const r = rawRow(el.dataset.id); if (r) openRow(r, false); },
  'c3-row-new': () => { if (ro()) return; openRow({ id: uid('m'), name: '', kind: filter === 'extra' ? 'extra' : 'dish', meals: MEALS.includes(filter) ? [filter] : [], allergens: [] }, true); },
  // An allergen line, with the allergen already picked when its button says which.
  'c3-ent-add': (el) => {
    if (ro() || !draft) return;
    pull(); const a = el && el.dataset && known(el.dataset.id) ? el.dataset.id : '';
    (draft.allergens = draft.allergens || []).push({ a, s: 'ask' }); reSheet();
    const at = $('#c3-e' + (draft.allergens.length - 1) + (a ? '-s' : '-a')); if (at) at.focus();
  },
  'c3-ent-del': (el) => { if (ro() || !draft) return; pull(); draft.allergens.splice(+el.dataset.id, 1); reSheet(); },
  // A diet box's four-way pick. Words stay only with "Ask for it".
  'c3-diet': (el) => {
    if (ro() || !draft) return;
    const k = el.dataset.k, v = el.dataset.id;
    if (!DIET_IDS.includes(k) || !STATES.includes(v)) return;
    pull();
    if (v) draft[k] = v; else draft[k] = '';
    if (v !== 'opt') delete draft[how(k)];
    reSheet();
    if (v === 'opt') { const w = $('#c3-' + how(k)); if (w) w.focus(); }
  },
  // A word from the list, in or out of the box's words.
  'c3-word': (el) => {
    if (ro() || !draft) return;
    const k = el.dataset.k, w = str(el.dataset.w).trim();
    if (!DIET_IDS.includes(k) || !w) return;
    pull();
    const have = conditions(draft[how(k)]);
    const next = have.includes(w) ? have.filter((x) => x !== w) : have.concat([w]);
    if (next.length) draft[how(k)] = next.join(', '); else delete draft[how(k)];
    reSheet();
    if (next.length > 2) toast('That’s more than two conditions: a box that needs more is Ask.');
  },
  'c3-ref-add': (el) => {
    if (ro() || !draft) return;
    const key = el.dataset.key === 'parts' ? 'parts' : 'with', ref = val('c3-' + key + '-pick'), t = val('c3-' + key + '-text'), m = val('c3-' + key + '-meals');
    if (!ref && !t) { toast('Choose a row, or type something.'); return; }
    pull();
    const o = {}; if (ref) o.ref = ref; if (t) o.t = t; if (MEALS.includes(m)) o.meals = [m];
    (draft[key] = Array.isArray(draft[key]) ? draft[key] : []).push(o); reSheet();
  },
  'c3-ref-del': (el) => { if (ro() || !draft) return; pull(); const key = el.dataset.key === 'parts' ? 'parts' : 'with'; if (Array.isArray(draft[key])) draft[key].splice(+el.dataset.id, 1); if (draft[key] && !draft[key].length) delete draft[key]; reSheet(); },
  'c3-row-save': () => saveRow(),
  'c3-row-del': (el) => {
    if (ro() || !draft || !armed(el, 'Delete this row?')) return;
    const id = draft.id;
    editCard((d) => { d.rows = (Array.isArray(d.rows) ? d.rows : []).filter((x) => !(isObj(x) && x.id === id)); });
    closeSheet(); app.renderView(); toast('Row deleted.');
  },
  'c3-kit': (el) => { if (ro()) return; const k = (Array.isArray(M().kitchen) ? M().kitchen : []).find((x) => isObj(x) && x.id === el.dataset.id); if (k) kitSheet(k, false); },
  'c3-kit-new': () => { if (ro()) return; kitSheet({ id: '', carries: [] }, true); },
  'c3-kit-save': (el) => saveKit(el.dataset.id),
  'c3-kit-del': (el) => {
    if (ro() || !armed(el, 'Delete it?')) return;
    const id = el.dataset.id;
    editCard((d) => { d.kitchen = (Array.isArray(d.kitchen) ? d.kitchen : []).filter((x) => !(isObj(x) && x.id === id)); (Array.isArray(d.rows) ? d.rows : []).forEach((r) => { if (isObj(r) && Array.isArray(r.cross)) { r.cross = r.cross.filter((c) => c !== id); if (!r.cross.length) delete r.cross; } }); });
    closeSheet(); app.renderView(); toast('Deleted, and taken off every row.');
  },
  'c3-note': (el) => { if (ro()) return; const a = ALLERGENS.find((x) => x.id === el.dataset.id); if (a) noteSheet(a); },
  'c3-note-save': (el) => saveNote(el.dataset.id),
  'c3-clash-clear': () => { S.conflicts = (S.conflicts || []).filter((c) => !(isObj(c) && c.key === 'menu')); save('conflicts'); app.renderView(); },
  'c3-stamp': () => { if (ro()) return; stampSheet(); },
  'c3-stamp-save': (el) => {
    if (ro()) return;
    const name = val('cs-name'), date = val('cs-date');
    if (!name) { toast('Add the name of whoever checked it.'); const n = $('#cs-name'); if (n) n.focus(); return; }
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || date > todayKey()) { toast('Pick the day it was checked.'); return; }
    if (clashes().length) { toast('First check the rows flagged at the top of the card, then tap Got it.'); return; }
    if (blocking(M()).length) { toast('First fix what’s marked Fix under “Worth a look”: a box or a line on the card breaks a rule or can’t be read.'); return; }
    if (!armed(el, 'Tap again: the kitchen checked every line')) return;
    edit('menu', (d) => { delete d.checkedBefore; setStamp(d, name, date, whoAmI() || signName()); });
    closeSheet(); app.renderView(); toast('Kitchen checked. The Draft tag is off until something changes.');
  },
  'c3-stamp-clear': (el) => { if (ro() || !armed(el, 'Take the check off?')) return; edit('menu', (d) => { delete d.stamp; }); closeSheet(); app.renderView(); toast('The card is a draft again.'); }
};
/* The Save of each sheet that edits a copy: also what setup mode's Done keeps (openSheet's `keep`).
   A row saves half-finished (allergens still Ask, boxes still blank), but never with a diet box that breaks
   a rule: that box would be a false promise. */
function saveRow() {
  if (ro() || !draft) return;
  pull();
  if (!draft.name) { toast('Give the row a name.'); const n = $('#c3-name'); if (n) { n.setAttribute('aria-invalid', 'true'); n.focus(); } return; }
  const unpicked = (Array.isArray(draft.allergens) ? draft.allergens : []).findIndex((e) => !isObj(e) || !known(e.a));
  if (unpicked >= 0) { toast('Pick the allergen for line ' + (unpicked + 1) + ' first, or remove the line.'); const n = $('#c3-e' + unpicked + '-a'); if (n) { n.setAttribute('aria-invalid', 'true'); n.focus(); } return; }
  const wrong = draftChecks().filter((p) => p.level === 'error' && DIET_IDS.includes(p.key));
  if (wrong.length) {
    toast(wrong[0].text + ' Fix the box, or set it to Ask, to save.', 6000);
    const list = draftChecks(); DIET_IDS.forEach((k) => { const box = $('#c3-chk-' + k); if (box) box.innerHTML = checksHTML(list.filter((p) => p.key === k)); });
    return;
  }
  const row = clone(draft), base = draftBase; row.updated = todayKey(); const who = whoAmI(); if (who) row.by = who;
  DIET_IDS.forEach((k) => { if (row[k] === '' && draftBase && !(k in draftBase)) delete row[k]; });
  const before = isChecked(M());
  editCard((d) => {
    d.rows = Array.isArray(d.rows) ? d.rows : [];
    const i = d.rows.findIndex((x) => isObj(x) && x.id === row.id);
    if (i >= 0) d.rows[i] = saveOver((x) => ({ rows: [x] }), base, row, d.rows[i]).rows[0]; else d.rows.push(row);
  });
  closeSheet(); app.renderView();
  toast(before && !isChecked(M()) ? 'Saved. The card is a draft again until the kitchen checks it.' : 'Saved.');
}
function saveKit(id) {
  if (ro()) return;
  const k = { id: id || uid('k'), title: val('ck-title'), text: val('ck-text'), chip: val('ck-chip').toUpperCase(), foot: val('ck-foot'), legend: val('ck-legend'), carries: $$('#sheet-b input[data-c]').filter((x) => x.checked).map((x) => x.dataset.c), listAs: val('ck-list'), sub: val('ck-sub'), menuWord: val('ck-word'), offWords: conditions(val('ck-off')) };
  if (!k.title) { toast('Give it a name.'); return; }
  Object.keys(k).forEach((key) => { if (k[key] === '' || (Array.isArray(k[key]) && !k[key].length && key === 'offWords')) delete k[key]; });
  const base = kitBase && kitBase.id === k.id ? kitBase : null;
  // Fields this sheet doesn't show stay as they are.
  if (base) Object.keys(base).forEach((key) => { if (!(key in k) && !['title', 'text', 'chip', 'foot', 'legend', 'carries', 'listAs', 'sub', 'menuWord', 'offWords'].includes(key)) k[key] = clone(base[key]); });
  editCard((d) => { d.kitchen = Array.isArray(d.kitchen) ? d.kitchen : []; const i = d.kitchen.findIndex((x) => isObj(x) && x.id === k.id); if (i >= 0) d.kitchen[i] = saveOver((x) => ({ kitchen: [x] }), base, k, d.kitchen[i]).kitchen[0]; else d.kitchen.push(k); });
  closeSheet(); app.renderView(); toast('Saved.');
}
function saveNote(id) {
  if (ro()) return;
  if (!ALLERGENS.some((a) => a.id === id)) return;
  const n = {}; const b = val('cn-back'), ask = val('cn-ask').split('\n').map((x) => x.trim()).filter(Boolean), off = val('cn-off'), menu = val('cn-menu');
  if (b) n.back = b; if (ask.length) n.ask = ask; if (off) n.off = off; if (menu) n.menu = menu;
  const base = noteBase && noteBase.id === id ? noteBase.was : null;
  editCard((d) => { d.notes = isObj(d.notes) ? d.notes : {}; const out = saveOver((x) => ({ notes: { [id]: x } }), base, n, isObj(d.notes[id]) ? d.notes[id] : {}).notes[id]; if (isObj(out) && Object.keys(out).length) d.notes[id] = out; else delete d.notes[id]; });
  closeSheet(); app.renderView(); toast('Saved.');
}
