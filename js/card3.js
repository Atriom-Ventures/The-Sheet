// The allergen card, as data. One set of menu rows; every page of the card is worked out from them,
// so a menu change is one edit and no page can drift from another.
//
// The file (card3.json, in the Training repo) holds:
//   schema   2 since the redesign (three diet boxes with words; no lunch-only or dinner-only marks)
//   card     the card's own words: titles, hours, footers
//   guide    the front page's words: the routine, what each allergen is and where it hides, the notes under
//            the menu pages, and `words`: the word list for the diet boxes (offered as taps)
//   kitchen  shared equipment (a fryer, a flat-top, a toaster): what it carries, how the card says so, and
//            `offWords`: the words a gluten-free box uses to keep a dish off it
//   notes    per allergen: a line for the back page, extra questions, a fallback for the front
//   rows     the menu: dishes, sides, and the sauces, toppings and parts that go with them
//   stamp    who in the kitchen checked it and when, tied to exactly what they checked
//
// A row's allergens are a list of entries { a, s, from, list, sub }:
//   s 'in'    in it, and it can't be left out      -> listed on the back page
//   s 'opt'   in it as served, can be made without -> "Leave off" on the back page
//   s 'ask'   not confirmed: treat as in it        -> dashed chip, "Ask" on the back page
//   s 'label' not confirmed, it's on a package     -> the same, marked (label)
//
// A row's three diet boxes, veg, gf and df, each hold a promise, and its words in vegHow, gfHow, dfHow:
//   ''    blank: don't promise it
//   'yes' as served (solid)
//   'opt' ask for it this way (outlined), with the words to say. Words only with 'opt', at most two conditions
//   'ask' not confirmed: ask (dashed)
// Anything else (a schema 1 "L" or "D", a misspelling, a box the checks refuse) prints as 'ask' and the row
// is flagged for a person to decide. Never a promise, never a guess.
//
// Nothing here touches the page. Everything read from the file is treated as untrusted: it can be
// edited by hand, so shapes are checked here and the page builders escape every value.

export const ALLERGENS = [
  { id: 'dairy', code: 'DAI', name: 'Dairy' }, { id: 'egg', code: 'EGG', name: 'Egg' }, { id: 'fish', code: 'FSH', name: 'Fish' },
  { id: 'gluten', code: 'GLU', name: 'Gluten' }, { id: 'peanuts', code: 'PNT', name: 'Peanuts' }, { id: 'sesame', code: 'SES', name: 'Sesame' },
  { id: 'shellfish', code: 'SHL', name: 'Shellfish' }, { id: 'soy', code: 'SOY', name: 'Soy' }, { id: 'nuts', code: 'NUT', name: 'Tree nuts' }
];
const A_IDS = new Set(ALLERGENS.map((a) => a.id));
const A_NAME = Object.fromEntries(ALLERGENS.map((a) => [a.id, a.name]));
export const STATUS = { in: 'In it. Can’t be left out', opt: 'In it as served. Can be made without', ask: 'Ask. Not confirmed', label: 'Ask. Check the label' };
export const MEALS = ['B', 'L', 'D'];
export const MEAL_NAME = { B: 'Breakfast', L: 'Lunch', D: 'Dinner' };
export const KINDS = { dish: 'Dish', side: 'Side', extra: 'Sauce, topping or part' };
export const FILE_TYPE = 'the-sheet-card3';
export const SCHEMA = 2;

/* The three diet boxes, in the order they print (the most-asked answer first). `a` is the allergen a
   box promises the dish is free of; vegetarian has none of its own (it's about fish and shellfish). */
export const DIETS = [
  { id: 'veg', name: 'Vegetarian', head: 'VEGETARIAN', a: null },
  { id: 'gf', name: 'Gluten-free', head: 'GLUTEN-FREE', a: 'gluten' },
  { id: 'df', name: 'Dairy-free', head: 'DAIRY-FREE', a: 'dairy' }
];
export const DIET_IDS = DIETS.map((x) => x.id);
const DIET = Object.fromEntries(DIETS.map((x) => [x.id, x]));
export const how = (k) => k + 'How';
export const STATES = ['', 'yes', 'opt', 'ask'];
export const STATE_NAME = { '': 'Blank', yes: 'Yes', opt: 'Ask for it', ask: 'Ask' };
export const STATE_SAYS = { '': 'Blank: don’t promise it', yes: 'Yes, as served', opt: 'Ask for it this way', ask: 'Not confirmed: ask' };
/* The longest word that fits each diet column on the menu pages, at 12px bold. */
export const LINE_MAX = { veg: 12, gf: 13, df: 12 };

/* How this file merges when two phones changed the same thing between syncs (see merge.js), and when a
   row is saved over a copy that changed while its sheet was open.
   join:  lists where dropping one side's entry could drop an allergen from the card. Every entry from
          both sides is kept, even one the other side took off. A person decides, not the merge.
   blank: the diet boxes and their words. Each is a promise a guest may rely on, so when two phones
          disagree neither is kept: the box goes back to blank.
   after: a box and its words are one promise. When both phones changed the pair to different things
          (one changed the box, the other its words, say), the pair goes blank and the row is flagged,
          even where each field on its own changed on one side only. */
