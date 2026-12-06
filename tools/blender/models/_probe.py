# a quick probe model to exercise the pipeline (not built by default: underscore scripts are skipped)
from lib import Model, PI
m = Model('probe', density=32)
b = m.body
b.box((0.8, 0.5, 0.6), at=(0, 0.25, 0), zone='paint_olive', bevel=0.015)
b.box((0.84, 0.04, 0.64), at=(0, 0.52, 0), zone='steel_dark', bevel=0.008)
b.handle((-0.2, 0.35, 0.3), (0.2, 0.35, 0.3), normal=(0, 0, 1))
b.cyl(0.05, 0.3, at=(0.3, 0.7, 0), zone='steel', sides=8)
b.tube([(-0.3, 0.54, -0.2), (-0.3, 0.8, -0.2), (0.0, 0.8, -0.2)], 0.02, 'cable_red', bend=0.05)
b.led((0.3, 0.4, 0.3), color='green')
m.decal('text', at=(0, 0.2, 0.3), normal=(0, 0, 1), size=(0.5, 0.16), text='KIT')
m.export(preview=True)
