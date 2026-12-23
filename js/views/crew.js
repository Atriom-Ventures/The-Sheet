// The Crew board: who's on today, when they're in, and their break, scheduled and actual. It works like a whiteboard:
// one line a person, in the order they come in. One board, drawn in two places: the sheet Now's Crew button opens,
// and Lead → Crew. All of it is daily, so nothing here is setup mode's.
//
// It lives in S.floor, on this phone only, and clears overnight (rollDay in state.js):
//   { date, people: [{ id, name, in, out, station, brk, breaks: [{ start, end }] }], draft: { in, name, brk } }
// in, out and brk (the scheduled break) are 'HH:MM', or '' when nobody has said. breaks are the actual ones, and one
// with no end is still going (before 1.25 each also had a type, rest or meal). draft is what's typed in the Add boxes
// and not added yet. The names used before are S.settings.floorNames, the newest first.
//
// Times are typed short, as on the board (6, 1030, 2): readTime in util.js works out morning or afternoon.
// Every name and station goes through esc().

import { app } from '../app.js';
import { S, B, save, card, sign, hasBook, blocks, rollDay } from '../state.js';
import { esc, fmt12, toMin, nowMin, hhmmNow, readTime, uid, copyText, dayLabel, cssEsc, $, $$ } from '../util.js';
import { ICON, openSheet, closeSheet, setSheetBody, toast, armed, announce, field, input, opts } from '../ui.js';

const find = (id) => S.floor.people.find((x) => x.id === id) || null;
const nameOf = (p) => String(p.name || '').trim() || 'Someone';
const low = (s) => String(s || '').trim().toLowerCase();
const breaksOf = (p) => (Array.isArray(p.breaks) ? p.breaks : []).filter((b) => b && toMin(b.start) != null);
const lenOf = (b) => Math.max(0, toMin(b.end) - toMin(b.start));
function stations() { return (B().outlets || []).concat(['Expo', 'Runner', 'Busser', 'Host', 'Break cover', 'Lead / PIC', 'Back']); }

/* ---------- where someone stands ---------- */
const REST = 180, MEAL_FROM = 120, MEAL_BY = 300; // minutes after they came in: the marks on the breaks card
/* A meal runs 20 minutes or more; a rest is 10. */
const isMeal = (b) => b.type === 'meal' || (b.type !== 'rest' && !!b.end && lenOf(b) >= 20);
/* Whether they've had their break: a meal, or anything from a quarter of an hour before the scheduled time on. A rest
   earlier than that doesn't use the scheduled one up. */
function hadBreak(p) {
  const at = toMin(p.brk);
  return breaksOf(p).some((b) => b.end && (isMeal(b) || (at != null && toMin(b.start) >= at - 15)));
}
/* { cls, text, on, early, next }. cls: 'on' (on a break), 'off' (gone home), 'soon' (it's about time), 'late' (overdue,
   the one red) or ''. on: the break that's going. early: not in yet. next: the scheduled break, still to come.
   A scheduled break is what counts: soon from 15 minutes before it until they go, and late only past the card's limit
   (5 hours in, or 3 on a shift of 5 hours or less). With none scheduled, the card's marks count. This can't tell a
   long shift from gone home, so someone with no out time is never late without a scheduled break, and isn't watched
   any more once they've had one. */
