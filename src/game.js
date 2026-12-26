// The rules of the match: attack, defend, powers, first to 3.
import * as T from 'three';
import * as K from './settings.js';
import { turn } from './actors.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), clamp = T.MathUtils.clamp, GOAL = 52.5, GW = 3.66, GH = 2.44, R = .125;
const WAIT = .30;                                                          // seconds from letting go of Space to the boot hitting the ball

export class Game {
  constructor(world, fx, hud, input, snd) { Object.assign(this, { w: world, fx, hud, input, snd, cheer: 0, wave: 2, hero: world.hero, bots: world.bots, ball: world.ball.mesh, bv: V(), team: 1, state: 'title', t: 0, h: 0, r: 0, power: 1, armed: false, shield: 0, slow: 0, down: 0, log: [] }); this.title(); }
  // ---- match flow -------------------------------------------------------------------------------------------
  title() { this.state = 'title'; this.t = 0; this.outfit(false); this.hero.pos.set(-.75, 0, 27); this.hero.yaw = .35; this.hero.play('idle', { fade: 0 }); this.bots.forEach((b, i) => { b.on = i === 0; }); this.bots[0].place(.95, 27.1, -.3); this.ball.position.set(.1, R, 27.9); this.w.trail = 0; this.w.cut(); this.hud.playing(false); this.hud.menu(true, 'Superhero Soccer', 'Beat the robot team! First to ' + K.GOALS_TO_WIN + ' goals lifts the trophy.', 'Play', true); }
  start() { this.snd.play('ready', { vol: .5 }); this.h = this.r = 0; this.power = 1; this.shield = this.slow = 0; this.armed = false; this.fx.cup.visible = false; this.hero.arms = 0; this.bots.forEach(b => { b.on = true; }); this.hud.menu(false); this.hud.playing(true); this.score(); this.attack(); }
  score() { this.hud.score(this.h, this.r); const m = K.GOALS_TO_WIN - 1; this.w.stadium.setScore(this.h, this.r, this.h === m && this.r === m ? 'Next goal wins!' : 'Team ' + this.team + ' - first to ' + K.GOALS_TO_WIN); }
  set(s) { this.state = s; this.t = 0; }
  outfit(goalie) { this.hero.jet.visible = goalie; this.w.cape.mesh.visible = !goalie; this.w.homeGoal.userData.net.opacity = goalie ? .28 : 1; }
  reset() { this.fx.clear(); this.hero.reach = this.hero.roll = 0; this.hero.vel.set(0, 0, 0); this.down = 0; this.charge = -1; this.w.trail = 0; this.hud.kick(-1); }

