// Developer physics laboratory level. Sections sit side by side on one x axis; use presets (keys 1-9) to jump between them.
import { ChainBuilder, World } from './surfaces.js';

const cosHill = (H, L, x0) => (x) => -H + (H * (1 - Math.cos((Math.PI * (x - x0)) / L))) / 2;

export function buildLab() {
  const chains = [];
  chains.push(new ChainBuilder(0, 0).lineTo(1600, 0).build('flat-snow', 'snow'));
  chains.push(new ChainBuilder(1800, 0).lineTo(2300, 0).build('flat-ice', 'ice'));
  chains.push(new ChainBuilder(2400, 0).lineTo(2900, 0).build('flat-rock', 'rock'));

  // Halfpipe: parabola, walls up to 53 degrees at the lips, ice for easy momentum.
  const hp = new ChainBuilder(3200, -200).lineTo(3250, -200);
  hp.profile((x) => -200 * (1 - ((x - 3550) / 300) ** 2) * 0 + (-200 + 200 * (1 - ((x - 3550) / 300) ** 2)), 3250, 3850, 4).lineTo(3900, -200);
  chains.push(hp.build('halfpipe', 'ice'));

  // Smooth downhill into flat on each material (seam test), then a convex launch ramp.
  const hill = new ChainBuilder(4200, -180).lineTo(4400, -180).profile(cosHill(180, 500, 4400), 4400, 4900).lineTo(5500, 0);
  hill.profile((x) => -60 * Math.sin(((x - 5500) / 200) * Math.PI), 5500, 5700).lineTo(6200, 0);
  chains.push(hill.build('hill-ice', 'ice'));

  // Full loop with a ramp run-in (H = drop height). Failed attempts roll back out of the loop.
  const loop = new ChainBuilder(7000, -240).lineTo(7200, -240).profile(cosHill(240, 600, 7200).bind(null), 7200, 7800);
  loop.lineTo(8100, 0); const loopStartX = loop.last.x; loop.loop(64, 48, 96); loop.lineTo(loop.last.x + 1200, 0);
  chains.push(loop.build('loop', 'snow'));
  // Low run-in for deliberate failed-loop tests.
  const lowLoop = new ChainBuilder(11000, -60).lineTo(11200, -60).profile(cosHill(60, 600, 11200), 11200, 11800).lineTo(12100, 0);
  lowLoop.loop(64, 48, 96); lowLoop.lineTo(lowLoop.last.x + 900, 0);
  chains.push(lowLoop.build('loop-low', 'snow'));

  // Pool: lips on both sides, walkable floor not required (swimmers bump on it).
  chains.push(new ChainBuilder(14000, 0).lineTo(14400, 0).build('pool-lip-l', 'snow'));
  chains.push(new ChainBuilder(14400, 500).lineTo(15400, 500).build('pool-floor', 'rock'));
  chains.push(new ChainBuilder(15400, 0).lineTo(15800, 0).build('pool-lip-r', 'snow'));
  const waters = [{ x: 14400, y: 0, w: 1000, h: 500 }];

  const byId = Object.fromEntries(chains.map((c) => [c.id, c]));
  const presets = [
    { key: '1', name: 'Flat snow run/brake', kind: 'ground', chain: 'flat-snow', s: 50, v: 0 },
    { key: '2', name: 'Ice friction (v=300)', kind: 'ground', chain: 'flat-ice', s: 20, v: 300 },
    { key: '3', name: 'Rock drag (v=300)', kind: 'ground', chain: 'flat-rock', s: 20, v: 300 },
    { key: '4', name: 'Halfpipe', kind: 'ground', chain: 'halfpipe', s: 10, v: 0 },
    { key: '5', name: 'Ice hill + launch ramp', kind: 'ground', chain: 'hill-ice', s: 100, v: 40 },
    { key: '6', name: 'Loop (high run-in, passes)', kind: 'ground', chain: 'loop', s: 100, v: 40 },
    { key: '7', name: 'Loop (low run-in, fails)', kind: 'ground', chain: 'loop-low', s: 100, v: 40 },
    { key: '8', name: 'Pool (swim)', kind: 'swim', x: 14900, y: 100 },
    { key: '9', name: 'Air drop onto flat', kind: 'air', x: 800, y: -400, vx: 100, vy: 0 },
  ];
  return { world: new World(chains, waters), chains, byId, waters, presets, loopStartX };
}
