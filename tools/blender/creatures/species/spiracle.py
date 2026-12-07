"""SPIRACLE STRIDER: a six-limbed grazer (3.1 m) of this world's own vertebrate line: three pairs of hooved legs under a
long barrel, a back shingled in keeled olive osteoderms, a row of seven breathing spiracles down each flank (ringed
lips that open and glow brass when it labours or displays), a rising neck and a long head with four eyes in two rows:
the main pair with barred pupils, a smaller pair below and ahead of them.
"""
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS
from sdf import nrm

ZONE_COLORS = dict(glow=('glowAmber', 3), skin=('olive', 2), keratin=('basalt', 1), nose=('basalt', 1), mouth=('flesh', 1), inner=('flesh', 2),
                   pad=('basalt', 1), rim=('basalt', 1), sclera=('olive', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('olive', 1), scar=('hide', 3))
EYE2 = dict(at=0.47, up=-0.02, out=0.098, r=0.016)
SPIR = 7


def build():
    B = Beast('spiracle')
    S = B.S
    tailtip, tailroot = V(0, 0.95, -1.8), V(0, 1.38, -1.15)
    rump, loin, chest = V(0, 1.47, -0.95), V(0, 1.52, -0.3), V(0, 1.47, 0.45)
    nb, poll, nose = V(0, 1.55, 0.82), V(0, 1.9, 1.15), V(0, 1.68, 1.58)
    B.axis = [tailtip, V(0, 1.2, -1.5), tailroot, rump, loin, chest, nb, V(0, 1.75, 1.0), poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 1.68, -1.0), V(0, 1.75, -0.3), V(0, 1.7, 0.45)], [0.12, 0.13, 0.12], k=0.1)   # spine
    S.ell(V(0, 1.38, -0.25), (0.5, 0.5, 1.05), k=0.12)                                           # the long barrel
    S.ell(V(0, 1.42, -0.95), (0.38, 0.36, 0.3), k=0.08)                                          # pelvis
    S.ell(V(0, 1.38, 0.5), (0.36, 0.42, 0.32), k=0.08)                                           # chest
    for z, w in ((-0.95, 0.2), (-0.15, 0.17), (0.5, 0.17)):                                       # three girdles' muscle
        B.mass(V(0.3, 1.55, z), V(0.42, 1.0, z + 0.08), w, w * 1.15, up=(0, 0, 1), k=0.08, both=True)
    S.chain([V(0, 1.45, 0.65), V(0, 1.62, 0.9), V(0, 1.8, 1.08), V(0, 1.9, 1.17)], [0.3, 0.22, 0.17, 0.14], k=0.06)   # neck
    S.chain([tailroot, V(0, 1.2, -1.5), tailtip], [0.14, 0.09, 0.04], k=0.05)
    skull(B, poll, nose,
          cranium=dict(w=0.12, h=0.12, l=0.13, at=0.25, u=0.02),
          muzzle=dict(w0=0.1, h0=0.12, w1=0.07, h1=0.075, at0=0.45, u0=-0.005, u1=-0.02),
          jaw=dict(drop=0.13, w=0.09, r0=0.04, r1=0.03, angle_at=0.28, chin_at=0.93, chin_drop=0.6),
          eye=dict(at=0.36, up=0.05, out=0.112, r=0.026, fwd=0.1, pupil='h', canthus=45, upper=30, lower=26, open=0.95),
          nose_pad=dict(at=0.96, u=-0.01, w=0.05, h=0.04, l=0.04),
          brow=0.6, cheek=0.8, k=0.025)
    hd = B.marks['head']
    # the second row of eyes: sockets cut under and ahead of the main pair
    for s in (1, -1):
        S.ell(hd['A'](EYE2['at'], EYE2['up'], EYE2['out'] * s), (EYE2['r'] * 1.15,) * 3, k=0.008, op='sub')
    B.marks['mouth'] = hd['A'](0.86, -0.08)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 1.5, -0.55)
    B.marks['pivots'] = []
    hind = Limb('hind', [V(0.36, 1.4, -0.95), V(0.42, 0.9, -0.74), V(0.4, 0.45, -1.0), V(0.4, 0.13, -0.93), V(0.4, 0.0, -0.86)],
                [0.24, 0.15, 0.09, 0.075, 0.08], 'hoof', emerge=0.72, end=V(0.4, 0.14, -0.93))
    mid = Limb('mid', [V(0.4, 1.28, -0.15), V(0.45, 0.82, -0.06), V(0.42, 0.4, -0.16), V(0.42, 0.13, -0.11), V(0.42, 0.0, -0.04)],
               [0.2, 0.13, 0.08, 0.07, 0.075], 'hoof', emerge=0.72, end=V(0.42, 0.14, -0.11))
    fore = Limb('fore', [V(0.38, 1.3, 0.52), V(0.42, 0.85, 0.43), V(0.4, 0.42, 0.54), V(0.4, 0.13, 0.55), V(0.4, 0.0, 0.62)],
                [0.2, 0.13, 0.08, 0.07, 0.075], 'hoof', emerge=0.72, end=V(0.4, 0.14, 0.55))
    B.limb('f', fore)
    B.limb('m', mid)
    B.limb('h', hind)
    B.params.update(sock_w=1.0)
    return B


