"""CERVID (wild base): the realistic body the procedural grazers, elk and rams are drawn on (src/life/anatomy/real/wild.ts):
a red deer's frame, 1.1 m at the withers, on long cloven-hoofed legs: a deep chest and a level back, a long neck
carried high, a long narrow head with large lateral eyes (horizontal pupils), a dark preorbital gland before each, a
bare wet rhinarium, big mobile ears, a short tail over a pale rump patch.

Its gene-driven crowns are optional parts (wildlib): branching antlers in two growth stages, palmate antlers, lyre or
scimitar horns, a ram's spiral horns, a bristle mane down the neck (crest), a throat bell (wattle) and a tail brush;
the design's genes pick them, its seed picks the variant and its size. The coat is the design's: countershaded short
hair laid along the body's lie, the design's pattern over it, a dark eel stripe and pale rump, throat and eye rings.
At night its lights trace the deer's own signals: the rump flag's rim (the alarm), a row along each flank, the
preorbital glands, and the antler tines' tips.
"""
import math
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
import wildlib as WL
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS
from topo import REGION_IDS as RID
from sdf import nrm

ZONE_COLORS = dict(skin=('basalt', 1), keratin=('basalt', 1), nose=('basalt', 0), mouth=('flesh', 1), inner=('hide', 3),
                   pad=('basalt', 1), rim=('basalt', 0), sclera=('fur', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('soil', 3), scar=('hide', 3))
PROOF = dict(base=('fur', 3), belly=('fur', 5), pattern=('fur', 1), accent=('teal', 4), eye=('fur', 1))
SIX = False


def build(six=None, name='cervid'):
    six = SIX if six is None else six
    B = Beast(name)
    S = B.S
    dz = 0.22 if six else 0.0                 # a six-limbed body is longer behind the shoulders
    tailtip, tailroot = V(0, 0.86, -0.98 - dz), V(0, 1.06, -0.8 - dz)
    rump, loin, chest = V(0, 1.1, -0.66 - dz), V(0, 1.12, -0.2 - dz * 0.5), V(0, 1.1, 0.28)
    nb, poll, nose = V(0, 1.22, 0.48), V(0, 1.66, 0.84), V(0, 1.44, 1.22)
    neck = [V(0, 1.16, 0.42), V(0, 1.36, 0.6), V(0, 1.54, 0.74), V(0, 1.65, 0.83)]
    B.axis = [tailtip, V(0, 0.95, -0.9 - dz), tailroot, rump, loin, chest, nb, neck[1], neck[2], poll, lerp(poll, nose, 0.5), nose]
    # the back: level, rising a little to the withers over the long spines of the thoracic vertebrae
    S.chain([V(0, 1.16, -0.7 - dz), V(0, 1.19, -0.24 - dz * 0.5), V(0, 1.24, 0.12), V(0, 1.27, 0.32)], [0.085, 0.09, 0.09, 0.085], k=0.07)
    S.ell(V(0, 1.03, 0.22), (0.17, 0.25, 0.24), k=0.08)                              # ribcage: deep, narrow
    S.ell(V(0, 0.86, 0.3), (0.08, 0.07, 0.13), k=0.06)                               # brisket
    S.ell(V(0, 1.0, -0.2 - dz * 0.5), (0.195, 0.22, 0.36 + dz * 0.5), k=0.1)          # belly
    S.ell(V(0, 1.07, -0.66 - dz), (0.15, 0.16, 0.16), k=0.07)                         # pelvis and croup
    B.mass(V(0.12, 1.08, -0.68 - dz), V(0.15, 0.74, -0.54 - dz), 0.075, 0.105, up=(0, 0, 1), k=0.06, both=True)   # thigh
    B.mass(V(0.1, 1.22, 0.26), V(0.145, 0.9, 0.33), 0.055, 0.085, up=(0, 0, 1), k=0.06, both=True)               # scapula, shoulder
    B.mass(V(0.09, 0.86, 0.22), V(0.12, 0.8, 0.12), 0.04, 0.04, k=0.05, both=True)                                # triceps
    # the neck: deep at the base, fine at the throat; the throat (trachea) along its underside
    S.chain(neck, [0.16, 0.118, 0.092, 0.078], k=0.06)
    S.chain([V(0, 1.04, 0.48), V(0, 1.28, 0.67), V(0, 1.49, 0.81)], [0.09, 0.068, 0.056], k=0.05)
    B.mass(V(0.05, 1.2, 0.4), V(0.04, 1.55, 0.74), 0.06, 0.075, up=(0, 0.5, -1), k=0.05, both=True)              # neck muscles
    S.chain([tailroot, V(0, 0.95, -0.9 - dz), tailtip], [0.045, 0.035, 0.018], k=0.03)
    skull(B, poll, nose,
          cranium=dict(w=0.064, h=0.066, l=0.085, at=0.2, u=0.012),
          muzzle=dict(w0=0.05, h0=0.058, w1=0.032, h1=0.04, at0=0.44, u0=0.0, u1=-0.006),
          jaw=dict(drop=0.06, w=0.045, r0=0.018, r1=0.013, angle_at=0.24, chin_at=0.93, chin_drop=0.6),
          eye=dict(at=0.34, up=0.03, out=0.055, r=0.0165, fwd=0.12, pupil='h', canthus=45, upper=34, lower=26, open=0.96),
          ear=dict(at=0.1, up=0.06, out=0.045),
          nose_pad=dict(at=0.97, u=-0.004, w=0.019, h=0.016, l=0.01),
          brow=0.45, cheek=0.6, k=0.02)
    hd = B.marks['head']
    B.marks['mouth'] = hd['A'](0.8, -0.03)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 1.14, -0.3 - dz * 0.5)
    B.marks['pivots'] = [dict(at=V(0, 1.52, 0.24), near=nb, win=0.1),
                         dict(at=V(0, 1.52, 0.72), near=poll, win=0.06),
                         dict(at=V(0, 0.92, -0.62 - dz), near=tailroot, win=0.06)]
    fore = Limb('fore', [V(0.135, 0.98, 0.3), V(0.14, 0.76, 0.2), V(0.125, 0.42, 0.26), V(0.12, 0.11, 0.27), V(0.12, 0.0, 0.32)],
                [0.075, 0.05, 0.03, 0.024, 0.028], 'hoof', emerge=0.72, end=V(0.12, 0.12, 0.27))
    hind = Limb('hind', [V(0.125, 1.02, -0.66 - dz), V(0.15, 0.72, -0.48 - dz), V(0.13, 0.46, -0.76 - dz), V(0.12, 0.11, -0.71 - dz), V(0.12, 0.0, -0.66 - dz)],
                [0.09, 0.06, 0.032, 0.024, 0.028], 'hoof', emerge=0.76, end=V(0.12, 0.12, -0.71 - dz))
    B.limb('f', fore)
    if six:
        mid = Limb('mid', [V(0.13, 0.98, -0.2), V(0.145, 0.74, -0.28), V(0.125, 0.42, -0.2), V(0.12, 0.11, -0.19), V(0.12, 0.0, -0.14)],
                   [0.072, 0.05, 0.03, 0.024, 0.028], 'hoof', emerge=0.72, end=V(0.12, 0.12, -0.19))
        B.limb('m', mid)
    B.limb('h', hind)
    for s in (1, -1):
        g = 'limb:f' + ('l' if s > 0 else 'r')
        h = 'limb:h' + ('l' if s > 0 else 'r')
        S.ell_ab(V(0.14 * s, 0.74, 0.21), V(0.13 * s, 0.5, 0.245), 0.036, 0.04, up=(0, 0, 1), k=0.03, group=g)      # forearm
        S.sphere(V(0.125 * s, 0.42, 0.262), 0.03, k=0.025, group=g)                                                  # carpus
        S.sphere(V(0.12 * s, 0.11, 0.272), 0.026, k=0.02, group=g)                                                   # fetlock
        S.ell_ab(V(0.15 * s, 0.72, -0.5 - dz), V(0.14 * s, 0.52, -0.7 - dz), 0.04, 0.048, up=(0, 0, 1), k=0.03, group=h)   # gaskin
        S.ell_ab(V(0.13 * s, 0.56, -0.8 - dz), V(0.13 * s, 0.44, -0.79 - dz), 0.022, 0.026, up=(0, 0, 1), k=0.02, group=h)  # point of hock
        S.sphere(V(0.12 * s, 0.11, -0.712 - dz), 0.026, k=0.02, group=h)
        if six:
            mg = 'limb:m' + ('l' if s > 0 else 'r')
            S.ell_ab(V(0.145 * s, 0.72, -0.27), V(0.13 * s, 0.5, -0.215), 0.035, 0.04, up=(0, 0, 1), k=0.03, group=mg)
            S.sphere(V(0.125 * s, 0.42, -0.2), 0.03, k=0.025, group=mg)
    B.params.update(sock_w=1.0)
    return B


