"""Anatomy: a species is written as a skeleton (joint positions in metres) plus the masses an anatomist would block on
it: ribcage, belly, pelvis and haunches, scapulae and shoulder muscles, limb segments with their muscle bellies and
bony joints, the neck's crest and throat, and a skull with its cranium, orbits, cheekbones, muzzle, nose pad, jaw and
cheek muscles. The masses are smooth-unioned into one hide (sdf.py); the template is then fitted onto it (fit.py).

The skeleton doubles as the game rig (bone positions), and the builder records the landmarks the template fit
anchors to: the tube's axis, the limb emergence points, the eyes, the lip line, the ears.

Game space: metres, +Y up, +Z forward, +X the animal's left. Joints are given for the +X side and mirrored.
"""
from __future__ import annotations

import math

import numpy as np

from sdf import Scene, frame, nrm

V = lambda *a: np.array(a, dtype=np.float64)  # noqa: E731


def lerp(a, b, t):
    return np.asarray(a, dtype=np.float64) * (1 - t) + np.asarray(b, dtype=np.float64) * t


def mx(p):
    """mirror a +X point to -X"""
    q = np.array(p, dtype=np.float64)
    q[0] = -q[0]
    return q


class Limb:
    """one limb on the +X side (mirrored for -X). joints: J0 (shoulder or hip joint) .. J1 (elbow, stifle) .. J2
    (carpus, hock) .. J3 (fetlock, or the ankle / wrist for feet that stand flat) .. foot (the sole's contact point);
    `emerge`: where the free limb leaves the body (0..1 from J0 to J1), `radii` per joint, `foot` the foot kind.
    `role`: 'leg' (walked on: the Animator's IK), 'arm' (a biped's forelimb: bones arm, armb, armc, hand) or 'wing'
    (a bat's hand-wing arm: wing, wingb, wingc, thumb; folded and beaten by the Animator's wing code)."""

    def __init__(self, name, J, radii, foot, emerge=0.75, three=True, foot_y=None, pole=None, tarsus=None, end=None, role='leg'):
        self.name = name
        self.J = [np.asarray(j, dtype=np.float64) for j in J]
        self.radii = list(radii)
        self.foot = foot
        self.emerge = emerge
        self.three = three
        self.foot_y = foot_y
        self.pole = pole
        self.tarsus = tarsus
        self.end = end  # the end ring's centre (where the foot part meets the limb); default: the last joint
        self.role = role


class Beast:
    def __init__(self, name):
        self.name = name
        self.S = Scene()
        self.joints: dict[str, np.ndarray] = {}
        self.limbs: dict[str, Limb] = {}      # 'f', 'm', 'h' (the +X side; mirrored)
        self.axis: list = []                  # main tube guide points, tail tip -> nose (see fit.py)
        self.marks: dict = {}                 # landmarks
        self.params: dict = {}

    # ------------------------------------------------------------------ structures
    def spine_chain(self, pts, radii, k=0.05, group='trunk'):
        self.S.chain([np.asarray(p, dtype=np.float64) for p in pts], radii, k=k, group=group)

    def mass(self, a, b, rw, rh, up=(0, 1, 0), k=0.05, group='trunk', both=False, ext=0.0):
        """a muscle or fat mass spanning a..b; with both=True also its mirror"""
        self.S.ell_ab(a, b, rw, rh, up=up, k=k, group=group, ext=ext)
        if both:
            self.S.ell_ab(mx(a), mx(b), rw, rh, up=mx(up) if np.ndim(up) else up, k=k, group=group, ext=ext)

    def blob(self, c, r, axes=None, k=0.05, group='trunk', both=False, op='add'):
        self.S.ell(c, r, axes=axes, k=k, group=group, op=op)
        if both:
            ax = None
            if axes is not None:
                ax = np.array(axes, dtype=np.float64).copy()
                ax[0, :] *= -1  # mirror the frame's x components
                ax[:, 0] *= -1  # keep it right-handed
            self.S.ell(mx(c), r, axes=ax, k=k, group=group, op=op)

    def limb(self, key, lb: Limb, k=0.03):
        """the limb's own bones and muscle bellies (group 'limb:<key>' per side); the shoulder and haunch masses that
        tie it into the trunk are the species' to add (they are trunk)"""
        self.limbs[key] = lb
        J, r = lb.J, lb.radii
        for side in (1, -1):
            g = 'limb:%s%s' % (key, 'l' if side > 0 else 'r')
            P = [j if side > 0 else mx(j) for j in J]
            for i in range(len(P) - 1):
                self.S.cone(P[i], P[i + 1], r[i], r[i + 1], k=k, group=g)

    # ------------------------------------------------------------------ the record
    def joint(self, name, p):
        self.joints[name] = np.asarray(p, dtype=np.float64)


