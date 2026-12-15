"""EXTANT creature shaders (Blender, Cycles) and the bakes that turn them into a species' texture atlas.

Every material ends in the same five sockets: col (albedo), rough, nrm (bumped normal), mA (belly, pattern, display:
what the runtime recolours a hide with) and mB (hide coverage, glow, 0). The material output is re-linked per bake
pass: the principled BSDF for DIFFUSE / ROUGHNESS / NORMAL, an emission of mA or mB for the masks.

The hide is painted the way concept art is: a two-tone body (countershaded), a pattern laid along the body's own
coordinates (bc: metres along the chain, metres round it), bright display skin, dirt on the feet, then scales:
cells whose crevices darken and whose domes catch light, keeled scutes along the back, wrinkles in the folds.
"""
import math
import bpy

PASSES = ('col', 'rough', 'nrm', 'mA', 'mB')


class NT:
    """a little node-graph builder: values or sockets as inputs, sockets picked by identifier"""

    def __init__(self, mat):
        self.mat = mat
        self.nt = mat.node_tree
        self.nt.nodes.clear()
        self.x = 0

    def node(self, kind, **props):
        n = self.nt.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        n.location = (self.x, 0)
        self.x += 30
        return n

    def inp(self, n, key, val):
        sock = None
        for s in n.inputs:
            if s.identifier == key or (sock is None and s.name == key and s.enabled):
                sock = s
                if s.identifier == key:
                    break
        if sock is None:
            raise KeyError(f'{n.bl_idname} has no input {key}')
        if isinstance(val, bpy.types.NodeSocket):
            self.nt.links.new(val, sock)
        elif isinstance(val, (tuple, list)):
            v = list(val)
            n_ = len(sock.default_value)
            sock.default_value = (v + [1.0] * n_)[:n_]
        else:
            sock.default_value = val
        return sock

    def out(self, n, key=0):
        if isinstance(key, int):
            return n.outputs[key]
        for s in n.outputs:
            if s.identifier == key or s.name == key:
                if s.enabled:
                    return s
        for s in n.outputs:
            if s.identifier == key or s.name == key:
                return s
        raise KeyError(key)

    # ---- math
    def m(self, op, a, b=0.0, c=None, clamp=False):
        n = self.node('ShaderNodeMath', operation=op, use_clamp=clamp)
        self.inp(n, 'Value', a) if not isinstance(a, bpy.types.NodeSocket) else self.nt.links.new(a, n.inputs[0])
        if isinstance(b, bpy.types.NodeSocket):
            self.nt.links.new(b, n.inputs[1])
        else:
            n.inputs[1].default_value = b
        if c is not None:
            if isinstance(c, bpy.types.NodeSocket):
                self.nt.links.new(c, n.inputs[2])
            else:
                n.inputs[2].default_value = c
        return n.outputs[0]

    def add(self, a, b):
        return self.m('ADD', a, b)

    def mul(self, a, b):
        return self.m('MULTIPLY', a, b)

    def sub(self, a, b):
        return self.m('SUBTRACT', a, b)

    def v(self, op, a, b=None, s=None):
        n = self.node('ShaderNodeVectorMath', operation=op)
        for i, x in enumerate((a, b)):
            if x is None:
                continue
            if isinstance(x, bpy.types.NodeSocket):
                self.nt.links.new(x, n.inputs[i])
            else:
                n.inputs[i].default_value = x
        if s is not None:
            if isinstance(s, bpy.types.NodeSocket):
                self.nt.links.new(s, n.inputs['Scale'])
            else:
                n.inputs['Scale'].default_value = s
        return n.outputs['Value'] if op in ('DOT_PRODUCT', 'LENGTH', 'DISTANCE') else n.outputs['Vector']

    def ss(self, e0, e1, x):
        """smoothstep from e0 to e1 (e0 > e1 flips it)"""
        n = self.node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP', clamp=True)
        self.inp(n, 'Value', x)
        self.inp(n, 'From Min', e0)
        self.inp(n, 'From Max', e1)
        return self.out(n, 'Result')

    def mix(self, f, a, b):
        n = self.node('ShaderNodeMix', data_type='RGBA', clamp_factor=True)
        self.inp(n, 'Factor_Float', f)
        self.inp(n, 'A_Color', a)
        self.inp(n, 'B_Color', b)
        return self.out(n, 'Result_Color')

    def mixf(self, f, a, b):
        n = self.node('ShaderNodeMix', data_type='FLOAT', clamp_factor=True)
        self.inp(n, 'Factor_Float', f)
        self.inp(n, 'A_Float', a)
        self.inp(n, 'B_Float', b)
        return self.out(n, 'Result_Float')

    def mulc(self, a, f):
        """colour times a factor (or colour)"""
        n = self.node('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY', clamp_factor=True)
        self.inp(n, 'Factor_Float', 1.0)
        self.inp(n, 'A_Color', a)
        if isinstance(f, bpy.types.NodeSocket):
            self.inp(n, 'B_Color', f)
        elif isinstance(f, (int, float)):
            self.inp(n, 'B_Color', (f, f, f, 1))
        else:
            self.inp(n, 'B_Color', f)
        return self.out(n, 'Result_Color')

    def rgb(self, r, g=None, b=None):
        n = self.node('ShaderNodeCombineColor')
        for i, x in enumerate((r, g if g is not None else r, b if b is not None else r)):
            if isinstance(x, bpy.types.NodeSocket):
                self.nt.links.new(x, n.inputs[i])
            else:
                n.inputs[i].default_value = x
        return n.outputs[0]

    def xyz(self, x, y, z):
        n = self.node('ShaderNodeCombineXYZ')
        for i, q in enumerate((x, y, z)):
            if isinstance(q, bpy.types.NodeSocket):
                self.nt.links.new(q, n.inputs[i])
            else:
                n.inputs[i].default_value = q
        return n.outputs[0]

    def sep(self, vec):
        n = self.node('ShaderNodeSeparateXYZ')
        self.nt.links.new(vec, n.inputs[0])
        return n.outputs[0], n.outputs[1], n.outputs[2]

    def sepc(self, col):
        n = self.node('ShaderNodeSeparateColor')
        self.nt.links.new(col, n.inputs[0])
        return n.outputs[0], n.outputs[1], n.outputs[2]

    def attr(self, name, kind='Vector'):
        n = self.node('ShaderNodeAttribute', attribute_name=name, attribute_type='GEOMETRY')
        return self.out(n, kind)

    def coord(self, kind='Object'):
        n = self.node('ShaderNodeTexCoord')
        return self.out(n, kind)

    def noise(self, vec, scale, detail=4.0, rough=0.55, dist=0.0, kind='Factor', dims='3D'):
        n = self.node('ShaderNodeTexNoise', noise_dimensions=dims)
        self.inp(n, 'Vector', vec)
        self.inp(n, 'Scale', scale)
        self.inp(n, 'Detail', detail)
        self.inp(n, 'Roughness', rough)
        self.inp(n, 'Distortion', dist)
        return self.out(n, kind)

    def vor(self, vec, scale, feature='F1', rand=1.0, dims='3D'):
        n = self.node('ShaderNodeTexVoronoi', feature=feature, voronoi_dimensions=dims)
        self.inp(n, 'Vector', vec)
        self.inp(n, 'Scale', scale)
        self.inp(n, 'Randomness', rand)
        return n

    def wave(self, vec, scale, dist=0.0, detail=2.0, kind='BANDS', direction='Z', profile='SIN'):
        n = self.node('ShaderNodeTexWave', wave_type=kind, bands_direction=direction, wave_profile=profile)
        self.inp(n, 'Vector', vec)
        self.inp(n, 'Scale', scale)
        self.inp(n, 'Distortion', dist)
        self.inp(n, 'Detail', detail)
        return self.out(n, 'Factor')

    def bump(self, height, strength, distance, normal=None):
        n = self.node('ShaderNodeBump')
        self.inp(n, 'Height', height)
        self.inp(n, 'Strength', strength)
        self.inp(n, 'Distance', distance)
        if normal is not None:
            self.inp(n, 'Normal', normal)
        return self.out(n, 'Normal')

    # ---- the end of every material
    def finish(self, col, rough, nrm, mA, mB, image):
        P = self.node('ShaderNodeBsdfPrincipled')
        self.inp(P, 'Base Color', col)
        self.inp(P, 'Roughness', rough)
        if nrm is not None:
            self.inp(P, 'Normal', nrm)
        EA = self.node('ShaderNodeEmission')
        self.inp(EA, 'Color', mA)
        self.inp(EA, 'Strength', 1.0)
        EB = self.node('ShaderNodeEmission')
        self.inp(EB, 'Color', mB)
        self.inp(EB, 'Strength', 1.0)
        O = self.node('ShaderNodeOutputMaterial', target='CYCLES')
        T = self.node('ShaderNodeTexImage')
        T.image = image
        self.nt.nodes.active = T
        self.mat['_out'] = O.name
        self.mat['_bsdf'] = P.name
        self.mat['_ea'] = EA.name
        self.mat['_eb'] = EB.name
        self.mat['_img'] = T.name
        self.nt.links.new(P.outputs[0], O.inputs['Surface'])


