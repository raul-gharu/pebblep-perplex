#!/usr/bin/env python3
"""Original deterministic music + SFX renderer for Pebble the Penguin (numpy synthesis, no samples, no external audio).
Scores below are the editable source. Usage: python3 tools/gen_audio.py [track ...]   (default: all)
Outputs assets/audio/<id>.ogg (+ .mp3 fallback) and assets/audio/manifest.json."""
import json, math, os, subprocess, sys
import numpy as np
from scipy import signal
import soundfile as sf

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'audio'); os.makedirs(OUT, exist_ok=True)
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def midi(n):
    if isinstance(n, (int, float)): return n
    base = NOTE[n[0]]; i = 1; acc = 0
    while n[i] in '#b': acc += 1 if n[i] == '#' else -1; i += 1
    return 12 * (int(n[i:]) + 1) + base + acc
def hz(n): return 440.0 * 2 ** ((midi(n) - 69) / 12)
def tt(d): return np.arange(int(d * SR)) / SR
def env(n, a=0.005, d=0.1, s=0.7, r=0.05):
    e = np.ones(n); na, nd, nr = int(a * SR), int(d * SR), int(r * SR)
    na = max(1, min(na, n)); e[:na] = np.linspace(0, 1, na)
    if nd and na + nd < n: e[na:na + nd] = np.linspace(1, s, nd); e[na + nd:] = s
    elif na < n: e[na:] = np.linspace(1, s, n - na)
    if nr and nr < n: e[-nr:] *= np.linspace(1, 0, nr)
    return e
def lp(x, fc, order=2): b, a = signal.butter(order, fc / (SR / 2), 'low'); return signal.lfilter(b, a, x)
def hp(x, fc, order=2): b, a = signal.butter(order, fc / (SR / 2), 'high'); return signal.lfilter(b, a, x)
def bp(x, lo, hi): b, a = signal.butter(2, [lo / (SR / 2), hi / (SR / 2)], 'band'); return signal.lfilter(b, a, x)
rng = np.random.RandomState(12345)

# ---------------- instruments (each returns mono array)
def epiano(f, d, v=1.0):
    t = tt(d); idx = 2.4 * np.exp(-6 * t) + 0.3
    y = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * 14 * t) * 0.35) + 0.35 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-4 * t) + 0.12 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-9 * t)
    return v * 0.5 * y * env(len(t), 0.004, 0.25, 0.45, 0.08)
def bass(f, d, v=1.0):
    t = tt(d); y = lp(signal.sawtooth(2 * np.pi * f * t), 1000) * 0.8 + 0.6 * np.sin(2 * np.pi * f * t)
    return v * 0.55 * y * env(len(t), 0.003, 0.12, 0.55, 0.04)
def chop(fs, d, v=1.0):
    t = tt(d); y = sum(signal.sawtooth(2 * np.pi * f * t) for f in fs) / len(fs); y = bp(y, 700, 3200)
    return v * 0.6 * y * env(len(t), 0.002, 0.04, 0.2, 0.02)
def brass(fs, d, v=1.0):
    t = tt(d); y = 0
    for f in fs: y = y + signal.sawtooth(2 * np.pi * f * 0.997 * t) + signal.sawtooth(2 * np.pi * f * 1.003 * t)
    y = lp(y / (2 * len(fs)), 2800); return v * 0.8 * y * env(len(t), 0.02, 0.15, 0.7, 0.07)
def lead(f, d, v=1.0):
    t = tt(d); vib = 1 + 0.006 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.25)
    y = signal.square(2 * np.pi * f * vib * t, duty=0.42) * 0.5 + 0.5 * signal.sawtooth(2 * np.pi * f * vib * 1.004 * t); y = lp(y, 3600)
    return v * 0.38 * y * env(len(t), 0.01, 0.08, 0.7, 0.05)
def strings(fs, d, v=1.0):
    t = tt(d); y = 0
    for f in fs:
        for dt in (0.994, 1.0, 1.006): y = y + signal.sawtooth(2 * np.pi * f * dt * t + dt * 3)
    y = lp(y / (3 * len(fs)), 2200); return v * 0.7 * y * env(len(t), 0.07, 0.1, 0.85, 0.1)
