// Unpacks the meshes written by build/car/pack.mjs and build/safety/pack.mjs
import * as THREE from 'three';
export function unpack(data) {
  const b = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n, out = {};
  for (const [k, q] of Object.entries(H.parts)) {
    const g = new THREE.BufferGeometry(), p = new Uint16Array(b, o + q.p, q.n * 3), f = new Float32Array(q.n * 3); for (let i = 0; i < f.length; i++) f[i] = q.lo[i % 3] + p[i] / 65535 * q.sz[i % 3];
    g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, o + q.d, q.n * 3), 3, true)); g.setAttribute('ao', new THREE.BufferAttribute(new Uint8Array(b, o + q.a, q.n), 1, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o + q.i, q.t), 1));
    if (q.c != null) { const c = new Uint8Array(b, o + q.c, q.n * 3), l = new Float32Array(q.n * 3); for (let i = 0; i < l.length; i++) l[i] = (c[i] / 255) ** 2; g.setAttribute('color', new THREE.BufferAttribute(l, 3)); } if (q.u != null) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b, o + q.u, q.n * 2), 2)); out[k] = g;
  }
  return { geo: out, hubs: H.hubs };
}
