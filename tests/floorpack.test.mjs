// The floor pack (js/floorpack.js): the file a lead's phone makes for the team's phones, holding what a shift
// needs and nothing that names anyone, and the staff mode a phone that opens one runs in. First the privacy
// test: a phone with a marker in every place a name can live makes a pack, and no marker may be anywhere in
// it. Then what a pack holds, reading one (a bad file changes nothing), which phones open one, a staff phone
// (no GitHub, no keys, no backups, no editors), the print log, approvals and the kitchen's check travelling as
// dates only, "See it as staff" writing nothing, and Now on a staff phone. All made up: the sample data in
// tests/fixtures. run-all runs this in three time zones.
import path from 'node:path';
import { makePhone, outDir, checker } from './lib/phone.mjs';
import { fullPhone, invPhone, fixture } from './lib/fixtures.mjs';

const T = checker();
const check = T.check;
const OUT = outDir();

/* A fixed clock: Monday 19 January 2026, 6:30am on the phone's own calendar. at() moves it. */
const RealDate = Date;
let NOW = new RealDate(2026, 0, 19, 6, 30).getTime();
const at = (h, m, d = 19) => { NOW = new RealDate(2026, 0, d, h, m).getTime(); };
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };
const day = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

/* ---------- browser stubs ---------- */
const el = () => ({ classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, style: {}, setAttribute() {}, removeAttribute() {}, remove() {}, querySelector: () => null, closest: () => null, appendChild() {}, innerHTML: '', textContent: '', value: '' });
const toastEl = el();
globalThis.window = globalThis;
globalThis.document = { querySelector: (s) => (s === '#toast' ? toastEl : null), querySelectorAll: () => [], getElementById: () => null, createElement: el, body: el(), head: el(), activeElement: null, contains: () => false, addEventListener() {} };
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', platform: 'Linux', maxTouchPoints: 0, onLine: true, storage: null } });
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
globalThis.location = { hash: '' };
// Every call to GitHub is noted. None of them is answered: a staff phone must not even ask.
const calls = [];
const offline = async (url, o = {}) => { calls.push((o.method || 'GET') + ' ' + url); throw new TypeError('offline'); };
globalThis.fetch = offline;
let answer = false;
const asked = [];
globalThis.confirm = (q) => { asked.push(String(q)); return answer; };
const kept = [];
const store = (name) => ({ setItem: (k, v) => kept.push(name + ' ' + k + '=' + v), getItem: () => null, removeItem() {}, clear() {}, key: () => null, length: 0 });
globalThis.localStorage = store('localStorage'); globalThis.sessionStorage = store('sessionStorage');

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const copy = (o) => JSON.parse(JSON.stringify(o));
const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v));
const deepEq = (a, b) => canon(a) === canon(b);
const deep = (node, fn) => { if (Array.isArray(node)) node.forEach((x) => deep(x, fn)); else if (node && typeof node === 'object') { fn(node); for (const v of Object.values(node)) deep(v, fn); } };
const KEYS = ['book', 'inv', 'state', 'counts', 'plans', 'menu', 'side', 'packet', 'count', 'day', 'shift', 'floor', 'trainees', 'priv', 'msgs', 'settings', 'conflicts', 'pack'];
const toast = () => toastEl.textContent;

/* A phone: its own copy of the app's modules, with storage at globalThis.__mem_<name>. */
async function phone(name, mem) {
  const dir = makePhone(name, OUT);
  if (mem !== undefined) globalThis['__mem_' + name] = mem;
  const imp = (f) => import(path.join(dir, 'js', f));
  const P = { name, dir, mem: () => globalThis['__mem_' + name], writes: () => globalThis['__writes_' + name] || [] };
  P.st = await imp('state.js'); P.sy = await imp('sync.js'); P.mode = await imp('mode.js'); P.app = (await imp('app.js')).app;
  P.more = await imp('views/more.js'); P.pr = await imp('print.js'); P.td = await imp('today.js'); P.packet = await imp('packet.js');
  P.c3 = await imp('card3.js'); P.pages = await imp('card3pages.js');
  try { P.fp = await imp('floorpack.js'); } catch (e) { P.fp = null; P.fpError = e; }
  await P.st.load();
  P.S = P.st.S;
  return P;
}
/* Everything a phone holds: its storage and, key by key, what's in memory. */
const whole = (P) => canon({ mem: P.mem(), S: Object.fromEntries(KEYS.map((k) => [k, P.S[k]])) });
const settled = async (P) => { await P.st.flush(); await wait(200); };

/* The made-up phone a lead would have: approvals and the kitchen's check recorded, an Expo list, a Lead / PIC
   list (picked out by its role's name, whatever its id) and a PIC one. */
function leadPhone(extra) {
  const seed = fullPhone({ clash: false });
  const b = seed.book.local;
  b.roles.push({ id: 'r-x', name: 'Lead / PIC' }, { id: 'r-y', name: 'pic on duty' }, { id: 'expo', name: 'Expo' });
  b.lists.push({ id: 'l-pic', name: 'Lead and PIC', role: 'r-x', byBlock: true, updated: '2026-01-15' }, { id: 'l-pod', name: 'PIC jobs', role: 'r-y', blocks: ['open'], updated: '2026-01-15' }, { id: 'l-expo', name: 'Expo', role: 'expo', byBlock: true, updated: '2026-01-15' });
  b.tasks.push({ id: 'i-pic', list: 'l-pic', block: 'open', text: 'Walk the room', updated: '2026-01-15' }, { id: 'i-pod', list: 'l-pod', text: 'Check the log', updated: '2026-01-15' }, { id: 'i-expo', list: 'l-expo', block: 'lunch', text: 'Expo window wiped', updated: '2026-01-15' });
  if (extra) extra(seed);
  seed.book.base = copy(b);
  return seed;
}
const approveAll = (P, who = 'Sam', checker = 'Chef') => {
  P.packet.approve('k-start', who, '2026-01-12');
  P.c3.setStamp(P.S.menu.local, checker, '2026-01-13', 'AA');
};

