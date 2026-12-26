// Starts everything up and connects the keyboard.
import { createWorld } from './world.js';
import { buildFx } from './fx.js';
import { buildHud } from './hud.js';
import { Game } from './game.js';
const Q = new URLSearchParams(location.search), $ = i => document.getElementById(i);
const KEYS = { ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R', ArrowUp: 'U', KeyW: 'U', ArrowDown: 'D', KeyS: 'D', Space: 'K' }, held = new Set();
const input = { get x() { return (held.has('L') ? 1 : 0) - (held.has('R') ? 1 : 0); }, get y() { return (held.has('U') ? 1 : 0) - (held.has('D') ? 1 : 0); }, get kick() { return held.has('K'); } };   // the camera looks along +Z, so left is +X

async function start() {
  const world = await createWorld(), fx = buildFx(world.scene, world); let game; const hud = buildHud(i => game.usePower(i), () => { held.clear(); $('play').blur(); game.play(); }); game = new Game(world, fx, hud, input);
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = KEYS[e.code]; if (k && document.body.classList.contains('playing') && $('menu').hidden) { e.preventDefault(); held.add(k); } const n = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code]; if (n !== undefined && !e.repeat) game.usePower(n); });
  addEventListener('keyup', e => held.delete(KEYS[e.code])); addEventListener('blur', () => held.clear()); document.addEventListener('visibilitychange', () => held.clear());
  const tick = dt => { game.update(dt); world.frame(dt); }; if (Q.has('test')) { window.T = { game, world, fx, held, tick }; tick(.016); $('load').remove(); window.done = 1; return; }
  let prev = performance.now(); tick(.016); $('load').classList.add('done'); window.done = 1;
  world.renderer.setAnimationLoop(now => { const ms = now - prev; prev = now; tick(Math.min(.05, Math.max(.001, ms / 1000))); world.pace(ms); });
}
start().catch(e => { console.error(e); $('msg').textContent = 'Something went wrong while loading: ' + e.message; });
