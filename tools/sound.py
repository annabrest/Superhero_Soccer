"""Cuts, mixes and synthesises every sound: python3 sound.py <folder with downloads> <output folder>"""
import subprocess, sys, os, numpy as np
SRC, OUT = sys.argv[1], sys.argv[2]; SR = 44100; os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(10)
def rd(f, a=0, b=None):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SRC}/{f}', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, 'f4').reshape(-1, 2).astype('f8'); return x[int(a * SR):int(b * SR) if b else None].copy()
def T(d): return np.arange(int(d * SR)) / SR
def st(x): return x if x.ndim == 2 else np.stack([x, x], 1)
def fade(x, i=.005, o=.05):
    x = st(x).copy(); n, m = max(1, int(i * SR)), max(1, int(o * SR)); x[:n] *= np.linspace(0, 1, n)[:, None]; x[-m:] *= (np.linspace(1, 0, m) ** 1.5)[:, None]; return x
def band(x, lo, hi):                                                    # soft band-pass
    X = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / SR); g = 1 / np.sqrt(1 + (f / hi) ** 6) / np.sqrt(1 + (lo / np.maximum(f, 1)) ** 6); return np.fft.irfft(X * (g[:, None] if x.ndim == 2 else g), len(x), axis=0)
def noise(d): return rng.standard_normal(int(d * SR))
def pad(x, d): x = st(x); return np.concatenate([x, np.zeros((int(d * SR), 2))])
def hall(x, d=1.4, wet=.35):                                            # big empty-bowl echo
    x = pad(x, d); n = int(d * SR); ir = band(rng.standard_normal((n, 2)) * np.exp(-np.arange(n) / SR * 5.5 / d)[:, None], 200, 3500); ir[:int(.03 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum()); m = len(x) + n
    return x + wet * np.fft.irfft(np.fft.rfft(x, m, axis=0) * np.fft.rfft(ir, m, axis=0), m, axis=0)[:len(x)]
def pitch(x, r): i = np.arange(0, len(x) - 1, r); return np.stack([np.interp(i, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)
def put(buf, x, t, g=1): i = int(t * SR); x = st(x); n = min(len(x), len(buf) - i); buf[i:i + n] += x[:n] * g
def save(name, x, rms=-18, kb=96, mono=False):
    x = st(x); w = SR // 5; loud = np.sqrt(max((x[i:i + w] ** 2).mean() for i in range(0, max(1, len(x) - w), w // 2))); x = x * 10 ** (rms / 20) / (loud + 1e-9); pk = abs(x).max()
    if pk > .92: x = np.tanh(x / pk * 1.5) / np.tanh(1.5) * .92 if pk > 1.4 else x * .92 / pk
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-ac', '1' if mono else '2', '-map_metadata', '-1', '-b:a', f'{kb}k', f'{OUT}/{name}.mp3'], input=x.astype('f4').tobytes(), check=True)
    print(f'{name:9s} {len(x) / SR:5.2f}s peak {abs(x).max():.2f} {os.path.getsize(f"{OUT}/{name}.mp3") // 1024} KB')
def loop(x, xf):                                                        # seamless: end melts into start, plus 0.25 s of overlap on both sides
    n = int(xf * SR); a = np.sqrt(np.linspace(0, 1, n))[:, None]; y = x[:-n].copy(); y[:n] = y[:n] * a + x[-n:] * a[::-1]; p = int(.25 * SR); return np.concatenate([y[-p:], y, y[:p]])
C = 'crowd/'
save('murmur', loop(rd(C + '10.mp3', 13.5, 29.5), 2.5), -20, 112)
save('roar', fade(rd(C + '04.mp3', 4.75, 12.2), .06, 3), -11, 112)
save('cheer', fade(rd(C + '05.mp3', 7.8, 14.5), .12, 3), -14, 96)
save('party', fade(rd(C + '01.mp3', 4.75, 25), .06, 4), -12, 112)
# a whole stand saying "ooooh": one free voice, sixty times, all slightly different
o = rd('raw/ooo.ogg', 0, 1.75)
def stand(shift, n=60):
    b = np.zeros((int(3 * SR), 2))
    for _ in range(n):
        v = fade(pitch(o, shift * 2 ** rng.normal(.15, .33)), .12, .5); p = rng.uniform(.15, .85); v = v[:, :1] * np.array([[1 - p, p]]); put(b, v, abs(rng.normal(0, .11)), rng.uniform(.4, 1))
    return band(hall(b, 1.2, .5), 120, 3800)
air = rd(C + '10.mp3', 20, 24.2)
def withair(x, g): a = np.zeros_like(x); put(a, fade(air, .3, 2), 0); return x / abs(x).max() + a / abs(a).max() * g
save('oooh', fade(withair(stand(1.25), .35), .01, 1), -14); save('aww', fade(withair(stand(.92), .25), .01, 1), -16)
# stomp stomp CLAP
bar = 2.0; b = np.zeros((int(bar * 2 * SR) + SR * 2, 2))
def many(make, t, n, j):
    for _ in range(n): p = rng.uniform(.2, .8); put(b, make()[:, None] * np.array([[1 - p, p]]), max(0, t + rng.normal(0, j)), rng.uniform(.4, 1))
stomp = lambda: band(noise(.16), 45, 170) * np.exp(-T(.16) * 28) * 3 + np.sin(2 * np.pi * 62 * T(.16)) * np.exp(-T(.16) * 24) * .5
clap = lambda: band(noise(.09), rng.uniform(700, 1200), rng.uniform(2000, 3400)) * np.exp(-T(.09) * 60) * 1.5
for k in (0, 1):
    many(stomp, .06 + k * bar, 40, .014); many(stomp, .56 + k * bar, 40, .014); many(clap, 1.06 + k * bar, 70, .016)
b = hall(b, 1.1, .45); L = int(bar * 2 * SR); y = b[:L].copy(); r = b[L:2 * L]; y[:len(r)] += r; p = int(.25 * SR); save('stomp', np.concatenate([y[-p:], y, y[:p]]), -15, 96)
# referee's whistle: two close tones and a rattling pea
def whistle(d): t = T(d); w = 1 + .5 * np.sin(2 * np.pi * 34 * t); return fade((np.sin(2 * np.pi * 2150 * t + 1.5 * np.sin(2 * np.pi * 34 * t)) + .7 * np.sin(2 * np.pi * 2480 * t) + band(noise(d), 1800, 4500) * .35) * w, .012, .05)
save('whistle', hall(whistle(.42), 1.0, .3), -21, 80); w3 = np.zeros((int(2.1 * SR), 2)); [put(w3, whistle(d), t) for t, d in ((0, .28), (.42, .28), (.84, 1.0))]; save('fulltime', hall(w3, 1.0, .3), -21, 80)
# ball sounds
t = T(.3); boot = np.sin(2 * np.pi * np.cumsum(70 + 120 * np.exp(-t * 45)) / SR) * np.exp(-t * 17) + band(noise(.3), 500, 3200) * np.exp(-t * 75) * .9
save('kick', hall(boot, .8, .18), -12, 80, True); t = T(.09); save('tap', fade(np.sin(2 * np.pi * np.cumsum(120 + 90 * np.exp(-t * 60)) / SR) * np.exp(-t * 50) + band(noise(.09), 400, 1800) * np.exp(-t * 110) * .4, .002, .02), -20, 64, True)
t = T(.35); save('catch', hall(np.sin(2 * np.pi * np.cumsum(95 + 60 * np.exp(-t * 40)) / SR) * np.exp(-t * 20) + band(noise(.35), 250, 1400) * np.exp(-t * 32) * .9, .7, .15), -13, 80, True)
def metal(f, d, k): t = T(d); return sum(a * np.sin(2 * np.pi * f * m * t + m) * np.exp(-t * k * (1 + m * .25)) for m, a in ((1, 1), (2.76, .7), (5.4, .45), (8.9, .25)))
save('post', hall(metal(430, 1.3, 3.2) + np.pad(band(noise(.05), 800, 6000), (0, int(1.3 * SR) - int(.05 * SR))) * .8, 1.2, .3), -14, 80); save('clank', hall(metal(270, .6, 9) + metal(391, .6, 11) * .6, .9, .25), -14, 80)
# robots talk in beeps
def beeps(seq):
    out = np.zeros(int((sum(d for _, _, d in seq) + .1) * SR)); i = 0
    for f0, f1, d in seq: t = T(d); f = np.linspace(f0, f1, len(t)); ph = 2 * np.pi * np.cumsum(f) / SR; s = np.tanh(2.2 * np.sin(ph)) * (1 + .4 * np.sin(2 * np.pi * 62 * t)); e = np.minimum(1, np.minimum(t / .008, (d - t) / .02)); out[i:i + len(t)] += s * e * .8; i += len(t)
    return hall(band(out, 250, 3800), .8, .25)
save('robotyay', beeps([(520, 520, .09), (660, 660, .09), (520, 780, .16), (0, 0, .05), (880, 990, .10), (1180, 1180, .22)]), -19, 80); save('robotsad', beeps([(620, 520, .16), (0, 0, .04), (480, 390, .18), (0, 0, .04), (340, 180, .42)]), -20, 80)
# powers and fire
z = fade(rd('raw/e_chargestart.wav', 0, 1.5), .002, 1.1); h = rd('raw/e_hit.wav', 0, 1.1); q = np.zeros((int(1.6 * SR), 2)); put(q, z, 0, .8); put(q, h, 0, 1); save('zap', q, -11); save('ready', fade(rd('raw/e_powerup.wav', 0, 1.1), .005, .4), -17)
save('shieldup', fade(rd('shield/space shield sounds - 4.wav', 0, 1.2), .01, .4), -13); save('shieldhit', fade(rd('raw/e_shieldhit.wav', 0, 1.2), .001, .4), -11); save('hum', loop(rd('raw/shieldhum.ogg', .2, 5), 1), -21, 64)
save('slow', fade(rd('raw/time.mp3', 0, 2.8), .02, 1.4), -14); save('slowend', fade(rd('raw/time.mp3', 0, 1.6)[::-1], .4, .1), -17); save('fire', fade(rd('raw/fireball.wav', .12, 1.9), .01, .5), -12); save('boom', fade(rd('raw/e_deathboom.wav', .15, 1.9), .002, 1), -10)
t = T(3.2); cr = band(noise(3.2) * (rng.random(len(t)) > .9994).cumsum() % 2, 900, 5000) * .15; save('burn', loop(st(band(noise(3.2), 60, 520) + cr), .4), -19, 64)
save('jet', loop(st(band(noise(3.4), 70, 420) * 1.0 + band(noise(3.4), 900, 5200) * .33), .5), -17, 80); t = T(.55); save('boost', fade(band(noise(.55), 200, 3600) * np.sin(np.pi * np.minimum(1, t / .55) ** .5), .01, .2), -15, 80)
# the stadium announcer
g = band(rd('ann/Sports/football/goal.wav', .12), 180, 5200); a = np.zeros((int(2.6 * SR), 2)); [put(a, g, d, k) for d, k in ((0, 1), (.19, .38), (.38, .18))]; save('goal', hall(a, 1.6, .5), -12, 96)
# a short brass fanfare for the trophy
def horn(n, d): f = 440 * 2 ** ((n - 69) / 12); t = T(d); e = np.minimum(1, t / .035) * np.minimum(1, (d - t) / .07); return sum(np.sin(2 * np.pi * f * k * (1 + dt) * t + 2.0 * np.exp(-t * 20) * 0 + .012 * f / 90 * np.sin(2 * np.pi * 5.2 * t)) * np.exp(-(k - 1) * (.42 + .35 * np.exp(-t * 25))) for k in range(1, 9) for dt in (-.0016, .0016)) * e
f = np.zeros((int(4.4 * SR), 2)); [put(f, horn(n - o, d), t0, g) for t0, d, ch in ((0, .17, (67, 64, 60)), (.2, .17, (67, 64, 60)), (.4, .17, (67, 64, 60)), (.6, .52, (72, 67, 64)), (1.2, .34, (69, 65, 60)), (1.6, .34, (71, 67, 62)), (2.0, 1.7, (72, 67, 64, 76))) for n in ch for o, g in ((0, .5), (12, .35))]; save('fanfare', hall(band(f, 90, 5500), 1.6, .4), -15, 96)
