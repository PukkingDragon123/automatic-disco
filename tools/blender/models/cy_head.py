"""HEAD GEAR on the HEAD tube (z along the head toward the muzzle, x across over the top: +x the animal's left):
  cy_visor   Survey Visor. body WRAP at the eye station: the brow strap over the skull from eye to eye riveted to two
             temple plates bolted through stapled scars behind the eyes (x = +-0.16 is where the runtime puts the eyes:
             it scales x so they land there). m_lensL / m_lensR MOUNT the optic cups over each eye (their pivots at the
             eyes; the runtime turns them to face out of the eye). m_range MOUNT the rangefinder on the brow with its
             survey mast. Anchor port (the cable to the spine leaves the left temple plate).
  cy_sensor  Sensor Mast Head. body WRAP on the crown behind the eyes: a mounting plate bolted into the skull through
             a stapled, bandaged scar. m_head MOUNT: the turret with twin lenses forward, a radar fin and an aerial.
             Anchor port.
"""
import math

from lib import Model, PI, TAU
import _cyber as K

MODELS = ['cy_visor', 'cy_sensor']
EYE_X = 0.16


def lens_cup(p, at, r=0.045, deep=0.05, zone='cy_paint'):
    """an optic cup standing out of the skin round an eye: a pressed housing, a bezel, the glass, a hood"""
    x, y, z = at
    p.lathe([(r * 1.15, y), (r * 1.2, y + deep * 0.25), (r * 1.05, y + deep * 0.8), (r * 0.98, y + deep)], at=(x, 0, z), zone=zone, sides=10)
    p.cyl(r * 0.98, 0.008, (x, y + deep + 0.004, z), zone='cy_frame', sides=10)
    p.cyl(r * 0.85, 0.006, (x, y + deep + 0.008, z), zone='cy_lens', sides=10)
    p.box((r * 2.0, 0.008, r * 0.7), (x, y + deep + 0.012, z - r * 0.2), rot=(0.0, 0, 0), zone='cy_frame', open=('ny',))
    for i in range(4):
        a = TAU * i / 4 + 0.4
        p.bolt((x + math.cos(a) * r * 1.12, y + deep * 0.55, z + math.sin(a) * r * 1.12), (math.cos(a), 0.3, math.sin(a)), 0.012, 'cy_steel')


def visor():
    m = Model('cy_visor', density=96, max_atlas=256, ground=False, ao_dist=0.06, notes='survey visor: brow strap, temple plates, optic cups, rangefinder')
    b = m.body
    # the brow strap from temple to temple over the skull (finely divided: it bends round the head)
    pts = [(-EYE_X * 1.15 + 2 * EYE_X * 1.15 * i / 10, 0.0, 0.01) for i in range(11)]
    for i in range(10):
        a, c = pts[i], pts[i + 1]
        K.plate(b, K.rrect(c[0] - a[0] + 0.004, 0.05, 0.1, 1), 0.01, at=((a[0] + c[0]) / 2, 0.003, 0.01), zone='cy_paint' if 3 <= i <= 6 else 'cy_frame', side='cy_frame', rings=1, step=0.05)
    m.rivet_line((-EYE_X, 0.014, 0.01), (EYE_X, 0.014, 0.01), step=0.04, **K.BOLT)
    for sg in (-1, 1):
        # temple plate behind each eye, bolted through a stapled scar
        o, top = K.mount_plate(b, m, 0.07, 0.09, t=0.01, at=(sg * EYE_X, 0.0, -0.1), bolts=4, scar=0.018, staples=2, bandages=1 if sg > 0 else 0, seed=3 + sg)
        # the strap from the cup back to the temple plate
        K.plate(b, K.rrect(0.035, 0.08, 0.2, 1), 0.008, at=(sg * EYE_X * 1.12, 0.002, -0.04), zone='cy_frame', rings=1, step=0.04)
        lc = m.part('m_lens' + ('L' if sg > 0 else 'R'), pivot=(sg * EYE_X, 0.0, 0.0))
        lens_cup(lc, (sg * EYE_X, 0.0, 0.0))
        m.decal('band', (sg * EYE_X, 0.03, 0.0), normal=(0, 1, 0), up=(0, 0, 1), size=(0.04, 0.012), fg=0x8c2920, worn=0.1, zones=['cy_paint'])
    r = m.part('m_range', pivot=(0, 0.013, 0.01))
    r.box((0.07, 0.035, 0.06), (0, 0.031, 0.01), zone='cy_paint', bevel=0.006)
    r.cyl(0.016, 0.03, (0, 0.03, 0.05), (PI / 2, 0, 0), 'cy_frame', sides=8)
    r.cyl(0.013, 0.006, (0, 0.03, 0.066), (PI / 2, 0, 0), 'cy_lens_red', sides=8)
    r.cyl(0.004, 0.12, (0.025, 0.1, -0.005), zone='cy_steel', sides=5)
    r.box((0.024, 0.02, 0.024), (0.025, 0.165, -0.005), zone='cy_frame', bevel=0.003)
    r.cyl(0.008, 0.008, (0.025, 0.165, 0.009), (PI / 2, 0, 0), 'cy_lens', sides=6)
    r.led((-0.022, 0.05, 0.03), 0.009, 'red', (0, 1, 0))
    m.decal('stencil', (0.0, 0.0495, 0.01), normal=(0, 1, 0), up=(0, 0, 1), size=(0.06, 0.05), text='SV2', fg=0x1e232c, worn=0.3, zones=['cy_paint'])
    m.anchor('port', (EYE_X, 0.02, -0.15), parent='body')
    m.export()


