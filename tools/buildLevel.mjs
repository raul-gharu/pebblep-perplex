// Generates data/frostfall.level.json. Run: node tools/buildLevel.mjs
import fs from 'node:fs';
import { ChainBuilder } from '../src/surfaces.js';
const R = (v) => Math.round(v * 100) / 100;
const chains = [], water = [], gems = [], health = [], enemies = [], hazards = [], checkpoints = [];
const byId = {};
const add = (id, route, mat, b, extra = {}) => { const c = { id, route, material: mat, pts: b.pts.map((p) => [R(p.x), R(p.y)]), ...extra }; chains.push(c); byId[id] = c; return c; };
const cosY = (y0, dy, x0, x1) => (x) => y0 + (dy * (1 - Math.cos((Math.PI * (x - x0)) / (x1 - x0)))) / 2;
const yAt = (c, x) => { for (let i = 0; i < c.pts.length - 1; i++) { const [ax, ay] = c.pts[i], [bx, by] = c.pts[i + 1]; if (x >= ax && x <= bx && bx > ax) return ay + ((by - ay) * (x - ax)) / (bx - ax); } return null; };
const sAt = (c, x) => { let s = 0; for (let i = 0; i < c.pts.length - 1; i++) { const [ax, ay] = c.pts[i], [bx, by] = c.pts[i + 1]; const l = Math.hypot(bx - ax, by - ay); if (x >= ax && x <= bx && bx > ax) return s + (l * (x - ax)) / (bx - ax); s += l; } return null; };
const flat = (id, route, mat, x0, x1, y, extra) => add(id, route, mat, new ChainBuilder(x0, y).lineTo(x1, y, 120), extra);
function pool(id, x0, x1, top, depth, openRight = false) {
  water.push({ id, x: x0, y: top, w: x1 - x0, h: depth, exit: 'surface' });
  add(id + '-floor', 'lower', 'rock', new ChainBuilder(x0, top + depth).lineTo(x1, top + depth, 120));
  add(id + '-wl', 'lower', 'rock', new ChainBuilder(x0, top).lineTo(x0, top + depth, 40));
  add(id + '-wr', 'lower', 'rock', new ChainBuilder(x1, top + depth).lineTo(x1, top, 40));
}
function stairs(prefix, x0, yTop, n, w = 200, gap = 100, step = 50, startY) {
  let x = x0, y = startY - step; const ids = [];
  for (let i = 0; i < n; i++) { ids.push(flat(prefix + (i + 1), 'upper', 'snow', x, x + w, y).id); x += w + gap; y -= step; }
  return { ids, endX: x - gap, endY: y + step };
}

// ---------- Section 1: snowy arrival ----------
flat('M1a', 'main', 'snow', 0, 1400, 0);
{ const b = new ChainBuilder(0, 0).lineTo(1400, 0, 120).profile(cosY(0, 120, 1400, 2000), 1400, 2000, 6).lineTo(2700, 120, 120); chains.pop(); delete byId.M1a; add('M1', 'main', 'snow', b); }
pool('P1', 2700, 2860, 120, 200);
add('M2', 'main', 'ice', (() => { const b = new ChainBuilder(2860, 120).lineTo(3300, 120, 120); b.profile((x) => 120 + 200 * (1 - ((x - 3700) / 400) ** 2), 3300, 4100, 8); b.lineTo(4300, 120, 100); return b; })());
// pit before the descent (low speed): lower route drops into the bypass
{ const top = 120; water.push({ id: 'P2a', x: 4300, y: top, w: 160, h: 440, exit: 'side' });
  add('P2a-wl', 'lower', 'rock', new ChainBuilder(4300, top).lineTo(4300, 560, 60));
  add('P2a-floor', 'lower', 'rock', new ChainBuilder(4300, 560).lineTo(4460, 560, 80));
  add('P2a-wr', 'lower', 'rock', new ChainBuilder(4460, 480).lineTo(4460, top, 60)); }
{ const b = new ChainBuilder(4460, 120).lineTo(4500, 120, 40).profile(cosY(120, 240, 4500, 5100), 4500, 5100, 6).lineTo(5760, 360, 120); b.loop(64, 48, 96); b.lineTo(6200, 360, 120); add('M3', 'main', 'ice', b); }
flat('L2', 'lower', 'snow', 4460, 6200, 560);
water.push({ id: 'P2b', x: 6200, y: 360, w: 260, h: 260, exit: 'surface' });
add('P2b-floor', 'lower', 'rock', new ChainBuilder(6200, 620).lineTo(6460, 620, 100));
add('P2b-wl', 'lower', 'rock', new ChainBuilder(6200, 360).lineTo(6200, 620, 40));
add('P2b-wr', 'lower', 'rock', new ChainBuilder(6460, 620).lineTo(6460, 360, 40));
// ---------- Section 3: crystal caverns ----------
{ const b = new ChainBuilder(6460, 360).lineTo(6900, 360, 120).profile((x) => 360 - 50 * Math.sin(Math.PI * (x - 6900) / 500), 6900, 7400, 6).lineTo(8200, 360, 120); add('M4', 'main', 'snow', b); }
pool('P3', 8200, 9540, 360, 340);
const plat = [[8340, 8600], [8740, 9000], [9140, 9400]];
plat.forEach(([a, b2], i) => flat('IC' + (i + 1), 'main', 'ice', a, b2, 360, { collapse: { delay: 1.0, reset: 3.0 } }));
// ---------- Section 4: glacial ridge ----------
{ const b = new ChainBuilder(9540, 360).lineTo(10000, 360, 120).profile(cosY(360, 200, 10000, 10600), 10000, 10600, 6).lineTo(11000, 560, 120); add('M5', 'main', 'ice', b); }
pool('P4', 11000, 11180, 560, 200);
{ const b = new ChainBuilder(11180, 560).lineTo(11700, 560, 120).profile((x) => 560 - 60 * Math.sin(Math.PI * (x - 11700) / 600) ** 2, 11700, 12300, 6).lineTo(12900, 560, 120); add('M6', 'main', 'snow', b); }
pool('P5', 12900, 13060, 560, 200);
// ---------- Section 5: harbour approach ----------
flat('M7', 'main', 'snow', 13060, 19360, 560);
// ---------- Chase + boss arena (x 15900 chase start, 18300 arena trigger, walls activate on entry) ----------
add('AWL', 'arena', 'rock', new ChainBuilder(18250, 300).lineTo(18250, 560, 40), { inactive: true });
add('AWR', 'arena', 'rock', new ChainBuilder(19360, 560).lineTo(19360, 300, 40), { inactive: true });
flat('AL1', 'arena', 'snow', 18480, 18730, 510); flat('AL2', 'arena', 'snow', 18900, 19150, 510);

