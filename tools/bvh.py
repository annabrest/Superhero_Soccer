"""Retargets CMU motion capture (BVH, first frame = T-pose facing +Z) onto the hero skeleton."""
import numpy as np
MAP = dict(pelvis='Hips', spine_01='LowerBack', spine_02='Spine', spine_03='Spine1', neck_01='Neck1', head='Head',
           clavicle_l='LeftShoulder', upperarm_l='LeftArm', lowerarm_l='LeftForeArm',
           clavicle_r='RightShoulder', upperarm_r='RightArm', lowerarm_r='RightForeArm',
           thigh_l='LeftUpLeg', calf_l='LeftLeg', foot_l='LeftFoot', ball_l='LeftToeBase',
           thigh_r='RightUpLeg', calf_r='RightLeg', foot_r='RightFoot', ball_r='RightToeBase')
def rot(ax, a):
    c, s = np.cos(a), np.sin(a); o, z = np.ones_like(a), np.zeros_like(a)
    return np.moveaxis(np.array({'X': [[o, z, z], [z, c, -s], [z, s, c]], 'Y': [[c, z, s], [z, o, z], [-s, z, c]], 'Z': [[c, -s, z], [s, c, z], [z, z, o]]}[ax]), -1, 0)
def read(path):
    J, stack, cur, end = [], [], None, False; L = open(path).read().split('\n'); i = 0
    while not L[i].startswith('MOTION'):
        t = L[i].split(); i += 1
        if not t: continue
        if t[0] in ('ROOT', 'JOINT'): J.append(dict(name=t[1], parent=stack[-1] if stack else -1)); cur = len(J) - 1; end = False
        elif t[0] == 'End': end = True
        elif t[0] == '{': stack.append(cur if not end else stack[-1])
        elif t[0] == '}': stack.pop(); end = False
        elif t[0] == 'OFFSET':
            if end: J[stack[-1]]['tip'] = np.array(t[1:], float)
            else: J[cur]['off'] = np.array(t[1:], float)
        elif t[0] == 'CHANNELS': J[cur]['ch'] = t[2:]
    D = np.array([[float(x) for x in l.split()] for l in L[i + 3:] if l.strip()]); k = 0; R, P = [], []
    for j in J:
        r = np.tile(np.eye(3), (len(D), 1, 1)); p = np.tile(j['off'], (len(D), 1))
        for c in j['ch']:
            if c.endswith('position'): p[:, 'XYZ'.index(c[0])] += D[:, k]
            else: r = r @ rot(c[0], np.radians(D[:, k]))
            k += 1
        if j['parent'] >= 0: q = j['parent']; p = P[q] + np.einsum('nij,nj->ni', R[q], p); r = R[q] @ r
        R.append(r); P.append(p)
    return {j['name']: a for a, j in enumerate(J)}, np.array(R), np.array(P)
def between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def quat(R):
    q = np.zeros((len(R), 4)); m = R; t = np.trace(m, axis1=1, axis2=2)
    c = np.stack([1 + 2 * m[:, 0, 0] - t, 1 + 2 * m[:, 1, 1] - t, 1 + 2 * m[:, 2, 2] - t, 1 + t], 1); k = c.argmax(1)
    for n in range(len(R)):
        a = m[n]; w = [a[2, 1] - a[1, 2], a[0, 2] - a[2, 0], a[1, 0] - a[0, 1]]
        if k[n] == 3: q[n] = [*w, c[n, 3]]
        else:
            i = k[n]; j, l = (i + 1) % 3, (i + 2) % 3; q[n, i] = c[n, i]; q[n, j] = a[j, i] + a[i, j]; q[n, l] = a[l, i] + a[i, l]; q[n, 3] = w[i]
    q /= np.linalg.norm(q, axis=1, keepdims=True)
    for n in range(1, len(q)):
        if q[n] @ q[n - 1] < 0: q[n] *= -1
    return q
# clip: file, start, end (frames at 120 fps), loop?, keep forward travel?
CLIPS = dict(kick=('10_01', 1, None, 0, 1), kick2=('10_05', 1, None, 0, 1), kick3=('11_01', 1, None, 0, 1), run=('09_01', 1, None, 1, 0), walk=('10_04', 1, None, 1, 0))
def curl(n):                                                            # relaxed fingers
    if n.split('_')[0] in ('index', 'middle', 'ring', 'pinky'): return {'01': 30, '02': 42, '03': 30}[n.split('_')[1]]
    return {'01': 8, '02': 14, '03': 12}[n.split('_')[1]] if n.startswith('thumb') else 0
