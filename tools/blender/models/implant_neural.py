"""THE NEURAL IMPLANTS (V9 2.5: N1 Neural Tab, N2 Cortex Chip, N3 Cortex Lattice, N4 Mind Crown), each bolted into the
skull or the brain stem through a stapled, bandaged scar, with the port its cable to the spine socket leaves from.
Frames as _cyber.py (body WRAP, m_* MOUNT, g_* GIRTH):
  implant_tab      on the NECK tube, on the nape just behind the skull (z toward the head): body the plate with its
                   stapled incision, m_coil the copper-wound tab. Anchor port.
  implant_chip     on the HEAD tube, the back of the skull: body the plate, m_chip the cased chip with its heat sink,
                   lamps and two leads into the scalp. Anchor port.
  implant_lattice  on the HEAD tube over the crown: body a lattice of copper ribs pinned through the scalp at every
                   node, m_hub the hub. Anchor port.
  implant_crown    on the HEAD tube behind the eyes: g_band a half-ring of electrode posts from ear to ear (GIRTH,
                   x = +-pi/2 * GIRTH_R), body the plate at the back, m_core the processor, mg_ant0..2 crystal masts (MOUNT on the GIRTH band).
                   Anchor port.
"""
import math

from lib import Model, PI, TAU
import _cyber as K

MODELS = ['implant_tab', 'implant_chip', 'implant_lattice', 'implant_crown']


def tab():
    m = Model('implant_tab', density=128, max_atlas=128, ground=False, ao_dist=0.05, notes='N1 Neural Tab on the nape')
    b = m.body
    o = K.rrect(0.07, 0.09, 0.35, 1)
    K.plate(b, o, 0.008, at=(0, 0, 0), zone='cy_frame', rings=1, step=0.03)
    for x, z in ((-0.024, -0.032), (0.024, 0.032), (-0.024, 0.032), (0.024, -0.032)):
        b.bolt((x, 0.008, z), (0, 1, 0), 0.012, 'cy_steel')
    K.scar_ring(b, K.offset(o, 0.012), w=0.016, h=0.005, seed=2, step=0.025)
    # the incision it went in through, stapled shut, running up to the skull
    K.scar_line(b, [(0.0, 0.0, 0.055), (0.006, 0.0, 0.09), (-0.004, 0.0, 0.13)], w=0.014, h=0.005, seed=4)
    for z in (0.07, 0.095, 0.12):
        K.staple(b, (0.0, 0.003, z), (1, 0, 0), 0.022)
    K.bandage(b, m, (-0.06, -0.03), (0.055, 0.015), w=0.035, lift=0.014, seed=3)
    c = m.part('m_coil', pivot=(0, 0.008, 0))
    c.cyl(0.011, 0.07, (0, 0.022, 0), (PI / 2, 0, 0), 'cy_frame', sides=8)
    for i in range(5):
        c.cyl(0.016, 0.009, (0, 0.022, -0.024 + i * 0.012), (PI / 2, 0, 0), 'cy_copper', sides=8)
    for sg in (-1, 1):
        c.cyl(0.004, 0.02, (sg * 0.02, 0.022, -0.03), zone='cy_brass', sides=5)
    c.led((0.022, 0.012, 0.03), 0.01, 'teal', (0, 1, 0))
    c.hose([(0, 0.022, -0.04), (0, 0.016, -0.06), (0, 0.012, -0.075)], 0.005, zone='cable_red')
    m.anchor('port', (0, 0.012, -0.08), parent='m_coil')
    m.export()


def chip():
    m = Model('implant_chip', density=96, max_atlas=128, ground=False, ao_dist=0.06, notes='N2 Cortex Chip on the back of the skull')
    b = m.body
    o, top = K.mount_plate(b, m, 0.12, 0.14, t=0.01, bolts=6, scar=0.02, staples=2, bandages=1, seed=5)
    # the leads into the scalp in front: weeping holes
    for sg in (-1, 1):
        c = (sg * 0.035, 0.0, 0.11)
        K.scar_ring(b, K.rrect(0.03, 0.028, 0.5, 1), w=0.014, h=0.005, at=c, zone='scar_raw', seed=7 + sg, step=0.02)
    h = m.part('m_chip', pivot=(0, top, 0))
    h.box((0.085, 0.03, 0.1), (0, top + 0.015, 0), zone='cy_frame', bevel=0.006)
    for i in range(6):
        h.box((0.08, 0.016, 0.004), (0, top + 0.038, -0.04 + i * 0.016), zone='cy_steel', open=('ny',))
    h.box((0.03, 0.004, 0.02), (0.02, top + 0.031, 0.055), zone='cy_lens')
    h.led((-0.02, top + 0.032, 0.05), 0.01, 'teal', (0, 1, 0))
    h.led((-0.004, top + 0.032, 0.05), 0.01, 'green', (0, 1, 0))
    for sg in (-1, 1):
        h.hose([(sg * 0.025, top + 0.012, 0.05), (sg * 0.03, top + 0.01, 0.08), (sg * 0.035, 0.008, 0.11)], 0.005, zone='cable_red')
    K.gland(h, (0, top + 0.014, -0.05), (0, 0, -1), r=0.01)
    m.decal('stencil', (0.0431, top + 0.015, 0.0), normal=(1, 0, 0), up=(0, 1, 0), size=(0.09, 0.03), text='N2', fg=0x8e9190, worn=0.3, zones=['cy_frame'])
    m.anchor('port', (0, top + 0.014, -0.07), parent='m_chip')
    m.export()


