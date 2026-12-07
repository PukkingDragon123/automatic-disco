"""Shared kit for the room shells (art-structures; V9.md 2.7 and 4, V7.md "MODELS v9"). Not built on its own.

A SHELL MODEL (shell_<mat>.glb) is a box of MODULES, each one wall metre (or one roof / floor tile) of one stage,
laid out apart from each other in the model so the AO bake and the hidden-face test never see two at once. A module
is a few MEMBER nodes named `<module>__<k>` (k = the order the builders lay them: a board, a course lift, a sheet),
all sharing the module's origin as their pivot, so the game (src/rooms/render/glbKit.ts) writes each member's
triangles into the room's merged buffers and slides it up on its own as the delivered units are laid.

MODULE FRAMES (what src/rooms/render/kit.ts calls them):
  wall modules   x along the wall metre 0..1, y up from the room's floor level, z INWARD (the outside face is z < 0)
  roof tiles     the slope frame: x along the ridge (-0.5..0.5 is one strip), y the roof normal from the rafters'
                 underside, z down the slope from the ridge (0..1, tiled and clipped at the eave by the game)
  gable panels   x across the span 0..1, y up from the wall top (clipped to the roof line by the game), z inward
  floor tiles    x 0..1, z 0..1, y up from the room's floor level
The 'body' node is the footing module's first member (a node with no faces breaks the exporter).

PAINT: the stock painter (tex.paint) works in the atlas's texel grid; brick bond, board grain, rust streaks, form-tie
holes and weld beads must follow the WALL, so ShellModel paints its 'fx' zones in world space (metres in the module,
periodic over each 1 m so neighbouring modules join): `fx(ctx)` edits ctx.v (light index) and returns masks that pick
the zone's second / third ramp (mortar, rust, heat tint). Every colour is still from the master palette's ramps.
"""
import math

import numpy as np

import tex
from lib import Model, mat4

TX = 32.0  # texels per metre (the bond and grain periods are in these texels)


def H(a, b=0, c=0, s=0):
    """lattice hash of int arrays (or scalars) -> [0, 1)"""
    a, b, c = (np.asarray(x, np.int64) for x in (a, b, c))
    a, b, c = np.broadcast_arrays(a, b, c)
    return tex.hash3(a, b, c, s)


def fl(x):
    return np.floor(x + 1e-4).astype(np.int64)


# ================================================================================================ the world-space painter
class Ctx:
    """what an fx sees for one zone's texels: P (n,3) model-space metres, N normals, S / Hh the in-plane coordinates
    of the face (S along the wall or across a roof, Hh up the wall or down the slope), Q the module-local position,
    v the light index (edit it), px / py texel coordinates, n the count, seed"""


def _face2d(P, N, O):
    Q = P - O
    ax, ay, az = np.abs(N[:, 0]), np.abs(N[:, 1]), np.abs(N[:, 2])
    top = (ay >= ax) & (ay >= az)
    side = (~top) & (ax > az)
    S = np.where(top, Q[:, 0], np.where(side, Q[:, 2], Q[:, 0]))
    Hh = np.where(top, Q[:, 2], Q[:, 1])
    return Q, S, Hh, top, side


def _paint_zone(rgba, buf, m, z, zi, density, seed, dith, fr, origins):
    P, N = buf['pos'][m], buf['nrm'][m]
    n = len(P)
    tx = 1.0 / density
    yy, xx = np.nonzero(m)
    v = np.full(n, float(z['base']), np.float32)
    Lg = np.array([-0.38, 0.82, 0.43], np.float32)
    Lg /= np.linalg.norm(Lg)
    v += z['light'] * (0.55 * N[:, 1] + 0.35 * (N @ Lg))
    ao = buf['ao'][m]
    v -= z['ao'] * (1.0 - ao) * 3.0
    if z['noise']:
        v += z['noise'] * ((tex.vnoise(P, 2.5, seed + zi) - 0.5) * 1.1 + (tex.hash3(*(np.floor(P * density).T.astype(np.int64)), s=seed + 7) - 0.5) * 0.45)
    # the module each texel belongs to: the nearest origin at or below it in x (modules sit on a 3 m grid)
    O = origins(P)
    c = Ctx()
    c.P, c.N, c.v, c.px, c.py, c.n, c.seed, c.ao = P, N, v, xx, yy, n, seed, ao
    c.Q, c.S, c.Hh, c.top, c.side = _face2d(P, N, O)
    c.fr = fr[m]
    c.O = O
    c.mid = fl(O[:, 0] / GRID_X) + fl(O[:, 2] / GRID_Z) * 17
    out = z['fx'](c) or {}
    v = c.v
    if z['grime']:
        low = np.clip(1.0 - P[:, 1] / 0.35, 0, 1)
        gm = tex.vnoise(P, 3.0, seed + 21)
        v -= z['grime'] * (low * 1.1 + np.clip(gm - 0.55, 0, 1) * 2.4 + (1 - ao) * 0.6)
    dcv, dcc = buf['dcv'][m], buf['dcc'][m]
    if z['edge']:
        v += z['edge'] * np.where(dcv < tx * 0.85, 1.25, 0)
    if z['crease']:
        v -= z['crease'] * np.where(dcc < tx * 0.85, 1.3, 0)
    fv = v - np.floor(v)
    wd = np.clip(1.0 - np.abs(fv - 0.5) * 3.5, 0, 1) * 0.95
    d = dith[yy & 3, xx & 3]
    r = np.array(z['ramp'], np.int64)
    col = r[np.clip(np.floor(v + 0.5 + d * wd), 0, len(r) - 1).astype(np.int64)]
    for key, rk in (('alt2', 'ramp2'), ('alt3', 'ramp3')):
        if key in out and z.get(rk) is not None:
            r2 = np.array(z[rk], np.int64)
            v2 = out.get(key + 'v', v)
            i2 = np.clip(np.floor(v2 + 0.5 + d * wd), 0, len(r2) - 1).astype(np.int64)
            col = np.where(out[key], r2[i2], col)
    if z['wear'] and z['bare'] is not None:
        q = np.floor(P * density * 0.5).astype(np.int64)
        hn = tex.hash3(q[:, 0], q[:, 1], q[:, 2], seed + 31)
        chip = (dcv < tx * 1.0) & (hn < z['wear'] * 0.7) & ~((P[:, 1] > 0) & (N[:, 1] < -0.9))
        b = np.array(z['bare'], np.int64)
        ib = np.clip(np.floor(4.2 + (v - z['base']) * 0.6 + d + 0.5), 0, len(b) - 1).astype(np.int64)
        col = np.where(chip, b[ib], col)
    rgba[yy, xx, 0] = (col >> 16) & 255
    rgba[yy, xx, 1] = (col >> 8) & 255
    rgba[yy, xx, 2] = col & 255
    rgba[yy, xx, 3] = z['alpha']


