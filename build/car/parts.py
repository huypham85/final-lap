# Everything around the bodywork: wings, floor, suspension, wheels, cockpit. Each maker returns (points, triangles).
import numpy as np, struct
from scipy.interpolate import PchipInterpolator, CubicSpline
from body import Grid, smin, smax
A = np.array; V = lambda *a: np.array(a, float)
def join(*ms):
    P, F, k = [], [], 0
    for p, f in ms: P.append(p); F.append(f + k); k += len(p)
    return np.concatenate(P), np.concatenate(F)
def flip(m): return m[0] * [1, 1, -1], m[1][:, ::-1]
def both(m): return join(m, flip(m))
def move(m, d): return m[0] + A(d, float), m[1]
def rot(m, axis, deg, at=(0, 0, 0)):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[axis]; q = m[0] - A(at, float); r = q.copy(); r[:, i] = q[:, i] * c - q[:, j] * s; r[:, j] = q[:, i] * s + q[:, j] * c; return r + A(at, float), m[1]
def skin(rings, closed=True, caps=True): # rings: [n, m, 3]
    R = np.asarray(rings, float); n, m = R.shape[:2]; p = R.reshape(-1, 3); f = []; e = m if closed else m - 1
    i, j = np.meshgrid(np.arange(n - 1), np.arange(e), indexing='ij'); a = i * m + j; b = i * m + (j + 1) % m; c = a + m; d = b + m; f = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([b, d, c], -1).reshape(-1, 3)])
    if caps and closed: # a strip across keeps thin sections clean
        for r, s in ((0, 1), (n - 1, -1)):
            t = [(r * m + k, r * m + (m - k) % m, r * m + k + 1) for k in range(1, m // 2)] + [(r * m + k + 1, r * m + (m - k) % m, r * m + (m - k - 1) % m) for k in range(0, m // 2)]; t = A([q for q in t if len(set(q)) == 3]); f = np.concatenate([f, t if s < 0 else t[:, ::-1]])
    return out((p, f))
def out(m): # triangles face outwards: the enclosed volume is positive
    p, f = m; a, b, c = (p[f[:, i]] - p.mean(0) for i in range(3)); return (p, f) if np.einsum('ij,ij->i', a, np.cross(b, c)).sum() > 0 else (p, f[:, ::-1])
FOIL = None
def foil(n=11, thick=.1, camber=.06): # unit chord, nose at 0, closed loop, suction side below
    u = (1 - np.cos(np.linspace(0, np.pi, n))) / 2; t = 5 * thick * (.2969 * np.sqrt(u) - .126 * u - .3516 * u ** 2 + .2843 * u ** 3 - .1015 * u ** 4) + .004 * u; c = -4 * camber * u * (1 - u); return np.concatenate([np.stack([u, c + t], 1), np.stack([u, c - t], 1)[-1:0:-1]])
def wing(zs, f, thick=.1, camber=.07, n=11): # f(z) -> leading x, y, chord, pitch
    q = foil(n, thick, camber); R = []
    for z in zs: x, y, c, a = f(z); R.append(np.stack([x - (q[:, 0] * np.cos(a) - q[:, 1] * np.sin(a) * -1) * c, y + (q[:, 0] * np.sin(a) + q[:, 1] * np.cos(a)) * c, np.full(len(q), z)], 1))
    return skin(R)
def sheet(P, t): # a curved panel: P(u, v) -> [nu, nv, 3], given a thickness, with a rounded rim
    P = np.asarray(P, float); du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12; n, m = P.shape[:2]; a, b = P + N * t / 2, P - N * t / 2; g = lambda k: np.arange(n * m).reshape(n, m) + k
    def quad(G, s): q = np.stack([G[:-1, :-1], G[1:, :-1], G[1:, 1:], G[:-1, 1:]], -1).reshape(-1, 4); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); return f if s > 0 else f[:, ::-1]
    ring = lambda G: np.concatenate([G[:-1, 0], G[-1, :-1], G[:0:-1, -1], G[0, :0:-1]]); ra, rb = ring(g(0)), ring(g(n * m)); k = len(ra); j = (np.arange(k) + 1) % k; f = np.concatenate([quad(g(0), 1), quad(g(n * m), -1), np.stack([ra, rb, ra[j]], 1), np.stack([ra[j], rb, rb[j]], 1)]); return out((np.concatenate([a.reshape(-1, 3), b.reshape(-1, 3)]), f))
def outline(pts, t, nu=36, nv=6, z=0, bulge=None): # a flat plate between an upper and a lower line: pts = (top, bottom), each [x, y]...
    T, B = (np.asarray(q, float) for q in pts); c = lambda q, k: PchipInterpolator(np.linspace(0, 1, len(q)), q)(np.linspace(0, 1, k)); a, b = c(T, nu), c(B, nu); v = np.linspace(0, 1, nv)[None, :, None]; Q = a[:, None] * (1 - v) + b[:, None] * v; Z = np.full(Q.shape[:2], float(z)) + (bulge(Q[..., 0], Q[..., 1]) if bulge else 0); return sheet(np.concatenate([Q, Z[..., None]], 2), t)
def tube(pts, r, n=10, k=24, flat=1, up=(0, 1, 0)):
    q = np.asarray(pts, float); s = CubicSpline(np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))], q) if len(q) > 2 else None; L = s.x[-1] if s else 1; u = np.linspace(0, L, k if s else 2); C = s(u) if s else q[[0, -1]]; T = s(u, 1) if s else np.repeat((q[-1] - q[0])[None], 2, 0); T /= np.linalg.norm(T, axis=1, keepdims=True); R = []
    for c, t in zip(C, T): y = A(up, float) - t * (t @ A(up, float)); y /= np.linalg.norm(y) + 1e-9; x = np.cross(t, y); a = np.arange(n) / n * 2 * np.pi; R.append(c + np.outer(np.cos(a) * r * flat, x) + np.outer(np.sin(a) * r, y))
    return skin(R)
