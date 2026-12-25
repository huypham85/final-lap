"""Conifers for the forest and mountain circuits: grown twig by twig, then drawn from eight sides like the palms (build/palm/make.py).
  python build/fir/make.py outdir [cell 512]     (needs bpy, numpy, scipy, pillow)
Rows of the sheet: a spruce, a pine with an open crown. Used by makeTrees in src/render/scans.js.
"""
import sys, numpy as np, bpy; from PIL import Image
OUT = sys.argv[1]; CELL = int(sys.argv[2]) if len(sys.argv) > 2 else 512
def grow(seed, pine):
    r = np.random.default_rng(seed); V, F, C, n = [], [], [], [0]
    def add(v, f, c): V.append(np.asarray(v, float)); F.extend([[i + n[0] for i in q] for q in f]); C.append(np.broadcast_to(np.asarray(c, float), (len(v), 3))); n[0] += len(v)
    def rod(P, R, c, k=7): # a tapering branch along points P
        P = np.asarray(P); m = len(P); d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9; a = np.cross(d, [.31, .2, .93]); a /= np.linalg.norm(a, axis=1)[:, None] + 1e-9; b = np.cross(d, a); q = np.arange(k) / k * 6.283
        add((P[:, None] + (a[:, None] * np.cos(q)[None, :, None] + b[:, None] * np.sin(q)[None, :, None]) * np.asarray(R)[:, None, None]).reshape(-1, 3), [[i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j] for i in range(m - 1) for j in range(k)], c)
    def needles(p, d, l, m, c, spread): # a brush of needles along a twig
        for _ in range(m):
            t = r.random(); o = r.normal(0, 1, 3); o -= d * (o @ d); o /= np.linalg.norm(o) + 1e-9; g = d * (1 - spread) + o * spread; g /= np.linalg.norm(g); w = np.cross(g, r.normal(0, 1, 3)); w /= np.linalg.norm(w) + 1e-9; b = p + d * l * t; e = b + g * .016 * (.7 + .6 * r.random()); w = w * .0021; add([b - w, b + w, e], [[0, 1, 2]], c * (.65 + .7 * r.random()))
    up = np.array([0, 1., 0])
    if not pine: # spruce: whorls of drooping branches from the ground to the tip
        H = .955; rod([[0, H * t, 0] for t in np.linspace(0, 1, 14)], .0125 * (1 - np.linspace(0, .96, 14)), [.12, .085, .06])
        y = .05; k = 0
        while y < H - .012:
            f = y / H; L = .235 * (1 - f) ** .92 + .003; m = 9 if f < .8 else 6
            for b in range(m):
                a = b / m * 6.283 + k * .7 + r.normal(0, .13); o = np.array([np.cos(a), 0, np.sin(a)]); s = np.array([-np.sin(a), 0, np.cos(a)]); l = L * (.72 + .5 * r.random()); t = np.linspace(0, 1, 9); rise = .32 * f - .12; P = np.array([0, y, 0]) + o * (l * t)[:, None] + up * (l * (rise * t - .62 * (1 - f * .6) * t ** 1.6 + .38 * (1 - f * .5) * t ** 3.2))[:, None]
                rod(P, .0032 * (1 - .8 * t) * (.5 + 1.2 * (1 - f)), [.13, .095, .06], 4); base = np.array([.035, .075, .034]) * (.8 + .45 * r.random())
                for i in range(1, 9):
                    for z in (-1, 1):
                        for q in range(2):
                            p = P[i] - (P[i] - P[i - 1]) * .5 * q; d = o * .75 + s * z * .8 - up * .16 + r.normal(0, .1, 3); d /= np.linalg.norm(d); w = l * .36 * (1.1 - i / 9) + .009 * min(1, 5 * (1 - f)) + .001; needles(p, d, w, 9 + int(60 * w), base * (1 + .5 * i / 9), .55)
                needles(P[-3], (P[-1] - P[-3]) / (np.linalg.norm(P[-1] - P[-3]) + 1e-9), np.linalg.norm(P[-1] - P[-3]), 10, base * 1.6, .5)
            y += .034 * (1 - .5 * f); k += 1
        needles(np.array([0, H - .05, 0]), up, .07, 60, np.array([.05, .1, .045]), .5)
    else: # pine: a bare, reddish trunk and clouds of long needles
        t = np.linspace(0, 1, 16); T = np.stack([.03 * np.sin(t * 3), .80 * t, .02 * np.sin(t * 4 + 1)], 1); rod(T, .0145 * (1 - .75 * t), [.20, .115, .07], 10)
        for b in range(34):
            f = .5 + .5 * b / 33; i = min(14, int(f * 15)); p0 = T[i] + (T[i + 1] - T[i]) * (f * 15 - i); a = b * 2.4 + r.normal(0, .3); o = np.array([np.cos(a), 0, np.sin(a)]); l = (.29 * (1 - ((f - .62) / .55) ** 2) + .03) * (.75 + .4 * r.random()); u = np.linspace(0, 1, 8); P = p0 + o * (l * u)[:, None] + up * (l * (.25 + .75 * (f - .5)) * u ** 1.4)[:, None] + r.normal(0, .004, (8, 3)); rod(P, .0062 * (1 - .7 * u), [.17, .10, .065], 5)
            for _ in range(15):
                e = P[min(7, 3 + int(5 * r.random()))] + r.normal(0, 1, 3) * [.034, .017, .034]; base = np.array([.052, .088, .036]) * (.75 + .5 * r.random()); 
                for _ in range(13): d = r.normal(0, 1, 3) + up * .8; d /= np.linalg.norm(d); needles(e, d, .021, 12, base, .45)
    return np.vstack(V), F, np.vstack(C)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 3; sc.render.film_transparent = True; sc.render.resolution_x = CELL * 8; sc.render.resolution_y = CELL * 2; sc.render.threads_mode = 'AUTO'; sc.view_settings.view_transform = 'Standard'
