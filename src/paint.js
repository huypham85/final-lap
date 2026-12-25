// A player's own paint: which pattern and colours every part of the car wears, and the colours of the tyres and rims.
// Plain data that goes into the saved settings; render/paint.js turns it into pixels. A colour is '#rrggbb', or '' for the team's own.
export const PARTS = [
  { id: 'nose', name: 'Nose' }, { id: 'fwing', name: 'Front wing' }, { id: 'pods', name: 'Sidepods' }, { id: 'cover', name: 'Engine cover' }, { id: 'rwing', name: 'Rear wing' },
  { id: 'mirrors', name: 'Mirrors' }, { id: 'halo', name: 'Halo', bare: 1 }, { id: 'floor', name: 'Floor', bare: 1 }, { id: 'arms', name: 'Suspension', bare: 1 }]; // bare: black carbon until somebody paints it
// n: how many colours it takes. The order is the number the shader knows it by, so new ones go at the end
export const PATTERNS = [{ name: 'Team', n: 0 }, { name: 'Plain', n: 1 }, { name: 'Fade', n: 2 }, { name: 'Long fade', n: 2 }, { name: 'Sunset', n: 3 }, { name: 'Two-tone', n: 3 }, { name: 'Centre stripe', n: 3 }, { name: 'Diagonals', n: 3 }, { name: 'Chevrons', n: 3 }, { name: 'Pinstripes', n: 2 }, { name: 'Chequers', n: 2 }, { name: 'Hexagons', n: 3 }, { name: 'Halftone', n: 2 }, { name: 'Camo', n: 3 }, { name: 'Tiger', n: 2 }, { name: 'Waves', n: 3 }, { name: 'Shards', n: 3 }, { name: 'Stars', n: 2 }, { name: 'Lightning', n: 3 }, { name: 'Speckle', n: 3 }, { name: 'Flames', n: 3 }, { name: 'Tinted carbon', n: 1 }];
// rough, metal, coat, coatRough of the lacquer; the first keeps the team's
export const FINISHES = [{ name: 'Team' }, { name: 'Gloss', m: [.3, .05, 1, .06] }, { name: 'Satin', m: [.5, .1, .3, .35] }, { name: 'Matte', m: [.82, 0, 0, .5] }, { name: 'Metallic', m: [.34, .62, 1, .08] }, { name: 'Chrome', m: [.12, .96, .6, .05] }];
export const PALETTE = [['White', '#f4f4f2'], ['Silver', '#a9aeb3'], ['Grey', '#55595e'], ['Black', '#0c0d0f'], ['Maroon', '#5e0a14'], ['Red', '#c8101c'], ['Coral', '#ff5a4a'], ['Orange', '#f26000'], ['Papaya', '#ff8a1f'], ['Gold', '#b8923a'], ['Yellow', '#ffd000'], ['Lime', '#9ad21a'], ['Neon green', '#39ff14'], ['Green', '#00693e'], ['Mint', '#8ff0c4'], ['Teal', '#00a896'], ['Cyan', '#00d5ff'], ['Sky', '#3fa9ff'], ['Blue', '#0b3fb8'], ['Navy', '#0a1738'], ['Purple', '#5a1fa8'], ['Lilac', '#b79cff'], ['Magenta', '#e0148c'], ['Pink', '#ff8fc8'], ['Sand', '#d9c7a0'], ['Brown', '#5b3a22']];
const HEX = /^#[0-9a-f]{6}$/, int = (v, n) => Number.isInteger(v) && v >= 0 && v < n ? v : 0, col = v => typeof v === 'string' && HEX.test(v) ? v : '';
export const plainPaint = () => ({ parts: Object.fromEntries(PARTS.map(p => [p.id, { p: 0, c: ['', '', ''] }])), fin: 0, ink: '', rim: '', ring: '', mark: '', wall: '', tread: '' });
// whatever was saved, made safe to draw
export function cleanPaint(o) {
  const out = plainPaint(); if (!o || typeof o !== 'object') return out; for (const { id } of PARTS) { const q = o.parts?.[id]; if (q) out.parts[id] = { p: int(q.p, PATTERNS.length), c: [0, 1, 2].map(i => col(q.c?.[i])) }; }
  out.fin = int(o.fin, FINISHES.length); for (const k of ['ink', 'rim', 'ring', 'mark', 'wall', 'tread']) out[k] = col(o[k]); return out;
}
export const painted = o => o.parts && PARTS.some(p => o.parts[p.id].p), isPlain = o => JSON.stringify(cleanPaint(o)) === JSON.stringify(plainPaint());
export const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, lum = h => { const [r, g, b] = rgb(h); return (.3 * r + .59 * g + .11 * b) / 255; }, inkOn = h => lum(h) > .45 ? '#0c0d0f' : '#ffffff';
export const teamColour = (team, i) => [team.base, team.alt, team.hi][i];
// hue 0-360, saturation and brightness 0-100
export function toHsv(h) { const [r, g, b] = rgb(h).map(v => v / 255), x = Math.max(r, g, b), d = x - Math.min(r, g, b), u = !d ? 0 : x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4; return [Math.round(u * 60) % 360, Math.round(x ? d / x * 100 : 0), Math.round(x * 100)]; }
export function fromHsv(h, s, v) { const f = n => { const k = (n + h / 60) % 6; return Math.round(v / 100 * (1 - s / 100 * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0'); }; return '#' + f(5) + f(3) + f(1); }
export const colourName = h => PALETTE.find(p => p[1] === h)?.[0] || h.toUpperCase();
// a design out of the hat: one family of colours for the whole car, two patterns at most, and enough contrast to see them
export function randomPaint(dice = Math.random) {
  const o = plainPaint(), pick = a => a[Math.floor(dice() * a.length)], hue = dice() * 360, dark = dice() < .5, main = dark ? fromHsv(hue, 55 + dice() * 40, 12 + dice() * 25) : fromHsv(hue, 70 + dice() * 30, 75 + dice() * 25), second = dark ? fromHsv((hue + pick([0, 30, 150, 180, 330])) % 360, 75 + dice() * 25, 85 + dice() * 15) : pick(['#0c0d0f', '#f4f4f2', fromHsv((hue + 180) % 360, 80, 25)]), third = pick(['#f4f4f2', '#ffd000', '#0c0d0f', fromHsv((hue + 60) % 360, 85, 95)].filter(c => Math.abs(lum(c) - lum(second)) > .2));
  const fancy = PATTERNS.map((_, i) => i).filter(i => i > 1 && i < PATTERNS.length - 1), a = pick(fancy), b = pick([1, 1, a, pick([2, 5, 6, 7])]); for (const { id, bare } of PARTS) o.parts[id] = { p: bare ? 0 : id === 'pods' || id === 'cover' ? a : id === 'mirrors' ? 1 : b, c: id === 'mirrors' ? [second, main, third] : [main, second, third] };
  if (dice() < .6) o.parts.halo = { p: 1, c: [pick([main, second]), second, third] }; o.fin = 1 + Math.floor(dice() * 4); o.rim = pick(['', '', second, '#b8923a', '#f4f4f2']); o.ring = second; return o;
}
