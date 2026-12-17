// Touch controls: multi-touch by pointer id, D-pad or joystick, jump and slide buttons. Geometry is pure so it can be tested.
// Layout rules: all targets are at least 44 CSS px, mirrored for left-handed play, kept inside the viewport and away from each other.
export function computeGeometry({ w, h, portrait = false, canvasH = h, leftHanded = false, size = 1, layout = 'dpad' }) {
  const top = portrait ? canvasH : 0, areaH = h - top, m = 14;
  const R = Math.max(18, Math.min(80 * size, areaH * 0.2, (w - 4 * m) / 4.9)), B = Math.max(22, Math.min(44 * size, R * 0.62));
  const move = { cx: m + R * 1.25, cy: h - m - R * 1.25, r: R * 1.25, kind: layout };
  const jump = { cx: w - m - B, cy: h - m - B * 1.5, r: B }, sr = B * 0.9; const slide = { cx: jump.cx - B - m - sr, cy: h - m - sr, r: sr };
  if (portrait) { const mid = top + areaH / 2; move.cy = mid; jump.cy = mid - B * 0.4; slide.cy = mid + sr * 0.9; }
  const mirror = (c) => ({ ...c, cx: w - c.cx }); return leftHanded ? { move: mirror(move), jump: mirror(jump), slide: mirror(slide) } : { move, jump, slide };
}

export class TouchInput {
  constructor() { this.geo = null; this.layout = 'dpad'; this.p = new Map(); this.clear(); }
  setGeometry(g) { this.geo = g; }
  setLayout(l) { this.layout = l === 'joystick' ? 'joystick' : 'dpad'; }
  clear() { this.p.clear(); this.jp = false; this.jr = false; this.sp = false; this.held = { jump: false, slide: false }; this.vec = { x: 0, y: 0 }; }
  hit(c, x, y, grow = 1.3) { return Math.hypot(x - c.cx, y - c.cy) <= c.r * grow; }
  down(id, x, y) {
    if (!this.geo || this.p.has(id)) return false; const g = this.geo;
    if (this.hit(g.jump, x, y, 1.15)) { this.p.set(id, 'jump'); this.jp = true; this.held.jump = true; return true; }
    if (this.hit(g.slide, x, y, 1.15)) { this.p.set(id, 'slide'); this.sp = true; this.held.slide = true; return true; }
    if (this.hit(g.move, x, y, 1.35)) { this.p.set(id, 'move'); this.moveTo(x, y); return true; }
    return false;
  }
  moveTo(x, y) {
    const c = this.geo.move, dx = (x - c.cx) / c.r, dy = (y - c.cy) / c.r, t = this.layout === 'joystick' ? 0.35 : 0.3;
    this.vec = { x: Math.abs(dx) > t ? Math.sign(dx) : 0, y: Math.abs(dy) > t ? Math.sign(dy) : 0 };
  }
  move(id, x, y) { if (this.p.get(id) === 'move') this.moveTo(x, y); }
  up(id) {
    const role = this.p.get(id); if (!role) return; this.p.delete(id);
    if (role === 'jump') { this.held.jump = false; this.jr = true; } else if (role === 'slide') this.held.slide = false; else if (role === 'move') this.vec = { x: 0, y: 0 };
  }
  cancel(id) { this.up(id); }
  thumb() { const c = this.geo && this.geo.move; if (!c || this.layout !== 'joystick') return { x: 0, y: 0 }; return { x: this.vec.x * c.r * 0.45, y: this.vec.y * c.r * 0.45 }; }
  snapshot() { const s = { x: this.vec.x, y: this.vec.y, jumpPressed: this.jp, jumpReleased: this.jr, slidePressed: this.sp, slideHeld: this.held.slide }; this.jp = this.jr = this.sp = false; return s; }
}