/* ======================================================================== */
console.log('\n1. The privacy test: a phone with a name in every place one can live makes a pack (' + (process.env.TZ || 'local') + ')');
const markers = [];
const mark = (place) => { const m = 'ZQ' + (markers.length + 1) + 'QZ'; markers.push([place, m]); return m; };
const seed = leadPhone((s) => {
  const b = s.book.local;
  // The book's people list, links, training skills, the chat app's and POS's names, outlets, its subtitle.
  b.people = [mark('the book’s people list')];
  b.links = [{ id: 'l1', label: mark('a link’s label'), url: 'https://example.com/' + mark('a link’s address') }];
  b.training.forEach((k) => { k.text += ' ' + mark('a training skill'); });
  b.messaging = mark('the chat app’s name');
  b.posName = mark('the POS name');
  b.outlets = [mark('an outlet')];
  b.subtitle = mark('the book’s subtitle');
  // The Lead / PIC lists: the sample's Lead list, one under Lead / PIC, one under PIC on duty.
  const lead = b.lists.find((l) => l.role === 'lead');
  lead.name += ' ' + mark('a Lead list’s name'); lead.note = mark('a Lead list’s note');
  b.tasks.filter((t) => t.list === lead.id).forEach((t) => { t.text += ' ' + mark('a Lead list’s item'); });
  b.roles.find((r) => r.id === 'lead').name += ' ' + mark('the Lead role’s name');
  b.lists.find((l) => l.id === 'l-pic').note = mark('a Lead / PIC list’s note');
  b.tasks.find((t) => t.id === 'i-pic').text += ' ' + mark('a Lead / PIC list’s item');
  b.tasks.find((t) => t.id === 'i-pod').text += ' ' + mark('a PIC list’s item');
  // Drafts: a How-to card and a checklist.
  const dc = b.cards.find((c) => c.draft); dc.title += ' ' + mark('a draft card'); dc.steps.push(mark('a draft card’s step'));
  // Words that are an object instead (a hand edit): only plain words, numbers and yes/no are ever copied.
  b.cards.find((c) => c.id === 'spill').why = { name: mark('an object where a card’s words go') };
  s.side.local.tasks[0].note = [mark('a list where a task’s note goes')];
  const dl = b.lists.find((l) => l.draft); dl.name += ' ' + mark('a draft list');
  b.tasks.filter((t) => t.list === dl.id).forEach((t) => { t.text += ' ' + mark('a draft list’s item'); });
  // Private cards and the staffing plan (phone only), and a checklist item that links to a private card.
  s.priv = { staffPlan: { note: mark('the staffing plan'), days: [{ who: mark('a name on the staffing plan') }] }, cards: [{ id: 'pc-1', title: mark('a private card'), why: mark('a private card’s words'), steps: [], updated: '2026-01-15' }] };
  b.tasks.push({ id: 'i-priv', list: 'opening', text: 'Read the card', card: 'pc-1', updated: '2026-01-15' });
  // Sidework's lineups.
  s.side.local.lineups.forEach((l) => { l.name += ' ' + mark('a lineup'); });
  // Floor plan versions not in use.
  const pl = s.plans.local;
  pl.versions.filter((v) => v.id !== pl.live).forEach((v) => { v.name += ' ' + mark('a floor plan version not in use'); v.note = mark('the note on a version not in use'); (v.rooms || []).forEach((r) => { r.name += ' ' + mark('a room in a version not in use'); }); });
  // The phone's own: Crew, trainees and sign-offs, follow-ups, wins, printed copies, messages, shift notes,
  // counts and inventory, clash notes, and the settings (a name, remembered names, the keys).
  s.floor.people.forEach((p) => { p.name = mark('a name on the Crew board'); p.station += ' ' + mark('a Crew station'); });
  s.trainees.forEach((t) => { t.name = mark('a trainee'); t.signoffs = { 'k-calls': '2026-01-17', [mark('a sign-off')]: '2026-01-18' }; });
  s.state.local.follow.forEach((f) => { f.text += ' ' + mark('a follow-up'); f.to = mark('who a follow-up is for'); });
  s.state.local.wins = [{ id: 'w1', text: mark('a win'), date: '2026-01-17', updated: '2026-01-17' }];
  s.state.local.printed.forEach((p) => { p.where = mark('where a printed copy went'); });
  s.msgs = { incident: { what: mark('a message draft') } };
  s.shift.notes.forEach((n) => { n.text += ' ' + mark('a shift note'); });
  s.shift.held = [{ key: '2026-01-18|PM', notes: [{ id: 'nh', t: '18:00', tag: 'resident', text: mark('an earlier shift note') }], f: {}, sentAt: null }];
  s.counts.local.history.forEach((h) => { h.by = mark('who saved a count'); if (h.order) h.order.placedBy = mark('who placed an order'); });
  s.inv.local.lines.forEach((l) => { l.by = mark('who changed an inventory line'); if (l.flag) l.flag.by = mark('who flagged a line'); });
  s.count.by = mark('who is counting');
  s.conflicts = [{ id: 'cf', key: 'book', file: 'book.json', at: '2026-01-18T10:00:00Z', review: false, who: mark('a clash note’s name'), path: '.cards[x].title', kept: 'phone', ours: mark('a clash note'), theirs: '' }];
  Object.assign(s.settings, { name: mark('the name this phone signs with'), initials: '', floorNames: [mark('a remembered staff name')], token: mark('the Floor key'), invToken: mark('the Inventory key'), trainToken: mark('the Training key') });
  // Every `by`, and a field the app doesn't know yet, on every object in the five parts a pack is made from.
  for (const [k, label] of [['book', 'the book'], ['side', 'sidework'], ['plans', 'the floor plans'], ['packet', 'the packet'], ['menu', 'the allergen card']]) {
    const u = mark('a field the app doesn’t know yet, in ' + label), by = mark('a by, in ' + label);
    deep(s[k].local, (o) => { o.extra = u; o.by = by; });
  }
});
const Mk = await phone('Mk', seed);
check(!!Mk.fp, 'js/floorpack.js loads' + (Mk.fp ? '' : ': ' + (Mk.fpError && Mk.fpError.message)));
if (!Mk.fp) T.done();
// Approvals and the kitchen's check, with names: the approver, who recorded it, the checker, an earlier checker.
Mk.packet.approve('k-start', mark('who approved a card'), '2026-01-12');
Mk.S.packet.local.cards.find((c) => c.id === 'k-start').approval.by = mark('who recorded an approval');
Mk.c3.setStamp(Mk.S.menu.local, mark('the kitchen’s checker'), '2026-01-13', mark('who recorded the kitchen’s check'));
Mk.S.menu.local.checkedBefore = { name: mark('an earlier kitchen checker'), date: '2026-01-02' };
check(Mk.packet.isApproved('k-start') && Mk.c3.isChecked(Mk.S.menu.local), '(the approval and the kitchen’s check hold, names and all)');
const made1 = Mk.fp.makePack();
const text1 = JSON.stringify(made1);
for (const [place, m] of markers) check(!text1.includes(m), 'not in the pack: ' + place);
check(made1.parts.book.cards.some((c) => c.title === 'Setting a table') && made1.parts.book.lists.some((l) => l.name === 'Expo') && made1.parts.side.procedures.some((p) => p.name === 'Opening') &&
  made1.parts.plans.versions.length === 1 && made1.parts.plans.versions[0].rooms.some((r) => r.name === 'Main room') && made1.parts.packet.cards.length === 2 && !!made1.parts.menu && made1.parts.menu.rows.length === seed.menu.local.rows.length,
'…and the pack isn’t empty: How-to cards, the Expo list, sidework, the floor plan in use, the packet, and the checked allergen card');
check(made1.checks.packet.some((x) => x.card === 'k-start' && x.date === '2026-01-12') && !!made1.checks.menu && made1.checks.menu.date === '2026-01-13', 'the approval and the kitchen’s check travel, as dates');
const St0 = await phone('Clean', {});
const opened = St0.fp.loadPack(copy(made1));
await settled(St0);
const held0 = JSON.stringify(St0.mem());
check(opened.ok && markers.every(([, m]) => !held0.includes(m)), 'a phone that opens it holds none of them either' + (opened.ok ? '' : ': ' + opened.error));
// An allergen card the kitchen hasn't checked: its words carry markers, and it stays out whole.
delete Mk.S.menu.local.stamp;
Mk.S.menu.local.rows.forEach((r) => { r.name += ' ' + mark('a dish on a card the kitchen hasn’t checked'); });
Mk.S.menu.local.kitchen.forEach((k) => { k.title = mark('shared equipment on an unchecked card'); });
Mk.S.menu.local.card.title = mark('the title of an unchecked card');
const made2 = Mk.fp.makePack(), text2 = JSON.stringify(made2);
check(!('menu' in made2.parts) && made2.checks.menu === null, 'an allergen card the kitchen hasn’t checked stays out of the pack');
check(markers.every(([, m]) => !text2.includes(m)), '…and none of its words, nor any other marker, is in that pack');

