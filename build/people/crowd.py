"""Draws the grandstand crowd: every spectator from five sides, three moments each, into one atlas.

  MH_CORE=... MH_DATA=... python crowd.py OUT_DIR [ids]     (needs bpy, numpy, OpenEXR, pillow)

The alpha channel also marks cloth the game may recolour: 0 = nothing, about .7 = shirt or cap, 1 = everything else.
"""
import sys, os, math, random
import numpy as np, bpy, OpenEXR
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mh
from mh import rot, norm, DATA
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
PX, YAW, SS = 112, (-64, -32, 0, 32, 64), 2                 # pixels per metre, camera angles, supersampling
CALM, LIVE = (112, 126, -.13), (124, 186, -.02)              # cell width, height, lowest point (m above the hips' seat)
LAUGH = dict(MouthLeftPullUp=.4, MouthRightPullUp=.4, UpperLipStretched=.6, LeftCheekUp=.7, RightCheekUp=.7, JawDropStretched=.75, NasolabialDeepener=.4)
SMILE = dict(MouthLeftPullUp=.55, MouthRightPullUp=.55, LeftCheekUp=.5, RightCheekUp=.5, UpperLipStretched=.2)
SHOUT = dict(JawDrop=.8, UpperLipUp=.3, LeftInnerBrowUp=.5, RightInnerBrowUp=.5, LeftUpperLidOpen=.4, RightUpperLidOpen=.4)
WATCH = dict(LeftBrowDown=.25, RightBrowDown=.25, LeftLowerLidUp=.3, RightLowerLidUp=.3); AWE = dict(JawDrop=.3, LeftOuterBrowUp=.5, RightOuterBrowUp=.5, LeftInnerBrowUp=.5, RightInnerBrowUp=.5)
M, F = 'male', 'female'; BK, BR, GY, BL, RD = (.018, .015, .014), (.09, .045, .022), (.32, .32, .32), (.42, .27, .12), (.10, .028, .012)
# sex, age, asian, african, weight, muscle, height | hair, its colour | top, trousers colour, cap | pose, face
T1, TL, TS, TJ, TP = 'male_casualsuit04', 'male_casualsuit02', 'male_casualsuit03', 'male_casualsuit05', 'male_casualsuit06'; W1, W2, WS, WE = 'female_casualsuit01', 'female_casualsuit02', 'female_sportsuit01', 'female_elegantsuit01'
JN, DN, KH, CH, WT = (.75, .8, .9), (.28, .3, .36), (.75, .62, .42), (.13, .13, .14), (1.1, 1.1, 1.05)
P = [
 (M, .1, 1, 0, 0, 0, 0, 'short02', BK, T1, JN, 1, 'knees', SMILE), (F, .05, 1, 0, -.3, 0, 0, 'bob01', BK, W1, DN, 0, 'lean', WATCH), (M, .3, 1, 0, .4, 0, -.2, 'short04', BK, TL, CH, 0, 'fold', WATCH),
 (M, .1, .9, 0, -.3, .2, .2, 'short01', BK, T1, KH, 1, 'film', AWE), (F, .1, 1, 0, 0, 0, .1, 'ponytail01', BK, W1, JN, 1, 'film', SMILE), (F, .5, 1, 0, .3, 0, -.2, 'bob02', BK, W2, DN, 0, 'knees', SMILE),
 (M, .7, 1, 0, .2, -.2, -.2, 'short02', GY, TS, CH, 0, 'fold', WATCH), (M, .15, .1, 0, .2, .3, .1, 'short02', BR, T1, KH, 1, 'drink', LAUGH), (M, .2, 0, 1, 0, .3, .1, 'short02', BK, T1, DN, 0, 'lean', SMILE),
 (F, .1, .1, 0, 0, 0, .2, 'long01', BL, W1, JN, 0, 'chin', AWE), (M, .1, 1, 0, 0, .1, 0, 'short03', BK, TJ, JN, 0, 'phone', WATCH), (F, .1, 1, 0, -.2, 0, 0, 'long01', BK, W1, WT, 1, 'talk', LAUGH),
 (M, .4, 1, 0, .6, 0, 0, 'short02', BK, T1, CH, 1, 'lean', WATCH), (M, .1, 1, 0, -.4, 0, 0, 'short04', BK, T1, JN, 0, 'talk', LAUGH), (F, .3, 0, 0, .3, 0, .1, 'bob02', RD, W2, CH, 1, 'drink', SMILE),
 (F, .1, 0, 1, 0, 0, .1, 'braid01', BK, W1, DN, 0, 'fold', SMILE), (M, .5, 0, 0, .7, .1, .1, 'short02', GY, TL, DN, 1, 'knees', WATCH), (M, .05, 1, 0, -.3, 0, -.1, 'short01', BK, TP, JN, 0, 'chin', AWE),
 (F, .6, 1, 0, .1, 0, -.3, 'bob02', GY, WE, CH, 0, 'phone', WATCH), (M, .2, 1, 0, .2, .3, .1, 'short03', BR, T1, DN, 1, 'fold', SMILE), (F, .05, 1, 0, 0, 0, -.1, 'bob01', BR, W2, JN, 1, 'lean', SMILE),
 (M, .3, .5, 0, 0, 0, .2, 'short04', BK, TL, KH, 0, 'film', WATCH), (M, .15, 1, 0, .1, .2, 0, 'short02', BK, T1, WT, 1, 'drink', SMILE), (F, .2, 1, 0, .2, 0, 0, 'ponytail01', BR, W1, CH, 0, 'knees', LAUGH),
 # on their feet
 (M, .1, 1, 0, 0, .2, .1, 'short02', BK, T1, JN, 1, 'arms', SHOUT), (F, .1, 1, 0, 0, 0, 0, 'long01', BK, W1, DN, 0, 'clap', LAUGH), (M, .2, 1, 0, .3, 0, 0, 'short04', BK, T1, CH, 0, 'fist', SHOUT), (F, .1, .2, 0, 0, 0, .2, 'ponytail01', BL, W1, JN, 1, 'wave', LAUGH),
 (M, .2, 0, 1, 0, .4, .4, 'short02', BK, T1, JN, 1, 'clap', LAUGH), (M, .4, 1, 0, .4, 0, 0, 'short02', BK, TL, KH, 1, 'arms', SHOUT), (F, .15, 1, 0, -.2, 0, 0, 'bob01', BK, W2, JN, 0, 'fist', SHOUT), (M, .1, 1, 0, -.2, 0, .2, 'short03', BK, T1, DN, 0, 'wave', LAUGH)]
