import { Chain, World } from './surfaces.js';
import { Controller } from './controller.js';

export const MUSIC_IDS = ['title', 'frostfall', 'boss', 'intro', 'victory', 'gameover'];
export const MATERIALS = ['snow', 'ice', 'rock'];

export function loadLevel(json) {
  const chains = json.chains.map((c) => { const ch = new Chain(c.id, c.pts.map(([x, y]) => ({ x, y })), c.material, c.route); ch.meta = c; if (c.inactive) ch.active = false; return ch; });
  const world = new World(chains, json.water); const byId = Object.fromEntries(chains.map((c) => [c.id, c]));
  return { json, world, byId };
}
export const spawnPlayer = (lv, at = lv.json.spawn) => Controller.onChain(lv.world, lv.byId[at.chain], at.s, 0);
export const contentFor = (json) => ({ version: json.contentVersion, checkpointOrder: json.checkpoints.map((c) => c.id), pebbleIds: new Set(json.gems.map((g) => g.id)),
  enemyIds: new Set(json.enemies.map((e) => e.id)), healthIds: new Set(json.health.map((h) => h.id)) });

// Build-time validator. Returns { errors, warnings, stats }.
export function validateLevel(json) {
  const errors = [], warnings = [], err = (m) => errors.push(m); const fin = (...n) => n.every((v) => typeof v === 'number' && Number.isFinite(v));
  if (json.schema !== 1) err('schema must be 1');
  if (!MUSIC_IDS.includes(json.music)) err('unknown music id ' + json.music);
  const ids = new Set(); const uniq = (kind, id) => { const k = kind + ':' + id; if (ids.has(k)) err('duplicate ' + k); ids.add(k); };
  const byId = {};
  for (const c of json.chains) {
    uniq('chain', c.id); if (!MATERIALS.includes(c.material)) err('chain ' + c.id + ' bad material');
    if (!c.pts.every((p) => Array.isArray(p) && fin(p[0], p[1]))) { err('chain ' + c.id + ' non-finite point'); continue; }
    try { const ch = new Chain(c.id, c.pts.map(([x, y]) => ({ x, y })), c.material); ch.meta = c; byId[c.id] = ch; } catch (e) { err('chain ' + c.id + ': ' + e.message); }
  }
  for (const w of json.water) { uniq('water', w.id); if (!fin(w.x, w.y, w.w, w.h) || w.w <= 0 || w.h <= 0) err('water ' + w.id + ' invalid'); }
  for (const g of json.gems) { uniq('gem', g.id); if (!fin(g.x, g.y)) err('gem ' + g.id + ' non-finite'); }
  for (const h of json.health) { uniq('health', h.id); if (!fin(h.x, h.y)) err('health ' + h.id + ' non-finite'); }
  const sp = json.spawn, spc = byId[sp.chain];
  if (!spc) err('spawn chain missing'); else { if (!(sp.s >= 0 && sp.s <= spc.total)) err('spawn s out of range'); const p = spc.pointAt(sp.s); if (json.water.some((w) => p.x >= w.x && p.x <= w.x + w.w && p.y >= w.y && p.y <= w.y + w.h)) err('spawn is inside water'); }
  let prevX = -Infinity;
  for (const cp of json.checkpoints) {
    uniq('checkpoint', cp.id); const c = byId[cp.spawn.chain]; if (!c) { err('checkpoint ' + cp.id + ' chain missing'); continue; }
    if (!(cp.spawn.s >= 0 && cp.spawn.s <= c.total)) err('checkpoint ' + cp.id + ' s out of range'); const p = c.pointAt(cp.spawn.s);
    if (Math.abs(p.x - cp.x) > 2) err('checkpoint ' + cp.id + ' x does not match spawn point'); if (cp.x <= prevX) err('checkpoint order: ' + cp.id); prevX = cp.x;
    for (const r of json.routes) if (!r.chains.includes(cp.spawn.chain)) err('checkpoint ' + cp.id + ' not reachable on route ' + r.id);
  }
  for (const e of json.enemies) { uniq('enemy', e.id);
    if (e.chain) { const c = byId[e.chain]; if (!c) err('enemy ' + e.id + ' chain missing'); else if (!(e.sMin >= 0 && e.sMax > e.sMin && e.sMax <= c.total)) err('enemy ' + e.id + ' range invalid'); }
    else if (e.type === 'aquabot') { const b = e.box; if (!b || !json.water.some((w) => b.x >= w.x && b.x + b.w <= w.x + w.w && b.y >= w.y && b.y + b.h <= w.y + w.h)) err('aquabot ' + e.id + ' box not inside water'); } }
  for (const h of json.hazards) { uniq('hazard', h.id); if (!fin(h.x, h.y)) err('hazard ' + h.id + ' non-finite'); if (h.type === 'icicle' && !(h.floorY > h.y)) err('icicle ' + h.id + ' floorY'); }
  const surfY = (c, x) => { for (let i = 0; i < c.len.length; i++) { const a = c.pts[i], b = c.pts[i + 1]; if (b.x > a.x && x >= a.x && x <= b.x) return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x); } return null; };
  const chainEnds = (c) => ({ sx: c.pts[0].x, sy: c.pts[0].y, ex: c.pts[c.pts.length - 1].x, ey: c.pts[c.pts.length - 1].y });
  const linkKinds = {};
  for (const r of json.routes) {
    const list = r.chains.map((id) => byId[id]); if (list.some((c) => !c)) { err('route ' + r.id + ' references missing chain'); continue; }
    for (let i = 0; i < list.length - 1; i++) {
      const a = chainEnds(list[i]), b = chainEnds(list[i + 1]), gap = b.sx - a.ex, dy = b.sy - a.ey; let kind = null;
      const sa = list[i], sb = list[i + 1], ya = sa.pts[0].x <= b.sx && b.sx <= a.ex ? surfY(sa, b.sx) : null;
      if (ya !== null && b.sy <= ya + 1 && ya - b.sy <= 62 && b.ex > b.sx) kind = 'branch';
      else if (b.ex > a.ex && gap <= 260 && dy >= -60) kind = gap <= 0 ? 'drop' : 'jump';
      else if (b.ex > a.ex && dy > 60 && gap <= 700) kind = 'drop';
      else if (json.water.some((w) => w.x <= a.ex + 1 && w.x + w.w >= b.sx - 1 && w.y <= b.sy + 2)) kind = 'swim';
      else if (b.ex > a.ex && gap <= 0 && dy >= -60) kind = 'drop';
      if (!kind) err('route ' + r.id + ': no legal link ' + list[i].id + ' -> ' + list[i + 1].id + ' (gap ' + gap.toFixed(0) + ', dy ' + dy.toFixed(0) + ')');
      (linkKinds[r.id] ||= []).push(kind);
    }
    const first = list[0], last = list[list.length - 1]; if (first.id !== sp.chain) err('route ' + r.id + ' must start at spawn chain');
    if (last.pts[last.pts.length - 1].x < json.triggers.finish.x) err('route ' + r.id + ' ends before finish');
  }
  const shared = json.merges.filter((m) => json.routes.every((r) => r.chains.includes(m.chain)) && m.chain !== sp.chain);
  if (shared.length < 2) err('routes must reconnect at least twice (shared merge chains: ' + shared.length + ')');
  for (const m of json.merges) if (!byId[m.chain]) err('merge chain missing ' + m.id);
  const mainGems = json.gems.filter((g) => g.route === 'main').length; if (mainGems < 100) err('main route has only ' + mainGems + ' gems (need 100+)');
  const pockets = json.chains.filter((c) => c.pocket); if (pockets.length < 2) err('need 2+ hidden pockets');
  for (const pk of pockets) { const xs = pk.pts.map((p) => p[0]); const n = json.gems.filter((g) => g.route === 'secret' && g.x >= Math.min(...xs) - 20 && g.x <= Math.max(...xs) + 20).length; if (!n) err('pocket ' + pk.id + ' has no gems'); }
  const tod = json.timeOfDay; for (let i = 1; i < tod.length; i++) if (!(tod[i].x > tod[i - 1].x && tod[i].t >= tod[i - 1].t)) err('timeOfDay not monotonic');
  if (!json.chains.some((c) => c.collapse)) warnings.push('no collapsing ice'); if (!json.water.length) err('no water');
  const maxY = Math.max(...Object.values(byId).flatMap((c) => c.pts.map((p) => p.y))); if (!(json.bounds.deathY > maxY)) err('deathY must be below all terrain');
  const ar = json.triggers.arena; if (!ar || !(ar.left < ar.right && ar.left <= json.triggers.finish.x + 5000 && ar.right <= json.bounds.maxX)) err('arena trigger invalid');
  else { for (const id of ['AWL', 'AWR']) if (!byId[id] || !byId[id].meta.inactive) err('arena wall ' + id + ' missing or not inactive'); if (!json.chains.filter((c) => c.route === 'arena' && !c.inactive).length) err('arena needs safe ledges'); }
  const fin2 = json.triggers.finish.x; if (!(fin2 > 0 && fin2 <= json.bounds.maxX)) err('finish out of bounds');
  const len = Math.max(...Object.values(byId).flatMap((c) => c.pts.map((p) => p.x)));
  return { errors, warnings, stats: { chains: json.chains.length, gems: json.gems.length, mainGems, length: len, linkKinds } };
}