# ------------------------------------------------------------------------------------------------ crowns
def _crown_frame(B):
    """the frame head ornaments grow in: forward along the face, up off the skull (half the world's up), out to +X"""
    hd = B.marks['head']
    f = nrm(hd['f'] * np.array([0, 1, 1]))
    u = nrm(hd['up'] * 0.55 + np.array([0, 1.0, 0]) * 0.45)
    f = nrm(f - u * float(f @ u))
    return f, u, np.array([1.0, 0, 0])


def _head_part(name, VFt, kind, oid, genes, at, none=(), v=0, of=1, scale=(0.85, 1.2), dens=1.3):
    V_, F_, vt = VFt
    p = PT.Part(name + 'l', V_, F_, 'head', 'misc', 'head', dens=dens)
    p.vtag = WL.vtag(kind, vt)
    WL.opt(p, oid, genes, none=none, v=v, of=of, scale=scale, at=at)
    return [p, p.mirrored(name + 'r')]


def crowns(B, L=1.0):
    """every head ornament of the hooved bases (cervid and its six-limbed kin), at skull scale L"""
    hd = B.marks['head']
    f, u, o = _crown_frame(B)
    out = []
    ped = hd['A'](0.1, 0.05 * L, 0.034 * L)
    out += _head_part('antlera', WL.antlers(ped, f, u, o, 0.48 * L, 0.02 * L, stage=0), WL.ANTLER, 'antlers0', ['antlers'], ped, none=['antlers_palm'], v=0, of=2, scale=(0.85, 1.15))
    out += _head_part('antlerb', WL.antlers(ped, f, u, o, 0.8 * L, 0.028 * L, stage=1), WL.ANTLER, 'antlers1', ['antlers'], ped, none=['antlers_palm'], v=1, of=2, scale=(0.85, 1.2))
    out += _head_part('palm', WL.palm_antlers(ped + o * 0.01 * L, f, u, o, 0.62 * L, 0.026 * L), WL.ANTLER, 'antlers_palm', ['antlers_palm'], ped, scale=(0.85, 1.25))
    hc = hd['A'](0.13, 0.05 * L, 0.03 * L)
    out += _head_part('hornl', WL.horns(hc, f, u, o, 0.42 * L, 0.024 * L, 'lyre'), WL.HORN, 'horns_lyre', ['horns'], hc, none=['horns_ram'], v=0, of=2)
    out += _head_part('horns', WL.horns(hc, f, u, o, 0.55 * L, 0.022 * L, 'scimitar'), WL.HORN, 'horns_scim', ['horns'], hc, none=['horns_ram'], v=1, of=2)
    rc = hd['A'](0.1, 0.045 * L, 0.036 * L)
    out += _head_part('ram', WL.ram_horns(rc, f, u, o, 0.5 * L, 0.048 * L), WL.HORN, 'horns_ram', ['horns_ram'], rc, scale=(0.85, 1.15))
    return out


