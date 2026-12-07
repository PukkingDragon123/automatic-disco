"""Shared kit of the cyborg parts (art-cyber; V9.md section 4: "Cyber parts show a mounting plate, bolts through a
bandaged scar and cables to the spine"). Realistic, grim-industrial hardware bolted into living animals: every part
stands on a steel MOUNTING PLATE screwed through the hide into bone, ringed by a puckered SCAR that is stapled shut and
half hidden under strips of dirty, blood-spotted BANDAGE; cables leave it through glands toward the spine socket.

NODE FRAMES (the runtime, src/life/cyber/parts.ts, maps each node by the prefix of its name):
  body, w_*  WRAP on the skin: x across the body (metres along the surface, +x toward the animal's left), y out of the
          skin (y = 0 is the hide), z along the tube the part sits on (trunk, neck, head or a leg). The model origin is
          the part's anchor on that surface. The runtime bends it onto the creature's own surface, vertex by vertex,
          and skins it with the hide underneath (keep these flat and finely divided: plates, scars, bandage, straps).
  g_*     GIRTH: a WRAP that goes all the way round (straps, cuffs, collars): x is an angle times GIRTH_R, so
          x = +-pi*GIRTH_R meets on the far side (belly, a leg's back) whatever the girth really is.
  m_*     MOUNT: rigid hardware standing on the skin (housings, boxes, glands): the node's pivot (x, z) is taken to the
          surface like a WRAP point, the rest rides rigidly in the surface's frame there (x across, y out, z along).
  mg_*    a MOUNT whose pivot sits on a GIRTH band (its x an angle times GIRTH_R).
  other   RIGID or STRETCH pieces placed by the part's own code (src/life/cyber/parts.ts), laid out apart in Blender:
          their local coordinates are model space minus the node's pivot. A STRETCH runs from y = 0 (proximal) to
          y = STRETCH_L (distal) along +y, x lateral, z forward; the runtime scales it between two joints or lugs.
Every part is built at the scale of a 1 m wide animal (the runtime scales by the trunk's breadth).

Zones: cy_paint is the livery (painted alpha 254: the runtime recolours it in the worker's role ramp), cy_frame
gunmetal, scar / scar_raw tissue, bandage / bandage_blood gauze, staple bright steel, cy_lens opaque optics, cy_led_*
status lamps (alpha 200: the creature shader makes them glow).
"""
import math

from lib import PI, TAU, V
import tex

GIRTH_R = 0.5
STRETCH_L = 0.5

