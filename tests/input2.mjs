import assert from 'node:assert/strict';
import { KeyboardInput, CombinedInput, remapKey, validKeys, DEFAULT_KEYS } from '../src/input.js';
import { TouchInput, computeGeometry } from '../src/touch.js';
import { GamepadInput } from '../src/gamepad.js';
import { validateSettings, DEFAULT_SETTINGS } from '../src/save.js';
const out = []; const t = (n, f) => { try { f(); out.push([1, n]); } catch (e) { out.push([0, n + ' -> ' + e.message.split('\n')[0]]); } };
const geo = (o = {}) => computeGeometry({ w: 844, h: 390, ...o });
t('U02 keyboard remap: rebinding works, conflicts swap, reserved keys and junk are refused, defaults can be restored', () => {
  assert.ok(validKeys(DEFAULT_KEYS)); let r = remapKey(DEFAULT_KEYS, 'jump', 'KeyZ'); assert.ok(r.ok); assert.deepEqual(r.keys.jump, ['KeyZ']); assert.ok(validKeys(r.keys));
  r = remapKey(DEFAULT_KEYS, 'jump', 'ShiftLeft'); assert.ok(r.ok); assert.equal(r.swapped, 'slide'); assert.ok(!r.keys.slide.includes('ShiftLeft')); assert.ok(r.keys.slide.length >= 1); assert.ok(validKeys(r.keys));
  assert.equal(remapKey(DEFAULT_KEYS, 'jump', 'Escape').ok, false); assert.equal(remapKey(DEFAULT_KEYS, 'jump', 'KeyP').ok, false); assert.equal(remapKey(DEFAULT_KEYS, 'fly', 'KeyZ').ok, false); assert.equal(remapKey(DEFAULT_KEYS, 'jump', '<script>').ok, false);
  const k = new KeyboardInput(); const rr = remapKey(DEFAULT_KEYS, 'jump', 'KeyZ'); k.setKeys(rr.keys); const ev = (type, code) => k.handle({ type, code, preventDefault() {} }); ev('keydown', 'Space'); assert.equal(k.snapshot().jumpPressed, false, 'old key no longer jumps'); ev('keydown', 'KeyZ'); assert.equal(k.snapshot().jumpPressed, true);
  k.setKeys({ left: ['KeyA'] }); assert.deepEqual(k.keys.jump, ['KeyZ'], 'invalid layout ignored');
});
t('S02 saved settings: invalid key maps and options fall back to defaults; valid ones persist', () => {
  assert.deepEqual(validateSettings({ keys: { left: ['KeyA'] } }).keys, DEFAULT_SETTINGS.keys); const dup = JSON.parse(JSON.stringify(DEFAULT_KEYS)); dup.jump = ['KeyA']; assert.deepEqual(validateSettings({ keys: dup }).keys, DEFAULT_KEYS);
  const good = remapKey(DEFAULT_KEYS, 'jump', 'KeyZ').keys; assert.deepEqual(validateSettings({ keys: good, touchControls: 'on', touchLayout: 'joystick' }).keys, good); assert.equal(validateSettings({ touchControls: 'maybe' }).touchControls, 'auto'); assert.equal(validateSettings({ touchLayout: 'joystick' }).touchLayout, 'joystick');
});
t('U02 touch geometry: targets >= 44 px, inside the viewport, not overlapping, mirrored for left-handed; portrait puts controls below the game view', () => {
  for (const o of [{}, { size: 1.3 }, { leftHanded: true }, { w: 390, h: 844, portrait: true, canvasH: 234 }, { w: 390, h: 844, portrait: true, canvasH: 234, leftHanded: true }]) {
    const g = geo(o); const W_ = o.w || 844, H_ = o.h || 390;
    for (const k of ['move', 'jump', 'slide']) { assert.ok(g[k].r * 2 >= 44, k + ' diameter ' + g[k].r * 2); assert.ok(g[k].cx - g[k].r >= 0 && g[k].cx + g[k].r <= W_ && g[k].cy - g[k].r >= 0 && g[k].cy + g[k].r <= H_, k + ' inside viewport ' + JSON.stringify(g[k])); }
    const pairs = [['move', 'jump'], ['move', 'slide'], ['jump', 'slide']]; for (const [a, b] of pairs) assert.ok(Math.hypot(g[a].cx - g[b].cx, g[a].cy - g[b].cy) >= g[a].r + g[b].r, a + ' overlaps ' + b);
    if (o.portrait) for (const k of ['move', 'jump', 'slide']) assert.ok(g[k].cy - g[k].r >= o.canvasH, k + ' sits below the canvas');
  }
  const a = geo(), b = geo({ leftHanded: true }); assert.ok(a.move.cx < a.jump.cx && b.move.cx > b.jump.cx); assert.equal(Math.round(a.move.cx + b.move.cx), 844);
});
t('U02 multi-touch: move + jump + slide at once, diagonals and vertical swim input, no sticky input after release/cancel/blur', () => {
  const T = new TouchInput(); T.setGeometry(geo()); const g = T.geo; assert.ok(T.down(1, g.move.cx + g.move.r * 0.8, g.move.cy - g.move.r * 0.8)); assert.ok(T.down(2, g.jump.cx, g.jump.cy)); assert.ok(T.down(3, g.slide.cx, g.slide.cy));
  let s = T.snapshot(); assert.equal(s.x, 1); assert.equal(s.y, -1, 'diagonal up-right'); assert.ok(s.jumpPressed && s.slidePressed && s.slideHeld); s = T.snapshot(); assert.ok(!s.jumpPressed && !s.slidePressed && s.slideHeld, 'edges delivered once');
  T.move(1, g.move.cx, g.move.cy + g.move.r * 0.9); s = T.snapshot(); assert.equal(s.x, 0); assert.equal(s.y, 1, 'swim down'); T.up(2); assert.ok(T.snapshot().jumpReleased);
  T.cancel(1); T.cancel(3); s = T.snapshot(); assert.deepEqual([s.x, s.y, s.slideHeld], [0, 0, false]); T.down(9, g.move.cx + g.move.r, g.move.cy); T.down(8, g.slide.cx, g.slide.cy); T.clear(); s = T.snapshot(); assert.deepEqual([s.x, s.y, s.slideHeld], [0, 0, false]);
  assert.equal(T.down(5, 5, 5), false, 'touches outside any control are ignored'); T.down(7, g.jump.cx, g.jump.cy); assert.equal(T.down(7, g.jump.cx, g.jump.cy), false, 'same pointer id cannot be registered twice');
});
t('U02 joystick layout: dead zone, thumb offset, finger can drift outside the base while held', () => {
  const T = new TouchInput(); T.setLayout('joystick'); T.setGeometry(geo()); const c = T.geo.move; T.down(1, c.cx + c.r * 0.1, c.cy); assert.equal(T.snapshot().x, 0, 'inside dead zone'); T.move(1, c.cx + c.r * 3, c.cy); assert.equal(T.snapshot().x, 1); assert.ok(T.thumb().x > 0); T.up(1); assert.equal(T.snapshot().x, 0);
});
t('U02 gamepad: stick dead zone, D-pad, south jump / west slide edges, start edge, disconnect releases everything', () => {
  let pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }; const G = new GamepadInput(() => [pad]);
  let s = G.snapshot(); assert.deepEqual([s.x, s.y], [0, 0]); pad.axes = [0.2, 0]; assert.equal(G.snapshot().x, 0, 'inside dead zone'); pad.axes = [0.9, -0.6]; s = G.snapshot(); assert.deepEqual([s.x, s.y], [1, -1]);
  pad.axes = [0, 0]; pad.buttons[15] = { pressed: true, value: 1 }; assert.equal(G.snapshot().x, 1, 'dpad right'); pad.buttons[15] = { pressed: false, value: 0 };
  pad.buttons[0] = { pressed: true, value: 1 }; s = G.snapshot(); assert.ok(s.jumpPressed); s = G.snapshot(); assert.ok(!s.jumpPressed); pad.buttons[0] = { pressed: false, value: 0 }; assert.ok(G.snapshot().jumpReleased);
  pad.buttons[2] = { pressed: true, value: 1 }; s = G.snapshot(); assert.ok(s.slidePressed && s.slideHeld); pad.buttons[9] = { pressed: true, value: 1 }; G.snapshot(); assert.equal(G.takeStart(), true); assert.equal(G.takeStart(), false);
  pad.buttons[0] = { pressed: true, value: 1 }; G.snapshot(); pad = null; s = G.snapshot(); assert.deepEqual([s.x, s.y, s.slideHeld], [0, 0, false]); assert.ok(s.jumpReleased); assert.equal(G.connected, false);
});
t('U02 combined input merges keyboard, touch and gamepad without double-counting direction', () => {
  const kb = new KeyboardInput(), tc = new TouchInput(), gp = new GamepadInput(() => []); tc.setGeometry(geo()); const C = new CombinedInput(kb, tc, gp); kb.handle({ type: 'keydown', code: 'ArrowRight', preventDefault() {} }); tc.down(1, tc.geo.move.cx + tc.geo.move.r, tc.geo.move.cy);
  let s = C.snapshot(); assert.equal(s.x, 1); tc.down(2, tc.geo.jump.cx, tc.geo.jump.cy); kb.handle({ type: 'keydown', code: 'Space', preventDefault() {} }); s = C.snapshot(); assert.ok(s.jumpPressed); C.clear(); s = C.snapshot(); assert.deepEqual([s.x, s.y, s.slideHeld], [0, 0, false]);
  C.toggleSlide = true; assert.equal(kb.toggleSlide, true);
});
let f = 0; for (const [ok, n] of out) { if (!ok) f++; console.log((ok ? 'PASS ' : 'FAIL ') + n); } console.log((out.length - f) + '/' + out.length + ' input tests passed'); process.exit(f ? 1 : 0);