def make_painter(origins):
    base = tex.paint

    def paint(buf, zones, decals, dots, density, seed=1):
        rgba = base(buf, zones, decals, dots, density, seed)
        Zi = buf['zone']
        Hh, W = Zi.shape
        yy, xx = np.mgrid[0:Hh, 0:W]
        dith = tex.BAYER
        fr = tex.hash3(buf['face'], buf['face'] * 3 + 1, np.zeros_like(buf['face']), seed)
        did = False
        for zi, z in enumerate(zones):
            if not z.get('fx'):
                continue
            m = (Zi == zi)
            if not m.any():
                continue
            _paint_zone(rgba, buf, m, z, zi, density, seed, dith, fr, origins)
            did = True
        if did:
            for d in decals:
                tex._decal(rgba, buf, d, density, dith[yy & 3, xx & 3], zones)
            tex._dilate(rgba, Zi >= 0, 3)
        return rgba
    return paint


# ================================================================================================ the model and its modules
GRID_X, GRID_Z = 3.0, 6.0


class Member:
    pass


class ShellModel(Model):
    """a Model whose parts are modules' members laid out on a grid (see the header); paints 'fx' zones in world
    space. kit = ShellModel(name); mod = kit.module('cl_a', row=1); p = mod.member(); p.box(...) in module coords"""

    def __init__(self, name, body_module='ft', **kw):
        kw.setdefault('max_atlas', 1024)
        kw.setdefault('notes', 'body=' + body_module)
        super().__init__(name, **kw)
        self.cols = {}
        self.origins_list = []
        self.body_module = body_module
        self.body_used = False

    def module(self, name, row=0, y=0.0):
        """a new module at the next free slot of `row` (rows: 0 walls, 1 openings and corners, 2 roof tiles at height)"""
        k = self.cols.get(row, 0)
        self.cols[row] = k + 1
        o = (k * GRID_X, y, row * GRID_Z)
        self.origins_list.append(o)
        return Module(self, name, o)

    def origins(self, P):
        """per texel: the origin of the module it belongs to (nearest in x and z on the layout grid; y from the list)"""
        O = np.zeros_like(P)
        ox = np.floor((P[:, 0] + 1.2) / GRID_X) * GRID_X
        oz = np.floor((P[:, 2] + 2.0) / GRID_Z) * GRID_Z
        O[:, 0] = ox
        O[:, 2] = oz
        ys = {}
        for o in self.origins_list:
            ys[(round(o[0], 3), round(o[2], 3))] = o[1]
        keys = np.stack([np.round(ox, 3), np.round(oz, 3)], 1)
        for (kx, kz), y in ys.items():
            if y:
                O[(keys[:, 0] == kx) & (keys[:, 1] == kz), 1] = y
        return O

    def export(self, preview=False):
        old = tex.paint
        tex.paint = make_painter(self.origins)
        try:
            return super().export(preview)
        finally:
            tex.paint = old


class Module:
    def __init__(self, model, name, origin):
        self.model, self.name, self.o = model, name, origin
        self.k = 0

    def member(self):
        """the next member's part, its frame at the module's origin (build in module coordinates)"""
        m = self.model
        if self.name == m.body_module and not m.body_used:
            p = m.body
            m.body_used = True
            p.stack.append(mat4(self.o))
            self.k = 1
            return p
        p = m.part('%s__%d' % (self.name, self.k), pivot=self.o)
        p.stack.append(mat4(self.o))
        self.k += 1
        return p

    def at(self, p):
        """a module-local point in model space (decals)"""
        return (self.o[0] + p[0], self.o[1] + p[1], self.o[2] + p[2])

    def decal(self, kind, at, **kw):
        self.model.decal(kind, self.at(at), **kw)


