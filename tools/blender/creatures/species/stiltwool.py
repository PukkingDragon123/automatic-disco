"""STILTWOOL: a camelid (llama, alpaca) carried on stilts. A deep narrow chest and a level back under a dense fleece,
a long upright neck, a small fine head with large lateral eyes (horizontal pupils), a split upper lip and long
banana ears. Long bare legs: a free elbow under the chest, long forearm and cannon, knobbed carpus and hock, and two
padded toes with nails on each foot, the pasterns sloping forward.
"""
from anat import Beast, Limb, skull, V, lerp


def build():
    B = Beast('stiltwool')
    S = B.S
    # ---------------------------------------------------------------- the axis (cross-section centres)
    tailtip, tailroot = V(0, 1.36, -0.70), V(0, 1.64, -0.56)
    rump, loin, chest = V(0, 1.58, -0.40), V(0, 1.54, -0.08), V(0, 1.53, 0.20)
    nb, neck1, neck2 = V(0, 1.68, 0.44), V(0, 1.90, 0.56), V(0, 2.04, 0.64)
    poll, nose = V(0, 2.12, 0.73), V(0, 1.99, 1.01)
    B.axis = [tailtip, V(0, 1.52, -0.65), tailroot, rump, loin, chest, nb, neck1, neck2, poll, lerp(poll, nose, 0.5), nose]
    # ---------------------------------------------------------------- spine and trunk
    S.chain([tailroot + V(0, 0.04, 0), V(0, 1.78, -0.40), V(0, 1.80, -0.10), V(0, 1.84, 0.22), V(0, 1.80, 0.38)], [0.05, 0.07, 0.07, 0.08, 0.08], k=0.06)
    S.ell(V(0, 1.53, 0.17), (0.235, 0.30, 0.36), k=0.08)                       # ribcage: deep and narrow
    S.ell(V(0, 1.31, 0.32), (0.11, 0.09, 0.15), k=0.07)                        # brisket (sternum)
    S.ell(V(0, 1.50, -0.13), (0.255, 0.28, 0.30), k=0.10)                      # abdomen
    S.ell(V(0, 1.62, -0.42), (0.20, 0.19, 0.19), k=0.08)                       # pelvis and croup
    B.mass(V(0.13, 1.62, -0.44), V(0.16, 1.24, -0.30), 0.085, 0.11, up=(0, 0, 1), k=0.06, both=True)   # thigh (hamstrings, quadriceps)
    B.mass(V(0.12, 1.76, 0.25), V(0.165, 1.38, 0.36), 0.065, 0.10, up=(0, 0, 1), k=0.06, both=True)    # scapula and shoulder muscles
    B.mass(V(0.10, 1.26, 0.24), V(0.15, 1.18, 0.10), 0.05, 0.05, k=0.05, both=True)                    # triceps behind the elbow
    # ---------------------------------------------------------------- neck: round and muscular at the base, fine at the throat
    S.chain([V(0, 1.66, 0.38), V(0, 1.86, 0.52), V(0, 2.03, 0.62), V(0, 2.13, 0.71)], [0.15, 0.11, 0.09, 0.085], k=0.06)
    S.chain([V(0, 1.58, 0.44), V(0, 1.82, 0.60), V(0, 2.00, 0.69)], [0.10, 0.07, 0.06], k=0.05)      # trachea and throat
    B.mass(V(0.05, 1.70, 0.36), V(0.04, 2.02, 0.62), 0.06, 0.07, up=(0, 0.5, -1), k=0.05, both=True)  # neck muscles
    # ---------------------------------------------------------------- tail: short, hanging
    S.chain([tailroot, V(0, 1.52, -0.66), tailtip], [0.055, 0.045, 0.03], k=0.04)
    # ---------------------------------------------------------------- head
    skull(B, poll, nose,
          cranium=dict(w=0.072, h=0.07, l=0.085, at=0.22, u=0.012),
          muzzle=dict(w0=0.056, h0=0.06, w1=0.036, h1=0.042, at0=0.44, u0=0.0, u1=-0.004),
          jaw=dict(drop=0.062, w=0.048, r0=0.02, r1=0.014, angle_at=0.24, chin_at=0.93, chin_drop=0.62),
          eye=dict(at=0.36, up=0.034, out=0.058, r=0.019, fwd=0.14, pupil='h', canthus=50, upper=36, lower=26),
          ear=dict(at=0.1, up=0.07, out=0.045),
          nose_pad=dict(at=0.95, u=-0.004, w=0.034, h=0.034, l=0.03),
          brow=0.45, cheek=0.7, k=0.02)
    B.marks['mouth'] = B.marks['head']['A'](0.74, -0.032)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 1.53, -0.16)
    B.marks['pivots'] = [dict(at=V(0, 1.98, 0.30), near=nb, win=0.12),          # the neck rises from the withers
                         dict(at=V(0, 1.99, 0.70), near=poll, win=0.07),        # the head bends down off the neck
                         dict(at=V(0, 1.40, -0.52), near=tailroot, win=0.07)]   # the tail drops off the croup
    # ---------------------------------------------------------------- legs
    fore = Limb('fore', [V(0.165, 1.38, 0.34), V(0.155, 1.13, 0.22), V(0.15, 0.60, 0.25), V(0.145, 0.15, 0.27), V(0.145, 0.03, 0.34)],
                [0.085, 0.055, 0.034, 0.03, 0.03], 'camel', emerge=0.72, end=V(0.145, 0.10, 0.29))
    hind = Limb('hind', [V(0.15, 1.52, -0.40), V(0.17, 1.16, -0.25), V(0.15, 0.62, -0.47), V(0.14, 0.15, -0.43), V(0.14, 0.03, -0.36)],
                [0.10, 0.066, 0.038, 0.03, 0.03], 'camel', emerge=0.78, end=V(0.14, 0.10, -0.41))
    B.limb('f', fore)
    B.limb('h', hind)
    # muscle bellies on the free limb: forearm (extensors) under the elbow, gaskin over the hock, knobbed joints
    for s in (1, -1):
        g = 'limb:f' + ('l' if s > 0 else 'r')
        h = 'limb:h' + ('l' if s > 0 else 'r')
        S.ell_ab(V(0.155 * s, 1.10, 0.23), V(0.152 * s, 0.78, 0.245), 0.048, 0.052, up=(0, 0, 1), k=0.04, group=g)
        S.sphere(V(0.15 * s, 0.60, 0.255), 0.04, k=0.03, group=g)                    # carpus
        S.sphere(V(0.145 * s, 0.15, 0.272), 0.033, k=0.025, group=g)                 # fetlock
        S.ell_ab(V(0.165 * s, 1.14, -0.27), V(0.155 * s, 0.80, -0.40), 0.05, 0.06, up=(0, 0, 1), k=0.04, group=h)
        S.ell_ab(V(0.15 * s, 0.70, -0.50), V(0.15 * s, 0.56, -0.48), 0.03, 0.035, up=(0, 0, 1), k=0.02, group=h)  # calcaneus (point of hock)
        S.sphere(V(0.15 * s, 0.62, -0.465), 0.042, k=0.03, group=h)                  # hock
        S.sphere(V(0.14 * s, 0.15, -0.432), 0.033, k=0.025, group=h)                 # fetlock
    B.params.update(fleece=0.075, coat='fleece', sock_w=1.0)
    return B


