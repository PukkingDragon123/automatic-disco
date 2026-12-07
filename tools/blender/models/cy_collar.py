"""NEURAL CONTROL COLLAR (cy_collar, catalog: electrodes into the brain stem and a control module). On the neck tube
(z along the neck toward the head, 0 the collar's centre line):
  g_band     GIRTH: the articulated steel collar (segments on hinge pins, a clamp lug under the throat), electrode screws
             driven through it into the neck, bloodied bandage peeking out under both edges, a stapled scar
  body       WRAP: the electrode sites in front of the collar: two puckered, weeping holes with their pins and leads
  m_module   MOUNT on the nape: the control module (lid screws, status lamps, a stub aerial, NC-7). Anchors lead (the
             electrode lead to the skull leaves here, toward +z) and port (the cable back to the spine socket, -z)
"""
import math

from lib import Model, PI, TAU
import _cyber as K

MODELS = ['cy_collar']


def build():
    m = Model('cy_collar', density=64, max_atlas=256, ground=False, ao_dist=0.1, notes='neck collar (GIRTH), electrode sites, nape module')
    R = K.GIRTH_R
    g = m.part('g_band')
    n = 14
    seg = TAU * R / n
    for i in range(n):
        x = -PI * R + seg * (i + 0.5)
        if abs(x) < seg * 0.9:
            continue    # the module's saddle sits there
        K.plate(g, K.rrect(seg - 0.014, 0.12, 0.25, 1), 0.024, at=(x, 0.006, 0.0), zone='cy_frame' if i % 2 else 'cy_paint', side='cy_frame', rings=1, step=0.07)
        g.cyl(0.008, 0.13, (x + seg / 2, 0.022, 0.0), (PI / 2, 0, 0), 'cy_steel', sides=5)
        if i in (3, 10):
            g.bolt((x, 0.03, 0.0), (0, 1, 0), 0.028, 'cy_steel', washer=True)
    # the saddle under the module
    K.plate(g, K.rrect(seg * 1.9, 0.13, 0.2, 1), 0.028, at=(0.0, 0.006, 0.0), zone='cy_frame', rings=1, step=0.07)
    for sg in (-1, 1):
        g.box((0.034, 0.06, 0.1), (sg * PI * R * 0.965, 0.036, 0.0), zone='cy_frame', open=('ny',))
    g.cyl(0.012, 0.14, (PI * R * 0.9, 0.05, 0.0), (0, 0, PI / 2), 'cy_steel', sides=6)
    # gauze under both edges, the scar where the collar chafes
    for z, w in ((-0.075, 0.04), (0.075, 0.04)):
        K.girth_strip(g, z, w, 0.0, 0.005, 'bandage', step=0.12)
    K.girth_strip(g, 0.1, 0.022, 0.0, 0.007, 'scar', step=0.12)
    for i in range(10):
        x = -PI * R + TAU * R * (i + 0.5) / 10
        K.staple(g, (x, 0.006, 0.1), (0, 0, 1), 0.03)
    m.decal('band', (0.9, 0.006, -0.075), normal=(0, 1, 0), up=(0, 0, 1), size=(0.3, 0.035), fg=K.BLOOD, worn=0.5, seed=2, zones=['bandage'])
    m.decal('band', (-1.1, 0.006, 0.075), normal=(0, 1, 0), up=(0, 0, 1), size=(0.2, 0.035), fg=K.BLOOD, worn=0.55, seed=5, zones=['bandage'])

    # the electrode sites in front of the collar (WRAP, metres): weeping holes, pins, leads up to the module
    b = m.body
    for sg in (-1, 1):
        c = (sg * 0.075, 0.0, 0.16)
        K.scar_ring(b, K.rrect(0.05, 0.045, 0.5, 1), w=0.022, h=0.007, at=c, zone='scar_raw', seed=3 + sg, step=0.03)
        b.cyl(0.009, 0.03, (c[0], 0.012, c[2]), zone='cy_steel', sides=6)
        b.cyl(0.016, 0.008, (c[0], 0.004, c[2]), zone='cy_copper', sides=6)
        b.hose([(c[0], 0.026, c[2]), (sg * 0.05, 0.05, 0.11), (sg * 0.03, 0.07, 0.07)], 0.006, zone='cable_red')
        K.staple(b, (c[0] + sg * 0.03, 0.004, c[2] + 0.02), (1, 0, 0.6), 0.026)

    # the control module (MOUNT on the nape, its pivot on the saddle)
    top = 0.034
    md = m.part('m_module', pivot=(0, top, 0))
    md.box((0.16, 0.06, 0.12), (0, top + 0.03, 0), zone='cy_paint', bevel=0.01)
    md.box((0.17, 0.01, 0.13), (0, top + 0.064, 0), zone='cy_rubber')
    md.box((0.15, 0.014, 0.11), (0, top + 0.076, 0), zone='cy_frame', bevel=0.005)
    for x in (-0.06, 0.06):
        for z in (-0.04, 0.04):
            md.bolt((x, top + 0.083, z), (0, 1, 0), 0.013, 'cy_steel')
    md.led((0.035, top + 0.083, 0.0), 0.013, 'green', (0, 1, 0))
    md.led((0.0, top + 0.083, 0.0), 0.013, 'amber', (0, 1, 0))
    md.led((-0.035, top + 0.083, 0.0), 0.013, 'red', (0, 1, 0))
    md.cyl(0.006, 0.16, (0.065, top + 0.16, -0.045), (0.35, 0, 0), 'cy_steel', sides=5)
    md.cyl(0.011, 0.012, (0.065, top + 0.085, -0.03), zone='cy_rubber', sides=6)
    K.gland(md, (0, top + 0.028, 0.062), (0, 0, 1), r=0.014)
    K.gland(md, (0, top + 0.028, -0.062), (0, 0, -1), r=0.016)
    m.decal('stencil', (0.0805, top + 0.032, 0.0), normal=(1, 0, 0), up=(0, 1, 0), size=(0.11, 0.05), text='NC-7', fg=0x1e232c, worn=0.3, zones=['cy_paint'])
    m.decal('hazard', (-0.0805, top + 0.032, 0.0), normal=(-1, 0, 0), size=(0.1, 0.025), zones=['cy_paint'])
    m.anchor('lead', (0, top + 0.028, 0.085), parent='m_module')
    m.anchor('port', (0, top + 0.028, -0.09), parent='m_module')
    m.export()


build()