_R = tex.ramp
for _k, _z in {
    # the livery: ochre enamel over primer, an even coat chipped to steel along the edges, oily grime in the recesses
    # (alpha 254 marks it)
    'cy_paint': tex.Z(ramp=_R('ochre'), base=3.2, wear=0.5, bare=_R('steel'), grime=0.6, noise=0.3, edge=1.2, alpha=254),
    'cy_frame': tex.Z(ramp=_R('steel'), base=2.0, pat='brushed', wear=0.3, grime=0.75, noise=0.45, edge=1.25),
    'cy_steel': tex.Z(ramp=_R('steel'), base=3.6, pat='brushed', wear=0.15, grime=0.55, noise=0.3, edge=1.4),
    'cy_chrome': tex.Z(ramp=_R('quartz'), base=3.8, pat='brushed', wear=0.0, grime=0.35, noise=0.15, edge=1.6),
    'cy_rubber': tex.Z(ramp=_R('basalt'), base=1.8, wear=0.0, grime=0.5, noise=0.3, edge=0.5),
    'cy_copper': tex.Z(ramp=_R('copper'), base=3.4, pat='brushed', wear=0.05, grime=0.6, noise=0.4, edge=1.3),
    'cy_brass': tex.Z(ramp=_R('brass'), base=3.4, pat='brushed', wear=0.05, grime=0.6, noise=0.35, edge=1.3),
    'cy_rust': tex.Z(ramp=_R('rust'), base=2.2, noise=0.8, wear=0.0, grime=0.5),
    'cy_hazard': tex.Z(ramp=_R('ochre'), base=4.4, pat='hazard', pat2=_R('ink', 'basalt'), wear=0.6, bare=_R('steel'), grime=0.7),
    # healed scar tissue: puckered, pink-brown, crusted; raw where it still weeps round a bolt
    'scar': tex.Z(ramp=_R('flesh'), base=2.8, pat='clumps', wear=0.0, grime=0.25, noise=0.7, edge=0.5, crease=1.2),
    'scar_raw': tex.Z(ramp=_R('blood'), base=2.4, pat='clumps', wear=0.0, grime=0.2, noise=0.8, edge=0.4, crease=1.2),
    # gauze: greyed, sweat-stained, spotted with old blood
    'bandage': tex.Z(ramp=_R('paper'), base=3.2, pat='fabric', wear=0.0, grime=1.0, noise=0.6, edge=0.4, crease=1.0),
    'bandage_blood': tex.Z(ramp=_R('blood'), base=3.0, pat='fabric', wear=0.0, grime=0.5, noise=0.7, edge=0.3, crease=0.8),
    'staple': tex.Z(ramp=_R('quartz'), base=4.4, wear=0.0, grime=0.2, noise=0.1, edge=1.0),
    # optics drawn opaque (the creature material is alpha-tested): dark glass with a streak
    'cy_lens': tex.Z(ramp=_R('slate', 'sky'), base=2.6, pat='glass', wear=0.0, grime=0.2, noise=0.1, edge=1.6, crease=0.0),
    'cy_lens_red': tex.Z(ramp=_R('stampRed', 'coral'), base=3.0, pat='glass', wear=0.0, grime=0.1, noise=0.1, edge=1.4, crease=0.0),
}.items():
    tex.ZONES.setdefault(_k, _z)
for _c in ('green', 'red', 'amber', 'teal', 'cyan'):
    tex.ZONES.setdefault('cy_led_' + _c, tex.zone('glow_' + _c, alpha=200))

BOLT = dict(hi=0xb1b2aa, lo=0x2a2f32)
BLOOD = tex.RAMPS['blood'][2]
RUST = tex.RAMPS['rust'][1]


def streaks(m, pts, normal=(0, 1, 0), down=(1, 0, 0), length=0.12, w=0.02, seed=1):
    """rust runs bleeding from bolt holes down the paint"""
    for i, q in enumerate(pts):
        c = tuple(q[k] + down[k] * length * 0.5 for k in range(3))
        m.decal('band', c, normal=normal, up=tuple(-x for x in down), size=(w, length * (0.6 + 0.4 * ((i * 0.618 + seed * 0.3) % 1))), fg=RUST, worn=0.55, seed=seed + i, depth=0.02, zones=['cy_paint'])


def add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def mul(a, k):
    return (a[0] * k, a[1] * k, a[2] * k)


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def rrect(w, d, c=0.2, n=2):
    """a rounded rectangle outline (x, z) w by d with corners cut c of the short side, counter-clockwise seen from +y"""
    r = min(w, d) * c
    pts = []
    for cx, cz, a0 in ((w / 2 - r, d / 2 - r, 0.0), (-w / 2 + r, d / 2 - r, PI / 2), (-w / 2 + r, -d / 2 + r, PI), (w / 2 - r, -d / 2 + r, 1.5 * PI)):
        for i in range(n + 1):
            a = a0 + (PI / 2) * i / n
            pts.append((cx + math.cos(a) * r, cz + math.sin(a) * r))
    return pts


def offset(pts, d):
    """grow a convex outline (x, z) outward by d (from its centroid)"""
    cx = sum(p[0] for p in pts) / len(pts)
    cz = sum(p[1] for p in pts) / len(pts)
    out = []
    for x, z in pts:
        l = math.hypot(x - cx, z - cz) or 1
        out.append((x + (x - cx) / l * d, z + (z - cz) / l * d))
    return out


