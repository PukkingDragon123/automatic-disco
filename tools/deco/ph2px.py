"""DECO · Poly Haven model -> small pixel-art .glb for ODDWORLD's deco library (src/deco, public/models/deco/ph).
  tools/blender/.venv/bin/python tools/deco/ph2px.py <srcdir from ph_fetch.py> <outdir> [id ...]   (all in srcdir if none)

The lowpix recipe (style pixel, density 32, outline), in Blender:
  1. import the 1k glTF (or a .glb: LIMBOPHOBIA's lab props are restyled from theirs), join it into one mesh, stand it on y = 0 centred (metres, real size from the source);
  2. decimate to the prop budget (400 tris for hand-sized things, 700 under 0.6 m, up to 1800 for a barrel);
  3. re-unwrap (smart project) and pack the islands at one texel density: 32 texels per metre, raised for small
     props so the longest side still gets about 28 texels (a 10 cm bottle would otherwise be 3 texels of mush);
  4. bake the source's colour (and an object-space normal) onto the new map at 4x and box it down;
  5. paint: every texel matched to the MASTER PALETTE ramp nearest in hue and chroma (src/art/palette.ts via
     tools/icons/px.py), its level from its own lightness plus a top-left key light from the normal, a little grain,
     a checker dither only on tone boundaries, then quantised to the ramp's tones; island borders take a darker
     outline tone (the crease lines), and the colour bleeds out past every island so nearest sampling never picks
     the gutter;
  6. export a .glb (smooth across gentle curves, faceted over 38 degrees): one 'body' material, the palette PNG nearest-filtered, position + normal + uv only.
Writes <outdir>/<id>.glb and <outdir>/<id>.json (name, authors, size, tris, texture side)."""
import json
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons'))
import px  # noqa: E402  (the master palette ramps and the OKLab ramp matcher)

DENSITY = 32
MIN_TEXELS = 28
SS = 4
KEY = np.array([-0.45, -0.55, 0.70])  # Blender space: from the upper front left
KEY = KEY / np.linalg.norm(KEY)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load(src):
    gl = sorted(f for f in os.listdir(src) if f.endswith('.gltf') or f.endswith('.glb'))[0]
    bpy.ops.import_scene.gltf(filepath=os.path.join(src, gl))
    ms = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in bpy.context.scene.objects:
        o.select_set(o.type == 'MESH')
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    for o in list(bpy.context.scene.objects):
        if o is not ob and o.type != 'MESH':
            o.select_set(False)
    # world transform into the mesh, no parents
    ob.parent = None
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in list(bpy.context.scene.objects):
        if o is not ob:
            bpy.data.objects.remove(o, do_unlink=True)
    # stand on the ground, centred
    v = np.array([ob.matrix_world @ p.co for p in ob.data.vertices])
    lo, hi = v.min(0), v.max(0)
    off = np.array([-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]])
    for p in ob.data.vertices:
        p.co.x += off[0]; p.co.y += off[1]; p.co.z += off[2]
    return ob, hi - lo


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def decimate(ob, size):
    L = float(max(size))
    target = 400 if L < 0.25 else 700 if L < 0.6 else 1200 if L < 1.2 else 1800
    if ob.data.shape_keys:
        ob.shape_key_clear()
    n = tris(ob)
    if n > target:
        m = ob.modifiers.new('dec', 'DECIMATE')
        m.ratio = target / n
        m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=m.name)
    return tris(ob)


def area(ob):
    return sum(p.area for p in ob.data.polygons)


def unwrap(ob, size):
    me = ob.data
    src = me.uv_layers.active.name if me.uv_layers.active else None
    uv = me.uv_layers.new(name='px')
    me.uv_layers.active = uv
    if src:
        for l in me.uv_layers:
            l.active_render = (l.name == src)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(margin=0.012, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    dens = min(256.0, max(DENSITY, MIN_TEXELS / max(1e-3, float(max(size)))))
    need = math.sqrt(area(ob) * dens * dens / 0.55)
    side = 32
    while side < need and side < 256:
        side *= 2
    return side, dens


def bake(ob, side):
    S = side * SS
    col = bpy.data.images.new('bake_col', S, S, alpha=True)
    nor = bpy.data.images.new('bake_nor', S, S, alpha=True, float_buffer=True)
    nor.colorspace_settings.name = 'Non-Color'
    for im in (col, nor):
        im.pixels = [0.0] * (S * S * 4)
    mats = [s.material for s in ob.material_slots if s.material]
    if not mats:
        m = bpy.data.materials.new('plain'); m.use_nodes = True
        ob.data.materials.append(m); mats = [m]
    nodes = []
    for m in mats:
        m.use_nodes = True
        # colour only: the missing ARM / normal maps would read magenta (fully metallic: no diffuse colour)
        for b in m.node_tree.nodes:
            if b.type == 'BSDF_PRINCIPLED':
                for k in ('Metallic', 'Normal', 'Roughness', 'Transmission Weight', 'Coat Weight', 'Specular IOR Level'):
                    if k in b.inputs:
                        for ln in list(b.inputs[k].links):
                            m.node_tree.links.remove(ln)
                b.inputs['Metallic'].default_value = 0.0
                if 'Transmission Weight' in b.inputs:
                    b.inputs['Transmission Weight'].default_value = 0.0
        n = m.node_tree.nodes.new('ShaderNodeTexImage')
        uvn = m.node_tree.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'px'
        m.node_tree.links.new(uvn.outputs['UV'], n.inputs['Vector'])
        m.node_tree.nodes.active = n
        nodes.append(n)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 1
    sc.render.bake.use_selected_to_active = False
    sc.render.bake.margin = 0
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    for n in nodes:
        n.image = col
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, margin=0, use_clear=False)
    for n in nodes:
        n.image = nor
    bpy.ops.object.bake(type='NORMAL', normal_space='OBJECT', margin=0, use_clear=False)
    c = np.array(col.pixels[:]).reshape(S, S, 4)
    q = np.array(nor.pixels[:]).reshape(S, S, 4)
    # box down SS x SS, weighting by coverage
    def down(a):
        return a.reshape(side, SS, side, SS, a.shape[-1]).mean((1, 3))
    cov = down(c[..., 3:4])[..., 0]
    w = np.maximum(cov, 1e-6)[..., None]
    rgb = down(c[..., :3] * c[..., 3:4]) / w
    nrm = down(q[..., :3] * q[..., 3:4]) / w * 2 - 1
    nrm /= np.maximum(np.linalg.norm(nrm, axis=-1, keepdims=True), 1e-6)
    return rgb[::-1], nrm[::-1], cov[::-1] > 0.35  # row 0 = top of the image