def pluck(f, d, v=1.0):
    t = tt(d); y = signal.sawtooth(2 * np.pi * f * t, width=0.5) * np.exp(-9 * t); return v * 0.5 * lp(y, 2400) * env(len(t), 0.002, 0.05, 0.5, 0.02)
def kick(v=1.0):
    t = tt(0.32); f = 48 + 90 * np.exp(-28 * t); ph = 2 * np.pi * np.cumsum(f) / SR; y = np.sin(ph) * np.exp(-9 * t) + 0.25 * hp(rng.randn(len(t)), 2500) * np.exp(-120 * t)
    return v * 1.0 * y
def snare(v=1.0):
    t = tt(0.25); n = bp(rng.randn(len(t)), 1400, 7500) * np.exp(-17 * t); return v * (0.9 * n + 0.45 * np.sin(2 * np.pi * 185 * t) * np.exp(-26 * t))
def hat(v=1.0, open_=False):
    t = tt(0.3 if open_ else 0.07); y = hp(rng.randn(len(t)), 7500) * np.exp(-(12 if open_ else 70) * t); return v * 0.5 * y
def tom(f, v=1.0):
    t = tt(0.4); fr = f * (0.62 + 0.38 * np.exp(-9 * t)); ph = 2 * np.pi * np.cumsum(fr) / SR; return v * 0.8 * np.sin(ph) * np.exp(-8 * t)
def crash(v=1.0):
    t = tt(1.4); return v * 0.35 * hp(rng.randn(len(t)), 5000) * np.exp(-3.2 * t)

class Mix:
    def __init__(self, seconds): self.n = int(seconds * SR); self.L = np.zeros(self.n); self.R = np.zeros(self.n)
    def add(self, t0, sig, pan=0.0, gain=1.0):
        i = int(t0 * SR)
        if i >= self.n: return
        sig = sig[: self.n - i] * gain; l, r = math.cos((pan + 1) * math.pi / 4), math.sin((pan + 1) * math.pi / 4)
        self.L[i:i + len(sig)] += sig * l * 1.414; self.R[i:i + len(sig)] += sig * r * 1.414
def finish(m, loop_len=None, peak=0.72):
    L, R = m.L, m.R
    if loop_len:                                   # fold the decay tail onto the start so the loop is seamless
        n = int(loop_len * SR); tailL, tailR = L[n:].copy(), R[n:].copy(); L, R = L[:n].copy(), R[:n].copy(); L[:len(tailL)] += tailL[:n]; R[:len(tailR)] += tailR[:n]
    x = np.stack([L, R], 1); x = np.tanh(x * 0.9) ; x = x / np.max(np.abs(x)) * peak
    if not loop_len:
        f = int(0.02 * SR); x[-f:] *= np.linspace(1, 0, f)[:, None]
    return x.astype(np.float32)

# ---------------- score helpers
def phrase(s):
    out = []
    for tok in s.split():
        st, nm, du = tok.split(':'); out.append((int(st), nm, int(du)))
    return out
CH = {  # name: (bass root, upper voicing)
 'Dm9': ('D2', ['F3', 'A3', 'C4', 'E4']), 'G13': ('G2', ['F3', 'B3', 'E4']), 'Cmaj9': ('C2', ['E3', 'G3', 'B3', 'D4']), 'Fmaj7#11': ('F2', ['A3', 'B3', 'E4']),
 'Bm7b5': ('B2', ['A3', 'D4', 'F4']), 'A7#9': ('A2', ['G3', 'C#4', 'C4']), 'Fmaj9': ('F2', ['A3', 'C4', 'E4', 'G4']), 'Em7': ('E2', ['G3', 'B3', 'D4']),
 'A7b13': ('A2', ['G3', 'C#4', 'F4']), 'Bb13': ('Bb2', ['A3', 'D4', 'G4']), 'Gm9': ('G2', ['Bb3', 'D4', 'F4', 'A4']),
 'Am9': ('A2', ['C4', 'E4', 'G4', 'B4']), 'Dmaj7': ('D2', ['F#3', 'A3', 'C#4', 'E4']), 'G6': ('G2', ['B3', 'D4', 'E4']), 'Fmaj7': ('F2', ['A3', 'C4', 'E4']), 'E7b9': ('E2', ['G#3', 'D4', 'F4']),
 'Dm': ('D2', ['D4', 'F4', 'A4']), 'Bb': ('Bb2', ['Bb3', 'D4', 'F4']), 'A': ('A2', ['A3', 'C#4', 'E4']), 'Gm': ('G2', ['G3', 'Bb3', 'D4']), 'F': ('F2', ['F3', 'A3', 'C4']), 'C': ('C3', ['C4', 'E4', 'G4']), 'A7': ('A2', ['A3', 'C#4', 'G4']),
}
def bar_len(bpm): return 4 * 60.0 / bpm

