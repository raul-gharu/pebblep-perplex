// Game rules: health, lives, score, checkpoints, boss hits. Pure logic, no rendering, no storage access.
export const DIFFICULTY = {
  standard: { maxHearts: 3, startLives: 5, unlimitedLives: false, checkpointRespawn: false, aggression: 1 },
  easy: { maxHearts: 5, startLives: null, unlimitedLives: true, checkpointRespawn: true, aggression: 0.6 },
};
export const SCORING = { pebble: 100, enemy: 200, boss: 1000, extraLifeEvery: 100 };
export const RULES = { invulnSeconds: 2.0, resumeProtectSeconds: 1.0, bossHitsToDefeat: 5 };
const PLAYABLE = new Set(['level', 'chase', 'boss']);
const copySet = (s) => new Set(s);

export class Run {
  // content: { version, checkpointOrder: [ids] }
  constructor(difficulty, content, runId = 'run-1') {
    if (!DIFFICULTY[difficulty]) throw new Error('bad difficulty');
    this.difficulty = difficulty; this.D = DIFFICULTY[difficulty]; this.content = content; this.runId = runId;
    this.lives = this.D.unlimitedLives ? null : this.D.startLives; this.deaths = 0; this.paused = false;
    this.onPersist = null; this.onClear = null; this.snapshot = null; Object.assign(this, this.fresh());
  }
  fresh() {
    return { hearts: this.D.maxHearts, score: 0, pebbles: 0, awarded: 0, time: 0, invuln: 0, collected: new Set(), defeated: new Set(), healthTaken: new Set(),
      checkpoints: new Set(), bossHits: 0, bossWindows: new Set(), phase: 'level', completed: false, anchor: 'start' };
  }
  persist() { if (this.onPersist) this.onPersist(this); }
  clear() { if (this.onClear) this.onClear(this); }
  get playable() { return PLAYABLE.has(this.phase); }
  tick(dt) { if (this.paused || !this.playable) return; this.time += dt; this.invuln = Math.max(0, this.invuln - dt); }

  collectPebble(id) {
    if (!this.playable || this.collected.has(id)) return { ok: false };
    this.collected.add(id); this.pebbles++; this.score += SCORING.pebble;
    let extra = 0;
    while (this.pebbles >= (this.awarded + 1) * SCORING.extraLifeEvery) { this.awarded++; if (!this.D.unlimitedLives) { this.lives++; extra++; } }
    return { ok: true, extraLives: extra };
  }
  collectHealth(id) {
    if (!this.playable || this.healthTaken.has(id) || this.hearts >= this.D.maxHearts) return { ok: false };
    this.healthTaken.add(id); this.hearts++; return { ok: true };
  }
  defeatEnemy(id) {
    if (!this.playable || this.defeated.has(id)) return { ok: false };
    this.defeated.add(id); this.score += SCORING.enemy; return { ok: true };
  }
  hurt() {
    if (!this.playable || this.invuln > 0 || this.hearts <= 0) return { hit: false };
    this.hearts--; this.invuln = RULES.invulnSeconds;
    if (this.hearts <= 0) return { hit: true, ...this.die() };
    return { hit: true };
  }
  checkpoint(id) {
    const order = this.content.checkpointOrder, idx = order.indexOf(id);
    if (!this.playable || idx < 0 || this.checkpoints.has(id)) return { ok: false };
    const latest = Math.max(-1, ...[...this.checkpoints].map((c) => order.indexOf(c)));
    if (idx < latest) return { ok: false }; // never go backwards
    this.checkpoints.add(id); this.hearts = this.D.maxHearts; this.anchor = id;
    if (this.D.checkpointRespawn) this.takeSnapshot(id);
    this.persist(); return { ok: true };
  }
  enterPhase(phase) {
    if (!['chase', 'boss'].includes(phase) || !this.playable) return;
    this.phase = phase; this.anchor = 'phase:' + phase;
    if (this.D.checkpointRespawn) this.takeSnapshot(this.anchor);
    this.persist();
  }
  takeSnapshot(anchor) {
    this.snapshot = { anchor, hearts: this.hearts, score: this.score, pebbles: this.pebbles, awarded: this.awarded, time: this.time, phase: this.phase,
      collected: copySet(this.collected), defeated: copySet(this.defeated), healthTaken: copySet(this.healthTaken), checkpoints: copySet(this.checkpoints), bossHits: 0 };
  }
  hitBoss(windowId, valid = true) {
    if (this.phase !== 'boss' || !valid || this.bossWindows.has(windowId) || this.bossHits >= RULES.bossHitsToDefeat) return { ok: false };
    this.bossWindows.add(windowId); this.bossHits++;
    if (this.bossHits >= RULES.bossHitsToDefeat) { this.score += SCORING.boss; this.phase = 'results'; this.completed = true; this.clear(); return { ok: true, defeated: true }; }
    this.persist(); return { ok: true, defeated: false };
  }
  // Life loss / fatal fall. All state changes are computed first and applied in one assignment (atomic).
  die() {
    if (!this.playable) return { type: 'ignored' };
    this.deaths++;
    if (!this.D.unlimitedLives) {
      const lives = this.lives - 1;
      if (lives <= 0) { this.lives = 0; this.hearts = 0; this.phase = 'gameover'; this.clear(); return { type: 'gameover' }; }
      Object.assign(this, this.fresh(), { lives }); this.persist(); return { type: 'reset', anchor: 'start' };
    }
    if (this.snapshot) { const s = this.snapshot; Object.assign(this, { hearts: s.hearts, score: s.score, pebbles: s.pebbles, awarded: s.awarded, time: s.time, phase: s.phase, invuln: 0,
      collected: copySet(s.collected), defeated: copySet(s.defeated), healthTaken: copySet(s.healthTaken), checkpoints: copySet(s.checkpoints), bossHits: 0, bossWindows: new Set(), anchor: s.anchor, completed: false });
      this.persist(); return { type: 'respawn', anchor: s.anchor }; }
    Object.assign(this, this.fresh()); this.persist(); return { type: 'respawn', anchor: 'start' };
  }
  restartAttempt() { return this.die(); } // Standard: consumes a life. Easy: last checkpoint.
  finish() { this.phase = 'results'; this.completed = true; this.clear(); }
}
