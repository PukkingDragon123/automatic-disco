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


def eye_block(T, C, iris=0.8, pupil='round', limbus=0.06, ring=0.0, nigra=False, vein=False, style='mammal'):
    """the eye texture (zone/tone) over the eye block texels, read off photographs of real eyes:

    mammal     radial stroma fibres, darker crypts between them, a paler zig-zag collarette a third of the way out, a
               dark pupillary ruff hugging the pupil and a dark limbal ring at the edge (horse, goat, deer, cat)
    amphibian  a gold iris laced with a dark network of veins, a dark bar through the pupil's axis (frogs, toads)
    reptile    fine radial veins and flecks on a plain iris, a dark limbus (crocodiles, monitors)
    bird       a smooth iris, a little paler round the pupil, a thin dark limbal ring (owls, raptors)

    The top of the iris lies in the upper lid's shadow. The sclera beyond the iris is barely visible on most animals;
    it is shaded darker toward the corners. No highlights are painted: the wet cornea's material makes them."""
    import parts as PT
    x0, y0, x1, y1 = C['eye_block']
    tag = T.tag
    m = (tag == C['TAGS'].index('eye')) | (tag == C['TAGS'].index('pupil'))
    zone = np.zeros(T.n, dtype=np.int64)
    tone = np.zeros(T.n)
    u = ((T.ix + 0.5) / T.size - x0) / (x1 - x0) * 2 - 1
    v = ((1 - (T.iy + 0.5) / T.size) - y0) / (y1 - y0) * 2 - 1
    u, v = u / 0.98, v / 0.98
    r = np.hypot(u, v)
    a = np.arctan2(v, u)
    zone[m] = Z['sclera']
    tone[m] = np.where(r[m] > 0.97, -2, -1) + np.where(np.abs(u[m]) > np.abs(v[m]) * 1.6, -1, 0) * (r[m] > iris)
    corner = m & (np.abs(u) > 0.82) & (np.abs(v) > 0.82)
    zi = m & (r < iris)
    zone[zi] = Z['iris']
    rn = r / iris                                    # 0 centre .. 1 limbus
    pw, ph = PT.pupil_size(pupil)
    p_ex = 2.0 if pupil not in ('h', 'v') else 3.3
    rho = (np.abs(u / pw) ** p_ex + np.abs(v / ph) ** p_ex) ** (1 / p_ex)   # 1 on the pupil's edge
    edge_d = (rho - 1) * min(pw, ph)                 # ~ distance outside the pupil (eye radii)
    t_ = np.zeros(T.n)
    if style == 'mammal':
        fib = vnoise(np.stack([a * 26.0, rn * 2.2, np.zeros_like(r)], 1), 41)
        fib2 = vnoise(np.stack([a * 61.0, rn * 4.0, np.ones_like(r)], 1), 42)
        t_ += (fib - 0.5) * 2.4 + (fib2 - 0.5) * 1.2
        # crypts: dark lacunae between the collarette and the limbus
        F1, F2, _ = worley(np.stack([a * 7.0, rn * 6.0, np.zeros_like(r)], 1), 43)
        t_ -= ((F1 < 0.28) & (rn > 0.45) & (rn < 0.85)) * 1.2
        # the collarette: a pale ring with a zig-zag edge
        zz = 0.42 + 0.05 * np.sin(a * 14)
        t_ += (np.abs(rn - zz) < 0.06) * (0.9 + ring)
    elif style == 'amphibian':
        F1, F2, _ = worley(np.stack([u * 9.0, v * 9.0, np.zeros_like(r)], 1), 44)
        t_ += 0.4 + (vnoise(np.stack([u * 30.0, v * 30.0, np.zeros_like(r)], 1), 45) - 0.5) * 1.2
        t_ -= ((F2 - F1) < 0.12) * 2.2                # the vein network
        t_ -= (np.abs(v) < 0.1 + 0.03 * np.sin(u * 9)) * (np.abs(u) < iris) * 1.6   # the dark bar along the pupil
    elif style == 'reptile':
        fib = vnoise(np.stack([a * 40.0, rn * 1.5, np.zeros_like(r)], 1), 46)
        t_ += (vnoise(np.stack([u * 24.0, v * 24.0, np.zeros_like(r)], 1), 47) - 0.5) * 1.4
        t_ -= (fib > 0.72) * 1.6                       # radial veins
    else:   # bird
        t_ += (vnoise(np.stack([a * 18.0, rn * 2.0, np.zeros_like(r)], 1), 48) - 0.5) * 0.9 + 0.4 * (1 - rn)
    # the limbal ring: graded dark at the iris' outer edge
    lim = np.clip((rn - (1 - limbus * 2.2)) / (limbus * 2.2), 0, 1)
    t_ -= lim * 2.4
    # the pupillary ruff
    t_ -= ((edge_d > -0.01) & (edge_d < 0.045)) * 1.6
    # the upper lid's shadow over the top of the iris, and the iris a little darker overall toward its rim
    t_ -= np.clip((v - 0.35) / 0.4, 0, 1) * 1.3
    t_ -= 0.4 * rn ** 2
    tone[zi] = quant(t_[zi], T.dither[zi], 0.8)
    if nigra:
        # corpora nigra: dark granules hanging over the pupil's top edge (horses, camelids, goats)
        g = vnoise(np.stack([u * 14.0, v * 4.0, np.zeros_like(u)], 1), 7)
        zn = zi & (v > ph * 0.8) & (v < ph + 0.14) & (np.abs(u) < pw * 0.85) & (g > 0.42)
        tone[zn] = -3
    # the back of the ball (where it shows above a protruding eye's lids, as on a toad's turret) is hide, not sclera
    back = m & (r > 0.955)
    zone[back] = Z['base']
    tone[back] = -1
    # (the block's corners lie on the ball's far side, under the lids: hide like the back, never a black ring)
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
               iris=0.86, pupil='round', nigra=False, iris_lift=1, lash=True, orbit=1, shag=None, lid=None, eye_style=None):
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
            # staples: locks hanging in clumps (cells stretched down the body's fall), each rounded lock lit on its
            # crown and shadowed into the partings between them, with the crimp's fine grain across it; the tips
            # along the back bleached a step paler by the sun
            warp = (np.stack([fbm(T.R / staple * 0.6, 2, 35), fbm(T.R / staple * 0.6 + 9.1, 2, 37), fbm(T.R / staple * 0.6 + 3.7, 2, 38)], 1) - 0.5) * 1.1
            Qs = T.R / np.array([staple * 0.8, staple * 1.6, staple * 0.8]) + warp
            F1s, F2s, cs = worley(Qs, 36)
            crown = 1 - np.clip(F1s * 1.3, 0, 1)
            gap = fbm(T.R / staple * 2.0, 2, 39)
            part = np.clip(1 - (F2s - F1s) / 0.07, 0, 1) * (gap > 0.45)
            lumps = fbm(T.R / fleece_cell * 0.45, 3, 31)
            grain = vnoise(T.R / fleece_cell * np.array([2.2, 3.4, 2.2]), 33)
            tf = crown * 1.2 - 0.4 - part * 1.6 + (lumps - 0.5) * 1.6 + (grain - 0.5) * 0.8
            tf += np.where(T.th < 0.22, 0.8, 0.0)
        tf += (0.45 - T.th) * 1.4
        zone[fleece] = np.where(T.th[fleece] > 0.8, Z['belly'], Z['base'])
        tone[fleece] = quant(tf[fleece], T.dither[fleece], 0.6)
    hairm = body & ~fleece
    # hair strokes never finer than two texels across: a pixel artist's strokes, not per-texel noise
    hs = max(hair, C.get('texel', 0.0) * 2.0)
    st = strokes(T, B, hs, length=max(hair_len, 4.0))
    # coherent strands: a lighter lock or a dark parting where the stroke field is strong, the coat's own step between
    # (a narrow dither only roughens their edges: never a field of checkered texels)
    tone[hairm] = quant((st[hairm] - 0.5) * 3.0, T.dither[hairm], 0.3)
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
    # the lids: hide like the face round them (never an ink outline). Only the margin that touches the eye differs:
    # mammals have a thin dark lid margin (the 'rim' colour: dark skin), with lashes along the upper lid where the
    # species has them; reptiles a paler scaly edge; amphibians none. Round the eye the orbit shades softly into the
    # face (the socket's depth), with the upper lid's fold as a crease above it.
    lid = lid or ('mammal' if lash else 'reptile')
    eye_style = eye_style or {'mammal': 'mammal', 'reptile': 'reptile', 'amphibian': 'amphibian', 'bird': 'bird'}[lid]
    for s in (1, -1):
        c = e['c'] * np.array([s, 1, 1])
        dv = T.R - c
        dist = np.linalg.norm(dv, axis=1) / e['r']
        side = (T.R[:, 0] * s) > 0
        up_ = (dv @ hd['up']) / e['r'] / np.maximum(dist, 1e-6)
        near = body & side & (dist < 2.2)
        lidm = near & ((T.reg == RID['eye']) | (dist < 1.13))
        lid_zone = np.where(zone[lidm] == Z['rim'], Z['base'], zone[lidm])
        zone[lidm] = lid_zone
        tone[lidm] = np.minimum(tone[lidm], 0) - (up_[lidm] < -0.2) * 0
        margin = lidm & (dist < 1.075)
        if lid == 'mammal' or lid == 'bird':
            zone[margin] = Z['rim']
            tone[margin] = 0
        elif lid == 'reptile':
            tone[margin] += 1
        if lash and lid == 'mammal':
            lashm = lidm & ~margin & (up_ > 0.45) & (dist < 1.16) & (T.dither > -0.2)
            zone[lashm] = Z['rim']
            tone[lashm] = -1
        if orbit:
            # the socket: a soft dithered falloff, darkest just outside the lid
            k = np.clip(1 - (dist - 1.12) / 0.85, 0, 1) * orbit
            o = near & ~lidm & (k > 0)
            tone[o] = tone[o] - quant(k[o] * 1.1 - 0.35, T.dither[o])
            if lid == 'mammal':
                fold = near & ~lidm & (np.abs(dist - 1.42) < 0.07) & (up_ > 0.35)
                tone[fold] -= 1
    eye_m, ez, et = eye_block(T, C, iris=iris, pupil=pupil, nigra=nigra, style=eye_style)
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


