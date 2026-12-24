"""The daytime sky: fair-weather clouds, marched through with the sun where the game has it.
  python build/sky/make.py out.png [width 3072]     (needs numpy, scipy, pillow)
The picture covers the upper half of the sky: across is the heading, up is the height, finer towards the horizon.
Red is how much sun a cloud returns, green how much light of the sky, blue how solid it is.
"""
import sys, numpy as np; from multiprocessing import Pool; from scipy.ndimage import map_coordinates, gaussian_filter; from scipy.spatial import cKDTree; from PIL import Image
OUT = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 3072; H = W // 4; SUN = np.array([-17, 22, 14.]); SUN /= np.linalg.norm(SUN); LO, HI = 900., 3000.; EARTH = 6.4e6
R = np.random.default_rng(11); N = 96
def value(n, f): g = R.random((f,) * n); c = np.stack(np.meshgrid(*[np.arange(N) / N * f] * n, indexing='ij')); return map_coordinates(g, c, order=3, mode='grid-wrap')
def worley(f): p = R.random((f ** 3, 3)); c = np.stack(np.meshgrid(*[np.arange(N) / N] * 3, indexing='ij'), -1).reshape(-1, 3); d, _ = cKDTree(p, boxsize=1).query(c); return np.clip(1 - d.reshape(N, N, N) * f * .95, 0, 1)
unit = lambda a: (a - a.min()) / (a.max() - a.min())
SHAPE = unit(unit(sum(value(3, 4 * 2 ** i) / 2 ** i for i in range(3))) * .5 + (worley(4) * .55 + worley(8) * .3 + worley(16) * .15)).astype('f4'); FINE = unit(worley(6) * .55 + worley(12) * .3 + worley(24) * .15).astype('f4')
M = 512; mg = np.stack(np.meshgrid(np.arange(M) / M, np.arange(M) / M, indexing='ij')); cov = sum(map_coordinates(R.random((f, f)), mg * f, order=3, mode='grid-wrap') * a for f, a in ((9, 1), (21, .62), (47, .34))); COV = ((np.argsort(np.argsort(cov.ravel())) / cov.size).reshape(M, M)).astype('f4')
def look(t, p): return map_coordinates(t, (p % 1) * np.array(t.shape)[:, None], order=1, mode='grid-wrap')
def density(x, h, z, fine=True):
    k = np.clip((h - LO) / (HI - LO), 0, 1); c = look(COV, np.stack([x, z]) / 30000); c = np.clip((c - .5) / .5, 0, 1); top = .16 + .84 * c # wider clouds stand taller
    body = np.clip(k / .04, 0, 1) * np.clip(1 - (k / top) ** 1.6, 0, 1) * (c > 0); s = look(SHAPE, np.stack([x, h * 1.2, z]) / 5400) * .66 + look(SHAPE, np.stack([z, h * 1.1, x]) / 2100) * .34
    d = np.clip((s - (1 - .62 * c ** .5 * body ** .6 - .04)) / .3, 0, 1) * (body > 0)
    if fine:
        i = d > 0; q = look(FINE, np.stack([x[i], h[i] * 1.1, z[i]]) / 1600) * .5 + look(FINE, np.stack([z[i], h[i], x[i]]) / 600) * .32 + look(FINE, np.stack([h[i], x[i], z[i]]) / 230) * .18; d[i] = np.clip((d[i] - (1 - q) * .52) / .62, 0, 1)
    return d
