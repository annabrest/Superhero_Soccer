// Everything flat on the screen: score, power bar, messages and big buttons.
const $ = i => document.getElementById(i);
export const POWERS = [['Lightning kick', 'M13 2 4 14h6l-2 8 10-13h-6l3-7z'], ['Energy shield', 'M12 2 4 5v6c0 5 3.4 9 8 11 4.6-2 8-6 8-11V5z'], ['Slow motion', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm1 4v5.4l3.6 2.2-1 1.6L11 13.4V7z']];
export function buildHud(onPower, onPlay) {
  const box = $('powers'); POWERS.forEach(([n, d], i) => { const b = document.createElement('button'); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><b>${i + 1}</b><span>${n}</span>`; b.onpointerdown = e => { e.preventDefault(); onPower(i); }; b.onclick = e => { if (!e.detail) onPower(i); }; box.append(b); });
  $('play').onclick = onPlay; let timer = 0; const cache = {}; const set = (k, v, f) => { if (cache[k] !== v) { cache[k] = v; f(v); } };
  return {
    score(h, r) { set('s', h + '-' + r, () => { $('sh').textContent = h; $('sr').textContent = r; }); },
    power(v, active) { set('p', Math.round(v * 100), p => { $('fill').style.width = p + '%'; document.body.classList.toggle('full', p >= 100); }); set('a', active, a => [...box.children].forEach((b, i) => b.classList.toggle('on', i === a))); },
    kick(v) { set('k', v < 0 ? -1 : Math.round(v * 50), k => { $('kick').hidden = k < 0; if (k >= 0) $('kfill').style.width = k * 2 + '%'; }); },
    hint(t) { set('h', t, v => { $('hint').textContent = v; $('hint').hidden = !v; }); },
    big(t, sub = '', secs = 1.6, tone = '') { clearTimeout(timer); const b = $('big'); b.className = tone; b.innerHTML = ''; const s = document.createElement('strong'); s.textContent = t; b.append(s); if (sub) { const p = document.createElement('span'); p.textContent = sub; b.append(p); } void b.offsetWidth; b.classList.add('show'); timer = setTimeout(() => b.classList.remove('show'), secs * 1000); },
    slow(on) { set('sl', on, v => document.body.classList.toggle('slow', v)); }, playing(on) { document.body.classList.toggle('playing', on); },
    menu(show, title, text, button, keys) { $('menu').hidden = !show; if (!show) return; $('mt').textContent = title; $('mp').textContent = text; $('play').textContent = button; $('keys').hidden = !keys; $('play').focus({ preventScroll: true }); }
  };
}
