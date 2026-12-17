import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Flow, INTRO_LENGTH } from '../src/flow.js';
import { KeyboardInput } from '../src/input.js';
import { KEYS } from '../src/save.js';
import { NONE } from './fixtures.mjs';
const json = JSON.parse(fs.readFileSync(new URL('../data/frostfall.level.json', import.meta.url), 'utf8')); const A = json.triggers.arena;
class Mem { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
const out = []; const t = (n, f) => { try { f(); out.push([1, n]); } catch (e) { out.push([0, n + ' -> ' + e.message.split('\n')[0]]); } };
const mkInput = () => ({ snapshot: () => NONE, clear() {}, toggleSlide: false });
const mk = (st = new Mem()) => { const f = new Flow(json, st, mkInput()); return f; };
const playNew = (f, mode = 'standard') => { f.chooseMode(mode, true); f.tickIntro(INTRO_LENGTH + 1); assert.equal(f.screen, 'play'); };
const putOnM7 = (w, x) => { const c = w.lv.byId.M7; let s = 0; for (let i = 0; i < c.len.length; i++) { if (x >= c.pts[i].x && x <= c.pts[i + 1].x) { s += ((x - c.pts[i].x) / (c.pts[i + 1].x - c.pts[i].x)) * c.len[i]; break; } s += c.len[i]; } w.player.place(c, s, 0); };

t('U01 intro lasts 15-20 s, cannot be skipped the first time, can be paused, sets introSeen on completion', () => {
  const f = mk(); assert.ok(INTRO_LENGTH >= 15 && INTRO_LENGTH <= 20); f.chooseMode('standard'); assert.equal(f.screen, 'intro'); assert.equal(f.skipIntro(), false);
  f.tickIntro(5); const t0 = f.introT; f.pause(); f.tickIntro(5); assert.equal(f.introT, t0); f.resume(); f.tickIntro(INTRO_LENGTH); assert.equal(f.screen, 'play'); assert.equal(f.sm.introSeen, true);
});
t('U01 later viewings can skip; Continue goes straight to gameplay (paused for explicit resume)', () => {
  const st = new Mem(); const a = mk(st); playNew(a); a.update(1 / 60); a.pause(); const b = mk(st); b.chooseMode('standard', true); assert.equal(b.screen, 'intro'); assert.equal(b.skipIntro(), true); assert.equal(b.screen, 'play');
  const c = mk(st); assert.equal(c.hasContinue(), false, 'new game cleared the old save'); const d = mk(); playNew(d); d.pause(); const e = mk(d.sm.storage); assert.equal(e.hasContinue(), true); assert.equal(e.continueRun(), true); assert.equal(e.screen, 'pause'); assert.equal(e.pauseReason, 'continue');
});
t('U01 new game over an existing run asks for confirmation', () => { const f = mk(); playNew(f); f.pause(); const g = mk(f.sm.storage); const r = g.chooseMode('easy'); assert.equal(r.needsConfirm, true); assert.equal(g.screen, 'title'); assert.equal(g.hasContinue(), true); assert.equal(g.chooseMode('easy', true).ok, true); assert.equal(g.hasContinue(), false); });
t('S01 continue restores difficulty, hearts, score, gems exactly and gives no heal', () => {
  const f = mk(); playNew(f, 'easy'); const w = f.world; const gm = json.gems[3]; Object.assign(w.player, { mode: 'air', chain: null, x: gm.x, y: gm.y + 12, vx: 0, vy: 0 }); w.step(NONE); w.run.hearts = 2; w.run.invuln = 0; f.pause();
  const g = mk(f.sm.storage); g.continueRun(); const r = g.world.run; assert.equal(r.difficulty, 'easy'); assert.equal(r.hearts, 2); assert.equal(r.pebbles, 1); assert.equal(r.score, 100); assert.equal(g.world.gemsLeft.has(gm.id), false);
});
t('U03 pause freezes timer, physics and enemy timers; resume needs explicit action', () => {
  const f = mk(); playNew(f); f.update(0.5); const tm = f.world.run.time, x = f.world.player.x; f.pause(); assert.equal(f.screen, 'pause'); f.update(5); assert.equal(f.world.run.time, tm); assert.equal(f.world.player.x, x); f.resume(); f.update(0.5); assert.ok(f.world.run.time > tm);
});
t('U01 restart attempt: standard confirms and costs a life; easy returns to checkpoint', () => {
  const f = mk(); playNew(f); assert.equal(f.restartAttempt().needsConfirm, true); f.restartAttempt(true); assert.equal(f.world.run.lives, 4); assert.equal(f.screen, 'play');
  const g = mk(); playNew(g, 'easy'); assert.ok(g.restartAttempt().message.includes('checkpoint')); g.restartAttempt(true); assert.equal(g.world.run.lives, null);
});
t('U01 game over after the fifth life: save cleared, screen gameover, retry starts fresh with five lives', () => {
  const f = mk(); playNew(f); for (let i = 0; i < 4; i++) f.restartAttempt(true); assert.equal(f.world.run.lives, 1); f.restartAttempt(true); assert.equal(f.screen, 'gameover'); assert.equal(f.hasContinue(), false);
  assert.equal(f.retry(), true); assert.equal(f.screen, 'play'); assert.equal(f.world.run.lives, 5); assert.equal(f.toTitle(true).ok, true);
});
t('B01 entering the arena shows boss dialogue, the sim waits, then fight begins', () => {
  const f = mk(); playNew(f); const w = f.world; putOnM7(w, json.triggers.finish.x + 5); f.update(1 / 60); putOnM7(w, A.x + 5); f.update(1 / 60); assert.equal(f.screen, 'dialogue'); const fr = w.player.frame; f.update(1); assert.equal(w.player.frame, fr);
  for (let i = 0; i < 3; i++) f.confirmDialogue(); assert.equal(f.screen, 'play'); f.update(0.2); assert.ok(w.player.frame > fr);
});
t('U01 results screen after boss defeat clears the save and keeps settings; title is reachable', () => {
  const f = mk(); playNew(f); const w = f.world; putOnM7(w, json.triggers.finish.x + 5); f.update(1 / 60); putOnM7(w, A.x + 5); f.update(1 / 60); for (let i = 0; i < 3; i++) f.confirmDialogue();
  w.lv.byId.AL1.active = false; w.lv.byId.AL2.active = false;
  for (let n = 0; n < 5; n++) { for (let i = 0; i < 4000 && !w.boss.vulnerable; i++) w.boss.update(1 / 60, w.player); const b = w.boss; Object.assign(w.player, { mode: 'air', chain: null, x: b.x, y: b.y - b.r + 4, vx: 0, vy: 300 }); f.update(1 / 60); }
  assert.equal(w.run.completed, true); assert.equal(f.hasContinue(), false); for (let i = 0; i < 400 && f.screen !== 'results'; i++) f.update(1 / 60); assert.equal(f.screen, 'results'); assert.equal(f.toTitle().ok, true); assert.equal(f.screen, 'title');
});
t('S01 title with confirmation saves progress so Continue is offered', () => {
  const f = mk(); playNew(f); f.update(1 / 60); assert.equal(f.toTitle().needsConfirm, true); f.toTitle(true); assert.equal(f.screen, 'title'); assert.equal(mk(f.sm.storage).hasContinue(), true);
});
t('S01 periodic safe snapshots every ~7 s of play on safe ground only', () => {
  const f = mk(); playNew(f); const key = KEYS.run; f.sm.clearRun(); f.update(1 / 60); for (let i = 0; i < 60 * 8; i++) f.update(1 / 60); assert.ok(f.sm.storage.getItem(key) !== null, 'snapshot written');
});
t('S02 corrupt save does not crash title or continue; blocked storage shows warning', () => {
  const st = new Mem(); st.setItem(KEYS.run, '{oops'); const f = mk(st); assert.equal(f.hasContinue(), false); assert.equal(f.continueRun(), false);
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } }; const g = mk(bad); assert.ok(g.storageWarning); playNew(g); g.update(1 / 60); g.pause(); assert.equal(g.screen, 'pause');
});
t('U03 settings persist across sessions, are validated, and toggle-slide really changes input behaviour', () => {
  const st = new Mem(); const inp1 = new KeyboardInput(); const f = new Flow(json, st, inp1); f.setSetting('toggleSlide', true); f.setSetting('reducedMotion', true); assert.equal(inp1.toggleSlide, true);
  const inp2 = new KeyboardInput(); const g = new Flow(json, st, inp2); assert.equal(g.settings.reducedMotion, true); assert.equal(inp2.toggleSlide, true);
  const ev = (type, code) => inp2.handle({ type, code, preventDefault() {} }); ev('keydown', 'ShiftLeft'); ev('keyup', 'ShiftLeft'); const s1 = inp2.snapshot(); assert.equal(s1.slideHeld, true); assert.equal(s1.slidePressed, true); const s2 = inp2.snapshot(); assert.equal(s2.slideHeld, true); assert.equal(s2.slidePressed, false);
  ev('keydown', 'ShiftLeft'); ev('keyup', 'ShiftLeft'); assert.equal(inp2.snapshot().slideHeld, false); f.setSetting('quality', 'bogus'); assert.equal(f.settings.quality, 'auto');
});
let f = 0; for (const [ok, n] of out) { if (!ok) f++; console.log((ok ? 'PASS ' : 'FAIL ') + n); } console.log((out.length - f) + '/' + out.length + ' flow tests passed'); process.exit(f ? 1 : 0);
