// The training packet's screens (js/views/pack.js and js/packetpages.js), on the made-up cards in
// tests/fixtures/packet.json: Book → Packet (each card with its approval, Card 3 beside them), a card's
// screen (its four panels in reading order, side by side with the pages), the pages themselves (four panels
// in a 2×2 grid that fills down the left, then the right; every kind drawn; floor plans drawn from the
// version in use, and a closed or missing room says so), editing (a sheet per block, written field by field so
// a sync that lands while it's open isn't undone; add, move, delete with undo), approvals (cleared by any
// change), a view-only key (no editors anywhere), fit warnings, printing (one card or the whole packet, a Draft
// tag until approved, each card logged on its own, the allergen card only once it's the new layout), and
// Follow-ups blanks. The clock is fixed at a Monday, on the phone's own calendar.
import path from 'node:path';
import { makePhone, outDir, checker } from './lib/phone.mjs';
import { fullPhone } from './lib/fixtures.mjs';

const T = checker();
const check = T.check;

/* A fixed clock: Monday 19 January 2026, 6:35 in the morning, local time. */
const RealDate = Date;
let NOW = new RealDate(2026, 0, 19, 6, 35).getTime();
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };

const els = {}, handlers = {};
const mk = (id) => (els[id] = els[id] || { id, innerHTML: '', textContent: '', value: '', checked: false, dataset: {}, style: { setProperty() {} }, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, focus() {}, remove() {}, appendChild() {}, querySelector: () => null, querySelectorAll: () => [], closest: () => null, addEventListener() {} });
globalThis.window = globalThis;
globalThis.document = { querySelector: (s) => (s.startsWith('#') && !s.includes(' ') ? mk(s.slice(1)) : null), querySelectorAll: () => [], getElementById: (id) => mk(id), createElement: () => mk('x' + Math.random()), body: mk('body'), head: mk('head'), documentElement: mk('html'), activeElement: null, contains: () => false, visibilityState: 'visible', addEventListener: (t, f) => { (handlers['doc:' + t] = handlers['doc:' + t] || []).push(f); } };
globalThis.addEventListener = (t, f) => { (handlers['win:' + t] = handlers['win:' + t] || []).push(f); };
globalThis.removeEventListener = () => {};
globalThis.scrollTo = () => {}; globalThis.print = () => {}; globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
let hash = '';
globalThis.location = { get hash() { return hash; }, set hash(h) { hash = h.startsWith('#') ? h : '#' + h; (handlers['win:hashchange'] || []).forEach((f) => f()); }, replace(h) { hash = h; }, reload() {} };
globalThis.history = { state: null, replaceState: (a, b, h) => { hash = h; }, pushState() {}, back() {} };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', platform: 'Linux', maxTouchPoints: 0, onLine: false, storage: null, clipboard: { writeText: async () => {} } } });
globalThis.fetch = async () => { throw new TypeError('offline'); };

globalThis.__mem_Pks = fullPhone({ clash: false });
const dir = makePhone('Pks', outDir());
console.error = () => {};
await import(path.join(dir, 'js/main.js'));
await new Promise((r) => setTimeout(r, 200));
const { app } = await import(path.join(dir, 'js/app.js'));
const { S, K, P, M, L, edit } = await import(path.join(dir, 'js/state.js'));
const pk = await import(path.join(dir, 'js/packet.js'));
const { isStale } = await import(path.join(dir, 'js/print.js'));
const pack = await import(path.join(dir, 'js/views/pack.js'));
const { fmtRev } = await import(path.join(dir, 'js/util.js'));
const { setSetup } = await import(path.join(dir, 'js/mode.js'));

const fake = (data, extra) => Object.assign({ dataset: data || {}, disabled: false, innerHTML: '', textContent: '', value: '', type: 'text', checked: false, id: '', classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, focus() {} }, extra || {});
const act = (a, data) => app.acts[a](fake(data));
const input = (data, extra) => { const el = fake(data, extra); for (const fn of app.inputs) if (fn(el)) return true; return false; };
const go = async (h) => { location.hash = h; await new Promise((r) => setTimeout(r, 5)); app.renderView(); return mk('view').innerHTML; };
const view = () => { app.renderView(); return mk('view').innerHTML; };
// A sheet redraws its body in place (setSheetBody); until it does, the whole sheet is what was opened.
const sheetHTML = () => (mk('sheet-root').innerHTML === '' ? '' : mk('sheet-b').innerHTML || mk('sheet-root').innerHTML);
const toastText = () => mk('toast').textContent;
const clear = () => { mk('sheet-root').innerHTML = ''; mk('sheet-b').innerHTML = ''; mk('toast').textContent = ''; };
const raw = (id) => K().cards.flatMap((c) => ['front', 'back'].flatMap((s) => c.sides[s])).find((b) => b.id === id);
const rawCard = (id) => K().cards.find((c) => c.id === id);
const fresh = (id) => pk.card(id);
const count = (s, re) => (s.match(re) || []).length;
const order = (html, ...names) => names.map((n) => html.indexOf(n)).every((x, i, a) => x >= 0 && (i === 0 || x > a[i - 1]));
const twice = (a, data) => { const el = fake(data); app.acts[a](el); app.acts[a](el); };
const ed = async (h) => { const v = await go(h); setSetup(true); return view() || v; }; // the packet's editors are setup mode's (mode.js)