export function personStatus(p) {
  const t = nowMin(), inM = toMin(p.in), outM = toMin(p.out), plan = toMin(p.brk), brk = breaksOf(p);
  const on = brk.find((b) => !b.end) || null, had = hadBreak(p), next = plan != null && !had && !on ? plan : null;
  const is = (cls, text, more) => Object.assign({ cls, text, on, early: false, next }, more);
  if (on) return is('on', 'On break since ' + fmt12(toMin(on.start)) + ' · ' + Math.max(0, t - toMin(on.start)) + ' min');
  if (outM != null && t >= outM) return is('off', 'Off at ' + fmt12(outM), { next: null });
  if (inM != null && t < inM) return is('', 'In at ' + fmt12(inM), { early: true });
  const last = Math.max(inM == null ? 0 : inM, ...brk.map((b) => toMin(b.end))), long = outM == null || outM - inM > MEAL_BY;
  if (next != null) {
    const limit = inM == null ? null : long ? inM + MEAL_BY : last + REST;
    if (limit != null && t > limit) return is('late', (brk.length ? 'No meal break by ' : 'No break by ') + fmt12(limit) + (long ? ', 5 hours in' : ''));
    if (t >= next) return is('soon', 'Break was due at ' + fmt12(next));
    return next - t <= 15 ? is('soon', 'Break in ' + (next - t) + ' min') : is('', 'Break at ' + fmt12(next));
  }
  if (had && outM == null) return is('', 'Break done');
  if (inM == null) return is('', '');
  const parts = [], rest = last + REST; let cls = '';
  if (outM == null || rest < outM) {
    parts.push('Rest due by ' + fmt12(rest));
    if (t > rest && outM != null) cls = 'late'; else if (rest - t <= 20) cls = 'soon';
  }
  if (outM != null && long && !had) {
    const a = inM + MEAL_FROM, z = inM + MEAL_BY;
    parts.push('Meal ' + fmt12(a) + '–' + fmt12(z));
    if (t > z) cls = 'late'; else if (t >= a && z - t <= 30 && cls !== 'late') cls = 'soon';
  }
  return is(cls, parts.join(' · ') || 'No breaks due');
}
/* The board's order: by when they're in, then as added. Whoever has gone home goes to the end. */
function sorted() {
  const at = (p) => { const m = toMin(p.in); return (personStatus(p).cls === 'off' ? 10000 : 0) + (m == null ? 2000 : m); };
  return S.floor.people.map((p, i) => ({ p, i, at: at(p) })).sort((a, b) => a.at - b.at || a.i - b.i).map((x) => x.p);
}

/* ---------- the board in a line ---------- */
/* Now's Crew button, in plain words (the screen escapes it): who's on a break and whose is next. No flags. */
export function crewLine() {
  const st = S.floor.people.map((p) => ({ p, s: personStatus(p) }));
  if (!st.length) return 'Add who’s on';
  const on = st.filter((x) => x.s.on), next = st.filter((x) => x.s.next != null).sort((a, b) => a.s.next - b.s.next)[0];
  return [st.length + ' on', on.length > 1 ? on.length + ' on break' : on.length ? nameOf(on[0].p) + ' on break' : '',
    next ? 'next break ' + nameOf(next.p) + ' ' + fmt12(next.s.next) : ''].filter(Boolean).join(' · ');
}
/* The quick view's tile, in plain words: how many are on, and a break that's overdue or about due. */
export function crewTile() {
  const st = S.floor.people.map((p) => ({ p, s: personStatus(p) }));
  if (!st.length) return 'Add who’s on';
  const onB = st.filter((x) => x.s.on).length, late = st.find((x) => x.s.cls === 'late'), soon = st.find((x) => x.s.cls === 'soon');
  return [st.filter((x) => x.s.cls !== 'off').length + ' on', onB ? onB + ' on break' : '',
    late ? nameOf(late.p) + ' break overdue' : soon ? nameOf(soon.p) + (soon.s.next != null && nowMin() >= soon.s.next ? ' due now' : ' due soon') : ''].filter(Boolean).join(' · ');
}
/* The same as a glance button. The dot on the Lead tab reads its words (main.js). */
export function floorSummary() {
  if (!hasBook()) return '';
  return '<button class="glance-b" data-act="go" data-id="#lead/crew"><span class="g-k">' + ICON.people + ' Crew</span><span class="g-v">' + esc(crewTile()) + '</span></button>';
}
/* One actual break in a few characters: 10:34–11:05a, or 11:50a–12:20p. */
function spanOf(b) {
  const a = fmt12(toMin(b.start)), z = fmt12(toMin(b.end));
  return (a.slice(-1) === z.slice(-1) ? a.slice(0, -1) : a) + '–' + z;
}
function statusText() {
  const out = ['Crew · ' + fmt12(nowMin())];
  sorted().forEach((p) => {
    const at = toMin(p.in), plan = toMin(p.brk), s = personStatus(p);
    const bits = (plan != null ? ['break ' + fmt12(plan)] : []).concat(breaksOf(p).map((b) => (b.end ? 'took ' + spanOf(b) : 'on break since ' + fmt12(toMin(b.start)))), s.cls === 'off' ? ['off at ' + fmt12(toMin(p.out))] : []);
    out.push('• ' + (at != null ? fmt12(at) + ' ' : '') + nameOf(p) + (p.station ? ' (' + p.station + ')' : '') + (bits.length ? ': ' + bits.join(', ') : ''));
  });
  sign(out); return out.join('\n');
}

