"""Coat painters shared by the species: each works on paint.Texels arrays and writes zone/tone in place.

Tone is in palette steps (+ lighter, - darker). The game lights the model in real time, so tone carries what pigment
and hair do (strokes, locks, countershading, the dark of a crease or cavity), not the sun.
"""
from __future__ import annotations

import math

import numpy as np

from paint import ZONES as Z, vnoise, fbm, worley
from topo import REGION_IDS as RID


def head_frame(T, B):
    """head coordinates per texel: t (0 poll .. 1 nose along the head), u (up, metres), x (side, metres, |x|)"""
    hd = B.marks['head']
    q = T.R - hd['poll']
    t = (q @ hd['f']) / hd['HL']
    u = q @ hd['up']
    return t, u, np.abs(T.R[:, 0])


def flow_dirs(T, B):
    """the direction hair lies at each texel: tail-ward along the body, downward on the flanks and legs, toward the
    poll on the face (unit vectors in the surface)"""
    N = T.N
    d = np.zeros_like(N)
    d[:, 2] = -1.0                      # body: toward the tail
    d[:, 1] = -0.35 - 0.6 * T.th        # and down the flanks
    limb = T.lf >= 0
    d[limb] = np.array([0, -1.0, 0.05])
    head = (T.reg == RID['head']) | (T.reg == RID['jaw'])
    d[head] = -B.marks['head']['f']
    d -= N * (d * N).sum(1, keepdims=True)
    return d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)


def strokes(T, B, scale, length=6.0, seed=0):
    """hair strokes: anisotropic noise stretched along the flow (0..1); `scale` the strand spacing in metres"""
    D = flow_dirs(T, B)
    S = np.cross(T.N, D)
    a = (T.R * D).sum(1) / scale
    c = (T.R * S).sum(1) / scale
    q = np.stack([c, a / length, (T.R * T.N).sum(1) / scale * 0.3], 1)
    n1 = vnoise(q, seed)
    n2 = vnoise(q * np.array([2.1, 2.0, 1.0]) + 7.3, seed + 1)
    return n1 * 0.65 + n2 * 0.35


def wool(T, cell, seed=3):
    """crimped wool locks: (lock height 0..1, crevice 0..1, lock id)"""
    q = T.R / cell
    q = q + (fbm(q * 0.5, 2, seed + 9)[:, None] - 0.5) * 0.8
    F1, F2, cid = worley(q, seed)
    edge = np.clip((F2 - F1) * 3.0, 0, 1)
    height = 1 - np.clip(F1 * 1.25, 0, 1)
    crimp = vnoise(q * np.array([3.0, 9.0, 3.0]) + cid[:, None] * 13.0, seed + 5)
    return height * 0.75 + crimp * 0.25, 1 - edge, cid


def quant(tone, dither, k=1.0):
    """round a continuous tone to whole palette steps with an ordered dither (the pixel-art look)"""
    return np.floor(tone + 0.5 + dither * k)


def eye_block(T, C, iris=0.8, pupil='round', limbus=0.06, ring=0.0, nigra=False, vein=False):
    """the eye texture (zone/tone) over the eye block texels: iris disc with radial fibres and a dark limbus; sclera
    beyond; corpora nigra (camelids, horses) as dark lumps on the pupil's upper rim"""
    x0, y0, x1, y1 = C['eye_block']
    tag = T.tag
    m = (tag == C['TAGS'].index('eye')) | (tag == C['TAGS'].index('pupil'))
    zone = np.zeros(T.n, dtype=np.int64)
    tone = np.zeros(T.n)
    u = ((T.ix + 0.5) / T.size - x0) / (x1 - x0) * 2 - 1
    v = ((1 - (T.iy + 0.5) / T.size) - y0) / (y1 - y0) * 2 - 1
    r = np.hypot(u, v) / 0.98
    a = np.arctan2(v, u)
    fib = vnoise(np.stack([a * 9.0, r * 3.0, np.zeros_like(r)], 1), 41)
    fib2 = vnoise(np.stack([a * 23.0, r * 6.0, np.ones_like(r)], 1), 42)
    z_ir = r < iris
    zone[m] = Z['sclera']
    tone[m] = -1 + (r[m] > 0.95) * -1
    # the block's corners hold the pupil plate's colour
    corner = m & (np.abs(u) > 0.8) & (np.abs(v) > 0.8)
    zi = m & z_ir
    zone[zi] = Z['iris']
    # fibres radiate; darker toward the limbus, a lighter collarette ring round the pupil
    t_ = (fib[zi] - 0.5) * 2.2 + (fib2[zi] - 0.5) * 1.2
    t_ += np.where(r[zi] > iris - limbus, -2.0, 0.0)
    t_ += np.where((r[zi] > 0.3) & (r[zi] < 0.42), 0.8, 0.0) * ring
    t_ += -0.6 * (r[zi] / iris) ** 2
    tone[zi] = t_
    if nigra:
        # corpora nigra: dark granules hanging over the pupil's top edge
        g = vnoise(np.stack([u * 14.0, v * 4.0, np.zeros_like(u)], 1), 7)
        zn = zi & (v > 0.12) & (v < 0.3) & (np.abs(u) < 0.42) & (g > 0.45)
        tone[zn] = -3
    # the pupil plate itself
    zone[corner] = Z['pupil']
    tone[corner] = 0
    return m, zone, tone


def ear_paint(T, C, m, coat_zone=Z['base'], inner_zone=Z['inner'], seed=11):
    """an ear: the back furred like the coat, the hollow paler with long guard hairs and a dark depth at its root"""
    zone = np.full(T.n, coat_zone)
    tone = np.zeros(T.n)
    inner = T.vt > 0.5
    h = vnoise(np.stack([T.R[:, 0] * 300, T.R[:, 1] * 60, T.R[:, 2] * 300], 1), seed)
    zone[m & inner] = inner_zone
    tone[m & inner] = np.where(h[m & inner] > 0.6, 1, 0) - 1
    tone[m & ~inner] = np.where(h[m & ~inner] > 0.55, 0, -1)
    return zone, tone


