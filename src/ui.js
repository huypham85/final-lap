import { LEVELS, WEATHER } from './race.js'; import { canBrake, keyName } from './input.js';
const $ = id => document.getElementById(id);
export const fmt = (t, d = 3) => { if (t == null || !isFinite(t)) return '–'; const k = 10 ** d, r = Math.round(t * k); const m = Math.floor(r / (60 * k)), s = (r - m * 60 * k) / k; return `${m}:${s.toFixed(d).padStart(d ? 3 + d : 2, '0')}`; };
export function makeUI(cfg, teams, act, input, audio) {
  const U = { screen: 'load', sel: 0, from: 'menu' }; let items = [], msgT = 0;
  const pick = (label, key, opts, hint) => ({ label, hint, val: () => { const i = opts.findIndex(o => o[1] === cfg[key]); return opts[Math.max(0, i)][0]; }, step: d => { const i = Math.max(0, opts.findIndex(o => o[1] === cfg[key])); const n = opts[(i + d + opts.length) % opts.length][1]; cfg[key] = n; act.change(key); } });
  const range = (label, key, a, b, st, unit, hint) => ({ label, hint, val: () => cfg[key] + unit, step: d => { cfg[key] = Math.max(a, Math.min(b, cfg[key] + d * st)); act.change(key); } });
  // press-to-set key: the next key pressed becomes the brake
  let heard = ''; const kbd = c => `<kbd>${keyName(c)}</kbd>`, unbind = () => { input.capture = null; heard = ''; };
  const bindKey = (label, key, hint) => ({ label, hint, bind: true, val: () => !input.capture ? keyName(cfg[key]) : heard ? heard + ' is taken' : 'Press a key', step: () => {
    input.capture = code => { if (code === 'Escape') unbind(); else if (!canBrake(code)) { heard = keyName(code); audio.blip(220, .05); } else { cfg[key] = code; unbind(); act.change(key); audio.blip(780, .08); } paint(); }; } });
  const onoff = [['Off', 0], ['On', 1]], S = {
    menu: ['menuL', () => [
      { label: 'Race', go: () => act.race(false), cls: 'go' },
      pick('Team', 'team', teams.map((t, i) => [`<span class="sw" style="background:${t.map}"></span>${t.name}`, i])), pick('Opponents', 'rivals', Array.from({ length: 10 }, (_, i) => [String(i + 1), i + 1])), pick('Difficulty', 'level', LEVELS.map((l, i) => [l[0], i])), pick('Laps', 'laps', [1, 2, 3, 5, 10, 20].map(n => [String(n), n])), pick('Weather', 'weather', WEATHER), null,
      { label: 'Free practice', go: () => act.race(true) }, { label: 'Settings', go: () => U.show('settings', 'menu') }, { label: 'Controls', go: () => U.show('controls', 'menu') }]],
    settings: ['setL', () => [
      pick('Steering assist', 'steerA', [['Off', 0], ['Medium', .5], ['Full', 1]], 'Catches the car when the rear slides. Turn it off to hold the car entirely yourself.'),
      pick('Traction control', 'tc', [['Off', 0], ['Low', 1], ['High', 2]], 'Cuts power when the rear tyres spin. Without it, squeeze the trigger gently in the wet.'),
      pick('Anti-lock brakes', 'abs', [['Off', 0], ['Low', 1], ['High', 2]], 'Releases a wheel that is about to lock, so the car still turns under braking.'),
      pick('Brake power', 'brk', [['Realistic', 1], ['Strong', 1.2], ['Very strong', 1.4]], 'How hard the car stops at full pedal. Rivals always brake at Realistic.'),
      pick('Brake response', 'bite', [['Soft', 1], ['Normal', 2], ['Sharp', 3]], 'Sharp bites as soon as you touch the trigger or key. Soft is easier to modulate.'),
      bindKey('Brake key', 'brakeKey', 'Press Enter, then the key you want. ↓ always brakes too. Esc cancels.'),
      pick('Gearbox', 'auto', [['Automatic', 1], ['Manual', 0]], 'Manual uses RB and LB on the pad, E and Q on the keyboard.'),
      pick('Racing line', 'line', onoff, 'Painted on the road: green for throttle, amber to get ready, red to brake.'),
      range('Steering sensitivity', 'sens', 1, 5, 1, '', 'Low is calm around the centre. High turns in quickly.'),
      range('Vibration', 'rumble', 0, 100, 10, '%', 'Wheelspin, lock-ups, kerbs and contact.'),
      pick('Graphics', 'gfx', [['Auto', 'auto'], ['High', 'high'], ['Low', 'low']], 'Auto lowers the resolution if the frame rate drops below 60.'),
      pick('Camera shake and blur', 'fx', onoff, 'Turn it off if motion makes you queasy.'),
      range('Volume', 'volume', 0, 100, 10, '%', 'Engines, rain and tyres.'), { label: 'Back', go: () => U.back(), hint: '' }]],
    controls: ['ctlL', () => [{ label: 'Back', go: () => U.back() }]],
    pause: ['pauL', () => [{ label: 'Resume', go: () => act.resume(), cls: 'go' }, { label: 'Restart', go: () => act.restart() }, { label: 'Settings', go: () => U.show('settings', 'pause') }, { label: 'Controls', go: () => U.show('controls', 'pause') }, { label: 'Quit to menu', go: () => act.quit() }]],
    result: ['resL', () => [{ label: 'Race again', go: () => act.restart() }, { label: 'Quit to menu', go: () => act.quit() }]],
  };
  const render = () => { const d = S[U.screen]; if (!d) return; const box = $(d[0]); items = d[1](); box.replaceChildren(); let k = 0; items = items.filter(it => { if (!it) { const g = document.createElement('div'); g.className = 'gapb'; box.append(g); return false; } const b = document.createElement('button'), i = k++; b.className = it.cls || (it.bind ? 'bind' : ''); b.innerHTML = `<span>${it.label}</span>` + (it.val ? `<span class="v"><u data-d="-1">‹</u><em></em><u data-d="1">›</u></span>` : ''); b.onpointerenter = e => { if (e.pointerType === 'mouse' && U.moved) U.focus(i); }; b.onclick = e => { U.focus(i); audio.start(); if (it.val) { it.step(+(e.target.dataset?.d || 1)); paint(); audio.blip(520); } else { audio.blip(780, .08); it.go(); } }; b.onfocus = () => { if (U.sel !== i) U.focus(i); }; box.append(b); it.el = b; return true; }); paint(); };
  const paint = () => { items.forEach((it, i) => { it.el.classList.toggle('on', i === U.sel); if (it.val) { it.el.querySelector('em').innerHTML = it.val(); it.el.setAttribute('aria-label', it.label + ': ' + it.el.querySelector('em').textContent); } }); if (U.screen === 'settings') $('hint').textContent = items[U.sel]?.hint || ''; };
  addEventListener('pointermove', () => { U.moved = true; }, { passive: true });
  U.focus = i => { if (i !== U.sel) unbind(); U.sel = i; paint(); items[i]?.el.focus({ preventScroll: true }); items[i]?.el.scrollIntoView({ block: 'nearest' }); };
  const memo = {};
  U.show = (s, from) => { unbind(); memo[U.screen] = U.sel; U.moved = false; if (from) U.from = from; const back = !from && memo[s]; U.screen = s; document.body.dataset.screen = s; input.menu = s !== 'race'; U.sel = (s === 'menu' || s === 'pause') && back ? back : 0; if (s === 'controls') U.controls(); render(); if (items.length && S[s]) U.focus(U.sel); else document.activeElement?.blur?.(); U.keys(); };
  U.back = () => { const f = U.from; U.show(f); };
  U.nav = ev => { if (!S[U.screen]) return; const n = items.length, it = items[U.sel]; if (U.screen === 'result') { if (ev.has('left')) ev.add('up'); if (ev.has('right')) ev.add('down'); }
    if (ev.has('up')) { U.focus((U.sel + n - 1) % n); audio.blip(440, .03, .03); } if (ev.has('down')) { U.focus((U.sel + 1) % n); audio.blip(440, .03, .03); } if (it?.val && !it.bind && (ev.has('left') || ev.has('right'))) { it.step(ev.has('left') ? -1 : 1); paint(); audio.blip(560, .04, .04); } if (ev.has('ok') && it) { audio.start(); audio.blip(780, .08); if (it.val) { it.step(1); paint(); } else it.go(); return; } if (ev.has('cancel')) { if (U.screen === 'settings' || U.screen === 'controls') U.back(); else if (U.screen === 'pause') act.resume(); } else if (ev.has('pause') && U.screen === 'pause') act.resume(); };
  const pad = () => input.device === 'pad';
  U.keys = () => { document.body.dataset.dev = input.device; const top = U.screen === 'menu' || U.screen === 'result'; $('keys').innerHTML = pad() ? '<span><kbd class="a">A</kbd>Select</span>' + (top ? '' : '<span><kbd class="b">B</kbd>Back</span>') : '<span><kbd>↑</kbd><kbd>↓</kbd>Move</span><span><kbd>←</kbd><kbd>→</kbd>Change</span><span><kbd>Enter</kbd>Select</span>' + (top ? '' : '<span><kbd>Esc</kbd>Back</span>'); };
  U.controls = () => { $('padS').textContent = input.pad || input.connected ? 'Gamepad connected.' : 'No gamepad found. Connect one by Bluetooth or cable, then press any button on it.'; $('ctlT').innerHTML = '<tr><th></th><th>Xbox pad</th><th>Keyboard</th></tr>' + [['Steer', '<kbd>Left stick</kbd>', '<kbd>←</kbd> <kbd>→</kbd>'], ['Throttle', '<kbd>RT</kbd>', '<kbd>↑</kbd>'], ['Brake, reverse', '<kbd>LT</kbd>', '<kbd>↓</kbd> ' + kbd(cfg.brakeKey)], ['Boost', '<kbd class="a">A</kbd>', cfg.brakeKey === 'Space' ? '<kbd>Shift</kbd>' : '<kbd>Space</kbd>'], ['Gear up, gear down', '<kbd>RB</kbd> <kbd>LB</kbd>', '<kbd>E</kbd> <kbd>Q</kbd>'], ['Change camera', '<kbd class="y">Y</kbd>', '<kbd>C</kbd>'], ['Look back', '<kbd class="b">B</kbd>', '<kbd>B</kbd>'], ['Return to track', '<kbd class="x">X</kbd>', '<kbd>R</kbd>'], ['Pause', '<kbd>Menu</kbd>', '<kbd>Esc</kbd>']].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join(''); };

  // HUD: only touch the DOM when a value changes
  const last = {}, put = (id, v) => { if (last[id] !== v) { last[id] = v; $(id).textContent = v; } }, cls = (id, c, v) => { const k = id + c; if (last[k] !== v) { last[k] = v; $(id).classList.toggle(c, v); } };
  // round gauge: angles in degrees, clockwise from 3 o'clock
  const arc = (r, a, b) => { const p = d => [120 + r * Math.cos(d * Math.PI / 180), 120 + r * Math.sin(d * Math.PI / 180)].map(v => v.toFixed(2)).join(' '), up = b > a; return `M${p(a)}A${r} ${r} 0 ${Math.abs(b - a) > 180 ? 1 : 0} ${up ? 1 : 0} ${p(b)}`; };
  for (const [id, d] of [['gR', arc(106, 135, 405)], ['gB', arc(88, 140, 258)], ['gT', arc(88, 40, -78)]]) { $(id).setAttribute('d', d); $(id + '0').setAttribute('d', d); }
  $('ticks').innerHTML = Array.from({ length: 13 }, (_, i) => { const a = (135 + i * 22.5) * Math.PI / 180, c = Math.cos(a), n = Math.sin(a); return `<line x1="${120 + 101 * c}" y1="${120 + 101 * n}" x2="${120 + 111 * c}" y2="${120 + 111 * n}"/>`; }).join('');
  const dial = (id, v) => { const k = Math.round(Math.max(0, Math.min(1, v)) * 100); if (last[id] !== k) { last[id] = k; $(id).style.strokeDasharray = `${k} 200`; $(id).style.visibility = k ? 'visible' : 'hidden'; } };
  U.initMap = T => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < T.n; i++) { x0 = Math.min(x0, T.X[i]); x1 = Math.max(x1, T.X[i]); y0 = Math.min(y0, T.Y[i]); y1 = Math.max(y1, T.Y[i]); } const k = Math.min(190 / (x1 - x0), 130 / (y1 - y0)); U.mp = (x, y) => [5 + (x - x0) * k, 135 - (y - y0) * k]; let d = ''; for (let i = 0; i < T.n; i += 4) d += (i ? 'L' : 'M') + U.mp(T.X[i], T.Y[i]).map(v => v.toFixed(1)).join(' '); $('mapP').setAttribute('d', d + 'Z'); $('mapB').setAttribute('d', d + 'Z'); const a = T.at(T.startS, -28), b = T.at(T.startS, 28); $('mapS').setAttribute('d', `M${U.mp(a.x, a.y)}L${U.mp(b.x, b.y)}`); };
  const TY = { dry: ['S', '#e3202c'], light: ['I', '#2fb457'], change: ['I', '#2fb457'], heavy: ['W', '#2f7fe0'] };
  U.initRace = R => { $('rows').innerHTML = ''; $('mapC').innerHTML = R.cars.map(c => `<circle r="${c.human ? 5.5 : 4}" fill="${c.human ? '#fff' : c.team.map}"/>`).join(''); for (const k in last) if (!/^g[RBT]$/.test(k)) delete last[k]; U.msg(''); };
  U.hud = (R, c, best) => {
    const o = R.order(), sig = o.map(x => x.id + (x.done ? 'd' : '')).join(), ty = TY[R.weather]; if (last.ord !== sig) { last.ord = sig; $('rows').innerHTML = o.map((x, i) => `<div class="row${x.human ? ' me' : ''}"><span class="p">${i + 1}</span><span class="c" style="background:${x.team.map}"></span><span class="nm">${x.team.code}</span><span class="g" id="g${i}"></span><span class="ty" style="--ty:${ty[1]}">${ty[0]}</span></div>`).join(''); for (let i = 0; i < 12; i++) delete last['g' + i]; last.gt = -1; }
    const n = Math.floor(performance.now() / 250); if (last.gt !== n) { last.gt = n; let gp = 0; o.forEach((x, i) => { const g = gp = i ? Math.max(R.gap(o[0], x), gp + .001) : 0; put('g' + i, R.free ? '' : R.phase === 'grid' ? '' : i === 0 ? 'Leader' : x.lapT.length < o[0].lapT.length - (o[0].dist % R.L < x.dist % R.L ? 0 : 1) && !x.done ? '+1 lap' : g < .001 ? '' : '+' + g.toFixed(g < 100 ? 3 : 1)); }); }
    put('lapL', R.free ? 'Practice lap' : 'Lap'); put('lap', String(R.free ? c.lapT.length + 1 : R.lapOf(c))); put('lapN', R.free ? '' : '/' + R.laps);
    put('tCur', c.lapStart0 && R.phase !== 'grid' ? fmt(R.t - c.lapStart, 1) : '0:00.0'); put('tLast', fmt(c.lapT[c.lapT.length - 1])); put('tBest', fmt(best || null)); put('tRoad', R.sky.wet < .12 ? 'Dry' : R.sky.wet < .4 ? 'Damp' : R.sky.wet < .75 ? 'Wet' : 'Very wet');
    for (let i = 0; i < 3; i++) { const q = c.sec[i], k = q ? q.rank + q.t : ''; if (last['s' + i] !== k) { last['s' + i] = k; $('s' + i).className = q ? q.rank : ''; $('s' + i).textContent = q ? q.t.toFixed(1) : 'S' + (i + 1); } }
    put('spd', String(Math.round(c.speed * 3.6))); put('gear', c.gear < 0 ? 'R' : R.phase === 'grid' ? 'N' : String(c.gear)); cls('aTC', 'o', c.tcOn > .35); cls('aABS', 'o', c.absOn > .35);
    dial('gR', c.rpm / 12000); cls('gR', 'hi', c.rpm > 10200 && c.rpm <= 11300); cls('gR', 'max', c.rpm > 11300); dial('gT', c.throttle); dial('gB', c.brake); $('bat').style.transform = `scaleX(${c.batt.toFixed(3)})`; cls('bat', 'o', !!c.boosting);
    const L = $('lightsH'); if (last.li !== R.lights + R.phase) { last.li = R.lights + R.phase; L.classList.toggle('s', R.phase === 'grid'); [...L.children].forEach((e, i) => e.classList.toggle('o', i < R.lights)); }
    R.cars.forEach((x, i) => { const p = U.mp(x.x, x.y), e = $('mapC').children[i]; e?.setAttribute('cx', p[0].toFixed(1)); e?.setAttribute('cy', p[1].toFixed(1)); });
    if (msgT && performance.now() > msgT) { msgT = 0; $('msg').classList.remove('s'); }
  };
  U.msg = (t, kind = '', ms = 2200) => { const m = $('msg'); if (!t) { m.className = ''; msgT = 0; return; } m.textContent = t; m.className = 's ' + kind; msgT = performance.now() + ms; };
  U.ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  U.result = R => { const o = R.order(), me = o.findIndex(x => x.human), fl = Math.min(...o.flatMap(c => c.lapT)); $('resH').textContent = me === 0 ? 'You won' : 'You finished ' + U.ord(me + 1); $('resT').innerHTML = '<tr><th></th><th>Team</th><th class="n">Time</th><th class="n">Best lap</th></tr>' + o.map((c, i) => { const b = c.lapT.length ? Math.min(...c.lapT) : null; return `<tr class="${c.human ? 'me' : ''}"><td class="n">${i + 1}</td><td><span class="sw" style="background:${c.team.map}"></span>${c.team.name}</td><td class="n">${c.done ? i && o[0].done ? '+' + (c.total - o[0].total).toFixed(3) : fmt(c.total) : 'On track'}</td><td class="n${b === fl ? ' fl' : ''}">${fmt(b)}</td></tr>`; }).join(''); };
  U.pauseNote = t => { $('pauseN').textContent = t || ''; };
  input.onDevice = () => U.keys(); return U;
}
