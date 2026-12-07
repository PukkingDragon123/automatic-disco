"""VARANID (wild base): the realistic body of the procedural monitors and sailbacks (src/life/anatomy/real/wild.ts): a
monitor lizard's frame, 2.2 m with its tail: a long, slightly flattened body slung low between sprawling legs (the
elbows and knees out to the sides, the feet planted under them), a long muscular neck, a long narrow head with a
heavy brow over small round-pupilled eyes and the nostrils near the tip, a long tail keeled along the top. Five
clawed toes on each foot.

Optional parts (wildlib): a sail of skin on long spines down the back, a crest of keratin spikes along the nape and
the back, a throat fan (wattle) that drops open in display. The hide is small beaded scales, broad belly scutes,
the design's pattern over it; at night a row of ocelli glows along each flank, the sail's spine tips and rim are
lit and the throat fan's rim burns.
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
from species import cervid as CV

ZONE_COLORS = dict(skin=('olive', 2), keratin=('basalt', 1), nose=('basalt', 1), mouth=('flesh', 2), inner=('flesh', 2),
                   pad=('basalt', 1), rim=('olive', 2), sclera=('olive', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('basalt', 2), scar=('hide', 3))
PROOF = dict(base=('olive', 3), belly=('straw', 3), pattern=('basalt', 1), accent=('coral', 4), eye=('brass', 4))
SHADE = dict(counter=0.9, legs=0.5, tail=0.4, ao=1.2, ears=0.0)


def build():
    B = Beast('varanid')
    S = B.S
    tailtip, tailroot = V(0, 0.06, -1.8), V(0, 0.33, -0.55)
    rump, loin, chest = V(0, 0.36, -0.45), V(0, 0.38, -0.05), V(0, 0.38, 0.32)
    nb, poll, nose = V(0, 0.4, 0.48), V(0, 0.47, 0.76), V(0, 0.41, 1.0)
    tail = [tailroot, V(0, 0.25, -0.95), V(0, 0.15, -1.35), tailtip]
    B.axis = [tailtip, tail[2], tail[1], tailroot, rump, loin, chest, nb, V(0, 0.44, 0.62), poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 0.42, -0.45), V(0, 0.44, -0.05), V(0, 0.44, 0.32)], [0.07, 0.08, 0.075], k=0.06)    # spine
    S.ell(V(0, 0.34, -0.07), (0.17, 0.12, 0.45), k=0.07)                                               # belly: broad, flattened
    S.ell(V(0, 0.35, 0.3), (0.13, 0.12, 0.17), k=0.06)                                                 # chest
    S.ell(V(0, 0.35, -0.45), (0.13, 0.11, 0.13), k=0.05)                                               # pelvis
    B.mass(V(0.09, 0.4, 0.3), V(0.15, 0.33, 0.3), 0.055, 0.065, up=(0, 0, 1), k=0.04, both=True)      # shoulders
    B.mass(V(0.09, 0.38, -0.45), V(0.16, 0.32, -0.45), 0.065, 0.075, up=(0, 0, 1), k=0.04, both=True)  # hips
    S.chain([V(0, 0.4, 0.42), V(0, 0.44, 0.6), V(0, 0.47, 0.74)], [0.085, 0.072, 0.062], k=0.05)      # neck
    S.chain(tail, [0.085, 0.058, 0.034, 0.01], k=0.04)
    S.ell_ab(V(0, 0.33, -0.6), V(0, 0.18, -1.3), 0.045, 0.07, up=(0, 1, 0), k=0.03)                  # the tail deep, keeled
    skull(B, poll, nose,
          cranium=dict(w=0.05, h=0.042, l=0.07, at=0.2, u=0.004),
          muzzle=dict(w0=0.044, h0=0.038, w1=0.026, h1=0.02, at0=0.38, u0=-0.004, u1=-0.006),
          jaw=dict(drop=0.034, w=0.045, r0=0.014, r1=0.01, angle_at=0.12, chin_at=0.95, chin_drop=0.4),
          eye=dict(at=0.36, up=0.026, out=0.042, r=0.0095, fwd=0.25, pupil='round', canthus=20, upper=32, lower=38, open=0.9),
          nose_pad=dict(at=0.9, u=0.006, w=0.008, h=0.008, l=0.006),
          brow=0.5, cheek=0.35, k=0.015)
    hd = B.marks['head']
    B.marks['mouth'] = hd['A'](0.92, -0.02)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 0.45, -0.1)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.1, 0.36, 0.32), V(0.2, 0.3, 0.29), V(0.23, 0.11, 0.35), V(0.24, 0.025, 0.39), V(0.25, 0.0, 0.46)],
                [0.05, 0.038, 0.028, 0.02, 0.018], 'paw', emerge=0.55, end=V(0.24, 0.026, 0.4))
    hind = Limb('hind', [V(0.1, 0.35, -0.45), V(0.22, 0.3, -0.39), V(0.25, 0.1, -0.5), V(0.26, 0.025, -0.47), V(0.28, 0.0, -0.4)],
                [0.06, 0.044, 0.03, 0.022, 0.02], 'paw', emerge=0.55, end=V(0.26, 0.026, -0.46))
    B.limb('f', fore)
    B.limb('h', hind)
    B.params.update(sock_w=1.0)
    return B


def _spikes(F, r0, r1, length):
    """a crest of keratin spikes down the dorsal midline (an iguana's), tallest over the nape"""
    T, P, N, W = F.T, F.info['Pc'], F.info['Nc'], F.info['W']
    cells = []
    for r in range(r0, r1 + 1):
        a = (r - r0) / max(1, r1 - r0)
        cells.append((r, 0, 0.45 + 0.65 * math.sin(math.pi * min(1.0, a * 1.3)) ** 0.8))
    V_, Fc, Wo, vt, fl = PT.quills(P, N, T, W, cells, length=length, width=length * 0.45, lie=0.35, thick=0.35, curve=0.1, erect=1.0)
    p = PT.Part('spikes', V_, Fc, None, 'misc', 'back', weights=Wo, dens=1.1)
    p.vtag = WL.vtag(WL.HORN, vt)
    p.flare = fl
    return p


def _sail(F, r0, r1, height, rays):
    V_, Fc, W, vt, fl = WL.sail(F, r0, r1, height, rays)
    p = PT.Part('sail', V_, Fc, None, 'misc', 'back', weights=W, dens=1.0)
    p.vtag = WL.vtag(WL.SAIL, vt)
    p.flare = fl
    return p


def _fan(F, r0, r1, depth):
    V_, Fc, W, vt, fl = WL.dewlap(F, r0, r1, depth)
    p = PT.Part('fan', V_, Fc, None, 'misc', 'head', weights=W, dens=1.3)
    p.vtag = WL.vtag(WL.DEWLAP, vt)
    p.flare = fl * 1.4
    return p


def parts(B, F, K):
    out = []
    for i, key in enumerate(('f', 'h')):
        lb = B.limbs[key]
        V_, Fc, tags = PT.paw(lb, 1, toes=5, toe_len=0.05, toe_r=0.009, claw=0.022, spread=0.95, claw_curve=0.7, hooked=True)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % i, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    out.append(WL.opt(_sail(F, RINGS['HS0'], RINGS['FS1'], 0.42, 11), 'sail', ['sail'], at=B.marks['waist'], scale=(0.85, 1.25)))
    out.append(WL.opt(_spikes(F, RINGS['TR'] - 4, RINGS['PO'], 0.05), 'crest', ['crest'], none=['sail'], at=B.marks['neckbase'], scale=(0.8, 1.35)))
    out.append(WL.opt(_fan(F, RINGS['PO'] - 2, RINGS['EY0'] + 1, 0.1), 'wattle', ['wattle'], at=B.marks['head']['A'](0.2, -0.04), scale=(0.8, 1.35)))
    return out


def scaly_paint(T, C, cell=0.008, lid='reptile', pupil='round', iris=0.9, belly_scutes=0.012):
    """the shared hide of the scaled bases: beaded scales (each lit on its crown and dark in the seams), broad belly
    scutes in bands, the head's larger plates; returns zone, tone, glow and base_paint's masks"""
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, hair=0.004, hair_len=1.0, muzzle_at=0.92, muzzle_dark=0.0, iris=iris,
                                         pupil=pupil, iris_lift=1, lash=False, orbit=0.6, lid=lid)
    body, head = M_['body'], M_['head']
    skin = body & ~M_['eye'] & (zone != Z['mouth']) & (zone != Z['rim'])
    sc = np.where(head, cell * 1.8, np.where(T.lf >= 0, cell * 0.8, cell))
    q = T.R / sc[:, None]
    F1, F2, cid = worley(q * np.array([1.0, 1.0, 0.8]), 19)
    seam = np.clip(F2 - F1, 0, 1) < 0.14
    crown = np.clip(1 - F1 * 1.6, 0, 1)
    tone[skin] = CT.quant((cid[skin] - 0.5) * 0.7 + crown[skin] * 0.8 - seam[skin] * 1.4 - 0.2, T.dither[skin], 0.4)
    bel = skin & (T.th > 0.7) & (T.lf < 0)
    zone[bel] = Z['belly']
    if belly_scutes:
        z = T.R[:, 2]
        band = bel & (np.abs(((z / belly_scutes) % 1) - 0.5) > 0.42)
        tone[band] -= 1
    return zone, tone, glow, M_, skin


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_, skin = scaly_paint(T, C)
    head, t, u = M_['head'], M_['t'], M_['u']
    # the lips: a row of pale labial scales
    lab = skin & head & (np.abs(T.th - 0.5) < 0.06) & (t > 0.3)
    zone[lab] = Z['belly']
    # the flank ocelli: a row of pale rings each side, lit at night
    trunk = skin & ~head & (T.lf < 0) & (T.reg != RID['tail'])
    sHS0, sFS1 = CV.station(C, RINGS['HS0']), CV.station(C, RINGS['FS1'])
    pts = CT.row_points(T, trunk, sHS0, sFS1, 0.4, 8, 0.42)
    R = CT._abs_x(T.R)
    for p in pts:
        d = np.linalg.norm(R - p, axis=1)
        ring = trunk & (d > 0.011) & (d < 0.018)
        zone[ring] = Z['belly']
        tone[ring] = 1
    CT.glow_marks(T, C, zone, tone, glow, trunk, pts, radius=0.007, core=5)
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['base'])
    WL.paint_options(T, C, zone, tone, glow)
    misc = T.tag == C['TAGS'].index('misc')
    kind = np.floor(T.vt + 1e-6)
    f = T.vt - kind
    # the spikes: dark keratin, pale tips lit
    sp = misc & (kind == WL.HORN)
    zone[sp] = Z['keratin']
    tone[sp] = CT.quant(f[sp] * 1.6 - 0.6, T.dither[sp])
    glow[sp & (f > 0.85)] = 4
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """display: the throat pumps and the body flattens wide (from above it looks twice the size)"""
    T = F.T
    out = np.zeros_like(P)
    for v, role in enumerate(T.roles):
        if role[0] == 'ring':
            r, k = role[1], role[2]
            th = min(k, M - k) / (M / 2)
            if RINGS['TR'] <= r <= RINGS['NB']:
                out[v] = np.array([np.sign(P[v, 0]) * 0.02 * math.sin(math.pi * th), -0.008 * th, 0])
            elif RINGS['NB'] < r <= RINGS['CM'] and th > 0.6:
                out[v] = N[v] * 0.015
    return out
