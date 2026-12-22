// A lead's phone with a marker in every place a name can live, for tests that follow a name to the screens. Every
// marker is ZQ<n>QZ. Condensed from the floor pack's privacy test (floorpack.test.mjs): the people list, Crew, every
// `by`, approvers, the kitchen's checker, settings, the print log's `where`, follow-ups, trainees, notes, counts, keys,
// lists and cards a pack leaves out, floor plan versions not in use, the whole sidework plan, and a field the app
// doesn't know yet on every object. All made up. markerPhone() gives the phone's storage; sign(P) puts the names on the approvals and the check
// once its modules are loaded.
import { fullPhone } from './fixtures.mjs';

export const MARK = /ZQ\d+QZ/;
const deep = (node, fn) => { if (Array.isArray(node)) node.forEach((x) => deep(x, fn)); else if (node && typeof node === 'object') { fn(node); for (const v of Object.values(node)) deep(v, fn); } };

export function markerPhone() {
  const markers = [];
  const mark = (place) => { const m = 'ZQ' + (markers.length + 1) + 'QZ'; markers.push([place, m]); return m; };
  const s = fullPhone({ clash: false });
  const b = s.book.local;
  b.roles.push({ id: 'r-x', name: 'Lead / PIC' }, { id: 'expo', name: 'Expo' });
  b.lists.push({ id: 'l-pic', name: 'Lead and PIC', role: 'r-x', byBlock: true, updated: '2026-01-15' }, { id: 'l-expo', name: 'Expo', role: 'expo', byBlock: true, updated: '2026-01-15' });
  b.tasks.push({ id: 'i-pic', list: 'l-pic', block: 'open', text: 'Walk the room', updated: '2026-01-15' }, { id: 'i-expo', list: 'l-expo', block: 'lunch', text: 'Expo window wiped', updated: '2026-01-15' });
  b.people = [mark('the book’s people list')];
  b.links = [{ id: 'l1', label: mark('a link’s label'), url: 'https://example.com/' + mark('a link’s address') }];
  b.messaging = mark('the chat app’s name'); b.posName = mark('the POS name'); b.outlets = [mark('an outlet')]; b.subtitle = mark('the book’s subtitle');
  b.training.forEach((k) => { k.text += ' ' + mark('a training skill'); });
  const lead = b.lists.find((l) => l.role === 'lead');
  lead.name += ' ' + mark('a Lead list’s name');
  b.tasks.filter((t) => t.list === lead.id).forEach((t) => { t.text += ' ' + mark('a Lead list’s item'); });
  b.roles.find((r) => r.id === 'lead').name += ' ' + mark('the Lead role’s name');
  b.tasks.find((t) => t.id === 'i-pic').text += ' ' + mark('a Lead / PIC list’s item');
  const dc = b.cards.find((c) => c.draft); dc.title += ' ' + mark('a draft card');
  const dl = b.lists.find((l) => l.draft); dl.name += ' ' + mark('a draft list');
  s.priv = { staffPlan: { note: mark('the staffing plan'), days: [{ who: mark('a name on the staffing plan') }] }, cards: [{ id: 'pc-1', title: mark('a private card'), why: mark('a private card’s words'), steps: [], updated: '2026-01-15' }] };
  // No pack holds the sidework plan (since 1.23), so every word of it is marked too.
  ['positions', 'procedures', 'tasks', 'lineups'].forEach((k) => s.side.local[k].forEach((x) => { x.name += ' ' + mark('the sidework plan’s ' + k); }));
  const pl = s.plans.local;
  pl.versions.filter((v) => v.id !== pl.live).forEach((v) => { v.name += ' ' + mark('a floor plan version not in use'); (v.rooms || []).forEach((r) => { r.name += ' ' + mark('a room in a version not in use'); }); });
  s.floor.people.forEach((p) => { p.name = mark('a name on the Crew board'); p.station += ' ' + mark('a Crew station'); p.brk = '12:00'; });
  s.floor.draft = { in: '6', name: mark('a name typed for the Crew board and not added yet'), brk: '' };
  s.trainees.forEach((t) => { t.name = mark('a trainee'); t.signoffs = { 'k-calls': '2026-01-17', [mark('a sign-off')]: '2026-01-18' }; });
  s.state.local.follow.forEach((f) => { f.text += ' ' + mark('a follow-up'); f.to = mark('who a follow-up is for'); });
  s.state.local.wins = [{ id: 'w1', text: mark('a win'), date: '2026-01-17', updated: '2026-01-17' }];
  s.state.local.printed.forEach((p) => { p.where = mark('where a printed copy went'); });
  s.state.local.printed.push({ id: 'pr-pk', what: 'pack', ref: '', drafts: false, label: 'Floor pack', where: mark('where a floor pack was posted'), date: '2026-01-10', rev: '2000-01-01', updated: '2026-01-10' });
  s.msgs = { incident: { what: mark('a message draft') } };
  s.shift.notes.forEach((n) => { n.text += ' ' + mark('a shift note'); });
  s.counts.local.history.forEach((h) => { h.by = mark('who saved a count'); });
  s.inv.local.lines.forEach((l) => { l.by = mark('who changed an inventory line'); });
  s.count.by = mark('who is counting');
  Object.assign(s.settings, { name: mark('the name this phone signs with'), initials: 'QQ', floorNames: [mark('a remembered staff name')] });
  for (const [k, label] of [['book', 'the book'], ['side', 'sidework'], ['plans', 'the floor plans'], ['packet', 'the packet'], ['menu', 'the allergen card']]) {
    const u = mark('a field the app doesn’t know yet, in ' + label), by = mark('a by, in ' + label);
    deep(s[k].local, (o) => { o.extra = u; o.by = by; });
    s[k].base = JSON.parse(JSON.stringify(s[k].local));
  }
  return { mem: s, markers, mark };
}

/* The approvals (with the approver, and who recorded it) and the kitchen's check (with its checker, who recorded it,
   and an earlier checker), made through the phone's own modules. */
export function sign(P, mark) {
  P.packet.approve('k-start', mark('who approved a card'), '2026-01-12');
  P.S.packet.local.cards.find((c) => c.id === 'k-start').approval.by = mark('who recorded an approval');
  P.c3.setStamp(P.S.menu.local, mark('the kitchen’s checker'), '2026-01-13', mark('who recorded the kitchen’s check'));
  P.S.menu.local.checkedBefore = { name: mark('an earlier kitchen checker'), date: '2026-01-02' };
}