# ================================================================================================ geometry helpers
def corr_sheet(p, x0, x1, y0, y1, z_in, zone, pitch=0.125, amp=0.018, th=0.004, per=4, phase=0.0, axis='y', edges=True):
    """a corrugated sheet: the rib profile across x (outward = -z from z_in), run along `axis` ('y' up a wall; 'z'
    down a roof with +y outward instead) from y0 to y1. Ends at x0 / x1 are left open (the next sheet carries on)"""
    n = max(2, int(round((x1 - x0) / pitch * per)))
    xs = [x0 + (x1 - x0) * i / n for i in range(n + 1)]
    h = [amp * 0.5 * (1 - math.cos(((x - phase) / pitch) * math.tau)) for x in xs]
    V, F = [], []

    def pt(x, hh, t, out):
        if axis == 'y':
            return (x, t, z_in - hh - (th if out else 0))
        return (x, z_in + hh + (th if out else 0), t)
    for t in (y0, y1):
        for out in (True, False):
            for x, hh in zip(xs, h):
                V.append(pt(x, hh, t, out))
    m1 = n + 1
    idx = lambda t, out, i: (t * 2 + (0 if out else 1)) * m1 + i  # noqa: E731
    for i in range(n):
        # (the same windings serve both axes: outside faces -z on a wall, +y on a roof)
        F.append((idx(0, True, i), idx(1, True, i), idx(1, True, i + 1), idx(0, True, i + 1)))
        F.append((idx(0, False, i), idx(0, False, i + 1), idx(1, False, i + 1), idx(1, False, i)))
        if edges:
            F.append((idx(0, True, i), idx(0, True, i + 1), idx(0, False, i + 1), idx(0, False, i)))
            F.append((idx(1, True, i), idx(1, False, i), idx(1, False, i + 1), idx(1, True, i + 1)))
    p.mesh(V, F, zone)
    return h


def runs_around(hole, x0, x1, y0, y1):
    """the (x0, x1, y0, y1) pieces of band [y0, y1] x [x0, x1] left around a hole (a0, a1, b0, b1)"""
    if not hole or y1 <= hole[2] or y0 >= hole[3]:
        return [(x0, x1, y0, y1)]
    a0, a1, b0, b1 = hole
    out = []
    if y0 < b0:
        out.append((x0, x1, y0, b0))
    out += [(x0, a0, max(y0, b0), min(y1, b1)), (a1, x1, max(y0, b0), min(y1, b1))]
    if y1 > b1:
        out.append((x0, x1, b1, y1))
    return [o for o in out if o[1] - o[0] > 0.004 and o[3] - o[2] > 0.004]


def slab(p, x0, x1, y0, y1, z0, z1, zone, open=(), bevel=0.0):
    """a box from ranges (module coordinates)"""
    p.box((x1 - x0, y1 - y0, z1 - z0), at=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), zone=zone, open=open, bevel=bevel)


# the openings' holes in a wall metre (src/rooms/render/kit.ts HOLES): a0, a1, y0, y1
HOLES = {'door': (0.1, 0.9, 0.15, 2.2), 'window': (0.15, 0.85, 1.0, 2.0), 'port': (0.15, 0.85, 0.15, 0.95)}
WALL_H = 3.0
PITCH = math.radians(30)
TAN = math.tan(PITCH)


# ================================================================================================ fx: world-space patterns
def fx_grain(axis, lines=22.0, knots=0.012, weather=0.0):
    """timber: grain lines along `axis` (0 x, 1 y, 2 z of the module), a knot now and then, weathered grey low down"""
    def f(c):
        Q = c.Q
        a = Q[:, axis]
        # across the grain: the other in-plane coordinate of the face
        o = [i for i in range(3) if i != axis]
        nn = np.abs(c.N[:, o[0]]) > np.abs(c.N[:, o[1]])
        acr = np.where(nn, Q[:, o[1]], Q[:, o[0]])
        w = tex.vnoise(np.stack([a * 0.7, acr * 3.0, a * 0.0], 1), 2.0, c.seed + 3)
        g = np.sin((acr * lines + w * 4.0) * math.tau)
        c.v += g * 0.28 - np.where(g > 0.86, 0.75, 0)
        kn = (H(fl(a * 4), fl(acr * 16), 5, c.seed) < knots * 4)
        kd = (np.abs(a * 4 - fl(a * 4) - 0.5) < 0.08) & (np.abs(acr * 16 - fl(acr * 16) - 0.5) < 0.35)
        c.v -= np.where(kn & kd, 1.4, 0)
        out = {}
        if weather:
            # silvered only along the foot where the splash reaches, broken up along the grain
            wz = np.clip((0.4 - c.Q[:, 1]) / 0.4, 0, 1) * weather * (0.6 + tex.vnoise(np.stack([a * 0.5, acr * 4.0, a * 0.0], 1), 2.0, c.seed + 9))
            out['alt2'] = H(c.px, c.py, 4, c.seed) < (wz - 0.15) * 1.8
            out['alt2v'] = c.v - 0.9
        return out
    return f


def fx_brick(lift_tone=0.0, efflo=0.25, soot=0.0):
    """running bond: courses 3 texels (3/32 m), bricks 8 texels (1/4 m), a tone per brick (clinkers and a few pale
    ones), recessed mortar from the second ramp, white bloom low on the wall, a brick that straddles a module edge
    takes one tone from both modules"""
    def f(c):
        S, Hh = c.S, c.Hh
        ty = fl(Hh * TX)
        course = ty // 3
        u = S * TX + (course % 2) * 4
        tu = fl(u)
        b = tu // 8
        bed = (ty % 3) == 0
        head = (tu % 8) == 0
        cross = ((course % 2) == 1) & ((b % 4) == 0)
        hb = np.where(cross, H(course, 0, 0, c.seed + 41), H(b, course, c.mid, c.seed))
        c.v += (hb - 0.5) * 1.35 - np.where(hb < 0.07, 1.25, 0) + np.where(hb > 0.955, 0.9, 0)
        # brick faces: a little speckle and a darker fired end
        c.v += (H(c.px, c.py, 2, c.seed) - 0.5) * 0.5 - np.where((tu % 8) == 7, 0.35, 0)
        mortar = (bed | head) & ~c.top
        v2 = c.v * 0 + 3.9 + (tex.vnoise(c.P, 6.0, c.seed + 5) - 0.5) * 1.2 - (1 - c.ao) * 2.5 - np.where(head & ~bed, 0.35, 0)
        out = {'alt2': mortar, 'alt2v': v2}
        # a brick in 7 a browner clay (ramp3)
        out['alt3'] = (np.where(cross, H(course, 1, 7, c.seed), H(b, course, c.mid + 7, c.seed)) < 0.14) & ~mortar
        out['alt3v'] = c.v + 0.4
        if efflo:
            bloom = (c.Q[:, 1] < 0.5) & (H(c.px, c.py, 3, c.seed) < efflo * np.clip((0.5 - c.Q[:, 1]) / 0.5, 0, 1) * (tex.vnoise(c.P, 3.0, c.seed) > 0.45))
            out['alt2'] = out['alt2'] | bloom
            out['alt2v'] = np.where(bloom, 5.0, v2)
        if soot:
            c.v -= soot * np.clip(tex.vnoise(c.P, 1.0, c.seed + 2) - 0.5, 0, 1) * 3
        return out
    return f


