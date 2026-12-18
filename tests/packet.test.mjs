// The training packet (js/packet.js): the new-hire cards as data. Reading every kind of block, junk
// skipped and never thrown on, the fingerprint and approvals (cleared by any change to a card's words,
// however it arrives), reading a packet from a file, loading one (what it leaves out gets a deletion
// marker), deleting a block and putting it back, the helpers screens write through, blanks for
// Follow-ups, the huddle list, floor-plan rooms, and Import a file. All made up: the sample packet in
// tests/fixtures/packet.json. run-all runs this in three time zones, like sidework.
import path from 'node:path';
import { makePhone, checker } from './lib/phone.mjs';
import { fullPhone, fixture } from './lib/fixtures.mjs';

const T = checker();
const check = T.check;

/* ---------- browser stubs ---------- */
const el = () => ({ classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, style: {}, setAttribute() {}, removeAttribute() {}, remove() {}, querySelector: () => null, closest: () => null, appendChild() {}, innerHTML: '', textContent: '', value: '' });
const toastEl = el();
globalThis.window = globalThis;
globalThis.document = { querySelector: (s) => (s === '#toast' ? toastEl : null), querySelectorAll: () => [], getElementById: () => null, createElement: el, body: el(), activeElement: null, contains: () => false, addEventListener() {} };
globalThis.addEventListener = () => {};
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', platform: 'Linux', maxTouchPoints: 0, onLine: false, storage: null } });
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
globalThis.location = { hash: '' };
globalThis.fetch = async () => { throw new TypeError('offline'); };
let answer = true;
let asked = '';
globalThis.confirm = (q) => { asked = String(q); return answer; };

const dir = makePhone('Pk');
globalThis.__mem_Pk = fullPhone({ clash: false });
const st = await import(path.join(dir, 'js/state.js'));
const pk = await import(path.join(dir, 'js/packet.js'));
const merge = await import(path.join(dir, 'js/merge.js'));
const more = await import(path.join(dir, 'js/views/more.js'));
await st.load();

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v));
const deepEq = (a, b) => canon(a) === canon(b);
const copy = (o) => JSON.parse(JSON.stringify(o));
const localKey = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const FILE = fixture('packet.json');
const rawCard = (id, doc = st.S.packet.local) => doc.cards.find((c) => c.id === id);
const rawBlock = (id, doc = st.S.packet.local) => { for (const c of doc.cards) for (const s of ['front', 'back']) { const b = (c.sides[s] || []).find((x) => x.id === id); if (b) return b; } return null; };
const blk = (id) => { const f = pk.findBlock(id); return f ? f.block : null; };
const ids = (list) => list.map((b) => b.id).join(',');

