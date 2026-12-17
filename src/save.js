// Versioned, validated localStorage. Everything read back is treated as untrusted input.
import { DIFFICULTY, SCORING, Run } from './rules.js';
import { DEFAULT_KEYS, validKeys } from './input.js';
export const SCHEMA = 1;
export const KEYS = { run: 'pebble.v1.run', settings: 'pebble.v1.settings', intro: 'pebble.v1.introSeen' };
export const DEFAULT_SETTINGS = { master: 0.8, music: 0.8, sfx: 0.8, mute: false, reducedMotion: false, screenShake: true, quality: 'auto', touchSize: 1, touchOpacity: 0.6, leftHanded: false, toggleSlide: false, touchLayout: 'dpad', highContrast: false, textSize: 1, touchControls: 'auto', keys: DEFAULT_KEYS };
const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const num = (n, lo, hi) => typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi;
const idList = (a, known) => Array.isArray(a) && a.every((x) => typeof x === 'string' && known.has(x)) && new Set(a).size === a.length;

export function validateSettings(raw) {
  const s = { ...DEFAULT_SETTINGS }; if (!raw || typeof raw !== 'object') return s;
  for (const k of ['master', 'music', 'sfx']) if (num(raw[k], 0, 1)) s[k] = raw[k];
  for (const k of ['mute', 'reducedMotion', 'screenShake', 'leftHanded', 'toggleSlide', 'highContrast']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
  if (['auto', 'low', 'medium', 'high'].includes(raw.quality)) s.quality = raw.quality;
  if (['dpad', 'joystick'].includes(raw.touchLayout)) s.touchLayout = raw.touchLayout; if (['auto', 'on', 'off'].includes(raw.touchControls)) s.touchControls = raw.touchControls;
  if (validKeys(raw.keys)) s.keys = JSON.parse(JSON.stringify(raw.keys));
  if (num(raw.touchSize, 0.7, 1.6)) s.touchSize = raw.touchSize; if (num(raw.touchOpacity, 0.2, 1)) s.touchOpacity = raw.touchOpacity; if (num(raw.textSize, 0.8, 2)) s.textSize = raw.textSize;
  return s;
}

// content: { version, checkpointOrder, pebbleIds:Set, enemyIds:Set, healthIds:Set }
export function serializeRun(run, safeAnchor) {
  const a = (s) => [...s].sort();
  const snap = run.snapshot && { anchor: run.snapshot.anchor, hearts: run.snapshot.hearts, score: run.snapshot.score, pebbles: run.snapshot.pebbles, awarded: run.snapshot.awarded, time: run.snapshot.time, phase: run.snapshot.phase,
    collected: a(run.snapshot.collected), defeated: a(run.snapshot.defeated), healthTaken: a(run.snapshot.healthTaken), checkpoints: a(run.snapshot.checkpoints) };
  return { schema: SCHEMA, contentVersion: run.content.version, runId: run.runId, difficulty: run.difficulty, phase: run.phase, hearts: run.hearts, lives: run.lives, score: run.score, pebbles: run.pebbles,
    awarded: run.awarded, time: run.time, collected: a(run.collected), defeated: a(run.defeated), healthTaken: a(run.healthTaken), checkpoints: a(run.checkpoints), bossHits: run.bossHits, anchor: run.anchor, snapshot: snap, safePos: safeAnchor || null };
}
function checkState(o, content, D) {
  const known = { c: content.pebbleIds, e: content.enemyIds, h: content.healthIds, k: new Set(content.checkpointOrder) };
  if (!['level', 'chase', 'boss'].includes(o.phase)) return 'phase';
  if (!isInt(o.hearts, 1, D.maxHearts)) return 'hearts';
  if (!idList(o.collected, known.c) || !idList(o.defeated, known.e) || !idList(o.healthTaken, known.h) || !idList(o.checkpoints, known.k)) return 'ids';
  if (o.pebbles !== o.collected.length) return 'pebbles';
  if (o.score !== o.pebbles * SCORING.pebble + o.defeated.length * SCORING.enemy) return 'score';
  if (o.awarded !== Math.floor(o.pebbles / SCORING.extraLifeEvery)) return 'awarded';
  if (!num(o.time, 0, 86400)) return 'time';
  if (!isInt(o.bossHits, 0, 4) || (o.phase !== 'boss' && o.bossHits !== 0)) return 'bossHits';
  return null;
}
export function validateRun(o, content) {
  try {
    if (!o || typeof o !== 'object') return { ok: false, reason: 'shape' };
    if (o.schema !== SCHEMA) return { ok: false, reason: 'schema' };
    if (o.contentVersion !== content.version) return { ok: false, reason: 'content' };
    if (!DIFFICULTY[o.difficulty]) return { ok: false, reason: 'difficulty' };
    const D = DIFFICULTY[o.difficulty];
    if (typeof o.runId !== 'string' || o.runId.length > 64) return { ok: false, reason: 'runId' };
    if (D.unlimitedLives ? o.lives !== null : !isInt(o.lives, 1, 999)) return { ok: false, reason: 'lives' };
    const bad = checkState(o, content, D); if (bad) return { ok: false, reason: bad };
    if (o.snapshot) { if (!D.checkpointRespawn) return { ok: false, reason: 'snapshot' }; const s = o.snapshot; const sb = checkState({ ...s, bossHits: 0 }, content, D); if (sb) return { ok: false, reason: 'snapshot-' + sb }; }
    else if (D.checkpointRespawn && o.checkpoints.length) return { ok: false, reason: 'snapshot-missing' };
    if (o.safePos !== null && !(o.safePos && num(o.safePos.x, -1e6, 1e6) && num(o.safePos.y, -1e6, 1e6))) return { ok: false, reason: 'safePos' };
    return { ok: true };
  } catch { return { ok: false, reason: 'exception' }; }
}
export function runFromSave(o, content) {
  const r = new Run(o.difficulty, content, o.runId); const set = (a) => new Set(a);
  Object.assign(r, { hearts: o.hearts, lives: o.lives, score: o.score, pebbles: o.pebbles, awarded: o.awarded, time: o.time, phase: o.phase, collected: set(o.collected), defeated: set(o.defeated),
    healthTaken: set(o.healthTaken), checkpoints: set(o.checkpoints), bossHits: o.bossHits, anchor: o.anchor === undefined ? 'start' : String(o.anchor), invuln: 1.0 }); // brief entry protection only
  if (o.snapshot) { const s = o.snapshot; r.snapshot = { ...s, collected: set(s.collected), defeated: set(s.defeated), healthTaken: set(s.healthTaken), checkpoints: set(s.checkpoints), bossHits: 0 }; }
  return r;
}

export class SaveManager {
  constructor(storage, content) { this.storage = storage; this.content = content; this.warning = null; this.checkAvailable(); }
  checkAvailable() { try { this.storage.setItem('pebble.probe', '1'); this.storage.removeItem('pebble.probe'); this.warning = null; return true; } catch { this.warning = 'Progress cannot be saved in this browser (storage blocked or full).'; return false; } }
  write(key, val) { try { this.storage.setItem(key, JSON.stringify(val)); return true; } catch { this.warning = 'Progress cannot be saved in this browser (storage blocked or full).'; return false; } }
  read(key) { try { const t = this.storage.getItem(key); return t === null ? null : JSON.parse(t); } catch { return undefined; } }
  saveRun(run, safeAnchor) { return this.write(KEYS.run, serializeRun(run, safeAnchor)); }
  clearRun() { try { this.storage.removeItem(KEYS.run); } catch { /* ignore */ } }
  loadRun() {
    const o = this.read(KEYS.run); if (o === null) return { ok: false, reason: 'none' };
    if (o === undefined) { this.clearRun(); return { ok: false, reason: 'corrupt' }; }
    const v = validateRun(o, this.content); if (!v.ok) { this.clearRun(); return v; }
    return { ok: true, run: runFromSave(o, this.content), safePos: o.safePos };
  }
  attach(run) { run.onPersist = (r) => this.saveRun(r, null); run.onClear = () => this.clearRun(); }
  loadSettings() { return validateSettings(this.read(KEYS.settings)); }
  saveSettings(s) { return this.write(KEYS.settings, validateSettings(s)); }
  get introSeen() { return this.read(KEYS.intro) === true; }
  markIntroSeen() { return this.write(KEYS.intro, true); }
}