  attack() {
    this.reset(); this.outfit(false); this.set('run'); const h = this.hero; h.pos.set(rnd(-7, 7), 0, 15); h.yaw = 0; h.play('idle', { fade: 0 }); const s = Math.random() < .5 ? 1 : -1;
    this.bots[0].place(4.5 * s + rnd(-1, 1), 31); this.bots[1].place(-5 * s + rnd(-1, 1), 40); this.bots[2].place(0, GOAL - 1.1); this.fireAt = rnd(2.2, 3.2); this.dribble(0); this.w.cut(); this.whistle(); this.hud.big('Attack!', 'Run at the goal, then hold Space and let go to kick', 2.2); this.camera(0); this.w.view.snap = true;
  }
  defend() {
    this.reset(); this.outfit(true); this.set('ready'); const h = this.hero; h.pos.set(0, 0, -GOAL + .55); h.yaw = 0; h.play('fly', { fade: 0 }); this.lead = Math.random() < .5 ? 0 : 1; const x = rnd(3, 7);
    this.bots[0].place(-x, -27, Math.PI); this.bots[1].place(x, -28, Math.PI); this.bots[2].place(rnd(-3, 3), -22, Math.PI); this.owner = this.lead; this.ball.position.set(this.bots[this.owner].pos.x, R, this.bots[this.owner].pos.z - .55); this.step2 = 0; this.passed = false; this.shot = null; this.w.cut(); this.whistle(); this.hud.big('Defend!', 'Fly with the arrows. Space is a jetpack boost', 2.2); this.camera(0); this.w.view.snap = true;
  }
  whistle() { this.snd.play('whistle', { vol: .8, wait: .15 }); }
  noise(kind) {                                                            // what everybody hears when a play ends
    const p = (n, o) => this.snd.play(n, o), x = -this.ball.position.x * .12;
    if (kind === 'goal') { p('roar'); p('goal', { wait: .22 }); p('robotsad', { vol: .55, wait: 1.1 }); this.cheer = 1; this.wave = 2.2; }
    if (kind === 'save') { p('catch', { pan: x }); p('cheer', { wait: .05 }); this.cheer = .7; this.wave = 1.2; }
    if (kind === 'conceded') { p('aww'); p('robotyay', { vol: .8, wait: .35 }); } if (kind === 'stolen') { p('tap'); p('aww', { vol: .55 }); p('robotyay', { vol: .55, wait: .3 }); }
    if (kind === 'caught') { p('catch', { pan: x }); p('oooh', { vol: .9, wait: .06 }); p('robotyay', { vol: .5, wait: .7 }); } if (kind === 'post') { p('post', { pan: x }); p('oooh', { wait: .08 }); } if (kind === 'miss') p('oooh', { vol: .9 });
  }
  done(kind) {                                                             // one attack or defence is over
    if (this.state === 'after') return; const was = this.state; this.kind = kind; this.log.push(kind); this.set('after'); this.noise(kind); this.fx.ring.visible = false; this.hud.kick(-1); this.slow = Math.min(this.slow, .6); this.wasDefend = was === 'shot';
    const T1 = { goal: ['GOAL!', '', 'gold'], save: ['SAVED!', 'Power bar filled up a bit', 'gold'], conceded: ['Robot goal', 'You will get the next one', 'cyan'], stolen: ['The robot took the ball', 'Dodge left and right to get past', 'cyan'], caught: ['The robot caught it!', 'Steer into the corner, or use lightning', 'cyan'], post: ['Off the post!', 'So close!', 'cyan'], miss: ['Missed!', 'Steer with the arrows while it flies', 'cyan'] }[kind];
    if (kind === 'goal') { this.h++; this.fill(); this.fx.party(this.ball.position); this.w.shake(1); } if (kind === 'conceded') this.r++; if (kind === 'save') { this.fill(); this.w.shake(.8); }
    this.score(); this.hud.big(...T1.slice(0, 2), 1.9, T1[2]); this.hype = kind === 'goal' || kind === 'save' ? 2 : .4;
  }
  fill() { this.power = Math.min(1, this.power + K.POWER_PER_GOAL); }
  next() { if (this.h >= K.GOALS_TO_WIN) return this.win(); if (this.r >= K.GOALS_TO_WIN) return this.lose(); this.wasDefend ? this.attack() : this.defend(); }
  win() { this.snd.play('party'); this.snd.play('fanfare', { wait: .5, vol: .9 }); this.wave = 3; this.reset(); this.outfit(false); this.set('win'); const h = this.hero; h.pos.set(0, 0, 0); h.yaw = Math.PI; h.play('idle', { fade: 0 }); this.bots.forEach((b, i) => b.place((i - 1) * 2.6, 5.4 + (i % 2) * .7, Math.PI)); this.ball.position.set(.9, R, -.5); this.fx.cup.visible = true; this.fx.party(h.pos, 1.3); this.hud.playing(false); this.w.cut(); this.hud.big('You win!', '', 2.6, 'gold'); this.shown = false; }
  lose() { this.snd.play('fulltime', { vol: .8 }); this.set('lose'); this.reset(); this.hud.menu(true, 'The robots win this time', 'They had ' + this.r + ', you had ' + this.h + '. Heroes always try again.', 'Try again'); }
  play() { if (this.state === 'win') { this.team++; } if (['title', 'win', 'lose'].includes(this.state)) this.start(); }

