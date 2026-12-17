// Decides WHICH music and sound effects play from game state. Pure functions, no Web Audio.
export function musicFor(flow) {
  const s = flow.screen;
  if (s === 'intro') return 'intro';
  if (s === 'title' || s === 'difficulty' || s === 'help') return 'title';
  if (s === 'settings') return flow.prevScreen && flow.prevScreen !== 'title' && flow.world ? musicForRun(flow.world.run) : 'title';
  if (s === 'results') return 'victory';
  if (s === 'gameover') return 'gameover';
  return flow.world ? musicForRun(flow.world.run) : 'title';
}
export function musicForRun(run) { if (run.completed) return 'victory'; return run.phase === 'chase' || run.phase === 'boss' ? 'boss' : 'frostfall'; }   // the same boss track covers chase and arena

export function snapshot(world) {
  const p = world.player, e = world.enemies.filter((q) => q.active).length;
  return { mode: p.mode, vy: p.vy, dived: !!p.dived, sliding: !!p.sliding, speed: Math.hypot(p.vx, p.vy), hearts: world.run.hearts, balls: (world.chase ? world.chase.balls.length : 0) + (world.boss ? world.boss.balls.length : 0),
    crushers: world.hazards.filter((h) => h.type === 'crusher').map((h) => h.state), icicles: world.hazards.filter((h) => h.type === 'icicle').map((h) => h.state), px: p.x, enemies: e };
}
const EVENT_SFX = { gem: 'gem', extraLife: 'extralife', health: 'health', checkpoint: 'checkpoint', hurt: 'hurt', defeat: 'defeat', bossHit: 'boss_hit', bossDefeated: 'boss_defeat' };
// Returns { play: [ids], slide: 'start'|'stop'|null }
export function sfxFor(prev, cur, events, hazards = {}) {
  const play = []; let slide = null;
  if (prev) {
    if (prev.mode === 'ground' && cur.mode === 'air' && cur.vy < -250) play.push('jump');
    if (!prev.dived && cur.dived && cur.mode === 'air') play.push('dive');
    if (prev.mode !== 'swim' && cur.mode === 'swim') play.push('splash');
    if (cur.sliding !== prev.sliding) slide = cur.sliding ? 'start' : 'stop';
    if (cur.balls < prev.balls) play.push('snowball');
    cur.crushers.forEach((st, i) => { if (st === 'down' && prev.crushers[i] !== 'down' && Math.abs(hazards.crusherX && hazards.crusherX[i] - cur.px) < 500) play.push('crusher'); });
    cur.icicles.forEach((st, i) => { if (st === 'fall' && prev.icicles[i] !== 'fall') play.push('icicle'); });
  }
  for (const e of events) { const id = EVENT_SFX[e.type]; if (id) play.push(id); }
  return { play, slide };
}
