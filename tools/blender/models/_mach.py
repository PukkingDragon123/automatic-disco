"""MACHINE KIT (V9 4.2, round 2): the colony's machines rebuilt by hand from the wreck's salvage, painted at 120
texels/m. It sits on _factory (pad, chute, intake, status lamp, hand wheels), _detail (decals, junction boxes) and
_diy (weld beads, hose clamps, zip ties, hand-cut plates, motors) and adds the pieces every machine is made of:
  slab(p, size, at, rot, zone)        a bevelled sheet box whose sides carry recessed fields (layered panels)
  cover(p, w, h, at, rot, zone)       a raised access cover over a field: bevelled, odd bolts, a lifting handle
  gauge(m, p, at, normal, r)          a dial gauge with its glass: case, bezel, painted dial, the glass dome, a stem
  valve(p, at, axis, r, out)          a globe valve in a pipe: cast body, flanges, bonnet, gland, stem, hand wheel
  run(p, pts, r)                      a pipe run: bends, a bolted flange at each end, hose clamps where asked
  cable(p, pts, r)                    a cable slung along a run, zip-tied at its control points, glands at the ends
  seam(p, pts) / scrap(p, at, ...)    a weld bead at machine scale / a cut plate stitch-welded over a hole
  ibox(m, p, at, rot)                 a switch box: bevelled case, door, a lamp, a knob, a toggle, the cable gland
  soot(m, at, r) / grease(m, at, r)   paint passes: soot rising off heat, grease running down from a bearing
At 120 texels/m tex's 'bricks' pattern (three texels a course) would be gravel, so the 'mbrick' zones lay their
courses in metres; soot and grease are painted after the zones and before the decals. Both are done by wrapping
tex.paint here (tex.py is not changed); a model that uses neither paints exactly as before.
"""
import math
import random

import numpy as np
from mathutils import Euler, Vector as V

from lib import PI, TAU, _rot_to, round_corners, spline
import tex
import _diy as DY
import _factory as F

_R = tex.ramp
for _k, _z in {
    # firebrick in courses 7.5 cm high and bricks 23 cm long (in metres, see _bricks): the clay ramp for the old
    # outer skin, coral for the hot face, the soot-browned one for stacks and crowns
    'mbrick': tex.Z(ramp=_R('coral'), base=3.0, wear=0.0, grime=0.8, noise=0.45, edge=0.7, crease=0.8, mbrick=(0.075, 0.23)),
    'mbrick_clay': tex.Z(ramp=_R('clay'), base=3.2, wear=0.0, grime=0.8, noise=0.45, edge=0.7, crease=0.8, mbrick=(0.075, 0.23)),
    'mbrick_soot': tex.Z(ramp=_R('clay'), base=2.2, wear=0.0, grime=0.6, noise=0.5, edge=0.5, crease=0.8, mbrick=(0.075, 0.23)),
    # cast iron that has been hot (doors, grates, a firebox): dark, scaly, a rust bloom
    'cast_hot': tex.Z(ramp=_R('iron'), base=1.8, wear=0.35, bare=_R('rust'), grime=0.6, noise=0.9, edge=1.0, crease=1.2, streaks=0.3),
    # galvanised sheet gone dull, with white rust in the creases; a riveted hull plate from the wreck (primer grey)
    'galv_old': tex.Z(ramp=_R('quartz'), base=2.6, wear=0.3, bare=_R('rust'), grime=1.1, noise=0.4, edge=1.2, streaks=0.4),
    'hull_grey': tex.Z(ramp=_R('slate'), base=3.2, wear=0.7, bare=_R('rust'), grime=1.0, noise=0.4, edge=1.2, streaks=0.5, seams=(0.9, 0.6)),
    'hull_olive': tex.Z(ramp=_R('olive'), base=3.0, wear=0.7, bare=_R('rust'), grime=1.0, noise=0.4, edge=1.2, streaks=0.5, seams=(0.9, 0.6)),
    # calm big surfaces for 120 texels/m (texel grain and brushed rows read as noise there): the pad's concrete, a
    # deck plate with its seams
    'm_concrete': tex.Z(ramp=_R('stone'), base=4.0, wear=0.2, grime=0.8, noise=0.3, edge=0.8, dens=0.5),
    'deck_plate': tex.Z(ramp=_R('steel'), base=3.0, wear=0.2, bare=_R('rust'), grime=1.0, noise=0.3, edge=1.2, crease=1.2, seams=(0.6, 0.6)),
    # a gauge dial (paper), a hot pipe (heat-browned steel), a fuel line
    'dial': tex.Z(ramp=_R('paper'), base=4.6, wear=0.0, grime=0.2, noise=0.1, edge=0.0, crease=0.0),
    'pipe_hot': tex.Z(ramp=_R('rust'), base=1.8, pat='brushed', wear=0.0, grime=0.5, noise=0.9, edge=1.0, crease=1.0),
    'oak': tex.Z(ramp=_R('fur'), base=3.4, pat='wood', wear=0.25, bare=_R('bone'), grime=1.0, noise=0.35, edge=1.0, crease=1.0),
    'oak_dark': tex.Z(ramp=_R('soil'), base=3.4, pat='wood', wear=0.25, bare=_R('fur'), grime=1.0, noise=0.35, edge=1.0, crease=1.0),
    # chopped fodder, straw and cut grass (the 'fabric' weave is a one-texel checker at this density): world clumps
    'm_fodder': dict(tex.Z(ramp=_R('sage'), base=3.0, pat='clumps', wear=0.0, grime=0.4, noise=0.3, edge=0.5, crease=0.6), dither=0.15),
    'm_straw': dict(tex.Z(ramp=_R('straw'), base=3.4, pat='clumps', wear=0.0, grime=0.3, noise=0.3, edge=0.4, crease=0.5), dither=0.15),
    'm_grass': dict(tex.Z(ramp=_R('moss'), base=3.2, pat='clumps', wear=0.0, grime=0.2, noise=0.3, edge=0.2, crease=0.4), dither=0.15),
    'm_hay': dict(tex.Z(ramp=_R('moss', lo=2), base=3.4, pat='wood', wear=0.0, grime=0.2, noise=0.3, edge=0.3, crease=0.5), dither=0.15),
    'm_mud': dict(tex.Z(ramp=_R('soil'), base=2.4, pat='clumps', wear=0.0, grime=0.0, noise=0.3, edge=0.3, crease=0.6), dither=0.15),
}.items():
    tex.ZONES.setdefault(_k, _z)