def set_pass(mat, which, image=None):
    nt = mat.node_tree
    O = nt.nodes[mat['_out']]
    src = {'bsdf': mat['_bsdf'], 'mA': mat['_ea'], 'mB': mat['_eb']}[which]
    for l in list(O.inputs['Surface'].links):
        nt.links.remove(l)
    nt.links.new(nt.nodes[src].outputs[0], O.inputs['Surface'])
    T = nt.nodes[mat['_img']]
    if image is not None:
        T.image = image
    nt.nodes.active = T


def new_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m


def lin(c):
    """sRGB colour (0..1) to linear"""
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


# ------------------------------------------------------------------------------------------------ the hide
def hide(name, paint, size, image):
    """size: the species' length (m), to scale scales and bumps"""
    m = new_mat(name)
    g = NT(m)
    pos = g.coord('Object')
    bc = g.attr('bc')
    zA = g.attr('zA', 'Color')
    zB = g.attr('zB', 'Color')
    belly, disp, dirt = g.sepc(zA)
    sa = g.attr('zA', 'Alpha')
    mouth, glow, fold = g.sepc(zB)
    mark = g.attr('zB', 'Alpha')
    u, vv, ax = g.sep(bc)
    sc = paint.get('scale_mm', 7.0) * 0.001 * max(0.6, size / 2.6) ** 0.55
    # --- countershading: a soft, mottled boundary
    bn = g.noise(pos, 6.0 / max(size, 0.3) * 2.6, 5, 0.6)
    bmask = g.ss(0.35, 0.75, g.add(belly, g.mul(g.sub(bn, 0.5), 0.55)))
    back = lin(paint['back'])
    bel = lin(paint['belly'])
    col = g.mix(bmask, back + (1,), bel + (1,))
    # broad hand-painted variation: warm/cool and light/dark drifts
    var = g.noise(pos, 1.8 / max(size, 0.3) * 2.6, 3, 0.5)
    warm = tuple(min(1, c * k) for c, k in zip(back, (1.18, 1.0, 0.82))) + (1,)
    col = g.mix(g.mul(g.ss(0.35, 0.75, var), 0.5), col, g.mix(bmask, warm, bel + (1,)))
    col = g.mulc(col, g.rgb(g.add(0.82, g.mul(g.noise(pos, 4.5 / max(size, 0.3) * 2.6, 4, 0.6), 0.36))))
    # --- pattern along the body
    ps = paint.get('pattern_scale', 0.08)
    kind = paint.get('pattern_kind', 'spots')
    # spots live in 3D (seamless across the limbs), stripes and bands along the body's own axis
    warp = g.v('ADD', g.v('SCALE', pos, s=1.0 / ps), g.v('SCALE', g.v('SUBTRACT', g.noise(pos, 0.15 / ps, 3, 0.5, kind='Color'), (0.5, 0.5, 0.5)), s=0.9))
    if kind == 'spots' or kind == 'rosettes':
        vn = g.vor(warp, 1.0)
        d = g.out(vn, 'Distance')
        cr, _, _ = g.sepc(g.out(vn, 'Color'))
        if kind == 'spots':
            pat = g.mul(g.ss(0.36, 0.22, d), g.ss(paint.get('pattern_amt', 0.8) + 0.05, paint.get('pattern_amt', 0.8) - 0.05, cr))
        else:
            ring = g.mul(g.ss(0.18, 0.26, d), g.ss(0.44, 0.34, d))
            gap = g.ss(0.42, 0.58, g.noise(warp, 3.0, 2, 0.5))
            pat = g.m('MAXIMUM', g.mul(ring, gap), g.ss(0.12, 0.06, d))
    elif kind in ('stripes', 'bands', 'tiger', 'saddle'):
        ph = g.add(g.mul(u, 2 * math.pi / ps), g.mul(g.noise(pos, 1.5 / ps * 0.12, 3, 0.55), paint.get('stripe_warp', 3.5)))
        s = g.m('SINE', ph)
        if kind in ('bands', 'saddle'):
            # saddles: broad bands across the back that die out high on the flanks
            b0, b1 = paint.get('band', (0.05, 0.55))
            pat = g.mul(g.ss(b0, b1, s), g.ss(0.75, 0.25, belly) if kind == 'bands' else g.ss(0.42, 0.08, belly))
        else:
            thin = g.ss(0.35, 0.75, g.noise(g.xyz(u, vv, 0.0), 1.0 / ps * 0.6, 2, 0.5))
            pat = g.ss(0.55 - 0.2 * 1, 0.8, g.add(s, g.mul(thin, 0.35)))
    else:  # mottled
        pat = g.ss(0.52, 0.62, g.noise(pos, 1.0 / ps * 0.12, 6, 0.62))
    fade = g.sub(1.0, g.mul(g.ss(0.35, 0.95, belly), 0.9))
    pat = g.mul(g.mul(pat, fade), g.sub(1.0, mouth))
    pcol = lin(paint['pattern']) + (1,)
    col = g.mix(g.mul(pat, paint.get('pattern_amt_col', 0.92)), col, pcol)
    # a darker dorsal line and the species' facial marks
    dors = g.mul(g.ss(0.06 * size / 2.6, 0.0, vv), paint.get('dorsal', 0.0))
    col = g.mix(g.mul(dors, g.sub(1.0, belly)), col, g.mulc(lin(paint['pattern']) + (1,), 1.6))
    col = g.mix(g.ss(0.2, 0.7, mark), col, lin(paint['pattern']) + (1,))
    # --- display skin (crest, face, throat): vivid, with a darker rim and spotting
    dn = g.noise(pos, 9.0 / max(size, 0.3) * 2.6, 3, 0.5)
    dcol = lin(paint['display'])
    dcol2 = tuple(min(1, c * 1.25 + 0.05) for c in dcol)
    dmix = g.mix(g.ss(0.3, 0.7, dn), dcol + (1,), dcol2 + (1,))
    col = g.mix(g.ss(0.15, 0.65, g.mul(disp, g.add(0.75, g.mul(dn, 0.5)))), col, dmix)
    # --- dirt on the feet, mouth
    dirtc = lin(paint.get('dirt', (0.22, 0.17, 0.12))) + (1,)
    col = g.mix(g.mul(dirt, g.ss(0.3, 0.7, g.noise(pos, 3.0 / max(size, 0.3) * 2.6, 4, 0.6))), col, dirtc)
    mcol = g.mulc(lin(paint.get('mouth', (0.55, 0.22, 0.22))) + (1,), g.rgb(g.add(0.8, g.mul(g.noise(pos, 60.0, 3, 0.5), 0.4))))
    col = g.mix(mouth, col, mcol)
    # --- scales: elongated along the body, big keeled scutes on the back, fine granules on the belly
    big = g.add(0.55, g.mul(g.m('POWER', sa, 1.6), 1.9))
    spos = g.v('MULTIPLY', pos, (1.0, 1.0, 0.72))
    sfreq = g.m('DIVIDE', 1.0 / sc, big)
    vf1 = g.vor(spos, sfreq, 'F1', 0.9)
    ve = g.vor(spos, sfreq, 'DISTANCE_TO_EDGE', 0.9)
    edge = g.out(ve, 'Distance')
    dome = g.ss(0.0, 0.3, edge)
    cpos = g.out(vf1, 'Position')
    loc = g.v('SUBTRACT', g.v('SCALE', spos, s=1.0), cpos)
    lx, ly, lz = g.sep(loc)
    keel = g.mul(g.ss(0.12, 0.0, g.m('ABSOLUTE', g.mul(lx, sfreq))), g.ss(0.25, 0.85, sa))
    ccol, _, _ = g.sepc(g.out(vf1, 'Color'))
    sh = g.mul(g.sub(1.0, mouth), 1.0)
    col = g.mulc(col, g.rgb(g.mixf(sh, 1.0, g.add(g.mixf(dome, 1.0 - 0.42 * paint.get('scale_amt', 1.0), 1.0), g.mul(g.sub(ccol, 0.5), 0.12)))))
    # --- folds: wrinkles round the neck and the joints
    wr = g.wave(g.v('MULTIPLY', bc, (1.0, 0.25, 0.0)), 1.0 / (sc * 3.2), 6.0, 3.0, 'BANDS', 'X')
    wr_h = g.mul(g.ss(0.4, 0.9, wr), fold)
    col = g.mulc(col, g.rgb(g.sub(1.0, g.mul(wr_h, 0.25))))
    # --- height and normal
    lump = g.noise(pos, 5.0 / max(size, 0.3) * 2.6, 4, 0.6)
    h = g.add(g.add(g.mul(dome, 0.55 * paint.get('bump', 1.0)), g.mul(keel, 0.6 * paint.get('keel', 1.0))), g.add(g.mul(wr_h, -0.5), g.mul(lump, 0.9)))
    h = g.mul(h, g.sub(1.0, g.mul(mouth, 0.85)))
    nrm = g.bump(h, 1.0, sc * 0.35)
    # --- roughness: dry skin, glossier scale domes, wet mouth, waxy display skin
    rough = g.add(paint.get('rough', 0.72), g.mul(g.sub(0.5, dome), 0.16))
    rough = g.mixf(g.mul(disp, 0.6), rough, 0.5)
    rough = g.mixf(dirt, rough, 0.88)
    rough = g.mixf(mouth, rough, 0.28)
    mA = g.rgb(belly, pat, disp)
    mB = g.rgb(g.sub(1.0, mouth), glow, 0.0)
    g.finish(col, rough, nrm, mA, mB, image)
    return m


