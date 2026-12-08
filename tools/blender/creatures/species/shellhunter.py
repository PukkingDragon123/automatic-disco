"""SHELLHUNTER: the plains apex, nearly five metres of pale muscle (a great cat's build) under a slate-blue helm over
the skull and a back-shield of overlapping bands over the shoulders; a ruff of long white fur at the throat; three
slit-pupilled eyes down each side of the helm; a long whip tail ending in a red signal fan of skin on fine rays, folded
at rest, spread wide and glowing in display (it flicks it before it charges).
"""
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS
from species import cervid as CV
from sdf import nrm

ZONE_COLORS = dict(glow=('ruby', 5), skin=('snow', 2), keratin=('slate', 1), nose=('slate', 1), mouth=('flesh', 1), inner=('flesh', 2),
                   pad=('slate', 1), rim=('slate', 0), sclera=('slate', 1), pupil=('ink', 0), dark=('slate', 0), teeth=('bone', 5),
                   horn=('slate', 3), scar=('hide', 3))
RUFF = 0.07
EXTRA_EYES = [dict(at=0.24, up=0.075, out=0.118, r=0.016), dict(at=0.14, up=0.085, out=0.115, r=0.013)]


def build():
    B = Beast('shellhunter')
    S = B.S
    tailtip, tailroot = V(0, 0.75, -3.05), V(0, 1.3, -1.22)
    rump, loin, chest = V(0, 1.32, -1.0), V(0, 1.38, -0.3), V(0, 1.42, 0.5)
    nb, poll, nose = V(0, 1.5, 0.9), V(0, 1.55, 1.18), V(0, 1.28, 1.82)
    B.axis = [tailtip, V(0, 0.8, -2.5), V(0, 1.0, -1.85), tailroot, rump, loin, chest, nb, poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 1.55, -1.0), V(0, 1.6, -0.3), V(0, 1.68, 0.5)], [0.16, 0.17, 0.2], k=0.1)          # spine
    S.ell(V(0, 1.3, -0.25), (0.42, 0.42, 0.85), k=0.14)                                                # barrel
    S.ell(V(0, 1.3, 0.55), (0.42, 0.5, 0.42), k=0.1)                                                   # deep chest
    S.ell(V(0, 1.3, -1.0), (0.36, 0.34, 0.3), k=0.08)                                                  # pelvis
    B.mass(V(0.32, 1.6, 0.55), V(0.42, 1.0, 0.45), 0.22, 0.28, up=(0, 0, 1), k=0.1, both=True)       # shoulders
    B.mass(V(0.28, 1.45, -1.05), V(0.4, 0.85, -0.8), 0.22, 0.28, up=(0, 0, 1), k=0.1, both=True)     # haunches
    S.chain([V(0, 1.45, 0.75), V(0, 1.52, 1.0), V(0, 1.55, 1.18)], [0.36, 0.3, 0.24], k=0.08)         # thick neck
    S.chain([tailroot, V(0, 1.0, -1.85), V(0, 0.8, -2.5), tailtip], [0.12, 0.07, 0.04, 0.02], k=0.04)
    skull(B, poll, nose,
          cranium=dict(w=0.17, h=0.15, l=0.17, at=0.22, u=0.03),
          muzzle=dict(w0=0.15, h0=0.15, w1=0.1, h1=0.11, at0=0.48, u0=-0.01, u1=-0.03),
          jaw=dict(drop=0.17, w=0.14, r0=0.055, r1=0.045, angle_at=0.22, chin_at=0.93, chin_drop=0.7),
          eye=dict(at=0.38, up=0.07, out=0.115, r=0.024, fwd=0.55, pupil='v', canthus=30, upper=28, lower=24, open=0.85),
          nose_pad=dict(at=0.96, u=-0.01, w=0.075, h=0.05, l=0.05),
          brow=1.0, cheek=1.1, k=0.035)
    hd = B.marks['head']
    for e in EXTRA_EYES:
        for s in (1, -1):
            S.ell(hd['A'](e['at'], e['up'], e['out'] * s), (e['r'] * 1.15,) * 3, k=0.01, op='sub')
    B.marks['mouth'] = hd['A'](0.86, -0.1)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 1.36, -0.45)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.38, 1.3, 0.55), V(0.42, 0.85, 0.33), V(0.4, 0.18, 0.55), V(0.4, 0.07, 0.6), V(0.4, 0.0, 0.74)],
                [0.24, 0.18, 0.12, 0.1, 0.09], 'paw', emerge=0.68, end=V(0.4, 0.08, 0.62))
    hind = Limb('hind', [V(0.33, 1.25, -1.0), V(0.4, 0.8, -0.72), V(0.36, 0.42, -1.15), V(0.36, 0.08, -1.04), V(0.36, 0.0, -0.9)],
                [0.26, 0.17, 0.1, 0.09, 0.085], 'paw', emerge=0.72, end=V(0.36, 0.09, -1.05))
    B.limb('f', fore)
    B.limb('h', hind)
    B.params.update(sock_w=1.0)
    return B