def _spiracles(B):
    """the spiracles' centres (the +x flank), level along the mid-flank between the fore and hind girdles"""
    out = []
    for i in range(SPIR):
        t = i / (SPIR - 1)
        z = lerp(-0.72, 0.3, t)
        out.append(V(0.5 - 0.02 * abs(t - 0.5), 1.47 - 0.03 * np.sin(t * np.pi), z))
    return out


def coat(B, F, P, N):
    """raised lips round each spiracle"""
    T = F.T
    d = np.zeros(T.n)
    Q = P.copy()
    Q[:, 0] = np.abs(Q[:, 0])
    for c in _spiracles(B):
        dist = np.linalg.norm((Q - c) / np.array([1, 1.6, 1.0]), axis=1)
        d += 0.025 * np.clip(1 - np.abs(dist - 0.04) / 0.025, 0, 1)
    return d


def parts(B, F, K):
    out = []
    P, N, W, T = F.info['Pc'], F.info['Nc'], F.info['W'], F.T
    # keeled osteoderms down the back from the croup to the withers, olive, overlapping
    def sel(r, k):
        return RINGS['HS0'] <= r <= RINGS['NB'] and abs(k) <= 6.5
    V_, Fc, Wo, vt, fl = PT.scales(P, N, T, W, sel, thick=0.035, length=1.4, width=1.25, lift=0.35, kstep=2.2, flare_up=1.2, keel=0.6)
    Fc = PT.orient_out(B.S, V_, Fc)
    sc = PT.Part('plates', V_, Fc, None, 'plate', 'back', weights=Wo, dens=1.0)
    sc.vtag = vt
    sc.flare = fl
    out.append(sc)
    # the lower pair of eyes (no lids: a ring of dark skin round each)
    hd = B.marks['head']
    c = hd['A'](EYE2['at'], EYE2['up'], EYE2['out'])
    g = nrm(np.array([1.0, -0.15, 0.35]))
    Ve, Fe = PT.uv_sphere(c, EYE2['r'], g, hd['up'], seg=12, rings=8)
    e2 = PT.Part('eye2l', Ve, Fe, 'head', 'eye', 'head', uvmode='eye', info=dict(c=c, g=g, r=EYE2['r'], up=hd['up'], fwd=hd['f']))
    out += [e2, e2.mirrored('eye2r')]
    out[-1].info.update(c=c * np.array([-1, 1, 1]), g=g * np.array([-1, 1, 1]))
    for key in ('f', 'm', 'h'):
        lb = B.limbs[key]
        pair = {'f': 0, 'm': 1, 'h': 2}[key]
        V_, Fc, tags = PT.hoof(lb, 1, split=True)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % pair, 'foot', {'f': 'fore', 'm': 'mid', 'h': 'hind'}[key])
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, hair=0.004, hair_len=1.0, muzzle_at=0.75, muzzle_dark=1.0, iris=0.9,
                                         pupil='h', iris_lift=0, lash=False, orbit=0.6, lid='reptile')
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    skin = body & ~M_['eye'] & (zone != Z['mouth']) & (zone != Z['rim'])
    # pebbled hide: small rounded tubercles, finer on the belly and the face
    F1, F2, cid = worley(T.R / 0.02, 51)
    peb = np.clip((F2 - F1) * 3, 0, 1)
    tone[skin] = CT.quant((cid[skin] - 0.5) * 0.9 - (peb[skin] < 0.18) * 1.2 + (vnoise(T.R * 6, 3)[skin] - 0.5) * 1.2, T.dither[skin])
    # spiracles: a slit opening in a ringed lip, the lip's inner rim brass and glowing
    Q = T.R.copy()
    Q[:, 0] = np.abs(Q[:, 0])
    for c in _spiracles(B):
        dv = (Q - c) / np.array([1, 1.6, 1.0])
        dist = np.linalg.norm(dv, axis=1)
        hole = body & (dist < 0.022)
        lip = body & (dist >= 0.022) & (dist < 0.045)
        zone[lip] = Z['accent']
        tone[lip] = CT.quant(1 - (dist[lip] - 0.022) * 60, T.dither[lip])
        glow[lip & (np.abs(dist - 0.026) < 0.0035)] = 5
        glow[lip & (np.abs(dist - 0.026) >= 0.0035) & (np.abs(dist - 0.026) < 0.008)] = 2
        zone[hole] = Z['dark']
        tone[hole] = 0
    # the head: each lower eye in a soft socket shade (the hide a step darker, never a ring)
    hd = B.marks['head']
    for s in (1, -1):
        c = hd['A'](EYE2['at'], EYE2['up'], EYE2['out'] * s)
        dist = np.linalg.norm(T.R - c, axis=1)
        sock = skin & (dist < EYE2['r'] * 1.5)
        tone[sock] = np.minimum(tone[sock], 0) - 1
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['skin'])
    # plates: dark olive horn, keels and growth rings pale
    sc = T.tag == C['TAGS'].index('plate')
    zone[sc] = Z['pattern']
    grain = vnoise(T.R * np.array([300, 60, 60]), 5)
    tone[sc] = CT.quant((grain[sc] - 0.5) * 1.6 + np.clip(T.N[sc, 1], 0, 1) * 1.0, T.dither[sc])
    rim = sc & (T.vt > 0.7)
    tone[rim] -= 1.5
    return zone, tone, glow


def flare(B, F, P, N, disp):
    return N * disp[:, None] * 1.2
