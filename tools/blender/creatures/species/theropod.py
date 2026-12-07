"""THEROPOD (wild base): the realistic body of the procedural two-legged hunters (stalkers, frillnecks and apexes;
src/life/anatomy/real/wild.ts): a running reptile, 2.6 m with its tail, built like a raptor or a basilisk risen onto
its hind legs: the body held level over the hips, balanced by a long stiff tail, an S-curved neck, a narrow head
with forward-set eyes (golden irises) under a heavy brow ridge, the jaw lined with teeth. Short arms fold against the
chest, three hooked fingers on each hand; the legs are long and birdlike, the thigh heavy, the shank and the long
metatarsus lean, three clawed toes forward.

Optional parts (wildlib): a frill of skin on bony ribs round the neck (folded flat along the neck, flared into a
disc in display), a crest of keratin spikes down the nape and the back, a throat fan, horns swept back from the
brow, a mantle of quills. The hide is fine beaded scales in the design's colours, pale scutes beneath; at night a row
of lights runs from the jaw's angle along each flank to the tail, the frill's rim and ribs are lit threads.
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
from species import varanid as VR
from species import felid as FD

ZONE_COLORS = dict(skin=('olive', 2), keratin=('basalt', 1), nose=('basalt', 1), mouth=('flesh', 2), inner=('flesh', 2),
                   pad=('basalt', 1), rim=('olive', 2), sclera=('olive', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('basalt', 2), scar=('hide', 3))
PROOF = dict(base=('teal', 3), belly=('sand', 4), pattern=('teal', 1), accent=('coral', 4), eye=('brass', 4))
SHADE = dict(counter=1.0, legs=0.5, tail=0.5, ao=1.3, ears=0.0)


def build():
    B = Beast('theropod')
    S = B.S
    tailtip, tailroot = V(0, 0.62, -1.62), V(0, 0.98, -0.42)
    rump, loin, chest = V(0, 1.02, -0.28), V(0, 1.05, -0.04), V(0, 1.02, 0.24)
    nb, poll, nose = V(0, 1.08, 0.4), V(0, 1.4, 0.66), V(0, 1.31, 0.99)
    tail = [tailroot, V(0, 0.92, -0.82), V(0, 0.8, -1.22), tailtip]
    B.axis = [tailtip, tail[2], tail[1], tailroot, rump, loin, chest, nb, V(0, 1.24, 0.53), poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 1.1, -0.3), V(0, 1.13, -0.02), V(0, 1.1, 0.26)], [0.1, 0.11, 0.1], k=0.08)          # spine
    S.ell(V(0, 0.98, -0.02), (0.17, 0.21, 0.33), k=0.1)                                               # barrel
    S.ell(V(0, 0.94, 0.22), (0.15, 0.21, 0.18), k=0.08)                                               # chest, keeled
    S.ell(V(0, 1.0, -0.28), (0.15, 0.16, 0.18), k=0.07)                                               # pelvis
    B.mass(V(0.11, 1.02, -0.24), V(0.16, 0.7, -0.1), 0.09, 0.125, up=(0, 0, 1), k=0.07, both=True)  # the thigh's great muscles
    S.chain([V(0, 1.04, 0.33), V(0, 1.22, 0.5), V(0, 1.36, 0.62)], [0.11, 0.075, 0.064], k=0.05)      # S-curved neck
    S.chain(tail, [0.1, 0.064, 0.034, 0.01], k=0.04)
    skull(B, poll, nose,
          cranium=dict(w=0.056, h=0.062, l=0.07, at=0.25, u=0.012),
          muzzle=dict(w0=0.046, h0=0.06, w1=0.024, h1=0.034, at0=0.45, u0=-0.004, u1=-0.01),
          jaw=dict(drop=0.045, w=0.045, r0=0.017, r1=0.012, angle_at=0.18, chin_at=0.95, chin_drop=0.5),
          eye=dict(at=0.32, up=0.03, out=0.045, r=0.014, fwd=0.55, pupil='round', canthus=25, upper=30, lower=34, open=0.95),
          nose_pad=dict(at=0.93, u=0.012, w=0.01, h=0.008, l=0.006),
          brow=0.75, cheek=0.5, k=0.015)
    hd = B.marks['head']
    B.marks['mouth'] = hd['A'](0.9, -0.03)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 1.16, -0.04)
    B.marks['pivots'] = []
    arm = Limb('arm', [V(0.1, 0.92, 0.28), V(0.15, 0.8, 0.2), V(0.13, 0.72, 0.34), V(0.12, 0.69, 0.39), V(0.12, 0.66, 0.43)],
               [0.038, 0.028, 0.02, 0.016, 0.013], 'hand', emerge=0.6, end=V(0.12, 0.69, 0.4), role='arm')
    leg = Limb('leg', [V(0.12, 0.95, -0.2), V(0.17, 0.62, -0.04), V(0.15, 0.3, -0.3), V(0.15, 0.06, -0.16), V(0.15, 0.0, -0.02)],
               [0.1, 0.066, 0.038, 0.03, 0.026], 'paw', emerge=0.7, end=V(0.15, 0.065, -0.17))
    B.limb('f', arm)
    B.limb('h', leg)
    for s in (1, -1):
        h = 'limb:h' + ('l' if s > 0 else 'r')
        S.ell_ab(V(0.17 * s, 0.6, -0.06), V(0.155 * s, 0.38, -0.24), 0.045, 0.055, up=(0, 0, 1), k=0.03, group=h)   # the drumstick
    B.params.update(sock_w=1.0)
    return B


def _hand(B):
    """three hooked fingers on the +X hand, curled in toward the chest"""
    lb = B.limbs['f']
    J3, end = lb.J[3], lb.J[4]
    fwd = nrm(end - J3)
    up = nrm(np.cross(fwd, np.array([1.0, 0, 0])))
    if up[1] < 0:
        up = -up
    side = nrm(np.cross(up, fwd))
    items, tags = [], []
    for i, (a, ln) in enumerate(((-0.35, 0.045), (0.0, 0.06), (0.35, 0.05))):
        d = nrm(fwd + side * a * 0.6 - up * 0.25)
        base = J3 + side * a * 0.02
        V_, F_ = PT.digit(base, d, up, ln, 0.009, 0.006, droop=0.35, flat=0.2)
        items.append((V_, F_))
        tags += [0.0] * len(V_)
        tip = base + d * ln * 0.9 - up * ln * 0.18
        V_, F_ = PT.nail(tip, nrm(d - up * 0.6), up, 0.03, 0.009, 0.008, curve=0.9, hooked=True)
        items.append((V_, F_))
        tags += [1.0] * len(V_)
    V_, F_ = PT.merge(items)
    return V_, F_, np.array(tags)


def parts(B, F, K):
    out = []
    P, N, W, T = F.info['Pc'], F.info['Nc'], F.info['W'], F.T
    V_, Fc, tags = _hand(B)
    p = PT.Part('handl', V_, Fc, 'hand1', 'foot', 'fore')
    p.vtag = tags
    out += [p, p.mirrored('handr')]
    lb = B.limbs['h']
    V_, Fc, tags = PT.paw(lb, 1, toes=3, toe_len=0.1, toe_r=0.016, claw=0.04, spread=0.6, heel=False, claw_curve=0.8, hooked=True)
    p = PT.Part('foothl', V_, Fc, 'foot11', 'foot', 'hind')
    p.vtag = tags
    out += [p, p.mirrored('foothr')]
    hd = B.marks['head']
    out.append(WL.opt(FD._frill(F, RINGS['PO'] - 1, 0.34), 'frill', ['frill'], at=hd['poll'], scale=(0.8, 1.3)))
    out.append(WL.opt(VR._spikes(F, RINGS['TR'] - 3, RINGS['PO'], 0.06), 'crest', ['crest'], at=B.marks['neckbase'], scale=(0.8, 1.35)))
    out.append(WL.opt(VR._fan(F, RINGS['PO'] - 3, RINGS['PO'] + 2, 0.12), 'wattle', ['wattle'], none=['frill'], at=hd['A'](0.0, -0.05), scale=(0.8, 1.35)))
    out.append(WL.opt(FD._quills(F, RINGS['HS0'], RINGS['FS1'] + 1, 0.26), 'quills', ['quills'], at=B.marks['waist'], scale=(0.8, 1.25)))
    f, u, o = CV._crown_frame(B)
    hc = hd['A'](0.24, 0.05, 0.03)
    out += CV._head_part('horn', WL.horns(hc, f, u, o, 0.22, 0.018, 'scimitar'), WL.HORN, 'horns', ['horns'], hc, scale=(0.8, 1.35))
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_, skin = VR.scaly_paint(T, C, cell=0.007)
    head, t, u = M_['head'], M_['t'], M_['u']
    # the lips: pale labial scales along the jaw line; the brow ridge darker
    lab = skin & head & (np.abs(T.th - 0.5) < 0.03) & (t > 0.35)
    zone[lab] = Z['belly']
    # at night: a row of lights from the jaw's angle along each flank to the tail
    trunk = skin & ~head & (T.lf < 0)
    sTR, sNB = CV.station(C, RINGS['TR']), CV.station(C, RINGS['NB'])
    pts = CT.row_points(T, trunk, 0.12, sNB + 0.06, 0.46, 16, 0.42)
    CT.glow_marks(T, C, zone, tone, glow, trunk, pts, radius=0.0065, core=5)
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['base'])
    WL.paint_options(T, C, zone, tone, glow)
    misc = T.tag == C['TAGS'].index('misc')
    kind = np.floor(T.vt + 1e-6)
    f = T.vt - kind
    sp = misc & (kind == WL.HORN) & (T.R[:, 1] < 1.3)
    hornm = misc & (kind == WL.HORN)
    zone[hornm] = Z['keratin']
    tone[hornm] = CT.quant(f[hornm] * 1.6 - 0.6, T.dither[hornm])
    glow[hornm & (f > 0.86)] = 4
    # the frill: ribs as dark lines fanning from the neck, an eyespot on each side (a ring round a dark centre)
    fr = misc & (kind == WL.FRILL)
    if fr.any():
        ang = np.arctan2(T.R[:, 1] - 1.25, T.R[:, 0])
        rib = fr & (np.abs(np.sin(ang * 11.0)) < 0.12) & (f > 0.08)
        zone[rib] = Z['pattern']
        glow[rib & (f > 0.5)] = np.maximum(glow[rib & (f > 0.5)], 2)
        eye_ = fr & (np.abs(f - 0.6) < 0.12) & (np.abs(np.abs(T.R[:, 0]) - 0.16) < 0.06)
        zone[eye_] = Z['belly']
        zone[eye_ & (np.abs(f - 0.6) < 0.05)] = Z['dark']
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """display: the throat swells and the neck's skin stands"""
    T = F.T
    out = np.zeros_like(P)
    for v, role in enumerate(T.roles):
        if role[0] == 'ring' and RINGS['NB'] <= role[1] <= RINGS['PO'] + 2:
            th = min(role[2], M - role[2]) / (M / 2)
            out[v] = N[v] * 0.012 * th
    return out