wd = bpy.data.worlds.new('w'); wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = 1.75; sc.world = wd
mat = bpy.data.materials.new('m'); mat.use_nodes = True; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']; bs.inputs['Roughness'].default_value = 1; bs.inputs['Specular IOR Level'].default_value = 0; at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Col'; nt.links.new(at.outputs[0], bs.inputs['Base Color'])
for row, args in enumerate(((3, 0), (8, 1))):
    P, F, C = grow(*args)
    for v in range(8):
        a = v / 8 * 2 * np.pi; D = np.array([np.sin(a), 0, np.cos(a)]); Rr = np.array([D[2], 0, -D[0]]); x, y, z = P @ Rr, P[:, 1], P @ D # what a viewer on that side sees
        me = bpy.data.meshes.new('p'); me.from_pydata(np.stack([x + v + .5, -z + (v + row * 8) * 6, y + (1 - row)], 1).tolist(), [], F); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype('f4').ravel()); me.materials.append(mat); sc.collection.objects.link(bpy.data.objects.new('p', me))
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 8; cam.clip_end = 500; co = bpy.data.objects.new('c', cam); co.location = (4, -50, 1); co.rotation_euler = (np.pi / 2, 0, 0); sc.collection.objects.link(co); sc.camera = co
def shot(name): sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True); return np.asarray(Image.open(sc.render.filepath)).astype('f4') / 255
col = shot('colour')
em = nt.nodes.new('ShaderNodeEmission'); ge = nt.nodes.new('ShaderNodeNewGeometry'); mu = nt.nodes.new('ShaderNodeVectorMath'); mu.operation = 'MULTIPLY_ADD'; mu.inputs[1].default_value = mu.inputs[2].default_value = (.5, .5, .5); nt.links.new(ge.outputs['Normal'], mu.inputs[0]); nt.links.new(mu.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], nt.nodes['Material Output'].inputs[0]); wd.node_tree.nodes['Background'].inputs[1].default_value = 0; sc.view_settings.view_transform = 'Raw'; sc.cycles.samples = 24
nor = shot('facing'); a = nor[..., 3:]; n = nor[..., :3] * 2 - 1; n = np.stack([n[..., 0], n[..., 2], -n[..., 1]], -1) # right, up, towards the viewer
yy, xx = np.mgrid[0:CELL * 2, 0:CELL * 8]; u, v = (xx % CELL + .5) / CELL - .5, 1 - (yy % CELL + .5) / CELL; ball = np.stack([u, v - .66, np.sqrt(np.clip(.2 - u ** 2 - (v - .66) ** 2, .02, 1))], -1); ball[:CELL] = np.stack([u * 5, u * 0 + .35, u * 0 + .5], -1)[:CELL]; ball /= np.linalg.norm(ball, axis=-1, keepdims=True) # partly the roundness of the whole crown, so it reads as one body
n = n * .6 + ball * .7; n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-6
from scipy.ndimage import distance_transform_edt
idx = distance_transform_edt(col[..., 3] < .5, return_distances=False, return_indices=True); rgb = col[..., :3][idx[0], idx[1]]; n = n[idx[0], idx[1]] # colour carries on past the outline
Image.fromarray((np.dstack([rgb, col[..., 3]]) * 255 + .5).astype('u1')).save(OUT + '/firs.webp', quality=72, alpha_quality=85, method=6, exact=True); Image.fromarray(((n * .5 + .5) * 255).astype('u1')).resize((CELL * 4, CELL), Image.LANCZOS).save(OUT + '/firs-n.webp', quality=62, method=6)
