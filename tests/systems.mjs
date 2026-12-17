import assert from 'node:assert/strict';
import { Run, RULES } from '../src/rules.js';
import { SaveManager, KEYS, DEFAULT_SETTINGS } from '../src/save.js';
const ids = (p, n) => Array.from({ length: n }, (_, i) => p + i);
const content = { version: 'frostfall-1', checkpointOrder: ['cp1', 'cp2'], pebbleIds: new Set(ids('g', 260)), enemyIds: new Set(ids('e', 10)), healthIds: new Set(ids('h', 4)) };
class Mem { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
const out = []; const t = (id, n, f) => { try { f(); out.push([1, id + ' ' + n]); } catch (e) { out.push([0, id + ' ' + n + ' -> ' + e.message.split('\n')[0]]); } };
const std = () => new Run('standard', content), easy = () => new Run('easy', content);
const grab = (r, n, from = 0) => { for (let i = from; i < from + n; i++) r.collectPebble('g' + i); };

t('G01', 'side hit costs one heart, 2 s invulnerability blocks repeats, then hurts again', () => {
  const r = std(); assert.equal(r.hurt().hit, true); assert.equal(r.hearts, 2); assert.equal(r.hurt().hit, false); r.tick(1.9); assert.equal(r.hurt().hit, false); r.tick(0.11); assert.equal(r.hurt().hit, true); assert.equal(r.hearts, 1);
});
t('G01', 'health pickup capped, not consumed at full, consumed once otherwise', () => {
  const r = std(); assert.equal(r.collectHealth('h0').ok, false); r.hearts = 1; assert.equal(r.collectHealth('h0').ok, true); assert.equal(r.collectHealth('h0').ok, false); assert.equal(r.hearts, 2);
  r.hearts = 3; r.hearts = 3; assert.equal(r.collectHealth('h1').ok, false); assert.equal(r.hearts, 3);
});
t('G01', 'enemy defeat scores once', () => { const r = std(); r.defeatEnemy('e0'); r.defeatEnemy('e0'); assert.equal(r.score, 200); });
t('G01', 'pause freezes timer and invulnerability', () => { const r = std(); r.hurt(); r.paused = true; r.tick(5); assert.equal(r.time, 0); assert.equal(r.invuln, RULES.invulnSeconds); r.paused = false; r.tick(1); assert.equal(r.time, 1); });
t('G02', 'standard: 3 hearts, 5 lives; checkpoints heal once and never respawn', () => {
  const r = std(); assert.equal(r.hearts, 3); assert.equal(r.lives, 5); r.hearts = 1; assert.equal(r.checkpoint('cp1').ok, true); assert.equal(r.hearts, 3); r.hearts = 1; assert.equal(r.checkpoint('cp1').ok, false); assert.equal(r.hearts, 1);
  assert.equal(r.snapshot, null); assert.equal(r.checkpoint('cp2').ok, true);
});
t('G02', 'standard death resets score/gems/time/world/checkpoints and costs one life', () => {
  const r = std(); grab(r, 30); r.defeatEnemy('e1'); r.tick(40); r.checkpoint('cp1'); const ev = r.die();
  assert.equal(ev.type, 'reset'); assert.equal(r.lives, 4); assert.equal(r.score, 0); assert.equal(r.pebbles, 0); assert.equal(r.time, 0); assert.equal(r.collected.size, 0); assert.equal(r.defeated.size, 0); assert.equal(r.checkpoints.size, 0); assert.equal(r.hearts, 3);
  assert.equal(r.collectPebble('g0').ok, true, 'pebbles collectable again');
});
t('G02', 'fifth life loss is game over; hearts reaching zero costs a life; restartAttempt costs a life', () => {
  const r = std(); for (let i = 0; i < 4; i++) { r.hearts = 1; r.invuln = 0; assert.equal(r.hurt().type, 'reset'); } assert.equal(r.lives, 1); assert.equal(r.phase, 'level');
  assert.equal(r.die().type, 'gameover'); assert.equal(r.phase, 'gameover'); assert.equal(r.lives, 0); assert.equal(r.die().type, 'ignored');
  const r2 = std(); r2.restartAttempt(); assert.equal(r2.lives, 4);
});
t('G03', 'extra life at 100 and 200 exactly once; duplicates and no-ops cannot award', () => {
  const r = std(); grab(r, 99); assert.equal(r.lives, 5); r.collectPebble('g99'); assert.equal(r.lives, 6); r.collectPebble('g99'); for (let i = 0; i < 20; i++) r.collectPebble('g5');
  assert.equal(r.lives, 6); grab(r, 100, 100); assert.equal(r.pebbles, 200); assert.equal(r.lives, 7); assert.equal(r.awarded, 2);
  assert.equal(r.collectPebble('unknownish').ok, true, 'unknown ids are the level loader job to reject');
});
t('G03', 'standard death retains earned lives and new attempt can earn again', () => {
  const r = std(); grab(r, 100); assert.equal(r.lives, 6); r.die(); assert.equal(r.lives, 5); grab(r, 100); assert.equal(r.lives, 6);
});
t('G04', 'easy: 5 hearts, unlimited lives, no extra lives, never game over', () => {
  const r = easy(); assert.equal(r.hearts, 5); assert.equal(r.lives, null); grab(r, 100); assert.equal(r.lives, null); for (let i = 0; i < 60; i++) assert.notEqual(r.die().type, 'gameover'); assert.equal(r.phase, 'level');
});
t('G04', 'easy: no checkpoint restarts from start; checkpoint rollback restores score/IDs/time', () => {
  const r = easy(); grab(r, 10); r.tick(12); assert.equal(r.die().anchor, 'start'); assert.equal(r.score, 0);
  grab(r, 40); r.defeatEnemy('e0'); r.tick(30); r.checkpoint('cp1'); const sc = r.score, tm = r.time; grab(r, 20, 40); r.defeatEnemy('e1'); r.tick(9); r.hearts = 1;
  const ev = r.die(); assert.equal(ev.anchor, 'cp1'); assert.equal(r.score, sc); assert.equal(r.time, tm); assert.equal(r.hearts, 5); assert.equal(r.collected.size, 40); assert.equal(r.defeated.has('e1'), false); assert.equal(r.defeated.has('e0'), true);
  assert.equal(r.collectPebble('g5').ok, false, 'no farming'); assert.equal(r.collectPebble('g45').ok, true);
});
t('B02', 'exactly five valid hits defeat; invalid and same-window hits ignored; no rewards afterwards', () => {
  const r = std(); r.enterPhase('chase'); r.enterPhase('boss'); assert.equal(r.hitBoss('w0', false).ok, false);
  for (let i = 0; i < 4; i++) { assert.equal(r.hitBoss('w' + i).ok, true); assert.equal(r.hitBoss('w' + i).ok, false); } assert.equal(r.bossHits, 4); assert.equal(r.phase, 'boss');
  assert.equal(r.hitBoss('w4').defeated, true); assert.equal(r.score, 1000); assert.equal(r.phase, 'results'); assert.equal(r.hitBoss('w5').ok, false); assert.equal(r.hurt().hit, false); assert.equal(r.die().type, 'ignored'); assert.equal(r.score, 1000);
});
t('B02', 'boss hits only count in boss phase; both modes need five', () => { const r = easy(); assert.equal(r.hitBoss('x').ok, false); r.enterPhase('boss'); for (let i = 0; i < 5; i++) r.hitBoss('w' + i); assert.equal(r.completed, true); });
t('B02', 'easy death in boss resets to boss entry with zero hits; standard resets whole level', () => {
  const e = easy(); e.enterPhase('boss'); e.hitBoss('a'); e.hitBoss('b'); e.die(); assert.equal(e.bossHits, 0); assert.equal(e.phase, 'boss');
  const s = std(); s.enterPhase('boss'); s.hitBoss('a'); s.die(); assert.equal(s.phase, 'level'); assert.equal(s.bossHits, 0);
});
t('S01', 'save then continue restores state exactly, no heal, no difficulty change, brief protection only', () => {
  const st = new Mem(), sm = new SaveManager(st, content); const r = std(); sm.attach(r); grab(r, 120); r.defeatEnemy('e2'); r.tick(77); r.checkpoint('cp1'); r.hearts = 1; r.invuln = 0; sm.saveRun(r, { x: 100, y: -5 });
  const l = sm.loadRun(); assert.equal(l.ok, true); const q = l.run;
  assert.equal(q.hearts, 1); assert.equal(q.lives, r.lives); assert.equal(q.score, r.score); assert.equal(q.pebbles, 120); assert.equal(q.time, 77); assert.equal(q.difficulty, 'standard'); assert.ok(q.invuln <= 1.0);
  assert.equal(q.collectPebble('g3').ok, false); assert.equal(q.checkpoint('cp1').ok, false); assert.deepEqual(l.safePos, { x: 100, y: -5 });
});
t('S01', 'easy snapshot survives save/load and still rolls back', () => {
  const sm = new SaveManager(new Mem(), content); const r = easy(); grab(r, 30); r.checkpoint('cp1'); grab(r, 10, 30); sm.saveRun(r, null); const q = sm.loadRun().run; assert.equal(q.pebbles, 40); q.die(); assert.equal(q.pebbles, 30);
});
t('S01', 'life loss persists immediately; crash right after cannot restore a stale pre-death run', () => {
  const st = new Mem(), sm = new SaveManager(st, content); const r = std(); sm.attach(r); grab(r, 50); sm.saveRun(r, null); r.die(); const q = sm.loadRun().run; assert.equal(q.lives, 4); assert.equal(q.pebbles, 0);
});
t('S01', 'save cleared on victory and game over; settings and intro flag retained', () => {
  const st = new Mem(), sm = new SaveManager(st, content); sm.saveSettings({ ...DEFAULT_SETTINGS, master: 0.3 }); sm.markIntroSeen();
  const r = std(); sm.attach(r); sm.saveRun(r, null); r.finish(); assert.equal(sm.loadRun().reason, 'none');
  const g = std(); sm.attach(g); g.lives = 1; sm.saveRun(g, null); g.die(); assert.equal(sm.loadRun().reason, 'none'); assert.equal(sm.loadSettings().master, 0.3); assert.equal(sm.introSeen, true);
});
t('S02', 'corrupt/tampered/incompatible saves are rejected without throwing and are cleared', () => {
  const base = () => { const sm = new SaveManager(new Mem(), content); const r = std(); grab(r, 20); sm.saveRun(r, null); return [sm, JSON.parse(sm.storage.getItem(KEYS.run))]; };
  const cases = { json: (sm) => sm.storage.setItem(KEYS.run, '{not json'), arr: (sm) => sm.storage.setItem(KEYS.run, '[1,2]'), version: (sm, o) => (o.contentVersion = 'old'), schema: (sm, o) => (o.schema = 9),
    score: (sm, o) => (o.score += 100), hearts: (sm, o) => (o.hearts = 99), nan: (sm, o) => (o.time = null), dupe: (sm, o) => { o.collected.push('g0'); o.pebbles++; }, unknown: (sm, o) => (o.collected[0] = 'zzz'),
    lives: (sm, o) => (o.lives = -4), diff: (sm, o) => (o.difficulty = 'hard'), awarded: (sm, o) => (o.awarded = 5), bossHits: (sm, o) => (o.bossHits = 3), pos: (sm, o) => (o.safePos = { x: Infinity, y: 0 }), phase: (sm, o) => (o.phase = 'results') };
  for (const [name, mut] of Object.entries(cases)) { const [sm, o] = base(); mut(sm, o); if (name !== 'json' && name !== 'arr') sm.storage.setItem(KEYS.run, JSON.stringify(o)); const l = sm.loadRun(); assert.equal(l.ok, false, name); assert.equal(sm.storage.getItem(KEYS.run), null, name + ' cleared'); }
});
t('S02', 'blocked storage: no crash, warning shown, game still runs', () => {
  const bad = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('QuotaExceeded'); }, removeItem() { throw new Error('x'); } };
  const sm = new SaveManager(bad, content); assert.ok(sm.warning); const r = std(); sm.attach(r); grab(r, 5); r.die(); assert.equal(sm.loadRun().ok, false); assert.equal(sm.introSeen, false); assert.deepEqual(sm.loadSettings(), DEFAULT_SETTINGS);
});
t('S02', 'settings are validated and clamped; no high score or best time is ever stored', () => {
  const st = new Mem(), sm = new SaveManager(st, content); st.setItem(KEYS.settings, JSON.stringify({ master: 9, quality: 'ultra', mute: 'yes', music: 0.2, evil: 1 }));
  const s = sm.loadSettings(); assert.equal(s.master, DEFAULT_SETTINGS.master); assert.equal(s.quality, 'auto'); assert.equal(s.mute, false); assert.equal(s.music, 0.2); assert.equal('evil' in s, false);
  const r = std(); sm.attach(r); grab(r, 5); r.finish(); assert.deepEqual([...st.m.keys()].sort(), [KEYS.settings]);
});
t('S02', 'randomised corruption fuzz (500 mutations) never throws and never yields an invalid run', () => {
  let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const sm = new SaveManager(new Mem(), content); const r = easy(); grab(r, 150); r.checkpoint('cp1'); grab(r, 20, 150); sm.saveRun(r, { x: 1, y: 2 }); const good = sm.storage.getItem(KEYS.run);
  for (let i = 0; i < 500; i++) { let s = good; const n = 1 + Math.floor(rnd() * 3); for (let k = 0; k < n; k++) { const p = Math.floor(rnd() * s.length); s = s.slice(0, p) + String.fromCharCode(32 + Math.floor(rnd() * 90)) + s.slice(p + 1); }
    sm.storage.setItem(KEYS.run, s); const l = sm.loadRun(); if (l.ok) { assert.equal(l.run.pebbles, l.run.collected.size); assert.equal(l.run.score, l.run.pebbles * 100 + l.run.defeated.size * 200); } }
});
let f = 0; for (const [ok, n] of out) { if (!ok) f++; console.log((ok ? 'PASS ' : 'FAIL ') + n); } console.log((out.length - f) + '/' + out.length + ' systems tests passed'); process.exit(f ? 1 : 0);
