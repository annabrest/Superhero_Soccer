// The hero's cape: a small cloth simulation pinned to the shoulders.
import * as T from 'three';
const NX = 13, NY = 17, W0 = .40, W1 = .92, LEN = 1.12;
function capeTexture(num) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 1024; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 1024); g.addColorStop(0, '#ffb31c'); g.addColorStop(1, '#f28a00'); x.fillStyle = g; x.fillRect(0, 0, 768, 1024);
  x.strokeStyle = '#0b2a9a'; x.lineWidth = 46; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 1024); x.lineTo(768, 1024); x.lineTo(768, 0); x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 8; x.strokeRect(34, -40, 700, 1024 + 6);
  x.fillStyle = '#0b2a9a'; x.strokeStyle = '#fff'; x.lineWidth = 16; x.textAlign = 'center'; x.font = 'italic 900 430px "Avenir Next",Futura,"Trebuchet MS",sans-serif'; x.lineJoin = 'round'; x.strokeText(num, 372, 660); x.fillText(num, 372, 660);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function buildCape(scene, bones, num = '10') {
  const g = new T.PlaneGeometry(1, 1, NX - 1, NY - 1), P = g.attributes.position, n = NX * NY, p = [], q = [];
  const weave = document.createElement('canvas'); weave.width = weave.height = 8; const wx = weave.getContext('2d'); for (let i = 0; i < 64; i++) { wx.fillStyle = ((i % 8) + (i >> 3)) % 2 ? '#8f80ff' : '#7080ff'; wx.fillRect(i % 8, i >> 3, 1, 1); } const wt = new T.CanvasTexture(weave); wt.wrapS = wt.wrapT = T.RepeatWrapping; wt.repeat.set(60, 80);
  const m = new T.MeshPhysicalMaterial({ map: capeTexture(num), normalMap: wt, normalScale: new T.Vector2(.25, .25), roughness: .55, sheen: .8, sheenRoughness: .4, sheenColor: new T.Color(1, .75, .35), side: T.DoubleSide });
  const mesh = new T.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  const v = () => new T.Vector3(), a = v(), b = v(), c = v(), up = v(), back = v(), side = v(), t1 = v(), t2 = v();
  const caps = [['spine_01', 'spine_03', .175], ['spine_03', 'neck_01', .165], ['pelvis', 'spine_01', .18], ['thigh_l', 'calf_l', .125], ['thigh_r', 'calf_r', .125], ['calf_l', 'foot_l', .10], ['calf_r', 'foot_r', .10], ['upperarm_l', 'lowerarm_l', .075], ['upperarm_r', 'lowerarm_r', .075]].map(([x, y, r]) => ({ x: bones[x], y: bones[y], r, a: v(), b: v() }));
  const pin = i => { const u = i / (NX - 1) * 2 - 1; bones.upperarm_l.getWorldPosition(a); bones.upperarm_r.getWorldPosition(b); bones.neck_01.getWorldPosition(c); bones.spine_03.getWorldPosition(up); side.subVectors(a, b).normalize(); up.subVectors(c, up).normalize(); back.crossVectors(up, side).normalize(); up.crossVectors(side, back).negate(); const w = a.distanceTo(b); return t1.addVectors(a, b).multiplyScalar(.5).addScaledVector(side, u * w * .47).addScaledVector(back, .105 - .045 * u * u).addScaledVector(up.set(0, 1, 0), .065 - .015 * u * u); };
  const rest = (i, j, i2, j2) => { const X = (k, l) => (k / (NX - 1) - .5) * (W0 + (W1 - W0) * l / (NY - 1)); return Math.hypot(X(i, j) - X(i2, j2), (j - j2) * LEN / (NY - 1)); };
  for (let i = 0; i < n; i++) g.attributes.uv.setX(i, 1 - g.attributes.uv.getX(i));   // the number reads correctly from behind
  const L = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) for (const [di, dj, k] of [[1, 0, 1], [0, 1, 1], [1, 1, .5], [-1, 1, .5], [2, 0, .25], [0, 2, .25]]) { const i2 = i + di, j2 = j + dj; if (i2 >= 0 && i2 < NX && j2 < NY) L.push([j * NX + i, j2 * NX + i2, rest(i, j, i2, j2), k]); }
  function reset() { for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i, s = pin(i).clone(); s.y -= j * LEN / (NY - 1); s.addScaledVector(back, .02 * j); s.addScaledVector(side, (i / (NX - 1) - .5) * (W1 - W0) * j / (NY - 1)); p[k] = s; q[k] = s.clone(); } }
  function step(dt, t, wind) {
    for (const o of caps) { o.x.getWorldPosition(o.a); o.y.getWorldPosition(o.b); }
    for (let k = NX; k < n; k++) { const s = p[k], w = Math.sin(t * 2.3 + k * .13) * .5 + Math.sin(t * 5.1 + (k % NX) * .6) * .35; t2.subVectors(s, q[k]).multiplyScalar(.982); q[k].copy(s); s.add(t2); s.y -= 9.8 * dt * dt * .75; s.addScaledVector(back, (wind + w * .9) * dt * dt * 2.2); s.x += w * dt * dt * .8; }
    for (let it = 0; it < 7; it++) {
      for (let i = 0; i < NX; i++) p[i].copy(pin(i));
      for (const [x, y, r, k] of L) { t2.subVectors(p[y], p[x]); const d = t2.length() || 1e-6, f = (d - r) / d * k * .5; if (k < .3 && d > r) continue; const fx = x < NX, fy = y < NX; if (!fx) p[x].addScaledVector(t2, fy ? f * 2 : f); if (!fy) p[y].addScaledVector(t2, fx ? -f * 2 : -f); }
      for (let k = NX; k < n; k++) { const s = p[k]; for (const o of caps) { t1.subVectors(o.b, o.a); const h = T.MathUtils.clamp(t2.subVectors(s, o.a).dot(t1) / t1.lengthSq(), 0, 1); t1.multiplyScalar(h).add(o.a); t2.subVectors(s, t1); const d = t2.length(); if (d < o.r) s.addScaledVector(t2, (o.r - d) / (d || 1)); } if (s.y < .03) s.y = .03; }
    }
  }
  return { mesh, reset, update(dt, t, wind = 2) { if (!p.length) reset(); const s = Math.min(3, Math.max(1, Math.round(dt * 90))); for (let i = 0; i < s; i++) step(Math.min(dt, .04) / s, t, wind); for (let k = 0; k < n; k++) P.setXYZ(k, p[k].x, p[k].y, p[k].z); P.needsUpdate = true; g.computeVertexNormals(); } };
}