def arm(a, b, chord=.062, thick=.3): # a suspension arm with a streamlined section
    a, b = A(a, float), A(b, float); d = (b - a) / np.linalg.norm(b - a); x = V(1, 0, 0) - d * d[0]; x /= np.linalg.norm(x); y = np.cross(d, x); q = foil(8, thick, 0) - [.35, 0]; return skin([c - np.outer(q[:, 0], x) * chord * k + np.outer(q[:, 1], y) * chord * k for c, k in ((a, 1.15), (a + (b - a) * .15, 1), (b - (b - a) * .08, 1), (b, .9))])
def lathe(pr, n=48, a0=0): # profile [r, z] turned about the z axis
    pr = np.asarray(pr, float); a = np.arange(n) / n * 2 * np.pi + a0; R = np.stack([np.stack([pr[:, 0] * np.cos(t), pr[:, 0] * np.sin(t), pr[:, 1]], 1) for t in a]); m = len(pr); i, j = np.meshgrid(np.arange(n), np.arange(m - 1), indexing='ij'); k = (i + 1) % n; a, b, c, d = i * m + j, i * m + j + 1, k * m + j, k * m + j + 1; f = np.concatenate([np.stack([a, c, b], -1).reshape(-1, 3), np.stack([b, c, d], -1).reshape(-1, 3)]); return R.reshape(-1, 3), f
def block(sz, r=.004, at=(0, 0, 0)): # a box with softened edges
    h = A(sz, float) / 2; r = min(r, h.min() * .9); s = [-1, 1]; P = []; 
    for lv, (dx, dy, dz) in enumerate(((0, r, r), (r, 0, r), (r, r, 0))): P += [[sx * (h[0] - dx), sy * (h[1] - dy), sz_ * (h[2] - dz)] for sx in s for sy in s for sz_ in s]
    from scipy.spatial import ConvexHull; P = A(P); H = ConvexHull(P); f = H.simplices.copy(); n = H.equations[:, :3]; w = np.einsum('ij,ij->i', np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]), n) < 0; f[w] = f[w][:, ::-1]; return P + A(at, float), f