const DIET_PATH = /^\.rows\[.*\]\.(veg|gf|df)(How)?$/;
export const MERGE = {
  join: (path) => /^\.rows\[.*\]\.(allergens|cross|with|parts)$/.test(path) || /^\.kitchen\[.*\]\.carries$/.test(path) || /^\.notes\.[a-z]+\.ask$/.test(path),
  blank: (path) => DIET_PATH.test(path),
  after: (base, local, remote, m) => dietPairs(base, local, remote, m)
};
const pairOf = (r, k) => [isObj(r) && typeof r[k] === 'string' ? r[k] : (isObj(r) && r[k] != null ? JSON.stringify(r[k]) : ''), isObj(r) && typeof r[how(k)] === 'string' ? r[how(k)].trim() : ''];
const samePair = (a, b) => a[0] === b[0] && a[1] === b[1];
function dietPairs(base, local, remote, m) {
  const rows = (d) => new Map((isObj(d) && Array.isArray(d.rows) ? d.rows : []).filter((r) => isObj(r) && typeof r.id === 'string').map((r) => [r.id, r]));
  const B = rows(base), L = rows(local), R = rows(remote);
  for (const row of (isObj(m.doc) && Array.isArray(m.doc.rows) ? m.doc.rows : [])) {
    if (!isObj(row) || typeof row.id !== 'string') continue;
    const l = L.get(row.id), r = R.get(row.id), b = B.get(row.id);
    if (!l || !r) continue;
    for (const k of DIET_IDS) {
      const pb = pairOf(b, k), pl = pairOf(l, k), pr = pairOf(r, k);
      if (samePair(pl, pr) || samePair(pl, pb) || samePair(pr, pb)) continue;
      // Both phones changed this promise, to different things: keep neither.
      const at = '.rows[' + row.id + '].' + k;
      row[k] = ''; delete row[how(k)];
      m.conflicts = m.conflicts.filter((c) => c.path !== at && c.path !== at + 'How');
      m.conflicts.push({ path: at, kept: 'neither', ours: pl[0] + (pl[1] ? ': ' + pl[1] : ''), theirs: pr[0] + (pr[1] ? ': ' + pr[1] : ''), note: 'Changed on both: left blank for someone to decide' });
    }
  }
}

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (v == null || typeof v === 'object' ? '' : String(v)).trim();
const arr = (v) => (Array.isArray(v) ? v : []);
const meals = (v) => MEALS.filter((m) => arr(v).includes(m));
export const lower = (s) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s).replace(/ ([A-Z])(?=[a-z])/g, (m, c) => ' ' + c.toLowerCase());
const az = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true });
const uniq = (list) => { const seen = new Set(), out = []; list.forEach((w) => { const k = String(w).toLowerCase(); if (w && !seen.has(k)) { seen.add(k); out.push(w); } }); return out; };
const words = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
/* The conditions in a box's words: "GF roll, no wedges" is two. */
export const conditions = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

/* ---------- reading the file ---------- */
function refs(v) {
  return arr(v).map((x) => (isObj(x) ? { ref: str(x.ref), t: str(x.t), meals: meals(x.meals) } : { ref: '', t: str(x), meals: [] })).filter((x) => x.ref || x.t);
}
const said = (v) => (v == null ? '' : typeof v === 'string' ? v.trim() : JSON.stringify(v));
function normRow(r) {
  const kind = KINDS[r.kind] ? r.kind : 'dish';
  const out = {
    id: r.id, name: str(r.name), kind, kindSaid: said(r.kind), meals: meals(r.meals), badMeals: arr(r.meals).filter((m) => !MEALS.includes(m)).length,
    desc: str(r.desc), check: str(r.check), short: str(r.short),
    entries: arr(r.allergens).filter((e) => isObj(e) && A_IDS.has(e.a) && STATUS[e.s]).map((e) => ({ a: e.a, s: e.s, from: str(e.from), list: str(e.list), sub: str(e.sub) })),
    bad: arr(r.allergens).filter((e) => !(isObj(e) && A_IDS.has(e.a) && STATUS[e.s])).length,
    cross: uniq(arr(r.cross).map(str)), packaged: r.packaged === true, daily: r.daily === true, tail: str(r.tail),
    with: refs(r.with), parts: refs(r.parts),
    said: {}, how: {}, updated: str(r.updated), by: str(r.by)
  };
  DIET_IDS.forEach((k) => { out.said[k] = said(r[k]); out.how[k] = str(r[how(k)]); });
  return out;
}
export function kitchenOf(doc) {
  return arr(doc && doc.kitchen).filter((k) => isObj(k) && typeof k.id === 'string' && k.id).map((k) => ({
    id: k.id, title: str(k.title), text: str(k.text), chip: str(k.chip), legend: str(k.legend), foot: str(k.foot),
    carries: uniq(arr(k.carries).filter((a) => A_IDS.has(a))), bad: arr(k.carries).filter((a) => !A_IDS.has(a)).length, listAs: str(k.listAs), sub: str(k.sub), menuWord: str(k.menuWord),
    offWords: uniq(arr(k.offWords).map(str).filter(Boolean))
  }));
}
/* Shared equipment a gluten-free promise has to keep a dish off: what carries gluten, and the toaster
   (gluten-free bread in a shared toaster picks gluten up even when the card doesn't list what it carries). */
