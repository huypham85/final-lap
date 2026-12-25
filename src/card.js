// Everything drawn on a 2D canvas for keeping: the captions of the highlights film and the picture of the result
import { SITE } from './highlights.js'; import { COMP } from './tyres.js'; import { FLAG } from './flags.js'; import { outline } from './track.js';
const RED = '#e3202c', INK = '#f4f5f6', DIM = '#a7afb6', font = (px, w = 600, i = '') => `${i} ${w} ${px}px "Titillium Web", system-ui, sans-serif`;
const text = (g, s, x, y, px, w = 600, c = INK, al = 'left', i = '') => { g.font = font(px, w, i); g.fillStyle = c; g.textAlign = al; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); return g.measureText(s).width; };
const box = (g, x, y, w, h, c, r = 0) => { g.fillStyle = c; g.beginPath(); if (r) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); };
// three slanted bars and the name of the game; h is the height of the letters. Returns the width
function mark(g, x, y, h, al = 'left') { g.font = font(h * 1.38, 700, 'italic'); const w = g.measureText('FINAL LAP').width, b = h * .92, x0 = al === 'right' ? x - w - b * 1.45 : x; for (let i = 0; i < 3; i++) { const q = x0 + i * b * .42; g.fillStyle = RED; g.beginPath(); g.moveTo(q + h * .22, y - h); g.lineTo(q + h * .22 + b * .25, y - h); g.lineTo(q + b * .25, y); g.lineTo(q, y); g.fill(); } text(g, 'FINAL LAP', x0 + b * 1.45, y, h * 1.38, 700, INK, 'left', 'italic'); return w + b * 1.45; }
// the address of the game, in the bottom right corner
export function address(g, W, H, u) { g.font = font(25 * u, 700); const w = g.measureText(SITE).width + 40 * u, h = 46 * u, x = W - w - 40 * u, y = H - h - 36 * u; box(g, x, y, w, h, '#0b0d10e0', 4 * u); box(g, x, y, 5 * u, h, RED); text(g, SITE, x + 22 * u, y + 32 * u, 25 * u, 700); }

// captions of one moment of the film. t: seconds into the shot, o: { shot, venue, tag, done (0 to 1), head, line }
export function captions(g, W, H, o, t) {
  const u = Math.min(W / 1920, H / 1080) * 1.12, ease = k => 1 - (1 - Math.max(0, Math.min(1, k))) ** 3, s = o.shot; g.save();
  let q = g.createLinearGradient(0, 0, 0, 170 * u); q.addColorStop(0, '#000000a0'); q.addColorStop(1, '#00000000'); box(g, 0, 0, W, 170 * u, q); q = g.createLinearGradient(0, H - 300 * u, 0, H); q.addColorStop(0, '#00000000'); q.addColorStop(1, '#000000a8'); box(g, 0, H - 300 * u, W, 300 * u, q);
  const w = mark(g, 48 * u, 74 * u, 25 * u); text(g, o.venue, 48 * u + w + 26 * u, 74 * u, 27 * u, 400, '#e4e7ea');
  if (s.tag) { const k = .72 + .28 * Math.cos(t * 5); g.globalAlpha = k; box(g, W - 196 * u, 42 * u, 148 * u, 44 * u, RED, 3 * u); g.globalAlpha = 1; text(g, s.tag, W - 122 * u, 74 * u, 28 * u, 700, '#fff', 'center'); }
  if (s.card) { const k = ease(t / .7); g.globalAlpha = k; box(g, 0, 0, W, H, '#06070899'); const x = W / 2, y = H * .46 + (1 - k) * 30 * u; text(g, o.head, x, y, 132 * u, 700, INK, 'center', 'italic'); text(g, o.line, x, y + 62 * u, 40 * u, 400, '#d5dade', 'center'); box(g, x - 60 * u, y + 96 * u, 120 * u, 5 * u, RED); text(g, 'Play free in your browser', x, y + 168 * u, 34 * u, 600, INK, 'center'); g.globalAlpha = 1; address(g, W, H, u); }
  else { const k = s.fresh ? ease((t - .15) / .5) : 1, x = 48 * u - (1 - k) * 60 * u, y = H - 128 * u; g.globalAlpha = k; g.font = font(70 * u, 700, 'italic'); const tw = g.measureText(s.title).width; g.font = font(34 * u, 400); const sw = s.sub ? g.measureText(s.sub).width : 0, bw = Math.max(tw, sw) + 62 * u, bh = s.sub ? 134 * u : 92 * u; box(g, x, y - 74 * u + (s.sub ? 0 : 42 * u), bw, bh, '#0b0d10d8', 4 * u); box(g, x, y - 74 * u + (s.sub ? 0 : 42 * u), 8 * u, bh, RED); text(g, s.title, x + 32 * u, y - 8 * u + (s.sub ? 0 : 42 * u), 70 * u, 700, INK, 'left', 'italic'); if (s.sub) text(g, s.sub, x + 32 * u, y + 38 * u, 34 * u, 400, '#cfd5da'); g.globalAlpha = 1; address(g, W, H, u); }
  box(g, 0, H - 6 * u, W * o.done, 6 * u, RED); g.restore();
}

