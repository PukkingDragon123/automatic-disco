"""The rooms' FLOOR tiles (V9.md 4; module frames and node naming in _shell.py): one 1 x 1 m tile per material, laid
strip by strip by src/rooms/render/glbKit.ts floorStrip (x 0..1, z 0..1, y up from the room's floor level).
  fl_plank     (body) two joists and six floorboards, nailed at the joists, butt joints staggered
  fl_brick     brick pavers in herringbone on a sand bed
  fl_sheet     chequer plate on two channel bearers
  fl_concrete  a power-floated slab with saw-cut joints
  fl_steel     bolted floor plates on a wide-flange joist
(the tiles sit at y 1.5 in the layout so the painter's splash grime, which is for walls, leaves them clean)
"""
from _shell import ShellModel, slab

MODELS = ['shell_floor']

Y = 1.5


def build():
    m = ShellModel('shell_floor', body_module='fl_plank')
    mod = m.module('fl_plank', y=Y)
    p = mod.member()
    for x in (0.25, 0.75):
        slab(p, x - 0.025, x + 0.025, 0.02, 0.13, 0.0, 1.0, 'sh_joist', open=('nz', 'pz'))
    for half in (0, 1):
        p = mod.member()
        for j in range(half * 3, half * 3 + 3):
            slab(p, 0.0, 1.0, 0.13, 0.155, j / 6 + 0.0015, (j + 1) / 6 - 0.0015, 'sh_floorboard', open=('nx', 'px'))
    mod = m.module('fl_brick', y=Y)
    p = mod.member()
    slab(p, 0.0, 1.0, 0.02, 0.09, 0.0, 1.0, 'sh_bed', open=('nx', 'px', 'nz', 'pz'))
    p = mod.member()
    slab(p, 0.0, 1.0, 0.09, 0.135, 0.0, 1.0, 'sh_pavers', open=('nx', 'px', 'nz', 'pz'))
    mod = m.module('fl_sheet', y=Y)
    p = mod.member()
    for x in (0.25, 0.75):
        slab(p, x - 0.03, x + 0.03, 0.02, 0.026, 0.0, 1.0, 'sh_primer', open=('nz', 'pz'))
        slab(p, x - 0.03, x + 0.03, 0.104, 0.11, 0.0, 1.0, 'sh_primer', open=('nz', 'pz'))
        slab(p, x - 0.03, x - 0.024, 0.026, 0.104, 0.0, 1.0, 'sh_primer', open=('nz', 'pz'))
    p = mod.member()
    slab(p, 0.0, 1.0, 0.11, 0.12, 0.0, 1.0, 'sh_tread', open=('nx', 'px', 'nz', 'pz'))
    m.rivets([mod.at((x, 0.1206, z)) for x in (0.25, 0.75) for z in (0.125, 0.375, 0.625, 0.875)], hi=0xa3aaab, lo=0x2a2f32)
    mod = m.module('fl_concrete', y=Y)
    p = mod.member()
    slab(p, 0.0, 1.0, 0.02, 0.16, 0.0, 1.0, 'sh_floorconc', open=('nx', 'px', 'nz', 'pz'))
    mod = m.module('fl_steel', y=Y)
    p = mod.member()
    slab(p, 0.46, 0.54, 0.02, 0.03, 0.0, 1.0, 'sh_beam', open=('nz', 'pz'))
    slab(p, 0.46, 0.54, 0.11, 0.12, 0.0, 1.0, 'sh_beam', open=('nz', 'pz'))
    slab(p, 0.496, 0.504, 0.03, 0.11, 0.0, 1.0, 'sh_beam', open=('nz', 'pz'))
    slab(p, -0.03, 0.03, 0.06, 0.12, 0.0, 1.0, 'sh_beam', open=('nz', 'pz'))     # the plates' edge angle (the next tile's is its own)
    p = mod.member()
    slab(p, 0.0, 1.0, 0.12, 0.13, 0.0, 1.0, 'sh_floorplate', open=('nx', 'px', 'nz', 'pz'))
    m.export()


build()
