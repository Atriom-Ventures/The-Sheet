// The floor pack's screens, beyond Now (views/now.js), Book and the first-open choice (views/more.js): the status
// chip and More on a staff phone (a phone that holds a floor pack, floorpack.js), and on the lead's phone More →
// Floor pack with Make the floor pack and See it as staff, with the bar that preview has.
//
// A staff phone draws no editor, no Print and no name: its words come from the pack, and the pack holds none.
// Everything read from a file or from the pack goes through esc(). Nothing here writes to the book or the
// Training files. The lead's panel only reads (makePack) and logs a made pack with the printed copies (logPack).

import { app } from '../app.js';
import { S, L, previewing } from '../state.js';
import { esc, todayKey, fmtShort, fmtDateKey, shareFile } from '../util.js';
import { ICON, toast, field, opts, closeSheet, isSheetOpen, announce } from '../ui.js';
import { appMode } from '../sync.js';
import { isStale, replacedBy } from '../print.js';
import { makePack, logPack, startPreview, endPreview, packOnPhone } from '../floorpack.js';
import { forgetFolds } from './now.js';

const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
const when = (iso, o) => { const d = new Date(iso); return isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, o); };

/* ---------- the chip, and the preview's bar ---------- */
/* "Floor pack · Dec 19": the day this pack was made. It opens More, where the pack's panel is. */
export function statusChip() {
  const p = packOnPhone(), day = p ? when(p.made, { month: 'short', day: 'numeric' }) : '';
  return '<button class="status" data-act="tab" data-id="more"><span class="dot ok"></span>Floor pack' + (day ? ' · ' + esc(day) : '') + '</button>';
}
/* See it as staff has a bar like setup mode's, under the header, saying what it is. It isn't setup mode: it has
   its own Done, and nothing here turns setup mode on. */
export const previewBarHTML = () => '<div class="setup-bar" id="preview-bar"><p class="setup-t"><b>Seeing it as staff</b> <span>Exactly what the floor pack shows.</span></p><button class="btn small primary" data-act="preview-done">Done</button></div>';

/* ---------- More on a staff phone ---------- */
const THEME = [['auto', 'Match the phone'], ['light', 'Light'], ['dark', 'Dark']];
function staffPackCard() {
  const p = packOnPhone(), day = p ? when(p.made, { weekday: 'short', month: 'short', day: 'numeric' }) : '';
  return '<section class="panel" id="floor-pack"><div class="row-h"><h2 class="sec-h">' + ICON.upload + ' Floor pack</h2></div>' +
    '<p>' + (day ? 'From ' + esc(day) + ', posted by your lead.' : 'Posted by your lead.') + '</p>' +
    '<p class="hint">When a newer one is posted in team chat, open it here. It replaces this one, and today’s ticks stay.</p>' +
    (previewing() ? '' : '<div class="row-actions"><button class="btn" data-act="pack-open">' + ICON.upload + ' Open a newer pack</button></div>') + '</section>';
}
/* The Look only: a floor pack phone has no name, initials or role. */
export function lookCard() {
  return '<section class="panel"><div class="row-h"><h2 class="sec-h">This phone</h2></div><div class="form">' +
    field('st-theme', 'Look', '<select id="st-theme" data-setting="theme">' + opts(THEME, S.settings.theme) + '</select>', '') + '</div>' +
    '<p class="hint">Ticks stay on this phone and start fresh each day. Nothing here is sent anywhere.</p></section>';
}
function staffAboutCard() {
  return '<section class="panel"><div class="row-h"><h2 class="sec-h">About</h2></div>' +
    '<p>The Sheet ' + esc(app.version) + ', with the floor pack. It holds the pack and today’s ticks, and nothing else.</p>' +
    '<div class="row-actions"><button class="btn small ghost" data-act="check-update">Check for an app update</button>' +
    (previewing() ? '' : '<button class="btn small danger" data-act="erase">' + ICON.trash + ' Erase this phone’s data</button>') + '</div>' +
    (previewing() ? '' : '<p class="hint">Erasing is how this phone goes back to normal: the pack and today’s ticks go, and you can set it up another way.</p>') + '</section>';
}
export const staffMoreHTML = () => staffPackCard() + lookCard() + staffAboutCard();

