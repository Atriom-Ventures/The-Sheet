// More: setup mode, sync with the three connections, the printed-copies log, backups, imports, phone settings, links, and erase.

import { app } from '../app.js';
import { S, B, L, save, flush, eraseAll, dirty, anyDirty, hasBook, hasInv, SYNCED, migrateHistory, whoAmI, previewing } from '../state.js';
import { esc, ago, todayKey, fmtShort, fmtRev, downloadFile, shareFile, pickFile, clone, $ } from '../util.js';
import { ICON, empty, toast, armed, field, input, opts } from '../ui.js';
import { syncAll, testConnection, configured, isSyncing, FILES, conn, bookConfigured, invConfigured, connConfigured, SETTING, repoLabel, appMode, iosBrowserTab, perm, canWrite } from '../sync.js';
import { persist, persisted } from '../db.js';
import { isCard, readCard } from '../card3.js';
import { isStale, replacedBy } from '../print.js';
import { readPlan, replacePlan, KINDS as SIDE_KINDS } from '../sidework.js';
import { readPacket, replacePacket, isPacket, cards as packetCards } from '../packet.js';
import { setupOn, canSetup } from '../mode.js';
import { nowRoles } from '../today.js';
import { isPackFile, readPack, loadPack, packRefusal, packAge, packOnPhone } from '../floorpack.js';
import { staffMoreHTML, floorPackCard, lookCard, makeButton } from './staff.js';

let lastResult = null, persistState = null, showConn = null, setupKind = null;
const NAMES = { book: 'Book', state: 'Follow-ups and logs', inv: 'Inventory items', counts: 'Saved counts and orders', plans: 'Floor plans', menu: 'Allergen card', side: 'Sidework', packet: 'Training packet' };
/* A floor pack phone (staff mode, floorpack.js) holds the pack and today's ticks: no connections, no backups, no
   other files. See it as staff (also staff mode) refuses them too, and saves nothing. */
const staffMode = () => appMode() === 'staff';
const NOT_IN_PREVIEW = 'Not while you’re seeing it as staff. Tap Done first.';
const NO_CONNECT = 'A floor pack phone doesn’t connect to GitHub. To set this phone up another way, erase its data first (More, at the bottom).';
const NO_BACKUP = 'A floor pack phone has no backup to save: the pack is all it holds. If it’s lost, open the pack from team chat again.';
// The three connections, by the names the team uses, each with a line on what it holds.
const CONN_LABEL = { book: 'Floor', inv: 'Inventory', train: 'Training' };
const CONN_HOLDS = { book: 'Checklists, cards, the day', inv: 'Items, counts, orders', train: 'Floor plans, sidework, the packet, the allergen card' };

/* Setup mode's switch (mode.js). Off whenever the app opens; the bar's Done or this panel turns it off. */
function modeCard() {
  const m = appMode();
  if (m === 'none' || !canSetup()) return '';
  let h = '<section class="panel"><div class="row-h"><h2 class="sec-h">Setup mode</h2></div>';
  if (setupOn()) h += '<p><b>Setup mode is on.</b> Changes save as you go. It turns off when you tap Done or close the app.</p><div class="row-actions"><button class="btn" data-act="setup-done">Turn off setup mode</button></div>';
  else h += '<p class="hint">' + (m === 'inv' ? 'For changing inventory items, sections and how they’re counted. Counting and ordering don’t need it.' : 'For changing checklists, cards, the day, sidework, floor plans, the packet and inventory items. Daily use doesn’t need it.') + '</p><div class="row-actions"><button class="btn" data-act="setup-on">Turn on setup mode</button></div>';
  return h + '</section>';
}
function iosWarning() {
  if (!iosBrowserTab()) return '';
  return '<div class="banner warn static"><strong>Add The Sheet to your Home Screen first.</strong>In Safari, tap Share, then Add to Home Screen. Open it from the new icon and set up there. Anything set up in this Safari tab stays here and won’t carry over.</div>';
}

function connRow(which) {
  const c = conn(which), on = connConfigured(which);
  const label = CONN_LABEL[which];
  const keyless = !on && c.owner && c.repo; // e.g. right after restoring a backup: keys aren't in backups
  const p = perm(which) || {};
  const access = !on ? '' : p.lost ? ' · <b class="warn-t">no access</b>' : p.push === false ? ' · view only' : p.push ? ' · can edit' : '';
  let v;
  if (on) v = '<span class="mono">' + esc(repoLabel(c)) + '</span>' + access;
  else if (keyless) v = '<span class="mono">' + esc(repoLabel(c)) + '</span> · <b class="warn-t">needs its key</b>';
  else if (which === 'inv' && bookConfigured() && !S.settings.invShared) v = 'Using the Floor repo. Connect a shared repo so others can count and order with you.';
  else if (which === 'train') v = 'Not connected. Floor plans, the allergen card, sidework and the training packet stay on this phone until it is.';
  else v = 'Not connected';
  const btnLabel = on ? 'Change' : keyless ? 'Add key' : (which === 'book' ? 'Connect' : which === 'inv' ? 'Connect shared repo' : 'Connect team repo');
  return '<div class="conn-row"><div><b>' + label + '</b><div class="hint">' + CONN_HOLDS[which] + '</div><div class="hint">' + v + '</div></div><button class="btn small ghost" data-act="conn-toggle" data-which="' + which + '">' + ICON.key + ' ' + btnLabel + '</button></div>';
}

