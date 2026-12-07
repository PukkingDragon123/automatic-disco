"""GILL-EEL: a two-and-a-half-metre ambusher of the flooded grass, a giant neotenic salamander: a long eel-like body,
flattened tail with a crest fin from the nape to the tip and on round underneath, four short sprawling legs with
webbed toes, a broad flat head with small lidless brass eyes and a wide mouth, and behind the head three pairs of
external gills, coral stalks fringed with feathery filaments that glow at night. Slate skin, dark round spots, a teal
belly. In display the gills stand and fan out and the crest fin rises.
"""
import math
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS
from sdf import nrm

ZONE_COLORS = dict(glow=('glowTeal', 3), skin=('slate', 3), keratin=('basalt', 1), nose=('slate', 2), mouth=('flesh', 2), inner=('flesh', 3),
                   pad=('slate', 2), rim=('basalt', 1), sclera=('basalt', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('basalt', 1), scar=('hide', 3))
# the gills: (at along the head, up, out, length, sweep up)
GILLS = [(0.06, 0.035, 0.088, 0.2, 0.75), (0.0, 0.0, 0.1, 0.18, 0.3), (-0.06, -0.03, 0.095, 0.15, -0.15)]


def build():
    B = Beast('gillnewt')
    S = B.S
    tailtip, tailroot = V(0, 0.17, -1.62), V(0, 0.24, -0.58)
    rump, loin, chest = V(0, 0.25, -0.45), V(0, 0.26, -0.02), V(0, 0.25, 0.38)
    nb, poll, nose = V(0, 0.24, 0.52), V(0, 0.25, 0.64), V(0, 0.2, 0.98)
    B.axis = [tailtip, V(0, 0.2, -1.1), tailroot, rump, loin, chest, nb, poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 0.25, -0.5), V(0, 0.26, -0.02), V(0, 0.25, 0.45)], [0.12, 0.135, 0.125], k=0.06)   # the long trunk
    S.ell(V(0, 0.22, -0.02), (0.165, 0.115, 0.55), k=0.06)                                            # flattened belly
    S.chain([V(0, 0.25, 0.45), V(0, 0.245, 0.6)], [0.12, 0.115], k=0.05)                              # no real neck
    S.chain([tailroot, V(0, 0.2, -1.1), tailtip], [0.1, 0.065, 0.018], k=0.04)
    S.ell_ab(V(0, 0.24, -0.6), V(0, 0.18, -1.45), 0.05, 0.095, up=(0, 1, 0), k=0.04)                # the tail flattened side to side
    B.mass(V(0.1, 0.24, 0.36), V(0.15, 0.2, 0.36), 0.06, 0.06, up=(0, 0, 1), k=0.04, both=True)      # shoulders
    B.mass(V(0.1, 0.24, -0.42), V(0.15, 0.2, -0.42), 0.065, 0.065, up=(0, 0, 1), k=0.04, both=True)  # hips
    skull(B, poll, nose,
          cranium=dict(w=0.12, h=0.06, l=0.1, at=0.2, u=0.0),
          muzzle=dict(w0=0.12, h0=0.055, w1=0.075, h1=0.03, at0=0.4, u0=-0.004, u1=-0.008),
          jaw=dict(drop=0.06, w=0.12, r0=0.028, r1=0.022, angle_at=0.12, chin_at=0.95, chin_drop=0.4),
          eye=dict(at=0.4, up=0.045, out=0.075, r=0.017, fwd=0.35, tilt=0.3, pupil='round', canthus=15, upper=40, lower=36, open=0.9),
          nose_pad=dict(at=0.97, u=-0.003, w=0.05, h=0.02, l=0.02),
          brow=0.1, cheek=0.4, k=0.02)
    hd = B.marks['head']
    # the gill bases: a fleshy collar behind the jaw each side
    for s in (1, -1):
        S.ell_ab(hd['A'](0.08, 0.03, 0.085 * s), hd['A'](-0.06, -0.03, 0.09 * s), 0.025, 0.03, up=(0, 1, 0), k=0.02)
    B.marks['mouth'] = hd['A'](0.92, -0.035)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 0.27, -0.05)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.11, 0.21, 0.36), V(0.22, 0.15, 0.33), V(0.25, 0.05, 0.4), V(0.26, 0.016, 0.43), V(0.27, 0.0, 0.48)],
                [0.05, 0.035, 0.026, 0.018, 0.016], 'paw', emerge=0.6, end=V(0.26, 0.017, 0.44))
    hind = Limb('hind', [V(0.11, 0.21, -0.42), V(0.23, 0.15, -0.36), V(0.26, 0.05, -0.44), V(0.27, 0.016, -0.4), V(0.29, 0.0, -0.35)],
                [0.055, 0.038, 0.028, 0.019, 0.017], 'paw', emerge=0.6, end=V(0.27, 0.017, -0.39))
    B.limb('f', fore)
    B.limb('h', hind)
    B.params.update(sock_w=1.0)
    return B