def blob(lo, hi, h, fn): g = Grid(lo, hi, h); p, n, f = g.mesh(fn(g)); return out((p.astype(float), f))
pc = lambda *k: PchipInterpolator(*zip(*k))

ZF = np.sign(np.linspace(-1, 1, 41)) * np.abs(np.linspace(-1, 1, 41)) ** .9 * .925
def front_wing():
    dip = lambda z: .035 * np.exp(-(z / .2) ** 2)
    main = wing(ZF, lambda z: (2.88 - .2 * abs(z / .94) ** 1.6, .098 - dip(z) * .4 + .055 * abs(z / .94) ** 2.2, .245, .05 + .05 * abs(z)), .085, .06); el = []
    for x, y, c, a, sw in ((2.665, .137, .175, .2, .185), (2.51, .178, .155, .36, .175), (2.375, .235, .12, .54, .165)): el.append(wing(ZF, lambda z, x=x, y=y, c=c, a=a, sw=sw: (x - sw * abs(z / .94) ** 1.5, y + .072 * abs(z / .94) ** 2 - .012 * np.exp(-(z / .15) ** 2), c * (1 - .22 * np.exp(-(z / .16) ** 2) - .12 * abs(z / .94) ** 6), a + .06 * np.sin(abs(z) * 3)), .09, .09))
    bul = lambda x, y: .012 * np.sin((x - 2.02) / .7 * np.pi) + .05 * np.clip((2.3 - x) / .3, 0, 1) ** 2 * np.clip((y - .05) / .3, 0, 1) - .02
    end = both(outline(([[2.72, .1], [2.62, .165], [2.45, .27], [2.28, .355], [2.12, .37], [2.02, .325], [2.0, .3]], [[2.72, .07], [2.6, .055], [2.42, .05], [2.28, .05], [2.14, .052], [2.03, .06], [1.99, .075]]), .009, 40, 9, .945, bul))
    foot = both(wing(np.linspace(.9, .985, 5), lambda z: (2.7 - (z - .9) * .9, .056 + .02 * ((z - .9) / .085) ** 2, .62 - (z - .9) * 1.6, 0), .02, 0)); can = both(wing(np.linspace(.945, 1.0, 5), lambda z: (2.42 - (z - .945) * 1.2, .205 + (z - .945) * .2, .22 - (z - .945) * 1.6, .28), .05, .05))
    pyl = both(outline(([[2.74, .165], [2.6, .195], [2.48, .225]], [[2.77, .105], [2.64, .105], [2.52, .11]]), .012, 12, 4, .062)); adj = both(join(tube([[2.44, .205, .42], [2.36, .275, .42]], .008, 8), tube([[2.44, .22, .68], [2.33, .31, .68]], .006, 8)))
    # the outer part is shorter, so that it stays ahead of a tyre at full lock
    def clear(m): p = m[0].copy(); q = np.clip((abs(p[:, 2]) - .42) / .22, 0, 1); q = q * q * (3 - 2 * q); p[:, 0] = np.where(p[:, 0] < 2.7, 2.7 - (2.7 - p[:, 0]) * (1 - .42 * q), p[:, 0]); return p, m[1]
    return clear(join(*el, end)), clear(join(main, foot, can, pyl, adj))
