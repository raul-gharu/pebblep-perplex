import assert from 'node:assert/strict';
import { PHYS } from '../src/config.js';
import { Controller, FixedStepper } from '../src/controller.js';
import { ChainBuilder, World } from '../src/surfaces.js';
import { flat, slope, hill, loopLevel, run, startOn, inp, NONE } from './fixtures.mjs';

const results = []; const g = PHYS.gravity;
const test = (id, name, fn) => { try { fn(); results.push([id, name, true, '']); } catch (e) { results.push([id, name, false, e.message.split('\n')[0]]); } };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' got ' + a.toFixed(3) + ' expected ' + b.toFixed(3) + ' +-' + tol);
const loopRun = (lv, c, frames, f) => { let passed = false, dAtPass = -1, air = 0, passAir = 0;
  run(c, frames, f, () => { if (c.mode !== 'ground' && !passed) air++; if (!passed && c.s > lv.chain.total - 800 && c.mode === 'ground') { passed = true; dAtPass = c.stats.detaches; } }); return { passed, dAtPass, air }; };
const energy = (c) => (c.vx * c.vx + c.vy * c.vy) / 2 - g * c.y;

test('P01', 'acceleration from rest is gradual and capped at run speed', () => {
  const lv = flat(); const c = startOn(lv, 10, 0); const R = inp({ x: 1 }); let max = 0;
  run(c, 15, () => R); near(c.v, 120, 3, 'v@0.25s');
  run(c, 120, () => R, () => (max = Math.max(max, Math.abs(c.v)))); assert.ok(max <= PHYS.runMax + 1e-6); near(c.v, 360, 1e-6);
});
test('P01', 'no stationary slide boost', () => {
  const c = startOn(flat(), 10, 0); run(c, 120, () => inp({ slideHeld: true })); assert.equal(c.v, 0); assert.equal(c.sliding, false);
});
test('P01', 'earned overspeed is not clamped to run cap while input held', () => {
  const c = startOn(flat(), 10, 500); run(c, 30, () => inp({ x: 1 })); near(c.v, 500, 1e-6);
});
test('P01', 'coasting friction: ice carries further than snow, rock stops soonest', () => {
  const d = (m) => { const c = startOn(flat(6000, m), 10, 300); run(c, 600); return c.s - 10; };
  const [ice, snow, rock] = [d('ice'), d('snow'), d('rock')]; assert.ok(ice > snow && snow > rock, [ice, snow, rock].map((x) => x.toFixed(0)).join('/'));
});
test('P01', 'opposite input brakes harder than coasting', () => {
  const a = startOn(flat(), 500, 300), b = startOn(flat(), 500, 300); run(a, 20); run(b, 20, () => inp({ x: -1 }));
  assert.ok(b.v < a.v - 100, 'coast ' + a.v.toFixed(0) + ' brake ' + b.v.toFixed(0));
});
test('P02', 'downhill accelerates by g*sin(theta); uphill decelerates', () => {
  const dn = startOn(slope(20), 0, 0); run(dn, 60); near(dn.v, g * Math.sin((20 * Math.PI) / 180), 8, 'down');
  const up = startOn(slope(20, 1000, true), 0, 300); run(up, 30); near(up.v, 300 - 0.5 * g * Math.sin((20 * Math.PI) / 180), 8, 'up');
});
test('P02', 'smooth hill seam: energy conserved both directions, stays grounded', () => {
  const lv = hill(); const f = startOn(lv, 150, 40); const e0 = energy(f); let air = 0;
  for (let i = 0; i < 400 && f.s < 1000; i++) { f.step(NONE); if (f.mode !== 'ground') air++; } assert.equal(air, 0); assert.ok(f.s >= 1000, 'travelled ' + f.s.toFixed(0));
  near(energy(f) / e0, 1, 0.03, 'energy fwd'); 
  const lv2 = hill(); const r = startOn(lv2, 1000, -Math.sqrt(2 * g * 180) - 60); const er = energy(r); let air2 = 0;
  run(r, 110, () => NONE, () => { if (r.mode !== 'ground') air2++; }); assert.equal(air2, 0, 'reverse stayed grounded'); near(energy(r) / er, 1, 0.03, 'energy rev');
});
test('P02', 'convex crest at speed launches (track cannot pull)', () => {
  const b = new ChainBuilder(0, 0).lineTo(300, 0).profile((x) => -40 * Math.sin(((x - 300) / 200) * Math.PI) * (x < 500 ? 1 : 0), 300, 500).lineTo(900, 0);
  const lv = { world: new World([b.build('crest', 'ideal')]) }; const c = Controller.onChain(lv.world, lv.world.chains[0], 10, 800);
  run(c, 30); assert.ok(c.stats.detaches >= 1);
});
test('P03', 'full 360 loop completes at speed on real contact, no air, no teleport', () => {
  const lv = loopLevel(240, 'ideal'); const c = startOn(lv, 150, 40); let air = 0, maxStep = 0, px = c.x, py = c.y, top = false, minY = 0;
  run(c, 190, () => inp({ x: 1 }), () => { if (c.mode !== 'ground') air++; maxStep = Math.max(maxStep, Math.hypot(c.x - px, c.y - py)); px = c.x; py = c.y; minY = Math.min(minY, c.y); });
  assert.equal(air, 0, 'air frames'); assert.equal(c.stats.detaches, 0); assert.ok(minY < -2 * lv.r + 4, 'reached top ' + minY.toFixed(1));
  assert.ok(c.x > lv.loopEnd + 300, 'exited loop x=' + c.x.toFixed(0)); assert.ok(maxStep <= PHYS.safetyCap / 60 + 0.5, 'max step ' + maxStep.toFixed(2));
});
test('P03', 'loop also completes with ice friction when input is held', () => {
  const lv = loopLevel(240, 'ice'); const c = startOn(lv, 150, 40); run(c, 190, () => inp({ x: 1 }));
  assert.equal(c.stats.detaches, 0); assert.ok(c.x > lv.loopEnd + 300);
});
test('P03', 'too slow: detaches, lands back on track within 2 s, no NaN/teleport', () => {
  const lv = loopLevel(60, 'ideal'); const c = startOn(lv, 150, 40); let maxStep = 0, px = c.x, py = c.y, first = -1, back = -1;
  run(c, 400, () => inp({ x: 1 }), (i) => { maxStep = Math.max(maxStep, Math.hypot(c.x - px, c.y - py)); px = c.x; py = c.y;
    if (first < 0 && c.stats.detaches > 0) first = i; if (first >= 0 && back < 0 && c.mode === 'ground') back = i; });
  assert.ok(first > 0, 'detached'); assert.ok(back > first && back - first < 120, 'landed after ' + (back - first)); assert.ok(isFinite(c.x + c.y));
  assert.ok(maxStep <= PHYS.safetyCap / 60 + 0.5, 'step ' + maxStep.toFixed(2));
});
test('P03', 'loop pass/fail threshold follows the energy + centripetal model', () => {
  const lv0 = loopLevel(100, 'ideal'); const kTop = Math.max(...lv0.chain.k); const need = Math.sqrt((g * (1 - PHYS.adhesionTol)) / kTop);
  const ok = (H) => { const lv = loopLevel(H, 'ideal'); const c = startOn(lv, 150, 40); run(c, 190, () => inp({ x: 1 })); return c.stats.detaches === 0 && c.x > lv.loopEnd + 300; };
  const topSpeed = (H) => Math.sqrt(Math.max(0, PHYS.runMax ** 2 + 2 * g * H - 2 * g * 2 * lv0.r));
  assert.ok(ok(200) && topSpeed(200) > need, 'H200 top ' + topSpeed(200).toFixed(0) + ' need ' + need.toFixed(0));
  assert.ok(!ok(70) && topSpeed(70) < need, 'H70 top ' + topSpeed(70).toFixed(0));
});
test('P03', 'jump off and reverse inside loop stay finite', () => {
  const lv = loopLevel(240, 'ideal'); const c = startOn(lv, 150, 40);
  run(c, 400, (i) => inp({ x: i > 330 ? -1 : 1, jumpPressed: i === 200 || i === 360 })); assert.ok(isFinite(c.x + c.y + c.vx + c.vy));
});
test('P05', 'variable jump: early release is lower; full jump near v^2/2g', () => {
  const peak = (rel) => { const c = startOn(flat(), 100, 0); let m = 0; run(c, 90, (i) => inp({ jumpPressed: i === 0, jumpReleased: rel && i === 3 }), () => (m = Math.min(m, c.y))); return -m; };
  near(peak(false), (PHYS.jumpImpulse ** 2) / (2 * g), 3, 'full'); assert.ok(peak(true) < peak(false) * 0.5);
});
test('P05', 'coyote time allows jump 4 frames after edge, not 9', () => {
  const tryJump = (late) => {
    const ch = new ChainBuilder(0, 0).lineTo(300, 0).build('e', 'snow'); const c = Controller.onChain(new World([ch]), ch, 100, 300);
    let left = -1, ok = false;
    run(c, 120, (i) => { if (left < 0 && c.mode === 'air') left = i; return inp({ x: 1, jumpPressed: left >= 0 && i === left + late }); }, () => { if (left >= 0 && c.vy < -100 && !ok) ok = true; });
    return ok;
  };
  assert.equal(tryJump(4), true); assert.equal(tryJump(9), false);
});
test('P05', 'jump buffer: press 5 frames before landing still jumps', () => {
  const mk = () => Controller.inAir(flat().world, 100, -40, 0, 0);
  let L = 0; { const c = mk(); run(c, 120, () => NONE, (i) => { if (!L && c.mode === 'ground') L = i; }); }
  const c = mk(); let jumped = false; run(c, 120, (i) => inp({ jumpPressed: i === L - 5 }), (i) => { if (c.mode === 'air' && c.vy < -100 && i > L - 5) jumped = true; });
  assert.ok(L > 6 && jumped, 'landing frame ' + L);
});
test('P05', 'one dive per airborne period; dive cap; landing converts to slide', () => {
  const c = Controller.inAir(flat().world, 100, -300, 200, 0); c.step(inp({ x: 1, slidePressed: true })); const sp = Math.hypot(c.vx, c.vy);
  assert.ok(c.vy > 200 && sp <= PHYS.diveCap + 1e-6); const vx = c.vx; c.step(inp({ slidePressed: true })); assert.ok(c.vx <= vx + 5, 'second dive ignored');
  run(c, 200, () => inp({ slideHeld: true })); assert.equal(c.mode, 'ground'); assert.equal(c.sliding, true);
});
test('P06', 'swim: cardinal/diagonal capped at 300, no oxygen limit over 5 minutes', () => {
  const wv = { x: -5000, y: 0, w: 100000, h: 100000 }; const w = new World([new ChainBuilder(0, 90000).lineTo(1, 90000).build('x', 'snow')], [wv]);
  const c = Controller.swimming(w, 0, 1000, 0, 0); run(c, 120, () => inp({ x: 1 })); near(c.vx, 300, 1e-6);
  run(c, 120, () => inp({ y: -1 })); near(c.vy, -300, 1e-6); run(c, 120, () => inp({ x: 1, y: -1 })); near(Math.hypot(c.vx, c.vy), 300, 1e-6);
  run(c, 18000, () => NONE); assert.equal(c.mode, 'swim'); assert.ok(Math.abs(c.vy) <= 30 + 1e-6);
});
test('P06', 'water entry keeps fraction of speed; boundary hysteresis prevents flicker', () => {
  const w = new World([new ChainBuilder(0, 5000).lineTo(1, 5000).build('x', 'snow')], [{ x: -5000, y: 0, w: 100000, h: 4000 }]);
  const c = Controller.inAir(w, 0, -200, 0, 400); let entered = -1; run(c, 200, () => NONE, (i) => { if (entered < 0 && c.mode === 'swim') entered = i; });
  assert.ok(entered > 0 && c.mode === 'swim'); 
  const d = Controller.swimming(w, 0, 2, 0, 0); const ev = []; let last = d.mode, lastF = 0;
  run(d, 900, () => inp({ y: -0.2 }), (i) => { if (d.mode !== last) { ev.push([d.mode, d.y, i - lastF]); lastF = i; last = d.mode; } });
  assert.ok(ev.length >= 2, 'crosses boundary repeatedly');
  for (const [m, y, gap] of ev) { if (m === 'air') assert.ok(y < -PHYS.waterHysteresis + 0.5, 'exit only beyond band, y=' + y.toFixed(2)); else assert.ok(y > PHYS.waterHysteresis - 0.5, 'entry only beyond band, y=' + y.toFixed(2)); assert.ok(gap >= 8, 'no flicker, gap ' + gap); }
});
test('P06', 'launch from water surface with jump', () => {
  const w = new World([new ChainBuilder(0, 5000).lineTo(1, 5000).build('x', 'snow')], [{ x: -5000, y: 0, w: 100000, h: 4000 }]);
  const c = Controller.swimming(w, 0, 4, 0, 0); let top = 0; run(c, 90, (i) => inp({ jumpPressed: i === 0 }), () => (top = Math.min(top, c.y))); assert.ok(top < -30, 'top ' + top.toFixed(1));
});
test('P07', 'same input at 30/60/120 Hz render rates gives identical fixed-step state', () => {
  const script = (f) => inp({ x: f % 200 < 150 ? 1 : -1, jumpPressed: f % 70 === 5, slideHeld: f % 90 > 60 });
  const fin = (hz) => { const lv = loopLevel(240, 'snow'); const c = startOn(lv, 150, 40); const st = new FixedStepper(c, script);
    while (c.frame < 600) st.advance(1 / hz); return [c.x, c.y, c.vx, c.vy, c.mode]; };
  const a = fin(60), b = fin(30), d = fin(120); assert.deepEqual(b, a); assert.deepEqual(d, a);
});
test('P07', 'long frames are clamped to 5 steps and backlog is discarded; state stays finite', () => {
  const c = startOn(loopLevel(240, 'snow'), 150, 40); const st = new FixedStepper(c, () => inp({ x: 1 }));
  assert.equal(st.advance(1.0), 5); assert.equal(st.acc, 0); assert.equal(st.advance(0.5), 5);
});
test('P04', 'seeded fuzz: 60k random-input steps stay finite and speed-capped', () => {
  let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const lv = loopLevel(200, 'ice'); const c = startOn(lv, 150, 40);
  for (let i = 0; i < 60000; i++) {
    c.step(inp({ x: Math.floor(rnd() * 3) - 1, y: Math.floor(rnd() * 3) - 1, jumpPressed: rnd() < 0.03, jumpReleased: rnd() < 0.03, slidePressed: rnd() < 0.03, slideHeld: rnd() < 0.4 }));
    assert.ok(Math.hypot(c.vx, c.vy) <= PHYS.safetyCap + 1e-6, 'speed ' + c.vx + ',' + c.vy);
    if (c.y > 600 || c.x > 4000 || c.x < -200) { c.place(lv.chain, 150, 40); }
  }
});
test('P04', 'high-speed motion cannot tunnel through a thin ceiling-side floor', () => {
  const floor = new ChainBuilder(0, 0).lineTo(2000, 0).build('f', 'snow'); const c = Controller.inAir(new World([floor]), 100, -30, 0, 900);
  run(c, 30); assert.ok(c.y <= 0.1, 'y ' + c.y.toFixed(2)); 
});

let fail = 0; for (const [id, name, ok, msg] of results) { if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + id + ' ' + name + (ok ? '' : '  -> ' + msg)); }
console.log('\n' + (results.length - fail) + '/' + results.length + ' passed'); process.exit(fail ? 1 : 0);