# ------------------------------------------------------------------------------------------------ anatomy shading
def anat_shade(T, C, zone, tone, counter=1.0, legs=0.8, tail=0.6, ao=1.4, ears=0.6, zones=None):
    """what pigment and the body's own form do to a coat on every real animal, laid over the species' paint
    (palette steps, dithered): countershading (the back darker, the belly paler), darker extremities (the lower legs,
    the tail's end, the ear tips) and the soft dark of folds and creases where the body crowds its own surface (the
    armpit, the groin, under the jaw, behind the shoulder; from the anatomy's distance field). Applied by make.py
    after the species paints (species SHADE = dict(...) tunes or switches it off)."""
    import paint as PAINT
    B = C['B']
    zl = zones or (Z['base'], Z['belly'], Z['pattern'], Z['skin'])
    tg = T.tag
    body = tg == C['TAGS'].index('body')
    m = body & np.isin(zone, zl)
    off = np.zeros(T.n)
    trunk = T.lf < 0
    # countershading: a smooth ramp from the dorsal line to the ventral midline (limbs: the outside darker)
    off += np.where(trunk, (T.th - 0.45) * 1.7, (T.th - 0.5) * 0.8 * np.clip(T.lf / 0.4, 0, 1)) * counter
    # extremities
    off -= np.where(T.lf >= 0, np.clip((T.lf - 0.5) / 0.45, 0, 1), 0) * legs
    tl = T.reg == 1
    if tl.any() and tail:
        smax = max(float(T.s[tl].max()), 1e-6)
        off -= np.where(tl, np.clip(1 - T.s / smax * 2.2, 0, 1), 0) * tail
    # folds: ambient occlusion from the anatomy (scale: a tenth of the body's girth)
    if ao:
        sc = max(0.02, C['L'] * 0.035)
        occ = np.zeros(T.n)
        idx = np.nonzero(m)[0]
        if len(idx):
            occ[idx] = PAINT.ao(B.S, T.R[idx], T.N[idx], sc)
        off -= np.clip(occ - 0.12, 0, 1) * ao * 2.2
    # palette bands, as a pixel artist shades: whole steps with a narrow dithered seam, the seams broken along the
    # hair's lie (or the hide's grain) so they read as form, not as contour lines or a checkered field
    st = strokes(T, B, max(0.004, C.get('texel', 0.004) * 2.5), length=5.0, seed=21)
    tone[m] = tone[m] + quant(off[m] + (st[m] - 0.5) * 0.9, T.dither[m], 0.3)
    ear = tg == C['TAGS'].index('ear')
    if ears and ear.any():
        # ear tips and rims darker (the vt sub-tag runs root .. tip on ears built by parts.ear_leaf)
        tip = ear & (T.vt <= 0.5)
        hd = B.marks['head']
        hgt = (T.R - hd['poll']) @ hd['up']
        if tip.any():
            h0, h1 = np.percentile(hgt[ear], 40), hgt[ear].max()
            k = np.clip((hgt - h0) / max(h1 - h0, 1e-6), 0, 1) * ears
            tone[tip] = tone[tip] - quant(k[tip] * 1.6, T.dither[tip])
    return tone