def densify(pts, step, closed=True):
    """insert points along an (x, z) polyline so no span is longer than `step` (WRAP geometry must bend)"""
    out = []
    n = len(pts)
    for i in range(n if closed else n - 1):
        a, b = pts[i], pts[(i + 1) % n]
        k = max(1, int(math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / step)))
        for j in range(k):
            out.append((a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k))
    if not closed:
        out.append(pts[-1])
    return out


def plate(p, outline, t, y=0.0, zone='cy_frame', side=None, at=(0, 0, 0), rings=3, step=0.05):
    """a flat plate on the skin plane from a convex (x, z) outline, its top at y + t: the top is concentric rings of
    quads round a centre fan, so it bends onto a curved hide without sinking into it (the bottom is left open)"""
    o = densify(outline, step)
    n = len(o)
    cx = sum(q[0] for q in o) / n
    cz = sum(q[1] for q in o) / n
    V3 = [(at[0] + x, at[1] + y, at[2] + z) for x, z in o]
    F, Z = [], []
    top0 = len(V3)
    for r in range(rings):
        f = 1 - r / rings
        V3 += [(at[0] + cx + (x - cx) * f, at[1] + y + t, at[2] + cz + (z - cz) * f) for x, z in o]
    c = len(V3)
    V3.append((at[0] + cx, at[1] + y + t, at[2] + cz))
    for i in range(n):
        j = (i + 1) % n
        F.append((i, j, top0 + j, top0 + i))
        Z.append(side or zone)
        for r in range(rings - 1):
            a0, b0 = top0 + r * n, top0 + (r + 1) * n
            F.append((a0 + i, a0 + j, b0 + j, b0 + i))
            Z.append(zone)
        last = top0 + (rings - 1) * n
        F.append((last + i, last + j, c))
        Z.append(zone)
    return p.mesh(V3, F, zone, zones=Z)


def _pucker(n, seed, amp=0.35):
    """per-point size factors round a scar: lumpy, never regular"""
    return [1 + amp * (math.sin(i * 2.17 + seed * 1.3) * 0.6 + math.sin(i * 5.31 + seed * 0.7) * 0.4) for i in range(n)]


def scar_ring(p, outline, w=0.028, h=0.009, at=(0, 0, 0), zone='scar', seed=1, step=0.035):
    """a raised, puckered ring of scar tissue on the skin along a closed (x, z) outline (lumpy along its run)"""
    prof = [(-w / 2, 0.0), (-w * 0.22, h * 0.85), (w * 0.1, h), (w / 2, 0.0)]
    o = densify(outline, step)
    path = [(at[0] + x, at[1], at[2] + z) for x, z in o]
    p.sweep(prof, path, zone, closed_prof=False, closed_path=True, caps=False, up=(0, 1, 0), scale=_pucker(len(o), seed))


def scar_line(p, pts, w=0.026, h=0.008, zone='scar', seed=2):
    """an open seam of scar tissue through skin points (x, y, z)"""
    prof = [(-w / 2, 0.0), (-w * 0.2, h * 0.85), (w * 0.1, h), (w / 2, 0.0)]
    p.sweep(prof, pts, zone, closed_prof=False, closed_path=False, caps=False, up=(0, 1, 0), scale=_pucker(len(pts), seed, 0.3))


def staple(p, at, across, w=0.026, zone='staple'):
    """a surgical skin staple: a flat steel bridge across a seam, its legs in the skin"""
    ax = V(across).normalized()
    with p.at(at, (0, math.atan2(-ax[2], ax[0]), 0)):
        p.box((w, 0.005, 0.005), (0, 0.004, 0), zone=zone, open=('ny',))


