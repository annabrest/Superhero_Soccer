"""Tiny GLB writer: enough for skinned, textured, animated characters."""
import json, struct, numpy as np

class GLB:
    def __init__(s):
        s.j = dict(asset=dict(version='2.0', generator='superhero-soccer tools'), scene=0, scenes=[dict(nodes=[])],
                   nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[{}], skins=[],
                   animations=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)])
        s.b = bytearray()
    def view(s, data):
        while len(s.b) % 4: s.b.append(0)
        s.j['bufferViews'].append(dict(buffer=0, byteOffset=len(s.b), byteLength=len(data)))
        s.b += data
        return len(s.j['bufferViews']) - 1
    def acc(s, a, typ, mm=False):
        a = np.ascontiguousarray(a)
        ct = {'float32': 5126, 'uint32': 5125, 'uint16': 5123, 'uint8': 5121}[a.dtype.name]
        d = dict(bufferView=s.view(a.tobytes()), componentType=ct, count=len(a), type=typ)
        if mm:
            f = a.reshape(len(a), -1)
            d['min'] = f.min(0).tolist(); d['max'] = f.max(0).tolist()
        s.j['accessors'].append(d)
        return len(s.j['accessors']) - 1
    def tex(s, data, mime):
        s.j['images'].append(dict(bufferView=s.view(data), mimeType=mime))
        s.j['textures'].append(dict(source=len(s.j['images']) - 1, sampler=0))
        return dict(index=len(s.j['textures']) - 1)
    def save(s, path):
        for k in [k for k, v in s.j.items() if v == []]: del s.j[k]
        while len(s.b) % 4: s.b.append(0)
        s.j['buffers'][0]['byteLength'] = len(s.b)
        t = json.dumps(s.j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(s.b)))
            f.write(struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(s.b), 0x004E4942) + s.b)
