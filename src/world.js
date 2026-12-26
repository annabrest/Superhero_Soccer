// The world: picture, light, stadium and characters. The rules live in game.js.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { buildPitch, buildBlades, buildGoal } from './pitch.js';
import { buildStadium } from './stadium.js';
import { buildCity } from './city.js';
import { buildCape } from './cape.js';
import { buildBall } from './ball.js';
import { SHIRT_NUMBER } from './settings.js';
import { Hero, Robot } from './actors.js';


const Q = new URLSearchParams(location.search), $ = i => document.getElementById(i), V = (x, y, z) => new T.Vector3(x, y, z);
const canvas = $('view'), renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
let ratio = Math.min(devicePixelRatio || 1, 1.75); if (Q.has('px')) ratio = +Q.get('px');
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 1, .08, 4000); scene.fog = new T.FogExp2(0x0b1630, .00125);

const say = (p, m) => { $('bar').style.width = p * 100 + '%'; if (m) $('msg').textContent = m; };
const files = 5; let got = 0; const tick = v => { say(++got / (files + 3)); return v; };
window.createImageBitmap = undefined;   // load model textures as plain images: works inside strict web pages too
const TL = new T.TextureLoader(), GL = new GLTFLoader(), A = './assets/';
const tx = (f, srgb) => TL.loadAsync(A + f).then(t => { if (srgb) t.colorSpace = T.SRGBColorSpace; return t; });

export async function createWorld() {
  const [hero, robot, [turf, turf_n], [ball, ball_n], crowd] = await Promise.all([GL.loadAsync(A + 'hero.glb').then(tick), GL.loadAsync(A + 'robot.glb').then(tick), Promise.all([tx('turf.jpg', 1), tx('turf_n.jpg')]).then(tick), Promise.all([tx('ball.jpg', 1), tx('ball_n.jpg')]).then(tick), tx('crowd.png').then(tick)]);
  say(.75, 'The crowd is finding its seats'); await new Promise(r => setTimeout(r, 30));

  const city = buildCity(scene), stadium = buildStadium(scene, { crowd }); buildPitch(scene, { turf, turf_n }); const blades = buildBlades(scene, +(Q.get('blades') || 60000), 20);
  buildGoal(scene, 52.5); const homeGoal = buildGoal(scene, -52.5);

  // ---- light: four floodlight pylons, so players cast the classic four soft shadows
  const suns = [];
  for (const [x, z, k] of [[-62, -82, 2.5], [62, -82, .9], [-62, 82, .8], [62, 82, 1.5]]) { const l = new T.DirectionalLight(0xf3f7ff, k * 1.05); l.userData.o = V(x, 50, z); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); Object.assign(l.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 60, far: 160 }); l.shadow.radius = 3.2; l.shadow.bias = -.0006; l.shadow.normalBias = .02; l.shadow.intensity = .8; scene.add(l, l.target); suns.push(l); }
  scene.add(new T.HemisphereLight(0x5f7fc0, 0x1c3a14, .28));

  // ---- characters
  const detail = weaveNormal(), H = hero.scene, jet = robot.scene.getObjectByName('Jetpack'); jet.removeFromParent();
  H.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; const s = o.material; for (const k of ['map', 'normalMap', 'roughnessMap']) if (s[k]) s[k].anisotropy = 8; if (s.name === 'lens') { s.emissiveIntensity = 1.6; return; } o.material = fabric(s, detail); });
  const shine = o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; const s = o.material; for (const k of ['map', 'normalMap', 'roughnessMap']) if (s[k]) s[k].anisotropy = 8; s.envMapIntensity = 1.35; if (s.name === 'armour') s.emissiveIntensity = .9; if (s.name === 'glow') s.emissiveIntensity = 1.5; if (s.name === 'helmet') s.emissiveIntensity = 2.6; };
  robot.scene.traverse(shine); jet.traverse(shine);
  const player = new Hero(scene, hero, jet), bots = [0, 1, 2].map(() => new Robot(scene, robot));
  const B = buildBall(scene, { ball, ball_n }), cape = buildCape(scene, player.bones, SHIRT_NUMBER);

  // ---- reflections: photograph our own stadium and use it as the environment
  say(.88, 'Polishing the robot'); await new Promise(r => setTimeout(r, 30));
  const hide = v => { H.visible = B.mesh.visible = cape.mesh.visible = blades.mesh.visible = v; for (const r of bots) r.obj.visible = v; }; hide(false); const cr = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), cc = new T.CubeCamera(.5, 3000, cr); cc.position.set(0, 2, 32); renderer.toneMapping = T.NoToneMapping; stadium.update(0); cc.update(renderer, scene); renderer.toneMapping = T.ACESFilmicToneMapping;
  const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromCubemap(cr.texture).texture; scene.environmentIntensity = .95; hide(true);

  // ---- picture: glow, filmic colour, a little lens character
  const rt = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, samples: 4 }), comp = new EffectComposer(renderer, rt); comp.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new T.Vector2(2, 2), .20, .55, 1.15); comp.addPass(bloom); comp.addPass(new OutputPass());
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uT: { value: 0 } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: /* glsl */`uniform sampler2D tDiffuse; uniform float uT; varying vec2 vUv;
    void main(){ vec2 q=vUv-.5; float r=dot(q,q); vec3 c=vec3(texture2D(tDiffuse,vUv+q*r*.0035).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-q*r*.0035).b); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.10); c=mix(c,c*c*(3.-2.*c),.22); c+=mix(vec3(-.004,.002,.014),vec3(.012,.004,-.008),l); c*=1.-r*.62; c+=(fract(sin(dot(vUv*vec2(1920.,1080.)+uT,vec2(12.9898,78.233)))*43758.5)-.5)*.014; gl_FragColor=vec4(c,1.); }` }); comp.addPass(grade);
  const size = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); comp.setPixelRatio(ratio); comp.setSize(w, h); camera.aspect = w / h; }; size(); addEventListener('resize', size);

  // ---- the camera glides to wherever the game asks
  const cp = V(), ct = V(), focus = V(), g = V(); let fov = 45, clock = 0, slowN = 0, fr = 0, shake = 0;
  const world = { scene, camera, renderer, hero: player, bots, ball: B, cape, stadium, homeGoal, view: { pos: V(0, 2, 0), look: V(0, 1, 1), fov: 45, ease: 7, snap: true }, focus: null, trail: 0, wind: 2, draw: true, get time() { return clock; },
    cut() { this.view.snap = true; B.clear(); player.apply(0); cape.reset(); }, shake(v) { shake = Math.max(shake, v); },
    frame(dt) {
      clock += dt; const v = this.view, k = v.snap ? 1 : 1 - Math.exp(-dt * v.ease); v.snap = false; cp.lerp(v.pos, k); ct.lerp(v.look, k); fov += (v.fov - fov) * k; shake *= Math.exp(-dt * 5);
      camera.position.copy(cp); camera.position.x += Math.sin(clock * 71) * shake * .06; camera.position.y = Math.max(.12, cp.y + Math.sin(clock * 83) * shake * .05); camera.lookAt(ct); camera.fov = camera.aspect < 1 ? Math.min(85, fov * 1.45) : fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      focus.copy(this.focus || player.pos); focus.y = 0; for (const l of suns) { l.target.position.copy(focus); l.position.copy(focus).add(l.userData.o); }
      camera.getWorldDirection(g); for (const r of bots) { const dx = r.pos.x - cp.x, dz = r.pos.z - cp.z; r.obj.visible = r.on && dx * g.x + dz * g.z > -2; const near = focus.distanceTo(r.pos) < 11; if (near !== r.near) { r.near = near; r.obj.traverse(o => { if (o.isMesh) o.castShadow = near; }); } }
      g.setY(0).normalize().multiplyScalar(6.5).add(cp); blades.update(clock, g.x, g.z); if (cape.mesh.visible) cape.update(dt, clock, this.wind); B.update(clock, camera, this.trail); stadium.update(clock); city.update(clock); grade.uniforms.uT.value = clock % 7; if (this.draw) comp.render();
    },
    pace(ms) { if (++fr < 30 || document.visibilityState !== 'visible') return; slowN = ms > 24 ? slowN + 1 : Math.max(0, slowN - .5); if (slowN < 40) return; slowN = 0;   // too slow? trade sharpness, then extra shadows, for speed
      if (ratio > .7) { ratio = Math.max(.7, ratio * .82); size(); } else if (suns[3].castShadow) suns[2].castShadow = suns[3].castShadow = false; if (ratio < 1) blades.mesh.geometry.instanceCount = 26000; } };
  return world;
}

