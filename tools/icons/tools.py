"""PIXEL ICONS · the hand-drawn tools (V9.md 4.1: "Tools are DIY and weird"). Each sprite is drawn by its own function,
stroke by stroke, along the tool's axis (butt at the bottom-left, working end at the top-right, the Minecraft tool
diagonal): tins, tape bands, wire lashings, mismatched bolts, bent pipe, bone and chitin, matching the scrap-built
Blender heads (tools/blender/models/tool_diy.py, cy_tools.py, cy_legs.py digclaw)."""
import math

import px
from gen import G


class T(G):
    """a canvas with a tool axis: u 0 (butt) .. 1 (tip) from A to B, v across it in px (+v to the lower right)"""

    def __init__(self, A=(4, 28), B=(28, 4), seed=1):
        super().__init__(seed)
        self.A, self.B = A, B
        dx, dy = B[0] - A[0], B[1] - A[1]
        self.L = math.hypot(dx, dy)
        self.ux, self.uy = dx / self.L, dy / self.L
        self.vx, self.vy = -self.uy, self.ux

    def at(self, u, v=0.0):
        return (self.A[0] + self.ux * u * self.L + self.vx * v, self.A[1] + self.uy * u * self.L + self.vy * v)

    def seg(self, u0, u1, w0, w1=None, ramp='steel', lv=3.0, v=0.0, **k):
        w1 = w0 if w1 is None else w1
        return self.poly([self.at(u0, v - w0), self.at(u1, v - w1), self.at(u1, v + w1), self.at(u0, v + w0)], ramp, lv, **k)

    def band(self, u, w, half, ramp, lv, v=0.0, **k):
        return self.seg(u - w / self.L / 2, u + w / self.L / 2, half, half, ramp, lv, v=v, **k)

    def stroke(self, uvs, ramp, lv, w=1, **k):
        return self.line([self.at(u, v) for u, v in uvs], ramp, lv, w=w, **k)

    def pix(self, u, v, ramp, lv, part=None):
        x, y = self.at(u, v)
        self.dot(int(round(x)), int(round(y)), ramp, lv, part=part)

    def bolts(self, pts, ramps=('steel', 'brass', 'rust')):
        for i, (u, v) in enumerate(pts):
            self.pix(u, v, ramps[i % len(ramps)], 5 if ramps[i % len(ramps)] != 'rust' else 4)

    def done(self):
        px.shrink_to_fit(self.p)
        return self.p


def tape(t, u, half, ramp='steel', lv=4.6, v=0.0):
    pid = t.band(u, 2.2, half + 0.6, ramp, lv, v=v)
    t.pix(u, v + half + 1.4, ramp, lv - 1, part=pid)       # the loose tail


def lash(t, u, half, v=0.0):
    pid = t.band(u, 2.6, half + 0.5, 'copper', 3.6, v=v)
    for k in (-1, 0, 1):
        t.pix(u + k * 0.025, v - half * 0.3 + k, 'copper', 5.5, part=pid)


