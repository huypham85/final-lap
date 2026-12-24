import * as P from './physics.js'; import { makeDriver } from './ai.js'; import { mod } from './track.js';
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
export function makeRace(T, { cars, laps, free, weather = 'heavy', dir = Math.random() < .5 ? 1 : -1 }) { // cars: [{team, skill|null}] in grid order
  const R = { L: T.length, t: -1, phase: 'grid', lights: 0, wait: 0, laps, free, cars: [], best: null, events: [], impact: 0 };
  R.cars = cars.map((d, i) => { const c = P.makeCar(); P.placeCar(c, T, free ? T.startS - 260 : T.startS - 10.9 - i * 8, free ? T.lineAt(T.startS - 260) : i % 2 ? -2.8 : 2.8, free ? 45 : 0); Object.assign(c, { team: d.team, id: i, human: d.skill == null, drive: makeDriver(T, d.skill ?? .85), dist: free ? -260 : -10.9 - i * 8, ps: c.s, lapT: [], lapStart: 0, sec: [], secN: 0, secStart: 0, secBest: [], marks: [], done: false, total: 0, wrong: 0, prev: null, body: { p: 0, r: 0, h: 0, vp: 0, vr: 0 } }); if (!c.human) c.assist = { tc: 2, abs: 2, steer: 1, auto: true }; return c; });
  R.cars.forEach(c => { c.rivals = R.cars.filter(o => o !== c); });
  if (free) { R.phase = 'race'; R.t = 0; } let react = R.cars.map(() => .16 + Math.random() * .16), hold = .8 + Math.random() * 1.6;
  R.secBest = [];
  let far = 0, said = 0; R.weather = weather; R.dir = dir;
  const sky = () => { if (free) { const k = (Math.max(R.t, 0) / 300) % 2; far = k < 1 ? k : 2 - k; } else far = Math.max(far, ...R.cars.map(c => c.dist / (laps * T.length))); R.sky = weatherAt(weather, dir, far); T.setWet(R.sky.wet); if (weather === 'change' && !said && far > .17) { said = 1; R.events.push({ k: 'sky', up: dir > 0 }); } }; sky(); let tick = 0;
  R.step = dt => { if (weather === 'change' && ++tick % 24 === 0) sky();
    const go = R.phase !== 'grid';
    if (!go) { R.wait += dt; const n = Math.min(5, Math.floor((R.wait - 1.2) / .85) + 1); if (n > R.lights) { R.lights = n; R.events.push({ k: 'light', n }); } if (R.wait > 1.2 + 4 * .85 + hold) { R.phase = 'race'; R.t = 0; R.lights = 0; R.events.push({ k: 'go' }); } }
    else R.t += dt;
    for (const c of R.cars) {
      if (!c.human || c.done) { if (go && R.t > react[c.id]) c.drive(c, c.rivals, dt); else { c.ctl.throttle = c.ctl.brake = c.ctl.steer = 0; } if (c.done) { c.ctl.throttle = Math.min(c.ctl.throttle, c.speed > 45 ? 0 : .5); c.ctl.boost = false; } if (c.stuck > 2.5) { R.reset(c); c.stuck = 0; } }
      P.slipstream(c, c.rivals);
      if (!go) { c.rpm = 4000 + 5000 * c.ctl.throttle; c.throttle = c.ctl.throttle; continue; }
      const h0 = c.hit; P.stepCar(c, T, dt); if (c.hit > h0 + .08) R.events.push({ k: 'hit', c, p: c.hit });
      let e = c.s - c.ps; if (e > T.length / 2) e -= T.length; if (e < -T.length / 2) e += T.length; c.ps = c.s; c.dist += e;
      const along = c.vx * T.TX[c.i] + c.vy * T.TY[c.i]; c.wrong = along < -4 ? c.wrong + dt : 0;
      const mk = Math.floor(c.dist / 10); if (mk >= 0 && c.marks[mk] === undefined) c.marks[mk] = R.t;
      const L = c.lapT.length; if (c.lapStart0 === undefined && c.dist >= 0) { c.lapStart0 = 1; c.lapStart = free ? R.t : 0; }
      while (!c.done && c.dist >= 0 && c.dist >= (c.secN + 1) * T.length / 3) {
        const k = c.secN % 3, t = R.t - (c.secN ? c.secStart : c.lapStart), rank = !R.secBest[k] || t <= R.secBest[k] ? 'best' : !c.secBest[k] || t <= c.secBest[k] ? 'own' : 'slow';
        if (k === 0) c.sec = []; c.sec[k] = { t, rank }; R.secBest[k] = Math.min(t, R.secBest[k] ?? 1e9); c.secBest[k] = Math.min(t, c.secBest[k] ?? 1e9); c.secN++; c.secStart = R.t;
      }
      if (!c.done && c.dist >= (L + 1) * T.length) { const lt = R.t - c.lapStart; c.lapT.push(lt); c.lapStart = R.t; const f = !R.best || lt < R.best.t; if (f) R.best = { t: lt, c }; R.events.push({ k: 'lap', c, t: lt, fastest: f }); if (!free && c.lapT.length >= laps) { c.done = true; c.total = R.t; R.events.push({ k: 'finish', c }); } }
    }
    for (let i = 0; i < R.cars.length; i++) for (let j = i + 1; j < R.cars.length; j++) { const v = P.collide(R.cars[i], R.cars[j]); if (v > .6) R.events.push({ k: 'hit', c: R.cars[i], o: R.cars[j], p: Math.min(1, v / 8) }); }
  };
  R.order = () => [...R.cars].sort((a, b) => a.done && b.done ? a.total - b.total : a.done ? -1 : b.done ? 1 : b.dist - a.dist);
  R.gap = (lead, c) => { if (lead.done && c.done) return c.total - lead.total; const k = Math.floor(c.dist / 10); if (k < 1 || lead.marks[k] === undefined) return 0; const f = c.marks[k] ?? R.t; return Math.max(0, f - lead.marks[k]); };
  R.lapOf = c => Math.max(1, Math.min(laps, Math.floor(c.dist / T.length) + 1));
  R.reset = c => { const l = T.lineAt(c.s), close = c.rivals.filter(o => Math.abs(mod(o.s - c.s + T.length / 2, T.length) - T.length / 2) < 13); let d = l, room = -1; for (const z of [l, -4.5, 0, 4.5]) { const r = Math.min(9, ...close.map(o => Math.abs(o.d - z))); if (r > room + .5) { room = r; d = z; } } P.placeCar(c, T, c.s, d, 0); c.ps = c.s; c.wrong = 0; };
  return R;
}
