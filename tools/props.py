"""Bakes the soccer ball (stitched panels) and the tileable turf texture."""
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]; rng = np.random.default_rng(3)
def save(a, n, q=90): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(f'{out}/{n}.jpg', quality=q, subsampling=0)
def nrm(h, k, wrapy=True):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-gx, gy, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5
# ---- ball: 12 pentagons + 20 hexagons
p = (1 + 5 ** .5) / 2; ico = np.array([(0, a, b * p) for a in (-1, 1) for b in (-1, 1)] + [(a, b * p, 0) for a in (-1, 1) for b in (-1, 1)] + [(a * p, 0, b) for a in (-1, 1) for b in (-1, 1)], float); ico /= np.linalg.norm(ico[0])
dd = ico @ ico.T; nb = dd > .4; hexa = np.array([ico[[i, j, k]].mean(0) for i in range(12) for j in range(i) for k in range(j) if nb[i, j] and nb[j, k] and nb[i, k]]); hexa /= np.linalg.norm(hexa, axis=1, keepdims=True)
H, Wd = 1024, 2048; v, u = np.mgrid[0:H, 0:Wd]; th = (v + .5) / H * np.pi; ph = (u + .5) / Wd * 2 * np.pi
d = np.stack([-np.cos(ph) * np.sin(th), np.cos(th), np.sin(ph) * np.sin(th)], -1); C = np.concatenate([ico, hexa])
off = np.r_[np.full(12, .9393), np.full(20, .9150)]; s = (d @ C.T) / off                   # plane distances of a truncated icosahedron
o = np.argsort(-s, -1); a = np.take_along_axis(s, o[..., :2], -1); face = o[..., 0]; e = (a[..., 0] - a[..., 1])
seam = np.clip(e / .030, 0, 1); h = np.sqrt(np.clip(1 - (1 - seam) ** 2, 0, 1)); st = np.clip(1 - e / .006, 0, 1)
pent = face < 12; base = np.where(pent[..., None], np.array([.015, .02, .035]), np.array([.90, .91, .93]))
g2 = np.clip(1 - np.abs(e - .062) / .010, 0, 1) * ~pent; base = base * (1 - g2[..., None]) + np.array([.95, .55, .04]) * g2[..., None]
base *= (1 - .75 * st)[..., None]; save(base, 'ball'); grain = rng.random((H, Wd)) * .10 * h; save(nrm(h + grain, 1.6), 'ball_n', 92)
# ---- turf: thousands of overlapping blades on a repeating tile
Z = 1024; im = Image.new('RGB', (Z, Z), (14, 34, 9)); hm = Image.new('L', (Z, Z), 20); D, Dh = ImageDraw.Draw(im), ImageDraw.Draw(hm); n = 46000
for i in range(n):
    x, y = rng.random(2) * Z; an = rng.normal(0, 1.1) - np.pi / 2; L = rng.uniform(16, 40); k = i / n; w = int(rng.integers(2, 5)); b = .30 + .70 * k * rng.uniform(.7, 1.15)
    c = np.array([58, 118, 30]) * b + np.array([34, 14, 2]) * rng.random() ** 3 * b * 1.3; c = tuple(int(q) for q in np.clip(c, 0, 255)); dx, dy = np.cos(an) * L, np.sin(an) * L; bend = rng.normal(0, 6)
    for ox in (0, Z, -Z):
        for oy in (0, Z, -Z):
            if -50 < x + ox < Z + 50 and -50 < y + oy < Z + 50:
                q = [(x + ox, y + oy), (x + ox + dx * .5 + bend, y + oy + dy * .5), (x + ox + dx, y + oy + dy)]; D.line(q, fill=c, width=w); Dh.line(q, fill=int(40 + 210 * k), width=w)
T = np.asarray(im).astype('f4') / 255; hh = np.asarray(hm.filter(ImageFilter.GaussianBlur(1))).astype('f4') / 255
save(T, 'turf', 86); save(nrm(hh, 3.2), 'turf_n', 86)