def streaks(c, src, p=0.18, lmin=0.15, lmax=0.9, width=1, mask=None):
    """rust / water streaks down vertical faces from the heights in `src` (module y): per texel column (periodic
    over each metre) a streak starts at a source with chance p and fades over its length. Returns a mask"""
    col = fl(c.S * TX) // width % int(TX // width)
    vert = (~c.top)
    m = np.zeros(c.n, bool)
    for k, ys in enumerate(src):
        r = H(col, k * 31 + c.mid, 11, c.seed)
        L = lmin + (lmax - lmin) * H(col, k * 31 + c.mid, 12, c.seed)
        t = (ys - c.Hh) / L
        on = vert & (r < p) & (t > 0) & (t < 1)
        m |= on & (H(c.px, c.py, k + 20, c.seed) > t * 0.85)
    if mask is not None:
        m &= mask
    return m


def fx_corr(src=(3.0,), rust=0.25, p=0.16):
    """galvanised corrugated iron: spangle mottle, rust where the sheet laps and low down, streaks below the bolt rows"""
    def f(c):
        cell = H(fl(c.Q[:, 0] * 16), fl(c.Q[:, 1] * 16 + c.Q[:, 2] * 16), 3, c.seed)
        c.v += (cell - 0.5) * 0.55
        st = streaks(c, src, p=p, lmin=0.12, lmax=0.7)
        nz = tex.vnoise(c.P, 2.2, c.seed + 4)
        patch = (nz > 0.84 - rust * 0.1) & (H(c.px, c.py, 7, c.seed) < (nz - 0.8 + rust * 0.1) * 4)
        low = (c.Q[:, 1] < 0.25) & (H(c.px, c.py, 8, c.seed) < (0.25 - c.Q[:, 1]) * 2.0 * rust * 2)
        r = st | patch | low
        # dark brown where it runs, a little redder where it has eaten in
        return {'alt2': r, 'alt2v': c.v - 3.1 + np.where(patch & ~st, 0.5, 0.0)}
    return f


def fx_roof_corr(rust=0.3, dv=3.4):
    """corrugated roof sheets (tile frame: z down the slope): streaks run down the slope from the bolt rows"""
    def f(c):
        cell = H(fl(c.Q[:, 0] * 16), fl(c.Q[:, 2] * 16), 3, c.seed)
        c.v += (cell - 0.5) * 0.5
        col = fl(c.Q[:, 0] * TX) % 32
        t = c.Q[:, 2] - fl(c.Q[:, 2])
        # which texel columns run, and how far, change from metre to metre and sheet to sheet
        k = fl(c.Q[:, 0]) * 7 + fl(c.Q[:, 2]) * 13 + c.mid
        r = H(col, k, 13, c.seed)
        L = 0.15 + 0.35 * H(col, k, 14, c.seed)
        st = (c.N[:, 1] > 0.5) & (r < 0.12) & (t > 0.52) & (t < 0.52 + L) & (H(c.px, c.py, 5, c.seed) > (t - 0.52) / L * 0.85)
        patch = (tex.vnoise(c.P, 1.8, c.seed + 4) > 0.76) & (H(c.px, c.py, 7, c.seed) < rust * 1.6)
        return {'alt2': st | patch, 'alt2v': c.v - dv + np.where(patch & ~st, 0.4, 0.0)}
    return f


def fx_concrete(lifts=(1.0, 2.0), panel=0.5, ties=((0.25, 0.3), (0.75, 0.3), (0.25, 0.75), (0.75, 0.75)), top=3.0):
    """cast concrete: plywood form joints (a fin and a shadow), lift lines, form-tie holes with a pale cone ring and
    a rust-brown weep below, bug holes, water stains from the coping, splash grime at the foot"""
    def f(c):
        S, Hh = c.S, c.Hh
        vert = ~c.top
        sj = np.abs(S / panel - np.round(S / panel)) * panel * TX
        c.v -= np.where(vert & (sj < 0.5), 0.8, 0) - np.where(vert & (sj >= 0.5) & (sj < 1.5), 0.3, 0)
        for ly in lifts:
            d = np.abs(Hh - ly) * TX
            c.v -= np.where(vert & (d < 0.6), 1.0, 0) + np.where(vert & (Hh < ly) & (d < 3), 0.25, 0)
        # tie holes: in each 1 m lift at the given (s, h) offsets
        lift = np.floor(Hh)
        hs = Hh - lift
        sm = S - np.floor(S)
        hole = np.zeros(c.n, bool)
        ring = np.zeros(c.n, bool)
        weep = np.zeros(c.n, bool)
        for k, (ts, th) in enumerate(ties):
            dx, dy = (sm - ts) * TX, (hs - th) * TX
            dd = np.hypot(dx, dy)
            hole |= vert & (dd < 0.75)
            ring |= vert & (dd >= 0.75) & (dd < 1.7)
            ln = 4 + 8 * H(k, fl(lift), 3, c.seed)
            weep |= vert & (np.abs(dx) < 0.6) & (dy < -1) & (dy > -ln) & (H(c.px, c.py, k, c.seed) > (-dy / ln) * 0.9)
        c.v += np.where(ring, 0.6, 0) - np.where(hole, 2.6, 0)
        bug = vert & (H(c.px, c.py, 31, c.seed) > 0.982)
        c.v -= np.where(bug, 1.3, 0)
        st = streaks(c, (top,), p=0.22, lmin=0.3, lmax=1.4, width=2)
        c.v -= np.where(st, 0.9, 0)
        hc = vert & (tex.vnoise(c.P, 4.0, c.seed + 8) > 0.78) & ((hs < 0.12)) & (H(c.px, c.py, 33, c.seed) > 0.5)
        c.v -= np.where(hc, 1.2, 0)
        return {'alt2': weep, 'alt2v': c.v - 0.8}
    return f


