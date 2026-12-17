import { PHYS } from './config.js';
import { Controller, FixedStepper } from './controller.js';
import { buildLab } from './labLevel.js';
import { KeyboardInput } from './input.js';

const lab = buildLab(); const cv = document.getElementById('c'), ctx = cv.getContext('2d'), hud = document.getElementById('hud');
const input = new KeyboardInput(); input.attach(window);
const MAT = { snow: '#e6f3fa', ice: '#7fd6f0', rock: '#8a8f99', ideal: '#fff' };
let sim, stepper, preset = lab.presets[0], paused = false, overlay = true, cam = { x: 0, y: 0 }, fps = 0, last = performance.now(), stepOnce = false;

function spawn(p) {
  preset = p;
  if (p.kind === 'ground') sim = Controller.onChain(lab.world, lab.byId[p.chain], p.s, p.v);
  else if (p.kind === 'swim') sim = Controller.swimming(lab.world, p.x, p.y, 0, 0);
  else sim = Controller.inAir(lab.world, p.x, p.y, p.vx, p.vy);
  stepper = new FixedStepper(sim, () => input.snapshot()); stepper.clear(); input.clear();
  cam.x = sim.x; cam.y = sim.y;
}
spawn(preset);

addEventListener('keydown', (e) => {
  const pr = lab.presets.find((q) => q.key === e.key);
  if (pr) spawn(pr);
  else if (e.code === 'KeyR') spawn(preset);
  else if (e.code === 'KeyP') { paused = !paused; stepper.clear(); }
  else if (e.code === 'Period' && paused) stepOnce = true;
  else if (e.code === 'F1') { overlay = !overlay; e.preventDefault(); }
});
const pause = () => { paused = true; stepper.clear(); input.clear(); };
addEventListener('blur', pause); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

function resize() { cv.width = innerWidth; cv.height = innerHeight; } addEventListener('resize', resize); resize();
const SC = 1.6;
const W2S = (x, y) => [(x - cam.x) * SC + cv.width / 2, (y - cam.y) * SC + cv.height / 2];

function draw() {
  ctx.fillStyle = '#10243a'; ctx.fillRect(0, 0, cv.width, cv.height);
  for (const w of lab.waters) { const [x, y] = W2S(w.x, w.y); ctx.fillStyle = 'rgba(41,173,192,0.35)'; ctx.fillRect(x, y, w.w * SC, w.h * SC); }
  ctx.lineWidth = 3;
  for (const c of lab.chains) {
    for (let i = 0; i < c.len.length; i++) {
      const [x0, y0] = W2S(c.pts[i].x, c.pts[i].y), [x1, y1] = W2S(c.pts[i + 1].x, c.pts[i + 1].y);
      if ((x0 < -50 && x1 < -50) || (x0 > cv.width + 50 && x1 > cv.width + 50)) continue;
      ctx.strokeStyle = MAT[c.mat[i]] || '#fff'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      if (overlay && i % 12 === 0) { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; ctx.strokeStyle = 'rgba(255,200,80,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + c.nx[i] * 10, my + c.ny[i] * 10); ctx.stroke(); ctx.lineWidth = 3; }
    }
  }
  const [px, py] = W2S(sim.x, sim.y);
  ctx.fillStyle = sim.mode === 'ground' ? '#f3a244' : sim.mode === 'swim' ? '#73d9d7' : '#d63845';
  ctx.beginPath(); ctx.arc(px, py - 8, 8, 0, 7); ctx.fill();
  if (overlay) {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + sim.vx * 0.12, py + sim.vy * 0.12); ctx.stroke();
    let info = '';
    if (sim.mode === 'ground') { const c = sim.chain, i = c.locate(sim.s), N = sim.v * sim.v * c.k[i] - PHYS.gravity * c.ny[i];
      info = 'chain ' + c.id + ' seg ' + i + ' mat ' + c.mat[i] + '\ns ' + sim.s.toFixed(0) + ' v ' + sim.v.toFixed(0) + '\ntangent ' + c.tx[i].toFixed(2) + ',' + c.ty[i].toFixed(2) + ' normal ' + c.nx[i].toFixed(2) + ',' + c.ny[i].toFixed(2) + '\ncurvature ' + c.k[i].toFixed(4) + ' contact N ' + N.toFixed(0) + ' (detach < ' + (-PHYS.adhesionTol * PHYS.gravity).toFixed(0) + ')'; }
    hud.textContent = 'Preset: ' + preset.name + (paused ? '   [PAUSED]' : '') + '\nmode ' + sim.mode + (sim.sliding ? ' (sliding)' : '') + '  speed ' + Math.hypot(sim.vx, sim.vy).toFixed(0) + '\npos ' + sim.x.toFixed(0) + ',' + sim.y.toFixed(0) + '  vel ' + sim.vx.toFixed(0) + ',' + sim.vy.toFixed(0) + '\nframe ' + sim.frame + '  fps ' + fps.toFixed(0) + '  detaches ' + sim.stats.detaches + ' landings ' + sim.stats.landings + '\n' + info;
  } else hud.textContent = '';
}

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.25); last = now; fps = fps * 0.9 + (1 / Math.max(dt, 1e-3)) * 0.1;
  if (!paused) stepper.advance(dt); else if (stepOnce) { sim.step(input.snapshot()); stepOnce = false; }
  const look = Math.max(-120, Math.min(120, sim.vx * 0.2));
  cam.x += (sim.x + look - cam.x) * 0.1; cam.y += (sim.y - 40 - cam.y) * 0.1;
  draw(); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__lab = { get sim() { return sim; }, lab, spawn };