console.log('\n1. Reading every kind of block (' + process.env.TZ + ')');
let C = pk.cards();
check(C.length === 2 && C.map((c) => c.id).join(',') === 'k-start,k-when', 'the sample packet: two cards, in their order');
const A = C[0], B = C[1];
check(A.name === 'Starter card' && A.eyebrow === 'Sample · Pocket card' && A.accent === '#2B7448' && A.updated === '2026-01-10' && A.by === 'AA', 'a card’s name, eyebrow, colour, and who changed it when');
check(A.sides.back.length === 0 && B.sides.front.length === 10 && B.sides.back.length === 6, 'a one-sided card and a two-sided one');
check(pk.panelsOf(A, 'front').map((p) => ids(p)).join(' | ') === 'a-head,a-two | a-steps,a-order,a-times | a-greet,a-pour,a-calls | a-words,a-stuck', 'four panels in reading order (down the left half, then down the right), each block in the panel it names, whatever order the file lists them in');
check(pk.panelsOf(A, 'back').every((p) => p.length === 0) && pk.panelsOf(null, 'front').length === 4, '…an empty side is four empty panels, and so is no card');
check(ids(B.sides.front) === 'b-head,b-g-guests,b-p-yes,b-p-look,b-p-away,b-p-new,b-g-clean,b-p-wash,b-new,b-own', 'a side’s blocks come back in printed order: panel 1 to 4, then as listed');
const used = new Set(C.flatMap((c) => c.sides.front.concat(c.sides.back)).map((b) => b.kind));
check(Object.keys(pk.KINDS).every((k) => used.has(k)) && Object.keys(pk.KINDS).length === 14, 'the sample uses all 14 kinds: ' + Object.keys(pk.KINDS).join(', '));
check(Object.values(pk.KINDS).every((k) => k.label && Array.isArray(k.fields) && k.fields.length && k.fields.every((f) => f.key && f.label && ['text', 'lines', 'bool', 'count', 'room', 'list'].includes(f.type) && (f.type !== 'list' || (Array.isArray(f.of) && f.of.length && f.of.every((g) => g.key && g.label && ['text', 'bool'].includes(g.type)))) && (f.type !== 'count' || (Number.isInteger(f.min) && Number.isInteger(f.max))))), 'KINDS: each kind has a label and fields, each field a key, a label and a type (text, lines, bool, count, room or list of text and bool)');
check(pk.FLAGS.map((f) => f.key).join(',') === 'accent,always,bottom' && pk.FLAGS.every((f) => f.label), '…and three flags any block can carry');
check(same(blk('a-head').title, ['Starter']) && blk('a-head').writeins.length === 3 && blk('a-head').writeins[1].half === true && blk('a-head').writeins[0].half === false, 'head: title lines, and lines to write on (two of them half width)');
check(blk('a-two').title === 'Two to remember' && blk('a-two').lines[0].lead === 'Read the ticket twice.' && blk('a-two').lines[0].text === 'Plates go out right the first time.' && blk('a-two').quiet === '', 'box: a title, lines with a bold start…');
check(blk('a-stuck').lines[0].lead === '' && blk('a-stuck').quiet === 'Keep guest details out of group chats.', '…and a grey line at the end');
check(blk('a-greet').items.length === 2 && blk('a-greet').items[1].lead === '' && blk('a-steps').items.length === 4 && blk('a-order').items[0].lead === 'Guests.', 'bullets, numbered steps and a numbered list');
check(blk('a-calls').chips.map((x) => x.t + (x.solid ? '*' : '')).join(' ') === 'LEFT RIGHT OPEN DOOR*' && blk('a-calls').line === 'Reply “Got it.”', 'tags: chips (one filled in) and a line, curly quotes kept');
check(blk('a-times').items.map((x) => x.time).join(' ') === '6:30a 11:30a 1–2p', 'times: a time is words as written (1–2p), not a clock time');
check(blk('a-words').items[1].term === 'Main room, patio' && blk('a-words').items[1].text === 'Our two rooms.', 'words and meanings');
check(blk('b-g-guests').title === 'With guests' && blk('b-g-guests').accent === true && blk('b-g-guests').bottom === true, 'a group heading, in the colour, pushed to the bottom');
check(blk('b-p-yes').trigger === 'If a choice is off the list,' && blk('b-p-yes').action === 'offer what is on it.' && blk('b-p-yes').because === 'People like options.' && blk('b-p-yes').banner === false, 'a point: title, the bold If…, what to do and why');
check(blk('b-p-away').banner === true && blk('b-p-new').tag === 'NEW' && blk('b-p-wash').title === '' && blk('b-p-wash').chips.map((x) => x.t + (x.solid ? '*' : '')).join(' ') === 'USE RINSE* STORE', '…a banner title, a tag before the title, and a row of chips in place of a title');
check(same(blk('b-own').labels, ['When', 'Do']) && blk('b-own').pairs === 2 && blk('b-own').note === 'Add one.', 'write-in lines: labels per set, two sets');
check(blk('b-map-patio').room === 'r-patio' && blk('b-map-patio').caption === 'T = table · B = bench' && blk('b-map-main').caption === '', 'a floor plan: a room id and a key under it');
check(blk('b-codes').items[1].code === 'GREEN' && blk('b-codes').items[1].solid === true && blk('b-codes').items[0].solid === false, 'codes, one filled in');
check(blk('b-desk').items[0].big === true && blk('b-desk').items[2].sub === true && blk('b-desk').title === '', 'an info box: a big value, a small label under the one before');
check(blk('a-pour').always === true && blk('a-greet').always === false && blk('a-greet').accent === false && blk('a-pour').accent === true, 'flags: the ALWAYS tag and the title in the colour, false unless set');
const pts = pk.points('k-when');
check(pts.map((p) => p.block.id + '=' + p.n).join(',') === 'b-p-yes=1,b-p-look=2,b-p-away=3,b-p-new=4,b-p-wash=5', 'points are numbered across the card in printed order, not the order the file lists them');
check(pts[2].side === 'front' && pts[2].panel === 2 && blk('b-p-wash').n === 5 && pk.points('k-start').length === 0 && pk.points('nope').length === 0, '…with the side and panel; a card with none has none');
const fb = pk.findBlock('b-map-gone');
check(fb && fb.card.id === 'k-when' && fb.side === 'back' && fb.panel === 3 && pk.findBlock('k-when') === null && pk.findBlock('nope') === null, 'findBlock: the card, side and panel a block is on (a card id isn’t a block)');
check(pk.card('k-start').id === 'k-start' && pk.card('nope') === null, 'card: one card by id');
check(pk.blockLabel(blk('a-head')) === 'Starter' && pk.blockLabel(blk('b-p-wash')) === 'If you touched trays,' && pk.blockLabel(blk('b-desk')) === 'Desk' && pk.blockLabel({ kind: 'box' }) === 'Box', 'blockLabel: the title, else the first words, else the kind’s name');
const hl = pk.huddleList();
check(hl.map((x) => x.block.id).join(',') === 'a-two,a-steps,a-order,a-times,a-greet,a-pour,a-calls,a-words,a-stuck,b-p-yes,b-p-look,b-p-away,b-p-new,b-p-wash', 'the huddle list: each card’s points, or its titled sections when it has no points, in printed order');
check(hl[9].card.id === 'k-when' && hl[9].n === 1 && hl[0].n === 1 && hl[8].n === 9, '…numbered within each card');
check(pk.issues().length === 0, 'the sample has nothing to fix: ' + pk.issues().map((i) => i.text).join(' | '));

console.log('\n2. Junk is skipped, never thrown on');
const junk = { cards: [
  null, 'text', { name: 'No id', sides: { front: [] } },
  { id: 'j1', name: 'Junk card', accent: 'red;background:url(x)', extra: 1, sides: { side3: [{ id: 'j-x', kind: 'box', panel: 1, title: 'Lost side' }], back: 'nope', front: [
    null, 7, { kind: 'box', panel: 1, title: 'No id' }, { id: 'j-dup', kind: 'box', panel: 1, title: 'First' }, { id: 'j-dup', kind: 'box', panel: 1, title: 'Second' },
    { id: 'j-k', kind: 'banner', panel: 1, title: 'Unknown kind' }, { id: 'j-p', kind: 'box', panel: 9, title: 'Off the page' }, { id: '__proto__', kind: 'box', panel: 1, title: 'Reserved' },
    { id: 'j-s', kind: 'box', panel: '2', title: 5, lines: 'not a list', quiet: { x: 1 } },
    { id: 'j-list', kind: 'bullets', panel: 3, items: [null, 'text', { lead: 3, text: 'kept', extra: 'x' }] },
    { id: 'j-flag', kind: 'group', panel: 4, title: 'Flags', accent: 'yes', bottom: 1, colour: 'red' },
    { id: 'j-map', kind: 'map', panel: 4, title: 'Nowhere' }, { id: 'j1', kind: 'box', panel: 1, title: 'A card’s id' },
    { id: 'j-cnt', kind: 'writein', panel: 4, title: 'W', pairs: 99, labels: ['a', 7, null] }] } },
  { id: 'j1', name: 'Same id', sides: { front: [] } },
  { id: 'j2', name: 'No sides' }] };