def coat(B, F, P, N):
    """the ruff: long white fur round the throat and down the chest"""
    T = F.T
    d = np.zeros(T.n)
    F1, _, _ = worley(P / 0.1, 5)
    lump = 0.7 + 0.6 * (1 - np.clip(F1, 0, 1))
    for v, role in enumerate(T.roles):
        if role[0] in ('ring', 'lip'):
            r, k = role[1], role[2]
            th = min(k, M - k) / (M / 2)
            if RINGS['FS1'] - 1 <= r <= RINGS['PO'] + 1 and th > 0.35:
                d[v] = RUFF * min(1.0, (th - 0.35) / 0.3)
    return d * lump


def _helm_and_shield(B, F):
    P, N, T = F.info['Pc'], F.info['Nc'], F.T
    out = []
    # the helm: two bands over the crown and the brow, standing proud of the skull
    V_, Fc, vt, fl = PT.bands(P, N, T, [(RINGS['PO'] - 1, RINGS['PO'] + 2), (RINGS['PO'] + 2, RINGS['EY1'])], 4, 0.025, lift=0.4, rim=0.015, flare_up=0.0)
    Fc = PT.orient_out(B.S, V_, Fc)
    out.append(('helm', V_, Fc, vt, fl))
    # the back-shield: four bands over the shoulders and the forequarters
    edges = np.linspace(RINGS['WA'] + 1, RINGS['NB'], 5).round().astype(int)
    V_, Fc, vt, fl = PT.bands(P, N, T, [(int(edges[i]), int(edges[i + 1])) for i in range(4)], 9, 0.05, lift=0.5, rim=0.04, flare_up=0.05)
    Fc = PT.orient_out(B.S, V_, Fc)
    out.append(('shield', V_, Fc, vt, fl))
    return out


def _fan(B, F, K):
    """the signal fan: a fan of red skin on seven fine rays from the tail tip, folded along the tail at rest; its
    display flare spreads the rays wide"""
    P, T = F.info['Pc'], F.T
    tip = P[T.index[('tailtip',)]]
    back = nrm(tip - P[T.index[('ring', 1, 0)]])
    up = np.array([0, 1.0, 0])
    side = nrm(np.cross(up, back))
    up = nrm(np.cross(back, side))
    rays, L = 7, 0.7
    V_, F_, vt, fl = [], [], [], []
    base0 = tip - back * 0.12
    for i in range(rays):
        a = (i / (rays - 1) - 0.5)
        fold = nrm(back + side * a * 0.75 + up * 0.08)
        spread = nrm(back * 0.6 + side * a * 1.8 + up * (0.55 - abs(a) * 0.3))
        for j, t in enumerate((0.0, 0.33, 0.66, 1.0)):
            p = base0 + fold * L * t
            pe = base0 + spread * L * t
            V_.append(p)
            fl.append(pe - p)
            vt.append(t)
    m = 4
    for i in range(rays - 1):
        for j in range(m - 1):
            a, b = i * m + j, (i + 1) * m + j
            F_.append((a, b, b + 1, a + 1))
    # thin: a back face
    n = len(V_)
    V2 = [v - up * 0.006 for v in V_]
    F2 = [tuple(reversed([x + n for x in f])) for f in F_]
    return np.array(V_ + V2), F_ + F2, np.array(vt + vt), np.array(fl + fl)