function setupCard() {
  let h = '<section class="panel"><div class="row-h"><h2 class="sec-h">' + ICON.sync + ' Set up</h2></div>' + iosWarning();
  h += '<p>What is this phone for?</p><div class="chips" role="group">' +
    '<button class="chip" data-act="setup-kind" data-id="inv" aria-pressed="' + (setupKind === 'inv') + '">Counting and ordering</button>' +
    '<button class="chip" data-act="setup-kind" data-id="book" aria-pressed="' + (setupKind === 'book') + '">My full book</button>' +
    '<button class="chip" data-act="setup-kind" data-id="pack" aria-pressed="' + (setupKind === 'pack') + '">The floor pack</button></div>';
  if (setupKind === 'inv') h += '<p class="hint">You’ll get the Count tab: the order sheet, saved counts and order status, shared with everyone else who orders. Ask whoever set it up for the repo name.</p>' + connForm('inv', true) + keyHelp('inv');
  else if (setupKind === 'book') h += '<p class="hint">Connect your private Floor repo to load the book and inventory, and to back up your edits.</p>' + connForm('book', true) + keyHelp('book');
  return h + '</section>';
}

/* First open, "The floor pack": the file comes from team chat, and opens through Import (importText). A phone that
   can't open one yet (a key, or things of its own a floor pack phone doesn't keep: packRefusal) says why here, with
   the Erase it asks for, which comes back to this panel. */
function packOpenCard() {
  const why = packRefusal();
  return '<section class="panel"><div class="row-h"><h2 class="sec-h">' + ICON.upload + ' The floor pack</h2></div>' +
    '<p>Your lead posts the floor pack in team chat. Save it to your phone, then open it here.</p><p class="hint">No account and no password. Nothing on this phone is sent anywhere.</p>' +
    (why ? '<p class="note">' + esc(why) + '</p><div class="row-actions"><button class="btn small danger" data-act="erase" data-to="more">' + ICON.trash + ' Erase this phone’s data</button></div>' : '') +
    '<div class="row-actions"><button class="btn primary big" data-act="pack-open">' + ICON.upload + ' Open the floor pack</button></div>' +
    '<p class="hint">It holds today’s sidework, the day’s jobs, How-to cards, checklists, the floor plans and the training packet’s cards (the allergen card once the kitchen has checked it). Nothing in it names anyone.</p></section>';
}
const knownRepo = (which) => { const c = conn(which); return !!(c.owner && c.repo); };
function syncCard() {
  // A restored backup brings the repo names but not the keys: show the rows so only the keys need pasting.
  const restored = !configured() && (hasBook() || hasInv()) && (knownRepo('book') || knownRepo('inv'));
  if (!configured() && !restored) return setupCard();
  let h = '<section class="panel"><div class="row-h"><h2 class="sec-h">' + ICON.sync + ' Sync</h2></div>' + iosWarning();
  const waiting = SYNCED.filter(dirty);
  h += '<p class="sync-status">' + (S.settings.lastSync ? 'Last synced ' + esc(ago(S.settings.lastSync)) : 'Not synced yet') + '. ' + (waiting.length ? '<b>Changes waiting:</b> ' + esc(waiting.map((k) => NAMES[k]).join(', ')) + '.' : 'Nothing waiting.') + '</p>';
  if (lastResult) h += '<p class="note">' + esc(lastResult) + '</p>';
  else if (S.settings.lastSyncError) h += '<p class="note warn-t">Last sync didn’t finish: ' + esc(S.settings.lastSyncError) + '</p>';
  if (!restored) h += '<p class="hint">It also syncs on its own when the app opens and after you save a count, whenever there’s signal.</p>';
  if (!restored) h += '<div class="row-actions"><button class="btn primary big" data-act="sync-now"' + (isSyncing() ? ' disabled' : '') + '>' + ICON.sync + (isSyncing() ? ' Syncing…' : ' Sync now') + '</button></div>';
  const mode = appMode();
  if (restored) h += '<p class="note">Restored from a backup. Paste the key for each connection to start syncing again.</p>';
  h += '<div class="conns">' + (mode === 'full' ? connRow('book') : '') + connRow('inv') + (mode === 'full' || connConfigured('train') ? connRow('train') : '') + '</div>';
  if (showConn) h += connForm(showConn, false) + keyHelp(showConn);
  const notes = (S.conflicts || []).filter((c) => !c.review);
  if (notes.length) {
    h += '<details class="hist"><summary><span class="hdate">' + notes.length + ' merge note' + (notes.length === 1 ? '' : 's') + '</span><span class="hsum">The same thing changed on the phone and on GitHub. The phone’s version was kept unless a note says otherwise.</span></summary><div class="hbody"><ul class="plain-list">' +
      notes.slice().reverse().map((c) => '<li><b>' + esc(c.file) + '</b> ' + esc(c.path.replace(/^\./, '')) + (c.note ? ' · ' + esc(c.note) : '') + ' · ' + esc(ago(c.at)) + '</li>').join('') + '</ul><button class="btn small ghost" data-act="conflicts-clear">Clear notes</button></div></details>';
  }
  if ((S.conflicts || []).some((c) => c.review)) h += '<p class="note"><button class="link inline" data-act="go" data-id="#count">Inventory changes clashed. Review them on the Count tab.</button></p>';
  return h + '</section>';
}