// ---------- Upper routes ----------
const s1 = stairs('U1s', 1150, 0, 4, 200, 100, 50, 0);
flat('U1', 'upper', 'snow', 2350, 2950, -200);
flat('U1x', 'upper', 'snow', 2550, 2750, -260, { pocket: true });
const s3 = stairs('U3s', 7500, 0, 4, 200, 100, 50, 360);
flat('U3a', 'upper', 'ice', 8700, 9100, 160); flat('U3b', 'upper', 'ice', 9250, 9650, 160);
flat('U3x', 'upper', 'snow', 8800, 9000, 110, { pocket: true });
const s4 = stairs('U4s', 9700, 0, 4, 200, 100, 50, 360);
flat('U4a', 'upper', 'ice', 10900, 11300, 160); flat('U4b', 'upper', 'ice', 11450, 11850, 160); flat('U4c', 'upper', 'ice', 12000, 12400, 160);
flat('P3x', 'lower', 'rock', 8800, 9000, 640, { pocket: true }); // underwater ruin pocket

// ---------- Collectibles ----------
let gi = 0; const gem = (x, y, route) => gems.push({ id: 'g' + String(gi++).padStart(3, '0'), x: R(x), y: R(y), route });
const trail = (cid, xa, xb, step, route, lift = 30) => { const c = byId[cid]; for (let x = xa; x <= xb; x += step) { const y = yAt(c, x); if (y !== null) gem(x, y - lift, route); } };
trail('M1', 200, 2600, 120, 'main'); trail('M2', 2900, 4250, 100, 'main', 36); trail('M3', 4520, 5680, 110, 'main'); trail('M3', 5940, 6150, 110, 'main'); for (let k = 0; k < 12; k++) { const th = (k * Math.PI) / 6 + 0.2, rr = 36; gem(5760 + rr * Math.sin(th) + (48 * th) / (2 * Math.PI), 360 - 64 + rr * Math.cos(th), 'main'); } 
trail('M4', 6500, 8150, 110, 'main'); for (const [a, b2] of plat) { gem(a + 60, 330, 'main'); gem(b2 - 60, 330, 'main'); }
trail('M5', 9600, 10950, 110, 'main'); trail('M6', 11250, 12850, 120, 'main'); trail('M7', 13100, 16000, 140, 'main');
trail('L2', 4500, 6150, 100, 'lower'); [2780, 4380].forEach((x) => gem(x, 200, 'lower'));
for (let x = 8300; x < 9500; x += 110) gem(x, 520 + 40 * Math.sin(x / 150), 'lower');
for (const id of ['U1', 'U3a', 'U3b', 'U4a', 'U4b', 'U4c']) { const c = byId[id]; trail(id, c.pts[0][0] + 40, c.pts[c.pts.length - 1][0] - 40, 90, 'upper'); }
for (const id of [...s1.ids, ...s3.ids, ...s4.ids]) { const c = byId[id]; gem(c.pts[0][0] + 100, c.pts[0][1] - 30, 'upper'); }
for (let x = 2580; x <= 2720; x += 35) gem(x, -300, 'secret'); for (let x = 8830; x <= 8980; x += 35) gem(x, 80, 'secret'); for (let x = 8820; x <= 8980; x += 40) gem(x, 610, 'secret');
health.push({ id: 'h0', x: 2650, y: -300, route: 'secret' }, { id: 'h1', x: 8900, y: 80, route: 'secret' }, { id: 'h2', x: 8900, y: 610, route: 'secret' }, { id: 'h3', x: 11600, y: 530, route: 'main' });

