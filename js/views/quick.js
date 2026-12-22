// Quick view: big tiles for a small screen, like the Flip's cover screen.

import { app } from '../app.js';
import { S, blockState, roleName, hasBook, hasInv } from '../state.js';
import { esc, fmt12, dur } from '../util.js';
import { ICON } from '../ui.js';
import { floorSummary } from './lead.js';
import { orderList } from '../stock.js';
import { today, nowRole } from '../today.js';

/* The next check in the block that's on: the same ones Now shows (today.js). */
function nextUp() {
  const t = today(), left = t.when === 'now' ? t.block.items.filter((i) => !i.done) : [];
  return left.length ? { t: left[0], left: left.length } : null;
}
const strip = (html) => String(html).replace(/<[^>]+>/g, '').trim();

export function render() {
  if (!hasBook()) return '<div class="quick-grid"><button class="qt wide" data-act="quick-exit">' + ICON.more + '<b>Set up</b><span>Open the full app</span></button></div>';
  const st = blockState(), b = st.idx >= 0 ? st.bl[st.idx] : null, nx = nextUp();
  const notes = S.shift.notes.length;
  // The Crew tile's line is Lead's glance button without its name; Order's says how many lines are on the list.
  const fs = strip(floorSummary()).replace(/^Crew\s*/, ''), on = hasInv() ? orderList().length : 0, os = on ? on + ' on the list' : hasInv() ? 'Nothing on the list' : '';
  return '<div class="quick-grid">' +
    '<button class="qt wide hero-t" data-act="quick-go" data-id="#now"><span class="q-eb mono">' + (b ? 'Now · ' + fmt12(st.t) : 'Today') + '</span><b>' + esc(b ? b.name : 'Off hours') + '</b><span>' + esc(b ? dur(Math.max(0, b.e - st.t)) + ' left' : '') + '</span></button>' +
    '<button class="qt" data-act="quick-note">' + ICON.note + '<b>Note</b><span>' + (notes ? notes + ' this shift' : 'Jot it down') + '</span></button>' +
    (nx ? '<button class="qt" data-act="tick" data-id="' + esc(nx.t.id) + '" data-quick="1">' + ICON.check + '<b>' + esc(nx.t.text.length > 46 ? nx.t.text.slice(0, 44) + '…' : nx.t.text) + '</b><span>' + esc(roleName(nowRole())) + ' · ' + nx.left + ' left · tap when done</span></button>'
      : '<button class="qt" data-act="quick-go" data-id="#now">' + ICON.check + '<b>Checklists</b><span>All caught up</span></button>') +
    '<button class="qt" data-act="quick-go" data-id="#lead/crew">' + ICON.people + '<b>Crew</b><span>' + esc(fs || '') + '</span></button>' +
    '<button class="qt" data-act="quick-go" data-id="#count">' + ICON.count + '<b>Order</b><span>' + esc(os) + '</span></button>' +
    '<button class="qt wide subtle" data-act="quick-exit">' + ICON.grid + '<b>Full app</b></button>' +
  '</div>';
}

export const acts = {
  'quick-go': (el) => { app.ui.leftQuick = true; app.go(el.dataset.id); },
  'quick-exit': () => { app.ui.leftQuick = true; app.go('#now'); }
};
