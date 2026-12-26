// The grass: mowing stripes, painted lines and real 3D blades around the camera.
import * as T from 'three';

export const PITCH = { w: 68, l: 105, goalW: 7.32, goalH: 2.44 };

// Shared by the flat turf and the 3D blades, so their colours always match.
const GLSL = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vno(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float box(vec2 p,vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
float lineMask(vec2 p,float px){
  const float W=34., L=52.5; float d=1e5; vec2 q=vec2(abs(p.x),abs(p.y));
  d=min(d,abs(box(p,vec2(W,L))));                                   // touchlines
  if(q.x<W) d=min(d,q.y);                                           // halfway
  d=min(d,abs(length(p)-9.15)); d=min(d,length(p)-.12);             // centre circle and spot
  vec2 g=vec2(p.x,L-q.y);                                           // both ends, measured from the goal line
  if(g.y>0.){ d=min(d,abs(box(g,vec2(20.16,16.5)))); d=min(d,abs(box(g,vec2(9.16,5.5))));
    d=min(d,length(g-vec2(0,11.))-.12); if(g.y>16.5) d=min(d,abs(length(g-vec2(0,11.))-9.15)); }
  vec2 c=vec2(W-q.x,L-q.y); if(c.x>0.&&c.y>0.) d=min(d,abs(length(c)-1.));
  float a=max(px*.75,.004); return smoothstep(.06+a,.06-a,d)*min(1.,.12/max(px,.06)*1.2); }
vec3 turfTint(vec2 p){
  float s=sin(p.y*3.14159/5.25); float stripe=smoothstep(-.06,.06,s);
  float n=vno(p*.22)*.55+vno(p*.9)*.3+vno(p*3.1)*.15;
  vec3 c=mix(vec3(.60,.74,.50),vec3(1.06,1.16,.86),stripe);
  c*=.80+.40*n; c=mix(c,c*vec3(1.12,1.0,.78),smoothstep(.55,.85,vno(p*.13+7.))*.5);
  float worn=smoothstep(6.,0.,length((p-vec2(0.,sign(p.y)*49.))*vec2(.7,1.6)))*.35; return mix(c,vec3(1.0,.86,.55)*.8,worn); }
`;

export function buildPitch(scene, tex) {
  const { turf, turf_n } = tex;
  for (const t of [turf, turf_n]) { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 16; }
  const mat = new T.MeshStandardMaterial({ map: turf, normalMap: turf_n, roughness: 1, metalness: 0, normalScale: new T.Vector2(.9, .9), envMapIntensity: .4 });
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;\n' + GLSL)
      .replace('#include <map_fragment>', /* glsl */`
        vec2 gp=vW.xz; float px=length(fwidth(gp))*.7; float far=smoothstep(10.,60.,length(vW-cameraPosition));
        vec3 t1=texture2D(map,gp*.42).rgb, t2=texture2D(map,gp*.171+.37).rgb;
        vec3 tc=mix(t1*.62+t2*.38,vec3(.050,.128,.020),far*.75);
        diffuseColor.rgb=tc*turfTint(gp)*1.12;
        float ln=lineMask(gp,px); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.83,.80)*(.72+.6*t1.g),ln*.93);
        float out1=smoothstep(0.,.4,box(gp,vec2(38.5,57.5))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.045,.07)*(.8+.4*vno(gp*6.)),out1);`)
      .replace('#include <normal_fragment_maps>', /* glsl */`
        vec3 mapN=texture2D(normalMap,vW.xz*.42).xyz*2.-1.; mapN.xy*=.9*(1.-far*.8);
        normal=normalize((viewMatrix*vec4(normalize(vec3(mapN.x,mapN.z*1.1,-mapN.y)),0.)).xyz);`);
  };
  const g = new T.PlaneGeometry(200, 230); g.rotateX(-Math.PI / 2);
  const ground = new T.Mesh(g, mat); ground.receiveShadow = true; scene.add(ground);
  return ground;
}

// Tufts of blades that wrap around the camera's focus: endless grass for the price of one patch.
export function buildBlades(scene, count = 42000, size = 17) {
  const g = new T.InstancedBufferGeometry(), P = [], C = [], I = [];
  for (let b = 0; b < 6; b++) {
    const a = b * 2.4, r = .012 + .022 * ((b * 7) % 5) / 5, x = Math.cos(a) * r, z = Math.sin(a) * r, w = .0036, d = a * 1.7, k = P.length / 3, lean = .018 + .006 * (b % 3), h = .8 + .1 * (b % 4);
    P.push(x - Math.cos(d) * w, 0, z - Math.sin(d) * w, x + Math.cos(d) * w, 0, z + Math.sin(d) * w, x + Math.cos(a) * lean * .4 - Math.cos(d) * w * .7, h * .6, z + Math.sin(a) * lean * .4 - Math.sin(d) * w * .7, x + Math.cos(a) * lean * .4 + Math.cos(d) * w * .7, h * .6, z + Math.sin(a) * lean * .4 + Math.sin(d) * w * .7, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean);
    C.push(b % 2 ? .9 : 1.05, b % 2 ? .9 : 1.05, b % 2 ? .9 : 1.05, b % 2 ? .9 : 1.05, b % 2 ? .9 : 1.05); I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('shade', new T.Float32BufferAttribute(C, 1)); g.setIndex(I);
  g.setAttribute('normal', new T.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  const o = new Float32Array(count * 4); for (let i = 0; i < count; i++) o.set([Math.random() * size, Math.random() * size, Math.random() * 6.283, .7 + Math.random() * .6], i * 4);
  g.setAttribute('off', new T.InstancedBufferAttribute(o, 4)); g.instanceCount = count;
  const U = { uC: { value: new T.Vector2() }, uT: { value: 0 }, uS: { value: size } };
  const m = new T.MeshLambertMaterial({ side: T.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 off; attribute float shade; uniform vec2 uC; uniform float uT,uS; varying vec4 vG; varying float vH;\n` + GLSL)
      .replace('#include <begin_vertex>', /* glsl */`
        vec2 b=mod(off.xy-uC,uS)-uS*.5+uC; float cs=cos(off.z),sn=sin(off.z);
        float fade=1.-smoothstep(.30,.5,length(b-uC)/uS); float grow=.034*off.w*fade; vH=position.y;
        vec3 q=vec3(position.x*cs-position.z*sn,position.y*grow,position.x*sn+position.z*cs);
        float st=smoothstep(-.06,.06,sin(b.y*3.14159/5.25))*2.-1.; q.z+=st*position.y*position.y*.016;                 // mown direction
        q.xz+=position.y*position.y*.006*vec2(sin(uT*1.7+b.x*1.3+b.y),cos(uT*1.3+b.y*1.7));
        vec3 transformed=vec3(b.x,0.,b.y)+q; if(max(abs(b.x)-38.4,abs(b.y)-57.4)>0.) transformed.y=-1.;
        float ln=lineMask(transformed.xz,.004); vG=vec4(mix(vec3(.070,.165,.024)*turfTint(b)*shade*(.8+.4*h21(off.xy)),vec3(.78,.82,.78),ln),1.);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vG; varying float vH;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb=vG.rgb*(.42+.85*vH);').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(mix(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz,.8));');
  };
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
  return { mesh, update(t, x, z) { U.uT.value = t; U.uC.value.set(x, z); } };
}

export function buildGoal(scene, z) {
  const G = new T.Group(), s = Math.sign(z), W = PITCH.goalW / 2, H = PITCH.goalH, D = 2.1;
  const post = new T.MeshPhysicalMaterial({ color: 0xf4f6fa, roughness: .28, clearcoat: 1, clearcoatRoughness: .15 });
  const tube = (pts, r = .06) => { const c = new T.CurvePath(); for (let i = 1; i < pts.length; i++) c.add(new T.LineCurve3(new T.Vector3(...pts[i - 1]), new T.Vector3(...pts[i]))); const m = new T.Mesh(new T.TubeGeometry(c, (pts.length - 1) * 24, r, 14), post); m.castShadow = true; G.add(m); };
  tube([[-W, 0, 0], [-W, H, 0]]); tube([[W, 0, 0], [W, H, 0]]); tube([[-W - .06, H, 0], [W + .06, H, 0]]);
  for (const x of [-W, W]) { tube([[x, H, 0], [x * 1.02, H, .9 * s]], .025); tube([[x * 1.02, H, .9 * s], [x * 1.02, 0, D * s]], .025); }
  tube([[-W * 1.02, 0.03, D * s], [W * 1.02, .03, D * s]], .025);
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 9; x.strokeRect(0, 0, 128, 128);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 16; t.colorSpace = T.SRGBColorSpace;
  const net = new T.MeshStandardMaterial({ map: t, alphaMap: null, transparent: true, side: T.DoubleSide, color: 0xe8eef8, roughness: .8, depthWrite: false });
  const sheet = (f, nu, nv, ru, rv) => { const g = new T.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { p.setXYZ(i, ...f(u.getX(i), u.getY(i))); u.setXY(i, u.getX(i) * ru, u.getY(i) * rv); } g.computeVertexNormals(); G.add(new T.Mesh(g, net)); };
  const prof = v => v < .3 ? [H - Math.sin(v / .3 * Math.PI) * .05, .9 * (v / .3)] : (k => [H * (1 - k), .9 + (D - .9) * k + Math.sin(k * Math.PI) * .13])((v - .3) / .7);
  sheet((u, v) => { const [y, d] = prof(v); return [(u * 2 - 1) * W * 1.02, y - .06 * Math.sin(u * Math.PI * 3) ** 2 * (v < .5 ? 1 : 0), d * s]; }, 40, 24, 61, 30);
  for (const k of [-1, 1]) sheet((u, v) => { const y = v * H, d = .9 + (D - .9) * (1 - v); return [k * W * 1.02, y, u * d * s]; }, 8, 8, 17, 20);
  G.position.z = z; scene.add(G); G.userData.net = net; return G;
}