SIG = .016 # how quickly light is lost inside a cloud, per metre
def row(j):
    rg = np.random.default_rng(j); v = (H - j - .5) / H; el = np.pi / 2 * v ** 1.4; az = (np.arange(W) + .5) / W * 2 * np.pi - np.pi; dx, dz, dy = np.sin(az) * np.cos(el), np.cos(az) * np.cos(el), np.sin(el)
    reach = lambda h: -EARTH * dy + np.sqrt((EARTH * dy) ** 2 + 2 * EARTH * h); a, b = reach(LO), min(reach(HI), reach(LO) + 26000); n = 72; ds = (b - a) / n; T = np.ones(W); sun = np.zeros(W); amb = np.zeros(W); mu = dx * SUN[0] + dy * SUN[1] + dz * SUN[2]; hg = lambda g: (1 - g * g) / (1 + g * g - 2 * g * mu) ** 1.5; ph = .62 * hg(.62) * .55 + .38 * hg(-.15) + .22
    far = np.exp(-a / 52000); j0 = rg.random(W)
    for i in range(n):
        t = a + (i + j0) * ds; x, z, y = dx * t, dz * t, dy * t; h = y + t * t / (2 * EARTH); w = T > .01
        if not w.any(): break
        d = np.zeros(W); d[w] = density(x[w], h[w], z[w]); k = np.flatnonzero(d > .004)
        if not len(k): continue
        od = np.zeros(len(k)); s0 = 0
        for s1 in (50, 130, 270, 520, 950): m = (s0 + s1) / 2; hh = h[k] + SUN[1] * m; od += density(x[k] + SUN[0] * m, hh, z[k] + SUN[2] * m, s1 < 300) * (hh < HI) * (s1 - s0); s0 = s1
        lit = np.exp(-od * SIG) * .72 + np.exp(-od * SIG * .22) * .28; kk = np.clip((h[k] - LO) / (HI - LO), 0, 1); st = 1 - np.exp(-d[k] * SIG * ds * 1.0); g = T[k] * st; sun[k] += g * lit * ph[k]; amb[k] += g * (.42 + .58 * np.clip(kk * 2.2, 0, 1)); T[k] *= 1 - st
    # thin ice clouds far above
    t = reach(9000); x, z = dx * t, dz * t; f = .55 * look(COV, np.stack([x + z * .3, z * .22 - x * .1]) / 60000) + .3 * look(COV, np.stack([x * 1.1, z * .3]) / 17000 + .4) + .15 * look(COV, np.stack([x, z * .35]) / 6000 + .2); ci = np.clip((f - .52) / .4, 0, 1) ** 1.3 * .42 * np.exp(-t / 90000); sun += T * ci * (.5 + .5 * ph); amb += T * ci; T = T * (1 - ci)
    al = 1 - T; e = np.maximum(al, 1e-3); return np.stack([sun / e, amb / e, al * far], 1)
if __name__ == '__main__':
    with Pool(4) as p: A = np.stack(p.map(row, range(H), chunksize=4)).astype('f4')
    al = A[..., 2]; w = gaussian_filter(al, .55, mode=('nearest', 'wrap')); q = [(gaussian_filter(A[..., i] * al, 9, mode=('nearest', 'wrap')) + .02 * m) / (gaussian_filter(al, 9, mode=('nearest', 'wrap')) + .02) for i, m in ((0, .5), (1, .8))] # colour carries on past the edge of a cloud
    c = [(gaussian_filter(A[..., i] * al, .55, mode=('nearest', 'wrap')) + .004 * q[i]) / (w + .004) for i in (0, 1)]; k = np.clip(w / .3, 0, 1); c = [c[i] * k + q[i] * (1 - k) for i in (0, 1)]; print('sun', np.percentile(c[0][al > .3], [1, 50, 99]).round(3), 'cover', (al > .3).mean().round(3))
    w = np.clip((w - .035) / .965, 0, 1); c[0] = np.minimum(c[0], 1.35) # nothing that is almost clear air
    Image.fromarray((np.clip(np.stack([np.sqrt(c[0] / 1.6), c[1], w], -1), 0, 1) * 255 + .5).astype('u1')).save(OUT)
    y = np.linspace(1, 0, H)[:, None, None] ** 1.4; sky = np.array([.36, .52, .74]) * (1 - y) + np.array([.055, .15, .40]) * y; im = sky * (1 - w[..., None]) + w[..., None] * (c[0][..., None] * np.array([1., .95, .87]) * 1.1 + c[1][..., None] * np.array([.2, .26, .35])); im = np.clip(im * 1.25, 0, 4); im = np.clip(im * (2.51 * im + .03) / (im * (2.43 * im + .59) + .14), 0, 1) ** (1 / 2.2); Image.fromarray((im * 255).astype('u1')).save(OUT.replace('.png', '-look.png'))