def despeckle(T, mask, iters=1):
    """clean a binary texel mask the way a pixel artist would: drop isolated texels and fill single holes (a 3x3
    majority on the atlas grid, inside the covered texels)"""
    img = np.zeros((T.size, T.size), dtype=np.int16)
    cov = np.zeros((T.size, T.size), dtype=np.int16)
    cov[T.iy, T.ix] = 1
    out = mask.copy()
    for _ in range(iters):
        img[:] = 0
        img[T.iy[out], T.ix[out]] = 1
        nb = np.zeros_like(img)
        nc = np.zeros_like(img)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy == 0 and dx == 0:
                    continue
                nb += np.roll(np.roll(img, dy, 0), dx, 1)
                nc += np.roll(np.roll(cov, dy, 0), dx, 1)
        k = nb[T.iy, T.ix]
        c = nc[T.iy, T.ix]
        out = np.where(out, k >= 2, (k >= 6) & (c >= 7))
    return out


# ------------------------------------------------------------------------------------------------ glow designs
# Bioluminescent markings are designed, as on the deep-sea fishes and squids they borrow from: photophores in clean
# rows, a lateral line, rings, a rim along a crest or fin. Each mark is a bright core (glow level 5-6) with a one-texel
# soft halo (level 2), in the species' own glow colour (ZONE_COLORS['glow']); the runtime makes the level the
# emission's strength and marks bright texels as emitters (bloom).
def _abs_x(P):
    Q = np.array(P, dtype=np.float64)
    Q[..., 0] = np.abs(Q[..., 0])
    return Q