def parts(B, F, K):
    out = []
    for name, V_, Fc, vt, fl in _helm_and_shield(B, F):
        bone = None
        W = None
        if name == 'helm':
            p = PT.Part(name, V_, Fc, 'head', 'shell', 'head', dens=1.2)
        else:
            Wb = F.info['W']
            p = PT.Part(name, V_, Fc, None, 'shell', 'back', weights=[{'chest': 1.0}] * len(V_), dens=1.0)
        p.vtag = vt
        p.flare = fl
        out.append(p)
    V_, Fc, vt, fl = _fan(B, F, K)
    fan = PT.Part('fan', V_, Fc, 'tail3', 'misc', 'tail', dens=1.2)
    fan.vtag = vt
    fan.flare = fl
    out.append(fan)
    hd = B.marks['head']
    for i, e in enumerate(EXTRA_EYES):
        c = hd['A'](e['at'], e['up'], e['out'])
        g = nrm(np.array([1.0, 0.1, 0.25]))
        Ve, Fe = PT.uv_sphere(c, e['r'], g, hd['up'], seg=12, rings=8)
        p = PT.Part('eyex%dl' % i, Ve, Fe, 'head', 'eye', 'head', uvmode='eye', info=dict(c=c, g=g, r=e['r'], up=hd['up'], fwd=hd['f']))
        q = p.mirrored('eyex%dr' % i)
        q.info.update(c=c * np.array([-1, 1, 1]), g=g * np.array([-1, 1, 1]))
        out += [p, q]
    for key in ('f', 'h'):
        lb = B.limbs[key]
        pair = 0 if key == 'f' else 1
        V_, Fc, tags = PT.paw(lb, 1, toes=4, toe_len=0.09, toe_r=0.045, claw=0.06, spread=0.55, claw_curve=0.7, hooked=True)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % pair, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, staple=0.06, hair=0.006, hair_len=4.0, muzzle_at=0.6, muzzle_dark=0.5, iris=0.9,
                                         pupil='v', iris_lift=1, lash=False, orbit=1, lid='mammal')
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    # pale hide over working muscle: faint striation, a grey bare nose
    nos = head & (t > 0.94)
    zone[nos] = Z['nose']
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['skin'])
    # slate helm and shield: pitted plate, a pale worn crest, dark under the free edges
    sh = T.tag == C['TAGS'].index('shell')
    F1, F2, cid = worley(T.R / 0.06, 61)
    zone[sh] = Z['pattern']
    tone[sh] = CT.quant((cid[sh] - 0.5) * 1.2 - (np.clip(F2 - F1, 0, 1)[sh] < 0.08) * 1.5 + np.clip(T.N[sh, 1], 0, 1) * 0.8, T.dither[sh])
    tone[sh & (T.vt > 0.5)] -= 2
    # the signal fan: red skin between dark rays, glowing
    fan = T.tag == C['TAGS'].index('misc')
    zone[fan] = Z['accent']
    tone[fan] = CT.quant((vnoise(T.R * 200, 4)[fan] - 0.5) * 1.2 + (T.vt[fan] - 0.5) * 1.5, T.dither[fan])
    # in display the fan shows a glowing rim and a ring of eyespots half way out, each a bright core in a dark iris
    glow[fan & (T.vt > 0.9)] = 6
    glow[fan & (T.vt > 0.84) & (T.vt <= 0.9)] = 2
    ring_ = fan & (np.abs(T.vt - 0.56) < 0.07)
    ang_ = np.arctan2(T.R[:, 1] - np.median(T.R[fan, 1]) if fan.any() else T.R[:, 1], np.abs(T.R[:, 0]))
    spot = ring_ & (np.cos(ang_ * 9) > 0.55)
    zone[spot] = Z['dark']
    core_ = spot & (np.cos(ang_ * 9) > 0.85) & (np.abs(T.vt - 0.56) < 0.03)
    zone[core_] = Z['accent']
    glow[core_] = 5
    # a lateral line of red photophores from the jaw's angle along the neck and on under the shield to the tail
    sNB, sPO, sTR = CV.station(C, RINGS['NB']), CV.station(C, RINGS['PO']), CV.station(C, RINGS['TR'])
    side = body & ~head & ~sh & ~fan & (T.lf < 0)
    pts = CT.row_points(T, side, sNB - 0.01, sPO - 0.02, 0.47, 10)
    CT.glow_marks(T, C, zone, tone, glow, side, pts, radius=0.012, core=7)
    pts = CT.row_points(T, side, sTR + 0.02, sNB - 0.03, 0.62, 14, 0.6)
    CT.glow_marks(T, C, zone, tone, glow, side, pts, radius=0.012, core=6)
    # the extra eyes sit in a soft socket shade (the coat a step darker, never a ring)
    hd = B.marks['head']
    for e in EXTRA_EYES:
        for s in (1, -1):
            c = hd['A'](e['at'], e['up'], e['out'] * s)
            sock = body & (np.linalg.norm(T.R - c, axis=1) < e['r'] * 1.5) & ~M_['eye']
            tone[sock] = np.minimum(tone[sock], 0) - 1
    return zone, tone, glow


def flare(B, F, P, N, disp):
    return N * disp[:, None] * 0.8