def sensor():
    m = Model('cy_sensor', density=80, max_atlas=256, ground=False, ao_dist=0.08, notes='sensor mast head on the crown')
    b = m.body
    o, top = K.mount_plate(b, m, 0.16, 0.2, t=0.012, bolts=8, scar=0.024, staples=2, bandages=2, seed=6)
    h = m.part('m_head', pivot=(0, top, 0))
    h.cyl(0.06, 0.03, (0, top + 0.015, 0), zone='cy_frame', sides=12)
    h.cyl(0.066, 0.01, (0, top + 0.034, 0), zone='cy_steel', sides=12)
    h.box((0.15, 0.07, 0.12), (0, top + 0.075, 0.01), zone='cy_paint', bevel=0.01)
    h.box((0.13, 0.012, 0.1), (0, top + 0.115, 0.0), zone='cy_frame', bevel=0.004)
    for sg in (-1, 1):
        h.cyl(0.024, 0.05, (sg * 0.042, top + 0.075, 0.085), (PI / 2, 0, 0), 'cy_frame', sides=10)
        h.cyl(0.02, 0.008, (sg * 0.042, top + 0.075, 0.112), (PI / 2, 0, 0), 'cy_lens', sides=10)
        h.box((0.06, 0.006, 0.03), (sg * 0.042, top + 0.103, 0.1), zone='cy_frame', open=('ny',))
    # the radar fin and the aerial
    h.prism([(-0.06, 0.0), (0.05, 0.0), (0.0, 0.1), (-0.07, 0.09)], 0.012, at=(0.0, top + 0.12, -0.02), rot=(0, PI / 2, 0), zone='cy_paint')
    h.cyl(0.004, 0.22, (-0.05, top + 0.22, -0.05), (0.15, 0, -0.1), 'cy_steel', sides=5)
    h.cyl(0.008, 0.012, (-0.052, top + 0.12, -0.04), zone='cy_rubber', sides=6)
    h.led((0.05, top + 0.122, 0.03), 0.011, 'red', (0, 1, 0))
    h.led((0.03, top + 0.122, 0.03), 0.011, 'green', (0, 1, 0))
    K.gland(h, (0, top + 0.05, -0.05), (0, 0, -1), r=0.014)
    m.decal('stencil', (0.0751, top + 0.075, 0.01), normal=(1, 0, 0), up=(0, 1, 0), size=(0.11, 0.05), text='SM-4', fg=0x1e232c, worn=0.3, zones=['cy_paint'])
    m.decal('hazard', (-0.0751, top + 0.075, 0.01), normal=(-1, 0, 0), size=(0.11, 0.025), zones=['cy_paint'])
    m.anchor('port', (0, top + 0.05, -0.08), parent='m_head')
    m.export()


visor()
sensor()
