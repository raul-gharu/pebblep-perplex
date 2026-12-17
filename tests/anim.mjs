import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chooseAnim, Animator, Scarf } from '../src/anim.js';
import { REQUIRED } from '../src/art.js';
const meta = JSON.parse(fs.readFileSync(new URL('../assets/sprites.json', import.meta.url), 'utf8'));
const out = []; const t = (n, f) => { try { f(); out.push([1, n]); } catch (e) { out.push([0, n + ' -> ' + e.message.split('\n')[0]]); } };
const pl = (o = {}) => ({ mode: 'ground', v: 0, vx: 0, vy: 0, dived: false, sliding: false, ...o }); const run = (o = {}) => ({ invuln: 0, playable: true, ...o });
t('A01 every sprite the renderer asks for exists in the atlas', () => { for (const n of REQUIRED) assert.ok(meta.frames[n], 'missing ' + n); });
t('A01 every animation frame exists and all pose names map to a sprite', () => { for (const [k, a] of Object.entries(meta.anims)) for (const f of a.frames) assert.ok(meta.frames['pebble_' + f], k + ':' + f); });
t('A01 pose selection follows gameplay state', () => {
  assert.equal(chooseAnim(pl(), run()), 'idle'); assert.equal(chooseAnim(pl({ v: 200 }), run()), 'run'); assert.equal(chooseAnim(pl({ sliding: true, v: 300 }), run()), 'slide');
  assert.equal(chooseAnim(pl({ mode: 'air', vy: -100 }), run()), 'jump'); assert.equal(chooseAnim(pl({ mode: 'air', vy: 100 }), run()), 'fall'); assert.equal(chooseAnim(pl({ mode: 'air', dived: true, vy: 200 }), run()), 'dive');
  assert.equal(chooseAnim(pl({ mode: 'swim' }), run()), 'swim'); assert.equal(chooseAnim(pl(), run({ invuln: 1.9 })), 'hurt'); assert.equal(chooseAnim(pl(), run({ invuln: 1.0 })), 'idle'); assert.equal(chooseAnim(pl(), run(), true), 'victory');
});
t('A01 run cadence follows real distance travelled, not time', () => {
  const x = new Animator(meta.anims); let adv = 0, last = x.update(1 / 60, pl({ v: 300 }), run()); for (let i = 0; i < 60; i++) { const f = x.update(1 / 60, pl({ v: 300 }), run()); if (f !== last) adv++; last = f; }
  const y = new Animator(meta.anims); let adv2 = 0, last2 = y.update(1 / 60, pl({ v: 60 }), run()); for (let i = 0; i < 60; i++) { const f = y.update(1 / 60, pl({ v: 60 }), run()); if (f !== last2) adv2++; last2 = f; } assert.ok(adv > adv2 * 3, adv + ' vs ' + adv2);
});
t('A01 reduced motion freezes looping poses on their first frame', () => { const a = new Animator(meta.anims); const s = new Set(); for (let i = 0; i < 120; i++) s.add(a.update(1 / 60, pl({ mode: 'swim' }), run(), false, true)); assert.equal(s.size, 1); });
t('A01 scarf trails opposite to travel, stays finite, and is purely cosmetic (no sim access)', () => {
  const s = new Scarf(6); for (let i = 0; i < 120; i++) s.update(1 / 60, 100 + i * 5, 50, 300, 0, 1); const p = s.p; for (let i = 1; i < p.length; i++) assert.ok(p[i].x < p[i - 1].x, 'segment ' + i); assert.ok(p.every((q) => isFinite(q.x + q.y)));
  const l = new Scarf(6); for (let i = 0; i < 120; i++) l.update(1 / 60, 500, 50, -300, 0, -1); assert.ok(l.p[5].x > l.p[0].x); const r = new Scarf(6); for (let i = 0; i < 200; i++) r.update(1 / 60, 0, 0, 0, 0, 1); assert.ok(r.p[5].x < 0 && r.p[5].y >= 0);
});
let f = 0; for (const [ok, n] of out) { if (!ok) f++; console.log((ok ? 'PASS ' : 'FAIL ') + n); } console.log((out.length - f) + '/' + out.length + ' art/anim tests passed'); process.exit(f ? 1 : 0);
