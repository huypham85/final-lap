"""The racing car, made from scratch: writes raw meshes for pack.mjs.

  pip install numpy scipy scikit-image
  python build/car/model.py out.npz-folder && node build/car/pack.mjs folder
"""
import sys, os, numpy as np, parts as M; from body import body
def curve(P, n=24): # the same line that three.js draws through these points (centripetal Catmull-Rom), so the sign on the halo sits on the bar
    P = np.array(P, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        t = np.cumsum([0] + [np.linalg.norm(v) ** .5 for v in (b - a, c - b, d - c)]); u = np.linspace(t[1], t[2], n, endpoint=False)[:, None]; L = lambda p, q, i, j: (p * (t[j] - u) + q * (u - t[i])) / (t[j] - t[i]); A1, A2, A3 = L(a, b, 0, 1), L(b, c, 1, 2), L(c, d, 2, 3); out.append(L(L(A1, A2, 0, 2), L(A2, A3, 1, 3), 1, 2))
    return np.vstack([*out, P[-2][None]])
HALO = curve([[-.32, .73, .34], [-.12, .84, .335], [.12, .9, .315], [.4, .925, .235], [.58, .925, .09], [.6, .925, 0], [.58, .925, -.09], [.4, .925, -.235], [.12, .9, -.315], [-.12, .84, -.335], [-.32, .73, -.34]]) # as in src/render/car-geo.js
def normals(p, f, crease=38): # smooth, but sharp where two faces meet at more than the crease angle
    key = np.round(p * 2e5).astype(np.int64); _, w = np.unique(key, axis=0, return_inverse=True); w = w.ravel(); fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); ar = np.linalg.norm(fn, axis=1); ok = ar > 1e-12; f, fn, ar = f[ok], fn[ok], ar[ok]; u = fn / ar[:, None]
    c = w[f].ravel(); F = np.repeat(np.arange(len(f)), 3); o = np.argsort(c, kind='stable'); cs = c[o]; st = np.r_[0, np.flatnonzero(np.diff(cs)) + 1, len(cs)]; N = np.zeros((len(c), 3)); ct = np.cos(np.radians(crease))
    for a, b in zip(st[:-1], st[1:]): i = o[a:b]; q = u[F[i]]; N[i] = ((q @ q.T > ct)[:, :, None] * (fn[F[i]])[None]).sum(1)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; P = p[f].reshape(-1, 3); return P, N, np.arange(len(P)).reshape(-1, 3)
def main(dst, h=.005):
    os.makedirs(dst, exist_ok=True); O = {}
    def add(name, m, col=(1, 1, 1)):
        P, N, F = normals(*m); O.setdefault(name, []).append((P, N, F, np.repeat(np.array([col], float), len(P), 0)))
    p, n, f, inside = body(h)
    for nm, k, c in (('paint', ~inside, (1, 1, 1)), ('dark', inside, (.0045, .0045, .005))):
        u, ix = np.unique(f[k], return_inverse=True); ix = ix.reshape(-1, 3); a, b = p[u], n[u]; O.setdefault(nm, []).append((np.concatenate([a, a * [1, 1, -1]]), np.concatenate([b, b * [1, 1, -1]]), np.concatenate([ix, ix[:, ::-1] + len(a)]), np.repeat(np.array([c]), 2 * len(a), 0)))
    a, b = M.front_wing(); add('paint', a); add('carbon', b); a, b = M.rear_wing(); add('paint', a); add('carbon', b); add('carbon', M.floor()); add('carbon', M.suspension()); a, g, b = M.mirrors(); add('paint', a); add('metal', g, (.75, .8, .86)); add('carbon', b)
    a, bar, b = M.topside(); add('paint', a); add('dark', bar, (.75, .82, .02)); add('carbon', b); add('dark', M.halo(HALO), (.0035, .0036, .004)); a, b, c = M.cockpit(); add('dark', a, (.004, .004, .0045)); add('dark', b, (.006, .006, .0065)); add('dark', c, (.35, .02, .02)); a, b = M.driver(); add('suit', a); add('dark', b, (.012, .012, .013))
    pl, gr, pad, btn, knob, leds = M.wheel(); add('w_carbon', pl, (.022, .023, .025)); add('w_dark', gr, (.008, .008, .009)); add('w_dark', pad, (.02, .02, .022)); C = [[(.05, .6, .1), (.02, .5, .08), (.75, .02, .02), (.02, .12, .7), (.8, .28, .01)], [(.8, .6, .02), (.6, .6, .6), (.8, .6, .02), (.8, .15, .01), (.6, .6, .6)]]
    for m, i, s in btn: add('w_dark', m, C[0 if s < 0 else 1][i])
    for m, c in zip(knob, ((.5, .02, .03), (.55, .45, .02), (.02, .1, .5))): add('w_dark', m, c)
    for i, m in enumerate(leds): add('w_led', m, (i / 14, 0, 0))
    for k, w, face in (('f', .3, .112), ('r', .39, .15)):
        add('t' + k, M.tyre(w)); r, hub, nut, back = M.rim(w, face)
        for nm, m, c in (('spoke', r, (.03, .031, .034)), ('spoke', hub, (.05, .05, .055)), ('spoke', back, (.008, .008, .009)), ('nut', nut, (1, 1, 1))): add('r' + k + '_' + nm, m, c)
    for k, q in O.items():
        P, N, F, C, o = [], [], [], [], 0
        for a, b, c, d in q: P.append(a); N.append(b); F.append(c + o); C.append(d); o += len(a)
        P, N, F, C = map(np.concatenate, (P, N, F, C)); np.savez(f'{dst}/{k}.npz', p=P, n=N, f=F, c=C, col=(.6, .02, .03) if k == 'paint' else (.02, .02, .022), rough=.3, coat=1 if k == 'paint' else .5, mir=False)
        for e, a, t in (('p', P, '<f4'), ('n', N, '<f4'), ('c', C, '<f4'), ('f', F, '<u4')): a.astype(t).tofile(f'{dst}/{k}.{e}')
        print(k, len(F), P.min(0).round(3), P.max(0).round(3))
if __name__ == '__main__': main(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else .005)
