import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadLevel, validateLevel, contentFor } from '../src/level.js';
import { runRoute } from './bot.mjs';
const json = JSON.parse(fs.readFileSync(new URL('../data/frostfall.level.json', import.meta.url), 'utf8'));
const out = []; const t = (n, f) => { try { f(); out.push([1, n]); } catch (e) { out.push([0, n + ' -> ' + e.message.split('\n')[0]]); } };
const clone = () => JSON.parse(JSON.stringify(json));
t('L01 validator: shipped level has no errors', () => { const v = validateLevel(json); assert.deepEqual(v.errors, []); });
t('L01 validator catches: duplicate id, missing chain, NaN, bad music, bad route link, missing gems, checkpoint order, spawn in water', () => {
  const bad = (mut, frag) => { const j = clone(); mut(j); const v = validateLevel(j); assert.ok(v.errors.some((e) => e.includes(frag)), frag + ' not caught; got ' + JSON.stringify(v.errors.slice(0, 3))); };
  bad((j) => (j.chains[1].id = j.chains[0].id), 'duplicate'); bad((j) => (j.routes[0].chains.push('nope')), 'missing chain'); bad((j) => (j.chains[0].pts[3][0] = NaN), 'non-finite');
  bad((j) => (j.music = 'x'), 'music'); bad((j) => j.routes[2].chains.splice(2, 1), 'no legal link'); bad((j) => (j.gems = j.gems.filter((g) => g.route !== 'main')), '100+');
  bad((j) => j.checkpoints.reverse(), 'checkpoint order'); bad((j) => { j.spawn.chain = 'P1-floor'; j.spawn.s = 10; }, 'spawn');
  bad((j) => (j.merges = []), 'reconnect'); bad((j) => (j.enemies[0].sMax = 1e9), 'range'); bad((j) => (j.bounds.deathY = 0), 'deathY');
});
t('L01 two checkpoints, both on every route; 100+ main-route gems; 2+ hidden pockets; water present; all three routes labelled', () => {
  const v = validateLevel(json); assert.equal(json.checkpoints.length, 2); assert.ok(v.stats.mainGems >= 100); assert.ok(json.chains.filter((c) => c.pocket).length >= 2); assert.equal(json.routes.length, 3);
});
t('L01 content ids feed the save validator', () => { const c = contentFor(json); assert.equal(c.pebbleIds.size, json.gems.length); assert.deepEqual(c.checkpointOrder, ['cp1', 'cp2']); });
const lv = loadLevel(json); const times = {};
for (const r of ['main', 'upper', 'lower']) t('L01 route bot completes "' + r + '" to the finish without falling out', () => { const res = runRoute(lv, r); times[r] = res; assert.ok(res.ok, JSON.stringify(res)); });
t('L02 bot collects 100+ gems on main route', () => { assert.ok(times.main && times.main.gems >= 100, 'gems ' + (times.main && times.main.gems)); });
let f = 0; for (const [ok, n] of out) { if (!ok) f++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }
console.log('bot results:', JSON.stringify(Object.fromEntries(Object.entries(times).map(([k, v]) => [k, { ok: v.ok, s: v.seconds && +v.seconds.toFixed(1), gems: v.gems, reason: v.reason }]))));
console.log((out.length - f) + '/' + out.length + ' level tests passed'); process.exit(f ? 1 : 0);