let jc = null, threw = '';
try { jc = pk.cards(junk); } catch (e) { threw = String(e && e.stack || e); }
check(!threw, 'cards() on a hand-edited mess doesn’t throw' + (threw ? ': ' + threw.slice(0, 200) : ''));
jc = jc || [];
check(jc.length === 2 && jc.map((c) => c.id).join(',') === 'j1,j2', 'cards that aren’t objects, have no id, or reuse an id are skipped');
check(jc[0] && jc[0].accent === '', 'a colour that isn’t #RRGGBB is dropped: it would land in a style attribute');
check(jc[0] && ids(jc[0].sides.front) === 'j-dup,j-s,j-list,j-flag,j-map,j-cnt', 'blocks skipped: not objects, no id, a reserved id, a second block with an id already used (by a block or a card), an unknown kind, a panel that isn’t 1 to 4 (“2” as text reads as 2)');
check(jc[0] && jc[0].sides.back.length === 0 && jc[1].sides.front.length === 0 && jc[1].sides.back.length === 0, 'a side that isn’t a list, an unknown side and no sides at all read as empty');
const js = jc[0] ? jc[0].sides.front.find((b) => b.id === 'j-s') : null;
check(js && js.title === '5' && same(js.lines, []) && js.quiet === '' && js.panel === 2, 'a field of the wrong type falls back to empty; a number in a text field reads as text');
const jl = jc[0] ? jc[0].sides.front.find((b) => b.id === 'j-list') : null;
check(jl && jl.items.length === 1 && jl.items[0].lead === '3' && jl.items[0].text === 'kept' && !('extra' in jl.items[0]), 'list lines that aren’t objects are skipped; fields it doesn’t know are left out');
const jg = jc[0] ? jc[0].sides.front.find((b) => b.id === 'j-flag') : null;
check(jg && jg.accent === false && jg.bottom === false && !('colour' in jg), 'flags that aren’t true read as false');
const jw = jc[0] ? jc[0].sides.front.find((b) => b.id === 'j-cnt') : null;
check(jw && jw.pairs === 6 && same(jw.labels, ['a', '7']), 'a count is kept within its limits; lines that aren’t text are skipped');
check(same(pk.cards(null), []) && same(pk.cards({}), []) && same(pk.cards({ cards: 'x' }), []) && same(pk.cards([]), []), 'nothing, no cards list or a list of the wrong kind: no cards');
let ji = [];
try { ji = pk.issues(junk); } catch (e) { threw = String(e && e.stack || e); }
const has = (re) => ji.some((i) => re.test(i.text));
check(!threw && ji.length >= 18, 'issues() lists what doesn’t print or isn’t read (' + ji.length + ')');
check(has(/Card 1 isn’t readable/) && has(/Card 3 \(No id\) has no usable id/) && has(/Card 5 \(Same id\) has the same id/) && has(/No sides\) has no sides/), '…cards it skipped, and why');
check(has(/front block 3 has no usable id/) && has(/same id as something else/) && has(/kind the app doesn’t know \(banner\)/) && has(/no panel 1 to 4/) && has(/side the packet doesn’t use \(side3\)/) && has(/back isn’t a list of blocks/), '…blocks it skipped, and why');
check(has(/title isn’t text/) && has(/lines isn’t a list/) && has(/items: line 1 isn’t readable/) && has(/accent isn’t yes or no/) && has(/names no room/) && has(/field the packet doesn’t use: colour/) && has(/pairs isn’t a whole number from 1 to 6/) && has(/colour isn’t one the app can use/), '…and fields it couldn’t use');
check(ji.every((i) => typeof i.text === 'string' && 'card' in i && 'id' in i), '…each with the card and block it’s about, where there is one');

console.log('\n3. The fingerprint');
const base = copy(rawCard('k-when'));
const fp0 = pk.fingerprint(base);
const fpWith = (fn) => { const c = copy(base); fn(c); return pk.fingerprint(c); };
function strings(node, at = []) {
  if (typeof node === 'string') return [at];
  if (Array.isArray(node)) return node.flatMap((x, i) => strings(x, at.concat(i)));
  if (node && typeof node === 'object') return Object.keys(node).flatMap((k) => strings(node[k], at.concat(k)));
  return [];
}
const paths = strings(base).filter((p) => p[0] !== 'updated' && p[0] !== 'by');
let changed = 0;
for (const p of paths) if (fpWith((c) => { const o = p.slice(0, -1).reduce((x, k) => x[k], c); o[p[p.length - 1]] += 'x'; }) !== fp0) changed++;
check(paths.length > 60 && changed === paths.length, 'the fingerprint changes with any word on the card, one at a time (' + changed + ' of ' + paths.length + ')');
check(fpWith((c) => { c.sides.front.find((b) => b.id === 'b-p-yes').banner = true; }) !== fp0 && fpWith((c) => { c.sides.front.find((b) => b.id === 'b-p-yes').panel = 2; }) !== fp0, '…with a flag, or a block moved to another panel');
check(fpWith((c) => { c.sides.front.reverse(); }) !== fp0 && fpWith((c) => { c.sides.front.pop(); }) !== fp0 && fpWith((c) => { c.sides.back[4].items.push({ code: 'RED', text: 'Fire' }); }) !== fp0, '…with blocks reordered, one taken off, or a line added');
check(fpWith((c) => { c.sides.front.find((b) => b.id === 'b-own').pairs = 3; }) !== fp0, '…with a number');
check(fpWith((c) => { c.updated = '2030-01-01'; c.by = 'ZZ'; }) === fp0, 'not with updated or by');
check(fpWith((c) => { c.approval = { name: 'X', date: '2026-01-01', hash: 'abc' }; }) === fp0, 'not with the approval itself');
check(fpWith((c) => { const b = c.sides.front[0]; const t = b.title; delete b.title; b.title = t; }) === fp0, 'not with the order fields are written in');
check(pk.fingerprint('k-when') === fp0 && pk.fingerprint('k-start') !== fp0 && /^[0-9a-f]{16}$/.test(fp0), 'by id: the card on this phone; another card differs');
check(typeof pk.fingerprint(null) === 'string' && typeof pk.fingerprint('nope') === 'string', 'no card: still a fingerprint, never a throw');