const glutenRisk = (k) => k.carries.includes('gluten') || k.id === 'toaster';
/* Shared equipment that makes vegetarian the kitchen's call: it carries fish or shellfish. */
const fleshRisk = (k) => k.carries.includes('fish') || k.carries.includes('shellfish');

/* The rows, read, with each diet box worked out: `diet[k]` is what prints ('' | 'yes' | 'opt' | 'ask') and
   `dietHow[k]` its words ('' unless 'opt'). A box the checks refuse prints as 'ask', and its reasons are in
   `dietErr[k]`. `said[k]` and `how[k]` are what the file says. */
export function rowsOf(doc) {
  const rows = arr(doc && doc.rows).filter((r) => isObj(r) && typeof r.id === 'string' && r.id).map(normRow);
  const kitchen = kitchenOf(doc), ctx = context(doc, rows, kitchen);
  rows.forEach((r) => {
    const p = rowChecks(r, ctx);
    r.diet = {}; r.dietHow = {}; r.dietErr = {}; r.dietWarn = {};
    DIET_IDS.forEach((k) => {
      const errs = p.filter((x) => x.key === k && x.level === 'error').map((x) => x.text), warns = p.filter((x) => x.key === k && x.level === 'warn').map((x) => x.text);
      const s = r.said[k];
      r.diet[k] = errs.length ? 'ask' : s; r.dietHow[k] = !errs.length && s === 'opt' ? r.how[k] : '';
      r.dietErr[k] = errs; r.dietWarn[k] = warns;
    });
    r.problems = p;
  });
  return rows;
}
export function notesOf(doc, a) {
  const n = isObj(doc && doc.notes) && isObj(doc.notes[a]) ? doc.notes[a] : {};
  return { back: str(n.back), ask: arr(n.ask).map(str).filter(Boolean), menu: str(n.menu), off: str(n.off) };
}
export function cardOf(doc) {
  const c = isObj(doc && doc.card) ? doc.card : {}, h = isObj(c.hours) ? c.hours : {};
  return { eyebrow: str(c.eyebrow), expoEyebrow: str(c.expoEyebrow), title: str(c.title) || 'What’s in it', backTitle: str(c.backTitle) || 'Can’t leave it out', sub: str(c.sub), backSub: str(c.backSub), footer: str(c.footer), packaged: str(c.packaged), dailyTail: str(c.dailyTail) || 'changes daily, ask expo', hours: { B: str(h.B), L: str(h.L) || str(h.LD), D: str(h.D) || str(h.LD) } };
}
export function guideOf(doc) {
  const g = isObj(doc && doc.guide) ? doc.guide : {}, r = isObj(g.rule) ? g.rule : {}, x = isObj(g.react) ? g.react : {}, al = isObj(g.allergens) ? g.allergens : {};
  const out = {
    rule: { title: str(r.title), sub: str(r.sub), steps: arr(r.steps).filter(isObj).map((s) => ({ b: str(s.b), t: str(s.t) })) }, react: { title: str(x.title), lead: str(x.lead), text: str(x.text), note: str(x.note) }, allergens: {},
    vegNote: str(g.vegNote), stripNote: str(g.stripNote), words: uniq(arr(g.words).map(str).filter(Boolean))
  };
  ALLERGENS.forEach((a) => { const v = isObj(al[a.id]) ? al[a.id] : {}; out.allergens[a.id] = { what: str(v.what), hides: str(v.hides) }; });
  return out;
}
export const isCard = (j) => isObj(j) && Array.isArray(j.rows) && (j.type === FILE_TYPE || (isObj(j.guide) && Array.isArray(j.kitchen)));
/* The schema a card file says it is: 1 when it doesn't say (the first layout). */
export const schemaOf = (doc) => { const n = Number(isObj(doc) ? doc.schema : NaN); return Number.isInteger(n) && n > 0 ? n : 1; };

/* ---------- the checks ----------
   The rules of the redesign (validate.py): a diet box is a promise. Its words must remove every source,
   shared equipment included, with at most two conditions, or it isn't made. Each finding is
   { row, key, level, text }: key is a diet box ('veg', 'gf', 'df') or 'row'; level 'error' blocks Kitchen
   checked (and a diet box with one prints as Ask), 'warn' is for a person to look at, 'note' is about the
   file rather than a promise. */