# ------------------------------------------------------------------ Unit 07's arm tools
def drill():
    t = T((3, 29), (29, 3), seed=1)
    t.seg(0.0, 0.06, 6.5, ramp='rust', lv=3.6)                                          # the cut flange
    t.bolts([(0.03, -4), (0.03, 4), (0.03, 0)])
    pid = t.seg(0.07, 0.34, 5.6, ramp='slate', lv=3.4)                                  # the finned motor
    t.stroke([(0.2, -5.0), (0.2, 5.0)], 'slate', 2.2, part=pid)
    t.stroke([(0.09, -3.6), (0.32, -3.6)], 'slate', 4.6, part=pid)
    for u in (0.13, 0.28):                                                               # hose clamps
        t.band(u, 1.2, 6.0, 'steel', 4.0)
    t.stroke([(0.1, -6.5), (0.13, -9), (0.31, -9), (0.34, -6.5)], 'iron', 3.4, w=2)      # the handle, a bone grip
    t.stroke([(0.16, -9), (0.28, -9)], 'bone', 4.6, w=2)
    lash(t, 0.15, 1.2, v=-9)
    t.seg(0.34, 0.44, 5.8, ramp='ochre', lv=4.0)                                        # the welded gearbox
    t.stroke([(0.34, -5.8), (0.34, 5.8)], 'steel', 2.2)
    t.pix(0.4, -4, 'stampRed', 3.6)
    t.pix(0.2, 6.4, 'sapphire', 3.4)
    t.seg(0.44, 0.5, 3.8, 2.6, ramp='iron', lv=2.6)                                     # the chuck
    t.seg(0.5, 0.86, 1.0, 1.0, ramp='iron', lv=3.4)                                    # the rebar shaft
    for i in range(4):                                                                   # welded flights
        u = 0.52 + i * 0.085
        r = 4.4 - i * 0.6
        t.stroke([(u, -r), (u + 0.05, r)], 'steel', 4.6)
        t.pix(u, -r, 'steel', 6)
    lash(t, 0.86, 1.4)
    t.seg(0.86, 1.0, 2.6, 0.2, ramp='bone', lv=4.4)                                     # a beast's tooth for a point
    t.stroke([(0.88, -1.4), (0.97, -0.3)], 'bone', 5.6)
    return t.done()


def grab():
    t = T((3, 29), (27, 5), seed=2)
    t.seg(0.0, 0.06, 6, ramp='olive', lv=3.0)
    t.bolts([(0.03, -3), (0.03, 3)])
    t.seg(0.06, 0.5, 1.8, ramp='iron', lv=3.2)
    tape(t, 0.28, 1.8)
    t.stroke([(0.3, 2.5), (0.48, 4.5)], 'basalt', 2.2)                                   # tendon
    t.stroke([(0.25, -2.5), (0.36, -5), (0.42, -4.5)], 'steel', 4.2)                     # the brake lever
    pid = t.seg(0.5, 0.66, 6.2, ramp='quartz', lv=3.2)                                   # the coffee-tin palm
    t.seg(0.54, 0.61, 6.3, ramp='coral', lv=3.0, part=pid)
    t.bolts([(0.64, -4), (0.64, 3)])
    for side in (-1, 1):
        t.stroke([(0.66, side * 5), (0.8, side * 8)], 'bone', 4.2, w=2)
        lash(t, 0.68, 1.2, v=side * 5.3)
        t.stroke([(0.8, side * 8), (0.92, side * 6.5), (0.99, side * 2.5)], 'plum', 3.4, w=2)
        t.pix(0.86, side * 7.6 - 0.6, 'plum', 5.2)
    t.stroke([(0.66, 0), (0.86, 0.5)], 'bone', 3.4, w=2)
    t.stroke([(0.86, 0.5), (0.96, 1.5)], 'plum', 2.8, w=1)
    return t.done()


def cannon():
    t = T((3, 26), (30, 6), seed=3)
    t.seg(0.0, 0.2, 2.2, 3.0, ramp='bone', lv=4.0, v=-3.0)                               # the bone stock
    t.stroke([(0.02, -4.5), (0.15, -4.8)], 'bone', 5.4)
    t.seg(0.1, 0.42, 3.4, ramp='ochre', lv=3.6, v=5.2)                                  # gas-bottle accumulator
    for u in (0.18, 0.34):
        t.band(u, 1.6, 3.8, 'straw', 3.0, v=5.2)
    t.seg(0.42, 0.47, 2.4, 1.2, ramp='ochre', lv=3.0, v=5.2)
    t.pix(0.48, 5.2, 'brass', 4.6)
    t.seg(0.16, 0.34, 4.6, ramp='iron', lv=3.0)                                         # the breech
    lash(t, 0.2, 3.4, v=-3.4)
    t.seg(0.34, 0.66, 3.0, ramp='rust', lv=3.0)                                         # mismatched barrel
    t.seg(0.66, 0.86, 3.6, ramp='iron', lv=3.2)
    for i, u in enumerate((0.38, 0.44, 0.5, 0.56, 0.7, 0.78)):
        t.band(u, 2.0, 4.3 + (i % 2) * 0.6, 'copper', 3.8 + (i % 2) * 0.6)
    tape(t, 0.63, 3.4, ramp='basalt', lv=2.6)
    t.seg(0.86, 0.99, 3.6, 5.6, ramp='quartz', lv=3.4)                                  # a funnel for a muzzle
    t.stroke([(0.88, -4.4), (0.97, -5.6)], 'quartz', 5.4)
    t.stroke([(0.38, -4.6), (0.55, -6), (0.78, -4.6)], 'stampRed', 3.2)                 # the coil lead
    t.pix(0.8, -4.8, 'steel', 5)                                                         # the nail sight
    t.pix(0.8, -5.8, 'steel', 4)
    return t.done()