def crest(F, r0, r1, length, width=None, peak=None, wide=3):
    """a bristle mane down the dorsal midline from ring r0 to r1 (a wildebeest's, a boar's, a zebra's): a ridge of stiff
    hair `length` tall at `peak`, `wide` steps either side of the spine, lumped into locks; on display it stands
    taller (the hair on end)"""
    peak = (r0 + r1) / 2 if peak is None else peak
    span = max(1.0, (r1 - r0) * 0.6)
    edge = wide / (M / 2) + 1e-3

    def sel(r, k, th):
        return r0 - 1 <= r <= r1 + 1 and th <= edge

    def thick(r, k, th):
        if r < r0 or r > r1:
            return 0.0
        h = length * float(np.clip(1.15 - abs(r - peak) / span, 0.35, 1.15))
        return h * max(0.0, 1 - th / edge) ** 0.6

    V_, Fc, Wo, vt, fl = WL.shell(F, sel, thick, lumps=0.55, cell=0.035, seed=5, with_flare=True)
    p = PT.Part('crest', V_, Fc, None, 'misc', 'neck', weights=Wo, dens=1.2)
    p.vtag = WL.vtag(WL.CREST, vt)
    p.flare = fl
    return p


def _dewlap(F, r0, r1, depth):
    V_, Fc, W, vt, fl = WL.dewlap(F, r0, r1, depth)
    p = PT.Part('dewlap', V_, Fc, None, 'misc', 'neck', weights=W, dens=1.2)
    p.vtag = WL.vtag(WL.DEWLAP, vt)
    p.flare = fl
    return p


