// Helmets: every design is painted straight onto the sphere, so stripes run true over the crown.
import * as THREE from 'three';
const FONT = '"Titillium Web", sans-serif', PI = Math.PI;
export const DESIGNS = ['Team', 'Bands', 'Stripe', 'Halves', 'Chevrons', 'Sunburst', 'Star', 'Chequers', 'Wave', 'Tricolour', 'Rings'];
export const COLOURS = [['White', '#f4f4f2'], ['Black', '#0c0d0f'], ['Red', '#c8101c'], ['Orange', '#f26000'], ['Yellow', '#ffd000'], ['Lime', '#9ad21a'], ['Green', '#00693e'], ['Teal', '#00a896'], ['Sky', '#3fa9ff'], ['Blue', '#0b3fb8'], ['Navy', '#0a1738'], ['Purple', '#5a1fa8'], ['Pink', '#ff5fae'], ['Gold', '#b8923a'], ['Silver', '#a9aeb3']];
export const VISORS = [['Dark', '#06070a'], ['Gold', '#8a5a10'], ['Blue', '#0a3a8c'], ['Red', '#8c1410'], ['Green', '#0d5c34'], ['Silver', '#8d9297']];
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), on = v => clamp(v * 90 + .5, 0, 1), lum = h => { const [r, g, b] = rgb(h); return (.3 * r + .59 * g + .11 * b) / 255; };
// x forward, y up, z right, all on the unit sphere; gives the weight of the second and third colour
const PAINT = {
  Bands: (x, y) => [Math.max(on(.06 - Math.abs(y - .62)), on(-.28 - y)), on(.025 - Math.abs(y + .26))],
  Stripe: (x, y, z) => [on(.17 - Math.abs(z)) * on(y + .1), Math.max(on(.035 - Math.abs(Math.abs(z) - .235)) * on(y + .1), on(-.42 - y))],
  Halves: (x, y, z) => [on(z + .25 * x * y), on(.03 - Math.abs(z + .25 * x * y))],
  Chevrons: (x, y, z) => { const k = (x * .8 + .9 - Math.abs(z) * .9 + y * .25) * 2.6, f = k - Math.floor(k); return [on((.3 - Math.abs(f - .5)) * .4), on(-.42 - y)]; },
  Sunburst: (x, y, z) => { const a = Math.atan2(z, x) / PI * 9, f = Math.abs(a - Math.floor(a) - .5); return [on((.25 - f) * .4 * Math.sqrt(Math.max(0, 1 - y * y)) + .0001) * on(y - .02), Math.max(on(.035 - Math.abs(y)), on(y - .93))]; },
  Star: (x, y, z) => { const r = Math.acos(clamp(y, -1, 1)), a = Math.atan2(z, x) / (2 * PI) * 5, f = Math.abs(a - Math.round(a)) * 2, R = .78 / (1 + 1.55 * f); return [on(R - r), Math.max(on(.03 - Math.abs(y + .12)), on(-.42 - y))]; },
  Chequers: (x, y, z) => { const a = Math.floor(Math.atan2(z, x) / PI * 12 + 40), b = Math.floor(y * 6.5 + 40); return [(a + b) % 2 * on(y + .154) * on(.462 - y), Math.max(on(.02 - Math.abs(y + .16)), on(.02 - Math.abs(y - .47)))]; },
  Wave: (x, y, z) => { const h = .14 * Math.sin(Math.atan2(z, x) * 3) + .1; return [on(h - y), on(.035 - Math.abs(y - h - .06))]; },
  Tricolour: (x, y) => [on(.36 - y), on(-.1 - y)],
  Rings: (x, y) => { const r = Math.acos(clamp(y, -1, 1)) / .24, f = r - Math.floor(r); return [r < 5.4 && Math.floor(r) % 2 ? on(Math.min(f, 1 - f) * .24) : 0, on(-.42 - y)]; },
};
export function paintHelmet(design, cols, num) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H), D = im.data, [A, B, C] = cols.map(rgb), f = PAINT[design] || PAINT.Bands;
  for (let j = 0; j < H; j++) { const t = (j + .5) / H * PI, st = Math.sin(t), y = Math.cos(t); for (let i = 0; i < W; i++) { const p = i / W * 2 * PI, [b, k] = f(-Math.cos(p) * st, y, Math.sin(p) * st), o = (j * W + i) * 4; for (let q = 0; q < 3; q++) D[o + q] = (A[q] * (1 - b) + B[q] * b) * (1 - k) + C[q] * k; D[o + 3] = 255; } }
  g.putImageData(im, 0, 0); const dark = lum(cols[0]) > .45, ink = dark ? '#0c0d0f' : '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const x of [230, 794]) { g.font = `italic 900 104px ${FONT}`; g.lineWidth = 16; g.lineJoin = 'round'; g.strokeStyle = cols[0]; g.strokeText(num, x, 232); g.fillStyle = ink; g.fillText(num, x, 232); }
  g.font = `700 30px ${FONT}`; for (const x of [0, 1024]) { g.lineWidth = 9; g.strokeStyle = cols[0]; g.strokeText('ORIEL', x, 262); g.fillStyle = ink; g.fillText('ORIEL', x, 262); }
  g.fillStyle = '#08090a'; g.fillRect(0, 398, W, 114); for (const q of [-1, 1]) for (let k = 0; k < 3; k++) g.fillRect(512 + q * (34 + k * 26) - 9, 352, 18, 20); // seal and chin vents
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function paintVisor(tint, strip) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d'); g.fillStyle = tint; g.fillRect(0, 0, 512, 128); g.fillStyle = strip; g.fillRect(0, 0, 512, 38); g.fillStyle = lum(strip) > .45 ? '#0c0d0f' : '#ffffff'; g.font = `900 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NORDLYS', 256, 21); g.fillStyle = '#000000aa'; g.fillRect(0, 120, 512, 8);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
