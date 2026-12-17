#!/usr/bin/env python3
"""Original pixel-art generator for Pebble the Penguin. Deterministic, palette-based, no external art.
Run: python3 tools/gen_assets.py   (needs Pillow). Writes assets/*.png + assets/sprites.json."""
import json, math, os, random
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets'); os.makedirs(OUT, exist_ok=True)
H = lambda h: (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16), 255)
P = {k: H(v) for k, v in dict(
    navy='#233B5D', navy_hi='#426487', shadow='#121E30', belly='#F1F0DF', beak='#F3A244', beak_d='#C8762E', scarf='#D63845', scarf_l='#F05257',
    white='#FFFFFF', steel='#536A7B', steel_d='#28384C', steel_l='#8AA0B3', amber='#E3A44A', purple='#6B3F8F', purple_d='#4A2A66', lav='#A685E8',
    teal='#29ADC0', teal_l='#73D9D7', teal_d='#153F71', coral='#D591BE', snow='#F3FAFC', ice='#B8E7F5', ice_m='#8FE0F4', sky='#72C9ED', stone='#41718D',
    cav='#172B4D', cav_m='#427BBA', cav_l='#62DCCD', yellow='#FFD23F', red='#D63845', grey='#8C95A3', grey_d='#5E6878', glow='#FFE9A0').items()}
CLEAR = (0, 0, 0, 0)
def new(w, h): return Image.new('RGBA', (w, h), CLEAR)
def rect(d, x0, y0, x1, y1, c): d.rectangle([x0, y0, x1, y1], fill=P[c] if isinstance(c, str) else c)
def ell(d, x0, y0, x1, y1, c): d.ellipse([x0, y0, x1, y1], fill=P[c])
def poly(d, pts, c): d.polygon(pts, fill=P[c])
def px(d, x, y, c): d.point((x, y), fill=P[c] if isinstance(c, str) else c)
def line(d, pts, c, w=1): d.line(pts, fill=P[c], width=w)

def edge_shade(img, dark='shadow', light=None, only=None):
    """Selective edge shading: bottom/right rim darkened, optional top/left rim lightened (minimal outline look)."""
    w, h = img.size; src = img.copy(); a = src.load(); o = img.load()
    for y in range(h):
        for x in range(w):
            if a[x, y][3] == 0: continue
            if only and a[x, y][:3] not in only: continue
            below = y + 1 >= h or a[x, y + 1][3] == 0; right = x + 1 >= w or a[x + 1, y][3] == 0
            above = y - 1 < 0 or a[x, y - 1][3] == 0; left = x - 1 < 0 or a[x - 1, y][3] == 0
            if below or right: o[x, y] = P[dark]
            elif light and (above or left): o[x, y] = P[light]
    return img

def place(img, w, h, pivot, bottom=None, cx=None):
    """Crop to content and re-place into a w*h canvas so that content bottom is at pivot y and centre x at pivot x."""
    bb = img.getbbox(); out = new(w, h)
    if not bb: return out
    c = img.crop(bb); x = pivot[0] - c.width // 2 if cx is None else cx - c.width // 2; y = (bottom if bottom is not None else pivot[1]) - c.height + 1
    out.alpha_composite(c, (max(0, x), max(0, y))); return out

