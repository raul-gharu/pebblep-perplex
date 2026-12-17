// Chase director (snowballs from Blubber's hovercraft) and the five-hit Captain Blubber boss FSM. Pure logic.
const GRAV = 700;
const hit = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) <= r;

export class Chase {
  constructor(floorY, agg = 1) { this.floorY = floorY; this.agg = agg; this.balls = []; this.marks = []; this.cool = 2.0 / agg; this.vehicle = { x: 0, y: 0 }; this.t = 0; }
  update(dt, pl) {
    this.t += dt; this.vehicle.x = pl.x + 340; this.vehicle.y = this.floorY - 230 + Math.sin(this.t * 2) * 10; this.cool -= dt;
    if (this.cool <= 0) {
      const T = 1.1, tx = pl.x + 240 + Math.max(0, pl.vx) * 0.3, x0 = this.vehicle.x, y0 = this.vehicle.y, fy = this.floorY - 9;
      this.balls.push({ x: x0, y: y0, vx: (tx - x0) / T, vy: (fy - y0 - 0.5 * GRAV * T * T) / T, r: 9 }); this.marks.push({ x: tx, t: 0, life: T }); this.cool = 2.3 / this.agg;
    }
    for (const b of this.balls) { b.vy += GRAV * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.y >= this.floorY - 9) b.dead = true; }
    this.balls = this.balls.filter((b) => !b.dead); for (const m of this.marks) m.t += dt; this.marks = this.marks.filter((m) => m.t < m.life + 0.1);
  }
  clear() { this.balls = []; this.marks = []; }
}

const PATTERNS = ['charge', 'volley', 'drill'];
export class Boss {
  constructor(arena, agg = 1, hits = 0) {
    this.arena = arena; this.agg = agg; this.hits = hits; this.r = 28; this.state = 'entrance'; this.t = 0; this.pattern = 0; this.window = 0; this.balls = []; this.waves = []; this.done = false;
    this.x = arena.right - 140; this.y = arena.floorY - 420; this.hover = arena.floorY - 190; this.dir = -1; this.shots = 0; this.hitDone = false; this.targetX = this.x;
  }
  get level() { return this.hits >= 4 ? 2 : this.hits >= 2 ? 1 : 0; }       // modest escalation after 2 and 4 hits
  get tell() { return [1, 0.9, 0.8][this.level] / this.agg; }
  get vulnerable() { return this.state === 'exposed' && !this.hitDone; }
  get harmful() { return this.state === 'attack' || this.state === 'slam'; }
  get threats() { return this.state !== 'defeat'; }
  to(s) { this.state = s; this.t = 0; }
  next() { this.pattern = (this.pattern + 1) % PATTERNS.length; this.to('tell'); }
  registerHit(runHits) {
    this.hits = runHits; this.hitDone = true; this.balls = []; this.waves = [];
    if (this.hits >= 5) { this.to('defeat'); } else this.to('hurt');
  }
  expose() { this.window++; this.hitDone = false; this.to('exposed'); }
  update(dt, pl) {
    const a = this.arena, f = a.floorY; this.t += dt;
    for (const b of this.balls) { b.vy += GRAV * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.y >= f - 9) b.dead = true; } this.balls = this.balls.filter((b) => !b.dead);
    for (const w of this.waves) { w.x += w.dir * w.speed * dt; if (w.x < a.left + 8 || w.x > a.right - 8) w.dead = true; } this.waves = this.waves.filter((w) => !w.dead);
    const move = (tx, ty, sp) => { const dx = tx - this.x, dy = ty - this.y, m = Math.hypot(dx, dy); if (m <= sp * dt) { this.x = tx; this.y = ty; return true; } this.x += (dx / m) * sp * dt; this.y += (dy / m) * sp * dt; return false; };
    switch (this.state) {
      case 'entrance': if (move(a.right - 220, this.hover, 180) && this.t > 1.6) this.to('tell'); break;
      case 'tell': {
        const p = PATTERNS[this.pattern];
        if (p === 'charge') { this.side = pl.x < (a.left + a.right) / 2 ? 1 : -1; move(this.side > 0 ? a.left + 70 : a.right - 70, this.hover + 40, 300); if (this.t >= 0.9 * this.tell) { this.dir = this.side > 0 ? 1 : -1; this.to('attack'); } }
        else if (p === 'volley') { move((a.left + a.right) / 2, this.hover - 40, 260); if (this.t >= 0.8 * this.tell) { this.shots = 0; this.to('fire'); } }
        else { move(Math.max(a.left + 60, Math.min(a.right - 60, pl.x)), this.hover - 60, 260); this.targetX = this.x; if (this.t >= 1.1 * this.tell) this.to('slam'); }
        break; }
      case 'attack': this.y = f - this.r; this.x += this.dir * (250 + 25 * this.level) * dt; if (this.x <= a.left + this.r || this.x >= a.right - this.r) { this.x = Math.max(a.left + this.r, Math.min(a.right - this.r, this.x)); this.expose(); } break;
      case 'fire': {
        const n = 3 + (this.level >= 2 ? 1 : 0), gap = 0.55 * this.agg ** -1;
        if (this.t >= this.shots * gap + 0.01 && this.shots < n) { const k = this.shots, tx = pl.x + (k - (n - 1) / 2) * 150, T = 1.0 / Math.max(0.7, this.agg ** 0.5); this.balls.push({ x: this.x, y: this.y, vx: (tx - this.x) / T, vy: ((f - 9) - this.y - 0.5 * GRAV * T * T) / T, r: 9 }); this.shots++; }
        if (this.shots >= n && this.t >= n * gap + 0.6) this.to('descend'); break; }
      case 'descend': if (move(this.x, f - this.r, 260)) this.expose(); break;
      case 'slam': this.x = this.targetX; this.y += 720 * dt; if (this.y >= f - this.r) { this.y = f - this.r; const sp = (200 + 25 * this.level) * this.agg ** 0.5; this.waves.push({ x: this.x, dir: -1, speed: sp }, { x: this.x, dir: 1, speed: sp }); this.expose(); } break;
      case 'exposed': if (this.t >= 2.5 / this.agg) { this.hitDone = false; move(this.x, this.hover, 1e9); this.next(); } break;
      case 'hurt': move(this.x, this.hover, 300); if (this.t >= 1.5) this.next(); break;
      case 'defeat': this.y = Math.min(f - this.r, this.y + 30 * dt); if (this.t >= 2.5) this.done = true; break;
      default: break;
    }
  }
  // Threat tests against the player's body circle (x, y-12, r10). Waves are low rectangles on the floor.
  hurtsPlayer(pl) {
    if (!this.threats) return null; const c = { x: pl.x, y: pl.y - 12 };
    for (const b of this.balls) if (hit(c, b, 10 + b.r)) return 'snowball';
    for (const w of this.waves) if (Math.abs(c.x - w.x) < 14 && pl.y > this.arena.floorY - 24) return 'shockwave';
    if (this.harmful && hit(c, this, 10 + this.r)) return 'body'; return null;
  }
}