def _brush(F, scale):
    V_, Fc, W, vt = WL.brush(F, scale)
    p = PT.Part('brush', V_, Fc, None, 'misc', 'tail', weights=W, dens=1.1)
    p.vtag = WL.vtag(WL.BRUSH, vt)
    return p


def parts(B, F, K):
    out = []
    root = B.marks['ear']['root']
    od = nrm(np.array([0.75, 0.62, -0.22]))
    V_, Fc, vt = PT.ear_leaf(root, od, np.array([0.45, 0.25, 1.0]), 0.13, 0.065, 0.006, cup=0.6, curl=0.08, tip=0.35, n=8, m=10, twist=0.1)
    ear = PT.Part('earl', V_, Fc, 'ear1', 'ear', 'head')
    ear.vtag = vt
    out += [ear, ear.mirrored('earr')]
    pairs = [k for k in ('f', 'm', 'h') if k in B.limbs]
    for i, key in enumerate(pairs):
        lb = B.limbs[key]
        V_, Fc, tags = PT.hoof(lb, 1, toe_slope=0.7, split=True)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % i, 'foot', {'f': 'fore', 'm': 'mid', 'h': 'hind'}[key])
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    out += crowns(B)
    tr = B.marks['tailroot']
    nb = B.marks['neckbase']
    out.append(WL.opt(crest(F, RINGS['FS1'] - 1, RINGS['PO'] - 1, 0.07, peak=RINGS['NB'] + 2), 'crest', ['crest'], at=nb, scale=(0.8, 1.3)))
    out.append(WL.opt(_dewlap(F, RINGS['NB'] + 2, RINGS['PO'] + 1, 0.11), 'wattle', ['wattle'], at=B.marks['head']['A'](-0.15, -0.08), scale=(0.75, 1.3)))
    out.append(WL.opt(_brush(F, 0.12), 'tail_brush', ['tail_brush'], at=tr, scale=(0.8, 1.3)))
    return out


# ------------------------------------------------------------------------------------------------ paint
def station(C, r):
    """a ring's s_norm (0 tail tip .. 1 nose)"""
    S = C['F'].S
    return float(S[r] / S[-1])


