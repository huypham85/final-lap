// Picks the moments of a race worth seeing again, keeps their frames, and cuts them into a short film
export const SITE = 'final-lap-hanoi.vercel.app';
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'), clock3 = t => { const r = Math.round(t * 1000), m = Math.floor(r / 6e4); return `${m}:${((r - m * 6e4) / 1000).toFixed(3).padStart(6, '0')}`; };
const list = a => a.length < 2 ? a[0] : a.length > 3 ? `${a.length} cars` : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);

// rec is the running buffer of frames { t, … }; a clip owns a copy of the piece it needs once its last frame is in
export function makeReel(race, two) {
  const R = { clips: [] }, open = [], side = new Map(); let gap = 0;
  const humans = race.cars.filter(c => c.human), place = c => race.order().indexOf(c) + 1, name = c => c.who ? `Player ${c.who}` : c.team.name, sub = (c, t) => (two ? `Player ${c.who}. ` : '') + t;
  const clip = o => { open.push(o); return o; }, lap = c => race.lapOf ? Math.max(1, race.lapOf(c)) : c.lapT.length + 1, find = (c, kind, now) => open.find(o => o.car === c.id && o.kind === kind && now < o.b + 1);
  R.event = (e, now) => {
    if (e.k === 'go') for (const c of humans) clip({ kind: 'start', car: c.id, t: now, a: now - 2.6, b: now + 9, from: place(c), score: 60, title: 'Lights out', who: c, end(o) { const p = place(c); o.sub = sub(c, p < o.from ? `From ${ord(o.from)} to ${ord(p)}` : `Started ${ord(o.from)}`); } });
    if (e.k === 'hit' && e.p > .3) for (const c of humans) if (e.c === c || e.o === c) { if (e.o === c && e.c.human && !two) continue; const with_ = e.o ? (e.c === c ? e.o : e.c) : null, o = find(c, 'hit', now), score = 34 + 40 * e.p; if (o) { o.b = Math.min(o.a + 12, now + 3); if (score > o.score) { o.score = score; o.t = now; if (with_) o.sub = sub(c, `With ${name(with_)}, lap ${lap(c)}`); } } else clip({ kind: 'hit', car: c.id, t: now, a: now - 3.4, b: now + 3.2, score, title: 'Contact', sub: sub(c, with_ ? `With ${name(with_)}, lap ${lap(c)}` : `Into the wall, lap ${lap(c)}`) }); }
    const c = e.c; if (!c?.human) return;
    if (e.k === 'lap' && e.fastest && c.lapT.length > 1) clip({ kind: 'lap', car: c.id, t: now, a: now - 6.5, b: now + 1.8, score: 46, title: 'Fastest lap', sub: sub(c, clock3(e.t)) });
    if (e.k === 'box') clip({ kind: 'pit', car: c.id, t: now, a: now - 2.2, b: now + 9, score: 38, title: 'Pit stop', sub: sub(c, `Lap ${lap(c)}`) });
    if (e.k === 'go4') { const o = find(c, 'pit', now); if (o) { o.b = now + 1.8; o.sub = sub(c, `${e.t.toFixed(1)} seconds`); } }
    if (e.k === 'out') clip({ kind: 'out', car: c.id, t: now, a: now - 6, b: now + 2.6, score: 70, title: 'Out of the race', sub: sub(c, `Lap ${lap(c)}`) });
    if (e.k === 'finish') clip({ kind: 'finish', car: c.id, t: now, a: now - 6.5, b: now + 3.2, score: 100, title: place(c) === 1 ? 'The win' : 'The finish', sub: sub(c, ord(place(c)) + ' at the flag') });
  };
  // who is ahead of whom, five times a second. A pass counts once it has held for a second and a half
  R.watch = now => {
    if (race.phase === 'race' && !race.free && now >= gap) { gap = now + .2; const calm = !race.neutral, idle = c => c.out || c.done || c.pit.on || c.speed < 14; for (const c of humans) for (const o of race.cars) if (o !== c) { const k = c.id + '>' + o.id, was = side.get(k), ahead = c.dist > o.dist, n = was && was.ahead === ahead ? was : { ahead, t: now, ok: !!was && calm && !idle(c) && !idle(o) && Math.abs(c.dist - o.dist) < 30, said: !was }; side.set(k, n); if (n.said || !ahead) continue; if (now - n.t > 1.5) { n.said = true; if (n.ok && !c.pit.on && !o.pit.on && !o.out) pass(c, o, n.t); } } }
    for (let i = open.length; i--;) if (now > open[i].b) close(open.splice(i, 1)[0]);
  };
  function pass(c, o, t) {
    if (open.some(q => q.kind === 'start' && q.car === c.id && t < q.b)) return; // part of the start
    const p = place(c), old = open.find(q => q.kind === 'pass' && q.car === c.id && t < q.b + 1), score = 40 + Math.max(0, 14 - p * 1.4);
    if (old) { old.b = Math.min(old.a + 13, t + 3); old.past.push(name(o)); old.score += 8; old.title = 'Up to ' + ord(p); old.sub = sub(c, `Past ${list([...new Set(old.past)])}, lap ${lap(c)}`); }
    else clip({ kind: 'pass', car: c.id, t, a: t - 4, b: t + 3, past: [name(o)], score, title: 'Up to ' + ord(p), sub: sub(c, `Past ${name(o)}, lap ${lap(c)}`) });
  }
  let frames = []; R.feed = rec => { frames = rec; };
  function close(o) { o.end?.(o); const f = frames.filter(q => q.t >= o.a - .1 && q.t <= o.b + .1); if (f.length < 20) return; o.frames = f; o.a = Math.max(o.a, f[0].t); o.b = Math.min(o.b, f.at(-1).t); o.t = Math.min(Math.max(o.t, o.a), o.b); delete o.end; delete o.who; R.clips.push(o); if (R.clips.length > 14) R.clips.splice(R.clips.indexOf(R.clips.reduce((a, b) => b.score < a.score ? b : a)), 1); }
  R.finish = () => { while (open.length) close(open.pop()); R.clips.sort((a, b) => a.a - b.a); if (!R.clips.length && frames.length > 20) { const b = frames.at(-1).t, a = Math.max(frames[0].t, b - 14); R.clips.push({ kind: 'last', car: humans[0]?.id, a, b, t: b, score: 1, title: 'Last moments', sub: '', frames }); } return R; };
  return R;
}