def carry():
    t = T((3, 26), (24, 5), seed=4)
    t.seg(0.0, 0.06, 6, ramp='olive', lv=3.0)
    t.seg(0.06, 0.4, 1.8, ramp='iron', lv=3.2)
    t.seg(0.34, 0.86, 8.0, 7.0, ramp='teal', lv=3.0)                                     # the scrap-plate cheek
    t.bolts([(0.4, -6), (0.8, 5), (0.82, -5)])
    c = t.at(0.6, 0)
    sp = t.ell(c[0], c[1], 5.2, 5.2, 'quartz', 3.2)                                     # the tin spool
    t.ell(c[0], c[1], 3.6, 3.6, 'basalt', 2.6, part=sp + 100)
    t.ell(c[0], c[1], 1.4, 1.4, 'steel', 4.6, part=sp + 101)
    t.line([c, (c[0] + 7, c[1] - 4), (c[0] + 8, c[1] - 7)], 'iron', 3.6, w=1)           # the crank
    t.dot(int(c[0] + 8), int(c[1] - 8), 'fur', 4)
    t.dot(int(c[0] + 8), int(c[1] - 9), 'fur', 5)
    t.line([(c[0] + 3, c[1] + 4), (c[0] + 7, c[1] + 10), (c[0] + 8, c[1] + 13)], 'basalt', 2.4, w=1)   # the cable
    hx, hy = c[0] + 8, c[1] + 14
    t.line([(hx, hy), (hx + 1, hy + 3), (hx + 4, hy + 4), (hx + 6, hy + 2)], 'plum', 3.4, w=2)          # chitin hook
    t.dot(int(hx + 6), int(hy + 1), 'plum', 5)
    t.dot(int(hx), int(hy - 1), 'copper', 4.4)
    return t.done()


def lift():
    t = T((3, 27), (29, 6), seed=5)
    t.seg(0.0, 0.24, 4.4, ramp='basalt', lv=2.6)                                        # the battery pack
    for u in (0.06, 0.18):
        t.band(u, 1.4, 4.8, 'straw', 3.2)
    t.pix(0.12, -5, 'brass', 4.6)
    t.seg(0.24, 0.3, 2.0, ramp='iron', lv=3.0)
    t.seg(0.3, 0.42, 6.5, 10.5, ramp='quartz', lv=3.4)                                  # the hubcap dish
    t.stroke([(0.31, -6.4), (0.41, -10.4)], 'quartz', 5.2)
    t.bolts([(0.36, -4), (0.36, 4), (0.39, 0)])
    for side in (-1, 1):                                                                 # the coil ring + insulators
        t.stroke([(0.42, side * 10.5), (0.52, side * 10.5), (0.58, side * 7.0)], 'copper', 3.8, w=2)
        t.pix(0.47, side * 11.5, 'sky', 4.2)
        t.pix(0.47, side * 12.3, 'sky', 3.0)
    t.seg(0.42, 0.62, 1.0, 1.0, ramp='iron', lv=3.0)                                    # the bent stalk
    tape(t, 0.6, 1.6)
    t.seg(0.62, 0.96, 2.8, 0.2, ramp='glowTeal', lv=2.8, flat=True)                     # the crystal
    t.stroke([(0.64, -1.6), (0.88, -0.4)], 'glowTeal', 4.2, flat=True)
    return t.done()


