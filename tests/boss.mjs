import assert from 'node:assert/strict';
import { Boss, Chase } from '../src/boss.js';
import { Run } from '../src/rules.js';
import { isValidAttack } from '../src/entities.js';
const out = []; const t = (n, f) => { try { f(); out.push([1, n]); } catch (e) { out.push([0, n + ' -> ' + e.message.split('\n')[0]]); } };
const arena = { left: 18250, right: 19360, floorY: 560 }; const pl = (o = {}) => ({ x: 18800, y: 560, vx: 0, vy: 0, mode: 'ground', sliding: false, dived: false, ...o });
const mkRun = (d = 'standard') => { const r = new Run(d, { version: 'x', checkpointOrder: [] }); r.enterPhase('chase'); r.enterPhase('boss'); return r; };
const runUntil = (b, p, pred, max = 3000) => { for (let i = 0; i < max; i++) { if (pred(b)) return i; b.update(1 / 60, p); } throw new Error('state never reached: ' + b.state); };
t('B01 chase: snowballs are telegraphed with a ground mark before they land and never exceed the floor', () => {
  const c = new Chase(560, 1); const p = pl({ x: 16000, vx: 360 }); let marks = 0, lands = 0, maxBalls = 0; for (let i = 0; i < 1200; i++) { p.x += 6; c.update(1 / 60, p); if (c.marks.length) marks++; maxBalls = Math.max(maxBalls, c.balls.length); if (c.balls.some((b) => b.y > 560)) throw new Error('below floor'); }
  assert.ok(marks > 100); assert.ok(maxBalls >= 1 && maxBalls <= 2); assert.ok(c.vehicle.x > p.x);
});
t('B01 chase: easy fires less often than standard', () => { const n = (agg) => { const c = new Chase(560, agg); let k = 0; const p = pl({ x: 0 }); for (let i = 0; i < 1800; i++) { const b = c.balls.length; c.update(1 / 60, p); if (c.balls.length > b) k++; } return k; }; assert.ok(n(0.6) < n(1)); });
t('B01 boss: every state offers a vulnerability window within one pattern cycle (all three patterns)', () => {
  const b = new Boss(arena, 1); const p = pl(); const seen = new Set(); for (let i = 0; i < 4000 && seen.size < 3; i++) { const before = b.window; b.update(1 / 60, p); if (b.window > before) seen.add(PATS(b)); }
  function PATS(bb) { return bb.pattern; } assert.equal(seen.size, 3);
});
t('B01 boss attack tells: tell/attack/slam/fire states exist before any damage is possible', () => {
  const b = new Boss(arena, 1); const p = pl(); const order = []; let last = ''; for (let i = 0; i < 1500; i++) { b.update(1 / 60, p); if (b.state !== last) { order.push(b.state); last = b.state; } } assert.ok(order.indexOf('tell') < order.indexOf('attack')); assert.ok(order.indexOf('entrance') === 0);
  const e = new Boss(arena, 1); assert.equal(e.harmful, false); assert.equal(e.vulnerable, false);
});
t('B02 boss ignores hits outside exposed window; one hit per window; exactly five defeat (standard and easy)', () => {
  for (const mode of ['standard', 'easy']) {
    const run = mkRun(mode), b = new Boss(arena, mode === 'easy' ? 0.6 : 1, 0), p = pl(); let invalid = 0;
    for (let i = 0; i < 40000 && !b.done; i++) {
      b.update(1 / 60, p);
      if (!b.vulnerable && b.state !== 'defeat') { if (run.hitBoss('w' + b.window, false).ok) invalid++; }
      if (b.vulnerable) { const r = run.hitBoss('w' + b.window, true); assert.equal(r.ok, true); assert.equal(run.hitBoss('w' + b.window, true).ok, false, 'second hit in same window'); b.registerHit(run.bossHits); }
    }
    assert.equal(invalid, 0); assert.equal(run.bossHits, 5); assert.equal(b.done, true); assert.equal(run.completed, true); assert.equal(run.score, 1000); assert.equal(run.hitBoss('x', true).ok, false);
  }
});
t('B02 defeat disables all threats immediately; hurt state is harmless and not hittable', () => {
  const b = new Boss(arena, 1); const p = pl(); runUntil(b, p, (q) => q.vulnerable); b.balls.push({ x: p.x, y: p.y - 12, vx: 0, vy: 0, r: 9 }); b.waves.push({ x: p.x, dir: 1, speed: 100 }); b.registerHit(5); assert.equal(b.state, 'defeat'); assert.equal(b.balls.length + b.waves.length, 0); assert.equal(b.hurtsPlayer(p), null); assert.equal(b.vulnerable, false);
  const h = new Boss(arena, 1); runUntil(h, p, (q) => q.vulnerable); h.registerHit(1); assert.equal(h.state, 'hurt'); assert.equal(h.vulnerable, false); assert.equal(h.harmful, false);
});
t('B02 valid attack types reach the boss: stomp from above, slide and dive; side walk-in does not', () => {
  const b = new Boss(arena, 1); const p = pl(); runUntil(b, p, (q) => q.vulnerable); const e = { x: b.x, y: b.y, r: b.r };
  assert.ok(isValidAttack(pl({ mode: 'air', vy: 300, x: b.x, y: b.y - b.r + 6 }), e)); assert.ok(isValidAttack(pl({ mode: 'ground', sliding: true, vx: 250, x: b.x, y: b.y + 12 }), e)); assert.ok(isValidAttack(pl({ mode: 'air', dived: true, vx: 250, vy: 100, x: b.x, y: b.y + 12 }), e)); assert.equal(isValidAttack(pl({ x: b.x, y: b.y + 12 }), e), false);
});
t('B01 shockwave only hurts grounded players; jumping clears it; snowballs hurt on contact', () => {
  const b = new Boss(arena, 1); b.waves.push({ x: 18800, dir: 1, speed: 100 }); assert.equal(b.hurtsPlayer(pl()), 'shockwave'); assert.equal(b.hurtsPlayer(pl({ y: 560 - 60, mode: 'air' })), null);
  const c = new Boss(arena, 1); c.balls.push({ x: 18800, y: 548, vx: 0, vy: 0, r: 9 }); assert.equal(c.hurtsPlayer(pl()), 'snowball');
});
t('B01 escalation is modest: tells shorten 10% after 2 hits and 20% after 4; easy is slower than standard', () => {
  const g = (h, a) => new Boss(arena, a, h).tell; assert.equal(g(0, 1), 1); assert.ok(Math.abs(g(2, 1) - 0.9) < 1e-9); assert.ok(Math.abs(g(4, 1) - 0.8) < 1e-9); assert.ok(g(4, 0.6) > g(0, 1));
});
t('B01 boss state is finite and bounded inside the arena over a long run with a moving player', () => {
  const b = new Boss(arena, 1); for (let i = 0; i < 30000; i++) { const p = pl({ x: 18300 + (i * 7) % 1000 }); b.update(1 / 60, p); assert.ok(isFinite(b.x + b.y)); assert.ok(b.x >= arena.left - 1 && b.x <= arena.right + 1, 'x ' + b.x); if (b.vulnerable) b.hitDone = false; }
});
let f = 0; for (const [ok, n] of out) { if (!ok) f++; console.log((ok ? 'PASS ' : 'FAIL ') + n); } console.log((out.length - f) + '/' + out.length + ' boss tests passed'); process.exit(f ? 1 : 0);
