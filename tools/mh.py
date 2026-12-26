"""Loads the MakeHuman (CC0) base body and shapes it with its sculpted targets."""
import gzip, json, numpy as np

TARGETS = {'african-male-young': .34, 'asian-male-young': .33, 'caucasian-male-young': .33,
           'universal-male-young-maxmuscle-averageweight': .62, 'universal-male-young-averagemuscle-averageweight': .38,
           'male-young-maxmuscle-averageweight-idealproportions': .8, 'torso-vshape-incr': .45,
           'torso-muscle-pectoral-incr': .3, 'l-upperarm-shoulder-muscle-incr': .4, 'r-upperarm-shoulder-muscle-incr': .4}

def load(d):
    V, T, F, g = [], [], {}, None
    for l in open(f'{d}/base.obj'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '): T.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('g '): g = l.split()[1]
        elif l.startswith('f '): F.setdefault(g, []).append([[int(y) - 1 for y in x.split('/')[:2]] for x in l.split()[1:]])
    V, T = np.array(V), np.array(T)
    J = {k: sorted({c[0] for f in F[k] for c in f}) for k in F if k.startswith('joint')}
    for n, w in TARGETS.items():
        for l in gzip.open(f'{d}/t/{n}.gz', 'rt'):
            if l[0] in '#\n': continue
            i, x, y, z = l.split(); V[int(i)] += w * np.array([float(x), float(y), float(z)])
    return V, T, F, J

def skeleton(d, V, J):
    rig = json.load(open(f'{d}/rig.json')); out = {}
    def pt(e):
        if e['strategy'] == 'CUBE': return V[J[e['cube_name']]].mean(0)
        if e['strategy'] == 'MEAN': return V[e['vertex_indices']].mean(0)
        return V[e['vertex_index']]
    for n, b in rig.items(): out[n] = dict(parent=b['parent'], head=pt(b['head']), tail=pt(b['tail']))
    out['Root']['head'] = out['Root']['head'] * [0, 1, 0]
    order = []
    def add(n):
        if n in order: return
        if out[n]['parent']: add(out[n]['parent'])
        order.append(n)
    for n in out: add(n)
    return {n: out[n] for n in order}

def weights(d, names, nv):
    W = np.zeros((nv, len(names)), np.float32)
    for n, l in json.load(open(f'{d}/w.json'))['weights'].items():
        if n in names and l:
            a = np.array(l); W[a[:, 0].astype(int), names.index(n)] = a[:, 1]
    W[W.sum(1) == 0, 0] = 1
    return W / W.sum(1, keepdims=True)

def tris(faces):
    out = []
    for f in faces:
        for i in range(1, len(f) - 1): out.append([f[0], f[i], f[i + 1]])
    return np.array(out)            # (n,3,2): vertex, uv

def normals(V, t):
    n = np.cross(V[t[:, 1]] - V[t[:, 0]], V[t[:, 2]] - V[t[:, 0]]); N = np.zeros_like(V)
    for k in range(3): np.add.at(N, t[:, k], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)

def smooth(V, faces, ids, it, lam=.5, mu=None):
    """Laplacian (or Taubin, with mu) smoothing of the given vertices."""
    E = {tuple(sorted((f[i][0], f[(i + 1) % len(f)][0]))) for f in faces for i in range(len(f))}
    E = np.array(list(E)); D = np.zeros(len(V)); m = np.zeros(len(V)); m[ids] = 1
    np.add.at(D, E[:, 0], 1); np.add.at(D, E[:, 1], 1); V = V.copy()
    for i in range(it):
        for k in ([lam] if mu is None else [lam, mu]):
            S = np.zeros_like(V); np.add.at(S, E[:, 0], V[E[:, 1]]); np.add.at(S, E[:, 1], V[E[:, 0]])
            V += (m * k)[:, None] * np.where(D[:, None] > 0, S / np.maximum(D, 1)[:, None] - V, 0)
    return V

def bake(uv, tri_uv, attrs, size, pad=6):
    """Rasterises per-corner attributes (n,3,k) into UV space. Returns image and coverage."""
    k = attrs.shape[2]; img = np.zeros((size, size, k), np.float32); cov = np.zeros((size, size), bool)
    P = uv[tri_uv] * size; P[..., 1] = size - P[..., 1]
    for p, a in zip(P, attrs):
        x0, y0 = np.maximum(np.floor(p.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int) + 1, size)
        d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(d) < 1e-9 or x1 <= x0 or y1 <= y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
        a0 = ((p[1, 1] - p[2, 1]) * (X - p[2, 0]) + (p[2, 0] - p[1, 0]) * (Y - p[2, 1])) / d
        a1 = ((p[2, 1] - p[0, 1]) * (X - p[2, 0]) + (p[0, 0] - p[2, 0]) * (Y - p[2, 1])) / d
        a2 = 1 - a0 - a1; m = (a0 >= -.02) & (a1 >= -.02) & (a2 >= -.02)
        img[y0:y1, x0:x1][m] = (a0[m, None] * a[0] + a1[m, None] * a[1] + a2[m, None] * a[2]); cov[y0:y1, x0:x1] |= m
    return img, cov

def dilate(img, cov, n=8):
    img, cov = img.copy(), cov.copy()
    for _ in range(n):
        for ax, s in ((0, 1), (0, -1), (1, 1), (1, -1)):
            c = np.roll(cov, s, ax); m = c & ~cov; img[m] = np.roll(img, s, ax)[m]; cov |= m
    return img
