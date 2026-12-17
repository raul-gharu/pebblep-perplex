import { Flow, INTRO } from './flow.js';
import { KeyboardInput, CombinedInput, remapKey, DEFAULT_KEYS, ACTIONS } from './input.js';
import { TouchInput, computeGeometry } from './touch.js';
import { GamepadInput } from './gamepad.js';
import { createBrowserAudio } from './audio.js';
import { musicFor, snapshot as audioSnapshot, sfxFor } from './audioDirector.js';

const $ = (id) => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d'), hud = $('hud');
const json = await (await fetch('data/frostfall.level.json')).json();
let storage; try { storage = window.localStorage; storage.getItem('probe'); } catch { storage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() {} }; }
const kb = new KeyboardInput(); kb.attach(window); const touch = new TouchInput(), pad = new GamepadInput(); const input = new CombinedInput(kb, touch, pad);
const flow = new Flow(json, storage, input);
const A = json.triggers.arena; let cam = { x: 0, y: 0 }, shown = '', toast = '', toastT = 0, confirmYes = null, capturing = null, touchSeen = false, quality = 'high', fpsEma = 60, lowT = 0, highT = 0;

// ---------- audio (created after the first user gesture, as browsers require) ----------
let audio = null, audioState = 'idle', lastMusic = null, prevSnap = null, prevWorld = null, suspended = false;
function applyVolumes() { if (audio) audio.setVolumes({ master: flow.settings.master, music: flow.settings.music, sfx: flow.settings.sfx, mute: flow.settings.mute }); }
async function unlockAudio() {
  if (audioState === 'ready') { if (suspended === false && audio) audio.resume(); return; } if (audioState !== 'idle') return; audioState = 'loading';
  try { audio = await createBrowserAudio(); audioState = audio ? 'ready' : 'none'; applyVolumes(); } catch { audio = null; audioState = 'none'; }
}
for (const t of ['pointerdown', 'keydown', 'touchstart']) addEventListener(t, unlockAudio, { passive: true });
document.addEventListener('click', (e) => { const b = e.target && e.target.closest && e.target.closest('button'); if (b && audio && flow.screen !== 'pause') audio.playSfx(/back|-no$|b-no|cancel/.test(b.id) ? 'cancel' : 'confirm'); });