function context(doc, rows, kitchen) {
  const byId = new Map(); rows.forEach((r) => { if (!byId.has(r.id)) byId.set(r.id, r); });
  return { byId, kitchen, kit: new Map(kitchen.map((k) => [k.id, k])), words: guideOf(doc).words };
}
const nameOf = (r) => r.name || '(no name)';
function rowChecks(r, ctx) {
  const out = [], add = (key, level, text) => out.push({ row: r.id, key, level, text });
  const nm = nameOf(r);
  if (!r.name) add('row', 'error', 'A row has no name.');
  if (!KINDS[r.kindSaid]) add('row', 'error', nm + (r.kindSaid ? ' says it’s a “' + r.kindSaid + '”, which the app can’t read' : ' doesn’t say what it is') + ', so it shows as a dish. Open it and pick one.');
  if (r.badMeals) add('row', 'error', nm + ' lists a meal the app can’t read, so it may be missing from a menu page. Open it and tick its meals.');
  if (r.bad) add('row', 'error', nm + ' has an allergen line the app can’t read, so it’s left off the pages. Open the row, pick the allergen and save.');
  r.cross.forEach((c) => { if (!ctx.kit.has(c)) add('row', 'error', nm + ' is marked for shared equipment that isn’t on the card anymore, so its chip doesn’t print.'); });
  r.with.concat(r.parts).forEach((x) => { if (x.ref && !ctx.byId.has(x.ref)) add('row', 'error', nm + ' points to a sauce or part that was deleted' + (x.t ? ' (' + x.t + ')' : '') + '. Its allergens no longer show.'); });
  r.entries.forEach((e) => { if (e.s === 'opt' && !e.from && r.kind !== 'extra') add('row', 'warn', nm + ': ' + A_NAME[e.a].toLowerCase() + ' can be made without, but it doesn’t say what to leave off, so the back page lists it under Ask.'); });

  // What goes out with the dish, or is a choice inside it: a "yes" promises the plate as served.
  const linked = r.with.concat(r.parts).map((x) => (x.ref ? ctx.byId.get(x.ref) : null)).filter(Boolean);
  const has = (a, sts) => r.entries.some((e) => e.a === a && sts.includes(e.s));
  const touches = (pred, list) => list.map((id) => ctx.kit.get(id)).filter((k) => k && pred(k));
  const eq = (q) => '“' + (q.title || q.chip || q.id) + '”';
  for (const k of DIET_IDS) {
    const D = DIET[k], v = r.said[k], words = r.how[k], N = D.name;
    if (v === 'L' || v === 'D') { add(k, 'error', N + ' says ' + (v === 'L' ? 'lunch' : 'dinner') + ' menu only, from the first layout. The card has one set of boxes for every meal now, so it prints as Ask until someone picks.'); continue; }
    if (!STATES.includes(v)) { add(k, 'error', N + ' says “' + v + '”, which the app can’t read. It prints as Ask until someone picks.'); continue; }
    if (v && r.daily) add(k, 'error', N + ': a row that changes daily can’t carry a diet box.');
    if (v && r.kind === 'extra') add(k, 'error', N + ': sauces and parts don’t carry diet boxes.');
    if (v === 'opt' && !words) add(k, 'error', N + ': “Ask for it” needs the words to say.');
    if (v !== 'opt' && words) add(k, 'error', N + ' has words, but only “Ask for it” takes words.');
    const a = D.a;
    if (a && (v === 'yes' || v === 'opt') && has(a, ['in'])) add(k, 'error', N + ' is promised, but ' + A_NAME[a].toLowerCase() + ' can’t be left out of it.');
    if (a && v === 'yes' && has(a, ['opt', 'ask', 'label'])) add(k, 'error', N + ' says Yes, but the row lists ' + A_NAME[a].toLowerCase() + '.');
    if (a && (v === 'yes' || v === 'opt') && has(a, ['ask', 'label'])) add(k, 'warn', N + ' is promised while a ' + A_NAME[a].toLowerCase() + ' line is still unconfirmed.');
    if (a && v === 'yes') linked.forEach((t) => { if (t.entries.some((e) => e.a === a)) add(k, 'error', N + ' says Yes, but ' + nameOf(t) + ', which goes with it, lists ' + A_NAME[a].toLowerCase() + '.'); });
    if (a && v === 'opt' && words) linked.forEach((t) => {
      // What goes out with it, or is a choice in it, counts too: its words must leave that off, and it can't still be unconfirmed.
      const es = t.entries.filter((e) => e.a === a);
      if (!es.length) return;
      const named = ((w) => words.toLowerCase().split(/[^a-z0-9]+/).some((x) => x && w.has(x)))(new Set([t.name, t.short].join(' ').toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2)));
      if (es.some((e) => e.s === 'in' || e.s === 'opt')) { if (!named) add(k, 'warn', N + ' words “' + words + '”: ' + nameOf(t) + ', which goes with it, has ' + A_NAME[a].toLowerCase() + '. Check that the words leave it off.'); }
      else add(k, 'warn', N + ' is promised while ' + nameOf(t) + ', which goes with it, has an unconfirmed ' + A_NAME[a].toLowerCase() + ' line.');
    });
    if (k === 'gf' && v === 'yes') {
      touches(glutenRisk, r.cross).forEach((q) => add(k, 'error', N + ' says Yes, but it touches ' + eq(q) + '.'));
      linked.forEach((t) => touches(glutenRisk, t.cross).forEach((q) => add(k, 'error', N + ' says Yes, but ' + nameOf(t) + ', which goes with it, touches ' + eq(q) + '.')));
    }
    if (k === 'gf' && v === 'opt' && words) {
      // The words have to keep the dish off each piece of shared equipment that carries gluten, its own
      // or that of what goes out with it. Each piece lists the words that do (offWords).
      const risky = uniq(touches(glutenRisk, r.cross.concat(...linked.map((t) => t.cross))).map((q) => q.id)).map((id) => ctx.kit.get(id));
      risky.forEach((q) => {
        if (!q.offWords.length) add(k, 'warn', N + ' words “' + words + '”: the card lists no words that keep a dish off ' + eq(q) + ', so check by hand that they do.');
        else if (!q.offWords.some((w) => words.includes(w))) add(k, 'warn', N + ' words “' + words + '” don’t keep it off ' + eq(q) + '.');
      });
    }
    if (k === 'veg' && v === 'yes') {
      if (has('fish', ['in']) || has('shellfish', ['in'])) add(k, 'error', N + ' says Yes, but fish or shellfish is in it.');
      linked.forEach((t) => { if (t.entries.some((e) => (e.a === 'fish' || e.a === 'shellfish') && e.s === 'in')) add(k, 'error', N + ' says Yes, but ' + nameOf(t) + ', which goes with it, has fish or shellfish in it.'); });
    }
    if (k === 'veg' && (v === 'yes' || v === 'opt') && touches(fleshRisk, r.cross).length) add(k, 'warn', N + ' with ' + touches(fleshRisk, r.cross).map(eq).join(' and ') + ' is the kitchen’s call.');
    if (words) {
      const parts = conditions(words);
      if (parts.length > 2) add(k, 'error', N + ' words “' + words + '” have more than two conditions. Use Ask.');
      parts.forEach((p) => {
        if (Math.max(...p.split(/\s+/).map((w) => w.length)) > LINE_MAX[k]) add(k, 'warn', N + ': a word in “' + p + '” is too long for its box.');
        if (ctx.words.length && !ctx.words.includes(p)) add(k, 'warn', N + ': “' + p + '” isn’t in the card’s word list.');
      });
    }
  }
  return out;
}
/* Everything worth a look, card-wide and row by row. */
export function problems(doc) {
  const rows = rowsOf(doc), kitchen = kitchenOf(doc), out = [];
  const lost = arr(doc && doc.rows).filter((r) => isObj(r) && !(typeof r.id === 'string' && r.id)).length;
  if (lost) out.push({ row: '', key: 'row', level: 'error', text: (lost === 1 ? 'A row in the file has no id, so it doesn’t' : lost + ' rows in the file have no id, so they don’t') + ' print. Fix the file.' });
  const seen = new Set();
  rows.forEach((r) => { if (seen.has(r.id)) out.push({ row: r.id, key: 'row', level: 'error', text: 'Two rows share the id “' + r.id + '”. Fix the file.' }); seen.add(r.id); });
  kitchen.forEach((k) => { if (k.bad) out.push({ row: '', key: 'row', level: 'error', text: (k.title || k.chip || 'Shared equipment') + ' lists an allergen the app can’t read, so it’s left out. Open it, tick what it carries and save.' }); });
  const names = new Map();
  rows.forEach((r) => {
    out.push(...r.problems);
    if (r.kind !== 'extra' && !r.meals.length) out.push({ row: r.id, key: 'row', level: 'note', text: nameOf(r) + ' is on no menu (parked), so it prints nowhere.' });
    if (r.name && r.kind !== 'extra') { const k = r.name.toLowerCase() + '|' + r.kind; if (names.has(k)) out.push({ row: r.id, key: 'row', level: 'note', text: 'Two rows are named ' + r.name + '. They print as two lines.' }); names.set(k, 1); }
  });
  return out;
}
/* The checks for one row as it would be saved: a draft from the editor, checked against the rest of the card. */
export function checkRow(doc, row) {
  const d = Object.assign({}, isObj(doc) ? doc : {}), list = arr(d.rows).filter((r) => !(isObj(r) && r.id === row.id));
  d.rows = list.concat([row]);
  const r = rowsOf(d).find((x) => x.id === row.id);
  return r ? r.problems : [];
}
/* The older shape, for the card screen: block = an error (no Kitchen checked until it's fixed), soft = a warning. */
export const issues = (doc) => problems(doc).map((p) => ({ row: p.row, key: p.key, block: p.level === 'error', soft: p.level === 'warn', text: p.text }));
export const blocking = (doc) => issues(doc).filter((i) => i.block);
export function openCount(doc) { return rowsOf(doc).reduce((n, r) => n + r.entries.filter((e) => e.s === 'ask' || e.s === 'label').length, 0); }
/* The chef's to-do list, as validate.py ends: allergen lines to confirm, labels to see, diet boxes not
   confirmed (as they print), rows with a note to check. */
