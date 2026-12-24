"""MakeHuman figures without MakeHuman: shape, clothes, skeleton, face and pose, solved with numpy.

Reads the CC0 base mesh, targets, rig and face poses from a checkout of makehumancommunity/makehuman (CORE)
and the bundled clothes, hair and skins, also CC0, from a MakeHuman data folder (DATA).
Lengths are decimetres, y up, z ahead of the figure, x to its left.
"""
import os, json, glob, functools
import numpy as np
CORE, DATA = os.environ['MH_CORE'], os.environ['MH_DATA']
norm = lambda v: v / max(np.linalg.norm(v), 1e-9)
def rot(axis, deg):
    a, t = norm(np.asarray(axis, float)), np.radians(deg); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K
def between(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); c = a @ b
    if c < -.9999: return rot(np.cross(a, [1, 0, 0]) if abs(a[0]) < .9 else np.cross(a, [0, 1, 0]), 180)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)

@functools.cache
def base():
    V, VT, F, FT = [], [], [], []; g = ''
    for l in open(f'{CORE}/3dobjs/base.obj'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': V.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': VT.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': g = p[1]
        elif p[0] == 'f' and g == 'body': q = [x.split('/') for x in p[1:]]; F.append([int(x[0]) - 1 for x in q]); FT.append([int(x[1]) - 1 for x in q])
    return np.array(V), np.array(VT), np.array(F), np.array(FT)
@functools.cache
def target(name):
    a = np.array([l.split()[:4] for l in open(f'{CORE}/targets/{name}.target') if l.strip() and l[0] != '#'], float).reshape(-1, 4); return a[:, 0].astype(int), a[:, 1:4]
@functools.cache
def rig():
    r = json.load(open(f'{CORE}/rigs/default.mhskel')); w = json.load(open(f'{CORE}/rigs/default_weights.mhw'))['weights']
    B, order = r['bones'], []
    def add(n):
        if n in order: return
        if B[n]['parent']: add(B[n]['parent'])
        order.append(n)
    for n in B: add(n)
    W = np.zeros((len(base()[0]), len(order)), np.float32)
    for n, l in w.items():
        if n in order and l: a = np.array(l); W[a[:, 0].astype(int), order.index(n)] = a[:, 1]
    s = W.sum(1); W[s < 1e-6, order.index('root')] = 1; W /= W.sum(1, keepdims=True)
    return order, [order.index(B[n]['parent']) if B[n]['parent'] else -1 for n in order], [r['joints'][B[n]['head']] for n in order], [r['joints'][B[n]['tail']] for n in order], W
@functools.cache
def faces():
    names = json.load(open(f'{CORE}/poseunits/face-poseunits.json'))['framemapping']; J, ch, rows, mot = [], [], [], False
    for l in open(f'{CORE}/poseunits/face-poseunits.bvh'):
        p = l.split()
        if not p: continue
        if p[0] in ('ROOT', 'JOINT'): J.append(p[1])
        elif p[0] == 'CHANNELS': ch.append(int(p[1]))
        elif p[0] == 'MOTION': mot = True
        elif mot and p[0] not in ('Frames:', 'Frame'): rows.append([float(x) for x in p])
    C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float) # the file is z up
    out = {}
    for n, r in zip(names, rows):
        k, d = 0, {}
        for j, c in zip(J, ch):
            e = r[k + c - 3:k + c]; k += c
            if max(map(abs, e)) > .01: d[j] = C @ rot([1, 0, 0], e[0]) @ rot([0, 1, 0], e[1]) @ rot([0, 0, 1], e[2]) @ C.T
        out[n] = d
    return out
def rotvec(R): t = np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1)); return np.zeros(3) if t < 1e-6 else t / (2 * np.sin(t)) * np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]])
def expression(units):
    acc = {}
    for u, w in units.items():
        for j, R in faces()[u].items(): acc[j] = acc.get(j, 0) + rotvec(R) * w
    return {j: rot(v, np.degrees(np.linalg.norm(v))) for j, v in acc.items() if np.linalg.norm(v) > 1e-6}

