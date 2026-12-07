"""THE SPINE SOCKET and the cable kit every fitted cyborg wears (art-cyber; _cyber.py has the node frames):
  body     WRAP on the withers (the creature standard's 'back' socket): the mounting plate bolted into the spine
           through a stapled, bandaged scar
  m_box    MOUNT: the junction box on it with its glands. Anchors socket_front (the lead up the neck to the neural
           implant leaves here) and socket_back (the parts' cables come in here).
  clip     WRAP: a saddle clip stapled into the hide that holds a cable down (the runtime sets one every ~30 cm)
  cable    STRETCH (y 0 -> 0.5): one span of armoured conduit, an open 6-sided sleeve; the runtime sweeps it along each
           cable's path over the hide
  staple   a single surgical skin staple (graft seams: src/life/anatomy/real/compose.ts sets them along the scar)
"""
from lib import Model, PI
import tex
import _cyber as K

MODELS = ['cy_spine']

tex.ZONES.setdefault('cy_conduit', tex.Z(ramp=tex.ramp('basalt'), base=2.2, pat='cleats', wear=0.0, grime=0.6, noise=0.35, edge=0.5))


def build():
    m = Model('cy_spine', density=64, max_atlas=256, ground=False, ao_dist=0.12, notes='spine socket, cable clip, conduit span, skin staple')
    s = m.body
    o, top = K.mount_plate(s, m, 0.26, 0.36, at=(0, 0, 0), bolts=8, seed=3)
    # the junction box (MOUNT): a cast body, a gasketed lid with its screws, glands fore and aft
    s = m.part('m_box', pivot=(0, top, 0))
    s.box((0.17, 0.07, 0.24), (0, top + 0.035, 0), zone='cy_paint', bevel=0.012)
    s.box((0.18, 0.012, 0.25), (0, top + 0.075, 0), zone='cy_rubber', bevel=0.003)
    s.box((0.16, 0.016, 0.23), (0, top + 0.089, 0), zone='cy_frame', bevel=0.006)
    for x in (-0.065, 0.065):
        for z in (-0.095, 0.095):
            s.bolt((x, top + 0.097, z), (0, 1, 0), 0.016, 'cy_steel')
    for i, x in enumerate((-0.05, 0.0, 0.05)):
        K.gland(s, (x, top + 0.032, -0.12), (0, 0, -1), r=0.016)
    K.gland(s, (0, top + 0.036, 0.12), (0, 0, 1), r=0.024)
    for sg in (-1, 1):
        K.gland(s, (sg * 0.085, top + 0.032, -0.06), (sg, 0, 0), r=0.014)
    s.led((0.04, top + 0.097, 0.06), 0.014, 'green', (0, 1, 0))
    s.led((0.04, top + 0.097, 0.03), 0.014, 'amber', (0, 1, 0))
    m.decal('stencil', (-0.02, top + 0.097, 0.0), normal=(0, 1, 0), up=(0, 0, 1), size=(0.16, 0.09), text='SP07', fg=0x1e232c, worn=0.3, zones=['cy_frame'])
    m.decal('hazard', (0, top + 0.035, 0.1201), normal=(0, 0, 1), size=(0.16, 0.03), zones=['cy_paint'])
    m.anchor('socket_front', (0, top + 0.036, 0.16), parent='m_box')
    m.anchor('socket_back', (0, top + 0.032, -0.15), parent='m_box')

    # a cable clip stapled into the hide
    X = 0.6
    c = m.part('clip', pivot=(X, 0, 0))
    K.plate(c, K.rrect(0.075, 0.05, 0.3, 1), 0.006, at=(X, 0, 0), zone='cy_frame')
    c.tube([(X - 0.03, 0.006, 0), (X - 0.026, 0.036, 0), (X + 0.026, 0.036, 0), (X + 0.03, 0.006, 0)], 0.005, 'cy_steel', sides=4, bend=0.008)
    for sg in (-1, 1):
        K.staple(c, (X + sg * 0.03, 0.006, 0.033 * sg), (0, 0, 1), 0.022)
    K.scar_line(c, [(X - 0.05, 0, -0.03), (X, 0, -0.034), (X + 0.05, 0, -0.03)], w=0.014, h=0.004)

    # one span of conduit: an open sleeve the runtime sweeps
    X = 1.0
    k = m.part('cable', pivot=(X, 0, 0))
    k.cyl(0.022, 0.5, (X, 0.25, 0), zone='cy_conduit', sides=6, caps=(False, False))

    # a skin staple
    X = 1.4
    st = m.part('staple', pivot=(X, 0, 0))
    K.staple(st, (X, 0, 0), (1, 0, 0), 0.03)
    m.export()


build()
