// Keyboard -> normalised action snapshot. Edge actions are latched and handed to exactly ONE fixed step.
export const DEFAULT_KEYS = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  jump: ['Space'], slide: ['ShiftLeft', 'ShiftRight'],
};
export const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'slide'];
export const RESERVED = ['Escape', 'KeyP', 'F1', 'Tab', 'Enter'];
const CODE = /^[A-Za-z0-9]{1,16}$/;
// A key map is valid when it has every action with 1-2 plain key codes, no reserved keys and no key used twice.
export function validKeys(k) {
  if (!k || typeof k !== 'object') return false; const seen = new Set();
  for (const a of ACTIONS) { const l = k[a]; if (!Array.isArray(l) || l.length < 1 || l.length > 2) return false; for (const c of l) { if (typeof c !== 'string' || !CODE.test(c) || RESERVED.includes(c) || seen.has(c)) return false; seen.add(c); } }
  return Object.keys(k).length === ACTIONS.length;
}
// Rebind one action. A key already used by another action is swapped over, never duplicated.
export function remapKey(keys, action, code) {
  if (!ACTIONS.includes(action)) return { ok: false, error: 'unknown action' }; if (RESERVED.includes(code) || !CODE.test(code)) return { ok: false, error: code + ' is reserved' };
  const next = JSON.parse(JSON.stringify(keys)); const old = next[action][0]; let swapped = null;
  for (const a of ACTIONS) if (a !== action && next[a].includes(code)) { next[a] = next[a].filter((c) => c !== code); next[a].unshift(old); swapped = a; }
  next[action] = [code]; return validKeys(next) ? { ok: true, keys: next, swapped } : { ok: false, error: 'invalid layout' };
}
export class CombinedInput {
  constructor(kb, touch, pad) { this.kb = kb; this.touch = touch; this.pad = pad; }
  get toggleSlide() { return this.kb.toggleSlide; } set toggleSlide(v) { this.kb.toggleSlide = !!v; }
  setKeys(k) { if (validKeys(k)) this.kb.keys = k; }
  clear() { this.kb.clear(); this.touch.clear(); this.pad.clear(); }
  snapshot() {
    const a = this.kb.snapshot(), b = this.touch.snapshot(), c = this.pad.snapshot(), cl = (n) => Math.max(-1, Math.min(1, n));
    return { x: cl(a.x + b.x + c.x), y: cl(a.y + b.y + c.y), jumpPressed: a.jumpPressed || b.jumpPressed || c.jumpPressed, jumpReleased: a.jumpReleased || b.jumpReleased || c.jumpReleased,
      slidePressed: a.slidePressed || b.slidePressed || c.slidePressed, slideHeld: a.slideHeld || b.slideHeld || c.slideHeld };
  }
}
export class KeyboardInput {
  constructor(keys = DEFAULT_KEYS) { this.keys = keys; this.down = new Set(); this.toggleSlide = false; this.latch = false; this.clear(); this.onKey = (e) => this.handle(e); this.onBlur = () => this.clear(); }
  attach(target, win = target) { target.addEventListener('keydown', this.onKey); target.addEventListener('keyup', this.onKey); win.addEventListener('blur', this.onBlur); this.t = target; this.w = win; }
  detach() { this.t.removeEventListener('keydown', this.onKey); this.t.removeEventListener('keyup', this.onKey); this.w.removeEventListener('blur', this.onBlur); this.clear(); }
  setKeys(k) { if (validKeys(k)) this.keys = k; }
  clear() { this.down.clear(); this.jp = false; this.jr = false; this.sp = false; this.latch = false; }
  isDown(action) { return this.keys[action].some((k) => this.down.has(k)); }
  handle(e) {
    const isDown = e.type === 'keydown', code = e.code;
    for (const [action, list] of Object.entries(this.keys)) {
      if (!list.includes(code)) continue;
      if (e.preventDefault) e.preventDefault();
      if (action === 'slide' && this.toggleSlide) { if (isDown && !this.down.has(code)) { this.latch = !this.latch; if (this.latch) this.sp = true; } if (isDown) this.down.add(code); else this.down.delete(code); continue; }
      if (isDown && !this.down.has(code)) { if (action === 'jump' && !this.isDown('jump')) this.jp = true; if (action === 'slide' && !this.isDown('slide')) this.sp = true; }
      const before = this.isDown(action);
      if (isDown) this.down.add(code); else this.down.delete(code);
      if (action === 'jump' && before && !this.isDown('jump')) this.jr = true;
    }
  }
  snapshot() {
    const s = {
      x: (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0), y: (this.isDown('down') ? 1 : 0) - (this.isDown('up') ? 1 : 0),
      jumpPressed: this.jp, jumpReleased: this.jr, slidePressed: this.sp, slideHeld: this.toggleSlide ? this.latch : this.isDown('slide'),
    };
    this.jp = this.jr = this.sp = false; return s;
  }
}