TINT = {T1, TL, TP, W1, W2, WS}                              # plain tops: drawn white, coloured in the game

# --- Blender
S = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = int(os.environ.get('SPP', 96)); S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'; S.cycles.max_bounces = 5; S.cycles.transparent_max_bounces = 16
S.render.film_transparent = True; S.render.threads_mode = 'FIXED'; S.render.threads = int(os.environ.get('THREADS', 4)); S.render.use_persistent_data = False; S.view_settings.view_transform = 'Standard'
S.render.image_settings.media_type = 'MULTI_LAYER_IMAGE'; S.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; S.render.image_settings.color_depth = '16'
VL = S.view_layers[0]; a = VL.aovs.add(); a.name = 'tint'; a.type = 'VALUE'
def area(loc, tgt, w, h, power, col=(1, 1, 1)):
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y, l.energy, l.color = w, h, power, col; o = bpy.data.objects.new('l', l); S.collection.objects.link(o)
    from mathutils import Vector; o.location = loc; o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
# the lamps under the roof, a little ahead and overhead; the lit track in front; concrete all round. Blender: z up, the figure faces -y
area((0, -3.2, 5.2), (0, 0, .7), 7, .35, 300, (1, .97, .9)); area((0, 1.6, 5.0), (0, 0, .7), 7, .35, 120, (1, .97, .9)); area((0, -7, 1.2), (0, 0, .8), 9, 2.5, 95, (.86, .93, 1))
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.8, .87, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .28
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera = cam; cam.data.type = 'ORTHO'
IMG = {}
def img(p, data=False):
    if p not in IMG: IMG[p] = bpy.data.images.load(p); IMG[p].colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    return IMG[p]
