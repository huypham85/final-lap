// Race control: a stopped car brings out the safety car, or the virtual one when few laps are left.
// Until the green nobody may pass; each car is free again when it crosses the line itself.
import { makeCar, collide } from './physics.js'; import { mod } from './track.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export function makeNeutral(T, R, laps) {
  const L = T.length, G = { ...T.pit, path: r => T.pd(T.pit.path(r)) }; let prof, avg = 40, tick = 0;
  R.neutral = null; const say = (k, o = {}) => R.events.push({ k, ...o }), at = s => prof[Math.floor(mod(s, L) / T.ds) % T.n];
  const racing = c => !c.out && !c.gone && !c.done, leader = () => R.order().find(c => racing(c));
  const ahead = (from, to) => mod(to.s - from.s, L);
  function call() {
    const first = leader(), left = first ? laps - first.dist / L : 0; if (left < .6) return; const N = R.neutral;
    if (N && N.phase !== 'line') { if (N.phase === 'in' && N.car && T.pd(N.car.d) < 9) { N.phase = 'on'; say('sc', { again: 1 }); } if (N.phase === 'ending') N.phase = 'on'; N.calm = 0; return; }
    if (N) clear(); prof = T.speedProfile(.8 * T.grip); avg = L / prof.reduce((a, v) => a + T.ds / v, 0); R.neutral = { kind: left >= 2.4 ? 'sc' : 'vsc', phase: left >= 2.4 ? 'wait' : 'on', t: 0, calm: 0, car: null, far: 0 }; say(R.neutral.kind);
  }
  function clear() { R.neutral = null; for (const c of R.cars) { c.hold = null; c.foul = 0; } }
  // the safety car itself follows the road like a train; the racing cars feel it as solid
  function launch(N) { const s = T.startS + G.b - 45; N.car = Object.assign(makeCar(), { sc: true, s: mod(s, L), v0: 18, speed: 18, d: G.path(G.b - 45) }); N.phase = 'on'; N.t = 0; move(N, 0); say('scout'); }
  function move(N, dt) {
    const k = N.car, going = N.phase === 'in', r = T.rel(k.s), lane = r > G.lim0 - 20 && r < G.lim1 && T.pd(k.d) > 9, wet = T.wet > .4; const fast = N.packed || going; let v = fast ? wet ? 48 : 60 : avg * .56; // slow until the field has caught up for (let d = 0; d < 170; d += 12) v = Math.min(v, Math.sqrt((at(k.s + d) * (fast ? .76 : .6)) ** 2 + 11 * d)); if (lane || (going && r > G.r0 - 40 && r < 0)) v = Math.min(v, lane ? G.speed : 30);
    { const f = leader(); if (f && fast && !lane) { const g = ahead(f, k); if (g < L * .6) v *= 1 - .5 * sm(70, 260, g); } } // it waits for the first car, so the queue stays together
    k.speed += clamp(v - k.speed, -7 * dt, 4.6 * dt); k.s = mod(k.s + k.speed * dt, L); N.far += k.speed * dt; const q = T.rel(k.s), line = T.lineAt(k.s) * .6;
    if (going && q > G.r0 - 160 && q < 0) k.d = line + (G.path(Math.max(q, G.r0)) - line) * sm(G.r0 - 160, G.r0, q); else if (N.far < 700 && q > 0 && q < G.r1 + 220) k.d = G.path(Math.min(q, G.r1)) + (line - G.path(Math.min(q, G.r1))) * sm(G.r1 - 10, G.r1 + 200, q); else k.d += clamp(line - k.d, -2 * dt, 2 * dt);
    const p = T.at(k.s, k.d), f = T.at(k.s + 3, going && q > G.r0 - 160 && q < G.b && q > G.r0 ? G.path(q + 3) : k.d); const h = Math.atan2(f.y - p.y, f.x - p.x); k.h = N.far > 1 ? k.h + clamp(Math.atan2(Math.sin(h - k.h), Math.cos(h - k.h)), -1.6 * dt, 1.6 * dt) : h;
    Object.assign(k, { x: p.x, y: p.y, vx: Math.cos(k.h) * k.speed, vy: Math.sin(k.h) * k.speed, r: 0, i: Math.floor(k.s / T.ds) % T.n, z: 0, vz: 0 });
    for (const c of R.cars) if (!c.gone && !T.apart(c.i, k.i) && (c.x - k.x) ** 2 + (c.y - k.y) ** 2 < 40) { const hit = collide(c, k); if (hit > .6) R.events.push({ k: 'hit', c, p: Math.min(1, hit / 8) }); k.vx = Math.cos(k.h) * k.speed; k.vy = Math.sin(k.h) * k.speed; k.x = p.x; k.y = p.y; k.r = 0; k.vz = 0; }
    if (going && q > G.lim0 + 40 && q < 0 && T.pd(k.d) > 9) { N.car = null; N.phase = 'line'; N.t = 0; N.lead = null; for (const c of R.cars) c.lapHeld = Math.floor(c.dist / L); say('scin'); }
  }
  function step(dt) {
    const N = R.neutral; N.t += dt; const run = R.cars.filter(racing), first = leader(); if (!first || R.cars.some(c => c.done)) { if (N.phase !== 'line') say('green', { end: 1 }); clear(); return; }
    N.calm = R.hazard.length ? 0 : N.calm + dt;
    if (N.kind === 'vsc') { if (N.phase === 'on' && N.calm > 3 && N.t > 12) { N.phase = 'ending'; N.t = 0; say('vscend'); } else if (N.phase === 'ending' && N.t > 5) { clear(); say('green'); return; } }
    if (N.phase === 'wait') { const gap = mod(T.startS + G.b - 45 - first.s, L), room = !R.cars.some(c => T.pd(c.d) > 9 && Math.abs(T.rel(c.s) - G.b + 60) < 70 && !c.gone); if (N.t > 4 && room && !first.pit.on && gap > 160 && gap < 420) launch(N); }
    if (N.car) move(N, dt);
    if (++tick % 12 === 0) {
      const lane = run.filter(c => !(c.pit.on && T.pd(c.d) > 8)); const q = N.car ? run.map(c => ahead(c, N.car)) : [];
      if (N.car) N.packed = q.every(g => g < (N.packed ? 160 : 60) + lane.length * 32);
      if (N.kind === 'sc' && N.phase === 'on' && N.calm > 2 && N.t > 15) { const r = T.rel(N.car.s); if (N.packed || N.far > (laps - first.dist / L > 5 ? 1.6 : .7) * L) if ((r < G.r0 - 600 || r > G.r1 + 300) && N.far > 900) { N.phase = 'in'; say('sclast'); } }
      if (N.phase === 'line' && !N.lead) N.lead = lane.reduce((a, c) => T.rel(c.s) < 0 && (!a || T.rel(c.s) > T.rel(a.s)) ? c : a, null);
      for (const c of R.cars) {
        if (!racing(c) || c.pit.on) { c.hold = null; c.foul = 0; continue; }
        if (N.phase === 'line') { if (Math.floor(c.dist / L) > c.lapHeld) { if (!N.green) { N.green = 1; say('green'); } c.hold = null; continue; } if (c.human && c === N.lead) { c.hold = null; continue; } }
        let a = null, g = 1e9; for (const o of N.car ? [...lane, N.car] : lane) { if (o === c || Math.abs(o.d) > 9 && !o.sc) continue; const k = ahead(c, o); if (k < g && k < L * .5) { g = k; a = o; } }
        const base = at(c.s + c.speed * .2), v = N.kind === 'vsc' ? base * .62 : N.phase === 'line' && c === N.lead ? (T.rel(c.s) > -190 ? 99 : 42) : N.phase === 'line' ? 99 : N.car && ahead(c, N.car) < 150 ? 75 : base * (N.car ? g > 250 ? 1.04 : .93 : N.phase === 'wait' ? .7 : .62);
        // somebody crawling or stopped may be passed, and so may a player who is giving a place back
        c.crawl = a && a.speed < 7 && g < 26 && c.speed < 7 ? (c.crawl || 0) + 12 * dt : 0; if (c.crawl > 3) c.passT = 3; else c.passT = Math.max(0, (c.passT || 0) - 12 * dt);
        if (c.human) police(c, a, g, 12 * dt, N); c.hold = { v: Math.max(12, v), ahead: a, gap: g, pass: c.passT > 0 || !!(a && a.foul > 0 && a.frontCar === c) };
      }
      if (N.phase === 'line' && (N.t > 40 || run.every(c => !c.hold && Math.floor(c.dist / L) > c.lapHeld))) { if (!N.green) say('green'); clear(); }
    }
  }
  // a player who passes under the safety car has ten seconds to give the place back
  function police(c, a, g, dt) {
    const f = c.frontCar; if (!f || !c.hold || f.gone || f.out || f.pit?.on || (f.sc && f !== R.neutral.car) || f.speed < 7) { c.frontCar = a; c.foul = 0; return; }
    const back = ahead(f, c); if (back > 5 && back < 400) { if (!c.foul) say('giveback', { c }); c.foul += dt; if (c.foul > 10) { R.fine(c, 10, 'Passing under the safety car'); say('pen', { c, t: 10, why: 'Passing under the safety car' }); c.foul = 0; c.frontCar = a; } } else { c.foul = 0; if (a && a !== f && ahead(c, a) < ahead(c, f)) c.frontCar = a; }
  }
  return { call, step };
}
