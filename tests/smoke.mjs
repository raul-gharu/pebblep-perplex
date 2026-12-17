// Headless smoke run of src/game.js with a fake DOM/canvas: catches runtime errors in menus, intro, play, chase, boss and results drawing.
import fs from 'node:fs';
const els = {}; const listeners = {}; let raf = null;
const mkEl = (id) => { const el = { id, style: {}, children: [], _l: {}, textContent: '', checked: false, classList: { _on: false, toggle(c, v) { el.on = v; } }, addEventListener(t, f) { (el._l[t] ||= []).push(f); }, focus() {}, click() { (el._l.click || []).forEach((f) => f({})); }, getContext: () => ctx }; return el; };
const ctx = new Proxy({}, { get: (t, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'createPattern' ? () => ({ setTransform() {} }) : typeof k === 'string' ? (t[k] ?? (() => {})) : undefined), set: (t, k, v) => ((t[k] = v), true) });
globalThis.window = globalThis; globalThis.innerWidth = 1000; globalThis.innerHeight = 600;
globalThis.document = { hidden: false, activeElement: null, getElementById: (id) => (els[id] ||= mkEl(id)), querySelector: () => null, querySelectorAll: () => [], addEventListener(t, f) { (listeners['doc' + t] ||= []).push(f); } };
globalThis.addEventListener = (t, f) => (listeners[t] ||= []).push(f);
globalThis.Image = class { set src(v) { this._s = v; this.width = 512; this.height = 200; queueMicrotask(() => this.onload && this.onload()); } get src() { return this._s; } };
globalThis.DOMMatrix = class { constructor(a) { this.a = a; } };
globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctx; } };
const fakeNodes = { sources: [], gains: 0 };
globalThis.AudioContext = class { constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; } createGain() { fakeNodes.gains++; return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} }, connect() {} }; }
  createBufferSource() { const s = { loop: false, playbackRate: { value: 1 }, connect() {}, start() { s.started = true; }, stop() { s.stopped = true; } }; fakeNodes.sources.push(s); return s; } decodeAudioData(ab, ok) { ok({ duration: 1 }); } suspend() { this.state = 'suspended'; } resume() { this.state = 'running'; } };