/* ======================================================================== */
console.log('\n2. What a pack holds (D2)');
at(6, 30);
const Fp = await phone('Fp', leadPhone());
approveAll(Fp);
const src = copy({ book: Fp.S.book.local, side: Fp.S.side.local, plans: Fp.S.plans.local, packet: Fp.S.packet.local, menu: Fp.S.menu.local });
const pk1 = Fp.fp.makePack(new Date(2026, 0, 19, 6, 30));
check(Object.keys(pk1).join() === 'type,schema,id,made,rev,parts,checks,counts' && pk1.type === Fp.fp.PACK_TYPE && pk1.type === 'the-sheet-floor-pack' && pk1.schema === 1, 'a pack is { type: the-sheet-floor-pack, schema 1, id, made, rev, parts, checks, counts }');
check(typeof pk1.id === 'string' && pk1.id.length > 4 && pk1.made === new RealDate(2026, 0, 19, 6, 30).toISOString(), 'its id, and when it was made (' + pk1.made + ')');
check(Object.keys(pk1.parts).join() === 'book,side,plans,packet,menu', 'its parts: the book, sidework, the floor plans, the packet, and the allergen card (checked)');
check(pk1.rev === '2026-01-19', 'rev: the newest change in what it’s made from (the approval recorded today): ' + pk1.rev);
const pb = pk1.parts.book;
check(pb.cards.map((c) => c.id).join() === 'opening-solo,set-table,safety-calls,spill', 'How-to: every card but the draft');
check(pb.lists.map((l) => l.id).join() === 'opening,side-work,standards,l-expo', 'checklists: drafts left out, and every list of a role named Lead or PIC (the sample’s Lead, Lead / PIC, pic on duty); Expo and the standards list stay');
check(pb.roles.map((r) => r.id).join() === 'floor,expo' && pb.cats.map((c) => c.id).join() === 'basics,safety,service', 'roles without the Lead and PIC ones; the categories its cards use');
check(pb.tasks.map((t) => t.id).join() === 't1,t2,t3,t4,t5,t6,t7,t8,i-expo', 'checklist items: only those of the lists in it');
check(pb.assignments.length === 5 && pb.assignments.find((a) => a.id === 'a5').by === true && pb.assignments.filter((a) => 'by' in a).length === 1, 'the jobs, all of them; a job’s “by” (a deadline: “by 8:00p”) travels as yes, never as words');
check(pb.assignments.find((a) => a.id === 'a1').card === 'opening-solo' && !('card' in pb.assignments.find((a) => a.id === 'a5')), 'a job’s How-to card goes with it, unless the card is a draft left out');
check(pb.day.blocks.length === 5 && pb.day.end === '21:00' && pb.day.pmStart === '13:00', 'the day’s blocks');
check(deepEq([pb.people, pb.links, pb.training, pb.outlets, pb.messaging, pb.posName], [[], [], [], [], '', '']), 'no people list, links, skills, outlets, chat app or POS name: they’re there, empty, so today’s screens still draw');
const strip = (o, keys = ['by']) => { const c = copy(o); deep(c, (x) => { for (const k of keys) delete x[k]; }); return c; };
check(deepEq(pb.cards[1], strip(src.book.cards.find((c) => c.id === 'set-table'), ['by', 'draft'])), 'a card comes over word for word');
const ps = pk1.parts.side;
check(ps.positions.length === 6 && ps.procedures.length === 4 && ps.procedures.filter((p) => p.draft).length === 3 && ps.tasks.length === 12 && deepEq(ps.lineups, []), 'sidework: positions, procedures (drafts too, as Now shows them) and tasks; no lineups');
check(deepEq(ps.tasks, strip(src.side.tasks)) && deepEq(ps.procedures, strip(src.side.procedures)) && deepEq(ps.positions, strip(src.side.positions)), '…each word for word, without who changed it');
const pp = pk1.parts.plans;
check(pp.live === 'v-now' && pp.versions.length === 1 && pp.versions[0].id === 'v-now' && deepEq(pp.versions[0].rooms, strip(src.plans.versions.find((v) => v.id === 'v-now').rooms)), 'floor plans: only the version in use, room for room');
const pkt = pk1.parts.packet;
check(pkt.cards.length === 2 && pkt.cards.every((c) => !('approval' in c)) && deepEq(Fp.packet.cards(pkt).map((c) => strip(c, ['by', 'approval', 'updated'])), Fp.packet.cards(src.packet).map((c) => strip(c, ['by', 'approval', 'updated']))), 'the packet: every card, block for block, with no approval on it');
const pm = pk1.parts.menu;
check(!('stamp' in pm) && !('checkedBefore' in pm), 'the allergen card, with no stamp and no earlier checker');
const plainSrc = copy(src.menu); delete plainSrc.stamp; delete plainSrc.checkedBefore;
check(deepEq(strip(Fp.c3.rowsOf(pm)), strip(Fp.c3.rowsOf(plainSrc))) && deepEq(Fp.c3.kitchenOf(pm), Fp.c3.kitchenOf(plainSrc)) && deepEq(Fp.c3.cardOf(pm), Fp.c3.cardOf(plainSrc)) && deepEq(Fp.c3.guideOf(pm), Fp.c3.guideOf(plainSrc)) && Fp.c3.ALLERGENS.every((a) => deepEq(Fp.c3.notesOf(pm, a.id), Fp.c3.notesOf(plainSrc, a.id))), '…every row, allergen, diet box, piece of shared equipment, note and word as the card has them');
check(Fp.pages.allPages(pm) === Fp.pages.allPages(plainSrc) && ['front', 'back', 'B', 'L', 'D'].every((id) => Fp.pages.pageHTML(pm, id) === Fp.pages.pageHTML(plainSrc, id)), '…so all five pages come out exactly as on the lead’s phone');
check(deepEq(pk1.counts, { side: { positions: 6, procedures: 4, tasks: 12 }, day: { blocks: 5, jobs: 5 }, howto: { cards: 4, cats: 3, left: 1 }, lists: { lists: 4, items: 9, left: 4 }, plans: { live: true, version: 'Current layout', rooms: src.plans.versions.find((v) => v.id === 'v-now').rooms.length }, packet: [{ id: 'k-start', name: 'Starter card', approved: '2026-01-12' }, { id: 'k-when', name: 'Second card', approved: '' }], menu: { in: true, checked: '2026-01-13', rows: src.menu.rows.length } }), 'counts, for More → Floor pack: ' + JSON.stringify(pk1.counts));
check(deepEq(pk1.checks, { packet: [{ card: 'k-start', date: '2026-01-12', hash: Fp.packet.fingerprint(pkt.cards[0]) }], menu: { date: '2026-01-13', hash: Fp.c3.fingerprint(pm) } }), 'checks: the approval and the kitchen’s check as dates, each tied to the words in the pack');
check(Fp.fp.makePack().id !== pk1.id, 'every pack has an id of its own');
const plans0 = Fp.S.plans.local; Fp.S.plans.local = Object.assign(copy(plans0), { live: null });
check(Fp.fp.makePack().parts.plans.versions.length === 0 && deepEq(Fp.fp.makePack().counts.plans, { live: false, version: '', rooms: 0 }), 'with no floor plan version in use, the pack has none');
Fp.S.plans.local = plans0;
check(Fp.fp.isLeadRole('r', [{ id: 'r', name: 'Lead' }]) && ['Lead / PIC', 'lead server', 'PIC', 'pic on duty', '  Leadership'].every((n) => Fp.fp.isLeadRole('r', [{ id: 'r', name: n }])) && !['Server', 'Expo', 'Floor lead', 'Host'].some((n) => Fp.fp.isLeadRole('r', [{ id: 'r', name: n }])), 'a lead role is one whose name starts with Lead or PIC, in any case');
check(Fp.fp.isLeadRole('pic', []) && Fp.fp.isLeadRole('lead', []) && !Fp.fp.isLeadRole('floor', []) && !Fp.fp.isLeadRole('', []), '…and a role the book doesn’t name goes by its id');