function connForm(which, first) {
  const c = conn(which), inv = which === 'inv';
  const repoVal = c.owner && c.repo ? c.owner + '/' + c.repo : '';
  const REPO = { book: ['Floor repo', 'Your username or organization, a slash, and the repo name. Must be private.'], inv: ['Inventory repo', 'Like team-name/inventory. A github.com link works too.'], train: ['Training repo', 'Like team-name/training. Holds the floor plans, the allergen card, sidework and the training packet. Must be private.'] }[which];
  let h = '<div class="form conn" data-which="' + which + '">';
  h += field('cf-repo-' + which, REPO[0], input('cf-repo-' + which, repoVal, 'autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="owner/repo-name"'), REPO[1]);
  h += field('cf-token-' + which, 'Key (fine-grained token)', '<input id="cf-token-' + which + '" type="password" autocomplete="off" spellcheck="false" placeholder="' + (c.token ? 'Saved. Paste a new one to replace it.' : 'github_pat_…') + '">', 'Stays on this phone. It’s left out of backups.');
  if (first && inv) h += field('cf-init', 'Your initials', input('cf-init', S.settings.initials || '', 'data-setting="initials" autocomplete="off" autocapitalize="characters" maxlength="3" placeholder="AB"'), 'Goes on your counts so others know who counted.', 'half');
  h += '<div class="row-actions full"><button class="btn primary" data-act="conn-save" data-which="' + which + '">' + (first ? 'Connect and sync' : 'Test and save') + '</button>' + (!first && connConfigured(which) ? '<button class="btn danger" data-act="conn-forget" data-which="' + which + '">Disconnect</button>' : '') + '</div></div>';
  return h;
}
/* The Training repo belongs to the organization, like inventory. The owner adds it to the key they
   already use for inventory; members use a key with All repositories, which covers it once they're given access. */
function keyHelpTeam() {
  return '<details class="todo-list"><summary>Which key to use</summary><ol class="help-steps">' +
    '<li><b>If you set up the organization:</b> on github.com, open your picture → <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens</b>, open the key you use for inventory, and add the training repo under <b>Only select repositories</b>. Save, then paste that same key above.</li>' +
    '<li><b>Everyone else:</b> your organization key (the one with <b>All repositories</b>) already covers it once you’ve been given access. Paste that key above.</li>' +
    '<li>The key needs <b>Contents: Read and write</b> to edit floor plans, the allergen card, sidework and the training packet. With view-only access, they still load and print.</li></ol>' +
    '<p class="hint">The key stays on this phone and is left out of backups.</p></details>';
}
function keyHelp(which) {
  if (which === 'train') return keyHelpTeam();
  const inv = which === 'inv';
  return '<details class="todo-list"><summary>How to make the key</summary>' +
    (inv ? '' : '<p class="hint">Floor repo in an organization you own? Use the key you already have there: open it on the page in step 1, add the Floor repo under <b>Only select repositories</b>, save, and paste it above. Otherwise:</p>') +
    '<ol class="help-steps">' +
    '<li>On github.com, open your picture → <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens</b>, and tap <b>Generate new token</b>.</li>' +
    '<li>Name it “The Sheet phone”. Set an expiration you’re comfortable with (a year is fine; you’ll paste a new one when it runs out).</li>' +
    (inv ? '<li><b>Resource owner:</b> pick the organization that owns the inventory repo, not your own account. If it isn’t listed, ask to be added to the organization first.</li>' : '') +
    (inv ? '<li><b>Repository access:</b> All repositories. The key only reaches what the organization has given you, and if you’re given more later, the same key covers it.</li>'
      : '<li><b>Repository access:</b> Only select repositories → your Floor repo. Nothing else.</li>') +
    '<li><b>Permissions → Repository permissions → Contents:</b> Read and write. Leave everything else as it is.</li>' +
    '<li>Generate, copy the token, and paste it above.</li></ol><p class="hint">' + (inv ? 'The key can only reach what the organization gives you, and only its files. If the organization asks for approval, its owner approves the key before it works.' : 'That key can only touch the one repo.') + ' If the phone is ever lost, delete the token on GitHub and it stops working.</p></details>';
}

/* Every printout that was logged, newest first: whether the book has changed since, a reprint when it has, and
   Remove. Out-of-date copies also show at the top of Lead → Follow-ups. A copy that a newer print of the same
   thing to the same place has replaced says so, with no Reprint (replacedBy in print.js). */