# ---------------- generic groove engine
def drums(m, t0, bpm, bars, style='funk', fills=(), hats=True, kick_pat=None):
    sd = 60.0 / bpm / 4
    kp = kick_pat or [0, 3, 6, 10]
    for b in range(bars):
        base = t0 + b * 16 * sd; last = b in fills
        for s in kp: m.add(base + s * sd, kick(0.95), 0, 0.9)
        if style == 'funk' or style == 'boss':
            for s in (4, 12): m.add(base + s * sd, snare(0.9), 0.05, 0.85)
            for s in (7, 15): m.add(base + s * sd, snare(0.35), 0.05, 0.5)
            if last:
                for s in (8, 9, 10, 11, 12, 13, 14, 15): m.add(base + s * sd, snare(0.5 + 0.06 * (s - 8)), 0.05, 0.7)
                m.add(base + 15.5 * sd, crash(), 0.2, 0.7)
        if hats:
            for s in range(16):
                if s == 14 and style == 'funk': m.add(base + s * sd, hat(0.8, True), 0.3, 0.5)
                elif s % 2 == 0: m.add(base + s * sd, hat(0.7), 0.3, 0.45)
                elif style == 'funk': m.add(base + s * sd, hat(0.3), 0.3, 0.35)
        if style == 'boss':
            for s, f in ((2, 110), (5, 90), (13, 130)): m.add(base + s * sd, tom(f), -0.3 if s != 13 else 0.3, 0.55)
def bass_line(m, t0, bpm, chords, pat='A', root_next=True):
    sd = 60.0 / bpm / 4
    for b, c in enumerate(chords):
        root = midi(CH[c][0]); nxt = midi(CH[chords[(b + 1) % len(chords)]][0]); base = t0 + b * 16 * sd
        P = {'A': [(0, 0, 2), (3, 0, 1), (6, 12, 1), (8, 0, 2), (10, 7, 1), (12, 0, 1), (14, 'ap', 1)],
             'B': [(0, 0, 3), (4, 12, 1), (6, 0, 1), (8, 7, 2), (11, 5, 1), (12, 0, 2), (15, 'ap', 1)],
             'S': [(0, 0, 8), (8, 7, 4), (12, 0, 3), (15, 'ap', 1)],
             'X': [(i, 0 if i % 4 != 2 else 12, 1) for i in range(0, 16, 2)] + [(15, 'ap', 1)]}[pat]
        for st, iv, du in P:
            n = (nxt - 1 if nxt > root else nxt + 1) if iv == 'ap' else root + iv
            m.add(base + st * sd, bass(hz(n), du * sd * 0.95), 0, 0.85)
def comp(m, t0, bpm, chords, steps=((0, 3), (3, 2), (6, 2), (10, 3), (13, 2)), instr=epiano, gain=0.5, pan=-0.25):
    sd = 60.0 / bpm / 4
    for b, c in enumerate(chords):
        base = t0 + b * 16 * sd
        for st, du in steps:
            for k, nm in enumerate(CH[c][1]): m.add(base + st * sd + k * 0.004, instr(hz(nm), du * sd * 1.1, 0.8), pan + 0.1 * k, gain)
def chops(m, t0, bpm, chords, steps=(2, 6, 10, 14), gain=0.4):
    sd = 60.0 / bpm / 4
    for b, c in enumerate(chords):
        for st in steps: m.add(t0 + (b * 16 + st) * sd, chop([hz(n) for n in CH[c][1][-3:]], 0.7 * sd, 0.9), 0.4, gain)