/* ---------- a person's line ----------
   Its buttons say type="button": a phone's Next key looks for the next box, and stops at a button that could submit. */
/* Their actual breaks, with Start while theirs is still to come or another is due, or Back while they're on one. Once
   it's only times, a tap on them opens the person's sheet, where they can be put right. */
function actualHTML(p, s) {
  const done = breaksOf(p).filter((b) => b.end), id = esc(p.id), name = esc(nameOf(p));
  const btn = (act, cls, words, label) => '<button type="button" class="btn small' + cls + '" data-act="' + act + '" data-id="' + id + '" aria-label="' + label + '">' + words + '</button>';
  const times = done.map((b) => '<span class="fp-span">' + spanOf(b) + '</span>').join(' ');
  if (s.on) return times + btn('brk-end', ' primary', 'Back', 'Back: ' + name + '’s break is over');
  if (s.cls !== 'off' && !s.early && (s.cls || !hadBreak(p))) return times + btn('brk-start', '', 'Start', 'Start ' + name + '’s break');
  return times && '<button type="button" class="fp-times" data-act="fp-edit" data-id="' + id + '">' + times + (done.length === 1 ? ' <span class="fp-len">' + lenOf(done[0]) + ' min</span>' : '') + '<span class="sr">, change</span></button>';
}
function rowHTML(p) {
  const s = personStatus(p), id = esc(p.id), at = toMin(p.in), plan = toMin(p.brk);
  return '<li class="fp' + (s.cls ? ' ' + s.cls : '') + '" id="fp-row-' + id + '">' +
    '<button type="button" class="fp-who" data-act="fp-edit" data-id="' + id + '"><span class="fp-in mono">' + (at != null ? fmt12(at) : '–') + '</span> <span class="fp-n">' + esc(nameOf(p)) + ' ' + (p.station ? '<span class="fp-s">' + esc(p.station) + '</span>' : '') + '</span><span class="sr">, change</span></button>' +
    '<input class="fp-brk crew-t" data-cb="' + id + '" value="' + (plan != null ? fmt12(plan) : '') + '" inputmode="numeric" enterkeyhint="next" autocomplete="off" aria-label="' + esc(nameOf(p)) + '’s scheduled break">' +
    '<div class="fp-act">' + actualHTML(p, s) + '</div>' + (s.cls ? '<p class="fp-t">' + esc(s.text) + '</p>' : '') + '</li>';
}
function listHTML() {
  if (!S.floor.people.length) return '';
  return '<div class="crew-h" aria-hidden="true"><span>In</span><span>Name</span><span>Break</span><span>Actual</span></div><ul class="floor">' + sorted().map(rowHTML).join('') + '</ul>';
}

/* ---------- adding people: In, Name, Break, in the board's order ---------- */
let adding = false; // Add person was tapped, or someone was just added, so the Add boxes show
let said = '', saidBad = false; // the line under them
const HOW = 'Type times short, like 6, 1030 or 2.';
const NOT_TIME = 'That isn’t a time. Try 6, 1030 or 2.';
const draft = () => Object.assign({ in: '', name: '', brk: '' }, S.floor.draft);
function setDraft(k, v) { S.floor.draft = Object.assign(draft(), { [k]: v }); save('floor'); }
/* The boxes always show while nobody's on, or while something's typed in them. */
const isAdding = () => { const d = draft(); return adding || !S.floor.people.length || !!(d.in + d.name + d.brk).trim(); };
/* With no a or p typed, an in time is the first such time from 5:30 in the morning on (6 is 6:00a, 5 is 5:00p), or from
   half an hour before the day's first block, when that's earlier. */
