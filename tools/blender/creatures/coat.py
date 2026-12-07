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
    zp = tag == C['TAGS'].index('pupil')
    zone[zp] = Z['pupil']
    tone[zp] = 0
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
