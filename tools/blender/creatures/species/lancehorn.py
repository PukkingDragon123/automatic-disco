"""LANCEHORN: a low, shaggy night-grubber the size of a bull (2.5 m): a giant anteater's long tubular snout carrying
one great keratin lance swept forward off the nose, ringed with violet growth bands that glow at night and blaze in
the rut; a black coat with a pale diagonal shoulder band (the saddle), long coarse shag and a heavy brush of a tail;
it walks on the knuckles of its huge forearms with three hooked digging claws folded under, flat-footed behind.
"""
import math
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS
from species import cervid as CV
from sdf import nrm

ZONE_COLORS = dict(glow=('sapphire', 5), skin=('basalt', 1), keratin=('bone', 3), nose=('basalt', 0), mouth=('flesh', 1), inner=('hide', 2),
                   pad=('basalt', 1), rim=('basalt', 1), sclera=('basalt', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('bone', 3), scar=('hide', 3))
SHAG = 0.085
LANCE = dict(at=0.72, len=0.8, r=0.06)


def build():
    B = Beast('lancehorn')
    S = B.S
    tailtip, tailroot = V(0, 0.5, -1.5), V(0, 1.0, -0.88)
    rump, loin, chest = V(0, 1.06, -0.72), V(0, 1.14, -0.2), V(0, 1.1, 0.35)
    nb, poll, nose = V(0, 1.0, 0.72), V(0, 0.93, 0.92), V(0, 0.62, 1.58)
    B.axis = [tailtip, V(0, 0.78, -1.22), tailroot, rump, loin, chest, nb, poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 1.3, -0.75), V(0, 1.38, -0.2), V(0, 1.4, 0.35)], [0.16, 0.18, 0.18], k=0.1)       # spine
    S.ell(V(0, 0.95, -0.18), (0.42, 0.44, 0.75), k=0.12)                                              # barrel
    S.ell(V(0, 1.0, -0.72), (0.32, 0.32, 0.26), k=0.08)                                               # pelvis
    S.ell(V(0, 0.98, 0.42), (0.38, 0.42, 0.3), k=0.08)                                                # deep chest
    B.mass(V(0.3, 1.25, 0.4), V(0.42, 0.85, 0.42), 0.2, 0.22, up=(0, 0, 1), k=0.08, both=True)       # shoulders
    B.mass(V(0.26, 1.1, -0.75), V(0.34, 0.7, -0.6), 0.17, 0.2, up=(0, 0, 1), k=0.08, both=True)      # haunches
    S.chain([V(0, 1.02, 0.55), V(0, 0.98, 0.75), V(0, 0.93, 0.92)], [0.26, 0.2, 0.15], k=0.06)       # short thick neck
    S.chain([tailroot, V(0, 0.78, -1.22), tailtip], [0.13, 0.1, 0.05], k=0.05)
    skull(B, poll, nose,
          cranium=dict(w=0.1, h=0.1, l=0.12, at=0.13, u=0.01),
          muzzle=dict(w0=0.075, h0=0.085, w1=0.034, h1=0.036, at0=0.28, u0=-0.005, u1=-0.006),
          jaw=dict(drop=0.045, w=0.045, r0=0.022, r1=0.014, angle_at=0.2, chin_at=0.95, chin_drop=0.45),
          eye=dict(at=0.2, up=0.04, out=0.082, r=0.016, fwd=0.12, pupil='round', canthus=40, upper=32, lower=26, open=0.85),
          ear=dict(at=0.07, up=0.08, out=0.075),
          nose_pad=dict(at=0.97, u=-0.002, w=0.03, h=0.03, l=0.02),
          brow=0.4, cheek=0.5, k=0.025)
    hd = B.marks['head']
    # the lance's boss: a swelling of the nasal bone it grows from
    S.ell(hd['A'](LANCE['at'], 0.04), (0.05, 0.045, 0.08), k=0.03)
    B.marks['mouth'] = hd['A'](0.96, -0.025)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 1.12, -0.32)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.38, 0.95, 0.42), V(0.44, 0.55, 0.3), V(0.42, 0.13, 0.48), V(0.42, 0.065, 0.52), V(0.42, 0.0, 0.6)],
                [0.19, 0.17, 0.12, 0.1, 0.09], 'paw', emerge=0.7, end=V(0.42, 0.07, 0.53))
    hind = Limb('hind', [V(0.3, 0.98, -0.72), V(0.36, 0.58, -0.55), V(0.34, 0.12, -0.8), V(0.34, 0.04, -0.7), V(0.34, 0.0, -0.55)],
                [0.19, 0.13, 0.08, 0.07, 0.065], 'paw', emerge=0.72, end=V(0.34, 0.05, -0.72))
    B.limb('f', fore)
    B.limb('h', hind)
    for s in (1, -1):
        g = 'limb:f' + ('l' if s > 0 else 'r')
        S.ell_ab(V(0.44 * s, 0.55, 0.32), V(0.42 * s, 0.2, 0.46), 0.15, 0.17, up=(0, 0, 1), k=0.06, group=g)   # the digging forearm
    B.params.update(sock_w=1.0)
    return B


