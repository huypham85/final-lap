import { scansReady } from './render/scans.js';
import * as THREE from 'three';
import { makeTrack, mod } from './track.js'; import { DT } from './physics.js'; import { makeRace, fieldSkills, LEVELS, WEATHER, front, qualiTime } from './race.js'; import { dropBack } from './stewards.js'; import { makeVisits } from './visits.js'; import { makeTrophy } from './render/trophy.js'; import { bill, buy, carOf, newSeason, over, renew, settle as payOut, table, valid } from './season.js'; import { TEAMS } from './teams.js'; import { circuit } from './circuits.js';
import { SITE, cut, makeReel } from './highlights.js'; import { captions, resultCard } from './card.js'; import { canFilm, makeFilm, save as download } from './film.js'; import { needsWork } from './contact.js'; import { COLOURS, DESIGNS, VISORS } from './render/helmet.js'; import { cleanPaint } from './paint.js'; import { freeWorld, makeWorld, LAMP_GAP } from './render/world.js'; import { makeCarModel, poseCar, fitTyres, warmTyres, setEnv, setLook, wheelScreen, detail } from './render/car.js'; import { makePace, posePace } from './render/safety.js'; import { makeDebris, makeSpray, makeRain, makePost } from './render/fx.js';
import { COMP, gripLoss, treadOf, wearGrip, worn } from './tyres.js'; import { canBrake, makeInput } from './input.js'; import { makeAudio } from './audio.js'; import { makeUI, fmt } from './ui.js';

const DEF = { players: 1, team2: 1, dev1: 'kb', split: 'h', cam2: 0, team: 0, rivals: 10, level: 1, laps: 3, weather: 'heavy', time: 'night', tyre: 'auto', wear: 1, limits: 1, steerA: 1, tc: 1, abs: 1, brk: 1.2, bite: 2, brakeKey: 'KeyS', auto: 1, line: 0, sens: 3, rumble: 80, gfx: 'auto', fx: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1, volume: 70, cam: 0, track: 'hanoi', best: {}, sN: 6, sOwn: [], sLaps: 5, sLevel: 1, sQuali: 1, sSky: 'mix', sTime: 'real', quali: 1, damage: 2, safety: 1, stewards: 1, ...Object.fromEntries([1, 2].flatMap(n => [['num' + n, 0], ['hel' + n, 0], ['c1' + n, 0], ['c2' + n, 2], ['c3' + n, 1], ['vis' + n, 0]])) };
const visits = makeVisits(); const store = { get() { try { return JSON.parse(localStorage.getItem('vongcuoi') || '{}'); } catch { return {}; } }, set(v) { try { localStorage.setItem('vongcuoi', JSON.stringify(v)); } catch {} } };
const cfg = { ...DEF, ...store.get() }; if (!TEAMS[cfg.team]) cfg.team = 0; if (!TEAMS[cfg.team2]) cfg.team2 = 1; for (const n of [1, 2]) { const fix = (k, m) => { if (!(cfg[k + n] >= 0 && cfg[k + n] < m)) cfg[k + n] = 0; cfg[k + n] |= 0; }; fix('num', 100); fix('hel', DESIGNS.length); for (const k of ['c1', 'c2', 'c3']) fix(k, COLOURS.length); fix('vis', VISORS.length); cfg['paint' + n] = cleanPaint(cfg['paint' + n]); } if (!canBrake(String(cfg.brakeKey))) cfg.brakeKey = DEF.brakeKey; cfg.track = circuit(cfg.track).id; if (!Array.isArray(cfg.sOwn)) cfg.sOwn = []; if (cfg.sSky === 'change') cfg.sSky = 'mix'; if (typeof cfg.best !== 'object' || !cfg.best) cfg.best = {}; delete cfg.bests; if (cfg.hanoi) { cfg.best = { hanoi: cfg.hanoi, ...cfg.best }; delete cfg.hanoi; } if (!WEATHER.some(w => w[1] === cfg.weather)) cfg.weather = 'heavy';
// while a season round runs it brings its own settings; the player's stay in `own` and those are what gets saved
let own = null; const save = () => store.set({ ...cfg, ...own }), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