export function todo(doc) {
  const rows = rowsOf(doc);
  return {
    rows: rows.length, ask: rows.reduce((n, r) => n + r.entries.filter((e) => e.s === 'ask').length, 0), label: rows.reduce((n, r) => n + r.entries.filter((e) => e.s === 'label').length, 0),
    diet: rows.reduce((n, r) => n + DIET_IDS.filter((k) => r.diet[k] === 'ask').length, 0), check: rows.filter((r) => r.check).length,
    flagged: rows.reduce((n, r) => n + DIET_IDS.filter((k) => r.dietErr[k].length).length, 0)
  };
}

/* ---------- reading a card from a file ----------
   Takes a card file as it is: schema 2, or a schema 1 file (its old marks read as Ask, flagged, and stay
   in the file as they were until someone decides). Fields the app doesn't know are kept. It never comes in
   kitchen checked: the stamp is the kitchen's word on one card, on one phone's say. */
export function readCard(json) {
  if (!isCard(json)) return { ok: false, error: 'That isn’t an allergen card file.' };
  const n = schemaOf(json);
  if (n > SCHEMA) return { ok: false, error: 'This card file is from a newer version of the app (schema ' + n + '). Update the app first.' };
  const doc = JSON.parse(JSON.stringify(json));
  delete doc.type; delete doc.stamp; delete doc.checkedBefore;
  const t = todo(doc);
  return { ok: true, doc, schema: n, counts: { rows: t.rows, flagged: t.flagged, diet: t.diet, ask: t.ask, label: t.label } };
}