def hits(m, t0, bpm, chords, steps=((0, 2), (6, 1), (10, 2)), gain=0.5, oct_=12):
    sd = 60.0 / bpm / 4
    for b, c in enumerate(chords):
        for st, du in steps: m.add(t0 + (b * 16 + st) * sd, brass([hz(midi(n) + oct_) for n in CH[c][1]], du * sd * 1.2, 0.9), 0.2, gain)
def melody(m, t0, bpm, bar0, ph, instr=lead, gain=0.6, pan=0.15, transpose=0):
    sd = 60.0 / bpm / 4
    for st, nm, du in ph: m.add(t0 + (bar0 * 16 + st) * sd, instr(hz(midi(nm) + transpose), du * sd * 0.92, 0.9), pan, gain)

# ---------------- tracks
def track_frostfall():
    bpm = 152; bl = bar_len(bpm); bars = 40; m = Mix(bars * bl + 2.5)
    A = ['Dm9', 'Dm9', 'G13', 'G13', 'Cmaj9', 'Fmaj7#11', 'Bm7b5', 'A7#9']
    B = ['Fmaj9', 'Fmaj9', 'Em7', 'A7b13', 'Dm9', 'Bb13', 'Gm9', 'A7#9']
    C = ['Dm9', 'Dm9', 'Gm9', 'Gm9', 'Bb13', 'A7#9', 'Dm9', 'A7#9']
    seq = A + A + B + A + C; t0 = 0
    A1 = phrase('0:A4:2 3:D5:1 4:F5:2 7:E5:1 8:D5:3 12:C5:2 14:D5:2 16:E5:2 19:A4:1 20:C5:2 23:D5:1 24:E5:4')
    A2 = phrase('0:F5:2 3:E5:1 4:D5:2 7:C5:1 8:A4:3 12:G4:2 14:A4:2 16:B4:2 19:D5:1 20:E5:2 23:G5:1 24:F5:4')
    A3 = phrase('0:G5:2 3:E5:1 4:D5:2 7:E5:1 8:G5:3 12:A5:2 14:G5:2 16:F5:2 19:E5:1 20:D5:2 23:A4:1 24:B4:4')
    A4 = phrase('0:F5:2 3:D5:1 4:B4:2 7:D5:1 8:F5:3 12:E5:2 14:C#5:2 16:E5:2 19:C5:1 20:A4:2 23:C#5:1 24:D5:4')
    B1 = phrase('0:A5:3 4:G5:2 6:F5:2 8:E5:4 12:F5:2 14:A5:2 16:G5:3 20:E5:2 22:D5:2 24:C5:4 28:D5:2 30:E5:2')
    B2 = phrase('0:F5:2 2:A5:2 4:C6:3 8:A5:2 10:G5:2 12:F5:4 16:D5:3 20:F5:2 22:G5:2 24:A5:2 26:G5:1 27:F5:1 28:E5:4')
    B3 = phrase('0:D6:3 4:C6:2 6:A5:2 8:F5:3 12:G5:1 13:A5:3 16:Bb5:3 20:A5:2 22:G5:2 24:E5:2 26:C#5:2 28:D5:4')
    B4 = phrase('0:F5:2 3:G5:1 4:A5:4 8:C6:2 10:A5:2 12:G5:3 16:F5:2 18:E5:2 20:D5:6 28:C#5:2 30:E5:2')
    C1 = phrase('0:D5:6 8:F5:2 10:E5:2 12:D5:4')
    for b0 in (0, 8, 24):
        for k, ph in enumerate((A1, A2, A3, A4)): melody(m, t0, bpm, b0 + 2 * k, ph, gain=0.55 if b0 == 0 else 0.62)
    for k, ph in enumerate((B1, B2, B3, B4)): melody(m, t0, bpm, 16 + 2 * k, ph, gain=0.65, pan=0.2)
    melody(m, t0, bpm, 32, C1, gain=0.45); melody(m, t0, bpm, 36, C1, gain=0.5, transpose=12)
    bass_line(m, t0, bpm, seq[:32], 'A'); bass_line(m, 32 * bl, bpm, seq[32:], 'S')
    drums(m, 0, bpm, 32, 'funk', fills={7, 15, 23, 31}); drums(m, 32 * bl, bpm, 8, 'funk', hats=False, kick_pat=[0, 8], fills={7})
    comp(m, 0, bpm, seq[:32]); comp(m, 32 * bl, bpm, seq[32:], steps=((0, 8), (8, 8)), gain=0.55)
    chops(m, 8 * bl, bpm, seq[8:32]); hits(m, 8 * bl, bpm, seq[8:16]); hits(m, 16 * bl, bpm, seq[16:24], gain=0.55); hits(m, 24 * bl, bpm, seq[24:32], gain=0.6)
    hits(m, 38 * bl, bpm, seq[38:40], steps=((0, 2), (4, 2), (8, 2), (12, 2)), gain=0.65)
    return finish(m, bars * bl), bars * bl