def body_point(T, mask, s, th, lf=None):
    """the rest-pose point on the +X side nearest the body coordinates (s along the tube, th round it, lf down a
    limb), among the mask's texels"""
    w = (T.s - s) ** 2 * 9 + (T.th - th) ** 2 + (0 if lf is None else (T.lf - lf) ** 2 * 4)
    w = np.where(mask, w, np.inf)
    i = int(np.argmin(w))
    return _abs_x(T.R[i])


def snap(T, mask, pts):
    """each point moved onto the nearest texel of the mask (+X side): marks placed by eye land on the hide"""
    R = _abs_x(T.R)
    idx = np.nonzero(mask)[0]
    if not len(idx):
        return np.zeros((0, 3))
    out = []
    for p in np.atleast_2d(np.asarray(pts, dtype=np.float64)):
        p = _abs_x(p)
        out.append(R[idx[int(np.argmin(np.linalg.norm(R[idx] - p, axis=1)))]])
    return np.array(out)


def texel_size(T, C):
    return C.get('texel', 0.01)


def mark_r(C, k=1.0):
    """the smallest mark that still reads at the strategy camera at night: about 0.65% of the body's length in
    radius (a 3 m beast's photophores 4 cm across, a lateral line 2.7 cm wide), never under 1.3 texels"""
    return max(C.get('texel', 0.01) * 1.3, C['L'] * 0.0065 * k)