def hooved_paint(T, C, rump_patch=True, glow_flank=True, eye_ring=True, gland=True, eel=True, disc=False, hair_len=6.0):
    """the shared coat of the hooved bases: short hair along the lie, a dark eel stripe, pale rump, throat and eye
    rings, a bare wet rhinarium and a dark nose bridge, preorbital glands; at night the rump's rim and a flank row"""
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, hair=0.005, hair_len=hair_len, muzzle_at=0.6, muzzle_dark=1.0, iris=0.94,
                                         pupil='h', iris_lift=-1, lash=True, orbit=1, lid='mammal')   # a deer's iris is dark: the pupil barely shows
    body, head, t, u, x, e, hd = M_['body'], M_['head'], M_['t'], M_['u'], M_['x'], M_['e'], M_['hd']
    coat_ = body & ~M_['eye'] & (zone != Z['mouth']) & (zone != Z['rim'])
    trunk = coat_ & ~head & (T.lf < 0)
    # the rhinarium: bare, wet, black, round the nostrils; a pale band behind it and a pale chin
    nos = coat_ & head & (t > (0.975 if disc else 0.968)) & (u > (-0.04 if disc else -0.02))
    zone[nos] = Z['nose']
    tone[nos] = CT.quant((vnoise(T.R / 0.0025, 9)[nos] - 0.5) * 1.2, T.dither[nos])
    band = coat_ & head & (t > 0.9) & (t <= 0.962) & ~nos & (u < 0.0)
    zone[band] = Z['belly']
    chin = coat_ & (T.reg == RID['jaw']) & (t > 0.72)
    zone[chin] = Z['belly']
    # the nose bridge darker (the deer's face blaze reversed)
    bridge = coat_ & head & (t > 0.45) & (t < 0.9) & (np.abs(x) < 0.02) & (u > 0)
    tone[bridge] -= 1
    # pale eye rings round the lid's dark margin
    for s in (1, -1) if eye_ring else ():
        c = e['c'] * np.array([s, 1, 1])
        dist = np.linalg.norm(T.R - c, axis=1) / e['r']
        # (a soft band of pale hair, its outer edge broken by the dither: never a hard frame)
        ring = coat_ & head & (dist > 1.16) & (dist < 1.5 + 0.45 * (T.dither * 0.5 + 0.5)) & (T.R[:, 0] * s > 0)
        zone[ring] = Z['belly']
        tone[ring] = np.minimum(tone[ring], CT.quant(-(dist[ring] - 1.16) * 0.9, T.dither[ring], 0.3))
    # preorbital glands: a dark slit sloping down before each eye
    eo = e['c']
    a = eo + hd['f'] * e['r'] * 1.5 - hd['up'] * e['r'] * 0.6
    b = eo + hd['f'] * e['r'] * 3.4 - hd['up'] * e['r'] * 1.6
    R = CT._abs_x(T.R)
    ab = b - a
    q = np.clip(((R - a) @ ab) / (ab @ ab), 0, 1)
    dg = np.linalg.norm(R - (a + np.outer(q, ab)), axis=1)
    gland = coat_ & head & (dg < e['r'] * (0.32 - 0.2 * q)) & gland
    zone[gland] = Z['dark']
    tone[gland] = 0
    # the throat patch: pale on the upper throat under the jaw's angle
    sPO, sNB = station(C, RINGS['PO']), station(C, RINGS['NB'])
    nk = coat_ & (T.reg == RID['neck']) & (zone == Z['belly']) & (T.th < 0.88)
    zone[nk] = Z['base']
    tone[nk] += 1
    thr = coat_ & (T.reg != RID['head']) & (T.th > 0.8) & (T.s > sPO - 0.03) & (T.s < sPO + 0.012)
    zone[thr] = Z['belly']
    # the eel stripe: a dark line down the spine from the withers to the tail
    sFS1, sTR = station(C, RINGS['FS1']), station(C, RINGS['TR'])
    eel = eel & coat_ & ~head & (T.th < 0.05 + 0.02 * (fbm(T.R * 20, 2, 7) - 0.5)) & (T.s > sTR) & (T.s < sFS1 + 0.04) & (T.lf < 0)
    zone[eel] = Z['pattern']
    tone[eel] = CT.quant(np.zeros(int(eel.sum())) - 0.3, T.dither[eel])
    rim = np.zeros(T.n, bool)
    if rump_patch:
        # the rump patch: a pale shield round the tail's root and down the backs of the thighs, the tail's underside
        # pale; its rim edged dark (a sika's, a wapiti's)
        tr = B.marks['tailroot']
        Q = (T.R - tr) * np.array([0.8, 1.0, 1.6])
        d = np.linalg.norm(Q, axis=1) + (fbm(T.R * 14, 2, 3) - 0.5) * 0.03
        rr = 0.17
        behind = T.R[:, 2] < tr[2] + 0.08
        patch = coat_ & behind & (d < rr) & ((T.lf < 0) | (T.reg == RID['hind']))
        zone[patch] = Z['belly']
        rim = coat_ & behind & (d >= rr) & (d < rr + 0.022) & ((T.lf < 0) | (T.reg == RID['hind']))
        zone[rim] = Z['pattern']
        tone[rim] = -1
        tl = coat_ & (T.reg == RID['tail']) & (T.th > 0.45)
        zone[tl] = Z['belly']
        # at night the rim is a ring of light: the herd's alarm flag
        CT.glow_line(T, C, zone, tone, glow, coat_ & behind, np.abs(d - (rr + 0.011)), width=0.008, core=4)
    if glow_flank:
        # a row of photophores along each flank where the countershading turns (it ripples as the herd runs)
        sHS1, sFS0 = station(C, RINGS['HS1']), station(C, RINGS['FS0'])
        pts = CT.row_points(T, trunk, sHS1 + 0.01, sFS0 + 0.01, 0.56, 9, 0.6)
        CT.glow_marks(T, C, zone, tone, glow, trunk, pts, radius=0.0075, core=5)
    # the preorbital glands faintly lit
    glow[gland] = np.maximum(glow[gland], 3)
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['base'])
    return zone, tone, glow, M_