// the running order of the film: the best clips in the order they happened, two of them shown again slowly, and a closing card
export function cut(clips, star, max = 52) {
  const len = c => c.b - c.a, keep = []; let t = 0; clips = clips.filter((c, i) => c.kind !== 'pass' || !clips.some((d, j) => j > i && d.kind === 'pass' && d.car === c.car && d.title === c.title)); // a place won twice is shown once
  for (const c of [...clips].sort((a, b) => b.score - a.score)) {
    // seconds another clip already shows cost nothing, and a clip made mostly of them adds nothing; two contacts and two stops are enough
    const twin = Math.max(0, ...keep.map(k => Math.min(k.b, c.b) - Math.max(k.a, c.a))), more = len(c) - twin; if (more < len(c) * .4 || (c.kind === 'hit' || c.kind === 'pit') && keep.filter(k => k.kind === c.kind).length > 1) continue; if (!keep.length || t + more <= max) { keep.push(c); t += more; }
  }
  keep.sort((a, b) => a.a - b.a);
  const slow = new Set(keep.filter(c => c.kind === 'pass' || c.kind === 'hit').sort((a, b) => b.score - a.score).slice(0, 2)), shots = []; let end = -1e9, n = 0;
  for (const c of keep) {
    let a = c.a; if (a < end) { a = end; if (c.b - a < 2.5) { end = Math.max(end, c.b); const p = shots.at(-1); if (p && p.car === c.car && !p.tag) { p.b = Math.max(p.b, c.b); p.frames = c.frames[0].t <= p.a ? c.frames : [...p.frames.filter(f => f.t < c.frames[0].t), ...c.frames]; } continue; } } // two clips of the same seconds
    end = c.b; const s = { car: c.car, frames: c.frames, title: c.title, sub: c.sub, rate: 1, kind: c.kind };
    if (c.kind === 'start') { const m = Math.min(c.b, c.t + 3.4); shots.push({ ...s, a, b: m, cam: 'chase', fresh: 1 }); if (c.b - m > 1.5) shots.push({ ...s, a: m, b: c.b, cam: 'show' }); }
    else shots.push({ ...s, a, b: c.b, cam: c.kind === 'pit' ? 'chase' : c.kind === 'pass' && n++ % 2 ? 'chase' : 'show', fresh: 1 });
    if (slow.has(c)) { const x = Math.max(a, c.t - 1.8), y = Math.min(c.b, c.t + 1.4); if (y - x > 1.2) shots.push({ ...s, a: x, b: y, rate: .5, cam: 'heli', tag: 'Replay', fresh: 1 }); }
  }
  const z = shots.at(-1); if (z) shots.push({ ...z, car: star ?? z.car, a: Math.max(z.frames[0].t, z.b - 1.6), b: z.b, rate: .4, cam: 'low', card: 1, tag: '', fresh: 0 });
  let at = 0; for (const s of shots) { s.at = at; s.len = (s.b - s.a) / s.rate; at += s.len; } return { shots, len: at };
}
