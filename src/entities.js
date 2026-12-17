// Enemies, hazards and collapsing ice. Pure logic (no rendering). Aggression < 1 (Easy) lengthens tells/recovery and slows attacks.
const dist = Math.hypot;
export const ENEMY_R = { frostbot: 13, snowhopper: 12, aquabot: 12 };

export class Enemy {
  constructor(def, lv, aggression = 1) {
    this.def = def; this.id = def.id; this.type = def.type; this.agg = aggression; this.state = 'patrol'; this.t = 0; this.dir = 1; this.r = ENEMY_R[def.type]; this.lift = 0;
    if (def.chain) { this.chain = lv.byId[def.chain]; this.s = (def.sMin + def.sMax) / 2; } else { this.box = def.box; this.px = def.box.x + def.box.w / 2; this.py = def.box.y + def.box.h / 2; this.phase = 0; this.dash = null; }
    this.place();
  }
  place() {
    if (this.chain) { const p = this.chain.pointAt(this.s); this.x = p.x; this.y = p.y - this.r - this.lift; } else { this.x = this.px; this.y = this.py; }
  }
  get active() { return this.state !== 'defeated'; }
  defeat() { this.state = 'defeated'; }
  update(dt, pl) {
    if (!this.active) return; this.t += dt; const a = this.agg;
    if (this.type === 'frostbot') this.updFrostbot(dt, pl, a); else if (this.type === 'snowhopper') this.updHopper(dt, a); else this.updAqua(dt, pl, a);
    this.place();
  }
  updFrostbot(dt, pl, a) {
    const d = this.def, sp = this.state === 'attack' ? 170 * a : 55;
    if (this.state === 'patrol') {
      this.s += this.dir * sp * dt; if (this.s > d.sMax) { this.s = d.sMax; this.dir = -1; } if (this.s < d.sMin) { this.s = d.sMin; this.dir = 1; }
      if (Math.abs(pl.x - this.x) < 170 && Math.abs(pl.y - this.y) < 60) { this.state = 'warn'; this.t = 0; this.dir = Math.sign(pl.x - this.x) || 1; }
    } else if (this.state === 'warn') { if (this.t >= 0.6 / a) { this.state = 'attack'; this.t = 0; } }
    else if (this.state === 'attack') { this.s = Math.max(d.sMin, Math.min(d.sMax, this.s + this.dir * sp * dt)); if (this.t >= 0.7 || this.s <= d.sMin || this.s >= d.sMax) { this.state = 'recover'; this.t = 0; } }
    else if (this.state === 'recover' && this.t >= 1.0 / a) { this.state = 'patrol'; this.t = 0; }
  }
  updHopper(dt, a) {
    const d = this.def;
    if (this.state === 'patrol') { this.lift = 0; if (this.t >= 1.2 / a) { this.state = 'warn'; this.t = 0; } }
    else if (this.state === 'warn') { if (this.t >= 0.5 / a) { this.state = 'attack'; this.t = 0; if (this.s + this.dir * 140 > d.sMax || this.s + this.dir * 140 < d.sMin) this.dir *= -1; } }
    else if (this.state === 'attack') { const u = Math.min(1, this.t / 0.6); this.s += this.dir * (140 / 0.6) * dt; this.s = Math.max(d.sMin, Math.min(d.sMax, this.s)); this.lift = 4 * 60 * u * (1 - u); if (u >= 1) { this.state = 'recover'; this.t = 0; this.lift = 0; } }
    else if (this.state === 'recover' && this.t >= 0.4 / a) { this.state = 'patrol'; this.t = 0; }
  }
  updAqua(dt, pl, a) {
    const b = this.box;
    if (this.state === 'patrol') { this.phase += dt; this.px = b.x + b.w / 2 + (Math.sin(this.phase * 0.6) * b.w) / 2; this.py = b.y + b.h / 2 + Math.sin(this.phase * 1.3) * b.h * 0.3;
      if (pl.mode === 'swim' && dist(pl.x - this.px, pl.y - this.py) < 170) { this.state = 'warn'; this.t = 0; } }
    else if (this.state === 'warn') { if (this.t >= 0.7 / a) { this.state = 'attack'; this.t = 0; const dx = pl.x - this.px, dy = pl.y - this.py, m = dist(dx, dy) || 1; this.dash = { x: dx / m, y: dy / m }; } }
    else if (this.state === 'attack') { this.px += this.dash.x * 190 * a * dt; this.py += this.dash.y * 190 * a * dt; this.px = Math.max(b.x, Math.min(b.x + b.w, this.px)); this.py = Math.max(b.y, Math.min(b.y + b.h, this.py)); if (this.t >= 0.6) { this.state = 'recover'; this.t = 0; } }
    else if (this.state === 'recover' && this.t >= 1.0 / a) { this.state = 'patrol'; this.t = 0; }
  }
}

