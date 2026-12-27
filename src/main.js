// Starts everything up and connects the keyboard.
import { createWorld } from './world.js';
import { buildFx } from './fx.js';
import { buildHud } from './hud.js';
import { Game } from './game.js';
import { buildSound } from './sound.js';
const Q = new URLSearchParams(location.search), $ = i => document.getElementById(i);
const KEYS = { ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R', ArrowUp: 'U', KeyW: 'U', ArrowDown: 'D', KeyS: 'D', Space: 'K' }, held = new Set();
const input = { get x() { return (held.has('L') ? 1 : 0) - (held.has('R') ? 1 : 0); }, get y() { return (held.has('U') ? 1 : 0) - (held.has('D') ? 1 : 0); }, get kick() { return held.has('K'); } };   // the camera looks along +Z, so left is +X

async function start() {
  const snd = buildSound(), world = await createWorld(), fx = buildFx(world.scene, world); let game; let paused = false; const hud = buildHud(i => { if (!paused) game.usePower(i); }, () => { held.clear(); $('play').blur(); paused ? pause(false) : game.play(); });
  const pause = v => {                                                     // freeze the match, the robots and the sound
    if (v === paused || (v && !(document.body.classList.contains('playing') && $('menu').hidden))) return;
    paused = v; held.clear(); snd.pause(v); document.body.classList.toggle('paused', v); if (v) { game.charge = -1; hud.kick(-1); }
    hud.menu(v, 'Paused', 'Take a break. The robots will wait for you.', 'Keep playing', true); $('pause').blur();
  };
  $('pause').onclick = () => pause(true); game = new Game(world, fx, hud, input, snd);
  const mb = $('mute'), show = () => { mb.setAttribute('aria-pressed', snd.muted); mb.setAttribute('aria-label', snd.muted ? 'Sound is off. Turn it on (M)' : 'Sound is on. Turn it off (M)'); mb.title = snd.muted ? 'Sound on (M)' : 'Sound off (M)'; }; mb.onclick = () => { snd.mute(); show(); mb.blur(); }; show();
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = KEYS[e.code]; if (k && document.body.classList.contains('playing') && $('menu').hidden) { e.preventDefault(); held.add(k); } const n = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code]; if (n !== undefined && !e.repeat && !paused) game.usePower(n); if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) pause(!paused); if (e.code === 'KeyM' && !e.repeat) { snd.mute(); show(); } });
  addEventListener('keyup', e => held.delete(KEYS[e.code])); addEventListener('blur', () => { held.clear(); pause(true); }); document.addEventListener('visibilitychange', () => { held.clear(); if (document.hidden) pause(true); });
  const tick = dt => { game.update(dt); world.frame(dt); }; if (Q.has('test')) { window.T = { snd, game, world, fx, held, tick }; tick(.016); $('load').remove(); window.done = 1; return; }
  let prev = performance.now(); tick(.016); $('load').classList.add('done'); window.done = 1;
  world.renderer.setAnimationLoop(now => { const ms = now - prev; prev = now; if (paused) return world.frame(.001); tick(Math.min(.05, Math.max(.001, ms / 1000))); world.pace(ms); });
}
start().catch(e => { console.error(e); $('msg').textContent = 'Something went wrong while loading: ' + e.message; });
