// Render-only animation selection. Animation is derived from simulation state and never feeds back into it.
export function chooseAnim(pl, run, victory = false) {
  if (victory) return 'victory';
  if (run.invuln > 1.6 && run.playable) return 'hurt';
  if (pl.mode === 'swim') return 'swim';
  if (pl.mode === 'air') return pl.dived ? 'dive' : pl.vy < 0 ? 'jump' : 'fall';
  if (pl.sliding) return 'slide';
  return Math.abs(pl.v) < 15 ? 'idle' : 'run';
}

export class Animator {
  constructor(anims) { this.anims = anims; this.name = 'idle'; this.t = 0; this.dist = 0; }
  update(dt, pl, run, victory = false, still = false) {
    const n = chooseAnim(pl, run, victory); if (n !== this.name) { this.name = n; this.t = 0; }
    this.t += dt; const a = this.anims[n];
    if (n === 'run') { this.dist += Math.abs(pl.v) * dt; return 'pebble_' + a.frames[Math.floor(this.dist / 14) % a.frames.length]; }   // cadence follows real speed
    if (still || a.frames.length === 1 || !a.fps) return 'pebble_' + a.frames[0];
    return 'pebble_' + a.frames[Math.floor(this.t * a.fps) % a.frames.length];
  }
}

// Scarf tail: 6 points following the neck anchor with lag; purely cosmetic, never touches the collider.
export class Scarf {
  constructor(n = 6) { this.n = n; this.p = Array.from({ length: n }, () => ({ x: 0, y: 0 })); this.ready = false; }
  update(dt, ax, ay, vx, vy, face, water = false, still = false) {
    if (!this.ready) { for (let i = 0; i < this.n; i++) { this.p[i].x = ax; this.p[i].y = ay; } this.ready = true; }
    this.p[0].x = ax; this.p[0].y = ay;
    const sp = Math.hypot(vx, vy), k = 1 - Math.exp(-dt * (water ? 9 : 18)); const len = 3.4;
    let dx = sp > 25 ? -vx / sp : -face, dy = sp > 25 ? -vy / sp : 0;
    if (still) { dx = -face; dy = 0; }
    const lift = Math.min(1, sp / 500); // faster = straighter, slower = droopier
    for (let i = 1; i < this.n; i++) {
      const prev = this.p[i - 1], tx = prev.x + dx * len, ty = prev.y + dy * len * 0.8 + (1 - lift) * 2.2 * (still ? 0.3 : 1) + (water ? -0.8 : 0);
      this.p[i].x += (tx - this.p[i].x) * k; this.p[i].y += (ty - this.p[i].y) * k;
    }
  }
}