def paint(rgb, nrm, cov, seed):
    H, W = cov.shape
    names = px.NAMES
    out = np.zeros((H, W, 3), np.uint8)
    rng = np.random.default_rng(seed)
    grain = rng.normal(0, 0.18, (H, W))
    cache = {}
    ramp = np.full((H, W), -1, int)
    lv = np.zeros((H, W))
    for y in range(H):
        for x in range(W):
            if not cov[y, x]:
                continue
            c = np.clip(rgb[y, x] * 255, 0, 255)
            k = tuple(int(v) // 4 for v in c)
            if k not in cache:
                cache[k] = px.match(c)
            r, l = cache[k]
            ramp[y, x] = px.RID[r]
            lit = float(np.dot(nrm[y, x], KEY))
            lv[y, x] = l + (lit - 0.25) * 0.9 + grain[y, x]
    # island borders: covered texels next to an uncovered one
    edge = np.zeros_like(cov)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        nb = np.roll(np.roll(cov, dy, 0), dx, 1)
        edge |= cov & ~nb
    for y in range(H):
        for x in range(W):
            r = ramp[y, x]
            if r < 0:
                continue
            tones = px.RAMPS[names[r]]
            n = len(tones)
            v = lv[y, x] - (1.6 if edge[y, x] else 0.0)
            f = v - math.floor(v)
            t = math.floor(v) + (1 if (x + y) % 2 == 0 else 0) if 0.42 < f < 0.58 else round(v)
            t = min(n - 1, max(0, int(t)))
            out[y, x] = tones[t]
    # bleed outward (nearest sampling never meets the gutter)
    filled = cov.copy()
    for _ in range(6):
        if filled.all():
            break
        nf = filled.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            src = np.roll(np.roll(filled, dy, 0), dx, 1) & ~nf
            out[src] = np.roll(np.roll(out, dy, 0), dx, 1)[src]
            nf |= src
        filled = nf
    return out


def finish(ob, img_rgb, side, path):
    me = ob.data
    for l in list(me.uv_layers):
        if l.name != 'px':
            me.uv_layers.remove(l)
    for a in list(me.color_attributes):
        me.color_attributes.remove(a)
    im = bpy.data.images.new('atlas', side, side, alpha=False)
    px4 = np.concatenate([img_rgb[::-1].astype(float) / 255.0, np.ones((side, side, 1))], -1)
    im.pixels = px4.ravel().tolist()
    im.file_format = 'PNG'
    im.pack()
    m = bpy.data.materials.new('body')
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes.get('Principled BSDF')
    tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = im; tx.interpolation = 'Closest'
    nt.links.new(tx.outputs['Color'], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = 1.0
    bs.inputs['Metallic'].default_value = 0.0
    me.materials.clear()
    me.materials.append(m)
    for p in me.polygons:
        p.material_index = 0
    # faceted where it folds, smooth across gentle curves (shared vertices: about a third of the file)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT',
                              export_animations=False, export_cameras=False, export_lights=False, export_extras=False)


def convert(src, out, aid):
    reset()
    ob, size = load(src)
    ob.name = aid
    n = decimate(ob, size)
    side, dens = unwrap(ob, size)
    rgb, nrm, cov = bake(ob, side)
    img = paint(rgb, nrm, cov, abs(hash(aid)) % 9973)
    finish(ob, img, side, os.path.join(out, aid + '.glb'))
    info = json.load(open(os.path.join(src, 'info.json')))
    # glTF is y-up: Blender (x, y, z) -> (x, z, -y); the size as [w, h, d]
    rec = {'id': aid, 'name': info['name'], 'authors': info['authors'], 'size': [round(float(size[0]), 3), round(float(size[2]), 3), round(float(size[1]), 3)],
           'tris': n, 'tex': side, 'density': round(dens, 1), 'bytes': os.path.getsize(os.path.join(out, aid + '.glb'))}
    json.dump(rec, open(os.path.join(out, aid + '.json'), 'w'))
    return rec


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    srcdir, outdir = argv[0], argv[1]
    os.makedirs(outdir, exist_ok=True)
    ids = argv[2:] or sorted(d for d in os.listdir(srcdir) if os.path.isdir(os.path.join(srcdir, d)))
    for aid in ids:
        try:
            r = convert(os.path.join(srcdir, aid), outdir, aid)
            print('OK', aid, r['tris'], 'tris', r['tex'], 'px', r['bytes'], 'B', r['size'], flush=True)
        except Exception as e:  # noqa: BLE001
            import traceback
            traceback.print_exc()
            print('FAIL', aid, e, flush=True)