def rear_wing():
    zs = np.linspace(-.488, .488, 25); sp = lambda z: abs(z / .488)
    main = wing(zs, lambda z: (-2.0 - .015 * sp(z) ** 2, .845 - .02 * np.cos(z * 3.2) - .03 * sp(z) ** 8, .3, .16), .1, .09, 13); flap = wing(zs, lambda z: (-2.275, .905 - .012 * np.cos(z * 3.2) - .02 * sp(z) ** 8, .125, .5), .09, .08); top = wing(zs, lambda z: (-2.375, .965 - .008 * np.cos(z * 3.2) - .015 * sp(z) ** 8, .105, .78), .08, .06)
    b = lambda x, y: -.07 * np.clip((.62 - y) / .3, 0, 1) ** 1.6 - .012 * np.clip((y - .9) / .1, 0, 1) ** 2
    end = both(outline(([[-1.95, .845], [-2.03, .925], [-2.16, .985], [-2.3, 1.012], [-2.44, 1.005], [-2.5, .975]], [[-2.02, .4], [-2.1, .372], [-2.2, .365], [-2.3, .372], [-2.38, .4], [-2.44, .47]]), .011, 26, 20, .5, b))
    neck = both(outline(([[-1.86, .5], [-1.95, .66], [-2.0, .8], [-2.07, .9], [-2.18, .905]], [[-1.98, .42], [-2.06, .6], [-2.1, .74], [-2.15, .81], [-2.22, .83]]), .016, 22, 5, .09)); act = blob([-2.5, .84, -.05], [-2.1, 1.05, .05], .006, lambda g: g.loft([[-2.44, .985, 0, .008, .008, .008, 2, 2, 0], [-2.38, .985, 0, .017, .018, .02, 2.2, 2.2, 0], [-2.2, .925, 0, .02, .022, .03, 2.2, 2.2, 0], [-2.13, .9, 0, .008, .008, .01, 2, 2, 0]]))
    z2 = np.linspace(-.44, .44, 19); beam = join(wing(z2, lambda z: (-2.0, .455 - .03 * np.cos(z * 3.4), .16, .2), .09, .09), wing(z2, lambda z: (-2.145, .5 - .03 * np.cos(z * 3.4), .105, .5), .09, .08))
    return join(main, flap, top, end), join(neck, act, beam)
def floor():
    edge = pc((-2.4, .5), (-2.0, .5), (-1.55, .44), (-1.38, .46), (-1.22, .62), (-1.05, .765), (-.7, .8), (0, .805), (.5, .79), (.8, .74), (1.02, .66)); xs = np.concatenate([np.linspace(1.02, .5, 16), np.linspace(.46, -1, 22), np.linspace(-1.04, -1.6, 18), np.linspace(-1.66, -2.38, 14)]); vs = np.linspace(-1, 1, 41); rise = pc((-2.4, .335), (-2.2, .29), (-1.9, .175), (-1.6, .098), (-1.3, .082), (.2, .085), (.5, .1), (.75, .155), (1.02, .235))
    P = []
    for x in xs: e = float(edge(x)); z = vs * e; w = np.clip((abs(z) - .24) / .2, 0, 1); w = w * w * (3 - 2 * w); lift = float(rise(x)); base = .082; y = np.where(x > 0, base + (lift - base) * w, base + (lift - base) * (1 - .15 * abs(vs) ** 4)); curl = .028 * np.clip((abs(vs) - .93) / .07, 0, 1) ** 2 * np.clip((.5 - x) / .3, 0, 1) * np.clip((x + 1.3) / .3, 0, 1); P.append(np.stack([np.full_like(z, x), y + curl, z], 1))
    slab = sheet(P, .016); fen = []
    for i, z0 in enumerate((.27, .38, .5, .625)): fl = lambda x, y, z0=z0, i=i: z0 + (.05 + .035 * i) * np.clip((1.06 - x) / .6, 0, 1) ** 1.3; fen.append(both(outline(([[1.05 - .015 * i, .222], [.9, .2], [.75, .15], [.6, .115], [.42, .095]], [[1.06 - .015 * i, .045], [.92, .04], [.76, .042], [.6, .048], [.42, .06]]), .008, 20, 5, 0, fl)))
    strip = both(sheet(A([[[x, .128 + .012 * np.sin((x + .95) * 2.1) + s * .012, .775 + s * .05] for s in np.linspace(-.5, .5, 4)] for x in np.linspace(.42, -.98, 30)]), .007)); posts = both(join(*[block((.05, .05, .006), .002, (x, .107, .775)) for x in (.3, 0, -.3, -.6, -.9)]))
    # beside the inlets: three curved vanes, one above the other, held by two thin posts
    brd = both(join(*[outline(([[1.2 - .03 * k, .158 + .083 * k], [1.08, .168 + .086 * k], [.94, .166 + .088 * k], [.8, .15 + .088 * k]], [[1.215 - .03 * k, .085 + .083 * k], [1.08, .078 + .086 * k], [.94, .078 + .088 * k], [.78, .086 + .088 * k]]), .007, 18, 5, .645 + .012 * k, lambda x, y, k=k: .1 * np.clip((1.2 - x) / .4, 0, 1) ** 1.3 - .02 * np.clip((y - .1 - .085 * k) / .07, 0, 1) ** 2) for k in range(3)], *[tube([[x, .08, z], [x - .01, .33, z + .012]], .006, 8) for x, z in ((1.08, .672), (.88, .718))])); slat = both(join(*[wing(np.linspace(.42, .69, 6), lambda z, y=y: (.98 - (z - .42) * .15, y + (z - .42) * .03, .13, .1), .06, .04) for y in (.25, .325)]))
    dif = both(join(*[outline(([[-1.5, .085], [-1.8, .135], [-2.1, .235], [-2.36, .325]], [[-1.5, .05], [-1.8, .06], [-2.1, .1], [-2.33, .2]]), .007, 14, 5, 0, lambda x, y, z=z: z + (z - .1) * .2 * np.clip((-1.5 - x) / .9, 0, 1)) for z in (.15, .32)])); side = both(outline(([[-1.62, .12], [-1.9, .2], [-2.2, .32], [-2.38, .36]], [[-1.62, .06], [-1.9, .055], [-2.2, .07], [-2.37, .13]]), .009, 14, 5, .5)); gur = wing(np.linspace(-.5, .5, 9), lambda z: (-2.35, .335, .075, .55), .05, .03)
    plank = block((3.0, .02, .3), .004, (-.35, .045, 0))
    return join(slab, *fen, strip, posts, brd, slat, dif, side, gur, plank)