function printedCard() {
  if (appMode() !== 'full' || !hasBook()) return '';
  const P = (L().printed || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  let h = '<section class="panel" id="printed-copies" tabindex="-1" aria-labelledby="printed-h"><div class="row-h"><h2 class="sec-h" id="printed-h">' + ICON.print + ' Printed copies</h2></div>' +
    '<p class="hint">Every copy you’ve logged when printing, and whether the book has changed since. Out-of-date copies are worth swapping.</p>';
  h += P.length ? '<ul class="asks">' + P.map((p) => {
    const st0 = isStale(p), by = !st0.gone && replacedBy(p), st = by ? { replaced: true } : st0;
    return '<li class="ask' + (st.stale ? ' stale' : '') + '"><div class="ask-main"><div class="ask-meta mono">' + (st.gone ? '<span class="pill">Gone</span> ' : st.replaced ? '<span class="pill">Replaced</span> ' : st.stale ? '<span class="pill late">Out of date</span> ' : '<span class="pill ok">Current</span> ') + 'Printed ' + esc(fmtShort(p.date)) + ' · rev ' + esc(fmtRev(p.rev)) + (st.stale ? ' → now ' + esc(fmtRev(st.rev)) : st.replaced ? ' · a newer copy went up ' + esc(fmtShort(by.date)) : '') + '</div><div class="ask-t">' + esc(p.label) + '</div><div class="ask-a">' + esc(p.where) + '</div></div>' +
      '<div class="ask-acts">' + (st.stale ? (p.what === 'pack' ? makeButton(p) : '<button class="btn small" data-act="printed-reprint" data-id="' + esc(p.id) + '" aria-label="Reprint ' + esc(p.label) + '">' + ICON.print + ' Reprint</button>') : '') + '<button class="icon-b" data-act="printed-del" data-id="' + esc(p.id) + '" aria-label="Remove ' + esc(p.label) + ' from the log">' + ICON.trash + '</button></div></li>';
  }).join('') + '</ul>' : empty('Nothing logged yet. When you print, say where it’s going and it shows up here.', true);
  return h + '</section>';
}

function backupCard() {
  const inv = appMode() === 'inv';
  return '<section class="panel"><div class="row-h"><h2 class="sec-h">' + ICON.download + ' Backup</h2></div>' +
    (inv ? '<p>Saved counts and items are already kept in the shared repo. A backup file also holds the count in progress. The GitHub key is left out.</p>'
      : '<p>A backup file holds the book, inventory, saved counts and settings. It never holds the GitHub keys, shift notes, the Crew board, message drafts, clash notes or the staffing plan: those are daily, can name people, or have their own file.</p><p class="hint">It does hold trainees as plain text. Keep backup files somewhere private, and delete old ones. On a new phone, import the staffing plan file separately.</p>') +
    '<p class="hint">Last backup file: ' + esc(S.settings.lastExport ? ago(S.settings.lastExport) : 'never') + '.</p>' +
    '<div class="row-actions"><button class="btn" data-act="backup-share">' + ICON.share + ' Save backup</button><button class="btn ghost" data-act="import">' + ICON.upload + ' Import a file</button></div>' +
    (inv ? '' : '<p class="hint">Import takes a backup file, the phone-only staffing plan file, a book or inventory file, a sidework plan (the sidework planner’s backup, or sidework.json), or a training packet (packet.json).</p>') + '</section>';
}
/* The phone's role: its list shows on Now with the sidework, item by item in its time blocks. Picked once
   here. None: Now shows the sidework only. */
function roleField(cur) {
  const rs = nowRoles(), on = rs.some((r) => r.id === cur) ? cur : '';
  return field('st-role', 'Your role', '<select id="st-role" data-setting="role">' + opts([['', 'None: sidework only']].concat(rs.map((r) => [r.id, r.name])), on) + '</select>', 'Its list shows on Now with the sidework', 'half');
}
function phoneCard() {
  const s = S.settings, full = appMode() === 'full';
  const iosApp = /iPad|iPhone|iPod/.test(navigator.userAgent || '') && !iosBrowserTab();
  const ps = iosApp ? 'Kept by the Home Screen app. Deleting the app deletes it.' : persistState == null ? 'Checking…' : persistState ? 'Protected: the phone won’t clear it to save space.' : 'Not protected yet. Installing the app to your home screen usually fixes that.';
  return '<section class="panel"><div class="row-h"><h2 class="sec-h">This phone</h2></div><div class="form">' +
    field('st-name', 'Sign messages as', input('st-name', s.name, 'data-setting="name" autocomplete="name" placeholder="Your name"'), '', 'half') +
    field('st-init', 'Initials', input('st-init', s.initials || '', 'data-setting="initials" autocomplete="off" autocapitalize="characters" maxlength="3" placeholder="' + esc(whoAmI() || 'AB') + '"'), 'On counts and item changes', 'half') +
    field('st-theme', 'Look', '<select id="st-theme" data-setting="theme">' + opts([['auto', 'Match the phone'], ['light', 'Light'], ['dark', 'Dark']], s.theme) + '</select>', '', 'half') +
    (full ? field('st-quick', 'Small screens', '<select id="st-quick" data-setting="quick">' + opts([['true', 'Open to the quick view'], ['false', 'Normal view']], String(s.quick !== false)) + '</select>', 'Like the Flip’s cover screen', 'half') : '') +
    (full && hasBook() ? roleField(s.role) : '') +
    '</div><p class="hint">Storage: ' + esc(ps) + '</p>' + (full ? '<div class="row-actions"><button class="btn small ghost" data-act="go" data-id="#quick">' + ICON.grid + ' Open quick view</button></div>' : '') + '</section>';
}
/* A link in the book opens only if it's a web address. Anything else in that field (the file can be
   edited by hand) is shown as plain words. */
const webLink = (u) => /^https?:\/\/\S+$/i.test(String(u == null ? '' : u).trim());
function linksCard() {
  const links = (B().links || []);
  if (!links.length) return '';
  return '<section class="panel"><div class="row-h"><h2 class="sec-h">' + ICON.link + ' Links</h2></div><ul class="plain-list links">' + links.map((l) => (webLink(l.url) ? '<li><a href="' + esc(String(l.url).trim()) + '" target="_blank" rel="noopener">' + esc(l.label) + '</a></li>' : '<li>' + esc(l.label) + ' <span class="hint">(not a web address, so it isn’t a link)</span></li>')).join('') + '</ul><p class="hint">These open in the browser and need a connection.</p></section>';
}
function aboutCard() {
  const full = appMode() !== 'inv';
  return '<section class="panel"><div class="row-h"><h2 class="sec-h">About</h2></div>' +
    '<p>The Sheet ' + esc(app.version) + '. The app itself holds no work content. ' + (full ? 'The book comes from your private repo, and inventory from the shared inventory repo (or the Floor repo if there isn’t one); everything else stays on this phone.' : 'The inventory comes from the shared inventory repo; everything else stays on this phone.') + '</p>' +
    (full ? '<ul class="plain-list"><li><b>Synced to the Floor repo:</b> book, follow-ups, wins, printed log.</li><li><b>Synced to the Inventory repo:</b> inventory items, saved counts, order status.</li><li><b>Synced to the Training repo:</b> floor plans, the allergen card, sidework, the training packet.</li><li><b>Phone only:</b> today’s ticks, shift notes, the Crew board, trainees, message drafts, staffing plan, the count in progress, the keys.</li></ul>'
      : '<ul class="plain-list"><li><b>Shared:</b> inventory items, saved counts, order status, with your initials.</li><li><b>Phone only:</b> the count in progress and the key.</li></ul>') +
    '<div class="row-actions"><button class="btn small ghost" data-act="check-update">Check for an app update</button><button class="btn small danger" data-act="erase">' + ICON.trash + ' Erase this phone’s data</button></div></section>';
}

export function render() {
  if (staffMode()) return staffMoreHTML(); // a floor pack phone: the pack, the Look, About, Erase. Nothing else.
  if (appMode() === 'none' && setupKind === 'pack') return setupCard() + packOpenCard() + lookCard();
  if (persistState == null) persisted().then((v) => { persistState = !!v; if (app.route.tab === 'more') app.renderView(); });
  const floor = appMode() === 'full' && hasBook() && canSetup() && !setupOn() ? floorPackCard() : '';
  return modeCard() + floor + syncCard() + printedCard() + backupCard() + phoneCard() + linksCard() + aboutCard();
}

/* ---------- backup and import ---------- */
/* What a backup file holds. Left out on purpose: today's shift notes (their resident section is keyed
   by room or table), the Crew board and break times, remembered staff names, message drafts
   (incident notes included) and clash notes (copies of both sides' values). They're daily, and they
   can name people; a backup file goes to Downloads or wherever it's shared. Keys never go in. */
const BACKUP_KEYS = ['book', 'inv', 'state', 'counts', 'plans', 'menu', 'side', 'packet', 'count', 'day', 'trainees', 'settings'];
// Older backups may still have these. The staffing plan (priv) comes only from its own phone-only file. A floor pack
// (pack) only ever comes in as a pack file, checked in full: never from a backup, which would make this a staff phone.
const NEVER_RESTORE = ['shift', 'floor', 'msgs', 'conflicts', 'priv', 'pack'];
const NO_BACKUP_SETTINGS = ['token', 'invToken', 'trainToken', 'floorNames'];
export function backupJSON() {
  if (previewing()) throw new Error(NOT_IN_PREVIEW);
  if (staffMode()) throw new Error(NO_BACKUP);
  const data = {};
  BACKUP_KEYS.forEach((k) => { data[k] = clone(S[k]); });
  NO_BACKUP_SETTINGS.forEach((k) => { delete data.settings[k]; });
  return JSON.stringify({ type: 'multitool-backup', schema: 1, exported: new Date().toISOString(), app: app.version, data }, null, 1);
}
/* Put a backup's data on this phone. Keys, connections and today's phone-only things stay as they are. False, and
   nothing changes, on a floor pack phone or while seeing it as staff. */
export function restoreBackupData(data) {
  if (staffMode() || previewing()) return false;
  const keep = { token: S.settings.token, owner: S.settings.owner, repo: S.settings.repo, invToken: S.settings.invToken, invOwner: S.settings.invOwner, invRepo: S.settings.invRepo, trainToken: S.settings.trainToken, trainOwner: S.settings.trainOwner, trainRepo: S.settings.trainRepo, floorNames: S.settings.floorNames };
  Object.keys(data).forEach((k) => { if (k in S && !NEVER_RESTORE.includes(k)) { S[k] = data[k]; save(k); } });
  S.settings = Object.assign({}, S.settings, { token: keep.token || '', owner: S.settings.owner || keep.owner, repo: S.settings.repo || keep.repo, invToken: keep.invToken || '', invOwner: S.settings.invOwner || keep.invOwner || '', invRepo: S.settings.invRepo || keep.invRepo || '', trainToken: keep.trainToken || '', trainOwner: S.settings.trainOwner || keep.trainOwner || '', trainRepo: S.settings.trainRepo || keep.trainRepo || '', setupDone: true });
  if (keep.floorNames) S.settings.floorNames = keep.floorNames; else delete S.settings.floorNames;
  migrateHistory();
  save('settings');
  return true;
}
async function importFile() {
  const f = await pickFile();
  if (f) await importText(f.text);
}
/* A sidework plan: the sidework planner's backup, or a sidework.json. */
const isPlan = (j) => !!j && typeof j === 'object' && (j.app === 'sidework-planner' || SIDE_KINDS.every((k) => Array.isArray(j[k])));
/* Everything Import a file takes, worked out from what's in the file. */
export async function importText(text) {
  let j; try { j = JSON.parse(text); } catch (e) { toast('That file isn’t JSON.'); return; }
  if (previewing()) { toast(NOT_IN_PREVIEW, 5000); return; }
  // A floor pack comes first, known by its type: a staff phone opens a newer one and refuses every other file.
  if (isPackFile(j)) { await importPack(j); return; }
  if (staffMode()) { toast('This phone holds a floor pack, so it only opens a newer floor pack.', 7000); return; }
  if (j && j.type === 'multitool-private') {
    S.priv = S.priv || { staffPlan: null, cards: [] };
    if (j.staffPlan) S.priv.staffPlan = j.staffPlan;
    (j.cards || []).forEach((c) => { const i = (S.priv.cards || []).findIndex((x) => x.id === c.id); if (i >= 0) S.priv.cards[i] = c; else (S.priv.cards = S.priv.cards || []).push(c); });
    save('priv'); toast('Imported the phone-only file. It stays on this phone.'); app.render(); return;
  }
  if (j && j.type === 'multitool-backup' && j.data) {
    if (!confirm('Replace everything on this phone with the backup from ' + (j.exported || 'that file').slice(0, 10) + '?')) return;
    restoreBackupData(j.data);
    await flush(); toast('Backup restored.'); app.go(appMode() === 'inv' ? '#count' : '#now'); return;
  }
  if (isPlan(j)) {
    // Checked in full first: a file that doesn't add up changes nothing.
    const r = readPlan(j, { who: whoAmI() });
    if (!r.ok) { toast('Not loaded. ' + r.error, 7000); return; }
    if (!canWrite('side')) { toast('This phone’s key can only view the training repo, so its sidework can’t be replaced here.', 7000); return; }
    const c = r.counts, had = S.side.local && SIDE_KINDS.some((k) => (S.side.local[k] || []).length);
    if (!confirm('Load this sidework plan? ' + c.positions + ' positions, ' + c.procedures + ' procedures, ' + c.tasks + ' tasks and ' + c.lineups + ' lineups.' + (had ? ' It replaces the sidework on this phone.' : '') + (j.app === 'sidework-planner' ? ' Its procedures come in as drafts: they stay off staff printouts until they’re approved.' : ''))) return;
    replacePlan(r.doc);
    await flush(); // a whole plan at once: on to storage now, not after the usual short wait
    toast('Sidework loaded: ' + c.tasks + ' tasks. Anything in [brackets] is in Lead → Follow-ups.', 5000); app.render(); return;
  }
  if (isPacket(j)) {
    // The training packet: checked in full first, so a file that doesn't add up changes nothing. Nothing
    // comes in approved; approvals are recorded once someone has checked the words.
    const r = readPacket(j);
    if (!r.ok) { toast('Not loaded. ' + r.error, 7000); return; }
    if (!canWrite('packet')) { toast('This phone’s key can only view the training repo, so its training packet can’t be replaced here.', 7000); return; }
    const c = r.counts, had = packetCards().length > 0;
    const names = r.doc.cards.map((x) => String(x.name).trim().slice(0, 40)).join(', ');
    if (!confirm('Load this training packet? ' + c.cards + (c.cards === 1 ? ' card' : ' cards') + ' (' + names + '), ' + c.blocks + ' blocks.' + (had ? ' It replaces the training packet on this phone.' : '') + ' Nothing comes in approved: record approvals once the words are checked.')) return;
    replacePacket(r.doc);
    await flush(); // a whole packet at once: on to storage now, not after the usual short wait
    toast('Training packet loaded: ' + c.cards + (c.cards === 1 ? ' card.' : ' cards.'), 5000); app.render(); return;
  }
  if (j && Array.isArray(j.lists) && Array.isArray(j.cards)) {
    if (hasBook() && !confirm('Replace the book on this phone with this file?')) return;
    S.book.local = j; save('book'); toast('Book loaded.'); app.go('#now'); return;
  }
  if (j && Array.isArray(j.versions) && (j.type === 'the-sheet-floorplans' || 'live' in j)) {
    if ((S.plans.local && (S.plans.local.versions || []).length) && !confirm('Replace the floor plans on this phone with this file?')) return;
    const d = clone(j); delete d.type; S.plans.local = d; save('plans'); toast('Floor plans loaded.'); app.go('#book/maps'); return;
  }
  if (isCard(j)) {
    // Taken as it is (a schema 1 file too: its old marks read as Ask, flagged). It never comes in kitchen
    // checked: the kitchen checks the card on this phone's pages.
    const r = readCard(j);
    if (!r.ok) { toast('Not loaded. ' + r.error, 7000); return; }
    if (!canWrite('menu')) { toast('This phone’s key can only view the training repo, so its allergen card can’t be replaced here.', 7000); return; }
    const c = r.counts, had = !!(S.menu.local && Array.isArray(S.menu.local.rows) && S.menu.local.rows.length);
    if (!confirm('Load this allergen card? ' + c.rows + (c.rows === 1 ? ' row.' : ' rows.') + (had ? ' It replaces the allergen card on this phone.' : '') + ' Kitchen checked starts clear: every page prints as a draft until the kitchen checks it.' +
      (r.schema < 2 ? ' It’s in the first layout: its lunch-only and dinner-only marks read as Ask until someone picks each one.' : '') + (c.flagged ? ' ' + c.flagged + (c.flagged === 1 ? ' diet box breaks a rule and prints' : ' diet boxes break a rule and print') + ' as Ask until fixed.' : ''))) return;
    S.menu.local = r.doc; save('menu');
    await flush(); // a whole card at once: on to storage now, not after the usual short wait
    toast('Allergen card loaded: ' + c.rows + ' rows. It’s a draft until the kitchen checks it.', 5000); app.go('#book/allergens'); return;
  }
  if (j && Array.isArray(j.lines) && Array.isArray(j.cats)) {
    if (hasInv() && !confirm('Replace the inventory on this phone with this file?')) return;
    S.inv.local = j; save('inv'); toast('Inventory loaded.'); app.go('#count'); return;
  }
  toast('Didn’t recognize that file.');
}
/* A floor pack: on a phone that isn't set up, or a staff phone (it replaces the pack there, and today's ticks stay).
   Checked in full first, so a bad file changes nothing. An older pack than the one here asks first. */
async function importPack(j) {
  const why = packRefusal();
  if (why) { toast(why, 7000); return; }
  const r = readPack(j);
  if (!r.ok) { toast('Not opened. ' + r.error, 7000); return; }
  const age = packAge(r.pack), was = packOnPhone();
  const made = (iso) => { const d = new Date(iso); return isNaN(d.getTime()) ? 'an unknown day' : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); };
  if (age === 'older' && !confirm('This floor pack is older than the one on this phone: it’s from ' + made(r.pack.made) + ', and this phone has one from ' + made(was.made) + '. Open it anyway? Today’s ticks stay.')) return;
  const replaces = age === 'first' ? ['plans', 'menu', 'side', 'packet'].filter((k) => S[k] && S[k].local).map((k) => NAMES[k].toLowerCase()) : [];
  if (replaces.length && !confirm('Open this floor pack? It replaces the ' + replaces.join(', ') + ' on this phone.')) return;
  const done = loadPack(r.pack);
  if (!done.ok) { toast(done.error, 7000); return; }
  await flush(); // the whole pack at once: on to storage now, not after the usual short wait
  toast(age === 'first' ? 'Floor pack opened.' : 'Floor pack updated. Today’s ticks stay.', 4000);
  app.go('#now'); app.render();
}

