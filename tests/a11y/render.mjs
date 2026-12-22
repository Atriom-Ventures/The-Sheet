// Draws every screen and the main sheets with a fake page, using the made-up sample data, and
// writes each one out as HTML for markup.py to check. Prints the folder it wrote to.
import fs from 'node:fs';
import path from 'node:path';
import { makePhone, outDir } from '../lib/phone.mjs';
import { fullPhone } from '../lib/fixtures.mjs';

const base = outDir();
const out = path.join(base, 'a11y-html');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const dir = makePhone('R', base);
const els = {};
const mk = (id) => (els[id] = els[id] || { id, innerHTML: '', textContent: '', value: '', dataset: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, setAttribute() {}, removeAttribute() {}, focus() {}, querySelector: () => null, querySelectorAll: () => [], closest: () => null, addEventListener() {} });
const handlers = {};
globalThis.window = globalThis;
globalThis.document = {
  querySelector: (s) => (s.startsWith('#') ? mk(s.slice(1)) : null), querySelectorAll: () => [], getElementById: (id) => mk(id),
  createElement: () => mk('x' + Math.random()), body: mk('body'), documentElement: mk('html'), activeElement: null, contains: () => false,
  visibilityState: 'visible', addEventListener: (t, f) => { (handlers['doc:' + t] = handlers['doc:' + t] || []).push(f); }
};
globalThis.addEventListener = (t, f) => { (handlers['win:' + t] = handlers['win:' + t] || []).push(f); };
globalThis.removeEventListener = () => {};
globalThis.scrollTo = () => {}; globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
let hash = '';
globalThis.location = { get hash() { return hash; }, set hash(h) { hash = h.startsWith('#') ? h : '#' + h; (handlers['win:hashchange'] || []).forEach((f) => f()); }, replace(h) { hash = h; }, reload() {} };
globalThis.history = { replaceState: (a, b, h) => { hash = h; }, pushState() {}, back() {} };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', platform: 'Linux', maxTouchPoints: 0, onLine: false, storage: null } });
globalThis.fetch = async () => { throw new TypeError('offline'); };
globalThis.__mem_R = fullPhone();