# calm copies for 120 texels/m: at that density the ordered dither, the texel grain and the rust streaks of the
# hero zones turn a big machine into a field of dots, so every zone a machine paints is swapped (calm(m), called
# right after Model()) for a copy with half the dither, less grain and fewer streaks
CALMED = ('chip_red', 'chip_orange', 'chip_yellow', 'chip_teal', 'chip_green', 'chip_blue', 'chip_cream', 'motor_grey', 'raw_steel',
          'greasy', 'weld_bead', 'clamp', 'tin', 'pipe', 'cast_hot', 'hull_grey', 'hull_olive', 'galv_old', 'pipe_hot', 'm_concrete',
          'deck_plate', 'oak', 'oak_dark', 'mbrick', 'mbrick_clay', 'mbrick_soot', 'steel_dark', 'steel', 'iron', 'rust', 'brass',
          'copper', 'concrete', 'paint_dark', 'grate', 'tread', 'hazard', 'wood', 'wood_dark', 'rubber', 'weld', 'coal', 'daub', 'alu',
          'tape', 'tape_black', 'lash', 'cable_black', 'cable_red', 'plastic_black', 'enamel_orange', 'enamel_yellow', 'enamel_blue',
          'enamel_teal', 'steel_rusty', 'hazard_hero', 'sheet_galv', 'leather', 'straw', 'fodder', 'grass_cut', 'soil')


def _calm_zone(z):
    z = dict(z)
    z['dither'] = 0.15
    z['noise'] = min(z['noise'], 0.3)
    z['grime'] = min(z['grime'], 0.7)
    z['streaks'] = min(z.get('streaks', 0.0), 0.16)
    return z


def calm(m):
    """repaint every hero zone this model asks for with its calm copy (call right after Model(), before D.recolor)"""
    import _detail as D
    for k in CALMED:
        if k in tex.ZONES and ('m~' + k) not in tex.ZONES:
            tex.ZONES['m~' + k] = _calm_zone(tex.ZONES[k])
    D.recolor(m, {k: 'm~' + k for k in CALMED if k in tex.ZONES})


# ================================================================================================ paint passes
FX = {}


def _fx(m):
    e = FX.get(id(m.zones))
    if e is None or e[0] is not m.zones:
        e = FX[id(m.zones)] = (m.zones, {'soot': [], 'grease': []})
    return e[1]


def soot(m, at, r=0.35, k=1.0, rise=2.0, face=None):
    """soot round a source of heat or smoke at `at`: strongest within r, carried up a plume `rise` x r tall (only
    on surfaces facing `face`, when given: a board's back stays clean)"""
    _fx(m)['soot'].append((np.array(at, np.float32), float(r), float(k), float(rise), face))


def grease(m, at, r=0.12, k=1.0, drip=3.0, face=None):
    """grease weeping from a bearing or a gear at `at`: a stain round it that runs `drip` x further down than up"""
    _fx(m)['grease'].append((np.array(at, np.float32), float(r), float(k), float(drip), face))


def _col(rgba, m):
    c = rgba[m].astype(np.int64)
    return (c[:, 0] << 16) | (c[:, 1] << 8) | c[:, 2]


def _put(rgba, m, col):
    rgba[m, 0] = (col >> 16) & 255
    rgba[m, 1] = (col >> 8) & 255
    rgba[m, 2] = col & 255


def _lum(col):
    return (((col >> 16) & 255) * 0.3 + ((col >> 8) & 255) * 0.59 + (col & 255) * 0.11) / 255.0


