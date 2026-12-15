"""The rooms' DOORS and the belt PORT (V9.md 4), fitted in a wall metre's hole by src/rooms/render/glbKit.ts fitting().
Built in the fitting frame: x along the wall metre 0..1, y up from the floor level, z inward from the look's fitting
plane (LOOKS[mat].door.z). The door hole is x 0.1..0.9, y 0.15..2.2.
  frame    (body) what stays on the wall: the hinge pins or butts, the latch keeper or strike
  lining   the frame in the reveal (left out where the wall's own modules frame the hole: Look.door.skip)
  leaf     the door itself, on its own node whose origin is the hinge: the game swings it about y, inward (+z)
door_wood   a ledged and braced board door: five tongued boards, three ledges, two braces, strap hinges, a D pull
            and a thumb latch
door_steel  a pressed steel door: two raised fields, a wired vision panel, a kick plate, three butts, a lever
door_port   a belt port: a galvanised collar through the wall with a hazard-banded flange, a rubber strip curtain
"""
import math

from _shell import ShellModel, slab, _z, R, fx_plain

MODELS = ['door_wood', 'door_steel', 'door_port']

A0, A1, Y0, Y1 = 0.1, 0.9, 0.15, 2.2
LX0, LX1, LY0, LY1 = A0 + 0.008, A1 - 0.008, Y0 + 0.01, Y1 - 0.008

_z('dr_paint', ramp=R('powerBlue'), base=2.6, noise=0.18, wear=0.3, bare=R('steel'), grime=0.6, edge=1.0, crease=0.9, fx=fx_plain(0.4))
_z('dr_frame', ramp=R('slate'), base=2.6, noise=0.3, wear=0.25, bare=R('steel'), grime=0.5, edge=1.0, crease=0.9, fx=fx_plain(0.3))
# hero pass (V9 4.1, more colour): the board door painted barn red over its grain, worn back to wood at the edges
from _shell import fx_grain
_z('dr_board', ramp=R('ruby'), base=3.0, noise=0.2, wear=0.25, bare=R('fur'), grime=0.4, edge=0.7, crease=0.8, fx=fx_grain(1, weather=0.3), ramp2=R('stone', lo=3))
IRON = dict(hi=0x7f878b, lo=0x2a2f32)


def door_wood():
    m = ShellModel('door_wood', body_module='frame', max_atlas=512)
    leaf = m.part('leaf', pivot=(A0 + 0.004, LY0, 0.036))
    b = m.body
    w = LX1 - LX0
    # the boards, tongued (a chamfer each side reads as the V joint)
    for j in range(5):
        x0 = LX0 + w * j / 5 + 0.0015
        x1 = LX0 + w * (j + 1) / 5 - 0.0015
        leaf.box((x1 - x0, LY1 - LY0, 0.022), at=((x0 + x1) / 2, (LY0 + LY1) / 2, 0.023), zone='dr_board', bevel=0.004)
    ledges = (LY0 + 0.2, (LY0 + LY1) / 2, LY1 - 0.22)
    for ly in ledges:
        leaf.box((w - 0.06, 0.14, 0.024), at=((LX0 + LX1) / 2, ly, 0.0), zone='sh_ledge', bevel=0.004)
    for k in range(2):
        ya, yb = ledges[k] + 0.07, ledges[k + 1] - 0.07
        dx, dy = w - 0.2, yb - ya
        ang = math.atan2(dy, dx)
        leaf.box((math.hypot(dx, dy) + 0.06, 0.11, 0.022), at=((LX0 + LX1) / 2, (ya + yb) / 2, 0.0), rot=(0, 0, ang), zone='sh_ledge', bevel=0.003)
    nails = []
    for ly in (ledges[0], ledges[2]):
        # a tapered strap hinge over the ledge, its eye round the pin
        leaf.prism([(A0 - 0.01, ly - 0.024), (A0 + 0.46, ly - 0.012), (A0 + 0.46, ly + 0.012), (A0 - 0.01, ly + 0.024)], 0.006,
                   at=(0, 0, -0.015), zone='iron')
        leaf.cyl(0.016, 0.09, at=(A0 - 0.004, ly, -0.012), zone='iron', sides=6)
        nails += [(A0 + d, ly, -0.0185) for d in (0.06, 0.18, 0.3, 0.42)]
        # the pin, on a plate let into the jamb
        b.cyl(0.007, 0.13, at=(A0 - 0.004, ly, -0.012), zone='steel_dark', sides=5)
        slab(b, A0 - 0.07, A0 - 0.01, ly - 0.03, ly + 0.03, -0.02, -0.012, 'iron')
    for ly in ledges:
        nails += [(LX0 + w * (j + 0.5) / 5, ly + s * 0.04, -0.0125) for j in range(5) for s in (-1, 1)]
    m.rivets([q for q in nails], **IRON)
    # the D pull and the thumb latch; the keeper on the jamb
    hx = LX1 - 0.09
    slab(leaf, hx - 0.008, hx + 0.008, 1.0, 1.2, -0.07, -0.056, 'iron')
    for yy in (1.0, 1.186):
        slab(leaf, hx - 0.008, hx + 0.008, yy, yy + 0.014, -0.07, -0.012, 'iron')
    slab(leaf, LX1 - 0.2, LX1 + 0.05, 1.28, 1.3, -0.02, -0.012, 'iron')
    slab(leaf, LX1 - 0.22, LX1 - 0.17, 1.26, 1.32, -0.016, -0.012, 'iron')
    slab(b, A1 - 0.005, A1 + 0.03, 1.27, 1.33, -0.03, -0.012, 'iron')
    # the lining: jambs and head in the reveal, behind the leaf
    ln = m.part('lining')
    slab(ln, A0, A0 + 0.04, Y0, Y1, 0.04, 0.13, 'sh_trim_v')
    slab(ln, A1 - 0.04, A1, Y0, Y1, 0.04, 0.13, 'sh_trim_v')
    slab(ln, A0 + 0.04, A1 - 0.04, Y1 - 0.04, Y1, 0.04, 0.13, 'sh_trim_h')
    slab(ln, A0 + 0.04, A1 - 0.04, Y0 - 0.01, Y0 + 0.012, 0.036, 0.13, 'sh_ledge')
    m.export()


