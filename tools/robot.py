"""Builds robot.glb: body + animations by Juan Linietsky & Fernando Calabro (Godot TPS demo, CC-BY 3.0),
re-finished in polished silver, with a new visor helmet shaped from the MakeHuman head (CC0)."""
import sys, io, json, struct, numpy as np
from PIL import Image
import mh
from glb import GLB
body_glb, texdir, mhd, out = sys.argv[1:5]; SIZE = 2048
raw = open(body_glb, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; j = json.loads(raw[20:20 + n]); B = raw[28 + n:]
CT = {5121: 'u1', 5123: 'u2', 5125: 'u4', 5126: 'f4', 5120: 'i1', 5122: 'i2'}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
def rd(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); k = NC[a['type']]; t = np.dtype(CT[a['componentType']]); st = v.get('byteStride')
    if st and st != t.itemsize * k: r = np.stack([np.frombuffer(B, t, k, o + q * st) for q in range(a['count'])])
    else: r = np.frombuffer(B, t, a['count'] * k, o).reshape(-1, k)
    if a.get('normalized'): r = (r / np.iinfo(t).max).astype('f4')
    return r[:, 0] if k == 1 else r
g = GLB(); g.j['nodes'] = [dict(x) for x in j['nodes']]; g.j['scenes'] = j['scenes']
sk = j['skins'][0]; ibm = rd(sk['inverseBindMatrices']).reshape(-1, 4, 4); name = [j['nodes'][i]['name'] for i in sk['joints']]
g.j['skins'].append(dict(joints=sk['joints'], inverseBindMatrices=g.acc(ibm.reshape(-1, 16).astype('f4'), 'MAT4')))
jp = {nm: np.linalg.inv(ibm[i].T)[:3, 3] for i, nm in enumerate(name)}; HEAD = name.index('head.001')
par = {c: i for i, x in enumerate(j['nodes']) for c in x.get('children', [])}
def under(i, root):
    i = sk['joints'][i]
    while i is not None:
        if j['nodes'][i]['name'] == root: return True
        i = par.get(i)
    return False
isHead = np.array([under(i, 'head.001') for i in range(len(name))]); print('headbones', [name[i] for i in np.where(isHead)[0]]); print('neck', jp['neck.001'], 'head', jp['head.001'], 'chest', jp['chest'])

def img(n): return np.asarray(Image.open(f'{texdir}/r_{n}.png').convert('RGB')).astype('f4') / 255
al, orm, em = img('albedo'), img('orm'), img('emissive'); mx, mn = al.max(2), al.min(2); sat = (mx - mn) / np.maximum(mx, 1e-3)
light = np.clip((mx - .52) / .12, 0, 1) * np.clip((.25 - sat) / .1, 0, 1); warm = np.clip((sat - .25) / .1, 0, 1) * (al[..., 0] > al[..., 2])
rng = np.random.default_rng(7); nz = np.asarray(Image.fromarray((rng.random((256, 256)) * 255).astype('u1')).resize((2048, 2048), Image.BICUBIC)).astype('f4') / 255
silver = np.array([.74, .77, .81]) * (.98 + .04 * nz[..., None]) * np.clip(mx / .82, .8, 1.05)[..., None]
al2 = al * (1 - light[..., None]) + silver * light[..., None]
al2 = al2 * (1 - warm[..., None]) + np.array([.03, .42, .62]) * warm[..., None]
r2 = orm[..., 1] * (1 - light) + ((.36 + .05 * nz) + .25 * np.clip(orm[..., 1] - .5, 0, 1)) * light; m2 = orm[..., 2] * (1 - light) + .95 * light
def jpg(a, q=88, sz=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')); im = im.resize((sz, sz), Image.LANCZOS) if sz else im
    b = io.BytesIO(); im.save(b, 'JPEG', quality=q, subsampling=0); return b.getvalue()
E = np.clip(em.max(2) * 1.6, 0, 1)[..., None] * np.array([.10, .85, 1.])
T = [g.tex(jpg(x, q, s), 'image/jpeg') for x, q, s in ((al2, 88, None), (np.stack([orm[..., 0], r2, m2], -1), 88, None), (img('normal'), 92, None), (E, 85, 1024))]
def mat(nm, c, o, nr, e, st): g.j['materials'].append(dict(name=nm, pbrMetallicRoughness=dict(baseColorTexture=c, metallicRoughnessTexture=o), occlusionTexture=o, normalTexture=nr, emissiveTexture=e, emissiveFactor=[1, 1, 1], extensions=dict(KHR_materials_emissive_strength=dict(emissiveStrength=st))))
g.j['extensionsUsed'] = ['KHR_materials_emissive_strength']
mat('armour', *T, 5)
g.j['materials'].append(dict(name='glow', pbrMetallicRoughness=dict(baseColorFactor=[.05, .4, .5, 1], roughnessFactor=.1, metallicFactor=0), emissiveFactor=[.02, .55, 1], extensions=dict(KHR_materials_emissive_strength=dict(emissiveStrength=3.2))))
skip = {i for i, x in enumerate(j['nodes']) if 'mesh' in x and 'Cannons' in x['name']}
prims = []; hb = []
for i, x in enumerate(j['nodes']):
    if 'mesh' not in x or i in skip: continue
    for p in j['meshes'][x['mesh']]['primitives']:
        a = {k: rd(v) for k, v in p['attributes'].items()}; ix = rd(p['indices']).reshape(-1, 3)
        h = (isHead[a['JOINTS_0']] * a['WEIGHTS_0']).sum(1) > .5; hb.append(a['POSITION'][h]); ix = ix[~h[ix].any(1)]
        if not len(ix): continue
        u, inv = np.unique(ix, return_inverse=True)
        at = dict(POSITION=g.acc(a['POSITION'][u].astype('f4'), 'VEC3', True), NORMAL=g.acc(a['NORMAL'][u].astype('f4'), 'VEC3'), TEXCOORD_0=g.acc(a['TEXCOORD_0'][u].astype('f4'), 'VEC2'),
                  JOINTS_0=g.acc(a['JOINTS_0'][u].astype('u1'), 'VEC4'), WEIGHTS_0=g.acc(a['WEIGHTS_0'][u].astype('f4'), 'VEC4'))
        prims.append(dict(attributes=at, indices=g.acc(inv.astype('u4').ravel(), 'SCALAR'), material=1 if j['materials'][p['material']]['name'] == 'robotemitter' else 0))
hb = np.concatenate(hb); print('old head', hb.min(0), hb.max(0))

# ---- new helmet -------------------------------------------------------------------------------------------
V, _, F, J = mh.load(mhd); bones = mh.skeleton(mhd, V, J); ny = bones['neck_01']['head'][1]
eye = V[[i for f in F['helper-l-eye'] for i, _ in f]].mean(0)
fc = [f for f in F['body'] if all(V[i, 1] > ny + .05 for i, _ in f)]; cut = ny + .62
ids = np.unique([i for f in fc for i, _ in f])
face = [i for i in ids if V[i, 2] > eye[2] - .9 and eye[1] - 1.1 < V[i, 1] < eye[1] + .5]
V = mh.smooth(V, fc, face, 260, .9); V = mh.smooth(V, fc, ids, 60); hd = ids[V[ids, 1] > cut]; lo, hi = V[hd].min(0), V[hd].max(0)
c = (lo + hi) / 2; V[ids] = (V[ids] - c) / (hi - lo) * 2                       # to a unit box, x/y/z in -1..1
def subdiv(V, faces):
    V = list(V); mid = {}; out = []
    def m(a, b):
        k = (min(a, b), max(a, b))
        if k not in mid: mid[k] = len(V); V.append((V[a] + V[b]) / 2)
        return mid[k]
    for f in faces:
        q = [i for i, _ in f]; V.append(np.mean([V[i] for i in q], 0)); ce = len(V) - 1; e = [m(q[k], q[(k + 1) % len(q)]) for k in range(len(q))]
        out += [[(q[k], 0), (e[k], 0), (ce, 0), (e[k - 1], 0)] for k in range(len(q))]
    return np.array(V), out
V, fc = subdiv(V, fc); ids = np.unique([i for f in fc for i, _ in f]); V = mh.smooth(V, fc, ids, 10)
q = V[ids]
def fields(p):
    x, y, z = np.moveaxis(p, -1, 0); an = np.abs(np.arctan2(x, z + .15))
    cy = .10 + .10 * an ** 1.5; half = .20 - .075 * np.clip(an, 0, 2) + .035 * np.exp(-(an / .35) ** 2)     # wrap-around visor, tapering to the temples
    vis = np.minimum(half - np.abs(y - cy), (1.42 - an) * .5)
    return an, vis
an, vis = fields(q)
x, y, z = q.T
q = q * np.array([.76, 1.0, .92])                                              # slim
jaw = np.clip((-.25 - y) / .7, 0, 1) * (y > -1.0); q[:, 0] *= 1 - .16 * jaw; q[:, 2] += .05 * jaw * (z > 0)             # tapered chin
d = q / np.linalg.norm(q, axis=1, keepdims=True); st = lambda v, w: np.clip(v / w + .5, 0, 1)
q -= d * (.055 * st(vis, .03))[:, None]; q += d * (.022 * np.exp(-((vis + .05) / .035) ** 2))[:, None]      # inset glass with a raised rim
crest = np.exp(-(x / .10) ** 2) * st(y - .30, .3) * st(.75 - z, .3); q += d * (.075 * crest)[:, None]      # low fin over the top
ear = np.hypot(y - .02, z + .12); q[:, 0] += np.sign(x) * (.085 * st(.24 - ear, .05) - .04 * st(.13 - ear, .04)) * (np.abs(x) > .5)
nk = st(-.92 - y, .5)[:, None]; q[:, [0, 2]] = q[:, [0, 2]] * (1 - .34 * nk) + np.array([0, -.10]) * nk
V[ids] = q; t = mh.tris(fc); N = mh.normals(V, t[..., 0])
P0 = np.zeros_like(V); P0[ids] = np.stack([x, y, z], 1)                        # undeformed coordinates drive the paint
def uvof(p): return np.stack([np.arctan2(p[..., 0], p[..., 2]) / (2 * np.pi) + .5, np.clip(p[..., 1] * .34 + .62, 0, 1)], -1)
UV = uvof(P0[t[..., 0]]); s = (UV[..., 0].max(1) - UV[..., 0].min(1)) > .5; UV[s, :, 0] += (UV[s, :, 0] < .5) * 1.
UV[..., 0] = .02 + UV[..., 0] * .8; UV = UV.astype('f4')                       # room for the wrapped seam
HS = 1024; I, cov = mh.bake(UV.reshape(-1, 2), np.arange(len(t) * 3).reshape(-1, 3), P0[t[..., 0]].astype('f4'), HS)
an, vis = fields(I); x, y, z = np.moveaxis(I, -1, 0); ax = np.abs(x); ear = np.hypot(y - .02, z + .12); isE = ax > .45
gl = st(vis - .004, .012); dark = np.maximum.reduce([st(.045 - np.abs(vis + .03), .02), st(.13 - ear, .02) * isE, st(-.62 - y, .03) * .9 * (z > -.2), st(.055 - ax, .015) * (y > .35)])
hgt = np.zeros_like(x)
def groove(d, w, a): 
    global hgt; hgt = hgt - a * np.clip(1 - np.abs(d) / w, 0, 1)
groove(np.where(z > .1, y + .30 - .35 * ax, 9), .012, 1.); groove(np.where((y < -.30 + .35 * ax) & (z > .1), ax - .34, 9), .012, 1.)
groove(np.where(z < .5, y - .62 + .2 * z, 9), .012, 1.); groove(np.where(isE, ear - .24, 9), .012, 1.); groove(np.where(isE, ear - .18, 9), .01, .7); groove(np.where((z < 0), y + .42, 9), .012, 1); groove(ax - .17 - 0 * y + 9 * (y < .35), .012, .8)
vent = (z > .3) & (y < -.42) & (y > -.6) & (ax < .28); hgt -= vent * (np.sin(ax * 95) > .2) * .8; neck = st(-.80 - .28 * np.clip(z, 0, 1) - y, .03); dark = np.maximum(dark, neck); hgt = hgt * (1 - neck) + neck * np.sin(y * 62) * 1.1; hgt = np.where(cov, hgt, 0)
nzz = np.asarray(Image.fromarray((rng.random((128, 128)) * 255).astype('u1')).resize((HS, HS), Image.BICUBIC)).astype('f4') / 255
col = np.array([.74, .77, .81]) * (.98 + .04 * nzz[..., None]); col = col * (1 - dark[..., None]) + np.array([.05, .055, .065]) * dark[..., None]; col *= (1 + .55 * np.clip(hgt, -1, 0))[..., None]
col = col * (1 - gl[..., None]) + np.array([.004, .03, .04]) * gl[..., None]
rough = (.27 + .05 * nzz) * (1 - dark) + .42 * dark; rough = rough * (1 - gl) + .05 * gl; metal = .95 * (1 - gl) * (1 - .3 * dark)
cyv = .10 + .10 * an ** 1.5; core = np.exp(-((y - cyv) / .045) ** 2) * np.clip(1.25 - an, 0, 1)
e = gl * (.10 + .30 * np.clip(vis / .15, 0, 1) + .9 * core) * (.86 + .14 * (np.sin(y * 260) > 0)) + st(.012 - np.abs(ear - .155), .008) * isE * .9
em = np.clip(e, 0, 1)[..., None] * np.array([.10, .85, 1.])
gx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * .8; gy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * .8
nm = np.stack([-gx, gy, np.ones_like(gx)], -1); nm /= np.linalg.norm(nm, axis=-1, keepdims=True)
D = lambda a: mh.dilate(a, cov)
mat('helmet', g.tex(jpg(D(col)), 'image/jpeg'), g.tex(jpg(D(np.stack([np.ones_like(rough), rough, metal], -1))), 'image/jpeg'), g.tex(jpg(D(nm * .5 + .5), 92), 'image/jpeg'), g.tex(jpg(D(em), 92), 'image/jpeg'), 5.5)
HH = .148 / .804                                                               # half the helmet's height, robot units
base = jp['neck.001'] * .25 + jp['head.001'] * .75; VV = V * HH + base + np.array([0, HH * .93, .03])
key, inv = np.unique(np.concatenate([t[..., 0].reshape(-1, 1), np.round(UV.reshape(-1, 2) * 1e5)], 1), axis=0, return_index=False, return_inverse=True); inv = inv.ravel()
fi = np.zeros(len(key), int); fi[inv] = np.arange(len(inv)); v = key[:, 0].astype(int); uv = UV.reshape(-1, 2)[fi].copy(); uv[:, 1] = 1 - uv[:, 1]
jt = np.zeros((len(v), 4), 'u1'); jt[:, 0] = HEAD; wt = np.zeros((len(v), 4), 'f4'); wt[:, 0] = 1
prims.append(dict(attributes=dict(POSITION=g.acc(VV[v].astype('f4'), 'VEC3', True), NORMAL=g.acc(N[v].astype('f4'), 'VEC3'), TEXCOORD_0=g.acc(uv.astype('f4'), 'VEC2'), JOINTS_0=g.acc(jt, 'VEC4'), WEIGHTS_0=g.acc(wt, 'VEC4')),
             indices=g.acc(inv.astype('u4'), 'SCALAR'), material=2))
# the goalie's jetpack: the robot's own booster pack and arm thrusters, re-assembled (same material, same credit)
jp_parts = [[], [], [], []]; base_n = 0
for i, x in enumerate(j['nodes']):
    if 'mesh' not in x: continue
    for p in j['meshes'][x['mesh']]['primitives']:
        if j['materials'][p['material']]['name'] == 'robotemitter': continue
        a = {k: rd(v) for k, v in p['attributes'].items()}; dom = np.array(name)[a['JOINTS_0'][np.arange(len(a['JOINTS_0'])), a['WEIGHTS_0'].argmax(1)]]; ix = rd(p['indices']).reshape(-1, 3)
        def take(sel, f, fn):
            global base_n
            t = ix[sel[ix].all(1)]
            if not len(t): return
            u, inv = np.unique(t, return_inverse=True); jp_parts[0].append(f(a['POSITION'][u])); jp_parts[1].append(fn(a['NORMAL'][u])); jp_parts[2].append(a['TEXCOORD_0'][u]); jp_parts[3].append(inv.ravel() + base_n); base_n += len(u)
        take(np.isin(dom, ['boosterpack', 'boosterpack-cover.002', 'spineflap1', 'spineflap2', 'spineflap3']), lambda q: (q - [0, 1.24, -.10]) * 1.25, lambda q: q)
        for s in (1, -1): take(np.char.startswith(dom.astype(str), 'cannon') | np.char.startswith(dom.astype(str), 'fa-mod'), lambda q: (q - [-.635, 1.35, -.04])[:, [2, 0, 1]] * np.array([s, 1, s]) * 1.35 + [s * .185, -.02, -.03], lambda q: q[:, [2, 0, 1]] * np.array([s, 1, s]))
P, Nn, Uu, Ii = [np.concatenate(q) for q in jp_parts]; print('jetpack', P.min(0).round(2), P.max(0).round(2), len(Ii) // 3)
jet = dict(attributes=dict(POSITION=g.acc(P.astype('f4'), 'VEC3', True), NORMAL=g.acc(Nn.astype('f4'), 'VEC3'), TEXCOORD_0=g.acc(Uu.astype('f4'), 'VEC2')), indices=g.acc(Ii.astype('u4'), 'SCALAR'), material=0)
# one skinned mesh for the whole robot
g.j['meshes'].append(dict(name='Robot', primitives=prims)); first = True
for i, x in enumerate(g.j['nodes']):
    if 'mesh' in x:
        for k in ('mesh', 'skin'): x.pop(k)
        if first: x.update(mesh=0, skin=0, name='Robot'); first = False
g.j['meshes'].append(dict(name='Jetpack', primitives=[jet])); g.j['nodes'].append(dict(name='Jetpack', mesh=1)); g.j['scenes'] = [dict(nodes=list(j['scenes'][0]['nodes']) + [len(g.j['nodes']) - 1])]; g.j['scene'] = 0
KEEP = {'Idle-cycle': 'idle', 'Idlecombat-cycle': 'ready', 'running_nogun-cycle': 'run', 'walking_nogun-cycle': 'walk', 'strafe_left-cycle': 'left', 'strafe_right-cycle': 'right', 'jump_1_up': 'jumpUp', 'jump_3_midair-cycle': 'air', 'jump_5_hardlanding': 'land', 'flinch_heavy': 'hit'}
memo = {}
def cp(i, mm=False):
    if i not in memo: memo[i] = g.acc(rd(i).astype('f4'), j['accessors'][i]['type'], mm)
    return memo[i]
def still(node, path, o):                                                    # play every clip on the spot
    d = rd(o).astype('f4')
    if path == 'translation' and j['nodes'][node]['name'] in ('root', 'hips'):
        r0 = np.array(j['nodes'][node]['translation'], 'f4'); print('   ', j['nodes'][node]['name'], (d.mean(0) - r0).round(2), np.ptp(d, 0).round(2))
        d = d.copy(); d[:, [0, 2]] += (r0 if j['nodes'][node]['name'] == 'root' else np.zeros(3, 'f4'))[[0, 2]] - d[:, [0, 2]].mean(0)
    return g.acc(d, j['accessors'][o]['type'])
for a in j['animations']:
    if a['name'] not in KEEP: continue
    print(a['name']); tn = {c['sampler']: c['target'] for c in a['channels'] if c['target']['path'] == 'translation' and j['nodes'][c['target']['node']]['name'] in ('root', 'hips')}
    g.j['animations'].append(dict(name=KEEP[a['name']], channels=a['channels'], samplers=[dict(s, input=cp(s['input'], True), output=still(tn[k]['node'], 'translation', s['output']) if k in tn else cp(s['output'])) for k, s in enumerate(a['samplers'])]))
g.save(out); print('robot', len(g.b) // 1024, 'KB')
