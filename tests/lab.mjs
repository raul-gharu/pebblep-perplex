import assert from 'node:assert/strict';
import { buildLab } from '../src/labLevel.js';
import { Controller } from '../src/controller.js';
import { KeyboardInput } from '../src/input.js';
import { inp, run } from './fixtures.mjs';
const out = []; const t = (n, f) => { try { f(); out.push([1, n]); } catch (e) { out.push([0, n + ' -> ' + e.message.split('\n')[0]]); } };
const mk = (lab, p) => p.kind === 'ground' ? Controller.onChain(lab.world, lab.byId[p.chain], p.s, p.v) : p.kind === 'swim' ? Controller.swimming(lab.world, p.x, p.y) : Controller.inAir(lab.world, p.x, p.y, p.vx, p.vy);
t('lab level builds; chain ids unique; all points finite', () => { const l = buildLab(); assert.equal(new Set(l.chains.map((c) => c.id)).size, l.chains.length); for (const c of l.chains) for (const p of c.pts) assert.ok(isFinite(p.x + p.y)); });
t('every preset spawns legally and survives 10 s of held-right + random-ish input (finite)', () => {
  const l = buildLab(); for (const p of l.presets) { const c = mk(l, p); run(c, 600, (i) => inp({ x: 1, y: i % 120 < 60 ? -1 : 1, jumpPressed: i % 97 === 3, slidePressed: i % 131 === 7, slideHeld: i % 200 > 120 })); assert.ok(isFinite(c.x + c.y), p.name); }
});
t('loop preset 6 passes and preset 7 fails (real contact)', () => {
  const l = buildLab(); const p6 = mk(l, l.presets[5]), p7 = mk(l, l.presets[6]); const R = () => inp({ x: 1 }); run(p6, 200, R); run(p7, 200, R);
  assert.equal(p6.stats.detaches, 0, 'preset 6 detaches'); assert.ok(p7.stats.detaches >= 1, 'preset 7 should detach');
});
t('pool preset stays swimming and does not leave the water', () => { const l = buildLab(); const c = mk(l, l.presets[7]); run(c, 600, (i) => inp({ x: i % 120 < 60 ? 1 : -1, y: 0.3 })); assert.equal(c.mode, 'swim'); });
t('keyboard input: edges delivered to exactly one step, opposing keys cancel, blur clears', () => {
  const k = new KeyboardInput(); const ev = (type, code) => k.handle({ type, code, preventDefault() {} });
  ev('keydown', 'ArrowLeft'); ev('keydown', 'ArrowRight'); assert.equal(k.snapshot().x, 0); ev('keyup', 'ArrowLeft'); assert.equal(k.snapshot().x, 1);
  ev('keydown', 'Space'); assert.equal(k.snapshot().jumpPressed, true); assert.equal(k.snapshot().jumpPressed, false);
  ev('keydown', 'Space'); assert.equal(k.snapshot().jumpPressed, false, 'key repeat is not a new press'); ev('keyup', 'Space'); assert.equal(k.snapshot().jumpReleased, true);
  ev('keydown', 'ShiftLeft'); const s = k.snapshot(); assert.ok(s.slideHeld); k.clear(); assert.equal(k.snapshot().slideHeld, false); assert.equal(k.snapshot().x, 0);
});
let f = 0; for (const [ok, n] of out) { if (!ok) f++; console.log((ok ? 'PASS ' : 'FAIL ') + n); } console.log((out.length - f) + '/' + out.length + ' lab tests passed'); process.exit(f ? 1 : 0);