async function doSync() {
  if (staffMode()) { toast(previewing() ? NOT_IN_PREVIEW : NO_CONNECT, 5000); return; }
  lastResult = null; app.renderView();
  try {
    const r = await syncAll();
    const parts = [], F = { book: 'the book', state: 'follow-ups and logs', inv: 'inventory items', counts: 'saved counts', plans: 'floor plans', menu: 'the allergen card', side: 'sidework', packet: 'the training packet' };
    const nice = (a) => a.map((f) => F[f] || f).join(', ');
    if (r.pulled.length) parts.push('got updates to ' + nice(r.pulled));
    if (r.pushed.length) parts.push('saved ' + nice(r.pushed) + ' to GitHub');
    if (r.review) parts.push(r.review + ' clash' + (r.review === 1 ? '' : 'es') + ' to review on the Count tab');
    if (r.readOnly.length) parts.push(r.readOnly.map((w) => ({ inv: 'inventory', train: 'the training repo', book: 'the book' })[w] || w).join(' and ') + (r.readOnly.length === 1 ? ' is' : ' are') + ' view only for this key');
    if (r.conflicts - r.review > 0) parts.push((r.conflicts - r.review) + ' merge note' + (r.conflicts - r.review === 1 ? '' : 's'));
    lastResult = parts.length ? 'Synced: ' + parts.join('; ') + '.' : 'Synced. Everything already matched.';
    if (r.errors.length) { lastResult = (parts.length ? lastResult + ' ' : '') + 'Didn’t finish: ' + r.errors.map((e) => e.message).join(' '); toast('Sync didn’t finish.'); }
    else toast('Synced.');
  } catch (e) { lastResult = e.message || String(e); toast('Sync didn’t finish.'); }
  app.render();
}

