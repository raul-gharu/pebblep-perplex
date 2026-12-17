import { ChainBuilder, World } from '../src/surfaces.js';
import { Controller } from '../src/controller.js';
export const NONE = { x: 0, y: 0, jumpPressed: false, jumpReleased: false, slidePressed: false, slideHeld: false };
export const inp = (o = {}) => ({ ...NONE, ...o });
export function flat(len = 3000, mat = 'snow') {
  const c = new ChainBuilder(0, 0).lineTo(len, 0).build('flat', mat);
  return { world: new World([c]), chain: c };
}
export function slope(deg, len = 1000, up = false, mat = 'ideal') {
  const a = (deg * Math.PI) / 180, sy = Math.sin(a) * (up ? -1 : 1);
  const c = new ChainBuilder(0, 0).lineTo(Math.cos(a) * len, sy * len).build('slope', mat);
  return { world: new World([c]), chain: c };
}
export function hill(H = 180, L = 500, mat = 'ideal') {
  const b = new ChainBuilder(0, -H).lineTo(200, -H).profile((x) => -H + (H * (1 - Math.cos((Math.PI * (x - 200)) / L))) / 2, 200, 200 + L).lineTo(200 + L + 400, 0);
  const c = b.build('hill', mat); return { world: new World([c]), chain: c, H, L };
}
// Drop of H px via a smooth ramp, flat run-up, one full loop of radius r, flat exit.
export function loopLevel(H = 240, mat = 'ideal', r = 64) {
  const b = new ChainBuilder(0, -H).lineTo(200, -H).profile((x) => -H + (H * (1 - Math.cos((Math.PI * (x - 200)) / 600))) / 2, 200, 800).lineTo(1100, 0);
  const loopStart = b.last.x; b.loop(r, 48, 96); const loopEnd = b.last.x; b.lineTo(loopEnd + 900, 0);
  const c = b.build('loop', mat); return { world: new World([c]), chain: c, loopStart, loopEnd, r };
}
export function run(sim, frames, f = () => NONE, each) {
  for (let i = 0; i < frames; i++) { sim.step(f(i, sim)); if (each) each(i, sim); }
  return sim;
}
export const startOn = (lv, s, v) => Controller.onChain(lv.world, lv.chain, s, v);
