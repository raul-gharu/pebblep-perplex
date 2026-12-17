import { PHYS } from './config.js';

// Input snapshot: { x:-1..1, y:-1..1 (down = +1), jumpPressed, jumpReleased, slidePressed, slideHeld }
export class Controller {
  constructor(world) {
    this.world = world; this.mode = 'air'; this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
    this.chain = null; this.s = 0; this.v = 0; this.facing = 1; this.frame = 0;
    this.jumpBuf = 0; this.coyote = 0; this.lock = 0; this.lockChain = null; this.lockSeg = -99;
    this.dived = false; this.canCut = false; this.sliding = false; this.water = null;
    this.stats = { detaches: 0, landings: 0, bumps: 0 }; this.ev = [];
  }
  static onChain(world, chain, s, v) { const c = new Controller(world); c.place(chain, s, v); return c; }
  static inAir(world, x, y, vx = 0, vy = 0) { const c = new Controller(world); Object.assign(c, { x, y, vx, vy, mode: 'air' }); return c; }
  static swimming(world, x, y, vx = 0, vy = 0) {
    const c = Controller.inAir(world, x, y, vx, vy); c.mode = 'swim'; c.water = world.waters.find((w) => c.inside(w, 0)) || null; return c;
  }
  knock(vx, vy) { this.mode = this.mode === 'swim' ? 'swim' : 'air'; this.chain = null; this.vx = vx; this.vy = vy; this.lock = 0.1; this.canCut = false; this.dived = false; this.jumpBuf = 0; }
  placeAir(x, y, vx = 0, vy = 0) { this.mode = 'air'; this.chain = null; this.x = x; this.y = y; this.vx = vx; this.vy = vy; this.water = null; this.coyote = 0; this.dived = false; }
  centre() {
    if (this.mode === 'ground') { const c = this.chain, i = c.locate(this.s); return { x: this.x + c.nx[i] * 14, y: this.y + c.ny[i] * 14 }; }
    return { x: this.x, y: this.y - 14 };
  }
  place(chain, s, v) { this.mode = 'ground'; this.chain = chain; this.s = s; this.v = v; this.dived = false; this.sync(); }
  sync() {
    const c = this.chain, p = c.pointAt(this.s), i = p.i;
    this.x = p.x; this.y = p.y; this.vx = this.v * c.tx[i]; this.vy = this.v * c.ty[i];
  }
  inside(w, grow) { return this.x >= w.x - grow && this.x <= w.x + w.w + grow && this.y >= w.y - grow && this.y <= w.y + w.h + grow; }
  updateWater() {
    const P = PHYS;
    if (this.mode === 'swim') { if (!this.water || !this.inside(this.water, P.waterHysteresis)) { this.mode = 'air'; this.water = null; } }
    else if (this.mode === 'air') {
      const w = this.world.waters.find((q) => this.inside(q, -P.waterHysteresis));
      if (w) { this.mode = 'swim'; this.water = w; this.ev.push('splash'); this.vx *= P.waterEntryKeep; this.vy *= P.waterEntryKeep; this.dived = false; }
    }
  }
  doJump() {
    const P = PHYS, c = this.chain, i = c.locate(this.s);
    this.vx = this.v * c.tx[i] + c.nx[i] * P.jumpImpulse; this.vy = this.v * c.ty[i] + c.ny[i] * P.jumpImpulse;
    this.mode = 'air'; this.lock = P.reattachLock; this.lockChain = c; this.lockSeg = i;
    this.dived = false; this.canCut = true; this.jumpBuf = 0; this.coyote = 0; this.chain = null; this.ev.push('jump');
  }
  doDive() {
    const P = PHYS, sp0 = Math.hypot(this.vx, this.vy);
    let nx = this.vx + this.facing * P.diveImpulse.x, ny = this.vy + P.diveImpulse.y;
    const cap = Math.max(P.diveCap, sp0), sp1 = Math.hypot(nx, ny);
    if (sp1 > cap) { nx *= cap / sp1; ny *= cap / sp1; }
    this.vx = nx; this.vy = ny; this.dived = true; this.ev.push('dive');
  }
  detach(v, i) {
    const c = this.chain;
    this.vx = v * c.tx[i]; this.vy = v * c.ty[i]; this.mode = 'air'; this.lock = 0; // no lock: landing/bump logic handles re-contact
    this.lockChain = null; this.lockSeg = -99; this.chain = null; this.coyote = 0; this.canCut = false; this.stats.detaches++;
  }
  step(inp) {
    const P = PHYS, dt = P.dt;
    this.frame++;
    const dx = Math.sign(inp.x || 0); if (dx) this.facing = dx;
    this.jumpBuf = inp.jumpPressed ? P.jumpBuffer : Math.max(0, this.jumpBuf - dt);
    this.coyote = Math.max(0, this.coyote - dt); this.lock = Math.max(0, this.lock - dt);
    this.updateWater();
    this.sliding = this.mode === 'ground' && !!inp.slideHeld && Math.abs(this.v) >= P.minSlideSpeed;
    if (this.jumpBuf > 0) {
      if (this.mode === 'ground') this.doJump();
      else if (this.mode === 'air' && this.coyote > 0) { this.vy = -P.jumpImpulse; this.coyote = 0; this.jumpBuf = 0; this.canCut = true; }
      else if (this.mode === 'swim' && this.water && this.y < this.water.y + P.swimJumpBand) { this.vy = Math.min(this.vy, -P.jumpImpulse); this.jumpBuf = 0; }
    }
    if (this.mode === 'air') {
      if (inp.jumpReleased && this.canCut && this.vy < 0) { this.vy *= P.jumpCut; this.canCut = false; }
      if (inp.slidePressed && !this.dived) this.doDive();
    }
    const h = dt / P.substeps;
    for (let k = 0; k < P.substeps; k++) {
      if (this.mode === 'ground') this.groundSub(h, inp);
      else if (this.mode === 'swim') this.swimSub(h, inp);
      else this.airSub(h, inp);
    }
    if (!(isFinite(this.x) && isFinite(this.y) && isFinite(this.vx) && isFinite(this.vy))) throw new Error('non-finite state at frame ' + this.frame);
  }
  friction(v, f, ag, h) {
    if (Math.abs(v) <= f * h) return Math.abs(ag) <= f ? 0 : v;
    return v - Math.sign(v) * f * h;
  }
  groundSub(h, inp) {
    const P = PHYS, c = this.chain, i = c.locate(this.s), mat = c.mat[i];
    if (c.active === false) { this.detach(this.v, i); this.coyote = P.coyote; return; }
    const dir = Math.sign(inp.x || 0);
    const ag = P.gravity * c.ty[i] * (this.sliding ? P.slideGravityScale[mat] ?? 1 : 1);
    // Traction fades with surface steepness: full on floors, none on walls/ceilings, so steep or inverted
    // sections (loops) must be crossed on earned momentum, not on leg power.
    const tr = Math.max(0, Math.min(1, -c.ny[i]));
    let v = this.v;
    if (this.sliding) {
      v += ag * h; v = this.friction(v, P.sliding[mat] ?? 0, ag, h);
    } else if (dir !== 0) {
      if (v === 0 || Math.sign(v) === dir) { if (Math.abs(v) < P.runMax) { v += dir * P.groundAccel * h * tr; if (Math.abs(v) > P.runMax) v = dir * P.runMax; } }
      else v += dir * P.groundBrake * h * tr;
      v += ag * h;
    } else { v += ag * h; v = this.friction(v, P.rolling[mat] ?? 0, ag, h); }
    v = Math.max(-P.safetyCap, Math.min(P.safetyCap, v));
    // A track can push, not pull: detach if holding contact needs more than the tolerated tension.
    const N = v * v * c.k[i] - P.gravity * c.ny[i];
    if (N < -P.adhesionTol * P.gravity) { this.v = v; this.detach(v, i); return; }
    let s = this.s + v * h;
    if (s > c.total && c.next.length) {
      const want = (inp.y || 0) < -0.5 ? 'up' : (inp.y || 0) > 0.5 ? 'down' : 'default';
      const L = c.next.find((q) => q.when === want) || c.next.find((q) => q.when === 'default');
      if (L) { this.chain = L.chain; this.s = L.s + (s - c.total); this.v = v; this.sync(); return; }
    }
    if (s < 0 || s > c.total) {
      const end = s < 0 ? 0 : c.total; this.s = end; this.v = v; this.sync();
      this.chain = c; const ei = s < 0 ? 0 : c.len.length - 1; this.detach(v, ei); this.coyote = P.coyote; this.lock = P.reattachLock; this.lockChain = c; this.lockSeg = ei; return;
    }
    this.s = s; this.v = v; this.sync();
  }
  airSub(h, inp) {
    const P = PHYS, dir = Math.sign(inp.x || 0);
    if (dir !== 0) {
      let nv = this.vx + dir * P.airAccel * h;
      if (Math.abs(nv) > P.runMax && Math.abs(nv) > Math.abs(this.vx)) nv = Math.sign(nv) * Math.max(Math.abs(this.vx), P.runMax);
      this.vx = nv;
    }
    this.vy += P.gravity * h; this.capSpeed();
    this.moveSweep(h, false);
  }
  swimSub(h, inp) {
    const P = PHYS;
    let tx = inp.x || 0, ty = inp.y || 0; const m = Math.hypot(tx, ty);
    if (m > 1) { tx /= m; ty /= m; }
    tx *= P.swimSpeed; ty = m === 0 ? P.swimSink : ty * P.swimSpeed;
    const a = P.swimAccel * h;
    const mv = (v, t) => (Math.abs(t - v) <= a ? t : v + Math.sign(t - v) * a);
    if (Math.hypot(this.vx, this.vy) <= P.swimSpeed + 1e-9) { this.vx = mv(this.vx, tx); this.vy = mv(this.vy, ty); }
    const sp = Math.hypot(this.vx, this.vy);
    if (sp > P.swimSpeed) { const f = Math.max(P.swimSpeed / sp, 1 - P.swimDrag * h); this.vx *= f; this.vy *= f; }
    this.moveSweep(h, true);
  }
  capSpeed() {
    const sp = Math.hypot(this.vx, this.vy), cap = PHYS.safetyCap;
    if (sp > cap) { this.vx *= cap / sp; this.vy *= cap / sp; }
  }
  moveSweep(h, alwaysBump) {
    const P = PHYS, x1 = this.x + this.vx * h, y1 = this.y + this.vy * h;
    const skip = this.lock > 0 ? (c, i) => c === this.lockChain && Math.abs(i - this.lockSeg) <= 4 : null;
    const hit = this.world.sweep(this.x, this.y, x1, y1, skip);
    if (!hit) { this.x = x1; this.y = y1; return; }
    const c = hit.chain, i = hit.i, vt = this.vx * c.tx[i] + this.vy * c.ty[i];
    const wall = Math.abs(c.k[i]) < 1e-3 && Math.abs(c.ny[i]) < 0.5;
    const N = vt * vt * c.k[i] - P.gravity * c.ny[i];
    if (!alwaysBump && !wall && N >= -P.adhesionTol * P.gravity) {
      this.mode = 'ground'; this.chain = c; this.s = c.cum[i] + Math.hypot(hit.x - c.pts[i].x, hit.y - c.pts[i].y);
      this.v = vt; this.dived = false; this.canCut = false; this.stats.landings++; this.sync(); this.ev.push('land');
    } else {
      this.x = hit.x + c.nx[i] * 0.05; this.y = hit.y + c.ny[i] * 0.05;
      this.vx = vt * c.tx[i]; this.vy = vt * c.ty[i]; this.stats.bumps++;
    }
  }
}

// Fixed-step driver: render rate never changes simulation results.
export class FixedStepper {
  constructor(sim, inputFn) { this.sim = sim; this.inputFn = inputFn; this.acc = 0; }
  clear() { this.acc = 0; }
  advance(realDt) {
    this.acc += realDt; let n = 0;
    while (this.acc >= PHYS.dt - 1e-9 && n < PHYS.maxCatchUpSteps) { this.sim.step(this.inputFn(this.sim.frame)); this.acc -= PHYS.dt; n++; }
    if (this.acc >= PHYS.dt - 1e-9) this.acc = 0; // discard pathological backlog
    return n;
  }
}
