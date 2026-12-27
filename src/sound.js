// All the sound: a living crowd bed, loops that follow the game, and one-shot effects.
import { CROWD_VOLUME, EFFECTS_VOLUME } from './settings.js';
const ONE = 'roar cheer party oooh aww whistle fulltime kick tap catch post clank robotyay robotsad zap ready shieldup shieldhit slow slowend fire boom boost goal fanfare'.split(' '), LOOPS = { murmur: 13.5, stomp: 4, hum: 3.8, burn: 2.8, jet: 2.9 }, CROWD = new Set(['roar', 'cheer', 'party', 'oooh', 'aww', 'murmur', 'stomp']);
const near = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));

export function buildSound() {
  const files = {}, buf = {}, L = {}; let ctx = null, out, low, crowd, fx, muted = false, held = false, slow = false, hype = .3;
  try { muted = localStorage.getItem('mute') === '1'; } catch {}
  for (const n of [...ONE, ...Object.keys(LOOPS)]) files[n] = fetch(`./assets/snd/${n}.mp3`).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).catch(e => (console.warn('no sound: ' + n, e.message), null));
  const ease = (p, v, s = .15) => p.setTargetAtTime(v, ctx.currentTime, s), gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const snd = {
    get muted() { return muted; }, get on() { return !!ctx && ctx.state === 'running'; }, get ctx() { return ctx; }, get out() { return out; }, loops: L, played: [],
    unlock() {                                                             // browsers only allow sound after a click or a key
      if (ctx) { if (ctx.state === 'suspended' && !document.hidden && !held) ctx.resume().catch(() => {}); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; try { ctx = new AC(); } catch { return; }
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 5; comp.release.value = .2; out = gain(muted ? 0 : .8, ctx.destination); comp.connect(out);
      low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 18000; low.connect(comp); crowd = gain(CROWD_VOLUME, low); fx = gain(EFFECTS_VOLUME, comp);
      for (const n in files) files[n].then(a => a && ctx.decodeAudioData(a)).then(b => { if (!b) return; buf[n] = b; if (!(n in LOOPS)) return; const s = ctx.createBufferSource(), g = gain(0, CROWD.has(n) ? crowd : fx); s.buffer = b; s.loop = true; s.loopStart = .25; s.loopEnd = .25 + LOOPS[n]; s.connect(g); s.start(0, .25); L[n] = { s, g }; }).catch(e => console.warn('no sound: ' + n, e.message));
    },
    play(n, { vol = 1, rate = 1, pan = 0, wait = 0 } = {}) {
      snd.played.push(n); if (snd.played.length > 400) snd.played.shift(); if (!snd.on || !buf[n]) return; const s = ctx.createBufferSource(), g = gain(vol, CROWD.has(n) ? crowd : fx); s.buffer = buf[n]; s.playbackRate.value = rate * (slow && n !== 'slow' ? .75 : 1);
      if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); s.connect(p); p.connect(g); } else s.connect(g); s.start(ctx.currentTime + wait); s.onended = () => g.disconnect();
    },
    pause(v) { held = v; if (ctx) (v ? ctx.suspend() : ctx.resume()).catch(() => {}); },
    mute(v = !muted) { muted = v; try { localStorage.setItem('mute', v ? '1' : '0'); } catch {} if (ctx) ease(out.gain, v ? 0 : .8, .03); return v; },
    update(game, fxs) {                                                    // the crowd listens to the match
      const st = game.state, h = game.hero.pos, z = game.ball.position.z; if (!snd.on) return;
      const want = st === 'run' ? .25 + .6 * near(h.z, 16, 42) : st === 'kick' || st === 'fly' ? 1 : st === 'shot' ? .95 : st === 'ready' ? .4 : st === 'win' ? 1 : st === 'after' ? .55 : .25; hype += (want - hype) * .04;
      if (slow !== game.slow > 0) { slow = game.slow > 0; ease(low.frequency, slow ? 650 : 18000, .12); if (!slow) snd.play('slowend', { vol: .7 }); for (const n of ['murmur', 'stomp']) if (L[n]) ease(L[n].s.playbackRate, slow ? .6 : 1, .12); }
      const f = fxs.fires.reduce((m, q) => q.state === 'off' ? m : Math.max(m, (q.state === 'charge' ? .5 : 1) / (1 + q.mesh.position.distanceTo(h) * .16)), 0);
      const set = (n, v, s) => { if (L[n]) ease(L[n].g.gain, v, s); }; set('murmur', .35 + hype * .9, .3); set('stomp', st === 'run' ? .30 + .35 * hype : st === 'ready' ? .28 : st === 'win' ? .3 : 0, .35);
      set('hum', game.shield > 0 ? .8 : 0); set('burn', f * 1.2, .06); set('jet', game.hero.jet.visible ? .10 + Math.min(1, fxs.thrust) * .5 : 0, .06); if (L.jet) ease(L.jet.s.playbackRate, .85 + Math.min(1.3, fxs.thrust) * .35, .08);
    } };
  for (const e of ['pointerdown', 'pointerup', 'keydown', 'click']) addEventListener(e, () => snd.unlock(), true);
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden || held ? ctx.suspend() : ctx.resume().catch(() => {}); });
  return snd;
}