def glow_marks(T, C, zone, tone, glow, mask, pts, radius=None, halo=True, core=7, zone_id=None):
    """photophores: a soft-edged dot of `radius` metres (at least mark_r) round each point (+X side points; both
    sides get them), clipped to `mask`"""
    tx = texel_size(T, C)
    rad = max(radius or 0.0, mark_r(C))
    R = _abs_x(T.R)
    d = np.full(T.n, np.inf)
    for p in snap(T, mask, pts):
        d = np.minimum(d, np.linalg.norm(R - p, axis=1))
    c = mask & (d < rad)
    h = mask & ~c & (d < rad + tx * 1.15) if halo else np.zeros(T.n, bool)
    zid = Z['accent'] if zone_id is None else zone_id
    zone[c] = zid
    tone[c] = 2
    glow[c] = np.maximum(glow[c], core)
    glow[h] = np.maximum(glow[h], 2)
    return c | h


def glow_line(T, C, zone, tone, glow, mask, dist, width=None, core=6, halo=True, zone_id=None):
    """a continuous line where the per-texel distance field `dist` (metres from the line) is under half `width` (at
    least 0.7 mark_r: a lateral line reads as one stroke of light down the flank)"""
    tx = texel_size(T, C)
    w = max((width or 0.0) / 2, mark_r(C, 0.7))
    c = mask & (np.abs(dist) < w)
    h = mask & ~c & (np.abs(dist) < w + tx * 1.1) if halo else np.zeros(T.n, bool)
    zid = Z['accent'] if zone_id is None else zone_id
    zone[c] = zid
    tone[c] = 2
    glow[c] = np.maximum(glow[c], core)
    glow[h] = np.maximum(glow[h], 2)
    return c | h


def row_points(T, mask, s0, s1, th, n, th1=None, lf=None):
    """n photophore centres evenly spaced along the body from station s0 to s1 at angle th (to th1)"""
    th1 = th if th1 is None else th1
    return np.array([body_point(T, mask, s0 + (s1 - s0) * i / max(n - 1, 1), th + (th1 - th) * i / max(n - 1, 1), lf) for i in range(n)])


def line_dist(T, mask, s0, s1, th, th1=None, n=40):
    """distance (metres) from each texel to a polyline drawn on the body (s0..s1 at angle th .. th1)"""
    P = row_points(T, mask, s0, s1, th, n, th1)
    R = _abs_x(T.R)
    d = np.full(T.n, np.inf)
    for a, b in zip(P[:-1], P[1:]):
        ab = b - a
        q = np.clip(((R - a) @ ab) / max(ab @ ab, 1e-12), 0, 1)
        d = np.minimum(d, np.linalg.norm(R - (a + np.outer(q, ab)), axis=1))
    return d


# ------------------------------------------------------------------------------------------------ finishing passes
def _img(T, a, fill=0):
    out = np.full((T.size, T.size) + a.shape[1:], fill, dtype=a.dtype)
    out[T.iy, T.ix] = a
    return out


_N8 = ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1))