# ------------------------------------------------------------------ Pebble
def pebble_upright(bob=0, blink=False, flip_up=0.0, foot=(0, 0), foot2=(0, 0), eye='open', beak_open=0, tuck=0, spread=0):
    """Side view facing right on a 48x48 canvas, feet baseline y=46. flip_up: flipper angle 0 (back) .. 1 (raised)."""
    im = new(48, 48); d = ImageDraw.Draw(im); b = bob
    # back foot, body, belly, head
    ell(d, 17 + foot2[0], 43 - tuck + foot2[1], 27 + foot2[0], 47 - tuck + foot2[1], 'beak_d')
    ell(d, 12, 12 + b, 34, 44 + b - tuck // 2, 'navy'); ell(d, 14, 14 + b, 22, 30 + b, 'navy_hi')
    ell(d, 21, 19 + b, 35, 44 + b - tuck // 2, 'belly')
    ell(d, 15, 4 + b, 35, 24 + b, 'navy'); ell(d, 17, 6 + b, 25, 14 + b, 'navy_hi')
    ell(d, 24, 8 + b, 36, 22 + b, 'belly')
    # eye
    if eye == 'open':
        rect(d, 29, 11 + b, 32, 14 + b, 'white'); rect(d, 31, 12 + b, 32, 14 + b, 'shadow')
        if blink: rect(d, 29, 11 + b, 32, 14 + b, 'belly'); line(d, [(29, 13 + b), (32, 13 + b)], 'shadow')
    elif eye == 'x':
        line(d, [(29, 11 + b), (32, 14 + b)], 'shadow'); line(d, [(32, 11 + b), (29, 14 + b)], 'shadow')
    elif eye == 'happy':
        line(d, [(29, 14 + b), (30, 12 + b), (32, 12 + b), (33, 14 + b)], 'shadow')
    # beak
    poly(d, [(35, 13 + b - beak_open), (43, 16 + b - beak_open), (35, 18 + b)], 'beak'); poly(d, [(35, 18 + b), (42, 18 + b + beak_open), (35, 20 + b + beak_open)], 'beak_d')
    # flipper (swings from back-down to raised-forward)
    a = flip_up
    fx, fy = 19, 25 + b
    tip = (int(fx - 8 + a * 18), int(fy + 10 - a * 24))
    poly(d, [(fx, fy - 3), (fx + 5, fy + 1), tip, (tip[0] - 3, tip[1] + 3)], 'navy_hi'); line(d, [(fx + 1, fy), tip], 'navy', 2)
    # front foot
    ell(d, 20 + spread + foot[0], 43 - tuck + foot[1], 32 + spread + foot[0], 47 - tuck + foot[1], 'beak')
    # scarf knot (tails are drawn at runtime)
    rect(d, 21, 20 + b, 27, 24 + b, 'scarf'); rect(d, 21, 20 + b, 27, 21 + b, 'scarf_l'); rect(d, 19, 22 + b, 21, 25 + b, 'scarf')
    return edge_shade(im, 'shadow', None, only={P['navy'][:3], P['belly'][:3], P['beak'][:3]})

def pebble_horizontal(fl=0.0, feet_up=0, bob=0):
    im = new(48, 48); d = ImageDraw.Draw(im); b = bob
    ell(d, 0, 35 + feet_up, 9, 41 + feet_up, 'beak_d')
    ell(d, 5, 28 + b, 37, 46 + b, 'navy'); ell(d, 8, 29 + b, 24, 34 + b, 'navy_hi'); ell(d, 8, 37 + b, 38, 46 + b, 'belly')
    ell(d, 30, 26 + b, 46, 44 + b, 'navy'); ell(d, 33, 27 + b, 41, 32 + b, 'navy_hi'); ell(d, 37, 32 + b, 47, 44 + b, 'belly')
    rect(d, 41, 33 + b, 43, 35 + b, 'white'); rect(d, 42, 34 + b, 43, 36 + b, 'shadow')
    poly(d, [(44, 38 + b), (47, 39 + b), (44, 41 + b)], 'beak')
    tipx, tipy = int(8 + 4 * fl), int(46 + 5 * fl)
    poly(d, [(16, 38 + b), (28, 39 + b), (tipx + 6, tipy + b), (tipx, tipy - 2 + b)], 'navy_hi'); line(d, [(18, 39 + b), (tipx + 3, tipy + b)], 'navy', 2)
    ell(d, 5, 40 + feet_up, 14, 46 + feet_up, 'beak')
    rect(d, 30, 30 + b, 35, 37 + b, 'scarf'); rect(d, 30, 30 + b, 35, 31 + b, 'scarf_l')
    return edge_shade(im, 'shadow', None, only={P['navy'][:3], P['belly'][:3], P['beak'][:3]})

def rot(img, ang, w=48, h=48, bottom=46):
    r = img.rotate(ang, resample=Image.NEAREST, expand=True); return place(r, w, h, (24, bottom))

def pebble_frames():
    F = {}
    for i, (b, bl, fu) in enumerate([(0, False, 0.1), (1, False, 0.12), (1, False, 0.2), (0, True, 0.1)]): F['idle_%d' % i] = pebble_upright(bob=b, blink=bl, flip_up=fu, beak_open=0)
    for i in range(6):
        t = i / 6 * 2 * math.pi; s = math.sin(t); c = math.cos(t)
        up = pebble_upright(bob=1 if i % 3 == 1 else 0, flip_up=0.15 + 0.1 * c, foot=(int(7 * s), -int(3 * max(0, -c))), foot2=(-int(7 * s), -int(3 * max(0, c))), spread=0)
        F['run_%d' % i] = rot(up, -9)
    F['jump_0'] = rot(pebble_upright(flip_up=0.85, tuck=6, foot=(2, 0), foot2=(-3, 0), beak_open=1), 4)
    F['fall_0'] = rot(pebble_upright(flip_up=0.7, foot=(4, 1), foot2=(-5, 1), spread=1, beak_open=2), -4)
    for i in range(2): F['slide_%d' % i] = place(pebble_horizontal(fl=0.1 * i, feet_up=-i, bob=0), 48, 48, (24, 46))
    F['dive_0'] = rot(pebble_horizontal(fl=0.0, feet_up=-1), -38, bottom=46)
    for i in range(4):
        fl = [0.0, 0.5, 1.0, 0.5][i]; F['swim_%d' % i] = place(pebble_horizontal(fl=fl, feet_up=-[0, 1, 2, 3][i], bob=-8), 48, 48, (24, 38), bottom=38)
    F['hurt_0'] = rot(pebble_upright(flip_up=0.9, eye='x', tuck=3, beak_open=3), 16)
    for i in range(2): F['victory_%d' % i] = pebble_upright(bob=-i * 3 if False else 0, flip_up=1.0, eye='happy', beak_open=2, tuck=4 * i, foot=(2, -4 * i), foot2=(-2, -4 * i))
    for k, v in list(F.items()): F[k] = place(v, 48, 48, (24, 46))
    return F

def ascii_preview(img, scale=1):
    pal = {P['navy'][:3]: 'N', P['navy_hi'][:3]: 'n', P['belly'][:3]: 'b', P['beak'][:3]: 'o', P['beak_d'][:3]: 'd', P['scarf'][:3]: 'R', P['scarf_l'][:3]: 'r', P['white'][:3]: 'w', P['shadow'][:3]: '#'}
    w, h = img.size; px_ = img.load(); rows = []
    for y in range(h): rows.append(''.join((pal.get(px_[x, y][:3], '?') if px_[x, y][3] else '.') for x in range(w)))
    return '\n'.join(rows)


# ------------------------------------------------------------------ Enemies and boss
def frostbot(state='move', k=0):
    im = new(32, 26); d = ImageDraw.Draw(im); lift = 1 if state == 'warn' else 0; sh = k
    rect(d, 3, 19, 28, 25, 'steel_d'); ell(d, 3, 19, 10, 25, 'steel'); ell(d, 21, 19, 28, 25, 'steel'); ell(d, 12, 20, 19, 25, 'steel')
    for cx in (6, 15, 24): px(d, cx + (sh if state == 'move' else 0) % 2, 22, 'steel_l')
    rect(d, 5, 8 - lift, 26, 20, 'steel'); rect(d, 5, 8 - lift, 26, 10 - lift, 'steel_l')
    ell(d, 9, 2 - lift, 20, 11 - lift, 'steel_l'); led = 'red' if state in ('warn', 'attack') else 'yellow'; rect(d, 14, 5 - lift, 18, 7 - lift, led)
    ang = 3 if state == 'attack' else 0
    poly(d, [(26, 9), (31 + ang, 13), (31 + ang, 23), (26, 20)], 'ice'); line(d, [(27, 11), (30 + ang, 14)], 'white')
    line(d, [(14, 2 - lift), (14, -0)], 'steel_d')
    if state == 'defeat':
        im = new(32, 26); d = ImageDraw.Draw(im); rect(d, 2, 18, 29, 25, 'steel_d'); rect(d, 6, 14, 26, 19, 'steel'); line(d, [(12, 15), (16, 18)], 'red'); line(d, [(16, 15), (12, 18)], 'red')
    return edge_shade(im, 'shadow', None, only={P['steel'][:3], P['steel_l'][:3]})

def snowhopper(state='idle'):
    im = new(24, 34); d = ImageDraw.Draw(im); top = {'idle': 20, 'crouch': 26, 'air': 16, 'defeat': 28}[state]
    if state != 'defeat':
        n = 5 if state != 'crouch' else 3; y0 = 33; step = (y0 - top) / n
        for i in range(n):
            ya, yb = y0 - i * step, y0 - (i + 1) * step; xa, xb = (6, 18) if i % 2 == 0 else (18, 6)
            line(d, [(xa, int(ya)), (xb, int(yb))], 'lav', 2)
        rect(d, 5, 32, 19, 33, 'purple_d')
    else: rect(d, 3, 30, 21, 33, 'purple_d')
    ytop = top - 14
    rect(d, 4, ytop, 20, top, 'purple'); rect(d, 4, ytop, 20, ytop + 2, 'lav'); rect(d, 4, top - 1, 20, top, 'purple_d')
    if state == 'defeat': line(d, [(8, ytop + 4), (11, ytop + 7)], 'white'); line(d, [(11, ytop + 4), (8, ytop + 7)], 'white')
    else:
        sq = 1 if state == 'crouch' else 3
        rect(d, 7, ytop + 4, 10, ytop + 3 + sq, 'white'); rect(d, 14, ytop + 4, 17, ytop + 3 + sq, 'white'); px(d, 9, ytop + 4, 'shadow'); px(d, 16, ytop + 4, 'shadow')
        line(d, [(8, ytop + 10), (16, ytop + 10)], 'shadow')
    line(d, [(12, ytop), (12, ytop - 3)], 'steel_l'); px(d, 12, ytop - 4, 'red')
    return edge_shade(im, 'shadow', None, only={P['purple'][:3]})

def aquabot(state='swim', k=0):
    im = new(32, 20); d = ImageDraw.Draw(im); wag = k * 2
    poly(d, [(0, 4 + wag), (8, 10), (0, 16 - wag)], 'teal_d'); ell(d, 4, 3, 29, 17, 'teal'); ell(d, 6, 11, 28, 17, 'teal_l'); poly(d, [(14, 3), (20, 0 if state != 'warn' else -0), (22, 5)], 'teal_d')
    poly(d, [(12, 15), (17, 19), (19, 15)], 'teal_d'); ell(d, 20, 6, 26, 12, 'white'); rect(d, 23, 8, 25, 10, 'red' if state in ('warn', 'attack') else 'shadow')
    line(d, [(26, 14), (29, 14)], 'shadow'); line(d, [(10, 8), (10, 13)], 'teal_d')
    if state == 'defeat':
        im = im.rotate(180, resample=Image.NEAREST); d = ImageDraw.Draw(im)
    return edge_shade(im, 'shadow', None, only={P['teal'][:3], P['teal_l'][:3]})

def blubber(state='hover', k=0):
    im = new(72, 48); d = ImageDraw.Draw(im)
    poly(d, [(8, 22), (64, 22), (58, 37), (14, 37)], 'purple_d'); poly(d, [(8, 22), (64, 22), (62, 26), (10, 26)], 'purple')
    rect(d, 20, 33, 52, 36, 'steel_d'); rect(d, 0, 23, 8, 33, 'steel'); rect(d, 0, 23, 8, 25, 'steel_l')
    if state not in ('defeat',):
        f = [0, 3][k % 2]; poly(d, [(0, 25), (-0, 25), (0, 31)], 'teal_l')
        poly(d, [(1, 34), (6, 34), (3, 42 + f)], 'teal_l' if state != 'tell' else 'yellow')
    ell(d, 24, 4, 48, 27, 'ice'); ell(d, 26, 6, 40, 14, 'white')
    ell(d, 29, 9, 45, 26, 'grey'); ell(d, 31, 10, 38, 15, 'grey_d' if False else 'steel_l')
    ell(d, 38, 16, 44, 22, 'steel_l'); rect(d, 36, 14, 38, 16, 'white'); rect(d, 41, 14, 43, 16, 'white'); px(d, 37, 15, 'shadow'); px(d, 42, 15, 'shadow')
    line(d, [(35, 12), (38, 13)], 'shadow', 1); line(d, [(43, 12), (40, 13)], 'shadow', 1); line(d, [(38, 20), (44, 20)], 'shadow'); px(d, 41, 18, 'shadow')
    line(d, [(34, 20), (30, 22)], 'steel_d'); line(d, [(45, 20), (49, 22)], 'steel_d')
    poly(d, [(31, 24), (43, 24), (40, 28), (34, 28)], 'purple')
    nose = 6 if state == 'tell' else 0
    poly(d, [(64, 24), (72 + nose - 1 if False else 71, 29), (64, 34)], 'steel_l'); line(d, [(66, 25), (70, 29)], 'steel'); line(d, [(66, 31), (69, 29)], 'steel')
    hatch = 'glow' if state == 'exposed' else 'steel_d'; rect(d, 30, 1, 42, 4, hatch)
    if state == 'exposed':
        rect(d, 32, -0, 40, 1, 'yellow'); px(d, 28, 0, 'white'); px(d, 44, 0, 'white'); px(d, 36, 0, 'white')
    for x in (14, 24, 34, 44, 54): px(d, x, 31, 'amber' if state != 'tell' else 'red')
    if state == 'hurt':
        a = im.load()
        for y in range(48):
            for x in range(72):
                if a[x, y][3]: a[x, y] = (255, 255, 255, 255) if (x + y) % 3 else P['ice']
    if state == 'defeat':
        im = im.rotate(-12, resample=Image.NEAREST, expand=False); d = ImageDraw.Draw(im)
        for (x, y) in [(20, 8), (24, 4), (30, 6), (44, 3), (50, 7)]: ell(d, x, y, x + 6, y + 5, 'steel_d')
    return edge_shade(im, 'shadow', None, only={P['purple'][:3], P['grey'][:3]})

# ------------------------------------------------------------------ World sprites
def gem(col, k):
    base, hi, lo = {'teal': ('teal', 'teal_l', 'teal_d'), 'amber': ('amber', 'glow', 'beak_d'), 'lav': ('lav', 'white', 'purple'), 'coral': ('coral', 'white', 'scarf')}[col]
    im = new(16, 16); d = ImageDraw.Draw(im); pts = [(8, 1), (13, 4), (15, 9), (11, 14), (5, 15), (1, 9), (3, 4)]
    poly(d, pts, base); poly(d, [(8, 1), (3, 4), (1, 9), (7, 8)], hi); poly(d, [(15, 9), (11, 14), (5, 15), (8, 9)], lo)
    line(d, [(8, 1), (8, 9)], hi); line(d, [(8, 9), (15, 9)], lo)
    spark = [(4, 3), (12, 5), (11, 11), (5, 10)][k % 4]; px(d, spark[0], spark[1], 'white')
    if k % 4 == 1: px(d, spark[0] + 1, spark[1], 'white'); px(d, spark[0] - 1, spark[1], 'white'); px(d, spark[0], spark[1] - 1, 'white'); px(d, spark[0], spark[1] + 1, 'white')
    return edge_shade(im, 'shadow', None, only={P[base][:3]})
def heart(kind):
    im = new(16, 16); d = ImageDraw.Draw(im)
    pts = [(2, 4), (4, 2), (6, 2), (8, 4), (10, 2), (12, 2), (14, 4), (14, 7), (8, 14), (2, 7)]
    if kind == 'full': poly(d, pts, 'scarf'); px(d, 4, 4, 'white'); px(d, 5, 3, 'scarf_l'); px(d, 4, 5, 'scarf_l'); line(d, [(8, 14), (14, 7)], 'shadow'); line(d, [(8, 14), (2, 7)], 'scarf')
    else: d.polygon(pts, outline=P['steel_l'], fill=P['steel_d'])
    return im
def life_icon():
    im = new(16, 16); d = ImageDraw.Draw(im); ell(d, 2, 1, 13, 14, 'navy'); ell(d, 7, 4, 14, 13, 'belly'); rect(d, 9, 6, 10, 7, 'shadow'); poly(d, [(13, 7), (16, 8), (13, 10)], 'beak'); rect(d, 3, 11, 8, 13, 'scarf')
    return edge_shade(im, 'shadow', None, only={P['navy'][:3]})
def flag(active, k):
    im = new(16, 44); d = ImageDraw.Draw(im); rect(d, 2, 2, 3, 43, 'steel_l'); rect(d, 3, 2, 3, 43, 'steel'); ell(d, 1, 0, 4, 3, 'amber')
    col, lo = ('teal_l', 'teal') if active else ('scarf_l', 'scarf'); w = [11, 12, 11, 10][k % 4]
    poly(d, [(4, 4), (4 + w, 6 + k % 2), (4 + w - 3, 10), (4 + w, 14 - k % 2), (4, 15)], col); poly(d, [(4, 10), (4 + w - 3, 10), (4 + w, 14 - k % 2), (4, 15)], lo)
    return im
def spikes():
    im = new(16, 14); d = ImageDraw.Draw(im); rect(d, 0, 11, 15, 13, 'steel_d')
    for i in range(3): x = 1 + i * 5; poly(d, [(x, 11), (x + 2, 1), (x + 4, 11)], 'steel_l'); line(d, [(x + 2, 1), (x + 4, 11)], 'steel')
    return im
def icicle():
    im = new(12, 28); d = ImageDraw.Draw(im); poly(d, [(0, 0), (11, 0), (9, 14), (6, 27), (3, 14)], 'ice'); poly(d, [(6, 0), (11, 0), (9, 14), (6, 27)], 'ice_m'); line(d, [(2, 2), (4, 12)], 'white'); rect(d, 0, 0, 11, 2, 'snow')
    return im
def snowball():
    im = new(12, 12); d = ImageDraw.Draw(im); ell(d, 0, 0, 11, 11, 'snow'); ell(d, 4, 4, 11, 11, 'ice'); px(d, 3, 2, 'white'); px(d, 2, 3, 'white'); return edge_shade(im, 'steel_l', None, only={P['ice'][:3]})
def crusher_head():
    im = new(64, 30); d = ImageDraw.Draw(im); rect(d, 0, 0, 63, 24, 'steel'); rect(d, 0, 0, 63, 3, 'steel_l'); rect(d, 0, 21, 63, 24, 'steel_d')
    for i in range(0, 64, 16): poly(d, [(i, 21), (i + 8, 21), (i + 4, 29)], 'steel_l'); poly(d, [(i + 8, 21), (i + 16, 21), (i + 12, 29)], 'steel_l')
    for i in range(6, 60, 12): px(d, i, 8, 'steel_d'); px(d, i, 16, 'steel_d')
    for i in range(0, 56, 14): poly(d, [(i + 4, 10), (i + 10, 10), (i + 14, 14), (i + 8, 14)], 'amber')
    return edge_shade(im, 'shadow', None, only={P['steel'][:3]})
def crusher_shaft():
    im = new(16, 16); d = ImageDraw.Draw(im); rect(d, 4, 0, 11, 15, 'steel_d'); rect(d, 5, 0, 6, 15, 'steel'); px(d, 8, 4, 'steel_l'); px(d, 8, 12, 'steel_l'); return im

# ------------------------------------------------------------------ Terrain tiles (16x16, tileable)
def tile(kind, seed):
    rng = random.Random(seed); im = Image.new('RGBA', (16, 16), {'snow': P['snow'], 'ice': P['ice'], 'rock': P['stone'], 'cracked': P['ice']}[kind]); a = im.load()
    spec = {'snow': ('ice', 'white', 14), 'ice': ('ice_m', 'white', 10), 'rock': ('steel_d', 'cav_m', 18), 'cracked': ('ice_m', 'steel_l', 10)}[kind]
    for _ in range(spec[2]): a[rng.randrange(16), rng.randrange(16)] = P[spec[0]]
    for _ in range(4): a[rng.randrange(16), rng.randrange(16)] = P[spec[1]]
    if kind == 'ice':
        for i in range(0, 16, 8):
            for j in range(5): a[(i + j) % 16, (j * 2 + i) % 16] = P['white']
    if kind == 'rock':
        for x in range(16): a[x, 7] = P['steel_d'] if x % 5 else P['stone']
    if kind == 'cracked':
        for i, (x, y) in enumerate([(2, 0), (3, 3), (6, 5), (7, 9), (10, 11), (11, 15)]): a[x, y] = P['steel_d']
    return im

# ------------------------------------------------------------------ Bitmap font (original 5x7)
FONT = """
0|.###.|#...#|#..##|#.#.#|##..#|#...#|.###.
1|..#..|.##..|..#..|..#..|..#..|..#..|.###.
2|.###.|#...#|....#|...#.|..#..|.#...|#####
3|.###.|#...#|....#|..##.|....#|#...#|.###.
4|...#.|..##.|.#.#.|#..#.|#####|...#.|...#.
5|#####|#....|####.|....#|....#|#...#|.###.
6|..##.|.#...|#....|####.|#...#|#...#|.###.
7|#####|....#|...#.|..#..|.#...|.#...|.#...
8|.###.|#...#|#...#|.###.|#...#|#...#|.###.
9|.###.|#...#|#...#|.####|....#|...#.|.##..
A|.###.|#...#|#...#|#####|#...#|#...#|#...#
B|####.|#...#|#...#|####.|#...#|#...#|####.
C|.###.|#...#|#....|#....|#....|#...#|.###.
D|###..|#..#.|#...#|#...#|#...#|#..#.|###..
E|#####|#....|#....|####.|#....|#....|#####
F|#####|#....|#....|####.|#....|#....|#....
G|.###.|#...#|#....|#.###|#...#|#...#|.###.
H|#...#|#...#|#...#|#####|#...#|#...#|#...#
I|.###.|..#..|..#..|..#..|..#..|..#..|.###.
J|..###|....#|....#|....#|#...#|#...#|.###.
K|#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#
L|#....|#....|#....|#....|#....|#....|#####
M|#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#
N|#...#|##..#|#.#.#|#..##|#...#|#...#|#...#
O|.###.|#...#|#...#|#...#|#...#|#...#|.###.
P|####.|#...#|#...#|####.|#....|#....|#....
Q|.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#
R|####.|#...#|#...#|####.|#.#..|#..#.|#...#
S|.####|#....|#....|.###.|....#|....#|####.
T|#####|..#..|..#..|..#..|..#..|..#..|..#..
U|#...#|#...#|#...#|#...#|#...#|#...#|.###.
V|#...#|#...#|#...#|#...#|#...#|.#.#.|..#..
W|#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#
X|#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#
Y|#...#|#...#|.#.#.|..#..|..#..|..#..|..#..
Z|#####|....#|...#.|..#..|.#...|#....|#####
:|.....|..#..|..#..|.....|..#..|..#..|.....
/|....#|....#|...#.|..#..|.#...|#....|#....
-|.....|.....|.....|#####|.....|.....|.....
.|.....|.....|.....|.....|.....|.##..|.##..
+|.....|..#..|..#..|#####|..#..|..#..|.....
x|.....|#...#|.#.#.|..#..|.#.#.|#...#|.....
!|..#..|..#..|..#..|..#..|..#..|.....|..#..
 |.....|.....|.....|.....|.....|.....|.....
"""
GLYPHS = {}
for ln in FONT.strip('\n').split('\n'):
    ch, *rows = ln.split('|'); GLYPHS[ch] = rows
def text_img(s, scale, fill, shadow=None):
    w = (len(s) * 6 - 1) * scale; im = new(w + scale, 7 * scale + scale); d = ImageDraw.Draw(im)
    for i, c in enumerate(s):
        for y, row in enumerate(GLYPHS.get(c, GLYPHS[' '])):
            for x, v in enumerate(row):
                if v == '#':
                    X, Y = (i * 6 + x) * scale, y * scale
                    if shadow: d.rectangle([X + scale, Y + scale, X + 2 * scale - 1, Y + 2 * scale - 1], fill=shadow)
                    d.rectangle([X, Y, X + scale - 1, Y + scale - 1], fill=fill(y) if callable(fill) else fill)
    return im
def logo():
    ice = [P['snow'], P['snow'], P['ice'], P['ice_m'], P['sky'], P['teal'], P['teal']]
    a = text_img('PEBBLE', 9, lambda y: ice[y], P['teal_d']); b = text_img('THE PENGUIN', 4, lambda y: ice[y], P['teal_d'])
    im = new(max(a.width, b.width) + 20, a.height + b.height + 30); im.alpha_composite(a, ((im.width - a.width) // 2, 4)); im.alpha_composite(b, ((im.width - b.width) // 2, a.height + 8))
    d = ImageDraw.Draw(im); y = a.height + b.height + 14; pts = [(10, y), (im.width // 2, y + 4), (im.width - 28, y + 1), (im.width - 12, y + 8), (im.width - 30, y + 12), (im.width // 2, y + 10)]
    d.polygon(pts, fill=P['scarf']); d.line([(14, y + 2), (im.width - 26, y + 3)], fill=P['scarf_l'], width=2); return im

# ------------------------------------------------------------------ Parallax backgrounds (tileable horizontally, 512 wide)
def ridge(w, h, base, amp, periods, seed, col, cap=None, snow_line=0.0):
    rng = random.Random(seed); ph = [rng.random() * 6.28 for _ in periods]; im = new(w, h); a = im.load()
    for x in range(w):
        y = base - sum(amp / (i + 1) * math.sin(2 * math.pi * p * x / w + ph[i]) for i, p in enumerate(periods))
        y = max(0, min(h - 1, int(y)))
        for yy in range(y, h): a[x, yy] = col
        if cap:
            for yy in range(y, min(h, y + 3 + int(snow_line * 4 * (1 + math.sin(2 * math.pi * 73 * x / w))))): a[x, yy] = cap
    return im
def bg_layers():
    out = {}
    for tag, (sky_hi, far, far_cap, mid, mid_cap, near, near_cap, cl) in {
        'day': ('#72C9ED', '#7FA9C9', '#F3FAFC', '#4E91B5', '#DDF3FA', '#2F6F95', '#B8E7F5', '#F3FAFC'),
        'dusk': ('#6a5a9c', '#7a6a9c', '#E9B7A0', '#5a4a86', '#E3A44A', '#3a3566', '#D591BE', '#E3A44A')}.items():
        out['bg_far_' + tag] = ridge(512, 200, 140, 55, (2, 5, 9), 1, H(far), H(far_cap), 0.8)
        out['bg_mid_' + tag] = ridge(512, 200, 150, 45, (3, 7, 12), 2, H(mid), H(mid_cap), 0.6)
        out['bg_near_' + tag] = ridge(512, 200, 150, 30, (4, 9, 16), 3, H(near), H(near_cap), 0.4)
        c = new(512, 120); d = ImageDraw.Draw(c); rng = random.Random(7)
        for _ in range(7):
            x, y = rng.randrange(512), rng.randrange(10, 90); w = rng.randrange(30, 70)
            for off in (-512, 0, 512): d.rounded_rectangle([x + off, y, x + off + w, y + 7], 3, fill=H(cl)[:3] + (200,)); d.rounded_rectangle([x + off + 8, y - 5, x + off + w - 10, y + 3], 3, fill=H(cl)[:3] + (200,))
        out['bg_cloud_' + tag] = c
    return out

# ------------------------------------------------------------------ Build and pack
ANIMS = {
    'idle': dict(frames=['idle_0', 'idle_1', 'idle_2', 'idle_3'], fps=4), 'run': dict(frames=['run_%d' % i for i in range(6)], fps=0),
    'jump': dict(frames=['jump_0'], fps=0), 'fall': dict(frames=['fall_0'], fps=0), 'slide': dict(frames=['slide_0', 'slide_1'], fps=6), 'dive': dict(frames=['dive_0'], fps=0),
    'swim': dict(frames=['swim_%d' % i for i in range(4)], fps=8), 'hurt': dict(frames=['hurt_0'], fps=0), 'victory': dict(frames=['victory_0', 'victory_1'], fps=3),
}
def build():
    S = {}
    for k, v in pebble_frames().items(): S['pebble_' + k] = (v, (24, 46))
    for st, k in [('move', 0), ('move', 1), ('warn', 0), ('attack', 0), ('defeat', 0)]: S['frostbot_%s_%d' % (st, k)] = (frostbot(st, k), (16, 25))
    for st in ('idle', 'crouch', 'air', 'defeat'): S['snowhopper_' + st] = (snowhopper(st), (12, 33))
    for st, k in [('swim', 0), ('swim', 1), ('warn', 0), ('attack', 0), ('defeat', 0)]: S['aquabot_%s_%d' % (st, k)] = (aquabot(st, k), (16, 10))
    for st in ('hover', 'tell', 'exposed', 'hurt', 'defeat'):
        for k in (0, 1): S['blubber_%s_%d' % (st, k)] = (blubber(st, k), (36, 24))
    for c in ('teal', 'amber', 'lav', 'coral'):
        for k in range(4): S['gem_%s_%d' % (c, k)] = (gem(c, k), (8, 8))
    S['heart_full'] = (heart('full'), (8, 8)); S['heart_empty'] = (heart('empty'), (8, 8)); S['life_icon'] = (life_icon(), (8, 8))
    for act in (0, 1):
        for k in range(4): S['flag_%s_%d' % ('on' if act else 'off', k)] = (flag(act, k), (3, 43))
    S['spikes'] = (spikes(), (8, 13)); S['icicle'] = (icicle(), (6, 0)); S['snowball'] = (snowball(), (6, 6)); S['crusher_head'] = (crusher_head(), (32, 29)); S['crusher_shaft'] = (crusher_shaft(), (8, 0))
    for i, kd in enumerate(('snow', 'ice', 'rock', 'cracked')): S['tile_' + kd] = (tile(kd, 11 + i), (0, 0))
    return S
def pack(S, width=512):
    items = sorted(S.items(), key=lambda kv: -kv[1][0].height); x = y = row = 0; pos = {}
    for name, (img, piv) in items:
        w, h = img.size
        if x + w + 1 > width: x = 0; y += row + 1; row = 0
        pos[name] = (x, y, w, h, piv[0], piv[1]); x += w + 1; row = max(row, h)
    atlas = new(width, y + row + 1)
    for name, (img, piv) in S.items(): atlas.alpha_composite(img, (pos[name][0], pos[name][1]))
    return atlas, pos
def main():
    S = build(); atlas, pos = pack(S); atlas.save(os.path.join(OUT, 'sprites.png'))
    meta = dict(image='assets/sprites.png', frames={k: v for k, v in pos.items()}, anims=ANIMS, font={k: v for k, v in GLYPHS.items()}, enemies=dict(frostbot=13, snowhopper=12, aquabot=12, blubber=28))
    json.dump(meta, open(os.path.join(OUT, 'sprites.json'), 'w'), separators=(',', ':'))
    for k, v in bg_layers().items(): v.save(os.path.join(OUT, k + '.png'))
    logo().save(os.path.join(OUT, 'logo.png'))
    print('sprites:', len(S), 'atlas', atlas.size)
if __name__ == '__main__':
    main()