console.log('\n4. Approvals');
check(!pk.isApproved('k-when') && pk.approvalOf('k-when') === null && pk.card('k-when').approval === null, 'nothing is approved to start with');
check(pk.approve('k-when', '  Pat  ', '2026-01-12') === true, 'approve a card');
check(pk.isApproved('k-when') && same(pk.approvalOf('k-when'), { name: 'Pat', date: '2026-01-12', by: st.whoAmI() }), '…approved by Pat on 1/12, recorded with this phone’s initials');
check(pk.card('k-when').approval.name === 'Pat' && pk.card('k-start').approval === null, '…cards() carries it; the other card isn’t approved');
check(rawCard('k-when').updated === '2026-01-11', '…approving isn’t a change to the words, so the card’s date stays');
check(!pk.approve('k-when', ' ', '2026-01-12') && !pk.approve('k-when', 'Pat', '1/12/26') && !pk.approve('nope', 'Pat', '2026-01-12') && !pk.approve('k-when', 7, '2026-01-12'), 'no name, a date that isn’t YYYY-MM-DD, or no such card: nothing approved');
// A change that doesn't come through the helpers (another part of the app, a file edited by hand).
st.edit('packet', (d) => { rawBlock('b-p-yes', d).action = 'offer what is on it, kindly.'; });
check(!pk.isApproved('k-when') && pk.approvalOf('k-when') === null && pk.card('k-when').approval === null, 'a word changed: not approved, wherever it’s read');
st.edit('packet', (d) => { rawBlock('b-p-yes', d).action = 'offer what is on it.'; });
pk.approve('k-when', 'Pat', '2026-01-12');
st.S.packet.local.cards[1].sides.back[5].items[1].value = 'Sample-Guest2';
check(!pk.isApproved('k-when'), 'a file edited by hand (no edit, no date): not approved');
st.S.packet.local.cards[1].sides.back[5].items[1].value = 'Sample-Guest';
check(pk.isApproved('k-when'), '(put back exactly: the approval matches again; nothing stored changed)');
const typed = copy(rawCard('k-when')); typed.approval = { name: 'Pat', date: '2026-01-12' };
const typed2 = copy(rawCard('k-when')); typed2.approval = { name: 'Pat', date: '2026-01-12', hash: '0000000000000000' };
const typed3 = copy(rawCard('k-when')); typed3.approval.date = 'soon';
check(pk.approvalOf(typed) === null && pk.approvalOf(typed2) === null && pk.approvalOf(typed3) === null && pk.approvalOf(null) === null, 'an approval typed in by hand (no fingerprint, the wrong one, no real date) doesn’t count');
// Through the helpers a screen writes with: the stale approval is taken off, so undoing doesn't bring it back.
let err = '';
st.edit('packet', (d) => { err = pk.setField(d, 'b-p-look', 'because', 'Mistakes happen.'); });
check(err === '' && !pk.isApproved('k-when') && !('approval' in rawCard('k-when')), 'setField: a change takes the approval off the card');
st.edit('packet', (d) => { pk.setField(d, 'b-p-look', 'because', ''); });
check(!pk.isApproved('k-when') && !('because' in rawBlock('b-p-look')), '…and changing it back doesn’t bring it back');
pk.approve('k-when', 'Pat', '2026-01-12');
check(pk.unapprove('k-when') === true && !pk.isApproved('k-when') && !('approval' in rawCard('k-when')) && pk.unapprove('nope') === false, 'unapprove takes it off; no such card, nothing');
// A merge: one phone approves while another changes a word. The merged card has both, and isn't approved.
{
  const b0 = copy(st.S.packet.local);
  const mine = copy(b0); const c = mine.cards[1]; c.approval = { name: 'Pat', date: '2026-01-12', by: 'AA', hash: pk.fingerprint(c) };
  const theirs = copy(b0); theirs.cards[1].sides.front.find((b) => b.id === 'b-p-new').because = 'Changed on the other phone.';
  const m = merge.mergeDoc(b0, mine, theirs);
  check(m.doc.cards[1].approval && m.doc.cards[1].sides.front.find((b) => b.id === 'b-p-new').because === 'Changed on the other phone.' && m.conflicts.length === 0, '(a merge keeps the approval and the other phone’s change, no clash)');
  check(pk.approvalOf(m.doc.cards[1]) === null && !pk.isApproved('k-when', m.doc) && pk.cards(m.doc)[1].approval === null, 'a merge: the approval was for the card before the change, so it doesn’t count');
}
check(pk.dropStale({ cards: [Object.assign(copy(rawCard('k-when')), { approval: { name: 'X', date: '2026-01-01', hash: 'x' } }), null] }) === 1 && pk.dropStale(null) === 0, 'dropStale takes off approvals that no longer match, and says how many');

