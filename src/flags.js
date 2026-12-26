// Big flags waving in the stands.
import * as T from 'three';
function art() {
  const c = document.createElement('canvas'); c.width = 768; c.height = 256; const x = c.getContext('2d'); const bolt = (X, Y, s, col) => { x.fillStyle = col; x.beginPath(); [[.10, -1], [-.52, .1], [-.08, .1], [-.26, 1], [.52, -.22], [.1, -.22], [.4, -1]].forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](X + a * s, Y + b * s)); x.fill(); };
  x.fillStyle = '#1440c4'; x.fillRect(0, 0, 256, 256); bolt(128, 128, 104, '#ffb81f');
  x.fillStyle = '#ffb01f'; x.fillRect(256, 0, 256, 256); x.fillStyle = '#1440c4'; x.font = 'italic 900 190px "Arial Black",Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('10', 376, 138);
  for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#1440c4'; x.fillRect(512, i * 64, 256, 64); } bolt(640, 128, 96, '#ffb81f');
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function buildFlags(G, seats, uHype, uT) {                         // seats: [x, y, z, light] of some fans
  const g = new T.InstancedBufferGeometry(), P = [], U = [], I = [], NX = 14, NY = 5; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { P.push(i / NX, j / NY, 0); U.push(i / NX, j / NY); }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i; I.push(a, a + 1, a + NX + 2, a, a + NX + 2, a + NX + 1); } const b = P.length / 3; for (const [x, y] of [[-.02, 0], [.02, 0], [.02, 1], [-.02, 1]]) { P.push(x, y, 1); U.push(0, 0); } I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); const n = seats.length; g.setAttribute('ip', new T.InstancedBufferAttribute(new Float32Array(seats.flat()), 4)); g.setAttribute('ik', new T.InstancedBufferAttribute(new Float32Array(seats.flatMap((_, i) => [Math.random(), i % 3])), 2)); g.instanceCount = n;
  const m = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { uT, uHype, tA: { value: art() } },
    vertexShader: /* glsl */`attribute vec4 ip; attribute vec2 ik; uniform float uT,uHype; varying vec2 vU; varying float vS,vP;
      void main(){ float ph=ik.x*6.283, h=min(uHype,2.2), w=uT*(1.5+ik.x*.7)+ph; float a=sin(w)*(.28+.20*h); vec2 f=normalize(cameraPosition.xz-ip.xz); vec3 r=vec3(f.y,0.,-f.x);
        vec2 q; float pole=position.z; float L=2.9; if(pole>.5){ q=vec2(position.x*1.3,position.y*L); vS=.35; }
        else { float x=position.x, k=x*5.5-uT*(6.+2.*h)+ph; float dir=smoothstep(-.35,.35,cos(w))*2.-1.; q=vec2(x*2.3*mix(.55,1.,abs(dir))*sign(dir+.001),L-1.5+position.y*1.5+sin(k)*.13*x-x*x*.30*(1.-abs(dir)*.6)); vS=.78+.32*cos(k)*min(1.,x*2.); }
        q=vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a)); vec3 p=ip.xyz+vec3(f.x,0.,f.y)*.30+r*q.x+vec3(0.,.75+q.y,0.);
        float u=cos(w)<0.?1.-uv.x:uv.x; vU=vec2((u*.98+.01+ik.y)/3.,uv.y); vP=pole; vS*=ip.w; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: 'uniform sampler2D tA; varying vec2 vU; varying float vS,vP; void main(){ vec3 c=vP>.5?vec3(.5):texture2D(tA,vU).rgb; gl_FragColor=vec4(c*vS*.85,1.); }' });
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; G.add(mesh); return mesh;
}