def fx_plate(seams_h=(1.0, 2.0), seam_s=(0.0,), bolts=(), tint=True):
    """steel plate: welded seams (a rippled bead, a heat-tinted band either side from the third ramp), bolt heads in
    rows, rust weeping from the bolts"""
    def f(c):
        S, Hh = c.S, c.Hh
        vert = ~c.top
        bead = np.zeros(c.n, bool)
        heat = np.zeros(c.n, bool)
        along = np.zeros(c.n, np.int64)
        for sy in seams_h:
            d = np.abs(Hh - sy) * TX
            bead |= vert & (d < 1.0)
            heat |= vert & (d >= 1.0) & (d < 2.0)
            along = np.where(vert & (d < 1.0), fl(S * TX), along)
        sm = S - np.floor(S)
        for sx in seam_s:
            d = np.minimum(np.abs(sm - sx), 1 - np.abs(sm - sx)) * TX
            b = vert & (d < 1.0)
            bead |= b
            heat |= vert & (d >= 1.0) & (d < 2.0)
            along = np.where(b, fl(Hh * TX), along)
        c.v += np.where(bead, np.where(along % 2 == 0, 0.9, -0.2), 0)
        bolt = np.zeros(c.n, bool)
        sh = np.zeros(c.n, bool)
        src = []
        for (by, step, off) in bolts:
            dy = (Hh - by) * TX
            q = (sm - off) / step
            dx = (q - np.round(q)) * step * TX
            bolt |= vert & (np.abs(dy) < 0.9) & (np.abs(dx) < 0.9)
            sh |= vert & (dy < -0.5) & (dy > -1.6) & (np.abs(dx) < 0.9)
            src.append(by - 0.02)
        c.v += np.where(bolt, 1.4, 0) - np.where(sh, 0.9, 0)
        st = streaks(c, src, p=0.12, lmin=0.08, lmax=0.35) if src else np.zeros(c.n, bool)
        # the weld's scorch: a darker texel either side of the bead (heat tint, in brass, only in short runs)
        c.v -= np.where(heat & ~bead, 0.7, 0)
        out = {'alt2': st, 'alt2v': c.v - 1.9}
        if tint:
            run = heat & ~bead & (tex.vnoise(c.P, 5.0, c.seed + 13) > 0.68)
            out['alt3'] = run
            out['alt3v'] = c.v * 0 + 1.6
        return out
    return f


def fx_slate():
    """slates: 0.25 m wide, a tone per slate, the joints offset every course, lichen near the eave"""
    def f(c):
        crs = fl(c.Q[:, 2] / 0.2)
        u = c.Q[:, 0] + (crs % 2) * 0.125
        sl = fl(u / 0.25)
        joint = np.abs(u / 0.25 - np.round(u / 0.25)) * 0.25 * TX < 0.6
        c.v += (H(sl % 4, crs, 2, c.seed) - 0.5) * 1.1 - np.where(joint & (c.N[:, 1] > 0.5), 1.3, 0)
        lich = (tex.vnoise(c.P, 3.0, c.seed + 6) > 0.8) & (H(c.px, c.py, 6, c.seed) < 0.45)
        return {'alt2': lich, 'alt2v': c.v - 0.9}
    return f


def fx_plain(k=0.0):
    def f(c):
        c.v += (H(c.px, c.py, 1, c.seed) - 0.5) * k
        return {}
    return f


# ================================================================================================ the zones
R = tex.ramp


def _z(name, base_zone=None, **k):
    z = tex.zone(base_zone, **k) if base_zone else tex.Z(**k)
    tex.ZONES[name] = z
    return name


