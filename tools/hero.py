"""Builds hero.glb: MakeHuman body (CC0) + our own superhero suit + CMU soccer motion capture."""
import sys, io, numpy as np
from PIL import Image
import mh, bvh, ual
from glb import GLB
src, out = sys.argv[1], sys.argv[2]; SIZE = int(sys.argv[3]) if len(sys.argv) > 3 else 2048

V, T, F, J = mh.load(src)
body, tights = F['body'], F['helper-tights']
bones = mh.skeleton(src, V, J); names = list(bones); W = mh.weights(src, names, len(V))
eyes = [i for k in ('helper-l-eye', 'helper-r-eye') for f in F[k] for i, _ in f]
eyeY = V[eyes][:, 1].mean(); eyeZ = V[eyes][:, 2].max(); eyeX = np.abs(V[eyes][:, 0]).mean()
ankY = bones['foot_l']['head'][1]; kneeY = bones['calf_l']['head'][1]; hipY = bones['thigh_l']['head'][1]
waistY = bones['spine_02']['head'][1]; neckY = bones['neck_01']['head'][1]; shX = bones['upperarm_l']['head'][0]
floor = V[[i for f in tights for i, _ in f]][:, 1].min()

# cowl: calm the brow, ears and scalp so it reads as fabric stretched over the head
hid = [i for i in range(13380) if V[i, 1] > eyeY + .12 or (V[i, 1] > eyeY - 1.2 and V[i, 2] < eyeZ - 1.05)]
V = mh.smooth(V, body, hid, 14)

# loose soccer shorts: smooth the hips, then push the cloth out towards a flared hem
hem = hipY - 1.95; waist = hipY + .72
armb = W[:, [i for i, n in enumerate(names) if 'arm' in n or 'hand' in n or '_0' in n and 'spine' not in n and 'neck' not in n]].sum(1)
sid = np.array([i for i in range(13380) if hem < V[i, 1] < waist and armb[i] < .1])
V = mh.smooth(V, body, [i for i in sid if V[i, 1] > hem + .3], 40)
k = np.clip((waist - V[sid, 1]) / (waist - hem), 0, 1); n0 = mh.normals(V, mh.tris(body)[..., 0])[sid]; n0[:, 1] = 0
V[sid] += n0 * (.03 + .13 * k ** .8)[:, None] * np.where(np.abs(V[sid, 0]) < .35, .25, 1)[:, None]

# boots come from the tights mesh (no toes), pushed out, with a flared cuff
bootTop = ankY + (kneeY - ankY) * .60
tt = mh.tris(tights); tn = mh.normals(V, tt[..., 0]); tid = np.unique(tt[..., 0]); y = V[tid, 1]
V = mh.smooth(V, tights, [i for i in tid if V[i, 1] < ankY + .2], 6)
V[tid] += tn[tid] * (.05 + .13 * np.clip((y - bootTop + 1.1) / 1.1, 0, 1) ** 2 + .05 * (y < ankY))[:, None]
V[tid, 1] = np.where(y < ankY - .3, np.maximum(V[tid, 1], floor - .02), V[tid, 1])
boot = tt[(V[tt[..., 0]][..., 1] < bootTop).all(1)]
ed = np.sort(np.concatenate([boot[:, [0, 1], 0], boot[:, [1, 2], 0], boot[:, [2, 0], 0]]), 1); ue, ct = np.unique(ed, axis=0, return_counts=True)
V[np.unique(ue[ct == 1]), 1] = bootTop                                    # clean, level cuff
bi = np.unique(boot[..., 1]); lo, hi = T[bi].min(0), T[bi].max(0); T[bi] = .01 + .98 * (T[bi] - lo) / (hi - lo)   # boots get a whole texture

bt = mh.tris(body); skin = bt[~(V[bt[..., 0]][..., 1] < bootTop - .35).all(1)]   # legs hidden in boots are dropped
N = mh.normals(V, bt[..., 0]); N2 = mh.normals(V, tt[..., 0]); N[tid] = N2[tid]

# cavity: how sunken each vertex is, for soft dirt/shadow between muscles
lap = mh.smooth(V, body, range(13380), 5) - V; cav = np.clip((lap * N).sum(1) * 9, -1, 1)