await import(path.join(dir, 'js/main.js'));
await new Promise((r) => setTimeout(r, 200));
const { app } = await import(path.join(dir, 'js/app.js'));
const { S, B } = await import(path.join(dir, 'js/state.js'));
const { setSetup } = await import(path.join(dir, 'js/mode.js'));
const shell = () => mk('top-in').innerHTML + '\n' + mk('nav-in').innerHTML;
const save = (name, html) => fs.writeFileSync(path.join(out, name + '.html'), '<!doctype html><html lang="en"><body>' + html + '</body></html>');
save('_shell', shell());
const routes = ['#now', '#book', '#book/cards', '#book/sheet', '#book/day', '#count', '#count/stock', '#count/totals', '#count/order', '#count/history', '#count/items', '#lead', '#lead/floor', '#lead/msgs', '#lead/train', '#lead/wins', '#lead/printed', '#lead/asks', '#lead/crew', '#lead/signoffs', '#book/howto', '#book/day/jobs', '#book/sidework/checklists', '#book/day/checklists', '#more/printed', '#more', '#quick', '#book/maps', '#book/map/v-now/r-main', '#book/map/v-next/r-patio', '#book/allergens', '#book/allergens/preview', '#book/sidework', '#book/sidework/setup', '#book/sidework/plan', '#book/packet', '#book/packet/k-start', '#book/packet/k-when', '#book/packet/k-start/pages', '#book/packet/k-when/pages'];
for (const h of routes) { location.hash = h; await new Promise((r) => setTimeout(r, 10)); save(h.slice(1).replace(/\//g, '-'), mk('view').innerHTML); }
// Setup mode: the bar under the header with a screen below it, More's panel on and off, and the book.
location.hash = '#more'; save('more-setup-off', mk('view').innerHTML);
setSetup(true); save('more-setup-on', mk('setup-root').innerHTML + mk('view').innerHTML);
location.hash = '#book'; save('book-edit', mk('setup-root').innerHTML + mk('view').innerHTML);
{ mk('sheet-root').innerHTML = ''; app.acts['open-card']({ dataset: { id: (B().cards || [])[0].id } }); save('sheet-card-setup', mk('sheet-root').innerHTML); }
setSetup(false);
// Floor plans in edit mode: the version list, a room with a table picked, and the walls with a corner picked.
setSetup(true);
location.hash = '#book/maps'; save('maps-edit', mk('view').innerHTML);
location.hash = '#book/map/v-now/r-main'; app.acts['map-sel']({ dataset: { id: 't-7' } }); save('map-edit-table', mk('view').innerHTML);
app.acts['map-walls']({ dataset: {} }); app.acts['map-corner']({ dataset: { id: '2' } }); save('map-edit-walls', mk('view').innerHTML); app.acts['map-walls']({ dataset: {} }); setSetup(false);
// The allergen card: edit mode, a row open to read and to edit, and its other sheets. The printed pages too.
location.hash = '#book/allergens'; setSetup(true); save('allergens-edit', mk('view').innerHTML);
{
  const sheet = (a, data = {}) => { mk('sheet-root').innerHTML = ''; app.acts[a]({ dataset: data, disabled: false, innerHTML: '', classList: { add() {}, remove() {} } }); return mk('sheet-root').innerHTML; };
  save('sheet-allergen-row-edit', sheet('c3-row', { id: 'm-tacos' }));
  save('sheet-allergen-row-new', sheet('c3-row-new'));
  save('sheet-allergen-kitchen', sheet('c3-kit', { id: 'fryer' }));
  save('sheet-allergen-note', sheet('c3-note', { id: 'fish' }));
  save('sheet-allergen-stamp', sheet('c3-stamp'));
  save('sheet-allergen-print', sheet('print', { kind: 'card3' }));
  setSetup(false);
  save('sheet-allergen-row-view', sheet('c3-row', { id: 'm-burger' }));
  const pg = await import(path.join(dir, 'js/card3pages.js'));
  save('sheet-allergen-pages', pg.allPages(S.menu.local));
}
// Sheets
const act = (a, data = {}) => { try { mk('sheet-root').innerHTML = ''; app.acts[a]({ dataset: data, disabled: false, innerHTML: '', classList: { add() {}, remove() {} } }); } catch (e) { console.error(a, e.message); } return mk('sheet-root').innerHTML; };
// Items: the other two sorts, and a line's panel (one in sleeves with a case size, one with two products, one off the sheet).
location.hash = '#count/items';
for (const s of ['az', 'order']) { app.acts['item-sort']({ dataset: { id: s } }); app.renderView(); save('count-items-' + s, mk('view').innerHTML); }
setSetup(true); app.renderView(); save('count-items-setup', mk('view').innerHTML); setSetup(false);
app.acts['item-sort']({ dataset: { id: 'often' } });
save('sheet-item-panel-daily', act('item-open', { id: 'ln-cups' }));
setSetup(true);
save('sheet-item-panel', act('item-open', { id: 'ln-cups' }));
save('sheet-item-panel-products', act('item-open', { id: 'ln-straws' }));
save('sheet-item-panel-off', act('item-open', { id: 'ln-cocoa' }));
setSetup(false);
const card = (B().cards || [])[0];
if (card) save('sheet-card', act('open-card', { id: card.id }));
setSetup(true); // the book's editors, and Count's
if (card) save('sheet-card-edit', act('card-edit', { id: card.id }));
setSetup(false);
save('sheet-notes', act('notes', {}));
const f = (S.state.local && S.state.local.follow || [])[0];
if (f) save('sheet-ask-edit', act('ask-edit', { id: f.id }));
// The Crew sheet from Now: with nobody on yet, and names to tap; then with people on, one on a break, one overdue and
// one gone home, the Add boxes open; and a person's sheet with a second actual break.
{
  const D0 = Date, noon = new D0(); noon.setHours(12, 0, 0, 0);
  globalThis.Date = class extends D0 { constructor(...a) { if (a.length) super(...a); else super(noon.getTime()); } static now() { return noon.getTime(); } };
  const people = S.floor.people; S.settings.floorNames = ['Casey', 'Drew', 'Sam'];
  S.floor.people = []; save('sheet-crew-empty', act('now-crew'));
  S.floor.people = people.concat([{ id: 'fp3', name: 'Casey', station: '', in: '06:00', out: '', brk: '10:30', breaks: [] }, { id: 'fp4', name: 'Drew', station: '', in: '07:00', out: '', brk: '11:45', breaks: [{ start: '11:45' }] }, { id: 'fp5', name: 'Kit', station: '', in: '06:00', out: '11:00', brk: '', breaks: [{ start: '08:00', end: '08:10' }, { start: '09:00', end: '09:30' }] }]);
  S.floor.draft = { in: '6', name: '', brk: '' };
  const html = act('now-crew');
  if (!/class="fp on"/.test(html) || !/class="fp late"/.test(html) || !/class="fp off"/.test(html) || !/id="crew-in"/.test(html)) throw new Error('The Crew sheet didn’t draw what this step is here to check');
  save('sheet-crew', html);
  location.hash = '#lead/crew'; app.renderView(); save('lead-crew-adding', mk('view').innerHTML);
  act('fp-edit', { id: 'fp5' }); mk('sheet-b').innerHTML = ''; app.acts['fp-more']({ dataset: {} });
  save('sheet-crew-person', act('fp-edit', { id: 'fp5' })); save('sheet-crew-person-more', mk('sheet-b').innerHTML);
  S.floor.people = people; delete S.floor.draft; globalThis.Date = D0;
}
const tr = (S.trainees || [])[0];
if (tr) save('sheet-trainee', act('tr-open', { id: tr.id }));
const asg = (B().assignments || [])[0];
setSetup(true);
if (asg) save('sheet-asg-edit', act('asg-edit', { id: asg.id }));
setSetup(false);
if (f) save('sheet-ask-answer', act('ask-answer', { id: f.id }));
setSetup(true);
const list = (B().lists || [])[0];
if (list) save('sheet-list-edit', act('list-edit', { id: list.id }));
const task = (B().tasks || [])[0];
if (task) save('sheet-task-edit', act('task-edit', { id: task.id }));
setSetup(false);
save('sheet-print', act('print', { kind: 'book' }));
const tm = /data-act="open-tmpl" data-id="([^"]+)"/.exec((location.hash = '#lead/msgs', mk('view').innerHTML));
if (tm) save('sheet-tmpl', act('open-tmpl', { id: tm[1] }));
// Count in the second room, with its Start over question open.
location.hash = '#count/stock'; app.acts['count-room']({ dataset: { id: 'kitchen' } }); app.acts['count-new']({ dataset: {} }); save('count-kitchen', mk('view').innerHTML);
app.acts['count-new-no']({ dataset: {} }); app.acts['count-room']({ dataset: { id: 'servery' } });
// How a line is counted (one in sleeves with a per-case number, one in cases), and a section's name.
location.hash = '#count/stock'; setSetup(true);
save('sheet-how-sleeves', act('inv-how', { line: 'ln-cups' }));
save('sheet-how-cases', act('inv-how', { line: 'ln-napkins' }));
save('sheet-section-rename', act('cat-rename', { id: 'paper' }));
save('sheet-section-new', act('cat-new', {}));
setSetup(false);
// Shift notes with an earlier shift waiting, on each of its three parts.
S.shift.held = [{ key: '2026-01-14|PM', notes: [{ id: 'nh1', t: '18:05', tag: 'equip', text: 'Ice machine slow' }], f: {}, sentAt: null }];
save('sheet-notes-report', act('notes', { seg: 'report' }));
save('sheet-notes-earlier', act('notes', { seg: 'earlier' }));
S.shift.sentAt = '12:30'; S.shift.sentHow = 'copied';
save('sheet-notes-sent', act('notes', {}));
// The Order tab when the list has changed since its message was copied.
location.hash = '#count/order'; S.msgs['order-sent'] = { __daily: true, __day: 'x', lines: { 'ln-tea': [1, 'box', 'Tea, assorted'], 'ln-soap': [1, 'each', 'Dish soap'] } }; app.renderView(); save('count-order-changed', mk('view').innerHTML); delete S.msgs['order-sent'];
// The Order tab with nothing on it (the sample has one line flagged; Remove takes it off).
location.hash = '#count/order'; app.acts['ord-remove']({ dataset: { line: 'ln-tea' } }); app.renderView(); save('count-order-empty', mk('view').innerHTML);
// Sidework: Book → Sidework while editing (and reordering), Plan a day, its editors and sheets.
setSetup(true);
for (const id of ['', '/setup', '/plan']) { location.hash = '#book/sidework' + id; save('sidework' + id.replace('/', '-') + '-edit', mk('view').innerHTML); }
location.hash = '#book/sidework'; app.acts['sw-reorder']({ dataset: { id: 'pr-open' } }); app.renderView(); save('sidework-reorder', mk('view').innerHTML); app.acts['sw-reorder']({ dataset: { id: 'pr-open' } });
save('sheet-sw-task', act('sw-task', { id: 't-brew' }));
save('sheet-sw-task-weekly', act('sw-task', { id: 't-chairs' }));
save('sheet-sw-task-new', act('sw-task', { proc: 'pr-open' }));
save('sheet-sw-proc', act('sw-proc', { id: 'pr-open' }));
save('sheet-sw-pos', act('sw-pos-edit', { id: 'p-open-a' }));
save('sheet-sw-lineup', act('sw-lu', { id: 'l-usual' }));
save('sheet-sw-how', act('sw-how', { id: 't-brew' }));
save('sheet-sw-print', act('print', { kind: 'swcards' }));
setSetup(false);
// Now, at 8:30 at night: the lead's checks, another role's with what's left from earlier folded and open, an any-time
// check, an earlier shift's notes, and a book with no list for Now.
{
  const show = (name) => { location.hash = '#lead'; location.hash = '#now'; save(name, mk('view').innerHTML); };
  const D0 = Date, late = new D0(); late.setHours(20, 30, 0, 0);
  globalThis.Date = class extends D0 { constructor(...a) { if (a.length) super(...a); else super(late.getTime()); } static now() { return late.getTime(); } };
  S.settings.role = ''; show('now-lead');
  S.settings.role = 'floor'; B().tasks.push({ id: 'any-time', list: 'side-work', text: 'Any time' }); show('now-left');
  app.acts['now-fold']({ dataset: { id: 'left' } }); app.renderView(); save('now-left-open', mk('view').innerHTML);
  if (!/id="now-left"/.test(mk('view').innerHTML) || !/nc-held/.test(mk('view').innerHTML) || !/Any time today/.test(mk('view').innerHTML)) throw new Error('Now didn’t draw what this step is here to check');
  B().tasks.pop();
  const lists0 = B().lists; B().lists = []; show('now-empty'); B().lists = lists0;
  globalThis.Date = D0; show('now-day');
}
// The training packet: the list and a card while editing (each side), an approved card, a panel flagged as too long,
// every kind's editor, the card's own editor, Add, Approve, and the print sheets.
{
  const pkm = await import(path.join(dir, 'js/packet.js')), pack = await import(path.join(dir, 'js/views/pack.js'));
  setSetup(true);
  location.hash = '#book/packet'; save('packet-edit', mk('view').innerHTML);
  for (const side of ['front', 'back']) { location.hash = '#book/packet/k-when'; app.acts['pk-side']({ dataset: { id: side } }); app.renderView(); save('packet-card-' + side + '-edit', mk('view').innerHTML); }
  app.acts['pk-side']({ dataset: { id: 'front' } });
  for (const k of Object.keys(pkm.KINDS)) {
    const b = pkm.cards().flatMap((c) => c.sides.front.concat(c.sides.back)).find((x) => x.kind === k);
    if (b) save('sheet-pk-block-' + k, act('pk-block', { id: b.id }));
  }
  save('sheet-pk-card', act('pk-card', { id: 'k-when' }));
  save('sheet-pk-add', act('pk-add', { side: 'front', panel: '2' }));
  save('sheet-pk-approve', act('pk-approve', { id: 'k-when' }));
  save('sheet-pk-print-card', act('print', { kind: 'pcard', id: 'k-start' }));
  save('sheet-pk-print-packet', act('print', { kind: 'packet' }));
  setSetup(false);
  pkm.approve('k-when', 'Sam', '2026-01-15'); pack.setFit('k-start', [{ side: 'front', panel: 3, px: 45 }]);
  for (const h of ['#book/packet', '#book/packet/k-when', '#book/packet/k-start', '#book/packet/k-start/pages']) { location.hash = h; await new Promise((r) => setTimeout(r, 10)); save('packet-state-' + h.slice(14).replace(/\//g, '-'), mk('view').innerHTML); }
  mk('print-root').innerHTML = ''; mk('pr-blank').checked = true; act('print-go', { kind: 'packet' }); save('packet-printout', mk('print-root').innerHTML);
}
// The lead's Floor pack panel (More, daily mode), then See it as staff: Now with a shift's jobs folded and open, Book, the
// packet, the allergen card and More, each under the preview's bar.
{
  const fpk = await import(path.join(dir, 'js/floorpack.js'));
  location.hash = '#more'; await new Promise((r) => setTimeout(r, 10)); save('more-floor-pack', mk('view').innerHTML);
  const st = await fpk.startPreview();
  if (st && st.ok) {
    const bar = () => mk('setup-root').innerHTML;
    for (const h of ['#now', '#book', '#book/day', '#book/day/jobs', '#book/day/checklists', '#book/howto', '#book/maps', '#book/packet', '#book/packet/k-start', '#book/packet/k-start/pages', '#book/allergens', '#more']) {
      location.hash = h; await new Promise((r) => setTimeout(r, 10)); save('staff-' + h.slice(1).replace(/\//g, '-'), bar() + mk('top-in').innerHTML + mk('view').innerHTML + mk('nav-in').innerHTML);
    }
    location.hash = '#now'; await new Promise((r) => setTimeout(r, 10));
    app.acts['now-fold']({ dataset: { id: 'jobs-am' } }); app.acts['now-fold']({ dataset: { id: 'jobs-pm' } }); app.renderView();
    save('staff-now-folds', bar() + mk('view').innerHTML);
    fpk.endPreview(); app.renderView();
  } else throw new Error('See it as staff did not start: ' + JSON.stringify(st));
}
console.log(out);
process.exit(0);
