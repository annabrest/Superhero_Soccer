// The ball, and glowing trails for the ball and the fireballs.
import * as T from 'three';
export function buildBall(scene, tex) {
  tex.ball.anisotropy = tex.ball_n.anisotropy = 8;
  const m = new T.Mesh(new T.SphereGeometry(.125, 64, 40), new T.MeshPhysicalMaterial({ map: tex.ball, normalMap: tex.ball_n, normalScale: new T.Vector2(.8, .8), roughness: .38, clearcoat: .55, clearcoatRoughness: .25 })); m.castShadow = true; scene.add(m);
  const trail = makeTrail(scene), light = new T.PointLight(0x58a8ff, 0, 9, 2); scene.add(light);
  return { mesh: m, light, clear() { trail.clear(); }, update(t, cam, power) { trail.update(t, m.position, cam, power); light.position.copy(m.position); light.intensity = 6 * power; } };
}
export function makeTrail(scene, glowC = [.10, .55, 1.4], boltC = [.55, .85, 1.6], width = .15) {
  const N = 46, g = new T.BufferGeometry(), P = new Float32Array(N * 2 * 3 * 3), U = [], I = []; for (let r = 0; r < 3; r++) for (let i = 0; i < N; i++) { U.push(i / (N - 1), 0, i / (N - 1), 1); if (i) { const k = (r * N + i) * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
  g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const u = { uT: { value: 0 }, uA: { value: 0 }, uG: { value: new T.Vector3(...glowC) }, uB: { value: new T.Vector3(...boltC) } }, tm = new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: /* glsl */`varying vec2 vU; uniform float uT,uA; uniform vec3 uG,uB; float h(float n){return fract(sin(n*91.7)*4373.5);} float ns(float x){float i=floor(x),f=fract(x);return mix(h(i),h(i+1.),f*f*(3.-2.*f));}
      void main(){ float x=vU.x,y=vU.y*2.-1.,f=pow(1.-x,1.6); float glow=exp(-y*y*5.)*f*.55; float b=0.; for(int k=0;k<3;k++){ float o=(ns(x*17.+float(k)*31.+floor(uT*24.)*3.7)-.5)*1.5*smoothstep(0.,.12,x)+(ns(x*50.+float(k)*7.-floor(uT*24.))-.5)*.35*smoothstep(0.,.1,x); b+=.030/(abs(y-o)+.018)*f; } vec3 c=uG*glow*.8+uB*b*.42; gl_FragColor=vec4(c*uA*smoothstep(1.,.75,abs(y)),1.); }` });
  const trail = new T.Mesh(g, tm); trail.frustumCulled = false; scene.add(trail); const H = [], d = new T.Vector3(), s = new T.Vector3(), v = new T.Vector3();
  return { mesh: trail, clear() { H.length = 0; }, update(t, pos, cam, power) { trail.visible = power > .01; H.unshift(pos.clone()); while (H.length > N) H.pop(); u.uT.value = t; u.uA.value = power; if (!trail.visible) return;
    for (let i = 0; i < N; i++) { const p = H[Math.min(i, H.length - 1)], a = H[Math.min(i + 1, H.length - 1)], b = H[Math.min(Math.max(i - 1, 0), H.length - 1)]; d.subVectors(b, a); v.subVectors(cam.position, p); s.crossVectors(d, v).normalize(); const w = width * Math.min(1, .35 + i / 7) * (1 - i / N * .5), ax = d.clone().normalize(); for (let r = 0; r < 3; r++) { if (r) s.applyAxisAngle(ax, Math.PI / 3); const k = (r * N + i) * 6; P[k] = p.x - s.x * w; P[k + 1] = p.y - s.y * w; P[k + 2] = p.z - s.z * w; P[k + 3] = p.x + s.x * w; P[k + 4] = p.y + s.y * w; P[k + 5] = p.z + s.z * w; } } g.attributes.position.needsUpdate = true; } };
}