def base_paint(T, C, fleece_cell=0.016, staple=0.045, hair=0.006, hair_len=5.0, muzzle_at=0.62, muzzle_dark=1.5,
               iris=0.86, pupil='round', nigra=False, iris_lift=1, lash=True, orbit=1, shag=None):
    """what every furred beast shares: fleece or shag locks where the coat displacement is, short directional hair
    elsewhere, a darker muzzle, the mouth, the lid margin, lashes and orbit, the eyes and the ears. Returns zone,
    tone, glow and a dict of masks and head coordinates for the species to paint over."""
    B = C['B']
    n = T.n
    zone = np.full(n, Z['base'])
    tone = np.zeros(n)
    glow = np.zeros(n)
    tg = T.tag
    TAGS = C['TAGS']
    body = tg == TAGS.index('body')
    fleece = body & (T.disp > 0.004)
    if fleece.any():
        h, crev, cid = wool(T, fleece_cell)
        h2, crev2, _ = wool(T, staple, seed=8)
        if shag:
            # shag: long locks hanging down, streaked along their fall
            st = strokes(T, B, shag, length=9.0, seed=12)
            tf = (st - 0.5) * 2.6 + (h2 - 0.5) * 0.7 - np.clip(crev2 - 0.86, 0, 1) * 4.0
        else:
            # soft clumped locks: cloudy lumps with crimped grain, deeper shade only in the odd parting
            q = T.R / fleece_cell
            lumps = fbm(q * 0.45, 3, 31)
            grain = vnoise(q * np.array([2.2, 3.4, 2.2]), 33)
            tf = (lumps - 0.5) * 3.2 + (grain - 0.5) * 1.1 - np.clip(crev2 - 0.75, 0, 1) * 3.0
        tf += (0.45 - T.th) * 1.4
        zone[fleece] = np.where(T.th[fleece] > 0.8, Z['belly'], Z['base'])
        tone[fleece] = quant(tf[fleece], T.dither[fleece], 0.6)
    hairm = body & ~fleece
    st = strokes(T, B, hair, length=hair_len)
    tone[hairm] = quant((st[hairm] - 0.5) * 2.2, T.dither[hairm])
    # countershading on short coats: the belly zone below the flank line
    belly = hairm & (T.th > 0.72 + (fbm(T.R * 18, 2, 4) - 0.5) * 0.12) & (T.lf < 0)
    zone[belly] = Z['belly']
    t, u, x = head_frame(T, B)
    head = body & ((T.reg == RID['head']) | (T.reg == RID['jaw']) | (T.reg == RID['eye']))
    muzzle = head & (t > muzzle_at)
    tone[muzzle] -= np.clip((t[muzzle] - muzzle_at) * 6, 0, muzzle_dark)
    mouth = body & (T.reg == RID['mouth'])
    zone[mouth] = Z['mouth']
    tone[mouth] = quant(-((1 - T.s[mouth]) * 30).clip(0, 2), T.dither[mouth])
    hd = B.marks['head']
    e = B.marks['eye']
    eye_r = body & (T.reg == RID['eye'])
    zone[eye_r] = Z['rim']
    tone[eye_r] = 0
    for s in (1, -1):
        c = e['c'] * np.array([s, 1, 1])
        dv = T.R - c
        dist = np.linalg.norm(dv, axis=1)
        up_ = (dv @ hd['up']) / e['r']
        lashm = body & ~eye_r & (up_ > 0.62) & (dist < e['r'] * 1.12) if lash else np.zeros(n, bool)
        zone[lashm] = Z['rim']
        tone[lashm] = np.where(T.dither[lashm] > 0, 1, 0)
        orb = body & ~eye_r & ~lashm & (dist < e['r'] * 1.9)
        tone[orb] -= orbit
    eye_m, ez, et = eye_block(T, C, iris=iris, pupil=pupil, nigra=nigra)
    et = np.where(ez == Z['iris'], et + iris_lift, et)
    zone[eye_m] = ez[eye_m]
    tone[eye_m] = et[eye_m]
    ear = tg == TAGS.index('ear')
    if ear.any():
        ez2, et2 = ear_paint(T, C, ear, inner_zone=Z['base'])
        et2 = np.where(T.vt > 0.5, et2 - 1, et2)
        zone[ear] = ez2[ear]
        tone[ear] = et2[ear]
    M = dict(body=body, fleece=fleece, hair=hairm, head=head, t=t, u=u, x=x, ear=ear, eye=eye_m, hd=hd, e=e)
    return zone, tone, glow, M


def feet_paint(T, C, zone, tone, skin_zone=Z['skin']):
    """feet parts: vt 0 skin/fur, 0.5 pad, 1 nail or claw"""
    TAGS = C['TAGS']
    foot = T.tag == TAGS.index('foot')
    nail = foot & (T.vt > 0.75)
    pad = foot & (np.abs(T.vt - 0.5) < 0.1)
    skin = foot & (T.vt < 0.25)
    zone[skin] = skin_zone
    tone[skin] = quant((vnoise(T.R * 400, 3)[skin] - 0.5) * 1.5, T.dither[skin])
    zone[nail] = Z['keratin']
    tone[nail] = quant((vnoise(T.R * np.array([900, 120, 900]), 8)[nail] - 0.5) * 2 + 0.5, T.dither[nail])
    zone[pad] = Z['pad']
    tone[pad] = -1
    return foot