# timber (grain along the member: x boards and plates, y studs and posts, z rafters and roof boards)
_z('sh_board', ramp=R('fur'), base=3.9, noise=0.25, wear=0.12, bare=R('sand'), grime=0.4, edge=0.7, crease=0.8, fx=fx_grain(0, weather=0.35), ramp2=R('stone', lo=3))
_z('sh_board_v', ramp=R('fur'), base=3.7, noise=0.25, wear=0.12, bare=R('sand'), grime=0.4, edge=0.7, crease=0.8, fx=fx_grain(1, weather=0.3), ramp2=R('stone', lo=3))
_z('sh_stud', ramp=R('sand'), base=3.3, noise=0.2, wear=0.0, grime=0.25, edge=0.6, crease=0.8, fx=fx_grain(1, lines=16))
_z('sh_plate', ramp=R('sand'), base=3.1, noise=0.2, wear=0.0, grime=0.25, edge=0.6, crease=0.8, fx=fx_grain(0, lines=16))
_z('sh_sill', ramp=R('olive'), base=2.6, noise=0.3, wear=0.0, grime=0.5, edge=0.6, crease=0.8, fx=fx_grain(0, lines=16))
_z('sh_trim_v', ramp=R('sand'), base=4.0, noise=0.2, wear=0.1, bare=R('bone'), grime=0.35, edge=0.8, crease=0.8, fx=fx_grain(1, lines=18))
_z('sh_trim_h', ramp=R('sand'), base=4.0, noise=0.2, wear=0.1, bare=R('bone'), grime=0.35, edge=0.8, crease=0.8, fx=fx_grain(0, lines=18))
_z('sh_rafter', ramp=R('sand'), base=3.0, noise=0.2, wear=0.0, grime=0.0, edge=0.6, crease=0.8, fx=fx_grain(2, lines=16))
_z('sh_roofboard', ramp=R('fur'), base=3.7, noise=0.3, wear=0.0, grime=0.0, edge=0.6, crease=0.8, fx=fx_grain(2, weather=0.0))
_z('sh_batten', ramp=R('soil'), base=4.4, noise=0.25, wear=0.0, grime=0.0, edge=0.8, crease=0.8, fx=fx_grain(2, lines=16))
_z('sh_ledge', ramp=R('fur'), base=3.2, noise=0.25, wear=0.15, bare=R('sand'), grime=0.4, edge=0.8, crease=0.8, fx=fx_grain(0))
# masonry and concrete
_z('sh_brick', ramp=R('coral'), base=3.05, noise=0.18, wear=0.0, grime=0.5, edge=0.45, crease=0.7, fx=fx_brick(), ramp2=R('stone'), ramp3=R('clay'))
_z('sh_brick_top', ramp=R('coral'), base=3.3, noise=0.18, wear=0.0, grime=0.2, edge=0.6, crease=0.7, fx=fx_brick(efflo=0), ramp2=R('stone'), ramp3=R('clay'))
_z('sh_conc', ramp=R('stone'), base=4.35, noise=0.35, wear=0.0, grime=0.55, edge=0.6, crease=0.8, fx=fx_concrete(), ramp2=R('clay'))
_z('sh_conc_trim', ramp=R('stone'), base=4.6, noise=0.35, wear=0.0, grime=0.45, edge=0.8, crease=0.8, fx=fx_plain(0.5))
_z('sh_footing', ramp=R('stone'), base=3.7, noise=0.45, wear=0.0, grime=0.7, edge=0.5, crease=0.8, fx=fx_plain(0.6))
_z('sh_dpc', ramp=R('basalt'), base=1.6, noise=0.3, wear=0.0, grime=0.0, edge=0.3, crease=0.3, fx=fx_plain(0.5))
_z('sh_slab', ramp=R('stone'), base=3.9, noise=0.5, wear=0.0, grime=0.0, edge=0.6, crease=0.8, fx=fx_plain(0.6))
# metals
_z('sh_corr', ramp=R('steel'), base=4.55, noise=0.3, wear=0.0, grime=0.45, edge=0.5, crease=0.6, light=1.2, fx=fx_corr(src=(0.47, 1.57, 2.62, 3.0)), ramp2=R('rust'))
_z('sh_rcorr', ramp=R('steel'), base=4.4, noise=0.3, wear=0.0, grime=0.0, edge=0.5, crease=0.6, light=1.2, fx=fx_roof_corr(), ramp2=R('rust'))
_z('sh_rdeck', ramp=R('slate'), base=3.1, noise=0.3, wear=0.25, bare=R('steel'), grime=0.0, edge=0.9, crease=0.8, fx=fx_roof_corr(rust=0.15, dv=2.5), ramp2=R('rust'))
_z('sh_primer', ramp=R('coral'), base=2.3, noise=0.35, wear=0.3, bare=R('steel'), grime=0.4, edge=1.0, crease=1.0, fx=fx_plain(0.4))
_z('sh_steelplate', ramp=R('slate'), base=3.15, noise=0.3, wear=0.05, bare=R('steel'), grime=0.5, edge=1.0, crease=1.0,
   fx=fx_plate(seams_h=(1.56,), seam_s=(0.0,), bolts=((0.555, 0.25, 0.125), (1.515, 0.25, 0.125), (2.455, 0.25, 0.125)), tint=False), ramp2=R('rust'), ramp3=R('brass'))
_z('sh_beam', ramp=R('olive'), base=2.4, noise=0.3, wear=0.35, bare=R('steel'), grime=0.5, edge=1.1, crease=1.0, fx=fx_plain(0.3))
_z('sh_galv', ramp=R('quartz'), base=1.9, noise=0.3, wear=0.0, grime=0.4, edge=1.0, crease=0.8, fx=fx_plain(0.4))
_z('sh_rebar', ramp=R('rust'), base=2.1, noise=0.6, wear=0.0, grime=0.0, edge=0.4, crease=0.4, fx=fx_plain(0.8))
_z('sh_slate', ramp=R('slate'), base=2.5, noise=0.3, wear=0.0, grime=0.0, edge=0.9, crease=0.6, fx=fx_slate(), ramp2=R('moss', lo=1, hi=5))


# ================================================================================================ more geometry
def lap_board(p, x0, x1, yb, zone, h=0.2, t=0.018, z_out=-0.018, ends=(False, False)):
    """a lapped weatherboard from yb (bottom) up h, tilted so its foot kicks out over the board below; ends
    (closed at x0, closed at x1): an open end runs on into the next module's board"""
    tilt = math.atan2(t, h)
    op = tuple(k for k, c in (('nx', ends[0]), ('px', ends[1])) if not c)
    p.box((x1 - x0, h, t), at=((x0 + x1) / 2, yb + h / 2, z_out), rot=(tilt, 0, 0), zone=zone, open=op)
    return tilt