def mat(name, tex=None, normal=None, ao=None, mul=(1, 1, 1), grey=0, rough=.8, spec=.3, alpha=False, tint=0., sss=0., glow=None, nstr=1.4, folds=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; b = N['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = spec
    def mix(kind, f, A, B):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = kind; x.inputs[0].default_value = f; x.clamp_result = False
        for i, v in ((6, A), (7, B)):
            if isinstance(v, tuple): x.inputs[i].default_value = (*v, 1)
            else: L.new(v, x.inputs[i])
        return x.outputs[2]
    col = None
    if tex:
        n = N.new('ShaderNodeTexImage'); n.image = img(tex); col = n.outputs[0]
        if alpha: L.new(n.outputs[1], b.inputs['Alpha'])
        if grey: h = N.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = 1 - grey; L.new(col, h.inputs['Color']); col = h.outputs[0]
    col = mix('MULTIPLY', 1, col, tuple(mul)) if col is not None else mix('MULTIPLY', 1, (1, 1, 1), tuple(mul))
    if ao: n = N.new('ShaderNodeTexImage'); n.image = img(ao, True); col = mix('MULTIPLY', .8, col, n.outputs[0])
    L.new(col, b.inputs['Base Color'])
    if normal: n = N.new('ShaderNodeTexImage'); n.image = img(normal, True); q = N.new('ShaderNodeNormalMap'); q.inputs[0].default_value = nstr; L.new(n.outputs[0], q.inputs[1]); L.new(q.outputs[0], b.inputs['Normal'])
    if folds: # creases the garment maps leave out: long soft ones that hang, short ones across them
        tc = N.new('ShaderNodeTexCoord'); prev = b.inputs['Normal'].links[0].from_socket if b.inputs['Normal'].links else None
        for sc, dist in (((9, 9, 3.2), .016), ((7, 7, 19), .007)):
            mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = sc; mp.inputs['Rotation'].default_value = (.35, .25, 0); L.new(tc.outputs['Object'], mp.inputs[0]); ns = N.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 1; ns.inputs['Detail'].default_value = 2.5; ns.inputs['Distortion'].default_value = 1.1; L.new(mp.outputs[0], ns.inputs['Vector'])
            bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = folds; bp.inputs['Distance'].default_value = dist; L.new(ns.outputs[0], bp.inputs['Height'])
            if prev: L.new(prev, bp.inputs['Normal'])
            prev = bp.outputs[0]
        L.new(prev, b.inputs['Normal'])
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.012, .004, .002); b.inputs['Subsurface Scale'].default_value = 1
    if glow: b.inputs['Emission Color'].default_value = (*glow, 1); b.inputs['Emission Strength'].default_value = 1
    o = N.new('ShaderNodeOutputAOV'); o.aov_name = 'tint'; o.inputs['Value'].default_value = tint; return m
def mesh(name, V, F, m, uv=None, FT=None, sub=0, smooth=True):
    V = np.asarray(V) / 10; V = np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1); F = [list(dict.fromkeys(f)) for f in np.asarray(F).tolist()]
    d = bpy.data.meshes.new(name); d.from_pydata(V.tolist(), [], F); d.materials.append(m)
    if uv is not None: u = d.uv_layers.new(); fl = np.concatenate([np.asarray(t)[:len(f)] for t, f in zip(FT, F)]); u.data.foreach_set('uv', np.asarray(uv)[fl][:, :2].astype(np.float32).ravel())
    if smooth: d.polygons.foreach_set('use_smooth', [True] * len(d.polygons))
    d.update(); o = bpy.data.objects.new(name, d); S.collection.objects.link(o)
    if sub: s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub
    return o

