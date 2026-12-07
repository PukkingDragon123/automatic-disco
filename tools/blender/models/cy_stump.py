"""THE STUMP KIT: where a limb was cut for a cyber replacement (cy_hydfore, cy_hydhind, cy_digclaw, and a tool arm in
place of a forearm). The runtime (src/life/cyber/parts.ts) hides the limb from the cut down and fits:
  g_cuff  GIRTH on the stump (the LEG tube: z down the limb, 0 the cut, x round it from the front): the clamp band of
          segments bolted into the bone, the stapled scar above it, a bloodied bandage wrap, the 07 stencil
  body    RIGID, the socket cup the stump sits in (local +y down the limb from its rim at y = 0; radius 0.09 at the
          rim): pressed steel, a rolled rim, a flange and the clevis the replacement hangs from
"""
from lib import Model
import _cyber as K

MODELS = ['cy_stump']


def build():
    m = Model('cy_stump', density=56, max_atlas=256, ground=False, ao_dist=0.1, notes='stump cuff (GIRTH) and socket cup (body, RIGID)')
    K.limb_cuff(m, seed=1)
    K.socket_cup(m, (0.0, 0.0, 0.0), name='body')
    m.export()


build()