def suspension():
    m = []; F = [([1.42, .55, .185], [1.9, .505, .63]), ([2.26, .385, .12], [1.95, .505, .63]), ([1.38, .3, .19], [1.9, .2, .63]), ([2.3, .24, .115], [1.96, .2, .63]), ([1.7, .5, .165], [1.9, .245, .61], .036), ([2.14, .33, .135], [2.09, .39, .63], .04)]; R = [([-1.02, .47, .2], [-1.65, .5, .6]), ([-1.92, .42, .06], [-1.73, .5, .6]), ([-1.05, .22, .25], [-1.65, .19, .6]), ([-2.0, .27, .07], [-1.73, .19, .6]), ([-1.3, .24, .15], [-1.65, .45, .58], .036), ([-1.98, .34, .06], [-1.83, .33, .6], .036)]
    for a in F + R: m.append(both(arm(*a[:2], a[2] if len(a) > 2 else .06)))
    m.append(both(tube([[-1.68, .35, .07], [-1.68, .345, .62]], .027, 14))); m += [both(move(lathe([[.0, .075], [.09, .075], [.198, .05], [.206, .035], [.206, -.05], [.19, -.075], [0, -.08]], 40), (x, .345, .655))) for x in (1.92, -1.68)]
    for x, s in ((1.92, 1), (-1.68, .95)): m.append(both(blob([x - .02, .2, .52], [x + .34, .52, .66], .009, lambda g, x=x, s=s: np.maximum(g.loft([[x, .35, .6, .045, .11, .11, 3, 3, 0], [x + .16 * s, .36, .59, .042, .095, .095, 4, 4, 0], [x + .27 * s, .37, .58, .036, .08, .08, 5, 5, 0]]), -g.loft([[x + .1, .37, .583, .028, .07, .07, 5, 5, 0], [x + .4, .37, .578, .028, .07, .07, 5, 5, 0]])))))
    crash = blob([-2.56, .24, -.12], [-1.86, .43, .12], .009, lambda g: g.loft([[-1.88, .335, 0, .085, .075, .08, 2.8, 2.8, 0], [-2.2, .332, 0, .066, .062, .062, 3, 3, 0], [-2.515, .33, 0, .054, .06, .06, 3.6, 3.6, 0]])); return join(*m, crash)
