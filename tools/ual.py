"""Retargets clips from Quaternius' Universal Animation Library 1 and 2 (CC0) onto the hero."""
import json, struct, numpy as np
from bvh import between, quat
CT = {5121: 'u1', 5123: 'u2', 5125: 'u4', 5126: 'f4'}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
def mat(q):
    x, y, z, w = np.moveaxis(q, -1, 0)
    return np.moveaxis(np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]]), -1, 0)
def ual1(n):                                                             # library 1 uses Blender-style bone names
    t = {'DEF-hips': 'pelvis', 'DEF-spine.001': 'spine_01', 'DEF-spine.002': 'spine_02', 'DEF-spine.003': 'spine_03', 'DEF-neck': 'neck_01', 'DEF-head': 'head'}
    if n in t: return t[n]
    if not n.startswith('DEF-'): return n
    p = n[4:].split('.'); b = {'shoulder': 'clavicle', 'upper_arm': 'upperarm', 'forearm': 'lowerarm', 'shin': 'calf', 'toe': 'ball'}.get(p[0], p[0].replace('f_', ''))
    return '_'.join([b] + p[1:]).lower()
def add(g, path, clips, names, B):
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); raw = d[28 + n:]
    def rd(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; k = NC[a['type']]
        return np.frombuffer(raw, CT[a['componentType']], a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k).astype('f8')
    N = j['nodes']; par = {c: i for i, x in enumerate(N) for c in x.get('children', [])}; order = []
    def walk(i):
        order.append(i); [walk(c) for c in N[i].get('children', [])]
    for r in j['scenes'][0]['nodes']: walk(r)
    nm = {i: ual1(N[i].get('name', '')) if i not in () else '' for i in order}; nm = {i: ('head' if v == 'Head' else v) for i, v in nm.items()}
    def pose(clip, t):
        L = {i: [np.tile(np.array(N[i].get('rotation', [0, 0, 0, 1.])), (len(t), 1)), np.tile(np.array(N[i].get('translation', [0, 0, 0.])), (len(t), 1))] for i in order}
        for c in (clip or dict(channels=[]))['channels']:
            s = clip['samplers'][c['sampler']]; k = ['rotation', 'translation'].index(c['target']['path']) if c['target']['path'] != 'scale' else 2
            if k == 2: continue
            T, X = rd(s['input'])[:, 0], rd(s['output'])
            if k == 0:
                X = X.copy()
                for q in range(1, len(X)):
                    if X[q] @ X[q - 1] < 0: X[q] *= -1
            L[c['target']['node']][k] = np.stack([np.interp(t, T, X[:, q]) for q in range(X.shape[1])], 1)
        R, P = {}, {}
        for i in order:
            q = L[i][0] / np.linalg.norm(L[i][0], axis=1, keepdims=True); r, p = mat(q), L[i][1]
            if i in par: a = par[i]; p = P[a] + np.einsum('nij,nj->ni', R[a], p); r = R[a] @ r
            R[i], P[i] = r, p
        return {nm[i]: R[i] for i in order}, {nm[i]: P[i] for i in order}
    anim = {a['name']: a for a in j['animations']}; R0, P0 = pose(anim['A_TPose'], np.zeros(1))
    child = dict(clavicle='upperarm', upperarm='lowerarm', lowerarm='hand', hand='middle_01', thigh='calf', calf='foot')
    def kid(n):
        s = n[-2:]; b = n[:-2]
        if b in child and b != 'clavicle': return child[b] + s
        for a, c in (('_01', '_02'), ('_02', '_03')):
            if b.endswith(a) and b.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb'): return b[:-3] + c + s
    al = {}
    for n in names:
        k = kid(n) if n[-2:] in ('_l', '_r') else None
        if k and k in P0 and n in P0: al[n] = between(B[k][0] - B[n][0], P0[k][0] - P0[n][0])
        else: al[n] = al.get(B[n][2], np.eye(3)) if n.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb') else np.eye(3)
    sc = B['pelvis'][0][1] / P0['pelvis'][0][1]
    for src, (out, speed) in clips.items():
        a = anim[src]; dur = max(rd(s['input']).max() for s in a['samplers']); t = np.linspace(0, dur, max(2, int(round(dur * 30)) + 1)); R, P = pose(a, t); WR = {}; tr = []
        for n in names:
            p = B[n][2]; r = R[n] @ R0[n][0].T @ al[n] if n in R and n != 'Root' else (WR[p] if p else np.tile(np.eye(3), (len(t), 1, 1)))
            WR[n] = r; tr.append(quat((np.swapaxes(WR[p], 1, 2) @ r) if p else r))
        an = dict(name=out, channels=[], samplers=[]); ti = g.acc((t / speed).astype('f4'), 'SCALAR', True)
        def ch(node, path, x, ty): an['samplers'].append(dict(input=ti, output=g.acc(x.astype('f4'), ty), interpolation='LINEAR')); an['channels'].append(dict(sampler=len(an['samplers']) - 1, target=dict(node=node, path=path)))
        for i, n in enumerate(names): ch(i, 'rotation', tr[i], 'VEC4')
        ch(names.index('pelvis'), 'translation', P['pelvis'] * sc, 'VEC3'); g.j['animations'].append(an); print(out, round(dur / speed, 2), 's')
