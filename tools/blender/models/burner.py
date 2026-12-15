"""The burner engine (item 'burner_engine', the wreck's auxiliary engine rebuilt): the one-cylinder engine on a timber
skid with its fuel tank on a cradle, the firepot that heats its hot bulb (a cast pot with a grate door, glowing), the
exhaust silencer on a bracket, a starting crank hung on the skid. It is what the Burner Drill carries; on its own it
is a show piece and the carried item. Node 'part0' = the flywheel (spun about +x through the crank).
"""
import math

from lib import Model, PI
from _factory import burner_engine, plank, weld, deco, AX, AZ

MODELS = ['burner']
m = Model('burner', density=32, notes='burner engine on a skid; part0 = flywheel (spin x about the crank)')
b = m.body
# the skid: two timber runners, cross boards nailed on, a steel strap round each end
for z in (-0.24, 0.24):
    b.box((1.1, 0.1, 0.1), at=(0, 0.05, z), zone='wood_dark', bevel=0.012)
    for x in (-0.5, 0.5):
        b.box((0.04, 0.104, 0.104), at=(x, 0.05, z), zone='steel_dark', bevel=0.004)
for x in (-0.42, -0.14, 0.14, 0.42):
    plank(b, (x, 0.112, -0.32), (x, 0.112, 0.32), w=0.12, t=0.024)
fly = m.part('part0', pivot=(0.16, 0.124 + 0.27, -0.02))
burner_engine(m, b, at=(-0.1, 0.124, -0.02), fly=fly)
# the fuel tank on a cradle at the back, its line down to the pump
b.cyl(0.11, 0.42, at=(-0.1, 0.62, -0.22), rot=AX, zone='paint_red', sides=10)
for x in (-0.27, 0.07):
    b.cyl(0.115, 0.03, at=(x, 0.62, -0.22), rot=AX, zone='steel_dark', sides=10)
    b.box((0.03, 0.4, 0.04), at=(x, 0.42, -0.3), zone='paint_dark', bevel=0.004)
    weld(b, [(x - 0.02, 0.22, -0.3), (x + 0.02, 0.22, -0.3)])
b.cyl(0.035, 0.05, at=(-0.2, 0.74, -0.22), zone='brass', sides=8)
b.hose([(0.05, 0.56, -0.2), (0.0, 0.45, -0.05), (-0.17, 0.4, 0.12), (-0.25, 0.38, 0.18)], 0.009, zone='rubber')
deco(m, b, 'stencil', (-0.1, 0.62, -0.112), size=(0.5, 0.18), text='FUEL', fg=0xe8e2cc)
# the firepot under the hot bulb: a cast pot on three legs, a grate door glowing
b.cyl(0.11, 0.18, at=(0.43, 0.25, 0.18), zone='iron', sides=10, r2=0.09)
b.cyl(0.07, 0.07, at=(0.43, 0.25, 0.28), rot=AZ, zone='glow_orange', sides=8)
for k in range(3):
    b.box((0.012, 0.12, 0.012), at=(0.4 + k * 0.03, 0.25, 0.315), zone='steel_dark')
b.tube([(0.43, 0.34, 0.18), (0.43, 0.5, 0.18), (0.2, 0.62, 0.1), (0.1, 0.72, 0.0)], 0.022, zone='iron', sides=6, bend=0.05)
# the exhaust elbow up into the silencer on its bracket
b.tube([(-0.08, 0.74, 0.14), (-0.08, 0.74, 0.26), (-0.5, 0.74, 0.26), (-0.5, 0.98, 0.26)], 0.032, zone='iron', sides=8, bend=0.06)
b.cyl(0.06, 0.26, at=(-0.5, 1.1, 0.26), zone='steel_dark', sides=10)
b.cyl(0.04, 0.06, at=(-0.5, 1.26, 0.26), zone='soot', sides=8)
b.box((0.04, 0.86, 0.03), at=(-0.5, 0.54, 0.3), zone='paint_dark', bevel=0.004)
b.box((0.1, 0.02, 0.1), at=(-0.5, 0.122, 0.3), zone='steel_dark')
# a starting crank hung on the skid side
b.tube([(0.5, 0.15, 0.31), (0.5, 0.15, 0.36), (0.5, 0.45, 0.36), (0.42, 0.45, 0.36)], 0.012, zone='steel', sides=6, bend=0.02)
b.cyl(0.018, 0.08, at=(0.4, 0.45, 0.36), rot=AX, zone='wood', sides=6)
m.anchor('smoke', (-0.5, 1.3, 0.26))
import _diy as DY  # noqa: E402
DY.scrap_pass(m, n=4, seed=5, size=(0.1, 0.2))  # V9 4.2: scrap patches stitch-welded over its old damage
# and bodged: the exhaust hose-clamped, the silencer wired to its bracket, the fuel line taped and zip-tied
DY.clamp(b, (-0.3, 0.74, 0.26), 'x', r=0.032, w=0.016, ang=1.6)
DY.clamp(b, (-0.5, 0.92, 0.26), 'y', r=0.032, w=0.016, ang=0.8)
DY.lash(b, (-0.5, 1.02, 0.26), 'y', r=0.062, turns=3, wire=0.005)
DY.bead(b, [(-0.5 + 0.035 * __import__('math').cos(a * 0.785), 0.97, 0.26 + 0.035 * __import__('math').sin(a * 0.785)) for a in range(9)], r=0.008, step=0.02)
DY.tape(b, (0.0, 0.45, -0.05), 'z', r=0.009, w=0.04, seed=3)
DY.ztie(b, (-0.17, 0.4, 0.12), (1, 0, 0.6), r=0.01, ang=1.0)
m.export()