def shape(sex='male', old=0., asian=1., african=0., weight=0., muscle=0., tall=0., tweak=()):
    """weight, muscle and tall run from -1 to 1; old from 0 to 1."""
    V = base()[0].copy(); cau = 1 - asian - african
    def put(n, w):
        if abs(w) > 1e-3: i, d = target(n); V[i] += d * w
    for age, a in (('young', 1 - old), ('old', old)):
        for e, w in (('asian', asian), ('african', african), ('caucasian', cau)): put(f'macrodetails/{e}-{sex}-{age}', a * w)
        for m, mw in (('min', max(0, -muscle)), ('average', 1 - abs(muscle)), ('max', max(0, muscle))):
            for g, gw in (('min', max(0, -weight)), ('average', 1 - abs(weight)), ('max', max(0, weight))):
                w = a * mw * gw
                if w > 1e-3:
                    put(f'macrodetails/universal-{sex}-{age}-{m}muscle-{g}weight', w)
                    if tall: put(f'macrodetails/height/{sex}-{age}-{m}muscle-{g}weight-{"max" if tall > 0 else "min"}height', w * abs(tall))
    for n, w in tweak: put(n, w)
    return V

@functools.cache
def garment(path):
    """A .mhclo and its mesh: how each vertex hangs on the body."""
    f = path if path.endswith('.mhclo') else glob.glob(f'{DATA}/{path}/*.mhclo')[0]; sc, idx, wt, off, dele, mode = {}, [], [], [], set(), None
    for l in open(f):
        p = l.split()
        if not p or p[0][0] == '#': continue
        if p[0] in ('x_scale', 'y_scale', 'z_scale'): sc['xyz'.index(p[0][0])] = (int(p[1]), int(p[2]), float(p[3])); continue
        if p[0] == 'verts': mode = 'v'; continue
        if p[0] == 'delete_verts': mode = 'd'; continue
        if mode == 'v' and p[0].lstrip('-').isdigit():
            if len(p) >= 9: idx.append([int(x) for x in p[:3]]); wt.append([float(x) for x in p[3:6]]); off.append([float(x) for x in p[6:9]])
            else: idx.append([int(p[0])] * 3); wt.append([1, 0, 0]); off.append([0, 0, 0])
        elif mode == 'd':
            k = 0
            while k < len(p):
                if k + 2 < len(p) and p[k + 1] == '-': dele.update(range(int(p[k]), int(p[k + 2]) + 1)); k += 3
                elif p[k].isdigit(): dele.add(int(p[k])); k += 1
                else: k += 1
    z = np.load(f[:-6] + '.npz'); return dict(idx=np.array(idx), wt=np.array(wt), off=np.array(off), sc=sc, dele=dele, F=z['fvert'], FT=z['fuvs'], VT=z['texco'], dir=os.path.dirname(f), name=os.path.basename(f)[:-6])
def fit(g, V):
    s = np.array([abs(V[g['sc'][a][0], a] - V[g['sc'][a][1], a]) / g['sc'][a][2] if a in g['sc'] else 1. for a in range(3)])
    return (V[g['idx']] * g['wt'][..., None]).sum(1) + g['off'] * s
def weights(g):
    W = rig()[4]; w = (W[g['idx']] * np.clip(g['wt'], 0, None)[..., None]).sum(1); return w / np.maximum(w.sum(1, keepdims=True), 1e-6)