# ---------------------------------------------------------------------------------------------- skull
def skull(B: Beast, poll, nose, *, cranium, muzzle, jaw, eye, ear=None, brow=0.0, cheek=0.0, nose_pad=None,
          lip=None, k=0.025, group='trunk', extra=None):
    """a skull from the poll (the back of the head on the axis) to the nose tip.

    cranium: dict(w, h, l, at=0.22)  braincase half-sizes; `at` its centre along the head (0 poll .. 1 nose)
    muzzle:  dict(w0, h0, w1, h1, at0=0.4)  the face from at0 (width/height there) to the nose (w1/h1)
    jaw:     dict(drop, w, r0, r1, angle_at=0.2, chin_at=0.92)  the mandible: its lower edge `drop` below the axis
    eye:     dict(at, up, out, r, fwd)  the eyeball: `at` along the head, `up` above the axis, `out` from the midline,
             radius `r`, `fwd` 0 looking sideways .. 1 straight ahead; `seat` (optional) slides it along its gaze until
             the skin lies that many radii in front of its centre
    ear:     dict(at, up, out) where the ear's root sits (the ear itself is an appendage)
    brow, cheek: masses over the orbit and the cheek muscle (0 none .. 1 heavy)
    """
    poll, nose = np.asarray(poll, dtype=np.float64), np.asarray(nose, dtype=np.float64)
    ax = nose - poll
    HL = np.linalg.norm(ax)
    f = ax / HL
    side = V(1, 0, 0)
    up = nrm(np.cross(f, side))  # dorsal direction of the head
    if up[1] < 0:
        up = -up
    S = B.S
    A = lambda t, u=0.0, x=0.0: poll + f * (t * HL) + up * u + side * x  # noqa: E731
    # braincase
    c = cranium
    S.ell(A(c.get('at', 0.22), c.get('u', 0.0)), (c['w'], c['h'], c['l']), axes=frame(f, up), k=k, group=group)
    # occiput / poll knob
    S.ell(A(0.04, c['h'] * 0.3), (c['w'] * 0.7, c['h'] * 0.6, c['l'] * 0.5), axes=frame(f, up), k=k * 1.2, group=group)
    # the face: a tapering cone from behind the eyes to the nose
    m = muzzle
    a0 = m.get('at0', 0.4)
    n0, n1 = A(a0, m.get('u0', 0.0)), A(0.93, m.get('u1', 0.0))
    # elliptical section: blend two cones (wide and tall) for a muzzle wider than it is tall (or the reverse)
    S.ell_ab(A(a0 - 0.12, m.get('u0', 0.0)), A(0.99, m.get('u1', 0.0)), (m['w0'] + m['w1']) / 2, (m['h0'] + m['h1']) / 2, up=up, k=k, group=group)
    S.cone(n0, n1, min(m['w0'], m['h0']), min(m['w1'], m['h1']), k=k * 1.5, group=group)
    if m['w0'] > m['h0']:
        for s in (1, -1):
            S.cone(A(a0, m.get('u0', 0.0) - m['h0'] * 0.1, s * (m['w0'] - m['h0']) * 0.8), A(0.9, m.get('u1', 0.0), s * max(0.0, m['w1'] - m['h1']) * 0.8), m['h0'], m['h1'], k=k, group=group)
    # nose pad / upper lip
    if nose_pad:
        S.ell(A(nose_pad.get('at', 0.95), nose_pad.get('u', 0.0)), (nose_pad['w'], nose_pad['h'], nose_pad['l']), axes=frame(f, up), k=k * 0.8, group=group)
    # the jaw: two rami from the angles to the chin, under the face
    j = jaw
    ang = A(j.get('angle_at', 0.2), -j['drop'] * j.get('angle_drop', 1.0), j['w'])
    chin = A(j.get('chin_at', 0.92), -j['drop'] * j.get('chin_drop', 0.55), 0.0)
    for s in (1, -1):
        a = ang.copy()
        a[0] *= s
        S.cone(a, chin, j['r0'], j['r1'], k=k, group=group)
        # the ramus rises to the jaw joint under the ear
        tmj = A(j.get('angle_at', 0.2) - 0.02, -j['drop'] * 0.2, j['w'] * 0.92 * s)
        S.cone(a, tmj, j['r0'] * 0.9, j['r0'] * 0.7, k=k, group=group)
    # cheek muscle (masseter) over the ramus
    if cheek > 0:
        for s in (1, -1):
            S.ell(A(j.get('angle_at', 0.2) + 0.08, -j['drop'] * 0.45, j['w'] * 0.95 * s), (j['r0'] * 0.9 * cheek + 0.004, j['drop'] * 0.42 * cheek + 0.004, HL * 0.1 * cheek + 0.004), axes=frame(f, up), k=k * 1.4, group=group)
    # eyes: an orbit rim (brow and cheekbone) round a socket cut for the eyeball
    e = eye
    ec = A(e['at'], e['up'], e['out'])
    gaze = nrm(side * math.cos(e.get('fwd', 0.0) * math.pi / 2) + f * math.sin(e.get('fwd', 0.0) * math.pi / 2) + up * e.get('tilt', 0.0))
    if 'seat' in e:
        # seat the eyeball in the face: slide it along its gaze until the skin crosses `seat` radii in front of its
        # centre (0.3 a prominent eye .. 0.6 a small eye sunk under the brow), so it is never buried in the head
        for _ in range(3):
            ts = np.linspace(-1.5, 5.0, 131)
            d = S.eval(np.array([ec + gaze * e['r'] * t for t in ts]))
            cross = [t for t, a_, b_ in zip(ts, d[:-1], d[1:]) if a_ < 0 <= b_]
            if not cross:
                break
            ec = ec + gaze * e['r'] * (cross[0] - e['seat'])
    for s in (1, -1):
        c2 = ec.copy()
        c2[0] *= s
        g2 = gaze.copy()
        g2[0] *= s
        if brow > 0:
            bc = c2 + up * e['r'] * 1.05 - g2 * e['r'] * 0.1 - f * e['r'] * 0.1
            S.ell(bc, (e['r'] * 1.2 * brow + 0.003, e['r'] * 0.42 * brow + 0.002, e['r'] * 1.25 * brow + 0.003), axes=frame(f, up), k=k * 0.8, group=group)
        # cheekbone under the eye
        zc = c2 - up * e['r'] * 1.05 + f * e['r'] * 0.3 - g2 * e['r'] * 0.15
        S.ell(zc, (e['r'] * 0.55, e['r'] * 0.38, e['r'] * 1.6), axes=frame(f, up), k=k * 0.8, group=group)
    if extra:
        extra(B, A, f, up)
    # the socket last, so the masses round it cannot fill it
    for s in (1, -1):
        c2 = ec.copy()
        c2[0] *= s
        g2 = gaze.copy()
        g2[0] *= s
        S.sphere(c2 + g2 * e['r'] * 0.15, e['r'] * 1.02, k=e['r'] * 0.6, group=group, op='sub')
    # record
    B.marks['head'] = dict(poll=poll, nose=nose, f=f, up=up, HL=HL, A=A)
    B.marks['eye'] = dict(c=ec, gaze=gaze, r=e['r'], open=e.get('open', 1.0), pupil=e.get('pupil', 'round'), lid=e.get('lid', 0.5),
                          **{k2: e[k2] for k2 in ('lid_r', 'cornea', 'cornea_ang') if k2 in e})
    B.marks['jaw'] = dict(tmj=A(j.get('angle_at', 0.2) - 0.02, -j['drop'] * 0.2, 0.0), chin=chin, drop=j['drop'])
    if ear:
        B.marks['ear'] = dict(root=A(ear['at'], ear['up'], ear['out']), **{k2: v for k2, v in ear.items() if k2 not in ('at', 'up', 'out')})
    if lip:
        B.marks['lip'] = lip
    return A