def ornaments_paint(T, C, zone, tone, glow):
    """the optional crowns: bone, horn, the bell and mane as coat, lit tips"""
    WL.paint_options(T, C, zone, tone, glow)
    misc = T.tag == C['TAGS'].index('misc')
    kind = np.floor(T.vt + 1e-6)
    f = T.vt - kind
    # antler tines lit at their polished points (the velvet's last glow)
    tip = misc & (kind == WL.ANTLER) & (f > 0.96)
    glow[tip] = np.maximum(glow[tip], 4)
    # horn tips: a lit ring below the point
    ht = misc & (kind == WL.HORN) & (f > 0.86) & (f < 0.9)
    glow[ht] = np.maximum(glow[ht], 3)
    # a cervid's bell is hair, not bare skin: the coat's own colour a step darker, long strands along its fall, its edge lit
    bell = misc & (kind == WL.DEWLAP)
    if bell.any():
        st = CT.strokes(T, C['B'], max(0.006, CT.texel_size(T, C) * 2.5), length=9.0, seed=44)
        zone[bell] = Z['base']
        tone[bell] = CT.quant((st[bell] - 0.5) * 2.4 - 0.6, T.dither[bell], 0.3)
        glow[bell] = np.where(f[bell] > 0.9, 3, 0)


def paint(T, C):
    zone, tone, glow, M_ = hooved_paint(T, C)
    ornaments_paint(T, C, zone, tone, glow)
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """the rut: the neck swells and its hair stands"""
    T = F.T
    out = np.zeros_like(P)
    for v, role in enumerate(T.roles):
        if role[0] == 'ring' and RINGS['NB'] - 2 <= role[1] <= RINGS['PO']:
            r = role[1]
            w = math.sin(math.pi * (r - RINGS['NB'] + 2) / (RINGS['PO'] - RINGS['NB'] + 2))
            out[v] = N[v] * 0.012 * w
    return out