/* ---------- the kitchen's check ----------
   The stamp carries a fingerprint of everything the kitchen looked at. Change any row (its diet boxes and
   their words included), any shared equipment line or any word on the card and the fingerprint no longer
   matches, so the card is a draft again. That holds however the change arrives: an edit here, another
   phone, a merge, or the file edited by hand. Dates and initials of edits aren't part of it. */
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
export function fingerprint(doc) {
  const d = isObj(doc) ? doc : {};
  const s = canon({ card: d.card || null, guide: d.guide || null, kitchen: d.kitchen || null, notes: d.notes || null, rows: d.rows || null });
  return fnv(s, 2166136261) + fnv(s, 3323198485);
}
const isDay = (k) => /^\d{4}-\d\d-\d\d$/.test(str(k));
export function stampOf(doc) {
  const s = isObj(doc && doc.stamp) ? doc.stamp : null;
  if (!s || !str(s.name) || !isDay(s.date)) return null;
  return { name: str(s.name), date: str(s.date), hash: str(s.hash), by: str(s.by) };
}
/* True only while the stamp matches the card as it is now. */
export function isChecked(doc) { const s = stampOf(doc); return !!s && !!s.hash && s.hash === fingerprint(doc); }
export function setStamp(doc, name, date, by) { doc.stamp = { name: str(name), date: str(date), by: str(by), hash: fingerprint(doc) }; }
/* Call after any edit: a stamp that no longer matches is removed, so it can't come back by undoing. */
export function dropStaleStamp(doc) { if (isObj(doc) && doc.stamp && !isChecked(doc)) { delete doc.stamp; return true; } return false; }

/* ---------- chips ---------- */
const RANK = { in: 3, opt: 3, ask: 1, label: 1 };
export function chipsOf(row, kitchen) {
  const al = [];
  ALLERGENS.forEach((a) => {
    const es = row.entries.filter((e) => e.a === a.id);
    if (!es.length) return;
    al.push({ id: a.id, code: a.code, name: a.name, dashed: !es.some((e) => RANK[e.s] === 3) });
  });
  const cross = kitchen.filter((k) => k.chip && row.cross.includes(k.id)).map((k) => ({ id: k.id, chip: k.chip }));
  return { al, cross };
}

/* A box's words as they print: each condition on its own line, a comma after all but the last, and a
   condition longer than its column wrapped at a space. */
export function howLines(k, text) {
  const parts = conditions(text), max = LINE_MAX[k] || 12, out = [];
  parts.forEach((p, i) => {
    const w = p + (i < parts.length - 1 ? ',' : '');
    let cur = '';
    w.split(/\s+/).forEach((x) => { if (cur && cur.length + 1 + x.length > max) { out.push(cur); cur = x; } else cur = (cur + ' ' + x).trim(); });
    out.push(cur);
  });
  return out;
}

