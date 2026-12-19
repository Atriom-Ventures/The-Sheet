// A small hub so screens can ask for a redraw or a new route without importing main.js.

import { isSetupAct, setupOn } from './mode.js';

export const app = {
  route: { tab: 'now', sub: '', id: '' },
  ui: {},
  render: () => {},
  renderView: () => {},
  go: (hash) => { if (location.hash !== hash) location.hash = hash; else app.render(); },
  acts: {},
  inputs: [],
  register(mod) {
    // A setup-only action does nothing while setup mode is off, however it's reached (see mode.js).
    if (mod.acts) for (const [k, fn] of Object.entries(mod.acts)) app.acts[k] = isSetupAct(k) ? (...a) => (setupOn() ? fn(...a) : undefined) : fn;
    if (mod.onInput) app.inputs.push(mod.onInput);
  }
};