def lap_point(x, yb, up, h=0.2, t=0.018, z_out=-0.018):
    """the outer face of a lap_board at x, `up` metres above its foot (nail heads)"""
    tilt = math.atan2(t, h)
    ly, lz = -h / 2 + up, -t / 2 - 0.0005
    return (x, yb + h / 2 + ly * math.cos(tilt) - lz * math.sin(tilt), z_out + ly * math.sin(tilt) + lz * math.cos(tilt))


def trough(p, x0, x1, r, zone, t=0.003, n=7):
    """a half-round gutter along x, its open side up, centred on the local origin's y/z"""
    V, F = [], []
    rows = []
    for rr in (r, r - t):
        for x in (x0, x1):
            row = []
            for i in range(n + 1):
                a = math.pi + math.pi * i / n
                row.append(len(V))
                V.append((x, math.sin(a) * rr, math.cos(a) * rr))
            rows.append(row)
    o0, o1, i0, i1 = rows
    for i in range(n):
        F.append((o0[i], o0[i + 1], o1[i + 1], o1[i]))
        F.append((i0[i + 1], i0[i], i1[i], i1[i + 1]))
    for a, b in ((o0, i0), (o1, i1)):
        pass
    F.append((o0[0], o1[0], i1[0], i0[0]))
    F.append((o0[n], i0[n], i1[n], o1[n]))
    p.mesh(V, F, zone)
    p.cyl(0.006, x1 - x0, at=((x0 + x1) / 2, 0, r), rot=(0, 0, math.pi / 2), zone=zone, sides=5)


def fx_bitumen():
    """a tarred membrane: lapped seams every metre, gravel grit, a patch here and there"""
    def f(c):
        sm = c.S - np.floor(c.S)
        c.v += np.where(sm * TX < 1.2, 0.9, 0) + np.where(H(c.px, c.py, 3, c.seed) > 0.93, 1.1, 0)
        c.v -= np.where(tex.vnoise(c.P, 1.7, c.seed + 2) > 0.7, 0.5, 0)
        return {}
    return f


def fx_pavers():
    """brick pavers in herringbone (0.25 x 0.125 m), sand in the joints"""
    def f(c):
        u, w = c.Q[:, 0] * 8, c.Q[:, 2] * 8
        a = fl(u + w)
        s = (a % 4) < 2
        x = np.where(s, u, w)
        y = np.where(s, w, u)
        jx = np.abs(x - np.round(x)) * 4 < 0.5
        jy = np.abs((y + fl(x)) / 2 - np.round((y + fl(x)) / 2)) * 8 < 0.5
        bid = H(fl(x), fl((y + fl(x)) / 2), 3, c.seed)
        c.v += (bid - 0.5) * 1.2
        jt = (jx | jy) & c.top
        return {'alt2': jt, 'alt2v': c.v * 0 + 4.2}
    return f


def fx_scaffold_board():
    """a scaffold board: grain along it, the steel band near each end painted on"""
    g = fx_grain(0, lines=14, weather=0.3)

    def f(c):
        out = g(c)
        e = np.minimum(np.abs(c.Q[:, 0] - 0.05), np.abs(c.Q[:, 0] - 1.95))
        band = (e * TX < 1.2)
        out['alt3'] = band
        out['alt3v'] = c.v * 0 + 4.0
        return out
    return f


_z('sh_quoin', ramp=R('sand'), base=3.7, noise=0.4, wear=0.0, grime=0.5, edge=0.8, crease=0.8, fx=fx_plain(0.6))
_z('sh_bitumen', ramp=R('basalt'), base=2.0, noise=0.4, wear=0.0, grime=0.0, edge=0.5, crease=0.5, fx=fx_bitumen())
_z('sh_pavers', ramp=R('coral'), base=3.0, noise=0.2, wear=0.0, grime=0.2, edge=0.4, crease=0.6, fx=fx_pavers(), ramp2=R('sand'))
_z('sh_scafboard', ramp=R('ochre'), base=3.6, noise=0.25, wear=0.15, bare=R('sand'), grime=0.3, edge=0.7, crease=0.8, fx=fx_scaffold_board(), ramp2=R('stone', lo=3), ramp3=R('steel'))
_z('sh_weld', ramp=R('steel'), base=3.4, noise=0.6, wear=0.0, grime=0.2, edge=1.0, crease=0.8, fx=fx_plain(1.2), ramp2=R('brass'))


def fx_floorboard():
    """floorboards along x, six a metre: grain, a dark joint between boards, butt joints staggered board to board,
    two nail heads where each board crosses a joist (x 0.25, 0.75), scuffed paler down the middle of the room"""
    g = fx_grain(0, lines=18)

    def f(c):
        out = g(c)
        bz = c.Q[:, 2] * 6
        bi = fl(bz)
        jz = np.abs(bz - np.round(bz)) / 6 * TX < 0.55
        butt = H(bi, c.mid, 3, c.seed)
        jb = np.abs(c.Q[:, 0] - (0.1 + butt * 0.8)) * TX < 0.5
        c.v += (H(bi, c.mid, 4, c.seed) - 0.5) * 0.9 - np.where(c.top & (jz | (jb & (butt < 0.5))), 1.6, 0)
        nail = c.top & (np.abs(np.abs(c.Q[:, 0] - 0.5) - 0.25) * TX < 0.6) & (np.abs(np.abs(bz - bi - 0.5) - 0.25) / 6 * TX < 0.6)
        c.v -= np.where(nail, 1.4, 0)
        sc = c.top & (tex.vnoise(c.P, 1.2, c.seed + 5) > 0.6) & (H(c.px, c.py, 8, c.seed) < 0.5)
        c.v += np.where(sc, 0.6, 0)
        return out
    return f