/* ---------- the menu pages: one per meal ---------- */
export const PAGES = [
  { id: 'front', name: 'Front' }, { id: 'back', name: 'Back' }, { id: 'B', name: 'Breakfast' }, { id: 'L', name: 'Lunch' }, { id: 'D', name: 'Dinner' }
];
export const MENU_IDS = ['B', 'L', 'D'];
/* Does a diet box's words name this sauce or part? Every word of a condition is a word of its name or
   short name ("GF roll" names a row called "GF roll"). Conditions that take something away ("no …") don't. */
function namesRow(text, row) {
  const mine = new Set(words(row.name).concat(words(row.short)));
  return conditions(text).some((c) => !/^no\s/i.test(c) && words(c).length > 0 && words(c).every((w) => mine.has(w)));
}
export function menuPage(doc, which) {
  const m = MENU_IDS.includes(which) ? which : 'L', rows = rowsOf(doc), kitchen = kitchenOf(doc), card = cardOf(doc);
  const byId = new Map(); rows.forEach((r) => { if (!byId.has(r.id)) byId.set(r.id, r); });
  const tail = (r) => {
    if (r.tail) return r.tail;
    if (r.daily) return card.dailyTail;
    const ps = r.parts.map((p) => { const t = p.ref ? byId.get(p.ref) : null; return lower(p.t || (t ? t.short || t.name : '') || ''); }).filter(Boolean);
    if (ps.length) return '+ ' + ps.join(', ');
    if (!r.entries.length && !r.cross.length && !r.bad) return r.packaged ? 'check the label' : 'none named';
    return '';
  };
  const line = (r) => {
    const c = chipsOf(r, kitchen);
    return {
      id: r.id, name: r.name, kind: r.kind, daily: r.daily, al: c.al, cross: c.cross, bad: r.bad > 0, tail: tail(r),
      missing: r.parts.concat(r.with).filter((x) => x.ref && !byId.has(x.ref)).map((x) => x.t || 'a deleted row'),
      diet: Object.fromEntries(DIET_IDS.map((k) => [k, { state: r.diet[k], words: r.dietHow[k], lines: r.diet[k] === 'opt' ? howLines(k, r.dietHow[k]) : [], flagged: r.dietErr[k].length > 0 }]))
    };
  };
  const on = rows.filter((r) => r.kind !== 'extra' && r.meals.includes(m));
  const dishes = on.filter((r) => r.kind === 'dish').sort((a, b) => az(a.name, b.name)), sides = on.filter((r) => r.kind === 'side').sort((a, b) => az(a.name, b.name));
  return { which: m, title: MEAL_NAME[m], hours: card.hours[m], rows: dishes.map(line), sides: sides.map(line), strip: stripOf(rows, byId, kitchen, dishes.concat(sides), m) };
}
/* Sauces and add-ons, under the menu: each one that goes out with a dish on the page (or is a choice in it,
   or is what a diet box asks for), what those go out with in turn, and any served at this meal on its own.
   Only those that carry an allergen or a shared-equipment chip, A to Z. */
function stripOf(rows, byId, kitchen, pageRows, m) {
  const ids = [];
  const atMeal = (x) => !x.meals.length || x.meals.includes(m);
  const add = (id) => { const x = byId.get(id); if (x && x.kind === 'extra' && !ids.includes(id) && atMeal(x)) ids.push(id); };
  const extras = rows.filter((r) => r.kind === 'extra');
  pageRows.forEach((r) => {
    r.with.concat(r.parts).forEach((w) => { if (w.ref && atMeal(w)) add(w.ref); });
    DIET_IDS.forEach((k) => { if (r.diet[k] === 'opt') extras.forEach((x) => { if (namesRow(r.dietHow[k], x)) add(x.id); }); });
  });
  ids.slice().forEach((id) => byId.get(id).with.forEach((w) => { if (w.ref) add(w.ref); }));
  extras.forEach((x) => { if (x.meals.includes(m)) add(x.id); });
  return ids.map((id) => byId.get(id)).filter((x) => x.entries.length || x.bad || chipsOf(x, kitchen).cross.length)
    .sort((a, b) => az(a.name, b.name)).map((x) => Object.assign({ id: x.id, name: x.name, bad: x.bad > 0 }, chipsOf(x, kitchen)));
}

/* ---------- the back page: can't leave it out ----------
   Worked out from the rows and nothing else. For each allergen:
   Parked rows (a dish or side on no menu) are left out, as they are from every page.
     listed  rows on a menu where it's in and can't be left out (grouped where rows share a "list as" name),
             plus one line for each piece of shared equipment that carries it; and a sauce or part with no
             meals of its own whose allergen can't be left out, when a dish on a menu that uses it doesn't
             list that allergen itself (under that dish's meals)
     off     what to leave off: the "comes from" word of each row where it can be made without
     ask     rows where it isn't confirmed, and rows where it can be made without but nothing says what
             to leave off */
