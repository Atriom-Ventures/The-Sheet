// The allergen card (schema 2, the redesign): every page worked out from one set of menu rows, the three
// diet boxes and their words, the checks that keep a box from promising more than the kitchen said, Kitchen
// checked clearing on any change, merges that never drop an allergen and blank a box two phones disagree on,
// a schema 1 file read without guessing, import, the row editor in setup mode, text from the shared file
// shown as text, and view-only access. Made-up data only (fixtures/card3.json and card3-v1.json).
// (Whether the pages fit on Letter paper needs a real browser: see tests/card-fit.py.)
import path from 'node:path';
import { makePhone, checker } from './lib/phone.mjs';
import { fullPhone, fixture } from './lib/fixtures.mjs';

const T = checker();
const check = T.check;

/* ---------- browser stubs ---------- */
const fields = {};
const el = (id) => ({ id, classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, style: { setProperty() {} }, setAttribute() {}, removeAttribute() {}, remove() {}, focus() {}, querySelector: () => null, querySelectorAll: () => [], closest: () => null, appendChild() {}, innerHTML: '', textContent: '', get value() { return fields[id] != null ? fields[id] : ''; }, get checked() { return fields[id] === true; } });
const els = {};
const mk = (id) => (els[id] = els[id] || el(id));
let boxes = [];
globalThis.window = globalThis;
globalThis.document = { querySelector: (s) => (String(s).startsWith('#') && !String(s).includes(' ') ? ((s.slice(1) in fields) || ['sheet-root', 'sheet-b', 'toast', 'sr-live', 'app', 'c3-chk-veg', 'c3-chk-gf', 'c3-chk-df', 'c3-chk-row'].includes(s.slice(1)) ? mk(s.slice(1)) : null) : null), querySelectorAll: (s) => (/data-x|data-c/.test(s) ? boxes : []), getElementById: (id) => mk(id), createElement: () => el('x'), body: el('body'), activeElement: null, contains: () => false, addEventListener() {} };
globalThis.addEventListener = () => {};
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', platform: 'Linux', maxTouchPoints: 0, onLine: false, storage: null } });
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
globalThis.location = { hash: '' };
globalThis.history = { pushState() {}, replaceState() {}, back() {}, state: null };
globalThis.fetch = async () => { throw new TypeError('offline'); };
let answer = true, asked = '';
globalThis.confirm = (q) => { asked = String(q); return answer; };