# ------------------------------------------------------------------------------------------------ parts
def eye(name, paint, image):
    m = new_mat(name)
    g = NT(m)
    e = g.attr('e')
    ex, ey, ez = g.sep(e)
    r = g.v('LENGTH', g.xyz(ex, ey, 0.0))
    ang = g.m('ARCTAN2', ey, ex)
    fib = g.noise(g.xyz(g.mul(ang, 4.0), g.mul(r, 14.0), 0.0), 1.0, 5, 0.6)
    iris = lin(paint.get('iris', (0.8, 0.55, 0.15)))
    ic = g.mulc(iris + (1,), g.rgb(g.add(0.45, g.mul(fib, 1.0))))
    # darker toward the pupil and the rim, a limbal ring
    ic = g.mulc(ic, g.rgb(g.add(g.mul(g.ss(0.1, 0.45, r), 0.6), 0.4)))
    ic = g.mulc(ic, g.rgb(g.ss(0.8, 0.6, r)))
    sclera = (0.06, 0.045, 0.035, 1)
    col = g.mix(g.ss(0.7, 0.8, r), ic, sclera)
    if paint.get('pupil', 'slit') == 'slit':
        pw = g.add(0.06, g.mul(g.ss(0.6, 0.0, g.m('ABSOLUTE', ey)), 0.06))
        pup = g.mul(g.ss(0.0, 0.02, g.sub(pw, g.m('ABSOLUTE', ex))), g.ss(0.72, 0.6, g.m('ABSOLUTE', ey)))
    else:
        pup = g.ss(0.3, 0.26, r)
    col = g.mix(pup, col, (0.01, 0.01, 0.012, 1))
    col = g.mix(g.ss(0.2, -0.2, ez), col, (0.03, 0.02, 0.02, 1))
    g.finish(col, 0.04, None, g.rgb(0.0), g.rgb(0.0), image)
    return m