const dayFrom = () => { const b = blocks()[0]; return Math.max(0, Math.min(b ? b.s : 360, 360) - 30); };
const planFrom = (at) => { const m = toMin(at); return m == null ? dayFrom() : m; }; // and a break, from when they're in

/* The names used before, for a tap instead of typing: not the ones on the board, and only what's typed so far. */
const known = () => (Array.isArray(S.settings.floorNames) ? S.settings.floorNames : []).filter((n) => typeof n === 'string' && n.trim());
function namesHTML() {
  const on = new Set(S.floor.people.map((p) => low(p.name))), q = low(draft().name);
  return known().filter((n) => !on.has(low(n)) && low(n) !== q && (!q || (' ' + low(n)).includes(' ' + q))).slice(0, 8)
    .map((n) => '<button class="chip" data-act="crew-pick" data-id="' + esc(n) + '">' + esc(n) + '</button>').join('');
}
function remember(name, was) {
  S.settings.floorNames = [name].concat(known().filter((n) => n !== name && n !== was)).slice(0, 40); save('settings');
}
function addHTML() {
  const d = draft(), names = namesHTML();
  const box = (k, label, cls, attrs) => '<div class="field"><label for="crew-' + k + '"><span class="l">' + label + '</span></label><input id="crew-' + k + '"' + cls + ' data-crew="' + k + '" value="' + esc(d[k]) + '" autocomplete="off" ' + attrs + '></div>';
  return '<section class="crew-new" aria-label="Add to the crew"><div class="crew-add">' + box('in', 'In', ' class="crew-t"', 'inputmode="numeric" enterkeyhint="next"') + box('name', 'Name', '', 'autocapitalize="words" maxlength="40" enterkeyhint="next"') +
    box('brk', 'Break', ' class="crew-t"', 'inputmode="numeric" enterkeyhint="done"') + '<button class="btn primary" data-act="crew-add">Add</button></div>' +
    '<div class="chips tag-chips crew-names" id="crew-names" role="group" aria-label="Names used before"' + (names ? '' : ' hidden') + '>' + names + '</div>' +
    '<p class="hint crew-said' + (saidBad ? ' bad' : '') + '" id="crew-said">' + esc(said || HOW) + '</p></section>';
}
/* Said under the boxes, not in a toast: a toast is behind the keyboard while someone's typing. */
function say(text, bad = false) {
  said = text; saidBad = bad;
  const el = $('#crew-said'); if (el) { el.textContent = said || HOW; el.classList.toggle('bad', bad); }
  if (text) announce(text);
}
function focusOn(sel) { const el = $(sel); if (el) try { el.focus(); } catch (e) { /* ignore */ } }
function refuse(k, text, quiet) {
  if (quiet) return null;
  say(text, true);
  const el = $('#crew-' + k); if (el) { el.setAttribute('aria-invalid', 'true'); focusOn('#crew-' + k); }
  return null;
}
/* Puts what's typed on the board. Gives the person, or null with nothing changed: no name, a time that isn't one, or a
   name that's there already. `quiet`: says nothing (the sheet is closing). */
function addTyped(quiet) {
  const d = draft(), typed = d.name.trim().replace(/\s+/g, ' ');
  if (!typed) return refuse('name', 'Add a name.', quiet);
  const at = readTime(d.in, dayFrom()); if (at == null) return refuse('in', NOT_TIME, quiet);
  const brk = readTime(d.brk, planFrom(at)); if (brk == null) return refuse('brk', NOT_TIME, quiet);
  const before = known().find((n) => low(n) === low(typed)), name = before || typed;
  if (S.floor.people.some((p) => low(p.name) === low(name))) return refuse('name', name + ' is on the board already. Add an initial, or tap the name below to change it.', quiet);
  const p = { id: uid('p'), name, station: '', in: at, out: '', brk, breaks: [] };
  if (!before) p.fresh = true; // a name first typed today: corrected or taken off, it isn't offered again
  S.floor.people.push(p); delete S.floor.draft; save('floor'); remember(name);
  return p;
}

