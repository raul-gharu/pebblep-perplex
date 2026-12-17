// Game flow: title, intro, play, dialogue, pause, results, game over, settings, continue/save. No DOM access.
import { GameWorld } from './gameWorld.js';
import { FixedStepper } from './controller.js';
import { SaveManager } from './save.js';
import { contentFor } from './level.js';

export const INTRO = [
  { t: 4.5, who: '', text: 'Frostfall Coast glows at dusk. Pebble the penguin watches over the island from the cliffs.' },
  { t: 5.0, who: 'Captain Blubber', text: 'A minor withdrawal from the island\u2019s sparkle account!' },
  { t: 4.5, who: 'Pebble', text: 'That\u2019s not how borrowing works.' },
  { t: 3.5, who: '', text: 'The lights flicker. Pebble tightens his scarf and sets off.' },
];
export const INTRO_LENGTH = INTRO.reduce((a, s) => a + s.t, 0);
export const BOSS_LINES = [{ who: 'Captain Blubber', text: 'Behold my Drill-o-Matic Harbour Hoverer!' }, { who: 'Pebble', text: 'Give the sparkle stones back.' }, { who: 'Captain Blubber', text: 'Never! ...Well, maybe if you bounce on my weak spot. Hypothetically.' }];

export class Flow {
  constructor(levelJson, storage, input) {
    this.json = levelJson; this.sm = new SaveManager(storage, contentFor(levelJson)); this.input = input; this.settings = this.sm.loadSettings(); this.applySettings();
    this.screen = 'title'; this.world = null; this.stepper = null; this.mode = 'standard'; this.introT = 0; this.introPaused = false; this.dialogue = null; this.safePos = null; this.lastSaveT = 0; this.pauseReason = null;
  }
  applySettings() { if (this.input) { this.input.toggleSlide = !!this.settings.toggleSlide; if (this.input.setKeys) this.input.setKeys(this.settings.keys); } }
  setSetting(k, v) { this.settings = { ...this.settings, [k]: v }; this.sm.saveSettings(this.settings); this.settings = this.sm.loadSettings(); this.applySettings(); }
  get storageWarning() { return this.sm.warning; }
  hasContinue() { return this.sm.loadRun().ok; }
  // ----- new game / intro
  chooseMode(mode, confirmed = false) {
    if (this.hasContinue() && !confirmed) return { needsConfirm: true, message: 'Starting a new game discards your saved run. Continue?' };
    this.sm.clearRun(); this.mode = mode; this.screen = 'intro'; this.introT = 0; this.introPaused = false; return { ok: true };
  }
  get introIndex() { let a = 0; for (let i = 0; i < INTRO.length; i++) { a += INTRO[i].t; if (this.introT < a) return i; } return INTRO.length - 1; }
  tickIntro(dt) { if (this.screen !== 'intro' || this.introPaused) return; this.introT += dt; if (this.introT >= INTRO_LENGTH) { this.sm.markIntroSeen(); this.startRun(); } }
  skipIntro() { if (this.screen !== 'intro' || !this.sm.introSeen) return false; this.startRun(); return true; }
  // ----- run lifecycle
  attach(run) { run.onPersist = (r) => this.sm.saveRun(r, this.safePos); run.onClear = () => this.sm.clearRun(); }
  startRun() {
    this.world = new GameWorld(this.json, this.mode); this.attach(this.world.run); this.beginPlay(null);
  }
  continueRun() {
    const l = this.sm.loadRun(); if (!l.ok) return false; this.world = new GameWorld(this.json, l.run.difficulty, l.run, l.safePos); this.attach(this.world.run); this.mode = l.run.difficulty;
    this.beginPlay('continue'); return true;
  }
  beginPlay(reason) {
    this.stepper = new FixedStepper(this.world, () => this.input.snapshot()); this.input.clear(); this.stepper.clear(); this.lastSaveT = this.world.run.time; this.safePos = null;
    if (reason) { this.screen = 'pause'; this.pauseReason = reason; } else { this.screen = 'play'; this.pauseReason = null; }
  }
  isSafe() {
    const w = this.world, p = w.player, r = w.run; if (!p || p.mode !== 'ground' || r.invuln > 0 || !r.playable || r.phase !== 'level') return false;
    const c = p.chain, i = c.locate(p.s); if (c.meta.collapse || c.meta.route === 'arena') return false;
    if (Math.abs(c.k[i]) > 0.002 || c.ny[i] > -0.9 || p.sliding) return false; return !w.hazards.some((h) => { const q = h.rect; return q && Math.abs(q.x - p.x) < 250; }) && !(w.enemies.some((e) => e.active && e.state === 'attack' && Math.abs(e.x - p.x) < 250));
  }
  update(dt) {
    if (this.screen === 'intro') { this.tickIntro(dt); return; }
    if (this.screen !== 'play') return;
    this.stepper.advance(dt); const w = this.world, r = w.run;
    for (const e of w.events) {
      if (e.type === 'death') { this.safePos = null; this.lastSaveT = r.time; }
      if (e.type === 'phase' && e.phase === 'boss') { this.screen = 'dialogue'; this.dialogue = { i: 0, lines: BOSS_LINES }; this.input.clear(); this.stepper.clear(); }
      if (e.type === 'victory') { this.screen = 'results'; }
    }
    if (r.phase === 'gameover') this.screen = 'gameover';
    if (this.screen === 'play' && this.isSafe()) { const p = w.player; this.safePos = { x: p.x, y: p.y, chain: p.chain.id, s: p.s }; if (r.time - this.lastSaveT >= 7) { this.sm.saveRun(r, this.safePos); this.lastSaveT = r.time; } }
  }
  confirmDialogue() { if (this.screen !== 'dialogue') return; this.dialogue.i++; if (this.dialogue.i >= this.dialogue.lines.length) { this.dialogue = null; this.screen = 'play'; } }
  // ----- pause and menus
  pause(reason = 'user') {
    if (this.screen === 'intro') { this.introPaused = true; return; }
    if (this.screen !== 'play') return; this.screen = 'pause'; this.pauseReason = reason; this.input.clear(); this.stepper.clear(); this.sm.saveRun(this.world.run, this.safePos);
  }
  resume() { if (this.screen === 'intro') { this.introPaused = false; return; } if (this.screen === 'pause') { this.screen = 'play'; this.pauseReason = null; this.input.clear(); this.stepper.clear(); } }
  restartAttempt(confirmed = false) {
    const r = this.world.run, std = !r.D.checkpointRespawn;
    if (!confirmed) return { needsConfirm: true, message: std ? 'Restart the attempt? This costs one life and resets the level.' : 'Restart from your last checkpoint?' };
    const o = r.restartAttempt(); this.world.afterDeath(o); this.safePos = null; this.screen = r.phase === 'gameover' ? 'gameover' : 'play'; this.input.clear(); this.stepper.clear(); return { ok: true };
  }
  toTitle(confirmed = false) {
    if (['results', 'gameover'].includes(this.screen)) { this.screen = 'title'; return { ok: true }; }
    if (!confirmed) return { needsConfirm: true, message: 'Return to the title? Your progress is saved so you can Continue.' };
    this.sm.saveRun(this.world.run, this.safePos); this.screen = 'title'; return { ok: true };
  }
  retry() { if (!['results', 'gameover'].includes(this.screen)) return false; this.sm.clearRun(); this.startRun(); return true; }
  openSettings() { this.prevScreen = this.screen; this.screen = 'settings'; }
  closeSettings() { this.screen = this.prevScreen || 'title'; }
}
