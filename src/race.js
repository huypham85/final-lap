import * as P from './physics.js'; import { makeDriver } from './ai.js'; import { mod } from './track.js'; import { KEYS, makeTyre, worn, bestFor, plan, gripOf } from './tyres.js';
export const LEVELS = [['Easy', .64], ['Medium', .76], ['Hard', .88], ['Expert', .98]];
export const WEATHER = [['Dry', 'dry'], ['Light rain', 'light'], ['Heavy rain', 'heavy'], ['Changeable', 'change']];
const ease = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// rain in the air and water on the road, for race progress p (0..1); the road lags the sky
export function weatherAt(kind, dir, p) {
  if (kind === 'dry') return { rain: 0, wet: 0 }; if (kind === 'light') return { rain: .35, wet: .5 }; if (kind === 'heavy') return { rain: 1, wet: 1 };
  return dir > 0 ? { rain: ease(.15, .5, p), wet: ease(.24, .8, p) } : { rain: 1 - ease(.12, .45, p), wet: 1 - ease(.2, .85, p) };
}
// a field with a spread of pace, quickest at the front; the player starts last
export const fieldSkills = (level, n) => Array.from({ length: n }, (_, i) => level + (n > 1 ? .035 - .11 * i / (n - 1) : 0));
export function makeRace(T, { cars, laps, free, wear = 1, limits: strict = 1, tyre = 'auto', weather = 'heavy', dir = Math.random() < .5 ? 1 : -1 }) { // cars: [{team, skill|null}] in grid order
  const R = { L: T.length, t: -1, phase: 'grid', lights: 0, wait: 0, laps, free, cars: [], best: null, events: [], impact: 0 };
  R.cars = cars.map((d, i) => { const c = P.makeCar(); P.placeCar(c, T, free ? T.startS - 260 - i * 16 : T.startS - 10.9 - i * 8, free ? T.lineAt(T.startS - 260 - i * 16) : i % 2 ? -2.8 : 2.8, free ? 45 : 0); Object.assign(c, { team: d.team, id: i, human: d.skill == null, box: d.box ?? i % 11, stops: 0, pen: 0, strikes: 0, off: false, back: 0, bump: -9, taste: Array.from({ length: 24 }, () => (Math.random() - .5) * 5), used: [], stints: [], svc: null, pit: { on: false, want: false, to: null, next: 'auto', auto: true, served: false, seen: false, side: 0 }, drive: makeDriver(T, d.skill ?? .85), dist: free ? -260 - i * 16 : -10.9 - i * 8, ps: c.s, lapT: [], lapStart: 0, sec: [], secN: 0, secStart: 0, secBest: [], marks: [], done: false, total: 0, wrong: 0, prev: null, body: { p: 0, r: 0, h: 0, vp: 0, vr: 0 } }); if (!c.human) c.assist = { tc: 2, abs: 2, steer: 1, auto: true }; return c; });
  R.cars.forEach(c => { c.rivals = R.cars.filter(o => o !== c); });
  if (free) { R.phase = 'race'; R.t = 0; } let react = R.cars.map(() => .16 + Math.random() * .16), hold = .8 + Math.random() * 1.6;
  R.secBest = [];
  // a dry race of five laps or more needs one change to another dry compound
  R.rule = !free && !!wear && weather === 'dry' && laps >= 5; R.wear = wear;
  let far = 0, said = 0; R.weather = weather; R.dir = dir;
  const sky = () => { if (free) { const k = (Math.max(R.t, 0) / 300) % 2; far = k < 1 ? k : 2 - k; } else far = Math.max(far, ...R.cars.map(c => c.dist / (laps * T.length))); R.sky = weatherAt(weather, dir, far); T.setWet(R.sky.wet); if (weather === 'change' && !said && far > .17) { said = 1; R.events.push({ k: 'sky', up: dir > 0 }); } }; sky(); let tick = 0;
  // --- tyres and strategy
  const span = free ? 12 : laps, setTyre = (c, k, heat) => { c.tyre = makeTyre(k, span, wear, heat); if (!c.used.includes(k)) c.used.push(k); c.stints.push(k); };
  // forecast: carry on the way the road has been going over the last half lap
  let past = []; const wetIn = n => { if (weather !== 'change' || past.length < 2) return R.sky.wet; const a = past[0], b = past[past.length - 1]; return Math.max(0, Math.min(1, b.w + (b.w - a.w) / Math.max(.2, b.p - a.p) * Math.min(n, 2.5))); };
  const needStop = c => R.rule && new Set(c.used).size < 2;
  R.advise = c => { const left = Math.max(1, laps - Math.max(0, c.dist) / T.length); return free ? { stop: null, to: bestFor(R.sky.wet) } : plan({ tyre: c.tyre, left, laps: span, mode: wear, wetAt: wetIn, mustStop: needStop(c), bias: c.human ? undefined : n => c.taste[(c.lapT.length + n) % 24] }); };
  R.mustStop = needStop;
  R.nextFor = c => { if (c.pit.next !== 'auto') return c.pit.next; const left = Math.max(1, laps - c.dist / T.length); let best = 1e9, pick = 'S'; for (const k of KEYS) { if (needStop(c) && c.used.includes(k)) continue; const p = free ? 1 - gripOf(k, R.sky.wet) : plan({ tyre: makeTyre(k, span, wear), left, laps: span, mode: wear, wetAt: wetIn }).cost; if (p < best - .01) { best = p; pick = k; } } return pick; };
  R.cars.forEach(c => { let k = tyre; if (!c.human || k === 'auto') { const w = R.sky.wet; k = bestFor(w); if (!free && laps > 2 && w < .15) { let best = 1e9; for (const j of ['S', 'M', 'H']) { const p = plan({ tyre: makeTyre(j, span, wear), left: laps, laps: span, mode: wear, wetAt: () => w }).cost + (c.human ? 0 : (Math.random() - .5) * 7); if (p < best) { best = p; k = j; } } } } setTyre(c, k, .85); });
  // a team has one box: while the other car stands in it, wait behind
  R.queue = c => c.rivals.some(o => o.box === c.box && (o.svc || (o.pit.on && !o.pit.served && o.dist > c.dist)));
  function pitStep(c, dt) {
    const p = c.pit, r = T.rel(c.s), z = T.zone[c.i], b = T.pit.boxAt(c.box), auto = !c.human || p.auto || c.done;
    // the crew chief decides once a lap, well before the way in
    if (!c.human && !c.done && !free && !p.on) { if (r > -900 && r < -700 && c.dist > 0 && !p.seen) { p.seen = true; const a = R.advise(c); p.want = a.stop === 0; if (p.want) p.to = a.to; } else if (r > 0) p.seen = false; }
    if (!p.on && !c.done) {
      // a fast approach has to brake for the lane before the way in even begins
      const v0 = 21.7 ** 2 + 16 * T.grip * c.tg * (T.pit.lim0 - 4 - T.pit.r0), into = p.want && r > T.pit.r0 - Math.max(0, c.speed ** 2 - v0) / (16 * T.grip * c.tg) - 10 && r < T.pit.r0 + 25 && c.u > 3, there = z === 2 && c.d > 10.1;
      if (into || there) { Object.assign(p, { on: true, served: false, t0: R.t, fined: false }); if (c.human) { p.auto = p.want; p.to = R.nextFor(c); } else p.to ??= R.nextFor(c); R.events.push({ k: 'pitin', c }); }
    }
    c.limit = p.on && r > T.pit.lim0 && r < T.pit.lim1 && c.d > 9 ? T.pit.speed : 0;
    if (!p.on) return;
    if (c.limit && c.human && !p.auto && !p.fined && c.speed > T.pit.speed + 1.6 && r < T.pit.lim0 + 12) { p.fined = true; c.pen += 5; R.events.push({ k: 'pen', c, t: 5, why: 'Speeding in the pit lane' }); }
    const queue = !p.served && R.queue(c); if (!p.served && !queue && c.speed < 1 && Math.abs(r - b) < (auto ? 7 : 2.6) && Math.abs(c.d - T.pit.box) < (auto ? 3.5 : 1.9)) { p.served = true; c.svc = { from: c.tyre.k, t: 0, dur: 2.1 + Math.random() * .9 + (Math.random() < .07 ? 1.6 : 0), k: 0 }; R.events.push({ k: 'box', c }); }
    // knocked past the box: drive on and try again next lap
    if (auto && !p.served && z === 2) { p.slow = c.speed < 1 && !queue ? (p.slow || 0) + dt : 0; if (p.slow > 3) p.served = p.missed = true; }
    if (r > T.pit.r1 - 4 || (r > T.pit.b && c.d < 7) || (!z && (r > 0 || r < T.pit.r0 - 320))) { R.events.push({ k: 'pitout', c, stop: p.served && !p.missed }); Object.assign(p, { on: false, want: !!p.missed, to: p.missed ? p.to : null, missed: false, slow: 0 }); }
  }
  // track limits: three warnings, then 5 s each time all four wheels go over the white line.
  // One trip counts once, until the car has been back for a second; being knocked off is forgiven.
  function limits(c, dt) {
    if (free || !strict || c.done || c.pit.on) return;
    if (!c.wide) { c.back += dt; if (c.back > 1) c.off = false; return; }
    c.back = 0; if (c.off || c.speed < 12) return; c.off = true; if (R.t - c.bump < 2.5) return;
    if (++c.strikes <= 3) R.events.push({ k: 'limit', c, n: c.strikes }); else { c.pen += 5; R.events.push({ k: 'pen', c, t: 5, why: 'Track limits' }); }
  }
  // the car is on its jacks: nothing moves until the last wheel is on and the lane is clear
  function service(c, dt) {
    const s = c.svc; s.t += dt; Object.assign(c, { vx: 0, vy: 0, r: 0, speed: 0, u: 0, v: 0, ax: 0, ay: 0, gear: 1, throttle: 0, brake: 1, rpm: c.rpm + (5200 - c.rpm) * Math.min(1, dt * 4), w: [0, 0, 0, 0] });
    if (!s.k && s.t > s.dur * .5) { s.k = 1; setTyre(c, c.pit.to, .72); c.stops++; }
    if (s.t < s.dur) return; const r = T.rel(c.s); if (s.t < s.dur + 6 && c.rivals.some(o => { const g = T.rel(o.s) - r; const theirs = T.pit.boxAt(o.box) - r; return o.d > 11 && o.d < 17.8 && o.speed > 2 && g > -48 && g < 8 && !(o.pit.on && !o.pit.served && theirs < -2 && g < theirs); })) return;
    c.svc = null; R.events.push({ k: 'go4', c, t: s.t });
  }
  R.step = dt => { if (weather === 'change' && ++tick % 24 === 0) { sky(); if (!free) { const p = far * laps; if (!past.length || p > past[past.length - 1].p + .02) past.push({ p, w: R.sky.wet }); while (past.length && past[0].p < p - .5) past.shift(); } }
    const go = R.phase !== 'grid';
    if (!go) { R.wait += dt; const n = Math.min(5, Math.floor((R.wait - 1.2) / .85) + 1); if (n > R.lights) { R.lights = n; R.events.push({ k: 'light', n }); } if (R.wait > 1.2 + 4 * .85 + hold) { R.phase = 'race'; R.t = 0; R.lights = 0; R.events.push({ k: 'go' }); } }
    else R.t += dt;
    for (const c of R.cars) {
      if (!c.human || c.done || (c.pit.on && c.pit.auto)) { if (go && R.t > react[c.id]) c.drive(c, c.rivals, dt); else { c.ctl.throttle = c.ctl.brake = c.ctl.steer = 0; } if (c.done) { c.ctl.throttle = Math.min(c.ctl.throttle, c.speed > 45 ? 0 : .5); c.ctl.boost = false; } if (c.stuck > 2.5) { R.reset(c); c.stuck = 0; } }
      P.slipstream(c, c.rivals);
      if (!go) { c.rpm = 4000 + 5000 * c.ctl.throttle; c.throttle = c.ctl.throttle; continue; }
      if (c.svc) { service(c, dt); c.hit = 0; continue; }
      if (c.human) { const hold = c.pit.on && c.pit.auto; if (hold && !c.kept) { c.kept = c.assist; c.assist = { tc: 2, abs: 2, steer: 1, auto: true, brk: 1 }; } else if (!hold && c.kept) { c.assist = c.kept; c.kept = null; } }
      const h0 = c.hit; P.stepCar(c, T, dt); pitStep(c, dt); limits(c, dt); if (c.hit > h0 + .08) R.events.push({ k: 'hit', c, p: c.hit });
      let e = c.s - c.ps; if (e > T.length / 2) e -= T.length; if (e < -T.length / 2) e += T.length; c.ps = c.s; c.dist += e;
      const along = c.vx * T.TX[c.i] + c.vy * T.TY[c.i]; c.wrong = along < -4 ? c.wrong + dt : 0;
      const mk = Math.floor(c.dist / 10); if (mk >= 0 && c.marks[mk] === undefined) c.marks[mk] = R.t;
      const L = c.lapT.length; if (c.lapStart0 === undefined && c.dist >= 0) { c.lapStart0 = 1; c.lapStart = free ? R.t : 0; }
      while (!c.done && c.dist >= 0 && c.dist >= (c.secN + 1) * T.length / 3) {
        const k = c.secN % 3, t = R.t - (c.secN ? c.secStart : c.lapStart), rank = !R.secBest[k] || t <= R.secBest[k] ? 'best' : !c.secBest[k] || t <= c.secBest[k] ? 'own' : 'slow';
        if (k === 0) c.sec = []; c.sec[k] = { t, rank }; R.secBest[k] = Math.min(t, R.secBest[k] ?? 1e9); c.secBest[k] = Math.min(t, c.secBest[k] ?? 1e9); c.secN++; c.secStart = R.t;
      }
      if (!c.done && c.dist >= (L + 1) * T.length) { const lt = R.t - c.lapStart; c.lapT.push(lt); c.tyre.age++; c.lapStart = R.t; const f = !R.best || lt < R.best.t; if (f) R.best = { t: lt, c }; R.events.push({ k: 'lap', c, t: lt, fastest: f }); if (!free && c.lapT.length >= laps) { c.done = true; if (needStop(c)) { c.pen += 30; R.events.push({ k: 'pen', c, t: 30, why: 'No tyre change' }); } c.total = R.t + c.pen; R.events.push({ k: 'finish', c }); } }
    }
    for (let i = 0; i < R.cars.length; i++) for (let j = i + 1; j < R.cars.length; j++) { const v = P.collide(R.cars[i], R.cars[j]); if (v > .6) { R.cars[i].bump = R.cars[j].bump = R.t; R.events.push({ k: 'hit', c: R.cars[i], o: R.cars[j], p: Math.min(1, v / 8) }); } }
  };
  R.order = () => [...R.cars].sort((a, b) => a.done && b.done ? a.total - b.total : a.done ? -1 : b.done ? 1 : b.dist - a.dist);
  R.gap = (lead, c) => { if (lead.done && c.done) return c.total - lead.total; const k = Math.floor(c.dist / 10); if (k < 1 || lead.marks[k] === undefined) return 0; const f = c.marks[k] ?? R.t; return Math.max(0, f - lead.marks[k]); };
  R.lapOf = c => Math.max(1, Math.min(laps, Math.floor(c.dist / T.length) + 1));
  R.reset = c => { if (T.zone[c.i] === 2 && c.d > 10.1) { P.placeCar(c, T, c.s, T.pit.lane, 0); c.ps = c.s; c.wrong = 0; return; } const l = T.lineAt(c.s), close = c.rivals.filter(o => Math.abs(mod(o.s - c.s + T.length / 2, T.length) - T.length / 2) < 13); let d = l, room = -1; for (const z of [l, -4.5, 0, 4.5]) { const r = Math.min(9, ...close.map(o => Math.abs(o.d - z))); if (r > room + .5) { room = r; d = z; } } P.placeCar(c, T, c.s, d, 0); c.ps = c.s; c.wrong = 0; };
  return R;
}
