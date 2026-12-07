"""FELID (wild base): the realistic body of the procedural lions, apexes and four-legged stalkers
(src/life/anatomy/real/wild.ts): a great cat's frame, 1.1 m at the shoulder and two metres to the rump, with a long
tail: a deep chest and a tucked waist, the shoulder blades riding high, heavy forelegs, a short round skull with a
short muzzle, forward eyes (vertical pupils), whisker pads, rounded ears; it walks digitigrade on soft padded paws with
the claws sheathed.

Optional parts (wildlib): a lion's mane framing the head and the throat, a tail tuft, horns swept back off the brow,
a neck frill, a mantle of quills over the back and a dorsal crest. The coat is the design's: short hair along the lie,
countershaded, the pattern's rosettes or stripes over it, the muzzle and throat pale, a dark tear line from each eye
and the backs of the ears dark with a pale spot (a tiger's ocelli). At night two rows of lights run down the spine to
the tail, the whisker pads' follicles glow and the tail's tip is lit.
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

ZONE_COLORS = dict(skin=('basalt', 1), keratin=('bone', 3), nose=('hide', 2), mouth=('flesh', 1), inner=('hide', 3),
                   pad=('basalt', 1), rim=('basalt', 0), sclera=('fur', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('basalt', 2), scar=('hide', 3))
SHADE = dict(counter=1.0, legs=0.35, tail=0.5, ao=1.4, ears=0.6)
PROOF = dict(base=('ochre', 4), belly=('bone', 5), pattern=('fur', 1), accent=('glowTeal', 3), eye=('brass', 4))


def build():
    B = Beast('felid')
    S = B.S
    tailtip, tailroot = V(0, 0.32, -1.98), V(0, 0.9, -0.86)
    rump, loin, chest = V(0, 0.93, -0.7), V(0, 0.97, -0.2), V(0, 1.0, 0.35)
    nb, poll, nose = V(0, 1.05, 0.62), V(0, 1.12, 0.84), V(0, 1.01, 1.12)
    tail = [tailroot, V(0, 0.72, -1.08), V(0, 0.48, -1.42), V(0, 0.34, -1.72), tailtip]
    B.axis = [tailtip, tail[3], tail[2], tail[1], tailroot, rump, loin, chest, nb, poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 1.07, -0.7), V(0, 1.08, -0.2), V(0, 1.15, 0.38)], [0.1, 0.11, 0.13], k=0.09)          # spine
    S.ell(V(0, 0.88, -0.2), (0.24, 0.26, 0.5), k=0.12)                                                   # belly, tucked
    S.ell(V(0, 0.86, 0.38), (0.27, 0.34, 0.3), k=0.1)                                                    # deep chest
    S.ell(V(0, 0.9, -0.7), (0.23, 0.23, 0.2), k=0.08)                                                    # pelvis
    B.mass(V(0.2, 1.14, 0.4), V(0.27, 0.7, 0.33), 0.14, 0.18, up=(0, 0, 1), k=0.08, both=True)          # shoulders
    B.mass(V(0.18, 1.0, -0.73), V(0.26, 0.6, -0.56), 0.15, 0.19, up=(0, 0, 1), k=0.08, both=True)      # haunches
    S.chain([V(0, 1.0, 0.5), V(0, 1.06, 0.68), V(0, 1.11, 0.82)], [0.24, 0.2, 0.16], k=0.07)              # neck
    S.chain(tail, [0.07, 0.05, 0.04, 0.034, 0.028], k=0.03)
    skull(B, poll, nose,
          cranium=dict(w=0.12, h=0.118, l=0.12, at=0.3, u=0.036),
          muzzle=dict(w0=0.108, h0=0.1, w1=0.09, h1=0.082, at0=0.56, u0=-0.012, u1=-0.022),
          jaw=dict(drop=0.085, w=0.08, r0=0.03, r1=0.024, angle_at=0.24, chin_at=0.92, chin_drop=0.65),
          eye=dict(at=0.47, up=0.05, out=0.078, r=0.02, fwd=0.7, pupil='v', canthus=30, upper=32, lower=28, open=1.0, seat=0.35),
          ear=dict(at=0.16, up=0.09, out=0.072),
          nose_pad=dict(at=0.975, u=-0.004, w=0.032, h=0.022, l=0.012),
          brow=0.95, cheek=1.0, k=0.025)
    hd = B.marks['head']
    for s in (1, -1):
        S.ell(hd['A'](0.86, -0.025, 0.035 * s), (0.032, 0.03, 0.04), k=0.02)                       # whisker pads
    B.marks['mouth'] = hd['A'](0.86, -0.06)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 1.02, -0.35)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.24, 0.88, 0.4), V(0.27, 0.55, 0.26), V(0.25, 0.14, 0.42), V(0.25, 0.06, 0.46), V(0.25, 0.0, 0.56)],
                [0.15, 0.115, 0.075, 0.068, 0.064], 'paw', emerge=0.68, end=V(0.25, 0.065, 0.47))
    hind = Limb('hind', [V(0.21, 0.9, -0.7), V(0.26, 0.56, -0.5), V(0.24, 0.3, -0.82), V(0.24, 0.06, -0.74), V(0.24, 0.0, -0.64)],
                [0.16, 0.115, 0.068, 0.062, 0.058], 'paw', emerge=0.72, end=V(0.24, 0.065, -0.75))
    B.limb('f', fore)
    B.limb('h', hind)
    for s in (1, -1):
        g = 'limb:f' + ('l' if s > 0 else 'r')
        S.ell_ab(V(0.27 * s, 0.55, 0.27), V(0.255 * s, 0.25, 0.38), 0.085, 0.095, up=(0, 0, 1), k=0.04, group=g)   # forearm
    B.params.update(sock_w=1.0)
    return B


def _mane(F):
    """a lion's mane: long hair from the brow and the cheeks over the crown, the nape, the throat and the chest to the
    shoulders, framing the face; deepest at the throat and the nape, tapering to nothing on the shoulders. A shell of
    lumped hair with locks standing out of it (the ragged silhouette a real mane has)"""
    r0, r1 = RINGS['FS1'], RINGS['PO'] + 2
    T = F.T

    def sel(r, k, th):
        # the ruff frames the face down the cheeks and under the jaw, never over the forehead
        return r0 - 1 <= r <= RINGS['PO'] + 1 or (r <= r1 + 1 and th > 0.2)

    def thick(r, k, th):
        if r < r0 or r > r1:
            return 0.0
        if r <= RINGS['PO']:
            a = (r - r0) / (RINGS['PO'] - r0)
            return 0.09 * math.sin(math.pi * (0.15 + 0.85 * min(1.0, a * 1.1))) ** 0.6 * (0.8 + 0.4 * th) + 0.02
        # the ruff round the face: on the crown behind the brow and down the cheeks, none on the forehead's front
        a = (r - RINGS['PO']) / (r1 - RINGS['PO'])
        return (0.05 * (1 - a) + 0.012) * float(np.clip((th - 0.2) / 0.25, 0, 1))

    V_, Fc, Wo, vt, fl = WL.shell(F, sel, thick, lumps=0.9, cell=0.03, seed=13, with_flare=True)
    # the locks: blades of hair rooted on the shell's surface, lying back and down
    P, N, W = F.info['Pc'], F.info['Nc'], F.info['W']
    lift = np.zeros(T.n)
    cells = []
    for v, role in enumerate(T.roles):
        if role[0] == 'ring' and r0 <= role[1] <= r1:
            r, k = role[1], role[2]
            kk = k if k <= M // 2 else k - M
            th = abs(kk) / (M / 2)
            lift[v] = thick(r, kk, th) * 0.85
            # locks grow only from the mane itself (never from the bare forehead the ruff leaves open)
            if (r + k) % 2 == 0 and sel(r, kk, th) and lift[v] > 0.012:
                cells.append((r, k, 0.6 + 0.6 * lift[v] / 0.11))
    P2 = P + N * lift[:, None]
    lv, lf_, lw, lvt, lfl = PT.quills(P2, N, T, W, cells, length=0.09, width=0.065, lie=0.86, thick=0.18, curve=0.4, erect=0.6)
    n0 = len(V_)
    V_ = np.concatenate([V_, lv])
    Fc = list(Fc) + [tuple(x + n0 for x in f) for f in lf_]
    Wo = list(Wo) + list(lw)
    vt = np.concatenate([vt * 0.7, 0.55 + lvt * 0.45])
    fl = np.concatenate([fl, lfl * 0.5])
    p = PT.Part('mane', V_, Fc, None, 'misc', 'neck', weights=Wo, dens=1.2)
    p.vtag = WL.vtag(WL.MANE, vt)
    p.flare = fl * 0.6
    return p


def _quills(F, r0, r1, length):
    T, P, N, W = F.T, F.info['Pc'], F.info['Nc'], F.info['W']
    cells = []
    for r in range(r0, r1 + 1):
        a = (r - r0) / max(1, r1 - r0)
        sc = 0.5 + 0.6 * math.sin(math.pi * a)
        for k in (0, 1, 2, 3, M - 1, M - 2, M - 3):
            if (r + k) % 2:
                continue
            cells.append((r, k, sc * (1.0 - 0.12 * min(k, M - k))))
    V_, Fc, Wo, vt, fl = PT.quills(P, N, T, W, cells, length=length, width=0.014, lie=0.84, thick=0.6, curve=0.12, erect=0.85)
    p = PT.Part('quills', V_, Fc, None, 'misc', 'back', weights=Wo, dens=1.1)
    p.vtag = WL.vtag(WL.QUILL, vt)
    p.flare = fl
    return p


def _frill(F, ring, radius):
    V_, Fc, W, vt, fl = WL.frill(F, ring, radius, k0=-(M // 2) + 5, k1=(M // 2) - 5, fold=0.95)
    p = PT.Part('frill', V_, Fc, None, 'misc', 'neck', weights=W, dens=1.2)
    p.vtag = WL.vtag(WL.FRILL, vt)
    p.flare = fl
    return p


def parts(B, F, K):
    out = []
    hd = B.marks['head']
    root = B.marks['ear']['root']
    od = nrm(np.array([0.55, 0.85, -0.12]))
    V_, Fc, vt = PT.ear_leaf(root, od, np.array([0.3, 0.2, 1.0]), 0.08, 0.078, 0.017, cup=0.75, curl=0.18, tip=0.9, n=8, m=14)
    ear = PT.Part('earl', V_, Fc, 'ear1', 'ear', 'head')
    ear.vtag = vt
    out += [ear, ear.mirrored('earr')]
    for i, key in enumerate(('f', 'h')):
        lb = B.limbs[key]
        V_, Fc, tags = PT.paw(lb, 1, toes=4, toe_len=0.04, toe_r=0.026, claw=0.018, spread=0.5, claw_curve=0.7, hooked=True)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % i, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    f, u, o = CV._crown_frame(B)
    hc = hd['A'](0.24, 0.07, 0.045)
    out += CV._head_part('horn', WL.horns(hc, f, u, o, 0.34, 0.022, 'scimitar'), WL.HORN, 'horns', ['horns'], hc, scale=(0.8, 1.3))
    out.append(WL.opt(_mane(F), 'mane', ['mane'], at=B.marks['neckbase'], scale=(0.85, 1.25)))
    out.append(WL.opt(CV._brush(F, 0.09), 'tail_brush', ['tail_brush'], at=F.info['Pc'][F.T.index[('tailtip',)]], scale=(0.8, 1.3)))
    out.append(WL.opt(_frill(F, RINGS['PO'] - 1, 0.3), 'frill', ['frill'], at=hd['poll'], scale=(0.8, 1.25)))
    out.append(WL.opt(_quills(F, RINGS['HS0'], RINGS['FS1'] + 1, 0.3), 'quills', ['quills'], at=B.marks['waist'], scale=(0.8, 1.25)))
    out.append(WL.opt(CV.crest(F, RINGS['HS1'], RINGS['PO'] - 1, 0.045, peak=RINGS['FS1'], wide=2), 'crest', ['crest'], none=['mane', 'quills'], at=B.marks['neckbase'], scale=(0.8, 1.3)))
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, hair=0.0045, hair_len=6.0, muzzle_at=0.7, muzzle_dark=0.0, iris=0.95,
                                         pupil='v', iris_lift=1, lash=False, orbit=0.8, lid='mammal')
    body, head, t, u, x, e, hd = M_['body'], M_['head'], M_['t'], M_['u'], M_['x'], M_['e'], M_['hd']
    coat_ = body & ~M_['eye'] & (zone != Z['mouth']) & (zone != Z['rim'])
    # the face: the muzzle, the chin and the throat pale; the nose leather; the whisker pads' rows of dark follicles
    muz = coat_ & head & (t > 0.78) & (u < -0.018)
    zone[muz] = Z['belly']
    nos = coat_ & head & (t > 0.958) & (u > -0.03) & (u < 0.02)
    zone[nos] = Z['nose']
    tone[nos] = CT.quant((vnoise(T.R / 0.0025, 9)[nos] - 0.5) * 1.2, T.dither[nos])
    lipline = coat_ & head & (T.reg == RID['jaw']) & (t > 0.6)
    zone[lipline] = Z['belly']
    fol = np.zeros(T.n, bool)
    pts = []
    for row, du in enumerate((-0.012, -0.022, -0.032)):
        for j in range(5):
            pts.append(hd['A'](0.8 + j * 0.028, du, 0.0))
    R = CT._abs_x(T.R)
    pad = coat_ & head & (t > 0.76) & (t < 0.95) & (u < -0.005)
    for p in pts:
        q = CT.snap(T, pad, [p])
        if len(q):
            fol |= pad & (np.linalg.norm(R - q[0], axis=1) < 0.0028)
    zone[fol] = Z['dark']
    glow[fol] = np.maximum(glow[fol], 3)
    # the tear line: a dark stripe from the eye's inner corner down beside the muzzle
    a = e['c'] + hd['f'] * e['r'] * 0.9 - hd['up'] * e['r'] * 0.5
    b = e['c'] + hd['f'] * e['r'] * 3.2 - hd['up'] * e['r'] * 2.8
    ab = b - a
    q = np.clip(((R - a) @ ab) / (ab @ ab), 0, 1)
    tear = coat_ & head & (np.linalg.norm(R - (a + np.outer(q, ab)), axis=1) < e['r'] * (0.28 - 0.12 * q)) & (zone != Z['nose'])
    zone[tear] = Z['pattern']
    # the throat and the belly pale (base_paint's belly zone already), the tail's tip dark
    tl = coat_ & (T.reg == RID['tail']) & (T.s < 0.05)
    zone[tl] = Z['pattern']
    # at night: two rows of lights down the spine from the nape to the tail's root, the tail's tip lit
    trunk = coat_ & ~head & (T.lf < 0) & (T.reg != RID['tail'])
    sTR, sNB = CV.station(C, RINGS['TR']), CV.station(C, RINGS['NB'])
    CT.glow_marks(T, C, zone, tone, glow, trunk, CT.row_points(T, trunk, sTR + 0.02, sNB + 0.02, 0.1, 11, 0.12), radius=0.008, core=5)
    tipm = coat_ & (T.reg == RID['tail']) & (T.s < 0.018)
    glow[tipm] = np.maximum(glow[tipm], 4)
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['base'])
    # the ears: dark backs with a pale spot (the ocelli a tiger flashes to its cubs)
    ear = M_['ear']
    back = ear & (T.vt > 0.5)
    zone[back] = Z['pattern']
    hgt = (T.R - hd['poll']) @ hd['up']
    if back.any():
        h0, h1 = np.percentile(hgt[ear], 30), np.percentile(hgt[ear], 75)
        spot = back & (hgt > h0) & (hgt < h1) & (np.abs(T.R[:, 2] - np.median(T.R[back, 2])) < 0.02)
        zone[spot] = Z['belly']
    WL.paint_options(T, C, zone, tone, glow)
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """the threat: the hackles rise along the spine"""
    T = F.T
    out = np.zeros_like(P)
    for v, role in enumerate(T.roles):
        if role[0] == 'ring' and RINGS['HS0'] <= role[1] <= RINGS['PO']:
            th = min(role[2], M - role[2]) / (M / 2)
            out[v] = N[v] * 0.01 * max(0.0, 1 - th / 0.3)
    return out