def mirrors():
    a = np.linspace(0, 2 * np.pi, 56, endpoint=False); ring = lambda x, w, h, k: np.stack([np.full(56, x), .757 + h * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / k), .655 + w * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / k)], 1)
    def skin(R): # rings joined into a skin; the last one closes to a point
        n = len(a); k = np.arange(n); f = [np.stack([i * n + k, i * n + (k + 1) % n, (i + 1) * n + k], 1) for i in range(len(R) - 1)] + [np.stack([(i + 1) * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n], 1) for i in range(len(R) - 1)]; v = np.concatenate([*R, R[-1].mean(0)[None]]); f = np.concatenate([*f, np.stack([(len(R) - 1) * n + k, (len(R) - 1) * n + (k + 1) % n, np.full(n, len(v) - 1)], 1)]); return v, f
    x = np.linspace(0, 1, 14)[1:]; back = [ring(.416, .0905, .0305, 5), ring(.402, .0905, .0305, 5), ring(.4, .092, .032, 5), ring(.3995, .094, .034, 5), ring(.4, .096, .036, 5), ring(.403, .098, .038, 5)]
    v, f = skin(back + [ring(.403 + .19 * t, .098 * (1 + .25 * t * (1 - t)) * (1 - t ** 3.2) ** .5 + .002, .038 * (1 + .5 * t * (1 - t)) * (1 - t ** 3.2) ** .55 + .001, 5 - 2.4 * t) for t in x]); sh = both((v, f[:, ::-1])); gv, gf = skin([ring(.411, .0905, .0305, 5)]); glass = both((gv, gf)); st = both(join(arm([.46, .66, .29], [.49, .735, .6], .05, .16), arm([.5, .575, .5], [.5, .725, .66], .04, .16))); return sh, glass, st
def topside():
    fin = outline(([[-.75, .865], [-1.0, .9], [-1.35, .885], [-1.7, .83], [-1.9, .765]], [[-.75, .8], [-1.05, .72], [-1.35, .62], [-1.65, .53], [-1.88, .5]]), .007, 24, 8); cam = join(blob([-.42, .97, -.05], [-.12, 1.08, .05], .005, lambda g: smin(g.loft([[-.15, 1.025, 0, .014, .012, .012, 2.4, 2.4, 0], [-.2, 1.026, 0, .024, .019, .02, 2.6, 2.6, 0], [-.33, 1.024, 0, .022, .017, .018, 2.4, 2.4, 0], [-.4, 1.02, 0, .008, .008, .008, 2, 2, 0]]), g.box([-.27, .99, 0], [.06, .03, .009], .008), .012)))
    bar = wing(np.linspace(-.13, .13, 13), lambda z: (-.2 - .08 * (abs(z) / .13) ** 3, 1.027, .085 - .02 * (abs(z) / .13) ** 3, 0), .2, 0); an = join(tube([[1.5, .6, 0], [1.485, .66, 0], [1.44, .76, 0]], .0035, 6), tube([[1.02, .66, 0], [1.0, .79, 0]], .0045, 6), tube([[1.0, .775, 0], [1.05, .782, 0]], .0045, 6), *[tube([[-.62, .93, z], [-.65, 1.0, z]], .003, 6) for z in (-.03, .03)]); pods = both(blob([2.3, .3, .1], [2.5, .38, .2], .006, lambda g: g.loft([[2.34, .335, .15, .008, .008, .008, 2, 2, 0], [2.38, .335, .15, .016, .014, .014, 2.4, 2.4, 0], [2.45, .333, .15, .015, .013, .013, 2.6, 2.6, 0]])))
    return fin, bar, join(cam, an, pods)
