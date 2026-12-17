import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AudioManager, SFX_COOLDOWN_MS } from '../src/audio.js';
import { musicFor, musicForRun, sfxFor, snapshot } from '../src/audioDirector.js';
const manifest = JSON.parse(fs.readFileSync(new URL('../assets/audio/manifest.json', import.meta.url), 'utf8'));
const out = []; const t = (n, f) => Promise.resolve().then(f).then(() => out.push([1, n]), (e) => out.push([0, n + ' -> ' + e.message.split('\n')[0]]));
class P { constructor(v = 0) { this.value = v; this.ramps = []; } setValueAtTime(v) { this.value = v; } linearRampToValueAtTime(v, t) { this.ramps.push([v, t]); } cancelScheduledValues() {} }
function fakeCtx() { const c = { currentTime: 0, state: 'running', destination: {}, sources: [], gains: [], createGain() { const g = { gain: new P(1), connect() {} }; c.gains.push(g); return g; },
  createBufferSource() { const s = { buffer: null, loop: false, playbackRate: { value: 1 }, started: false, stopped: false, connect() {}, start() { s.started = true; }, stop(w) { s.stopAt = w === undefined ? c.currentTime : w; if (s.stopAt <= c.currentTime) { s.stopped = true; if (s.onended) s.onended(); } } }; c.sources.push(s); return s; }, suspend() { c.state = 'suspended'; }, resume() { c.state = 'running'; } }; return c; }
const mk = (o = {}) => { const ctx = fakeCtx(); let time = 0; const m = new AudioManager({ ctx, fetchBuffer: async (n) => ({ name: n }), manifest, now: () => time, ...o }); m.tick = (ms) => (time += ms); return { ctx, m }; };
const fakeFlow = (screen, phase = 'level', extra = {}) => ({ screen, world: { run: { phase, completed: false } }, ...extra });