console.log('\n1. Book → Packet');
S.menu.local.schema = 1; // the allergen card in its first layout, until section 7 says otherwise
let v = await go('#book/packet');
check(/data-act="go-sub" data-id="packet" aria-pressed="true"/.test(v) && !/data-id="allergens"/.test(v), 'the Allergens segment is now Packet, and it’s the one lit');
check(order(v, 'Starter card', 'Second card'), 'the cards, in the file’s order');
check(/data-act="pk-open" data-id="k-start"/.test(v) && /data-act="pk-open" data-id="k-when"/.test(v), 'each opens its screen');
check(count(v, /class="pk-state draft"/g) === 2 && !/Approved by/.test(v), 'neither has been approved: both say Draft');
check(/Sample · Pocket card/.test(v) && /1 side/.test(v) && /2 sides/.test(v), 'each says its eyebrow and how many sides');
check(/data-act="print" data-kind="packet"/.test(v), 'one button prints the whole packet');
check(/Card 3[^<]*(allergen card)/i.test(v) && /data-act="go" data-id="#book\/allergens"/.test(v), 'Card 3 is listed, and opens the allergen card’s own screens');
check(/Card 3[^<]*isn’t in the printed packet/.test(v), 'while the allergen card is still the first layout, the packet says why Card 3 isn’t in it');
check(/class="pk-sw"[^>]*#2B7448/i.test(v), 'each card shows its colour');

console.log('\n2. Old allergen links keep working');
v = await go('#book/allergens');
check(/data-act="go-sub" data-id="packet" aria-pressed="true"/.test(v) && /Allergen card|Allergens/.test(v), '#book/allergens still draws the allergen card, with Packet lit');
v = await go('#book/allergens/preview');
check(/c3-frame/.test(v), '…and its preview');
check(/data-id="#book\/packet"/.test(v) || /Packet/.test(v), '…with a way back to the packet');

console.log('\n3. A card’s screen');
v = await go('#book/packet/k-when');
check(/Second card/.test(v) && /Sample · Card two/.test(v), 'the card’s name and eyebrow');
check(/data-act="pk-side" data-id="front" aria-pressed="true"/.test(v) && /data-act="pk-side" data-id="back" aria-pressed="false"/.test(v), 'a two-sided card has Front and Back, Front first');
check(order(v, 'data-panel="1"', 'data-panel="2"', 'data-panel="3"', 'data-panel="4"'), 'its four panels, in the order the card reads');
const pn = (n) => { const i = v.indexOf('data-panel="' + n + '"'); return i < 0 ? '' : v.slice(i, v.indexOf('</section>', i)); };
check(order(pn(1), 'If it comes up', 'With guests', 'Lead with yes', 'Look, then decide'), 'panel 1 lists its blocks in printed order (title, group, points)');
check(/Step back\. Every time/.test(pn(2)) && /Out of it/.test(pn(2)) && /Clean hands/.test(pn(3)) && /Your own/.test(pn(4)), 'blocks sit in the panel the file puts them in');
check(/pk-n">1</.test(pn(1)) && /pk-n">3</.test(pn(2)) && /pk-n">5</.test(pn(3)), 'points keep their numbers across the card (1–2, 3–4, 5)');
check(!/data-act="pk-block"/.test(v) && !/data-act="pk-add"/.test(v) && !/data-act="pk-approve"/.test(v), 'without Edit: nothing to change');
check(/data-act="go" data-id="#book\/packet\/k-when\/pages"/.test(v) && /data-act="print" data-kind="pcard" data-id="k-when"/.test(v), 'the pages and Print are one tap away');
act('pk-side', { id: 'back' }); v = view();
check(/pk-side" data-id="back" aria-pressed="true"/.test(v) && order(pn(1), 'Where it is', 'Main room') && /Calls/.test(pn(4)), 'Back lists the back’s blocks');
act('pk-side', { id: 'front' });
v = await go('#book/packet/k-start');
check(!/data-act="pk-side"/.test(v), 'a one-sided card has no Front/Back toggle until you’re editing');
v = await go('#book/packet/nope');
check(/data-act="go" data-id="#book\/packet"/.test(v) && !/Something went wrong/.test(v), 'a card that isn’t there sends you back to the packet');

console.log('\n4. The pages');
v = await go('#book/packet/k-when/pages');
check(count(v, /class="pk-page/g) === 2 && /data-side="front"/.test(v) && /data-side="back"/.test(v), 'a two-sided card shows its front and its back');
check(count(v, /<section class="pk-p" data-panel="[1-4]"/g) === 8, 'each page has four panels');
check(order(v.slice(0, v.indexOf('data-side="back"')), 'data-panel="1"', 'data-panel="2"', 'data-panel="3"', 'data-panel="4"'), 'in panel order in the file (the stylesheet lays them out down the left, then the right)');
check(/--acc:#1F5FCC/i.test(v), 'in the card’s accent');
check(/class="pk-frame"/.test(v) && /role="img"/.test(v), 'each page is scaled into a frame');
const fr = (n) => { const i = v.indexOf('data-side="' + n + '"'); return v.slice(i, n === 'front' ? v.indexOf('data-side="back"') : undefined); };
check(/If it<\/span>[\s\S]*comes up/.test(fr('front')) && /Sample · Card two/.test(fr('front')), 'head: the eyebrow, then the title a line at a time');
check(/Your name/.test(fr('front')) && count(fr('front'), /class="pk-wi/g) >= 1, 'head: a ruled write-in line');
check(/With guests/.test(fr('front')) && /class="pk-group/.test(fr('front')), 'group: a heading');
check(/If a choice is off the list,<\/b>/.test(fr('front')) && /offer what is on it\./.test(fr('front')) && /People like options\./.test(fr('front')), 'point: the trigger in bold, the action and the because');
check(/class="pk-pt pk-banner"/.test(fr('front')) && /Step back\. Every time/.test(fr('front')), 'point: a banner title');
// A page is paper: the app turns its own classes dark at night (.banner, .hint, .note…), so nothing on a page may borrow one.
{
  const toks = new Set(); (v.match(/<section class="pk-page[\s\S]*?<\/section>/g) || []).join('').match(/class="[^"]*"/g).forEach((m) => m.slice(7, -1).split(/\s+/).forEach((t) => t && toks.add(t)));
  const own = [...toks].filter((t) => !/^(pk-|k-|m-|acc$|ok$|draft$|blank$|map|v$|h$)/.test(t));
  check(own.length === 0, 'every class on a page is the page’s own, so a dark phone can’t recolor paper (' + own.join(' ') + ')');
}
check(/class="pk-chip">NEW</.test(fr('front')) || />NEW</.test(fr('front')), 'point: a tag beside the title');
check(/class="pk-chip solid">RINSE</.test(fr('front')) && /class="pk-chip">USE</.test(fr('front')) && /pk-arrow/.test(fr('front')), 'point: chips in a row with arrows, the solid one filled');
check(/Your own/.test(fr('front')) && /Add one\./.test(fr('front')) && count(fr('front'), /class="pk-wl/g) >= 4, 'write-in: the title, its note, and 2 pairs of lines (When, Do)');
check(/Nobody knows it all/.test(fr('front')) && /Ask the lead\./.test(fr('front')), 'box: its title and lines');
check(/class="[^"]*\bpk-bot\b/.test(fr('front')), 'a block flagged bottom is pushed down its panel');
check(/class="map/.test(fr('back')) && count(fr('back'), /<svg class="map/g) === 2, 'back: two floor plans drawn from the floor plans');
check(/class="pk-code solid">GREEN</.test(fr('back')) && /class="pk-code">BLUE</.test(fr('back')) && /Spill/.test(fr('back')), 'codes: each as a chip beside its meaning');
check(/Desk/.test(fr('back')) && /100#/.test(fr('back')) && /class="pk-val pk-big"/.test(fr('back')) && /Password/.test(fr('back')) && /example/.test(fr('back')), 'info: a box of values, the big one big, the sub one stacked');
check(/T = table · B = bench/.test(fr('back')), 'map: the caption');
check(/class="pk-fold/.test(v), 'the screen has fold lines (the printout doesn’t: see Printing)');
v = await go('#book/packet/k-start/pages');
check(count(v, /class="pk-page/g) === 1, 'a one-sided card shows only its front');
check(/Each visit[\s\S]*pk-disc/.test(v) && /class="pk-bul/.test(v) && /Right of way[\s\S]*pk-on/.test(v), 'steps in discs, bullets, an order in the accent');
check(/class="pk-times"/.test(v) && /6:30a/.test(v) && /Handover/.test(v) && /class="pk-term"/.test(v) && /Runner/.test(v), 'times on one line, and a terms grid');
check(/class="pk-always"/.test(v), 'the ALWAYS tag, where a block asks for it');
check(/pk-blank/.test(v) && /how full\?/.test(v), '[blanks] are marked');
check(/class="pk-quiet"/.test(v) && /Keep guest details out of group chats\./.test(v), 'a box’s quiet line');

console.log('\n5. Floor plans on the back');
v = await go('#book/packet/k-when/pages');
check(/class="pk-gone"/.test(v) && /Old room/.test(v) && /isn’t in the floor plans/.test(v), 'a room that isn’t in the plans says so, with its title still there');
const rooms = P().versions.find((x) => x.id === P().live).rooms;
rooms[0].closed = true; rooms[0].closedNote = 'Floor being redone'; v = view();
check(/class="pk-closed"/.test(v) && /Closed/.test(v) && /Floor being redone/.test(v), 'a closed room says Closed, with its note');
rooms[0].closed = false; rooms[0].closedNote = '';
const before = JSON.stringify(P());
view();
check(JSON.stringify(P()) === before, 'drawing the plans changes nothing');

console.log('\n6. Markup in the cards’ words shows as text');
const MARK = '<u>MARK</u>', snap = JSON.stringify(K());
edit('packet', (d) => {
  const c = d.cards[1]; c.name += MARK; c.eyebrow += MARK;
  const b = (id) => [].concat(c.sides.front, c.sides.back).find((x) => x.id === id);
  b('b-p-yes').title += MARK; b('b-p-yes').trigger += MARK; b('b-p-yes').because += MARK;
  b('b-head').title[0] += MARK; b('b-head').writeins[0].label += MARK; b('b-g-guests').title += MARK; b('b-own').labels[0] += MARK;
  b('b-p-wash').chips[0].t += MARK; b('b-new').lines[0].text += MARK; b('b-codes').items[0].code += MARK; b('b-desk').items[0].value += MARK;
  b('b-map-patio').caption += MARK; b('b-map-main').title += MARK;
});
const html = [await go('#book/packet'), await go('#book/packet/k-when'), await go('#book/packet/k-when/pages')].join('');
check(!html.includes(MARK) && html.includes('&lt;u&gt;MARK&lt;/u&gt;'), 'names, titles, words, chips, codes, values and captions come out as text');
setSetup(true); app.renderView();
for (const id of ['b-p-yes', 'b-head', 'b-own', 'b-p-wash', 'b-codes', 'b-desk', 'b-map-patio']) { clear(); act('pk-block', { id }); check(!sheetHTML().includes(MARK) && sheetHTML().length > 100, 'the editor for ' + id + ' shows it as text'); }
clear(); act('pk-card', { id: 'k-when' }); check(!sheetHTML().includes(MARK) && /MARK/.test(sheetHTML()), '…and the card’s own editor');
setSetup(false);
S.packet.local = JSON.parse(snap);

console.log('\n7. Editing a block, one field at a time');
v = await ed('#book/packet/k-when');
check(/data-act="pk-block" data-id="b-p-yes"/.test(v) && /data-act="pk-add" data-side="front" data-panel="2"/.test(v), 'with Edit: tap a block to open it; each panel has Add');
clear(); act('pk-block', { id: 'b-p-yes' });
let sh = sheetHTML();
const kind = pk.KINDS.point;
check(kind.fields.every((f) => new RegExp('data-pk[fl]="' + f.key + '"').test(sh)) && pk.FLAGS.every((f) => new RegExp('data-pkf="' + f.key + '"').test(sh)), 'the sheet has a field for every one of the kind’s fields and every flag');
check(/value="Lead with yes"/.test(sh) && /If a choice is off the list,/.test(sh), 'filled in with what’s there');
const untouched = JSON.stringify(rawCard('k-when'));
input({ pkf: 'action' }, { value: 'offer what is on it, then ask.', id: 'pk-f-action' });
check(JSON.stringify(rawCard('k-when')) === untouched, 'typing changes nothing until Save');
// A sync lands another phone's edit to a different field of the same block while the sheet is open.
edit('packet', (d) => { pk.setField(d, 'b-p-yes', 'because', 'Changed on another phone.'); });
act('pk-save');
check(raw('b-p-yes').action === 'offer what is on it, then ask.' && raw('b-p-yes').because === 'Changed on another phone.', 'Save writes only what you changed: the other phone’s edit to another field is still there');
check(rawCard('k-when').updated === '2026-01-19' && rawCard('k-when').by === 'AA', 'the card is marked changed today, by this phone');
check(sheetHTML() === '', 'Save closes the sheet');
pk.approve('k-when', 'Sam', '2026-01-15');
clear(); act('pk-block', { id: 'b-p-yes' });
input({ pkf: 'action' }, { value: 'offer what is on it, then ask.', id: 'pk-f-action' });
const sameCard = JSON.stringify(rawCard('k-when'));
act('pk-save');
check(JSON.stringify(rawCard('k-when')) === sameCard && pk.isApproved('k-when'), 'Save with nothing changed writes nothing, and an approved card stays approved');
pk.unapprove('k-when');
// A change another phone made to the same field wins over nothing: this phone only writes what it changed.
clear(); act('pk-block', { id: 'b-p-look' });
input({ pkf: 'banner' }, { type: 'checkbox', checked: true, id: 'pk-f-banner' });
input({ pkf: 'tag' }, { value: '  86  ', id: 'pk-f-tag' });
act('pk-save');
check(raw('b-p-look').banner === true && raw('b-p-look').tag === '86', 'a tick writes true, and text is trimmed');
clear(); act('pk-block', { id: 'b-p-look' });
input({ pkf: 'banner' }, { type: 'checkbox', checked: false, id: 'pk-f-banner' }); input({ pkf: 'tag' }, { value: '', id: 'pk-f-tag' });
act('pk-save');
check(!('banner' in raw('b-p-look')) && !('tag' in raw('b-p-look')), 'false and empty come out of the file');
// Lists go whole.
clear(); act('pk-block', { id: 'b-p-wash' });
sh = sheetHTML();
check(count(sh, /data-pkl="chips"[^>]*data-k="t"/g) === 3 && count(sh, /data-pkl="chips"[^>]*data-k="solid"/g) === 3, 'a list field shows a row per item, with each of its fields');
input({ pkl: 'chips', i: '0', k: 't' }, { value: 'DIRTY', id: 'x' });
act('pk-li-add', { key: 'chips' });
check(count(sheetHTML(), /data-pkl="chips"[^>]*data-k="t"/g) === 4, 'Add puts an empty row on the list');
input({ pkl: 'chips', i: '3', k: 't' }, { value: 'DRY', id: 'x' });
input({ pkl: 'chips', i: '3', k: 'solid' }, { type: 'checkbox', checked: true, id: 'x' });
act('pk-li-del', { key: 'chips', i: '1' });
act('pk-save');
check(JSON.stringify(raw('b-p-wash').chips) === JSON.stringify([{ t: 'DIRTY' }, { t: 'STORE' }, { t: 'DRY', solid: true }]), 'the list is written whole: edited, a row removed, a row added');
// Lines.
clear(); act('pk-block', { id: 'b-head' });
input({ pkf: 'title' }, { value: 'If it\n\ncomes up\nOften', id: 'pk-f-title' });
act('pk-save');
check(JSON.stringify(raw('b-head').title) === JSON.stringify(['If it', 'comes up', 'Often']), 'a lines field is one line per row, blank lines dropped');
// Checks.
clear(); act('pk-block', { id: 'b-own' });
input({ pkf: 'pairs' }, { type: 'number', value: '9', id: 'pk-f-pairs' });
check(/1/.test(mk('pk-err-pairs').textContent) && /6/.test(mk('pk-err-pairs').textContent), 'a number out of range says the range, beside the field');
const own = JSON.stringify(raw('b-own'));
act('pk-save');
check(JSON.stringify(raw('b-own')) === own && /pairs|Fix/.test(toastText() + sheetHTML()), 'Save refuses until it’s fixed, and writes nothing');
input({ pkf: 'pairs' }, { type: 'number', value: '3', id: 'pk-f-pairs' });
check(mk('pk-err-pairs').textContent === '', 'the message goes when it’s fixed');
act('pk-save');
check(raw('b-own').pairs === 3, 'then Save writes it');
clear(); act('pk-block', { id: 'b-map-gone' });
check(/<select[^>]*data-pkf="room"/.test(sheetHTML()) && /value="r-main"/.test(sheetHTML()) && /value="r-patio"/.test(sheetHTML()) && /Not in the floor plans/.test(sheetHTML()), 'a floor plan block picks its room from the plans in use, and says the current one isn’t there');
input({ pkf: 'room' }, { value: 'r-patio', id: 'pk-f-room' });
act('pk-save');
check(raw('b-map-gone').room === 'r-patio', 'a room is picked');
// The block was deleted on another phone while the sheet was open.
clear(); act('pk-block', { id: 'a-times' });
input({ pkf: 'title' }, { value: 'The whole day', id: 'pk-f-title' });
pk.removeItem('a-times');
act('pk-save');
check(!raw('a-times') && /deleted|gone/i.test(toastText()), 'a block deleted elsewhere isn’t brought back by a Save, and it says so');

console.log('\n8. Add, move, reorder, delete');
v = await ed('#book/packet/k-start');
clear(); act('pk-add', { side: 'front', panel: '2' });
sh = sheetHTML();
check(Object.values(pk.KINDS).every((k) => sh.includes(k.label)) && count(sh, /data-act="pk-add-kind"/g) === Object.keys(pk.KINDS).length, 'Add asks which kind, listing every kind in the table');
const ids0 = pk.cards()[0].sides.front.map((b) => b.id);
act('pk-add-kind', { kind: 'bullets' });
const now = pk.cards()[0].sides.front, added = now.find((b) => !ids0.includes(b.id));
check(added && added.kind === 'bullets' && added.panel === 2 && pk.panelsOf(pk.cards()[0], 'front')[1].slice(-1)[0].id === added.id, 'a block of that kind at the end of that panel');
check(/data-pkf="title"/.test(sheetHTML()) && sheetHTML().includes(added.id), 'its editor opens');
input({ pkf: 'title' }, { value: 'A new block', id: 'pk-f-title' }); act('pk-save');
check(raw(added.id).title === 'A new block' && /A new block/.test(view()), 'filled in, saved, and listed');
// Move.
clear(); act('pk-block', { id: 'a-steps' });
check(/data-act="pk-move" data-panel="1"/.test(sheetHTML()) && /data-act="pk-move" data-panel="4"/.test(sheetHTML()) && /data-act="pk-up"/.test(sheetHTML()) && /data-act="pk-down"/.test(sheetHTML()), 'the editor can move it: to any panel, up or down');
act('pk-move', { panel: '3' });
check(pk.panelsOf(fresh('k-start'), 'front')[2].some((b) => b.id === 'a-steps') && pk.panelsOf(fresh('k-start'), 'front')[2].slice(-1)[0].id === 'a-steps', 'to panel 3, at the end');
act('pk-up', {});
const p3 = pk.panelsOf(fresh('k-start'), 'front')[2].map((b) => b.id);
check(p3.indexOf('a-steps') === p3.length - 2, 'up goes before the block above');
act('pk-down', {});
check(pk.panelsOf(fresh('k-start'), 'front')[2].slice(-1)[0].id === 'a-steps', 'down goes back');
act('pk-up', {}); act('pk-up', {}); act('pk-up', {}); act('pk-up', {});
check(pk.panelsOf(fresh('k-start'), 'front')[2][0].id === 'a-steps', 'up stops at the top of the panel');
act('pk-move', { panel: '2' });
// Delete, with undo.
const had = JSON.stringify(rawCard('k-start').sides.front.find((b) => b.id === 'a-order'));
clear(); act('pk-block', { id: 'a-order' });
act('pk-del', {});
check(!!raw('a-order'), 'one tap only asks');
twice('pk-del', {});
check(!raw('a-order') && sheetHTML() === '', 'the second tap deletes, and closes the sheet');
v = view();
check(/class="undo-bar"/.test(v) && /data-act="pk-undo"/.test(v) && /Right of way/.test(v), 'an undo bar names what went');
act('pk-undo');
check(JSON.stringify(rawCard('k-start').sides.front.find((b) => b.id === 'a-order')) === had && !/pk-undo/.test(view()), 'Undo puts it back as it was');
clear(); act('pk-block', { id: 'a-stuck' }); twice('pk-del', {});
check(/data-act="pk-undo"/.test(view()), 'another delete brings the undo bar back');
await go('#book/packet'); v = await go('#book/packet/k-start');
check(!/pk-undo/.test(v), 'leaving the card drops the undo bar, so an old one doesn’t wait there for days');
// A card with an empty back can get one.
v = await ed('#book/packet/k-start');
check(/data-act="pk-side" data-id="back"/.test(v), 'editing a one-sided card shows Front and Back');
act('pk-side', { id: 'back' }); v = view();
check(/data-act="pk-add" data-side="back" data-panel="1"/.test(v), 'so a block can be added to its back');
act('pk-side', { id: 'front' });
const bad = pk.issues();
check(bad.length === 0, 'nothing the readers had to skip after all that');

console.log('\n9. The card’s name, eyebrow and colour');
v = await ed('#book/packet/k-start');
check(/data-act="pk-card" data-id="k-start"/.test(v), 'Edit adds a button for the card’s own words');
clear(); act('pk-card', { id: 'k-start' });
sh = sheetHTML();
check(/data-pkf="name"/.test(sh) && /data-pkf="eyebrow"/.test(sh) && /data-pkf="accent"/.test(sh) && /value="#2B7448"/i.test(sh), 'name, eyebrow and colour');
input({ pkf: 'accent' }, { value: 'green', id: 'pk-f-accent' });
check(mk('pk-err-accent').textContent.length > 0, 'a colour that isn’t #RRGGBB says so');
input({ pkf: 'accent' }, { value: '#9E5200', id: 'pk-f-accent' }); input({ pkf: 'eyebrow' }, { value: 'Sample · Day one', id: 'pk-f-eyebrow' });
act('pk-save');
check(fresh('k-start').accent === '#9E5200' && fresh('k-start').eyebrow === 'Sample · Day one' && fresh('k-start').name === 'Starter card', 'saved, each field on its own');
edit('packet', (d) => { pk.setField(d, 'k-start', 'accent', '#2B7448'); pk.setField(d, 'k-start', 'eyebrow', 'Sample · Pocket card'); });

console.log('\n10. Approval');
v = await ed('#book/packet/k-start');
check(/data-act="pk-approve" data-id="k-start"/.test(v) && !/data-act="pk-unapprove"/.test(v), 'a Draft card has an Approve button');
clear(); act('pk-approve', { id: 'k-start' });
check(/id="pk-ap-name"/.test(sheetHTML()) && /id="pk-ap-date"/.test(sheetHTML()) && /value="2026-01-19"/.test(sheetHTML()), 'the sheet asks the approver’s name, and the date, today’s to start with');
mk('pk-ap-name').value = '   '; mk('pk-ap-date').value = '2026-01-15';
act('pk-approve-save', { id: 'k-start' });
check(!pk.isApproved('k-start') && /name/i.test(toastText()), 'no name: nothing is recorded');
mk('pk-ap-name').value = 'Sam'; mk('pk-ap-date').value = 'tomorrow';
act('pk-approve-save', { id: 'k-start' });
check(!pk.isApproved('k-start') && /date/i.test(toastText()), 'no usable date: nothing is recorded');
mk('pk-ap-name').value = 'Sam'; mk('pk-ap-date').value = '2026-01-15';
act('pk-approve-save', { id: 'k-start' });
check(pk.isApproved('k-start') && fresh('k-start').approval.name === 'Sam' && fresh('k-start').approval.date === '2026-01-15', 'name and date are recorded against the card as it is now');
v = view();
check(/Approved by Sam, 1\/15\/26/.test(v) && count(v, /class="pk-state draft"/g) === 0 && /data-act="pk-unapprove"/.test(v), 'the card says Approved by Sam, 1/15/26, and offers to take it off');
v = await go('#book/packet');
check(/Approved by Sam, 1\/15\/26/.test(v) && count(v, /class="pk-state draft"/g) === 1, 'the packet list says so too, and the other card is still Draft');
v = await go('#book/packet/k-start/pages');
check(/Approved by Sam, 1\/15\/26/.test(v) && !/class="pk-tag draft"/.test(v), 'the page carries it, and no Draft tag');
edit('packet', (d) => { pk.setField(d, 'a-greet', 'title', 'Greeting guests'); });
v = await go('#book/packet/k-start');
check(!pk.isApproved('k-start') && !/Approved by/.test(v) && /pk-state draft/.test(v), 'any edit to a card’s words and it’s Draft again');
v = await go('#book/packet/k-start/pages');
check(/class="pk-tag draft"/.test(v) && !/Approved by/.test(v), '…with a Draft tag on the page');
edit('packet', (d) => { pk.setField(d, 'a-greet', 'title', 'Greeting'); });
check(!pk.isApproved('k-start'), 'undoing the edit does not bring the approval back');
pk.approve('k-start', 'Sam', '2026-01-15'); await ed('#book/packet/k-start');
twice('pk-unapprove', { id: 'k-start' });
check(!pk.isApproved('k-start') && !('approval' in rawCard('k-start')), 'Take it off needs two taps, and takes it off');
// The card changes while the approval sheet is open (a sync lands): nothing is approved on words the approver hasn't seen.
clear(); act('pk-approve', { id: 'k-start' });
edit('packet', (d) => { pk.setField(d, 'a-greet', 'title', 'Greeting guests'); });
mk('pk-ap-name').value = 'Sam'; mk('pk-ap-date').value = '2026-01-15';
act('pk-approve-save', { id: 'k-start' });
check(!pk.isApproved('k-start') && /changed/i.test(toastText()) && sheetHTML() === '', 'a card that changed while the approval sheet was open isn’t approved: the approver hasn’t seen the new words');
edit('packet', (d) => { pk.setField(d, 'a-greet', 'title', 'Greeting'); });
setSetup(false);

console.log('\n11. A key that can only read the Training repo');
S.settings.perm.train = { push: false };
setSetup(true);
v = await go('#book/packet');
check(/View only/.test(v) && /data-act="pk-open"/.test(v) && /data-act="print" data-kind="packet"/.test(v), 'the list says View only, and still opens and prints');
v = await go('#book/packet/k-when');
check(/View only/.test(v) && !/data-act="pk-block"/.test(v) && !/data-act="pk-add"/.test(v) && !/data-act="pk-approve"/.test(v) && !/data-act="pk-card"/.test(v) && !/data-act="pk-unapprove"/.test(v), 'a card has no editors, no Add, no Approve, even with Edit on');
check(/data-act="print" data-kind="pcard"/.test(v) && /data-act="go" data-id="#book\/packet\/k-when\/pages"/.test(v), '…but you can still look at the pages and print');
clear(); act('pk-block', { id: 'b-p-yes' });
check(!/data-act="pk-save"/.test(sheetHTML()) && /View only/.test(toastText()), 'an editor won’t open');
clear(); act('pk-approve', { id: 'k-when' });
check(!/pk-ap-name/.test(sheetHTML()) && /View only/.test(toastText()), 'nor the approval sheet');
const k0 = JSON.stringify(K());
act('pk-add-kind', { kind: 'bullets' }); act('pk-del', {}); act('pk-move', { panel: '2' }); act('pk-save'); act('pk-approve-save', { id: 'k-when' }); act('pk-unapprove', { id: 'k-when' }); act('pk-undo');
check(JSON.stringify(K()) === k0, 'and no action writes a thing');
S.settings.perm.train = { push: true };
setSetup(false);

console.log('\n12. Fit');
v = await go('#book/packet/k-when');
check(!/class="banner warn static"/.test(v), 'nothing is flagged until a panel is measured as over');
pack.setFit('k-when', [{ side: 'front', panel: 3, px: 70 }, { side: 'back', panel: 4, px: 20 }]);
v = view();
check(/class="banner warn static"/.test(v) && /Front, panel 3/.test(v) && /Back, panel 4/.test(v) && /about 4 lines past/.test(v) && /about 1 line past/.test(v), 'a panel that runs over is named on the card’s screen, with how far');
check(/class="pk-state over"/.test(await go('#book/packet')), 'and on the packet list');
pack.setFit('k-when', [{ side: 'front', panel: 2, px: 90, wide: true }]);
v = await go('#book/packet/k-when');
check(/Front, panel 2 is about 90 px wider than its panel/.test(v) && !/past the bottom/.test(v), 'a panel that is too wide says wider, not “past the bottom”');
pack.setFit('k-when', [{ side: 'front', panel: 3, px: 70 }, { side: 'back', panel: 4, px: 20 }]);
v = view();
v = await go('#book/packet/k-when/pages');
check(/class="pk-frame over"/.test(v) && /Too long for the sheet/.test(v), 'the page with it is outlined and says so');
clear(); act('print', { kind: 'pcard', id: 'k-when' });
check(/Won’t fit/.test(sheetHTML()) && /Front, panel 3/.test(sheetHTML()), 'the print sheet says so too');
clear(); act('print', { kind: 'packet' });
check(/Won’t fit/.test(sheetHTML()) && /Second card/.test(sheetHTML()), 'including when printing the whole packet');
edit('packet', (d) => { pk.setField(d, 'b-new', 'title', 'Nobody knows it all, really'); });
v = await go('#book/packet/k-when');
check(!/class="banner warn static"/.test(v), 'once the card changes, an old measurement isn’t trusted (it’s measured again)');
edit('packet', (d) => { pk.setField(d, 'b-new', 'title', 'Nobody knows it all'); });
clear();

console.log('\n13. Printing');
clear(); act('print', { kind: 'pcard', id: 'k-when' });
sh = sheetHTML();
check(/Second card/.test(sh) && /Rev 1\/19\/26/.test(sh), 'the sheet names the card, with its revision (changed today)');
check(/Draft tag/.test(sh) && /isn’t approved/.test(sh), '…and says it prints with a Draft tag until it’s approved');
check(!/id="pr-blank"/.test(sh), 'a two-sided card has no blank back to ask about');
clear(); act('print', { kind: 'pcard', id: 'k-start' });
check(/id="pr-blank"/.test(sheetHTML()), 'a one-sided one offers a blank back for a two-sided printer');
mk('print-root').innerHTML = ''; mk('pr-where').value = ''; mk('pr-blank').checked = false;
const logged0 = L().printed.length;
act('print-go', { kind: 'pcard', id: 'k-when' });
let pr = mk('print-root').innerHTML;
check(count(pr, /<section class="pk-page/g) === 2 && order(pr, 'data-side="front"', 'data-side="back"'), 'a two-sided card prints its front, then its back');
check(count(pr, /class="pk-tag draft"/g) === 2 && !/class="pk-fold/.test(pr), 'each page has a Draft tag, and no fold lines');
check(/Rev 1\/19\/26/.test(pr) && /Second card/.test(pr), 'each page carries the card’s name and revision');
{
  // A card with no date at all (a hand-made file) prints no revision, rather than a made-up one.
  const pp = await import(path.join(dir, 'js/packetpages.js'));
  const bare = JSON.parse(JSON.stringify(pk.card('k-start'))); delete bare.updated; delete bare.approval;
  const html = pp.pageHTML(bare, 'front', {});
  check(/class="pk-stamp"/.test(html) && !/Rev/.test(html) && !/NaN|undefined/.test(html), 'a card with no date prints no revision (and no “NaN”)');
}
check(L().printed.length === logged0, 'with no “where”, nothing is logged');
mk('print-root').innerHTML = ''; mk('pr-where').value = 'Binder'; mk('pr-blank').checked = false;
act('print-go', { kind: 'pcard', id: 'k-start' });
pr = mk('print-root').innerHTML;
check(count(pr, /<section class="pk-page/g) === 1 && !/pk-page blank/.test(pr), 'a one-sided card prints just its front');
let rec = L().printed[L().printed.length - 1];
check(L().printed.length === logged0 + 1 && rec.what === 'pcard' && rec.ref === 'k-start' && rec.where === 'Binder' && rec.rev === '2026-01-19' && rec.label === 'Starter card', 'a “where” logs the card on its own, with the revision printed');
mk('print-root').innerHTML = ''; mk('pr-blank').checked = true; mk('pr-where').value = '';
act('print-go', { kind: 'pcard', id: 'k-start' });
pr = mk('print-root').innerHTML;
check(count(pr, /<section class="pk-page/g) === 2 && order(pr, 'data-side="front"', 'pk-page blank'), 'with the box ticked, a blank back follows');
// The whole packet.
clear(); act('print', { kind: 'packet' });
sh = sheetHTML();
check(/Training packet/.test(sh) && /Card 3[^<]*isn’t in this print/.test(sh), 'the packet sheet says why Card 3 isn’t in it');
mk('print-root').innerHTML = ''; mk('pr-where').value = 'Wall'; mk('pr-blank').checked = true;
const n0 = L().printed.length;
act('print-go', { kind: 'packet' });
pr = mk('print-root').innerHTML;
check(count(pr, /<section class="pk-page/g) === 4 && order(pr, 'data-card="k-start"', 'pk-page blank', 'data-card="k-when" data-side="front"', 'data-card="k-when" data-side="back"'), 'in card order: each card’s front, then its back (or a blank one), so a two-sided printer keeps them paired');
check(!/c3-page/.test(pr), 'no allergen card pages yet');
const logs = L().printed.slice(n0);
check(logs.length === 2 && logs.every((x) => x.what === 'pcard' && x.where === 'Wall') && logs[0].ref === 'k-start' && logs[1].ref === 'k-when', 'each card is logged on its own, not one entry for the packet');
mk('print-root').innerHTML = ''; mk('pr-where').value = ''; mk('pr-blank').checked = false;
act('print-go', { kind: 'packet' });
pr = mk('print-root').innerHTML;
check(count(pr, /<section class="pk-page/g) === 3 && !/pk-page blank/.test(pr), 'without the box, no blank pages');
// Stale copies.
const reck = L().printed.find((x) => x.ref === 'k-when'), recs = L().printed.find((x) => x.ref === 'k-start');
check(isStale(reck).stale === false && isStale(recs).stale === false, 'copies just printed are current');
edit('packet', (d) => { pk.setField(d, 'b-p-look', 'action', 'check the ticket and fix it.'); });
check(isStale(reck).stale === false, 'a change today, to a card printed today, is still the same revision (revisions are by day)');
reck.rev = '2026-01-12';
check(isStale(reck).stale === true && isStale(recs).stale === false, 'a card changed since its copy went out is flagged, and only that card');
pk.approve('k-start', 'Sam', '2026-01-25');
check(isStale(recs).stale === true, 'approving a card also dates it (a card’s revision is its latest change or approval): the Draft copies on the wall are out of date');
check(isStale({ what: 'pcard', ref: 'nope', rev: '2026-01-01' }).gone === true, 'a card that’s gone says gone');
v = await go('#more/printed');
check(/Starter card/.test(v) && /Second card/.test(v) && /Binder|Wall/.test(v), 'More → Printed copies lists them');
// Approved pages.
mk('print-root').innerHTML = ''; mk('pr-where').value = ''; mk('pr-blank').checked = false;
act('print-go', { kind: 'pcard', id: 'k-start' });
pr = mk('print-root').innerHTML;
check(/Approved by Sam, 1\/25\/26/.test(pr) && !/class="pk-tag draft"/.test(pr), 'an approved card prints its approval, and no Draft tag');
pk.unapprove('k-start');
// Card 3.
S.menu.local.schema = 1;
mk('print-root').innerHTML = ''; mk('pr-where').value = ''; act('print-go', { kind: 'packet' });
check(!/c3-page/.test(mk('print-root').innerHTML), 'schema 1: the allergen card isn’t printed with the packet');
S.menu.local.schema = 2;
clear(); act('print', { kind: 'packet' });
check(/Card 3/.test(sheetHTML()) && !/isn’t in this print/.test(sheetHTML()), 'schema 2: the sheet says Card 3 is in it');
mk('print-root').innerHTML = ''; mk('pr-where').value = 'Wall'; mk('pr-blank').checked = false;
const n1 = L().printed.length;
act('print-go', { kind: 'packet' });
pr = mk('print-root').innerHTML;
check(count(pr, /<section class="c3-page" data-page="(front|back)"/g) === 2 && order(pr, 'data-card="k-when" data-side="back"', 'data-page="front"', 'data-page="back"') && !/data-page="LD"|data-page="B"/.test(pr), 'the allergen card’s front and back follow Card 2, and its menu pages stay on its own print');
check(L().printed.length === n1 + 3 && L().printed.slice(n1).map((x) => x.what).join() === 'pcard,pcard,card3', 'the packet logs each card on its own, and the allergen card too (so its copy can go out of date)');
check(/Reading the menu pages/.test(pr) && /class="c3-dbox veg yes"/.test(pr) && /<span class="c3-dlab gf">GLUTEN-FREE<\/span>/.test(pr) && /class="c3-rulebox"/.test(pr), 'the allergen card in the packet is the redesign: its front reads the diet boxes, its back the three rules');
v = await go('#book/packet');
check(!/isn’t in the printed packet/.test(v) && /Card 3/.test(v), 'and Book → Packet stops saying it’s missing');
S.menu.local.schema = 1;
clear(); act('print', { kind: 'pcard', id: 'nope' });
check(sheetHTML() === '' && /Nothing to print/.test(toastText()), '…and the print sheet says so');

console.log('\n14. Follow-ups: blanks in the packet’s words');
v = await go('#lead');
check(/data-act="pk-blank" data-card="k-start" data-id="a-pour"/.test(v) && /Packet/.test(v) && /how full\?/.test(v), 'a [blank] in a block is listed, with the card and the block, and a tap opens it');
clear(); act('pk-blank', { card: 'k-start', id: 'a-pour' });
check(/data-pkf="items"|data-pkl="items"/.test(sheetHTML()) && /how full\?/.test(sheetHTML()) && /data-act="pk-save"/.test(sheetHTML()), '…in its editor');
S.settings.perm.train = { push: false };
clear(); act('pk-blank', { card: 'k-start', id: 'a-pour' });
check(!/pk-save/.test(sheetHTML()) && /View only/.test(toastText()), 'on a view-only key it won’t open');
S.settings.perm.train = { push: true };
edit('packet', (d) => { pk.setField(d, 'k-start', 'eyebrow', 'Sample · [which one?]'); });
v = await go('#lead');
check(/data-act="pk-blank" data-card="k-start" data-id="k-start"/.test(v), 'a blank in a card’s own name or eyebrow is listed under the card');
clear(); act('pk-blank', { card: 'k-start', id: 'k-start' });
check(/data-pkf="eyebrow"/.test(sheetHTML()), '…and opens the card’s own editor');
edit('packet', (d) => { pk.setField(d, 'k-start', 'eyebrow', 'Sample · Pocket card'); });
check(!/pk-blank" data-card="k-start" data-id="k-start"/.test(await go('#lead')), 'filled in, it leaves the list');

T.done();