def keratin(name, base, tip, image, rings=0.0, streak=1.0, rough=0.42, gloss_tip=True, mB=(0.0, 0.0, 0.0), mA=(0.0, 0.0, 0.0), root_dark=0.6):
    """horn, claw, tooth, quill, plate: a colour from root to tip along u, growth rings, fibrous streaks"""
    m = new_mat(name)
    g = NT(m)
    u = g.attr('u', 'Factor')
    a = g.attr('a', 'Factor')
    sd = g.attr('seed', 'Factor')
    pos = g.coord('Object')
    col = g.mix(g.ss(0.05, 0.95, u), lin(base) + (1,), lin(tip) + (1,))
    col = g.mulc(col, g.rgb(g.add(root_dark, g.mul(g.ss(0.0, 0.25, u), 1 - root_dark))))
    st = g.noise(g.xyz(g.mul(a, 6.0), g.mul(u, 0.6), g.mul(sd, 10.0)), 6.0, 4, 0.6)
    col = g.mulc(col, g.rgb(g.add(1 - 0.25 * streak, g.mul(st, 0.5 * streak))))
    h = g.mul(st, 0.4)
    if rings:
        rg = g.wave(g.xyz(0.0, 0.0, g.add(u, g.mul(sd, 0.3))), rings, 2.0, 2.0, 'BANDS', 'Z')
        col = g.mulc(col, g.rgb(g.add(0.82, g.mul(rg, 0.22))))
        h = g.add(h, g.mul(rg, 0.6))
    nrm = g.bump(h, 0.6, 0.002)
    rgh = g.add(rough, g.mul(g.sub(st, 0.5), 0.12))
    if gloss_tip:
        rgh = g.sub(rgh, g.mul(u, 0.12))
    g.finish(col, rgh, nrm, g.rgb(*mA), g.rgb(*mB), image)
    return m