def track_boss():
    bpm = 162; bl = bar_len(bpm); bars = 32; m = Mix(bars * bl + 2.5); sd = bl / 16
    A = ['Dm', 'Dm', 'Bb', 'A', 'Dm', 'Dm', 'Gm', 'A']; Bs = ['Bb', 'F', 'Gm', 'A', 'Bb', 'C', 'Dm', 'A']; Cs = ['Dm', 'Dm', 'Bb', 'A7', 'Gm', 'A', 'Dm', 'A7']
    seq = A + Bs + A + Cs
    for b, c in enumerate(seq):                      # string ostinato: 8th-note arpeggio of the chord, driving
        tri = CH[c][1]
        for k in range(8):
            nm = [tri[0], tri[2], tri[1], tri[2]][k % 4]; m.add(b * bl + k * 2 * sd, strings([hz(midi(nm) - (12 if k % 4 == 0 else 0))], 1.6 * sd, 0.8), -0.3 + 0.1 * (k % 4), 0.55)
    bass_line(m, 0, bpm, seq, 'X')
    drums(m, 0, bpm, 32, 'boss', fills={7, 15, 23, 31}, kick_pat=[0, 3, 6, 8, 10, 11, 14])
    for b0 in (0, 16, 24):                            # brass hits (danger motif) on beats 1, "and of 2", "4"
        hits(m, b0 * bl, bpm, seq[b0:b0 + 8], steps=((0, 2), (5, 1), (6, 1), (12, 2)), gain=0.6, oct_=0)
    H1 = phrase('0:D5:4 6:F5:2 8:A5:4 14:G5:2 16:F5:6 22:E5:2 24:D5:6'); H2 = phrase('0:Bb5:4 6:A5:2 8:G5:4 14:F5:2 16:E5:4 20:F5:2 22:G5:2 24:A5:8')
    H3 = phrase('0:D6:4 6:C6:2 8:Bb5:4 14:A5:2 16:G5:4 20:A5:2 22:Bb5:2 24:A5:8'); H4 = phrase('0:F5:2 2:G5:2 4:A5:4 8:Bb5:4 12:A5:2 14:G5:2 16:A5:8 24:C#6:2 26:E6:6')
    for k, ph in enumerate((H1, H2, H3, H4)): melody(m, 0, bpm, 8 + 2 * k, ph, instr=brass_lead, gain=0.62, pan=0.15)
    D = phrase('0:D5:2 2:C#5:2 4:C5:2 6:B4:2 8:Bb4:2 10:A4:2 12:C#5:2 14:E5:2')                 # chromatic "danger" figure
    for b0 in (24, 26, 28, 30): melody(m, 0, bpm, b0, D, instr=brass_lead, gain=0.55, pan=-0.1)
    for b0 in (0, 16): melody(m, 0, bpm, b0 + 4, phrase('0:A5:2 3:D6:1 4:A5:2 8:F5:4'), instr=lead, gain=0.4, pan=0.35)
    return finish(m, bars * bl), bars * bl
