// Terrain-only route bot: proves each route is traversable with ordinary inputs. It does not dodge enemies/hazards.
import { inp } from './fixtures.mjs';
import { spawnPlayer } from '../src/level.js';

export function runRoute(lv, routeId, maxSeconds = 240, trace) {
  const json = lv.json, route = json.routes.find((r) => r.id === routeId), h = route.hints || {}; const c = spawnPlayer(lv);
  const used = new Set(), finishX = json.triggers.finish.x; let frames = 0, gems = new Set(), swimJumped = new Set(), result = { ok: false, reason: 'timeout' };
  const gemList = json.gems;
  for (; frames < maxSeconds * 60; frames++) {
    let I = { x: 1, y: 0 };
    if (c.mode === 'ground') {
      const ch = c.chain, rem = ch.total - c.s;
      if (h.autoJump && rem < c.v * 0.05 + 6 && c.v > 0) I.jumpPressed = true;
      for (const jx of h.jumpAtX || []) if (!used.has(jx) && c.x >= jx) { used.add(jx); I.jumpPressed = true; }
    } else if (c.mode === 'swim') {
      const w = c.water, right = w.x + w.w;
      if (w.exit === 'side') { I.y = 1; I.x = 1; }
      else if (c.x < right - 70) { I.x = 1; I.y = c.y > w.y + w.h * 0.5 ? -0.3 : 0; if (c.y < w.y + 60 && c.x < right - 70) I.y = 0.2; }
      else { I.x = 1; I.y = -1; if (c.y < w.y + 12 && !swimJumped.has(w.id + c.frame)) I.jumpPressed = true; }
    }
    c.step(inp(I));
    for (const g of gemList) if (!gems.has(g.id) && Math.abs(g.x - c.x) < 22 && Math.abs(g.y - (c.y - 12)) < 26) gems.add(g.id);
    if (trace) trace(frames, c);
    if (c.y > json.bounds.deathY) { result = { ok: false, reason: 'fell out of world at x=' + c.x.toFixed(0) + ' frame ' + frames }; break; }
    if (c.x >= finishX && c.mode === 'ground') { result = { ok: true, seconds: frames / 60 }; break; }
    if (!isFinite(c.x + c.y)) { result = { ok: false, reason: 'non-finite' }; break; }
  }
  return { ...result, gems: gems.size, x: c.x, y: c.y };
}