def coat(B, F, P, N):
    """coarse shag: long on the flanks, the back and the tail (a brush), short on the head and the lower legs"""
    T = F.T
    d = np.zeros(T.n)
    F1, _, _ = worley(P / 0.16, 5)
    lump = 0.75 + 0.5 * (1 - np.clip(F1, 0, 1))
    for v, role in enumerate(T.roles):
        kind = role[0]
        if kind in ('ring', 'lip'):
            r, k = role[1], role[2]
            th = min(k, M - k) / (M / 2)
            if r < RINGS['TR']:
                d[v] = SHAG * 1.6 * (0.6 + 0.4 * r / RINGS['TR'])          # the tail brush
            elif r < RINGS['NB']:
                d[v] = SHAG * (1.0 if th > 0.35 else 0.7)
            elif r < RINGS['PO']:
                d[v] = SHAG * 0.6
        elif kind == 'limb':
            key = role[1][0]
            if key not in B.limbs:
                continue
            f = F.info['limb_path'][key][2][role[2] - 1]
            d[v] = SHAG * 0.7 * max(0.0, 1 - f / 0.45)
        elif kind == 'tailtip':
            d[v] = SHAG
    return d * lump


def _lance(B):
    """the lance: a keratin spike from the nasal boss, swept forward and up, ringed"""
    hd = B.marks['head']
    f, up = hd['f'], hd['up']
    base = hd['A'](LANCE['at'], 0.015)
    d0 = nrm(f * 0.8 + up * 0.6)
    path, prof = [], []
    n = 9
    for i in range(n):
        t = i / (n - 1)
        # it rises off the nose, then sweeps forward
        d = nrm(d0 * (1 - t) + nrm(f + up * 0.35) * t)
        p = base + (d0 * 0.5 + d * 0.5) * LANCE['len'] * t
        path.append(p)
        r = LANCE['r'] * (1 - t) ** 0.85 + 0.004
        prof.append(PT.ellipse(r, r * 1.15, 10))
    V_, F_ = PT.loft(path, prof, up=-f, cap0=True, cap1=True)
    t_ = np.repeat(np.linspace(0, 1, n), 10)
    vt = np.concatenate([t_, [0.0, 1.0]])
    return V_, F_, vt


def parts(B, F, K):
    out = []
    V_, F_, vt = _lance(B)
    ln = PT.Part('lance', V_, F_, 'head', 'horn', 'head', dens=1.4)
    ln.vtag = vt
    out.append(ln)
    root = B.marks['ear']['root']
    od = nrm(np.array([0.7, 0.75, -0.35]))
    V_, Fc, vt = PT.ear_leaf(root, od, np.array([0.6, 0.2, 1.0]), 0.06, 0.065, 0.008, cup=0.5, curl=0.1, tip=0.9, n=6, m=10)
    ear = PT.Part('earl', V_, Fc, 'ear1', 'ear', 'head')
    ear.vtag = vt
    out += [ear, ear.mirrored('earr')]
    lb = B.limbs['f']
    V_, Fc, tags = PT.paw(lb, 1, toes=3, toe_len=0.05, toe_r=0.03, claw=0.11, spread=0.45, claw_curve=0.9, hooked=True)
    p = PT.Part('footfl', V_, Fc, 'foot01', 'foot', 'fore')
    p.vtag = tags
    out += [p, p.mirrored('footfr')]
    lb = B.limbs['h']
    V_, Fc, tags = PT.paw(lb, 1, toes=5, toe_len=0.05, toe_r=0.022, claw=0.035, spread=0.65, claw_curve=0.4)
    p = PT.Part('foothl', V_, Fc, 'foot11', 'foot', 'hind')
    p.vtag = tags
    out += [p, p.mirrored('foothr')]
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, staple=0.1, hair=0.007, hair_len=8.0, muzzle_at=0.35, muzzle_dark=1.0, iris=0.9,
                                         pupil='round', iris_lift=1, lash=False, orbit=1, shag=0.014, lid='mammal')
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    # the snout: short dark hair to a bare grey tip
    snout = head & (t > 0.55) & (zone != Z['mouth']) & (zone != Z['rim']) & ~M_['eye']
    tone[snout] -= 1
    tip = head & (t > 0.93)
    zone[tip] = Z['nose']
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['skin'])
    # the lance: horn with growth rings, the rings violet and glowing (the rut's beacon), the tip pale and worn
    ln = T.tag == C['TAGS'].index('horn')
    zone[ln] = Z['horn']
    rs_ = np.sin(T.vt * 2 * np.pi * 9)
    ring = rs_ > 0.55
    grain = vnoise(T.R * np.array([900, 900, 120]), 4)
    tone[ln] = CT.quant((grain[ln] - 0.5) * 1.4 - (1 - T.vt[ln]) * 1.0, T.dither[ln])
    rg = ln & ring & (T.vt > 0.08) & (T.vt < 0.85)
    zone[rg] = Z['accent']
    tone[rg] = 1
    glow[rg & (rs_ > 0.88)] = 5
    glow[rg & (rs_ <= 0.88)] = 2
    # at night a blue bead row of photophores runs from behind the jaw along the flank to the haunch
    sPO, sTR = CV.station(C, RINGS['PO']), CV.station(C, RINGS['TR'])
    side = body & ~head & (T.lf < 0)
    pts = CT.row_points(T, side, sTR + 0.06, sPO - 0.04, 0.56, 15, 0.47)
    CT.glow_marks(T, C, zone, tone, glow, side, pts, core=7)
    zone[ln & (T.vt > 0.9)] = Z['keratin']
    return zone, tone, glow


def flare(B, F, P, N, disp):
    return N * disp[:, None] * 0.7