  usePower(i) {
    if (!['run', 'kick', 'ready', 'shot', 'fly'].includes(this.state)) return; if (this.power < 1) return this.snd.play('tap', { rate: .7 }), this.hud.big('Not full yet', 'Goals and saves fill the bar', 1.1, 'small');
    if (i === 0) { if (this.state !== 'run' && this.state !== 'kick') return this.snd.play('tap', { rate: .7 }), this.hud.big('Lightning is for kicking', 'Save it for your attack', 1.2, 'small'); this.armed = true; } if (i === 1) this.shield = 7; if (i === 2) this.slow = 5.5; this.power = 0; this.snd.play(['ready', 'shieldup', 'slow'][i], { rate: i ? 1 : 1.2 }); this.hud.big(['Lightning kick!', 'Energy shield!', 'Slow motion!'][i], '', 1, 'small');
  }
  // ---- one tick -----------------------------------------------------------------------------------------------
  update(dt) {
    this.t += dt; const slow = this.slow > 0; if (['run', 'kick', 'ready', 'shot', 'fly'].includes(this.state)) { this.shield = Math.max(0, this.shield - dt); this.slow = Math.max(0, this.slow - dt); } const wdt = dt * (slow ? K.SLOW : 1);
    this.fx.shieldOn = this.shield; this['on_' + this.state]?.(dt, wdt); this.fires(wdt); this.hero.update(dt); for (const b of this.bots) if (b.on) b.update(wdt); if (this.state === 'win') this.holdCup();
    this.camera(dt); this.fx.update(dt, wdt, this.w.camera); this.crowd(dt); this.snd.update(this, this.fx); const u = this.w.stadium.crowd.uHype, want = this.state === 'win' ? 2.2 : this.state === 'after' ? this.hype : .7; u.value += (want - u.value) * .06;
    this.hud.power(this.power, this.armed ? 0 : this.shield > 0 ? 1 : this.slow > 0 ? 2 : -1); this.hud.slow(slow);
  }
  crowd(dt) {                                                              // arms, wave and beat
    const c = this.w.stadium.crowd, st = this.state, far = clamp((this.hero.pos.z - 24) / 20, 0, 1), base = st === 'win' ? .85 : st === 'fly' ? .35 : st === 'run' ? .25 * far : 0;
    this.cheer = Math.max(base, this.cheer - dt * .24); c.uCheer.value += (this.cheer - c.uCheer.value) * Math.min(1, dt * 9); c.uBeat.value = st === 'run' || st === 'ready' || st === 'win' ? Math.abs(Math.sin(this.w.time * Math.PI * 2)) : 0;
    if (this.wave > 0) { this.wave -= dt; c.uWave.value = -9; if (this.wave <= 0) { this.waveAt = 0; } } else { this.waveAt += dt; c.uWave.value = -3.1 + this.waveAt * 1.05; if (this.waveAt > 12.2) this.wave = st === 'title' || st === 'win' ? 1.5 : 18; if (this.waveAt > 6) c.uWave.value -= 6.2832; }
  }
  knock() { if (this.down > 0) return; if (this.shield > 0) return; this.down = 1.75; this.charge = -1; this.hud.kick(-1); this.hero.play('knock', { once: true, fade: .06, again: true }); this.w.shake(1.2); this.snd.play('boom'); this.snd.play('oooh', { vol: .5, wait: .1 }); this.hud.big('Fireball!', '', .9, 'small'); if (this.state === 'kick') this.set('run'); }
  fires(wdt) {
    const h = this.hero; for (const f of this.fx.fires) { if (f.state !== 'fly') continue; const p = f.mesh.position, d = Math.hypot(p.x - h.pos.x, p.z - h.pos.z), y = p.y - h.pos.y;
      if (this.shield > 0 && f.vel.z < 0 && Math.hypot(d, y - 1) < 1.45) { f.vel.set(rnd(-4, 4), 3, 15); f.t = 0; f.back = true; this.power = Math.min(1, this.power + .1); this.w.shake(.5); this.snd.play('shieldhit'); this.snd.play('cheer', { vol: .5, wait: .1 }); continue; }
      if (!f.back && this.down <= 0 && d < .62 && y > -.1 && y < 2 && ['run', 'kick', 'ready', 'shot'].includes(this.state)) { this.fx.off(f); this.knock(); } if (f.state === 'off') f.back = false;
      if (f.back) for (const b of this.bots) if (b.on && Math.hypot(p.x - b.pos.x, p.z - b.pos.z) < .9) { b.stun(1.6); this.snd.play('clank'); this.snd.play('robotsad', { vol: .7, wait: .15 }); this.fx.off(f); f.back = false; break; } }
  }
  recover(dt) { if (this.down <= 0) return false; const b = this.down; this.down -= dt; if (b > .95 && this.down <= .95) this.hero.play('getup', { once: true, fade: .1 }); return true; }