def staples_on(p, outline, every=2, at=(0, 0, 0), w=0.03, skip=()):
    """staples across a closed (x, z) outline, one at every `every`-th corner"""
    n = len(outline)
    for i in range(0, n, every):
        if i in skip:
            continue
        a, b = outline[i], outline[(i + 1) % n]
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        tx, tz = b[0] - a[0], b[1] - a[1]
        staple(p, (at[0] + mid[0], at[1] + 0.004, at[2] + mid[1]), (-tz, 0, tx), w)


def bandage(p, m, a, b, w=0.05, lift=0.01, blood=0.4, seed=1):
    """a strip of dirty gauze from skin point a to b (x, z), arched over whatever it crosses, a rust-brown bloodstain"""
    a3, b3 = V((a[0], 0.0, a[1])), V((b[0], 0.0, b[1]))
    d = b3 - a3
    L = d.length
    if L < 1e-4:
        return
    u = d / L
    s = V((-u.z, 0, u.x))
    n = 5
    pts = []
    for i in range(n + 1):
        t = i / n
        h = 0.003 + lift * math.sin(PI * t) ** 0.6
        pts.append(a3 + d * t + V((0, h, 0)))
    verts = []
    for q in pts:
        verts += [tuple(q - s * (w / 2)), tuple(q + s * (w / 2))]
    F = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)]
    p.mesh(verts, F, 'bandage')
    # the turned edges: thin side walls so it reads as a laid strip, not a decal
    for sg in (-1, 1):
        side = [tuple(q + s * (sg * w / 2)) for q in pts]
        low = [tuple(V(c) - V((0, 0.004, 0))) for c in side]
        p.mesh(side + low, [(i, i + 1, n + 1 + i + 1, n + 1 + i)[::sg] for i in range(n)], 'bandage')
    if blood > 0:
        c = a3 + d * (0.35 + 0.3 * ((seed * 0.618) % 1))
        m.decal('band', tuple(c + V((0, lift + 0.01, 0))), normal=(0, 1, 0), up=tuple(u), size=(w * 0.75, L * blood * 0.5), fg=BLOOD, worn=0.45, seed=seed, depth=0.03, zones=['bandage'])


def bolt_ring(p, m, outline, y, every=1, size=0.026, at=(0, 0, 0), inset=0.03):
    """hex bolt heads with washers round a plate's rim (inset from the outline toward the centre)"""
    cx = sum(q[0] for q in outline) / len(outline)
    cz = sum(q[1] for q in outline) / len(outline)
    out = []
    for i in range(0, len(outline), every):
        x, z = outline[i]
        l = math.hypot(x - cx, z - cz) or 1
        q = (at[0] + x - (x - cx) / l * inset, at[1] + y, at[2] + z - (z - cz) / l * inset)
        p.bolt(q, (0, 1, 0), size, 'cy_steel')
        out.append(q)
    return out