def brass_lead(f, d, v=1.0): return brass([f, f * 2], d, v) * 0.6
def track_title():
    bpm = 120; bl = bar_len(bpm); bars = 16; m = Mix(bars * bl + 2.5)
    seq = ['Cmaj9', 'Am9', 'Dmaj7', 'G6', 'Cmaj9', 'Am9', 'Dm9', 'G13', 'Fmaj7', 'Em7', 'Dm9', 'G13', 'Cmaj9', 'Am9', 'Dm9', 'G13']
    bass_line(m, 0, bpm, seq, 'B'); drums(m, 0, bpm, 16, 'funk', fills={7, 15}, kick_pat=[0, 6, 10]); comp(m, 0, bpm, seq, gain=0.5); chops(m, 4 * bl, bpm, seq[4:], gain=0.3)
    T1 = phrase('0:E5:1 2:G5:1 4:A5:2 6:G5:1 7:E5:1 8:D5:2 10:C5:2 12:D5:4 16:E5:1 18:G5:1 20:B5:2 22:A5:1 23:G5:1 24:E5:3 28:G5:4'); T2 = phrase('0:A5:2 2:G5:2 4:E5:2 6:D5:2 8:E5:3 12:D5:1 13:C5:3 16:D5:2 18:E5:2 20:G5:2 22:A5:2 24:B5:4 28:A5:4')
    for b0, ph in ((0, T1), (4, T1), (8, T2), (12, T2)): melody(m, 0, bpm, b0, ph, gain=0.58)
    return finish(m, bars * bl), bars * bl
def track_intro():
    bpm = 100; bl = bar_len(bpm); bars = 8; m = Mix(bars * bl + 3.0); sd = bl / 16
    seq = ['Am9', 'Fmaj7', 'Dm9', 'E7b9', 'Am9', 'Fmaj7', 'Dm9', 'E7b9']
    for b, c in enumerate(seq):
        for st, k in ((0, 0), (3, 2), (6, 1), (9, 3), (12, 2), (14, 1)):
            nm = CH[c][1][k % len(CH[c][1])]; m.add(b * bl + st * sd, pluck(hz(nm), 3 * sd, 0.9), -0.4 + 0.15 * k, 0.6)
        m.add(b * bl, bass(hz(CH[c][0]), 6 * sd, 0.8), 0, 0.7)
        if b % 2 == 1: m.add(b * bl + 8 * sd, tom(80), 0, 0.5)
    for b in range(2, 8): melody(m, 0, bpm, b, phrase('2:E5:1 6:A5:1 10:G5:1 14:C6:1'), instr=lambda f, d, v: pluck(f, d, v) * 0.9, gain=0.45, pan=0.4)
    m.add(7 * bl + 12 * sd, strings([hz('E3'), hz('G#3'), hz('B3')], 3.0, 0.9), 0, 0.5)
    return finish(m, None), bars * bl
def sting_victory():
    m = Mix(4.0); bpm = 132; sd = bar_len(bpm) / 16
    for k, (st, ch) in enumerate(((0, ['D4']), (2, ['F#4']), (4, ['A4']), (6, ['D5']))): m.add(st * sd, brass([hz(n) for n in ch] + [hz(midi(n) + 12) for n in ch], 2 * sd, 1.0), 0, 0.8)
    m.add(8 * sd, brass([hz(n) for n in ('D4', 'F#4', 'A4', 'D5')], 1.7, 1.0), 0, 1.0); m.add(8 * sd, crash(), 0.2, 0.9); m.add(8 * sd, kick(), 0, 1.0); m.add(8 * sd, bass(hz('D2'), 1.5, 1.0), 0, 0.9)
    for i, n in enumerate(('D5', 'F#5', 'A5', 'C#6', 'D6', 'F#6')): m.add(1.0 + 0.09 * i, epiano(hz(n), 1.2, 0.9), 0.3, 0.6)
    return finish(m, None), 4.0
def sting_gameover():
    m = Mix(3.6); sd = 0.14
    for i, n in enumerate(('F4', 'E4', 'Eb4', 'D4')): m.add(0.1 + i * 0.32, brass([hz(n)], 0.3, 0.9) * np.linspace(1, 0.8, int(0.3 * SR)), 0, 0.8)
    t = tt(1.1); f = 233 * np.exp(-0.9 * t); ph = 2 * np.pi * np.cumsum(f) / SR; sl = lp(signal.sawtooth(ph), 1400) * env(len(t), 0.03, 0.2, 0.8, 0.3); m.add(1.4, sl, 0, 0.8)
    m.add(2.6, bass(hz('G1'), 0.5, 1.0), 0, 0.9); m.add(2.6, kick(), 0, 0.9); m.add(2.62, epiano(hz('G4'), 0.6, 0.6), 0.3, 0.5)
    for i in range(4): m.add(0.9 + i * sd, snare(0.3 + 0.1 * i), 0, 0.5)
    return finish(m, None), 3.6