# --- one spectator
def pose_of(ps, kind, k, rnd):
    """k: 0, 1, 2. Seated people look left, ahead and right; people on their feet have two beats and a rest."""
    r = lambda a: (rnd.random() - .5) * 2 * a; stand = kind in ('arms', 'clap', 'fist', 'wave'); hipy = ps.r('upperleg01.L')[1]
    turn = [-46, 0, 46][k] * (1 if not stand else .25) + (r(7) if stand else 0)
    lean = dict(lean=32, chin=24, phone=16, film=2, clap=8, arms=-7, fist=3).get(kind, 5) + (0 if stand else r(3))
    for n, w in (('spine05', .25), ('spine04', .25), ('spine03', .25), ('spine02', .15), ('spine01', .1)): ps.turn(n, rot([0, 1, 0], turn * .28 * w) @ rot([1, 0, 0], (lean - (4 if not stand else 0)) * w))
    down = dict(phone=26).get(kind, 0); hd = turn * .62
    for n, w in (('neck01', .25), ('neck02', .25), ('neck03', .2), ('head', .3)): ps.turn(n, rot([0, 1, 0], hd * w) @ rot([1, 0, 0], (-lean * .72 + down - 3) * w) @ rot([0, 0, 1], (r(5) if n == 'head' else 0)))
    if kind == 'talk': ps.turn('head', rot([0, 1, 0], 14))
    ps.fk(); H = ps.p('spine05'); sh = (ps.p('upperarm01.L') + ps.p('upperarm01.R')) / 2; up, rt = np.array([0, 1., 0]), np.array([1., 0, 0]); fw = np.array([0, 0, 1.])
    hipL, hipR = ps.p('upperleg01.L'), ps.p('upperleg01.R')
    if stand:
        for s, h, q in (('.L', hipL, 1), ('.R', hipR, -1)): ps.limb(s, 'leg', [h[0] + q * .5, ps.r('foot' + s)[1], h[2] + q * .3], [q * .15, 0, 1])
    else:
        wide = dict(lean=1.3, knees=1.2, drink=1.3).get(kind, .9) + r(.4); fl = ps.r('foot.L')[1]
        for s, h, q in (('.L', hipL, 1), ('.R', hipR, -1)): L = np.linalg.norm(ps.r('lowerleg01' + s) - ps.r('upperleg01' + s)); sw = np.linalg.norm(ps.r('foot' + s) - ps.r('lowerleg01' + s)); ps.limb(s, 'leg', [h[0] + q * wide * .9, h[1] - sw + .1, h[2] + L * .92 + r(.5)], [q * .35 + r(.1), 1, .5])
    kn = {s: ps.p('lowerleg01' + s) for s in ('.L', '.R')}; ch = ps.p('spine01'); face = ps.p('head') + ps.Q[ps.id['head']] @ np.array([0, .7, 1.15])
    def arm(s, to, pole, point, palm, curl=(18, 24, 14), thumb=(0, 8), spread=2): ps.limb(s, 'arm', to, pole); ps.hand(s, point, palm, curl, thumb, spread)
    q = {'.L': 1, '.R': -1}
    def onknee(s, f=.78): h = hipL if s == '.L' else hipR; arm(s, h + (kn[s] - h) * f + up * .72 + rt * q[s] * -.1, [q[s] * .5, -.5, -.75], norm(kn[s] - h) * 1 + rt * -q[s] * .35, [0, -1, -.1], (22, 34, 18), (0, 12))
    if kind == 'knees': onknee('.L', .62 + r(.1)); onknee('.R', .7 + r(.1))
    elif kind == 'lean':
        c = (kn['.L'] + kn['.R']) / 2 + up * .55 + fw * -.05
        for s in q: arm(s, c + rt * q[s] * .42 - fw * .55, [q[s], -.5, -.1], [-q[s] * .75, -.25, .8], [-q[s] * .6, .0, -.7], (42, 48, 20), (0, 10))
    elif kind == 'fold':
        for s in q: b = 0 if s == '.L' else 1; arm(s, ch + fw * (1.45 + .30 * b) + rt * -q[s] * .55 - up * (1.15 - .28 * b), [q[s] * 1, -.55, .15], [-q[s], .12, -.25], [0, .1, -1], (25, 30, 15), (0, 0))
    elif kind in ('film', 'phone'):
        c = face + (fw * 2.7 - up * .45 if kind == 'film' else fw * 1.4 - up * 2.7); c = c if kind == 'film' else ch + fw * 2.3 - up * 1.1
        for s in q: arm(s, c + rt * q[s] * .85 - up * .62 - fw * .35, [q[s], -.9, 0], [-q[s] * .25, .95, .25], [-q[s] * .9, 0, -.3], (52, 60, 30), (25, 20))
        ps.phone = (c, rot([0, 1, 0], turn * .5) @ rot([1, 0, 0], 0 if kind == 'film' else 48))
    elif kind == 'drink':
        onknee('.L', .7); c = ch + fw * 2.5 - rt * 1.0 - up * 1.0; arm('.R', c - rt * .62 - fw * .25, [-1, -.7, -.1], [.55, .1, .75], [1, 0, -.3], (48, 55, 30), (30, 10)); ps.cup = c
    elif kind == 'chin': arm('.R', face - up * 1.95 + fw * .1 - rt * .55, [-.4, -1, .5], [.3, .9, -.3], [.35, .1, -1], (75, 85, 40), (0, 10)); onknee('.L', .55)
    elif kind == 'talk': onknee('.L', .55); arm('.R', ch + fw * 2.3 - rt * 1.5 - up * (.7 - .3 * k), [-1, -.6, -.2], [.1, .35, .9], [.5, .8, .2], (12, 18, 10), (0, 0), 5)
    elif kind == 'arms':
        for s in q: b = [.0, .9, 0][k] * (1 if s == '.L' else -.6); arm(s, sh + rt * q[s] * (2.6 - b * .4) + up * (4.6 + b * .5) + fw * .5, [q[s], .2, .25], [q[s] * .12, 1, .05], [-q[s] * .5, .0, 1], (70, 85, 40) if s == '.L' else (10, 14, 8), (20, 25) if s == '.L' else (0, 0), 6) if k < 2 else onhip(ps, arm, s, q[s])
    elif kind == 'clap':
        g = [.12, .95, .3][k]; c = ch + fw * 2.5 + up * (.75 if k < 2 else -1.0)
        for s in q: arm(s, c + rt * q[s] * (g + .1) - up * .5 - fw * .75, [q[s], -.7, 0], [-q[s] * .15, .55, .8], [-q[s], .1, 0], (8, 12, 8) if k < 2 else (30, 35, 20), (0, 5), 3)
    elif kind == 'fist':
        b = [.0, 1.25, 0][k]
        if k < 2: arm('.R', sh - rt * 2.6 + up * (4.3 - b * 1.6) + fw * .7, [-1, -.3, .3], [0, 1, .1], [.4, 0, 1], (80, 90, 45), (30, 35)); arm('.L', ch + rt * 2.4 + fw * 1.9 + up * (-.6 + b * .5), [1, -.8, -.2], [-.2, .8, .4], [-1, 0, 0], (80, 90, 45), (30, 35))
        else: onhip(ps, arm, '.L', 1); onhip(ps, arm, '.R', -1)
    elif kind == 'wave':
        if k < 2: arm('.R', sh - rt * [1.6, 3.2][k] + up * [4.75, 4.2][k] + fw * .4, [-1, 0, .2], [[.25, -.45][k], 1, .05], [0, 0, 1], (6, 8, 6), (0, 0), 7)
        else: onhip(ps, arm, '.R', -1)
        onhip(ps, arm, '.L', 1)
    return stand