def door_steel():
    m = ShellModel('door_steel', body_module='frame', max_atlas=512)
    leaf = m.part('leaf', pivot=(A0 + 0.004, LY0, 0.05))
    b = m.body
    w = LX1 - LX0
    leaf.box((w, LY1 - LY0, 0.04), at=((LX0 + LX1) / 2, (LY0 + LY1) / 2, 0.025), zone='dr_paint', bevel=0.004)
    for (fy0, fy1) in ((0.42, 1.0), (1.14, 2.02)):
        leaf.box((w - 0.18, fy1 - fy0, 0.01), at=((LX0 + LX1) / 2, (fy0 + fy1) / 2, 0.0), zone='dr_paint', bevel=0.006, open=('pz',))
    # a wired vision panel in the upper field (its frame proud of it), a kick plate, a stencilled number
    slab(leaf, 0.42, 0.58, 1.46, 1.84, -0.012, -0.005, 'steel_dark')
    slab(leaf, 0.44, 0.56, 1.48, 1.82, -0.014, -0.012, 'glass_dark')
    slab(leaf, LX0 + 0.02, LX1 - 0.02, LY0 + 0.005, LY0 + 0.21, -0.003, 0.006, 'steel')
    m.rivets([(x, LY0 + 0.19, -0.0035) for x in (LX0 + 0.05, 0.3, 0.5, 0.7, LX1 - 0.05)] + [(x, LY0 + 0.03, -0.0035) for x in (LX0 + 0.05, 0.3, 0.5, 0.7, LX1 - 0.05)], **IRON)
    m.decal('stencil', (0.5, 1.28, -0.0051), normal=(0, 0, -1), size=(0.32, 0.2), text='07', fg=0xc7b589, scale=1, worn=0.4, zones=['dr_paint'])
    # the butts: knuckles alternately on the leaf and on the frame, the pin through them
    for hy in (LY0 + 0.3, (LY0 + LY1) / 2, LY1 - 0.3):
        leaf.cyl(0.012, 0.05, at=(A0 + 0.004, hy + 0.03, 0.05), zone='steel', sides=6)
        b.cyl(0.012, 0.05, at=(A0 + 0.004, hy - 0.025, 0.05), zone='steel', sides=6)
        b.cyl(0.004, 0.13, at=(A0 + 0.004, hy, 0.05), zone='steel_dark', sides=4)
        slab(b, A0 - 0.004, A0 + 0.0, hy - 0.05, hy + 0.0, 0.04, 0.06, 'steel')
    # the lever on its rose plate, the lock case on the inside, the strike on the jamb
    slab(leaf, LX1 - 0.09, LX1 - 0.05, 0.98, 1.2, -0.008, 0.005, 'steel')
    leaf.cyl(0.012, 0.05, at=(LX1 - 0.07, 1.1, -0.03), rot=(math.pi / 2, 0, 0), zone='steel', sides=6)
    leaf.box((0.13, 0.02, 0.02), at=(LX1 - 0.12, 1.1, -0.055), zone='steel', bevel=0.004)
    slab(leaf, LX1 - 0.14, LX1 - 0.03, 0.95, 1.2, 0.045, 0.07, 'dr_frame')
    slab(b, A1 - 0.006, A1, 1.0, 1.2, 0.02, 0.08, 'steel')
    # the lining: a pressed steel frame in the reveal, the stop behind the leaf
    ln = m.part('lining')
    for x0, x1 in ((A0, A0 + 0.03), (A1 - 0.03, A1)):
        slab(ln, x0, x1, Y0, Y1, 0.07, 0.15, 'dr_frame')
        slab(ln, x0, x1, Y0, Y1, -0.02, 0.0, 'dr_frame')
    slab(ln, A0 + 0.03, A1 - 0.03, Y1 - 0.03, Y1, -0.02, 0.15, 'dr_frame')
    m.export()


