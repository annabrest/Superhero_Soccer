// Stands, roof, floodlights, screens and the crowd.
import * as T from 'three';
import { buildFlags } from './flags.js';
import { FLAGS } from './settings.js';

const HX = 41, HZ = 60, R0 = 9;                                            // inner edge of the stands
function ring(d, n = 40) {                                                 // rounded rectangle, d metres outside the inner edge
  const out = [], r = R0 + d, cx = HX - R0, cz = HZ - R0;
  const cs = [[cx, cz, 0], [-cx, cz, 1], [-cx, -cz, 2], [cx, -cz, 3]];
  for (const [x, z, q] of cs) for (let i = 0; i <= n / 4; i++) { const a = (q + i / (n / 4)) * Math.PI / 2; out.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); }
  out.push(out[0]); return out;
}
function sweep(profile, d0 = 0) {                                          // profile: [[distance, height], ...]
  const P = [], U = [], I = []; const rows = profile.map(([d]) => ring(d + d0)), n = rows[0].length; let v = 0;
  for (let j = 0; j < profile.length - 1; j++) {
    const [d1, y1] = profile[j], [d2, y2] = profile[j + 1], dv = Math.hypot(d2 - d1, y2 - y1), k = P.length / 3; let u = 0;
    for (let i = 0; i < n; i++) { const a = rows[j][i], b = rows[j + 1][i]; if (i) u += Math.hypot(a[0] - rows[j][i - 1][0], a[1] - rows[j][i - 1][1]); P.push(a[0], y1, a[1], b[0], y2, b[1]); U.push(u / 4, v / 4, u / 4, (v + dv) / 4); if (i) { const q = k + i * 2; I.push(q - 2, q - 1, q, q - 1, q + 1, q); } }
    v += dv;
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function prism(profile, z0, z1, side) {                                    // straight stand along the pitch
  const P = [], U = [], I = []; let v = 0;
  for (let j = 0; j < profile.length - 1; j++) { const [a, b] = [profile[j], profile[j + 1]], dv = Math.hypot(b[0] - a[0], b[1] - a[1]), k = P.length / 3; for (const [p, vv] of [[a, v], [b, v + dv]]) for (const z of [z0, z1]) { P.push(side * (HX + p[0]), p[1], z); U.push(z / 4, vv / 4); } side > 0 ? I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3) : I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); v += dv; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); g.userData.led = () => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, side * u.getX(i), i > 1 ? 1 : 0); return g; }; return g;
}
function concrete() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#8b9099'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) { const v = 105 + Math.random() * 80 | 0; x.fillStyle = `rgba(${v},${v},${v + 6},.22)`; const s = Math.random() ** 3 * 26 + 1; x.beginPath(); x.arc(Math.random() * 512, Math.random() * 512, s, 0, 7); x.fill(); }
  x.strokeStyle = 'rgba(30,34,42,.75)'; x.lineWidth = 3; x.strokeRect(0, 0, 512, 512); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
const LOW = { rows: 21, d: 1.2, y: 1.5, dd: .86, dy: .43 }, UP = { rows: 20, d: 15.5, y: 14.6, dd: .84, dy: .60 }, UZ = 62;
const steps = s => { const p = []; for (let i = 0; i <= s.rows; i++) { p.push([s.d + i * s.dd, s.y + i * s.dy]); if (i < s.rows) p.push([s.d + i * s.dd + s.dd, s.y + i * s.dy]); } return p; };