def _bricks(rgba, buf, z, zi, tx, seed):
    """running bond in metres on an 'mbrick' zone: a tone per brick, mortar lines a texel wide, each brick's top
    row lit and its bottom row in shadow (texels of other ramps, chips and streaks, are left alone)"""
    m = buf['zone'] == zi
    if not m.any():
        return
    P, N = buf['pos'][m], buf['nrm'][m]
    ch, bl = z['mbrick']
    ax = np.abs(N)
    sx = ax[:, 0] >= ax[:, 2]
    top = ax[:, 1] > 0.7
    u = np.where(top, P[:, 0], np.where(sx, P[:, 2], P[:, 0]))
    v = np.where(top, P[:, 2], P[:, 1])
    course = np.floor(v / ch).astype(np.int64)
    uo = u + (course % 2) * bl * 0.5
    bx = np.floor(uo / bl).astype(np.int64)
    fv, fu = v - course * ch, uo - bx * bl
    plane = np.floor(np.where(sx, P[:, 0], P[:, 2]) * 3).astype(np.int64)
    h = tex.hash3(bx, course, plane, seed + 77)
    shift = np.where(h < 0.22, -1, np.where(h > 0.84, 1, 0))
    shift = shift + np.where(fv > ch - tx * 1.05, 1, 0) - np.where(fv < tx * 2.0, 1, 0)
    ramp = np.array(z['ramp'], np.int64)
    col = _col(rgba, m)
    idx = np.full(len(col), -1, np.int64)
    for k, c in enumerate(ramp):
        idx[col == c] = k
    ok = idx >= 0
    new = ramp[np.clip(idx + shift, 0, len(ramp) - 1)]
    mort = np.array(tex.RAMPS['stone'], np.int64)
    mortar = (fv < tx * 0.95) | (fu < tx * 0.95)
    new = np.where(mortar, mort[np.clip(idx + 1, 0, len(mort) - 1)], new)
    _put(rgba, m, np.where(ok, new, col))


def _stain(rgba, buf, mask, srcs, plume, seed, dith, lo, mid, glint=None):
    P = buf['pos'][mask]
    f = np.zeros(len(P), np.float32)
    for c, r, k, ext, face in srcs:
        d = P - c
        if plume:
            t = np.clip(d[:, 1] / max(1e-6, r * ext), 0, 1)
            d[:, 1] -= t * r * ext
        else:
            d[:, 1] = np.where(d[:, 1] < 0, d[:, 1] / ext, d[:, 1] * 1.6)
        g = np.clip(1.0 - np.linalg.norm(d, axis=1) / r, 0, 1) * k
        if face is not None:
            g = g * (buf['nrm'][mask] @ np.array(face, np.float32) > -0.2)
        f = np.maximum(f, g)
    f += (tex.vnoise(P, 7.0, seed + (91 if plume else 93)) - 0.5) * 0.45
    th = dith[mask]
    col = _col(rgba, mask)
    L = _lum(col)
    a = f > 0.32 + th * 0.12
    b = f > 0.7 + th * 0.1
    rl, rm = np.array(tex.RAMPS[lo], np.int64), np.array(tex.RAMPS[mid], np.int64)
    out = np.where(a, rm[np.clip((L * len(rm) - 1.2).astype(np.int64), 0, len(rm) - 1)], col)
    out = np.where(b, rl[np.clip((L * len(rl) - 2.0).astype(np.int64), 0, len(rl) - 1)], out)
    if glint is not None:
        g = b & (tex.hash3(*(np.floor(P * 120).T.astype(np.int64)), s=seed + 5) > 0.9)
        out = np.where(g, glint, out)
    _put(rgba, mask, out)


_paint0 = tex.paint


def _paint(buf, zones, decals, dots, density, seed=1):
    e = FX.get(id(zones))
    fx = e[1] if e is not None and e[0] is zones else None
    mb = [i for i, z in enumerate(zones) if z.get('mbrick')]
    if not mb and not (fx and (fx['soot'] or fx['grease'])):
        return _paint0(buf, zones, decals, dots, density, seed)
    rgba = _paint0(buf, zones, [], [], density, seed)
    Zi = buf['zone']
    H, W = Zi.shape
    filled = Zi >= 0
    yy, xx = np.mgrid[0:H, 0:W]
    dith = tex.BAYER[yy & 3, xx & 3]
    for zi in mb:
        _bricks(rgba, buf, zones[zi], zi, 1.0 / density, seed)
    if fx:
        body = np.array([z['cls'] == 'body' for z in zones] + [False], bool)
        mask = filled & body[np.where(filled, Zi, len(zones))]
        if fx['soot']:
            _stain(rgba, buf, mask, fx['soot'], True, seed, dith, 'ink', 'basalt')
        if fx['grease']:
            _stain(rgba, buf, mask, fx['grease'], False, seed, dith, 'ink', 'soil', glint=tex.RAMPS['stone'][4])
    for d in decals:
        tex._decal(rgba, buf, d, density, dith, zones)
    for d in dots:
        tex._dots(rgba, buf, d, density)
    tex._dilate(rgba, filled, 3)
    return rgba


if getattr(tex.paint, '__name__', '') != '_paint':
    tex.paint = _paint


# ================================================================================================ geometry
def _local_n(p, rot, n):
    R = p.M.to_3x3() @ Euler(rot, 'XYZ').to_matrix()
    return R.inverted() @ V(n)