# ---------------- sound effects
def sfx_gem(): t = tt(0.5); y = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-k * t) for f, a, k in ((1568, 0.6, 7), (2349, 0.4, 9), (3136, 0.2, 14))) * np.minimum(1, t / 0.002); y[int(0.07 * SR):] += 0.5 * np.concatenate([np.zeros(int(0.07 * SR)), np.zeros(0)])[:0].sum() if False else 0; z = np.zeros(len(t)); k = int(0.07 * SR); z[k:] = sum(a * np.sin(2 * np.pi * f * t[:-k]) * np.exp(-8 * t[:-k]) for f, a in ((2093, 0.5), (3136, 0.3))); return 0.5 * (y + z)
def sfx_jump(): t = tt(0.18); f = 320 + 700 * t / 0.18; return 0.5 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-7 * t) * np.minimum(1, t / 0.004)
def sfx_dive(): t = tt(0.42); n = bp(rng.randn(len(t)), 300, 5000); sweep = np.exp(-4 * t) * np.sin(np.pi * np.minimum(1, t / 0.42)); return 0.7 * n * sweep
def sfx_slide(): t = tt(0.6); n = bp(rng.randn(len(t)), 1800, 6500) * (0.6 + 0.4 * np.sin(2 * np.pi * 11 * t)); n = n * np.minimum(1, np.minimum(t, 0.6 - t) / 0.05); return 0.35 * n
def sfx_splash(): t = tt(0.6); n = lp(rng.randn(len(t)), 2200) * np.exp(-7 * t); b = sum(np.sin(2 * np.pi * (500 + 300 * i) * (t - 0.12 * i).clip(0) * 2) * np.exp(-30 * (t - 0.12 * i).clip(0)) * (t > 0.12 * i) * 0.15 for i in range(1, 4)); return 0.8 * n + b
def sfx_hurt(): t = tt(0.4); f = 420 * np.exp(-3 * t); y = signal.square(2 * np.pi * np.cumsum(f) / SR) * np.exp(-6 * t) * 0.4 + 0.3 * hp(rng.randn(len(t)), 800) * np.exp(-18 * t); return y
def sfx_defeat(): t = tt(0.55); y = 0
def sfx_defeat():
    t = tt(0.55); y = np.zeros(len(t))
    for i, f in enumerate((1250, 870, 1830, 640)): d = int(0.06 * i * SR); n = len(t) - d; y[d:] += bp(rng.randn(n), f * 0.7, f * 1.4) * np.exp(-26 * tt(0.55)[:n]) * 0.6
    return y + 0.3 * np.sin(2 * np.pi * 140 * t) * np.exp(-20 * t)
def sfx_health(): t = tt(0.5); y = np.zeros(len(t)); \
    [y.__setitem__(slice(int(i * 0.07 * SR), None), y[int(i * 0.07 * SR):] + 0.4 * np.sin(2 * np.pi * f * t[: len(t) - int(i * 0.07 * SR)]) * np.exp(-7 * t[: len(t) - int(i * 0.07 * SR)])) for i, f in enumerate((660, 880, 1320))]; return y
def seq_tones(freqs, step, dur, tail=0.25, wave='sine', amp=0.4, decay=8):
    t = tt(step * (len(freqs) - 1) + dur + tail); y = np.zeros(len(t))
    for i, f in enumerate(freqs):
        s = int(i * step * SR); n = int(dur * SR); tt_ = tt(dur); w = np.sin(2 * np.pi * f * tt_) if wave == 'sine' else signal.square(2 * np.pi * f * tt_, 0.4) * 0.6
        y[s:s + n] += amp * w * np.exp(-decay * tt_) * np.minimum(1, tt_ / 0.003)
    return y