export function buildStadium(scene, tex) {
  const G = new T.Group(); scene.add(G); const con = concrete();
  const M = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .85, map: con, side: T.DoubleSide, ...o });
  const add = (g, m, sh) => { const o = new T.Mesh(g, m); o.receiveShadow = !!sh; G.add(o); return o; };
  const mStep = M(0x39445c), mDark = M(0x1c2436), steel = new T.MeshStandardMaterial({ color: 0x9aa6b8, roughness: .35, metalness: .9 });
  add(sweep([[0, 0], [0, 1.5], ...steps(LOW)]), mStep);
  const lt = LOW.y + LOW.rows * LOW.dy, ld = LOW.d + LOW.rows * LOW.dd; add(sweep([[ld, lt], [ld, lt + 1.2], [ld + 5, lt + 1.2], [ld + 5, 0]]), mDark);
  const glow = (c, i) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide });
  add(sweep([[ld - .02, lt + .95], [ld - .02, lt + 1.18]]), glow(0x1f7bff, 1.9));                       // light line around the bowl
  const ut = UP.y + UP.rows * UP.dy, ud = UP.d + UP.rows * UP.dd, RY = 35.5, RI = 3;
  for (const s of [-1, 1]) {
    add(prism([[UP.d, UP.y - 1.6], [UP.d, UP.y + .9], ...steps(UP).slice(1)], -UZ, UZ, s), mStep);
    add(prism([[UP.d, UP.y - 1.6], [ld + 5, UP.y - 1.2]], -UZ, UZ, s), mDark);
    add(prism([[ud, ut], [ud, RY - 1.2]], -UZ, UZ, s), M(0x202a40)); add(prism([[ud + .3, RY], [ud + .3, 0]], -UZ, UZ, s), mDark);
    add(prism([[UP.d - .06, UP.y - 1.55], [UP.d - .06, UP.y + .85]], -UZ, UZ, s).userData.led(), ledMat('SUPERHERO SOCCER   ★   ONE HERO  ⚡  ONE ROBOT TEAM   ★   ', '#ffd36b', '#06122e', 1.5, UZ * 2 / 58, .012));
    add(prism([[RI, RY + 1.6], [ud + .3, RY - 1.0]], -UZ - 3, UZ + 3, s), M(0x2a3550, { roughness: .5, metalness: .4 })); add(prism([[RI, RY + .7], [ud + .3, RY - 1.8]], -UZ - 3, UZ + 3, s), M(0x39465f));
    add(prism([[RI, RY + .7], [RI, RY + 1.6]], -UZ - 3, UZ + 3, s), glow(0x1f7bff, 1.7));
    for (const z of [-UZ, UZ]) { const sh = new T.Shape(); sh.moveTo(ld + 5, 0); sh.lineTo(ld + 5, UP.y - 1.2); sh.lineTo(UP.d, UP.y - 1.6); sh.lineTo(UP.d, UP.y); sh.lineTo(ud, ut); sh.lineTo(ud + .3, RY - 1); sh.lineTo(ud + .3, 0); const w = add(new T.ShapeGeometry(sh), mDark); w.scale.x = s; w.position.set(s * HX, 0, z); }
    const beam = new T.InstancedMesh(new T.BoxGeometry(1, .35, .35), steel, 44), o = new T.Object3D(); let k = 0;   // roof trusses
    for (let i = 0; i < 22; i++) for (const [a, b, ya, yb] of [[RI, ud, RY + .3, RY - 2.0], [RI + 1, ud, RY - .7, RY - 4.4]]) { const L = Math.hypot(b - a, yb - ya); o.position.set(s * (HX + (a + b) / 2), (ya + yb) / 2, -UZ + i * UZ * 2 / 21); o.rotation.z = s * Math.atan2(yb - ya, b - a); o.scale.set(L, 1, 1); o.updateMatrix(); beam.setMatrixAt(k++, o.matrix); } G.add(beam);
  }
  // pitch-side LED boards
  const board = new T.PlaneGeometry(1, 1.0), led = ledMat('⚽  SUPERHERO SOCCER   ⚡ LIGHTNING KICK   ◆ ENERGY SHIELD   ◷ SLOW MOTION   ', '#ffffff', '#0a3fd0', 1.25, 2, .02), led2 = ledMat('GO HERO!   ⚡   GO HERO!   ★   BEEP BOOP   ◆   GO ROBOTS!   ★   ', '#0a1430', '#ffb01f', 1.15, 1.25, -.016);
  for (const [x, z, w, r, m] of [[-38.6, 0, 108, Math.PI / 2, led], [38.6, 0, 108, -Math.PI / 2, led], [0, 57.6, 68, Math.PI, led2], [0, -57.6, 68, 0, led2]]) { const b = add(board.clone(), m); b.scale.x = w; b.position.set(x, .55, z); b.rotation.y = r; const k = add(new T.BoxGeometry(w, 1.05, .12), mDark); k.position.set(x - Math.sin(r) * .08, .55, z - Math.cos(r) * .08); k.rotation.y = r; }
  // giant screens at both ends
  const sc = screen(); for (const s of [-1, 1]) { const x = s * 30; for (const e of [-1, 1]) { const p = add(new T.PlaneGeometry(19, 9.6), sc); p.position.set(x, 21.5, e * 78); p.lookAt(0, 6, 0); const b = add(new T.BoxGeometry(20, 10.6, .8), mDark); b.position.copy(p.position); b.quaternion.copy(p.quaternion); b.translateZ(-.5); for (const q of [-6, 6]) { const l = add(new T.CylinderGeometry(.35, .45, 19, 10), steel); l.position.copy(p.position).setY(8); l.position.x += q * Math.cos(p.rotation.y); } } }
  // floodlights: four pylons and a run of lamps under each roof edge
  const lamps = [], T3 = T.Vector3;
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const px = x * 63, pz = z * 84, top = 50, pole = add(new T.CylinderGeometry(.55, 1.2, top, 12), steel); pole.position.set(px, top / 2, pz);
    const h = new T.Object3D(); h.position.set(px, top, pz); h.lookAt(0, 0, z * 12); h.updateMatrixWorld(); const fr = add(new T.BoxGeometry(11, 7.4, .5), mDark); fr.position.copy(h.position); fr.quaternion.copy(h.quaternion); fr.translateZ(-.4);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) lamps.push([new T3((i - 3.5) * 1.3, (j - 2) * 1.4, .1).applyMatrix4(h.matrixWorld), h.quaternion.clone(), .52]);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 40; i++) { const h = new T.Object3D(); h.position.set(s * (HX + RI + .3), RY + .15, -60 + i * 120 / 39); h.lookAt(0, 0, h.position.z * .6); lamps.push([h.position.clone(), h.quaternion.clone(), .42]); }
  const lm = new T.InstancedMesh(new T.CircleGeometry(1, 20), new T.MeshBasicMaterial({ color: new T.Color(1, .97, .9).multiplyScalar(15) }), lamps.length), o = new T.Object3D();
  lamps.forEach(([p, q, r], i) => { o.position.copy(p); o.quaternion.copy(q); o.scale.setScalar(r); o.updateMatrix(); lm.setMatrixAt(i, o.matrix); }); G.add(lm);
  // soft halos and light shafts in the night haze
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.12, 'rgba(210,228,255,.42)'); gr.addColorStop(.4, 'rgba(150,185,255,.10)'); gr.addColorStop(1, 'rgba(120,160,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256); const ht = new T.CanvasTexture(c);
  const shaft = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying vec2 vU;varying vec3 vN,vV;void main(){vU=uv;vec4 p=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 vU;varying vec3 vN,vV;void main(){float e=pow(abs(dot(normalize(vN),normalize(vV))),2.2);gl_FragColor=vec4(vec3(.62,.78,1.)*e*pow(vU.y,2.4)*.034,1.);}' });
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const s = new T.Sprite(new T.SpriteMaterial({ map: ht, color: new T.Color(.9, 1, 1.25).multiplyScalar(.42), blending: T.AdditiveBlending, depthWrite: false, transparent: true })); s.position.set(a * 62, 50, b * 82.5); s.scale.setScalar(46); G.add(s);
    const cg = new T.CylinderGeometry(4, 24, 92, 40, 1, true); cg.translate(0, -46, 0); const m = new T.Mesh(cg, shaft); m.position.set(a * 62.5, 50, b * 83.5); m.quaternion.setFromUnitVectors(new T3(0, -1, 0), new T3(-a * 62, -50, -b * 62).normalize()); G.add(m); }
  const crowd = buildCrowd(G, tex.crowd); const leds = [led, led2, ...G.children.map(o => o.material).filter(m => m?.userData?.spd)];
  return { group: G, setScore: sc.userData.draw, update(t) { crowd.uT.value = t; for (const m of leds) m.map.offset.x = (t * m.userData.spd) % 1; }, crowd };
}