def slab(p, size, at=(0, 0, 0), rot=(0, 0, 0), zone='chip_orange', bevel=0.014, field=0.045, depth=-0.008, fzone=None,
         sides=('px', 'nx', 'pz', 'nz'), seg=1):
    """a bevelled sheet box; each named side (in the box's own frame: px nx py ny pz nz) is inset into a framed
    recessed field `depth` deep (`fzone` repaints the field). Returns the field faces."""
    fs = p.box(size, at, rot, zone, bevel=bevel, seg=seg)
    R = (p.M.to_3x3() @ Euler(rot, 'XYZ').to_matrix()).inverted()
    want = {'px': (1, 0, 0), 'nx': (-1, 0, 0), 'py': (0, 1, 0), 'ny': (0, -1, 0), 'pz': (0, 0, 1), 'nz': (0, 0, -1)}
    pick = []
    for f in fs:
        if not f.is_valid:
            continue
        ln = (R @ f.normal).normalized()
        for k in sides:
            if ln.dot(V(want[k])) > 0.95 and f.calc_area() > (field * 3) ** 2:
                pick.append(f)
    if not pick:
        return []
    return p.inset(pick, field, depth, zone=fzone)


def cover(p, w, h, at=(0, 0, 0), rot=(0, 0, 0), zone='chip_cream', t=0.014, seed=1, bolts=4, handle=False, bevel=0.005, size=0.018):
    """a raised access cover (local +z out of the face at `at`): a bevelled plate, a ring of mismatched bolts, a
    lifting handle on request"""
    with p.at(at, rot):
        p.box((w, h, t), (0, 0, t / 2), zone=zone, bevel=bevel)
        ix, iy = w / 2 - 0.028, h / 2 - 0.028
        pts = [(-ix, -iy), (ix, -iy), (ix, iy), (-ix, iy)]
        if bolts >= 6:
            pts += [(0, -iy), (0, iy)] if w >= h else [(-ix, 0), (ix, 0)]
        if bolts >= 8:
            pts += [(-ix, 0), (ix, 0)] if w >= h else [(0, -iy), (0, iy)]
        DY.bolts(p, [(x, y, t) for x, y in pts], (0, 0, 1), seed=seed, size=size)
        if handle:
            p.handle((-w * 0.22, 0, t), (w * 0.22, 0, t), r=0.008, out=0.035, zone='raw_steel')


def gauge(m, p, at, normal=(0, 0, 1), r=0.05, needle=0.6, zone='brass', stem=0.03, up=(0, 1, 0), sides=8):
    """a dial gauge with its glass on a short stem out of the surface at `at`: the case and the rolled bezel, the
    painted dial (gauge decal, kept off the glass), the glass dome over it"""
    n = V(normal).normalized()
    rot = _rot_to(n)
    q = V(at)
    if stem > 0:
        p.cyl(r * 0.2, stem, tuple(q + n * stem / 2), rot, 'raw_steel', sides=5, caps=(False, False))
        p.cyl(r * 0.32, r * 0.3, tuple(q + n * stem * 0.4), rot, 'brass', sides=6, phase=0)
    c = q + n * stem
    p.lathe([(0, 0), (r * 1.05, 0), (r * 1.1, r * 0.45), (r * 0.97, r * 0.56), (r * 0.94, r * 0.42), (0, r * 0.42)],
            at=tuple(c), rot=rot, zone=zone, sides=sides, zones=[zone, zone, zone, zone, 'dial'])
    m.decal('gauge', at=tuple(c + n * r * 0.42), normal=tuple(n), up=up if abs(n.dot(V(up))) < 0.9 else (0, 0, -1),
            size=(r * 1.85, r * 1.85), needle=needle, depth=r * 0.1, zones=['dial'])
    p.lathe([(r * 0.95, r * 0.44), (r * 0.6, r * 0.58), (0, r * 0.62)], at=tuple(c), rot=rot, zone='glass', sides=sides)
    return tuple(c + n * r * 0.6)


def wheel(p, at, n, r=0.07, zone='chip_red', spokes=3, stem=0.04):
    """a valve hand wheel at `at` facing n: a ten-sided rim, spokes, the hub on its stem"""
    n = V(n).normalized()
    c = V(at) + n * stem
    u = n.orthogonal().normalized()
    w = n.cross(u)
    p.tube([tuple(c + (u * math.cos(TAU * k / 8) + w * math.sin(TAU * k / 8)) * r) for k in range(8)], r * 0.13, zone, sides=4,
           closed=True, caps=False)
    for k in range(spokes):
        t = TAU * k / spokes + 0.4
        p.tube([tuple(c), tuple(c + (u * math.cos(t) + w * math.sin(t)) * r)], r * 0.07, zone, sides=4, caps=False)
    p.cyl(r * 0.2, r * 0.28, tuple(c), _rot_to(n), 'steel_dark', sides=6)
    p.cyl(r * 0.09, stem, tuple(V(at) + n * stem / 2), _rot_to(n), 'raw_steel', sides=5, caps=(False, False))