# arm coordinate: 0 shoulder .. 1 elbow .. 2 wrist .. 3 fingertips, per side
def armpos(P):
    P = P * np.where(P[:, :1] < 0, -1, 1) ** np.array([1, 0, 0]); r = np.zeros(len(P)); best = np.full(len(P), 1e9)
    pts = [bones[b]['head'] for b in ('upperarm_l', 'lowerarm_l', 'hand_l')] + [bones['middle_03_l']['tail']]
    for i in range(3):
        a, b = pts[i], pts[i + 1]; t = ((P - a) @ (b - a)) / ((b - a) @ (b - a)); tc = np.clip(t, 0, 1)
        d = np.linalg.norm(P - (a + tc[:, None] * (b - a)), axis=1); m = d < best; r[m] = i + tc[m]; best[m] = d[m]
    return r
armW = W[:, [i for i, n in enumerate(names) if any(k in n for k in ('arm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))]].sum(1)
A = np.stack([armpos(V), armW, cav], 1)

S = lambda e, x, w=.012: np.clip((x - e) / w * .5 + .5, 0, 1)         # soft step
def seg(px, py, poly):                                                 # signed distance to polygon (in > 0)
    d = np.full(px.shape, 1e9); ins = np.zeros(px.shape, bool)
    for (ax, ay), (bx, by) in zip(poly, poly[1:] + poly[:1]):
        t = np.clip(((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1)
        d = np.minimum(d, np.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay)))
        ins ^= ((ay > py) != (by > py)) & (px < (bx - ax) * (py - ay) / (by - ay + 1e-12) + ax)
    return np.where(ins, d, -d)
BOLT = [(.10, 1.0), (-.52, -.10), (-.08, -.10), (-.26, -1.0), (.52, .22), (.10, .22), (.40, 1.0)]
C = dict(blue=(8, 40, 150), navy=(8, 13, 38), gold=(255, 168, 18), white=(232, 236, 242), skin=(196, 132, 98), lip=(158, 84, 72), sole=(20, 22, 28))
C = {k: np.array(v) / 255 for k, v in C.items()}

def design(I, isboot):
    x, y, z, arm, aw, cv, nx, ny, nz = np.moveaxis(I, -1, 0); ax = np.abs(x); h = np.zeros_like(x)
    col = np.broadcast_to(C['blue'], x.shape + (3,)).copy(); ro = np.full_like(x, .66); me = np.full_like(x, .0)
    def put(m, c, r, M=0.):
        nonlocal col, ro, me
        col = col * (1 - m[..., None]) + C[c] * m[..., None]; ro = ro * (1 - m) + r * m; me = me * (1 - m) + M * m
    def ridge(d, w, amt):                                              # raised piping or pressed seam
        nonlocal h
        h = h + amt * np.clip(1 - np.abs(d) / w, 0, 1) ** .7
    if isboot:
        put(np.ones_like(x), 'white', .32); put(S(ankY + .75, y), 'blue', .4)
        put(S(bootTop - .42, y), 'gold', .28, .75); ridge(y - bootTop + .42, .05, 1.2)
        sw = np.abs((y - ankY + .25) - .55 * (z - bones['foot_l']['head'][2] - .2)) ; put(S(0, .13 - sw) * (y < ankY + .75), 'gold', .28, .75); ridge(sw - .13, .03, .6)
        put(S(0, floor + .30 - y), 'gold', .3, .7); put(S(0, floor + .16 - y), 'sole', .6); ridge(y - floor - .30, .03, -1)
        lace = (np.abs(x - np.sign(x) * bones['foot_l']['head'][0]) < .22) & (ny > .35) & (y > ankY - .55) & (y < ankY + .3)
        h += lace * (np.sin(z * 34) > .1) * .8; put(lace * (np.sin(z * 34) > .1) * 1., 'navy', .6)
    else:
        torso = aw < .5
        side = S(0, ax - (.62 + .42 * np.clip((y - waistY) / (neckY - waistY), 0, 1.2) ** 1.4 * 2.1))       # dark flank panels
        put(side * torso * (y < neckY - .15) * (y > hipY + .3), 'navy', .62)
        d = ax - (.62 + .42 * np.clip((y - waistY) / (neckY - waistY), 0, 1.2) ** 1.4 * 2.1)
        ok = torso & (y < neckY - .25) & (y > hipY + .55); put(S(0, .035 - np.abs(d)) * ok, 'gold', .3, .7); ridge(np.where(ok, d, 9), .06, 1.)
        # shorts
        sh = hem; m = S(0, hipY + .72 - y) * S(0, y - sh) * torso; put(m, 'white', .62); put(m * S(0, sh + .16 - y), 'gold', .4, .5)
        for e, amt in ((hipY + .72, 1.1), (sh, 1.1)): ridge(np.where(torso, y - e, 9), .05, amt)
        put(S(0, .13 - np.abs(z - bones['thigh_l']['head'][2] + .05)) * m * (ax > .9), 'blue', .5)
        belt = np.abs(y - hipY - .86); put(S(0, .15 - belt) * torso, 'gold', .28, .8); ridge(np.where(torso, belt - .15, 9), .04, 1)
        # sleeves / gloves
        arms = aw > .5
        put(S(0, .05 - np.abs(arm - .47)) * arms, 'gold', .3, .7); ridge(np.where(arms, np.abs(arm - .47) - .05, 9), .015, .8)
        put(S(1.42, arm) * arms, 'white', .4); put(S(0, .05 - np.abs(arm - 1.44)) * arms, 'gold', .28, .8); ridge(np.where(arms, np.abs(arm - 1.44) - .05, 9), .015, 1.2)
        for k in (1.6, 1.68, 1.76): ridge(np.where(arms, arm - k, 9), .014, -.8)
        knuck = (arm > 2.25) & arms & (ny > .1); put(knuck * S(0, .05 - np.abs(arm - 2.42)), 'blue', .4)
        # chest bolt
        cy = neckY - 1.42; s = .80; b = seg(x / s, (y - cy) / s, BOLT) * s; fr = (nz > .05) & torso
        put(S(0, b + .07) * fr, 'white', .35); put(S(0, b) * fr, 'gold', .24, .85); ridge(np.where(fr, b, 9), .05, 1.6); ridge(np.where(fr, b + .07, 9), .03, .8)
        # soft abdominal seams
        ridge(np.where(torso & (nz > .3) & (y > hipY + 1.) & (y < neckY - 2.4), x, 9), .035, -.8)
        # collar and cowl
        ridge(np.where(torso, y - neckY - .12, 9), .05, 1.2); put(S(0, .045 - np.abs(y - neckY - .12)) * torso, 'gold', .3, .7)
        head = y > neckY + .35
        jaw = eyeY - 1.36 - .0 * ax
        fx = .50 - .05 * np.clip((eyeY - .7 - y), 0, 1)
        op = np.minimum(np.minimum(eyeY - .21 + .16 * np.clip(ax / .5, 0, 1.4) - .10 * (ax < .13) - y, y - jaw), np.minimum(fx - ax, z - (eyeZ - 1.0)) * 1.0)
        op = np.where(head, op, -9); put(S(0, op), 'skin', .55); ridge(np.where(head & (z > 0), op + .02, 9), .035, 1.6); put(S(0, .025 - np.abs(op + .03)) * (z > 0), 'gold', .3, .7)
        w = S(0, op); col += (w * np.clip(.5 - np.abs(ax - .33) * 2.4, 0, 1) * np.clip(1 - np.abs(y - eyeY + .5) * 2.2, 0, 1) * .22)[..., None] * np.array([.35, -.1, -.1])
        lip = np.hypot(x / .25, (y - (eyeY - .77)) / .085); put(S(0, 1 - lip, .25) * w * .75, 'lip', .42)
        put(S(0, .05 - np.abs(ax - .16 - .22 * np.clip(-z + .6, 0, 9) * .4)) * head * (y > eyeY + .33) * (z > -1.4), 'gold', .3, .7)
        # eye sockets under the lenses
        put(S(0, .23 - np.hypot(ax - eyeX, (y - eyeY) * 1.5)) * head * (z > 0), 'navy', .5)
    col = col * (1 - .42 * np.clip(-cv, 0, 1))[..., None] * (1 + .10 * np.clip(cv, 0, 1))[..., None]
    return np.clip(col, 0, 1), np.clip(ro, .05, 1), np.clip(me, 0, 1), h

def textures(t, isboot, size):
    vi, ui = t[..., 0], t[..., 1]
    I, cov = mh.bake(T, ui, np.concatenate([V[vi], A[vi], N[vi]], 2), size)
    c, r, m, h = design(I.astype(np.float32), isboot); h = np.where(cov, h, 0)
    g = lambda ax: (np.roll(h, -1, ax) - np.roll(h, 1, ax)) * .55
    n = np.stack([-g(1), g(0), np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    enc = []
    for im, q in ((c, 90), (np.stack([np.ones_like(r), r, m], -1), 88), (n * .5 + .5, 92)):
        b = io.BytesIO(); Image.fromarray((np.clip(mh.dilate(im, cov), 0, 1) * 255 + .5).astype(np.uint8)).save(b, 'JPEG', quality=q, subsampling=0); enc.append(b.getvalue())
    return enc

g = GLB(); SC = .1118                                                   # decimetres -> metres, 1.9 m tall hero
off = np.array([0, floor, 0])
prims = []
for nm, t, sz in (('suit', skin, SIZE), ('boots', boot, SIZE // 2)):
    ct, rt, nt = textures(t, nm == 'boots', sz)
    a, b, c = (g.tex(d, 'image/jpeg') for d in (ct, rt, nt))
    g.j['materials'].append(dict(name=nm, pbrMetallicRoughness=dict(baseColorTexture=a, metallicRoughnessTexture=b), normalTexture=c))
    prims.append((t, len(g.j['materials']) - 1))
eyet = np.concatenate([mh.tris(F[k]) for k in ('helper-l-eye', 'helper-r-eye')])
g.j['materials'].append(dict(name='lens', pbrMetallicRoughness=dict(baseColorFactor=[.9, .97, 1, 1], roughnessFactor=.15, metallicFactor=0), emissiveFactor=[.55, .8, 1]))
prims.append((eyet, len(g.j['materials']) - 1)); NE = mh.normals(V, eyet[..., 0]); ei = np.unique(eyet[..., 0]); N[ei] = NE[ei]
gp = []
for t, mat in prims:
    key, inv = np.unique(t.reshape(-1, 2), axis=0, return_inverse=True); v = key[:, 0]
    top = np.argsort(-W[v], 1)[:, :4]; w = np.take_along_axis(W[v], top, 1); w /= w.sum(1, keepdims=True)
    uv = T[key[:, 1]].copy(); uv[:, 1] = 1 - uv[:, 1]
    gp.append(dict(attributes=dict(POSITION=g.acc(((V[v] - off) * SC).astype('f4'), 'VEC3', True), NORMAL=g.acc(N[v].astype('f4'), 'VEC3'),
        TEXCOORD_0=g.acc(uv.astype('f4'), 'VEC2'), JOINTS_0=g.acc(top.astype('u1'), 'VEC4'), WEIGHTS_0=g.acc(w.astype('f4'), 'VEC4')),
        indices=g.acc(inv.astype('u4').ravel(), 'SCALAR'), material=mat))
g.j['meshes'].append(dict(name='Hero', primitives=gp))
# bones: identity rest rotations, so animation rotations are simply world-aligned
pos = {n: (b['head'] - off) * SC for n, b in bones.items()}; pos['Root'] = np.zeros(3)
for n, b in bones.items():
    p = b['parent']; g.j['nodes'].append(dict(name=n, translation=(pos[n] - (pos[p] if p else 0)).tolist()))
    if p: g.j['nodes'][names.index(p)].setdefault('children', []).append(names.index(n))
ibm = np.tile(np.eye(4), (len(names), 1, 1))
for i, n in enumerate(names): ibm[i, 3, :3] = -pos[n]
g.j['skins'].append(dict(joints=list(range(len(names))), inverseBindMatrices=g.acc(ibm.astype('f4').reshape(-1, 16), 'MAT4'), skeleton=0))
g.j['nodes'].append(dict(name='Hero', mesh=0, skin=0)); g.j['scenes'][0]['nodes'] = [0, len(names)]
BB = {n: (pos[n], (bones[n]['tail'] - off) * SC, bones[n]['parent']) for n in names}
bvh.add_all(g, src, names, BB, dict(kick=('10_01', 380, 760, 0, 1)))
ual.add(g, f'{src}/ual1.glb', {'Idle_Loop': ('idle', 1), 'Sprint_Loop': ('sprint', 1), 'Jog_Fwd_Loop': ('jog', 1), 'Jump_Loop': ('fly', 1), 'Dance_Loop': ('dance', 1)}, names, BB)
ual.add(g, f'{src}/ual2.glb', {'Hit_Knockback': ('knock', 1), 'LayToIdle': ('getup', 1.3)}, names, BB)
g.save(out); print('hero', len(g.b) // 1024, 'KB', sum(len(p[0]) for p in prims), 'tris')