def scanner():
    t = T((4, 29), (26, 7), seed=6)
    t.seg(0.0, 0.07, 6, ramp='teal', lv=3.0)
    t.seg(0.07, 0.52, 5.0, ramp='paper', lv=3.4, v=1.5)                                # the old radio box
    t.stroke([(0.07, -3.5), (0.52, -3.5)], 'paper', 5.2)
    for u in (0.14, 0.19, 0.24):                                                         # its louvre
        t.stroke([(u, 1), (u, 5)], 'basalt', 2.2)
    t.seg(0.32, 0.46, 1.6, ramp='glowTeal', lv=2.0, v=2.5, flat=True)                  # the cracked readout
    t.pix(0.36, 2, 'glowTeal', 4.2)
    t.stroke([(0.3, 0.8), (0.48, 4.2)], 'basalt', 2.0)                                  # tape over it
    t.pix(0.45, 5.6, 'basalt', 2.8)
    t.stroke([(0.36, -3.6), (0.42, -7.5)], 'iron', 3.4, w=2)                           # the mast
    t.band(0.4, 1.2, 1.6, 'quartz', 5.0, v=-5.6)
    t.ell(*t.at(0.48, -11.4), 5.2, 3.0, 'quartz', 3.4)                                 # the headlamp dish
    t.stroke([(0.38, -11), (0.5, -14)], 'quartz', 5.4)
    t.pix(0.62, -11.6, 'brass', 4.6)                                                   # its feed horn
    t.stroke([(0.08, -3.6), (0.02, -12), (0.0, -16)], 'steel', 4, w=1)                # the coat-hanger whip
    t.pix(0.0, -16.5, 'stampRed', 4.2)
    t.seg(0.52, 0.6, 3.4, ramp='quartz', lv=3.0, v=1.5)                                # the jar-lid lens
    t.seg(0.6, 0.64, 2.6, ramp='sky', lv=4.4, v=1.5)
    t.bolts([(0.1, -2), (0.48, 4.6)])
    return t.done()


def sampler():
    t = T((4, 28), (29, 3), seed=7)
    t.seg(0.0, 0.07, 6, ramp='paper', lv=3.2)
    t.seg(0.07, 0.5, 2.8, ramp='coral', lv=3.0)                                        # the bicycle-pump barrel
    t.stroke([(0.1, -2.4), (0.46, -2.4)], 'coral', 4.6)
    for u in (0.18, 0.4):
        t.band(u, 1.2, 3.2, 'quartz', 5.0)
    t.ell(*t.at(0.3, -7.2), 4.4, 4.4, 'quartz', 3.0)                                   # the carousel tin
    for k in range(6):                                                                    # its sample jars
        a = k * 1.047
        x, y = t.at(0.3, -7.2)
        t.dot(int(round(x + math.cos(a) * 2.8)), int(round(y + math.sin(a) * 2.8)), ('malachite', 'ochre', 'teal')[k % 3], 4.2)
    t.seg(0.18, 0.26, 1.4, ramp='plum', lv=3.0, v=5.5)                                 # the chitin grip
    t.seg(0.5, 0.66, 1.8, ramp='steel', lv=3.4)                                        # the telescoped probe
    t.band(0.5, 1.2, 2.4, 'quartz', 5.0)
    t.seg(0.66, 0.8, 1.2, ramp='quartz', lv=4.0)
    lash(t, 0.8, 1.0)
    t.seg(0.8, 1.0, 0.6, 0.1, ramp='steel', lv=4.6)                                    # the needle
    return t.done()