def valve(p, at, axis='x', r=0.03, out=(0, 1, 0), wheel_r=0.075, zone='cast_hot', wzone='chip_red', flanges=True):
    """a globe valve in a pipe of radius r running along `axis` through `at`: the cast body swelling round the seat,
    flanges both sides, the bonnet, a brass gland nut, the stem and its hand wheel out along `out`"""
    a = V(DY._ax(axis) if isinstance(axis, str) else axis).normalized()
    o = V(out).normalized()
    c = V(at)
    rot = _rot_to(a)
    p.lathe([(r * 1.05, -r * 2.6), (r * 1.5, -r * 2.2), (r * 1.95, -r * 1.1), (r * 1.95, r * 1.1), (r * 1.5, r * 2.2), (r * 1.05, r * 2.6)],
            at=tuple(c), rot=rot, zone=zone, sides=8)
    if flanges:
        for s in (-1, 1):
            p.cyl(r * 1.75, r * 0.45, tuple(c + a * s * r * 2.6), rot, zone, sides=8)
    ro = _rot_to(o)
    p.cyl(r * 1.15, r * 1.6, tuple(c + o * r * 2.2), ro, zone, sides=6, r2=r * 0.9)
    p.cyl(r * 0.75, r * 0.7, tuple(c + o * r * 3.3), ro, 'brass', sides=6, phase=0)
    top = c + o * r * 3.65
    wheel(p, tuple(top), o, wheel_r, wzone, stem=r * 1.6)
    return tuple(top + o * r * 1.6)


def sight(p, a, c, n, r=0.013, fluid='fluid_amber', level=0.6):
    """a level sight glass standing off a tank (wall points a below, c above; n out of the wall): two brass cocks
    on stubs, the glass between them with the liquid in it to `level`, two guard rods"""
    a, c, n = V(a), V(c), V(n).normalized()
    off = n * 0.06
    for q in (a, c):
        p.cyl(r * 0.8, 0.06, tuple(q + off / 2), _rot_to(n), 'raw_steel', sides=4, caps=(False, False))
        p.box((0.034, 0.034, 0.034), tuple(q + off), zone='brass')
    d = (c - a)
    L = d.length - 0.04
    d = d.normalized()
    m0 = a + off + d * 0.02
    p.cyl(r, L, tuple(m0 + d * L / 2), _rot_to(d), 'glass', sides=6, caps=(False, False))
    p.cyl(r * 0.75, L * level, tuple(m0 + d * L * level / 2), _rot_to(d), fluid, sides=4, caps=(False, True))
    side = d.cross(n).normalized()
    p.tube([tuple(m0 + side * r * 1.9), tuple(m0 + d * L + side * r * 1.9)], 0.003, 'raw_steel', sides=3, caps=False)


def flange(p, at, d, r, zone='steel_dark', bolts=3, seed=1):
    """a bolted flange on a pipe of radius r at `at`, the pipe running along d"""
    d = V(d).normalized()
    rot = _rot_to(d)
    p.cyl(r * 1.7, 0.026, tuple(at), rot, zone, sides=8)
    u = d.orthogonal().normalized()
    w = d.cross(u)
    pts = [V(at) + (u * math.cos(TAU * (k + 0.5) / bolts) + w * math.sin(TAU * (k + 0.5) / bolts)) * r * 1.35 + d * 0.013 for k in range(bolts)]
    if r < 0.045:
        p.model.rivets([tuple(q) for q in pts])     # small flanges: the bolt heads painted
        return
    for k, q in enumerate(pts):
        p.bolt(tuple(q), tuple(d), r * 0.4, 'rust' if (k + seed) % 3 == 0 else 'steel_dark')


def run(p, pts, r=0.035, zone='pipe', flanges=(True, True), clamps=(), sides=None, bend=None, seed=1):
    """a pipe run through pts (bends at the corners): a bolted flange at either end, hose clamps (worm-drive bands)
    at the path fractions in `clamps`"""
    p.tube(round_corners(pts, r * 2.4 if bend is None else bend, 2), r, zone, sides or (6 if r < 0.05 else 8))
    P = [V(q) for q in pts]
    if flanges[0]:
        flange(p, P[0] + (P[1] - P[0]).normalized() * 0.014, P[1] - P[0], r, seed=seed)
    if flanges[1]:
        flange(p, P[-1] + (P[-2] - P[-1]).normalized() * 0.014, P[-1] - P[-2], r, seed=seed + 1)
    L = [(P[i + 1] - P[i]).length for i in range(len(P) - 1)]
    tot = sum(L)
    for f in clamps:
        s = f * tot
        for i, l in enumerate(L):
            if s <= l or i == len(L) - 1:
                d = (P[i + 1] - P[i]).normalized()
                DY.clamp(p, tuple(P[i] + d * min(s, l)), tuple(d), r, w=0.016, ang=0.5 + f * 3)
                break
            s -= l


def cable(p, pts, r=0.011, zone='cable_black', ties=True, glands=True, tie='ziptie'):
    """a cable slung along pts (a smooth hose), zip-tied at each inner control point, a gland at either end"""
    p.tube(spline(pts, 3), r, zone, 4 if r < 0.012 else 5)
    P = [V(q) for q in pts]
    if ties:
        for i in list(range(1, len(P) - 1))[:2]:
            d = (P[i + 1] - P[i - 1]).normalized()
            DY.ztie(p, tuple(P[i]), tuple(d), r, ang=1.0 + i * 1.7, zone=tie)
    if glands:
        for i, j in ((0, 1), (-1, -2)):
            d = (P[j] - P[i]).normalized()
            p.cyl(r * 1.7, r * 2.2, tuple(P[i] + d * r), _rot_to(d), 'brass', sides=6, phase=0)