/* ======================================================================== */
console.log('\n3. Reading a pack: a good one round-trips, a bad one changes nothing');
const St = await phone('St', {});
const r1 = St.fp.readPack(copy(pk1));
check(r1.ok && deepEq(r1.pack.parts, pk1.parts) && deepEq(r1.pack.checks, pk1.checks) && r1.pack.id === pk1.id && r1.pack.made === pk1.made && r1.pack.rev === pk1.rev, 'a pack reads back exactly as it was made' + (r1.ok ? '' : ': ' + r1.error));
check(r1.ok && deepEq(r1.counts, Object.assign(copy(pk1.counts), { howto: Object.assign({}, pk1.counts.howto, { left: 0 }), lists: Object.assign({}, pk1.counts.lists, { left: 0 }) })), '…with its counts worked out again from what’s in it (what was left out is only known where it was made)');
check(St.fp.isPackFile(pk1) && !St.fp.isPackFile(fixture('packet.json')) && !St.fp.isPackFile(fixture('book.json')) && !St.fp.isPackFile(null), 'a floor pack is known by its type');
const bad = (what, fn, want) => { const p = copy(pk1); fn(p); return [what, p, want]; };
const BAD = [
  bad('another kind of file', (p) => { p.type = 'the-sheet-packet'; }),
  bad('a newer schema', (p) => { p.schema = 2; }, /newer version of the app.*update/i),
  bad('a schema the app doesn’t know', (p) => { p.schema = 'one'; }),
  bad('something a pack doesn’t hold', (p) => { p.notes = 'x'; }),
  bad('no id', (p) => { p.id = ''; }),
  bad('no time it was made', (p) => { p.made = 'last week'; }),
  bad('a revision that isn’t a date', (p) => { p.rev = 'new'; }),
  bad('no parts', (p) => { delete p.parts; }),
  bad('no book', (p) => { delete p.parts.book; }),
  bad('a part the app doesn’t use', (p) => { p.parts.inv = { lines: [] }; }),
  bad('the book’s cards not a list', (p) => { p.parts.book.cards = { a: 1 }; }),
  bad('a card with no id', (p) => { p.parts.book.cards[0].id = 7; }),
  bad('a checklist that isn’t readable', (p) => { p.parts.book.lists[1] = 'Opening'; }),
  bad('sidework tasks not a list', (p) => { p.parts.side.tasks = 'tasks'; }),
  bad('a floor plan version that isn’t readable', (p) => { p.parts.plans.versions = ['v']; }),
  bad('a packet card with no sides', (p) => { p.parts.packet.cards[0].sides = 'front'; }),
  bad('allergen rows not a list', (p) => { p.parts.menu.rows = {}; })
];
check(BAD.every(([, p]) => !St.fp.readPack(p).ok) && !St.fp.readPack(null).ok && !St.fp.readPack('pack').ok, 'readPack says no to each of ' + BAD.length + ' broken packs, without throwing');
check(/newer version/i.test(St.fp.readPack(BAD[1][1]).error), 'a newer schema says to update the app: “' + St.fp.readPack(BAD[1][1]).error + '”');
await settled(St);
let w0 = whole(St);
for (const [what, p, want] of BAD) {
  toastEl.textContent = '';
  await St.more.importText(JSON.stringify(p));
  check(whole(St) === w0 && !St.st.hasPack() && toast() && (!want || want.test(toast())), 'Import a file, ' + what + ': nothing changes (“' + toast() + '”)');
}
check(!St.fp.loadPack(BAD[0][1]).ok && !St.fp.loadPack(BAD[10][1]).ok && whole(St) === w0, 'loadPack itself refuses them too');
toastEl.textContent = '';
await St.more.importText('{"type":"the-sheet-floor-pack",');
check(whole(St) === w0 && /JSON/.test(toast()), 'a file cut short: nothing changes');

/* ======================================================================== */
console.log('\n4. Which phones open one (D8)');
const Iv = await phone('Iv', invPhone());
const Nk = await phone('Nk', { settings: { trainOwner: 'team', trainRepo: 'training', trainToken: 'tok3', trainBranch: 'main', setupDone: true } });
for (const [P, what, re] of [[Fp, 'a phone with the full book', /See it as staff/], [Iv, 'a count-only phone', /counting/i], [Nk, 'a phone with a GitHub key and no book', /key/i]]) {
  await settled(P);
  const w = whole(P);
  toastEl.textContent = '';
  await P.more.importText(JSON.stringify(pk1));
  check(whole(P) === w && re.test(toast()) && !P.st.hasPack(), what + ' refuses it, and nothing changes (“' + toast() + '”)');
  check(!P.fp.loadPack(copy(pk1)).ok && whole(P) === w, '…and so does loadPack');
}
check(Fp.fp.packRefusal() && Iv.fp.packRefusal() && Nk.fp.packRefusal() && St.fp.packRefusal() === '', 'packRefusal() says why, or nothing on a phone that can open one');
toastEl.textContent = '';
await Fp.more.importText(JSON.stringify(BAD[1][1]));
check(/See it as staff/.test(toast()), 'a full phone says why first, whatever is in the file');
const Hf = await phone('Hf', { plans: { base: null, local: fixture('floorplans.json'), sha: null }, settings: { setupDone: true } });
answer = false; asked.length = 0;
await settled(Hf);
const hw = whole(Hf);
await Hf.more.importText(JSON.stringify(pk1));
check(asked.length === 1 && /replaces the floor plans/i.test(asked[0]) && whole(Hf) === hw, 'a phone that isn’t set up but holds floor plans asks before the pack replaces them; no changes nothing (“' + asked[0] + '”)');
answer = true;
await Hf.more.importText(JSON.stringify(pk1));
answer = false;
check(Hf.sy.appMode() === 'staff' && deepEq(Hf.S.plans.local, pk1.parts.plans), '…yes opens it');
toastEl.textContent = ''; asked.length = 0;
await St.more.importText(JSON.stringify(pk1));
await settled(St);
check(St.st.hasPack() && St.sy.appMode() === 'staff' && /opened/i.test(toast()) && asked.length === 0, 'a phone that isn’t set up opens it with no questions, and runs as a staff phone (“' + toast() + '”)');
check(deepEq(St.fp.packOnPhone(), { id: pk1.id, made: pk1.made, rev: pk1.rev }) && deepEq(St.mem().pack.checks, pk1.checks), 'packOnPhone(): its id, when it was made and its revision; the record is stored with the dates');
check(['book', 'side', 'plans', 'packet', 'menu'].every((k) => deepEq(St.S[k].local, pk1.parts[k]) && St.S[k].base === null && !St.S[k].sha && deepEq(St.mem()[k].local, pk1.parts[k])), 'its parts are this phone’s copies, with no connection, saved to its storage');
check(St.st.hasBook() && St.sy.appMode() === 'staff' && !St.mode.canSetup() && St.mode.setSetup(true) === false && !St.mode.setupOn(), 'staff mode is worked out before full (its book is there), and setup mode can’t turn on');
globalThis.__mem_St2 = globalThis.__mem_St;
const St2 = await phone('St2');
check(St2.sy.appMode() === 'staff' && deepEq(St2.fp.packOnPhone(), St.fp.packOnPhone()) && deepEq(St2.fp.packApproval('k-start'), { date: '2026-01-12' }), 'opened again (a reload, the app closed and reopened), it’s still a staff phone with the same pack');