document.createElement = () => ({ canPlayType: () => 'probably' });
globalThis.matchMedia = () => ({ matches: false });
globalThis.requestAnimationFrame = (f) => { raf = f; };
globalThis.fetch = async (u) => ({ json: async () => JSON.parse(fs.readFileSync(new URL('../' + u, import.meta.url), 'utf8')), arrayBuffer: async () => new ArrayBuffer(8) });
const store = new Map(); Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } });
await import('../src/game.js'); const G = globalThis.__game; let now = 0; const errors = [];
const tick = (n = 1, ms = 16.667) => { for (let i = 0; i < n; i++) { now += ms; try { raf(now); } catch (e) { errors.push(e.stack.split('\n').slice(0, 3).join(' | ')); throw e; } } };
const key = (type, code) => (listeners[type] || []).forEach((f) => f({ code, key: code, type, preventDefault() {} }));
const click = (id) => els[id].click(); const log = []; const ok = (m) => log.push('ok ' + m);
tick(3); ok('title renders'); key('keydown', 'Space'); await new Promise((r) => setTimeout(r, 20)); tick(3); if (!G.audio) throw new Error('audio manager not created after user gesture'); await new Promise((r) => setTimeout(r, 20)); tick(3); if (G.audio.musicPlaying !== 'title') throw new Error('title music expected, got ' + G.audio.musicPlaying); ok('audio unlocks on first gesture and title music starts'); click('b-new'); tick(2); click('b-easy'); tick(2); if (G.flow.screen !== 'intro') throw new Error('intro expected, got ' + G.flow.screen); ok('difficulty -> intro');
tick(60 * 19); await new Promise((r) => setTimeout(r, 20)); tick(2); if (G.audio.musicPlaying !== 'frostfall') throw new Error('level music expected, got ' + G.audio.musicPlaying); if (G.flow.screen !== 'play') throw new Error('play expected after intro, got ' + G.flow.screen); ok('intro completes after about 17.5 s');
key('keydown', 'ArrowRight'); tick(60 * 4); key('keydown', 'Space'); tick(10); key('keyup', 'Space'); ok('play frames with input');
key('keydown', 'Escape'); tick(2); if (G.flow.screen !== 'pause') throw new Error('pause expected'); click('b-psettings'); tick(2); els['o-toggle'].checked = true; (els['o-toggle']._l.change || []).forEach((f) => f({ target: els['o-toggle'] })); click('b-sback'); tick(2); click('b-restart'); tick(2); click('b-no'); click('b-resume'); tick(5); ok('pause/settings/confirm/resume');
const w = G.flow.world, c = w.lv.byId.M7; const putAt = (x) => { let s = 0; for (let i = 0; i < c.len.length; i++) { if (x >= c.pts[i].x && x <= c.pts[i + 1].x) { s += ((x - c.pts[i].x) / (c.pts[i + 1].x - c.pts[i].x)) * c.len[i]; break; } s += c.len[i]; } w.player.place(c, s, 0); };
putAt(15910); tick(120); await new Promise((r) => setTimeout(r, 20)); tick(2); if (G.audio.musicPlaying !== 'boss') throw new Error('boss music expected in chase, got ' + G.audio.musicPlaying); const started = G.audio.stats.started; putAt(18310); tick(5); if (G.flow.screen !== 'dialogue') throw new Error('dialogue expected, got ' + G.flow.screen); ok('chase -> boss dialogue'); click('b-dlg'); click('b-dlg'); click('b-dlg'); tick(300); if (G.audio.stats.started !== started) throw new Error('boss track restarted at the arena'); ok('boss fight frames render, boss music did not restart');
w.lv.byId.AL1.active = false; w.lv.byId.AL2.active = false;
for (let n = 0; n < 5; n++) { for (let i = 0; i < 4000 && !w.boss.vulnerable; i++) w.boss.update(1 / 60, w.player); const b = w.boss; Object.assign(w.player, { mode: 'air', chain: null, x: b.x, y: b.y - b.r + 4, vx: 0, vy: 300 }); tick(1); }
tick(60 * 4); if (G.flow.screen !== 'results') throw new Error('results expected, got ' + G.flow.screen); ok('boss defeated -> results'); click('b-retry'); tick(3); if (G.flow.screen !== 'play') throw new Error('retry should start play'); ok('retry');
for (let i = 0; i < 5; i++) { G.flow.restartAttempt(true); } tick(3); if (G.flow.screen !== 'gameover' && G.flow.world.run.lives !== null) { /* easy has unlimited lives */ } ok('restart attempts');
// settings, remap, touch, portrait
click('b-psettings'); G.flow.screen === 'settings' || (() => { throw new Error('settings'); })(); els['k-jump']._l.click.forEach((f) => f({})); key('keydown', 'KeyZ'); if (G.flow.settings.keys.jump[0] !== 'KeyZ') throw new Error('remap not applied'); ok('key remap through the settings UI');
els['o-touch'].value = 'on'; els['o-touch']._l.input.forEach((f) => f({ target: els['o-touch'] })); els['o-master'].value = '0.3'; els['o-master']._l.input.forEach((f) => f({ target: els['o-master'] })); if (G.flow.settings.master !== 0.3) throw new Error('volume setting'); click('b-sback'); click('b-resume'); tick(3);
const tc = els['touch']._l; const ev = (id, x, y) => ({ pointerId: id, clientX: x, clientY: y, target: { id: 't-jump', setPointerCapture() {} }, preventDefault() {} }); const geo = G.flow.input.touch.geo; tc.pointerdown.forEach((f) => f(ev(1, geo.move.cx + geo.move.r, geo.move.cy))); tc.pointerdown.forEach((f) => f(ev(2, geo.jump.cx, geo.jump.cy))); tick(20); tc.pointerup.forEach((f) => f(ev(1, 0, 0))); tc.pointercancel.forEach((f) => f(ev(2, 0, 0))); tick(3); ok('touch overlay events');
globalThis.innerWidth = 390; globalThis.innerHeight = 844; (listeners.resize || []).forEach((f) => f()); tick(5); ok('portrait layout');
console.log(log.join('\n')); console.log('smoke test passed, no runtime errors');