async function boot() {
  await Promise.all(['400', '600', '700', 'italic 700', '900'].map(w => document.fonts.load(`${w} 40px "Titillium Web"`, 'FINAL LAP 123'))).catch(() => {});
  await scansReady; await new Promise(r => setTimeout(r, 30));
  const canvas = document.getElementById('gl'); let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch { document.getElementById('loadT').textContent = 'This browser cannot open 3D graphics (WebGL 2). Turn on hardware acceleration or try Chrome.'; return; }
  renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  let T = makeTrack(cfg.track), W = makeWorld(T, renderer); const cam = new THREE.PerspectiveCamera(60, 1, .12, 1500), spray = makeSpray(), rain = makeRain(), junk = makeDebris(), post = makePost(renderer, W.scene, cam);
  const rRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }), move = () => { W.refl.add(spray.mesh, junk.mesh); W.scene.add(rain.mesh); W.U.uRefl.value = rRT.texture; post.main.scene = W.scene; }; move();
  const models = TEAMS.map((t, i) => { const m = makeCarModel(t, i === cfg.team ? 3072 : 2048); setEnv(m, W.env); m.visible = false; W.refl.add(m); return m; });
  // a second car of the same team: its own number and helmet, painted when somebody first picks it
  const twins = {}, twin = i => twins[i] ??= (() => { const t = TEAMS[i], m = makeCarModel({ ...t, num: t.num2, helmet: [...t.helmet].reverse() }, 2048); setEnv(m, W.env); W.refl.add(m); return m; })();
  const pace = makePace(); setEnv(pace, W.env); W.refl.add(pace);
  const input = makeInput(cfg), audio = makeAudio(cfg);
  // who is at the wheel: one or two of { car, no, dev, cam (name of the setting), eye, hud, told, wrongMsg }
  let players = [], race = null, state = 'menu', free = false, acc = 0, clock = 0, paused = false, view = null, rep = null, rec = [], lastT = performance.now(), doneT = 0, fade = 1, fadeTo = 0, shotT = 0;

  const ui = makeUI(cfg, TEAMS, {
    race: f => { if (PHONES ? !input.phones.ready() : two() && !input.connected) { audio.blip(220, .12); ui.menuNote(PHONES ? input.phones.help() : 'Two players need a gamepad. Connect one, press any button on it, then start again.'); } else loadTrack(() => startRace(f)); }, resume: () => { if (PHONES && !input.phones.ready()) return ui.pauseNote(input.phones.help()); paused = false; ui.pauseNote(''); ui.show('race'); }, restart: () => ui.inS ? 0 : race.q ? startSeg() : week ? go(week.grid) : startRace(free), quit: () => sea.run ? hub() : startMenu(), end: () => endSession(), next: () => nextSeg(), film: () => watch(), filmBack: () => leaveFilm(), record: () => shootFilm(), card: () => saveCard(),
    season: () => { if (!ui.S) ui.show('seasonNew'); else if (over(ui.S)) prize(); else hub(); }, seasonStart: rounds => { ui.S = newSeason({ rounds, laps: cfg.sLaps, level: cfg.sLevel, quali: cfg.sQuali, weather: cfg.sSky, time: cfg.sTime, players: two() ? [cfg.team, cfg.team2] : [cfg.team], teams: TEAMS.length }); keepSeason(); hub(); },
    seasonRace: () => { if (PHONES ? !input.phones.ready() : two() && !input.connected) { audio.blip(220, .12); ui.seasonNote(PHONES ? input.phones.help() : 'Two players need a gamepad. Connect one and press any button on it.'); } else loadTrack(() => startRace(false)); }, seasonBuy: (c, id) => { if (buy(ui.S, c, id)) { keepSeason(); audio.blip(940, .16, .08); ui.redraw(); } else audio.blip(220, .12); }, seasonPay: async () => { await sea.paid; if (ui.S?.last && ui.screen === 'result') ui.show('payday'); }, seasonNext: () => over(ui.S) ? prize() : hub(), seasonDrop: again => { ui.S = null; keepSeason(); home(again ? 'seasonNew' : 'menu'); }, quitSeason: () => home('menu'),
    change: k => { save(); if (/^(num|hel|c1|c2|c3|vis|paint)[12]$/.test(k)) { looks(); if (k[0] !== 'p') shotT = 0; return; } if (k === 'track') return pickTrack(); if (['team', 'team2', 'players', 'weather', 'rivals'].includes(k) && state === 'menu') startMenu(true); applyCfg(); },
  }, input, audio);
  if (PHONES) input.phones = (await import('../phone/drivers.js')).makePhones(cfg, input, ui, () => players, note => {
    if (state === 'race' && !paused && !done() && ui.screen === 'race') pause(note);
  });
  ui.initMap(T); ui.venue(T.venue, cfg.best);
  // --- the season: kept in the browser after every round and every purchase
  const sea = { run: false, paid: null }, SEA = 'finallap-season', keepSeason = () => { try { if (ui.S) localStorage.setItem(SEA, JSON.stringify(ui.S)); else localStorage.removeItem(SEA); } catch {} };
  try { const s = JSON.parse(localStorage.getItem(SEA)); if (valid(s, TEAMS.length)) { ui.S = s; if (renew(s)) keepSeason(); } } catch {}
  function borrow(o) { own ??= Object.fromEntries(['track', 'laps', 'level', 'quali', 'weather', 'time', 'team', 'team2', 'players', 'rivals'].map(k => [k, cfg[k]])); Object.assign(cfg, o); }
  // the screen before each round, on the circuit it is about
  function hub() { const S = ui.S, k = S.sky[S.at], me = S.cars.filter(c => c.who); borrow({ track: S.rounds[S.at], laps: S.laps, level: S.level, quali: S.quali, weather: k.weather, time: k.time, players: me.length, team: me[0].team, rivals: 11, ...(me[1] ? { team2: me[1].team } : {}) }); sea.run = ui.inS = true; ui.show('season'); loadTrack(() => { startMenu(true); ui.show('season'); }); }
  function home(screen) { sea.run = ui.inS = false; if (own) { Object.assign(cfg, own); own = null; save(); } ui.show(screen); loadTrack(() => { startMenu(true); ui.show(screen); }); }
  let cup = null; function putAway() { if (!cup) return; cup.removeFromParent(); cup.userData.free(); cup = null; }
  // the champion's car on the grid with the cup in front of it
  function prize() { startMenu(true, table(ui.S).map(c => [TEAMS[c.team], c.who])); cup = makeTrophy(`${ui.S.rounds.length} rounds`, W.day); const c = race.cars[0], cs = Math.cos(c.h), sn = Math.sin(c.h), f = 2.75, l = -1.35; cup.position.set(c.x + cs * f - sn * l, T.at(c.s).z || 0, -(c.y + sn * f + cs * l)); cup.rotation.y = c.h + .95; W.scene.add(cup); ui.show('champion'); shotT = 0; }
  // the flag: everybody finishes, then points and money are booked at once, so closing the page afterwards loses nothing
  async function book() { const S = ui.S, at = S.at; await bringHome(); if (!rep || ui.S !== S || S.at !== at) return; payOut(S, race.order().map(c => ({ i: (c.entry.base || c.entry).si, out: c.out, bill: bill(c) }))); keepSeason(); ui.resultNote(''); }
  // --- another circuit: the menu shows its name at once, then builds it
  let settle = 0; const loaded = () => T.venue.id === cfg.track;
  function pickTrack() { clearTimeout(settle); ui.venue(circuit(cfg.track), cfg.best); if (!loaded()) settle = setTimeout(() => loadTrack(), 60); }
  async function loadTrack(then) {
    clearTimeout(settle); if (!loaded()) { document.getElementById('loadT').textContent = 'Building ' + circuit(cfg.track).name; document.body.dataset.building = 1; await new Promise(r => setTimeout(r, 60)); swapTrack(); delete document.body.dataset.building; } then?.();
  }
  function swapTrack() {
    const own = [...models, ...Object.values(twins), pace]; own.forEach(m => m.removeFromParent()); spray.mesh.removeFromParent(); junk.mesh.removeFromParent(); rain.mesh.removeFromParent(); freeWorld(W);
    T = makeTrack(cfg.track); W = makeWorld(T, renderer); move(); own.forEach(m => { W.refl.add(m); setEnv(m, W.env); }); lit = null; ui.initMap(T); surveyPosts(); startMenu(true); ui.venue(T.venue, cfg.best); renderer.compile(W.scene, cam); lastT = performance.now();
  }
  const two = () => cfg.players === 2, done = () => players.every(p => p.car.done || p.car.out), playerOf = c => players.find(p => p.car === c), split = () => players.length > 1 && state === 'race' && !rep;
  const tell = (...a) => players.forEach(p => p.hud.msg(...a)), buzz = (p, ...a) => { if (PHONES && p?.dev === 'phone') return; if (p && (players.length < 2 || p.dev === 'pad')) input.rumble(...a); };
  input.onLost = () => { if (PHONES && !input.phones.usesPad()) return; if (state === 'race' && !paused && !done()) pause(players.length > 1 ? 'Gamepad disconnected. Reconnect it, then choose Resume.' : 'Gamepad disconnected. Reconnect it and choose Resume, or carry on with the keyboard.'); ui.controls(); };
  input.onFound = () => { ui.menuNote(''); if (paused) ui.pauseNote('Gamepad connected.'); ui.controls(); };
  function pause(n) { paused = true; input.stopRumble(); ui.pauseNote(n); ui.show('pause'); }
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'race' && !paused && !done()) pause(''); });

  // night or day: swap the world's light, what the cars mirror, and the exposure
  let lit = null; function daylight() { const on = cfg.time === 'day'; if (lit === on) return; lit = on; W.setDay(on); for (const m of [...models, ...Object.values(twins), pace]) setEnv(m, W.env); post.u.ex.value = on ? 1.14 : 1.5; post.u.ct.value = on ? .34 : 0; post.u.sa.value = on ? 1.16 : 1.05; post.u.vg.value = on ? .3 : .62; post.bloom.strength = on ? .12 : .3; }
  function applyCfg() { daylight(); for (const { car } of players) car[car.kept ? 'kept' : 'assist'] = { tc: cfg.tc, abs: cfg.abs, steer: cfg.steerA, auto: !!cfg.auto, brk: cfg.brk }; W.U.uLine.value = state === 'race' && cfg.line ? 1 : 0; resize(); }
  function setCars() { const used = new Set(); [...models, ...Object.values(twins)].forEach(m => m.visible = false); [...race.cars].sort((a, b) => (a.who || 0) - (b.who || 0)).forEach(c => { const i = TEAMS.indexOf(c.team); c.model = used.has(i) ? twin(i) : models[i]; used.add(i); c.model.visible = true; fitTyres(c.model, c.tyre.k); }); looks(); spray.clear(); junk.clear(); camS.init = false; }
  // each player's number and helmet; everyone else drives in team colours
  const lookOf = n => ({ num: cfg['num' + n] || 0, hel: cfg['hel' + n], c1: cfg['c1' + n], c2: cfg['c2' + n], c3: cfg['c3' + n], vis: cfg['vis' + n], paint: cfg['paint' + n] });
  function looks() { race.cars.forEach(c => { if (c.model) setLook(c.model, c.look ? lookOf(c.look) : null); }); }
  const rivals = () => two() ? cfg.rivals : Math.max(1, cfg.rivals), others = () => TEAMS.filter((_, i) => i !== cfg.team && !(two() && i === cfg.team2)).slice(0, rivals());
  // menu: the chosen car on pole with the rest of the grid lined up behind it
  function startMenu(keep, stars) { putAway();
    state = 'menu'; week = null; paused = false; rep = null; reel = null; film?.cancel(); film = null; saved = null; players = []; input.two = false; document.body.dataset.rep = 0; input.stopRumble();
    race = makeRace(T, { laps: 9, weather: cfg.weather === 'change' ? 'light' : cfg.weather, cars: (stars || [TEAMS[cfg.team], ...(two() ? [TEAMS[cfg.team2]] : []), ...others()].map((team, i) => [team, i < cfg.players ? i + 1 : 0])).map(([team, look]) => ({ team, skill: .8, box: TEAMS.indexOf(team), look })) }); race.cars.forEach(c => { c.prev = c.cur = null; }); setCars(); applyCfg(); if (!keep) { fade = 1; ui.show('menu'); shotT = 0; }
  }
  // a weekend: qualifying in one session or three, then the race on the grid it made
  let week = null, skip = 0;
  function startRace(f) {
    const mine = [cfg.team, ...(two() ? [cfg.team2] : [])].map((i, k) => ({ team: TEAMS[i], skill: null, box: i, who: k + 1, look: k + 1 })), foes = others(); let field = [...foes.map((team, i) => ({ team, skill: fieldSkills(LEVELS[cfg.level][1], foes.length)[i], box: TEAMS.indexOf(team) })), ...mine]; week = null; if (sea.run) { const S = ui.S, form = S.sky[S.at].form; field = table(S).map(c => ({ team: TEAMS[c.team], skill: c.who ? null : LEVELS[S.level][1] + form[S.cars.indexOf(c)], box: c.team, up: carOf(c), si: S.cars.indexOf(c), ...(c.who ? { who: c.who, look: c.who } : {}) })); if (!S.at) field.sort((a, b) => (a.who || 0) - (b.who || 0)); }
    if (f) return go(mine, true); if (!cfg.quali || field.length < 2) return go(field);
    // each rival has good days and bad ones; in a season they are part of the calendar
    if (!sea.run) foes.forEach((_, i) => { field[i].skill += (Math.random() - .5) * .04; }); const n = field.length, ko = cfg.quali === 2 && n >= 6, a = ko ? Math.max(1, Math.round(n * .27)) : 0;
    const sky = sea.run && ui.S.sky[ui.S.at].quali || cfg.weather, T0 = T.speedProfile(.8), w = sky === 'dry' ? 1.13 : sky === 'light' ? 1.07 : 1; let lap = 0; for (const v of T0) lap += T.ds / (v * w);
    week = { ko, lap, names: ko ? ['Q1', 'Q2', 'Q3'] : ['Qualifying'], cut: ko ? [a, a, 0] : [0], seg: 0, alive: field, out: [], times: new Map(field.map(e => [e, []])), drops: new Map(), grid: null, sky }; startSeg();
  }
  function startSeg() { const k = week.seg; week.shown = false; go([...week.alive.filter(e => e.skill == null), ...week.alive.filter(e => e.skill != null).map(e => ({ ...e, skill: LEVELS[cfg.level][1] + (e.skill - LEVELS[cfg.level][1]) * .45 + (Math.random() - .5) * .016, base: e }))], true, { name: week.names[k], len: qualiTime(week.lap, week.alive.length), cut: week.cut[k] }); }
  // the session is over: whoever is in the drop zone keeps that place on the grid
  function segOver() {
    const o = race.order().map(c => { const e = c.entry.base || c.entry; if (c.drop) week.drops.set(e, (week.drops.get(e) || 0) + c.drop); week.times.get(e)[week.seg] = c.qbest; return e; }), n = week.cut[week.seg], cut = n ? o.splice(-n) : []; week.out = [...cut, ...week.out]; week.alive = o; week.rows = [...o, ...week.out]; week.fresh = cut; if (week.seg === week.names.length - 1) week.grid = week.rows; if (week.grid) week.grid = week.rows = dropBack(week.rows, week.drops); week.shown = true; skip = 0;
  }
  function endSession() { paused = false; ui.show('race'); players.forEach(p => { p.car.done = true; }); skip = 1; doneT = -99; }
  function nextSeg() { if (week.grid) return go(week.grid); week.seg++; startSeg(); if (!players.length) skip = 1; }
  // rivals finish a session nobody is watching at many times the speed
  function hurry() { const t0 = performance.now(); while (!race.over && performance.now() - t0 < 24) for (let i = 0; i < 60 && !race.over; i++) race.step(DT); race.events.length = 0; race.cars.forEach(c => { c.prev = c.cur = null; }); acc = 0; }
  function go(cars, f, quali) { audio.start(); free = !!f; state = 'race'; paused = false; rep = null; rec = []; film?.cancel(); film = saved = null; doneT = 0; skip = 0; document.body.dataset.rep = 0; race = makeRace(T, { laps: quali ? 99 : cfg.laps, free, quali, damage: cfg.damage, safety: cfg.safety, luck: cfg.safety ? .4 : 0, wear: cfg.wear, limits: cfg.limits, stewards: cfg.stewards, tyre: cfg.tyre, weather: quali ? week.sky : cfg.weather, ...front(quali || free ? 99 : cfg.laps), cars });
    players = race.cars.filter(c => c.human).sort((a, b) => a.who - b.who).map((car, k) => { const i = car.who - 1; car.who = two() ? i + 1 : 0; return { car, no: i + 1, dev: two() ? (i ? (cfg.dev1 === 'kb' ? 'pad' : 'kb') : cfg.dev1) : '', cam: i ? 'cam2' : 'cam', eye: newEye(), hud: ui.huds[k], told: -9, wrongMsg: 0 }; }); reel = free ? null : makeReel(race, two()); input.two = two(); camS = players[0]?.eye || still; setCars(); applyCfg(); acc = 0; fade = 1; if (PHONES) input.phones.sync(); ui.initRace(race, players); ui.pauseNote(''); ui.show('race'); input.poll(.016, 0);
    if (quali) tell(quali.cut ? `${quali.name}: the last ${quali.cut} go out` : quali.name === 'Q3' ? 'Q3: fight for pole' : 'Qualifying: set your fastest lap', '', 4200); else if (race.rule) tell('Dry race: fit two different tyre compounds', '', 5000); }
  // pit wall radio: one call a lap, when a stop now is the quickest way home
  // on the last lap the flag comes before the pits, so nobody is told to stop any more
  const lastLap = c => !free && c.lapT.length >= race.laps - 1, lastStop = c => lastLap(c) || !free && c.lapT.length === race.laps - 2 && race.pitLate(c);
  const padD = p => PHONES && p.dev === 'phone' ? 'Pit' : (p.dev || input.device) === 'pad' ? 'D-pad ↑' : 'F'; function radio(pl) { const c = pl.car, p = c.pit; if (free || lastLap(c) || c.done || c.out || p.on || p.want || c.lapT.length === pl.told || c.dist < 0) return; const r = T.rel(c.s); if (r > -2600 && r < -500 && Math.floor(clock * 2) !== pl.n) { pl.n = Math.floor(clock * 2); const a = race.advise(c); if (a.stop === 0) { pl.told = c.lapT.length; pl.hud.msg(`Pit this lap for ${COMP[a.to].name}s? Press ${padD(pl)}`, 'call', 5200); audio.blip(620, .12, .07); } } }

  // the engineer calls out worn tyres twice a set, with what they cost: at 30% left, and when they are about to go
  function tyreCall(pl) { const c = pl.car, y = c.tyre, left = treadOf(y); if (!cfg.wear || c.done || c.pit.on) return; const n = left <= .04 ? 2 : left < .3 ? 1 : 0; if (n <= (y.told || 0)) return; y.told = n; const cost = Math.max(1, Math.round(gripLoss(wearGrip(worn(y))) * race.lapRef)), pit = c.pit.want || lastLap(c) ? '' : `. Pit: ${padD(pl)}`; pl.hud.msg(n > 1 ? `${c.dmg ? 'No tread left, a tyre may burst' : `No tread left, ${cost} s a lap slower`}${pit}` : `Tyres at 30%, ${cost} s a lap slower${pit}`, 'warn', 5000); audio.blip(n > 1 ? 260 : 330, .16, .08, 'square'); }

  // --- pose: what the renderer needs, same shape live and in replay
  const rise = s => T.over ? { el: T.hAt(s), sl: (T.hAt(s + 1.6) - T.hAt(s - 1.6)) / 3.2 } : { el: 0, sl: 0 }, snap = c => ({ ...rise(c.s), x: c.x, y: c.y, h: c.h, vx: c.vx, vy: c.vy, st: c.steer, sp: [...c.spinA], p: c.body.p, r: c.body.r, hv: c.body.h, v: c.speed, rpm: c.rpm, thr: c.throttle, brk: c.brake, s: c.s, d: c.d, wat: Math.max(c.waterAt[2], c.waterAt[3]), slip: Math.max(...c.slip), rough: c.surf.filter(k => k === 1).length * .25 + c.surf.filter(k => k === 2).length * .16, ax: c.ax, ay: c.ay, id: c.id, model: c.model, z: c.z, tr: c.tr, tp: c.tp, gone: c.gone, dm: c.dmg && { wing: [...c.dmg.wing], rear: c.dmg.rear, sus: [...c.dmg.sus], flat: [...c.dmg.flat] }, ty: c.tyre.k, sv: c.svc ? clamp(c.svc.a / c.svc.dur, .001, .999) : 0, tf: c.svc ? c.svc.from : c.tyre.k, tt: c.svc && c.svc.k ? c.tyre.k : c.pit.to || c.tyre.k, bx: c.pit.on && !c.pit.served && c.pit.to && T.pit.boxAt(c.box) - T.rel(c.s) < 175 && !race.queue(c) || c.svc ? c.box : -1 });
  const mix = (a, b, t) => { const o = { ...b }; for (const k of ['x', 'y', 'st', 'p', 'r', 'hv', 'v', 'rpm', 'thr', 'vx', 'vy', 'ax', 'ay', 'z', 'tr', 'tp', 'el', 'sl']) o[k] = lerp(a[k], b[k], t); o.h = a.h + wrap(b.h - a.h) * t; o.sp = a.sp.map((s, i) => { let d = b.sp[i] - s; if (d < -3000) d += 6283.18530718; return s + d * t; }); return o; };
  function springs(c, dt) { const b = c.body, tp = clamp(c.ax * .0013, -.03, .02), tr = clamp(c.ay * .0013, -.035, .035), rough = c.surf.reduce((a, k) => a + (k === 1 ? 1 : k === 2 ? .7 : 0), 0) / 4 * clamp(c.speed / 25, 0, 1); b.vp += ((tp - b.p) * 420 - b.vp * 26) * dt + (Math.random() - .5) * rough * .05; b.vr += ((tr - b.r) * 420 - b.vr * 26) * dt + (Math.random() - .5) * rough * .06; b.p += b.vp * dt; b.r += b.vr * dt; b.h = -Math.min(.022, c.speed * c.speed * 3.2e-6) + (Math.random() - .5) * rough * .008; }

  // --- cameras
  const newEye = () => ({ init: false, h: 0, look: new THREE.Vector3(), fov: 60, vel: new THREE.Vector3(), prev: new THREE.Vector3(), right: new THREE.Vector3(1, 0, 0), tv: -1, cut: 0, mode: '' }), still = newEye(); let camS = still; // camS: the eye being drawn
  // trackside cameras, and which of them can see each 10 m of road without a wall in between
  let posts, sees; function surveyPosts() { posts = []; for (let s = 40; s < T.length - 30; s += 85) { if (Math.abs(mod(s - T.startS - 6 + T.length / 2, T.length) - T.length / 2) < 25) continue; let k = 0; for (let j = -30; j < 60; j += 6) k += T.K[Math.floor(mod(s + j, T.length) / T.ds)]; const q = k > 0 ? -1 : 1, p = T.at(s, q * (T.edge(s, q) - .5)); posts.push({ x: p.x, y: 2.2 + (posts.length % 3) * 1.5 + p.z, z: -p.y, s }); }
    const onRoad = (x, y) => { for (let i = 0; i < T.n; i += 3) if ((x - T.X[i]) ** 2 + (y - T.Y[i]) ** 2 < Math.min(T.wall[0][i], T.wall[1][i]) ** 2) return true; return false; };
    sees = []; for (let b = 0; b * 10 < T.length; b++) { const c = T.at(b * 10); sees.push(posts.map(p => { const dx = p.x - c.x, dy = -p.z - c.y, d = Math.hypot(dx, dy); if (d > 170) return 0; const n = Math.ceil(d / 5); for (let i = 1; i < n; i++) if (!onRoad(c.x + dx * i / n, c.y + dy * i / n)) return 0; return d; })); } }
  surveyPosts();
  function pickPost(s) { const now = sees[Math.floor(mod(s, T.length) / 10) % sees.length], soon = sees[Math.floor(mod(s + 50, T.length) / 10) % sees.length]; let bi = -1, bs = 1e9; now.forEach((d, i) => { if (!d) return; const ahead = mod(posts[i].s - s + T.length / 2, T.length) - T.length / 2, sc = (soon[i] ? 0 : 200) + Math.abs(ahead - 70) + (ahead < -15 ? 120 : 0); if (sc < bs) { bs = sc; bi = i; } }); return bi; }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function tvCam(p, o, dt, rich, mode) {
    camS.cut -= dt; const seen = camS.tv >= 0 && sees[Math.floor(mod(p.s, T.length) / 10) % sees.length][camS.tv], past = camS.tv >= 0 && mod(p.s - posts[camS.tv].s + T.length / 2, T.length) - T.length / 2 > 45;
    if (camS.tv < 0 || !seen || (past && camS.cut <= 0)) { const n = pickPost(p.s); if (n >= 0 && n !== camS.tv) { camS.tv = n; camS.cut = 1.8; camS.init = false; camS.shot = rich ? (camS.n = (camS.n || 0) + 1) % 4 : 0; } }
    if (mode === 'heli') camS.shot = 2; if (mode === 'low') camS.shot = 3;
    // frame both cars only while they are close; otherwise stay on the one being followed
    let tx = p.x, ty = p.y, half = 5.4; if (o) { const gap = Math.hypot(o.x - p.x, o.y - p.y), w = .5 * (1 - sm(9, 24, gap)); tx = lerp(p.x, o.x, w); ty = lerp(p.y, o.y, w); half += gap * w; }
    if (camS.shot === 3) { const b = p.h; return { pos: V(p.x + Math.cos(b) * 5.5 - Math.sin(b) * 3.2, .75, -(p.y + Math.sin(b) * 5.5 + Math.cos(b) * 3.2)), look: V(p.x, .55, -p.y), fov: 50, hard: 1 }; }
    if (camS.shot === 2) { const b = p.h; return { pos: V(tx - Math.cos(b) * 16, 21, -(ty - Math.sin(b) * 16) + 13), look: V(tx, 0, -ty), fov: 40 }; }
    const c = posts[Math.max(0, camS.tv)], d = Math.hypot(c.x - tx, c.z + ty); return { pos: V(c.x, c.y, c.z), look: V(tx, .55, -ty), fov: clamp(2 * Math.atan(half / d) * 57.3, 7, 58), tv: 1, fixed: 1 };
  }
  // slow beauty shots around the parked car: [angle, distance, height, look height, look ahead, fov, drift]
  const SHOTS = [[-.62, 6.1, 1.05, .55, .2, 36, .16], [.5, 4.7, .55, .5, .9, 40, -.12], [-2.45, 6.4, 1.5, .5, -.3, 36, .14], [-1.35, 5.2, .72, .5, 0, 40, .1]];
  const CLOSE = { head: [.62, .74, 1.44, .83, .06, 32, .45], nose: [.62, 3.1, 1.25, .45, 1.2, 36, .3] }; // the driver screen looks at the helmet, or at the number on the nose
  // the paint shop walks round to the part being painted: angle, distance, height, height and place it looks at, lens, drift
  const PART = { all: [.8, 7.4, 2.1, .42, .1, 36, .3], nose: [.42, 3.5, 1.45, .4, 1.75, 34, .2], fwing: [.5, 3.1, 1.15, .2, 2.3, 36, .2], pods: [1.25, 4.1, 1.15, .4, -.1, 36, .16], cover: [1.72, 4.1, 1.5, .66, -.75, 34, .16], rwing: [2.5, 3.6, 1.45, .72, -2.0, 34, .2], mirrors: [.72, 1.9, 1.2, .74, .45, 32, .2], halo: [.75, 2.3, 1.62, .84, .15, 32, .25], floor: [1.45, 3.5, .62, .15, -.6, 36, .12], arms: [.62, 2.6, .95, .34, 1.75, 34, .16], rims: [1.3, 2.7, .62, .34, 1.45, 34, .16], tyres: [1.12, 2.9, .7, .34, 1.45, 36, .2] }, ONE = ['driver', 'paint', 'mixer'], eye0 = { v: null, id: 0 };
  function menuCam(p, dt) { shotT += dt; if (ui.screen === 'paint' || ui.screen === 'mixer') { const want = PART[ui.part()] || PART.all, v = eye0.v && eye0.id === ui.drv && cfg.fx ? eye0.v.map((q, i) => q + (want[i] - q) * (1 - Math.exp(-dt * 5))) : [...want], [a, d, h, lh, la, fov, dr] = v; eye0.v = v; eye0.id = ui.drv; const A = p.h - a + (cfg.fx ? Math.sin(shotT * .35) * dr : 0), cs = Math.cos(p.h), sn = Math.sin(p.h), w = innerWidth < innerHeight ? 1.7 : 1; return { pos: V(p.x + cs * la + Math.cos(A) * d * w, h, -(p.y + sn * la + Math.sin(A) * d * w)), look: V(p.x + cs * la, lh, -(p.y + sn * la)), fov, tv: 1 }; } eye0.v = null; if (ui.screen === 'driver') { const [a, d, h, lh, la, fov, dr] = CLOSE[ui.close()], A = p.h + a + (cfg.fx ? Math.sin(shotT * .5) * dr : 0), cs = Math.cos(p.h), sn = Math.sin(p.h); return { pos: V(p.x + cs * la + Math.cos(A) * d, h, -(p.y + sn * la + Math.sin(A) * d)), look: V(p.x + cs * la, lh, -(p.y + sn * la)), fov, tv: 1 }; } if (cup) { const A = p.h - .62 + (cfg.fx ? Math.sin(shotT * .22) * .09 : 0), w = innerWidth < innerHeight ? 1.6 : 1; return { pos: V(p.x + Math.cos(A) * 6.1 * w, 1.3, -(p.y + Math.sin(A) * 6.1 * w)), look: V(p.x + Math.cos(p.h) * .5, .8, -(p.y + Math.sin(p.h) * .5)), fov: 40, hard: 1, tv: 1 }; } const n = Math.floor(shotT / 11), k = shotT / 11 - n, [a, d, h, lh, la, fov, dr] = SHOTS[n % SHOTS.length], A = p.h + a + dr * (cfg.fx ? k - .5 : 0) * 1.6, cs = Math.cos(p.h), sn = Math.sin(p.h); if (k * 11 < dt) camS.init = false; const w = innerWidth / innerHeight; return { pos: V(p.x + Math.cos(A) * d * (w < 1 ? 1.7 : 1), h, -(p.y + Math.sin(A) * d * (w < 1 ? 1.7 : 1))), look: V(p.x + cs * la, lh, -(p.y + sn * la)), fov, hard: 1, tv: 1 }; }
  function camera(p, o, dt, mode, back, car) {
    if (camS.mode !== mode) { camS.mode = mode; camS.init = false; camS.tv = -1; camS.cut = 0; camS.shot = 0; }
    const sh = cfg.fx ? sm(35, 90, p.v) * .004 + p.rough * .035 + (car?.hit || 0) * .05 : 0, r = () => (Math.random() - .5) * sh; let g;
    if (mode === 'menu') g = menuCam(p, dt);
    else if (mode === 'tv' || mode === 'show' || mode === 'heli' || mode === 'low') g = tvCam(p, o, dt, mode !== 'tv', mode); else if (mode === 'poster') { const q = p.d > 0 ? -1 : 1, cs = Math.cos(p.h), sn = Math.sin(p.h); g = { pos: V(p.x + cs * 5.9 - sn * 3.5 * q, 1, -(p.y + sn * 5.9 + cs * 3.5 * q)), look: V(p.x + cs * .25, .52, -(p.y + sn * .25)), fov: 44, hard: 1, tv: 1, shift: q > 0 ? .29 : .16 }; }
    // the stop itself: a camera on the pit wall side, across the nose
    else if (mode === 'chase' && p.sv) { const cs = Math.cos(p.h), sn = Math.sin(p.h), a = 5.9 - p.sv * .8, l = -4.7 * T.pit.side; if (!camS.box) camS.init = false; camS.box = true; g = { pos: V(p.x + cs * a - sn * l, 2.05, -(p.y + sn * a + cs * l)), look: V(p.x + cs * .1, .55, -(p.y + sn * .1)), fov: 50, hard: 1, tv: 1 }; }
    else if (mode === 'pod') { camS.g = lerp(camS.init ? camS.g || 0 : 0, cfg.fx && !back ? clamp(-p.ax / 45, -.35, 1) : 0, 1 - Math.exp(-dt * 11)); const h = p.h + (back ? Math.PI : 0), cs = Math.cos(p.h), sn = Math.sin(p.h), f = (back ? -1.0 : -.2) + camS.g * .13; g = { pos: V(p.x + cs * f, 1.2 + p.hv - camS.g * .035, -(p.y + sn * f)), look: V(p.x + Math.cos(h) * 14 + cs * f, back ? .3 : -.9 - camS.g * .75, -(p.y + Math.sin(h) * 14 + sn * f)), fov: 72 + 9 * sm(20, 90, p.v) - 3 * Math.max(0, camS.g), hard: 1, roll: -p.r * .7 }; }
    else { if (camS.box) { camS.box = false; camS.init = false; } const vh = p.v > 4 ? Math.atan2(p.vy, p.vx) : p.h, rev = p.v > 4 && Math.cos(vh - p.h) < 0; const th = p.h + (rev ? 0 : clamp(wrap(vh - p.h), -.6, .6) * .55); if (!camS.init) camS.h = th; camS.h += wrap(th - camS.h) * (1 - Math.exp(-dt * 9)); const h = camS.h + (back ? Math.PI : 0), D = 5.9 + clamp((camS.ax = camS.init ? camS.ax + (p.ax - camS.ax) * (1 - Math.exp(-dt * 3.5)) : p.ax) * .03, -.95, .3), cs = Math.cos(h), sn = Math.sin(h); g = { pos: V(p.x - cs * D, 1.95, -(p.y - sn * D)), look: V(p.x + cs * 6, .75, -(p.y + sn * 6)), fov: 60 + 16 * sm(15, 92, p.v), hard: 1 }; }
    if (p.el) { g.look.y += p.el; if (!g.fixed) g.pos.y += p.el; }
    if (split()) g.fov *= cam.aspect > 2.3 ? .74 : cam.aspect < 1.1 ? 1.12 : 1; // half a screen: wide and low, or tall
    const k = camS.init ? 1 - Math.exp(-dt * (g.tv ? 45 : 30)) : 1; camS.look.lerp(g.look, g.hard ? 1 : k); camS.fov += (g.fov - camS.fov) * (camS.init ? 1 - Math.exp(-dt * 7) : 1);
    cam.position.copy(g.pos); cam.position.y += r(); cam.position.x += r() * .6; cam.up.set(0, 1, 0); cam.lookAt(camS.look); if (g.roll) cam.rotateZ(g.roll); if (cfg.fx && !g.tv && mode !== 'menu') { const q = clock, a = (mode === 'pod' ? .0026 : .0017) * sm(20, 92, p.v); cam.rotateX(a * (Math.sin(q * 33.1) * .6 + Math.sin(q * 51.7 + 1) * .5 + Math.sin(q * 19.3 + 2) * .5)); cam.rotateZ(a * .7 * (Math.sin(q * 27.7) + Math.sin(q * 41.3 + 3) * .6)); }
    if (Math.abs(cam.fov - camS.fov) > .01) { cam.fov = camS.fov; cam.updateProjectionMatrix(); }
    if (!camS.init) camS.prev.copy(cam.position); camS.vel.copy(cam.position).sub(camS.prev).divideScalar(Math.max(dt, .004)); if (camS.vel.length() > 130) camS.vel.set(0, 0, 0); camS.prev.copy(cam.position); camS.init = true; cam.updateMatrixWorld(); return g;
  }

  // --- spray thrown by each car
  const scNow = () => { const N = race.neutral, k = N?.car, b = DT - acc; return k ? { x: k.x - k.vx * b, y: k.y - k.vy * b, vx: k.vx, vy: k.vy, h: k.h, v: k.speed, s: k.s, ...rise(k.s), in: N.phase !== 'on', id: 'sc', wat: .6 } : null; }, scAt = (a, b, t) => { if (!a.sc || !b?.sc) return a.sc; const k = clamp((t - a.t) / Math.max(.001, b.t - a.t), 0, 1), l = (p, q) => p + (q - p) * k; return { ...a.sc, x: l(a.sc.x, b.sc.x), y: l(a.sc.y, b.sc.y), v: l(a.sc.v, b.sc.v), h: a.sc.h + Math.atan2(Math.sin(b.sc.h - a.sc.h), Math.cos(b.sc.h - a.sc.h)) * k }; };
  const debt = {}; const RN = () => Math.random() - .5;
  function throwSpray(p, dt, own, red, wet) {
    const v = p.v, e = sm(7, 60, v) * (.45 + .75 * p.wat) * sm(.08, .85, wet); if (e < .01) return; const cs = Math.cos(p.h), sn = Math.sin(p.h), L = W.lampOf(p.s), put = (lx, ly, y, f, side, up, life, size, al, drop) => { const x = p.x + cs * lx - sn * ly, yy = p.y + sn * lx + cs * ly, ax = p.vx * f - sn * side, ay = p.vy * f + cs * side; spray.emit(x, y + (p.el || 0), -yy, ax, up, -ay, clock - Math.random() * dt, life, size, L, al, own, drop, red && lx < -2 && !drop); };
    const D = debt[p.id] ??= [0, 0, 0]; const far = Math.min(...(players.length ? players.map(q => q.eye) : [camS]).map(e => Math.hypot(p.x - e.prev.x, p.y + e.prev.z))); if (far > 170) return; const q = (low ? .55 : 1) * (far > 90 ? .3 : far > 45 ? .6 : 1) * (race.cars.length > 5 && !own ? .7 : 1); D[0] += dt * 150 * e * q; D[1] += dt * 120 * e * q; D[2] += dt * 300 * e * q;
    for (; D[0] > 1; D[0]--) { const s = Math.random() < .5 ? 1 : -1; put(-2.15, s * (.75 + RN() * .3), .3 + Math.random() * .3, .5 + RN() * .16, s * (.6 + Math.random() * 2.2), 2 + Math.random() * 4.4 * e, 1.1 + Math.random() * .9, .8 + .5 * e, .9 * e); }
    for (; D[1] > 1; D[1]--) { const c = Math.random(); if (c < .55) put(-2.6, RN() * .7, .4, .55 + RN() * .1, RN() * 1.2, 4 + Math.random() * 5 * e, 1.2 + Math.random(), .9 + .5 * e, .85 * e); else { const s = c < .78 ? 1 : -1; put(1.5, s * .98, .2, .72, s * (1.4 + Math.random() * 1.6), 1 + Math.random() * 1.6, .55 + Math.random() * .4, .32, .65 * e); } }
    for (; D[2] > 1; D[2]--) { const f = Math.random() < .35, s = Math.random() < .5 ? 1 : -1; put(f ? 1.7 : -1.95, s * .85, .12 + Math.random() * .3, .5 + Math.random() * .35, s * (1 + Math.random() * 3.4), 1.5 + Math.random() * 5.5, .35 + Math.random() * .4, .012 + Math.random() * .014, .8, true); }
  }

  // --- size and automatic quality
  let rainOn = true, rainN = 18000;
  function weatherLook({ rain: r, wet }) {
    W.U.uWet.value = W.HN.treeU.wet.value = wet; W.U.uRain.value = r; const h = (.35 + .65 * Math.max(r, wet * .5)) * (W.day ? .62 : 1); W.sky3(sm(0, .45, Math.max(r, wet * .3))); W.U.uFogD.value = .0052 * h; W.scene.fog.density = .0048 * h; W.glow.material.uniforms.haze.value = h; W.beamU.k.value = .25 + .75 * Math.max(r, wet * .4);
    rainOn = r > .02; rain.u.I.value = .55 + .45 * r; rain.mesh.geometry.setDrawRange(0, 2 * Math.round(rainN / 2 * r));
  }
  let scale = 1, low = false, ft = 16, slowN = 0, fastN = 0;
  function resize() { low = cfg.gfx === 'low'; const S = split(), W2 = innerWidth, H2 = innerHeight, w = S && cfg.split === 'v' ? Math.floor(W2 / 2) : W2, h = S && cfg.split === 'h' ? Math.floor(H2 / 2) : H2, cap = low ? .8 : cfg.gfx === 'high' ? Math.min(devicePixelRatio, 2) : Math.min(devicePixelRatio, 1.5) * scale; renderer.setPixelRatio(cap); renderer.setSize(W2, H2, false); document.body.dataset.split = S ? cfg.split : ''; post.comp.setPixelRatio(cap); post.comp.setSize(w, h); post.setSamples(low ? 0 : 4); const k = cap * (low ? .4 : .5); rRT.setSize(Math.max(8, w * k | 0), Math.max(8, h * k | 0)); W.U.uRes.value.set(Math.floor(w * cap), Math.floor(h * cap)); cam.aspect = w / h; cam.updateProjectionMatrix(); post.u.asp.value = w / h; W.glow.material.uniforms.h.value = h * cap; rainN = low ? 8000 : 18000; }
  addEventListener('resize', resize);
  function autoQ(ms) { if (cfg.gfx !== 'auto' || document.hidden || !document.hasFocus() || ms > 100) return; ft += (ms - ft) * .05; if (ft > 19.5) { fastN = 0; if (++slowN > 70 && scale > .5) { scale = Math.max(.5, scale - .12); slowN = 0; ft = 16; resize(); } } else { slowN = 0; } }

  const record = () => cfg.best[T.venue.id]?.[race.weather];
  function handle(ev) {
    for (const e of ev) { if (!rep) reel?.event(e, clock);
      const p = playerOf(e.c), msg = p?.hud.msg, c = p?.car;
      if (e.k === 'light' && state === 'race') audio.blip(420, .16, .1, 'square'); if (e.k === 'go' && state === 'race') { audio.blip(840, .5, .1, 'square'); if (!PHONES || input.phones.usesPad()) input.rumble(.7, .7); }
      if (e.k === 'hit' && !rep && (p || playerOf(e.o))) { audio.thud(e.p); buzz(p, 1, 1); if (e.o) buzz(playerOf(e.o), 1, 1); }
      if (e.k === 'crash') { const v = e.c, near = Math.min(...players.map(q => Math.hypot(e.x - q.eye.prev.x, e.y + q.eye.prev.z))), b = [e.x, e.y, v.vx, v.vy, Math.min(1, e.d), v.team.base]; if (near < 260) { junk.burst(...b, W.lampOf(v.s)); audio.crunch(Math.min(1, e.d), near); } if (rec.length) (rec[rec.length - 1].ev ||= []).push([...b, W.lampOf(v.s)]); if (p) damageCall(p, e); }
      if (e.k === 'burst' && state === 'race') { audio.thud(.7); if (p) { damageCall(p, e); buzz(p, 1, 1); } else if (!race.q && players.some(q => !q.car.done && !q.car.out)) tell(`Burst tyre for ${e.c.team.name}`, '', 2600); }
      if (e.k === 'out' && state === 'race') { if (p) { p.hud.msg('Out of the race', 'warn', 5000); if (done()) doneT = clock; buzz(p, 1, 1); } else if (!race.q) tell(`${e.c.team.name} is out${e.why === 'Engine' ? ', engine failure' : ''}`, '', 2600); if (ui.screen === 'result') ui.result(race); }
      if (state === 'race' && !done()) {
        if (e.k === 'sc') { tell(e.again ? 'Safety car stays out' : 'Safety car. No overtaking', 'call', 4200); audio.blip(700, .14, .09, 'square'); }
        if (e.k === 'vsc') { tell('Virtual safety car. Speed limited, no overtaking', 'call', 4200); audio.blip(700, .14, .09, 'square'); }
        if (e.k === 'scout') players.forEach(q => { if (!q.car.pit.on && !q.car.pit.want && !q.car.done && !q.car.out && !lastLap(q.car) && race.advise(q.car).stop != null) q.hud.msg(`A stop costs less now. Pit: ${padD(q)}`, 'call', 5200); });
        if (e.k === 'sclast') tell('Safety car in at the end of this lap', 'call', 4200); if (e.k === 'vscend') tell('Virtual safety car ending', 'call', 3600);
        if (e.k === 'scin') players.forEach(q => q.hud.msg(race.order().find(o => !o.out) === q.car ? 'You set the pace. Green at the line' : 'Restart. No overtaking before the line', 'call', 4600));
        if (e.k === 'green' && !e.end) { tell('Green flag', 'good', 2600); audio.blip(940, .35, .1, 'square'); }
      }
      if (e.k === 'sky' && state === 'race' && !done()) tell(e.up ? 'Rain is starting' : 'Rain is easing', '', 3000);
      if (e.k === 'finish' && ui.screen === 'result') ui.result(race);
      if (e.k === 'fia') { if (ui.screen === 'result') ui.result(race); else if (state === 'race') players.forEach(q => { if (q.hud.fia(race, e, q.car)) audio.blip(e.stage === 'noted' ? 620 : e.q.verdict === 'pen' && e.q.by === q.car ? 300 : 780, .16, .08, 'square'); }); }
      if (e.k === 'pen' && state === 'race') for (const q of players) if (q.car !== e.c) q.hud.pen(e);
      if (!p) continue;
      if (e.k === 'bad') { msg('Track limits: this lap will not count', 'warn', 3200); audio.blip(330, .12, .08, 'square'); }
      if (e.k === 'lap' && race.q) { const b0 = record(); if (!e.bad && (!b0 || e.t < b0)) { cfg.best = { ...cfg.best, [T.venue.id]: { ...cfg.best[T.venue.id], [race.weather]: e.t } }; save(); } msg(e.bad ? 'Lap time deleted' : `P${race.order().indexOf(c) + 1}  ${fmt(e.t)}`, e.bad ? 'warn' : e.fastest ? 'good' : '', 3600); if (c.done) doneT = clock; continue; }
      if (e.k === 'lap') { const b0 = record(), pb = !b0 || e.t < b0; if (pb) { cfg.best = { ...cfg.best, [T.venue.id]: { ...cfg.best[T.venue.id], [race.weather]: e.t } }; save(); } if (!c.done) { if (!free && c.lapT.length === race.laps - 1) msg('Final lap', '', 2600); else msg(pb ? (players.length > 1 ? 'Best lap yet ' : 'Personal best ') + fmt(e.t) : fmt(e.t), pb ? 'good' : ''); } }
      if (e.k === 'pitin') msg(c.pit.auto ? 'Pit entry, driving is automatic' : 'Pit entry, limiter at 80', '', 2600);
      if (e.k === 'box' && c.svc) { audio.gun(.18); audio.gun(.3); audio.gun(c.svc.dur + c.svc.work - .55); audio.gun(c.svc.dur + c.svc.work - .42); buzz(p, .4, .8); }
      if (e.k === 'go4') { msg(`${e.t.toFixed(1)} s, ${COMP[c.tyre.k].name} tyres on`, 'good', race.q ? 1500 : 3000); audio.blip(940, .25, .1, 'square'); }
      if (e.k === 'pitmiss' && !c.done) msg(free || race.laps - c.lapT.length - (T.rel(c.s) < 0 ? 1 : 0) > 1 ? 'Missed the pit entry. Pit next lap' : 'Missed the pit entry', 'warn', 3200);
      if (e.k === 'pitout' && !e.stop && !c.done) msg('No stop made', 'warn', 2200);
      if (e.k === 'rejoin') { c.prev = c.cur = snap(c); p.eye.init = false; p.hud.blink(); msg('Out lap. The clock starts at the line', '', 3200); }
      if (e.k === 'flag') { doneT = clock; msg('Time is up', '', 3400); }
      if (e.k === 'limit') { msg(e.n < 3 ? `Track limits: warning ${e.n} of 3` : 'Track limits: last warning, next is +5 s', 'warn', 3200); audio.blip(330, .12, .08, 'square'); }
      if (e.k === 'giveback') { msg('No overtaking. Give the place back', 'warn', 6000); audio.blip(330, .2, .09, 'square'); }
      if (e.k === 'pen') msg(`${e.why}: +${e.t} s`, 'warn', 4000);
      if (e.k === 'finish') { doneT = clock; const w = race.order().indexOf(c); msg(w ? 'You finished ' + ui.ord(w + 1) : 'You won', w ? '' : 'good', 3400); buzz(p, .5, .5); }
    }
  }
  // what broke, said once for each part
  function damageCall(p, e) { const d = p.car.dmg, w = Math.max(...d.wing), pit = p.car.pit.want || free || lastLap(p.car) ? '' : `. Pit: ${padD(p)}`, n = p.car.out ? '' : d.flat.some(f => f) ? 'Puncture' + pit : w > .85 ? 'Front wing gone' + pit : w > .3 ? 'Front wing damaged' + (needsWork(p.car) ? pit : '') : d.rear > .4 ? 'Rear wing damaged' + pit : Math.max(...d.sus) > .3 ? 'Suspension bent' : d.floor > .3 ? 'Floor damaged' : ''; if (n && n !== p.car.said) { p.car.said = n; p.hud.msg(n, 'warn', 4200); } }
  function showResult() { if (sea.run) sea.paid = Promise.resolve().then(book); ui.result(race); ui.show('result'); rep = cut(reel.finish().clips, best().id); document.body.dataset.rep = 1; camS = players[0].eye; cue(0); resize(); }

  // --- the highlights: the film plays behind the result, on its own with captions, and into a file
  let reel = null, film = null, saved = null; const sheet = document.getElementById('film'), ink = sheet.getContext('2d');
  function cue(k) { const s = rep.shots[k]; rep.k = k; rep.t = s.a; rep.F = s.frames; rep.i = 0; while (rep.i < rep.F.length - 2 && rep.F[rep.i + 1].t <= s.a) rep.i++; spray.clear(); junk.clear(); camS.mode = ''; camS.box = false; fade = k && !s.fresh ? 0 : .85; }
  ui.taping = () => film ? 'Stop recording' : saved ? 'Save video again' : 'Save video';
  const filming = () => rep && ui.screen === 'film', best = () => race.order().find(playerOf), blurb = () => { const o = race.order(), w = cfg.weather === 'dry' ? 'Dry' : cfg.weather === 'change' ? 'Changing weather' : 'Rain'; return `${cfg.laps} ${cfg.laps > 1 ? 'laps' : 'lap'}, ${w.toLowerCase()}, ${cfg.time === 'day' ? 'daytime' : 'night'}, ${o.length} cars`; };
  function info() { const s = rep.shots[rep.k], c = best(), n = race.order().indexOf(c) + 1, lap = c.lapT.length ? Math.min(...c.lapT) : 0; return { shot: s, venue: `${T.venue.name}. Race highlights`, done: Math.min(1, (s.at + (rep.t - s.a) / s.rate) / rep.len), head: ui.headline(race), line: `${T.venue.name}${c.out ? '' : `, ${ui.ord(n)} of ${race.cars.length}`}${lap ? `, best lap ${fmt(lap)}` : ''}` }; }
  const again = () => { rep.over = false; camS.n = 0; cue(0); };
  function watch() { ui.show('film'); ui.filmNote(canFilm() ? '' : 'This browser cannot record video. Try the latest Chrome, Edge, Safari or Firefox.'); again(); }
  function leaveFilm() { film?.cancel(); film = null; ui.show('result'); ui.focus(1); }
  function shootFilm() {
    if (film) { film.cancel(); film = null; ui.filmNote('Recording stopped'); ui.redraw(); return; } if (saved) { download(...saved); return; }
    const { width, height } = renderer.domElement; try { film = makeFilm({ big: height >= 1000 && width >= 1700 && scale === 1, sound: audio.stream(), ready(b, ext) { film = null; saved = [b, `final-lap-${T.venue.id}-highlights.${ext}`]; download(...saved); ui.filmNote(`Saved to your downloads: ${saved[1]}, ${Math.max(1, Math.round(b.size / 1048576))} MB`); ui.redraw(); }, failed() { film = null; ui.filmNote('The browser could not record this. Try again, or use Chrome or Edge.'); ui.redraw(); } }); } catch { film = null; ui.filmNote('The browser could not start recording.'); return; }
    ui.filmNote(`Recording ${Math.round(rep.len)} seconds. Keep this tab open.`); ui.redraw(); again();
  }
  // after each picture: captions over the screen, and the same picture into the film
  function screenFilm() {
    const show = filming(); sheet.hidden = !show; if (!show) return; const i = info(), t = (rep.t - i.shot.a) / i.shot.rate, k = Math.min(devicePixelRatio || 1, 2), w = Math.round(innerWidth * k), h = Math.round(innerHeight * k);
    if (sheet.width !== w || sheet.height !== h) { sheet.width = w; sheet.height = h; } else ink.clearRect(0, 0, w, h); captions(ink, w, h, i, t); if (film) film.frame(renderer.domElement, i, t);
  }
  // a still of the player's car as it takes the flag, seen from the front, drawn between two frames of the film
  let still1 = false; function hero() { const keep = rep, eye = { ...camS }, clip = keep.shots.findLast(s => s.kind === 'finish' && !s.tag) || keep.shots.findLast(s => !s.tag), f0 = fade, id = best().id; if (!clip) return null; const at = clip.kind === 'finish' ? clip.b - 3 : clip.a + (clip.b - clip.a) * .4, c = document.createElement('canvas'); rep = { shots: [{ ...clip, car: id, a: at, b: at + 9, rate: 1, cam: 'poster' }], len: 9 }; still1 = true; cue(0); fade = 0; try { step(.0001, 16); c.width = renderer.domElement.width; c.height = renderer.domElement.height; c.getContext('2d').drawImage(renderer.domElement, 0, 0); } finally { still1 = false; rep = keep; Object.assign(camS, eye); camS.init = false; fade = f0; cam.clearViewOffset(); step(.0001, 16); } return c; }
  // cars still on their last lap bring it home first, so the picture has everybody's time
  async function bringHome() { const left = () => race.cars.some(c => !c.done && !c.out); if (!left()) return; ui.resultNote('Waiting for the others to finish'); for (let n = 0; n < 150 * 240 && left();) { const t0 = performance.now(); while (performance.now() - t0 < 40 && left() && n < 150 * 240) { race.step(DT); n++; } await new Promise(r => setTimeout(r, 0)); if (!rep) return; } race.cars.forEach(c => { c.prev = c.cur = null; }); handle(race.events.splice(0)); ui.result(race); }
  let busy = false; async function saveCard() { if (busy) return; busy = true; try { await bringHome(); if (rep) await makeCard(); } finally { busy = false; } }
  async function makeCard() { const rows = ui.rows(race); try { const c = await resultCard({ title: ui.headline(race), venue: T.venue, line: blurb(), rows, hero: hero() }); c.toBlob(b => { if (b) { download(b, `final-lap-${T.venue.id}-result.png`); ui.resultNote('Picture saved to your downloads'); } }, 'image/png'); } catch (e) { console.error(e); ui.resultNote('The picture could not be made'); } }

    function frame(now) {
    requestAnimationFrame(frame); step(Math.max(.001, Math.min(.05, (now - lastT) / 1000)), now - lastT); lastT = now;
  }
  function step(dt, ms) {
    if (state === 'race' && !paused && ui.screen === 'race') visits.play(dt);
    autoQ(ms); const I = input.poll(dt, players.find(p => PHONES ? !p.dev || p.dev === 'kb' : p.dev !== 'pad')?.car.speed || 0), own = p => PHONES && p.dev === 'phone' ? I.phones.driver(p.no) : p.dev === 'pad' ? I.gp : p.dev ? I.kb : I;
    if (PHONES) I.phones.poll(race);
    if (state === 'race' && ui.screen === 'race') {
      if (I.ev.has('pause') && !done()) pause(''); else for (const p of players) {
        const c = p.car, { ev } = own(p), live = !c.done && !c.out;
        if (ev.has('camera')) { cfg[p.cam] = (cfg[p.cam] + 1) % 3; save(); p.hud.msg(['Chase', 'Onboard', 'Trackside'][cfg[p.cam]], '', 1100); }
        if (ev.has('reset') && live && race.phase === 'race') { if (free && !race.q) { race.reset(c); c.prev = null; p.eye.init = false; } else p.hud.msg('Only in free practice. Reverse out and drive on', '', 2200); } // in a session that counts nobody gets lifted back
        if (ev.has('gup')) c.ctl.up = true; if (ev.has('gdown')) c.ctl.down = true;
        if (ev.has('pit') && live && !c.pit.on && !c.pit.want && lastStop(c)) { p.hud.msg(lastLap(c) ? 'Last lap. The flag comes before the pits' : 'Too late to pit. The next lap is the last', '', 2600); audio.blip(330, .1); }
        else if (ev.has('pit') && live && !c.pit.on) { c.pit.want = !c.pit.want; p.hud.msg(!c.pit.want ? 'Staying out' : race.pitLate(c) ? 'Too late to pit now. Pit next lap' : 'Pit at the end of this lap', '', 1800); audio.blip(c.pit.want ? 780 : 440, .08); }
        if ((ev.has('tyre') || ev.has('tyreB')) && live && !(c.pit.on && c.pit.served)) { const o = ['auto', ...Object.keys(COMP)], n = o[(o.indexOf(c.pit.next) + (ev.has('tyre') ? 1 : o.length - 1)) % o.length]; c.pit.next = n; if (c.pit.on) c.pit.to = race.nextFor(c); audio.blip(560, .04, .04); }
      }
    } else { const s = ui.screen; ui.nav(I.ev); if (s !== ui.screen) { I.ev.clear(); I.kb.ev.clear(); I.gp.ev.clear(); } }
    if (!paused) for (const p of players) if (!p.car.done && !p.car.out) { const { steer, throttle, brake, boost } = own(p); Object.assign(p.car.ctl, { steer, throttle, brake, boost }); }
    if (race.q && !paused && (skip || !players.length)) { hurry(); if (race.over && !week.shown) { segOver(); ui.quali(week, players); ui.show('quali'); } }
    if (!paused && state === 'menu') { clock += dt; cup?.userData.step(dt); race.cars.forEach(c => { if (!c.cur) c.prev = c.cur = snap(c); }); }
    else if (!paused) {
      clock += dt; if (!skip && !race.over) acc += dt;
      while (acc >= DT) { acc -= DT; const last = acc < DT; if (last) race.cars.forEach(c => { c.prev = snap(c); }); race.step(DT); race.cars.forEach(c => { springs(c, DT); if (last) c.cur = snap(c); }); }
      handle(race.events.splice(0)); if (state === 'race') { players.forEach(radio); players.forEach(tyreCall); }
    }
    let P = race.cars.map(c => c.cur ? mix(c.prev || c.cur, c.cur, clamp(acc / DT, 0, 1)) : snap(c));
    if (state === 'race' && !paused && !rep && !race.free && !race.q && reel) { if (!rec.length || clock - rec[rec.length - 1].t > .03) rec.push({ t: clock, P, sky: race.sky, sc: scNow(), li: race.lights }); while (rec[0].t < clock - 40) rec.shift(); reel.feed(rec); reel.watch(clock); }
    let sky = race.sky;
    if (rep) { rep.t += dt * rep.shots[rep.k].rate; if (rep.t >= rep.shots[rep.k].b) { if (rep.k < rep.shots.length - 1) cue(rep.k + 1); else { film?.stop(); cue(0); } } const F = rep.F; while (rep.i < F.length - 2 && F[rep.i + 1].t < rep.t) { rep.i++; F[rep.i].ev?.forEach(e => { junk.burst(...e); if (filming()) audio.crunch(e[4], Math.hypot(e[0] - cam.position.x, e[1] + cam.position.z)); }); } const a = F[rep.i], b = F[rep.i + 1]; sky = a.sky; P = a.P.map((x, k) => mix(x, b.P[k], clamp((rep.t - a.t) / Math.max(.001, b.t - a.t), 0, 1))); }
    weatherLook(sky);
    // the safety car, live or from the recording
    const N = race.neutral, sc = rep ? scAt(rep.F[rep.i], rep.F[rep.i + 1], rep.t) : scNow(), li = rep ? rep.F[rep.i].li || 0 : race.lights, seen = rep ? dt * rep.shots[rep.k].rate : dt; pace.visible = !!sc; if (sc) { posePace(pace, sc, clock, paused ? .0001 : dt, W.lampOf(sc.s), -(sc.s - T.startS) / LAMP_GAP * Math.PI / 4, W.day); if (!paused) throwSpray(sc, seen, 0, false, sky.wet); }
    // each car once
    const menu = state === 'menu'; P.forEach((p, i) => { p.model.visible = !p.gone; if (p.gone) return; fitTyres(p.model, p.ty); p.on = poseCar(p.model, { z: p.z + p.el, tr: p.tr, tp: p.tp + p.sl, dm: p.dm, x: p.x, y: p.y, h: p.h, steer: p.st, spin: p.sp, pitch: p.p, roll: p.r, heave: p.hv, v: p.v, sv: p.sv }, clock + i * .13, sky.wet, W.lampOf(p.s), menu ? clock * .035 : -(p.s - T.startS) / LAMP_GAP * Math.PI / 4, W.day); if (!paused && !menu) throwSpray(p, seen, 1 + players.findIndex(q => q.car.id === p.id), p.on, sky.wet); });
    if (!paused) { if (!menu) for (const p of P) if (!p.gone && (p.dm?.flat.some(f => f) || p.dm && Math.max(...p.dm.wing) > .4 && Math.max(...p.dm.wing) < .9) && p.v > 14 && Math.random() < dt * 24) junk.sparks(p.x + Math.cos(p.h) * (p.dm.flat[2] || p.dm.flat[3] ? -1.7 : 2.4), p.y + Math.sin(p.h) * (p.dm.flat[2] || p.dm.flat[3] ? -1.7 : 2.4), p.vx, p.vy, 3); junk.update(seen); } W.flags(race.hazard.map(c => c.s), clock, N && N.phase !== 'line');
    spray.flush(); spray.u.t.value = rain.u.t.value = clock; W.U.uTime.value = clock % 1000; W.HN.tick(clock); W.HN.waveU.t.value = W.HN.treeU.t.value = clock % 1000; W.lights.forEach((m, i) => m.color.setRGB(i < li ? 12 : .02, i < li ? .5 : .003, .003)); fade += (fadeTo - fade) * (1 - Math.exp(-dt * 5));
    const pits = P.filter(p => p.bx >= 0).sort((a, b) => a.sv - b.sv).map(p => ({ t: p.bx, sv: p.sv, from: p.tf, to: p.tt, of: p.model })), ears = [];
    // then once for each half of the screen; the replay and the menu follow a single car
    const lead = race.order()[0], star = rep && players.find(p => p.car.id === rep.shots[rep.k].car), eyes = menu || !players.length ? [{ car: menu ? race.cars[ONE.includes(ui.screen) ? Math.min(ui.drv, cfg.players) - 1 : 0] : lead, eye: still, dev: '', cam: 'cam' }] : rep ? [{ ...(star || players[0]), eye: players[0].eye }] : players;
    eyes.forEach((v, n) => {
      camS = v.eye; const mode = menu ? 'menu' : rep ? rep.shots[rep.k].cam : v.car.done || v.car.out && v.car.stopT > 1.5 || !v.hud ? 'tv' : ['chase', 'pod', 'tv'][cfg[v.cam]], fi = P.findIndex(p => p.id === (v.car.gone && !rep ? lead : v.car).id), foc = P[fi]; let oth = null, od = 1e9; for (const p of P) if (p !== foc) { const d = Math.hypot(p.x - foc.x, p.y - foc.y); if (d < od) { od = d; oth = p; } }
      const g = camera(foc, oth, dt, mode, !menu && own(v).back && !rep && !paused, v.car);
      if (menu && innerWidth / innerHeight > 1.15) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * .17, 0, innerWidth, innerHeight); else if (still1) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * g.shift, 0, innerWidth, innerHeight); else if (cam.view?.enabled) cam.clearViewOffset();
      const at = cam.position, near = P.filter(p => !p.gone).map(p => [Math.hypot(p.x - at.x, p.y + at.z), p]).sort((a, b) => a[0] - b[0]);
      W.crowd.userData.watch(near.map(q => q[1])); W.pit.update(pits, paused || n ? 0 : dt, at, sky.wet); { const zoom = Math.tan(cam.fov * Math.PI / 360) / .577; for (const [d, p] of near) detail(p.model, d * zoom < 24); }
      // the road shader lights and shades the five cars nearest the camera
      lev = foc.el || 0; W.U.uLev.value = lev; const lit5 = (sc ? [...near, [Math.hypot(sc.x - at.x, sc.y + at.z), sc]].sort((a, b) => a[0] - b[0]) : near).filter(q => Math.abs(q[1].el - lev) < 3); for (let i = 0; i < 5; i++) { const p = lit5[i]?.[1]; if (p) { W.U.uCar.value[i].set(p.x, -p.y, Math.cos(p.h), Math.sin(p.h)); W.U.uTail.value[i].set(p.x - Math.cos(p.h) * 2.9, -(p.y - Math.sin(p.h) * 2.9), p.on ? 1 : .03, 0); } else { W.U.uCar.value[i].set(1e5, 1e5, 1, 0); W.U.uTail.value[i].set(1e5, 1e5, 0, 0); } } W.U.uSc.value = sc ? lit5.slice(0, 5).findIndex(q => q[1] === sc) : -1; W.U.uAmb.value = sc ? pace.userData.L.uA.value + pace.userData.L.uB.value : 0;
      W.sun(foc.x, -foc.y, lev); W.tunnel(foc.s); if (mode === 'pod') { const c = v.car, o = race.order(); wheelScreen(foc.model, { gear: c.gear < 0 ? 'R' : c.gear, speed: foc.v * 3.6, rpm: clamp((foc.rpm - 6000) / 5600, 0, 1), lap: race.free ? c.lapT.length + 1 : race.lapOf(c), laps: race.free || race.q ? 0 : race.laps, pos: o.indexOf(c) + 1, of: race.free ? 0 : o.length, time: race.q && c.outLap && !c.done ? 'OUT LAP' : c.lapStart0 && race.phase !== 'grid' ? fmt(race.t - c.lapStart, 1) : '0:00.0', best: c.lapT.length ? fmt(Math.min(...c.lapT)) : '–', batt: c.batt }); }
      spray.u.me.value = fi < 0 ? 1 : 1 + players.findIndex(q => q.car === v.car); spray.u.own.value = mode === 'chase' ? .42 : mode === 'pod' ? .4 : 1; rain.u.cv.value.copy(g.tv ? V(0, 0, 0) : camS.vel); W.HN.far.position.set(at.x, 0, at.z); W.sky.position.set(at.x, 0, at.z);
      const m = post.u; m.t.value = clock % 1000; m.blur.value = cfg.fx && !g.tv && !menu ? (mode === 'show' ? .01 : .065) * sm(30, 95, foc.v) : 0; m.drops.value = menu ? 0 : (mode === 'pod' ? .9 : mode === 'chase' ? .28 : .35) * sky.rain; m.fade.value = paused ? .25 : fade;
      camS.right.set(1, 0, 0).applyQuaternion(cam.quaternion); ears.push({ at: at.clone(), right: camS.right, tv: g.tv, mode, fi }); part = n; draw();
    });
    // sound follows the cameras: with two of them each engine is heard from the nearer one, player 1 on the left
    const duo = ears.length > 1, au = P.map((p, i) => { let o = null; ears.forEach((e, n) => { const mine = i === e.fi, d = V(p.x, .5, -p.y).sub(e.at), l = Math.max(d.length(), .1), rv = e.tv ? (d.x * p.vx - d.z * p.vy) / l : 0, dist = Math.max(0, l - (e.mode === 'chase' && mine ? 6 : 0)); if (o && !mine && (o.own || o.dist <= dist)) return; o = { own: mine, dist, pan: (mine && !e.tv ? 0 : d.dot(e.right) / l * .9) * (duo ? .5 : 1) + (duo ? n * .7 - .35 : 0), dop: 1 / (1 + clamp(rv / 340, -.4, .4)) }; }); return { ...o, rpm: p.rpm, thr: p.thr, speed: p.v, slip: p.slip, rough: p.rough, water: p.wat }; }).sort((a, b) => b.own - a.own || a.dist - b.dist);
    screenFilm(); audio.update(menu ? [] : au, paused ? 0 : menu || rep && !filming() ? .3 : 1, sky);
    if (state !== 'race') return;
    for (const p of players) {
      const c = p.car; if (!race.q && !c.out && !c.done && race.hazard.length && race.hazard.some(o => mod(o.s - c.s, T.length) < 420) && clock > (p.yel || 0)) { p.yel = clock + 25; p.hud.msg('Yellow flag: car stopped ahead', 'call', 3200); }
      if (!paused && !c.done) { const v = sm(4, 30, c.speed), k = c.surf.filter(x => x).length / 4 * v; const lock = Math.max(0, ...c.kap.map(x => -x)) > .16 && c.brake > .2 ? 1 : 0, spin = clamp((Math.max(c.slip[2], c.slip[3]) - 1.1) * .4, 0, .6) * v; const s = Math.max(k * .55, c.hit), w = Math.max(spin, c.absOn * .35, k * .3, .05 * c.throttle, .22 * c.brake * v); if (s + w > .04) buzz(p, s, w, Math.max(c.absOn * .5, lock * .7, .25 * c.brake * v), Math.max(c.tcOn * .35, spin)); }
      p.hud.hud(race, c, record()); if (c.wrong > 1.2 && !c.done && !c.out && clock > p.wrongMsg) { p.hud.msg('Wrong way', 'warn', 700); p.wrongMsg = clock + .5; }
    }
    if (race.q) { if (players.length && done() && !skip && !paused && clock - doneT > 3) { skip = 1; if (!race.over) tell('The others finish their laps', '', 9000); } }
    else if (done() && !rep && rec.length > 30 && clock - doneT > (players.every(p => p.car.done) ? 4 : 7) && ui.screen === 'race') showResult();
  }
  // the half being drawn: 0 is the top or the left one
  let part = 0, lev = 0; // lev: how high the road is under the car we follow
  function draw() { const S = split(), W2 = innerWidth, H2 = innerHeight; if (S && cfg.split === 'v') { const w = Math.floor(W2 / 2), x = part ? W2 - w : 0; renderer.setViewport(x, 0, w, H2); renderer.setScissor(x, 0, w, H2); } else if (S) { const h = Math.floor(H2 / 2), y = part ? 0 : H2 - h; renderer.setViewport(0, y, W2, h); renderer.setScissor(0, y, W2, h); } else renderer.setViewport(0, 0, W2, H2); renderer.setScissorTest(S); paint(); }
  function paint() { renderer.shadowMap.needsUpdate = false; W.road.visible = W.ground.visible = rain.mesh.visible = false; W.noRefl.forEach(m => m.visible = false); W.refl.scale.y = -1; W.refl.position.y = 2 * lev; W.refl.updateMatrixWorld(true); renderer.setRenderTarget(rRT); renderer.clear(); renderer.render(W.scene, cam); renderer.setRenderTarget(null); W.refl.scale.y = 1; W.refl.position.y = 0; W.refl.updateMatrixWorld(true); W.noRefl.forEach(m => m.visible = true); W.road.visible = W.ground.visible = true; rain.mesh.visible = rainOn; W.key.castShadow = !low; renderer.shadowMap.needsUpdate = !low; post.comp.render(); }
  warmTyres(); startMenu(); resize(); step(.016, 16); renderer.compile(W.scene, cam); requestAnimationFrame(t => { lastT = t; frame(t); });
  window.__vc = { draw, get sees() { return sees; }, get posts() { return posts; }, get T() { return T; }, get W() { return W; }, loadTrack, get camS() { return camS; }, resume() { paused = false; ui.show('race'); }, get clock() { return clock; }, get week() { return week; }, junk, looks,  get race() { return race; }, get me() { return players[0]?.car; }, get players() { return players; }, cfg, ui, cam, renderer, step, startRace, get scale() { return scale; }, get ft() { return ft; }, showResult, get rep() { return rep; }, get reel() { return reel; }, hero, saveCard, blurb, input, post, spray };
}
boot().catch(e => { console.error(e); document.getElementById('loadT').textContent = 'The game could not load: ' + e.message; });
