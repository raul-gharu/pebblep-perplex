// Sprite atlas, tiled terrain, bitmap text and parallax helpers. Everything draws with smoothing off (nearest neighbour).
export const REQUIRED = ['pebble_idle_0', 'pebble_run_0', 'pebble_jump_0', 'pebble_fall_0', 'pebble_slide_0', 'pebble_dive_0', 'pebble_swim_0', 'pebble_hurt_0', 'pebble_victory_0',
  'frostbot_move_0', 'frostbot_warn_0', 'frostbot_attack_0', 'snowhopper_idle', 'snowhopper_crouch', 'snowhopper_air', 'aquabot_swim_0', 'aquabot_warn_0', 'aquabot_attack_0',
  'blubber_hover_0', 'blubber_tell_0', 'blubber_exposed_0', 'blubber_hurt_0', 'blubber_defeat_0', 'gem_teal_0', 'gem_amber_0', 'gem_lav_0', 'gem_coral_0', 'heart_full', 'heart_empty', 'life_icon',
  'flag_off_0', 'flag_on_0', 'spikes', 'icicle', 'snowball', 'crusher_head', 'crusher_shaft', 'tile_snow', 'tile_ice', 'tile_rock', 'tile_cracked'];
const loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('cannot load ' + src)); i.src = src; });

export class Art {
  constructor(meta, sheet, bg) { this.meta = meta; this.sheet = sheet; this.bg = bg; this.pat = {}; this.patScale = 0; }
  has(n) { return !!this.meta.frames[n]; }
  draw(ctx, name, x, y, o = {}) {
    const f = this.meta.frames[name]; if (!f) return; const s = o.scale || 1;
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(Math.round(x), Math.round(y)); if (o.rot) ctx.rotate(o.rot); if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
    ctx.scale((o.flip || 1) * s, (o.flipY || 1) * s); ctx.drawImage(this.sheet, f[0], f[1], f[2], f[3], -f[4], -f[5], f[2], f[3]); ctx.restore();
  }
  size(name) { const f = this.meta.frames[name]; return f ? { w: f[2], h: f[3] } : { w: 0, h: 0 }; }
  textWidth(s, scale) { return (s.length * 6 - 1) * scale; }
  text(ctx, s, x, y, scale, color = '#fff', shadow = 'rgba(18,30,48,.85)') {
    const font = this.meta.font; s = String(s).toUpperCase();
    for (const [dx, dy, c] of [[scale, scale, shadow], [0, 0, color]]) { ctx.fillStyle = c;
      for (let i = 0; i < s.length; i++) { const g = font[s[i]] || font[' ']; for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (g[r][q] === '#') ctx.fillRect(Math.round(x + (i * 6 + q) * scale + dx), Math.round(y + r * scale + dy), scale, scale); } }
  }
  pattern(ctx, kind, scale) {
    if (this.patScale !== scale) { this.pat = {}; this.patScale = scale; }
    if (this.pat[kind]) return this.pat[kind]; const f = this.meta.frames['tile_' + kind]; if (!f) return null;
    const c = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(16 * scale, 16 * scale) : Object.assign(document.createElement('canvas'), { width: 16 * scale, height: 16 * scale });
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(this.sheet, f[0], f[1], 16, 16, 0, 0, 16 * scale, 16 * scale); return (this.pat[kind] = ctx.createPattern(c, 'repeat'));
  }
}
export async function loadArt(prefix = '') {
  const meta = await (await fetch(prefix + 'assets/sprites.json')).json(); const sheet = await loadImage(prefix + meta.image); const bg = {};
  for (const L of ['far', 'mid', 'near', 'cloud']) for (const tag of ['day', 'dusk']) bg[L + '_' + tag] = await loadImage(prefix + 'assets/bg_' + L + '_' + tag + '.png');
  return new Art(meta, sheet, bg);
}
