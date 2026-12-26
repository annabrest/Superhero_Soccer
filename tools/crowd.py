"""Builds a plain-clothes MakeHuman spectator (CC0). Vertex colours are masks: R shirt, G skin, B hair."""
import sys, numpy as np, mh
from glb import GLB
src, out = sys.argv[1:3]
mh.TARGETS.update({'universal-male-young-maxmuscle-averageweight': .1, 'universal-male-young-averagemuscle-averageweight': .9, 'torso-vshape-incr': 0})
V, T, F, J = mh.load(src); bones = mh.skeleton(src, V, J); names = list(bones); W = mh.weights(src, names, len(V))
nk = bones['neck_01']['head'][1]; hip = bones['thigh_l']['head'][1]; eye = V[[i for f in F['helper-l-eye'] for i, _ in f]].mean(0)
t = mh.tris(F['body']); N = mh.normals(V, t[..., 0]); g = lambda *k: W[:, [i for i, n in enumerate(names) if any(q in n for q in k)]].sum(1)
hand = g('lowerarm', 'hand', '_01_', '_02_', '_03_') > .5; head = (V[:, 1] > nk + .1) & ~hand
hair = head & ((V[:, 1] > eye[1] + .55) | ((V[:, 2] < eye[2] - 1.0) & (V[:, 1] > eye[1] - .7)))
shirt = ~hand & ~head & (V[:, 1] > hip + .2); skin = (hand | head) & ~hair
V[hair] += N[hair] * .16; V[shirt] += N[shirt] * .10
C = np.stack([shirt, skin, hair, np.ones(len(V))], 1).astype('f4')
v, ix = np.unique(t[..., 0], return_inverse=True); top = np.argsort(-W[v], 1)[:, :4]; w = np.take_along_axis(W[v], top, 1); w /= w.sum(1, keepdims=True)
b = GLB(); S = .105; b.j['meshes'] = [dict(primitives=[dict(attributes=dict(POSITION=b.acc((V[v] * S).astype('f4'), 'VEC3', True), NORMAL=b.acc(N[v].astype('f4'), 'VEC3'), COLOR_0=b.acc(C[v], 'VEC4'), JOINTS_0=b.acc(top.astype('u1'), 'VEC4'), WEIGHTS_0=b.acc(w.astype('f4'), 'VEC4')), indices=b.acc(ix.astype('u4').ravel(), 'SCALAR'))])]
pos = {n: x['head'] * S for n, x in bones.items()}
for n, x in bones.items():
    p = x['parent']; b.j['nodes'].append(dict(name=n, translation=(pos[n] - (pos[p] if p else 0)).tolist()))
    if p: b.j['nodes'][names.index(p)].setdefault('children', []).append(names.index(n))
m = np.tile(np.eye(4), (len(names), 1, 1))
for i, n in enumerate(names): m[i, 3, :3] = -pos[n]
b.j['skins'] = [dict(joints=list(range(len(names))), inverseBindMatrices=b.acc(m.astype('f4').reshape(-1, 16), 'MAT4'))]
b.j['nodes'].append(dict(mesh=0, skin=0, name='fan')); b.j['scenes'][0]['nodes'] = [0, len(names)]; b.save(out)