class Pose:
    """Joint rotations are kept in world axes. Arms and legs are placed by where the wrist or ankle has to be."""
    def __init__(s, V):
        s.names, s.par, h, t, _ = rig(); s.id = {n: i for i, n in enumerate(s.names)}; s.V = V
        s.rest = np.array([V[j].mean(0) for j in h]); s.tail = np.array([V[j].mean(0) for j in t]); s.loc = {}; s.glob = {}; s.shift = np.zeros(3); s.fk()
    def r(s, n): return s.rest[s.id[n]]
    def p(s, n): return s.P[s.id[n]]
    def turn(s, n, R): s.loc[n] = R @ s.loc.get(n, np.eye(3)); return s
    def fk(s):
        n = len(s.names); s.Q = np.zeros((n, 3, 3)); s.P = np.zeros((n, 3))
        for i, nm in enumerate(s.names):
            p = s.par[i]; Qp = s.Q[p] if p >= 0 else np.eye(3); s.P[i] = s.P[p] + Qp @ (s.rest[i] - s.rest[p]) if p >= 0 else s.rest[i] + s.shift
            s.Q[i] = s.glob[nm] if nm in s.glob else Qp @ s.loc.get(nm, np.eye(3))
        return s
    def limb(s, side, kind, to, pole):
        a, a2, b, b2, c = [x + side for x in (('upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist') if kind == 'arm' else ('upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot'))]
        s.fk(); A = s.p(a); l1, l2 = np.linalg.norm(s.r(b) - s.r(a)), np.linalg.norm(s.r(c) - s.r(b)); d = np.asarray(to, float) - A; D = np.clip(np.linalg.norm(d), .4, l1 + l2 - .03); d = norm(d)
        pole = np.asarray(pole, float); e = norm(pole - d * (pole @ d)); h = (l1 * l1 + D * D - l2 * l2) / (2 * D); el = A + d * h + e * np.sqrt(max(0, l1 * l1 - h * h)); Qp = s.Q[s.par[s.id[a]]]
        # keep the hinge axis across the bend, so the elbow and knee fold the way they are built
        def frame(x, hinge): x = norm(x); z = norm(hinge - x * (x @ hinge)); return np.stack([x, z, np.cross(x, z)], 1)
        hz = np.cross(d, e); u0, w0 = s.r(b) - s.r(a), s.r(c) - s.r(b); hr = np.cross(u0, w0) if np.linalg.norm(np.cross(norm(u0), norm(w0))) > .05 else np.cross(u0, [0, 0, -1. if kind == 'arm' else 1.])
        if kind == 'arm': hr = -hr if hr @ np.cross(u0, [0, 0, 1.]) < 0 else hr; hr = np.cross(u0, w0)
        Qu = frame(el - A, -hz) @ frame(u0, hr).T; end = A + d * D; Ql = frame(end - el, -hz) @ frame(w0, hr).T
        s.glob[a] = s.glob[a2] = Qu; s.glob[b] = s.glob[b2] = Ql; s.fk(); return s
    def hand(s, side, point, palm, curl=(20, 25, 15), thumb=(0, 0), spread=0):
        """point: where the fingers lead; palm: the way the palm faces."""
        k = s.r('finger3-1' + side); w = s.r('wrist' + side); f0 = norm(k - w); a0 = s.r('finger2-1' + side) - s.r('finger5-1' + side); n0 = norm(np.cross(f0, a0)) * (1 if side == '.L' else -1)
        n0 = n0 if n0 @ (s.r('finger3-3' + side) - k - f0 * (f0 @ (s.r('finger3-3' + side) - k))) > -.05 else -n0
        f = norm(np.asarray(point, float)); n = np.asarray(palm, float); n = norm(n - f * (f @ n)); fr = lambda x, y: np.stack([x, y, np.cross(x, y)], 1); Q = fr(f, n) @ fr(f0, n0).T
        Qa = s.Q[s.id['lowerarm01' + side]]; half = rot((v := rotvec(Q @ Qa.T)) / max(np.linalg.norm(v), 1e-6), np.degrees(np.linalg.norm(v)) * .45) if np.linalg.norm(rotvec(Q @ Qa.T)) > 1e-3 else np.eye(3)
        ax = norm(s.r('lowerarm02' + side) - s.r('lowerarm01' + side)); axw = Qa @ ax; tw = rotvec(half) @ axw; s.glob['lowerarm02' + side] = rot(axw, np.degrees(tw)) @ Qa; s.glob['wrist' + side] = Q
        hinge = norm(np.cross(f0, n0))
        for i in range(2, 6):
            for j, c in enumerate(curl if np.isscalar(curl[0]) else curl[i - 2], 1): R = rot(hinge, c); R = rot(n0, spread * (i - 3.5) * (1 if side == '.L' else -1)) @ R if j == 1 else R; s.loc[f'finger{i}-{j}{side}'] = R
        t0 = norm(s.tail[s.id['finger1-3' + side]] - s.r('finger1-1' + side)); ta = norm(np.cross(t0, n0)); s.loc['finger1-1' + side] = rot(f0, thumb[0] * (1 if side == '.L' else -1)); s.loc['finger1-2' + side] = rot(ta, thumb[1]); s.loc['finger1-3' + side] = rot(ta, thumb[1]); s.fk(); return s
    def skin(s, V, W):
        s.fk(); T = np.zeros((len(s.names), 3, 4)); T[:, :, :3] = s.Q; T[:, :, 3] = s.P - np.einsum('nij,nj->ni', s.Q, s.rest)
        M = np.einsum('vn,nij->vij', W, T, optimize=True); return np.einsum('vij,vj->vi', M[:, :, :3], V) + M[:, :, 3]