def door_port():
    m = ShellModel('door_port', body_module='collar', max_atlas=512)
    b = m.body
    a0, a1, y0, y1 = 0.15, 0.85, 0.15, 0.95
    z0, z1 = -0.15, 0.14
    # the collar through the wall, a flange outside, a lighter one inside
    slab(b, a0 - 0.012, a0, y0, y1 + 0.012, z0, z1, 'sh_galv')
    slab(b, a1, a1 + 0.012, y0, y1 + 0.012, z0, z1, 'sh_galv')
    slab(b, a0, a1, y1, y1 + 0.012, z0, z1, 'sh_galv')
    slab(b, a0, a1, y0 - 0.012, y0, z0, z1, 'sh_galv')
    for (zz0, zz1, o) in ((z0 - 0.012, z0, 0.08), (z1, z1 + 0.008, 0.05)):
        slab(b, a0 - o, a0 - 0.012, y0 - 0.012, y1 + o, zz0, zz1, 'sh_galv')
        slab(b, a1 + 0.012, a1 + o, y0 - 0.012, y1 + o, zz0, zz1, 'sh_galv')
        slab(b, a0 - 0.012, a1 + 0.012, y1 + 0.012, y1 + o, zz0, zz1, 'sh_galv')
    m.decal('hazard', (0.5, y1 + 0.046, z0 - 0.0121), normal=(0, 0, -1), size=(0.84, 0.05), zones=['sh_galv'])
    m.rivets([(x, y1 + 0.06, z0 - 0.0126) for x in (a0 - 0.04, 0.3, 0.5, 0.7, a1 + 0.04)] + [(xx, y, z0 - 0.0126) for xx in (a0 - 0.046, a1 + 0.046) for y in (0.3, 0.6, 0.9)], hi=0xa3aaab, lo=0x2a2f32)
    # the strip curtain: seven rubber strips hung from a clamp bar, overlapping, the ends scuffed
    fl = m.part('flaps')
    n = 7
    for k in range(n):
        x0 = a0 + 0.01 + (a1 - a0 - 0.02) * k / n - 0.006
        x1 = a0 + 0.01 + (a1 - a0 - 0.02) * (k + 1) / n + 0.006
        zz = -0.1 + (k % 2) * 0.004
        fl.box((x1 - x0, y1 - y0 - 0.06, 0.004), at=((x0 + x1) / 2, (y0 + 0.03 + y1 - 0.03) / 2 + 0.015, zz), rot=(0.02 * (k % 3 - 1), 0, 0), zone='rubber')
    slab(fl, a0, a1, y1 - 0.06, y1, -0.115, -0.106, 'steel_dark')
    m.rivets([(a0 + 0.05 + 0.1 * k, y1 - 0.03, -0.1155) for k in range(7)], hi=0xa3aaab, lo=0x2a2f32)
    m.export()


door_wood()
door_steel()
door_port()