function ledMat(text, fg, bg, gain, rep, spd) {
  const c = document.createElement('canvas'); c.width = 4096; c.height = 128; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 4096, 128); x.fillStyle = fg; x.font = 'italic 800 92px "Avenir Next",Futura,"Trebuchet MS",sans-serif'; x.textBaseline = 'middle'; const w = x.measureText(text).width; x.save(); x.scale(4096 / w, 1); x.fillText(text, 0, 68); x.restore();
  x.fillStyle = 'rgba(0,0,0,.28)'; for (let i = 0; i < 4096; i += 4) x.fillRect(i, 0, 1, 128); for (let i = 0; i < 128; i += 4) x.fillRect(0, i, 4096, 1);
  const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.repeat.x = rep; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 16; const m = new T.MeshBasicMaterial({ map: t, color: new T.Color(gain, gain, gain), side: T.DoubleSide }); m.userData.spd = spd;
  if (rep > 2.01) t.repeat.set(1 / 14.5, 1); return m;
}
function screen() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const m = new T.MeshBasicMaterial({ map: t, color: new T.Color(1.05, 1.05, 1.05) });
  m.userData.draw = (h, r, line) => { const g = x.createLinearGradient(0, 0, 1024, 512); g.addColorStop(0, '#0b2f9c'); g.addColorStop(.5, '#081230'); g.addColorStop(1, '#0c5566'); x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  x.textAlign = 'center'; const F = '"Avenir Next",Futura,"Trebuchet MS",sans-serif'; x.fillStyle = '#ffc247'; x.font = `italic 800 74px ${F}`; x.fillText('HERO', 262, 130); x.fillStyle = '#8df1ff'; x.fillText('ROBOTS', 762, 130); x.fillStyle = '#fff'; x.font = `800 250px ${F}`; x.fillText(h, 262, 380); x.fillText(r, 762, 380); x.font = `800 130px ${F}`; x.fillText(':', 512, 340); x.font = `italic 700 50px ${F}`; x.fillText(line, 512, 470);
  x.fillStyle = 'rgba(0,0,0,.22)'; for (let i = 0; i < 1024; i += 4) x.fillRect(i, 0, 1, 512); for (let i = 0; i < 512; i += 4) x.fillRect(0, i, 1024, 1);
  t.needsUpdate = true; }; m.userData.draw(0, 0, 'First to 3 wins!'); return m;
}

