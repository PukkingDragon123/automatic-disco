"""BIRDS (fauna): the avian body plan, built per species from bird_species.py and exported to
public/models/v9/creatures/bird_<id>.glb, with src/life/avian/birds.gen.ts (skeleton, sizes, sockets) for the runtime.

    tools/blender/.venv/bin/python tools/blender/creatures/bird_make.py [ids...] [--proof] [--views 3q,side,close]

THE BODY: a lofted body (tail base, rump, the deep keeled breast, the neck's curve, the skull and forehead) skinned to
the standard bird skeleton; a two-piece bill (upper mandible on the head, lower on the jaw: open it to call); real
bird eyes (a domed cornea over a coloured iris and a round pupil, a bare eye-ring); WINGS of layered feather cards:
ten primaries on the hand, secondaries along the forearm, tertials, greater coverts and covert panels, an alula; a
TAIL fan of rectrices (square, forked, graduated, streamers, a display train); LEGS with a scaled tarsus, three toes
forward and a hallux back, claws (raptor talons, wader toes, webbed feet, feathered legs); crests and plumes.
MORPHS: 'fold' (the wings folded along the flanks and the tail closed: perched, walking) and 'flare' (the display:
crest erect, train raised and fanned, plumes spread).
SKELETON (identity rest rotations, the wings spread at rest): hips ─ tail0 ─ train; hips ─ chest ─ neck0 ─ neck1 ─
head ─ jaw, crest; chest ─ wing<s> ─ wingb<s> ─ wingc<s>; hips ─ leg<s> ─ legb<s> ─ legc<s> ─ foot<s> (s = 1 left,
-1 right). SOCKETS: eyeL, eyeR, mouth (the bill tip), tailTip, back, head, chest.
PAINT: every texel from the master palette ramps, the body in overlapping contour feathers with the species' pattern
(scalloped edges, shaft streaks, bars, spots, iridescent sheen), the flight feathers with rachis, vanes and the
species' bands, the train's eyespots, a scaled tarsus.
"""
from __future__ import annotations

import json
import math
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import numpy as np  # noqa: E402

from bird_lib import Build, V, nrm, ramp, tone, shade, hash2, mix_rgb, REPO, proof  # noqa: E402
from bird_species import SPECIES  # noqa: E402

GEN = os.path.join(REPO, 'src', 'life', 'avian', 'birds.gen.ts')
X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)


def rot_y(v, a):
    c, s = math.cos(a), math.sin(a)
    return V(v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c)


def mirror(p):
    q = np.array(p, dtype=np.float64)
    q[..., 0] = -q[..., 0]
    return q


def catmull(P, n):
    """a centripetal-ish Catmull-Rom through points P (K, D), n samples, with the parameter per sample (0..K-1)"""
    P = np.asarray(P, dtype=np.float64)
    K = len(P)
    ext = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out, par = [], []
    for i in range(n):
        u = i / (n - 1) * (K - 1)
        k = min(int(u), K - 2)
        t = u - k
        p0, p1, p2, p3 = ext[k], ext[k + 1], ext[k + 2], ext[k + 3]
        t2, t3 = t * t, t * t * t
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
        par.append(u)
    return np.array(out), np.array(par)


