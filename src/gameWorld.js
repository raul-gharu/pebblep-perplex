// Headless game state: player + level + run rules + entities + chase/boss. Rendering and input live elsewhere.
import { loadLevel, spawnPlayer, contentFor } from './level.js';
import { Run, DIFFICULTY } from './rules.js';
import { Enemy, Hazard, CollapseManager, resolveContacts, isValidAttack } from './entities.js';
import { Chase, Boss } from './boss.js';
import { PHYS } from './config.js';

export class GameWorld {
  constructor(levelJson, difficulty = 'standard', run = null, safePos = null) {
    this.lv = loadLevel(levelJson); this.json = levelJson; this.content = contentFor(levelJson); this.run = run || new Run(difficulty, this.content);
    this.events = []; this.arena = levelJson.triggers.arena; this.victoryT = 0; this.newAttempt(this.run.D.checkpointRespawn ? this.run.anchor : 'start', safePos);
  }
  get aggression() { return DIFFICULTY[this.run.difficulty].aggression; }
  spawnAt(x) { const c = this.lv.byId.M7; let s = 0; for (let i = 0; i < c.len.length; i++) { const a = c.pts[i], b = c.pts[i + 1]; if (x >= a.x && x <= b.x) return { chain: 'M7', s: s + (x - a.x) / (b.x - a.x) * c.len[i] }; s += c.len[i]; } return this.json.spawn; }
  newAttempt(anchor = 'start', safePos = null) {
    const J = this.json, run = this.run;
    this.enemies = J.enemies.map((d) => new Enemy(d, this.lv, this.aggression)); this.hazards = J.hazards.map((d) => new Hazard(d, this.aggression));
    this.collapse = new CollapseManager(this.lv); this.collapse.reset(); this.gemsLeft = new Set(J.gems.map((g) => g.id)); this.healthLeft = new Set(J.health.map((h) => h.id));
    for (const id of run.collected) this.gemsLeft.delete(id); for (const id of run.healthTaken) this.healthLeft.delete(id); for (const e of this.enemies) if (run.defeated.has(e.id)) e.defeat();
    for (const id of ['AWL', 'AWR']) this.lv.byId[id].active = false;
    this.chase = null; this.boss = null; this.victoryT = 0; let at = J.spawn;
    const cp = J.checkpoints.find((c) => c.id === anchor); if (cp) at = cp.spawn;
    if (run.phase === 'chase') { this.chase = new Chase(this.arena.floorY, this.aggression); at = this.spawnAt(J.triggers.finish.x); }
    else if (run.phase === 'boss') { this.activateArena(); at = this.spawnAt(this.arena.left + 120); }
    else if (safePos && safePos.chain && this.lv.byId[safePos.chain] && safePos.s >= 0 && safePos.s <= this.lv.byId[safePos.chain].total) at = { chain: safePos.chain, s: safePos.s };
    this.player = spawnPlayer(this.lv, at); this.spawnPoint = at;
  }
  activateArena() { for (const id of ['AWL', 'AWR']) this.lv.byId[id].active = true; this.chase = null; this.boss = new Boss(this.arena, this.aggression, this.run.bossHits); }
  step(input) {
    this.events = []; const run = this.run, pl = this.player, dt = PHYS.dt;
    if (run.phase === 'results' && run.completed && this.boss) { this.boss.update(dt, pl); this.victoryT += dt; if (this.boss.done) { this.events.push({ type: 'victory' }); } return; }
    if (run.phase === 'gameover' || run.phase === 'results') return;
    pl.step(input); run.tick(dt);
    for (const e of this.enemies) e.update(dt, pl); for (const h of this.hazards) h.update(dt, pl); this.collapse.update(dt, pl);
    if (this.chase) this.chase.update(dt, pl); if (this.boss) this.boss.update(dt, pl);
    const cx = pl.x, cy = pl.y - 12;
    for (const g of this.json.gems) if (this.gemsLeft.has(g.id) && Math.abs(g.x - cx) < 20 && Math.abs(g.y - cy) < 24) { const r = run.collectPebble(g.id); if (r.ok) { this.gemsLeft.delete(g.id); this.events.push({ type: 'gem', id: g.id }); if (r.extraLives) this.events.push({ type: 'extraLife' }); } }
    for (const h of this.json.health) if (this.healthLeft.has(h.id) && Math.abs(h.x - cx) < 22 && Math.abs(h.y - cy) < 26) { if (run.collectHealth(h.id).ok) { this.healthLeft.delete(h.id); this.events.push({ type: 'health', id: h.id }); } }
    for (const c of this.json.checkpoints) if (cx > c.x - 24 && cx < c.x + 24 && pl.y > c.y0 && pl.y < c.y1 + 30 && run.checkpoint(c.id).ok) this.events.push({ type: 'checkpoint', id: c.id });
    const evs = resolveContacts(pl, this.enemies, this.hazards, run); this.events.push(...evs);
    const hurtBy = (by) => { const r = run.hurt(); if (r.hit) { const e = { type: 'hurt', by, died: !!r.type, outcome: r.type, anchor: r.anchor }; evs.push(e); this.events.push(e); } };
    if (this.chase) { for (const b of this.chase.balls) if (Math.hypot(cx - b.x, cy - b.y) < 10 + b.r) { b.dead = true; hurtBy('snowball'); } }
    if (this.boss) {
      const by = this.boss.hurtsPlayer(pl); if (by) { hurtBy(by); this.boss.balls = this.boss.balls.filter((b) => Math.hypot(cx - b.x, cy - b.y) >= 10 + b.r); }
      if (this.boss.vulnerable && Math.hypot(cx - this.boss.x, cy - this.boss.y) < 10 + this.boss.r && isValidAttack(pl, this.boss)) {
        const r = run.hitBoss('w' + this.boss.window, true);
        if (r.ok) { this.boss.registerHit(run.bossHits); this.events.push({ type: 'bossHit', hits: run.bossHits }); if (r.defeated) { this.events.push({ type: 'bossDefeated' }); } else if (pl.mode === 'air') { pl.vy = -300; pl.canCut = false; } }
      }
    }
    let outcome = null;
    for (const e of evs) { if (e.type !== 'hurt') continue; if (e.died) outcome = { type: e.outcome, anchor: e.anchor }; else this.knock(); }
    if (!outcome && pl.y > this.json.bounds.deathY && run.playable) outcome = run.die();
    if (outcome) { this.afterDeath(outcome); return; }
    if (run.phase === 'level' && cx >= this.json.triggers.finish.x && pl.mode === 'ground') { run.enterPhase('chase'); this.chase = new Chase(this.arena.floorY, this.aggression); this.events.push({ type: 'phase', phase: 'chase' }); }
    else if (run.phase === 'chase' && cx >= this.arena.x && pl.mode === 'ground') { run.enterPhase('boss'); this.activateArena(); this.events.push({ type: 'phase', phase: 'boss' }); }
    if (run.phase === 'boss' && cx < this.arena.left + 6) { pl.x = this.arena.left + 6; }
  }
  knock() { const pl = this.player; const f = pl.facing || 1; pl.mode = 'air'; pl.chain = null; pl.vx = -f * 150; pl.vy = -240; pl.lock = 0; pl.canCut = false; pl.dived = false; }
  afterDeath(outcome) {
    this.events.push({ type: 'death', kind: outcome.type, anchor: outcome.anchor });
    if (this.run.phase === 'gameover') return;
    this.newAttempt(this.run.D.checkpointRespawn ? this.run.anchor : 'start');
  }
}