async function phone(name, mem) {
  const dir = makePhone(name);
  globalThis['__mem_' + name] = mem;
  const st = await import(path.join(dir, 'js/state.js'));
  const app = (await import(path.join(dir, 'js/app.js'))).app;
  const c3 = await import(path.join(dir, 'js/card3.js'));
  const pages = await import(path.join(dir, 'js/card3pages.js'));
  const card = await import(path.join(dir, 'js/views/card.js'));
  const merge = await import(path.join(dir, 'js/merge.js'));
  const mode = await import(path.join(dir, 'js/mode.js'));
  const ui = await import(path.join(dir, 'js/ui.js'));
  const more = await import(path.join(dir, 'js/views/more.js'));
  app.register(card);
  app.go = (h) => { const [tab, sub, ...rest] = h.replace(/^#/, '').split('/'); app.route = { tab, sub: sub || '', id: rest.join('/') }; };
  await st.load();
  app.route = { tab: 'book', sub: 'allergens', id: '' };
  mode.setSetup(true); // these are the card's editors: setup mode is on for them (mode.js)
  const fake = (data) => ({ dataset: data, disabled: false, innerHTML: '', textContent: '', classList: { add() {}, remove() {} }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null });
  return { st, S: st.S, app, c3, pages, card, merge, mode, ui, more, doc: () => st.S.menu.local, act: (a, data = {}) => app.acts[a](fake(data)), sure: (a, data = {}) => app.acts[a](fake(Object.assign({ armed: '1' }, data))) };
}
const clone = (o) => JSON.parse(JSON.stringify(o));
const withCard = (doc, extra) => Object.assign(fullPhone({ clash: false }), { menu: { base: null, local: doc, sha: null } }, extra || {});
const text = (html) => html.replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
const A = await phone('CardA', withCard(fixture('card3.json')));
const { c3, pages } = A;
const F = () => clone(fixture('card3.json'));
const row = (d, id) => d.rows.find((r) => r.id === id);
const back = (doc, id) => c3.backPage(doc).allergens.find((a) => a.id === id);
const labels = (doc, id) => back(doc, id).listed.map((l) => l.label + ' ' + l.meals.join(''));
const line = (doc, page, id) => { const p = c3.menuPage(doc, page); return p.rows.concat(p.sides).find((r) => r.id === id); };
const box = (doc, page, id, k) => { const l = line(doc, page, id); return l ? l.diet[k].state + (l.diet[k].words ? ':' + l.diet[k].words : '') : null; };
/* One row of a page as printed: from its name to the next row. */
function rowHTML(html, name) {
  const at = html.indexOf('<div class="c3-gn') >= 0 ? html.search(new RegExp('<div class="c3-gn[^"]*">' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '</div>')) : -1;
  if (at < 0) return '';
  const start = html.lastIndexOf('<div class="c3-gr">', at), ends = ['<div class="c3-gr">', '<div class="c3-sides-h">', '<footer'].map((m) => html.indexOf(m, at)).filter((x) => x > 0);
  return html.slice(start, Math.min(...ends));
}
const cells = (rh) => ['veg', 'gf', 'df'].map((k) => { const m = new RegExp('class="c3-dbox ' + k + ' (?:grow )?(yes|opt|ask|none)(?: grow)?">(.*?)</span>').exec(rh); return m ? m[1] + (m[1] === 'opt' ? ':' + m[2].replace(/<br>/g, ' / ') : '') : '?'; });
const PAGE_IDS = ['front', 'back', 'B', 'L', 'D'];

console.log('\n1. Schema 2: three diet boxes, four states, words only with “ask for it”');
let d = F();
check(c3.PAGES.map((p) => p.id).join() === 'front,back,B,L,D' && c3.PAGES.map((p) => p.name).join() === 'Front,Back,Breakfast,Lunch,Dinner', 'five pages: front, back, Breakfast, Lunch and Dinner');
check(box(d, 'B', 'm-eggs', 'gf') === 'yes' && box(d, 'B', 'm-omelet', 'gf') === 'opt:no bread' && box(d, 'B', 'm-omelet', 'df') === 'ask' && box(d, 'B', 'm-pancakes', 'gf') === '', 'each box reads as yes, ask for it (with its words), ask, or blank');
check(c3.rowsOf(d).every((r) => r.kind === 'extra' || r.daily || c3.DIET_IDS.every((k) => !r.dietErr[k].length)) && c3.problems(d).filter((p) => p.level === 'error').length === 0, 'the sample card has no errors');
check(box(d, 'L', 'm-burger', 'gf') === 'opt:GF roll, no wedges' && line(d, 'L', 'm-burger').diet.gf.lines.join('/') === 'GF roll,/no wedges', 'two conditions print on two lines, a comma after the first');
check(c3.howLines('veg', 'long words wrapped here') .join('/') === 'long words/wrapped here' && c3.howLines('gf', 'GF roll, no wedges').join('/') === 'GF roll,/no wedges', 'a condition longer than its column wraps at a space');
{
  const x = F(); row(x, 'm-eggs').gf = 'opt';
  check(box(x, 'B', 'm-eggs', 'gf') === 'ask' && c3.problems(x).some((p) => p.row === 'm-eggs' && p.key === 'gf' && p.level === 'error' && /needs the words/.test(p.text)), '“ask for it” with no words prints as Ask and is flagged: never a promise without its condition');
  row(x, 'm-eggs').gf = 'yes'; row(x, 'm-eggs').gfHow = 'no yolk';
  check(box(x, 'B', 'm-eggs', 'gf') === 'ask' && c3.problems(x).some((p) => p.row === 'm-eggs' && p.key === 'gf' && /only “Ask for it” takes words/.test(p.text)), 'words with Yes (something the schema can’t say) print as Ask and are flagged');
  for (const v of ['maybe', 'YES', 'Y', true, 1, { a: 1 }]) { row(x, 'm-eggs').gf = v; delete row(x, 'm-eggs').gfHow; check(box(x, 'B', 'm-eggs', 'gf') === 'ask' && c3.problems(x).some((p) => p.row === 'm-eggs' && p.key === 'gf' && p.level === 'error'), 'a box saying ' + JSON.stringify(v) + ' prints as Ask, flagged'); }
}

console.log('\n2. A schema 1 file: old lunch-only and dinner-only marks read as Ask, flagged, never guessed');
{
  const v1 = fixture('card3-v1.json');
  check(c3.schemaOf(v1) === 1 && c3.schemaOf(F()) === 2 && c3.schemaOf({}) === 1, 'the schema a file says it is (1 when it doesn’t say)');
  check(row(v1, 'm-burger').veg === 'D' && row(v1, 'm-bowl').df === 'L', '(the old file has a dinner-only vegetarian mark and a lunch-only dairy-free one)');
  check(box(v1, 'L', 'm-burger', 'veg') === 'ask' && box(v1, 'D', 'm-burger', 'veg') === 'ask' && box(v1, 'L', 'm-bowl', 'df') === 'ask' && box(v1, 'D', 'm-bowl', 'df') === 'ask', '“D” and “L” read as Ask on every page, lunch and dinner alike: no meal gets a promise');
  const fl = c3.problems(v1).filter((p) => p.level === 'error' && /first layout/.test(p.text));
  check(fl.length === 2 && fl.some((p) => p.row === 'm-burger' && p.key === 'veg' && /dinner menu only/.test(p.text)) && fl.some((p) => p.row === 'm-bowl' && p.key === 'df' && /lunch menu only/.test(p.text)), 'each is flagged on its row for a person to decide');
  check(c3.blocking(v1).length >= 2, '…and the flags keep the card from being marked kitchen checked');
  check(box(v1, 'B', 'm-omelet', 'gf') === 'ask' && box(v1, 'D', 'm-pasta', 'gf') === 'ask', 'an old “can be made that way” with no words reads as Ask too');
  check(row(v1, 'm-burger').veg === 'D', 'reading changes nothing in the file: the old mark stays until someone picks');
}

console.log('\n3. The checks: validate.py’s rules, a box is a promise');
{
  const err = (x, id, k, re) => c3.problems(x).some((p) => p.row === id && p.key === k && p.level === 'error' && re.test(p.text));
  const warn = (x, id, k, re) => c3.problems(x).some((p) => p.row === id && p.key === k && p.level === 'warn' && re.test(p.text));
  const t = (what, fn, id, k, re, level = 'error') => { const x = F(); fn(x); check((level === 'error' ? err : warn)(x, id, k, re) && (level !== 'error' || box(x, (row(x, id).meals || [])[0] || 'L', id, k) === 'ask' || row(x, id).kind === 'extra' || row(x, id).daily), (level === 'error' ? 'refused' : 'warned') + ': ' + what); };
  t('gluten-free Yes on a dish with gluten in it', (x) => { row(x, 'm-pancakes').gf = 'yes'; }, 'm-pancakes', 'gf', /gluten can’t be left out/);
  t('gluten-free “ask for it” on a dish whose gluten can’t be left out', (x) => { Object.assign(row(x, 'm-pancakes'), { gf: 'opt', gfHow: 'no bread' }); }, 'm-pancakes', 'gf', /gluten can’t be left out/);
  t('gluten-free Yes on a dish that lists gluten as optional', (x) => { row(x, 'm-wrap').gf = 'yes'; delete row(x, 'm-wrap').gfHow; }, 'm-wrap', 'gf', /lists gluten/);
  t('gluten-free Yes on a dish whose gluten is still unconfirmed', (x) => { row(x, 'm-eggs').allergens.push({ a: 'gluten', s: 'ask' }); }, 'm-eggs', 'gf', /lists gluten/);
  t('gluten-free Yes on a dish from the shared fryer', (x) => { row(x, 's-rice').cross = ['fryer']; }, 's-rice', 'gf', /touches “Fryer \(shared\)”/);
  t('gluten-free Yes on toast from the shared toaster', (x) => { row(x, 'm-eggs').cross = ['toaster']; }, 'm-eggs', 'gf', /touches “One toaster”/);
  t('dairy-free Yes on a dish with dairy in it', (x) => { row(x, 's-mash').df = 'yes'; }, 's-mash', 'df', /dairy can’t be left out/);
  t('dairy-free Yes on a dish with optional dairy', (x) => { row(x, 'm-tacos').df = 'yes'; delete row(x, 'm-tacos').dfHow; }, 'm-tacos', 'df', /lists dairy/);
  t('vegetarian Yes on a dish with fish in it', (x) => { row(x, 'm-tacos').veg = 'yes'; }, 'm-tacos', 'veg', /fish or shellfish is in it/);
  t('vegetarian Yes on a dish with shellfish in it', (x) => { row(x, 'm-pasta').allergens.push({ a: 'shellfish', s: 'in', from: 'clam sauce' }); }, 'm-pasta', 'veg', /fish or shellfish is in it/);
  t('more than two conditions in a box', (x) => { row(x, 'm-burger').gfHow = 'GF roll, no wedges, no bread'; }, 'm-burger', 'gf', /more than two conditions/);
  t('a lunch-only mark', (x) => { row(x, 'm-eggs').veg = 'L'; }, 'm-eggs', 'veg', /lunch menu only/);
  t('a box on a row that changes daily', (x) => { row(x, 'm-soup').veg = 'yes'; }, 'm-soup', 'veg', /changes daily/);
  t('a box on a sauce', (x) => { row(x, 'x-butter').df = 'ask'; }, 'x-butter', 'df', /sauces and parts/);
  t('“ask for it” with no words', (x) => { delete row(x, 'm-wrap').gfHow; }, 'm-wrap', 'gf', /needs the words/);
  t('words with a box that isn’t “ask for it”', (x) => { row(x, 'm-fruit').vegHow = 'no bread'; }, 'm-fruit', 'veg', /only “Ask for it” takes words/);
  // Beyond validate.py: a Yes promises the plate as served, so what goes out with it counts.
  t('dairy-free Yes on a dish whose sauce lists dairy', (x) => { row(x, 'm-eggs').with = [{ ref: 'x-butter' }]; }, 'm-eggs', 'df', /Butter pat, which goes with it, lists dairy/);
  t('gluten-free Yes on a dish that goes out with something fried', (x) => { row(x, 'm-eggs').with = [{ ref: 's-fries' }]; }, 'm-eggs', 'gf', /Potato wedges, which goes with it, touches “Fryer \(shared\)”/);
  t('vegetarian Yes on a dish with a fish part', (x) => { row(x, 'x-dip').allergens.push({ a: 'fish', s: 'in' }); }, 'm-nachos', 'veg', /Herb dip, which goes with it, has fish/);
  // Warnings.
  t('gluten-free words that don’t keep it off the shared fryer', (x) => { row(x, 'm-burger').gfHow = 'GF roll'; }, 'm-burger', 'gf', /don’t keep it off “Fryer \(shared\)”/, 'warn');
  t('gluten-free words that don’t keep it off the shared toaster', (x) => { row(x, 'm-omelet').gfHow = 'GF roll'; }, 'm-omelet', 'gf', /don’t keep it off “One toaster”/, 'warn');
  t('shared equipment with no words listed for keeping off it: checked by hand', (x) => { delete x.kitchen.find((k) => k.id === 'fryer').offWords; }, 'm-burger', 'gf', /lists no words that keep a dish off “Fryer \(shared\)”/, 'warn');
  t('a promise while a line is unconfirmed', (x) => { row(x, 'm-wrap').allergens[0].s = 'ask'; }, 'm-wrap', 'gf', /still unconfirmed/, 'warn');
  t('“ask for it” while a part that goes with it is unconfirmed for that allergen', (x) => { row(x, 'x-dip').allergens.push({ a: 'dairy', s: 'ask' }); }, 'm-nachos', 'df', /Herb dip, which goes with it, has an unconfirmed dairy line/, 'warn');
  t('“ask for it” whose words don’t leave off a part that has the allergen', (x) => { row(x, 'x-dip').allergens.push({ a: 'dairy', s: 'in', from: 'dip' }); }, 'm-nachos', 'df', /Herb dip, which goes with it, has dairy\. Check that the words leave it off/, 'warn');
  { const x = F(); row(x, 'x-dip').allergens.push({ a: 'dairy', s: 'in' }); row(x, 'm-nachos').dfHow = 'no queso, no dip'; check(!c3.problems(x).some((p) => p.row === 'm-nachos' && /Herb dip/.test(p.text)), '…and no warning when the words name it'); }
  t('vegetarian on shared equipment that carries fish', (x) => { row(x, 'm-fruit').cross = ['fryer']; }, 'm-fruit', 'veg', /kitchen’s call/, 'warn');
  t('a word too long for its box', (x) => { row(x, 'm-wrap').gfHow = 'lettucewrapping'; }, 'm-wrap', 'gf', /too long for its box/, 'warn');
  t('a phrase not in the card’s word list', (x) => { row(x, 'm-wrap').gfHow = 'no wrap'; }, 'm-wrap', 'gf', /isn’t in the card’s word list/, 'warn');
  t('an optional allergen that doesn’t say what to leave off', (x) => { row(x, 'm-wrap').allergens[0].from = ''; }, 'm-wrap', 'row', /doesn’t say what to leave off/, 'warn');
  { const x = F(); delete x.guide.words; row(x, 'm-wrap').gfHow = 'no wrap'; check(!c3.problems(x).some((p) => /word list/.test(p.text)), 'with no word list in the file, no word-list warnings'); }
  { const x = F(); row(x, 'm-burger').gfHow = 'GF roll, no wedges'; check(!c3.problems(x).some((p) => p.row === 'm-burger' && p.level !== 'note'), '…and none when the words keep it off the fryer'); }
  // The rest of validate.py's errors: a row the pages can't trust.
  const te = (what, fn, re) => { const x = F(); fn(x); check(c3.problems(x).some((p) => p.level === 'error' && re.test(p.text)) && c3.blocking(x).length > 0, 'refused: ' + what); };
  te('a row with no id', (x) => x.rows.push({ name: 'No Id', kind: 'dish', meals: ['B'] }), /no id/);
  te('the same id twice', (x) => x.rows.push(clone(row(x, 'm-eggs'))), /share the id/);
  te('a row with no name', (x) => { row(x, 'm-eggs').name = ''; }, /no name/);
  te('a kind that isn’t dish, side or sauce', (x) => { row(x, 'm-eggs').kind = 'drink'; }, /can’t read, so it shows as a dish/);
  te('a meal that isn’t B, L or D', (x) => { row(x, 'm-eggs').meals = ['B', 'X']; }, /lists a meal the app can’t read/);
  te('a misspelled allergen', (x) => { row(x, 'm-eggs').allergens.push({ a: 'eggs', s: 'in' }); }, /allergen line the app can’t read/);
  te('an unknown status', (x) => { row(x, 'm-eggs').allergens[0].s = 'yes'; }, /allergen line the app can’t read/);
  te('shared equipment that isn’t on the card', (x) => { row(x, 'm-eggs').cross = ['smoker']; }, /isn’t on the card anymore/);
  te('a link to a row that doesn’t exist', (x) => { row(x, 'm-tacos').with.push({ ref: 'x-nope' }); }, /was deleted/);
  te('shared equipment carrying an allergen the app can’t read', (x) => { x.kitchen[0].carries.push('glutten'); }, /can’t read, so it’s left out/);
  const x = F(); row(x, 'm-pancakes').gf = 'yes';
  x.stamp = null; A.S.menu.local = x; A.card.cardView();
  fields['cs-name'] = 'Pat'; fields['cs-date'] = '2026-01-12'; A.sure('c3-stamp-save');
  check(!c3.isChecked(A.doc()) && /First fix/.test(mk('toast').textContent), 'a box that breaks a rule keeps the card from being marked kitchen checked');
  const td = c3.todo(F());
  check(td.rows === 25 && td.ask === 5 && td.label === 3 && td.diet === 7 && td.check === 2, 'the chef’s to-do list, as validate.py counts it: ' + JSON.stringify(td));
}

console.log('\n4. The pages are worked out from the rows');
d = F();
check(c3.menuPage(d, 'B').rows.map((r) => r.name).join() === 'Fruit Bowl,Garden Omelet,Pancakes,Porridge,Two Eggs' && c3.menuPage(d, 'B').sides.length === 0, 'breakfast: its dishes A to Z');
check(c3.menuPage(d, 'L').rows.map((r) => r.name).join() === 'Build a Bowl,Corn Nachos,Daily Broth,Fish Tacos,Garden Omelet,Garden Wrap,House Burger' && c3.menuPage(d, 'L').sides.map((r) => r.name).join() === 'Potato wedges,Smashed roots', 'lunch: its dishes A to Z, then its sides');
check(c3.menuPage(d, 'D').rows.map((r) => r.name).join() === 'Build a Bowl,Daily Broth,Fish Tacos,House Burger,Walnut Pasta' && c3.menuPage(d, 'D').sides.map((r) => r.name).join() === 'Potato wedges,Rice,Smashed roots', 'dinner: its own, and a dish at both meals is on both pages');
check(!PAGE_IDS.some((p) => /Winter Stew|stew base|stew topping/.test(pages.pageHTML(d, p))), 'a parked dish (no meals) is on no page at all, not even its Ask line on the back');
check(!['B', 'L', 'D'].some((p) => /class="c3-gn[^"]*">(Butter pat|Slaw|Tempeh)</.test(pages.pageHTML(d, p))), 'sauces and parts never get a row of their own');
check(line(d, 'L', 'm-bowl').tail === '+ tempeh, chicken strips, falafel' && line(d, 'L', 'm-soup').tail === 'changes daily, ask the line' && line(d, 'B', 'm-fruit').tail === 'none named' && line(d, 'D', 's-rice').tail === 'none named', 'the note after the chips: a build-your-own’s choices, “changes daily”, or “none named”');
{ const x = F(); x.rows.push({ id: 'm-pkg', name: 'Boxed Oat Rings', kind: 'dish', meals: ['B'], packaged: true }); check(line(x, 'B', 'm-pkg').tail === 'check the label', '…or “check the label” for a packaged item with nothing named'); }
check(c3.menuPage(d, 'L').strip.map((x) => x.name + ' ' + x.al.map((c) => c.code + (c.dashed ? '?' : '')).join('')).join(' | ') === 'Falafel SES | GF roll EGG? | Grilled chicken SOY? | Herb dip EGG | Patty (bean) SOY?',
  'lunch’s sauces and add-ons: what goes out with its dishes, each choice, what a diet box asks for (GF roll, the bean patty), A to Z, each with its own chips: ' + c3.menuPage(d, 'L').strip.map((x) => x.name).join(', '));
check(c3.menuPage(d, 'D').strip.map((x) => x.name).join() === 'Falafel,GF roll,Grilled chicken,Patty (bean),Slaw,Tempeh' && !c3.menuPage(d, 'L').strip.some((x) => x.name === 'Slaw'), 'dinner’s include the slaw that only goes out at dinner, and the tempeh served at dinner; lunch’s don’t');
check(!c3.menuPage(d, 'L').strip.some((x) => x.name === 'Hot sauce'), 'a sauce with nothing in it isn’t in the strip');
{ const html = pages.pageHTML(d, 'L'), r = rowHTML(html, 'House Burger');
  check(r && cells(r).join(' | ') === 'opt:bean patty | opt:GF roll, / no wedges | none', 'on the printed lunch page the burger shows: outlined “bean patty” · outlined “GF roll, / no wedges” · blank (' + cells(r).join(' | ') + ')');
  check(/<span class="c3-chip">DAI<\/span><span class="c3-chip">EGG<\/span><span class="c3-chip">GLU<\/span><span class="c3-chip c3-q">SES\?<\/span>/.test(r), '…then its chips: in it solid, not confirmed dashed, A to Z');
  check(cells(rowHTML(html, 'Garden Omelet')).join(' | ') === 'yes | opt:no bread | ask' && /c3-dbox veg grow yes">.*Yes<\/span>/.test(rowHTML(html, 'Garden Omelet')), 'the omelet: a solid Yes, the words, a dashed ask');
  check(/class="c3-dh veg">VEGETARIAN<\/div><div class="c3-dh gf">GLUTEN-FREE<\/div><div class="c3-dh df">DAIRY-FREE<\/div><div class="c3-gl">Item<\/div><div class="c3-gl">What’s in it<\/div>/.test(html), 'the most-asked answer first: vegetarian, gluten-free, dairy-free, then the item, then what’s in it'); }
// Every allergen shows on the front, the back, and every menu page it belongs on.
{
  const missing = [], rows = c3.rowsOf(d), byId = new Map(rows.map((r) => [r.id, r]));
  const fh = pages.pageHTML(d, 'front'), bh = pages.pageHTML(d, 'back');
  c3.ALLERGENS.forEach((a) => { if (!fh.includes('>' + a.code + '</span><h4 class="c3-h3">' + a.name + '</h4>')) missing.push('front: ' + a.name); });
  const tile = (a) => { const i = bh.indexOf('<h3 class="c3-h3">' + c3.ALLERGENS.find((x) => x.id === a).name + '</h3>'); return bh.slice(i, bh.indexOf('<div class="c3-ab">', i + 1) > 0 ? bh.indexOf('<div class="c3-ab">', i + 1) : bh.indexOf('</div></div><div class="c3-col">', i) > 0 ? bh.length : bh.length); };
  const used = (x) => rows.some((r) => r.kind !== 'extra' && r.meals.length && r.with.concat(r.parts).some((w) => w.ref === x.id));
  rows.forEach((r) => {
    const onMenu = r.kind !== 'extra' ? r.meals.length > 0 : r.meals.length > 0 || used(r);
    if (!onMenu) return;
    r.entries.forEach((e) => {
      const t = tile(e.a), word = e.s === 'in' ? (r.meals.length ? e.list || r.name : null) : (e.from || r.short || c3.lower(r.name));
      if (word && !t.includes(word.replace(/&/g, '&amp;'))) missing.push('back: ' + r.name + ' / ' + e.a + ' (' + word + ')');
      if (r.kind !== 'extra') r.meals.forEach((m) => { const rh = rowHTML(pages.pageHTML(d, m), r.name); if (!rh.includes('>' + c3.ALLERGENS.find((x) => x.id === e.a).code + (c3.STATUS[e.s] && (e.s === 'in' || e.s === 'opt' || !r.entries.some((y) => y.a === e.a && (y.s === 'in' || y.s === 'opt'))) ? '' : ''))) missing.push(m + ': ' + r.name + ' / ' + e.a); });
      else ['B', 'L', 'D'].forEach((m) => { const p = c3.menuPage(d, m); if (p.strip.some((x) => x.id === r.id) && !pages.pageHTML(d, m).split('c3-strip')[1].includes(esc(r.name) + ' ')) missing.push(m + ' strip: ' + r.name); });
    });
  });
  function esc(s) { return s.replace(/&/g, '&amp;'); }
  check(missing.length === 0, 'every allergen of every row on a menu shows on the front, the back, and each menu page it belongs on' + (missing.length ? ': missing ' + missing.slice(0, 6).join('; ') : ''));
}
check(labels(d, 'egg').join(', ') === 'Burger (bun) LD, Egg plates BL, Herb dip L, Off the griddle B, Pancakes B', 'back page, in it and can’t be left out: listed A to Z with the meals it’s on, rows sharing a “list as” name on one line, the shared griddle (' + labels(d, 'egg').join(', ') + ')');
check(labels(d, 'egg').includes('Herb dip L'), 'a sauce with no meals of its own whose egg can’t be left out is listed, under the meals of the dish that uses it (which doesn’t list egg itself)');
check(back(d, 'dairy').off.join(', ') === 'butter, cheese, crema, queso' && !labels(d, 'dairy').some((l) => /Omelet|Burger|Tacos/.test(l)), 'can be made without → “Leave off”, with what to leave off (' + back(d, 'dairy').off.join(', ') + ')');
check(back(d, 'dairy').ask.join() === 'porridge' && back(d, 'peanuts').ask.join() === 'the topping (label)' && back(d, 'egg').ask.join(', ') === 'GF roll, slaw dressing (label)', 'not confirmed → “Ask”, by what it comes from or the row, with (label) for packaged');
{ const x = F(); row(x, 'm-wrap').allergens[0].from = ''; check(back(x, 'gluten').ask.includes('garden Wrap') || back(x, 'gluten').ask.includes('garden wrap'), 'can be made without but nothing says what to leave off → “Ask”, not dropped (the old card dropped it)'); }
check(labels(d, 'gluten').includes('Fried items LD') && labels(d, 'fish').includes('Fried items LD') && !labels(d, 'dairy').some((l) => /Fried/.test(l)), 'the shared fryer → “Fried items” under each allergen it carries, for the meals with fried rows, and not under others');
check(back(d, 'fish').listed.find((l) => l.label === 'Fish Tacos').sub === 'battered cod' && back(d, 'fish').ask.includes('is there a clean pan?') && back(d, 'gluten').offNote === '(other breads exist)', 'small print, extra questions and notes come through');
check(labels(d, 'soy').join() === 'Tempeh D' && !labels(d, 'soy').some((l) => /Stew/.test(l)), 'a choice served at a meal is listed on its own, and a parked dish isn’t');
check(back(d, 'peanuts').listed.length === 0 && back(d, 'peanuts').note === 'None on these menus.' && /None on these menus\./.test(pages.pageHTML(d, 'back')), 'an allergen with no rows says so');
check(c3.backPage(d).daily.join() === 'broths', 'rows that change daily are gathered');
{ const fl = c3.frontLines(d); check(fl.egg === 'egg plates, batter, bun, dip, griddled food' && fl.peanuts === 'none on these menus' && /On our menu<\/b> egg plates, batter, bun, dip, griddled food/.test(pages.pageHTML(d, 'front')), 'the front’s “on our menu”: what the rows say it comes from, most-used first, then shared equipment that carries it; the note when nothing names it (' + fl.egg + ')'); }
check(c3.exampleWords(d) === 'no bread' && /c3-dbox gf opt">no bread</.test(pages.pageHTML(d, 'front')), 'the legend’s “ask for it” example is the first of the card’s word list, so it stays put as dishes change');
{ const x = F(); delete x.guide.words; check(c3.exampleWords(x) === 'lettuce wrap', 'without a word list, it’s the gluten-free words the card uses most (' + c3.exampleWords(x) + ')'); }
{ const x = F(); delete x.guide.words; x.rows.forEach((r) => { ['veg', 'gf', 'df'].forEach((k) => { if (r[k] === 'opt') { r[k] = 'ask'; delete r[k + 'How']; } }); }); check(c3.exampleWords(x) === '' && /c3-dbox gf opt">the words</.test(pages.pageHTML(x, 'front')), 'with no words anywhere, the legend says “the words”, never a dish'); }
{ const x = F(); row(x, 'm-soup').allergens = [{ a: 'gluten', s: 'ask' }]; check(/GLU\?/.test(rowHTML(pages.pageHTML(x, 'L'), 'Daily Broth')), 'a row that changes daily still shows the allergens it lists'); }

console.log('\n5. Adding, removing and changing a dish');
{
  const base = F(), before = Object.fromEntries(PAGE_IDS.map((p) => [p, pages.pageHTML(base, p)]));
  const dish = { id: 'm-club', name: 'Garden Club', kind: 'dish', meals: ['L'], allergens: [{ a: 'dairy', s: 'label', from: 'club bread' }, { a: 'egg', s: 'opt', from: 'club spread' }, { a: 'gluten', s: 'opt', from: 'club bread' }], cross: ['toaster'], packaged: true, with: [{ ref: 'x-gf-roll' }], veg: '', gf: 'opt', gfHow: 'GF roll, no bread', df: 'ask' };
  const x = F(); x.rows.push(clone(dish));
  check(!c3.problems(x).some((p) => p.row === 'm-club' && p.level !== 'note'), 'the made-up dish passes the checks');
  const after = Object.fromEntries(PAGE_IDS.map((p) => [p, pages.pageHTML(x, p)]));
  const on = PAGE_IDS.filter((p) => /Garden Club/.test(after[p]));
  check(on.join() === 'L', 'it’s on the lunch page and no other menu page (' + on.join() + ')');
  check(cells(rowHTML(after.L, 'Garden Club')).join(' | ') === 'none | opt:GF roll, / no bread | ask', 'its lunch row: blank, outlined “GF roll, / no bread”, dashed dairy-free');
  check(back(x, 'gluten').off.includes('club bread') && back(x, 'egg').off.includes('club spread') && back(x, 'dairy').ask.includes('club bread (label)'), 'the back page tells staff to leave off its bread and spread, and to ask about its bread’s dairy');
  check(/club bread/.test(after.back) && after.back !== before.back && after.front !== before.front, 'the back page and the front page changed with it');
  check(after.B === before.B && after.D === before.D, '…and the breakfast and dinner pages didn’t');
  x.rows = x.rows.filter((r) => r.id !== 'm-club');
  check(PAGE_IDS.every((p) => pages.pageHTML(x, p) === before[p]), 'removing it puts every page back exactly as it was');
  // One changed mark changes every page that shows it, and only those.
  const y = F(); row(y, 'm-burger').df = 'ask';
  const changed = PAGE_IDS.filter((p) => pages.pageHTML(y, p) !== before[p]);
  check(changed.join() === 'L,D', 'changing the burger’s dairy-free box changes lunch and dinner, and nothing else (' + changed.join() + ')');
  check(cells(rowHTML(pages.pageHTML(y, 'L'), 'House Burger'))[2] === 'ask' && cells(rowHTML(pages.pageHTML(y, 'D'), 'House Burger'))[2] === 'ask', '…to the same box on both');
  const z = F(); row(z, 'm-pasta').allergens.push({ a: 'sesame', s: 'in', from: 'seed oil' });
  const ch2 = PAGE_IDS.filter((p) => pages.pageHTML(z, p) !== before[p]);
  check(ch2.join() === 'front,back,D', 'adding sesame to the pasta changes the front’s menu line, the back and dinner (' + ch2.join() + ')');
  const w = F(); row(w, 'm-omelet').gfHow = 'GF roll';
  check(PAGE_IDS.filter((p) => pages.pageHTML(w, p) !== before[p]).join() === 'B,L', 'changing a box’s words changes each page the dish is on (breakfast and lunch)');
}

console.log('\n6. Kitchen checked clears on any change');
d = F();
check(!c3.isChecked(d) && PAGE_IDS.every((p) => /Draft · kitchen to check/.test(pages.pageHTML(d, p))) && /Kitchen checked <i class="c3-rule/.test(pages.pageHTML(d, 'front')), 'never checked → all five pages say Draft, with a line to sign');
c3.setStamp(d, 'Pat', '2026-01-12', 'AA');
check(c3.isChecked(d) && PAGE_IDS.every((p) => !/Draft/.test(pages.pageHTML(d, p)) && /Kitchen checked: Pat · 1\/12\/26/.test(pages.pageHTML(d, p))), 'checked → no Draft tag on any of the five; each says who and when');
const changes = {
  'an allergen’s status': (x) => { x.rows[0].allergens[0].s = 'opt'; },
  'an allergen added': (x) => { x.rows[4].allergens = [{ a: 'nuts', s: 'ask' }]; },
  'an allergen removed': (x) => { x.rows[0].allergens.pop(); },
  'what it comes from': (x) => { x.rows[0].allergens[0].from = 'milk'; },
  'a name': (x) => { x.rows[2].name = 'Three Eggs'; },
  'the meals it’s on': (x) => { x.rows[2].meals = ['B', 'L']; },
  'the fryer mark': (x) => { x.rows[9].cross = ['fryer']; },
  'packaged': (x) => { x.rows[0].packaged = true; },
  'goes out with': (x) => { x.rows[0].with.pop(); },
  'a diet box': (x) => { row(x, 'm-fruit').gf = 'ask'; },
  'a diet box’s words': (x) => { row(x, 'm-omelet').gfHow = 'GF roll'; },
  'a diet box blanked': (x) => { row(x, 'm-eggs').veg = ''; },
  'a diet box taken out of the file': (x) => { delete row(x, 'm-eggs').df; },
  'a row added': (x) => { x.rows.push({ id: 'm-z', name: 'Toast', kind: 'dish', meals: ['B'] }); },
  'a row deleted': (x) => { x.rows.splice(3, 1); },
  'rows reordered': (x) => { x.rows.reverse(); },
  'what the shared fryer carries': (x) => { x.kitchen[0].carries = ['gluten']; },
  'the words that keep a dish off the fryer': (x) => { x.kitchen[0].offWords = ['no sides']; },
  'a note': (x) => { x.notes.fish.ask = []; },
  'the card’s word list': (x) => { x.guide.words.push('no sauce'); },
  'a word on the front': (x) => { x.guide.rule.steps[0].t = 'Guess.'; },
  'the vegetarian note': (x) => { x.guide.vegNote = 'Other.'; },
  'the title': (x) => { x.card.title = 'Other'; }
};
for (const [what, fn] of Object.entries(changes)) { const x = clone(d); fn(x); check(!c3.isChecked(x) && /Draft · kitchen to check/.test(pages.pageHTML(x, 'L')), 'change ' + what + ' → draft again'); }
{ const x = clone(d); x.rows[0].updated = '2026-02-01'; x.rows[0].by = 'ZZ'; x.updated = '2026-02-01'; check(c3.isChecked(x), 'the date and initials of an edit alone don’t clear it'); }
{ const x = clone(d); x.stamp.name = 'Sam'; check(c3.isChecked(x), 'the stamp’s own fields aren’t part of what it covers'); x.stamp.hash = 'ffffffffffffffff'; check(!c3.isChecked(x), 'a stamp typed into the file by hand, without the card’s fingerprint, doesn’t count'); delete x.stamp.hash; check(!c3.isChecked(x), '…nor one with no fingerprint'); }
{ const x = clone(d); const fp = c3.fingerprint(x); row(x, 'm-burger').gfHow = 'GF roll, no wedges '; check(c3.fingerprint(x) !== fp, 'the fingerprint covers a box’s words, to the letter'); }
// Through the app: stamp, then change a diet box on the phone.
A.S.menu.local = F();
fields['cs-name'] = 'Pat'; fields['cs-date'] = '2026-01-12';
A.act('c3-stamp-save'); check(!c3.isChecked(A.doc()), 'marking it checked takes a second tap');
A.sure('c3-stamp-save'); check(c3.isChecked(A.doc()) && A.doc().stamp.name === 'Pat', 'second tap → Kitchen checked');
check(/Kitchen checked<\/b>/.test(A.card.cardView()) && !/Draft: kitchen to check/.test(A.card.cardView()), 'the card screen says so');

console.log('\n7. The row editor (setup mode)');
const clearFields = () => { for (const k of Object.keys(fields)) delete fields[k]; };
const fill = (r) => {
  clearFields();
  Object.assign(fields, { 'c3-name': r.name || '', 'c3-kind': r.kind || 'dish', 'c3-short': r.short || '', 'c3-desc': r.desc || '', 'c3-check': r.check || '', 'c3-tail': r.tail || '', 'c3-packaged': r.packaged === true, 'c3-daily': r.daily === true });
  (r.meals || []).forEach((m) => { fields['c3-m-' + m] = true; });
  (r.allergens || []).forEach((e, i) => { fields['c3-e' + i + '-a'] = e.a; fields['c3-e' + i + '-s'] = e.s; ['from', 'list', 'sub'].forEach((k) => { fields['c3-e' + i + '-' + k] = e[k] || ''; }); });
  ['veg', 'gf', 'df'].forEach((k) => { if (r[k] === 'opt') fields['c3-' + k + 'How'] = r[k + 'How'] || ''; });
  boxes = (r.cross || []).map((id) => ({ checked: true, dataset: { x: id } }));
};
const body = () => els['sheet-b'].innerHTML || els['sheet-root'].innerHTML;
const open = (P, id) => { mk('sheet-b').innerHTML = ''; P.act('c3-row', { id }); fill(row(P.doc(), id)); };
{
  const E = await phone('CardE', withCard(F()));
  E.S.menu.local.stamp = null; c3.setStamp(E.doc(), 'Pat', '2026-01-12', 'AA');
  open(E, 'm-wrap');
  let h = body();
  check(/data-act="c3-diet" data-k="gf" data-id="opt" aria-pressed="true"/.test(h) && /data-act="c3-diet" data-k="veg" data-id="yes" aria-pressed="true"/.test(h) && /data-act="c3-diet" data-k="df" data-id="ask" aria-pressed="true"/.test(h), 'each diet box is a four-way pick (Blank, Yes, Ask for it, Ask), showing what the row says');
  check(['', 'yes', 'opt', 'ask'].every((s) => h.includes('data-k="veg" data-id="' + s + '"')) && /Blank<\/button>.*Yes<\/button>.*Ask for it<\/button>.*Ask<\/button>/.test(h.split('c3-diet veg')[1]), '…in that order');
  check(/id="c3-gfHow" value="lettuce wrap"/.test(h) && !/id="c3-vegHow"/.test(h), '“ask for it” opens a words field; the others don’t');
  check(/data-act="c3-word" data-k="gf" data-w="lettuce wrap" aria-pressed="true"/.test(h) && /data-act="c3-word" data-k="gf" data-w="no bread" aria-pressed="false"/.test(h) && /data-w="GF roll"/.test(h), '…with taps from the card’s word list and what the box says on other rows, the ones in use pressed');
  // Tap Ask for it on vegetarian, then a word.
  E.act('c3-diet', { k: 'veg', id: 'opt' }); h = body();
  check(/data-k="veg" data-id="opt" aria-pressed="true"/.test(h) && /id="c3-vegHow"/.test(h) && /Fix:<\/b> Vegetarian: “Ask for it” needs the words to say\./.test(h), 'tapping “Ask for it” opens its words, and the row says at once that it needs them');
  fields['c3-vegHow'] = '';
  E.act('c3-word', { k: 'veg', w: 'falafel' }); h = body();
  check(/id="c3-vegHow" value="falafel"/.test(h) && /data-k="veg" data-w="falafel" aria-pressed="true"/.test(h) && !/Vegetarian: “Ask for it” needs/.test(h), 'a tap on a word puts it in the box, and the error goes');
  fields['c3-vegHow'] = 'falafel';
  E.act('c3-word', { k: 'veg', w: 'no bread' }); h = body();
  check(/id="c3-vegHow" value="falafel, no bread"/.test(h), 'a second tap adds a second condition');
  fields['c3-vegHow'] = 'falafel, no bread';
  E.act('c3-word', { k: 'veg', w: 'falafel' }); h = body();
  check(/id="c3-vegHow" value="no bread"/.test(h), 'tapping one in use takes it out');
  fields['c3-vegHow'] = 'no bread';
  E.act('c3-diet', { k: 'veg', id: 'yes' });
  check(!('vegHow' in (E.card && {})) && !/id="c3-vegHow"/.test(body()), 'picking another state drops the words: words go only with “ask for it”');
  // A box that breaks a rule can't be saved.
  fill(row(E.doc(), 'm-wrap')); fields['c3-e0-s'] = 'in'; // the wrap's gluten can't be left out now
  E.act('c3-row-save');
  check(row(E.doc(), 'm-wrap').allergens[0].s === 'opt' && E.ui.isSheetOpen() && /gluten can’t be left out of it/.test(mk('toast').textContent), 'a Save that would leave a false promise (gluten-free while its gluten can’t be left out) is refused, and says why');
  check(/Fix:<\/b> Gluten-free is promised, but gluten can’t be left out of it/.test(els['c3-chk-gf'].innerHTML), '…at the box it’s about');
  check(c3.isChecked(E.doc()), '…and nothing changed, so the card is still checked');
  E.act('c3-diet', { k: 'gf', id: 'ask' });
  fields['c3-e0-s'] = 'in';
  E.act('c3-row-save');
  check(row(E.doc(), 'm-wrap').allergens[0].s === 'in' && row(E.doc(), 'm-wrap').gf === 'ask' && !('gfHow' in row(E.doc(), 'm-wrap')) && row(E.doc(), 'm-wrap').veg === 'yes', 'set to Ask instead, it saves: the gluten line, the box, its words gone');
  check(!c3.isChecked(E.doc()) && /Changed since Pat checked it/.test(E.card.cardView()), '…and the card is a draft again');
  // A half-finished dish saves: name, a meal, an allergen still on Ask, boxes blank.
  mk('sheet-b').innerHTML = ''; E.act('c3-row-new'); h = body();
  check(/data-act="c3-ent-add" data-id="dairy"/.test(h) && /data-act="c3-ent-add" data-id="nuts"/.test(h) && !/c3-row-del/.test(h), 'a new dish: a button per allergen to add it with one tap, and no Delete yet');
  clearFields(); Object.assign(fields, { 'c3-name': 'Quick Plate', 'c3-kind': 'dish', 'c3-m-D': true });
  E.act('c3-ent-add', { id: 'sesame' }); h = body();
  check(/<select id="c3-e0-a">(?:(?!<\/select>).)*<option value="sesame" selected>/.test(h) && /<select id="c3-e0-s">(?:(?!<\/select>).)*<option value="ask" selected>/.test(h), '…which adds the line with the allergen picked and “not confirmed” to start');
  Object.assign(fields, { 'c3-e0-a': 'sesame', 'c3-e0-s': 'ask', 'c3-e0-from': 'seeds' });
  E.act('c3-row-save');
  const q = E.doc().rows.find((r) => r.name === 'Quick Plate');
  check(q && q.meals.join() === 'D' && q.allergens.length === 1 && q.allergens[0].a === 'sesame' && q.allergens[0].s === 'ask' && !q.veg && !q.gf && !q.df, 'a half-finished dish saves: nothing on it is a promise');
  check(/Quick Plate/.test(pages.pageHTML(E.doc(), 'D')) && !/Quick Plate/.test(pages.pageHTML(E.doc(), 'L')) && back(E.doc(), 'sesame').ask.includes('seeds'), '…and it’s on the dinner page and the back page’s Ask line, and nowhere else');
  // Saving keeps fields the app doesn't know.
  row(E.doc(), 'm-eggs').extra = { keep: 'me' }; row(E.doc(), 'm-eggs').allergens[0].note = 'kept too';
  open(E, 'm-eggs'); fields['c3-desc'] = 'any style'; E.act('c3-row-save');
  check(row(E.doc(), 'm-eggs').desc === 'any style' && row(E.doc(), 'm-eggs').extra.keep === 'me' && row(E.doc(), 'm-eggs').allergens[0].note === 'kept too', 'saving a row keeps fields the app doesn’t know, on the row and on its allergen lines');
  E.doc().kitchen[0].future = 1; E.act('c3-kit', { id: 'fryer' }); clearFields();
  Object.assign(fields, { 'ck-title': 'Fryer (shared)', 'ck-text': 'x', 'ck-chip': 'FRYER', 'ck-foot': 'fish, gluten', 'ck-list': 'Fried items', 'ck-off': 'no wedges, no sides' });
  boxes = ['fish', 'gluten'].map((a) => ({ checked: true, dataset: { c: a } }));
  E.act('c3-kit-save', { id: 'fryer' });
  check(E.doc().kitchen[0].future === 1 && E.doc().kitchen[0].offWords.join('|') === 'no wedges|no sides', '…and so does saving shared equipment; its words that keep a dish off it are a list');
  // An old mark: no state pressed, a note, and no Save until someone picks.
  E.S.menu.local = fixture('card3-v1.json'); open(E, 'm-burger'); h = body();
  check(/The file says “D” \(dinner menu only, from the first layout\)/.test(h) && !/data-k="veg" data-id="[^"]*" aria-pressed="true"/.test(h), 'an old dinner-only mark: the editor says what the file says, with nothing picked');
  E.act('c3-row-save');
  check(row(E.doc(), 'm-burger').veg === 'D' && /lunch|dinner/.test(mk('toast').textContent), 'it won’t save until someone picks: a person decides');
  E.act('c3-diet', { k: 'veg', id: 'ask' }); fill(row(E.doc(), 'm-burger'));
  E.act('c3-diet', { k: 'gf', id: 'ask' });
  E.act('c3-row-save');
  check(row(E.doc(), 'm-burger').veg === 'ask' && row(E.doc(), 'm-burger').gf === 'ask', 'picked, it saves what was picked');
  // Done and closing by hand: the same Save, the same refusal.
  E.S.menu.local = F(); open(E, 'm-eggs'); E.act('c3-diet', { k: 'df', id: 'yes' }); fields['c3-e0-a'] = 'egg';
  E.doc().rows.find((r) => r.id === 'm-eggs').allergens.push({ a: 'dairy', s: 'in', from: 'butter' }); // a sync brings this in while the sheet is open
  const kept = E.ui.keepSheet();
  check(kept === 'kept' && row(E.doc(), 'm-eggs').allergens.some((e) => e.a === 'dairy') && row(E.doc(), 'm-eggs').df === 'yes' && c3.problems(E.doc()).some((p) => p.row === 'm-eggs' && p.key === 'df' && p.level === 'error') && box(E.doc(), 'B', 'm-eggs', 'df') === 'ask',
    'Done saves through the merge: the dairy another phone added stays, and the dairy-free Yes it now contradicts prints as Ask, flagged');
  open(E, 'm-fruit'); E.act('c3-diet', { k: 'gf', id: 'opt' });
  check(E.ui.keepSheet() === false && E.ui.isSheetOpen() && row(E.doc(), 'm-fruit').gf === 'yes', 'Done on a box that breaks a rule (ask for it, no words) keeps the sheet open, unsaved');
  E.ui.closeSheet();
  // The row as staff see it in daily mode.
  E.mode.setSetup(false); E.act('c3-row', { id: 'm-burger' });
  h = els['sheet-root'].innerHTML;
  check(/Vegetarian:<\/b> Ask for it this way, “bean patty”/.test(h) && /Gluten-free:<\/b> Ask for it this way, “GF roll, no wedges”/.test(h) && /Dairy-free:<\/b> Blank: don’t promise it/.test(h) && !/data-act="c3-diet"/.test(h), 'in daily mode a row opens to read: its three boxes in words, no pick');
  check(['c3-diet', 'c3-word', 'c3-ent-add', 'c3-row-save'].every((a) => E.mode.SETUP_ONLY.includes(a)), 'the diet box picks and word taps are setup mode’s (SETUP_ONLY in mode.js)');
  const was = JSON.stringify(E.doc()); E.act('c3-diet', { k: 'gf', id: 'yes' }); E.act('c3-word', { k: 'gf', w: 'x' }); E.act('c3-row-save');
  check(JSON.stringify(E.doc()) === was, '…so in daily mode they do nothing, however they’re reached');
  E.mode.setSetup(true); E.ui.closeSheet();
}

console.log('\n8. Merging: an allergen never drops, a box two phones disagree on goes blank');
{
  const M = A.c3.MERGE;
  const base = F(), mine = clone(base), theirs = clone(base);
  row(mine, 'm-pasta').allergens.push({ a: 'egg', s: 'in', from: 'fresh pasta' });
  row(theirs, 'm-pasta').allergens.push({ a: 'sesame', s: 'ask', from: 'the oil' });
  row(mine, 'm-eggs').cross = ['fryer']; row(theirs, 'm-eggs').cross = ['griddle'];
  const egg0 = row(base, 'm-eggs').allergens.length;
  row(mine, 'm-eggs').allergens = []; row(theirs, 'm-eggs').allergens.push({ a: 'dairy', s: 'opt', from: 'butter' });
  row(mine, 'm-fruit').gf = 'ask'; row(theirs, 'm-fruit').gf = 'opt'; row(theirs, 'm-fruit').gfHow = 'no bread';      // the box, two ways
  row(mine, 'm-omelet').gf = 'ask'; delete row(mine, 'm-omelet').gfHow; row(theirs, 'm-omelet').gfHow = 'GF roll';     // the box on one phone, its words on the other
  row(mine, 'm-wrap').gfHow = 'no wrap'; row(theirs, 'm-wrap').gfHow = 'GF roll';                                      // the words, two ways
  row(mine, 'm-tacos').dfHow = 'no queso'; row(theirs, 'm-tacos').dfHow = 'no queso';                                   // the same change on both
  row(theirs, 'm-burger').vegHow = 'falafel';                                                                            // one side only
  for (const [who, a, b] of [['this phone first', mine, theirs], ['the other phone first', theirs, mine]]) {
    const m = A.merge.mergeDoc(base, a, b, M);
    const al = row(m.doc, 'm-pasta').allergens.map((e) => e.a);
    check(al.includes('egg') && al.includes('sesame') && al.length === row(base, 'm-pasta').allergens.length + 2, 'both phones add an allergen to one row: both are kept (' + who + ')');
    check(row(m.doc, 'm-eggs').cross.slice().sort().join() === 'fryer,griddle' && row(m.doc, 'm-eggs').allergens.length === egg0 + 1, '…both equipment marks, and nothing dropped when one took allergens off while the other added');
    check(!row(m.doc, 'm-fruit').gf && !row(m.doc, 'm-fruit').gfHow, 'a box changed two ways (Ask, and Ask for it) goes blank');
    check(!row(m.doc, 'm-omelet').gf && !row(m.doc, 'm-omelet').gfHow, 'a box changed on one phone and its words on the other go blank together: one promise');
    check(!row(m.doc, 'm-wrap').gf && !row(m.doc, 'm-wrap').gfHow, 'words changed two ways: the box goes blank');
    check(row(m.doc, 'm-tacos').df === 'opt' && row(m.doc, 'm-tacos').dfHow === 'no queso' && row(m.doc, 'm-burger').vegHow === 'falafel' && row(m.doc, 'm-burger').veg === 'opt', 'the same change on both, or a change on one side only, is kept');
    const nb = m.conflicts.filter((c) => c.kept === 'neither').map((c) => c.path).sort();
    check(nb.join() === '.rows[m-fruit].gf,.rows[m-omelet].gf,.rows[m-wrap].gf', '…and each blank box is flagged once, on its row (' + nb.join(', ') + ')');
    check(m.conflicts.filter((c) => c.kept === 'both').length === 3 && ['B', 'L', 'D'].every((p) => !c3.problems(m.doc).some((x) => x.level === 'error' && ['m-fruit', 'm-omelet', 'm-wrap'].includes(x.row))), '…the allergen clashes recorded too, and nothing left half a promise');
    check(/EGG/.test(rowHTML(pages.pageHTML(m.doc, 'D'), 'Walnut Pasta')) && /SES\?/.test(rowHTML(pages.pageHTML(m.doc, 'D'), 'Walnut Pasta')), '…and both chips print on the menu page');
  }
  const plain = A.merge.mergeDoc(base, mine, theirs);
  check(!row(plain.doc, 'm-pasta').allergens.some((e) => e.a === 'sesame') && row(plain.doc, 'm-wrap').gf === 'opt' && row(plain.doc, 'm-wrap').gfHow === 'no wrap', '(without the rules, the ordinary merge would drop an allergen, and keep one phone’s words as the promise: this is what they’re for)');
  // Checked on one phone, a row changed on another: merged, the card is a draft.
  const b2 = F(), m2 = clone(b2), t2 = clone(b2);
  c3.setStamp(m2, 'Pat', '2026-01-12', 'AA'); row(t2, 'm-burger').gfHow = 'GF roll, no bread';
  const r2 = A.merge.mergeDoc(b2, m2, t2, M).doc;
  check(!!r2.stamp && !c3.isChecked(r2) && /Draft/.test(pages.pageHTML(r2, 'L')), 'checked on one phone, a box’s words changed on another: merged, the card is a draft');
  // The row sheet open on this phone while a sync brings in a change to the same box's words.
  const R = await phone('CardR', withCard(F()));
  open(R, 'm-omelet');
  R.act('c3-diet', { k: 'gf', id: 'ask' });                    // this phone: not confirmed after all
  row(R.doc(), 'm-omelet').gfHow = 'GF roll';                 // arrives by sync while the sheet is open
  R.act('c3-row-save');
  check(!row(R.doc(), 'm-omelet').gf && !row(R.doc(), 'm-omelet').gfHow, 'saving a box over a newer copy whose words changed: the box goes blank');
  check(/Garden Omelet:<\/b> its gluten-free box changed on two phones at once, to different things\. It was left blank/.test(R.card.cardView()), '…and the card says to check that row');
  fields['cs-name'] = 'Pat'; fields['cs-date'] = '2026-01-12'; R.sure('c3-stamp-save');
  check(!c3.isChecked(R.doc()), '…and won’t be marked kitchen checked until someone has');
  // And allergens, still: a row saved over a copy that gained one.
  open(R, 'm-pasta'); fields['c3-desc'] = 'with parsley';
  row(R.doc(), 'm-pasta').allergens.push({ a: 'sesame', s: 'in', from: 'the oil' });
  R.act('c3-row-save');
  check(row(R.doc(), 'm-pasta').desc === 'with parsley' && row(R.doc(), 'm-pasta').allergens.some((e) => e.a === 'sesame'), 'saving a row that changed underneath keeps the allergen the other phone added');
  R.act('c3-kit', { id: 'fryer' }); clearFields();
  Object.assign(fields, { 'ck-title': 'Fryer (shared)', 'ck-text': 'x', 'ck-chip': 'FRYER', 'ck-foot': 'fish, gluten', 'ck-list': 'Fried items', 'ck-off': 'no wedges, no skins' });
  boxes = ['fish', 'gluten', 'shellfish'].map((a) => ({ checked: true, dataset: { c: a } }));        // this phone adds shellfish…
  R.doc().kitchen[0].carries.push('egg'); R.doc().kitchen[0].offWords.push('no sides');                // …while egg arrives by sync
  R.act('c3-kit-save', { id: 'fryer' });
  check(['egg', 'shellfish', 'fish', 'gluten'].every((a) => R.doc().kitchen[0].carries.includes(a)), 'shared equipment saved over a newer copy keeps what both phones said it carries: ' + R.doc().kitchen[0].carries.join(', '));
  check(R.doc().kitchen[0].offWords.join('|') === 'no wedges|no skins' && R.S.conflicts.some((c) => c.key === 'menu' && /offWords/.test(c.path) && c.kept === 'phone'), '…while its words that keep a dish off it, changed on both, are this phone’s, with a note: a list that can’t drop an allergen isn’t joined, so a word one phone took out can’t quietly come back');
  R.act('c3-note', { id: 'fish' }); clearFields();
  Object.assign(fields, { 'cn-back': '', 'cn-ask': 'is there a clean pan?\nwhich oil?', 'cn-off': '', 'cn-menu': '' });
  R.doc().notes.fish.ask.push('is the stock fish-based?');
  R.act('c3-note-save', { id: 'fish' });
  check(['is there a clean pan?', 'which oil?', 'is the stock fish-based?'].every((x) => R.doc().notes.fish.ask.includes(x)), 'a note saved over a newer copy keeps both phones’ questions');
}

console.log('\n9. Import: the redesign file as it is, Kitchen checked clear');
{
  const I = await phone('CardI', withCard(fixture('card3-v1.json')));
  c3.setStamp(I.doc(), 'Pat', '2026-01-12', 'AA');
  const file = Object.assign({ type: 'the-sheet-card3', future: { kept: true } }, F());
  file.stamp = { name: 'Someone', date: '2026-01-02', hash: c3.fingerprint(file) };
  file.checkedBefore = { name: 'Someone', date: '2026-01-01' };
  const r = c3.readCard(file);
  check(r.ok && r.schema === 2 && r.counts.rows === 25 && !r.doc.stamp && !r.doc.type && !r.doc.checkedBefore && r.doc.future.kept === true, 'a schema 2 file reads as it is, every field kept, without a stamp: it never comes in kitchen checked');
  answer = false; await I.more.importText(JSON.stringify(file));
  check(I.doc().schema !== 2 && /Load this allergen card\? 25 rows\. It replaces the allergen card on this phone\. Kitchen checked starts clear/.test(asked), 'Import a file asks first, saying how many rows, that it replaces the card, and that Kitchen checked starts clear; no changes nothing');
  answer = true; await I.more.importText(JSON.stringify(file));
  check(I.doc().schema === 2 && I.doc().rows.length === 25 && !c3.isChecked(I.doc()) && !I.doc().stamp && I.doc().future.kept === true, 'yes: the card is replaced, schema 2, a draft, with fields the app doesn’t know kept');
  check(JSON.stringify(Object.assign({}, I.doc())) === JSON.stringify(r.doc), '…exactly as the file had it, but for its type and stamp');
  const v1 = fixture('card3-v1.json');
  await I.more.importText(JSON.stringify(Object.assign({ type: 'the-sheet-card3' }, v1)));
  check(I.doc().schema === 1 && row(I.doc(), 'm-burger').veg === 'D' && /first layout/.test(asked) && /diet boxes break a rule/.test(asked), 'a schema 1 file still imports: the confirm says its old marks read as Ask until someone picks');
  await I.more.importText(JSON.stringify(Object.assign({}, F(), { schema: 3 })));
  check(I.doc().schema === 1 && /newer version of the app/.test(mk('toast').textContent), 'a file from a newer schema is refused, and nothing changes');
  const V = await phone('CardIV', withCard(F(), { settings: Object.assign(fullPhone().settings, { perm: { train: { push: false } } }) }));
  const was = JSON.stringify(V.doc());
  await V.more.importText(JSON.stringify(file));
  check(JSON.stringify(V.doc()) === was && /only view the training repo/.test(mk('toast').textContent), 'a view-only key can’t replace the card');
}

console.log('\n10. Text from the shared file is shown as text');
const bad = F();
const X = '<img src=x onerror=alert(1)>', Y = '"><script>alert(2)</script>';
(function soak(o) { for (const k of Object.keys(o)) { if (typeof o[k] === 'string' && !['id', 'a', 's', 'kind', 'ref', 'veg', 'gf', 'df'].includes(k) && !/^\d{4}-/.test(o[k])) o[k] = X + o[k] + Y; else if (o[k] && typeof o[k] === 'object') soak(o[k]); } })(bad);
bad.kitchen.forEach((k, i) => { k.id = ['fryer', 'griddle', 'toaster'][i]; }); bad.rows.forEach((r) => { if (r.cross) r.cross = ['fryer']; if (r.meals) r.meals = r.meals.filter((m) => 'BLD'.includes(m)); });
bad.kitchen[0].carries = ['fish', X, 'gluten']; bad.kitchen[0].chip = X;
bad.rows.push(null, 'junk', { id: 7 }, { id: X, name: X, kind: X, meals: [X, 'B', 'L'], allergens: [null, { a: X, s: 'in' }, { a: 'egg', s: X }, { a: 'egg', s: 'in', from: X, list: X, sub: X }], cross: [X], with: [X, { ref: X, t: Y }, null], parts: 'junk', veg: X, gf: 'opt', gfHow: X + ', ' + Y, df: 'L' });
bad.stamp = { name: X, date: '2026-01-12', hash: c3.fingerprint(bad) };
const Xp = await phone('CardX', withCard(bad));
Xp.pages.setFit({ front: 30, L: 12 });
let html = PAGE_IDS.map((p) => Xp.pages.pageHTML(Xp.doc(), p)).join('') + Xp.card.cardView() + Xp.card.previewView() + Xp.pages.printNote();
for (const r of Xp.doc().rows.filter((x) => x && typeof x === 'object' && typeof x.id === 'string')) { Xp.act('c3-row', { id: r.id }); html += els['sheet-root'].innerHTML; }
Xp.act('c3-row', { id: X }); Xp.act('c3-diet', { k: 'veg', id: 'opt' }); html += els['sheet-b'].innerHTML;
Xp.act('c3-kit', { id: 'fryer' }); html += els['sheet-root'].innerHTML;
Xp.act('c3-note', { id: 'fish' }); html += els['sheet-root'].innerHTML;
Xp.act('c3-stamp'); html += els['sheet-root'].innerHTML;
Xp.mode.setSetup(false); Xp.act('c3-row', { id: X }); html += els['sheet-root'].innerHTML;
check(html.length > 100000 && !/<img|<script/i.test(html), 'no markup from the file gets into the pages, the screens or the editors (' + Math.round(html.length / 1000) + ' KB checked)');
check(/&lt;img src=x onerror=alert\(1\)&gt;/.test(html) && /&quot;&gt;&lt;script&gt;/.test(html), 'names, notes, words and chips show as plain text');
check(!/undefined|NaN|\[object/.test(text(html)), 'junk rows and junk fields are skipped, not drawn');
check(c3.rowsOf(bad).length === F().rows.length + 1 && c3.issues(bad).some((i) => /can’t read/.test(i.text)), 'a row with unreadable allergen lines is flagged');

console.log('\n11. View-only access, and no card yet');
const V = await phone('CardV', withCard(F(), { settings: Object.assign(fullPhone().settings, { perm: { train: { push: false } } }) }));
const before = JSON.stringify(V.doc());
for (const a of ['c3-row-new', 'c3-kit-new', 'c3-stamp', 'c3-start']) V.act(a);
V.act('c3-note', { id: 'fish' }); V.sure('c3-stamp-save'); V.sure('c3-stamp-clear'); V.sure('c3-row-del'); V.act('c3-row-save'); V.sure('c3-kit-del', { id: 'fryer' }); V.act('c3-note-save', { id: 'fish' }); V.act('c3-diet', { k: 'gf', id: 'yes' }); V.act('c3-word', { k: 'gf', w: 'x' });
check(JSON.stringify(V.doc()) === before, 'with view-only access nothing changes');
const vh = V.card.cardView();
check(/View only/.test(vh) && !/c3-row-new|c3-stamp"|c3-kit-new/.test(vh) && /data-kind="card3"/.test(vh) && /Look at the pages/.test(vh), 'the screen says view only, offers no editing, and still previews and prints');
const N = await phone('CardN', Object.assign(fullPhone({ clash: false }), { menu: { base: null, local: null, sha: null } }));
check(/No allergen card yet/.test(N.card.cardView()) && N.pages.printTarget() === null && !N.pages.hasCard(), 'no card: says how to bring one in, and there’s nothing to print');
N.act('c3-start'); check(Array.isArray(N.doc().rows) && N.doc().rows.length === 0 && N.doc().schema === 2, 'an empty card can be started, in schema 2');
{ const m = await import(path.join(makePhone('CardM'), 'js/card3.js')); check(m.isCard(Object.assign({ type: 'the-sheet-card3' }, F())) && m.isCard(F()) && m.isCard(fixture('card3-v1.json')) && !m.isCard(fixture('floorplans.json')) && !m.isCard(fixture('inventory.json')) && !m.isCard(fixture('book.json')), 'import knows a card file from the other kinds of file'); }

console.log('\n12. The card screen and printing');
{
  const P = await phone('CardP', withCard(fixture('card3-v1.json')));
  let v = P.card.cardView();
  check(/First layout\./.test(v) && /Fix:<\/b> Vegetarian says dinner menu only/.test(v) && /Fix:<\/b> Dairy-free says lunch menu only/.test(v), 'a schema 1 card says it’s the first layout, and lists each old mark to decide');
  check(/data-act="c3-filter" data-id="check"/.test(v), 'a filter shows the rows with something to check');
  check(/This is the first layout’s card/.test(P.pages.printNote()), 'its print sheet says so too');
  P.S.menu.local = F(); v = P.card.cardView();
  check(!/First layout/.test(v) && /Veg yes · GF: no bread · DF ask/.test(v), 'each row in the list says its boxes in words');
  check(/7 diet boxes print as Ask/.test(v), 'the card says how many boxes still print as Ask');
  P.pages.setFit({ D: 25 });
  check(/One page is too long to print/.test(P.card.cardView()) && /Dinner runs about 2 lines past the bottom/.test(P.card.cardView()) && /Won’t fit:<\/b> Dinner/.test(P.pages.printNote()), 'a page too long is named on the card screen and on the print sheet');
  check(/Page 5: Dinner/.test(P.card.previewView()) && (P.card.previewView().match(/class="c3-frame/g) || []).length === 5, 'the preview shows all five pages');
  check(P.pages.printHTML().match(/<section class="c3-page"/g).length === 5 && P.pages.printTarget().label === 'Allergen card (draft)', 'printing gives five pages, labelled as a draft until checked');
}

T.done();
