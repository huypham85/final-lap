// The sponsor on the halo: Doz, a pill reminder app. Strips of lettering that follow the bar.
import * as THREE from 'three'; import logoUrl from '../tex/doz.webp'; import { HALO } from './car-geo.js';
const FONT = '"Titillium Web", sans-serif', NAME = 'Doz: Pill Reminder & Tracker', SITE = 'getdoz.app', PX = 128, BAND = .047, R = .0309; let shared;
function sheet() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = PX * 2; const g = c.getContext('2d'), wide = []; g.textBaseline = 'middle'; g.fillStyle = '#f3f6f5';
  [NAME, SITE].forEach((t, i) => { g.font = `700 86px ${FONT}`; g.fillText(t, 118, i * PX + 66); wide.push(Math.ceil(118 + g.measureText(t).width + 8)); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; const im = new Image(); im.onload = () => { for (const i of [0, 1]) g.drawImage(im, 6, i * PX + 15, 98, 98); t.needsUpdate = true; }; im.src = logoUrl; return { t, wide };
}
// row of the sheet, where along the bar from its middle (metres, + is the car's left), the angle it faces (0 out, 90 up, 180 in), and whether it is read from outside
const SIGNS = [[0, 0, 150, 0], [1, .5, 128, 0], [1, -.5, 128, 0], [0, .63, 16, 1], [0, -.63, 16, 1], [1, .17, 24, 1], [1, -.17, 24, 1]];
function build() {
  const { t, wide } = sheet(), curve = new THREE.CatmullRomCurve3(HALO.map(p => new THREE.Vector3(...p))); curve.arcLengthDivisions = 400; const len = curve.getLength(), pos = [], nor = [], uv = [], idx = [], NA = 8;
  for (const [row, mid, face, out] of SIGNS) { const L = wide[row] / PX * BAND, n = Math.ceil(L / .012), b = pos.length / 3, half = BAND / R / 2;
    for (let i = 0; i <= n; i++) { const f = i / n, along = mid + (f - .5) * L * (out ? 1 : -1), u = Math.max(0, Math.min(1, .5 + along / len)), p = curve.getPointAt(u), T = curve.getTangentAt(u), up = new THREE.Vector3(0, 1, 0).addScaledVector(T, -T.y).normalize(), o = new THREE.Vector3().crossVectors(T, up);
      for (let j = 0; j <= NA; j++) { const a = face * Math.PI / 180 + (j / NA - .5) * half * 2, d = up.clone().multiplyScalar(Math.sin(a)).addScaledVector(o, Math.cos(a)); pos.push(p.x + d.x * R, p.y + d.y * R, p.z + d.z * R); nor.push(d.x, d.y, d.z); uv.push(f * wide[row] / 2048, 1 - (row + (out ? 1 - j / NA : j / NA)) / 2); if (i < n && j < NA) { const k = b + i * (NA + 1) + j; const q = k + 1, m = k + NA + 1; idx.push(...out ? [k, m, q, q, m, m + 1] : [k, q, m, q, m + 1, m]); } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return { g, t };
}
export function haloSign() {
  shared ??= build(); const m = new THREE.MeshStandardMaterial({ map: shared.t, transparent: true, depthWrite: false, roughness: .55, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  // dark lettering on a halo that a player painted in a light colour; the logo keeps its own
  const dark = m.userData.dark = { value: 0 }; m.onBeforeCompile = sh => { sh.uniforms.uDark = dark; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDark;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.004),uDark*step(.0535,vMapUv.x));').replace('#include <opaque_fragment>', 'outgoingLight=min(outgoingLight,vec3(1.1));\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'halo-sign';
  const k = new THREE.Mesh(shared.g, m); k.name = 'sign'; k.receiveShadow = true; k.renderOrder = 1; return k;
}