def _fin(P, N, T, W):
    """the crest fin: a membrane up the dorsal midline from the nape to the tail tip and back along the underside of
    the tail, highest on the tail, its edge gently scalloped; in display it rises half again"""
    V_, F_, Wo, vt, fl = [], [], [], [], []
    rows = []
    for r in range(1, RINGS['NB'] + 2):
        rows.append((r, 0))
    for r in range(RINGS['TR'] - 1, 0, -1):
        rows.append((r, M // 2))
    prev = None
    for i, (r, k) in enumerate(rows):
        v = T.index.get(('ring', r, k))
        if v is None:
            prev = None
            continue
        dorsal = k == 0
        if dorsal:
            h = 0.03 if r > RINGS['TR'] + 4 else 0.06 + 0.04 * (1 - r / (RINGS['TR'] + 4))
            if r > RINGS['FS1']:
                h *= 0.6 * max(0.1, (RINGS['NB'] + 2 - r) / (RINGS['NB'] + 2 - RINGS['FS1']))
        else:
            h = 0.05 * (r / RINGS['TR']) ** 0.5
        h *= 1 + 0.18 * math.sin(i * 1.7)
        n = nrm(N[v]) if dorsal else nrm(N[v])
        base = P[v] - n * 0.006
        top = P[v] + n * h
        j = len(V_)
        for q, t in ((base, 0.0), (P[v] + n * h * 0.5, 0.5), (top, 1.0)):
            V_.append(q)
            vt.append(t)
            fl.append(n * h * 0.55 * t)
            Wo.append(W[v])
        if prev is not None:
            for a in range(2):
                F_.append((prev + a, j + a, j + a + 1, prev + a + 1))
        prev = j
    n = len(V_)
    V2 = [v + np.array([0.003, 0, 0]) for v in V_]
    V1 = [v - np.array([0.003, 0, 0]) for v in V_]
    F2 = [tuple(reversed([x + n for x in q])) for q in F_]
    return np.array(V1 + V2), F_ + F2, Wo + Wo, np.array(vt + vt), np.array(fl + fl)


def _gill(B, at, up_, out, L, sweep):
    """one external gill on the +X side: a tapering coral stalk sweeping back from behind the jaw, fringed along both
    edges with fine feathery filaments; the display stands it up and fans it out"""
    hd = B.marks['head']
    f, up = hd['f'], hd['up']
    side = np.array([1.0, 0, 0])
    root = hd['A'](at, up_, out)
    d = nrm(-f + side * 0.55 + up * sweep)
    de = nrm(-f * 0.35 + side * 0.9 + up * (sweep + 0.55))
    n = 6
    path, pe, prof = [], [], []
    for i in range(n):
        t = i / (n - 1)
        bend = -up * 0.15 * t * t * L
        path.append(root + d * L * t + bend)
        pe.append(root + de * L * t + bend * 0.3)
        r = 0.011 * (1 - t) + 0.003
        prof.append(PT.ellipse(r, r * 0.7, 6))
    V_, F_ = PT.loft(path, prof, up=up, cap0=False, cap1=True)
    fl = [pe[min(i // 6, n - 1)] - path[min(i // 6, n - 1)] for i in range(len(V_))]
    vt = [0.3] * len(V_)
    # the filaments: a fringe of thin blades either side along the stalk, longest in the middle
    V_ = list(V_)
    F_ = list(F_)
    w = nrm(np.cross(d, up))
    we = nrm(np.cross(de, up))
    for i in range(1, n):
        t = i / (n - 1)
        fl_len = 0.045 * math.sin(math.pi * (0.15 + 0.8 * t)) + 0.01
        for sg in (1, -1):
            a = path[i] - d * 0.012
            b = path[i] + d * 0.006
            tip = path[i] + (w * sg * 0.8 - up * 0.45 + d * 0.3) * fl_len
            ae, be, tipe = pe[i] - de * 0.012, pe[i] + de * 0.006, pe[i] + (we * sg * 0.8 + up * 0.2 + de * 0.3) * fl_len
            j = len(V_)
            nb_ = nrm(np.cross(b - a, tip - a)) * 0.0015
            V_ += [a + nb_, b + nb_, tip + nb_, a - nb_, b - nb_, tip - nb_]
            fl += [ae - a, be - b, tipe - tip] * 2
            vt += [0.6, 0.6, 1.0] * 2
            F_ += [(j, j + 1, j + 2), (j + 5, j + 4, j + 3)]
    return np.array(V_), F_, np.array(vt), np.array(fl)


def parts(B, F, K):
    out = []
    P, N, W, T = F.info['Pc'], F.info['Nc'], F.info['W'], F.T
    V_, Fc, Wo, vt, fl = _fin(P, N, T, W)
    fin = PT.Part('fin', V_, Fc, None, 'misc', 'back', weights=Wo, dens=1.2)
    fin.vtag = vt
    fin.flare = fl
    out.append(fin)
    for i, g in enumerate(GILLS):
        V_, Fc, vt, fl = _gill(B, *g)
        p = PT.Part('gill%dl' % i, V_, Fc, 'head', 'hair', 'head', dens=1.4)
        p.vtag = vt
        p.flare = fl
        out += [p, p.mirrored('gill%dr' % i)]
    for key, toes in (('f', 4), ('h', 5)):
        lb = B.limbs[key]
        pair = 0 if key == 'f' else 1
        V_, Fc, tags = PT.paw(lb, 1, toes=toes, toe_len=0.035, toe_r=0.007, claw=0.0, spread=1.0, heel=False, webs=True)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % pair, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, hair=0.004, hair_len=1.0, muzzle_at=0.9, muzzle_dark=0.0, iris=0.9,
                                         pupil='round', iris_lift=1, lash=False, orbit=0.6, lid='amphibian')
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    skin = body & ~M_['eye'] & (zone != Z['mouth']) & (zone != Z['rim'])
    # slick skin: soft mottling, a fine pore grain, the mucus catching the light on top
    gran = vnoise(T.R / 0.003, 3)
    mot = fbm(T.R / 0.06, 3, 5)
    tone[skin] = CT.quant((gran[skin] - 0.5) * 0.8 + (mot[skin] - 0.5) * 1.4 + np.clip(T.N[skin, 1], 0, 1) * 0.7, T.dither[skin])
    # the costal grooves: faint vertical folds down the flanks between the legs
    cg = skin & ~head & (np.abs(np.sin(T.R[:, 2] * 2 * np.pi / 0.055)) < 0.12) & (T.th > 0.3) & (T.th < 0.7) & (T.R[:, 2] > -0.4) & (T.R[:, 2] < 0.34)
    tone[cg] -= 1
    # the belly: teal, unspotted
    bel = skin & (T.th > 0.62)
    zone[bel] = Z['belly']
    # round dark spots over back, flanks and tail
    F1, F2, cid = worley(T.R / 0.05, 29)
    sp = skin & ~bel & (F1 < 0.3) & (cid > 0.3)
    zone[sp] = Z['pattern']
    tone[sp] = 0
    # a row of photophores either side of the fin's base from the nape to the tail's end, closer set down the tail
    dors = skin & ~head & (T.th < 0.4)
    CT.glow_marks(T, C, zone, tone, glow, dors, CT.row_points(T, dors, 0.03, 0.74, 0.17, 18, 0.2), radius=0.006)
    # the lip line
    lip = skin & head & (np.abs(u + 0.032) < 0.005) & (t > 0.15)
    zone[lip] = Z['dark']
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['skin'])
    foot = T.tag == C['TAGS'].index('foot')
    zone[foot & (T.vt > 0.4)] = Z['belly']
    # the fin: thin translucent-looking skin, darker at the base, its edge pale, spotted like the body
    fin = T.tag == C['TAGS'].index('misc')
    zone[fin] = Z['base']
    tone[fin] = CT.quant((vnoise(T.R * 150, 41)[fin] - 0.5) * 0.8 + (T.vt[fin] - 0.4) * 1.4, T.dither[fin])
    zone[fin & (F1 < 0.25)] = Z['pattern']
    edge = fin & (T.vt > 0.88)
    zone[edge] = Z['accent']
    tone[edge] = 1
    # the gills: coral stalks, the filaments brighter and glowing at their tips
    gl = T.tag == C['TAGS'].index('hair')
    zone[gl] = Z['accent']
    tone[gl] = CT.quant((vnoise(T.R * 300, 7)[gl] - 0.5) * 1.2 + (T.vt[gl] - 0.5) * 1.5, T.dither[gl])
    glow[gl & (T.vt > 0.6)] = np.clip(np.round(2 + (T.vt[gl & (T.vt > 0.6)] - 0.6) / 0.4 * 4), 2, 6).astype(int)
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """display: the gill collar swells, the throat fills"""
    hd = B.marks['head']
    out = np.zeros_like(P)
    c = hd['A'](0.35, -0.06)
    w = np.clip(1 - np.linalg.norm((P - c) / np.array([0.1, 0.05, 0.12]), axis=1), 0, 1)
    out += N * (w * 0.02)[:, None]
    return out