def seeder():
    t = T((4, 29), (27, 5), seed=8)
    t.seg(0.0, 0.07, 6, ramp='olive', lv=3.0)
    t.seg(0.07, 0.4, 1.8, ramp='iron', lv=3.2)
    t.poly([t.at(0.36, -11), t.at(0.62, -11), t.at(0.56, -3), t.at(0.42, -3)], 'ochre', 3.6)   # the bucket hopper
    t.stroke([(0.36, -11), (0.62, -11)], 'ochre', 5)
    for (u, v) in ((0.42, -10), (0.46, -10.4), (0.5, -10), (0.55, -10.4), (0.48, -9.6)):
        t.pix(u, v, 'moss', 4.2)
    t.seg(0.42, 0.58, 3.4, ramp='steel', lv=3.0)                                        # the meter box
    t.stroke([(0.46, 0), (0.46, 5), (0.52, 6)], 'iron', 3.4, w=1)                       # the crank
    t.pix(0.53, 6, 'fur', 4.6)
    t.seg(0.58, 0.94, 1.6, 2.4, ramp='rust', lv=3.0)                                    # the chute pipe
    tape(t, 0.74, 1.8)
    for k, u in enumerate((1.0, 1.06)):
        t.pix(u, 1 + k * 2, 'moss', 4.4)
        t.pix(u - 0.02, -2 + k * 2, 'ochre', 4.4)
    return t.done()


def weld():
    t = T((4, 28), (28, 4), seed=9)
    t.seg(0.0, 0.07, 6, ramp='ochre', lv=3.4)
    t.seg(0.07, 0.42, 5.2, ramp='ochre', lv=3.8, v=1.2)                                 # the transformer box
    t.ell(*t.at(0.22, 3.0), 2.4, 2.4, 'basalt', 2.2)                                  # its fan
    t.pix(0.22, 3.0, 'brass', 4.4)
    t.stroke([(0.07, -4.0), (0.42, -4.0)], 'steel', 2.4)                                # a weld bead
    t.seg(0.08, 0.42, 1.8, ramp='stampRed', lv=3.0, v=-6.0)                            # the bottles on top
    t.seg(0.1, 0.44, 1.6, ramp='sapphire', lv=3.2, v=-8.6)
    t.band(0.18, 1.6, 4.0, 'steel', 4.6, v=-7.3)
    t.band(0.34, 1.6, 4.0, 'steel', 4.6, v=-7.3)
    t.seg(0.44, 0.5, 1.4, ramp='brass', lv=3.8, v=-6.0)                                # the regulator
    t.stroke([(0.5, -6), (0.56, -3), (0.48, 0)], 'stampRed', 3.0)                       # the hose
    t.stroke([(0.42, 0.5), (0.62, 0.8), (0.8, 2.6), (0.88, 5.0)], 'iron', 3.2, w=2)     # the gooseneck
    t.band(0.56, 2.0, 1.8, 'hide', 3.0, v=0.6)                                          # its grip
    for u in (0.72, 0.76):
        t.band(u, 1.0, 2.8, 'steel', 4.4, v=1.6)
    t.seg(0.88, 0.95, 1.4, 0.9, ramp='copper', lv=3.8, v=5.4)                          # the copper nozzle
    t.pix(0.97, 6, 'glowTeal', 4)
    t.pix(1.0, 6.5, 'glowTeal', 3)
    return t.done()


# ------------------------------------------------------------------ the beasts' tool arms (cy_*)
def boom(t, paint=True):
    """the arm stub every cyber tool hangs from: a scrap mount plate, an ochre-painted boom, a lashed wrist"""
    t.seg(0.0, 0.08, 5.6, ramp='steel', lv=2.6)
    t.bolts([(0.04, -3.5), (0.04, 3.5)], ('steel', 'brass'))
    t.seg(0.08, 0.4, 2.4, ramp='ochre', lv=3.6)
    t.stroke([(0.1, -1.6), (0.38, -1.6)], 'ochre', 5)
    t.pix(0.24, 1.0, 'basalt', 2.2)
    t.pix(0.26, 1.0, 'basalt', 2.2)
    lash(t, 0.4, 2.4)