function buildCrowd(G, atlas) {
  const S = []; const seat = (x, y, z, a, l) => S.push(x, y, z, a, l);
  for (let r = 0; r < LOW.rows; r++) {
    const pts = ring(LOW.d + r * LOW.dd + .45, 160), y = LOW.y + r * LOW.dy; let acc = 0;
    for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az); while (acc < L) { const k = acc / L, x = ax + (bx - ax) * k, z = az + (bz - az) * k, u = Math.abs(x) > Math.abs(z) * .7 ? z : x; if (Math.abs(((u + 900) % 15) - 7.5) > .75 && Math.random() < .94) seat(x, y, z, Math.atan2(-(bz - az), bx - ax) + Math.PI, 1 - r * .012); acc += .60; } acc -= L; }
  }
  for (const s of [-1, 1]) for (let r = 0; r < UP.rows; r++) for (let z = -UZ + 1; z < UZ - 1; z += .60) if (Math.abs(((z + 900) % 15) - 7.5) > .75 && Math.random() < .93) seat(s * (HX + UP.d + r * UP.dd + .45), UP.y + r * UP.dy, z, 0, .82 - r * .018);
  const n = S.length / 5, P = new Float32Array(n * 4), C = new Float32Array(n * 4), K = new Float32Array(n * 3), pal = [[.02, .06, .30], [.03, .11, .46], [.62, .30, .04], [.55, .57, .62], [.34, .04, .05], [.035, .04, .06], [.12, .30, .38], [.20, .21, .25]], cum = [.22, .40, .52, .62, .67, .84, .90, 1], skin = [.85, .62, .48, .34, .2, .7];
  for (let i = 0; i < n; i++) { P.set([S[i * 5], S[i * 5 + 1], S[i * 5 + 2], S[i * 5 + 4]], i * 4); const q = Math.random(), c = pal[cum.findIndex(v => q < v)]; C.set([...c.map(v => v * (.8 + Math.random() * .4)), skin[Math.random() * 6 | 0]], i * 4); K.set([Math.random(), Math.random() * 8 | 0, Math.random()], i * 3); }
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('ip', new T.InstancedBufferAttribute(P, 4)); g.setAttribute('ic', new T.InstancedBufferAttribute(C, 4)); g.setAttribute('ik', new T.InstancedBufferAttribute(K, 3)); g.instanceCount = n;
  atlas.anisotropy = 4; atlas.colorSpace = T.NoColorSpace; const uT = { value: 0 }, uHype = { value: .6 }, uCheer = { value: 0 }, uWave = { value: -9 }, uBeat = { value: 0 };
  const rows = []; for (let i = 0; i < n * 5; i += 5) if (S[i + 1] < LOW.y + LOW.dy * 16 || S[i + 1] > UP.y + UP.dy * 2) rows.push(i); const flags = []; for (let i = 0; i < FLAGS; i++) { const q = rows[Math.floor((i + Math.random()) / FLAGS * rows.length)]; flags.push([S[q], S[q + 1], S[q + 2], S[q + 4]]); } buildFlags(G, flags, uHype, uT);
  const m = new T.ShaderMaterial({ uniforms: { uT, uHype, uCheer, uWave, uBeat, tA: { value: atlas } }, alphaToCoverage: true, side: T.DoubleSide,
    vertexShader: /* glsl */`attribute vec4 ip,ic; attribute vec3 ik; uniform float uT,uHype,uCheer,uWave,uBeat; varying vec2 vU,vR; varying vec4 vC; varying float vL,vF;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main(){ float ph=ik.x*6.283, beat=floor(uT*(1.1+ik.z*.8)+ik.x*9.); float pose=mod(ik.y+floor(h(vec2(ik.x,beat))*3.),8.);
        float jump=abs(sin(uT*(3.6+ik.z*2.)+ph))*.17*uHype*step(.45,ik.z); float sway=sin(uT*1.6+ph)*.05;
        float dw=abs(mod(atan(ip.z,ip.x)-uWave+3.14159,6.28318)-3.14159), wv=step(-8.,uWave)*smoothstep(.34,.06,dw+(ik.x-.5)*.08);                 // stadium wave
        float up=max(step(ik.z*.93+.03,uCheer),step(.5,wv)); float arms=floor(h(vec2(ik.x*7.,floor(uT*(2.+ik.z))))*3.); pose=mix(pose,arms<.5?0.:arms<1.5?4.:7.,up);   // arms up!
        jump+=wv*.30+uBeat*.10*step(ik.x,.6)+uCheer*step(ik.z*.93+.03,uCheer)*abs(sin(uT*(6.5+ik.x*2.)+ph))*.24;
        vec3 to=cameraPosition-ip.xyz; vec2 f=normalize(to.xz); vec3 r=vec3(f.y,0.,-f.x);
        float s=.92+ik.x*.14; vec3 p=ip.xyz+r*((position.x)*1.24*s+sway*position.y)+vec3(0.,(position.y*2.48-.04)*s*.80+jump-.12,0.);
        vU=vec2((uv.x+pose)/8.,uv.y); vR=uv; vC=ic; vL=ip.w;
        float w=floor(uT*9.); vF=step(.99955-.0022*uCheer,h(vec2(ik.x*91.+ik.z,w)));                                   // camera flash!
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: /* glsl */`uniform sampler2D tA; varying vec2 vU,vR; varying vec4 vC; varying float vL,vF;
      void main(){ vec4 a=texture2D(tA,vU); float al=clamp((a.a-.5)/max(fwidth(a.a),.0001)+.5,0.,1.); float fl=vF*smoothstep(.16,.0,length((vR-vec2(.5,.66))*vec2(1.,2.)));
        if(al<.05&&fl<.01) discard; vec3 sk=mix(vec3(.16,.075,.04),vec3(.78,.48,.33),vC.a); vec3 base=mix(vec3(.018,.02,.03),vC.rgb,a.g); base=mix(base,sk,a.b);
        vec3 c=base*a.r*a.r*(1.05*vL)*(.30+.70*smoothstep(.05,.55,vR.y)); c+=fl*vec3(40.,44.,52.); gl_FragColor=vec4(c,max(al,fl)); }` });
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; G.add(mesh); return { mesh, uT, uHype, uCheer, uWave, uBeat, count: n };
}
