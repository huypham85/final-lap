"""One gloved left hand in two shapes, at ease and closed round a handle, for the pit crew.

  MH_CORE=... MH_DATA=... python hands.py ../../src/people/hands.bin
Its frame: wrist at the origin, x along the hand, y out of its back, z = x cross y; metres.
"""
import sys, struct, numpy as np, mh
V = mh.shape('male', .1, .3, 0, 0, .2, 0); names, par, _, _, W = mh.rig(); F = mh.base()[2]; ps = mh.Pose(V); L = '.L'
hb = [i for i, n in enumerate(names) if n.endswith(L) and n.startswith(('finger', 'metac', 'wrist'))]; w, e = ps.r('wrist.L'), ps.r('lowerarm01.L'); fore = mh.norm(w - e)
near = (W[:, hb].sum(1) > .3) | (((V - w) @ fore > -.42) & (np.linalg.norm(V - w, axis=1) < .9) & (V[:, 0] > 0)); fc = F[near[F].all(1)]; used, ix = np.unique(fc, return_inverse=True); fc = ix.reshape(fc.shape)
def shape(curl, thumb, spread):
    p = mh.Pose(V); k = p.r('finger3-1.L'); f0 = mh.norm(k - w); a = p.r('finger2-1.L') - p.r('finger5-1.L'); p.hand(L, f0, probe, curl, thumb, spread); X = p.skin(V, W)[used]; return X
# which way the palm faces at rest: the fingers droop towards it
k = ps.r('finger3-1.L'); f0 = mh.norm(k - w); a = ps.r('finger2-1.L') - ps.r('finger5-1.L'); n = mh.norm(np.cross(f0, a)); tip = ps.r('finger3-3.L') - k; n = n if n @ tip > 0 else -n; probe = n
R = np.stack([f0, -n, np.cross(f0, -n)]); out = []
def norms(X):
    m = np.zeros_like(X); c = np.cross(X[fc[:, 2]] - X[fc[:, 0]], X[fc[:, 3]] - X[fc[:, 1]])
    for i in range(4): np.add.at(m, fc[:, i], c)
    return m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)
for curl, thumb, spread in ((((16, 20, 12), (20, 24, 14), (24, 27, 15), (28, 30, 16)), (0, 6), 2), (((66, 78, 42), (72, 82, 42), (76, 84, 42), (66, 76, 40)), (38, 34), 0)):
    X = shape(curl, thumb, spread); X = X + norms(X) * .022; Y = (X - w) @ R.T / 10; out.append((Y, norms(X) @ R.T))
# folds of skin and seams between fingers stay darker: how much of the sky each vertex sees, roughly
def shade(Y, N):
    s = np.zeros(len(Y))
    for i in range(len(Y)): d = Y - Y[i]; r = np.linalg.norm(d, axis=1) + 1e-6; c = (d @ N[i]) / r; s[i] = (np.clip(c - .15, 0, 1) * (r < .035)).mean()
    s /= np.percentile(s, 97); return np.clip(1 - .75 * s, .2, 1)
nV = len(used); I = np.concatenate([fc[:, [0, 1, 2]], fc[:, [0, 2, 3]]]).ravel().astype('<u2')
if __name__ == '__main__':
    b = b''.join([(Y * 60000).round().clip(-32767, 32767).astype('<i2').tobytes() + (N * 127).round().astype('i1').tobytes() + (shade(Y, N) * 255).astype('u1').tobytes() for Y, N in out]); open(sys.argv[1], 'wb').write(struct.pack('<II', nV, len(I)) + b + (b'\0' * ((-len(b)) % 2)) + I.tobytes()); print(nV, len(I) // 3, len(b)); print([(Y.min(0).round(3), Y.max(0).round(3)) for Y, _ in out])
    import os
    if os.environ.get('VIEW'):
        import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt; from mpl_toolkits.mplot3d.art3d import Poly3DCollection
        g = plt.figure(figsize=(12, 8))
        for i, (Y, N) in enumerate(out):
            for j, (el, az) in enumerate(((20, 60), (90, -90), (-60, -60))):
                ax = g.add_subplot(2, 3, i * 3 + j + 1, projection='3d'); l = np.clip(N[fc].mean(1) @ mh.norm(np.array([.4, .5, .7])), 0, 1) * .8 + .2; P = Poly3DCollection(Y[fc][:, :, [0, 2, 1]], facecolors=np.stack([l] * 3, 1)); ax.add_collection3d(P); ax.set_xlim(-.05, .2); ax.set_ylim(-.12, .12); ax.set_zlim(-.12, .12); ax.view_init(el, az); ax.set_axis_off()
        plt.tight_layout(); plt.savefig(os.environ['VIEW'], dpi=70)
