"""UNIT 07's MANIPULATOR ARM (the pod is fixed; its arms do the work: V9.md LEAD DECISIONS). Matches the rig in
src/colony/arms.ts (two-bone IK, eased servos) part for part, so src/colony/unit07Glb.ts can hang each node on the
arm's own joint groups. Built in the arm's ROOT frame at rest (every joint at 0: the boom straight out along +z):
  body           the slewing ring bolted to the hardpoint flange (root)
  turret         the yawing housing: slew motor with cooling fins, junction box, the shoulder clevis cheeks (pivot 0)
  upper          the upper boom from the shoulder pin (0, 0.42, 0.3): hub, doubler plates, lightening holes, drag chain,
                 two hydraulic hoses, the elbow clevis, the ram lugs
  fore           the forearm from the elbow pin (z 3.0): hub, hazard band, hose, the wrist actuator housing
  wrist          the wrist ball and collar (z 5.5)
  palm           the claw's palm (z 5.72): bolt ring, the sensor lamp, the three finger clevises
  finger         one claw finger in finger 0's frame (pivot 0.13 above the palm's axis, 0.24 out): the game clones it
                 for all three and curls them with the grip
  ram_s_* / ram_e_*  the shoulder and elbow rams, barrel and rod, each ONE METRE long up +y from its node (the game
                 aims and stretches them between their lugs every frame), built off to the side
"""
import math

from lib import Model

MODELS = ['unit07_arm']

SY, SZ, L1, L2 = 0.42, 0.3, 2.7, 2.5
S = (0.0, SY, SZ)
E = (0.0, SY, SZ + L1)
W = (0.0, SY, SZ + L1 + L2)
HD = (0.0, SY, SZ + L1 + L2 + 0.22)
F0 = (0.0, SY + 0.13, HD[2] + 0.24)
PAINT, DARK, STEEL = 'enamel_orange', 'steel_dark', 'steel'   # the pod's signal orange (hero pass)
BOLT = dict(hi=0xa3aaab, lo=0x2a2f32)
RX = (0, 0, math.pi / 2)     # a cylinder's axis turned onto x
RZ = (math.pi / 2, 0, 0)     # onto z


def add(a, b):
    return tuple(a[i] + b[i] for i in range(3))


def ring_pts(c, axis, r, n):
    out = []
    for k in range(n):
        a = math.tau * (k + 0.5) / n
        if axis == 'z':
            out.append((c[0] + math.cos(a) * r, c[1] + math.sin(a) * r, c[2]))
        else:
            out.append((c[0], c[1] + math.cos(a) * r, c[2] + math.sin(a) * r))
    return out


def ram(m, name, x, r, rod):
    """a ram half, one metre up +y from its node at (x, 0, -2)"""
    o = (x, 0.0, -2.0)
    p = m.part(name, pivot=o)
    if not rod:
        p.box((r * 1.6, 0.09, r * 1.2), at=add(o, (0, 0.045, 0)), zone=DARK, bevel=0.01)
        p.cyl(r * 0.55, r * 2.4, at=add(o, (0, 0.04, 0)), rot=RX, zone=STEEL, sides=8)
        p.cyl(r, 0.86, at=add(o, (0, 0.52, 0)), zone=PAINT, sides=10)
        p.cyl(r * 1.12, 0.05, at=add(o, (0, 0.11, 0)), zone=DARK, sides=10)
        p.cyl(r * 1.12, 0.06, at=add(o, (0, 0.97, 0)), zone=DARK, sides=10)
        p.cyl(r * 0.25, r * 0.9, at=add(o, (r * 1.2, 0.18, 0)), rot=RX, zone=STEEL, sides=6)
        p.cyl(r * 0.25, r * 0.9, at=add(o, (r * 1.2, 0.9, 0)), rot=RX, zone=STEEL, sides=6)
    else:
        p.cyl(r * 0.55, 0.96, at=add(o, (0, 0.52, 0)), zone='chrome', sides=8)
        p.cyl(r * 0.8, r * 1.6, at=add(o, (0, 0.04, 0)), rot=RX, zone=STEEL, sides=8)
        p.box((r * 1.1, 0.07, r * 1.1), at=add(o, (0, 0.07, 0)), zone=STEEL, bevel=0.006)