def onhip(ps, arm, s, q):
    h = ps.p('upperleg01' + s); arm(s, h + np.array([q * 1.05, -.6, .55]), [q * .6, 0, -1], [0, -1, .15], [-q, 0, 0], (22, 28, 16), (0, 8))
def ball(n, m): u, v = np.meshgrid(np.linspace(0, 2 * np.pi, n, endpoint=False), np.linspace(0, 1, m)); return u.ravel(), v.ravel(), [[j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i] for j in range(m - 1) for i in range(n)]
def cap(V, mt, dark):
    """A baseball cap on this skull: six soft panels, a curved peak, a button and a strap."""
    B = mh.base(); used = np.unique(B[2]); X = V[used]; eye = (V[mh.rig()[2][mh.rig()[0].index('eye.L')]].mean(0) + V[mh.rig()[2][mh.rig()[0].index('eye.R')]].mean(0)) / 2; top = X[:, 1].max(); y0 = eye[1] + .42; ring = X[(np.abs(X[:, 1] - y0) < .12)]
    ex, zf, zb = np.abs(ring[:, 0]).max() + .09, ring[:, 2].max() + .10, ring[:, 2].min() - .12; cz, ez = (zf + zb) / 2, (zf - zb) / 2; ht = top - y0 + .16; u, v, Fc = ball(48, 13)
    th = v * np.pi / 2 * .995; pr = np.cos(th) ** .62; pan = 1 + .012 * np.cos(u * 6); y = y0 + ht * np.sin(th) ** 1.05 - .22 * (1 - v) ** 2 * np.clip(-np.sin(u), 0, 1); D = np.stack([ex * np.cos(u) * pr * pan, y, cz + ez * np.sin(u) * pr * pan], 1); out = [(D, Fc, mt)]
    a = np.linspace(-1, 1, 21); r = np.linspace(0, 1, 7); A, R = np.meshgrid(a, r); an = np.pi / 2 - A * 1.02; L = .78 * np.sqrt(np.clip(1 - np.abs(A) ** 2.6, 0, 1)); bx, bz = ex * np.cos(an), cz + ez * np.sin(an); X2 = bx * (1 + .02 * R); Z2 = bz + L * R; Y2 = y0 + .02 - .10 * R - .20 * np.abs(A) ** 2 * (.35 + .65 * R)
    pk = np.stack([X2.ravel(), Y2.ravel(), Z2.ravel()], 1); Fb = [[j * 21 + i, j * 21 + i + 1, (j + 1) * 21 + i + 1, (j + 1) * 21 + i] for j in range(6) for i in range(20)]; n = len(pk); out.append((np.r_[pk, pk - [0, .06, 0]], Fb + [[q + n for q in f[::-1]] for f in Fb] + [[6 * 21 + i, 6 * 21 + i + 1, 6 * 21 + i + 1 + n, 6 * 21 + i + n] for i in range(20)], mt))
    c = np.array([0, y0 + ht * .56, cz + ez * .80]); s = [(x, y) for y in (-.2, .2) for x in (-.36, .36)]; b = np.array([[x, c[1] + y, cz + ez * (np.cos(np.arcsin(np.clip((c[1] + y - y0) / ht, 0, 1))) ** .62) * np.sqrt(1 - (x / ex) ** 2) + .035] for x, y in s]); out.append((b, [[0, 1, 3, 2]], dark))
    inside = lambda H: _tuck(H, y0 - .05, cz, ex * .97, ez * .97, ht * .95); return out, inside