/* ======================================================================== */
console.log('\n5. A staff phone: no GitHub, no keys, no backups');
Object.assign(St.S.settings, { owner: 'owner', repo: 'book', token: 'tok', invOwner: 'team', invRepo: 'inventory', invToken: 'tok2', trainOwner: 'team', trainRepo: 'training', trainToken: 'tok3' }); // as if keys got on to it
let c0 = calls.length;
const rep = await St.sy.syncAll();
check(rep && rep.off === 'staff' && !rep.errors.length && !rep.pushed.length && !rep.pulled.length && calls.length === c0, 'syncAll does nothing on a staff phone, keys or no keys');
for (const why of ['open', 'save', 'online']) St.sy.autoSync(why, 0);
await wait(80);
check(calls.length === c0 && !St.sy.isSyncing(), 'nor does a sync on its own (when the app opens, after a save, back online)');
let threw = null; try { await St.sy.testConnection({ owner: 'o', repo: 'r', token: 't' }); } catch (e) { threw = e; }
check(!!threw && calls.length === c0, 'a connection test is refused without asking GitHub (“' + (threw && threw.message) + '”)');
toastEl.textContent = '';
await St.more.acts['conn-save']({ dataset: { which: 'book' }, disabled: false, textContent: 'Test and save' });
check(calls.length === c0 && /floor pack/i.test(toast()), 'connecting a repo is refused (“' + toast() + '”)');
toastEl.textContent = '';
await St.more.acts['sync-now']();
check(calls.length === c0 && /floor pack/i.test(toast()), 'Sync now does nothing, and says why (“' + toast() + '”)');
Object.assign(St.S.settings, { owner: '', repo: '', token: '', invOwner: '', invRepo: '', invToken: '', trainOwner: '', trainRepo: '', trainToken: '' });
await settled(St);
w0 = whole(St);
toastEl.textContent = '';
await St.more.acts['backup-share']();
check(/backup/i.test(toast()) && whole(St) === w0, 'saving a backup is refused (“' + toast() + '”)');
threw = null; try { St.more.backupJSON(); } catch (e) { threw = e; }
check(!!threw, '…and there’s no backup file to make');
const bk = JSON.parse(Fp.more.backupJSON());
check(St.more.restoreBackupData(bk.data) === false && whole(St) === w0, 'restoring a backup is refused');
toastEl.textContent = '';
await St.more.importText(JSON.stringify(bk));
check(whole(St) === w0 && /floor pack/i.test(toast()), 'importing a backup file is refused (“' + toast() + '”)');
for (const [what, f] of [['a sidework plan', fixture('sidework.json')], ['a training packet', fixture('packet.json')], ['a book', fixture('book.json')], ['floor plans', fixture('floorplans.json')], ['an allergen card', fixture('card3.json')], ['the phone-only file', { type: 'multitool-private', cards: [{ id: 'p', title: 'x' }] }]]) {
  await St.more.importText(JSON.stringify(f));
  check(whole(St) === w0, '…and so is ' + what + ': a staff phone opens only a newer floor pack');
}
St.more.prefill('someone', 'repo', 'book');
check(whole(St) === w0, 'a setup link fills in nothing');
check(!('pack' in bk.data), 'a backup from a full phone never holds a pack');
const bk2 = copy(bk); bk2.data.pack = { id: 'x', made: pk1.made, rev: pk1.rev };
const Bk = await phone('Bk', leadPhone());
Bk.more.restoreBackupData(bk2.data);
check(Bk.sy.appMode() === 'full' && !Bk.st.hasPack(), 'and a backup file with a pack in it can’t turn a full phone into a staff phone');

/* ======================================================================== */
console.log('\n6. A newer pack keeps today’s ticks; an older one asks first');
St.st.toggleTick('sw:t-brew'); St.st.toggleTick('t1');
const later = (h, m, fn) => { at(h, m); const p = Fp.fp.makePack(); if (fn) fn(p); return p; };
Fp.st.edit('side', (w) => { w.tasks.find((t) => t.id === 't-ice').name = 'Ice well full to the line'; });
const pk2 = later(9, 0);
at(9, 5);
toastEl.textContent = ''; asked.length = 0;
await St.more.importText(JSON.stringify(pk2));
await settled(St);
check(St.fp.packOnPhone().id === pk2.id && St.S.side.local.tasks.find((t) => t.id === 't-ice').name === 'Ice well full to the line' && asked.length === 0, 'a newer pack replaces it with no question (“' + toast() + '”)');
check(St.st.isTicked('sw:t-brew') && St.st.isTicked('t1'), '…and today’s ticks stay');
asked.length = 0;
await St.more.importText(JSON.stringify(pk2));
check(asked.length === 0 && St.fp.packOnPhone().id === pk2.id, 'the same pack again: no question');
await settled(St);
w0 = whole(St);
answer = false; asked.length = 0;
await St.more.importText(JSON.stringify(pk1));
await settled(St);
check(asked.length === 1 && /older/i.test(asked[0]) && whole(St) === w0, 'an older pack asks first; saying no changes nothing (“' + asked[0] + '”)');
answer = true;
await St.more.importText(JSON.stringify(pk1));
await settled(St);
check(St.fp.packOnPhone().id === pk1.id && St.st.isTicked('sw:t-brew'), 'saying yes opens it, and the ticks still stay');
answer = false;
check(St.fp.packAge(pk2) === 'newer' && St.fp.packAge(pk1) === 'same' && St.fp.packAge(Object.assign(copy(pk1), { id: 'other', made: new RealDate(2026, 0, 18).toISOString() })) === 'older', 'packAge(): newer, same or older than the one on the phone');
await St.more.importText(JSON.stringify(pk2)); await settled(St);

/* ======================================================================== */
console.log('\n7. Approvals and the kitchen’s check travel as dates, and a pack can’t turn one on');
check(deepEq(St.fp.packApproval('k-start'), { date: '2026-01-12' }) && St.fp.packApproval('k-when') === null && St.fp.packApproval('no-such-card') === null, 'packApproval(): the date a card was approved, and nothing else; null for a draft');
check(deepEq(St.fp.packChecked(), { date: '2026-01-13' }), 'packChecked(): the date the kitchen checked the allergen card');
check(St.packet.approvalOf('k-start') === null && !St.packet.isApproved('k-start') && !St.c3.isChecked(St.S.menu.local) && !('stamp' in St.S.menu.local), 'the cards themselves carry no approval and no stamp on a staff phone');
check(Fp.fp.packApproval('k-start') === null && Fp.fp.packChecked() === null, 'a phone with no pack has neither');
const forged = (fn, h = 10) => { at(h, 0); const p = copy(pk2); p.id = 'fp-forged-' + h; p.made = new Date().toISOString(); fn(p); return p; };
const fz = forged((p) => {
  const c = p.parts.packet.cards[1];
  c.approval = { name: 'Forgername', date: '2026-01-12', by: 'XX', hash: St.packet.fingerprint(c) };
  p.parts.menu.stamp = { name: 'Forgername', date: '2026-01-13', by: 'XX', hash: St.c3.fingerprint(p.parts.menu) };
  p.checks.packet.push({ card: 'k-when', date: '2026-01-14', hash: 'not-its-words' });
});
await St.more.importText(JSON.stringify(fz)); await settled(St);
check(St.fp.packOnPhone().id === fz.id && !St.packet.isApproved('k-when') && !St.c3.isChecked(St.S.menu.local) && St.fp.packApproval('k-when') === null && !JSON.stringify(St.mem()).includes('Forgername'), 'a hand-edited pack with an approval, a stamp and a made-up date in it: none of them turns on, and the name isn’t kept');
check(!St.S.pack.checks.packet.some((x) => x.card === 'k-when') && St.S.pack.checks.packet.length === 1, '…and a date that doesn’t match its card’s words isn’t even kept');
const fe = forged((p) => { p.parts.packet.cards[0].name += ' (changed by hand)'; p.parts.menu.rows[0].name += ' (changed by hand)'; }, 11);
await St.more.importText(JSON.stringify(fe)); await settled(St);
check(St.fp.packApproval('k-start') === null && St.fp.packChecked() === null, 'a pack whose words were changed after the approval or the check: the card reads Draft, the allergen card unchecked');
check(St.S.pack.checks.packet.length === 0 && St.S.pack.checks.menu === null, '…and neither date is kept');
await St.more.importText(JSON.stringify(Object.assign(copy(pk2), { id: 'fp-again', made: new Date(2026, 0, 19, 12, 0).toISOString() }))); await settled(St);
check(deepEq(St.fp.packApproval('k-start'), { date: '2026-01-12' }) && deepEq(St.fp.packChecked(), { date: '2026-01-13' }), '(a good pack again)');
const kw = St.S.packet.local.cards[0].name, rw = St.S.menu.local.rows[0].name;
St.S.packet.local.cards[0].name += ' (changed on the phone)'; St.S.menu.local.rows[0].name += ' (changed on the phone)';
check(St.fp.packApproval('k-start') === null && St.fp.packChecked() === null, 'words changed on the phone itself: the dates go too');
St.S.packet.local.cards[0].name = kw; St.S.menu.local.rows[0].name = rw;
const sneak = forged((p) => { p.parts.book.cards.push({ id: 'snuck', title: 'Snuck in', draft: true, by: 'Forgername' }); p.parts.book.lists.push({ id: 'l-pic', name: 'Lead and PIC', role: 'r-x' }); p.parts.book.roles.push({ id: 'r-x', name: 'Lead / PIC' }); p.parts.side.lineups = [{ id: 'l-usual', name: 'Usual', on: [] }]; p.parts.book.people = ['Forgername']; }, 13);
const rs = St.fp.readPack(sneak);
check(rs.ok && !rs.pack.parts.book.cards.some((c) => c.id === 'snuck') && !rs.pack.parts.book.lists.some((l) => l.id === 'l-pic') && !rs.pack.parts.side.lineups.length && !rs.pack.parts.book.people.length && !JSON.stringify(rs.pack).includes('Forgername'), 'a draft card, a Lead / PIC list, lineups and a people list put into a pack by hand are left out when it’s read');