def quill(name, paint, image):
    q0, q1, q2 = paint.get('quill', ((0.12, 0.1, 0.08), (0.85, 0.8, 0.7), (0.15, 0.12, 0.1)))
    m = new_mat(name)
    g = NT(m)
    u = g.attr('u', 'Factor')
    a = g.attr('a', 'Factor')
    sd = g.attr('seed', 'Factor')
    j = g.mul(g.sub(sd, 0.5), 0.18)
    uu = g.add(u, j)
    col = g.mix(g.ss(0.3, 0.42, uu), lin(q0) + (1,), lin(q1) + (1,))
    col = g.mix(g.ss(0.7, 0.84, uu), col, lin(q2) + (1,))
    gr = g.m('SINE', g.mul(a, 2 * math.pi * 5))
    col = g.mulc(col, g.rgb(g.add(0.9, g.mul(gr, 0.08))))
    nrm = g.bump(gr, 0.4, 0.0006)
    g.finish(col, g.sub(0.42, g.mul(u, 0.1)), nrm, g.rgb(0.0), g.rgb(0.0), image)
    return m


def crest(name, paint, image):
    c0, c1 = paint.get('crest', (paint['display'], paint['display']))
    m = new_mat(name)
    g = NT(m)
    u = g.attr('u', 'Factor')
    vv = g.attr('v', 'Factor')
    pos = g.coord('Object')
    col = g.mix(g.ss(0.15, 0.95, vv), lin(c0) + (1,), lin(c1) + (1,))
    rid = g.m('SINE', g.mul(u, 2 * math.pi * paint.get('crest_ridges', 9)))
    ridge = g.ss(0.5, 1.0, rid)
    col = g.mulc(col, g.rgb(g.sub(1.0, g.mul(ridge, 0.22))))
    veins = g.out(g.vor(pos, 60.0, 'DISTANCE_TO_EDGE', 1.0), 'Distance')
    vm = g.ss(0.05, 0.0, veins)
    col = g.mulc(col, g.rgb(g.sub(1.0, g.mul(vm, 0.3))))
    rim = g.ss(0.88, 1.0, vv)
    col = g.mix(g.mul(rim, 0.7), col, (0.95, 0.85, 0.6, 1))
    base = g.ss(0.2, 0.0, vv)
    col = g.mix(g.mul(base, 0.8), col, lin(paint['back']) + (1,))
    nrm = g.bump(g.add(g.mul(ridge, 0.6), g.mul(vm, -0.3)), 0.7, 0.002)
    g.finish(col, 0.52, nrm, g.rgb(0.0, 0.0, g.sub(1.0, base)), g.rgb(1.0, 0.0, 0.0), image)
    return m


