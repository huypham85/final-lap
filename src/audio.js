// Everything is synthesised: engines, tyres, spray, rain, wind, UI.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export function makeAudio(cfg) {
  let c = null, master, eng = [], n = {}, bus;
  const noiseBuf = () => { const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  const mk = (type, f, q, g) => { const s = c.createBufferSource(); s.buffer = mk.b; s.loop = true; s.start(0, Math.random() * 2); const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const ga = c.createGain(); ga.gain.value = g; s.connect(fl).connect(ga).connect(bus); return { fl, g: ga.gain }; };
  const engine = () => {
    const o = [[.5, .5, 'sawtooth'], [1, .55, 'sawtooth'], [1.005, .35, 'square'], [2, .3, 'sawtooth'], [3, .14, 'triangle']].map(([m, g, t]) => { const x = c.createOscillator(), a = c.createGain(); x.type = t; a.gain.value = g; x.connect(a); x.start(); return { x, a, m }; });
    const sh = c.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 2.6); } sh.curve = cv; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = .8; const pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 950; pk.gain.value = 5; pk.Q.value = 1.2; const g = c.createGain(); g.gain.value = 0; const pan = c.createStereoPanner(); o.forEach(k => k.a.connect(sh)); sh.connect(pk).connect(lp).connect(g).connect(pan).connect(bus); return { o, lp, g: g.gain, pan: pan.pan };
  };
  const set = (p, v, t = .03) => p.setTargetAtTime(v, c.currentTime, t);
  return {
    start() { if (c) { if (c.state === 'suspended') c.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; c = new AC(); master = c.createGain(); master.gain.value = 0; const comp = c.createDynamicsCompressor(); master.connect(comp).connect(c.destination); bus = c.createGain(); bus.connect(master); mk.b = noiseBuf(); eng = [0, 1, 2, 3].map(engine); n = { rain: mk('highpass', 2600, .3, .05), wind: mk('bandpass', 500, .5, 0), spray: mk('bandpass', 2400, .4, 0), skid: mk('bandpass', 1100, 2.2, 0), rough: mk('lowpass', 130, 1, 0) }; },
    update(list, on, sky = { rain: 1, wet: 1 }) { // list: [{rpm, thr, dist, pan, dop, speed, slip, rough, water, own}]
      if (!c) return; set(master.gain, cfg.volume / 100 * .8, .1); set(bus.gain, on, .12);
      eng.forEach((e, i) => { const d = list[i]; if (!d) return set(e.g, 0); const f = d.rpm / 60 * 1.5 * d.dop; e.o.forEach(k => set(k.x.frequency, clamp(f * k.m, 20, 9000), .015)); const near = 1 / (1 + (d.dist / 9) ** 1.35); set(e.lp.frequency, (500 + d.thr * 3600 + d.rpm * .16) * (.35 + .65 * near), .04); set(e.g, (.055 + .11 * d.thr) * near, .04); set(e.pan, clamp(d.pan, -.9, .9), .05); });
      const m = list[0]; if (!m) return; const v = clamp(m.speed / 85, 0, 1), near = 1 / (1 + (m.dist / 12) ** 1.3); set(n.wind.g, .16 * v * v * near); set(n.wind.fl.frequency, 300 + 900 * v); set(n.rain.g, .05 * sky.rain, .3); set(n.spray.g, .13 * sky.wet * v * (.4 + m.water) * near); set(n.skid.fl.frequency, 1100 - 260 * (1 - sky.wet)); set(n.skid.g, clamp((m.slip - 1.05) * (.16 + .2 * (1 - sky.wet)), 0, .15 + .12 * (1 - sky.wet)) * clamp(m.speed / 15, 0, 1) * near, .05); set(n.rough.g, m.rough * .9 * near, .03);
    },
    blip(f = 660, t = .05, g = .05, type = 'triangle') { if (!c || c.state !== 'running') return; const o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.value = f; a.gain.setValueAtTime(g * cfg.volume / 60, c.currentTime); a.gain.exponentialRampToValueAtTime(1e-4, c.currentTime + t); o.connect(a).connect(c.destination); o.start(); o.stop(c.currentTime + t); },
    thud(p) { if (!c || c.state !== 'running') return; const s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); s.buffer = mk.b; f.type = 'lowpass'; f.frequency.value = 420; a.gain.setValueAtTime(p * .9 * cfg.volume / 100, c.currentTime); a.gain.exponentialRampToValueAtTime(1e-4, c.currentTime + .28); s.connect(f).connect(a).connect(c.destination); s.start(0, Math.random() * 2, .3); },
  };
}