def build():
    m = Model('unit07_arm', density=32, max_atlas=512, ground=False, ao_dist=0.3)
    b = m.body
    # the slewing ring on the hardpoint flange
    b.cyl(0.44, 0.04, at=(0, 0, 0.0), rot=RZ, zone=DARK, sides=20)
    b.cyl(0.4, 0.14, at=(0, 0, 0.09), rot=RZ, zone=DARK, sides=20)
    b.cyl(0.42, 0.025, at=(0, 0, 0.15), rot=RZ, zone=STEEL, sides=20)
    m.rivets(ring_pts((0, 0, 0.1626), 'z', 0.34, 10), **BOLT)

    t = m.part('turret')
    t.cyl(0.36, 0.5, at=(0, 0.15, SZ), zone=PAINT, sides=16)
    t.cyl(0.38, 0.05, at=(0, -0.08, SZ), zone=DARK, sides=16)
    t.box((0.5, 0.36, 0.46), at=(0, 0.36, SZ), zone=PAINT, bevel=0.04)
    t.cyl(0.13, 0.32, at=(0.33, 0.16, 0.22), zone=DARK, sides=10)
    for i in range(5):
        t.cyl(0.145, 0.018, at=(0.33, 0.04 + i * 0.06, 0.22), zone=STEEL, sides=10)
    t.cyl(0.07, 0.1, at=(0.33, 0.36, 0.22), zone=STEEL, sides=8)
    t.box((0.12, 0.1, 0.1), at=(-0.3, 0.3, 0.22), zone=DARK, bevel=0.015)
    t.hose([(-0.3, 0.25, 0.22), (-0.33, 0.12, 0.16), (-0.2, -0.05, 0.05)], 0.018, zone='cable_black')
    for s in (-1, 1):
        t.box((0.08, 0.5, 0.42), at=(s * 0.22, 0.48, SZ), zone=PAINT, bevel=0.02)
        t.cyl(0.12, 0.03, at=(s * 0.275, SY, SZ), rot=RX, zone=DARK, sides=10)
        m.rivets(ring_pts((s * 0.2906, SY, SZ), 'x', 0.09, 6), **BOLT)
    t.box((0.2, 0.12, 0.12), at=(0, 0.12, 0.6), zone=DARK, bevel=0.015)       # the shoulder ram's lug
    m.decal('hazard', (0, 0.36, SZ + 0.2301), normal=(0, 0, 1), size=(0.46, 0.08), zones=[PAINT])

    u = m.part('upper', pivot=S)
    u.cyl(0.18, 0.5, at=S, rot=RX, zone=DARK, sides=14)
    for s in (-1, 1):
        u.cyl(0.11, 0.04, at=add(S, (s * 0.27, 0, 0)), rot=RX, zone=STEEL, sides=10)
    u.box((0.3, 0.34, L1 - 0.2), at=add(S, (0, 0, L1 / 2)), zone=PAINT, bevel=0.045)
    u.box((0.32, 0.06, L1 - 0.6), at=add(S, (0, 0.2, L1 / 2)), zone=DARK, bevel=0.015)
    for s in (-1, 1):
        u.box((0.02, 0.24, L1 - 0.7), at=add(S, (s * 0.158, -0.02, L1 / 2)), zone=PAINT, bevel=0.006)
        m.rivet_line(add(S, (s * 0.169, 0.09, 0.45)), add(S, (s * 0.169, 0.09, L1 - 0.4)), step=0.12, **BOLT)
        m.rivet_line(add(S, (s * 0.169, -0.13, 0.45)), add(S, (s * 0.169, -0.13, L1 - 0.4)), step=0.12, **BOLT)
    for i in range(3):
        z = 0.5 + i * (L1 - 1) / 2
        u.cyl(0.07, 0.345, at=add(S, (0, -0.02, z)), rot=RX, zone=DARK, sides=10)
        for s in (-1, 1):
            u.cyl(0.085, 0.012, at=add(S, (s * 0.172, -0.02, z)), rot=RX, zone=STEEL, sides=10)
    # the drag chain on top: links carrying the cables to the elbow
    for i in range(int((L1 - 0.8) / 0.09)):
        u.box((0.07, 0.05, 0.075), at=add(S, (-0.1, 0.255, 0.4 + i * 0.09)), zone='rubber', bevel=0.008)
    u.hose([add(S, (0.17, 0.12, 0.1)), add(S, (0.2, 0.18, L1 * 0.5)), add(S, (0.17, 0.12, L1 - 0.1))], 0.03, zone='rubber')
    u.hose([add(S, (0.19, 0.06, 0.12)), add(S, (0.23, 0.08, L1 * 0.5)), add(S, (0.19, 0.05, L1 - 0.12))], 0.022, zone='rubber')
    for z in (0.12, L1 - 0.12):
        u.cyl(0.035, 0.05, at=add(S, (0.18, 0.1, z)), rot=RZ, zone=STEEL, sides=6)
    for s in (-1, 1):
        u.box((0.05, 0.3, 0.32), at=add(S, (s * 0.15, 0, L1 - 0.05)), zone=PAINT, bevel=0.02)
    u.box((0.16, 0.1, 0.12), at=add(S, (0, -0.2, L1 * 0.42)), zone=DARK, bevel=0.012)   # shoulder ram, rod end
    u.box((0.14, 0.1, 0.12), at=add(S, (0, 0.24, L1 * 0.55)), zone=DARK, bevel=0.012)   # elbow ram, barrel end
    m.decal('stencil', add(S, (0.151, 0.0, L1 * 0.3)), normal=(1, 0, 0), size=(0.6, 0.16), up=(0, 1, 0), text='U-07', fg=0x1c1e20, scale=1, worn=0.3, zones=[PAINT])

    f = m.part('fore', pivot=E)
    f.cyl(0.14, 0.26, at=E, rot=RX, zone=DARK, sides=12)
    f.box((0.24, 0.26, L2 - 0.25), at=add(E, (0, 0, L2 / 2)), zone=PAINT, bevel=0.04)
    f.box((0.26, 0.05, L2 - 0.5), at=add(E, (0, 0.14, L2 / 2)), zone='hazard_hero', bevel=0.01)
    for i in range(2):
        z = 0.6 + i * (L2 - 1.1)
        f.cyl(0.055, 0.265, at=add(E, (0, 0, z)), rot=RX, zone=DARK, sides=10)
    f.hose([add(E, (-0.14, 0.08, 0.05)), add(E, (-0.16, 0.12, L2 * 0.5)), add(E, (-0.12, 0.05, L2 - 0.1))], 0.025, zone='rubber')
    f.box((0.28, 0.2, 0.18), at=add(E, (0, 0, L2 - 0.12)), zone=DARK, bevel=0.03)
    f.box((0.12, 0.1, 0.12), at=add(E, (0, 0.2, 0.45)), zone=DARK, bevel=0.012)      # elbow ram, rod end
    m.rivets(ring_pts(add(E, (0, 0, L2 - 0.029)), 'z', 0.08, 6), **BOLT)

    w = m.part('wrist', pivot=W)
    w.lathe([(0, -0.15), (0.1, -0.11), (0.15, 0.0), (0.1, 0.11), (0, 0.15)], at=W, rot=RZ, zone=DARK, sides=10)
    w.cyl(0.13, 0.2, at=add(W, (0, 0, 0.12)), rot=RZ, zone=STEEL, sides=12)

    # the claw (V9 4.2: the colony's tools are scrap-built; the claw was rebuilt in the field): the palm a tin of a
    # housing with hand-cut gussets stitch-welded round it, a hose clamp, a salvaged servo taped to its flank
    import _diy as Y
    pm = m.part('palm', pivot=HD)
    pm.cyl(0.2, 0.24, at=add(HD, (0, 0, 0.12)), rot=RZ, zone=PAINT, sides=12, r2=0.16)
    pm.cyl(0.165, 0.02, at=add(HD, (0, 0, 0.24)), rot=RZ, zone=DARK, sides=12)
    pm.box((0.08, 0.08, 0.04), at=add(HD, (0.1, 0.12, 0.16)), zone='glow_green')
    Y.clamp(pm, add(HD, (0, 0, 0.06)), 'z', r=0.195, w=0.02, ang=2.2)
    for i in range(3):
        a = i / 3 * math.tau + math.pi / 3
        d = (math.sin(a), math.cos(a), 0)
        with pm.at(add(HD, (d[0] * 0.2, d[1] * 0.2, 0.12)), (0, 0, -a)):
            Y.cut(pm, 0.016, 0.07, 0.2, (0, 0.03, 0), (0, 0, 0), 'chip_orange', seed=30 + i, holes=0, rough=0.02)
            Y.bead(pm, [(0.012, 0.0, -0.09), (0.012, 0.0, 0.09)], r=0.007, seed=31 + i)
    Y.motor(pm, add(HD, (-0.17, -0.12, 0.13)), 'z', r=0.055, L=0.1, zone='motor_grey', fins=2, seed=7)
    Y.tape(pm, add(HD, (-0.15, -0.1, 0.13)), 'z', r=0.075, w=0.04, seed=3, tail=True)
    pm.hose([add(HD, (-0.2, -0.16, 0.08)), add(HD, (-0.22, -0.18, -0.05)), add(HD, (-0.15, -0.12, -0.12))], 0.012, zone='cable_black')
    Y.bolts(pm, [add(HD, (math.sin(a) * 0.12, math.cos(a) * 0.12, 0.251)) for a in (0.5, 1.6, 2.6, 3.7, 4.7, 5.8)], (0, 0, 1), seed=4, size=0.02)
    for i in range(3):
        a = i / 3 * math.tau
        c = add(HD, (math.sin(a) * 0.13, math.cos(a) * 0.13, 0.24))
        with pm.at(c, (0, 0, -a)):
            for s in (-1, 1):
                Y.cut(pm, 0.016, 0.06, 0.075, (s * 0.045, 0, 0.0), (0, math.pi / 2, 0), 'raw_steel', seed=40 + i + s, holes=0, rough=0.03)

    # a finger: two hand-cut side plates welded over a box-section core, a knuckle bolt with a washer, a chitin hook
    # for a tip on a bolted clevis, a strip of tyre tread for a pad, the tendon cable zip-tied along its back
    fg = m.part('finger', pivot=F0)
    fg.box((0.05, 0.05, 0.26), at=add(F0, (0, 0, 0.13)), zone=STEEL, bevel=0.008)
    for s in (-1, 1):
        Y.cut(fg, 0.3, 0.07, 0.012, add(F0, (s * 0.032, 0, 0.13)), (0, math.pi / 2, math.pi / 2), 'chip_orange', seed=50 + s, holes=1, rough=0.04)
        Y.bead(fg, [add(F0, (s * 0.027, 0.03, 0.03)), add(F0, (s * 0.027, 0.03, 0.24))], r=0.006, seed=52 + s)
    fg.cyl(0.03, 0.09, at=F0, rot=RX, zone=DARK, sides=8)
    Y.bolts(fg, [add(F0, (0.046, 0, 0)), add(F0, (-0.046, 0, 0))], (1, 0, 0), seed=5, size=0.02)
    fg.cyl(0.026, 0.084, at=add(F0, (0, -0.005, 0.255)), rot=RX, zone='brass', sides=8)
    with fg.at(add(F0, (0, -0.04, 0.32)), (0.5, 0, 0)):
        fg.box((0.06, 0.05, 0.1), at=(0, 0, -0.04), zone=DARK, bevel=0.01)
        Y.claw(fg, (0, 0.0, 0.0), (0, -0.07, 0.17), r=0.034, bend=(0, 0.035, 0.0))
        fg.box((0.065, 0.018, 0.07), at=(0, -0.032, -0.02), zone='tread', bevel=0.004)
    fg.hose([add(F0, (0.0, 0.035, 0.02)), add(F0, (0.0, 0.045, 0.14)), add(F0, (0.0, 0.035, 0.24))], 0.009, zone='cable_black')
    Y.ztie(fg, add(F0, (0, 0.0, 0.12)), 'z', r=0.045, ang=1.6)

    ram(m, 'ram_s_barrel', 1.2, 0.075, False)
    ram(m, 'ram_s_rod', 1.6, 0.075, True)
    ram(m, 'ram_e_barrel', 2.0, 0.06, False)
    ram(m, 'ram_e_rod', 2.4, 0.06, True)
    # ---- hero pass (V9 4.1): stencils, a load plate, lamp strips, a work lamp at the wrist, a blue power box
    import _detail as D
    for sx in (1, -1):
        h = D.hit(m, (sx * 2, SY, SZ + 1.5), (-sx, 0, 0), parts=['upper'])
        D.stencil(m, h, 'U07', (0.5, 0.22), fg=0x1e232c)
        D.plate(m, u, D.hit(m, (sx * 2, SY, SZ + 2.15), (-sx, 0, 0), parts=['upper']), (0.3, 0.21), 'enamel_yellow', text='2T', t=0.01)
        D.stencil(m, D.hit(m, (sx * 2, SY, E[2] + 1.0), (-sx, 0, 0), parts=['fore']), '07', (0.3, 0.2), fg=0x1e232c)
    D.lamps(m, u, D.hit(m, (0, 2, SZ + 0.75), (0, -1, 0), parts=['upper']), ('green', 'amber', 'red'), up=(0, 0, 1))
    D.lamp(f, D.hit(m, (0, 2, W[2] - 0.35), (0, -1, 0), parts=['fore']), 'white', r=0.035, up=(0, 0, 1))
    D.jbox(m, t, D.hit(m, (-2, SY * 0.5, 0.0), (1, 0, 0), parts=['turret']), size=(0.16, 0.2, 0.07), zone='enamel_blue')
    m.export()


build()