def seam(p, pts, seed=1, r=0.008, step=0.045):
    """a weld bead at machine scale (a coarse ripple)"""
    DY.bead(p, pts, r=r, seed=seed, step=step)


def ring(p, c, rad, axis=(0, 1, 0), seed=1, r=0.008, n=14, step=0.06):
    """a fillet weld right round a pipe or a post where it meets a plate or a collar"""
    a = V(axis).normalized()
    u = a.orthogonal().normalized()
    w = a.cross(u)
    pts = [tuple(V(c) + (u * math.cos(TAU * k / n) + w * math.sin(TAU * k / n)) * rad) for k in range(n + 1)]
    DY.bead(p, pts, r=r, seed=seed, step=step)


def scrap(p, at, rot, w, h, zone='hull_grey', seed=1, t=0.012, sides=3, step=0.055):
    """a hand-cut plate stitch-welded over a hole (local +z out of the face at `at`), a bolt or two through it"""
    rng = random.Random(seed)
    with p.at(at, rot):
        DY.cut(p, w, h, t, (0, 0, t / 2), (0, 0, rng.uniform(-0.06, 0.06)), zone, seed=seed, holes=rng.choice((0, 1, 2)), corner=0.3, rough=0.035, bevel=0.0)
        hw, hh = w / 2 * 0.88, h / 2 * 0.88
        cs = [(-hw, -hh, t), (hw, -hh, t), (hw, hh, t), (-hw, hh, t)]
        k = rng.randrange(4)
        seam(p, [cs[(k + i) % 4] for i in range(5)][:sides + 1], seed=seed, r=0.007, step=step)
        if rng.random() < 0.6:
            DY.bolts(p, [(rng.uniform(-0.3, 0.3) * w, rng.uniform(-0.3, 0.3) * h, t)], (0, 0, 1), seed=seed, size=0.02)


def ibox(m, p, at, rot=(0, 0, 0), size=(0.2, 0.26, 0.1), zone='chip_blue', seed=1, lamp='green', label=None):
    """a switch box (local +z its front): a bevelled case, the door's inset with hinge pins, a pilot lamp, a rotary
    knob, a toggle switch with its guard, the cable gland under it. Returns the gland's model-space point."""
    w, h, d = size
    with p.at(at, rot):
        fs = p.box((w, h, d), (0, 0, d / 2), zone=zone, bevel=0.008)
        front = [f for f in fs if f.is_valid and (p.M.to_3x3().inverted() @ f.normal).z > 0.9]
        p.inset(front, 0.014, -0.004)
        for y in (-h * 0.3, h * 0.3):
            p.cyl(0.006, 0.03, (-w / 2 - 0.003, y, d - 0.008), zone='raw_steel', sides=5)
        p.led((w * 0.22, h * 0.3, d - 0.004), 0.026, lamp)
        p.cyl(0.02, 0.006, (w * 0.22, h * 0.3, d - 0.002), (PI / 2, 0, 0), 'steel_dark', sides=8)
        p.knob((-w * 0.18, h * 0.08, d - 0.004), r=0.022, depth=0.022, zone='plastic_black')
        p.box((0.034, 0.02, 0.012), (w * 0.2, -h * 0.12, d), zone='steel_dark')
        p.cyl(0.004, 0.03, (w * 0.2, -h * 0.12 + 0.01, d + 0.014), (-0.5, 0, 0), 'chrome', sides=4)
        p.cyl(0.013, 0.02, (0, -h / 2 - 0.008, d / 2), zone='brass', sides=6, phase=0)
        if label:
            m.decal('text', at=tuple(p.M @ V((0, -h * 0.32, d - 0.003))), normal=tuple((p.M.to_3x3() @ V((0, 0, 1))).normalized()),
                    up=tuple((p.M.to_3x3() @ V((0, 1, 0))).normalized()), size=(w * 0.8, 0.05), text=label, fg=0xe8e2cc, worn=0.3)
        return tuple(p.M @ V((0, -h / 2 - 0.02, d / 2)))


def manway(m, p, at, n, r=0.14, zone='cast_hot', seed=1, stand=0.06):
    """a bolted manway on a tank: a short nozzle out of the shell, the cover with a ring of odd bolts and a handle"""
    n = V(n).normalized()
    c = V(at)
    rot = _rot_to(n)
    p.cyl(r, stand, tuple(c + n * stand / 2), rot, zone, sides=10, caps=(False, False))
    p.cyl(r * 1.18, 0.03, tuple(c + n * (stand + 0.015)), rot, zone, sides=10)
    u = n.orthogonal().normalized()
    w = n.cross(u)
    q = c + n * (stand + 0.03)
    for k in range(5):
        t = TAU * k / 5 + 0.3
        p.bolt(tuple(q + (u * math.cos(t) + w * math.sin(t)) * r), tuple(n), 0.024, 'rust' if (k + seed) % 3 == 0 else 'steel_dark')
    up = V((0, 1, 0)) if abs(n.y) < 0.9 else V((0, 0, 1))
    side = up.cross(n).normalized()
    a, e = q - side * r * 0.4, q + side * r * 0.4
    p.tube([tuple(a), tuple(a + n * 0.035), tuple(e + n * 0.035), tuple(e)], 0.008, 'raw_steel', sides=4)


