// Prints (as JSON) a made-up lead's phone for the real-browser staff test: the fixture book with a card approved and the
// allergen card checked, as the app itself records them. Run by tests/staff-phone.py. Made-up data only.
import path from 'node:path';
import { makePhone, outDir } from './phone.mjs';
import { fullPhone } from './fixtures.mjs';
const mem = fullPhone({ clash: false });
globalThis.__mem_Seed = mem;
const dir = makePhone('Seed', outDir());
const st = await import(path.join(dir, 'js/state.js')), c3 = await import(path.join(dir, 'js/card3.js')), pk = await import(path.join(dir, 'js/packet.js'));
await st.load();
pk.approve('k-start', 'Sam Sample', '2026-01-12');
c3.setStamp(st.S.menu.local, 'Chef Sample', '2026-01-13', 'Sam Sample');
st.save('packet'); st.save('menu');
for (const k of ['packet', 'menu']) { mem[k] = { base: st.S[k].base, local: st.S[k].local, sha: st.S[k].sha, syncedAt: st.S[k].syncedAt }; }
process.stdout.write(JSON.stringify(mem));
process.exit(0);