/* ---------- drawing ---------- */
const boardHTML = () => (isAdding() ? addHTML() : '') + '<div id="crew-list">' + listHTML() + '</div>';
const copyBtn = () => (S.floor.people.length ? '<button class="btn ghost" data-act="floor-copy">' + ICON.copy + ' Copy status</button>' : '');
const footHTML = () => (isAdding() ? '<button class="btn primary" data-act="sheet-close">Done</button>' : copyBtn() + '<button class="btn primary" data-act="fp-new">' + ICON.plus + ' Add person</button>');
const pageActs = () => (isAdding() ? '' : '<button class="btn" data-act="fp-new">' + ICON.plus + ' Add person</button>') + copyBtn();
function ruleHTML() {
  return '<p class="hint">Rest by the 3-hour mark, meal between the 2nd and 5th hour on shifts over 5 hours: the summary on the ' + (card('breaks') ? '<button class="link inline" data-act="open-card" data-id="breaks">Covering breaks</button>' : 'Covering breaks') + ' card. HR has the final word.</p>';
}
/* Lead → Crew. */
export function crewView() {
  return '<p class="muted">Who’s on today and their breaks. Phone only, and it clears overnight.</p><div id="crew-board">' + boardHTML() + '</div><div class="row-actions" id="crew-acts">' + pageActs() + '</div>' + ruleHTML();
}
const inBoard = () => { const a = document.activeElement; return a && a.dataset && typeof a.closest === 'function' && a.closest('#crew-board') ? a : null; };
/* The list again, with the keyboard's or screen reader's place in it kept. */
function drawList() {
  const box = $('#crew-list'); if (!box) return;
  const a = inBoard(), at = a && a.dataset.act ? '#crew-list [data-act="' + a.dataset.act + '"][data-id="' + cssEsc(a.dataset.id || '') + '"]' : '';
  box.innerHTML = listHTML();
  if (at && a && !document.contains(a)) focusOn(at);
}
function drawNames() { const box = $('#crew-names'); if (box) { const h = namesHTML(); box.innerHTML = h; box.hidden = !h; } }
function drawActs() {
  const foot = openFor ? $('#sheet-f') : null, page = $('#crew-acts');
  if (foot) foot.innerHTML = footHTML(); else if (page) page.innerHTML = pageActs();
}
function drawBoard() { const box = $('#crew-board'); if (box) box.innerHTML = boardHTML(); drawActs(); }
/* One line again, so nothing else moves. `act`: the button in it to focus. */
function drawRow(id, act) {
  const li = document.getElementById('fp-row-' + id), p = find(id);
  if (!li || !p) return;
  li.outerHTML = rowHTML(p);
  if (act) { const b = $('#crew-list [data-act="' + act + '"][data-id="' + cssEsc(id) + '"]'); focusOn('#crew-list [data-act="' + (b ? act : 'fp-edit') + '"][data-id="' + cssEsc(id) + '"]'); }
}

/* The board is being left, by closing its sheet or going to another screen. A name typed but not added goes on the
   board, so nothing typed is lost; one that can't yet stays in the boxes. Gives what to call once the screen's drawn. */
function finishAdding() {
  const typed = draft().name.trim(), p = typed ? addTyped(true) : null;
  adding = false; said = ''; saidBad = false;
  return () => { if (p) toast(p.name + ' added.'); else if (typed) toast(typed + ' isn’t added yet. It’s still in the boxes.', 4000); };
}
/* Leaving Lead → Crew (main.js calls it on the way to another screen). */
export function leave() { if (!openFor) { keepPlan(); finishAdding()(); } }