def motor(p, at, axis=(1, 0, 0), r=0.09, L=0.22, zone='motor_grey', box=True, feet=None):
    """a salvaged electric motor (lean): an eight-sided can with two cooling ribs, end bells, the shaft stub out
    along +axis, a terminal box with its brass gland on top, feet down to `feet` (a y) if given"""
    a = V(axis).normalized()
    rot = _rot_to(a)
    h = L / 2
    with p.at(tuple(at), rot):
        p.lathe([(0, -h - 0.02), (r * 0.6, -h - 0.02), (r, -h), (r, -h * 0.45), (r * 1.1, -h * 0.35), (r * 1.1, h * 0.35), (r, h * 0.45),
                 (r, h), (r * 0.6, h + 0.02), (0, h + 0.02)], zone=zone, sides=8)
        p.cyl(r * 0.16, 0.06, (0, h + 0.05, 0), zone='raw_steel', sides=6, caps=(False, True))
    up = V((0, 1, 0)) if abs(a.y) < 0.9 else V((1, 0, 0))
    c = V(at)
    if box:
        p.box((r * 0.8, r * 0.5, r * 0.8), tuple(c + up * r * 1.15), zone=zone, bevel=0.004)
        p.cyl(0.01, 0.024, tuple(c + up * r * 1.15 + up.cross(a) * r * 0.45), _rot_to(up.cross(a)), 'brass', sides=6)
    if feet is not None and abs(a.y) < 0.9:
        side = up.cross(a).normalized()
        for s in (-1, 1):
            q = c + a * s * h * 0.6
            top = c.y - r * 0.6
            sz = a * 0.03 + side * r * 1.7
            p.box((abs(sz.x), top - feet, abs(sz.z)), (q.x, (top + feet) / 2, q.z), zone='cast_hot')
    return tuple(c + a * (h + 0.08))


def guy(p, a, b, r=0.005, zone='raw_steel'):
    """a guy wire from a to b with a turnbuckle a third of the way up"""
    a, b = V(a), V(b)
    q = a.lerp(b, 0.25)
    d = (b - a).normalized()
    p.tube([tuple(a), tuple(b)], r, zone, sides=3)
    p.cyl(r * 2.4, 0.07, tuple(q), _rot_to(d), 'steel_dark', sides=5)


def stack_bolts(p, c, rad, y, n=6, size=0.02, seed=1):
    """bolts in a ring round a vertical flange (a collar joint on a stack or a tank)"""
    for k in range(n):
        p.bolt((c[0] + math.cos(TAU * k / n + seed) * rad, y, c[2] + math.sin(TAU * k / n + seed) * rad), (0, 1, 0), size,
               'rust' if (k + seed) % 3 == 0 else 'steel_dark')