def add_all(g, src, names, B, clips=None):
    child = dict(clavicle='upperarm', upperarm='lowerarm', lowerarm='hand', thigh='calf', calf='foot', foot='ball', hand='middle_01')
    for cn, (f, a, b, loop, travel) in (clips or CLIPS).items():
        ix, R, P = read(f'{src}/{f}.bvh'); T0 = R[:, 0]; P0 = P[:, 0]
        def srcdir(s):
            kid = {'Hips': 'Spine', 'LowerBack': 'Spine', 'Spine': 'Spine1', 'Spine1': 'Neck1', 'Neck1': 'Head'}.get(s)
            if s == 'LowerBack': return P0[ix['Spine1']] - P0[ix['Spine']]
            for p, q in (('Shoulder', 'Arm'), ('ForeArm', 'Hand'), ('Arm', 'ForeArm'), ('UpLeg', 'Leg'), ('Leg', 'Foot'), ('Foot', 'ToeBase')):
                if s.endswith(p): kid = s[:-len(p)] + q; break
            return P0[ix[kid]] - P0[ix[s]] if kid else None
        al = {}
        for n in names:
            if n not in MAP: continue
            s = MAP[n]; d = srcdir(s) if not s.endswith('Hand') else srcdir(s.replace('Hand', 'ForeArm')); al[n] = np.eye(3)
            st = n[:-2] if n[-2:] in ('_l', '_r') else ''
            if st in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf') and d is not None: al[n] = between(B[child[st] + n[-2:]][0] - B[n][0], d)
        fr = np.arange(a, b or R.shape[1]); fr = fr[::4]                 # 30 fps
        hip = P[ix['Hips']]; sc = B['pelvis'][0][1] / P0[ix['Hips']][1]
        # turn the run-up so the hero always faces +Z
        fwd = R[ix['Hips']][fr] @ T0[ix['Hips']].T @ np.array([0, 0, 1.]); dv = hip[fr[-1]] - hip[fr[0]]; yaw = np.arctan2(*(dv if travel or np.hypot(dv[0], dv[2]) > 5 else fwd.mean(0))[[0, 2]])
        Y = rot('Y', np.array([-yaw]))[0]
        if loop: # find the best matching pair of frames about one cycle apart
            feat = np.concatenate([(Y @ (R[ix[k]][fr] @ T0[ix[k]].T)).reshape(len(fr), -1) for k in ('LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm')], 1)
            D = np.linalg.norm(feat[:, None] - feat[None], axis=2); lo, hi = (16, 26) if cn == 'run' else (26, 42)
            _, i, j = min((D[i, j], i, j) for i in range(len(fr)) for j in range(i + lo, min(i + hi, len(fr)))); fr = fr[i:j + 1]; print(cn, 'cycle', i, j, D[i, j].round(2))
        WR = {}; tr = []; n1 = len(fr); u = np.linspace(0, 1, n1)
        for n in names:
            p = B[n][2]
            if n in MAP: r = Y @ (R[ix[MAP[n]]][fr] @ T0[ix[MAP[n]]].T) @ al[n]
            else:
                r = WR[p] if p else np.tile(np.eye(3), (n1, 1, 1)); c = curl(n)
                if c:
                    sd = n[-1]; h = B['middle_01_' + sd][0] - B['hand_' + sd][0]; ac = B['index_01_' + sd][0] - B['pinky_01_' + sd][0]
                    ax = ac / np.linalg.norm(ac) * (1 if sd == 'l' else -1); k = np.radians(c); ax = ax * (1 if sd == 'l' else -1)
                    dn = np.cross(h, ac); ax = ac / np.linalg.norm(ac); ang = k * (-1 if sd == 'l' else 1) * (1 if dn[1] * (1 if sd == 'l' else -1) < 0 else -1)
                    K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); r = r @ (np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K)
            WR[n] = r; q = quat((np.swapaxes(WR[p], 1, 2) @ r) if p else r)
            if loop:
                e = q[0] if q[0] @ q[-1] > 0 else -q[0]; q = q + (u ** 3)[:, None] * (e - q[-1]); q /= np.linalg.norm(q, axis=1, keepdims=True)
            tr.append(q)
        hp = (hip[fr] - hip[fr[0]] * [1, 0, 1]) @ Y.T * sc
        if loop: hp[:, [0, 2]] -= u[:, None] * hp[-1, [0, 2]]; hp[:, 1] -= u ** 3 * (hp[-1, 1] - hp[0, 1])
        an = dict(name=cn, channels=[], samplers=[]); ti = g.acc((np.arange(n1) / 30).astype('f4'), 'SCALAR', True)
        def ch(node, path, d, ty):
            an['samplers'].append(dict(input=ti, output=g.acc(d.astype('f4'), ty), interpolation='LINEAR')); an['channels'].append(dict(sampler=len(an['samplers']) - 1, target=dict(node=node, path=path)))
        for i, n in enumerate(names): ch(i, 'rotation', tr[i], 'VEC4')
        ch(names.index('pelvis'), 'translation', hp, 'VEC3'); g.j['animations'].append(an); print(cn, n1 / 30, 's')