console.log('\n5. Reading a packet from a file');
let r = pk.readPacket(FILE);
check(r.ok && same(r.counts, { cards: 2, blocks: 26, points: 5 }), 'the sample reads: 2 cards, 26 blocks, 5 points' + (r.ok ? '' : ': ' + r.error));
check(r.ok && deepEq(r.doc, FILE) && r.doc !== FILE && r.doc.cards[0] !== FILE.cards[0], 'a good file round-trips exactly, as a copy');
const withApproval = copy(FILE); withApproval.cards[1].approval = { name: 'Pat', date: '2026-01-12', by: 'AA', hash: pk.fingerprint(FILE.cards[1]) }; withApproval.gone = { 'b-x': '2026-01-01T00:00:00Z' };
r = pk.readPacket(withApproval);
check(r.ok && !('approval' in r.doc.cards[1]) && !('gone' in r.doc), 'nothing comes in approved: an approval in the file is left out (and so are deletion markers)');
const noType = copy(FILE); delete noType.type; delete noType.schema; delete noType.updated;
r = pk.readPacket(noType);
check(r.ok && r.doc.type === 'the-sheet-packet' && r.doc.schema === 1 && r.doc.updated === localKey(), 'a file without its type, schema or date reads, dated today');
const marked = copy(FILE); marked.cards[0].sides.front[1].lines[0].lead = '<img src=x onerror=alert(1)> Read';
r = pk.readPacket(marked);
check(r.ok && r.doc.cards[0].sides.front[1].lines[0].lead === '<img src=x onerror=alert(1)> Read', 'markup in a word comes back as it is: escaping is the screen’s job');
const badCase = (label, change, re) => {
  const j = copy(FILE); change(j);
  const res = pk.readPacket(j);
  check(!res.ok && re.test(res.error), label + ': ' + (res.ok ? 'read anyway' : res.error));
};
const front = (j, i = 0) => j.cards[i].sides.front;
check(!pk.readPacket(null).ok && !pk.readPacket([]).ok && !pk.readPacket('text').ok && /isn’t a training packet/.test(pk.readPacket(7).error), 'nothing, a list, text or a number: not a packet');
badCase('another kind of file', (j) => { j.type = 'the-sheet-card3'; }, /isn’t a training packet/);
badCase('a newer schema', (j) => { j.schema = 2; }, /newer version of the app/);
badCase('a schema that isn’t one', (j) => { j.schema = 'one'; }, /schema isn’t one the app knows/);
badCase('no cards list', (j) => { delete j.cards; }, /no cards list/);
badCase('no cards', (j) => { j.cards = []; }, /has no cards/);
badCase('something else at the top', (j) => { j.notes = 'x'; }, /something the packet doesn’t use: notes/);
badCase('a date that isn’t one', (j) => { j.updated = '1/11/26'; }, /updated isn’t a date/);
badCase('a card that isn’t readable', (j) => { j.cards[1] = 'card'; }, /^Card 2 isn’t readable/);
badCase('a card with no id', (j) => { delete j.cards[0].id; }, /^Card 1 \(Starter card\) has no usable id/);
badCase('a card with a reserved id', (j) => { j.cards[0].id = 'constructor'; }, /has no usable id/);
badCase('two cards with one id', (j) => { j.cards[1].id = 'k-start'; }, /^Card 2 \(Second card\) has the same id as something else in the file: k-start/);
badCase('a field a card doesn’t use', (j) => { j.cards[0].colour = 'green'; }, /Starter card\) has a field the packet doesn’t use: colour/);
badCase('a card with no name', (j) => { j.cards[0].name = ' '; }, /^Card 1 has no name/);
badCase('an eyebrow that isn’t text', (j) => { j.cards[0].eyebrow = ['x']; }, /eyebrow isn’t text/);
badCase('a colour that isn’t one', (j) => { j.cards[0].accent = 'green'; }, /accent isn’t a colour like #1F5FCC/);
badCase('a card date that isn’t one', (j) => { j.cards[0].updated = 'today'; }, /updated isn’t a date/);
badCase('a card with no sides', (j) => { delete j.cards[0].sides; }, /has no sides/);
badCase('a side it doesn’t use', (j) => { j.cards[0].sides.inside = []; }, /side the packet doesn’t use: inside/);
badCase('a side that isn’t a list', (j) => { j.cards[1].sides.back = {}; }, /the back isn’t a list of blocks/);
badCase('a card with nothing on it', (j) => { j.cards[0].sides = { front: [], back: [] }; }, /Starter card\) has nothing on it/);
badCase('a block that isn’t readable', (j) => { front(j)[2] = null; }, /^Card 1 \(Starter card\), front block 3 isn’t readable/);
badCase('a block with no id', (j) => { delete front(j)[2].id; }, /front block 3 has no usable id/);
badCase('a block id with a space', (j) => { front(j)[2].id = 'has space'; }, /front block 3 has no usable id/);
badCase('two blocks with one id', (j) => { front(j, 1)[3].id = 'b-p-yes'; }, /Second card\), front block 4 \(b-p-yes\) has the same id as something else/);
badCase('a block with a card’s id', (j) => { j.cards[1].sides.back[0].id = 'k-start'; }, /back block 1 \(k-start\) has the same id/);
badCase('a kind it doesn’t use', (j) => { front(j)[2].kind = 'banner'; }, /\(a-greet\) is a kind the packet doesn’t use: banner/);
badCase('panel 0', (j) => { front(j)[2].panel = 0; }, /has no panel 1 to 4/);
badCase('panel 5', (j) => { front(j)[2].panel = 5; }, /has no panel 1 to 4/);
badCase('a panel written as text', (j) => { front(j)[2].panel = '3'; }, /has no panel 1 to 4/);
badCase('a field a block doesn’t use', (j) => { front(j)[2].colour = 'red'; }, /\(a-greet\) has a field the packet doesn’t use: colour/);
badCase('a field of another kind', (j) => { front(j)[2].trigger = 'If…'; }, /has a field the packet doesn’t use: trigger/);
badCase('a flag that isn’t yes or no', (j) => { front(j)[2].bottom = 'yes'; }, /bottom isn’t yes or no/);
badCase('a number where words go', (j) => { front(j)[2].title = 5; }, /title isn’t text/);
badCase('title lines that aren’t a list', (j) => { front(j)[0].title = 'Starter'; }, /title isn’t a list of lines/);
badCase('a line in a list of lines that isn’t text', (j) => { front(j)[0].title = ['Starter', 7]; }, /title isn’t a list of lines/);
badCase('a list that isn’t one', (j) => { front(j)[2].items = 'Smile first.'; }, /items isn’t a list/);
badCase('a list line that isn’t readable', (j) => { front(j)[2].items[1] = 'Offer a menu.'; }, /items: line 2 isn’t readable/);
badCase('a list line with a field it doesn’t use', (j) => { front(j)[2].items[0].bold = true; }, /items: line 1 has a field the packet doesn’t use: bold/);
badCase('a list line with the wrong type', (j) => { front(j, 1)[8].chips[1].solid = 'yes'; }, /chips: line 2: solid isn’t yes or no/);
badCase('a count out of range', (j) => { front(j, 1)[4].pairs = 7; }, /pairs isn’t a whole number from 1 to 6/);
badCase('a count that isn’t whole', (j) => { front(j, 1)[4].pairs = 1.5; }, /pairs isn’t a whole number/);
badCase('a floor plan with no room', (j) => { delete j.cards[1].sides.back[1].room; }, /\(b-map-main\) names no room/);
badCase('a room that isn’t an id', (j) => { j.cards[1].sides.back[1].room = 'main room'; }, /room isn’t a room id/);
badCase('a block with no words', (j) => { front(j)[2] = { id: 'a-greet', kind: 'bullets', panel: 3, title: ' ', items: [{ text: '' }] }; }, /\(a-greet\) has no words/);
badCase('a card date in the wrong place', (j) => { front(j)[2].updated = '2026-01-01'; }, /has a field the packet doesn’t use: updated/);

