// The hero and the robots: which move to play, and small pose touches on top of the animation.
import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), a = V(), b = V(), c = V(), d = V(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion(), ID = new T.Quaternion(), UP = V(0, 1, 0), FW = V(0, 0, 1);
export const turn = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

function spin(bone, q) { bone.parent.getWorldQuaternion(q2); bone.getWorldQuaternion(q3); q3.premultiply(q); bone.quaternion.copy(q2.invert().multiply(q3)); bone.updateMatrixWorld(true); }
export function aim(bone, child, target, w) {                             // point a limb at something
  if (w <= .001) return; bone.getWorldPosition(a); child.getWorldPosition(b); c.subVectors(b, a).normalize(); d.subVectors(target, a).normalize(); q1.setFromUnitVectors(c, d); spin(bone, ID.clone().slerp(q1, w));
}
class Actor {
  constructor(obj) { this.obj = obj; this.pos = V(); this.vel = V(); this.yaw = 0; this.roll = 0; this.bones = {}; obj.traverse(o => { if (o.isBone) this.bones[o.name] = o; }); this.mixer = new T.AnimationMixer(obj); this.acts = {}; this.cur = null; }
  add(name, clip) { this.acts[name] = this.mixer.clipAction(clip); }
  play(name, { fade = .18, once = false, at = 0, speed = 1, again = false } = {}) {
    const n = this.acts[name]; if (this.cur === n && !again) { n.timeScale = speed; return n; }
    const o = this.cur; n.reset(); n.time = at; n.timeScale = speed; n.setLoop(once ? T.LoopOnce : T.LoopRepeat); n.clampWhenFinished = once; n.setEffectiveWeight(1); n.play(); if (o && o !== n) { if (fade) o.crossFadeTo(n, fade); else o.stop(); } this.cur = n; return n;
  }
}

export class Hero extends Actor {
  constructor(scene, gltf, jet) {
    super(gltf.scene); scene.add(this.obj); for (const k of gltf.animations) this.add(k.name, k); this.P = this.bones.pelvis; this.reach = 0; this.target = V(); this.arms = 0;
    // find the exact moment the boot meets the ball in the motion capture
    const kick = this.play('kick', { fade: 0 }), D = kick.getClip().duration, foot = V(), last = V(), pel = V(); let best = 0; this.hit = { t: 1, off: V(0, 0, .6), yaw: 0 };
    for (let t = 0; t < D - .1; t += 1 / 60) { this.mixer.setTime(t); this.obj.updateMatrixWorld(true); this.bones.ball_r.getWorldPosition(foot); if (t > .1) { const v = b.subVectors(foot, last).length() * 60; if (v > best && v < 40) { best = v; this.P.getWorldPosition(pel); this.hit = { t, yaw: Math.atan2(b.x, b.z), off: V(foot.x - pel.x, 0, foot.z - pel.z) }; } } last.copy(foot); }
    this.hit.off.applyAxisAngle(UP, -this.hit.yaw); this.mixer.stopAllAction(); this.mixer.setTime(0); this.cur = null; this.play('idle', { fade: 0 });
    // the jetpack sits on the upper back
    this.jet = new T.Group(); this.jet.add(jet); this.jet.position.set(0, -.02, -.21); this.jet.scale.setScalar(.92); this.bones.spine_03.add(this.jet); this.jet.visible = false; this.nozzles = [1, -1].map(s => { const o = new T.Object3D(); o.position.set(s * .185, -.24, -.03); this.jet.add(o); return o; });
  }
  update(dt) { this.mixer.update(dt); this.apply(dt); }
  apply() {
    const kicking = this.cur === this.acts.kick, h = this.P.position; q1.setFromAxisAngle(UP, this.yaw - (kicking ? this.hit.yaw : 0)); q2.setFromAxisAngle(FW, this.roll); this.obj.quaternion.copy(q2).multiply(q1);
    a.copy(h).applyQuaternion(this.obj.quaternion); this.obj.position.set(this.pos.x - a.x, this.pos.y + h.y - a.y, this.pos.z - a.z); this.obj.updateMatrixWorld(true);
    if (this.arms > .001) for (const s of [1, -1]) { const S = s > 0 ? '_l' : '_r', t = d.set(this.pos.x + s * .28, this.pos.y + 4, this.pos.z + .15).clone(); aim(this.bones['upperarm' + S], this.bones['lowerarm' + S], t, this.arms); aim(this.bones['lowerarm' + S], this.bones['hand' + S], t.setX(this.pos.x + s * .02), this.arms); }
    if (this.reach > .001) { const f = this.bones; for (const S of ['_l', '_r']) { aim(f['upperarm' + S], f['lowerarm' + S], this.target, this.reach); aim(f['lowerarm' + S], f['hand' + S], this.target, this.reach); } aim(f.neck_01, f.head, d.copy(this.target).lerp(b.set(this.pos.x, this.pos.y + 4, this.pos.z), .7).clone(), this.reach * .4); }
  }
}

const ARM = /shoulder|arm|hand|palm|f_|thumb|cannon|fa-|elbow|SPiston|spineflap/i;
export class Robot extends Actor {
  constructor(scene, gltf) {
    super(clone(gltf.scene)); scene.add(this.obj); this.on = true; this.near = true; this.reach = 0; this.target = V(); this.leg = 0; this.jump = 0; this.jv = 0; this.phase = Math.random() * 3;
    const idle = gltf.animations.find(k => k.name === 'idle');
    for (let k of gltf.animations) { if (k.name === 'left' || k.name === 'right') { k = k.clone(); k.tracks = k.tracks.filter(t => !ARM.test(t.name)).concat(idle.tracks.filter(t => ARM.test(t.name)).map(t => { const n = t.clone(), z = n.getValueSize(); n.times = n.times.slice(0, 1); n.values = n.values.slice(0, z); return n; })); } this.add(k.name, k); }
    this.play('idle', { fade: 0, at: this.phase });
  }
  place(x, z, yaw = Math.PI) { this.pos.set(x, 0, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.jump = this.jv = this.leg = this.reach = this.roll = 0; this.busy = 0; this.play('idle', { fade: 0, at: this.phase }); }
  go(x, z, speed, dt, face = null) {                                      // run or side-step towards a point
    a.set(x - this.pos.x, 0, z - this.pos.z); const L = a.length(), s = Math.min(speed, L * 6); a.multiplyScalar(L > .01 ? s / L : 0); this.vel.lerp(a, 1 - Math.exp(-dt * 7)); this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    const v = this.vel.length(); this.yaw = turn(this.yaw, face ?? (v > .6 ? Math.atan2(this.vel.x, this.vel.z) : this.yaw), 1 - Math.exp(-dt * 8));
  }
  leap(v) { if (this.jump <= 0 && this.jv === 0) this.jv = v; }
  update(dt) {
    if (this.jv || this.jump > 0) { this.jump += this.jv * dt; this.jv -= 9.8 * dt; if (this.jump <= 0) { this.jump = this.jv = 0; } }
    this.busy = Math.max(0, (this.busy || 0) - dt);
    if (!this.busy) { const v = this.vel.length(), side = this.vel.x * Math.cos(this.yaw) - this.vel.z * Math.sin(this.yaw), fwd = this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw); if (this.jump > .05) this.play('air'); else if (v < .45) this.play('idle', { fade: .25 }); else if (Math.abs(side) > Math.abs(fwd)) this.play(side > 0 ? 'left' : 'right', { speed: Math.min(1.6, v / 2.2) }); else this.play('run', { speed: Math.min(1.7, v / 4) }); }
    this.mixer.update(dt); q1.setFromAxisAngle(UP, this.yaw); q2.setFromAxisAngle(FW, this.roll); this.obj.quaternion.copy(q2).multiply(q1); this.obj.position.set(this.pos.x, this.jump, this.pos.z); this.obj.updateMatrixWorld(true);
    if (this.leg) { c.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); q1.setFromAxisAngle(c, this.leg); spin(this.bones.thighR, q1.clone()); }
    if (this.reach > .01) for (const S of ['L', 'R']) aim(this.bones['upper_arm' + S], this.bones['hand' + S], this.target, this.reach);
  }
  stun(t = 1) { this.busy = t; this.vel.set(0, 0, 0); this.play('hit', { once: true, again: true, speed: .6, fade: .08 }); }
}
