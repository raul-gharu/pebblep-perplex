// Gamepad (standard mapping): left stick or D-pad to move, south button jump, west button slide/dive, Start pauses.
export class GamepadInput {
  constructor(getPads = () => (globalThis.navigator && navigator.getGamepads ? navigator.getGamepads() : []), deadzone = 0.35) { this.getPads = getPads; this.dz = deadzone; this.prev = { jump: false, slide: false, start: false }; this.connected = false; this.startEdge = false; }
  pad() { for (const p of this.getPads() || []) if (p && p.connected !== false) return p; return null; }
  clear() { this.prev = { jump: false, slide: false, start: false }; this.startEdge = false; }
  snapshot() {
    const p = this.pad(); if (!p) { const had = this.prev.jump || this.prev.slide; this.connected = false; const s = { x: 0, y: 0, jumpPressed: false, jumpReleased: this.prev.jump, slidePressed: false, slideHeld: false }; this.prev = { jump: false, slide: false, start: false }; void had; return s; }
    this.connected = true; const b = (i) => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5)); let x = p.axes[0] || 0, y = p.axes[1] || 0;
    x = Math.abs(x) > this.dz ? Math.sign(x) : 0; y = Math.abs(y) > this.dz ? Math.sign(y) : 0; if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = -1; if (b(13)) y = 1;
    const jump = b(0), slide = b(2), start = b(9); const s = { x, y, jumpPressed: jump && !this.prev.jump, jumpReleased: !jump && this.prev.jump, slidePressed: slide && !this.prev.slide, slideHeld: slide };
    if (start && !this.prev.start) this.startEdge = true; this.prev = { jump, slide, start }; return s;
  }
  takeStart() { const s = this.startEdge; this.startEdge = false; return s; }
}