console.log('\n6. Loading a packet');
pk.replacePacket(pk.readPacket(FILE).doc);
check(deepEq(st.S.packet.local.cards, FILE.cards) && st.S.packet.local.type === 'the-sheet-packet' && st.S.packet.local.updated === localKey() && !('gone' in st.S.packet.local), 'loading puts the cards on the phone exactly, dated today');
const less = copy(FILE);
less.cards = less.cards.filter((c) => c.id !== 'k-start');
less.cards[0].sides.front = less.cards[0].sides.front.filter((b) => b.id !== 'b-p-look');
pk.replacePacket(pk.readPacket(less).doc);
let g = st.S.packet.local.gone || {};
check(pk.cards().length === 1 && !!g['k-start'] && !!g['a-pour'] && !!g['b-p-look'] && !g['b-p-yes'] && !g['k-when'], 'what a loaded file leaves out (a card and its blocks, one block) gets a deletion marker, so an old copy can’t bring it back; nothing else is marked');
pk.replacePacket(pk.readPacket(FILE).doc);
g = st.S.packet.local.gone || {};
check(pk.cards().length === 2 && !g['k-start'] && !g['b-p-look'] && !g['a-pour'], '…and a file that has them again brings them back and lifts the markers');
pk.approve('k-start', 'Pat', '2026-01-12');
pk.replacePacket(pk.readPacket(FILE).doc);
check(!pk.isApproved('k-start') && !('approval' in rawCard('k-start')), 'loading takes every approval off: they’re recorded again once the words are checked');
const sneaky = pk.readPacket(FILE).doc; sneaky.cards[0].approval = { name: 'Pat', date: '2026-01-12', hash: pk.fingerprint(sneaky.cards[0]) };
pk.replacePacket(sneaky);
check(!pk.isApproved('k-start') && !('approval' in rawCard('k-start')), '…even from a packet that didn’t come through readPacket');

console.log('\n7. Deleting a block, and putting it back');
pk.approve('k-when', 'Pat', '2026-01-12');
const rec = pk.removeItem('b-p-away');
check(rec && rec.card === 'k-when' && rec.side === 'front' && rec.index === 5 && rec.after === 'b-own' && rec.block.id === 'b-p-away' && rec.block.banner === true, 'removeItem gives back what it took and where from');
check(!blk('b-p-away') && !!(st.S.packet.local.gone || {})['b-p-away'] && pk.points('k-when').map((p) => p.n).join('') === '1234', '…the block is gone with a deletion marker, and the points renumber');
check(rawCard('k-when').updated === localKey() && rawCard('k-when').by === st.whoAmI() && !('approval' in rawCard('k-when')) && rawCard('k-start').updated === '2026-01-10', '…the card is marked changed, today, by this phone, and its approval is off; the other card is untouched');
const beforeNothing = JSON.stringify(st.S.packet.local);
check(pk.removeItem('nope') === null && pk.removeItem('k-when') === null && JSON.stringify(st.S.packet.local) === beforeNothing, 'deleting something that isn’t a block changes nothing (a card can’t be deleted this way)');
check(pk.putBack(rec) === true && blk('b-p-away') && blk('b-p-away').n === 3 && rawCard('k-when').sides.front[5].id === 'b-p-away' && !(st.S.packet.local.gone || {})['b-p-away'], 'putBack puts it where it was, after the same block, and lifts the marker');
check(!pk.isApproved('k-when'), '…but not the approval: undoing a change doesn’t bring that back');
check(pk.putBack(rec) === false && pk.putBack(null) === false && pk.putBack({ card: 'nope', side: 'front', index: 0, block: rec.block }) === false, 'putting back what’s already there, nothing, or onto a card that’s gone: nothing');
const rec2 = pk.removeItem('b-p-yes');
st.edit('packet', (d) => { const f = d.cards[1].sides.front; f.splice(f.findIndex((b) => b.id === 'b-g-guests'), 1); });
check(pk.putBack(rec2) === true && rawCard('k-when').sides.front[2].id === 'b-p-yes', 'when the block it followed is gone too, it goes back at the same place in the list');