def cy_saw():
    t = T((3, 29), (16, 16), seed=11)
    boom(t)
    cx, cy = 19, 13
    t.seg(0.4, 0.62, 3.4, ramp='quartz', lv=3.2)                                        # the tin motor
    tape(t, 0.52, 3.4, ramp='stampRed', lv=3.2)
    bl = t.ell(cx, cy, 10.5, 10.5, 'steel', 3.4)                                        # the blade
    for i in range(16):
        a = i / 16 * math.tau
        t.dot(int(round(cx + math.cos(a) * 11)), int(round(cy + math.sin(a) * 11)), 'steel', 4.6, part=bl)
    t.ell(cx, cy, 7, 7, 'steel', 2.6, part=bl + 1)
    t.poly([(cx - 12, cy), (cx - 10, cy - 7), (cx - 5, cy - 11), (cx + 2, cy - 12), (cx + 2, cy - 9), (cx - 4, cy - 8), (cx - 8, cy - 4), (cx - 9, cy)], 'ochre', 3.8)   # half-hubcap guard
    t.line([(cx - 11, cy - 1), (cx - 9, cy - 7), (cx - 4, cy - 10)], 'ochre', 5.2, part=t.nid)
    t.ell(cx, cy, 2, 2, 'brass', 4.2)
    t.dot(cx, cy, 'basalt', 2)
    t.dot(cx + 6, cy + 4, 'steel', 5.6)
    return t.done()


def cy_drill():
    t = T((3, 29), (29, 3), seed=12)
    boom(t)
    t.seg(0.4, 0.6, 4.6, ramp='quartz', lv=3.2)
    t.seg(0.46, 0.55, 4.7, ramp='coral', lv=3.2)
    tape(t, 0.42, 4.6)
    lash(t, 0.6, 3.4)
    t.seg(0.6, 0.86, 0.8, ramp='iron', lv=2.6)
    for i in range(5):
        u = 0.62 + i * 0.05
        t.stroke([(u, -2.8 + i * 0.3), (u + 0.035, 2.8 - i * 0.3)], 'steel', 4.2 if i % 2 else 3.4)
    t.seg(0.86, 1.0, 2.2, 0.2, ramp='bone', lv=4.4)
    t.stroke([(0.88, -1.2), (0.96, -0.3)], 'bone', 5.6)
    return t.done()


def cy_gripper():
    t = T((3, 29), (24, 8), seed=13)
    boom(t)
    pid = t.seg(0.4, 0.58, 5.4, ramp='quartz', lv=3.2)                                   # the tin palm
    t.seg(0.44, 0.53, 5.5, ramp='coral', lv=3.2, part=pid)
    t.seg(0.58, 0.66, 6.4, ramp='olive', lv=3.2)                                        # the scrap knuckle plate
    t.bolts([(0.62, -4), (0.62, 3), (0.6, 0)])
    for side, off in ((-1, -4.5), (0, 0.0), (1, 4.5)):
        a0 = (0.66, off)
        a1 = (0.84, off * 1.25)
        a2 = (0.98, off * 0.9 + 2.5)
        t.stroke([a0, a1], 'ochre', 3.8, w=2)
        t.stroke([a1, (0.94, off * 1.2 + 1.2)], 'bone', 4.2, w=2)
        t.stroke([(0.94, off * 1.2 + 1.2), a2], 'plum', 3.4, w=1)
        t.pix(0.84, off * 1.25 - 0.8, 'copper', 4.6)
    return t.done()


def cy_welder():
    t = T((3, 29), (26, 6), seed=14)
    boom(t)
    t.seg(0.4, 0.62, 4.0, ramp='teal', lv=3.2)                                          # the scrap-teal box
    t.seg(0.42, 0.84, 2.6, ramp='ochre', lv=3.8, v=-5.6)                                # odd gas bottles
    t.seg(0.42, 0.8, 3.0, ramp='quartz', lv=3.2, v=5.8)
    t.band(0.5, 1.6, 8.8, 'straw', 3.0)
    t.band(0.72, 1.6, 8.8, 'straw', 3.0)
    t.seg(0.84, 0.88, 1.2, ramp='brass', lv=4, v=-5.6)
    t.seg(0.62, 0.9, 1.1, ramp='iron', lv=3.0)                                          # the pipe torch
    tape(t, 0.72, 1.2, ramp='basalt', lv=2.6)
    t.seg(0.9, 0.97, 1.4, 0.8, ramp='brass', lv=3.8)
    t.pix(1.0, 0, 'glowTeal', 4)
    t.pix(1.03, -1, 'glowTeal', 3)
    t.pix(1.02, 1.2, 'glowAmber', 4)
    return t.done()