const picture = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
const cover = (g, src, W, H) => { const k = Math.max(W / src.width, H / src.height), w = src.width * k, h = src.height * k; g.drawImage(src, (W - w) / 2, (H - h) / 2, w, h); };
export const fill = cover;
// the result as a picture. d: { title, venue, line, rows: [{ me, col, name, tyres, time, note, best, fast }], hero }
export async function resultCard(d) {
  await Promise.all([700, 600, 400].map(w => document.fonts.load(`${w} 40px "Titillium Web"`)).concat(document.fonts.load('italic 700 40px "Titillium Web"')));
  const W = 1920, H = 1080, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); box(g, 0, 0, W, H, '#0b0d10'); if (d.hero) cover(g, d.hero, W, H);
  let q = g.createLinearGradient(0, 0, W, 0); q.addColorStop(0, '#07090bf7'); q.addColorStop(.46, '#07090bea'); q.addColorStop(.6, '#07090b50'); q.addColorStop(.7, '#07090b00'); box(g, 0, 0, W, H, q); q = g.createLinearGradient(0, H * .72, 0, H); q.addColorStop(0, '#07090b00'); q.addColorStop(1, '#07090bcc'); box(g, 0, H * .72, W, H * .28, q);
  mark(g, 72, 98, 27); let ts = 104; g.font = font(ts, 700, 'italic'); while (g.measureText(d.title).width > 880) g.font = font(ts -= 4, 700, 'italic'); text(g, d.title, 68, 214, ts, 700, INK, 'left', 'italic');
  const f = await picture('data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 30 20">${FLAG[d.venue.flag]}</svg>`)); if (f) { g.save(); g.beginPath(); g.roundRect(72, 243, 51, 34, 4); g.clip(); g.drawImage(f, 72, 243, 51, 34); g.restore(); } const vw = text(g, d.venue.name, 140, 272, 34, 700); text(g, d.line, 140 + vw + 22, 272, 30, 400, DIM);
  const n = d.rows.length, y0 = 344, rh = Math.min(58, (H - 60 - y0) / n), X = { p: 104, n: 146, ty: 500, t: 800, b: 958 }; for (const [s, x, al] of [['Team', X.n, 'left'], ['Tyres', X.ty, 'left'], ['Time', X.t, 'right'], ['Best lap', X.b, 'right']]) text(g, s, x, y0 - 16, 24, 400, DIM, al);
  d.rows.forEach((r, i) => { const y = y0 + i * rh, b = y + rh * .5 + 10; box(g, 60, y, 922, rh - 4, r.me ? '#f4f5f6' : i % 2 ? '#ffffff0d' : '#ffffff16', 3); const ink = r.me ? '#0b0c0e' : INK, dim = r.me ? '#3b4148' : '#d5dade'; text(g, String(i + 1), X.p, b, 30, 700, ink, 'center'); box(g, X.n - 14, y + 9, 6, rh - 22, r.col); text(g, r.name, X.n + 4, b, 29, 700, ink);
    r.tyres.forEach((k, j) => { const x = X.ty + 15 + j * 34, cy = y + rh / 2 - 2; g.beginPath(); g.arc(x, cy, 13, 0, 7); g.fillStyle = '#121417'; g.fill(); g.lineWidth = 3.2; g.strokeStyle = COMP[k].col; g.stroke(); text(g, k, x, cy + 6, 17, 700, '#fff', 'center'); }); const pw = r.note ? text(g, r.note, X.t, b, 21, 600, r.me ? '#c0141f' : '#ff7a72', 'right') + 12 : 0; text(g, r.time, X.t - pw, b, 28, 600, ink, 'right'); text(g, r.best, X.b, b, 28, r.fast ? 700 : 400, r.fast ? (r.me ? '#8a22e0' : '#c98bff') : dim, 'right'); });
  // the shape of the circuit
  { const { pts: P } = outline(d.venue.id), xs = P.map(p => p[0]), ys = P.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), e = Math.min(...ys), h = Math.max(...ys), k = Math.min(300 / (b - a), 200 / (h - e)), ox = W - 60 - (b - a) * k, oy = 70; g.beginPath(); P.forEach((p, i) => { const x = ox + (p[0] - a) * k, y = oy + (h - p[1]) * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 13; g.strokeStyle = '#07090ba0'; g.stroke(); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); }
  address(g, W, H, 1.15); return c;
}
