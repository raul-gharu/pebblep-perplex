// Audio manager: ONE music channel (with short crossfade), bounded SFX voices, volume/mute, suspend on pause.
// The AudioContext, fetch and decode functions are injected so the rules can be tested without a browser.
const curve = (v) => Math.max(0, Math.min(1, v)) ** 2;           // perceptual volume curve
export const SFX_COOLDOWN_MS = { gem: 45, jump: 80, dive: 150, hurt: 250, defeat: 80, snowball: 120, crusher: 300, icicle: 300, confirm: 60, cancel: 60 };

export class AudioManager {
  constructor({ ctx, fetchBuffer, manifest, maxVoices = 10, now = () => 0 }) {
    this.ctx = ctx; this.fetchBuffer = fetchBuffer; this.manifest = manifest; this.maxVoices = maxVoices; this.now = now;
    this.master = ctx.createGain(); this.musicGain = ctx.createGain(); this.sfxGain = ctx.createGain(); this.musicGain.connect(this.master); this.sfxGain.connect(this.master); this.master.connect(ctx.destination);
    this.buffers = new Map(); this.pending = new Map(); this.cur = null; this.fading = []; this.voices = []; this.last = new Map(); this.loops = new Map(); this.vol = { master: 0.8, music: 0.8, sfx: 0.8, mute: false }; this.stats = { started: 0, dropped: 0 };
    this.setVolumes(this.vol);
  }
  setVolumes(v) { this.vol = { ...this.vol, ...v }; this.master.gain.value = this.vol.mute ? 0 : curve(this.vol.master); this.musicGain.gain.value = curve(this.vol.music); this.sfxGain.gain.value = curve(this.vol.sfx); }
  load(id, kind = 'track') {
    const key = kind + ':' + id; if (this.buffers.has(key)) return Promise.resolve(this.buffers.get(key));
    if (!this.pending.has(key)) this.pending.set(key, this.fetchBuffer(kind === 'sfx' ? 'sfx_' + id : id).then((b) => { this.buffers.set(key, b); this.pending.delete(key); return b; }, () => { this.pending.delete(key); return null; }));
    return this.pending.get(key);
  }
  async playMusic(id, { fade = 0.5 } = {}) {
    if (id === (this.cur && this.cur.id)) return false;                       // same track requested: never restart (chase -> arena keeps playing)
    const want = id; this.want = id; const buf = id ? await this.load(id) : null; if (this.want !== want) return false; // a newer request superseded this one
    const t = this.ctx.currentTime;
    if (this.cur) { this.fadeOut(this.cur, fade); }
    if (!id || !buf) { this.cur = null; return false; }
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = buf; const info = (this.manifest.tracks || {})[id] || {}; src.loop = !!info.loop;
    g.gain.value = 0; g.gain.setValueAtTime ? g.gain.setValueAtTime(0, t) : 0; g.gain.linearRampToValueAtTime ? g.gain.linearRampToValueAtTime(1, t + fade) : (g.gain.value = 1);
    src.connect(g); g.connect(this.musicGain); src.start(t); this.cur = { id, src, g, loop: src.loop }; this.stats.started++;
    src.onended = () => { if (this.cur && this.cur.src === src) this.cur = null; };
    return true;
  }
  fadeOut(m, fade) {
    const t = this.ctx.currentTime; m.g.gain.cancelScheduledValues && m.g.gain.cancelScheduledValues(t); m.g.gain.linearRampToValueAtTime ? (m.g.gain.setValueAtTime(m.g.gain.value, t), m.g.gain.linearRampToValueAtTime(0, t + fade)) : (m.g.gain.value = 0);
    try { m.src.stop(t + fade + 0.05); } catch { /* already stopped */ } this.fading.push(m); this.fading = this.fading.filter((x) => x !== m).concat([m]).slice(-3);
  }
  stopMusic(fade = 0.4) { this.want = null; if (this.cur) { this.fadeOut(this.cur, fade); this.cur = null; } }
  get musicPlaying() { return this.cur ? this.cur.id : null; }
  playSfx(id, { gain = 1, rate = 1 } = {}) {
    const buf = this.buffers.get('sfx:' + id); if (!buf) { this.load(id, 'sfx'); return false; }
    const t = this.now(), cd = SFX_COOLDOWN_MS[id] || 0; if (this.last.has(id) && t - this.last.get(id) < cd) { this.stats.dropped++; return false; } this.last.set(id, t);
    this.voices = this.voices.filter((v) => !v.done); if (this.voices.length >= this.maxVoices) { this.stats.dropped++; return false; }
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = buf; g.gain.value = gain; if (src.playbackRate) src.playbackRate.value = rate; src.connect(g); g.connect(this.sfxGain); const v = { src, done: false }; src.onended = () => { v.done = true; };
    src.start(this.ctx.currentTime); this.voices.push(v); return true;
  }
  startLoop(id, key = id, gain = 1) {                                          // e.g. ice scrape while sliding
    if (this.loops.has(key)) { this.loops.get(key).g.gain.value = gain; return; } const buf = this.buffers.get('sfx:' + id); if (!buf) { this.load(id, 'sfx'); return; }
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = buf; src.loop = true; g.gain.value = gain; src.connect(g); g.connect(this.sfxGain); src.start(this.ctx.currentTime); this.loops.set(key, { src, g });
  }
  stopLoop(key) { const l = this.loops.get(key); if (!l) return; try { l.src.stop(); } catch { /* ignore */ } this.loops.delete(key); }
  stopAllSfx() { for (const k of [...this.loops.keys()]) this.stopLoop(k); for (const v of this.voices) { try { v.src.stop(); } catch { /* ignore */ } } this.voices = []; }
  suspend() { return this.ctx.suspend && this.ctx.suspend(); }
  resume() { return this.ctx.resume && this.ctx.resume(); }
  get running() { return this.ctx.state === 'running'; }
}

// Browser glue: build an AudioManager after a user gesture. Returns null when Web Audio is unavailable.
export async function createBrowserAudio(prefix = '') {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return null;
  const ctx = new AC(); const manifest = await (await fetch(prefix + 'assets/audio/manifest.json')).json();
  const probe = document.createElement('audio'); const ext = probe.canPlayType && probe.canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'mp3';
  const fetchBuffer = async (name) => { const r = await fetch(prefix + 'assets/audio/' + name + '.' + ext); const ab = await r.arrayBuffer(); return await new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej)); };
  const mgr = new AudioManager({ ctx, fetchBuffer, manifest, now: () => performance.now() });
  for (const id of ['title', 'frostfall']) mgr.load(id); for (const id of Object.keys(manifest.sfx)) mgr.load(id, 'sfx');
  return mgr;
}