def cy_digclaw():
    t = T((3, 24), (19, 12), seed=15)
    boom(t)
    t.seg(0.4, 0.66, 6.4, 5.4, ramp='olive', lv=3.2)                                    # the tin-scrap palm
    t.bolts([(0.46, -4), (0.58, 3)])
    t.band(0.62, 1.6, 6.0, 'rust', 3.0)
    for k in (-1, 0, 1):                                                                 # scoop blades + talons
        x0, y0 = t.at(0.66, k * 5.0)
        x0, y0 = int(round(x0)), int(round(y0))
        pts = [(x0, y0), (x0 + 4, y0 + 3), (x0 + 5, y0 + 7)]
        t.line(pts, 'steel' if k == 0 else 'iron', 3.6, w=2)
        t.line([(x0 + 1, y0), (x0 + 5, y0 + 3)], 'steel', 5.6, part=t.nid)
        t.line([(x0 + 5, y0 + 8), (x0 + 4, y0 + 11)], 'plum', 3.6, w=2)
        t.dot(x0 + 3, y0 + 3, 'copper', 4.8)
    return t.done()


# ------------------------------------------------------------------ the other cyber parts (worn hardware on a scar)
def scar_plate(g, x0, y0, x1, y1):
    """a mounting plate on a stapled scar, half under a dirty bandage"""
    g.poly([(x0 - 2, y0 - 1), (x1 + 2, y0 - 1), (x1 + 2, y1 + 1), (x0 - 2, y1 + 1)], 'flesh', 2.8)
    pid = g.poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 'steel', 3.0)
    for x, y in ((x0 + 1, y0 + 1), (x1 - 1, y0 + 1), (x0 + 1, y1 - 1), (x1 - 1, y1 - 1)):
        g.dot(x, y, 'brass' if (x + y) % 3 else 'steel', 5, part=pid)
    g.line([(x0 - 2, y1 + 1), (x0 + 4, y1 - 3)], 'paper', 3.8, w=2)
    g.dot(x0 - 1, y1, 'blood', 3)
    return pid


def cy_collar():
    g = G(21)
    g.ell(16, 17, 13, 9, 'ochre', 3.6)
    g.ell(16, 16, 9, 5.5, 'basalt', 1.4)
    for a in range(0, 360, 45):
        x, y = 16 + math.cos(math.radians(a)) * 11, 17 + math.sin(math.radians(a)) * 7.5
        g.dot(int(round(x)), int(round(y)), 'steel', 5)
    g.poly([(13, 24), (19, 24), (19, 29), (13, 29)], 'steel', 3.0)                      # the junction box
    g.dot(15, 26, 'glowTeal', 4)
    g.line([(19, 27), (25, 29), (29, 27)], 'basalt', 2.4, w=1)
    px.shrink_to_fit(g.p)
    return g.p


def cy_visor():
    g = G(22)
    g.line([(3, 18), (8, 12), (24, 12), (29, 18)], 'basalt', 2.2, w=2)                  # the strap
    pid = g.poly([(6, 12), (26, 12), (27, 20), (21, 22), (16, 19), (11, 22), (5, 20)], 'ochre', 3.4)
    g.ell(11, 16, 3.6, 3, 'stampRed', 3.2, flat=True)
    g.ell(21, 16, 3.6, 3, 'slate', 3.0)
    g.dot(10, 15, 'coral', 5)
    g.dot(20, 15, 'sky', 5)
    g.line([(14, 9), (16, 5), (19, 4)], 'steel', 3.6)                                   # an antenna stub
    g.dot(19, 3, 'stampRed', 4)
    g.poly([(13, 22), (19, 22), (19, 26), (13, 26)], 'steel', 2.6)
    g.dot(14, 23, 'brass', 5, part=pid)
    px.shrink_to_fit(g.p)
    return g.p


