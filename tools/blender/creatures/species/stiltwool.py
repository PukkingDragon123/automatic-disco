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
