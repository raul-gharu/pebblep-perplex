import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameWorld } from '../src/gameWorld.js';
import { inp, NONE } from './fixtures.mjs';
const json = JSON.parse(fs.readFileSync(new URL('../data/frostfall.level.json', import.meta.url), 'utf8')); const A = json.triggers.arena;
const out = []; const t = (n, f) => { try { f(); out.push([1, n]); } catch (e) { out.push([0, n + ' -> ' + e.message.split('\n')[0]]); } };
const putOnM7 = (w, x) => { const c = w.lv.byId.M7; let s = 0; for (let i = 0; i < c.len.length; i++) { if (x >= c.pts[i].x && x <= c.pts[i + 1].x) { s += ((x - c.pts[i].x) / (c.pts[i + 1].x - c.pts[i].x)) * c.len[i]; break; } s += c.len[i]; } w.player.place(c, s, 0); };
const toBoss = (mode) => { const w = new GameWorld(json, mode); putOnM7(w, json.triggers.finish.x + 5); w.step(NONE); putOnM7(w, A.x + 5); w.step(NONE); return w; };
const waitVuln = (w) => { for (let i = 0; i < 4000 && !w.boss.vulnerable; i++) { w.boss.update(1 / 60, w.player); } assert.ok(w.boss.vulnerable); };
const hitOnce = (w) => { w.lv.byId.AL1.active = false; w.lv.byId.AL2.active = false; waitVuln(w); const b = w.boss; Object.assign(w.player, { mode: 'air', chain: null, x: b.x, y: b.y - b.r + 4, vx: 0, vy: 300 }); w.step(NONE); };

t('B01 chase to boss: crossing the arena trigger enters the arena automatically, walls close behind, no timer gate', () => {
  const w = toBoss('standard'); assert.equal(w.run.phase, 'boss'); assert.ok(w.boss); assert.equal(w.lv.byId.AWL.active, true); assert.equal(w.lv.byId.AWR.active, true); assert.equal(w.chase, null);
});
t('B01 chase snowball hurts once and respects invulnerability', () => {
  const w = new GameWorld(json, 'standard'); putOnM7(w, json.triggers.finish.x + 5); w.step(NONE); assert.equal(w.run.phase, 'chase'); const p = w.player; w.chase.balls.push({ x: p.x, y: p.y - 12, vx: 0, vy: 0, r: 9 }); w.step(NONE); assert.equal(w.run.hearts, 2);
  w.chase.balls.push({ x: p.x, y: p.y - 12, vx: 0, vy: 0, r: 9 }); w.step(NONE); assert.equal(w.run.hearts, 2);
});
t('B02 five stomp hits through the real game loop defeat the boss in both modes; score and results exactly once', () => {
  for (const mode of ['standard', 'easy']) {
    const w = toBoss(mode); let defeated = 0, hits = 0;
    for (let n = 0; n < 5; n++) { hitOnce(w); for (const e of w.events) { if (e.type === 'bossHit') hits++; if (e.type === 'bossDefeated') defeated++; } if (n < 4) { assert.equal(w.run.bossHits, n + 1); assert.equal(w.run.phase, 'boss'); } }
    assert.equal(hits, 5); assert.equal(defeated, 1); assert.equal(w.run.phase, 'results'); assert.equal(w.run.completed, true); const base = 1000 + w.run.pebbles * 100; assert.equal(w.run.score, base);
    let victory = 0; for (let i = 0; i < 400 && !victory; i++) { w.step(NONE); victory += w.events.filter((e) => e.type === 'victory').length; } assert.equal(victory, 1); assert.equal(w.run.score, base);
  }
});
t('B02 a side walk-in or hover contact does not damage the boss', () => {
  const w = toBoss('standard'); waitVuln(w); const b = w.boss; Object.assign(w.player, { mode: 'air', chain: null, x: b.x, y: 560, vx: 0, vy: 0 }); w.step(NONE); assert.equal(w.run.bossHits, 0);
});
t('B02 boss cannot be hurt outside the exposed window even by a perfect stomp', () => {
  const w = toBoss('standard'); const b = w.boss; assert.equal(b.vulnerable, false); Object.assign(w.player, { mode: 'air', chain: null, x: b.x, y: b.y - b.r + 4, vx: 0, vy: 300 }); w.step(NONE); assert.equal(w.run.bossHits, 0);
});
t('G02 standard death in the boss arena resets the whole level and arena walls open', () => {
  const w = toBoss('standard'); hitOnce(w); w.run.hearts = 1; w.run.invuln = 0; w.boss.balls.push({ x: w.player.x, y: w.player.y - 12, vx: 0, vy: 0, r: 9 }); w.step(NONE);
  assert.equal(w.run.lives, 4); assert.equal(w.run.phase, 'level'); assert.equal(w.run.bossHits, 0); assert.equal(w.boss, null); assert.equal(w.lv.byId.AWL.active, false); assert.equal(w.player.chain.id, 'M1');
});
t('G04 easy death in the boss restarts at arena entry with 0 hits and keeps the run score', () => {
  const w = toBoss('easy'); hitOnce(w); assert.equal(w.run.bossHits, 1); w.run.hearts = 1; w.run.invuln = 0; w.boss.balls.push({ x: w.player.x, y: w.player.y - 12, vx: 0, vy: 0, r: 9 }); w.step(NONE);
  assert.equal(w.run.phase, 'boss'); assert.equal(w.run.bossHits, 0); assert.equal(w.boss.hits, 0); assert.ok(w.player.x > A.left && w.player.x < A.left + 300, 'x ' + w.player.x); assert.equal(w.lv.byId.AWL.active, true);
});
t('G04 easy death in the chase restarts at the chase start', () => {
  const w = new GameWorld(json, 'easy'); putOnM7(w, json.triggers.finish.x + 400); w.step(NONE); w.step(NONE); assert.equal(w.run.phase, 'chase'); Object.assign(w.player, { mode: 'air', chain: null, y: json.bounds.deathY + 50, vy: 0 }); w.step(NONE); assert.equal(w.run.phase, 'chase'); assert.ok(Math.abs(w.player.x - json.triggers.finish.x) < 12, 'x ' + w.player.x);
});
t('L01 crusher: warns before it drops, only hurts while down, resets', () => {
  const w = new GameWorld(json, 'standard'); const h = w.hazards.find((q) => q.type === 'crusher'); const pl = { x: h.def.x - 300, y: 560, mode: 'ground' }; const seen = []; let last = ''; for (let i = 0; i < 600; i++) { h.update(1 / 60, pl); if (h.state !== last) { seen.push(h.state); last = h.state; } if (h.state === 'warn') assert.equal(h.rect, null); }
  assert.deepEqual(seen.slice(0, 5), ['idle', 'warn', 'down', 'hold', 'rise']);
});
let f = 0; for (const [ok, n] of out) { if (!ok) f++; console.log((ok ? 'PASS ' : 'FAIL ') + n); } console.log((out.length - f) + '/' + out.length + ' phase tests passed'); process.exit(f ? 1 : 0);