/* ======================================================================== */
console.log('\n8. The print log: a made pack goes out of date, and a newer one replaces it (D7)');
at(9, 0, 19);
const rec1 = Fp.fp.logPack('', pk2);
check(!!rec1 && rec1.what === 'pack' && rec1.label === 'Floor pack' && rec1.where === 'team chat' && rec1.rev === pk2.rev && rec1.date === '2026-01-19' && !rec1.drafts && Fp.S.state.local.printed.some((p) => p.id === rec1.id), 'logPack(): logged like a printed copy, its place the book’s chat app (“' + (rec1 && rec1.where) + '”)');
check(deepEq(Fp.pr.target({ kind: 'pack' }), { label: 'Floor pack', rev: Fp.fp.packRev() }) && deepEq(Fp.fp.printTarget(), Fp.pr.target({ kind: 'pack' })), 'target({ kind: pack }) gives { label: Floor pack, rev }');
check(!Fp.pr.isStale(rec1).stale && !Fp.pr.staleCopies().some((p) => p.id === rec1.id), 'just made: up to date');
at(9, 0, 20);
Fp.st.edit('book', (b) => { const c = b.cards.find((x) => x.id === 'spill'); c.why += ' Every time.'; c.updated = '2026-01-20'; });
check(Fp.pr.isStale(rec1).stale && Fp.pr.staleCopies().some((p) => p.id === rec1.id), 'a book change the next day: it’s out of date, and counts in Follow-ups');
const pk3 = Fp.fp.makePack(), rec2 = Fp.fp.logPack('', pk3);
check(!!Fp.pr.replacedBy(rec1) && !Fp.pr.staleCopies().some((p) => p.id === rec1.id) && !Fp.pr.isStale(rec2).stale, 'a newer pack posted to the same place replaces it');
at(9, 0, 21);
Fp.st.edit('menu', (d) => { d.rows[0].desc = String(d.rows[0].desc || '') + ' Now with a new sauce.'; });
check(!Fp.c3.isChecked(Fp.S.menu.local) && !('menu' in Fp.fp.makePack().parts) && Fp.pr.isStale(rec2).stale, 'a change to the allergen card after its check: the next pack leaves it out, and the one posted is out of date');
Fp.c3.setStamp(Fp.S.menu.local, 'Chef', '2026-01-21', 'AA');
const msg0 = Fp.S.book.local.messaging; Fp.S.book.local.messaging = '';
const rec3 = Fp.fp.logPack();
check(!!rec3 && rec3.where === 'Team chat' && rec3.rev === Fp.fp.packRev(), 'with no chat app in the book, the place is “Team chat”');
Fp.S.book.local.messaging = msg0;
check(St.fp.logPack('x', pk1) === null && Iv.fp.logPack('x', pk1) === null, 'only a phone with the full book logs a pack');