def engine(m, p, fly=None, at=(0, 0, 0), yaw=0.0, seed=1):
    """the burner engine rebuilt by hand (the wreck's one-cylinder engine): angle-iron rails with odd bolts, a bolted
    sump, the crankcase in chipped green with its inspection cover and main bearings, the finned barrel, the head and
    its red rocker cover, the spark plug's lead to a magneto, a carburettor breathing through a tin-can air filter on
    a hose clamp, the exhaust stub with its flange, the crank-nose pulley; the flywheel goes on `fly` (a part, spun
    about the crank's x axis; spokes so it reads turning) with the drive coupling beyond it. Local frame: the crank
    along x at y = 0.27, the flywheel centred at x = 0.26 (+x). Returns the model-space exhaust port (and its out
    direction) and the carburettor's fuel inlet."""
    from mathutils import Matrix
    M = p.M @ Matrix.Translation(V(at)) @ Euler((0, yaw, 0), 'XYZ').to_matrix().to_4x4()
    with p.at(at, (0, yaw, 0)):
        for z in (-0.19, 0.19):
            p.angle((-0.36, 0.0, z - 0.03), (0.36, 0.0, z - 0.03), w=0.06, t=0.008, zone='cast_hot', up=(0, 1, 0))
        DY.bolts(p, [(x, 0.062, z) for x in (-0.3, 0.3) for z in (-0.19, 0.19)], (0, 1, 0), seed=seed, size=0.022)
        slab(p, (0.36, 0.07, 0.28), (0, 0.075, 0), zone='cast_hot', bevel=0.01, sides=())
        p.cyl(0.018, 0.02, (0.12, 0.04, 0.1), zone='brass', sides=6, phase=0)
        slab(p, (0.44, 0.24, 0.34), (0, 0.23, 0), zone='chip_green', bevel=0.02, field=0.035, depth=-0.006, sides=('nx', 'pz', 'nz'))
        cover(p, 0.2, 0.12, (0.0, 0.22, 0.164), (0, 0, 0), 'cast_hot', t=0.01, seed=seed + 1, bolts=4, size=0.016)
        for x in (-0.23, 0.23):
            p.cyl(0.085, 0.05, (x, 0.27, 0), (0, 0, PI / 2), 'cast_hot', sides=10)
        fins = [(0.1, 0.34)]
        for k in range(5):
            y = 0.37 + k * 0.045
            fins += [(0.1, y), (0.15, y + 0.006), (0.15, y + 0.016), (0.1, y + 0.022)]
        fins += [(0.1, 0.6), (0, 0.6)]
        p.lathe(fins, (0.02, 0, 0), zone='cast_hot', sides=10)
        slab(p, (0.3, 0.07, 0.3), (0.02, 0.635, 0), zone='cast_hot', bevel=0.012, sides=())
        slab(p, (0.24, 0.07, 0.2), (0.02, 0.705, -0.02), zone='chip_red', bevel=0.016, field=0.02, depth=-0.004, sides=('pz', 'px', 'nx'))
        DY.bolts(p, [(0.02 + sx * 0.09, 0.741, -0.02 + sz * 0.07) for sx in (-1, 1) for sz in (-1, 1)], (0, 1, 0), seed=seed + 2, size=0.016)
        p.cyl(0.016, 0.06, (0.13, 0.66, 0.12), (0.5, 0, -0.4), 'ceramic', sides=6)
        p.box((0.08, 0.1, 0.07), (-0.15, 0.3, 0.2), zone='chip_red', bevel=0.008)
        p.cyl(0.03, 0.03, (-0.15, 0.36, 0.2), zone='brass', sides=6)
        p.hose([(0.15, 0.69, 0.14), (0.12, 0.78, 0.2), (-0.06, 0.62, 0.24), (-0.15, 0.38, 0.21)], 0.008, zone='cable_red')
        p.box((0.09, 0.08, 0.09), (0.02, 0.5, -0.2), zone='alu', bevel=0.008)
        DY.can(p, (0.02, 0.61, -0.215), axis='y', r=0.06, h=0.1, seed=seed)
        DY.clamp(p, (0.02, 0.555, -0.21), 'y', 0.035, w=0.014)
        p.cyl(0.05, 0.05, (-0.155, 0.64, 0), (0, 0, PI / 2), 'cast_hot', sides=8)
        p.cyl(0.07, 0.016, (-0.185, 0.64, 0), (0, 0, PI / 2), 'cast_hot', sides=8)
        p.cyl(0.07, 0.05, (-0.27, 0.27, 0), (0, 0, PI / 2), 'raw_steel', sides=10)
        p.cyl(0.035, 0.03, (-0.31, 0.27, 0), (0, 0, PI / 2), 'raw_steel', sides=6)
        seam(p, [(-0.22, 0.012, 0.16), (0.22, 0.012, 0.16)], seed=seed, r=0.006)
        stencil = M @ V((0, 0.2, 0.171))
        m.decal('band', at=tuple(stencil), normal=tuple((M.to_3x3() @ V((0, 0, 1))).normalized()), size=(0.4, 0.03), fg=0xbf6346, zones=['chip_green'])
    grease(m, tuple(M @ V((0.24, 0.24, 0.12))), r=0.08, k=0.8, drip=2.0)
    grease(m, tuple(M @ V((-0.26, 0.22, 0.1))), r=0.07, k=0.7, drip=2.0)
    grease(m, tuple(M @ V((0.0, 0.04, 0.16))), r=0.1, k=0.6, drip=1.0)
    soot(m, tuple(M @ V((-0.17, 0.66, 0.0))), r=0.1, k=0.8, rise=1.5)
    f = fly if fly is not None else p
    with f.at(at, (0, yaw, 0)):
        f.lathe([(0.19, -0.032), (0.25, -0.032), (0.25, 0.032), (0.19, 0.032), (0.19, -0.032)], (0.26, 0.27, 0), (0, 0, -PI / 2), 'cast_hot',
                sides=14, zones=['cast_hot', 'chip_red', 'cast_hot', 'cast_hot'])
        for k in range(5):
            a = TAU * k / 5
            f.box((0.03, 0.16, 0.024), (0.26, 0.27 + math.cos(a) * 0.125, math.sin(a) * 0.125), (a, 0, 0), 'cast_hot', bevel=0.004)
        f.cyl(0.06, 0.08, (0.26, 0.27, 0), (0, 0, PI / 2), 'raw_steel', sides=10)
        f.bolt((0.3, 0.27, 0), (1, 0, 0), 0.026)
        f.box((0.026, 0.06, 0.09), (0.26, 0.27 + 0.165, 0), zone='cast_hot')
        f.cyl(0.055, 0.03, (0.33, 0.27, 0), (0, 0, PI / 2), 'chip_yellow', sides=8)
        for k in range(3):
            a = TAU * k / 3
            f.box((0.03, 0.022, 0.022), (0.345, 0.27 + math.cos(a) * 0.035, math.sin(a) * 0.035), zone='rubber')
    return dict(exhaust=(tuple(M @ V((-0.19, 0.64, 0))), tuple((M.to_3x3() @ V((-1, 0, 0))).normalized())), fuel=tuple(M @ V((0.02, 0.55, -0.2))))