def cy_hopper():
    g = G(23)
    scar_plate(g, 8, 24, 24, 28)
    pid = g.poly([(4, 6), (28, 6), (22, 22), (10, 22)], 'ochre', 3.4)                   # the bin
    g.line([(4, 6), (28, 6)], 'ochre', 5, part=pid)
    g.poly([(7, 8), (25, 8), (24, 10), (8, 10)], 'basalt', 1.6)
    for x in (8, 14, 20):
        g.dot(x, 9, 'moss', 4)
    g.line([(10, 14), (22, 14)], 'steel', 2.2, part=pid)
    g.poly([(14, 22), (18, 22), (18, 25), (14, 25)], 'steel', 3.4)
    px.shrink_to_fit(g.p)
    return g.p


def cy_cargo():
    g = G(24)
    scar_plate(g, 9, 25, 23, 29)
    for x0 in (3, 18):                                                                   # two panniers on a rack
        pid = g.poly([(x0, 9), (x0 + 11, 9), (x0 + 11, 22), (x0, 22)], 'olive', 3.2)
        g.line([(x0 + 1, 12), (x0 + 10, 12)], 'fur', 2.6, part=pid)
        g.dot(x0 + 5, 12, 'brass', 5, part=pid)
    g.line([(2, 8), (30, 8)], 'steel', 3.6, w=2)
    g.line([(16, 8), (16, 25)], 'steel', 3.0, w=2)
    g.poly([(8, 4), (14, 4), (14, 8), (8, 8)], 'sand', 3.4)                             # a strapped bundle on top
    px.shrink_to_fit(g.p)
    return g.p


def cy_plating():
    g = G(25)
    for i, (x, y) in enumerate(((5, 6), (15, 9), (8, 16))):
        pid = g.poly([(x, y), (x + 12, y - 1), (x + 13, y + 10), (x + 1, y + 11)], 'ochre' if i != 1 else 'steel', 3.4 - i * 0.2)
        for dx, dy in ((1, 1), (11, 0), (12, 9), (2, 10)):
            g.dot(x + dx, y + dy, 'steel', 5, part=pid)
        g.line([(x + 2, y + 5), (x + 7, y + 4)], 'ochre' if i != 1 else 'steel', 1.8, part=pid)
    g.line([(4, 27), (12, 24), (28, 26)], 'paper', 3.6, w=2)                           # bandage tail
    px.shrink_to_fit(g.p)
    return g.p


def cy_leg(hind=False):
    t = T((8, 3), (14, 27) if not hind else (20, 27), seed=26)
    t.seg(0.0, 0.1, 6.0, ramp='flesh', lv=2.8)                                          # the stump cuff on its scar
    t.seg(0.03, 0.12, 4.8, ramp='steel', lv=2.8)
    t.bolts([(0.07, -3), (0.07, 3)])
    t.seg(0.12, 0.5, 2.6, ramp='ochre', lv=3.6)                                         # the boxed upper member
    c = t.at(0.5, 0)
    t.ell(c[0], c[1], 3, 3, 'steel', 3.2)                                               # the knee bearing
    t.seg(0.5, 0.88, 2.0, ramp='ochre', lv=3.2, v=1.0 if not hind else -1.0)
    t.stroke([(0.2, 3.5), (0.62, 3.8)], 'steel', 4.8, w=1)                              # the ram
    t.stroke([(0.2, 3.5), (0.42, 3.7)], 'iron', 2.8, w=2)
    t.seg(0.88, 1.0, 1.6, 5.0, ramp='steel', lv=2.8, v=1.5)                             # the foot
    return t.done()


TOOLS = {
    'tool:drill': drill, 'tool:grab': grab, 'tool:cannon': cannon, 'tool:carry': carry, 'tool:lift': lift,
    'tool:scanner': scanner, 'tool:sampler': sampler, 'tool:seeder': seeder, 'tool:weld': weld,
    'item:cy_collar': cy_collar, 'item:cy_visor': cy_visor, 'item:cy_hopper': cy_hopper, 'item:cy_cargo': cy_cargo,
    'item:cy_plating': cy_plating, 'item:cy_hydfore': cy_leg, 'item:cy_hydhind': lambda: cy_leg(True),
    'item:cy_saw': cy_saw, 'item:cy_drill': cy_drill, 'item:cy_gripper': cy_gripper, 'item:cy_welder': cy_welder, 'item:cy_digclaw': cy_digclaw,
}