/* ---------- the sheet on Now ---------- */
let openFor = ''; // the day the open sheet was drawn for, or '' when it isn't open
let leaving = false; // it's closing only because a person's sheet is opening over it
/* `back`: coming back from a person's sheet, { top, id }: where the list was, and whose line to land on. */
export function openCrew(back) {
  rollDay();
  if (!back) adding = false;
  said = ''; saidBad = false;
  openSheet({
    eyebrow: dayLabel(), title: 'Crew', tall: true, keep: true, // the boxes save as you type, and a name typed but not added is added on close
    body: '<div id="crew-board">' + boardHTML() + '</div>' + ruleHTML() + '<p class="hint">Only this phone has this, and it clears overnight.</p>', foot: footHTML(),
    onMount: () => {
      if (back) { const b = $('#sheet-b'); if (b) b.scrollTop = back.top || 0; if (back.id && find(back.id)) focusOn('#crew-list [data-act="fp-edit"][data-id="' + cssEsc(back.id) + '"]'); }
      else if (isAdding()) focusOn(!draft().in ? '#crew-in' : !draft().name ? '#crew-name' : '#crew-brk');
    },
    onClose: () => {
      openFor = ''; keepPlan();
      if (leaving) return;
      const tell = finishAdding();
      app.render();
      tell();
      focusOn('#view [data-act="now-crew"]');
    }
  });
  openFor = S.floor.date;
}
/* The clock moved on, or the app came back to the front: the open sheet's lines again, unless someone's typing. Left
   open overnight, it's drawn new for today. */
export function refresh() {
  if (!openFor) return;
  if (openFor !== S.floor.date) { openCrew(); return; }
  const a = document.activeElement;
  if (a && a.matches && a.matches('input,select,textarea')) return;
  drawList();
}