def fx_tread():
    """chequer plate: raised lozenges four texels apart, turned in alternate cells, worn bright on their tops"""
    def f(c):
        i, j = fl(c.Q[:, 0] * TX), fl(c.Q[:, 2] * TX)
        u, w = i % 4, j % 4
        odd = ((i // 4) + (j // 4)) % 2 == 1
        on = np.where(odd, (u + w == 3), (u == w)) & (u >= 1) & (u <= 2)
        sh = np.where(odd, (u + w == 4), (u == w + 1)) & (u >= 2) & (u <= 3)
        c.v += np.where(c.top & on, 1.1, 0) - np.where(c.top & sh, 0.7, 0)
        rust = (tex.vnoise(c.P, 2.4, c.seed + 3) > 0.7) & (H(c.px, c.py, 5, c.seed) < 0.6)
        return {'alt2': rust & c.top, 'alt2v': c.v - 1.2}
    return f


def fx_floorplate():
    """bolted floor plates, 1 x 0.5 m: a dark seam, countersunk bolts round each plate, a scuffed walkway"""
    def f(c):
        x, z = c.Q[:, 0], c.Q[:, 2] * 2
        sx = np.minimum(x - np.floor(x), 1 - (x - np.floor(x))) * TX
        sz = np.minimum(z - np.floor(z), 1 - (z - np.floor(z))) / 2 * TX
        seam = c.top & ((sx < 0.6) | (sz < 0.6))
        zm = c.Q[:, 2]
        ax = np.abs(x * 4 - np.round(x * 4)) / 4 * TX          # texels to the nearest 0.25 m along x
        az = np.abs(zm * 4 - np.round(zm * 4)) / 4 * TX
        bolt = c.top & ((((sx > 1.2) & (sx < 2.6)) & (az < 0.9)) | (((sz > 1.2) & (sz < 2.6)) & (ax < 0.9)))
        c.v += np.where(bolt, 1.2, 0) - np.where(seam, 1.5, 0)
        c.v += (H(fl(x), fl(z), 3, c.seed + c.mid) - 0.5) * 0.6
        rust = (tex.vnoise(c.P, 2.0, c.seed + 6) > 0.74) & (H(c.px, c.py, 7, c.seed) < 0.55)
        return {'alt2': c.top & (rust | (seam & (H(c.px, c.py, 9, c.seed) < 0.3))), 'alt2v': c.v - 1.0}
    return f


def fx_floorconc():
    """a power-floated slab: saw-cut joints on the metre, float swirls, aggregate specks, oil and water stains"""
    def f(c):
        x, z = c.Q[:, 0], c.Q[:, 2]
        jx = np.minimum(x - np.floor(x), 1 - (x - np.floor(x))) * TX < 0.55
        jz = np.minimum(z - np.floor(z), 1 - (z - np.floor(z))) * TX < 0.55
        r = np.hypot(x - 0.5 - (H(c.mid, 0, 2, c.seed) - 0.5) * 0.4, z - 0.5)
        sw = np.sin(r * 38 + tex.vnoise(c.P, 3.0, c.seed + 2) * 6)
        c.v += np.where(c.top, sw * 0.22, 0) - np.where(c.top & (jx | jz), 1.4, 0)
        c.v += np.where(H(c.px, c.py, 11, c.seed) > 0.96, 0.8, 0) - np.where(H(c.px, c.py, 12, c.seed) > 0.97, 0.7, 0)
        oil = c.top & (tex.vnoise(c.P, 1.4, c.seed + 8) > 0.76)
        c.v -= np.where(oil, 1.0, 0)
        return {}
    return f


def fx_conc_kerb():
    """a cast kerb: plain concrete with its metre's form joint, the top a shade paler"""
    def f(c):
        sm = c.S - np.floor(c.S)
        c.v -= np.where((~c.top) & (np.minimum(sm, 1 - sm) * TX < 0.5), 0.9, 0)
        c.v += np.where(c.top, 0.4, 0) + (H(c.px, c.py, 3, c.seed) - 0.5) * 0.5
        return {}
    return f


_z('sh_floorboard', ramp=R('fur'), base=3.6, noise=0.25, wear=0.0, grime=0.0, edge=0.6, crease=0.8, fx=fx_floorboard())
_z('sh_joist', ramp=R('sand'), base=2.8, noise=0.25, wear=0.0, grime=0.0, edge=0.6, crease=0.8, fx=fx_grain(2, lines=16))
_z('sh_tread', ramp=R('steel'), base=3.6, noise=0.3, wear=0.0, grime=0.0, edge=0.8, crease=0.8, fx=fx_tread(), ramp2=R('rust'))
_z('sh_floorplate', ramp=R('slate'), base=3.3, noise=0.3, wear=0.2, bare=R('steel'), grime=0.0, edge=0.9, crease=0.8, fx=fx_floorplate(), ramp2=R('rust'))
_z('sh_floorconc', ramp=R('stone'), base=4.1, noise=0.35, wear=0.0, grime=0.0, edge=0.6, crease=0.8, fx=fx_floorconc())
_z('sh_bed', ramp=R('sand'), base=3.2, noise=0.6, wear=0.0, grime=0.0, edge=0.3, crease=0.4, fx=fx_plain(0.9))
_z('sh_kerb', ramp=R('stone'), base=3.9, noise=0.4, wear=0.0, grime=0.6, edge=0.7, crease=0.8, fx=fx_conc_kerb())