# ------------------------------------------------------------------------------------------------ look
import numpy as np  # noqa: E402

import topo  # noqa: E402
from topo import M, RINGS, NL  # noqa: E402
import parts as PT  # noqa: E402
import coat as CT  # noqa: E402
from paint import ZONES as Z, worley, vnoise, fbm  # noqa: E402
from topo import REGION_IDS as RID  # noqa: E402
from sdf import nrm  # noqa: E402

ZONE_COLORS = dict(skin=('basalt', 2), keratin=('basalt', 1), nose=('basalt', 1), mouth=('flesh', 2), inner=('hide', 3),
                   pad=('basalt', 2), rim=('ink', 1), sclera=('hide', 4), pupil=('ink', 0), dark=('basalt', 1), teeth=('bone', 4))
FLEECE = 0.07


def _knee_frac(F, key):
    path, cum, fr = F.info['limb_path'][key]
    return cum[2] / cum[-1]


def coat(B, F, P, N):
    """the fleece: a thick, lumpy coat over the body, neck and upper legs; thinner under the belly, none on the face
    or the bare stilts below the knees"""
    T = F.T
    d = np.zeros(T.n)
    S = F.S
    q = P / 0.11
    F1, F2, _ = worley(q, 5)
    lump = 0.8 + 0.45 * (1 - np.clip(F1, 0, 1))
    for v, role in enumerate(T.roles):
        kind = role[0]
        if kind in ('ring', 'lip'):
            r, k = role[1], role[2]
            th = min(k, M - k) / (M / 2)
            if r < RINGS['PO'] - 1:
                w = 1.0
                if r >= RINGS['NB']:
                    w = 0.8 - 0.5 * (r - RINGS['NB']) / (RINGS['PO'] - RINGS['NB'])
                if r < 3:
                    w *= 0.6
                w *= 1.0 - 0.45 * max(0.0, th - 0.7) / 0.3
                d[v] = FLEECE * w
            elif r <= RINGS['PO'] + 2 and th < 0.3:
                d[v] = FLEECE * 0.35 * (1 - th / 0.3)        # the topknot
        elif kind == 'limb':
            key = role[1][0]
            if key not in B.limbs:
                continue
            j = role[2]
            f = F.info['limb_path'][key][2][j - 1]
            kf = _knee_frac(F, key)
            if f < kf:
                d[v] = FLEECE * 0.7 * (1 - (f / kf) ** 1.5)
        elif kind == 'tailtip':
            d[v] = FLEECE * 0.5
    return d * lump