// ---------- Checkpoints (on chains shared by all routes) ----------
const cp = (id, cid, x) => { const c = byId[cid]; checkpoints.push({ id, x, y0: R(yAt(c, x) - 120), y1: R(yAt(c, x) + 10), spawn: { chain: cid, s: R(sAt(c, x)) } }); };
cp('cp1', 'M4', 6700); cp('cp2', 'M7', 13400);

// ---------- Enemies and hazards ----------
enemies.push({ id: 'e0', type: 'frostbot', chain: 'M4', sMin: 1000 + 0, sMax: 1250 }, { id: 'e1', type: 'frostbot', chain: 'M5', sMin: 300, sMax: 520 },
  { id: 'e2', type: 'snowhopper', chain: 'M6', sMin: 300, sMax: 700 }, { id: 'e3', type: 'snowhopper', chain: 'M7', sMin: 600, sMax: 1000 },
  { id: 'e4', type: 'aquabot', box: { x: 8500, y: 480, w: 800, h: 160 } }, { id: 'e5', type: 'aquabot', box: { x: 4500, y: 200, w: 0, h: 0, pool: 'P2b' } , skip: true });
enemies.splice(enemies.findIndex((e) => e.skip), 1);
hazards.push({ id: 'hz0', type: 'spikes', x: 2850, y: -200, w: 60, h: 18 }, { id: 'hz1', type: 'icicle', x: 7650, y: 60, floorY: 345, telegraph: 0.8, trigger: 220 }, { id: 'hz2', type: 'spikes', x: 12500, y: 560, w: 60, h: 18 },
  { id: 'hz3', type: 'icicle', x: 14200, y: 260, floorY: 545, telegraph: 0.8, trigger: 220 });
[[16300, 0], [16750, 0.9], [17200, 1.7], [17650, 0.4]].forEach(([x, off], i) => hazards.push({ id: 'cr' + i, type: 'crusher', x, y: 450, floorY: 560, w: 60, h: 110, offset: off, trigger: 800 }));
health.push({ id: 'h4', x: 18100, y: 530, route: 'main' });
hazards.forEach((h) => { if (h.type === 'spikes') h.y -= h.h; });

// ---------- Routes (ordered chain lists + bot hints) ----------
const level = {
  schema: 1, id: 'frostfall-coast', title: 'Frostfall Coast', contentVersion: 'frostfall-1', music: 'frostfall',
  bounds: { minX: -200, maxX: 19600, minY: -700, maxY: 1000, deathY: 1000 },
  spawn: { chain: 'M1', s: 100 }, chains, water, gems, health, checkpoints, enemies, hazards,
  routes: [
    { id: 'main', label: 'Frostfall Express', chains: ['M1', 'M2', 'M3', 'M4', 'IC1', 'IC2', 'IC3', 'M5', 'M6', 'M7'], hints: { autoJump: true } },
    { id: 'upper', label: 'Glacier Heights', chains: ['M1', ...s1.ids, 'U1', 'M2', 'M3', 'M4', ...s3.ids, 'U3a', 'U3b', 'M5', ...s4.ids, 'U4a', 'U4b', 'U4c', 'M6', 'M7'], hints: { autoJump: true, jumpAtX: [1000, 7380, 9580] } },
    { id: 'lower', label: 'Sapphire Depths', chains: ['M1', 'M2', 'L2', 'M4', 'M5', 'M6', 'M7'], hints: { autoJump: false, dive: true } },
  ],
  merges: [{ id: 'merge-a', chain: 'M2' }, { id: 'merge-b', chain: 'M3' }, { id: 'merge-c', chain: 'M4' }, { id: 'merge-d', chain: 'M5' }, { id: 'merge-e', chain: 'M7' }],
  triggers: { finish: { x: 15900 }, bossEntry: { x: 15900 }, arena: { x: 18300, left: 18250, right: 19360, floorY: 560 } },
  timeOfDay: [{ x: 0, t: 0 }, { x: 11000, t: 0.35 }, { x: 15900, t: 1 }],
  parallax: [0, 0.1, 0.25, 0.45, 0.65, 1],
};
fs.mkdirSync('data', { recursive: true }); fs.writeFileSync('data/frostfall.level.json', JSON.stringify(level));
console.log('chains', chains.length, 'gems', gems.length, 'water', water.length, 'bytes', fs.statSync('data/frostfall.level.json').size);