/* ---------- one person's sheet: everything about them, the actual times included ---------- */
let ed = null; // { id, back, n }: back is for openCrew when it was opened from there; n is how many breaks have boxes
const timeBox = (id, v) => '<input id="' + id + '" type="time" value="' + esc(v || '') + '">';
function formHTML(v) {
  const list = v.breaks.length ? v.breaks : [{}];
  return '<div class="form">' + field('fp-name', 'Name', input('fp-name', v.name, 'autocomplete="off" autocapitalize="words" maxlength="40"')) +
    field('fp-in', 'In', timeBox('fp-in', v.in), '', 'half') + field('fp-out', 'Out', timeBox('fp-out', v.out), '', 'half') +
    field('fp-brk', 'Scheduled break', timeBox('fp-brk', v.brk), '', 'half') + field('fp-station', 'Station', '<select id="fp-station"><option value="">—</option>' + opts(stations().map((s) => [s, s]), v.station) + '</select>', '', 'half') +
    '<h3 class="lbl full fp-bh">Actual break</h3>' +
    list.map((b, i) => field('fp-w' + i, i ? 'Went again' : 'Went', timeBox('fp-w' + i, b.start), '', 'half') + field('fp-b' + i, i ? 'Back again' : 'Back', timeBox('fp-b' + i, b.end), '', 'half')).join('') +
    (v.breaks.length ? '<div class="full"><button class="btn small" data-act="fp-more">' + ICON.plus + ' Another break</button></div>' : '') + '</div>';
}
function readForm() {
  const val = (id) => { const el = $('#' + id); return el ? String(el.value || '').trim() : ''; };
  return { name: val('fp-name').replace(/\s+/g, ' '), in: val('fp-in'), out: val('fp-out'), brk: val('fp-brk'), station: val('fp-station'), breaks: Array.from({ length: ed.n }, (_, i) => ({ start: val('fp-w' + i), end: val('fp-b' + i) })) };
}
function openPerson(id) {
  const p = find(id); if (!p) return;
  const list = breaksOf(p), b = openFor ? $('#sheet-b') : null, back = openFor ? { top: b ? b.scrollTop : 0, id } : null;
  leaving = !!back;
  openSheet({ eyebrow: 'Crew', title: nameOf(p), body: formHTML(Object.assign({}, p, { breaks: list })),
    foot: '<button class="btn danger" data-act="fp-del" data-id="' + esc(id) + '" aria-label="Remove from Crew">' + ICON.trash + '</button><button class="btn primary" data-act="fp-save">Save</button>',
    // Closed by hand, what's in it is kept as Save would, and it says so when something can't be.
    keep: savePerson, dismiss: () => { const no = keepPerson(); donePerson(); if (no) toast('Not saved. ' + no.text, 4000); } });
  leaving = false;
  ed = { id, back, n: Math.max(1, list.length) };
}
/* Back to the board it was opened from. */
function donePerson() {
  if (ed && ed.back) openCrew(ed.back); else { closeSheet(); app.renderView(); }
}
/* Puts what's in the boxes on the board. Gives null, or what can't be kept, { text, at } (at: its box), with nothing changed. */
function keepPerson() {
  const p = ed && find(ed.id); if (!p) return null; // the day changed under it
  const v = readForm(), no = (text, at) => ({ text, at });
  if (!v.name) return no('Add a name.', 'fp-name');
  if (S.floor.people.some((x) => x !== p && low(x.name) === low(v.name))) return no(v.name + ' is on the board already. Add an initial.', 'fp-name');
  const odd = v.breaks.findIndex((b) => (b.end && !b.start) || (b.end && toMin(b.end) < toMin(b.start)));
  if (odd >= 0) return v.breaks[odd].start ? no('They can’t be back before they went.', 'fp-b' + odd) : no('Add when they went, too.', 'fp-w' + odd);
  const list = v.breaks.filter((b) => b.start).sort((a, b) => toMin(a.start) - toMin(b.start));
  if (list.slice(0, -1).some((b) => !b.end)) return no('Add when they were back from the earlier break.', 'fp-b0');
  const was = breaksOf(p);
  if (v.name !== p.name) remember(v.name, p.fresh ? p.name : '');
  Object.assign(p, { name: v.name, station: v.station, in: v.in, out: v.out, brk: v.brk, breaks: list.map((b) => { const o = was.find((x) => x.start === b.start && (x.end || '') === b.end); return o || (b.end ? { start: b.start, end: b.end } : { start: b.start }); }) });
  save('floor'); return null;
}
function savePerson() { const no = keepPerson(); if (no) { toast(no.text); focusOn('#' + no.at); } else donePerson(); }

/* ---------- the scheduled break, typed on someone's line ---------- */
let typing = null; // { id, text }: what's in the box, until it's left
/* Keeps it when the box goes before it's left: Android's Back with the cursor still in it, or the app going to the
   background (main.js). */
export function keepPlan() {
  const x = typing, p = x && find(x.id), v = p ? readTime(x.text, planFrom(p.in)) : null; typing = null;
  if (v != null && v !== (p.brk || '')) { p.brk = v; save('floor'); }
}
function setPlan(el) {
  typing = null;
  const p = find(el.dataset.cb); if (!p) return;
  const v = readTime(el.value, planFrom(p.in));
  if (v == null) { el.setAttribute('aria-invalid', 'true'); toast(NOT_TIME); return; }
  el.removeAttribute('aria-invalid');
  if (v !== (p.brk || '')) { p.brk = v; save('floor'); }
  el.value = v ? fmt12(toMin(v)) : '';
  // Its colour and second line may change. Not now: this runs in the middle of the tap that left the box, and a line
  // that changes height then would take the button out from under the finger.
  setTimeout(() => { const li = document.getElementById('fp-row-' + p.id); if (li && !(typeof li.contains === 'function' && li.contains(document.activeElement))) drawRow(p.id); }, 250);
}