def _tuck(H, y0, cz, ex, ez, ht):
    H = H.copy(); d = H - [0, y0, cz]; k = H[:, 1] > y0; t = np.clip(d[:, 1] / ht, 0, .98); rr = np.sqrt((d[:, 0] / ex) ** 2 + (d[:, 2] / ez) ** 2); lim = np.sqrt(1 - t ** 2) ** .62 * .96; s = np.where(rr > lim, lim / np.maximum(rr, 1e-6), 1); H[k, 0] *= s[k]; H[k, 2] = cz + d[k, 2] * s[k]; H[k, 1] = y0 + t[k] * ht; return H

def draw(n):
    sex, old, asian, afr, wt, mus, tall, hair, hc, top, legs, capped, kind, face = P[n]; rnd = random.Random(n * 7 + 3)
    f = lambda a: (rnd.random() - .5) * 2 * a; tw = []
    for t, a in (('nose/nose-scale-horiz', .5), ('chin/chin-width', .5), ('mouth/mouth-scale-horiz', .4), ('head/head-scale-horiz', .3), ('eyes/r-eye-scale', 0)):
        v = f(a)
        for suf in ('incr' if v > 0 else 'decr',):
            if os.path.exists(f'{mh.CORE}/targets/{t}-{suf}.target'): tw.append((f'{t}-{suf}', abs(v)))
    V = mh.shape(sex, old, asian, afr, wt, mus, tall, tw); BV, BT, BF, BFT = mh.base(); WB = mh.rig()[4]
    clo = mh.garment(f'clothes/{top}'); hr = mh.garment(f'hair/{hair}'); brow = mh.garment(f'eyebrows/eyebrow{1 + n % 9:03d}'); eyes = mh.garment('eyes/low-poly'); teeth = mh.garment('teeth/teeth_base') if os.path.isdir(f'{DATA}/teeth/teeth_base') else None
    d = f'{DATA}/clothes/{top}/{top}'; stem = lambda s: f'{d}_{s}.png' if os.path.exists(f'{d}_{s}.png') else None
    tintable = top in TINT; age = 'old' if old > .45 else 'middleage' if old > .25 else 'young'; tone = 'dark' if afr > .5 else 'light'; sk = f'{DATA}/skins/textures/{age}_{tone}skinned_{sex}_diffuse' + ('2' if tone == 'light' and n % 2 and os.path.exists(f'{DATA}/skins/textures/{age}_{tone}skinned_{sex}_diffuse2.png') else '') + '.png'
    skm = (1.45, 1.4, 1.35) if tone == 'dark' else ((1.0, .95, .88) if asian > .5 else (1.02, .93, .88)); skm = tuple(x * (1 + f(.08)) for x in skm)
    mskin = mat('skin', sk, mul=skm, rough=.52, spec=.42, sss=.12); meye = mat('eye', f'{DATA}/eyes/materials/brown_eye.png', rough=.08, spec=.6, alpha=True)
    hd = glob_diffuse(hr['dir']); mhair = mat('hair', hd, mul=tuple(min(c * 4.2, 1.6) for c in hc), grey=1, rough=.42, spec=.55, alpha=True); mbrow = mat('brow', brow['dir'] + '/' + brow['name'] + '.png', mul=tuple(min(1, c * 1.5) for c in hc), grey=1, alpha=True, rough=.9)
    mtop = mat('top', None if tintable else stem('diffuse'), stem('normal'), stem('ao'), mul=(.80, .80, .79) if tintable else (.8, .8, .85), rough=.88, spec=.18, tint=1 if tintable else 0, folds=1.); mleg = mat('leg', stem('diffuse'), stem('normal'), stem('ao'), mul=legs, grey=.0 if legs in (JN, DN) else 1, rough=.85, spec=.2, folds=.6)
    mcap = mat('cap', mul=(.78, .78, .77), rough=.86, spec=.2, tint=1); mbad = mat('badge', mul=(.9, .9, .88), rough=.7); mph = mat('phone', mul=(.02, .02, .023), rough=.18, spec=.6); mscr = mat('scr', mul=(.02, .02, .02), rough=.1, glow=(.55, .68, .95)); mlens = mat('lens', mul=(.18, .18, .2), rough=.08, spec=1); mcup = mat('cup', mul=(.85, .1, .07) if n % 2 else (.9, .88, .82), rough=.5); mteeth = mat('teeth', glob_diffuse(teeth['dir']) if teeth else None, mul=(.8, .77, .7), rough=.25, spec=.5)
    Vs = [(clo, mh.fit(clo, V), mh.weights(clo)), (hr, mh.fit(hr, V), mh.weights(hr)), (brow, mh.fit(brow, V), mh.weights(brow)), (eyes, mh.fit(eyes, V), mh.weights(eyes))] + ([(teeth, mh.fit(teeth, V), mh.weights(teeth))] if teeth else [])
    head = mh.rig()[0].index('head'); parts, tuck = cap(V, mcap, mbad) if capped else ([], None)
    if tuck: Vs[1] = (hr, tuck(Vs[1][1]), Vs[1][2])
    keep = ~np.isin(BF, list(clo['dele'])).any(1)
    # shirt and trousers are separate pieces of one mesh: tell them apart by where they hang
    CF = clo['F']; comp = pieces(CF, len(clo['idx'])); hem = {c: Vs[0][1][comp == c][:, 1].mean() for c in np.unique(comp)}; crotch = V[:, 1].min() + .0; navel = mh.Pose(V).r('spine05')[1]; is_top = np.array([hem[c] > navel - .2 for c in comp]); ft = is_top[CF[:, 0]]
    nr = normals(Vs[0][1], CF); g0 = np.clip((mh.Pose(V).r('spine01')[1] - Vs[0][1][:, 1]) / 4.5, 0, 1); loose = Vs[0][1] + nr * np.where(is_top, .05 + .09 * g0, .05)[:, None]
    live = n >= 24; cw, chh, low = LIVE if live else CALM; rows = []
    for k in range(3):
        for o in [o for o in bpy.data.objects if o.type == 'MESH']: bpy.data.meshes.remove(o.data)
        ps = mh.Pose(V)
        for j, R in mh.expression({a: b * (.55 if live and k == 2 else 1) for a, b in face.items()}).items(): ps.turn(j, R)
        ps.phone = ps.cup = None; stand = pose_of(ps, kind, k, random.Random(n * 31 + (k if live else 0)))
        base_y = ps.r('foot.L')[1] - .9 if stand else ps.p('upperleg01.L')[1] - .95   # sole, or the seat under the thighs
        if stand: base_y += 4.0                                                    # the game puts every figure at seat height
        off = np.array([ps.p('spine05')[0] * .5, base_y, ps.p('spine05')[2]]); sk_ = lambda X, W: ps.skin(X, W) - off
        mesh('body', sk_(V, WB), BF[keep], mskin, BT, BFT[keep], 1); C = sk_(loose, Vs[0][2])
        for sel, m in ((ft, mtop), (~ft, mleg)):
            if sel.any(): mesh('clo', C, CF[sel], m, clo['VT'], clo['FT'][sel], 1)
        for (g, X, W), m in zip(Vs[1:], (mhair, mbrow, meye, mteeth)): mesh(g['name'], sk_(X, W), g['F'], m, g['VT'], g['FT'], 0)
        for X, Fq, m in parts: W = np.zeros((len(X), WB.shape[1]), np.float32); W[:, head] = 1; mesh('cap', sk_(X, W), Fq, m)
        if ps.phone is not None:
            c, R = ps.phone; bx = lambda s, o=(0, 0, 0): np.array([[x * s[0] + o[0], y * s[1] + o[1], z * s[2] + o[2]] for x in (-.5, .5) for y in (-.5, .5) for z in (-.5, .5)]) @ R.T + c - off; Q = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
            wd = (1.55, .75, .08) if kind == 'film' else (.75, 1.55, .08); mesh('ph', bx(wd), Q, mph, smooth=False); mesh('sc', bx((wd[0] * .94, wd[1] * .92, .01), (0, 0, -.05)), Q, mscr, smooth=False); mesh('ln', bx((.26, .26, .03), (wd[0] * .36, wd[1] * .2, .05)), Q, mlens, smooth=False)
        if ps.cup is not None: u, v, Fc = ball(20, 2); X = np.stack([np.cos(u) * (.36 + .1 * v), (v - .5) * 1.25, np.sin(u) * (.36 + .1 * v)], 1) + ps.cup - off; mesh('cup', X, Fc, mcup)
        for yaw in YAW:
            t = math.radians(yaw); pit = math.radians(-5); cam.data.ortho_scale = max(cw, chh) / PX; S.render.resolution_x, S.render.resolution_y = cw * SS, chh * SS
            cx = -math.sin(t) * (0 if live else .23); mid = low + chh / PX / 2; dr = np.array([math.sin(t) * math.cos(pit), -math.cos(t) * math.cos(pit), math.sin(pit)]); cam.location = np.array([0, 0, mid]) + dr * 6 + cx * np.array([math.cos(t), math.sin(t), 0]); cam.rotation_euler = (math.pi / 2 - pit, 0, t)
            S.render.filepath = f'{OUT}/_{n}.exr'; bpy.ops.render.render(write_still=True); rows.append(read(S.render.filepath, cw, chh))
    strip = np.concatenate(rows, 1); Image.fromarray(strip, 'RGBA').save(f'{OUT}/{n:02d}.png'); os.remove(f'{OUT}/_{n}.exr'); print('figure', n, flush=True)
    for m in list(bpy.data.materials): bpy.data.materials.remove(m)
