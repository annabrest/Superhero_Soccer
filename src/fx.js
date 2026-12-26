// Special effects: fireballs, shield, jet flames, target ring, confetti and the trophy.
import * as T from 'three';
import { makeTrail } from './ball.js';
const NOISE = `float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);} float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+1.),f.x),f.y),f.z);}`;
const VS = 'varying vec3 vP,vN,vV;varying vec2 vU;void main(){vP=position;vU=uv;vec4 p=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-p.xyz);gl_Position=projectionMatrix*p;}';
const FS = 'varying vec3 vP,vN,vV;varying vec2 vU;uniform float uT,uA;' + NOISE;
const mat = (frag, o = {}) => new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uA: { value: 0 } }, vertexShader: VS, fragmentShader: FS + frag, transparent: true, depthWrite: false, blending: T.AdditiveBlending, ...o });

export function buildFx(scene, world) {
  const { hero } = world, tick = [], V = T.Vector3;
  // ---- fireballs
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(.25, 'rgba(255,190,110,.6)'); g.addColorStop(1, 'rgba(255,80,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
  const fires = [0, 1, 2].map(() => {
    const m = new T.Mesh(new T.SphereGeometry(.27, 32, 24), mat(`void main(){ float n=n3(vP*9.+vec3(0.,0.,uT*7.))*.6+n3(vP*20.-uT*9.)*.4; float r=dot(normalize(vN),normalize(vV)); vec3 c=mix(vec3(2.6,.35,.02),vec3(5.,2.6,.5),smoothstep(.35,.75,n*.6+r*.5)); gl_FragColor=vec4(c,smoothstep(.05,.45,r+n*.3)); }`, { blending: T.NormalBlending }));
    const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: new T.Color(2.2, .8, .2), blending: T.AdditiveBlending, depthWrite: false })); s.scale.setScalar(1.7); m.add(s); scene.add(m); m.visible = false; const trail = makeTrail(scene, [2.4, .55, .05], [2.6, 1.1, .2], .26);
    return { mesh: m, trail, vel: new V(), state: 'off', t: 0, owner: null };
  });
  const lamp = new T.PointLight(0xff7a22, 0, 11, 2); scene.add(lamp);
  // ---- energy shield
  const shield = new T.Mesh(new T.SphereGeometry(1.2, 48, 32), mat(`float hex(vec2 p){p=abs(p);return max(dot(p,vec2(.5,.866)),p.x);} void main(){ vec2 q=vec2(vU.x*34.,vU.y*17.); vec2 r=vec2(1.,1.732),h=r*.5,a=mod(q,r)-h,b=mod(q-h,r)-h; vec2 g=dot(a,a)<dot(b,b)?a:b; float e=smoothstep(.40,.5,hex(g)); float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2); float w=.5+.5*sin(vP.y*7.-uT*5.); gl_FragColor=vec4((vec3(.08,.55,1.)*f*1.5+vec3(.2,.9,1.)*e*(.07+.28*f+.10*w))*uA,1.); }`)); scene.add(shield);
  // ---- jet flames
  const cg = new T.CylinderGeometry(.055, .008, .75, 18, 12, true); cg.translate(0, -.375, 0); const flames = hero.nozzles.map(n => { const m = new T.Mesh(cg, mat(`void main(){ float y=1.-vU.y; float n=n3(vec3(vP.x*30.,vP.y*9.+uT*16.,vP.z*30.)); float f=pow(1.-y,1.4)*(.55+.7*n); gl_FragColor=vec4(mix(vec3(1.4,.45,.08),vec3(.35,.9,2.6),smoothstep(.75,.2,y))*f*uA*1.6,1.); }`, { side: T.DoubleSide })); n.add(m); return m; });
  // ---- where the robot's shot is going
  const ring = new T.Mesh(new T.RingGeometry(.40, .50, 48), new T.MeshBasicMaterial({ color: new T.Color(3, .8, .15), transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide })), ring2 = new T.Mesh(new T.RingGeometry(.96, 1, 48), ring.material); ring.add(ring2); ring.visible = false; scene.add(ring);
  // ---- confetti
  const N = 420, cg2 = new T.PlaneGeometry(.075, .05), conf = new T.InstancedMesh(cg2, new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .4, metalness: .3 }), N), P = [], o = new T.Object3D(), pal = [0xffb01f, 0x2f6bff, 0xffffff, 0x4fe6ff, 0xff4d6d].map(c => new T.Color(c)); for (let i = 0; i < N; i++) { P.push({ p: new V(0, -9, 0), v: new V(), r: Math.random() * 6 }); conf.setColorAt(i, pal[i % 5]); } conf.frustumCulled = false; conf.visible = false; scene.add(conf); let confT = 0;
  // ---- the trophy: a turned gold cup
  const gold = new T.MeshPhysicalMaterial({ color: 0xffc23a, metalness: 1, roughness: .16, envMapIntensity: 2.2, clearcoat: .4 }), cup = new T.Group();
  const prof = [[0, 0], [.13, 0], [.135, .02], [.13, .05], [.085, .065], [.04, .10], [.026, .15], [.03, .175], [.048, .185], [.03, .198], [.04, .225], [.095, .27], [.135, .335], [.152, .41], [.156, .47], [.166, .485], [.160, .49], [.148, .47], [.142, .41], [.12, .335], [.07, .275], [0, .25]].map(q => new T.Vector2(...q)); cup.add(new T.Mesh(new T.LatheGeometry(new T.SplineCurve(prof).getPoints(110), 64), gold));
  for (const s of [-1, 1]) cup.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([[.145, .45], [.215, .47], [.245, .40], [.20, .32], [.105, .285]].map(([x, y]) => new V(x * s, y, 0))), 40, .0115, 12), gold));
  const plinth = new T.Mesh(new T.CylinderGeometry(.115, .135, .09, 48), new T.MeshPhysicalMaterial({ color: 0x07102a, roughness: .2, clearcoat: 1 })); plinth.position.y = -.045; cup.add(plinth); const st = new T.Shape(); [[.10, 1], [-.52, -.1], [-.08, -.1], [-.26, -1], [.52, .22], [.1, .22], [.4, 1]].forEach(([x, y], i) => st[i ? 'lineTo' : 'moveTo'](x * .07, y * .07)); const bolt = new T.Mesh(new T.ExtrudeGeometry(st, { depth: .012, bevelSize: .003, bevelThickness: .003, bevelSegments: 2 }), new T.MeshPhysicalMaterial({ color: 0x1746ff, metalness: .6, roughness: .2 })); bolt.position.set(0, .40, .142); cup.add(bolt); cup.traverse(m => { m.castShadow = true; }); cup.scale.setScalar(1.25); cup.visible = false; scene.add(cup);

  const fx = {
    fires, ring, cup, shieldOn: 0, thrust: 0,
    charge(owner) { const f = fires.find(q => q.state === 'off'); if (!f) return null; f.state = 'charge'; f.owner = owner; f.t = 0; f.mesh.visible = true; f.trail.clear(); return f; },
    launch(f, target, speed) { f.state = 'fly'; f.t = 0; f.vel.subVectors(target, f.mesh.position).normalize().multiplyScalar(speed); },
    off(f) { f.state = 'off'; f.mesh.visible = false; }, clear() { fires.forEach(fx.off); ring.visible = false; fx.shieldOn = 0; fx.thrust = 0; },
    party(at, big = 1) { conf.visible = true; confT = 6; P.forEach((c, i) => { c.p.set(at.x + (Math.random() - .5) * 5 * big, at.y + 2.4 + Math.random() * 3 * big, at.z + (Math.random() - .5) * 5 * big); c.v.set((Math.random() - .5) * 3, Math.random() * 3, (Math.random() - .5) * 3); }); },
    update(dt, wdt, cam) {
      const t = world.time; let lit = null;
      for (const f of fires) {
        if (f.state === 'off') { f.trail.update(t, f.mesh.position, cam, 0); continue; } f.t += wdt; f.mesh.material.uniforms.uT.value = t; lit = f;
        if (f.state === 'charge') { const r = f.owner; f.mesh.position.set(r.pos.x + Math.sin(r.yaw) * .75, 1.25, r.pos.z + Math.cos(r.yaw) * .75); f.mesh.scale.setScalar(Math.min(1, .15 + f.t * 1.2)); f.trail.clear(); }
        else { f.mesh.position.addScaledVector(f.vel, wdt); f.mesh.scale.setScalar(1); if (f.mesh.position.y < .27) { f.mesh.position.y = .27; f.vel.y = Math.abs(f.vel.y) * .6; } if (f.t > 3.5 || Math.abs(f.mesh.position.z) > 58) fx.off(f); }
        f.trail.update(t, f.mesh.position, cam, f.state === 'fly' ? .9 : 0);
      }
      lamp.intensity += ((lit ? 26 * lit.mesh.scale.x : 0) - lamp.intensity) * .25; if (lit) lamp.position.copy(lit.mesh.position);
      const u = shield.material.uniforms; u.uT.value = t; u.uA.value += ((fx.shieldOn > 0 ? (fx.shieldOn < 1.2 ? .55 + .45 * Math.sin(t * 22) : 1) : 0) - u.uA.value) * .2; shield.visible = u.uA.value > .01; shield.position.set(hero.pos.x, hero.pos.y + 1, hero.pos.z);
      for (const m of flames) { m.material.uniforms.uT.value = t; m.material.uniforms.uA.value += ((hero.jet.visible ? .45 + fx.thrust : 0) - m.material.uniforms.uA.value) * .3; m.scale.y = .5 + fx.thrust * .8; }
      ring.rotation.z = t; if (confT > 0) { confT -= dt; P.forEach((c, i) => { c.v.y = Math.max(-1.3, c.v.y - 6 * dt); c.v.x *= .985; c.v.z *= .985; c.p.addScaledVector(c.v, dt); c.p.x += Math.sin(t * 3 + c.r) * dt * .5; if (c.p.y < .03) { c.p.y = .03; c.v.set(0, 0, 0); } o.position.copy(c.p); o.rotation.set(c.r + (c.p.y > .04 ? t * 5 : 0), c.r * 2 + (c.p.y > .04 ? t * 3 : 0), 0); if (c.p.y <= .04) o.rotation.x = Math.PI / 2; o.updateMatrix(); conf.setMatrixAt(i, o.matrix); }); conf.instanceMatrix.needsUpdate = true; } else conf.visible = false;
    } };
  return fx;
}
