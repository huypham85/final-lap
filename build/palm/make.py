"""Date palms for the desert circuits: grown leaflet by leaflet, then drawn from eight sides into one sheet each for colour and for the way the surface faces.
  python build/palm/make.py outdir [cell 512]     (needs bpy, numpy, scipy, pillow)
Rows of the sheet: a full crown, a younger windswept one. Used by makeTrees in src/render/scans.js.
"""
import sys, numpy as np, bpy; from PIL import Image
OUT = sys.argv[1]; CELL = int(sys.argv[2]) if len(sys.argv) > 2 else 512; 
def palm(seed, fronds, lean, reach):
    r = np.random.default_rng(seed); V, F, C = [], [], []; n = [0]
    def add(v, f, c): V.append(np.asarray(v, float)); F.extend([[i + n[0] for i in q] for q in f]); C.append(np.broadcast_to(np.asarray(c, float), (len(v), 3))); n[0] += len(v)
    H = .70; axis = lambda t: np.array([lean * t * t, H * t, lean * .4 * np.sin(t * 3)]) # trunk
    for i in range(46): # each old leaf base is a scale on the trunk
        for k in range(9):
            t = (i + k / 9 * 1.0) / 46; a = k / 9 * 6.283 + i * .35; rad = .0175 - .003 * t + .007 * max(0, (t - .86) / .14) + .006 * max(0, (.06 - t) / .06); c = axis(t); o = np.array([np.cos(a), 0, np.sin(a)]); s = np.array([-np.sin(a), 0, np.cos(a)]); w = rad * .5; u = np.array([0, 1, 0]); g = .75 + .5 * r.random()
            add([c + o * rad * .86 - s * w - u * .012, c + o * rad * .86 + s * w - u * .012, c + o * rad * 1.22 + s * w * .7 + u * .006, c + o * rad * 1.22 - s * w * .7 + u * .006, c + o * rad * .8 + s * w + u * .013, c + o * rad * .8 - s * w + u * .013], [[0, 1, 2, 3], [3, 2, 4, 5], [0, 3, 5], [1, 4, 2]], np.array([.27, .205, .145]) * g)
    ts = np.linspace(0, 1, 12); ring = [axis(t) + (.0165 - .003 * t) * np.array([np.cos(a), 0, np.sin(a)]) for t in ts for a in np.arange(12) / 12 * 6.283]; add(ring, [[i * 12 + k, i * 12 + (k + 1) % 12, (i + 1) * 12 + (k + 1) % 12, (i + 1) * 12 + k] for i in range(11) for k in range(12)], [.13, .10, .075])
    top = axis(1)
    for b in range(7): # hanging bunches of dates
        a = b / 7 * 6.283 + r.random(); o = np.array([np.cos(a), 0, np.sin(a)])
        for k in range(46):
            t = r.random(); p = top + o * (.02 + .055 * np.sin(t * 2)) + np.array([0, .015 - .085 * t * t, 0]) + r.normal(0, .0075, 3); q = .0042; add([p + [q, 0, 0], p + [0, q, 0], p + [0, 0, q], p - [q, 0, 0], p - [0, q, 0], p - [0, 0, q]], [[0, 1, 2], [1, 3, 2], [3, 4, 2], [4, 0, 2], [1, 0, 5], [3, 1, 5], [4, 3, 5], [0, 4, 5]], np.array([.46, .20, .05]) * (.7 + .6 * r.random()))
    for f in range(fronds):
        q = f / (fronds - 1); a = f * 2.39996 + r.normal(0, .12); up = 1.42 - 2.05 * q ** .9 + r.normal(0, .06); L = reach * (.78 + .3 * np.sin(np.pi * min(1, q * 1.1 + .15))) * (.92 + .16 * r.random()); sag = (.55 + .55 * q) * (.85 + .3 * r.random()); o = np.array([np.cos(a), 0, np.sin(a)]); side = np.array([-np.sin(a), 0, np.cos(a)]); m = 60; t = np.linspace(0, 1, m); ang = up - sag * 1.7 * t ** 1.35; d = o[None] * np.cos(ang)[:, None] + np.array([0, 1., 0])[None] * np.sin(ang)[:, None]; P = top + np.array([0, .012, 0]) + o * .012 + np.vstack([np.zeros(3), np.cumsum(d[:-1] * L / m, 0)]); bend = side * r.normal(0, .035); P = P + bend * t[:, None] ** 2
        dry = q > .9; base = np.array([.33, .24, .12]) if dry else np.array([.115, .175, .05]) * (1.18 - .42 * q) + np.array([.05, .035, 0]) * max(0, q - .6); tw = r.normal(0, .35)
        w = .0042 * (1 - .8 * t); nrm = np.cross(d, side); add(np.vstack([P - side * w[:, None], P + side * w[:, None], P + nrm * w[:, None] * .8]), [[i, i + 1, m + i + 1, m + i] for i in range(m - 1)] + [[i, i + 1, 2 * m + i + 1, 2 * m + i] for i in range(m - 1)], [.30, .27, .11] if not dry else [.3, .2, .1])
        for i in range(5, m): # leaflets, folded up in a V along the rib
            for z in (-1, 1):
                for rep in range(2):
                    u = t[i] + rep * .5 / m; l = L * .27 * np.sin(np.pi * min(1, .16 + .8 * u)) ** .7 * (.85 + .3 * r.random()); v = (.52 + r.normal(0, .16)) * (0.2 if dry else 1); dr = d[i] * (.62 + .5 * u) + side * z * np.cos(v + tw * z * .4) * .9 + nrm[i] * np.sin(v) * .8; dr /= np.linalg.norm(dr); b = P[i] + d[i] * rep * L / m * .5; wd = np.cross(dr, nrm[i]); wd /= np.linalg.norm(wd) + 1e-9; wd = wd * .0034; fall = np.array([0, -1., 0]) * l * (.12 + .3 * r.random()) * (2.4 if dry else 1); mid = b + dr * l * .5 + fall * .22; tip = b + dr * l * .97 + fall; k = .72 + .56 * r.random(); c = base * k + (np.array([.05, .03, 0]) if r.random() < .08 else 0)
                    add([b - wd * .5, b + wd * .5, mid + wd, mid - wd, tip], [[0, 1, 2, 3], [3, 2, 4]], c)
    return np.vstack(V), F, np.vstack(C)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 3; sc.render.film_transparent = True; sc.render.resolution_x = CELL * 8; sc.render.resolution_y = CELL * 2; sc.render.threads_mode = 'AUTO'; sc.view_settings.view_transform = 'Standard'