/* ---------- More → Floor pack, on the lead's phone ---------- */
/* The newest made pack the print log still counts (a newer one to the same place replaces an older one). */
function lastPack() {
  const log = Array.isArray(L().printed) ? L().printed : [];
  const live = log.filter((p) => p && typeof p === 'object' && p.what === 'pack' && !replacedBy(p, log));
  return live.sort((a, b) => String(a.date).localeCompare(String(b.date))).pop() || null;
}
/* Its state, from the log: never posted, posted (and where), or out of date. */
function stateLine() {
  const p = lastPack();
  if (!p) return '<p class="made"><span class="pill">Not posted</span> <span>You haven’t made a floor pack yet.</span></p>';
  const where = typeof p.where === 'string' && p.where.trim() ? ' in ' + esc(p.where) : '', day = isDay(p.date) ? esc(fmtDateKey(p.date)) : 'an unknown day';
  return isStale(p).stale
    ? '<p class="made"><span class="pill late">Out of date</span> <span>Posted ' + day + where + '. The book has changed since: make a new one.</span></p>'
    : '<p class="made"><span class="pill ok">Up to date</span> <span>Posted ' + day + where + '.</span></p>';
}
/* What's in it now, from the counts a pack would carry. */
function contents() {
  let c;
  try { c = makePack().counts; } catch (e) { return '<p class="hint">Couldn’t work out what’s in it just now.</p>'; }
  const left = (n, w) => (n ? ' (' + n + ' ' + w + ' left out)' : '');
  const rows = [
    ['Sidework', plural(c.side.procedures, 'procedure') + ', ' + plural(c.side.tasks, 'task')],
    ['The day', plural(c.day.blocks, 'block') + ', ' + plural(c.day.jobs, 'job')],
    ['How-to', plural(c.howto.cards, 'card') + left(c.howto.left, c.howto.left === 1 ? 'draft' : 'drafts')],
    ['Checklists', plural(c.lists.lists, 'list') + left(c.lists.left, 'list' + (c.lists.left === 1 ? '' : 's'))],
    ['Floor plans', c.plans.live ? 'The version in use · ' + plural(c.plans.rooms, 'room') : 'None in use']
  ];
  c.packet.forEach((k) => rows.push([k.name || 'A card', k.approved ? 'Approved ' + fmtShort(k.approved) : 'Draft']));
  rows.push(['Allergen card', c.menu.in && c.menu.checked ? 'Kitchen checked ' + fmtShort(c.menu.checked) : 'Not until Kitchen checked']);
  return '<ul class="inlist">' + rows.map(([k, v]) => '<li><span>' + esc(k) + '</span><span class="v">' + esc(v) + '</span></li>').join('') + '</ul>';
}
/* A lead's phone in daily mode only (More draws it second, after Setup mode). */
export function floorPackCard() {
  return '<section class="panel" id="floor-pack"><div class="row-h"><h2 class="sec-h">' + ICON.upload + ' Floor pack</h2></div>' +
    '<p class="hint">What the team opens on their own phones. No account, no password, nothing synced.</p>' + stateLine() + contents() +
    '<p class="hint">Never in it: Crew, follow-ups, wins, messages, trainees, sign-offs, the staffing plan, counts, your keys, or anything else that names someone.</p>' +
    '<div class="row-actions"><button class="btn primary" data-act="pack-make">' + ICON.download + ' Make the floor pack</button><button class="btn ghost" data-act="pack-preview">See it as staff</button></div>' +
    '<p class="hint">It’s logged with your printed copies, so you’ll see here and in Follow-ups when it’s out of date.</p></section>';
}
/* What an out-of-date floor pack offers where a printed copy offers Reprint: a reprint would print nothing. */
export const makeButton = (p, small) => '<button class="btn small" data-act="pack-make" data-where="' + esc(typeof p.where === 'string' ? p.where : '') + '"' + (small ? ' aria-label="Make the floor pack again"' : '') + '>' + ICON.download + ' Make the floor pack</button>';

/* ---------- the actions ---------- */
async function makeIt(el) {
  if (appMode() !== 'full' || previewing()) { toast('Only a phone with the full book makes the floor pack.', 5000); return; }
  let pack;
  try { pack = makePack(); } catch (e) { toast('Couldn’t make the floor pack: ' + (e && e.message ? e.message : 'something is wrong with the book')); return; }
  const r = await shareFile('the-sheet-floor-pack-' + todayKey() + '.json', JSON.stringify(pack));
  if (r === 'cancelled') return;
  logPack(el && el.dataset && el.dataset.where ? el.dataset.where : undefined, pack);
  toast(r === 'shared' ? 'Floor pack ready. Post it in team chat.' : 'Floor pack saved to Downloads. Post it in team chat.', 5000);
  app.renderView();
}
/* Starts See it as staff (floorpack.js decides whether it may) and goes to Now, under the bar. */
async function previewIt() {
  const r = await startPreview();
  if (!r.ok) { toast(r.error, 5000); return; }
  forgetFolds();
  app.go('#now');
  announce('Seeing it as staff. Exactly what the floor pack shows. Done, at the top, goes back.');
}
/* Done: the phone's own data back exactly as it was, then More → Floor pack, drawn again. */
function doneIt() {
  if (isSheetOpen()) closeSheet(true);
  if (!endPreview()) return;
  forgetFolds();
  app.applyTheme();
  app.go('#more');
  toast('Back to your own phone.');
}
export const acts = {
  'pack-make': (el) => makeIt(el),
  'pack-preview': () => previewIt(),
  'preview-done': () => doneIt()
};
