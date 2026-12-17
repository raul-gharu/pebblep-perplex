// Surface chains: polylines with one-sided normals pointing toward playable space.
// Convention: tangent t=(dx,dy)/len ; normal n=(ty,-tx) (for t=(1,0), n=(0,-1) = up).
// Curvature k > 0 means the centre of curvature lies on the normal side (concave, e.g. inside of a loop).
export class Chain {
  constructor(id, pts, material = 'snow', branch = 'main') {
    this.id = id; this.branch = branch; this.pts = pts;
    const n = pts.length - 1;
    if (n < 1) throw new Error('chain needs 2+ points');
    this.mat = Array.isArray(material) ? material : new Array(n).fill(material);
    this.len = []; this.cum = [0]; this.tx = []; this.ty = []; this.nx = []; this.ny = []; this.k = [];
    for (let i = 0; i < n; i++) {
      const dx = pts[i + 1].x - pts[i].x, dy = pts[i + 1].y - pts[i].y, l = Math.hypot(dx, dy);
      if (!(l > 1e-6) || !isFinite(l)) throw new Error('bad segment ' + i);
      this.len.push(l); this.cum.push(this.cum[i] + l);
      this.tx.push(dx / l); this.ty.push(dy / l); this.nx.push(dy / l); this.ny.push(-dx / l);
    }
    const kv = new Array(n + 1).fill(0);
    for (let j = 1; j < n; j++) {
      const cr = this.tx[j - 1] * this.ty[j] - this.ty[j - 1] * this.tx[j];
      const dt = this.tx[j - 1] * this.tx[j] + this.ty[j - 1] * this.ty[j];
      kv[j] = -Math.atan2(cr, dt) / ((this.len[j - 1] + this.len[j]) / 2);
    }
    for (let i = 0; i < n; i++) this.k.push((kv[i] + kv[i + 1]) / 2);
    this.total = this.cum[n]; this.index = -1; this.active = true; this.next = []; this.marks = [];
  }
  // Link at the END of this chain. when: 'default' | 'up' | 'down'. Target s is found by world x.
  linkTo(chain, x, when = 'default') {
    let s = 0; for (let i = 0; i < chain.pts.length; i++) if (chain.pts[i].x >= x) { s = chain.cum[i]; break; }
    this.next.push({ chain, s, when });
  }
  locate(s) {
    const n = this.len.length;
    if (s <= 0) return 0;
    if (s >= this.total) return n - 1;
    let lo = 0, hi = n - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.cum[mid] <= s) lo = mid; else hi = mid - 1; }
    return lo;
  }
  pointAt(s) {
    const i = this.locate(s), d = Math.min(Math.max(s, 0), this.total) - this.cum[i], a = this.pts[i];
    return { x: a.x + this.tx[i] * d, y: a.y + this.ty[i] * d, i };
  }
}

export class ChainBuilder {
  constructor(x, y, mat = 'snow') { this.pts = [{ x, y }]; this.mat = mat; this.mats = []; this.marks = []; }
  get last() { return this.pts[this.pts.length - 1]; }
  set(mat) { this.mat = mat; return this; }
  add(x, y) { this.pts.push({ x, y }); this.mats.push(this.mat); }
  lineTo(x, y, spacing = 4) {
    const a = this.last, d = Math.hypot(x - a.x, y - a.y), n = Math.max(1, Math.ceil(d / spacing));
    for (let i = 1; i <= n; i++) this.add(a.x + ((x - a.x) * i) / n, a.y + ((y - a.y) * i) / n);
    return this;
  }
  profile(fn, x0, x1, step = 4) {
    const n = Math.max(1, Math.ceil(Math.abs(x1 - x0) / step));
    for (let i = 1; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; this.add(x, fn(x)); }
    return this;
  }
  // One full inside loop starting at the current point (must be flat, travelling +x).
  // The exit lands `d` px further along x so the chain crosses itself without overlapping the entry.
  loop(r, d = 48, segs = 96) {
    const o = this.last, start = this.pts.length - 1;
    for (let k = 1; k <= segs; k++) {
      const th = (2 * Math.PI * k) / segs;
      this.add(o.x + r * Math.sin(th) + (d * th) / (2 * Math.PI), o.y - r + r * Math.cos(th));
    }
    this.marks.push({ type: 'loop', from: start, to: start + segs });
    return this;
  }
  build(id, material, branch) { const c = new Chain(id, this.pts, material || this.mats, branch); c.marks = this.marks; return c; }
}

export class World {
  constructor(chains, waters = [], cell = 64) {
    this.chains = chains; this.waters = waters; this.cell = cell; this.grid = new Map();
    chains.forEach((c, ci) => {
      c.index = ci;
      for (let i = 0; i < c.len.length; i++) {
        const a = c.pts[i], b = c.pts[i + 1];
        const x0 = Math.floor(Math.min(a.x, b.x) / cell), x1 = Math.floor(Math.max(a.x, b.x) / cell);
        const y0 = Math.floor(Math.min(a.y, b.y) / cell), y1 = Math.floor(Math.max(a.y, b.y) / cell);
        for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
          const key = cx * 100003 + cy; let arr = this.grid.get(key);
          if (!arr) this.grid.set(key, (arr = []));
          arr.push(ci * 1000000 + i);
        }
      }
    });
  }
  // Earliest one-sided crossing of motion (x0,y0)->(x1,y1) into a surface (moving against its normal).
  sweep(x0, y0, x1, y1, skip) {
    const cell = this.cell, seen = new Set();
    const cx0 = Math.floor(Math.min(x0, x1) / cell), cx1 = Math.floor(Math.max(x0, x1) / cell);
    const cy0 = Math.floor(Math.min(y0, y1) / cell), cy1 = Math.floor(Math.max(y0, y1) / cell);
    const dx = x1 - x0, dy = y1 - y0; let best = null;
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
      const arr = this.grid.get(cx * 100003 + cy); if (!arr) continue;
      for (const code of arr) {
        if (seen.has(code)) continue; seen.add(code);
        const c = this.chains[Math.floor(code / 1000000)], i = code % 1000000;
        if (c.active === false || (skip && skip(c, i))) continue;
        if (dx * c.nx[i] + dy * c.ny[i] >= 0) continue;
        const a = c.pts[i], ex = c.pts[i + 1].x - a.x, ey = c.pts[i + 1].y - a.y;
        const den = dx * ey - dy * ex; if (Math.abs(den) < 1e-12) continue;
        const ax = a.x - x0, ay = a.y - y0;
        const u = (ax * ey - ay * ex) / den, w = (ax * dy - ay * dx) / den;
        if (u < 0 || u > 1 || w < 0 || w > 1) continue;
        if (!best || u < best.u) best = { chain: c, i, u, x: x0 + dx * u, y: y0 + dy * u, w };
      }
    }
    return best;
  }
}