def mount_plate(p, m, w, d, t=0.014, at=(0, 0, 0), bolts=8, zone='cy_frame', scar=0.03, staples=2, bandages=2, seed=1, corner=0.3):
    """the mounting plate every part stands on: a chamfered steel plate on the hide (y = 0 at `at`), bolted through
    into the bone, a puckered scar ring round it (stapled), strips of bandage across the scar and the plate's edge.
    Returns the plate's outline (x, z) relative to `at` and its top height."""
    o = rrect(w, d, corner, 1)
    plate(p, o, t + 0.004, at=at, zone=zone, rings=2, step=0.08)
    m.rivet_line((at[0] - w * 0.38, at[1] + t + 0.0045, at[2] - d * 0.44), (at[0] + w * 0.38, at[1] + t + 0.0045, at[2] - d * 0.44), step=0.03, **BOLT)
    n = len(o)
    bolt_ring(p, m, o, t + 0.004, every=max(1, n // bolts), size=0.024, at=at, inset=0.028)
    if scar > 0:
        ring = offset(o, scar * 0.75)
        scar_ring(p, ring, w=scar, at=at, seed=seed, step=0.06)
        staples_on(p, ring, every=staples, at=at, w=scar * 1.15)
        # raw, weeping skin right at the plate's edge
        scar_ring(p, offset(o, scar * 0.12), w=scar * 0.5, h=0.004, at=at, zone='scar_raw', seed=seed + 5, step=0.07)
    for i in range(bandages):
        a = (seed * 1.7 + i * (TAU / max(1, bandages)) + 0.6) % TAU
        r0 = min(w, d) * 0.32
        x0, z0 = math.cos(a) * r0, math.sin(a) * r0
        x1, z1 = math.cos(a) * (w / 2 + scar * 2.2), math.sin(a) * (d / 2 + scar * 2.2)
        bandage(p, m, (at[0] + x0, at[2] + z0), (at[0] + x1, at[2] + z1), w=0.05, lift=t + 0.006, seed=seed + i)
    return o, t + 0.004


def gland(p, at, d, r=0.022, zone='cy_steel'):
    """a cable gland: a hex nut and a rubber boot where a cable leaves a housing along direction d"""
    from lib import look_rot
    dv = V(d).normalized()
    e = look_rot(dv).to_euler('XYZ')[:]
    p.cyl(r * 1.35, r * 0.7, tuple(V(at) + dv * (r * 0.35)), e, zone, sides=6, phase=0)
    p.cyl(r * 1.05, r * 1.5, tuple(V(at) + dv * (r * 1.4)), e, 'cy_rubber', sides=6, r2=r * 0.85)


def girth_strip(p, z, w, y0, t, zone, step=0.09, x0=-PI * GIRTH_R, x1=PI * GIRTH_R):
    """a GIRTH band (x an angle times GIRTH_R) from x0 to x1 at z, w wide, t thick standing y0 off the skin"""
    n = max(2, int(math.ceil((x1 - x0) / step)))
    xs = [x0 + (x1 - x0) * i / n for i in range(n + 1)]
    V3 = []
    for x in xs:
        V3 += [(x, y0, z - w / 2), (x, y0 + t, z - w / 2), (x, y0 + t, z + w / 2), (x, y0, z + w / 2)]
    F = []
    for i in range(n):
        a, b = i * 4, (i + 1) * 4
        F += [(a + 0, b + 0, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2), (a + 2, b + 2, b + 3, a + 3)]
    return p.mesh(V3, F, zone)


def limb_cuff(m, seed=1, w=0.12, name='g_cuff'):
    """the stump's GIRTH node (z along the limb toward its end, 0 the cut): a clamp band of segments bolted through
    into the bone, a stapled scar ring above it and a bloodied bandage wrap"""
    g = m.part(name)
    n = 7
    seg = TAU * GIRTH_R / n
    for i in range(n):
        x = -PI * GIRTH_R + seg * (i + 0.5)
        plate(g, rrect(seg - 0.02, w, 0.25, 1), 0.022, at=(x, 0.004, 0.0), zone='cy_paint' if i % 3 else 'cy_frame', side='cy_frame', rings=1, step=0.3)
        g.bolt((x, 0.026, -w * 0.28 if i % 2 else w * 0.28), (0, 1, 0), 0.022, 'cy_steel')
    # the clamp: a lug pair with its tension bolt on the back of the limb
    for sg in (-1, 1):
        g.box((0.03, 0.05, w * 0.8), (PI * GIRTH_R * 0.97 * sg, 0.03, 0), zone='cy_frame', open=('ny',))
    girth_strip(g, -w / 2 - 0.02, 0.03, 0.0, 0.008, 'scar', step=0.2)
    for i in range(6):
        x = -PI * GIRTH_R + TAU * GIRTH_R * (i + 0.3) / 6
        staple(g, (x, 0.008, -w / 2 - 0.02), (0, 0, 1), 0.034)
    girth_strip(g, -w / 2 - 0.06, 0.045, 0.0, 0.006, 'bandage', x0=-PI * GIRTH_R * 0.85, x1=PI * GIRTH_R * 0.45, step=0.2)
    m.decal('band', (0.3, 0.01, -w / 2 - 0.06), normal=(0, 1, 0), up=(0, 0, 1), size=(0.25, 0.04), fg=BLOOD, worn=0.5, seed=seed, zones=['bandage'])
    m.decal('stencil', (0.0, 0.027, 0.0), normal=(0, 1, 0), up=(0, 0, -1), size=(0.2, 0.09), text='07', fg=0x1e232c, worn=0.3, zones=['cy_paint'])
    return g


def socket_cup(m, at, r=0.09, h=0.13, name='socket'):
    """the socket that takes the stump (RIGID, laid apart: local +y down the limb from its rim at y = 0): a pressed
    steel cup with a rolled rim, a flange and the strut's clevis under it"""
    s = m.body if name == 'body' else m.part(name, pivot=at)
    x, y, z = at
    prof = [(r * 1.08, y), (r * 1.12, y + 0.012), (r * 1.06, y + 0.03), (r * 0.98, y + h * 0.6), (r * 0.7, y + h * 0.92), (r * 0.45, y + h)]
    s.lathe([(q[0], q[1]) for q in prof], at=(x, 0, z), zone='cy_paint', sides=10)
    s.cyl(r * 0.5, 0.02, (x, y + h + 0.01, z), zone='cy_frame', sides=10)
    for sg in (-1, 1):
        s.box((0.016, 0.07, 0.08), (x + sg * 0.045, y + h + 0.045, z), zone='cy_frame', bevel=0.004)
    for i in range(4):
        a = TAU * i / 4 + 0.4
        s.bolt((x + math.cos(a) * r * 1.0, y + h * 0.35, z + math.sin(a) * r * 1.0), (math.cos(a), 0, math.sin(a)), 0.022, 'cy_steel')
    m.decal('hazard', (x, y + 0.02, z + r * 1.12), normal=(0, 0, 1), size=(r * 1.6, 0.024), zones=['cy_paint'])
    return s


def hub(m, at, r=0.06, w=0.13, name='hub'):
    """a joint hub (RIGID, laid apart, axis along x): a fat bearing housing, a bolt ring, a grease nipple"""
    s = m.part(name, pivot=at)
    x, y, z = at
    s.cyl(r, w, (x, y, z), (0, 0, PI / 2), 'cy_frame', sides=10)
    for sg in (-1, 1):
        s.cyl(r * 0.62, 0.016, (x + sg * (w / 2 + 0.008), y, z), (0, 0, PI / 2), 'cy_paint', sides=10)
        s.cyl(r * 0.26, 0.02, (x + sg * (w / 2 + 0.02), y, z), (0, 0, PI / 2), 'cy_steel', sides=6)
        for i in range(3):
            a = TAU * i / 3 + 0.3 * sg
            s.bolt((x + sg * (w / 2), y + math.cos(a) * r * 0.8, z + math.sin(a) * r * 0.8), (sg, 0, 0), 0.016, 'cy_steel')
    return s


def strut(m, at, r=0.045, name='strut', label=None):
    """a STRETCH strut (y 0 -> STRETCH_L, laid apart): a boxed member of twin side plates and a web, the hydraulic
    line clipped along its back"""
    s = m.part(name, pivot=at)
    x, y, z = at
    L = STRETCH_L
    s.box((r * 1.0, L * 0.94, r * 1.5), (x, y + L / 2, z), zone='cy_paint', bevel=r * 0.1)
    for sg in (-1, 1):
        s.box((r * 0.14, L, r * 1.85), (x + sg * r * 0.57, y + L / 2, z), zone='cy_frame', bevel=r * 0.04)
    s.box((r * 0.7, L * 0.7, r * 0.12), (x, y + L / 2, z - r * 0.98), zone='cy_frame')
    for f in (0.25, 0.5, 0.75):
        s.box((r * 0.5, 0.02, r * 0.3), (x, y + L * f, z - r * 1.1), zone='cy_steel')
    m.rivet_line((x + r * 0.645, y + 0.04, z + r * 0.75), (x + r * 0.645, y + L - 0.04, z + r * 0.75), step=0.07, **BOLT)
    m.rivet_line((x + r * 0.645, y + 0.04, z - r * 0.75), (x + r * 0.645, y + L - 0.04, z - r * 0.75), step=0.07, **BOLT)
    if label:
        m.decal('stencil', (x + r * 0.645, y + L * 0.5, z), normal=(1, 0, 0), up=(0, 0, 1), size=(L * 0.5, r * 1.9), text=label, fg=0x1e232c, worn=0.35, zones=['cy_frame'])
    return s


def piston(m, at, r=0.028, names=('barrel', 'rod')):
    """a hydraulic ram as two STRETCH nodes laid apart: the barrel (y 0 -> STRETCH_L: the clevis, the tube, the gland
    and two hose ports) and the chrome rod (y 0 -> STRETCH_L: the rod and its eye)"""
    L = STRETCH_L
    x, y, z = at
    b = m.part(names[0], pivot=at)
    b.box((r * 1.6, 0.05, r * 1.4), (x, y + 0.025, z), zone='cy_frame', bevel=0.004)
    b.cyl(r, L * 0.8, (x, y + 0.05 + L * 0.4, z), zone='cy_paint', sides=8)
    b.cyl(r * 1.15, 0.03, (x, y + 0.06, z), zone='cy_frame', sides=8)
    b.cyl(r * 1.15, 0.035, (x, y + 0.05 + L * 0.8, z), zone='cy_frame', sides=8)
    for f in (0.2, 0.75):
        b.cyl(r * 0.3, r * 1.1, (x + r * 1.1, y + 0.05 + L * f, z), (0, 0, PI / 2), 'cy_steel', sides=6)
    rd = m.part(names[1], pivot=(x + 0.2, y, z))
    rd.cyl(r * 0.5, L * 0.92, (x + 0.2, y + L * 0.46, z), zone='cy_chrome', sides=6)
    rd.cyl(r * 0.85, r * 1.4, (x + 0.2, y + L - r * 0.4, z), (0, 0, PI / 2), 'cy_frame', sides=8)
    return b, rd


def stretch_strut(p, m, r, zone='cy_paint', frame='cy_frame', label=None, lug=True, at=(0, 0, 0)):
    """a STRETCH strut (y 0 -> 1): a boxed member of twin side plates and a web, lightening holes painted dark, a
    lug at each end; x lateral, z forward"""
    x0, y0, z0 = at
    p.box((r * 1.1, 0.84, r * 1.6), (x0, y0 + 0.5, z0), zone=zone, bevel=r * 0.12)
    for s in (-1, 1):
        p.box((r * 0.16, 0.9, r * 1.9), (x0 + s * r * 0.62, y0 + 0.5, z0), zone=frame, bevel=r * 0.05)
    if lug:
        for y in (0.04, 0.96):
            p.cyl(r * 0.75, r * 1.5, (x0, y0 + y, z0), (0, 0, PI / 2), frame, sides=8)
    for i, y in enumerate((0.3, 0.5, 0.7)):
        m.rivets([(x0 + s * r * 0.705, y0 + y, z0 + zz * r * 0.65) for s in (-1, 1) for zz in (-1, 1)], **BOLT)
    if label:
        m.decal('stencil', (x0 + r * 0.71, y0 + 0.5, z0), normal=(1, 0, 0), up=(0, 1, 0), size=(r * 1.8, 0.34), text=label, fg=0x1e232c, worn=0.35, zones=['cy_frame'])