def lattice():
    m = Model('implant_lattice', density=96, max_atlas=256, ground=False, ao_dist=0.06, notes='N3 Cortex Lattice over the crown')
    b = m.body
    xs = (-0.07, 0.0, 0.07)
    zs = (-0.08, 0.0, 0.08)
    for x in xs:
        K.plate(b, K.rrect(0.014, 0.19, 0.4, 1), 0.006, at=(x, 0.002, 0.0), zone='cy_copper', rings=1, step=0.05)
    for z in zs:
        K.plate(b, K.rrect(0.17, 0.014, 0.4, 1), 0.006, y=0.008, at=(0.0, 0, z), zone='cy_copper', rings=1, step=0.05)
    for i, x in enumerate(xs):
        for j, z in enumerate(zs):
            b.cyl(0.008, 0.012, (x, 0.02, z), zone='cy_steel', sides=6)
            if (i + j) % 2 == 0:
                K.scar_ring(b, K.rrect(0.03, 0.03, 0.5, 1), w=0.012, h=0.004, at=(x, 0, z), zone='scar_raw', seed=i * 3 + j, step=0.02)
    K.scar_ring(b, K.rrect(0.21, 0.23, 0.35, 1), w=0.02, h=0.006, seed=11, step=0.05)
    K.staples_on(b, K.rrect(0.21, 0.23, 0.35, 1), every=1, w=0.026)
    K.bandage(b, m, (-0.13, 0.1), (0.0, 0.14), w=0.04, lift=0.012, seed=6)
    K.bandage(b, m, (0.12, -0.13), (0.06, -0.02), w=0.04, lift=0.02, seed=8)
    h = m.part('m_hub', pivot=(0, 0.014, -0.0))
    h.cyl(0.03, 0.022, (0, 0.025, 0), zone='cy_frame', sides=8)
    h.cyl(0.02, 0.012, (0, 0.042, 0), zone='cy_paint', sides=8)
    h.led((0, 0.048, 0), 0.012, 'cyan', (0, 1, 0))
    K.gland(h, (0, 0.026, -0.03), (0, 0, -1), r=0.009)
    m.anchor('port', (0, 0.026, -0.05), parent='m_hub')
    m.export()


def crown():
    m = Model('implant_crown', density=96, max_atlas=256, ground=False, ao_dist=0.08, notes='N4 Mind Crown')
    R = K.GIRTH_R
    g = m.part('g_band')
    n = 9
    x0, x1 = -PI * R * 0.5, PI * R * 0.5
    for i in range(n):
        x = x0 + (x1 - x0) * (i + 0.5) / n
        K.plate(g, K.rrect((x1 - x0) / n - 0.012, 0.05, 0.3, 1), 0.016, at=(x, 0.008, 0.0), zone='cy_brass' if i % 2 else 'cy_frame', side='cy_frame', rings=1, step=0.06)
        g.cyl(0.006, 0.05, (x, 0.04, 0.0), zone='cy_steel', sides=5)
        g.cyl(0.009, 0.012, (x, 0.068, 0.0), zone='cy_lens', sides=6)
        K.girth_strip(g, 0.0, 0.07, 0.0, 0.004, 'scar_raw' if i % 3 == 0 else 'scar', x0=x - 0.03, x1=x + 0.03, step=0.03)
    K.girth_strip(g, -0.045, 0.03, 0.0, 0.005, 'bandage', x0=x0, x1=x1, step=0.08)
    b = m.body
    o, top = K.mount_plate(b, m, 0.13, 0.12, at=(0, 0, -0.1), t=0.01, bolts=6, scar=0.02, bandages=1, seed=9)
    c = m.part('m_core', pivot=(0, top, -0.1))
    c.box((0.1, 0.04, 0.09), (0, top + 0.02, -0.1), zone='cy_frame', bevel=0.008)
    c.box((0.06, 0.012, 0.05), (0, top + 0.046, -0.1), zone='cy_lens')
    c.led((0.035, top + 0.042, -0.07), 0.01, 'violet' if False else 'cyan', (0, 1, 0))
    K.gland(c, (0, top + 0.02, -0.148), (0, 0, -1), r=0.011)
    m.decal('stencil', (0.0501, top + 0.02, -0.1), normal=(1, 0, 0), up=(0, 1, 0), size=(0.08, 0.035), text='N4', fg=0xcea457, worn=0.25, zones=['cy_frame'])
    m.anchor('port', (0, top + 0.02, -0.17), parent='m_core')
    for k, x in enumerate((-0.3, 0.0, 0.3)):
        a = m.part('mg_ant%d' % k, pivot=(x, 0.024, 0.0))
        a.cyl(0.008, 0.11, (x, 0.08, 0.0), zone='cy_steel', sides=6)
        a.cyl(0.016, 0.03, (x, 0.145, 0.0), zone='cy_lens', sides=6, r2=0.004)
        a.cyl(0.014, 0.012, (x, 0.03, 0.0), zone='cy_brass', sides=6)
    m.export()


tab()
chip()
lattice()
crown()