def parts(B, F, K):
    out = []
    hd = B.marks['head']
    root = B.marks['ear']['root']
    # banana ears: tall, curving in toward each other at the tips, the hollow facing forward and out
    V, Fc, vt = PT.ear_leaf(root, nrm(np.array([0.32, 1.0, -0.38])), np.array([0.55, 0.15, 1.0]), 0.15, 0.058, 0.006, cup=0.55, curl=0.0, tip=0.18, n=8, m=10, twist=0.25)
    # the banana: the upper half bends inward (-X) and a little forward
    t = np.clip(((V - root) @ nrm(np.array([0.32, 1.0, -0.38]))) / 0.15, 0, 1)
    V = V + np.outer(t ** 2.2, np.array([-0.045, -0.004, 0.022]))
    ear = PT.Part('earl', V, Fc, 'ear1', 'ear', 'head')
    ear.vtag = vt
    out += [ear, ear.mirrored('earr')]
    for key in ('f', 'h'):
        lb = B.limbs[key]
        pair = 0 if key == 'f' else 1
        V, Fc, tags = PT.camel_foot(lb, 1)
        p = PT.Part('foot%sl' % key, V, Fc, 'foot%d1' % pair, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    return out


def paint(T, C):
    B, F = C['B'], C['F']
    n = T.n
    zone = np.full(n, Z['base'])
    tone = np.zeros(n)
    tg = T.tag
    TAGS = C['TAGS']
    body = tg == TAGS.index('body')
    # ---------------------------------------------------------------- fleece: locks with lit tips and dark crevices
    fleece = body & (T.disp > 0.008)
    h, crev, cid = CT.wool(T, 0.028)
    tf = (h - 0.5) * 2.4 - crev * 1.6 + (cid - 0.5) * 0.8
    # weathered, sun-bleached tips on the back; a darker, dirtier fleece low on the flanks
    tf += (0.5 - T.th) * 1.2
    ao = np.clip(1 - T.N[:, 1], 0, 2) * 0.0
    zone[fleece] = np.where(T.th[fleece] > 0.8, Z['belly'], Z['base'])
    tone[fleece] = CT.quant(tf[fleece] - ao[fleece], T.dither[fleece])
    # ---------------------------------------------------------------- short hair: face, ears' backs, fleece edges
    hair = body & ~fleece
    st = CT.strokes(T, B, 0.006, length=5.0)
    tone[hair] = CT.quant((st[hair] - 0.5) * 2.2, T.dither[hair])
    # ---------------------------------------------------------------- the bare stilts: black skin with fine hair below the knees
    legs = body & (T.lf >= 0) & ~fleece
    zone[legs] = Z['skin']
    st2 = CT.strokes(T, B, 0.004, length=8.0, seed=4)
    # knobbed joints: a lighter, callused knob at the carpus and hock fronts
    tone[legs] = CT.quant((st2[legs] - 0.5) * 2.0, T.dither[legs])
    # the fleece's ragged lower edge over the legs: a fringe of dark tips
    fr_edge = legs & (T.disp > 0.0005)
    tone[fr_edge] -= 1
    # ---------------------------------------------------------------- the face: a darker muzzle, the split lip, nostril slits
    t, u, x = CT.head_frame(T, B)
    head = body & ((T.reg == RID['head']) | (T.reg == RID['jaw']) | (T.reg == RID['eye']))
    muzzle = head & (t > 0.62)
    tone[muzzle] -= np.clip((t[muzzle] - 0.62) * 6, 0, 1.5)
    hd = B.marks['head']
    # nostrils: short slits angled up and back on top of the nose
    nos = head & (t > 0.885) & (t < 0.985) & (x > 0.008) & (x < 0.028)
    ny = u - (0.016 + (t - 0.9) * 0.05)
    slit = nos & (np.abs(ny + (x - 0.016) * 0.9) < 0.0045)
    zone[slit] = Z['nose']
    tone[slit] = -1
    # the cleft in the upper lip, down the midline from between the nostrils
    cleft = head & (t > 0.93) & (x < 0.0035) & (T.th < 0.5)
    zone[cleft] = Z['dark']
    # the lip line and the mouth corner
    lip = body & ((T.reg == RID['jaw']) | (T.reg == RID['head'])) & (np.abs(T.th - 0.344) < 0.022) & (T.s > 0.0)
    mouth = body & (T.reg == RID['mouth'])
    zone[mouth] = Z['mouth']
    tone[mouth] = CT.quant(-((1 - T.s[mouth]) * 30).clip(0, 2), T.dither[mouth])
    # the eye: a dark lid margin and lashes over the upper lid
    eye_r = body & (T.reg == RID['eye'])
    zone[eye_r] = Z['rim']
    tone[eye_r] = 0
    e = B.marks['eye']
    for s in (1, -1):
        c = e['c'] * np.array([s, 1, 1])
        dv = T.R - c
        dist = np.linalg.norm(dv, axis=1)
        ring = body & ~eye_r & (dist < e['r'] * 1.55) & (dist > e['r'] * 1.0)
        above = (dv @ hd['up']) > e['r'] * 0.25
        zone[ring & above] = Z['rim']
        tone[ring & ~above] -= 1
    # ---------------------------------------------------------------- appendages
    eye_m, ez, et = CT.eye_block(T, C, iris=0.86, pupil='h', nigra=True)
    zone[eye_m] = ez[eye_m]
    tone[eye_m] = et[eye_m]
    ear = tg == TAGS.index('ear')
    ez2, et2 = CT.ear_paint(T, C, ear)
    zone[ear] = ez2[ear]
    tone[ear] = et2[ear]
    foot = tg == TAGS.index('foot')
    nail = foot & (T.vt > 0.75)
    pad = foot & (np.abs(T.vt - 0.5) < 0.1)
    skin = foot & (T.vt < 0.25)
    zone[skin] = Z['skin']
    tone[skin] = CT.quant((vnoise(T.R * 400, 3)[skin] - 0.5) * 1.5, T.dither[skin])
    zone[nail] = Z['keratin']
    tone[nail] = CT.quant((vnoise(T.R * np.array([900, 120, 900]), 8)[nail] - 0.5) * 2 + 0.5, T.dither[nail])
    zone[pad] = Z['pad']
    tone[pad] = -1
    return zone, tone