def halo(line, r=.03):
    bar = tube(line, r, 16, 90); leg = blob([.5, .6, -.05], [.92, .96, .05], .007, lambda g: g.loft([[.5, .9, 0, .016, .02, .02, 2.2, 2.2, 0], [.6, .895, 0, .02, .035, .05, 2.2, 2.2, 0], [.7, .82, 0, .017, .07, .09, 2.2, 2.2, 0], [.8, .73, 0, .017, .06, .1, 2.2, 2.2, 0], [.9, .665, 0, .012, .014, .06, 2.2, 2.2, 0]])); feet = both(blob([-.45, .66, .26], [-.1, .82, .42], .008, lambda g: g.loft([[-.42, .7, .335, .02, .02, .05, 2.6, 2.6, 0], [-.32, .715, .338, .034, .04, .06, 2.6, 2.6, 0], [-.18, .765, .337, .028, .035, .06, 2.4, 2.4, 0]]))); return join(bar, leg, feet)
def cockpit():
    ring = blob([-.34, .62, -.3], [.5, .84, .3], .007, lambda g: (lambda t: smax(smax(np.sqrt(np.maximum(np.abs(np.where(g.X < -.06, np.sqrt((g.X + .06) ** 2 + g.Z ** 2), np.abs(g.Z)) - .205 + .035 * np.clip(g.X / .5, 0, 1)) - .026, 0) ** 2 + np.maximum(np.abs(g.Y - .735 + .05 * np.clip(g.X / .45, 0, 1)) - .042, 0) ** 2) - .014, g.X - .42, .02), -g.X - .30, .01))(0))
    seat = blob([-.3, .36, -.24], [.3, .72, .24], .01, lambda g: smax(g.box([-.05, .52, 0], [.22, .18, .21], .05), -g.loft([[-.14, .75, 0, .16, .3, .3, 3, 3, 0], [.4, .66, 0, .17, .24, .24, 3, 3, 0]]), .03)); dash = blob([.5, .55, -.2], [.8, .72, .2], .009, lambda g: smax(g.loft([[.52, .6, 0, .16, .055, .07, 3, 3, 0], [.78, .62, 0, .12, .05, .07, 3, 3, 0]]), -g.box([.5, .56, 0], [.06, .06, .12], .02), .01)); belts = both(sheet(A([[[.06 - .16 * v * v - .02, .715 - .2 * v, .05 + .035 * v + s * .035] for s in (-.5, 0, .5)] for v in np.linspace(0, 1, 10)]), .004)); return ring, join(seat, dash), belts
def driver():
    body = blob([-.24, .34, -.3], [.3, .73, .3], .009, lambda g: smin(smin(g.loft([[-.2, .5, 0, .15, .14, .2, 2.6, 2.6, 0], [-.08, .53, 0, .195, .145, .2, 2.6, 2.6, 0], [.06, .5, 0, .185, .12, .2, 2.4, 2.4, 0], [.26, .42, 0, .15, .08, .1, 2.4, 2.4, 0]]), np.sqrt((g.X + .02) ** 2 + (g.Y - .56) ** 2 + (np.abs(g.Z) - .185) ** 2) - .068, .05), np.sqrt((g.X - .02) ** 2 * .9 + (g.Y - .69) ** 2 * .6 + g.Z ** 2) - .075, .03)); hans = blob([-.2, .6, -.17], [.16, .72, .17], .007, lambda g: smax(np.sqrt(np.maximum(np.abs(np.sqrt((g.X + .02) ** 2 + g.Z ** 2) - .118) - .02, 0) ** 2 + (g.Y - .672 + .1 * np.clip(g.X, 0, 1)) ** 2) - .012, g.X - .1, .02)); return body, hans