  // ---- attack: run and dodge
  dribble(dt) { const h = this.hero, v = h.vel.length(), o = .62 + .22 * Math.abs(Math.sin(this.t * 6.5)) * Math.min(1, v / 5), tx = h.pos.x + Math.sin(h.yaw) * o - Math.cos(h.yaw) * .12, tz = h.pos.z + Math.cos(h.yaw) * o + Math.sin(h.yaw) * .12, p = this.ball.position, k = dt ? 1 - Math.exp(-dt * 16) : 1, dx = (tx - p.x) * k, dz = (tz - p.z) * k; p.set(p.x + dx, R, p.z + dz); this.roll(dx, dz); }
  roll(dx, dz) { const L = Math.hypot(dx, dz); if (L > 1e-5) this.ball.rotateOnWorldAxis(V(dz / L, 0, -dx / L), L / R); }
  on_run(dt, wdt) {
    const h = this.hero, I = this.input; this.hud.hint(this.t < 6 && this.charge < 0 ? 'Arrows: run    Space: kick' : '');
    if (this.recover(dt)) h.vel.multiplyScalar(Math.exp(-dt * 6)); else {
      if (I.kick && this.charge < 0) this.charge = 0; const sp = K.HERO_SPEED * (this.charge >= 0 ? .62 : 1), m = Math.hypot(I.x, I.y) || 1; h.vel.lerp(V(I.x / m * sp, 0, I.y / m * sp), 1 - Math.exp(-dt * 9)); const v = h.vel.length();
      h.yaw = turn(h.yaw, this.charge >= 0 ? clamp(h.vel.x * .08, -.5, .5) : v > .5 ? Math.atan2(h.vel.x, h.vel.z) : 0, 1 - Math.exp(-dt * 9)); if (v > 4.6) h.play('sprint', { speed: v / 6.6 }); else if (v > .5) h.play('jog', { speed: v / 4 }); else h.play('idle', { fade: .25 });
      if (this.charge >= 0) { this.charge = Math.min(1, this.charge + dt / .8); this.hud.kick(this.charge); if (!I.kick) { this.pow = this.charge; this.charge = -1; this.hud.kick(-1); this.set('kick'); h.play('kick', { once: true, at: h.hit.t - WAIT, fade: .1, again: true }); } }
    }
    h.pos.x = clamp(h.pos.x + h.vel.x * dt, -33, 33); h.pos.z = clamp(h.pos.z + h.vel.z * dt, 1, GOAL - 5); if (this.down <= 0) { const s0 = Math.floor(this.step || 0); this.step = (this.step || 0) + dt * h.vel.length() * .36; if (Math.floor(this.step) !== s0) this.snd.play('tap', { vol: .5, rate: rnd(.9, 1.15) }); this.dribble(dt); }
    // two robots chase, the third guards the goal
    this.bots.forEach((b, i) => { if (b.busy) return; const dx = h.pos.x - b.pos.x, dz = h.pos.z - b.pos.z, d = Math.hypot(dx, dz), face = Math.atan2(dx, dz);
      if (i === 2) return b.go(clamp(h.pos.x * .25, -2.2, 2.2), GOAL - 1.1, 2.4, wdt, Math.PI); if (this.down > 0) return b.go(b.pos.x, b.pos.z, 1, wdt, face);
      const sp = (K.ROBOT_SPEED + .35 * (this.team - 1)) * (b.pos.z < h.pos.z - .5 ? .75 : 1); if (d < 13 || this.t > 4) b.go(h.pos.x + h.vel.x * .25, h.pos.z + h.vel.z * .15, sp, wdt); else b.go(clamp(h.pos.x, b.pos.x - 6, b.pos.x + 6), b.pos.z, 2.2, wdt, face);
      if (d < .95 && this.down <= 0) { b.vel.set(0, 0, 0); this.ball.position.set(b.pos.x + Math.sin(b.yaw) * .5, R, b.pos.z + Math.cos(b.yaw) * .5); this.done('stolen'); } });
    if (this.state !== 'run') return; this.fireAt -= wdt; const s = this.bots[1]; if (this.fireAt < 0 && this.down <= 0 && !s.busy) { const d = s.pos.distanceTo(h.pos); if (d > 7 && s.pos.z > h.pos.z + 5) { this.cast(s, h.pos); this.fireAt = rnd(3.4, 4.6); } }
    this.throwing(h, K.FIREBALL_SPEED + this.team);
  }
  cast(b) { const f = this.fx.charge(b); if (f) f.aimAt = .75; }
  throwing(h, speed) { for (const f of this.fx.fires) if (f.state === 'charge') { const b = f.owner; b.yaw = turn(b.yaw, Math.atan2(h.pos.x - b.pos.x, h.pos.z - b.pos.z), .2); b.reach = Math.min(1, f.t * 3); b.target.copy(f.mesh.position); if (f.t > f.aimAt) { this.fx.launch(f, V(h.pos.x, h.pos.y + .95, h.pos.z), speed); this.snd.play('fire', { vol: .8 }); f.back = false; b.reach = 0; } } }
  // ---- attack: the kick
  on_kick(dt, wdt) { const h = this.hero; h.vel.multiplyScalar(Math.exp(-dt * 7)); h.pos.addScaledVector(h.vel, dt); h.yaw = turn(h.yaw, 0, .2); const p = this.ball.position, k = Math.min(1, this.t / WAIT); p.lerp(V(h.pos.x + h.hit.off.x, R, h.pos.z + h.hit.off.z + .16), .35 * k + .1); this.throwing(h, K.FIREBALL_SPEED); this.bots.forEach(b => b.go(b.pos.x, b.pos.z, 1, wdt));
    if (this.t >= WAIT) { const s = K.BALL_SPEED + 7 * this.pow; this.bolt = this.armed; this.armed = false; const vz = this.bolt ? s * 1.55 : s; this.base = -p.x / Math.max(.8, (GOAL - p.z) / vz); this.bv.set(this.base + this.input.x * 2.5, 3.2 + 1.6 * this.pow, vz); this.react = Math.max(.12, .55 - .12 * this.team); this.w.shake(this.bolt ? 1.6 : .5); this.snd.play('kick', { vol: .7 + .4 * this.pow, rate: 1.1 - .2 * this.pow }); if (this.bolt) this.snd.play('zap'); if (this.bolt) this.hud.big('⚡', '', .6, 'gold'); this.set('fly'); this.w.ball.clear(); } }
  // ---- attack: steer the ball!
  on_fly(dt, wdt) {
    this.hud.hint('Arrows: steer the ball'); const I = this.input, p = this.ball.position, v = this.bv, S = K.BALL_STEER * (this.bolt ? 1.5 : 1); v.x = clamp(v.x + I.x * S * dt, this.base - 8, this.base + 8); v.y = clamp(v.y + I.y * S * .62 * dt - 5.2 * dt, -8, 6.5); if (!I.x) v.x = this.base + (v.x - this.base) * Math.exp(-dt * 3); if (p.y > 2.6 && v.y > 0) v.y *= Math.exp(-dt * 6);
    const left = (GOAL - p.z) / v.z; if (left < 1.1 && left > 0) { const gx = p.x + v.x * left, gy = p.y + v.y * left - 2.6 * left * left, ox = Math.abs(gx) - (GW - .45), oy = gy - (GH - .5); if (ox > 0) v.x -= Math.sign(gx) * Math.min(ox, 2.5) * K.AIM_HELP * dt; if (oy > 0) v.y -= Math.min(oy, 2) * K.AIM_HELP * dt; } const z0 = p.z, x0 = p.x, y0 = p.y; p.addScaledVector(v, dt); if (p.y < R) { p.y = R; v.y = Math.abs(v.y) * .55; } this.ball.rotateOnWorldAxis(V(1, 0, 0), v.z * dt * .8); this.ball.rotateOnWorldAxis(V(0, 1, 0), v.x * dt * .6); this.w.trail = this.bolt ? 2 : .8;
    this.bots.forEach((b, i) => { if (b.busy) return; const keeper = i === 2, dz = b.pos.z - p.z; if (dz < -1) { b.reach *= .9; return b.go(b.pos.x, b.pos.z, 1, wdt); } const eta = Math.max(0, dz / v.z), px = p.x + v.x * eta * .8, py = p.y + v.y * eta - 2.6 * eta * eta; b.target.copy(p);
      if (this.t < this.react) return b.go(b.pos.x, b.pos.z, 1, wdt, Math.PI); if (keeper) b.go(clamp(px, -3.3, 3.3), GOAL - 1.1, K.KEEPER_SPEED + .3 * (this.team - 1), wdt, Math.PI); else if (dz < 14) b.go(px, b.pos.z, K.ROBOT_SPEED * .7, wdt, Math.PI);
      b.reach = dz < 7 ? Math.min(.95, b.reach + dt * 5) : 0; if (eta < .3 && py > 1.75 && Math.abs(px - b.pos.x) < 2.2) b.leap(keeper ? 3.4 : 2.9);
      const y = clamp(p.y, b.jump + .2, b.jump + 1.95), d = Math.hypot(p.x - b.pos.x, p.y - y, p.z - b.pos.z); if (d < (keeper ? .62 : .5) + .03 * Math.min(4, this.team)) { if (this.bolt) { b.stun(1.6); this.snd.play('clank'); b.reach = 0; this.w.shake(1); } else { v.set(0, 0, 0); this.holder = b; this.done('caught'); } } });
    if (this.state !== 'fly') return; if (z0 < GOAL && p.z >= GOAL) { const k = (GOAL - z0) / (p.z - z0), x = Math.abs(x0 + (p.x - x0) * k), y = y0 + (p.y - y0) * k; if (x < GW - .10 && y < GH - .10) return this.done('goal'); if ((Math.abs(x - GW) < .19 && y < GH + .15) || (Math.abs(y - GH) < .17 && x < GW + .15)) { v.set(-v.x * .4 + rnd(-2, 2), 2, -v.z * .45); p.z = GOAL - .15; return this.done('post'); } return this.done('miss'); } if (this.t > 6 || Math.abs(p.x) > 36) this.done('miss');
  }
  // ---- defend: fly the jetpack
  goalie(dt) {
    const h = this.hero, I = this.input, F = this.fx; if (this.recover(dt)) { h.vel.x *= Math.exp(-dt * 4); h.vel.y -= 10 * dt; F.thrust = 0; h.reach = 0; } else {
      if (this.cur !== 'fly') h.play('fly', { fade: .25 }); const P = K.JETPACK_POWER; h.vel.x += I.x * P * 1.25 * dt; h.vel.y += (I.y > 0 ? P * .8 : I.y < 0 ? -P * .9 : -3.2) * dt; h.vel.x *= Math.exp(-dt * (I.x ? 1.6 : 5)); h.vel.y *= Math.exp(-dt * 1.7);
      this.cool = Math.max(0, (this.cool || 0) - dt); if (I.kick && !this.held && !this.cool) { const x = I.x, y = I.y || (I.x ? .25 : 1), m = Math.hypot(x, y); h.vel.x += x / m * 5.2; h.vel.y += y / m * 4.2; this.cool = .7; this.snd.play('boost'); F.burst = 1; } this.held = I.kick; F.burst = Math.max(0, (F.burst || 0) - dt * 2.5); F.thrust = clamp((I.y > 0 ? .8 : .1) + Math.abs(I.x) * .3 + F.burst, 0, 1.8);
    }
    h.vel.x = clamp(h.vel.x, -8, 8); h.vel.y = clamp(h.vel.y, -7, 6); h.pos.x += h.vel.x * dt; h.pos.y += h.vel.y * dt; if (Math.abs(h.pos.x) > 3.7) { h.pos.x = clamp(h.pos.x, -3.7, 3.7); h.vel.x = 0; } if (h.pos.y < 0) { h.pos.y = 0; h.vel.y = Math.max(0, h.vel.y); } if (h.pos.y > 1.55) { h.pos.y = 1.55; h.vel.y = Math.min(0, h.vel.y); } h.yaw = turn(h.yaw, 0, .2); h.roll += (clamp(-h.vel.x * .13, -.95, .95) * (this.down > 0 ? 0 : 1) - h.roll) * (1 - Math.exp(-dt * 9));
  }
  on_ready(dt, wdt) {                                                      // robots pass, throw a fireball, then shoot
    this.goalie(dt); this.hud.hint(this.t < 5 ? 'Arrows: fly    Space: boost' : ''); this.tt = (this.t <= dt * 1.5 ? 0 : this.tt || 0) + wdt; const A = this.bots[this.lead], B = this.bots[1 - this.lead], C = this.bots[2], p = this.ball.position, t = this.tt; const slow = Math.max(0, 1 - .08 * (this.team - 1)), tPass = 1.4 * slow, tGot = 2.4 * slow, tFire = .35;
    if (!C.busy) C.go(clamp(this.hero.pos.x * 2, -5, 5), -22, 2, wdt, Math.PI); if (t > tFire && !this.step2) { this.step2 = 1; if (!C.busy) this.cast(C); } this.throwing(this.hero, 11 + this.team);
    const S = t < tGot ? A : B; if (!A.busy) A.go(A.pos.x, t < tPass ? -29.5 : -30, t < tPass ? 1.6 : 1, wdt, Math.PI); if (t < tPass) { p.set(A.pos.x, R, A.pos.z - .55); this.roll(0, A.vel.z * wdt); this.passFrom = p.clone(); } else if (t < tGot) { const k = (t - tPass) / (tGot - tPass), q = V(B.pos.x, R, B.pos.z - .5), o = p.clone(); if (!this.passed) { this.passed = true; this.snd.play('kick', { vol: .4, rate: 1.1 }); } A.leg = -Math.sin(Math.min(1, k * 2.2) * Math.PI) * .9; p.lerpVectors(this.passFrom, q, k); this.roll(p.x - o.x, p.z - o.z); if (!B.busy) B.go(B.pos.x, B.pos.z, 1, wdt, Math.PI); }
    else { A.leg = 0; if (B.busy) { this.tt -= wdt; return; } const run = t - tGot; if (run < 1.15) { B.go(B.pos.x * .9, -35, 4.4, wdt, Math.PI); const oz = p.z, ox = p.x; p.set(B.pos.x, R, B.pos.z - .72); this.roll(p.x - ox, p.z - oz); } else if (this.down > 0 && this.down > .2) { this.tt -= wdt; B.go(B.pos.x, B.pos.z, 1, wdt, Math.PI); } else { const w = run - 1.15; B.go(B.pos.x, B.pos.z, 1, wdt, Math.PI); B.leg = w < .3 ? .9 * Math.sin(w / .3 * Math.PI / 2) : .9 - (w - .3) / .12 * 2.1; if (w > .42) this.shoot(B); } }
  }
  shoot(b) { this.snd.play('kick', { vol: .8, rate: .9 }); const s = Math.random() < .5 ? 1 : -1, wide = Math.min(1, .75 + .1 * this.team); this.shot = { a: this.ball.position.clone(), b: V(s * rnd(.6, 3.15) * wide + this.hero.pos.x * .1, rnd(.35, 2.1), -GOAL), c: rnd(-3, 3), u: rnd(.8, 2.2), k: 0, T: Math.max(1.05, K.SHOT_TIME - .13 * (this.team - 1)), who: b }; this.shot.b.x = clamp(this.shot.b.x, -3.3, 3.3); this.set('shot'); this.w.ball.clear(); this.fx.ring.visible = true; this.fx.ring.position.copy(this.shot.b); this.fx.ring.position.z += .1; }
  on_shot(dt, wdt) {
    const s = this.shot, p = this.ball.position, h = this.hero; s.who.leg *= Math.exp(-wdt * 7); if (s.who.leg > -.02) s.who.leg = 0; this.bots.forEach(b => b.go(b.pos.x, b.pos.z, 1, wdt, Math.PI)); this.hud.hint('Fly to the ring!'); s.k += wdt / s.T; const k = s.k, o = p.clone(); p.lerpVectors(s.a, s.b, k); p.x += Math.sin(k * Math.PI) * s.c; p.y += Math.sin(k * Math.PI) * s.u; p.y = Math.max(R, p.y); this.ball.rotateOnWorldAxis(V(1, 0, 0), -wdt * 18); this.w.trail = .55; this.fx.ring.children[0].scale.setScalar(.5 + 1.2 * Math.max(0, 1 - k));
    this.goalie(dt); const near = clamp((k - .55) / .2, 0, 1) * (this.down > 0 ? 0 : 1); h.reach = near; h.target.copy(p); this.bv.subVectors(p, o).divideScalar(Math.max(1e-4, dt));
    if (this.down <= 0) { const ax = Math.sin(-h.roll), ay = Math.cos(h.roll), q = clamp((p.x - h.pos.x) * ax + (p.y - h.pos.y) * ay, .1, 2.0), d = Math.hypot(p.x - h.pos.x - ax * q, p.y - h.pos.y - ay * q); if (Math.abs(p.z - h.pos.z) < .5 && d < .8) { this.bv.set((p.x - h.pos.x) * 3 + rnd(-1, 1), 3.5, 9); p.z = h.pos.z + .3; return this.done('save'); } }
    if (k >= 1) { this.bv.multiplyScalar(.5); this.done('conceded'); }
  }
  // ---- a moment to enjoy it
  on_after(dt, wdt) {
    this.hud.hint(''); this.w.trail *= Math.exp(-dt * 5); const p = this.ball.position, v = this.bv, h = this.hero; if (this.recover(dt) && !this.wasDefend) h.vel.multiplyScalar(.9);
    if (this.kind === 'caught') { const b = this.holder; b.go(b.pos.x, b.pos.z, 1, dt, Math.PI); b.bones.handL.getWorldPosition(p); p.lerp(b.bones.handR.getWorldPosition(V()), .5); b.target.set(b.pos.x + Math.sin(b.yaw) * 3, 1.15, b.pos.z + Math.cos(b.yaw) * 3); b.reach = 1; }
    else if (this.kind !== 'stolen') { const inNet = this.kind === 'goal' || this.kind === 'conceded', s = Math.sign(p.z); v.y -= 9.8 * dt; if (inNet) { v.x *= Math.exp(-dt * 5); v.z *= Math.exp(-dt * 7); } else v.multiplyScalar(Math.exp(-dt * .5)); p.addScaledVector(v, dt); if (inNet) { p.z = s * Math.min(Math.abs(p.z), GOAL + 1.75 - p.y * .4); p.x = clamp(p.x, -3.5, 3.5); } if (p.y < R) { p.y = R; v.y = Math.abs(v.y) * .5; if (v.y < .4) v.y = 0; v.x *= .97; v.z *= .97; } }
    this.bots.forEach(b => { if (b !== this.holder || this.kind !== 'caught') { b.reach *= Math.exp(-dt * 6); b.leg *= Math.exp(-dt * 6); if (!b.busy) b.go(b.pos.x, b.pos.z, 1, dt); } });
    if (this.wasDefend) { h.reach *= Math.exp(-dt * 4); h.vel.x *= Math.exp(-dt * 3); h.vel.y -= 5 * dt; h.pos.x = clamp(h.pos.x + h.vel.x * dt, -3.7, 3.7); h.pos.y = Math.max(0, h.pos.y + h.vel.y * dt); if (!h.pos.y) h.vel.y = 0; h.roll *= Math.exp(-dt * 5); this.fx.thrust = .1; if (this.t > .7 && this.down <= 0) h.play(this.kind === 'save' ? 'dance' : 'idle', { fade: .3 }); } else if (this.down <= 0) { h.vel.multiplyScalar(Math.exp(-dt * 6)); h.pos.addScaledVector(h.vel, dt); if (this.t > .5) h.play(this.kind === 'goal' ? 'dance' : 'idle', { fade: .3 }); }
    if (this.t > (this.kind === 'goal' ? 3.6 : 2.4)) this.next();
  }
  on_win(dt) { const h = this.hero; h.arms = T.MathUtils.smoothstep(this.t, .5, 1.5); if (this.t % 2.4 < dt) this.fx.party(h.pos, 1.2); this.bots.forEach((b, i) => { if (this.t > 1 + i * .4 && (this.t * 1.1 + i * .37) % 2 < dt * 1.1) b.leap(2.4); }); if (this.t > 3.4 && !this.shown) { this.shown = true; this.hud.menu(true, 'You lifted the trophy!', 'You beat robot team ' + this.team + ', ' + this.h + ' to ' + this.r + '. Team ' + (this.team + 1) + ' is faster.', 'Next team'); } }
  holdCup() { const c = this.fx.cup, a = this.hero.bones.hand_l.getWorldPosition(V()), b = this.hero.bones.hand_r.getWorldPosition(V()); c.position.lerpVectors(a, b, .5); c.position.y += .06 - .17 * (1 - this.hero.arms); c.position.z -= .05 + .13 * (1 - this.hero.arms); c.rotation.y = this.hero.yaw + Math.sin(this.t * .9) * .5; }
  // ---- camera
  camera(dt) {
    const c = this.w.view, h = this.hero.pos, p = this.ball.position; this.w.focus = null; this.w.wind = 1.1 + this.hero.vel.length() * .12; c.ease = 7;
    if (this.state === 'title') { const a = .1 + Math.sin(this.t * .22) * .4; c.pos.set(.1 + Math.sin(a) * 4.4, 1.0, 27.4 + Math.cos(a) * 4.4); c.look.set(.1, .55, 27.4); c.fov = 42; }
    else if (this.state === 'run' || this.state === 'kick') { c.pos.set(h.x * .96, 2.55, h.z - 5.6); c.look.set(h.x * .9, 1.25, h.z + 7); c.fov = 52; }
    else if (this.state === 'fly') { c.ease = 9; c.pos.set(p.x * .93, Math.max(.7, p.y + .75), p.z - 3.6); c.look.set(p.x * .9, p.y * .7 + .4, p.z + 6); c.fov = this.bolt ? 70 : 58; this.w.focus = p; }
    else if (this.state === 'ready' || this.state === 'shot') { c.pos.set(h.x * .45, 2.15 + h.y * .15, -GOAL - 3.9); c.look.set(h.x * .3, 1.35, -GOAL + 9); c.fov = 56; }
    else if (this.state === 'after') { if (this.wasDefend) { c.pos.set(h.x * .5 + 1.6, 1.5, -GOAL + 5.2); c.look.set(h.x, 1.15 + h.y * .6, -GOAL); c.fov = 46; if (this.t < .55) { c.pos.set(h.x * .45, 2.15, -GOAL - 3.9); c.look.set(p.x * .4, 1.35, -GOAL + 9); c.fov = 56; } else if (this.t - dt < .55) c.snap = true; } else if (this.kind === 'goal' && this.t > 1.5) { if (this.t - dt <= 1.5) { c.snap = true; } c.pos.set(h.x + 1.5, 1.15, h.z + 3.6); c.look.set(h.x, 1.15, h.z); c.fov = 42; } else { this.w.focus = this.kind === 'stolen' ? null : p; c.ease = 3; c.pos.set(p.x * .9 + .8, 1.5, p.z - (this.kind === 'stolen' ? 4.2 : 4.6)); c.look.set(p.x, .95, p.z + .6); c.fov = 52; } }
    else if (this.state === 'win') { const a = Math.PI + Math.sin(this.t * .35) * .8; c.ease = 3; c.pos.set(Math.sin(a) * 3.6, .85 + this.t * .03, Math.cos(a) * 3.6); c.look.set(0, 1.45, 0); c.fov = 46; }
  }
}