// ---------- screens ----------
const SCREENS = ['title', 'difficulty', 'intro', 'dialogue', 'pause', 'settings', 'help', 'confirm', 'results', 'gameover'];
function show(name) { for (const s of SCREENS) $('s-' + s).classList.toggle('on', s === name); const first = document.querySelector('#s-' + name + ' button, #s-' + name + ' input'); if (first && name !== 'play') first.focus(); }
const keyLabel = (c) => ({ Space: 'Space', ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift' }[c] || c.replace(/^Key|^Digit/, ''));
function refreshKeys() { for (const a of ACTIONS) { const b = $('k-' + a); if (b) b.textContent = a[0].toUpperCase() + a.slice(1) + ': ' + flow.settings.keys[a].map(keyLabel).join(' / '); } }
function sync() {
  const s = confirmYes ? 'confirm' : flow.screen === 'play' ? null : flow.screen; const key = s + '|' + flow.pauseReason; if (key === shown) return; shown = key;
  if (s === 'title') $('b-continue').style.display = flow.hasContinue() ? 'block' : 'none';
  if (s === 'pause') $('pauseTitle').textContent = flow.pauseReason === 'continue' ? 'Welcome back - ready?' : flow.pauseReason === 'blur' ? 'Paused (window lost focus)' : 'Paused';
  if (s === 'intro') $('b-skip').style.display = flow.sm.introSeen ? 'block' : 'none';
  if (s === 'results') { const r = flow.world.run, sec = Math.floor(r.time); $('resBody').textContent = 'Time ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') + '   Score ' + r.score + '   Pebbles ' + r.pebbles; }
  if (s === 'settings') { const S = flow.settings; $('o-reduced').checked = S.reducedMotion; $('o-toggle').checked = S.toggleSlide; $('o-contrast').checked = S.highContrast; $('o-master').value = S.master; $('o-music').value = S.music; $('o-sfx').value = S.sfx; $('o-mute').checked = S.mute;
    $('o-touch').value = S.touchControls; $('o-layout').value = S.touchLayout; $('o-left').checked = S.leftHanded; $('o-tsize').value = S.touchSize; $('o-topacity').value = S.touchOpacity; $('o-quality').value = S.quality; $('keyMsg').textContent = ''; refreshKeys(); }
  show(s); $('hud').style.display = 'none';
  const warn = flow.storageWarning; $('warn').style.display = warn ? 'block' : 'none'; $('warn').textContent = warn || '';
}
function ask(msg, yes) { $('cMsg').textContent = msg; confirmYes = yes; shown = ''; }
const on = (id, fn) => $(id).addEventListener('click', fn);
on('b-continue', () => { flow.continueRun(); });
on('b-new', () => { flow.screen = 'difficulty'; });
on('b-diffback', () => { flow.screen = 'title'; });
const choose = (m) => { const r = flow.chooseMode(m); if (r.needsConfirm) { ask(r.message, () => flow.chooseMode(m, true)); } };
on('b-std', () => choose('standard')); on('b-easy', () => choose('easy'));
on('b-settings', () => flow.openSettings()); on('b-psettings', () => flow.openSettings()); on('b-sback', () => { capturing = null; flow.closeSettings(); });
on('b-help', () => { flow.prevScreen = 'title'; flow.screen = 'help'; }); on('b-hback', () => { flow.screen = 'title'; });
on('b-intropause', () => { if (flow.introPaused) { flow.resume(); $('b-intropause').textContent = 'Pause'; } else { flow.pause(); $('b-intropause').textContent = 'Resume'; } });
on('b-skip', () => flow.skipIntro());
on('b-dlg', () => flow.confirmDialogue());
on('b-resume', () => flow.resume());
on('b-restart', () => { const r = flow.restartAttempt(); if (r.needsConfirm) ask(r.message, () => flow.restartAttempt(true)); });
on('b-title', () => { const r = flow.toTitle(); if (r.needsConfirm) ask(r.message, () => flow.toTitle(true)); });
on('b-yes', () => { const f = confirmYes; confirmYes = null; shown = ''; f && f(); }); on('b-no', () => { confirmYes = null; shown = ''; });
on('b-retry', () => flow.retry()); on('b-rtitle', () => flow.toTitle()); on('b-grestart', () => flow.retry()); on('b-gtitle', () => flow.toTitle());
const chk = (id, key) => $(id).addEventListener('change', (e) => { flow.setSetting(key, e.target.checked); layoutTouch(); });
const val = (id, key, num) => $(id).addEventListener('input', (e) => { flow.setSetting(key, num ? Number(e.target.value) : e.target.value); applyVolumes(); layoutTouch(); });
chk('o-reduced', 'reducedMotion'); chk('o-toggle', 'toggleSlide'); chk('o-contrast', 'highContrast'); chk('o-mute', 'mute'); chk('o-left', 'leftHanded');
val('o-master', 'master', true); val('o-music', 'music', true); val('o-sfx', 'sfx', true); val('o-touch', 'touchControls'); val('o-layout', 'touchLayout'); val('o-tsize', 'touchSize', true); val('o-topacity', 'touchOpacity', true); val('o-quality', 'quality');
for (const a of ACTIONS) $('k-' + a).addEventListener('click', () => { capturing = a; $('k-' + a).textContent = 'Press a key... (Esc cancels)'; $('keyMsg').textContent = ''; });
on('b-keyreset', () => { flow.setSetting('keys', JSON.parse(JSON.stringify(DEFAULT_KEYS))); refreshKeys(); $('keyMsg').textContent = 'Controls reset to defaults.'; });

addEventListener('keydown', (e) => {
  if (capturing) {                                    // key-remap capture mode swallows the next key
    e.preventDefault(); const a = capturing; capturing = null; kb.clear();
    if (e.code !== 'Escape') { const r = remapKey(flow.settings.keys, a, e.code); if (r.ok) { flow.setSetting('keys', r.keys); $('keyMsg').textContent = r.swapped ? keyLabel(e.code) + ' was used by ' + r.swapped + ', so the two were swapped.' : 'Saved.'; } else $('keyMsg').textContent = r.error; }
    refreshKeys(); return;
  }
  const sc = flow.screen;
  if (sc === 'play') { if (e.code === 'Escape' || e.code === 'KeyP') flow.pause('user'); return; }
  if (sc === 'pause' && (e.code === 'Escape' || e.code === 'KeyP') && !confirmYes) { flow.resume(); return; }
  if (sc === 'dialogue' && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); flow.confirmDialogue(); return; }
  if (sc === 'settings' && e.code === 'Escape') flow.closeSettings();
  if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { const btns = [...document.querySelectorAll('.screen.on button, .screen.on input, .screen.on select')]; if (!btns.length) return; const i = btns.indexOf(document.activeElement); if (document.activeElement && document.activeElement.type === 'range') return; const n = (i + (e.code === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length; btns[n].focus(); e.preventDefault(); }
});
const auto = () => { flow.pause('blur'); touch.clear(); }; addEventListener('blur', auto); document.addEventListener('visibilitychange', () => document.hidden && auto());
addEventListener('pagehide', () => { if (flow.world && flow.screen === 'play') flow.pause('blur'); });

// ---------- layout and touch controls ----------
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const touchOn = () => flow.settings.touchControls === 'on' || (flow.settings.touchControls === 'auto' && (coarse || touchSeen));
let portrait = false;
function resize() {
  portrait = innerHeight > innerWidth; cv.style.imageRendering = 'pixelated';
  if (portrait) { cv.width = 848; cv.height = Math.round(848 * 0.6); cv.style.width = innerWidth + 'px'; cv.style.height = Math.round(innerWidth * 0.6) + 'px'; } else { cv.width = innerWidth; cv.height = innerHeight; cv.style.width = ''; cv.style.height = ''; }
  layoutTouch();
}
function place(el, c, extra = '') { el.style.left = Math.round(c.cx - c.r) + 'px'; el.style.top = Math.round(c.cy - c.r) + 'px'; el.style.width = Math.round(c.r * 2) + 'px'; el.style.height = Math.round(c.r * 2) + 'px'; if (extra) el.className = extra; }
function layoutTouch() {
  const S = flow.settings; touch.setLayout(S.touchLayout); const g = computeGeometry({ w: innerWidth, h: innerHeight, portrait, canvasH: portrait ? Math.round(innerWidth * 0.6) : innerHeight, leftHanded: S.leftHanded, size: S.touchSize, layout: S.touchLayout }); touch.setGeometry(g);
  place($('t-move'), g.move, 'tbtn ' + (S.touchLayout === 'joystick' ? 'joy' : 'dpad')); place($('t-jump'), g.jump, 'tbtn act'); place($('t-slide'), g.slide, 'tbtn act'); $('touch').style.opacity = S.touchOpacity;
  const pp = $('t-pause'); pp.style.left = (innerWidth - 56) + 'px'; pp.style.top = '8px';
}
function paintTouch() {
  const show = touchOn() && ['play'].includes(flow.screen); $('touch').style.display = show ? 'block' : 'none'; if (!show) return;
  const t = touch.thumb(); const th = $('t-thumb'); th.style.transform = 'translate(' + Math.round(t.x) + 'px,' + Math.round(t.y) + 'px)'; th.style.display = flow.settings.touchLayout === 'joystick' ? 'block' : 'none';
  $('t-move').classList.toggle('on', touch.vec.x !== 0 || touch.vec.y !== 0); $('t-jump').classList.toggle('on', touch.held.jump); $('t-slide').classList.toggle('on', touch.held.slide);
}
const tp = $('touch');
tp.addEventListener('pointerdown', (e) => { touchSeen = true; if (e.target && e.target.id === 't-pause') { flow.pause('user'); e.preventDefault(); return; } if (touch.down(e.pointerId, e.clientX, e.clientY)) { try { tp.setPointerCapture(e.pointerId); } catch { /* ignore */ } e.preventDefault(); } });
tp.addEventListener('pointermove', (e) => { touch.move(e.pointerId, e.clientX, e.clientY); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) tp.addEventListener(t, (e) => touch.up(e.pointerId));
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') touchSeen = true; });
addEventListener('resize', resize); addEventListener('orientationchange', resize); resize();

// ---------- drawing (original pixel art from assets/, generated by tools/gen_assets.py) ----------
import { loadArt } from './art.js';
import { Animator, Scarf } from './anim.js';
const art = await loadArt();
const animator = new Animator(art.meta.anims), scarf = new Scarf(6); let faceLocal = 1;
const lerp = (a, b, t) => a + (b - a) * t, hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => 'rgb(' + hex(a).map((v, i) => Math.round(lerp(v, hex(b)[i], t))).join(',') + ')';
function progress(x) { const m = json.timeOfDay; for (let i = 1; i < m.length; i++) if (x <= m[i].x) return lerp(m[i - 1].t, m[i].t, (x - m[i - 1].x) / (m[i].x - m[i - 1].x)); return 1; }
let SC = 2; const S = (x, y) => [Math.round((x - cam.x) * SC + cv.width / 2), Math.round((y - cam.y) * SC + cv.height / 2)];
const CAP = { snow: '#F3FAFC', ice: '#E9FAFF', rock: '#8AA0B3' };

function drawBackground(t, rm, now) {
  const g = ctx.createLinearGradient(0, 0, 0, cv.height); g.addColorStop(0, mix('#72C9ED', '#6a5a9c', t)); g.addColorStop(0.7, mix('#B8E7F5', '#E3A44A', t)); g.addColorStop(1, mix('#B8E7F5', '#D591BE', t)); ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.imageSmoothingEnabled = false; const sx = cv.width * 0.72, sy = cv.height * (0.22 + 0.34 * t), sr = 20 * SC;      // sun sinks with progress (not wall-clock time)
  ctx.fillStyle = mix('#FFF4B0', '#FF9A55', t); ctx.beginPath(); ctx.arc(Math.round(sx), Math.round(sy), sr, 0, 7); ctx.fill();
  const layers = [['cloud', 0.08, 0.10, 0.04, 0], ['far', 0.22, 0.26, 0.36, 140], ['mid', 0.4, 0.45, 0.44, 150], ['near', 0.62, 0.66, 0.52, 150]].filter(([L]) => quality === 'high' || (quality === 'medium' && L !== 'cloud') || (quality === 'low' && (L === 'far' || L === 'near')));
  for (const [L, fx, fy, frac, ridgeY] of layers) {
    const w = 512 * SC, off = -((cam.x * fx * SC + (L === 'cloud' && !rm ? now * 0.01 * SC : 0)) % w), y = Math.round(cv.height * frac - ridgeY * SC + (300 - cam.y) * SC * fy * 0.25);
    for (const [tag, a] of [['day', 1 - t], ['dusk', t]]) { if (a <= 0.01) continue; ctx.globalAlpha = a; const im = art.bg[L + '_' + tag]; for (let x = off - w; x < cv.width + w; x += w) ctx.drawImage(im, 0, 0, 512, im.height, Math.round(x), y, w, im.height * SC); }
    ctx.globalAlpha = 1;
    if (L !== 'cloud') { ctx.fillStyle = L === 'far' ? mix('#7FA9C9', '#7a6a9c', t) : L === 'mid' ? mix('#4E91B5', '#5a4a86', t) : mix('#2F6F95', '#3a3566', t); ctx.fillRect(0, y + 200 * SC - 2, cv.width, cv.height); }
  }
}
function drawTerrain(w, x0, x1, now) {
  const D = 40; ctx.lineCap = 'butt'; const pt = (p) => S(p.x, p.y); const origin = S(0, 0);
  for (const ch of w.lv.world.chains) {
    if (ch.active === false) continue; const pts = ch.pts; const cracking = w.collapse.list.find((q) => q.chain === ch && q.state === 'cracking');
    for (let i = 0; i < ch.len.length; i++) {
      const a = pts[i], b = pts[i + 1]; if (Math.max(a.x, b.x) < x0 || Math.min(a.x, b.x) > x1) continue; const mat = ch.mat[i];
      const [ax, ay] = pt(a), [bx, by] = pt(b), nx = ch.nx[i] * D * SC, ny = ch.ny[i] * D * SC;
      const kind = ch.meta.collapse ? (cracking ? 'cracked' : 'ice') : mat; const pat = art.pattern(ctx, kind, SC);
      if (pat && pat.setTransform && typeof DOMMatrix !== 'undefined') pat.setTransform(new DOMMatrix([1, 0, 0, 1, origin[0], origin[1]])); ctx.fillStyle = pat || '#8a8f99';
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(bx - nx, by - ny); ctx.lineTo(ax - nx, ay - ny); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(18,30,48,' + (flow.settings.highContrast ? 0.95 : 0.55) + ')'; ctx.lineWidth = SC * (flow.settings.highContrast ? 2 : 1); ctx.beginPath(); ctx.moveTo(ax - nx, ay - ny); ctx.lineTo(bx - nx, by - ny); ctx.stroke();
      ctx.strokeStyle = CAP[mat]; ctx.lineWidth = 3 * SC; ctx.beginPath(); ctx.moveTo(ax, ay + SC); ctx.lineTo(bx, by + SC); ctx.stroke();
      ctx.strokeStyle = 'rgba(18,30,48,.45)'; ctx.lineWidth = SC; ctx.beginPath(); ctx.moveTo(ax, ay + 3 * SC); ctx.lineTo(bx, by + 3 * SC); ctx.stroke();
    }
  }
}
function drawWorld(now) {
  const w = flow.world, pl = w.player, r = w.run, rm = flow.settings.reducedMotion || quality === 'low', t = progress(pl.x), dtR = 1 / 60;
  SC = Math.max(2, Math.min(4, Math.floor(cv.height / 240))); drawBackground(t, rm, now);
  const x0 = cam.x - cv.width / 2 / SC - 80, x1 = cam.x + cv.width / 2 / SC + 80; ctx.imageSmoothingEnabled = false;
  for (const wt of json.water) { if (wt.x + wt.w < x0 || wt.x > x1) continue; const [x, y] = S(wt.x, wt.y); ctx.fillStyle = 'rgba(21,63,113,0.5)'; ctx.fillRect(x, y, wt.w * SC, wt.h * SC);
    ctx.fillStyle = 'rgba(115,217,215,0.9)'; const ph = rm ? 0 : Math.floor(now / 160); for (let k = 0; k < wt.w; k += 12) ctx.fillRect(x + (k + ((ph + k) % 3) * 2) * SC, y, 6 * SC, 2 * SC); ctx.fillStyle = 'rgba(115,217,215,0.18)'; ctx.fillRect(x, y + 2 * SC, wt.w * SC, 10 * SC); }
  drawTerrain(w, x0, x1, now);
  for (const c of json.checkpoints) { const [x, y] = S(c.x, c.y1); art.draw(ctx, 'flag_' + (r.checkpoints.has(c.id) ? 'on' : 'off') + '_' + (rm ? 0 : Math.floor(now / 140) % 4), x, y, { scale: SC }); }
  json.gems.forEach((gm, i) => { if (!w.gemsLeft.has(gm.id) || gm.x < x0 || gm.x > x1) return; const [x, y] = S(gm.x, gm.y); const col = gm.route === 'secret' ? 'lav' : ['teal', 'amber', 'lav', 'coral'][i % 4]; art.draw(ctx, 'gem_' + col + '_' + (rm ? 0 : (Math.floor(now / 130) + i) % 4), x, y, { scale: SC }); });
  for (const h of json.health) if (w.healthLeft.has(h.id)) { const [x, y] = S(h.x, h.y + (rm ? 0 : Math.round(Math.sin(now / 300) * 2))); art.draw(ctx, 'heart_full', x, y, { scale: SC }); }
  for (const h of w.hazards) {
    if (h.type === 'spikes') { for (let k = 0; k < 4; k++) { const [x, y] = S(h.def.x + k * 15 + 8, h.def.y + h.def.h); art.draw(ctx, 'spikes', x, y, { scale: SC }); } }
    else if (h.type === 'crusher') { const d = h.def, down = h.state === 'down' || h.state === 'hold', bottom = down ? d.floorY : d.floorY - 140 + (h.state === 'rise' ? 70 : 0); const [x, y] = S(d.x + (h.shake || 0), bottom);
      for (let k = 1; k < 14; k++) art.draw(ctx, 'crusher_shaft', x, y - 30 * SC - k * 16 * SC + 16 * SC, { scale: SC }); art.draw(ctx, 'crusher_head', x, y, { scale: SC });
      if (h.state === 'warn' && !rm && Math.floor(now / 90) % 2) { ctx.fillStyle = 'rgba(214,56,69,.55)'; ctx.fillRect(x - 32 * SC, S(0, d.floorY)[1] - 3 * SC, 64 * SC, 3 * SC); } }
    else if (h.state !== 'shattered') { const [x, y] = S(h.x + (h.shake || 0), h.y); art.draw(ctx, 'icicle', x, y, { scale: SC }); } }
  for (const e of w.enemies) { if (!e.active) continue; const [x, y] = S(e.x, e.y); let nm, fl = e.dir || 1, piv = 0;
    if (e.type === 'frostbot') { nm = e.state === 'warn' ? 'frostbot_warn_0' : e.state === 'attack' ? 'frostbot_attack_0' : 'frostbot_move_' + (rm ? 0 : Math.floor(now / 200) % 2); art.draw(ctx, nm, x, S(0, e.y + e.r)[1], { scale: SC, flip: fl }); }
    else if (e.type === 'snowhopper') { nm = e.state === 'warn' ? 'snowhopper_crouch' : e.state === 'attack' ? 'snowhopper_air' : 'snowhopper_idle'; art.draw(ctx, nm, x, S(0, e.y + e.r + 4 + 0)[1], { scale: SC, flip: fl }); }
    else { nm = e.state === 'warn' ? 'aquabot_warn_0' : e.state === 'attack' ? 'aquabot_attack_0' : 'aquabot_swim_' + (rm ? 0 : Math.floor(now / 220) % 2); art.draw(ctx, nm, x, y, { scale: SC, flip: e.dash && e.dash.x < 0 ? -1 : 1 }); } }
  const ch = w.chase; if (ch) {
    const [vx, vy] = S(ch.vehicle.x, ch.vehicle.y); art.draw(ctx, 'blubber_hover_' + (rm ? 0 : Math.floor(now / 120) % 2), vx, vy, { scale: SC });
    for (const m of ch.marks) { const [mx, my] = S(m.x, A.floorY); ctx.strokeStyle = 'rgba(214,56,69,' + (0.4 + 0.5 * (m.t / m.life)) + ')'; ctx.lineWidth = 2 * SC; ctx.beginPath(); ctx.ellipse(mx, my, 22 * SC * (0.5 + m.t / m.life), 5 * SC, 0, 0, 7); ctx.stroke(); }
    for (const b of ch.balls) { const [bx, by] = S(b.x, b.y); art.draw(ctx, 'snowball', bx, by, { scale: SC }); } }
  const bs = w.boss; if (bs) {
    const [bx, by] = S(bs.x, bs.y); const st = bs.state, nm = st === 'exposed' ? 'exposed' : st === 'hurt' ? 'hurt' : st === 'defeat' ? 'defeat' : (st === 'tell' || st === 'attack' || st === 'slam') ? 'tell' : 'hover';
    const flash = !rm && (st === 'tell' || st === 'fire') && Math.floor(now / 100) % 2; art.draw(ctx, 'blubber_' + nm + '_' + (rm ? 0 : Math.floor(now / 120) % 2), bx, by, { scale: SC, flip: pl.x < bs.x ? -1 : 1, alpha: flash ? 0.7 : 1 });
    if (st === 'tell' && bs.pattern === 2) { const [sx, sy] = S(bs.x, A.floorY); ctx.strokeStyle = 'rgba(214,56,69,.8)'; ctx.lineWidth = 2 * SC; ctx.beginPath(); ctx.ellipse(sx, sy, 28 * SC, 6 * SC, 0, 0, 7); ctx.stroke(); }
    if (st === 'exposed') art.text(ctx, 'WEAK SPOT', bx - art.textWidth('WEAK SPOT', 2) / 2, by - bs.r * SC - 22, 2, '#FFD23F');
    for (const b of bs.balls) { const [x, y] = S(b.x, b.y); art.draw(ctx, 'snowball', x, y, { scale: SC }); }
    for (const wv of bs.waves) { const [x, y] = S(wv.x, A.floorY); ctx.fillStyle = '#ff7a7a'; ctx.fillRect(x - 5 * SC, y - 24 * SC, 10 * SC, 24 * SC); ctx.fillStyle = '#fff'; ctx.fillRect(x - 5 * SC, y - 24 * SC, 10 * SC, 2 * SC); } }
  drawPlayer(w, now, rm);
  drawHud(r, w);
  if (toastT > 0) { const tw = art.textWidth(toast.toUpperCase(), 2) + 16; ctx.fillStyle = 'rgba(18,30,48,.7)'; ctx.fillRect(Math.round(cv.width / 2 - tw / 2), 70, tw, 30); art.text(ctx, toast, Math.round(cv.width / 2 - tw / 2 + 8), 77, 2, '#FFE9A0'); }
}
function drawPlayer(w, now, rm) {
  const pl = w.player, r = w.run, victory = r.completed; const sp = pl.mode === 'ground' ? pl.v : pl.vx;
  if (pl.mode === 'ground') { if (Math.abs(pl.v) > 15) faceLocal = pl.v >= 0 ? 1 : -1; } else if (Math.abs(pl.vx) > 20) faceLocal = pl.vx > 0 ? 1 : -1; else faceLocal = pl.facing || 1;
  const name = animator.update(1 / 60, pl, r, victory, rm); let ang = 0; if (pl.mode === 'ground') { const c = pl.chain, i = c.locate(pl.s); ang = Math.atan2(c.ty[i], c.tx[i]); if (Math.abs(ang) < 0.04) ang = 0; }
  const [px, py] = S(pl.x, pl.y), inv = r.invuln > 0 && !rm && r.invuln <= 1.6 && Math.floor(now / 80) % 2;
  const nk = { idle: 24, run: 25, jump: 24, fall: 24, slide: 14, dive: 22, swim: 14, hurt: 25, victory: 24 }[animator.name] || 24, d = 46 - nk;   // neck height above the feet pivot
  const neckX = pl.x + d * Math.sin(ang), neckY = pl.y - d * Math.cos(ang);
  scarf.update(1 / 60, neckX, neckY, pl.vx, pl.vy, faceLocal, pl.mode === 'swim', rm);
  if (inv) return;
  for (let i = 1; i < scarf.p.length; i++) { const [sx, sy] = S(scarf.p[i].x, scarf.p[i].y); const sz = Math.max(2, 4 - Math.floor(i / 3)) * SC; ctx.fillStyle = i % 2 ? '#D63845' : '#F05257'; ctx.fillRect(sx - sz / 2, sy - sz / 2, sz, sz); }
  art.draw(ctx, name, px, py, { scale: SC, flip: faceLocal, rot: ang });
}
function drawHud(r, w) {
  const u = SC >= 3 ? 3 : 2, x0 = 12, y0 = 12; ctx.fillStyle = 'rgba(18,30,48,.55)'; ctx.fillRect(x0 - 6, y0 - 6, Math.max(300, r.D.maxHearts * 18 * u + 40) + 100, 40 * u + 8);
  for (let i = 0; i < r.D.maxHearts; i++) art.draw(ctx, i < r.hearts ? 'heart_full' : 'heart_empty', x0 + 8 * u + i * 17 * u, y0 + 8 * u, { scale: u });
  const y1 = y0 + 20 * u; art.draw(ctx, 'life_icon', x0 + 8 * u, y1 + 8 * u, { scale: u }); art.text(ctx, 'X' + (r.lives === null ? 'INF' : r.lives), x0 + 18 * u, y1 + 2 * u, u);
  art.draw(ctx, 'gem_teal_0', x0 + 8 * u + 70 * u, y1 + 8 * u, { scale: u }); art.text(ctx, 'X' + r.pebbles, x0 + 18 * u + 70 * u, y1 + 2 * u, u);
  const sec = Math.floor(r.time); art.text(ctx, String(r.score).padStart(6, '0') + '  ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'), x0 + 4 * u + 150 * u, y0 + 2 * u, u);
  art.text(ctx, r.difficulty === 'easy' ? 'EASY' : 'STANDARD', x0 + 4 * u + 150 * u, y1 + 2 * u, u, '#B8E7F5');
  if (r.phase === 'boss' || r.phase === 'results' && r.completed) { const bw = 5 * 16 * u; const bx = cv.width - bw - 24; art.text(ctx, 'BLUBBER', bx, 14, u, '#FFE9A0'); for (let i = 0; i < 5; i++) { ctx.fillStyle = i < 5 - r.bossHits ? '#D63845' : '#28384C'; ctx.fillRect(bx + i * 16 * u, 14 + 9 * u, 14 * u, 6 * u); } }
  else if (r.phase === 'chase') art.text(ctx, 'CHASE!', cv.width - 120 * u / 2 - 40, 14, u, '#FFE9A0');
}
function drawIntro() {
  const i = flow.introIndex, t = flow.introT, u = Math.max(4, Math.floor(cv.height / 90)); const tint = [0.55, 0.8, 0.8, 1][i];
  const g = ctx.createLinearGradient(0, 0, 0, cv.height); g.addColorStop(0, mix('#72C9ED', '#6a5a9c', tint)); g.addColorStop(1, mix('#B8E7F5', '#E3A44A', tint)); ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.imageSmoothingEnabled = false; const bgs = ['far', 'mid', 'near'], base = [0.38, 0.5, 0.6];
  bgs.forEach((L, k) => { for (const [tag, a] of [['day', 1 - tint], ['dusk', tint]]) { if (a <= 0.01) continue; ctx.globalAlpha = a; const im = art.bg[L + '_' + tag], w = 512 * u / 2; for (let x = -((t * 6 * (k + 1)) % w); x < cv.width; x += w) ctx.drawImage(im, 0, 0, 512, im.height, Math.round(x), Math.round(cv.height * base[k]), w, im.height * u / 2); } ctx.globalAlpha = 1; });
  ctx.fillStyle = mix('#2F6F95', '#3a3566', tint); ctx.fillRect(0, Math.round(cv.height * 0.6 + 200 * u / 2 - 2), cv.width, cv.height); const gy = Math.round(cv.height * 0.8);
  ctx.fillStyle = '#F3FAFC'; ctx.fillRect(0, gy, cv.width, cv.height - gy); ctx.fillStyle = '#B8E7F5'; ctx.fillRect(0, gy + u, cv.width, 2 * u);
  const px = Math.round(cv.width * (i === 3 ? 0.3 + Math.min(1, (t - 14) / 3.5) * 0.5 : 0.3));
  art.draw(ctx, i === 3 ? 'pebble_run_' + (Math.floor(t * 10) % 6) : 'pebble_idle_' + (Math.floor(t * 3) % 4), px, gy, { scale: u });
  if (i >= 1 && i <= 2) { const bx = cv.width * 0.72 + Math.sin(t * 2) * 8, by = cv.height * 0.32; art.draw(ctx, 'blubber_hover_' + (Math.floor(t * 8) % 2), bx, by, { scale: u, flip: -1 });
    if (i === 1) for (let k = 0; k < 7; k++) { const f = ((t * 0.5 + k / 7) % 1); art.draw(ctx, 'gem_' + ['teal', 'amber', 'lav', 'coral'][k % 4] + '_' + (Math.floor(t * 8 + k) % 4), cv.width * 0.45 + f * (bx - cv.width * 0.45), gy - 6 * u - f * (gy - by - 6 * u) + Math.sin(f * 6) * 4 * u, { scale: u, alpha: 1 - f * 0.4 }); } }
  const s = INTRO[i]; $('introWho').textContent = s.who; $('introText').textContent = s.text; $('introDots').textContent = 'Scene ' + (i + 1) + ' of ' + INTRO.length;
}
let last = performance.now();
function adaptQuality(dt) {
  const q = flow.settings.quality; if (q !== 'auto') { quality = q; return; } fpsEma = fpsEma * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05;
  if (fpsEma < 45) { lowT += dt; highT = 0; } else if (fpsEma > 57) { highT += dt; lowT = 0; } else { lowT = highT = 0; }
  if (lowT > 3 && quality !== 'low') { quality = quality === 'high' ? 'medium' : 'low'; lowT = 0; } if (highT > 8 && quality !== 'high') { quality = quality === 'low' ? 'medium' : 'high'; highT = 0; }   // hysteresis: drop after 3 s slow, rise after 8 s fast
}
function audioFrame(dt) {
  if (!audio) return; const want = musicFor(flow); if (want !== lastMusic) { lastMusic = want; audio.playMusic(want, { fade: want === 'victory' || want === 'gameover' ? 0.05 : 0.6 }); }
  const frozen = flow.screen === 'pause' || (flow.screen === 'intro' && flow.introPaused) || document.hidden; if (frozen && !suspended) { suspended = true; audio.suspend(); } else if (!frozen && suspended) { suspended = false; audio.resume(); }
  if (flow.screen !== 'play' || !flow.world) { prevSnap = null; audio.stopLoop('slide'); return; }
  const w = flow.world; if (w !== prevWorld) { prevWorld = w; prevSnap = null; }
  const cur = audioSnapshot(w), r = sfxFor(prevSnap, cur, w.events, { crusherX: w.hazards.filter((h) => h.type === 'crusher').map((h) => h.def.x) }); prevSnap = cur;
  for (const id of r.play) audio.playSfx(id); if (r.slide === 'start') audio.startLoop('slide', 'slide', 0.45); else if (r.slide === 'stop') audio.stopLoop('slide');
  if (w.events.some((e) => e.type === 'death')) { audio.stopLoop('slide'); prevSnap = null; }
}
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.25); last = now; adaptQuality(dt);
  if (flow.screen !== 'play') pad.snapshot(); if (pad.takeStart()) { if (flow.screen === 'play') flow.pause('user'); else if (flow.screen === 'pause') flow.resume(); }
  if (flow.screen === 'intro') flow.update(dt); else if (flow.screen === 'play') { flow.update(dt); for (const e of flow.world.events) { if (e.type === 'checkpoint') { toast = 'Checkpoint!'; toastT = 2; } else if (e.type === 'extraLife') { toast = 'Extra life!'; toastT = 2; } else if (e.type === 'health') { toast = '+1 heart'; toastT = 2; } else if (e.type === 'phase' && e.phase === 'chase') { toast = 'Chase! Keep moving!'; toastT = 2.5; } else if (e.type === 'bossHit') { toast = 'Hit! ' + e.hits + '/5'; toastT = 1.5; } } }
  audioFrame(dt); toastT = Math.max(0, toastT - dt); sync(); paintTouch();
  if (flow.screen === 'intro') drawIntro();
  else if (flow.world && flow.screen !== 'title' && flow.screen !== 'difficulty' && flow.screen !== 'help') {
    const w = flow.world, pl = w.player; let tx = pl.x + Math.max(-100, Math.min(100, pl.vx * 0.18)), ty = pl.y - 40;
    if (w.boss) { const half = cv.width / 2 / SC; tx = Math.min(Math.max(pl.x, A.left + half), A.right - half); if (A.right - A.left < half * 2) tx = (A.left + A.right) / 2; }
    cam.x += (tx - cam.x) * 0.12; cam.y += (ty - cam.y) * 0.08; drawWorld(now);
  } else { const g = ctx.createLinearGradient(0, 0, 0, cv.height); g.addColorStop(0, '#72C9ED'); g.addColorStop(1, '#10243a'); ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__game = { flow, get audio() { return audio; }, get quality() { return quality; } };