await t('A02 one music channel: a new track fades the old one out, never two at full volume', async () => {
  const { ctx, m } = mk(); await m.playMusic('title'); await m.playMusic('frostfall'); assert.equal(m.musicPlaying, 'frostfall'); const active = ctx.sources.filter((s) => s.started && !s.stopped);
  assert.equal(active.length, 2, 'old source still fading'); const old = m.fading.at(-1); assert.ok(old.g.gain.ramps.some(([v]) => v === 0), 'old track ramps to silence'); assert.equal(m.cur.id, 'frostfall');
});
await t('A02 same track requested again never restarts (chase -> arena keeps the boss theme)', async () => {
  const { ctx, m } = mk(); await m.playMusic('boss'); const n = ctx.sources.length; assert.equal(await m.playMusic('boss'), false); assert.equal(ctx.sources.length, n); assert.equal(musicForRun({ phase: 'chase' }), musicForRun({ phase: 'boss' }));
});
await t('A02 loop flags come from the manifest: level/boss/title loop, stings do not', async () => {
  const { ctx, m } = mk(); for (const id of ['frostfall', 'boss', 'title', 'victory']) await m.playMusic(id); const loops = ctx.sources.map((s) => s.loop); assert.deepEqual(loops, [true, true, true, false]);
});
await t('A02 a slow load cannot start a stale track after a newer request', async () => {
  let release; const gate = new Promise((r) => (release = r)); const { ctx, m } = mk({ fetchBuffer: async (n) => { if (n === 'title') await gate; return { n }; } });
  const a = m.playMusic('title'); const b = m.playMusic('frostfall'); release(); await Promise.all([a, b]); assert.equal(m.musicPlaying, 'frostfall'); assert.equal(ctx.sources.filter((s) => s.started && !s.stopped).length, 1);
});
await t('A02 volumes: independent master/music/sfx, mute silences master only, curve is perceptual', async () => {
  const { m } = mk(); m.setVolumes({ master: 1, music: 0.5, sfx: 0.25 }); assert.equal(m.master.gain.value, 1); assert.equal(m.musicGain.gain.value, 0.25); assert.equal(m.sfxGain.gain.value, 0.0625);
  m.setVolumes({ mute: true }); assert.equal(m.master.gain.value, 0); assert.equal(m.musicGain.gain.value, 0.25); m.setVolumes({ mute: false }); assert.equal(m.master.gain.value, 1);
});
await t('A02 SFX voices are bounded and rapid repeats are rate-limited', async () => {
  const { ctx, m } = mk({ maxVoices: 3 }); for (const id of ['gem', 'jump', 'hurt', 'defeat', 'health']) await m.load(id, 'sfx');
  assert.equal(m.playSfx('gem'), true); assert.equal(m.playSfx('gem'), false, 'cooldown'); m.tick(SFX_COOLDOWN_MS.gem + 1); assert.equal(m.playSfx('gem'), true); assert.equal(m.playSfx('jump'), true); assert.equal(m.playSfx('hurt'), false, 'voice cap of 3'); assert.ok(m.stats.dropped >= 2);
  ctx.sources.forEach((s) => s.stop()); assert.equal(m.playSfx('health'), true, 'voices free again after they end');
});
await t('A02 slide scrape loops only while sliding and stops cleanly', async () => {
  const { ctx, m } = mk(); await m.load('slide', 'sfx'); m.startLoop('slide', 'slide', 0.5); m.startLoop('slide', 'slide', 0.7); assert.equal(ctx.sources.filter((s) => s.loop && s.started).length, 1); m.stopLoop('slide'); assert.ok(ctx.sources.at(-1).stopped); m.startLoop('slide'); m.stopAllSfx(); assert.equal(m.loops.size, 0);
});
await t('U03 pause/blur suspends the context (music position and sfx tails freeze), resume restarts it', async () => { const { ctx, m } = mk(); await m.suspend(); assert.equal(m.running, false); await m.resume(); assert.equal(m.running, true); });
await t('A02 every music id the game requests, and every sfx id the director can emit, exists in the manifest', async () => {
  for (const id of ['title', 'intro', 'frostfall', 'boss', 'victory', 'gameover']) assert.ok(manifest.tracks[id], id);
  for (const id of ['gem', 'jump', 'dive', 'splash', 'hurt', 'defeat', 'health', 'extralife', 'checkpoint', 'boss_hit', 'boss_defeat', 'confirm', 'cancel', 'crusher', 'icicle', 'snowball', 'slide']) assert.ok(manifest.sfx[id], id);
  for (const [id, info] of Object.entries(manifest.tracks)) for (const ext of ['ogg', 'mp3']) assert.ok(fs.existsSync(new URL('../assets/audio/' + id + '.' + ext, import.meta.url)), id + '.' + ext);
});
await t('A02 boss music is the same id for every level (registry-driven) and level music is separate', async () => { assert.equal(musicForRun({ phase: 'boss' }), 'boss'); assert.equal(musicForRun({ phase: 'level' }), 'frostfall'); assert.equal(musicForRun({ phase: 'results', completed: true }), 'victory'); });
await t('U01 screens map to the right music (title, intro, play, results, game over)', async () => {
  assert.equal(musicFor(fakeFlow('title')), 'title'); assert.equal(musicFor(fakeFlow('intro')), 'intro'); assert.equal(musicFor(fakeFlow('play')), 'frostfall'); assert.equal(musicFor(fakeFlow('play', 'boss')), 'boss');
  assert.equal(musicFor(fakeFlow('dialogue', 'boss')), 'boss'); assert.equal(musicFor(fakeFlow('results')), 'victory'); assert.equal(musicFor(fakeFlow('gameover')), 'gameover'); assert.equal(musicFor(fakeFlow('settings', 'level', { prevScreen: 'pause' })), 'frostfall'); assert.equal(musicFor(fakeFlow('settings', 'level', { prevScreen: 'title' })), 'title');
});
await t('A02 sfx director: jump, dive, splash, slide start/stop, events and visual-equivalent hazards', async () => {
  const base = { mode: 'ground', vy: 0, dived: false, sliding: false, balls: 0, crushers: ['idle'], icicles: ['idle'], px: 0 };
  assert.deepEqual(sfxFor(base, { ...base, mode: 'air', vy: -390 }, []).play, ['jump']); assert.deepEqual(sfxFor(base, { ...base, mode: 'air', vy: 30 }, []).play, [], 'walking off a ledge is silent');
  assert.deepEqual(sfxFor({ ...base, mode: 'air' }, { ...base, mode: 'air', dived: true }, []).play, ['dive']); assert.deepEqual(sfxFor({ ...base, mode: 'air' }, { ...base, mode: 'swim' }, []).play, ['splash']);
  assert.equal(sfxFor(base, { ...base, sliding: true }, []).slide, 'start'); assert.equal(sfxFor({ ...base, sliding: true }, base, []).slide, 'stop');
  assert.deepEqual(sfxFor(base, base, [{ type: 'gem' }, { type: 'checkpoint' }, { type: 'bossHit' }]).play, ['gem', 'checkpoint', 'boss_hit']); assert.deepEqual(sfxFor(base, { ...base, crushers: ['down'] }, [], { crusherX: [100] }).play, ['crusher']);
  assert.deepEqual(sfxFor(base, { ...base, icicles: ['fall'] }, []).play, ['icicle']); assert.deepEqual(sfxFor({ ...base, balls: 2 }, { ...base, balls: 1 }, []).play, ['snowball']);
});
let f = 0; for (const [ok, n] of out) { if (!ok) f++; console.log((ok ? 'PASS ' : 'FAIL ') + n); } console.log((out.length - f) + '/' + out.length + ' audio tests passed'); process.exit(f ? 1 : 0);