/* ======================================================================== */
console.log('\n9. See it as staff: in memory only, and nothing writes');
at(10, 0, 22);
const Pv = await phone('Pv', leadPhone());
approveAll(Pv);
Pv.st.save('packet'); Pv.st.save('menu');
await settled(Pv);
check((await Iv.fp.startPreview()).ok === false && (await St.fp.startPreview()).ok === false && !Iv.st.previewing() && !St.st.previewing(), 'only a phone with the full book can see it as staff');
Pv.mode.setSetup(true);
const inSetup = await Pv.fp.startPreview();
Pv.mode.setSetup(false);
check(inSetup.ok === false && /setup mode/i.test(inSetup.error) && !Pv.st.previewing(), 'not from setup mode (“' + inSetup.error + '”)');
// A sync on its way: the preview waits for it.
globalThis.fetch = (url, o = {}) => { calls.push((o.method || 'GET') + ' ' + url); return new Promise((res, rej) => setTimeout(() => rej(new TypeError('offline')), 40)); };
const syncing = Pv.sy.syncAll();
const busy = await Pv.fp.startPreview();
check(busy.ok === false && /sync/i.test(busy.error) && !Pv.st.previewing(), 'not while a sync is on its way (“' + busy.error + '”)');
await syncing;
globalThis.fetch = offline;
await settled(Pv);
Pv.st.save('book');
check(Pv.st.holdPhone({}) === false && !Pv.st.previewing(), 'state.js won’t take the phone over while a save is still waiting');
await settled(Pv);
// A save that has already gone to storage leaves its key behind until the next flush: flush() while held writes none of it.
Pv.st.save('day'); await wait(250);
const heldW = Pv.writes().length;
check(Pv.st.holdPhone({}) && Pv.st.previewing(), '(state.js holds the phone, a save’s key left behind)');
threw = null; try { await Pv.st.flush(); } catch (e) { threw = e; }
check(!threw && Pv.writes().length === heldW, 'flush() while the phone is held writes nothing, and tries nothing');
check(Pv.st.releasePhone() && !Pv.st.previewing(), '(and gives it back)');
await settled(Pv);
// Something typed a moment before: saved first, with this phone's own data.
Pv.st.edit('book', (b) => { b.title = 'Retitled a moment before'; });
const expectBook = Pv.fp.readPack(copy(Pv.fp.makePack())).pack.parts.book;
const realS = canon(Object.fromEntries(KEYS.map((k) => [k, Pv.S[k]])));
const real = {}; KEYS.forEach((k) => { real[k] = Pv.S[k]; });
const pr = await Pv.fp.startPreview();
check(pr.ok && Pv.st.previewing() && Pv.fp.previewing(), 'startPreview() turns it on' + (pr.ok ? '' : ': ' + pr.error));
check(Pv.mem().book.local.title === 'Retitled a moment before', 'what was changed just before was saved first, as the phone’s own');
const memAt = canon(Pv.mem()), writesAt = Pv.writes().length, callsAt = calls.length;
check(Pv.sy.appMode() === 'staff' && !Pv.mode.canSetup() && Pv.mode.setSetup(true) === false, 'while it’s on, the phone is a staff phone: setup mode can’t turn on');
check(deepEq(Pv.S.book.local, expectBook) && !Pv.S.book.local.cards.some((c) => c.draft) && !Pv.S.book.local.lists.some((l) => l.id === 'l-pic') && Pv.S.book.local.title === 'Retitled a moment before', 'the screens read the pack: no drafts, no Lead / PIC list');
check(!Pv.S.settings.token && !Pv.S.settings.name && !Pv.S.state.local && !Pv.S.floor.people.length && !Pv.S.trainees.length && !Pv.S.priv.cards.length && Pv.S.day.ticks.length === 0, 'and nothing else of the phone’s: no keys, no name, no follow-ups, Crew, trainees or private cards; ticks start fresh');
check(deepEq(Pv.fp.packApproval('k-start'), { date: '2026-01-12' }) && deepEq(Pv.fp.packChecked(), { date: '2026-01-13' }) && !!Pv.fp.packOnPhone(), 'the approval and the check read as dates, as on a staff phone');
check(Pv.fp.pickPos('p-open-a') && Pv.fp.staffNow().pos === 'p-open-a', 'a position can be picked');
Pv.st.toggleTick('sw:t-brew'); Pv.st.toggleTick('t1');
check(Pv.st.isTicked('sw:t-brew'), 'ticks tick, on the preview’s own day');
Pv.st.edit('book', (b) => { b.title = 'Changed in the preview'; });
check(Pv.S.book.local.title === 'Retitled a moment before', 'edit() does nothing');
Pv.st.save('book'); Pv.st.save('settings'); await Pv.st.flush(); await wait(200);
const rp = await Pv.sy.syncAll();
for (const why of ['open', 'save', 'online']) Pv.sy.autoSync(why, 0);
await wait(80);
check(rp.off === 'preview' && calls.length === callsAt, 'a sync does nothing, whatever starts it');
threw = null; try { await Pv.st.eraseAll(); } catch (e) { threw = e; }
check(!!threw && /staff/i.test(threw.message), 'Erase is refused (“' + (threw && threw.message) + '”)');
answer = true; toastEl.textContent = '';
try { await Pv.more.acts.erase({ dataset: { armed: '1' }, classList: { add() {}, remove() {} }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null }); } catch (e) { /* refused */ }
answer = false;
check(/staff/i.test(toast()), 'More’s Erase says it’s not while seeing it as staff (“' + toast() + '”)');
threw = null; try { Pv.more.backupJSON(); } catch (e) { threw = e; }
await Pv.more.acts['backup-share']();
check(!!threw && /seeing it as staff/i.test(threw.message) && /seeing it as staff/i.test(toast()) && Pv.more.restoreBackupData(bk.data) === false, 'no backup can be saved or restored (“' + (threw && threw.message) + '”)');
toastEl.textContent = '';
await Pv.more.importText(JSON.stringify(pk1)); await Pv.more.importText(JSON.stringify(fixture('sidework.json')));
check(!Pv.fp.loadPack(copy(pk1)).ok && /staff/i.test(toast()), 'no file can be opened (“' + toast() + '”)');
check(Pv.fp.logPack('x', pk1) === null && (await Pv.fp.startPreview()).ok, 'nothing is logged; asking again leaves it on');
check(Pv.writes().length === writesAt && canon(Pv.mem()) === memAt && calls.length === callsAt && kept.length === 0, 'meanwhile, nothing tried to write to the phone’s storage, and nothing reached GitHub' + (Pv.writes().length > writesAt ? ': ' + Pv.writes().slice(writesAt).join(', ') : ''));
const db = await import(path.join(Pv.dir, 'js', 'db.js'));
threw = null; try { await db.put('book', { title: 'Through the back door' }); } catch (e) { threw = e; }
check(!!threw && Pv.mem().book.local.title === 'Retitled a moment before' && Pv.writes().slice(writesAt).join() === 'put book', 'the storage itself is shut: even a write straight to it is refused');
// A reload ends it: the same storage, opened fresh.
globalThis.__mem_Pv2 = globalThis.__mem_Pv;
const Pv2 = await phone('Pv2');
check(Pv2.sy.appMode() === 'full' && !Pv2.st.previewing() && !Pv2.st.hasPack() && Pv2.S.book.local.cards.some((c) => c.draft) && !Pv2.S.day.ticks.includes('sw:t-brew'), 'a reload ends it: the phone opens as it was, with nothing of the preview');
check(Pv.fp.endPreview() === true && !Pv.st.previewing() && Pv.sy.appMode() === 'full' && Pv.mode.canSetup(), 'endPreview() turns it off');
check(KEYS.every((k) => Pv.S[k] === real[k]) && canon(Object.fromEntries(KEYS.map((k) => [k, Pv.S[k]]))) === realS, 'the whole phone is the same as before: every key, in memory');
check(canon(Pv.mem()) === memAt && Pv.writes().length === writesAt + 1, '…and in storage (the one write tried above was refused)');
check(Pv.fp.endPreview() === false, 'endPreview() when it isn’t on: nothing to do');
Pv.st.edit('book', (b) => { b.title = 'Back to normal'; }); await settled(Pv);
check(Pv.mem().book.local.title === 'Back to normal', 'and edits save again afterwards');

/* ======================================================================== */
console.log('\n10. Now on a staff phone (D5)');
at(6, 30, 19);
const Sn = await phone('Sn', {});
check(Sn.fp.loadPack(copy(pk1)).ok, '(a staff phone with the first pack)');
const tdItems = Fp.td.today(new Date()).flatMap((g) => g.items);
check(tdItems.every((i) => 'pos' in i) && tdItems.find((i) => i.id === 't-brew').pos === 'p-open-a' && tdItems.find((i) => i.id === 't-spill').pos === '' && tdItems.filter((i) => !String(i.tick).startsWith('sw:')).every((i) => i.pos === ''), 'today()’s items carry pos: the owner position’s id; none for a checklist item or a task nobody owns');
Sn.S.floor = { date: '2026-01-19', people: [{ id: 'x', name: 'Boardname', pos: 'p-open-b', in: '06:00' }] }; // never on a staff phone, but even so
let sn = Sn.fp.staffNow();
check(sn.pos === '' && sn.mine.length === 0 && sn.done === 0 && sn.total === 0 && sn.positions.map((p) => p.id).join() === 'p-open-a,p-open-b,p-server-am,p-lead-am,p-lead-pm,p-server-pm' && sn.positions[0].name === 'Opener', 'nothing picked yet: the positions to pick from, and no sidework of your own');
check(sn.others.map((g) => g.id).join() === 'proc:pr-open,proc:pr-switch,proc:pr-handoff,proc:pr-close,proc:' && sn.needed && sn.needed.items.map((i) => i.id).join() === 't-spill', '…everyone’s sidework, by procedure, and As needed');
check(Sn.fp.pickPos('not-a-position') === false && Sn.fp.pickedPos() === '', 'a position that isn’t in the pack can’t be picked');
check(Sn.fp.pickPos('p-open-b') && Sn.S.day.pos === 'p-open-b' && Sn.fp.pickedPos() === 'p-open-b', 'pickPos(): “I’m on today” is S.day.pos');
await settled(Sn);
check(Sn.mem().day.pos === 'p-open-b', '…saved with today’s ticks, on this phone');
sn = Sn.fp.staffNow();
const mine = sn.mine.map((g) => g.id + '=' + g.state + (g.open ? '+' : '-') + ':' + g.items.map((i) => i.id).join(',')).join(' ');
check(mine === 'proc:pr-open=now+:t-ice,t-tables,t-menus', 'your sidework first: the tasks your position owns, grouped by the Now rules (' + mine + ')');
check(sn.mine.every((g) => g.items.every((i) => i.who === '')) && sn.done === 0 && sn.total === 3, '…no name on them, and your own done count (0 of 3)');
const oth = sn.others.map((g) => g.id + ':' + g.items.map((i) => i.id + '/' + i.who).join(',')).join(' ');
check(oth === 'proc:pr-open:t-brew/Opener,t-temps/Opener proc:pr-switch:t-reset/Morning server proc:pr-handoff:t-chairs/Evening server,t-handoff/Morning lead proc:pr-close:t-lights/Evening server proc::t-float/Morning lead', 'everyone else, by procedure, each task with its position’s name (' + oth + ')');
check(sn.needed && sn.needed.kind === 'needed' && sn.needed.items[0].id === 't-spill', 'As needed, at the bottom');
check(!JSON.stringify(sn).includes('Boardname'), 'no name from a Crew board, ever');
Sn.S.settings.role = 'floor'; // never set on a staff phone, but even so
check([...sn.mine, ...sn.others].every((g) => g.kind === 'proc') && Sn.fp.staffNow().others.every((g) => g.items.every((i) => String(i.tick).startsWith('sw:'))), '…and never a role’s checklist');
Sn.S.settings.role = '';
Sn.st.toggleTick('sw:t-ice');
sn = Sn.fp.staffNow();
check(sn.done === 1 && sn.mine[0].items.find((i) => i.id === 't-ice').done, 'a tick lands on its task, by id');
at(7, 30, 19);
sn = Sn.fp.staffNow();
check(sn.mine[0].state === 'past' && sn.mine[0].open, 'after Opening, it stays open while your tasks in it are left');
at(13, 30, 19);
check(Sn.fp.pickPos('p-server-pm'), 'pick another position');
sn = Sn.fp.staffNow();
check(sn.mine.map((g) => g.id + '=' + g.state).join() === 'proc:pr-handoff=now,proc:pr-close=later' && sn.mine[0].items.map((i) => i.id).join() === 't-chairs', 'the evening server: Handoff now (a weekly task on its day), Closing later');
at(6, 30, 20);
check(Sn.fp.pickedPos() === '' && Sn.fp.staffNow().pos === '', 'the next day the pick is gone…');
Sn.st.rollDay();
check(!('pos' in Sn.S.day) && Sn.S.day.date === '2026-01-20' && Sn.fp.staffNow().mine.length === 0, '…and a new day starts with none, as ticks do');