const wordFor = (r, e) => e.from || r.short || lower(r.name);
const parked = (r) => r.kind !== 'extra' && !r.meals.length;
export function backPage(doc) {
  const rows = rowsOf(doc).filter((r) => !parked(r)), kitchen = kitchenOf(doc);
  const users = (x) => rows.filter((r) => r.kind !== 'extra' && r.meals.length && r.with.concat(r.parts).some((w) => w.ref === x.id));
  const out = ALLERGENS.map((a) => {
    const listed = new Map(), off = [], ask = [], n = notesOf(doc, a.id);
    const put = (label, sub, ms) => {
      const k = label.toLowerCase(), cur = listed.get(k) || { label, sub: '', meals: [] };
      if (sub) cur.sub = sub;
      cur.meals = MEALS.filter((m) => cur.meals.includes(m) || ms.includes(m));
      listed.set(k, cur);
    };
    rows.forEach((r) => r.entries.filter((e) => e.a === a.id).forEach((e) => {
      if (e.s === 'in') {
        if (r.meals.length) put(e.list || r.name, e.sub, r.meals);
        else if (r.kind === 'extra') { const u = users(r).filter((d) => !d.entries.some((x) => x.a === a.id)); if (u.length) put(e.list || r.name, e.sub, MEALS.filter((m) => u.some((d) => d.meals.includes(m)))); }
      } else if (e.s === 'opt' && (e.from || r.kind === 'extra')) off.push(wordFor(r, e));
      else ask.push(wordFor(r, e) + (e.s === 'label' ? ' (label)' : ''));
    }));
    kitchen.filter((k) => k.carries.includes(a.id)).forEach((k) => {
      put(k.listAs || k.title || k.id, k.sub, MEALS.filter((m) => rows.some((r) => r.cross.includes(k.id) && r.meals.includes(m))));
    });
    return {
      id: a.id, code: a.code, name: a.name,
      listed: Array.from(listed.values()).sort((x, y) => az(x.label, y.label)),
      off: uniq(off).sort(az), offNote: n.off, ask: uniq(ask.concat(n.ask)).sort(az), note: n.back
    };
  });
  const daily = uniq(rows.filter((r) => r.daily).map((r) => r.short || lower(r.name)));
  return { allergens: out, daily, kitchen: kitchen.filter((k) => k.title || k.text) };
}

/* ---------- the front page: "on our menu" ----------
   The words rows say an allergen comes from (or the line they're listed under), most-used first, five at
   most; then what shared equipment that carries it is called. The allergen's own note when the rows name
   nothing, and after them when they do. */
export function frontLines(doc, max = 5) {
  const rows = rowsOf(doc).filter((r) => !parked(r)), kitchen = kitchenOf(doc), out = {};
  ALLERGENS.forEach((a) => {
    const n = new Map();
    rows.forEach((r) => r.entries.forEach((e) => {
      if (e.a !== a.id || RANK[e.s] !== 3) return;
      const w = e.from || lower(e.list).toLowerCase();
      if (w) n.set(w, (n.get(w) || 0) + 1);
    }));
    const list = Array.from(n.entries()).sort((x, y) => y[1] - x[1] || az(x[0], y[0])).slice(0, max).map((x) => x[0]);
    kitchen.filter((k) => k.menuWord && k.carries.includes(a.id)).forEach((k) => list.push(k.menuWord));
    const note = notesOf(doc, a.id).menu;
    out[a.id] = uniq(list.concat(note ? [note] : [])).join(', ');
  });
  return out;
}
/* The words for the legend's "ask for it this way" box: the first of the card's word list, so it stays put as
   dishes change; without a list, the gluten-free words used most on the card (one condition), else the most
   used of any box. '' when the card has none. */
export function exampleWords(doc) {
  const list = guideOf(doc).words;
  if (list.length) return list[0];
  const rows = rowsOf(doc);
  const most = (ks) => {
    const n = new Map();
    rows.forEach((r) => ks.forEach((k) => { if (r.diet[k] === 'opt' && conditions(r.dietHow[k]).length === 1) n.set(r.dietHow[k], (n.get(r.dietHow[k]) || 0) + 1); }));
    return Array.from(n.entries()).sort((x, y) => y[1] - x[1] || az(x[0], y[0])).map((x) => x[0])[0] || '';
  };
  return most(['gf']) || most(DIET_IDS);
}
/* Taps for a diet box's words in the editor: what that box says on other rows, most used first, then the
   card's word list. */
export function wordsFor(doc, k) {
  const rows = rowsOf(doc), n = new Map();
  rows.forEach((r) => conditions(r.how[k]).forEach((c) => n.set(c, (n.get(c) || 0) + 1)));
  const used = Array.from(n.entries()).sort((x, y) => y[1] - x[1] || az(x[0], y[0])).map((x) => x[0]);
  return uniq(used.concat(guideOf(doc).words)).slice(0, 16);
}

/* ---------- a new, empty card ---------- */
export function emptyCard() {
  return { schema: SCHEMA, updated: null, card: {}, guide: {}, kitchen: [], notes: {}, rows: [] };
}
