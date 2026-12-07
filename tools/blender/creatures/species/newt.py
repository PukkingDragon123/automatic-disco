"""NEWT (wild base): the realistic body of the procedural newts and axolotls (src/life/anatomy/real/wild.ts): a big
salamander, 0.85 m with its tail: a long slender body with the costal grooves down its flanks, four short sprawling
legs with spread toes, a broad flat head with small lidless eyes and a wide mouth, a long tail flattened side to side
into a paddle with a fin along its top and bottom edges.

Optional parts: three pairs of feathery external gills behind the jaw (the axolotl's), and a breeding crest, a wavy
fin of skin from the nape down the back to the tail. The skin is smooth and wet in the design's colours, the belly
pale or fire-bright. At night a row of photophores runs either side of the fin's base, the gills' filaments glow at
their tips and the crest's rim is a lit thread.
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
from species import frog as FR

ZONE_COLORS = dict(skin=('flesh', 3), keratin=('basalt', 1), nose=('basalt', 1), mouth=('flesh', 3), inner=('flesh', 3),
                   pad=('flesh', 4), rim=('basalt', 1), sclera=('basalt', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('basalt', 1), scar=('hide', 3))
PROOF = dict(base=('olive', 2), belly=('rust', 5), pattern=('ochre', 5), accent=('coral', 4), eye=('brass', 4))
SHADE = dict(counter=0.8, legs=0.3, tail=0.3, ao=1.3, ears=0.0)
GILLS = [(0.06, 0.012, 0.035, 0.07, 0.75), (0.0, 0.0, 0.04, 0.064, 0.3), (-0.06, -0.01, 0.038, 0.055, -0.15)]


def build():
    B = Beast('newt')
    S = B.S
    tailtip, tailroot = V(0, 0.06, -0.62), V(0, 0.09, -0.22)
    rump, loin, chest = V(0, 0.095, -0.17), V(0, 0.1, -0.01), V(0, 0.095, 0.14)
    nb, poll, nose = V(0, 0.092, 0.2), V(0, 0.096, 0.245), V(0, 0.078, 0.37)
    B.axis = [tailtip, V(0, 0.074, -0.42), tailroot, rump, loin, chest, nb, poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 0.095, -0.19), V(0, 0.1, -0.01), V(0, 0.095, 0.17)], [0.04, 0.045, 0.042], k=0.02)
    S.ell(V(0, 0.084, -0.01), (0.054, 0.038, 0.2), k=0.02)
    S.chain([V(0, 0.095, 0.17), V(0, 0.095, 0.23)], [0.042, 0.04], k=0.02)
    S.chain([tailroot, V(0, 0.074, -0.42), tailtip], [0.034, 0.02, 0.005], k=0.015)
    S.ell_ab(V(0, 0.088, -0.24), V(0, 0.068, -0.56), 0.015, 0.032, up=(0, 1, 0), k=0.015)          # the tail flattened
    B.mass(V(0.03, 0.09, 0.13), V(0.05, 0.075, 0.13), 0.02, 0.02, up=(0, 0, 1), k=0.015, both=True)
    B.mass(V(0.03, 0.09, -0.17), V(0.055, 0.075, -0.17), 0.022, 0.022, up=(0, 0, 1), k=0.015, both=True)
    skull(B, poll, nose,
          cranium=dict(w=0.045, h=0.023, l=0.038, at=0.2, u=0.0),
          muzzle=dict(w0=0.045, h0=0.021, w1=0.028, h1=0.012, at0=0.4, u0=-0.002, u1=-0.003),
          jaw=dict(drop=0.021, w=0.045, r0=0.01, r1=0.008, angle_at=0.12, chin_at=0.95, chin_drop=0.4),
          eye=dict(at=0.4, up=0.017, out=0.028, r=0.0075, fwd=0.35, tilt=0.3, pupil='round', canthus=15, upper=38, lower=34, open=0.9),
          nose_pad=dict(at=0.97, u=-0.001, w=0.016, h=0.006, l=0.006),
          brow=0.1, cheek=0.3, k=0.008)
    hd = B.marks['head']
    for s in (1, -1):
        S.ell_ab(hd['A'](0.08, 0.008, 0.033 * s), hd['A'](-0.06, -0.008, 0.035 * s), 0.009, 0.011, up=(0, 1, 0), k=0.008)
    B.marks['mouth'] = hd['A'](0.92, -0.013)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 0.105, -0.02)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.04, 0.08, 0.14), V(0.085, 0.058, 0.128), V(0.095, 0.02, 0.152), V(0.1, 0.006, 0.164), V(0.104, 0.0, 0.184)],
                [0.018, 0.013, 0.0095, 0.007, 0.006], 'paw', emerge=0.6, end=V(0.1, 0.0065, 0.166))
    hind = Limb('hind', [V(0.04, 0.08, -0.17), V(0.088, 0.058, -0.142), V(0.1, 0.02, -0.172), V(0.104, 0.006, -0.158), V(0.11, 0.0, -0.138)],
                [0.02, 0.014, 0.0105, 0.0075, 0.0065], 'paw', emerge=0.6, end=V(0.104, 0.0065, -0.156))
    B.limb('f', fore)
    B.limb('h', hind)
    B.params.update(sock_w=1.0)
    return B


def _fin(F, r0, r1, h0, back=False):
    """a fin of skin on the dorsal midline from ring r0 to r1 (and, for the tail, round under its tip along the ventral
    edge): `h0` tall at its highest, wavy along its edge; in display it rises"""
    T, P, N, W = F.T, F.info['Pc'], F.info['Nc'], F.info['W']
    rows = [(r, 0) for r in range(r0, r1 + 1)]
    if back:
        rows = [(r, M // 2) for r in range(RINGS['TR'] - 1, 0, -1)] + [(r, 0) for r in range(1, r1 + 1)]
    V_, F_, Wo, vt, fl = [], [], [], [], []
    prev = None
    nr = len(rows)
    for i, (r, k) in enumerate(rows):
        v = T.index.get(('ring', r, k))
        if v is None:
            prev = None
            continue
        a = i / max(1, nr - 1)
        h = h0 * math.sin(math.pi * (0.06 + 0.88 * a)) ** 0.6 * (1 + 0.16 * math.sin(i * 1.9))
        if back and k == M // 2:
            h *= 0.7
        n = nrm(N[v])
        j = len(V_)
        for q, t in ((P[v] - n * 0.002, 0.0), (P[v] + n * h * 0.5, 0.5), (P[v] + n * h, 1.0)):
            V_.append(q)
            vt.append(t)
            fl.append(n * h * 0.5 * t)
            Wo.append(W[v])
        if prev is not None:
            for b in range(2):
                F_.append((prev + b, j + b, j + b + 1, prev + b + 1))
        prev = j
    n = len(V_)
    V2 = [v + np.array([0.0012, 0, 0]) for v in V_]
    V1 = [v - np.array([0.0012, 0, 0]) for v in V_]
    F2 = [tuple(reversed([x + n for x in q])) for q in F_]
    return np.array(V1 + V2), F_ + F2, Wo + Wo, np.array(vt + vt), np.array(fl + fl)


def _gill(B, at, up_, out, L, sweep):
    """one external gill (+X side): a tapering stalk sweeping back from behind the jaw, fringed both sides with
    feathery filaments; the display stands it up and fans it"""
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
        r = 0.004 * (1 - t) + 0.0012
        prof.append(PT.ellipse(r, r * 0.7, 6))
    V_, F_ = PT.loft(path, prof, up=up, cap0=False, cap1=True)
    fl = [pe[min(i // 6, n - 1)] - path[min(i // 6, n - 1)] for i in range(len(V_))]
    vt = [0.3] * len(V_)
    V_, F_ = list(V_), list(F_)
    w = nrm(np.cross(d, up))
    we = nrm(np.cross(de, up))
    for i in range(1, n):
        t = i / (n - 1)
        fl_len = L * (0.25 * math.sin(math.pi * (0.15 + 0.8 * t)) + 0.05)
        for sg in (1, -1):
            a, b = path[i] - d * L * 0.06, path[i] + d * L * 0.03
            tip = path[i] + (w * sg * 0.8 - up * 0.45 + d * 0.3) * fl_len
            ae, be, tipe = pe[i] - de * L * 0.06, pe[i] + de * L * 0.03, pe[i] + (we * sg * 0.8 + up * 0.2 + de * 0.3) * fl_len
            j = len(V_)
            nb_ = nrm(np.cross(b - a, tip - a)) * 0.0006
            V_ += [a + nb_, b + nb_, tip + nb_, a - nb_, b - nb_, tip - nb_]
            fl += [ae - a, be - b, tipe - tip] * 2
            vt += [0.6, 0.6, 1.0] * 2
            F_ += [(j, j + 1, j + 2), (j + 5, j + 4, j + 3)]
    return np.array(V_), F_, np.array(vt), np.array(fl)


def parts(B, F, K):
    out = []
    V_, Fc, Wo, vt, fl = _fin(F, 1, RINGS['TR'] + 2, 0.028, back=True)
    fin = PT.Part('fin', V_, Fc, None, 'misc', 'tail', weights=Wo, dens=1.2)
    fin.vtag = WL.vtag(WL.SAIL, vt * 0.9)
    fin.flare = fl
    out.append(fin)
    V_, Fc, Wo, vt, fl = _fin(F, RINGS['TR'] + 2, RINGS['NB'] + 2, 0.022)
    cr = PT.Part('crest', V_, Fc, None, 'misc', 'back', weights=Wo, dens=1.2)
    cr.vtag = WL.vtag(WL.FRILL, vt)
    cr.flare = fl
    out.append(WL.opt(cr, 'crest', ['crest'], at=B.marks['waist'], scale=(0.8, 1.35)))
    hd = B.marks['head']
    for i, g in enumerate(GILLS):
        V_, Fc, vt, fl = _gill(B, *g)
        p = PT.Part('gill%dl' % i, V_, Fc, 'head', 'misc', 'head', dens=1.5)
        p.vtag = WL.vtag(WL.GILL, vt)
        p.flare = fl
        WL.opt(p, 'gills', ['gills'], at=hd['A'](0.0, 0.0, 0.04), scale=(0.85, 1.3))
        out += [p, p.mirrored('gill%dr' % i)]
    for i, (key, toes) in enumerate((('f', 4), ('h', 5))):
        lb = B.limbs[key]
        V_, Fc, tags = PT.paw(lb, 1, toes=toes, toe_len=0.016, toe_r=0.0028, claw=0.0, spread=1.1, heel=False)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % i, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_, skin = FR.amphib_paint(T, C, iris=0.92, pupil='round')
    head, t, u = M_['head'], M_['t'], M_['u']
    # the costal grooves: faint folds down the flanks between the legs
    zf, zh_ = B.limbs['f'].J[0][2], B.limbs['h'].J[0][2]
    cg = skin & ~head & (np.abs(np.sin(T.R[:, 2] * 2 * np.pi / 0.022)) < 0.14) & (T.th > 0.3) & (T.th < 0.68) & (T.R[:, 2] > zh_ + 0.03) & (T.R[:, 2] < zf - 0.03)
    tone[cg] -= 1
    # the lip line
    lip = skin & head & (np.abs(T.th - 0.5) < 0.012) & (t > 0.25)
    zone[lip] = Z['dark']
    # a row of photophores either side of the fins' base from the nape to the tail's end
    dors = skin & ~head & (T.th < 0.4)
    CT.glow_marks(T, C, zone, tone, glow, dors, CT.row_points(T, dors, 0.04, CV.station(C, RINGS['NB']), 0.16, 16, 0.2), radius=0.0032, core=5)
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['base'])
    WL.paint_options(T, C, zone, tone, glow)
    misc = T.tag == C['TAGS'].index('misc')
    kind = np.floor(T.vt + 1e-6)
    f = T.vt - kind
    # the tail fin: the skin's own colour, thinning paler to a lit edge
    fin = misc & (kind == WL.SAIL)
    zone[fin] = Z['base']
    tone[fin] = CT.quant(f[fin] * 1.4 - 0.3 + (vnoise(T.R * 300, 3)[fin] - 0.5) * 0.6, T.dither[fin])
    glow[fin] = np.where(f[fin] > 0.84, 3, 0)
    return zone, tone, glow


def flare(B, F, P, N, disp):
    return np.zeros_like(P)
