#!/usr/bin/env python3
"""Asset checks: bounds, non-empty, palette adherence, animation frames differ, pivots/baselines, background tileability."""
import json, os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__)); import gen_assets as G
A = os.path.join(os.path.dirname(__file__), '..', 'assets'); meta = json.load(open(os.path.join(A, 'sprites.json'))); atlas = Image.open(os.path.join(A, 'sprites.png')).convert('RGBA')
pal = {c[:3] for c in G.P.values()}; errs = []; W, H = atlas.size; ap = atlas.load()
def px_(n): x, y, w, h, *_ = meta['frames'][n]; return atlas.crop((x, y, x + w, y + h))
for n, (x, y, w, h, pxv, pyv) in meta['frames'].items():
    if x < 0 or y < 0 or x + w > W or y + h > H: errs.append('out of bounds ' + n)
    im = px_(n); bb = im.getbbox()
    if not bb: errs.append('empty frame ' + n); continue
    if not (0 <= pxv <= w and 0 <= pyv <= h): errs.append('pivot outside ' + n)
    for (r, g, b, a) in list(im.get_flattened_data() if hasattr(im, 'get_flattened_data') else im.getdata()):
        if a and (a != 255 or (r, g, b) not in pal): errs.append('off-palette pixel in ' + n + str((r, g, b, a))); break
for n in [k for k in meta['frames'] if k.startswith('pebble_')]:
    x, y, w, h, *_ = meta['frames'][n]
    if (w, h) != (48, 48): errs.append('pebble frame size ' + n)
    bb = px_(n).getbbox()
    if n.split('_')[1] in ('idle', 'run', 'slide', 'victory_0') and not (43 <= bb[3] - 1 <= 47): errs.append('baseline off ' + n + ' ' + str(bb))
for an, a in meta['anims'].items():
    fr = [px_('pebble_' + f).tobytes() for f in a['frames']]
    if len(set(fr)) != len(fr): errs.append('duplicate frames in anim ' + an)
sil = {n: tuple(px_(n).getchannel('A').tobytes()) for n in ['pebble_idle_0', 'pebble_run_0', 'pebble_jump_0', 'pebble_fall_0', 'pebble_slide_0', 'pebble_dive_0', 'pebble_swim_0', 'pebble_hurt_0', 'pebble_victory_0']}
names = list(sil)
for i in range(len(names)):
    for j in range(i + 1, len(names)):
        d = sum(1 for a, b in zip(sil[names[i]], sil[names[j]]) if (a > 0) != (b > 0))
        if d < 60: errs.append('poses too similar: %s vs %s (%d px)' % (names[i], names[j], d))
for tag in ('day', 'dusk'):
    for L in ('far', 'mid', 'near'):
        im = Image.open(os.path.join(A, 'bg_%s_%s.png' % (L, tag))).convert('RGBA'); a, b = im.getpixel((0, 150)), im.getpixel((511, 150))
        top0 = next(y for y in range(im.height) if im.getpixel((0, y))[3]); top1 = next(y for y in range(im.height) if im.getpixel((511, y))[3])
        if abs(top0 - top1) > 7: errs.append('background not tileable %s_%s (%d vs %d)' % (L, tag, top0, top1))
fr = [k for k in meta['frames']]
print('frames:', len(fr), 'atlas', atlas.size, 'palette colours:', len(pal)); print('ERRORS:' if errs else 'asset checks passed'); [print(' -', e) for e in errs]; sys.exit(1 if errs else 0)