def glob_diffuse(d): import glob; l = sorted(glob.glob(d + '/*diffuse*.png')) or sorted(glob.glob(d + '/*.png')); return l[0] if l else None
def normals(X, F): a = np.cross(X[F[:, 2]] - X[F[:, 0]], X[F[:, 3]] - X[F[:, 1]]); n = np.zeros_like(X); [np.add.at(n, F[:, i], a) for i in range(4)]; return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def pieces(F, n):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    a, b = np.r_[F[:, 0], F[:, 1], F[:, 2]], np.r_[F[:, 1], F[:, 2], F[:, 3]]; return connected_components(coo_matrix((np.ones(len(a)), (a, b)), (n, n)))[1]
def read(p, w, h):
    f = OpenEXR.File(p, separate_channels=True); C = {f'{i}.{k}': v for i, q in enumerate(f.parts) for k, v in q.channels.items()}; g = lambda suf: next(np.asarray(v.pixels, np.float32) for k, v in C.items() if k.endswith(suf)); R = np.stack([g('Combined.' + c) for c in 'RGBA'], -1); t = next((np.asarray(v.pixels, np.float32) for k, v in C.items() if '.tint' in k), None)
    dn = lambda x: x.reshape(h, SS, w, SS, -1).mean((1, 3)); R = dn(R); t = dn(t[..., None])[..., 0]; a = np.clip(R[..., 3], 0, 1); c = R[..., :3] / np.maximum(a, 1e-3)[..., None]; mk = np.clip(t / np.maximum(a, 1e-3), 0, 1)
    # carry colour out past the edge so mipmaps do not pick up black
    ok = a > .35
    for _ in range(6):
        s = np.zeros_like(c); m = np.zeros(a.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)): s += np.roll(c * ok[..., None], (dy, dx), (0, 1)); m += np.roll(ok, (dy, dx), (0, 1))
        new = ~ok & (m > 0); c[new] = s[new] / m[new][:, None]; ok |= new
    c = np.clip(c, 0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055); return (np.concatenate([c, (a * (1 - .3 * mk))[..., None]], -1) * 255 + .5).astype(np.uint8)
if __name__ == '__main__':
    for n in ([int(x) for x in sys.argv[2].split(',')] if len(sys.argv) > 2 else range(len(P))): draw(n)