# the steering wheel in its own frame: x to the driver's right... z faces the driver, y up; it turns about z
def wheel():
    plate_ = blob([-.15, -.085, -.03], [.15, .085, .03], .0045, lambda g: smax(smin(g.box([0, .004, 0], [.098, .066, .012], .011), g.box([0, -.052, .0], [.07, .022, .011], .011), .02), -g.box([0, .022, .016], [.062, .036, .006], .004), .003)); grip = [tube([[s * .092, .062, -.002], [s * .122, .066, 0], [s * .14, .04, .004], [s * .142, 0, .006], [s * .134, -.036, .004], [s * .112, -.06, 0], [s * .082, -.058, -.002]], .0165, 12, 26, .85, (0, 0, 1)) for s in (1, -1)]
    pad = [join(*[sheet(A([[[s * (.02 + .1 * u), .01 + .045 * v, -.032 - .004 * np.sin(u * 3)] for v in np.linspace(-.5, .5, 4)] for u in np.linspace(0, 1, 8)]), .003) for s in (1, -1)])]; col = lathe([[.0, -.03], [.03, -.03], [.034, -.05], [.028, -.2], [0, -.2]], 20); btn, knob = [], []
    for s in (1, -1): btn += [(move(lathe([[0, .021], [.0052, .021], [.0062, .019], [.0062, .01]], 12), (s * .083, y, 0)), i, s) for i, y in enumerate((.052, .033, .014, -.005, -.024))]
    for x in (-.046, 0, .046): knob.append(join(move(lathe([[0, .031], [.0085, .031], [.0105, .028], [.0125, .012]], 18), (x, -.043, 0)), move(block((.0022, .0095, .003), .0006), (x, -.038, .032))))
    leds = [move(block((.0062, .0042, .002), .0008), (-.0495 + i * .0076, .0635, .0125)) for i in range(14)]; return plate_, join(*grip), join(*pad, col), btn, knob, leds
def tyre(w, R=.34, r=.228): # a rounded shoulder and a slightly bulged wall; v is worked out from the arc in the game
    h = w / 2; return lathe([[r, -h * .8], [r + .004, -h * .87], [r + .012, -h * .93], [r + .03, -h * .985], [R - .062, -h], [R - .04, -h * .985], [R - .021, -h * .945], [R - .008, -h * .875], [R - .002, -h * .78], [R + .001, -h * .4], [R + .002, 0], [R + .001, h * .4], [R - .002, h * .78], [R - .008, h * .875], [R - .021, h * .945], [R - .04, h * .985], [R - .062, h], [r + .03, h * .985], [r + .012, h * .93], [r + .004, h * .87], [r, h * .8]], 64)
def rim(w, face): # the outer side of a wheel, face = depth of its disc from the middle plane
    h = w / 2; ring = lathe([[.205, face - .02], [.209, face + .004], [.2145, h * .86], [.222, h * .92], [.2295, h * .9], [.2295, h * .8], [.226, h * .7], [.2255, 0]], 64); back = lathe([[.0, face - .055], [.1, face - .06], [.206, face - .03]], 48); sp = []
    for i in range(10):
        a = i / 10 * 360; R = []
        for t in np.linspace(0, 1, 6): r = .046 + (.21 - .046) * t; hw = .0125 - .004 * np.sin(t * np.pi) + .007 * t ** 4; z = face + .012 * np.sin(t * np.pi * .9) - .006 * t; tw = .13 * t ** 1.5; q = A([[-hw, -.024], [-hw, -.004], [-hw * .55, .003], [hw * .55, .003], [hw, -.004], [hw, -.024]]); y = q[:, 0]; c, s = np.cos(tw), np.sin(tw); R.append(np.stack([r * c - y * s, r * s + y * c, z + q[:, 1]], 1))
        sp.append(rot(skin(R), 'z', a))
        sp.append(rot(sheet(A([[[(.07 + .13 * u) * np.cos(.2 + .3 * v + .13 * u ** 1.5), (.07 + .13 * u) * np.sin(.2 + .3 * v + .13 * u ** 1.5), face - .034 + .024 * v] for v in np.linspace(0, 1, 4)] for u in np.linspace(0, 1, 5)]), .003), 'z', a))
    hub = lathe([[.058, face - .03], [.058, face - .004], [.052, face + .006], [.036, face + .008], [.034, face - .006], [0, face - .006]], 32); nut = lathe([[.027, face - .008], [.027, face + .018], [.024, face + .022], [.012, face + .022], [.011, face + .008], [0, face + .008]], 6); return join(ring, *sp), hub, nut, back