def tongue(name, paint, image):
    m = new_mat(name)
    g = NT(m)
    pos = g.coord('Object')
    mc = lin(paint.get('mouth', (0.55, 0.22, 0.22)))
    pap = g.out(g.vor(pos, 900.0, 'F1', 1.0), 'Distance')
    col = g.mulc(mc + (1,), g.rgb(g.add(0.75, g.mul(g.noise(pos, 80.0, 3, 0.5), 0.45))))
    nrm = g.bump(g.ss(0.5, 0.0, pap), 0.5, 0.001)
    g.finish(col, 0.3, nrm, g.rgb(0.0), g.rgb(0.0), image)
    return m


def membrane(name, paint, image):
    """sails, frills, gliding skin: veined, display coloured toward the edge, darker at the base"""
    m = new_mat(name)
    g = NT(m)
    u = g.attr('u', 'Factor')
    vv = g.attr('v', 'Factor')
    pos = g.coord('Object')
    c0, c1 = paint.get('membrane', (paint['back'], paint['display']))
    col = g.mix(g.ss(0.1, 0.95, vv), lin(c0) + (1,), lin(c1) + (1,))
    spots = g.out(g.vor(pos, paint.get('membrane_spots', 22.0), 'F1', 1.0), 'Distance')
    col = g.mix(g.mul(g.ss(0.25, 0.15, spots), paint.get('membrane_spot_amt', 0.0)), col, lin(paint['pattern']) + (1,))
    veins = g.out(g.vor(g.v('MULTIPLY', pos, (1.0, 0.4, 1.0)), 45.0, 'DISTANCE_TO_EDGE', 1.0), 'Distance')
    vm = g.ss(0.06, 0.0, veins)
    col = g.mulc(col, g.rgb(g.sub(1.0, g.mul(vm, 0.35))))
    rays = g.ss(0.6, 1.0, g.m('SINE', g.mul(u, 2 * math.pi * paint.get('rays', 8))))
    col = g.mulc(col, g.rgb(g.sub(1.0, g.mul(rays, 0.15))))
    nrm = g.bump(g.add(g.mul(vm, 0.5), g.mul(rays, 0.4)), 0.6, 0.002)
    g.finish(col, 0.5, nrm, g.rgb(0.0, 0.0, g.ss(0.2, 0.8, vv)), g.rgb(1.0, 0.0, 0.0), image)
    return m


