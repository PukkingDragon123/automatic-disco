"""MERIDIAN's loose goods: the heaps a dig leaves on the floor and the small props the HUD's resource icons are
rendered from (src/space/ui/icons.ts renders each one at 3/4 view into a pixel icon; never drawn by hand).

  space/pile_ore     a heap of rust-stained rock with metal nodules (about 0.8 m across)
  space/pile_ice     a heap of ice blocks and shards
  space/pile_carbon  a heap of black carbon lumps with glassy faces
  space/item_o2      an oxygen bottle: white cylinder, green shoulder band, brass valve with a hand wheel
  space/item_water   a blue water jerrycan: ribbed sides, carry handle, screw cap
  space/item_power   a power cell: a ribbed casing with two terminals and a charge strip
  space/item_food    a ration crate: an open plastic crate of food packs and a can
"""
import math

from lib import Model, PI, TAU
from _space import nugget, crystal, _h

MODELS = ['space/pile_ore', 'space/pile_ice', 'space/pile_carbon', 'space/item_o2', 'space/item_water', 'space/item_power', 'space/item_food']


def heap(b, seed, zones, n=14, r0=0.1, spread=0.34, sides=6):
    for k in range(n):
        a = _h(k, seed, 1, 3) * TAU
        d = _h(seed, k, 2, 5) ** 0.7 * spread
        x, z = math.cos(a) * d, math.sin(a) * d
        r = r0 * (0.7 + 0.6 * _h(k, k, seed, 9))
        y = r * 0.55 + (spread - d) * 0.45
        nugget(b, (x, y, z), r, seed + k, zones[k % len(zones)], 0.8, sides)


m = Model('space/pile_ore', density=40, notes='a heap of ore')
heap(m.body, 11, ['ore_rust', 'rockface', 'ore_iron', 'ore_rust', 'ore_metal'])
m.export()

m = Model('space/pile_ice', density=40, notes='a heap of ice')
heap(m.body, 23, ['ice', 'ice_deep', 'frost'], n=11, r0=0.12)
for k in range(4):
    a = k * TAU / 4 + 0.4
    crystal(m.body, (math.cos(a) * 0.12, 0.12, math.sin(a) * 0.12), 0.05, 0.16, 0.7, a, 'ice_deep')
m.export()

m = Model('space/pile_carbon', density=40, notes='a heap of carbon')
heap(m.body, 37, ['carbon', 'coal_shine', 'rockdark', 'coal_shine'], n=15, r0=0.1, sides=4)
m.export()

# ---- the HUD icon props
m = Model('space/item_o2', density=64, notes='O2 bottle (icon prop)')
b = m.body
b.lathe([(0, 0), (0.1, 0), (0.11, 0.02), (0.11, 0.5), (0.09, 0.58), (0.04, 0.62), (0.03, 0.66), (0, 0.66)], zone='paint_white', sides=12)
b.cyl(0.112, 0.08, at=(0, 0.47, 0), zone='paint_green', sides=12)
m.decal('text', at=(0, 0.28, 0.111), normal=(0, 0, 1), size=(0.14, 0.1), text='O2', fg=0x1f5532)
b.cyl(0.03, 0.08, at=(0, 0.7, 0), zone='brass', sides=8)
b.cyl(0.02, 0.07, at=(0.05, 0.71, 0), rot=(0, 0, PI / 2), zone='brass', sides=6)
b.lathe([(0, 0), (0.06, 0), (0.06, 0.012), (0, 0.012)], at=(0, 0.75, 0), zone='paint_red', sides=10)
m.export()

m = Model('space/item_water', density=64, notes='water jerrycan (icon prop)')
b = m.body
can = b.box((0.34, 0.44, 0.16), at=(0, 0.22, 0), zone='plastic_blue', bevel=0.03)
for k in range(3):
    b.box((0.26, 0.04, 0.17), at=(0, 0.1 + k * 0.1, 0), zone='plastic_blue', bevel=0.012)
b.handle((-0.12, 0.44, 0), (0.06, 0.44, 0), 0.02, 0.07, 'plastic_blue', normal=(0, 1, 0))
b.cyl(0.035, 0.07, at=(0.12, 0.47, 0), rot=(0, 0, -0.5), zone='plastic_white', sides=8)
m.decal('text', at=(0, 0.25, 0.081), normal=(0, 0, 1), size=(0.24, 0.1), text='H2O', fg=0xd6cab0)
m.export()

m = Model('space/item_power', density=64, notes='power cell (icon prop)')
b = m.body
b.box((0.24, 0.42, 0.18), at=(0, 0.21, 0), zone='paint_teal', bevel=0.02)
for k in range(5):
    b.box((0.25, 0.02, 0.19), at=(0, 0.06 + k * 0.07, 0), zone='paint_dark', bevel=0.004)
b.box((0.06, 0.26, 0.01), at=(0.06, 0.2, 0.092), zone='glow_green')
for x, z in ((-0.06, 'copper'), (0.06, 'steel')):
    b.cyl(0.025, 0.05, at=(x, 0.44, 0), zone=z, sides=8)
m.decal('text', at=(-0.06, 0.32, 0.091), normal=(0, 0, 1), size=(0.08, 0.08), text='+', fg=0xd8ac5b)
m.export()

m = Model('space/item_food', density=64, notes='ration crate (icon prop)')
b = m.body
b.box((0.44, 0.18, 0.3), at=(0, 0.09, 0), zone='plastic_orange', bevel=0.015)
b.box((0.4, 0.02, 0.26), at=(0, 0.17, 0), zone='paint_dark')
for k in range(3):
    b.box((0.11, 0.16, 0.06), at=(-0.13 + k * 0.13, 0.22, -0.05), rot=(0.2, 0.1 * k, 0), zone='paint_yellow' if k != 1 else 'paper', bevel=0.012)
b.lathe([(0, 0), (0.05, 0), (0.05, 0.12), (0, 0.12)], at=(0.12, 0.17, 0.07), zone='alu', sides=10)
b.cyl(0.052, 0.05, at=(0.12, 0.23, 0.07), zone='paint_red', sides=10)
b.box((0.1, 0.1, 0.06), at=(-0.1, 0.22, 0.08), zone='leaf', bevel=0.02)
m.export()