console.log('\n8. The helpers screens write through');
const work = copy(FILE);
const wb = (id) => { for (const c of work.cards) for (const s of ['front', 'back']) { const b = (c.sides[s] || []).find((x) => x.id === id); if (b) return b; } return null; };
work.cards[1].approval = { name: 'Pat', date: '2026-01-12', hash: pk.fingerprint(work.cards[1]) };
check(pk.setField(work, 'b-p-new', 'because', 'Plan ahead.') === '' && wb('b-p-new').because === 'Plan ahead.', 'setField writes one field');
check(work.cards[1].updated === localKey() && work.cards[1].by === st.whoAmI() && !('approval' in work.cards[1]) && work.cards[0].updated === '2026-01-10', '…marks the card changed and takes its stale approval off');
work.cards[1].updated = '2026-01-02';
const w1 = JSON.stringify(work);
check(pk.setField(work, 'b-p-new', 'because', 'Plan ahead.') === '' && JSON.stringify(work) === w1, 'writing what’s already there changes nothing, not even the date');
check(pk.setField(work, 'b-p-new', 'banner', false) === '' && !('banner' in wb('b-p-new')) && JSON.stringify(work) === w1, 'an empty or false value is left out of the file, so a field never set and one set back to empty read the same');
pk.setField(work, 'b-p-new', 'because', '');
check(!('because' in wb('b-p-new')), '…clearing a field takes it out');
check(pk.setField(work, 'b-p-new', 'title', 5) === 'title isn’t text' && pk.setField(work, 'b-p-new', 'colour', 'x') === 'A point doesn’t have colour.' && pk.setField(work, 'b-own', 'pairs', 9) === 'pairs isn’t a whole number from 1 to 6' && pk.setField(work, 'nope', 'title', 'x') === 'Nothing with that id.', 'a value of the wrong type, a field the kind doesn’t have, or no such block: refused, with why');
check(pk.setField(work, 'b-map-main', 'room', '') === 'A floor plan block needs a room.', 'a floor plan can’t lose its room');
check(pk.setField(work, 'a-greet', 'items', [{ lead: 'Nod.', text: '' }, { lead: '', text: 'Wave.' }]) === '' && same(wb('a-greet').items, [{ lead: 'Nod.' }, { text: 'Wave.' }]), 'a list is written whole, empty fields left out');
check(pk.setField(work, 'a-greet', 'items', [{ lead: 'Nod.', wave: 1 }]) === 'items: line 1 has a field the packet doesn’t use: wave', '…and checked line by line');
check(pk.setField(work, 'b-p-new', 'accent', true) === '' && wb('b-p-new').accent === true, 'flags are fields too');
check(pk.setField(work, 'k-start', 'eyebrow', 'Sample · Two') === '' && work.cards[0].eyebrow === 'Sample · Two' && pk.setField(work, 'k-start', 'accent', '#000') === 'accent isn’t a colour like #1F5FCC' && pk.setField(work, 'k-start', 'name', '') === 'A card needs a name.' && pk.setField(work, 'k-start', 'sides', []) !== '' && pk.setField(work, 'b-p-new', 'panel', 2) !== '' && pk.setField(work, 'b-p-new', 'id', 'x') !== '', 'a card’s name, eyebrow and colour, checked the same way');
check(pk.fieldError('point', 'trigger', 'If…') === '' && pk.fieldError('point', 'trigger', 3) === 'trigger isn’t text' && pk.fieldError('box', 'panel', 2) === '' && pk.fieldError('box', 'panel', 6) === 'panel isn’t 1 to 4' && pk.fieldError('nope', 'title', 'x') === 'The packet doesn’t have that kind of block.', 'fieldError: the same checks, for a screen to show before it writes');
const nid = pk.addBlock(work, 'k-when', 'front', 2, 'point');
check(/^[A-Za-z0-9_.~:@+-]+$/.test(nid) && wb(nid) && wb(nid).kind === 'point' && wb(nid).panel === 2, 'addBlock adds an empty block of a kind, with an id of its own');
check(pk.cards(work)[1].sides.front.filter((b) => b.panel === 2).map((b) => b.id).pop() === nid && pk.points(work.cards[1].id, work).find((p) => p.block.id === nid).n === 5, '…at the end of its panel, numbered among the points');
const nid2 = pk.addBlock(work, 'k-when', 'front', 1, 'group', 'b-p-look');
check(pk.panelsOf(pk.cards(work)[1], 'front')[0].map((b) => b.id).join(',') === 'b-head,b-g-guests,b-p-yes,' + nid2 + ',b-p-look', '…or before a block');
check(pk.addBlock(work, 'k-when', 'front', 5, 'point') === '' && pk.addBlock(work, 'k-when', 'inside', 1, 'point') === '' && pk.addBlock(work, 'k-when', 'front', 1, 'banner') === '' && pk.addBlock(work, 'nope', 'front', 1, 'point') === '' && pk.addBlock(work, 'k-when', 'front', 2, 'point', 'b-desk') === '', 'no panel 5, no third side, no unknown kind, no unknown card, and “before” must be on the same side: nothing added');
check(pk.moveBlock(work, 'b-p-yes', 2) === true && wb('b-p-yes').panel === 2 && pk.points('k-when', work).find((p) => p.block.id === 'b-p-yes').n === 5 && pk.points('k-when', work)[0].block.id === 'b-p-look', 'moveBlock: to the end of another panel, and the numbering follows');
check(pk.moveBlock(work, 'b-p-yes', 1, 'b-p-look') === true && pk.panelsOf(pk.cards(work)[1], 'front')[0].map((b) => b.id).slice(-2).join(',') === 'b-p-yes,b-p-look', '…or before a block');
work.cards[1].updated = '2026-01-03';
const w2 = JSON.stringify(work);
check(pk.moveBlock(work, 'b-p-yes', 1, 'b-p-look') === true && pk.moveBlock(work, 'b-own', 4) === true && JSON.stringify(work) === w2, '…a move to where it already is changes nothing, not even the date');
check(pk.moveBlock(work, 'b-p-yes', 7) === false && pk.moveBlock(work, 'b-p-yes', 1, 'b-desk') === false && pk.moveBlock(work, 'nope', 1) === false && pk.moveBlock(work, 'b-p-yes', 1, 'b-p-yes') === false, 'no panel 7, no move to the other side, no such block, and not before itself');
check(pk.cards(work)[1].approval === null && pk.issues(work).length === 0, 'none of it leaves anything the readers can’t use');