def sac(name, paint, image):
    """an inflatable throat sac: thin stretched skin, folds, bioluminescent spots (glow mask)"""
    m = new_mat(name)
    g = NT(m)
    pos = g.coord('Object')
    dc = lin(paint.get('sac', paint['display']))
    sp = g.out(g.vor(pos, paint.get('sac_spots', 9.0), 'F1', 1.0), 'Distance')
    glow = g.ss(0.38, 0.18, sp)
    col = g.mix(glow, g.mulc(dc + (1,), 0.55), tuple(min(1, c * 1.6 + 0.1) for c in dc) + (1,))
    fold = g.wave(pos, paint.get('sac_folds', 6.0), 4.0, 2.0, 'BANDS', 'Y')
    col = g.mulc(col, g.rgb(g.add(0.8, g.mul(fold, 0.25))))
    nrm = g.bump(fold, 0.5, 0.01)
    g.finish(col, 0.35, nrm, g.rgb(0.2, 0.0, 1.0), g.rgb(1.0, g.add(0.35, g.mul(glow, 0.65)), 0.0), image)
    return m


def feather(name, paint, image):
    """a clump of feathers: rachis down the middle, barbs angled off it, barred like the hide's pattern"""
    m = new_mat(name)
    g = NT(m)
    u = g.attr('u', 'Factor')
    vv = g.attr('v', 'Factor')
    sd = g.attr('seed', 'Factor')
    c0, c1 = paint.get('feather', (paint['back'], paint['pattern']))
    col = g.mix(g.ss(0.2, 0.9, u), lin(c0) + (1,), lin(c1) + (1,))
    bars = g.ss(0.3, 0.6, g.m('SINE', g.add(g.mul(u, 2 * math.pi * paint.get('feather_bars', 5)), g.mul(sd, 6.0))))
    col = g.mix(g.mul(bars, paint.get('feather_bar_amt', 0.6)), col, lin(paint['pattern']) + (1,))
    barb = g.m('SINE', g.add(g.mul(u, 220.0), g.mul(g.m('ABSOLUTE', vv), 90.0)))
    rach = g.ss(0.08, 0.0, g.m('ABSOLUTE', vv))
    col = g.mulc(col, g.rgb(g.add(0.85, g.mul(barb, 0.1))))
    col = g.mix(g.mul(rach, 0.6), col, (0.8, 0.75, 0.65, 1))
    nrm = g.bump(g.add(g.mul(barb, 0.3), g.mul(rach, 0.8)), 0.5, 0.0015)
    g.finish(col, 0.68, nrm, g.rgb(0.0, g.mul(bars, 0.8), 0.0), g.rgb(1.0, 0.0, 0.0), image)
    return m


