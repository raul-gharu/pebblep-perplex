#!/usr/bin/env python3
"""Audio checks on the rendered files: duration, clipping, loop seam, tempo, loudness, silence, size."""
import json, os, subprocess, sys, tempfile
import numpy as np, soundfile as sf
A = os.path.join(os.path.dirname(__file__), '..', 'assets', 'audio'); man = json.load(open(os.path.join(A, 'manifest.json'))); errs = []; rows = []
SPEC = {'title': (28, 60, 115, 125), 'frostfall': (60, 100, 145, 160), 'boss': (45, 90, 150, 175), 'intro': (15, 25, 90, 110), 'victory': (2, 6, None, None), 'gameover': (2, 6, None, None)}
def load(name):
    with tempfile.TemporaryDirectory() as d:
        w = os.path.join(d, 'x.wav'); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', os.path.join(A, name + '.ogg'), w], check=True); x, sr = sf.read(w); return x, sr
def bpm_est(x, sr, lo, hi):
    m = x.mean(1) if x.ndim > 1 else x; hop = 512; e = np.array([np.sqrt(np.mean(m[i:i + 1024] ** 2)) for i in range(0, len(m) - 1024, hop)]); o = np.maximum(0, np.diff(e)); o -= o.mean()
    ac = np.correlate(o, o, 'full')[len(o) - 1:]; fps = sr / hop; best = None
    for b in np.arange(lo * 0.9, hi * 1.1, 0.25):
        lag = 60 / b * fps; v = sum(ac[int(round(lag * k))] for k in (1, 2, 4, 8) if int(round(lag * k)) < len(ac)); best = (v, b) if best is None or v > best[0] else best
    return best[1]
for tid, (lo_d, hi_d, lo_b, hi_b) in SPEC.items():
    x, sr = load(tid); dur = len(x) / sr; pk = float(np.max(np.abs(x))); rms = float(np.sqrt(np.mean(x ** 2)))
    if not lo_d <= dur <= hi_d: errs.append('%s duration %.1fs outside %d-%d' % (tid, dur, lo_d, hi_d))
    if pk >= 0.97: errs.append('%s peak %.3f (clipping risk)' % (tid, pk))
    if rms < 0.03: errs.append('%s too quiet (rms %.3f)' % (tid, rms))
    seam = ''
    if man['tracks'][tid]['loop']:
        n = int(0.05 * sr); a = x[-n:]; b = x[:n]; jump = float(np.max(np.abs(x[0] - x[-1]))); nat = float(np.percentile(np.abs(np.diff(x, axis=0)), 99.9)); env_a = np.sqrt(np.mean(a ** 2)); env_b = np.sqrt(np.mean(b ** 2))
        # the loop start is a drum onset, so the seam may jump as much as the loudest natural transient in the track, and no more
        if jump > nat * 1.25: errs.append('%s loop seam click %.3f > natural transient %.3f' % (tid, jump, nat))
        seam = 'seam jump %.3f (natural transient %.3f), end/start rms %.3f/%.3f' % (jump, nat, env_a, env_b)
    est = bpm_est(x, sr, lo_b, hi_b) if lo_b else None
    if est and not (lo_b * 0.97 <= est <= hi_b * 1.03) and not any(abs(est * k - (lo_b + hi_b) / 2) < 6 for k in (0.5, 1, 2)): errs.append('%s tempo estimate %.1f outside %d-%d' % (tid, est, lo_b, hi_b))
    rows.append('%-10s %5.1fs peak %.2f rms %.3f %s %s size ogg %dKB' % (tid, dur, pk, rms, ('bpm~%.0f' % est) if est else '', seam, os.path.getsize(os.path.join(A, tid + '.ogg')) // 1024))
for sid in man['sfx']:
    x, sr = load('sfx_' + sid); pk = float(np.max(np.abs(x)))
    if pk >= 0.97: errs.append('sfx %s peak %.2f' % (sid, pk))
    if len(x) / sr > 2.5: errs.append('sfx %s too long' % sid)
    if np.sqrt(np.mean(x ** 2)) < 0.01: errs.append('sfx %s silent' % sid)
    rows.append('sfx %-11s %.2fs peak %.2f' % (sid, len(x) / sr, pk))
tot = sum(os.path.getsize(os.path.join(A, f)) for f in os.listdir(A) if f.endswith('.ogg')); print('\n'.join(rows)); print('total ogg size: %.1f MB' % (tot / 1e6))
print('ERRORS:' if errs else 'audio checks passed'); [print(' -', e) for e in errs]; sys.exit(1 if errs else 0)