export class Hazard {
  constructor(def, aggression = 1) { this.def = def; this.id = def.id; this.type = def.type; this.agg = aggression; this.state = 'idle'; this.t = 0; this.x = def.x; this.y = def.y; }
  get rect() {
    const d = this.def; if (this.type === 'spikes') return { x: d.x, y: d.y, w: d.w, h: d.h };
    if (this.type === 'crusher') return this.state === 'down' || this.state === 'hold' ? { x: d.x - d.w / 2, y: d.floorY - d.h, w: d.w, h: d.h } : null;
    return this.state === 'fall' ? { x: this.x - 6, y: this.y, w: 12, h: 26 } : null;
  }
  updateCrusher(dt, pl) {
    const d = this.def; this.t += dt; if (this.time === undefined) this.time = -(d.offset || 0);
    if (this.state === 'idle') { if (this.t >= 1.4 && Math.abs(pl.x - d.x) < d.trigger && pl.x < d.x + 200) { this.state = 'warn'; this.t = 0; } }
    else if (this.state === 'warn') { this.shake = Math.sin(this.t * 50) * 2; if (this.t >= 0.9 / this.agg) { this.state = 'down'; this.t = 0; this.shake = 0; } }
    else if (this.state === 'down') { if (this.t >= 0.2) { this.state = 'hold'; this.t = 0; } }
    else if (this.state === 'hold') { if (this.t >= 0.5) { this.state = 'rise'; this.t = 0; } }
    else if (this.state === 'rise' && this.t >= 0.6) { this.state = 'idle'; this.t = -(d.offset || 0); }
  }
  update(dt, pl) {
    if (this.type === 'crusher') return this.updateCrusher(dt, pl);
    if (this.type !== 'icicle') return; const d = this.def; this.t += dt;
    if (this.state === 'idle' && Math.abs(pl.x - d.x) < d.trigger && pl.y > d.y) { this.state = 'warn'; this.t = 0; }
    else if (this.state === 'warn') { this.shake = Math.sin(this.t * 60) * 2; if (this.t >= d.telegraph / this.agg) { this.state = 'fall'; this.t = 0; this.shake = 0; } }
    else if (this.state === 'fall') { this.y += 520 * dt; if (this.y + 26 >= d.floorY) { this.y = d.floorY - 26; this.state = 'shattered'; this.t = 0; } }
    else if (this.state === 'shattered' && this.t >= 3) { this.state = 'idle'; this.y = d.y; this.t = 0; }
  }
}

export class CollapseManager {
  constructor(lv) { this.list = lv.json.chains.filter((c) => c.collapse).map((c) => ({ chain: lv.byId[c.id], delay: c.collapse.delay, reset: c.collapse.reset, state: 'solid', t: 0 })); }
  reset() { for (const p of this.list) { p.state = 'solid'; p.t = 0; p.chain.active = true; } }
  update(dt, pl) {
    for (const p of this.list) {
      const on = pl.mode === 'ground' && pl.chain === p.chain; p.t += dt;
      if (p.state === 'solid' && on) { p.state = 'cracking'; p.t = 0; }
      else if (p.state === 'cracking' && p.t >= p.delay) { p.state = 'gone'; p.t = 0; p.chain.active = false; }
      else if (p.state === 'gone' && p.t >= p.reset) { const px = pl.x, xs = p.chain.pts.map((q) => q.x); if (!(px >= xs[0] - 20 && px <= xs[xs.length - 1] + 20 && Math.abs(pl.y - p.chain.pts[0].y) < 40)) { p.state = 'solid'; p.t = 0; p.chain.active = true; } }
    }
  }
}

// Valid attack = sliding, air-diving, or landing on top, at sensible speed. Otherwise the enemy hurts.
export function isValidAttack(pl, e) {
  const sp = Math.hypot(pl.vx, pl.vy), cy = pl.y - 12;
  if (pl.mode === 'ground' && pl.sliding && sp >= 150) return true;
  if (pl.mode === 'air' && pl.dived && sp >= 200) return true;
  return pl.mode === 'air' && pl.vy > 60 && cy < e.y - e.r * 0.2;
}
export function resolveContacts(pl, enemies, hazards, run) {
  const ev = [], cx = pl.x, cy = pl.y - 12, pr = 10;
  for (const e of enemies) {
    if (!e.active || Math.hypot(cx - e.x, cy - e.y) > pr + e.r) continue;
    if (isValidAttack(pl, e)) { if (run.defeatEnemy(e.id).ok) { e.defeat(); ev.push({ type: 'defeat', id: e.id }); if (pl.mode === 'air' && !pl.dived) { pl.vy = -280; pl.canCut = false; } } }
    else { const r = run.hurt(); if (r.hit) ev.push({ type: 'hurt', by: e.id, died: !!r.type, outcome: r.type, anchor: r.anchor }); }
  }
  for (const h of hazards) { const r = h.rect; if (!r) continue;
    if (cx + pr > r.x && cx - pr < r.x + r.w && cy + pr > r.y && cy - pr < r.y + r.h) { const q = run.hurt(); if (q.hit) ev.push({ type: 'hurt', by: h.id, died: !!q.type, outcome: q.type, anchor: q.anchor }); } }
  return ev;
}