export function onInput(el, ev) {
  const k = el.dataset.crew, left = !!ev && ev.type === 'change';
  if (k) {
    if (el.value !== draft()[k]) { setDraft(k, el.value); el.removeAttribute('aria-invalid'); if (saidBad) say(''); if (k === 'name') drawNames(); }
    // Leaving a time shows how it was read: 6 becomes 6:00a. A box keeps its size, so the tap that left it lands.
    if (left && k !== 'name') { const v = readTime(el.value, k === 'in' ? dayFrom() : planFrom(readTime(draft().in, dayFrom()))); if (v) { el.value = fmt12(toMin(v)); setDraft(k, el.value); } }
    return true;
  }
  if (el.dataset.cb == null) return false;
  if (left) setPlan(el); else typing = { id: el.dataset.cb, text: el.value };
  return true;
}
/* Enter, which is the keyboard's Next or Done: along the Add boxes and then Add, or down the scheduled breaks. */
export function onEnter(el) {
  const k = el && el.dataset ? el.dataset.crew : '';
  if (k === 'brk') app.acts['crew-add'](el);
  else if (k === 'name' || (k === 'in' && draft().name.trim())) focusOn('#crew-brk');
  else if (k === 'in') focusOn('#crew-name');
  else if (el && el.dataset && el.dataset.cb != null) { const all = $$('#crew-list .fp-brk'), next = all[all.indexOf(el) + 1]; if (next) next.focus(); else el.blur(); }
  else return false;
  return true;
}
/* Coming into a time box picks out what's in it, so typing replaces it. After the tap: it would put the cursor back. */
document.addEventListener('focusin', (ev) => {
  const el = ev.target;
  if (!el || !el.classList || !el.classList.contains('crew-t') || !el.value) return;
  const was = el.value;
  setTimeout(() => { if (document.activeElement === el && el.value === was) try { el.select(); } catch (e) { /* ignore */ } }, 30);
});

export const acts = {
  'fp-new': () => { adding = true; said = ''; saidBad = false; drawBoard(); focusOn('#crew-in'); },
  'crew-add': () => {
    const p = addTyped(false); if (!p) return;
    adding = true;
    for (const k of ['in', 'name', 'brk']) { const el = $('#crew-' + k); if (el) { el.value = ''; el.removeAttribute('aria-invalid'); } }
    drawList(); drawNames(); drawActs(); say(p.name + ' added.');
    focusOn('#crew-in');
  },
  'crew-pick': (el) => {
    const box = $('#crew-name'); setDraft('name', el.dataset.id);
    if (box) { box.value = el.dataset.id; box.removeAttribute('aria-invalid'); }
    if (saidBad) say('');
    focusOn(draft().in.trim() ? '#crew-brk' : '#crew-in');
  },
  'brk-start': (el) => {
    const p = find(el.dataset.id); if (!p || breaksOf(p).some((b) => !b.end)) return;
    p.breaks = breaksOf(p).concat([{ start: hhmmNow() }]); save('floor');
    drawRow(p.id, 'brk-end'); toast(nameOf(p) + ' is on break.');
  },
  // Started and ended in the same minute is a slip of the thumb, so it isn't kept.
  'brk-end': (el) => {
    const p = find(el.dataset.id), b = p && breaksOf(p).find((x) => !x.end); if (!b) return;
    const slip = b.start === hhmmNow();
    if (slip) p.breaks = p.breaks.filter((x) => x !== b); else b.end = hhmmNow();
    save('floor'); drawRow(p.id, 'brk-start'); toast(slip ? 'Under a minute, so that one isn’t kept.' : nameOf(p) + ' is back.');
  },
  'fp-edit': (el) => openPerson(el.dataset.id),
  'fp-more': () => { const v = readForm(); v.breaks.push({}); ed.n = v.breaks.length; setSheetBody(formHTML(v)); focusOn('#fp-w' + (ed.n - 1)); },
  'fp-save': () => savePerson(),
  'fp-del': (el) => {
    if (!armed(el, 'Remove?')) return;
    const p = find(el.dataset.id);
    S.floor.people = S.floor.people.filter((x) => x.id !== el.dataset.id); save('floor');
    if (p && p.fresh) { S.settings.floorNames = known().filter((n) => n !== p.name); save('settings'); }
    donePerson();
  },
  'floor-copy': async () => { if (await copyText(statusText())) toast('Crew status copied.'); }
};