def sfx_extralife(): return seq_tones([784, 988, 1175, 1568, 1976, 2349], 0.075, 0.3, 0.4)
def sfx_checkpoint(): return seq_tones([880, 1109, 1319], 0.11, 0.45, 0.3, amp=0.35, decay=5) + seq_tones([440, 554, 659], 0.11, 0.45, 0.3, amp=0.2, decay=5)
def sfx_boss_hit(): t = tt(0.7); k = kick()[: len(t)]; k = np.pad(k, (0, len(t) - len(k))); n = bp(rng.randn(len(t)), 400, 4000) * np.exp(-12 * t) * 0.6; m_ = sum(np.sin(2 * np.pi * f * t) * np.exp(-9 * t) * 0.2 for f in (310, 523, 811)); return 0.9 * k + n + m_
def sfx_boss_defeat():
    t = tt(2.2); y = lp(rng.randn(len(t)), 900) * np.exp(-1.6 * t) * 0.6
    for i in range(9): s = int(i * 0.2 * SR); n = len(t) - s; f = 900 - 70 * i; y[s:] += bp(rng.randn(n), f * 0.6, f * 1.5) * np.exp(-14 * tt(2.2)[:n]) * 0.5
    y += 0.5 * np.sin(2 * np.pi * np.cumsum(180 * np.exp(-0.9 * t)) / SR) * np.exp(-1.2 * t); return y
def sfx_confirm(): return seq_tones([880, 1320], 0.05, 0.14, 0.05, 'sine', 0.35, 14)
def sfx_cancel(): return seq_tones([660, 440], 0.05, 0.14, 0.05, 'sine', 0.35, 14)
def sfx_crusher(): t = tt(0.35); return 0.8 * np.sin(2 * np.pi * 70 * t) * np.exp(-14 * t) + 0.5 * lp(rng.randn(len(t)), 1500) * np.exp(-25 * t)
def sfx_icicle(): t = tt(0.4); return 0.5 * sum(np.sin(2 * np.pi * f * t) * np.exp(-k * t) for f, k in ((2800, 22), (3700, 30), (4400, 40))) + 0.2 * hp(rng.randn(len(t)), 5000) * np.exp(-40 * t)
def sfx_snowball(): t = tt(0.3); return 0.7 * lp(rng.randn(len(t)), 1800) * np.exp(-18 * t) * (1 - np.exp(-300 * t))

TRACKS = {'title': (track_title, True, 'Pebble\'s Adventure'), 'frostfall': (track_frostfall, True, 'Frostfall Funk'), 'boss': (track_boss, True, 'Seal the Deal'), 'intro': (track_intro, False, 'The Missing Pebbles'),
          'victory': (sting_victory, False, 'Cool as Ice'), 'gameover': (sting_gameover, False, 'Slippery Situation')}
SFX = {k[4:]: v for k, v in list(globals().items()) if k.startswith('sfx_')}
def write(name, x, loop_len=None):
    if x.ndim == 1: x = np.stack([x, x], 1)
    x = x.astype(np.float32); pk = float(np.max(np.abs(x))); 
    if pk > 0.75: x = x * (0.75 / pk)
    wav = os.path.join(OUT, name + '.wav'); sf.write(wav, x, SR, subtype='PCM_16')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libvorbis', '-q:a', '4', os.path.join(OUT, name + '.ogg')], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '128k', os.path.join(OUT, name + '.mp3')], check=True); os.remove(wav)
def main(args):
    manifest = {'tracks': {}, 'sfx': {}}
    for tid, (fn, loop, title) in TRACKS.items():
        if args and tid not in args: continue
        x, dur = fn(); write(tid, x); manifest['tracks'][tid] = dict(title=title, loop=loop, duration=round(dur, 3))
    for sid, fn in SFX.items():
        if args and sid not in args: continue
        y = fn(); y = np.asarray(y, dtype=np.float64); y = y / (np.max(np.abs(y)) + 1e-9) * 0.8; write('sfx_' + sid, y); manifest['sfx'][sid] = dict(duration=round(len(y) / SR, 3))
    mp = os.path.join(OUT, 'manifest.json'); old = json.load(open(mp)) if os.path.exists(mp) else {'tracks': {}, 'sfx': {}}; old['tracks'].update(manifest['tracks']); old['sfx'].update(manifest['sfx']); old['formats'] = ['ogg', 'mp3']
    json.dump(old, open(mp, 'w'), indent=1); print('rendered', list(manifest['tracks']), list(manifest['sfx']))
if __name__ == '__main__':
    main(sys.argv[1:])