def glow_finish(T, C, zone, tone, glow):
    """every species' bioluminescence made to read at the strategy camera at night: marks are grown to at least the
    mark radius (mark_r: cores dilated over the hide in atlas space, never across a seam), cores burn at full level
    (7), and a soft two-step halo rings each mark. Faint washes (levels 1-3 on their own) are left as they are."""
    G = _img(T, glow.astype(np.int64))
    Rm = _img(T, T.R.astype(np.float64))
    cov = _img(T, np.ones(T.n, dtype=bool), False)
    tx = C.get('texel', 0.01)
    core = (G >= 4) & cov
    # how far to grow: the mark radius over the texel, less the texel the core already covers
    n = int(np.clip(round(mark_r(C) / tx - 1.0), 0, 4))
    near = tx * 2.2
    for _ in range(n):
        add = np.zeros_like(core)
        for dy, dx in _N8[:4]:
            nb = np.roll(np.roll(core, dy, 0), dx, 1)
            nr = np.roll(np.roll(Rm, dy, 0), dx, 1)
            ok = nb & cov & ~core & (np.linalg.norm(Rm - nr, axis=-1) < near)
            add |= ok
        core |= add
    G = np.where(core, np.maximum(G, 7), G)
    # halos: the first ring 3, the second 2 (only over texels not already brighter)
    ring = core.copy()
    for lvl in (3, 2):
        add = np.zeros_like(core)
        for dy, dx in _N8:
            nb = np.roll(np.roll(ring, dy, 0), dx, 1)
            nr = np.roll(np.roll(Rm, dy, 0), dx, 1)
            add |= nb & cov & ~ring & (np.linalg.norm(Rm - nr, axis=-1) < near * 1.2)
        G = np.where(add, np.maximum(G, lvl), G)
        ring |= add
    out = G[T.iy, T.ix]
    grown = (out >= 7) & (glow < 4)
    zone[grown] = Z['accent']
    tone[grown] = 2
    return out


def organise(T, C, zone, tone, zones=None, passes=2):
    """the coat's tones as a pixel artist clusters them: a texel standing alone against its neighbours (no edge
    neighbour of its own tone, in the same zone and on the same patch of hide) takes the tone most of them share, so
    hair, scales and countershading read as strokes, rows and bands instead of per-texel noise. Lines two texels wide
    and every stroke along the hair's lie survive."""
    zl = zones or (Z['base'], Z['belly'], Z['pattern'], Z['skin'], Z['accent'], Z['horn'])
    body = T.tag == C['TAGS'].index('body')
    sh = np.isin(T.tag, [C['TAGS'].index(k) for k in ('shell', 'plate', 'misc', 'hair')])
    m = (body | sh) & np.isin(zone, zl)
    Zi = _img(T, np.where(m, zone, -1).astype(np.int64), -1)
    Rm = _img(T, T.R.astype(np.float64))
    near = C.get('texel', 0.01) * 2.2
    Tn = _img(T, np.round(tone).astype(np.int64), 0)
    for _ in range(passes):
        same4 = np.zeros(Zi.shape, dtype=bool)
        votes = {}
        valid = np.zeros(Zi.shape, dtype=np.int64)
        for i, (dy, dx) in enumerate(_N8):
            nz = np.roll(np.roll(Zi, dy, 0), dx, 1)
            nt = np.roll(np.roll(Tn, dy, 0), dx, 1)
            nr = np.roll(np.roll(Rm, dy, 0), dx, 1)
            ok = (Zi >= 0) & (nz == Zi) & (np.linalg.norm(Rm - nr, axis=-1) < near)
            valid += ok
            if i < 4:
                same4 |= ok & (nt == Tn)
            for v in range(-6, 7):
                c = ok & (nt == v)
                if c.any():
                    votes[v] = votes.get(v, 0) + c.astype(np.int64)
        lone = (Zi >= 0) & ~same4 & (valid >= 5)
        if not lone.any():
            break
        best = np.full(Zi.shape, -99, dtype=np.int64)
        bc = np.zeros(Zi.shape, dtype=np.int64)
        for v, c in votes.items():
            better = c > bc
            best = np.where(better, v, best)
            bc = np.where(better, c, bc)
        Tn = np.where(lone & (best > -99), best, Tn)
    out = tone.copy()
    out[m] = Tn[T.iy, T.ix][m]
    return out
