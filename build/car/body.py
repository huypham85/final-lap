# The bodywork: smooth solids that melt into each other, sampled on a fine grid and turned into a mesh.
# Forward +X, up +Y, right +Z, metres, ground at y = 0. Only one half is sampled; the other is its mirror.
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import map_coordinates
from skimage.measure import marching_cubes

def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)

class Grid:
    def __init__(s, lo, hi, h):
        s.lo, s.h = np.array(lo, float), h; s.n = np.ceil((np.array(hi) - lo) / h).astype(int) + 1
        s.x, s.y, s.z = (np.arange(n, dtype=np.float32) * h + l for n, l in zip(s.n, lo)); s.X, s.Y, s.Z = s.x[:, None, None], s.y[None, :, None], s.z[None, None, :]
    # sections [x, y, z, half width, height above, height below, power above, power below, undercut]
    def loft(s, sec):
        q = np.array(sorted(sec), float); f = PchipInterpolator(q[:, 0], q[:, 1:], axis=0); x = np.clip(s.x, q[0, 0], q[-1, 0]); yc, zc, w, ht, hb, pt, pb, u = (c[:, None, None].astype(np.float32) for c in f(x).T)
        dy = s.Y - yc; dz = np.abs(s.Z + u * np.maximum(0, -dy) - zc) if (q[:, 2] != 0).any() else np.abs(s.Z + u * np.maximum(0, -dy)); up = dy > 0; h = np.where(up, ht, hb); p = np.where(up, pt, pb)
        r = ((dz / w) ** p + (np.abs(dy) / h) ** p + 1e-9) ** (1 / p); d = (r - 1) * np.minimum(np.sqrt(dz ** 2 + dy ** 2) / r, 4 * np.minimum(w, h)); d = np.where(r < .3, -np.minimum(w, h) * .7, d)
        out = np.maximum(q[0, 0] - s.X, s.X - q[-1, 0]); return np.where(out > 0, np.sqrt(np.maximum(d, 0) ** 2 + out ** 2), np.maximum(d, out)).astype(np.float32)
    def box(s, c, b, r):
        q = [np.abs(a - m) - e + r for a, m, e in zip((s.X, s.Y, s.Z), c, b)]; return (np.sqrt(sum(np.maximum(a, 0) ** 2 for a in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r).astype(np.float32)
    def mesh(s, d):
        v, f, _, _ = marching_cubes(np.ascontiguousarray(d), 0, spacing=(s.h,) * 3); f = f[:, ::-1]; g = np.stack([map_coordinates(c, (v / s.h).T, order=1) for c in np.gradient(d)], 1); g /= np.linalg.norm(g, axis=1, keepdims=True) + 1e-9
        p = v + s.lo; a, b, c = (p[f[:, i]] for i in range(3)); flip = (np.cross(b - a, c - a) * g[f[:, 0]]).sum() < 0; return p, g, f[:, ::-1] if flip else f

NOSE = [[2.76, .172, 0, .055, .018, .018, 2.4, 2.3, 0], [2.72, .18, 0, .084, .036, .03, 2.8, 2.4, 0], [2.6, .212, 0, .106, .052, .046, 3.4, 2.5, 0], [2.4, .27, 0, .126, .07, .068, 4, 2.6, 0], [2.1, .352, 0, .15, .09, .1, 4.4, 2.6, .1], [1.8, .425, 0, .172, .106, .135, 4.6, 2.6, .2], [1.45, .488, 0, .2, .122, .18, 4.6, 2.6, .25], [1.1, .52, 0, .23, .138, .225, 4.2, 2.6, .25], [.75, .535, 0, .262, .15, .28, 3.8, 2.8, .25], [.3, .53, 0, .295, .16, .34, 3.4, 3, .2], [-.2, .5, 0, .305, .175, .36, 3, 3, .15], [-.8, .42, 0, .25, .19, .3, 2.6, 2.6, .1], [-1.3, .37, 0, .175, .16, .24, 2.4, 2.4, 0], [-1.8, .335, 0, .105, .1, .16, 2.4, 2.4, 0], [-2.05, .33, 0, .078, .07, .08, 2.6, 2.6, 0]]
TUB = [[.92, .6, 0, .17, .045, .1, 3, 2.5, 0], [.7, .625, 0, .235, .07, .15, 3.2, 2.5, 0], [.4, .64, 0, .3, .092, .2, 3.4, 2.5, 0], [0, .655, 0, .335, .112, .22, 3.4, 2.5, 0], [-.3, .665, 0, .342, .118, .22, 3.2, 2.5, 0], [-.6, .635, 0, .3, .118, .22, 2.8, 2.5, 0], [-1, .56, 0, .21, .1, .2, 2.4, 2.4, 0], [-1.4, .45, 0, .12, .07, .15, 2.2, 2.2, 0], [-1.9, .35, 0, .03, .03, .05, 2.2, 2.2, 0]]
SPINE = [[-.1, .905, 0, .098, .084, .08, 2.7, 2.2, 0], [-.2, .9, 0, .112, .1, .11, 2.6, 2.2, 0], [-.45, .865, 0, .125, .128, .17, 2.4, 2.1, 0], [-.8, .775, 0, .124, .178, .2, 2.2, 2.1, 0], [-1.25, .645, 0, .096, .186, .2, 2, 2.1, 0], [-1.7, .51, 0, .058, .15, .15, 2, 2, 0], [-1.98, .44, 0, .038, .1, .09, 2, 2, 0], [-2.05, .425, 0, .02, .05, .06, 2, 2, 0]]
POD = [[.7, .588, .475, .19, .054, .056, 5, 5, .1], [.62, .582, .487, .212, .072, .09, 4.6, 4, .4], [.45, .568, .5, .236, .09, .17, 4, 3, .85], [.15, .545, .505, .256, .106, .27, 3.5, 2.8, .95], [-.25, .5, .492, .264, .12, .33, 3.1, 2.8, .8], [-.65, .425, .45, .246, .126, .3, 2.8, 2.8, .6], [-1.05, .335, .378, .2, .113, .23, 2.6, 2.6, .4], [-1.45, .255, .295, .14, .086, .16, 2.4, 2.4, .2], [-1.95, .19, .2, .06, .04, .08, 2.2, 2.2, 0]]

def split(p, n, f, v): # cuts the triangles along the line v = 0, so that paint ends in a clean edge; also says which side each one is on
    v = np.where(np.abs(v) < 1e-5, 1e-5, v); neg = v[f] < 0; k = neg.sum(1); whole = (k == 0) | (k == 3); g = f[~whole]; m = neg[~whole]; two = m.sum(1) == 2
    lone = np.where(two, (~m).argmax(1), m.argmax(1)); r = np.arange(len(g)); a, b, c = (g[r, (lone + i) % 3] for i in range(3)); q = lambda i, j: (v[i] / (v[i] - v[j]))[:, None]; mid = lambda w, i, j: w[i] + (w[j] - w[i]) * q(i, j)
    ab, ac = len(p) + r, len(p) + len(g) + r; tri = lambda *t: np.stack(t, 1); out = v[a] < 0
    return np.concatenate([p, mid(p, a, b), mid(p, a, c)]), np.concatenate([n, mid(n, a, b), mid(n, a, c)]), np.concatenate([f[whole], tri(a, ab, ac), tri(ab, b, c), tri(ab, c, ac)]), np.concatenate([k[whole] == 3, out, ~out, ~out])

def body(h=.005): # points, normals, triangles, and which triangles are inside an opening
    g = Grid([-2.12, .02, -3 * h], [2.82, 1.04, .82], h); d = g.loft(NOSE); d = smin(d, g.loft(TUB), .05); d = smin(d, g.loft(SPINE), .06)
    pod = g.loft(POD); k = np.interp(g.x, [-1.6, -.4, .5], [.13, .09, .045]).astype(np.float32)[:, None, None]; d = smin(d, pod, k)
    solid = d
    # the cockpit: an opening that narrows to the front, with a rolled edge
    t = np.clip((g.X + .3) / 1.0, 0, 1); hw = .252 - .1 * t ** 2.2; o = np.maximum(np.abs(g.X - .2) - .5, np.abs(g.Z) - hw); r = .1; qx, qz = np.abs(g.X - .2) - .5 + r, np.abs(g.Z) - hw + r; o = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qz, 0) ** 2) + np.minimum(np.maximum(qx, qz), 0) - r; o = np.maximum(o, .4 - g.Y); d = smax(d, -o, .022)
    # letterbox inlets, the airbox mouth and the hot-air exit around the gearbox
    d = smax(d, -g.box([.72, .59, .482], [.34, .033, .163], .03), .012); m = g.loft([[-.5, .87, 0, .06, .06, .06, 2.4, 2.2, 0], [-.05, .908, 0, .078, .064, .062, 2.7, 2.2, 0]]); d = smax(d, -m, .012); d = smax(d, -g.loft([[-2.2, .36, 0, .06, .06, .05, 2.4, 2.4, 0], [-1.8, .37, 0, .05, .05, .04, 2.4, 2.4, 0]]), .01)
    p, n, f = g.mesh(d); f = f[(p[f][:, :, 2] > -h * .02).all(1)]
    p, n, f, inside = split(p, n, f, map_coordinates(solid, ((p - g.lo) / h).T, order=1) + .006); near = np.abs(p[:, 2]) < 1e-5; p[near, 2] = 0; n[near, 2] = 0; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    return p, n, f, inside
