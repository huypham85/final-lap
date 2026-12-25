// Night or day. The world's light is worked out in advance, so everything that is lit that way
// keeps two sets of colours: this module holds the daytime set and swaps them.
import * as THREE from 'three';
export const DAY = { value: 0 }, SUN = { value: 1 }; // shared by every shader: is it day, and how much sun comes through the clouds
export const S = new THREE.Vector3(-17, 22, 14).normalize(), SUND = { value: S };
export const FOG = new THREE.Color(.0195, .0225, .027), NIGHT = FOG.clone();
export const SKY = 'uniform float uDay,uSun;uniform vec3 uS;', skyU = { uDay: DAY, uSun: SUN, uS: SUND };
// in the rain by day a hillside keeps as much of its colour as the houses on it (`thin` in place.js); y is the height of the ground
export const HILLFOG = y => `vFogDepth*=mix(1.,.42,smoothstep(0.,14.,${y})*uDay*(1.-uSun));`;
const colours = [], insts = [], mats = [], C = new THREE.Color(), CLEAR = new THREE.Color(.47, .6, .76), GREY = new THREE.Color(.37, .41, .45), DULL = new THREE.Color(.62, .67, .73), WHITE = new THREE.Color(1, 1, 1);

// light on a surface with this normal; sun 0..1 is how much of the disc it can see
export const shade = (x, y, z, sun = 1) => .44 + .1 * y + .72 * sun * Math.max(0, x * S.x + y * S.y + z * S.z);
export const dayColors = (g, a) => { colours.push([g, g.attributes.color, new THREE.Float32BufferAttribute(a, 3)]); return g; };
// a material's own grey per vertex (attribute `dc`) becomes finished daylight
export const bakeDay = g => { const t = g.attributes.dc, n = g.attributes.normal, a = new Float32Array(t.count * 3); for (let i = 0; i < t.count; i++) { const k = shade(n.getX(i), n.getY(i), n.getZ(i)); a.set([t.getX(i) * k, t.getY(i) * k, t.getZ(i) * k], i * 3); } g.deleteAttribute('dc'); return dayColors(g, a); };
export const dayInst = (o, a) => insts.push([o, o.instanceColor, new THREE.InstancedBufferAttribute(a, 3)]);
export const dayMat = (m, color, o = {}) => { m.userData.day = 1; mats.push({ m, night: m.color.clone(), day: new THREE.Color(color), o, was: Object.fromEntries(Object.keys(o).map(k => [k, m[k]])) }); return m; };
// whatever has no daytime colour of its own is simply brighter
export function rest(root) { root.traverse(o => { const m = o.material; if (m?.isMeshBasicMaterial && !m.userData.day) { const k = Math.max(m.color.r, m.color.g, m.color.b); dayMat(m, 0).userData.day = 1; mats.at(-1).day.copy(m.color).multiplyScalar(k > 1.2 ? .8 / k : Math.min(1.6, .95 / Math.max(k, .01))); } }); }

export function setDay(on) {
  DAY.value = on ? 1 : 0; for (const [g, a, b] of colours) g.setAttribute('color', on ? b : a); for (const [o, a, b] of insts) o.instanceColor = on ? b : a;
  for (const e of mats) { Object.assign(e.m, on ? e.o : e.was); if ('fog' in e.o) e.m.needsUpdate = true; } last = -1; overcast(0);
}
let last = -1;
export function overcast(k) { // 0 clear sky, 1 solid cloud
  if (Math.abs(k - last) < .004) return; last = k; const on = DAY.value; SUN.value = 1 - k; if (on) FOG.copy(CLEAR).lerp(GREY, k); else FOG.copy(NIGHT); C.copy(WHITE).lerp(DULL, k); for (const e of mats) if (on) e.m.color.copy(e.day).multiply(C); else e.m.color.copy(e.night);
}
// a new circuit is about to be built: back to night, and let go of everything in the old one
export function clearDay() { if (DAY.value) setDay(false); colours.length = insts.length = mats.length = 0; last = -1; }
