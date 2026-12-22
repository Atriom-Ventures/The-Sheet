// Runs every test: node tests/run-all.mjs
// Node 20 or newer. The two Python checks run if python3 is installed; the markup check also
// needs lxml (pip install lxml) and is skipped without it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'the-sheet-test-'));
const env = (extra) => Object.assign({}, process.env, { THE_SHEET_TEST_OUT: out }, extra || {});
const results = [];

function step(label, cmd, args, opts = {}) {
  console.log('\n\n######## ' + label);
  const r = spawnSync(cmd, args, Object.assign({ stdio: opts.capture ? ['ignore', 'pipe', 'inherit'] : 'inherit', env: env(opts.env), encoding: 'utf8' }, {}));
  if (r.error && r.error.code === 'ENOENT') { results.push([label, 'skipped (' + cmd + ' not found)']); return null; }
  const status = r.status === 0 ? 'passed' : r.status === 2 ? 'skipped' : 'FAILED';
  results.push([label, status]);
  return r;
}

const node = process.execPath;
// Sync, the order log, sidework, Book, Lead and More, Now, Crew, the training packet and its screens, and the floor pack run in three time zones, including the two furthest from UTC, to catch date bugs.
const ZONES = ['UTC', 'Pacific/Kiritimati', 'Pacific/Pago_Pago'];
for (const tz of ZONES) step('Sync, ' + tz, node, [path.join(HERE, 'sync.test.mjs')], { env: { TZ: tz } });
step('Count: order amounts, units, A to Z', node, [path.join(HERE, 'count.test.mjs')]);
step('The Order home: the pad, search and Ordered', node, [path.join(HERE, 'order.test.mjs')]);
for (const tz of ZONES) step('Order log, ' + tz, node, [path.join(HERE, 'orderlog.test.mjs')], { env: { TZ: tz } });
for (const tz of ZONES) step('Sidework, ' + tz, node, [path.join(HERE, 'sidework.test.mjs')], { env: { TZ: tz } });
for (const tz of ZONES) step('Sidework screens, ' + tz, node, [path.join(HERE, 'sidework-screens.test.mjs')], { env: { TZ: tz } });
for (const tz of ZONES) step('Book, Lead and More, ' + tz, node, [path.join(HERE, 'book-lead-more.test.mjs')], { env: { TZ: tz } });
for (const tz of ZONES) step('Now: the block that’s on, ' + tz, node, [path.join(HERE, 'today.test.mjs')], { env: { TZ: tz } });
for (const tz of ZONES) step('Crew: who’s on and their breaks, ' + tz, node, [path.join(HERE, 'crew.test.mjs')], { env: { TZ: tz } });
for (const tz of ZONES) step('Training packet, ' + tz, node, [path.join(HERE, 'packet.test.mjs')], { env: { TZ: tz } });
for (const tz of ZONES) step('Packet screens, ' + tz, node, [path.join(HERE, 'packet-screens.test.mjs')], { env: { TZ: tz } });
for (const tz of ZONES) step('Floor pack, ' + tz, node, [path.join(HERE, 'floorpack.test.mjs')], { env: { TZ: tz } });
for (const tz of ZONES) step('Floor pack screens, ' + tz, node, [path.join(HERE, 'staff-screens.test.mjs')], { env: { TZ: tz } });
step('Shift notes: held, never blocked', node, [path.join(HERE, 'notes.test.mjs')]);
step('Saves when the app goes to the background', node, [path.join(HERE, 'background.test.mjs')]);
step('Backups leave out daily and personal data', node, [path.join(HERE, 'backup.test.mjs')]);
step('Offline files; nothing loaded from outside', node, [path.join(HERE, 'offline.test.mjs')]);
step('A new version whenever app files change', node, [path.join(HERE, 'version.test.mjs')]);
step('Floor plans', node, [path.join(HERE, 'maps.test.mjs')]);
step('Allergen card: pages from rows, kitchen check', node, [path.join(HERE, 'card.test.mjs')]);
step('Allergen card fits Letter (real browser)', 'python3', [path.join(HERE, 'card-fit.py')]);
step('Packet fits Letter (real browser)', 'python3', [path.join(HERE, 'packet-fit.py')]);
step('Printing the way a phone does (real browser)', 'python3', [path.join(HERE, 'print-phone.py')]);
step('Setup mode: Done over a sheet (real browser)', 'python3', [path.join(HERE, 'setup-mode.py')]);
step('Floor pack at a phone’s width (real browser)', 'python3', [path.join(HERE, 'staff-phone.py')]);
step('Now at a phone’s width, and taps after typing (real browser)', 'python3', [path.join(HERE, 'now-phone.py')]);
step('Crew at a phone’s width, typed and tapped (real browser)', 'python3', [path.join(HERE, 'crew-phone.py')]);
step('Book, Lead and More at a phone’s width (real browser)', 'python3', [path.join(HERE, 'book-lead-more.py')]);
step('Every screen draws', node, [path.join(HERE, 'shell.test.mjs')]);
step('Markup in every shared value, on every screen', node, [path.join(HERE, 'everywhere.test.mjs')]);
step('Tap-twice confirm', node, [path.join(HERE, 'confirm.test.mjs')]);
step('Daily mode and setup mode', node, [path.join(HERE, 'setup.test.mjs')]);
const r = step('Draw screens for the markup check', node, [path.join(HERE, 'a11y', 'render.mjs')], { capture: true });
const drawn = r && r.status === 0 ? r.stdout.trim().split('\n').pop() : null;
if (drawn) step('Markup (labels, names, headings)', 'python3', [path.join(HERE, 'a11y', 'markup.py'), drawn]);
step('Color contrast', 'python3', [path.join(HERE, 'a11y', 'contrast.py')]);

console.log('\n\n######## Summary');
for (const [label, status] of results) console.log((status === 'FAILED' ? '  ✗ ' : status.startsWith('skipped') ? '  – ' : '  ✓ ') + label.padEnd(48) + status);
const failed = results.some(([, s]) => s === 'FAILED');
if (failed) console.log('\nScratch files kept for a look: ' + out);
else fs.rmSync(out, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