export const acts = {
  'sync-now': () => doSync(),
  'setup-kind': (el) => { setupKind = el.dataset.id; app.renderView(); },
  'conn-toggle': (el) => { const w = el.dataset.which || 'book'; showConn = showConn === w ? null : w; app.renderView(); },
  'conn-save': async (el) => {
    if (staffMode()) { toast(previewing() ? NOT_IN_PREVIEW : NO_CONNECT, 7000); return; }
    const which = el.dataset.which || 'book', inv = which === 'inv', K = SETTING[which];
    if (!K) return;
    const parsed = parseRepo($('#cf-repo-' + which).value);
    const prevTok = S.settings[K.token];
    const tok = $('#cf-token-' + which).value.trim() || prevTok;
    if (!parsed || !tok) { toast('Fill in the repo (owner/name) and the key.'); return; }
    const label = el.textContent;
    el.disabled = true; el.textContent = 'Checking…';
    try {
      const info = await testConnection({ owner: parsed.owner, repo: parsed.repo, token: tok });
      if (!info.private) { toast('That repo is public. Make it private on GitHub first; this shouldn’t be public.'); el.disabled = false; el.textContent = label; return; }
      Object.assign(S.settings, { [K.owner]: parsed.owner, [K.repo]: parsed.repo, [K.token]: tok, [K.branch]: info.defaultBranch, setupDone: true });
      if (inv) S.settings.invShared = true;
      S.settings.perm = Object.assign({}, S.settings.perm, { [which]: { push: info.push, at: new Date().toISOString() } });
      save('settings');
      showConn = null; setupKind = null;
      toast(info.push ? 'Connected. Syncing…' : 'Connected, view only. Syncing…');
      await doSync();
      persist().then((v) => { persistState = !!v; });
      if (inv && appMode() === 'inv') app.go('#count');
    } catch (e) { toast(e.message || 'Couldn’t connect.'); el.disabled = false; el.textContent = label; }
  },
  'conn-forget': (el) => {
    if (!armed(el, 'Forget the key?')) return;
    const K = SETTING[el.dataset.which || 'book']; if (!K) return;
    if (el.dataset.which === 'book' || !el.dataset.which) S.settings.token = '';
    else { S.settings[K.token] = ''; S.settings[K.owner] = ''; S.settings[K.repo] = ''; }
    save('settings'); showConn = null; toast('Key removed from this phone. Your data stays.'); app.render();
  },
  'conflicts-clear': () => { S.conflicts = []; save('conflicts'); app.renderView(); },
  'backup-share': async () => { if (staffMode()) { toast(previewing() ? NOT_IN_PREVIEW : NO_BACKUP, 7000); return; } const name = 'the-sheet-backup-' + todayKey() + '.json'; const r = await shareFile(name, backupJSON()); if (r !== 'cancelled') { S.settings.lastExport = new Date().toISOString(); save('settings'); toast(r === 'shared' ? 'Backup shared.' : 'Backup saved to Downloads.'); app.renderView(); } },
  'import': () => importFile(),
  'pack-open': () => importFile(),
  'erase': async (el) => {
    if (previewing()) { toast(NOT_IN_PREVIEW); return; }
    const staff = staffMode();
    if (!armed(el, 'Erase everything here?')) return;
    if (!confirm(staff ? 'Erase the floor pack and today’s ticks from this phone? You can open a floor pack again from team chat.' : 'Erase everything The Sheet has stored on this phone? Anything not synced or backed up is gone for good.')) return;
    await eraseAll(); toast('Erased.'); app.go(staff || (el.dataset && el.dataset.to === 'more') ? '#more' : '#now');
  },
  'check-update': async () => { try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) { await reg.update(); toast(reg.waiting || reg.installing ? 'Update found. It’s getting ready.' : 'You have the latest version.'); } else toast('Updates work once the app is installed.'); } catch (e) { toast('Couldn’t check. Are you online?'); } }
};
export function onInput(el, ev) {
  if (!el.dataset.setting) return false;
  const k = el.dataset.setting;
  if (k === 'quick') S.settings.quick = el.value === 'true';
  else if (k === 'initials') { S.settings.initials = el.value.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3); if (el.value !== S.settings.initials && ev.type === 'change') el.value = S.settings.initials; }
  else S.settings[k] = el.value;
  save('settings');
  if (k === 'theme') app.applyTheme();
  return true;
}
/* Accepts owner/repo, a github.com link, or a clone URL. */
export function parseRepo(text) {
  const t = String(text || '').trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/^git@github\.com:/i, '').replace(/\.git$/i, '').replace(/[?#].*$/, '');
  const [owner, repo] = t.split('/').map((x) => (x || '').trim());
  if (!owner || !repo || !/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) return null;
  return { owner, repo };
}
/* From a setup link: #setup=owner/repo (book) or #setup=inv:owner/repo (inventory only). */
export function prefill(owner, repo, which) {
  if (staffMode()) return; // a floor pack phone connects to nothing
  if (which === 'inv') { if (owner && !S.settings.invOwner) S.settings.invOwner = owner; if (repo && !S.settings.invRepo) S.settings.invRepo = repo; setupKind = 'inv'; }
  else { if (owner && !S.settings.owner) S.settings.owner = owner; if (repo && !S.settings.repo) S.settings.repo = repo; setupKind = 'book'; }
  save('settings');
}