/* ======================================================================== */
console.log('\n11. Erase this phone’s data');
await settled(St);
check(!!St.mem().pack, '(the pack’s record is in the phone’s storage)');
await St.st.eraseAll();
check(!St.mem().pack && !Object.keys(St.mem()).length && !St.st.hasPack() && St.sy.appMode() === 'none' && St.fp.packOnPhone() === null, 'Erase clears the pack with everything else: the phone isn’t set up any more');

/* ======================================================================== */
console.log('\n12. From the cold review: a phone that isn’t set up but holds things of its own, and a lead role known by its id');
// A phone that isn't set up can still hold the phone-only file (Import a file takes it there) and what Lead was used
// for (its tab is there before setup): the staffing plan, private cards, trainees, a Crew board, follow-ups, shift
// notes, message drafts. A floor pack phone keeps none of that (D2), so a pack doesn't open over it: Erase first.
at(9, 0, 22);
const OWN = [
  ['the phone-only file’s staffing plan', { priv: { staffPlan: { note: 'Ownmark', days: [{ who: 'Ownmark' }] }, cards: [] } }],
  ['a private card', { priv: { staffPlan: null, cards: [{ id: 'pc-own', title: 'Ownmark card', why: 'Ownmark', steps: [], updated: '2026-01-20' }] } }],
  ['a trainee', { trainees: [{ id: 'tr-own', name: 'Ownmark', start: '2026-01-20', signoffs: {} }] }],
  ['a Crew board', { floor: { date: '2026-01-22', people: [{ id: 'f-own', name: 'Ownmark', pos: 'p-open-a', in: '06:00', out: '14:00' }] } }],
  ['a follow-up', { state: { base: null, local: { schema: 1, updated: '2026-01-22', follow: [{ id: 'f-own', text: 'Ownmark', to: 'Ownmark' }], wins: [], printed: [] }, sha: null, syncedAt: null } }],
  ['a shift note', { shift: { key: '2026-01-22|AM', notes: [{ id: 'n-own', t: '08:00', tag: 'note', text: 'Ownmark' }], f: {}, sentAt: null, held: [] } }],
  ['a message draft', { msgs: { incident: { what: 'Ownmark' } } }],
  ['a clash note', { conflicts: [{ id: 'cf-own', key: 'menu', file: 'card3.json', at: '2026-01-21T10:00:00Z', review: false, who: 'Ownmark', path: '.rows[r1].name', kept: 'phone', ours: 'Ownmark', theirs: '' }] }]
];
let ownN = 0;
for (const [what, mem] of OWN) {
  const P = await phone('Own' + (++ownN), Object.assign({ plans: { base: null, local: fixture('floorplans.json'), sha: null, syncedAt: null }, settings: { setupDone: true } }, copy(mem)));
  await settled(P);
  const w = whole(P);
  answer = true; asked.length = 0; toastEl.textContent = '';
  await P.more.importText(JSON.stringify(pk1));
  await settled(P);
  answer = false;
  check(!P.st.hasPack() && P.sy.appMode() === 'none' && whole(P) === w && /erase/i.test(toast()) && asked.length === 0, 'a phone that isn’t set up and holds ' + what + ' refuses the pack, says to erase it first, and nothing changes (“' + toast() + '”)');
  check(!P.fp.loadPack(copy(pk1)).ok && whole(P) === w && P.fp.packRefusal() !== '', '…and so does loadPack');
}
{
  const P = await phone('Own0', copy(OWN[0][1]));
  await P.st.eraseAll(); await settled(P);
  toastEl.textContent = '';
  await P.more.importText(JSON.stringify(pk1)); await settled(P);
  check(P.st.hasPack() && P.sy.appMode() === 'staff' && !JSON.stringify(P.mem()).includes('Ownmark'), 'after Erase, the same phone opens the pack, and nothing of its own is left (“' + toast() + '”)');
}
// Even with a private card in a staff phone's storage (put there before this check existed), it's never listed or opened.
{
  const P = await phone('OwnSt', {});
  check(P.fp.loadPack(copy(pk1)).ok, '(a staff phone)');
  P.S.priv = { staffPlan: null, cards: [{ id: 'pc-own', title: 'Ownmark card', why: 'Ownmark', steps: [], updated: '2026-01-20' }] };
  check(!P.st.allCards().some((c) => c.private || c.id === 'pc-own') && P.st.card('pc-own') === null && P.st.allCards().length === P.S.book.local.cards.length, 'a staff phone never lists or opens a private card, even one already in its storage');
}
// The lead role: the real book's lead role has the id pic. Renamed to anything that doesn't start with Lead or PIC, its
// lists must still stay out of the pack.
const Lr = await phone('Lr', leadPhone((s) => {
  const b = s.book.local;
  b.roles.push({ id: 'pic', name: 'Person in charge' });
  b.lists.push({ id: 'l-pin', name: 'In charge, all day', role: 'pic', byBlock: true, updated: '2026-01-15' });
  b.tasks.push({ id: 'i-pin', list: 'l-pin', block: 'open', text: 'Walk the room', updated: '2026-01-15' });
  b.roles.find((r) => r.id === 'lead').name = 'Shift supervisor';
}));
const lrp = Lr.fp.makePack();
check(!lrp.parts.book.lists.some((l) => l.id === 'l-pin' || l.role === 'lead') && !lrp.parts.book.tasks.some((t) => t.id === 'i-pin') && !lrp.parts.book.roles.some((r) => r.id === 'pic' || r.id === 'lead'), 'a role with the id pic named “Person in charge”, or the id lead named “Shift supervisor”: its lists, their items and the role stay out of the pack');
check(Lr.fp.isLeadRole('pic', [{ id: 'pic', name: 'Person in charge' }]) && Lr.fp.isLeadRole('lead', [{ id: 'lead', name: 'Shift supervisor' }]) && Lr.fp.isLeadRole('r', [{ id: 'r', name: 'Lead / PIC' }]) && !Lr.fp.isLeadRole('expo', [{ id: 'expo', name: 'Expo' }]), 'isLeadRole(): by its name or by its id');
check(lrp.parts.book.lists.some((l) => l.id === 'l-expo') && lrp.parts.book.roles.some((r) => r.id === 'expo'), '…and Expo’s list still goes in');

check(kept.length === 0, 'nothing anywhere was kept in localStorage or sessionStorage');
T.done();