function weaveNormal() {                                                  // fine athletic-mesh weave, repeated over the suit
  const n = 64, d = new Uint8Array(n * n * 4), h = (x, y) => { const a = x / n * Math.PI * 2 * 2, b = y / n * Math.PI * 2 * 2; return Math.max(Math.cos(a) * Math.cos(b), Math.cos(a + Math.PI) * Math.cos(b)) ** 2; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = V((h(x - 1, y) - h(x + 1, y)) * 1.4, (h(x, y - 1) - h(x, y + 1)) * 1.4, 1).normalize(), i = (y * n + x) * 4; d.set([v.x * 127 + 128, v.y * 127 + 128, v.z * 127 + 128, 255], i); }
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function fabric(s, detail) {
  const m = new T.MeshPhysicalMaterial({ name: s.name, map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, metalnessMap: s.metalnessMap, metalness: 1, roughness: 1, normalScale: new T.Vector2(.9, .9), sheen: .35, sheenRoughness: .45, sheenColor: new T.Color(.35, .5, 1) }), k = s.name === 'boots' ? 60 : 230;
  m.onBeforeCompile = q => { q.uniforms.tDet = { value: detail }; q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tDet;').replace('#include <normal_fragment_maps>', `vec3 mapN=texture2D(normalMap,vNormalMapUv).xyz*2.-1.; vec3 dn=texture2D(tDet,vNormalMapUv*${k}.).xyz*2.-1.; mapN.xy=mapN.xy*normalScale+dn.xy*.28*(1.-metalnessFactor); normal=normalize(tbn*mapN);`); }; return m;
}
