import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameWorld } from '../src/gameWorld.js';
import { Enemy, Hazard, CollapseManager, isValidAttack, resolveContacts } from '../src/entities.js';
import { Run } from '../src/rules.js';
import { inp, NONE } from './fixtures.mjs';
const json = JSON.parse(fs.readFileSync(new URL('../data/frostfall.level.json', import.meta.url), 'utf8'));
const out = []; const t = (n, f) => { try { f(); out.push([1, n]); } catch (e) { out.push([0, n + ' -> ' + e.message.split('\n')[0]]); } };
const fakePl = (o = {}) => ({ x: 0, y: 0, vx: 0, vy: 0, mode: 'ground', sliding: false, dived: false, canCut: false, ...o });
const runFor = (d = 'standard') => new Run(d, { version: 'x', checkpointOrder: ['cp1', 'cp2'] });
const mkW = (d) => new GameWorld(json, d);
const tele = (w, x, y) => { const p = w.player; p.mode = 'air'; p.chain = null; p.x = x; p.y = y; p.vx = 0; p.vy = 0; };

t('G01 gem collected once, score 100, event emitted', () => { const w = mkW(); const g = json.gems[0]; tele(w, g.x, g.y + 12); w.step(NONE); assert.equal(w.run.pebbles, 1); assert.equal(w.run.score, 100); assert.ok(w.events.some((e) => e.type === 'gem')); tele(w, g.x, g.y + 12); w.step(NONE); assert.equal(w.run.pebbles, 1); });
t('G01 checkpoint triggers once and heals (standard: no respawn anchor)', () => { const w = mkW(); const c = json.checkpoints[0]; w.run.hearts = 1; tele(w, c.x, c.y1 - 10); w.step(NONE); assert.equal(w.run.hearts, 3); assert.ok(w.run.checkpoints.has('cp1')); assert.equal(w.run.snapshot, null); });
t('G02 standard: fatal fall costs a life and resets everything to start', () => {
  const w = mkW(); const c = json.checkpoints[0]; tele(w, json.gems[2].x, json.gems[2].y + 12); w.step(NONE); tele(w, c.x, c.y1 - 10); w.step(NONE); tele(w, 500, json.bounds.deathY + 50); w.step(NONE);
  assert.equal(w.run.lives, 4); assert.equal(w.run.pebbles, 0); assert.equal(w.run.checkpoints.size, 0); assert.ok(w.player.x < 300 && w.player.chain.id === 'M1'); assert.equal(w.gemsLeft.size, json.gems.length);
});
t('G04 easy: fall respawns at checkpoint with rollback and no farming', () => {
  const w = mkW('easy'); const c = json.checkpoints[0]; for (let i = 0; i < 5; i++) { const g = json.gems[i]; tele(w, g.x, g.y + 12); w.step(NONE); }
  tele(w, c.x, c.y1 - 10); w.step(NONE); const keep = w.run.pebbles; const g2 = json.gems[150]; tele(w, g2.x, g2.y + 12); w.step(NONE); assert.equal(w.run.pebbles, keep + 1);
  tele(w, 9000, json.bounds.deathY + 50); w.step(NONE); assert.equal(w.run.pebbles, keep); assert.ok(Math.abs(w.player.x - c.x) < 5, 'respawn x ' + w.player.x); assert.ok(w.gemsLeft.has(g2.id)); assert.ok(!w.gemsLeft.has(json.gems[0].id)); assert.equal(w.run.lives, null);
});
t('G01 enemy: side contact hurts once then 2 s protection; knockback leaves ground', () => {
  const w = mkW(); const e = w.enemies.find((q) => q.type === 'frostbot'); w.player.chain = null; Object.assign(w.player, { mode: 'air', x: e.x - 12, y: e.y + 12, vx: 0, vy: 0 }); w.step(NONE);
  assert.equal(w.run.hearts, 2); assert.equal(w.player.mode, 'air'); for (let i = 0; i < 30; i++) { Object.assign(w.player, { x: e.x - 12, y: e.y + 12, vy: 0 }); w.step(NONE); } assert.equal(w.run.hearts, 2);
});
t('G01 enemy: slide and stomp defeat it exactly once for 200 points', () => {
  const w = mkW(); const e = w.enemies[0]; Object.assign(w.player, { mode: 'ground', sliding: true, vx: 300, vy: 0, x: e.x, y: e.y + 12 }); const ev = resolveContacts(w.player, w.enemies, [], w.run); assert.equal(ev[0].type, 'defeat'); assert.equal(w.run.score, 200);
  assert.equal(resolveContacts(w.player, w.enemies, [], w.run).length, 0); const e2 = w.enemies[1]; const p = fakePl({ mode: 'air', vy: 300, x: e2.x, y: e2.y - e2.r + 12 }); assert.ok(isValidAttack(p, e2)); assert.equal(isValidAttack(fakePl({ mode: 'ground', x: e2.x, y: e2.y + 12 }), e2), false);
});
t('G04 easy gives longer enemy tells than standard', () => {
  const w = mkW(); const w2 = mkW('easy'); const d = { id: 'x', type: 'frostbot', chain: 'M4', sMin: 1000, sMax: 1250 }; const warn = (agg) => { const e = new Enemy(d, w.lv, agg); const pl = { x: e.x + 60, y: e.y, mode: 'ground' }; let n = 0; for (let i = 0; i < 400 && e.state !== 'attack'; i++, n++) e.update(1 / 60, pl); return n; };
  assert.ok(warn(0.6) > warn(1) * 1.4, warn(0.6) + ' vs ' + warn(1));
});
t('G01 frostbot cycle: patrol -> warn -> attack -> recover -> patrol; aqua bot only reacts to swimmers', () => {
  const w = mkW(); const e = new Enemy({ id: 'x', type: 'frostbot', chain: 'M4', sMin: 1000, sMax: 1250 }, w.lv, 1); const seen = new Set(); for (let i = 0; i < 600; i++) { e.update(1 / 60, { x: e.x + 80, y: e.y, mode: 'ground' }); seen.add(e.state); } assert.deepEqual([...seen].sort(), ['attack', 'patrol', 'recover', 'warn']);
  const a = new Enemy(json.enemies.find((q) => q.type === 'aquabot'), w.lv, 1); for (let i = 0; i < 200; i++) a.update(1 / 60, { x: a.x, y: a.y, mode: 'ground' }); assert.equal(a.state, 'patrol'); for (let i = 0; i < 100; i++) a.update(1 / 60, { x: a.x + 50, y: a.y, mode: 'swim' }); assert.notEqual(a.state, 'patrol');
});
t('G01 icicle: telegraphs before falling, hurts only while falling, then resets', () => {
  const h = new Hazard(json.hazards.find((q) => q.type === 'icicle'), 1); const pl = { x: h.x, y: h.def.floorY, mode: 'ground' }; assert.equal(h.rect, null); h.update(1 / 60, pl); assert.equal(h.state, 'warn'); assert.equal(h.rect, null);
  for (let i = 0; i < 60; i++) h.update(1 / 60, pl); assert.equal(h.state, 'fall'); assert.ok(h.rect); for (let i = 0; i < 120; i++) h.update(1 / 60, pl); assert.equal(h.state, 'shattered'); assert.equal(h.rect, null); for (let i = 0; i < 200; i++) h.update(1 / 60, { x: 99999, y: 0, mode: 'ground' }); assert.equal(h.state, 'idle');
});
t('G01 spikes hurt on overlap, not when jumping over', () => {
  const h = new Hazard(json.hazards.find((q) => q.type === 'spikes'), 1); const r = runFor(); const r2 = h.rect;
  resolveContacts(fakePl({ x: r2.x + 30, y: r2.y + r2.h }), [], [h], r); assert.equal(r.hearts, 2); const r3 = runFor(); resolveContacts(fakePl({ mode: 'air', x: r2.x + 30, y: r2.y - 60 }), [], [h], r3); assert.equal(r3.hearts, 3);
});
t('L01 collapsing ice: cracks after step-on delay, vanishes, resets when player is away', () => {
  const w = mkW(); const m = new CollapseManager(w.lv); const p0 = m.list[0]; const pl = { mode: 'ground', chain: p0.chain, x: p0.chain.pts[0].x + 50, y: 360 };
  m.update(1 / 60, pl); assert.equal(p0.state, 'cracking'); assert.equal(p0.chain.active, true); for (let i = 0; i < 61; i++) m.update(1 / 60, pl); assert.equal(p0.state, 'gone'); assert.equal(p0.chain.active, false);
  const away = { mode: 'air', chain: null, x: 0, y: -500 }; for (let i = 0; i < 200; i++) m.update(1 / 60, away); assert.equal(p0.chain.active, true);
});
t('L01 player standing on collapsed ice falls (detaches) instead of floating', () => {
  const w = mkW(); const ic = w.lv.byId.IC1; const p = w.player; p.place(ic, 100, 0); ic.active = false; p.step(NONE); assert.equal(p.mode, 'air'); ic.active = true;
});
t('L01 reaching the end of the level starts the chase once (not the results)', () => { const w = mkW(); const c = w.lv.byId.M7; w.player.place(c, c.total - 3300, 100); w.player.x = json.triggers.finish.x + 5; w.step(NONE); assert.equal(w.run.phase, 'chase'); assert.equal(w.events.some((e) => e.type === 'phase' && e.phase === 'chase'), true); w.step(NONE); assert.equal(w.events.some((e) => e.type === 'phase'), false); });
t('G02 five standard deaths end in game over and stop the simulation', () => { const w = mkW(); for (let i = 0; i < 5; i++) { tele(w, 500, json.bounds.deathY + 50); w.step(NONE); } assert.equal(w.run.phase, 'gameover'); const x = w.player.x; w.step(inp({ x: 1 })); assert.equal(w.player.x, x); });
let f = 0; for (const [ok, n] of out) { if (!ok) f++; console.log((ok ? 'PASS ' : 'FAIL ') + n); } console.log((out.length - f) + '/' + out.length + ' game tests passed'); process.exit(f ? 1 : 0);