wd = bpy.data.worlds.new('w'); wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = 1.75; sc.world = wd
mat = bpy.data.materials.new('m'); mat.use_nodes = True; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']; bs.inputs['Roughness'].default_value = 1; bs.inputs['Specular IOR Level'].default_value = 0; at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Col'; nt.links.new(at.outputs[0], bs.inputs['Base Color'])
for row, args in enumerate(((3, 64, .012, .33), (8, 44, .07, .36))):
    P, F, C = palm(*args)
    for v in range(8):
        a = v / 8 * 2 * np.pi; D = np.array([np.sin(a), 0, np.cos(a)]); Rr = np.array([D[2], 0, -D[0]]); x, y, z = P @ Rr, P[:, 1], P @ D # what a viewer on that side sees
        me = bpy.data.meshes.new('p'); me.from_pydata(np.stack([x + v + .5, -z + (v + row * 8) * 6, y + (1 - row)], 1).tolist(), [], F); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype('f4').ravel()); me.materials.append(mat); sc.collection.objects.link(bpy.data.objects.new('p', me))
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 8; cam.clip_end = 500; co = bpy.data.objects.new('c', cam); co.location = (4, -50, 1); co.rotation_euler = (np.pi / 2, 0, 0); sc.collection.objects.link(co); sc.camera = co
def shot(name): sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True); return np.asarray(Image.open(sc.render.filepath)).astype('f4') / 255
col = shot('colour')
em = nt.nodes.new('ShaderNodeEmission'); ge = nt.nodes.new('ShaderNodeNewGeometry'); mu = nt.nodes.new('ShaderNodeVectorMath'); mu.operation = 'MULTIPLY_ADD'; mu.inputs[1].default_value = mu.inputs[2].default_value = (.5, .5, .5); nt.links.new(ge.outputs['Normal'], mu.inputs[0]); nt.links.new(mu.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], nt.nodes['Material Output'].inputs[0]); wd.node_tree.nodes['Background'].inputs[1].default_value = 0; sc.view_settings.view_transform = 'Raw'; sc.cycles.samples = 24
nor = shot('facing'); a = nor[..., 3:]; n = nor[..., :3] * 2 - 1; n = np.stack([n[..., 0], n[..., 2], -n[..., 1]], -1) # right, up, towards the viewer
yy, xx = np.mgrid[0:CELL * 2, 0:CELL * 8]; u, v = (xx % CELL + .5) / CELL - .5, 1 - (yy % CELL + .5) / CELL; ball = np.stack([u, v - .66, np.sqrt(np.clip(.2 - u ** 2 - (v - .66) ** 2, .02, 1))], -1); ball[v < .5] = np.stack([u * 14, u * 0, u * 0 + .3], -1)[v < .5]; ball /= np.linalg.norm(ball, axis=-1, keepdims=True) # partly the roundness of the whole crown, so it reads as one body
n = n * .6 + ball * .7; n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-6
from scipy.ndimage import distance_transform_edt
idx = distance_transform_edt(col[..., 3] < .5, return_distances=False, return_indices=True); rgb = col[..., :3][idx[0], idx[1]]; n = n[idx[0], idx[1]] # colour carries on past the outline
Image.fromarray((np.dstack([rgb, col[..., 3]]) * 255 + .5).astype('u1')).save(OUT + '/palms.webp', quality=72, alpha_quality=85, method=6, exact=True); Image.fromarray(((n * .5 + .5) * 255).astype('u1')).resize((CELL * 4, CELL), Image.LANCZOS).save(OUT + '/palms-n.webp', quality=62, method=6)