# ------------------------------------------------------------------------------------------------ paint
class Painter:
    """the species' plumage as texel functions"""

    def __init__(self, sp):
        self.sp = sp
        self.pl = sp['plumage']

    def col(self, key, default=None):
        c = self.pl.get(key, default)
        if c is None and default is None:
            return None
        return c if c is not None else default

    def feather_sprite(self, kind, s, t, px, py, w, h, spec):
        """a single feather: root at t=1 (bottom), tip at t=0. spec: dict(ramp, tone, tip, band, edge, eyespot,
        racket, emarg, shape)"""
        L = 1 - t  # 0 root .. 1 tip
        x = (s - 0.5) * 2  # -1 .. 1 across
        shape = spec.get('shape', 'flight')
        # the vane's half width along the feather
        if shape == 'flight':
            hw = 0.35 + 0.65 * np.sqrt(np.clip(L / 0.12, 0, 1)) * (1 - np.clip((L - 0.8) / 0.2, 0, 1) ** 1.6)
            if spec.get('emarg'):
                hw = np.where(L > 0.55, hw * (0.55 + 0.45 * np.clip(1 - (L - 0.55) / 0.12, 0, 1)), hw)
            # the leading (outer) vane narrower: x < 0 outer
            hw = np.where(x < 0, hw * 0.55, hw)
        elif shape == 'covert':
            hw = 0.5 + 0.5 * np.sqrt(np.clip(L / 0.15, 0, 1)) * (1 - np.clip((L - 0.7) / 0.3, 0, 1) ** 2)
        elif shape == 'plume':
            hw = 0.25 + 0.75 * np.sin(np.clip(L, 0, 1) * math.pi) ** 0.7
            hw = hw * (0.6 + 0.4 * hash2(px, py, 7))  # loose barbs
        elif shape == 'train':
            hw = np.where(L < 0.72, 0.16 + 0.1 * hash2(px // 2, py, 3), 0.95 * np.sqrt(np.clip(np.sin((L - 0.72) / 0.28 * math.pi), 0, 1)))
        elif shape == 'racket':
            hw = np.where(L < 0.78, 0.3, 0.9 * np.sqrt(np.clip(np.sin((L - 0.78) / 0.22 * math.pi), 0, 1)))
        else:
            hw = 0.8 * np.sin(np.clip(L, 0, 1) * math.pi) ** 0.5
        inside = (np.abs(x) <= hw) & (L >= 0.0) & (L <= 0.985)
        rp, tn = spec['ramp'], spec['tone']
        k = np.full(s.shape, float(tn))
        # barbs: faint diagonal ridges sweeping toward the tip
        barb = ((px * 2 + py * (np.sign(x) + 0.001)).astype(np.int64) // 2) % 3 == 0
        k = k + np.where(barb, -0.35, 0.0)
        # light along the vane edge, darker at the rachis
        k = k + np.where(np.abs(x) > hw - 0.22, 0.5 * spec.get('edge', 1.0), 0.0)
        rgb = shade(rp, k, px, py)
        if spec.get('band') is not None:
            brp, btn, b0, b1 = spec['band']
            m = (L > b0) & (L < b1)
            rgb = np.where(m[..., None], shade(brp, btn + np.where(barb, -0.3, 0), px, py), rgb)
        if spec.get('bars') is not None:
            brp, btn, n = spec['bars']
            m = (np.sin(L * n * math.pi * 2 + x * 0.6) > 0.35) & (L > 0.1)
            rgb = np.where(m[..., None], shade(brp, btn, px, py), rgb)
        if spec.get('tip') is not None:
            trp, ttn, t0 = spec['tip']
            m = L > t0
            rgb = np.where(m[..., None], shade(trp, ttn + np.where(np.abs(x) > hw - 0.25, 0.6, 0), px, py), rgb)
        if spec.get('eyespot') is not None:
            cy = 0.86
            ey = (L - cy) / 0.12
            ex = x / 0.8
            r = np.sqrt(ex * ex + ey * ey)
            cols = spec['eyespot']  # [(ramp, tone, radius), ...] outer -> inner
            for rp2, tn2, rr in cols:
                rgb = np.where((r < rr)[..., None] & inside[..., None], shade(rp2, np.full(s.shape, float(tn2)), px, py), rgb)
        if spec.get('racket') is not None:
            rrp, rtn = spec['racket']
            m = L > 0.78
            rgb = np.where(m[..., None], shade(rrp, rtn + np.where(np.abs(x) > hw - 0.3, 0.7, 0), px, py), rgb)
        # the rachis
        rach = (np.abs(x) < (0.13 if w > 10 else 0.2)) & (L < 0.97)
        rrp, rtn = spec.get('rachis', (rp, max(0, tn - 1.2)))
        rgb = np.where(rach[..., None], shade(rrp, np.full(s.shape, float(rtn)), px, py), rgb)
        return rgb, np.where(inside, 255, 0)

    def body(self, s, t, px, py, marks):
        """the contour feathers: s 0 dorsal .. 1 ventral (both sides mirrored), t 0 tail .. 1 bill base"""
        pl = self.pl
        jit = (hash2(px, 0, 11) - 0.5) * 0.02 + (hash2(px // 3, py // 5, 12) - 0.5) * 0.015
        tt = t + jit
        out = np.zeros(s.shape + (3,))
        reg = np.full(s.shape, '', dtype=object)

        def put(mask, key):
            reg[mask] = key

        m = marks
        put(np.ones(s.shape, bool), 'back')
        put(tt < m['rump'], 'rump')
        put((s > 0.42) & (tt >= m['rump']), 'flank')
        put((s > 0.62) & (tt >= m['rump']), 'belly')
        put((s > 0.6) & (tt >= m['chest']), 'breast')
        put((s > 0.55) & (tt < m['rump'] + 0.02), 'undertail')
        put((tt >= m['neck']) & (s <= 0.5), 'nape')
        put((tt >= m['neck']) & (s > 0.5), 'throat')
        put((tt >= m['occiput']) & (s <= 0.38), 'crown')
        put((tt >= m['occiput']) & (s > 0.38) & (s <= 0.72), 'face')
        put((tt >= m['occiput'] + 0.01) & (s > 0.72), 'chin')
        # the eye stripe / mask through the eye
        es, et = m['eye']
        if pl.get('mask') and not pl.get('disc'):
            band = (np.abs(s - es) < 0.09 + 0.05 * (tt > et)) & (tt > m['occiput'] - 0.01)
            put(band, 'mask')
        if pl.get('disc'):
            # an owl's facial disc: the whole front of the head, ringed by a dark ruff
            put((tt >= m['eye'][1] - 0.035) & (s > 0.2) & (s < 0.86), 'face')
            put((np.abs(tt - (m['eye'][1] - 0.035)) < 0.008) & (s > 0.2) & (s < 0.86), 'mask')
        if pl.get('cap'):
            put((tt >= m['occiput'] - 0.02) & (s < 0.25), 'cap')
        if pl.get('collar'):
            put((np.abs(tt - m['neck'] - 0.01) < 0.018), 'collar')
        if pl.get('bib'):
            put((tt >= m['chest'] + 0.02) & (tt < m['neck'] + 0.04) & (s > 0.68), 'bib')
        keys = set(reg.reshape(-1))
        default = pl['back']
        alias = dict(rump='back', flank='belly', belly='breast', breast='belly', undertail='belly', nape='back', throat='breast',
                     crown='nape', face='throat', chin='throat', cap='crown', collar='nape', bib='throat', mask='face')
        for kname in keys:
            msk = reg == kname
            key = kname
            while key not in pl and key in alias:
                key = alias[key]
            rp, tn = pl.get(key, default)
            # countershading: darker on the back, lighter below
            k = tn + (s - 0.35) * 1.0
            out[msk] = 0  # filled below per pattern
            reg[msk] = kname
            out = np.where(msk[..., None], self.feathers(rp, k, px, py, s, t, kname), out)
        # the bare eye-ring
        if pl.get('eyering'):
            rp, tn = pl['eyering']
            d = np.sqrt(((s - es) / 0.075) ** 2 + ((t - et) / marks['eye_r_t']) ** 2)
            out = np.where(((d > 0.75) & (d < 1.35))[..., None], shade(rp, np.full(s.shape, float(tn)), px, py), out)
        return out, np.full(s.shape, 255)

    def feathers(self, rp, k, px, py, s, t, region):
        """overlapping contour feathers in rows (tips toward the tail), with the species' pattern"""
        pl = self.pl
        cw, ch = 4, 3
        row = py // ch
        off = (row % 2) * (cw // 2)
        cx = (px + off) // cw
        fy = (py % ch) / ch          # 0 at the row's tail side (feather tip)
        fx = ((px + off) % cw) / cw
        cellh = hash2(cx, row, 5)
        k = k + (cellh - 0.5) * 0.6
        tip = fy < 0.34
        k = k + np.where(tip, pl.get('edge_k', -0.55), 0.0)          # each feather's tip edge (shadow or pale fringe)
        pat = pl.get('pattern', {}).get(region) if isinstance(pl.get('pattern'), dict) else None
        rgb = shade(rp, k, px, py)
        if pat:
            kind, prp, ptn = pat
            if kind == 'streak':
                m = (np.abs(fx - 0.5) < 0.2) & (cellh > 0.25)
            elif kind == 'spot':
                m = (np.abs(fx - 0.5) < 0.3) & (fy > 0.3) & (fy < 0.8) & (cellh > 0.35)
            elif kind == 'bar':
                m = (py // 2) % 3 == 0
            elif kind == 'scallop':
                m = tip & (cellh > 0.1)
            elif kind == 'sheen':
                # iridescence: the tone and hue shift across the body
                m = np.sin(t * 40 + s * 9) > 0.3
            else:
                m = np.zeros(px.shape, bool)
            rgb = np.where(m[..., None], shade(prp, ptn + (cellh - 0.5) * 0.5, px, py), rgb)
        return rgb


# ------------------------------------------------------------------------------------------------ the bird
def build(bid):
    sp = SPECIES[bid]
    P_ = Painter(sp)
    b = Build('bird_' + bid, tex=(256, 256))
    A = b.atlas
    S = sp['size']
    body, neck, head, beak, wing, tail, legs = sp['body'], sp['neck'], sp['head'], sp['beak'], sp['wing'], sp['tail'], sp['legs']
    bl, bw, bh, bd = body['len'] * S, body['w'] * S, body['h'] * S, body['keel'] * S
    pitch = math.radians(body.get('pitch', 12))
    stand = legs['stand'] * S
    d = V(0, math.sin(pitch), math.cos(pitch))
    up = nrm(np.cross(d, X))  # perpendicular to the body axis, upward
    C = V(0, stand + bd * 0.75, 0)

    # skeleton --------------------------------------------------------------------------------------------
    hips_p = C - d * bl * 0.08
    hips = b.bone('hips', -1, hips_p)
    tailb_p = C - d * bl * 0.52 + up * bh * 0.25
    tail0 = b.bone('tail0', hips, tailb_p)
    train_p = tailb_p + up * bh * 0.25 + d * bl * 0.06
    train = b.bone('train', tail0, train_p)
    chest_p = C + d * bl * 0.22
    chest = b.bone('chest', hips, chest_p)
    nb = C + d * bl * 0.42 + up * bh * 0.45
    na = math.radians(neck.get('angle', 55))
    nl = neck['len'] * S
    nr = neck['r'] * S
    sc = neck.get('s', 0.0)
    ndir = V(0, math.sin(na), math.cos(na))
    n1 = nb + ndir * nl * 0.5 - Z * nl * sc * 0.45
    n2 = nb + ndir * nl + Z * nl * sc * 0.2
    neck0 = b.bone('neck0', chest, nb)
    neck1 = b.bone('neck1', neck0, n1)
    hp = math.radians(head.get('pitch', 8))
    hd = V(0, -math.sin(hp), math.cos(hp))
    hl, hr = head['len'] * S, head['r'] * S
    occ = n2 + Y * hr * 0.2
    headb = b.bone('head', neck1, occ)
    bkl, bkd, bkw = beak['len'] * S, beak['depth'] * S, beak['w'] * S
    beak0 = occ + hd * hl * 0.92 - Y * hr * 0.12
    jaw = b.bone('jaw', headb, beak0 - Y * bkd * 0.3 - hd * hl * 0.12)
    crest = b.bone('crest', headb, occ + Y * hr * 0.75 + hd * hl * 0.25)

    # body loft -------------------------------------------------------------------------------------------
    ctrl = [
        (tailb_p + d * bl * 0.02, bw * 0.32, bh * 0.28, bh * 0.22),
        (C - d * bl * 0.38, bw * 0.72, bh * 0.66, bd * 0.62),
        (C - d * bl * 0.12, bw * 0.97, bh * 0.9, bd * 0.92),
        (C + d * bl * 0.14, bw, bh, bd),
        (C + d * bl * 0.33, bw * 0.84, bh * 0.86, bd * 0.86),
        (nb + d * nr * 0.2, nr * 1.35, nr * 1.15, nr * 1.4),
        (n1, nr, nr, nr * 1.05),
        (n2, nr * 1.05, nr, nr * 1.0),
        (occ - hd * hl * 0.1, hr * 0.82, hr * 0.8, hr * 0.7),
        (occ + hd * hl * 0.35, hr, hr * 0.95, hr * 0.8),
        (occ + hd * hl * 0.68, hr * 0.78, hr * 0.68 * head.get('brow', 1.0), hr * 0.62),
        (beak0, max(bkw * 0.55, hr * 0.3), max(bkd * 0.55, hr * 0.28), max(bkd * 0.45, hr * 0.25)),
    ]
    keyT = ['tail', 'rump', 'belly', 'chest', 'breast', 'neck', 'neckm', 'neckt', 'occiput', 'eye', 'brow', 'bill']
    R, N = 30, 14
    pts, par = catmull([c[0] for c in ctrl], R)
    rad = np.array([[c[1], c[2], c[3]] for c in ctrl])
    rr = np.array([np.interp(par, np.arange(len(ctrl)), rad[:, j]) for j in range(3)]).T
    # tangents and ring frames
    T = np.gradient(pts, axis=0)
    T = nrm(T)
    # rotation-minimising ring frames (parallel transport from the tail): the rings never flip where the neck turns
    UPS = [nrm(Y - T[0] * np.dot(Y, T[0]))]
    for i in range(1, R):
        u = UPS[-1]
        ax_ = np.cross(T[i - 1], T[i])
        sn = float(np.linalg.norm(ax_))
        if sn > 1e-9:
            k_ = ax_ / sn
            an = math.atan2(sn, float(np.dot(T[i - 1], T[i])))
            u = u * math.cos(an) + np.cross(k_, u) * math.sin(an) + k_ * np.dot(k_, u) * (1 - math.cos(an))
        UPS.append(nrm(u - T[i] * np.dot(u, T[i])))
    rings = []
    th = np.arange(N) / N * 2 * math.pi
    for i in range(R):
        t_ = T[i]
        upv = UPS[i]
        side = nrm(np.cross(upv, t_))
        ring = []
        for a in th:
            ca, sa = math.cos(a), math.sin(a)
            ry = rr[i, 1] if ca > 0 else rr[i, 2]
            # a flatter belly, a fuller breast: squarish superellipse
            e = 0.85
            cx = math.copysign(abs(sa) ** e, sa)
            cy = math.copysign(abs(ca) ** e, ca)
            ring.append(pts[i] + side * cx * rr[i, 0] + upv * cy * ry)
        rings.append(ring)
    rings = np.array(rings)
    # arc length along the spine -> the texture's t
    seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    arc = np.concatenate([[0], np.cumsum(seg)])
    tt = arc / arc[-1]
    circ = max(math.pi * max(rr[i, 0], (rr[i, 1] + rr[i, 2]) / 2) for i in range(R))
    rh = 176
    rw = int(min(96, max(24, round(rh * circ / arc[-1] / 2) * 2)))
    body_rect = A.alloc(rw, rh)
    uv = np.zeros((R, N, 2))
    for i in range(R):
        for k in range(N):
            sm = min(k, N - k) / (N / 2)
            uv[i, k] = A.uv(body_rect, sm, 1 - tt[i])
    # skin weights along the spine
    def wbody(i):
        u = par[i]
        if u < 0.6:
            return {tail0: 1 - u / 0.6 * 0.6, hips: u / 0.6 * 0.6}
        if u < 2.2:
            return {hips: 1.0}
        if u < 4.0:
            k = (u - 2.2) / 1.8
            return {hips: 1 - k, chest: k}
        if u < 5.0:
            return {chest: 1.0}
        if u < 6.0:
            k = u - 5.0
            return {chest: 1 - k, neck0: k}
        if u < 7.0:
            k = u - 6.0
            return {neck0: 1 - k, neck1: k}
        if u < 8.0:
            k = u - 7.0
            return {neck1: 1 - k, headb: k}
        return {headb: 1.0}
    Wb = [wbody(i) for i in range(R)]
    b.loft(rings, uv, Wb, cap0=(pts[0] - T[0] * rr[0, 0] * 0.5, A.uv(body_rect, 0.5, 1.0), {tail0: 1.0}),
           cap1=(pts[-1] + T[-1] * rr[-1, 0] * 0.3, A.uv(body_rect, 0.5, 0.0), {headb: 1.0}))
    tmark = {k: float(np.interp(i, par, tt)) for i, k in enumerate(keyT)}
    # the eye on the head ring
    eye_t = tmark['eye']
    ei = int(np.argmin(np.abs(tt - eye_t)))
    eye_up = head.get('eye_up', 0.25)
    eye_fwd = head.get('eye_fwd', 0.0)    # 0 lateral (songbirds) .. 1 forward (owls)
    ea = math.pi / 2 - eye_up
    t_ = T[ei]
    upv = UPS[ei]
    side = nrm(np.cross(upv, t_))
    # the eye looks out along its axis (lateral in songbirds, forward in owls): set in the head where that ray meets
    # the hide
    eaxis_l = nrm(nrm(V(side[0], side[1] * 0.2 + math.cos(ea) * 0.6, side[2])) * (1 - eye_fwd) + nrm(hd) * eye_fwd)
    hv = rings[(par >= 7.4) & (par <= 10.8)].reshape(-1, 3)
    hv = hv[hv[:, 0] > 0]
    c0 = pts[ei] + t_ * hr * 0.05
    sc_ = nrm(hv - c0) @ eaxis_l
    top = hv[np.argsort(-sc_)[:3]].mean(axis=0)
    ec = c0 + (top - c0) * 0.9
    marks = dict(rump=tmark['rump'] + 0.02, chest=tmark['chest'], neck=tmark['neck'], occiput=tmark['neckt'] + 0.02,
                 eye=(ea / math.pi, eye_t), eye_r_t=(head['eye'] * S * 1.6) / arc[-1])
    A.paint(body_rect, lambda s, t, px, py: P_.body(s, 1 - t, px, py, marks))

    # eyes ------------------------------------------------------------------------------------------------
    er = head['eye'] * S
    eye_rect = A.alloc(16, 16)
    iris = sp['plumage'].get('iris', ('fur', 2))

    def paint_eye(s, t, px, py):
        x, y = (s - 0.5) * 2, (t - 0.5) * 2
        r = np.sqrt(x * x + y * y)
        pr = head.get('pupil', 0.42)
        rgb = shade(iris[0], iris[1] + (y * 0.8) - (r > 0.82) * 1.2, px, py)
        rgb = np.where((r < pr)[..., None], np.array(tone('ink', 0), dtype=np.float64), rgb)
        hl_ = (np.abs(x + 0.28) < 0.16) & (np.abs(y + 0.3) < 0.16)
        rgb = np.where(hl_[..., None], np.array(tone('paper', 5), dtype=np.float64), rgb)
        rgb = np.where((r > 0.93)[..., None], np.array(tone('ink', 1), dtype=np.float64), rgb)
        return rgb, np.full(s.shape, 255)
    A.paint(eye_rect, paint_eye)
    for sgn in (1, -1):
        ax = eaxis_l * V(sgn, 1, 1)
        cen = ec * V(sgn, 1, 1)
        u1 = nrm(np.cross(ax, Y))
        v1 = nrm(np.cross(u1, ax))
        rings_e, uv_e = [], []
        for j, (h_, rr_) in enumerate(((-0.1, 1.0), (0.2, 0.92), (0.33, 0.62), (0.38, 0.2))):
            ring, ruv = [], []
            for k in range(10):
                a = k / 10 * 2 * math.pi
                ring.append(cen + ax * h_ * er + (u1 * math.cos(a) + v1 * math.sin(a)) * rr_ * er)
                ruv.append(A.uv(eye_rect, 0.5 + 0.5 * rr_ * math.cos(a) * sgn, 0.5 - 0.5 * rr_ * math.sin(a)))
            rings_e.append(ring)
            uv_e.append(ruv)
        if sgn < 0:
            rings_e = [r[::-1] for r in rings_e]
            uv_e = [r[::-1] for r in uv_e]
        b.loft(np.array(rings_e)[:, ::-1] if sgn > 0 else np.array(rings_e), np.array(uv_e)[:, ::-1] if sgn > 0 else np.array(uv_e),
               [headb] * 4, cap1=(cen + ax * 0.4 * er, A.uv(eye_rect, 0.5, 0.5), headb))
        b.socket('eyeL' if sgn > 0 else 'eyeR', 'head', cen + ax * 0.5 * er)

    # bill ------------------------------------------------------------------------------------------------
    bill_rect = A.alloc(24, 32)
    bc = sp['plumage'].get('bill', ('basalt', 2))
    btip = sp['plumage'].get('billtip', bc)
    cere = sp['plumage'].get('cere')

    def paint_bill(s, t, px, py):
        L = 1 - t
        rgb = shade(bc[0], bc[1] + (s - 0.5) * 0.8 + np.where((py // 2) % 4 == 0, -0.3, 0), px, py)
        rgb = np.where((L > 0.7)[..., None], shade(btip[0], btip[1] + (s - 0.5) * 0.6, px, py), rgb)
        if cere:
            rgb = np.where((L < 0.18)[..., None], shade(cere[0], np.full(s.shape, float(cere[1])), px, py), rgb)
        # the nostril near the base, the cutting edge darker
        rgb = np.where(((np.abs(L - 0.24) < 0.04) & (np.abs(s - 0.35) < 0.08))[..., None], np.array(tone('ink', 0), dtype=np.float64), rgb)
        rgb = np.where((s > 0.94)[..., None], shade(bc[0], np.full(s.shape, bc[1] - 1.5), px, py), rgb)
        return rgb, np.full(s.shape, 255)
    A.paint(bill_rect, paint_bill)
    kind = beak.get('kind', 'cone')
    curve = beak.get('curve', 0.0) * bkl
    hook = beak.get('hook', 0.0) * bkl
    casque = beak.get('casque', 0.0) * bkl
    nb_ = 8
    for part in ('upper', 'lower'):
        rings_b, uv_b = [], []
        n_st = 7
        for j in range(n_st):
            f = j / (n_st - 1)
            # width and depth taper; a spoon bill widens at the tip; a dagger stays straight
            w = bkw * 0.5 * ((1 - f) ** 0.8 + (0.9 * math.sin(f * math.pi) ** 2 if kind == 'spoon' else 0)) + bkw * 0.04
            dp = bkd * 0.5 * (1 - f) ** (0.6 if kind in ('cone', 'hook') else 1.0) + bkd * 0.04
            cen = beak0 + hd * bkl * f - Y * (curve * f * f)
            if part == 'upper':
                if kind == 'hook' and f > 0.6:
                    cen = cen - Y * hook * ((f - 0.6) / 0.4) ** 2
                cq = casque * math.sin(min(1, f / 0.7) * math.pi) if casque else 0
                arc = [(-1.0, 0.0), (-0.92, 0.42), (-0.55, 0.9), (0.0, 1.0 + cq / max(dp, 1e-4)), (0.55, 0.9), (0.92, 0.42), (1.0, 0.0), (0.0, -0.12)]
                yoff = 0.0
            else:
                arc = [(1.0, 0.0), (0.92, -0.42), (0.55, -0.85), (0.0, -1.0), (-0.55, -0.85), (-0.92, -0.42), (-1.0, 0.0), (0.0, 0.1)]
                yoff = -0.02 * bkd
                dp *= 0.75
                if f > 0.92:
                    f = 0.92
            ring, ruv = [], []
            for k, (ax_, ay_) in enumerate(arc):
                ring.append(cen + X * ax_ * w + Y * (ay_ * dp + yoff))
                ruv.append(A.uv(bill_rect, abs(ax_) * 0.5 + (0.5 if ay_ < 0 else 0) * 0, 1 - f))
            rings_b.append(ring)
            uv_b.append(ruv)
        rings_b = np.array(rings_b)
        # each ring must turn +up -> +left -> -up seen from the front: the arcs above run from -x (right) over the top
        # to +x (left); reverse them to go up -> left -> down -> right
        rings_b = rings_b[:, ::-1]
        uv_b = np.array(uv_b)[:, ::-1]
        bone = headb if part == 'upper' else jaw
        tipp = rings_b[-1].mean(axis=0) + hd * bkl * 0.04
        b.loft(rings_b, uv_b, [bone] * n_st, cap1=(tipp, A.uv(bill_rect, 0.5, 0.0), bone))
        if part == 'upper':
            b.socket('mouth', 'head', tipp)

    # wings -----------------------------------------------------------------------------------------------
    flight = A.alloc(16, 64)
    sec_r = A.alloc(16, 48)
    cov_r = A.alloc(12, 28)
    panel = A.alloc(40, 24)
    alula = A.alloc(8, 16)
    pl = sp['plumage']
    fl_spec = dict(ramp=pl['flight'][0], tone=pl['flight'][1], edge=0.8, emarg=wing.get('shape') == 'slotted',
                   tip=(pl['flighttip'][0], pl['flighttip'][1], 0.72) if pl.get('flighttip') else None,
                   band=pl.get('flightband'), bars=pl.get('flightbars'))
    A.paint(flight, lambda s, t, px, py: P_.feather_sprite('primary', s, t, px, py, 16, 64, fl_spec))
    sec_spec = dict(fl_spec, emarg=False)
    if pl.get('speculum'):
        sec_spec['tip'] = (pl['speculum'][0], pl['speculum'][1], 0.45)
    if pl.get('secondary'):
        sec_spec['ramp'], sec_spec['tone'] = pl['secondary']
    A.paint(sec_r, lambda s, t, px, py: P_.feather_sprite('secondary', s, t, px, py, 16, 48, sec_spec))
    wc = pl.get('wing', pl['back'])
    cv_spec = dict(ramp=wc[0], tone=wc[1], shape='covert', edge=1.0, tip=(pl['wingbar'][0], pl['wingbar'][1], 0.74) if pl.get('wingbar') else None)
    A.paint(cov_r, lambda s, t, px, py: P_.feather_sprite('covert', s, t, px, py, 12, 28, cv_spec))
    A.paint(alula, lambda s, t, px, py: P_.feather_sprite('covert', s, t, px, py, 8, 16, dict(cv_spec, tip=None)))

    def paint_panel(s, t, px, py):
        # covert rows over the arm and hand: lesser coverts at the leading edge (t 0) to median coverts (t 1)
        rows = 4
        t = 1 - t  # the card's root (the leading edge, on the bones) is the rect's bottom
        r = np.minimum((t * rows).astype(np.int64), rows - 1)
        f = t * rows - r
        off = (r % 2) * 3
        cx = (px + off) // 6
        fx = ((px + off) % 6) / 6
        h = hash2(cx, r, 9)
        tipm = (f > 0.68) & (np.abs(fx - 0.5) < 0.45)
        k = wc[1] + (h - 0.5) * 0.5 - (t < 0.12) * 0.5 + np.where(tipm, 0.7 if pl.get('wingbar') is None else 0.0, 0) - np.where(f < 0.15, 0.6, 0)
        rgb = shade(wc[0], k, px, py)
        if pl.get('wingbar'):
            rgb = np.where((tipm & (r == rows - 1))[..., None], shade(pl['wingbar'][0], np.full(s.shape, float(pl['wingbar'][1])), px, py), rgb)
        if pl.get('shoulder'):
            rgb = np.where((t < 0.35)[..., None], shade(pl['shoulder'][0], pl['shoulder'][1] + (h - 0.5) * 0.6 - np.where(f < 0.15, 0.5, 0), px, py), rgb)
        # the trailing edge: scalloped feather tips
        a = np.where((t > 0.9) & (np.abs(fx - 0.5) > 0.42), 0, 255)
        return rgb, a
    A.paint(panel, paint_panel)

    span = wing['span'] * S
    sh = C + d * bl * 0.2 + up * bh * 0.62 + X * bw * 0.62
    shape = wing.get('shape', 'round')
    # bone lengths along the spread wing (the primaries reach the rest of the half-span)
    pl_len = wing['primary'] * S
    sl_len = wing['secondary'] * S
    hum, uln, han = wing.get('arm', (0.3, 0.38, 0.32))
    reach = span / 2 - sh[0] - pl_len * 0.75
    hum, uln, han = hum * reach, uln * reach, han * reach
    el = sh + X * hum - Z * hum * 0.18
    wr = el + X * uln + Z * uln * 0.12
    ht = wr + X * han - Z * han * 0.12
    out_l = {}
    for sgn in (1, -1):
        mv = V(sgn, 1, 1)
        wb_ = b.bone('wing%d' % sgn, chest, sh * mv)
        wbb = b.bone('wingb%d' % sgn, wb_, el * mv)
        wbc = b.bone('wingc%d' % sgn, wbb, wr * mv)
        out_l[sgn] = (wb_, wbb, wbc)
    # the folded wing's frame: the bend of the wing at the breast's side, feathers back along the upper flank
    wf = C + d * bl * 0.26 + up * bh * 0.2 + X * bw * 0.86
    back_dir = nrm(-d * 1.0 - up * 0.08)
    wplane_n = nrm(X * math.cos(math.radians(35)) + up * math.sin(math.radians(35)))
    wplane_s = nrm(np.cross(wplane_n, back_dir))  # in the wing plane, perpendicular to the feathers (points up-ish)
    if wplane_s[1] < 0:
        wplane_s = -wplane_s
    layer = bl * 0.005

    # the folded wing lies on the body: each folded vertex is wrapped onto the body's surface at its own angle round
    # the spine, a little out by its layer (primaries innermost, coverts outermost), the tips over the tail
    frames = []
    for i in range(R):
        t_ = T[i]
        uv_ = UPS[i]
        frames.append((t_, uv_, nrm(np.cross(uv_, t_))))
    body_end = int(np.searchsorted(par, 4.4))
    axial = (pts[:body_end] - C) @ d

    def wrap(q, m):
        q = np.asarray(q, dtype=np.float64)
        sq = float((q - C) @ d)
        i = int(np.clip(np.searchsorted(axial, sq), 0, body_end - 1))
        t_, uv_, sd_ = frames[i]
        rel = q - pts[i]
        ax_ = float(rel @ t_)
        lx, ly = float(rel @ sd_), float(rel @ uv_)
        th_ = math.atan2(lx, ly)
        sa, ca = math.sin(th_), math.cos(th_)
        ry = rr[i, 1] if ca > 0 else rr[i, 2]
        cx = math.copysign(abs(sa) ** 0.85, sa)
        cy = math.copysign(abs(ca) ** 0.85, ca)
        return pts[i] + t_ * ax_ + (sd_ * cx * rr[i, 0] + uv_ * cy * ry) * (1 + m)

    def card2(sgn, root, along, side, length, widths, rect, W, froot, falong, fside, bend=0.0, fbend=0.0, flip=False, lay=0.05, fw=1.0):
        """a card on the left wing, mirrored for the right, with its folded form as the 'fold' morph"""
        mv = V(sgn, 1, 1)
        i0, n = b.card(root * mv, along * mv, side * mv, length, widths, rect, W, bend=bend, flip=flip)
        tmp = Build('tmp')
        tmp.atlas = b.atlas
        j0, _ = tmp.card(froot * mv, falong * mv, fside * mv, length, [w * fw for w in widths], rect, {0: 1}, bend=fbend)
        b.morph('fold', range(i0, i0 + n), [wrap(q, lay) for q in tmp.P[j0:j0 + n]])
        return i0

    npri = wing.get('n', 10)
    nsec = wing.get('nsec', 9)
    for sgn in (1, -1):
        wb_, wbb, wbc = out_l[sgn]
        # primaries: P1 at the wrist .. P10 at the hand's tip, fanning from backward to outward
        for i in range(npri):
            f = i / (npri - 1)
            root = wr + (ht - wr) * f + Y * (-layer * (npri - i) * 0.3)
            phi = math.radians(14 + f * (68 if shape != 'long' else 74))
            along = V(math.sin(phi), 0, -math.cos(phi))
            if shape == 'pointed' or shape == 'long':
                lk = 0.62 + 0.38 * min(1, f / 0.85) - 0.12 * max(0, f - 0.9) / 0.1
            elif shape == 'slotted':
                lk = 0.7 + 0.3 * math.sin(min(1, f / 0.8) * math.pi / 2) - 0.08 * max(0, f - 0.85) / 0.15
            else:
                lk = 0.72 + 0.28 * math.sin(min(1, f / 0.7) * math.pi / 2) - 0.25 * max(0, f - 0.7) / 0.3
            L = pl_len * lk
            wdt = L * (0.17 if shape != 'slotted' else 0.2)
            side = np.cross(Y, along)
            fr = wf + back_dir * (sl_len * 0.08 + f * sl_len * 0.04) - wplane_s * (bh * 0.06 + f * bh * 0.04) + wplane_n * layer * (i * 0.25)
            card2(sgn, root, along, side, L, [wdt * 0.6, wdt, wdt * 0.95, wdt * 0.7], flight, {out_l[sgn][2]: 1.0},
                  fr, nrm(back_dir - wplane_s * 0.04), wplane_s, bend=-L * 0.06, lay=0.03 + i * 0.002)
        # secondaries along the forearm, wrist -> elbow
        for i in range(nsec):
            f = i / max(1, nsec - 1)
            root = wr + (el - wr) * f + Y * layer * 0.5
            phi = math.radians(10 - f * 12)
            along = V(math.sin(phi), 0, -math.cos(phi))
            L = sl_len * (1 - 0.08 * f)
            wdt = sl_len * 0.36 * (1 if shape != 'long' else 0.8)
            side = np.cross(Y, along)
            fr = wf + back_dir * (f * bl * 0.22) + wplane_s * (bh * 0.05 - f * bh * 0.02) + wplane_n * layer * (4 + i * 0.25)
            w_ = {wbb: 1.0} if f > 0.12 else {wbb: 0.6, wbc: 0.4}
            card2(sgn, root, along, side, L, [wdt * 0.8, wdt, wdt * 0.9], sec_r, w_, fr, back_dir, wplane_s, bend=-L * 0.03, lay=0.06 + i * 0.002)
        # tertials over the inner secondaries, on the humerus
        for i in range(3):
            f = (i + 1) / 3.5
            root = el + (sh - el) * f * 0.7 + Y * layer * 2
            along = nrm(V(-0.1 * i, 0, -1))
            L = sl_len * (0.95 - 0.1 * i)
            wdt = sl_len * 0.4
            side = np.cross(Y, along)
            fr = wf + back_dir * (bl * 0.26 + i * bl * 0.04) + wplane_s * (bh * 0.1) + wplane_n * layer * (8 + i)
            card2(sgn, root, along, side, L, [wdt * 0.8, wdt, wdt * 0.85], sec_r, {out_l[sgn][0]: 1.0}, fr, back_dir, wplane_s, lay=0.09 + i * 0.004)
        # greater coverts: a row over the flight feathers' bases
        ncv = 9
        for i in range(ncv):
            f = i / (ncv - 1)
            root = (wr + (el - wr) * f) if f <= 1 else el
            root = root + Y * layer * 3 + Z * sl_len * 0.02
            along = V(0.05, 0, -1)
            L = sl_len * 0.42
            wdt = L * 0.42
            side = np.cross(Y, along)
            fr = wf + back_dir * (f * bl * 0.2 + sl_len * 0.02) + wplane_s * (bh * 0.18) + wplane_n * layer * (12 + i * 0.2)
            card2(sgn, root, along, side, L, [wdt * 0.8, wdt, wdt * 0.9], cov_r, {wbb: 1.0}, fr, back_dir, wplane_s, lay=0.11)
        for i in range(4):
            f = i / 3
            root = wr + (ht - wr) * f * 0.9 + Y * layer * 3 + Z * sl_len * 0.02
            along = nrm(V(0.25 + f * 0.4, 0, -1))
            L = pl_len * 0.3
            wdt = L * 0.4
            side = np.cross(Y, along)
            fr = wf + back_dir * (sl_len * 0.04 + f * sl_len * 0.04) + wplane_s * (bh * 0.16) + wplane_n * layer * (11 + i * 0.2)
            card2(sgn, root, along, side, L, [wdt * 0.8, wdt, wdt * 0.9], cov_r, {wbc: 1.0}, fr, back_dir, wplane_s, lay=0.1)
        # covert panels: the arm's and the hand's upper surface, leading edge on the bones
        for (a_, b_, bone_a, bone_b, depth) in ((sh, el, 'a', 'b', 0.55), (el, wr, 'b', 'c', 0.55), (wr, ht, 'c', 'c', 0.4)):
            bi = dict(a=out_l[sgn][0], b=out_l[sgn][1], c=out_l[sgn][2])
            L = sl_len * depth
            seglen = np.linalg.norm(b_ - a_)
            along = V(0, -0.05, -1)
            root = (a_ + b_) / 2 + Y * layer * 6 + Z * sl_len * 0.04
            side = nrm(b_ - a_)

            def wfun(t, bi=bi, bone_a=bone_a):
                return {bi[bone_a]: 1.0}
            fr = wf + back_dir * (bl * 0.05 if bone_a != 'c' else sl_len * 0.02) + wplane_s * (bh * 0.22) + wplane_n * layer * 16
            # the panel's leading edge rounds over the bone (a slight down-bend at the front)
            card2(sgn, root, along, side, L, [seglen * 1.04, seglen * 1.0, seglen * 0.9], panel, wfun, fr, back_dir, wplane_s, bend=-L * 0.05, lay=0.13, fw=0.45)
        # alula on the thumb
        card2(sgn, wr + Y * layer * 7, nrm(V(0.6, 0.05, 0.6)), V(0, 0, 1), pl_len * 0.22, [pl_len * 0.05, pl_len * 0.07, pl_len * 0.03], alula,
              {out_l[sgn][2]: 1.0}, wf + wplane_n * layer * 17, back_dir, wplane_s, lay=0.14)
    # the shoulder sockets of the wings: the leading edge (patagium) as a thin loft
    pat_r = A.alloc(8, 24)
    A.paint(pat_r, lambda s, t, px, py: (shade(wc[0], wc[1] - 0.3 + (s - 0.5) * 0.6, px, py), np.full(s.shape, 255)))
    for sgn in (1, -1):
        mv = V(sgn, 1, 1)
        wb_, wbb, wbc = out_l[sgn]
        chain = [(sh - X * bw * 0.25, {chest: 0.5, wb_: 0.5}), (sh + (el - sh) * 0.5, {wb_: 1.0}), (el, {wb_: 0.5, wbb: 0.5}),
                 (el + (wr - el) * 0.5, {wbb: 1.0}), (wr, {wbb: 0.4, wbc: 0.6}), (wr + (ht - wr) * 0.6, {wbc: 1.0}), (ht, {wbc: 1.0})]
        rings_p, uv_p, Wp = [], [], []
        th6 = [0, 1, 2, 3, 4, 5]
        for j, (c, w) in enumerate(chain):
            f = j / (len(chain) - 1)
            rad = (bh * 0.22 * (1 - f) + bh * 0.06 * f) * wing.get('thick', 1.0)
            ring, ruv = [], []
            for k in th6:
                a = k / 6 * 2 * math.pi
                # x along the wing: the ring lies in the y-z plane, flattened to an airfoil
                ring.append(c + Y * math.cos(a) * rad * 0.55 + Z * (math.sin(a) * rad * 1.1 - rad * 0.4))
                ruv.append(A.uv(pat_r, min(k, 6 - k) / 3, f))
            rings_p.append(ring)
            uv_p.append(ruv)
            Wp.append(w)
        rings_p = np.array(rings_p) * mv
        if sgn > 0:
            rings_p = rings_p[:, ::-1]
            uv_p = np.array(uv_p)[:, ::-1]
        i0 = b.loft(rings_p, uv_p, Wp, cap1=(ht * mv, A.uv(pat_r, 0.5, 1.0), {wbc: 1.0}))
        # folded: the leading edge tucks into the shoulder feathers at the bend of the wing
        n_ = len(b.P) - i0
        fold_to = (wf + back_dir * bl * 0.02 + wplane_n * layer * 2) * mv
        fP = []
        for k in range(n_):
            p = b.P[i0 + k]
            q = fold_to + nrm(p - fold_to) * min(np.linalg.norm(p - fold_to), bh * 0.12)
            fP.append(q)
        b.morph('fold', range(i0, i0 + n_), fP)

    # tail ------------------------------------------------------------------------------------------------
    tl = tail['len'] * S
    tk = tail.get('kind', 'square')
    nt = tail.get('n', 12)
    trect = A.alloc(16, 64)
    tc = pl.get('tail', pl['flight'])
    tspec = dict(ramp=tc[0], tone=tc[1], edge=0.8, shape='flight' if tk not in ('plume',) else 'plume',
                 tip=(pl['tailtip'][0], pl['tailtip'][1], 0.8) if pl.get('tailtip') else None, bars=pl.get('tailbars'), band=pl.get('tailband'))
    A.paint(trect, lambda s, t, px, py: P_.feather_sprite('tail', s, t, px, py, 16, 64, dict(tspec, shape='covert')))
    troot = tailb_p - d * bl * 0.02
    tdir = nrm(-d + up * tail.get('lift', 0.0))
    spread = math.radians(tail.get('spread', 70))
    for i in range(nt):
        f = i / (nt - 1)
        a = (f - 0.5) * spread
        along = nrm(rot_y(tdir, a))
        # length by the tail's shape: outer feathers longer in a fork, shorter in a graduated or wedge tail
        o = abs(f - 0.5) * 2
        lk = {'square': 1.0, 'round': 1 - 0.18 * o * o, 'fork': 0.8 + 0.45 * o ** 2, 'graduated': 1 - 0.45 * o, 'wedge': 1 - 0.35 * o,
              'streamers': 0.85 + 0.25 * o, 'notched': 0.9 + 0.12 * o}.get(tk, 1.0)
        L = tl * lk
        wdt = tl * tail.get('width', 0.22)
        side = nrm(np.cross(up, along))
        root = troot + X * (f - 0.5) * bw * 0.5 + up * layer * (1 - o)
        i0, n_ = b.card(root, along, side, L, [wdt * 0.7, wdt, wdt * 0.95, wdt * 0.75], trect, {tail0: 1.0}, bend=-L * 0.04 * tail.get('droop', 1))
        tmp = Build('tmp')
        tmp.atlas = A
        fa = nrm(rot_y(tdir, a * 0.12) - up * 0.05)
        j0, _ = tmp.card(troot + X * (f - 0.5) * bw * 0.2 - up * o * wdt * 0.25 + up * layer * (1 - o) * 4, fa, nrm(np.cross(up, fa)), L, [wdt * 0.7, wdt, wdt * 0.95, wdt * 0.75], trect, {0: 1})
        b.morph('fold', range(i0, i0 + n_), tmp.P[j0:j0 + n_])
    b.socket('tailTip', 'tail0', troot + tdir * tl)
    # streamers: two long display feathers (central or outer), racket-tipped when the species has them
    if tail.get('streamers'):
        st = tail['streamers']
        srect = A.alloc(8, 96)
        sspec = dict(ramp=st.get('ramp', tc)[0], tone=st.get('ramp', tc)[1], shape='racket' if st.get('racket') else 'plume', edge=0.6,
                     racket=st.get('racket'))
        A.paint(srect, lambda s, t, px, py: P_.feather_sprite('streamer', s, t, px, py, 8, 96, sspec))
        for sgn in (1, -1):
            along = nrm(rot_y(tdir, sgn * math.radians(st.get('splay', 6))) - up * 0.04)
            L = st['len'] * S
            i0, n_ = b.card(troot + X * sgn * bw * 0.06 + up * layer * 2, along, nrm(np.cross(up, along)), L,
                            [L * 0.03, L * 0.03, L * 0.03, L * 0.035, L * 0.08], srect, {tail0: 1.0}, bend=-L * 0.1)
            tmp = Build('tmp')
            tmp.atlas = A
            fa = nrm(rot_y(tdir, sgn * math.radians(2)) - up * 0.12)
            j0, _ = tmp.card(troot + X * sgn * bw * 0.03 + up * layer * 4, fa, nrm(np.cross(up, fa)), L, [L * 0.03, L * 0.03, L * 0.03, L * 0.035, L * 0.08], srect, {0: 1}, bend=-L * 0.08)
            b.morph('fold', range(i0, i0 + n_), tmp.P[j0:j0 + n_])
            # display: the streamers lift and splay
            tmp2 = Build('tmp')
            tmp2.atlas = A
            da = nrm(rot_y(tdir, sgn * math.radians(25)) + up * 0.9)
            j1, _ = tmp2.card(troot + X * sgn * bw * 0.06 + up * layer * 2, da, nrm(np.cross(up, da)), L, [L * 0.03, L * 0.03, L * 0.03, L * 0.035, L * 0.08], srect, {0: 1}, bend=-L * 0.25)
            b.morph('flare', range(i0, i0 + n_), tmp2.P[j1:j1 + n_])
    # the train: long upper-tail coverts, eyespotted, trailing at rest; raised into a fan to display
    if sp.get('train'):
        tr = sp['train']
        rrect = A.alloc(16, 96)
        rspec = dict(ramp=tr['ramp'][0], tone=tr['ramp'][1], shape='train', edge=0.5, eyespot=tr.get('eyespot'), rachis=tr.get('rachis'))
        A.paint(rrect, lambda s, t, px, py: P_.feather_sprite('train', s, t, px, py, 16, 96, rspec))
        ntr = tr.get('n', 24)
        L0 = tr['len'] * S
        for i in range(ntr):
            f = i / (ntr - 1)
            row = i % 3
            a = (f - 0.5) * math.radians(36)
            along = nrm(rot_y(-Z, a) * 1.0 + Y * (0.02 - 0.12 * (1 - abs(f - 0.5))))
            L = L0 * (0.62 + 0.38 * (1 - abs(f - 0.5) * 2) ** 0.5) * (1 - 0.12 * row)
            wdt = L * 0.16
            root = train_p + X * (f - 0.5) * bw * 0.4 + Y * layer * (row + 1)
            i0, n_ = b.card(root, along, nrm(np.cross(Y, along)), L, [wdt * 0.5, wdt * 0.6, wdt * 0.7, wdt], rrect, {train: 1.0}, bend=-L * 0.06)
            # display: the fan raised behind the bird, a half-disc of eyes
            tmp = Build('tmp')
            tmp.atlas = A
            ang = (f - 0.5) * math.radians(170)
            da = nrm(V(math.sin(ang), math.cos(ang) * 0.95, -0.25))
            j0, _ = tmp.card(root + Z * 0.02 * S, da, nrm(np.cross(V(0, 0, 1), da)), L, [wdt * 0.5, wdt * 0.6, wdt * 0.7, wdt], rrect, {0: 1}, bend=L * 0.05)
            b.morph('flare', range(i0, i0 + n_), tmp.P[j0:j0 + n_])

    # crest -----------------------------------------------------------------------------------------------
    if sp.get('crest'):
        cr = sp['crest']
        crect = A.alloc(8, 40)
        cspec = dict(ramp=cr['ramp'][0], tone=cr['ramp'][1], shape=cr.get('shape', 'plume'), edge=0.8,
                     tip=(cr['tip'][0], cr['tip'][1], 0.75) if cr.get('tip') else None)
        A.paint(crect, lambda s, t, px, py: P_.feather_sprite('crest', s, t, px, py, 8, 40, cspec))
        n = cr.get('n', 7)
        L0 = cr['len'] * S
        base = occ + Y * hr * 0.78 + hd * hl * cr.get('at', 0.35)
        for i in range(n):
            f = i / max(1, n - 1)
            kind_ = cr.get('kind', 'tuft')
            if kind_ == 'ears':
                sg = 1 if i % 2 == 0 else -1
                root = base + X * sg * hr * 0.55 + hd * hl * 0.1
                along = nrm(V(sg * 0.35, 1, -0.25))
                fa = nrm(V(sg * 0.25, 0.35, -1))
            elif kind_ == 'fan':
                a = (f - 0.5) * math.radians(120)
                root = base
                along = nrm(V(math.sin(a) * 0.9, math.cos(a) * 0.4 + 0.2, -0.85))
                fa = nrm(V(math.sin(a) * 0.9, math.cos(a), 0.1))
            elif kind_ == 'nape':
                root = base - hd * hl * 0.4 + X * (f - 0.5) * hr * 0.3
                along = nrm(-hd - Y * 0.15 + X * (f - 0.5) * 0.3)
                fa = nrm(-hd + Y * 0.7 + X * (f - 0.5) * 0.4)
            else:
                root = base + X * (f - 0.5) * hr * 0.35 - hd * hl * f * 0.25
                along = nrm(-hd + Y * 0.35 + X * (f - 0.5) * 0.2)
                fa = nrm(-hd * 0.3 + Y * 1.0 + X * (f - 0.5) * 0.5)
            L = L0 * (0.75 + 0.25 * math.sin(f * math.pi))
            w = L * cr.get('w', 0.3)
            i0, n_ = b.card(root, along, nrm(np.cross(Y if abs(along[1]) < 0.9 else Z, along)), L, [w * 0.5, w, w * 0.8], crect, {crest: 1.0}, bend=-L * 0.1)
            tmp = Build('tmp')
            tmp.atlas = A
            j0, _ = tmp.card(root, fa, nrm(np.cross(Y if abs(fa[1]) < 0.9 else Z, fa)), L, [w * 0.5, w, w * 0.8], crect, {0: 1}, bend=-L * 0.05)
            b.morph('flare', range(i0, i0 + n_), tmp.P[j0:j0 + n_])

    # legs ------------------------------------------------------------------------------------------------
    lc = pl.get('legs', ('ochre', 3))
    leg_r = A.alloc(16, 32)
    claw_c = pl.get('claw', ('basalt', 1))

    def paint_leg(s, t, px, py):
        # scutes: overlapping transverse scales down the front of the tarsus, small reticulate scales behind
        k = lc[1] + (s - 0.5) * 0.6 + np.where(py % 3 == 0, -0.9, 0) + (hash2(px // 2, py // 3, 4) - 0.5) * 0.4
        rgb = shade(lc[0], k, px, py)
        return rgb, np.full(s.shape, 255)
    A.paint(leg_r, paint_leg)
    claw_r = A.alloc(8, 8)
    A.paint(claw_r, lambda s, t, px, py: (shade(claw_c[0], claw_c[1] + (1 - t) * 1.2, px, py), np.full(s.shape, 255)))
    web_r = None
    if legs.get('kind') == 'web':
        web_r = A.alloc(8, 8)
        A.paint(web_r, lambda s, t, px, py: (shade(lc[0], lc[1] - 0.6 + (hash2(px, py, 2) - 0.5) * 0.6, px, py), np.full(s.shape, 255)))
    feath = legs.get('kind') == 'feathered' or legs.get('trousers')
    tib = legs['tibia'] * S
    tar = legs['tarsus'] * S
    toe = legs['toe'] * S
    lr = legs.get('r', 0.07) * tar + 0.0006 * S
    for sgn in (1, -1):
        mv = V(sgn, 1, 1)
        # the knee sits inside the belly feathers; the tibia and tarsus reach the ground (two-bone, the ankle
        # bending back), the foot under the body's centre of mass
        knee = V(bw * 0.42, C[1] - bd * 0.55, C[2] - bl * 0.05)
        foot = V(bw * 0.4, toe * 0.12, C[2] + bl * 0.02)
        Dv = foot - knee
        D = float(np.linalg.norm(Dv))
        dv = Dv / D
        if D >= tib + tar - 1e-6:
            ank = knee + dv * tib * D / (tib + tar)
        else:
            a_ = (tib * tib - tar * tar + D * D) / (2 * D)
            h_ = math.sqrt(max(0.0, tib * tib - a_ * a_))
            pp = nrm(np.cross(dv, X))
            if pp[2] > 0:
                pp = -pp
            ank = knee + dv * a_ + pp * h_
        hip = knee + Y * bd * 0.3
        lb = b.bone('leg%d' % sgn, hips, hip * mv)
        lbb = b.bone('legb%d' % sgn, lb, knee * mv)
        lbc = b.bone('legc%d' % sgn, lbb, ank * mv)
        fb = b.bone('foot%d' % sgn, lbc, foot * mv)

        def tube(pts_, rads, ws, rect, n=6, cap=True, s0=0.0, s1=1.0):
            rings_t, uv_t = [], []
            pts_ = [np.asarray(p) for p in pts_]
            for j, p in enumerate(pts_):
                tg = nrm((pts_[min(j + 1, len(pts_) - 1)] - pts_[max(j - 1, 0)]))
                a_ = nrm(np.cross(tg, X if abs(tg[0]) < 0.9 else Z))
                b_ = nrm(np.cross(tg, a_))
                ring, ruv = [], []
                for k in range(n):
                    a = k / n * 2 * math.pi
                    ring.append(p + (a_ * math.cos(a) + b_ * math.sin(a)) * rads[j])
                    ruv.append(A.uv(rect, min(k, n - k) / (n / 2), s0 + (s1 - s0) * j / (len(pts_) - 1)))
                rings_t.append(ring)
                uv_t.append(ruv)
            return b.loft(np.array(rings_t), np.array(uv_t), ws, cap1=(pts_[-1] + nrm(pts_[-1] - pts_[-2]) * rads[-1], A.uv(rect, 0.5, s1), ws[-1]) if cap else None)
        # the lower tibia (bare in waders, feathered trousers in raptors and grouse), the tarsus, the toes
        if feath:
            tube([knee * mv, ((knee + ank) / 2) * mv, ank * mv], [lr * 2.6, lr * 2.2, lr * 1.5], [{lbb: 1.0}, {lbb: 1.0}, {lbb: 0.5, lbc: 0.5}], body_rect, s0=0.55, s1=0.6)
        else:
            tube([knee * mv, (knee + (ank - knee) * 0.35) * mv, ank * mv], [lr * 2.2, lr * 1.4, lr * 1.1], [{lbb: 1.0}, {lbb: 1.0}, {lbb: 0.5, lbc: 0.5}], leg_r, s0=0, s1=0.3)
        tube([ank * mv, ((ank + foot) / 2) * mv, foot * mv], [lr * 1.05, lr * 0.95, lr * 0.9], [{lbc: 1.0}, {lbc: 1.0}, {fb: 1.0}],
             body_rect if legs.get('kind') == 'feathered' else leg_r, s0=0.3, s1=0.85)
        toes = [(-28, 1.0), (0, 1.15), (28, 0.95), (180, 0.6)] if legs.get('kind') != 'zygo' else [(-20, 1.0), (15, 1.05), (160, 0.8), (200, 0.75)]
        tips = []
        for a, lk in toes:
            dir_ = nrm(rot_y(Z, math.radians(a * sgn)) - Y * 0.08)
            L = toe * lk
            p0 = foot * mv
            p1 = p0 + dir_ * L * 0.55 - Y * toe * 0.06
            p2 = p0 + dir_ * L - Y * toe * 0.1
            tr_ = lr * (0.55 if legs.get('kind') != 'raptor' else 0.8)
            tube([p0, p1, p2], [tr_, tr_ * 0.85, tr_ * 0.7], [{fb: 1.0}] * 3, leg_r, n=5, cap=False, s0=0.85, s1=1.0)
            tips.append(p2)
            # the claw: a curved keratin hook (talons long in raptors)
            cl = L * (0.35 if legs.get('kind') == 'raptor' else 0.18)
            c0 = p2
            c1 = c0 + dir_ * cl * 0.6 + Y * cl * 0.05
            c2 = c0 + dir_ * cl - Y * cl * 0.45
            tube([c0, c1, c2], [tr_ * 0.75, tr_ * 0.5, tr_ * 0.12], [{fb: 1.0}] * 3, claw_r, n=4, cap=True)
        if web_r is not None:
            # webs between the three front toes
            for k in range(2):
                p0 = foot * mv
                a1, a2 = tips[k], tips[k + 1]
                i0 = b.verts([p0, a1, a2], [A.uv(web_r, 0.5, 0), A.uv(web_r, 0, 1), A.uv(web_r, 1, 1)], [{fb: 1.0}] * 3)
                b.tri(i0, i0 + 1, i0 + 2)

    # sockets ---------------------------------------------------------------------------------------------
    b.socket('head', 'head', occ + Y * hr * 0.8)
    b.socket('back', 'chest', C + up * bh * 1.0)
    b.socket('chest', 'chest', C + d * bl * 0.3 - up * bd * 0.6)
    lo = np.min(np.array(b.P), axis=0)
    hi = np.max(np.array(b.P), axis=0)
    rec = dict(file='models/v9/creatures/bird_%s.glb' % bid, tris=len(b.F), length=round(float(hi[2] - lo[2]), 3),
               height=round(float(hi[1]), 3), span=round(float(span), 3), stand=round(float(stand), 3), bones=b.names,
               sockets=b.sockets, morphs=list(b.morphs.keys()))
    path, nbytes, ntri = b.export(dict(bird=bid))
    rec['bytes'] = nbytes
    return rec, path, occ


def write_gen(recs):
    old = {}
    if os.path.exists(GEN):
        src = open(GEN, encoding='utf8').read()
        i = src.find('= {')
        if i >= 0:
            try:
                old = json.loads(src[i + 2:src.rindex('};') + 1])
            except Exception:
                old = {}
    old.update(recs)
    os.makedirs(os.path.dirname(GEN), exist_ok=True)
    body = json.dumps(old, separators=(',', ':'))
    with open(GEN, 'w', encoding='utf8') as f:
        f.write('// GENERATED by tools/blender/creatures/bird_make.py: do not edit. The birds\' models (one .glb per species in\n'
                '// public/models/v9/creatures/bird_<id>.glb): bones, sizes, sockets and morph targets.\n'
                'export interface BirdRec { file: string; bytes: number; tris: number; length: number; height: number; span: number; stand: number;\n'
                '  bones: string[]; sockets: Record<string, { bone: string; pos: [number, number, number] }>; morphs: string[] }\n'
                'export const BIRD_MODELS: Record<string, BirdRec> = ' + body + ';\n')


if __name__ == '__main__':
    args = sys.argv[1:]
    ids = [a for a in args if not a.startswith('--') and a in SPECIES] or list(SPECIES)
    views = args[args.index('--views') + 1].split(',') if '--views' in args else ['3q', 'side', 'top', 'close']
    recs = {}
    for bid in ids:
        t0 = time.time()
        rec, path, occ = build(bid)
        recs[bid] = rec
        print('%s: %d tris, %d KB, %.1fs' % (bid, rec['tris'], rec['bytes'] // 1024, time.time() - t0))
        if '--proof' in args:
            out = os.path.join(HERE, '..', 'out', 'bird_%s_proof.png' % bid)
            if '--out' in args:
                out = os.path.join(args[args.index('--out') + 1], 'bird_%s.png' % bid)
            m = {}
            if '--fold' in args:
                m['fold'] = 1.0
            if '--flare' in args:
                m['flare'] = 1.0
            proof(path, out, views=views, morphs=m, focus=occ, size=int(args[args.index('--size') + 1]) if '--size' in args else 360)
            print('proof', out)
    write_gen(recs)