def fur(name, paint, image):
    """locks of shaggy fur: strands along u, darker roots, lighter sun-bleached tips"""
    m = new_mat(name)
    g = NT(m)
    u = g.attr('u', 'Factor')
    a = g.attr('a', 'Factor')
    sd = g.attr('seed', 'Factor')
    c0, c1 = paint.get('fur', (paint['back'], paint['belly']))
    col = g.mix(g.ss(0.1, 1.0, u), lin(c0) + (1,), lin(c1) + (1,))
    strands = g.noise(g.xyz(g.mul(a, 40.0), g.mul(u, 1.5), g.mul(sd, 20.0)), 3.0, 5, 0.7)
    col = g.mulc(col, g.rgb(g.add(0.55, g.mul(strands, 0.8))))
    nrm = g.bump(strands, 0.8, 0.004)
    g.finish(col, 0.86, nrm, g.rgb(0.0, 0.0, 0.0), g.rgb(1.0, 0.0, 0.0), image)
    return m


def material_for(kind, paint, size, image):
    k = kind
    if k == 'hide':
        return hide('hide', paint, size, image)
    if k == 'eye':
        return eye('eye', paint, image)
    if k == 'tooth':
        return keratin('tooth', (0.62, 0.5, 0.42), (0.93, 0.9, 0.82), image, rings=0.0, streak=0.5, rough=0.32, root_dark=0.7)
    if k == 'claw':
        c = paint.get('claw', (0.16, 0.13, 0.11))
        return keratin('claw', tuple(x * 0.6 for x in c), tuple(min(1, x * 1.8 + 0.08) for x in c), image, rings=0.0, streak=1.0, rough=0.45)
    if k == 'horn':
        h = paint.get('horn', (0.62, 0.55, 0.42))
        ht = paint.get('horn_tip', tuple(x * 0.35 for x in h))
        return keratin('horn', tuple(x * 0.75 for x in h), ht, image, rings=paint.get('horn_rings', 22.0), streak=1.0, rough=0.5)
    if k == 'plate':
        h = paint.get('plate', paint.get('horn', (0.5, 0.45, 0.35)))
        return keratin('plate', tuple(x * 0.7 for x in h), tuple(min(1, x * 1.2) for x in h), image, rings=6.0, streak=0.8, rough=0.55, root_dark=0.75, gloss_tip=False)
    if k == 'quill':
        return quill('quill', paint, image)
    if k == 'crest':
        return crest('crest', paint, image)
    if k == 'mouth':
        return tongue('mouth', paint, image)
    if k == 'membrane':
        return membrane('membrane', paint, image)
    if k == 'sac':
        return sac('sac', paint, image)
    if k == 'feather':
        return feather('feather', paint, image)
    if k == 'fur':
        return fur('fur', paint, image)
    raise KeyError(kind)