console.log('\n9. Blanks for Follow-ups');
const bl = pk.blanks();
check(bl.length === 1 && bl[0].kind === 'packet' && bl[0].card === 'k-start' && bl[0].id === 'a-pour' && same(bl[0].blanks, ['how full?']) && bl[0].title === 'Starter card: Pouring', 'a [blank] in a block is listed with its card and block');
st.edit('packet', (d) => { d.cards[1].eyebrow = 'Sample · [which card?]'; rawBlock('b-p-new', d).title = 'Out of [what?]'; });
const bl2 = pk.blanks();
check(bl2.length === 3 && bl2.some((b) => b.id === 'k-when' && b.card === 'k-when' && b.title === 'Second card' && b.blanks[0] === 'which card?') && bl2.some((b) => b.id === 'b-p-new' && b.title === 'Second card: Out of ___'), 'in a card’s own words too; a block’s title shows its blank as ___');

console.log('\n10. Rooms for floor plan blocks');
check(pk.mapRoom(blk('b-map-main')).state === 'ok' && pk.mapRoom(blk('b-map-main')).room.id === 'r-main', 'a room in the version in use');
check(pk.mapRoom(blk('b-map-gone')).state === 'missing' && pk.mapRoom(blk('b-map-gone')).room === null && pk.mapRoom({}).state === 'missing' && pk.mapRoom(null).state === 'missing', 'a room that isn’t there, or no room: missing');
st.edit('plans', (d) => { d.versions.find((v) => v.id === 'v-now').rooms.find((x) => x.id === 'r-patio').closed = true; });
check(pk.mapRoom(blk('b-map-patio')).state === 'closed', 'a room closed for work says so');
check(pk.mapRoom('r-patio', { live: 'v-next', versions: st.P().versions }).state === 'closed' && pk.mapRoom('r-main', { live: 'v-gone', versions: st.P().versions }).state === 'missing', 'by room id, against other plans: no version in use means missing');

console.log('\n11. Import a file');
st.S.packet.local = null; st.S.packet.base = null;
answer = true;
await more.importText(JSON.stringify(FILE));
check(pk.cards().length === 2 && deepEq(st.S.packet.local.cards, FILE.cards) && /Training packet loaded: 2 cards/.test(toastEl.textContent), 'Import a file takes a packet.json');
check(/Load this training packet\? 2 cards \(Starter card, Second card\), 26 blocks\./.test(asked) && /Nothing comes in approved/.test(asked) && !/replaces/.test(asked), '…after saying what’s in it, and that nothing comes in approved');
const kept = JSON.stringify(st.S.packet.local);
const broken = copy(FILE); broken.cards[1].sides.front[2].kind = 'banner';
await more.importText(JSON.stringify(broken));
check(JSON.stringify(st.S.packet.local) === kept && /^Not loaded\. Card 2 \(Second card\), front block 3 \(b-p-yes\) is a kind the packet doesn’t use: banner/.test(toastEl.textContent), '…a file that doesn’t add up changes nothing, and says what’s wrong');
const fewer = copy(FILE); fewer.cards.pop();
answer = false;
await more.importText(JSON.stringify(fewer));
check(JSON.stringify(st.S.packet.local) === kept && /It replaces the training packet on this phone/.test(asked), '…saying no to the question changes nothing');
answer = true;
st.S.settings.perm = Object.assign({}, st.S.settings.perm, { train: { push: false } });
await more.importText(JSON.stringify(fewer));
check(JSON.stringify(st.S.packet.local) === kept && /can only view the training repo/.test(toastEl.textContent), '…nor does it on a phone whose key can only view the training repo');
st.S.settings.perm.train = { push: true };
const untyped = copy(FILE); delete untyped.type;
await more.importText(JSON.stringify(untyped));
check(pk.cards().length === 2 && /Training packet loaded/.test(toastEl.textContent), 'a packet without its type is still known by its cards and sides');
check(pk.isPacket(FILE) && pk.isPacket(untyped) && !pk.isPacket(fixture('book.json')) && !pk.isPacket(fixture('card3.json')) && !pk.isPacket(fixture('sidework.json')) && !pk.isPacket(null) && !pk.isPacket({ cards: [] }), '…while a book, an allergen card or a sidework plan is never taken for a packet');
const json = JSON.parse(more.backupJSON());
check(json.data.packet && json.data.packet.local && json.data.packet.local.cards.length === 2, 'a backup file carries the packet');

T.done();
