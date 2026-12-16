"""THE MODE DOCK as a pixel-art machine (UI remake): modelled in Blender at ONE UNIT = ONE ART PIXEL, rendered 4x
over and reduced to crisp pixels by pixelize.py (2 CSS px an art pixel in the game).

    tools/blender/.venv/bin/python tools/blender/ui2/dock_px.py [raw_out_dir]     (then pixelize.py)

The machine is modular so the HUD can show 4 or 5 modes: a left GEAR CAP, a BAY per mode and a right ENCODER CAP.
Everything that crosses the bays (frame, deck, guide rods, lead screw) is one long object whose paint noise repeats
every bay (P = BAY), and all the lights are directional, so the bays tile with no seam; each bay's olive module plate
has its own wear, giving three bay tiles (pixelize.py averages the shared parts and adds hand-set marks).

  bay (44 x 64): a pushbutton well (a 36 px opening in a steel bezel; the 32 px pixel icon sits on the button's lens),
                 a key tag, a name slot and a lamp under it; the guide deck across the top (two rods, the lead screw)
  gear cap:      a window onto the gear train that drives the screw (big gear, pinion, idler); the rods' pillow block
  encoder cap:   a window onto the slotted encoder disc and its optical fork; the far pillow block
  carriage:      safety yellow, rides the rods and points down at the selected mode (its shadow is in its sprite)

Renders (raw RGBA, 4 px a unit, all the same frame so pixelize.py crops by unit coordinates):
  base            everything at rest
  gears_{0..3}    the gear window only, one big-gear tooth of rotation (loops)
  enc_{0..3}      the encoder window only, one hole of rotation (loops)
  screw           the lead screw only (its thread repeats every 4 px: the HUD scrolls it)
  carriage        the carriage alone with the shadow it casts
  btn_{up,dn}_{off,yellow,green,blue,orange,red}   the middle bay's button, up or pressed, its lens dark or lit
  lamp_{amber,green,red}                           the middle bay's lamp lit
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'ui'))
import bpy  # noqa: E402,I001
import bmesh  # noqa: E402
from _ind import (TAU, NB, bevel, circle, flat, metal, prism, rect, ring, reset, smooth, srgb, sun, link, _mesh)  # noqa: E402

OUT = os.path.abspath(sys.argv[-1]) if len(sys.argv) > 1 and not sys.argv[-1].endswith('.py') else os.path.join(HERE, 'raw')
SS = 4                                   # render px a unit (art px)
SAMPLES = int(os.environ.get('SAMPLES', '40'))
BAY, NB_ = 44, 3                         # bay pitch; bays in the scene (the middle one is the tile)
H = 64                                   # body height
X0, X1 = -22, BAY * NB_ + 20             # body ends (caps 22 and 20 wide)
FX0, FX1, FY0, FY1 = X0 - 2, X1 + 2, -2, H + 2   # the render frame (units)
FRAMES = 4
# rows (units, y up)
LABEL = (1, 8)                           # key tag, name slot and lamp
WELL_C, WELL_O, WELL_B = 29, 36, 40      # well centre y, opening, bezel
DECK = (50, 62)                          # the guide's channel
ROD_Y, SCREW_Y = (52, 60), 56
ROD_R, SCREW_R, ROD_Z, SCREW_Z = 1.0, 2.0, 2.5, 2.3
DX0, DX1 = -9, X1 - 11                   # channel ends (inside the caps)
# the gear train (left cap): big gear, pinion over it, idler over that
GW = (-18, 12, -4, 43)                   # window x0 y0 x1 y1
M = 1.2
GB = dict(T=10, c=(-11.0, 20.0))
GP = dict(T=6, c=(-11.0, 20.0 + M * 8))
GI = dict(T=6, c=(-11.0, 20.0 + M * 8 + M * 6))
# the encoder (right cap)
EC, ER = (X1 - 10.0, 29.0), 7.0
LAMPS = {'amber': '#d7a856', 'green': '#5fae62', 'red': '#cf4a3c'}
LENS = {'yellow': '#e0b02a', 'green': '#4f9e5a', 'blue': '#4a7fc0', 'orange': '#e2732a', 'red': '#c8443c'}


# ---------------------------------------------------------------- shapes in pixel units
def box(x0, y0, x1, y1, ch=0.0):
    return rect(x1 - x0, y1 - y0, ch, (x0 + x1) / 2, (y0 + y1) / 2)


def cut(obj, pts, z0=-5.0, z1=9.0):
    c = prism('cutter', pts, z0, z1, None)
    md = obj.modifiers.new('cut', 'BOOLEAN')
    md.operation, md.object, md.solver = 'DIFFERENCE', c, 'EXACT'
    c.hide_render = c.hide_viewport = True
    return c


def cylx(name, r, x0, x1, y, z, mat, n=32):
    """a cylinder along world x, built in world coordinates (its object coordinates are the world's)"""
    bm = bmesh.new()
    a = [bm.verts.new((x0, y + r * math.cos(TAU * i / n), z + r * math.sin(TAU * i / n))) for i in range(n)]
    b = [bm.verts.new((x1, y + r * math.cos(TAU * i / n), z + r * math.sin(TAU * i / n))) for i in range(n)]
    bm.faces.new(list(reversed(a)))
    bm.faces.new(b)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[j], b[i]))
    return smooth(_mesh(name, bm, mat))


def bolt(x, y, z, mat, r=0.95, rot=0.3):
    w = prism('washer', circle(r * 1.3, 24, x, y), z, z + 0.25, mat)
    h = prism('hex', circle(r, 6, x, y, rot), z + 0.25, z + 0.85, mat)
    bevel(h, 0.25, 1, 30)
    return [w, h]


def gear_outline(T, pr, phase, m):
    """spur gear outline: broad flat-topped teeth (pixel-readable), tooth centres at phase + i * pitch"""
    ra, rd, p = pr + m, pr - 1.1 * m, TAU / T
    pts = []
    for i in range(T):
        c = phase + i * p
        for a, r in ((c - 0.36 * p, rd), (c - 0.2 * p, ra), (c + 0.2 * p, ra), (c + 0.36 * p, rd)):
            pts.append((r * math.cos(a), r * math.sin(a)))
    return pts


def gear(name, T, c, phase, z0, z1, mat, hub, holes=0):
    pr = M * T / 2
    out = [(x + c[0], y + c[1]) for x, y in gear_outline(T, pr, phase, M)]
    o = prism(name, out, z0, z1, mat)
    objs = [o]
    if holes:
        hr, rr = 0.95, pr * 0.55
        for k in range(holes):
            a = phase + TAU * (k + 0.5) / holes
            objs.append(cut(o, circle(hr, 16, c[0] + rr * math.cos(a), c[1] + rr * math.sin(a))))
    bevel(o, 0.35, 1, 30)
    hb = prism(name + '_hub', circle(1.5, 24, *c), z1, z1 + 0.5, hub)
    bevel(hb, 0.3, 1, 30)
    nut = prism(name + '_nut', circle(0.9, 6, c[0], c[1], phase), z1 + 0.5, z1 + 1.0, hub)
    return [o, hb, nut]


# ---------------------------------------------------------------- materials (pixel-scale: few, big, deliberate marks)
def pxpaint(name, col, P=BAY, seed=0.0, wear=0.35, grime=0.8, rough=0.6):
    """painted cast metal: gentle tone drift, bare steel worn on convex edges, grime in the crevices"""
    s = NB(name)
    tone = s.noise(P, 1.4, 3, 0.5, seed=seed)
    base = s.mixc(tone, srgb(col, 0.97), srgb(col, 1.03))
    edge = s.math('SUBTRACT', 1.0, s.ao(0.7, inside=True))
    n = s.noise(P, 4.0, 4, 0.6, seed=seed + 3)
    chip = s.step(s.math('ADD', s.math('MULTIPLY', edge, 1.3 * wear), s.math('MULTIPLY', n, 0.5)), 0.78, 0.8)
    base = s.mixc(chip, base, srgb('#8c8f8c'))
    crev = s.math('SUBTRACT', 1.0, s.ao(1.6))
    base = s.mixc(s.math('MINIMUM', s.math('MULTIPLY', crev, 1.1 * grime), 0.8), base, srgb('#17150f'))
    return s.out(base, s.math('MULTIPLY', chip, 0.8), s.math('SUBTRACT', rough, s.math('MULTIPLY', chip, 0.25)))


def thread(pitch=4.0):
    """the lead screw: polished steel cut by a helical groove, one turn every `pitch` px along x"""
    s = NB('thread')
    x, y, z = s.co()
    at = s.new('ShaderNodeMath', operation='ARCTAN2')
    s.put(at.inputs[0], s.math('SUBTRACT', z, SCREW_Z))
    s.put(at.inputs[1], s.math('SUBTRACT', y, SCREW_Y))
    f = s.math('FRACT', s.math('ADD', s.math('DIVIDE', x, pitch), s.math('DIVIDE', at.outputs[0], TAU)))
    crest = s.math('ABSOLUTE', s.math('SUBTRACT', f, 0.5))
    groove = s.step(crest, 0.2, 0.26)
    base = s.mixc(groove, srgb('#c3c6c4'), srgb('#2a2824'))
    return s.out(base, 1.0, s.math('ADD', 0.25, s.math('MULTIPLY', groove, 0.4)), s.bump(crest, 1.0, 0.5))


def pxmetal(name, col, rough=0.35, grime=0.6):
    """metal for pixel art: one flat colour, its shading left to the light and the 1 px chamfers"""
    s = NB(name)
    crev = s.math('SUBTRACT', 1.0, s.ao(1.2))
    base = s.mixc(s.math('MINIMUM', s.math('MULTIPLY', crev, grime), 0.7), srgb(col), srgb('#17150f'))
    return s.out(base, 0.6, rough)


def smoked(name, col=None, k=0.0, c=None):
    """a pushbutton lens: smoked glass, or lit from behind in `col`, brightest at the lamp behind its centre `c`"""
    s = NB(name)
    if col:
        x, y, _ = s.co()
        dx, dy = s.math('SUBTRACT', x, c[0]), s.math('SUBTRACT', y, c[1])
        d = s.math('DIVIDE', s.math('SQRT', s.math('ADD', s.math('MULTIPLY', dx, dx), s.math('MULTIPLY', dy, dy))), 17.0)
        glow = s.math('MAXIMUM', s.math('SUBTRACT', 1.0, s.math('MULTIPLY', s.math('MULTIPLY', d, d), 0.85)), 0.12)
        s.out(srgb(col, 0.18), 0.0, 0.15, emit=srgb(col, 0.6), emit_k=s.math('MULTIPLY', glow, k), coat=1.0)
    else:
        s.out(srgb('#211f1b'), 0.0, 0.12, coat=1.0)
    return s.m


class Mats:
    def __init__(self):
        self.olive = pxpaint('olive', '#5a5e3c', seed=2.0)
        self.module = [pxpaint(f'olive_m{b}', '#5a5e3c', seed=17.0 + 9.0 * b, wear=0.8) for b in range(NB_)]
        self.frame = pxpaint('frame', '#3b3e3a', seed=12.0, wear=0.8, grime=1.2)
        self.deck = pxpaint('deck', '#2f312c', seed=5.0, wear=0.6, grime=1.3)
        self.dark = pxpaint('dark', '#1c1e1e', seed=7.0, wear=0.2)
        self.paper = pxpaint('paper', '#a39a7e', seed=9.0, wear=0.2, grime=0.6, rough=0.5)
        self.yellow = pxpaint('yellow', '#c99a1c', seed=11.0, wear=0.5)
        self.steel = pxmetal('steel', '#8f9392', rough=0.4)
        self.polished = pxmetal('polished', '#c6c9c8', rough=0.22, grime=0.3)
        self.gear = pxmetal('gear', '#a3a198', rough=0.4, grime=0.2)
        self.collar = pxmetal('collar', '#585b5a', rough=0.45)
        self.bronze = pxmetal('bronze', '#a07e48', rough=0.34)
        self.bolt = pxmetal('bolt', '#6a6c6a', rough=0.42)
        self.brass = pxmetal('brass', '#a8873e', rough=0.32)
        self.oil = flat('oil', '#0e0f0e', rough=0.15)
        self.lens = smoked('lens')
        s = NB('lamp_off')
        self.lamp_off = s.out(srgb('#3a2c1a'), 0.0, 0.1, coat=1.0)


# ---------------------------------------------------------------- the machine
def body_outline():
    return [(X0 + 6, H), (X0, H - 6), (X0, 3), (X0 + 3, 0), (X1 - 3, 0), (X1, 3), (X1, H - 6), (X1 - 6, H)]


def build(M_):
    S = dict(static=[], bays=[], buttons=[], lamps=[], screw=[], gears=[], enc=[], floors=[])
    body = prism('body', body_outline(), 0.0, 2.2, M_.frame)
    # the guide's channel, the wells, the name slots, the two windows
    cut(body, box(DX0, DECK[0], DX1, DECK[1]), 1.2, 9)
    for b in range(NB_):
        x0 = b * BAY
        cut(body, box(x0 + 22 - WELL_O / 2, WELL_C - WELL_O / 2, x0 + 22 + WELL_O / 2, WELL_C + WELL_O / 2))
    cut(body, box(*GW, ch=3))
    cut(body, circle(ER, 48, *EC))
    bevel(body, 1.0, 1, 40)
    S['static'].append(body)
    # the modules: an olive plate per bay (2 px seams of the dark frame between), a cast plate on each cap
    for b in range(NB_):
        x0 = b * BAY
        pl = prism('module', box(x0 + 1, 1, x0 + BAY - 1, DECK[0] - 1, 1.5), 2.0, 3.2, M_.module[b])
        cut(pl, box(x0 + 22 - WELL_O / 2, WELL_C - WELL_O / 2, x0 + 22 + WELL_O / 2, WELL_C + WELL_O / 2))
        cut(pl, box(x0 + 11, LABEL[0], x0 + 36, LABEL[1]), 2.6, 9)
        bevel(pl, 1.0, 1, 40)
        S['static'].append(pl)
    cl = prism('capL', [(X0 + 6, H - 1), (-1, H - 1), (-1, 1), (X0 + 3, 1), (X0 + 1, 3), (X0 + 1, H - 6)], 2.0, 3.4, M_.olive)
    cut(cl, box(DX0 - 0.5, DECK[0] - 1, 0, DECK[1] + 1))
    cut(cl, box(*GW, ch=3))
    for i in range(2):
        cut(cl, box(X0 + 5, 2 + 3 * i, -4, 4 + 3 * i), 2.6, 9)
    bevel(cl, 1.0, 1, 40)
    cr = prism('capR', [(BAY * NB_ + 1, 1), (X1 - 3, 1), (X1 - 1, 3), (X1 - 1, H - 6), (X1 - 6, H - 1), (BAY * NB_ + 1, H - 1)], 2.0, 3.4, M_.olive)
    cut(cr, box(BAY * NB_, DECK[0] - 1, DX1 + 0.5, DECK[1] + 1))
    cut(cr, circle(ER, 48, *EC))
    for i in range(2):
        cut(cr, box(BAY * NB_ + 4, 2 + 3 * i, X1 - 5, 4 + 3 * i), 2.6, 9)
    bevel(cr, 1.0, 1, 40)
    S['static'] += [cl, cr]
    deck = prism('deckfloor', box(DX0, DECK[0], DX1, DECK[1]), 1.1, 1.25, M_.deck)
    S['static'].append(deck)
    for ry in ROD_Y:
        S['static'].append(cylx('rod', ROD_R, DX0, DX1, ry, ROD_Z, M_.polished))
    S['screw'].append(cylx('screw', SCREW_R, DX0 + 2, DX1 - 2, SCREW_Y, SCREW_Z, thread()))
    # pillow blocks at both ends of the guide, bolted down
    for bx0, bx1 in ((DX0, DX0 + 5), (DX1 - 5, DX1)):
        pb = prism('pblock', box(bx0, DECK[0] - 0.5, bx1, DECK[1] + 0.5, 1.0), 1.2, 4.8, M_.steel)
        bevel(pb, 1.0, 1, 30)
        S['static'] += [pb] + bolt((bx0 + bx1) / 2, DECK[0] + 1.6, 4.8, M_.bolt, 0.9, 0.2) + bolt((bx0 + bx1) / 2, DECK[1] - 1.6, 4.8, M_.bolt, 0.9, 0.7)
    # ---- the bays
    for b in range(NB_):
        x0, cx = b * BAY, b * BAY + 22
        bz = ring('bezel', box(cx - WELL_B / 2, WELL_C - WELL_B / 2, cx + WELL_B / 2, WELL_C + WELL_B / 2, 2.0),
                  box(cx - WELL_O / 2, WELL_C - WELL_O / 2, cx + WELL_O / 2, WELL_C + WELL_O / 2, 1.0), 2.8, 4.2, M_.steel)
        bevel(bz, 1.0, 1, 30)
        fl = prism('wfloor', box(cx - WELL_O / 2 - 0.5, WELL_C - WELL_O / 2 - 0.5, cx + WELL_O / 2 + 0.5, WELL_C + WELL_O / 2 + 0.5), -0.6, 0.0, M_.oil)
        tag = prism('tag', box(x0 + 2, LABEL[0], x0 + 10, LABEL[1], 0.6), 2.6, 3.6, M_.paper)
        bevel(tag, 0.5, 1, 30)
        slot = prism('slot', box(x0 + 11, LABEL[0], x0 + 36, LABEL[1]), 2.4, 2.7, M_.dark)
        lr = ring('lampring', circle(2.5, 24, x0 + 39.5, 4.5), circle(1.5, 24, x0 + 39.5, 4.5), 2.8, 3.7, M_.steel)
        bevel(lr, 0.4, 1, 30)
        ln = prism('lamp', circle(1.6, 24, x0 + 39.5, 4.5), 2.6, 3.3, M_.lamp_off)
        smooth(ln)
        S['static'] += [bz, fl, tag, slot, lr]
        S['lamps'].append(ln)
        S['buttons'].append(button(M_, cx, False, None))
    # ---- the gear cap (left): window, floor, the train, four bolts, a brass maker's plate
    gfl = prism('gfloor', box(GW[0] - 1, GW[1] - 1, GW[2] + 1, GW[3] + 1), -0.6, 0.0, M_.oil)
    S['floors'].append(gfl)
    for x, y in ((X0 + 2.5, GW[1] + 1), (X0 + 2.5, GW[3] - 1), (-1.5, GW[1] + 1), (-1.5, GW[3] - 1)):
        S['static'] += bolt(x, y, 3.4, M_.bolt, 0.9, 0.4)

    # ---- the encoder cap (right): window, floor, the optical fork, bolts, plate
    efl = prism('efloor', circle(ER + 1, 48, *EC), -0.6, 0.0, M_.oil)
    S['floors'].append(efl)
    fork = prism('fork', box(EC[0] + 3.5, EC[1] - 3, EC[0] + 8.5, EC[1] + 3, 0.8), 0.6, 4.0, M_.dark)
    bevel(fork, 0.5, 1, 30)
    S['static'].append(fork)
    for x, y in ((EC[0] - 7.5, EC[1] + 10), (EC[0] + 7.5, EC[1] + 10), (EC[0] - 7.5, EC[1] - 10), (EC[0] + 7.5, EC[1] - 10)):
        S['static'] += bolt(x, y, 3.4, M_.bolt, 0.9, 0.9)

    S['static'] += S['lamps'] + [o for bt in S['buttons'] for o in bt]
    return S


def button(M_, cx, down, col):
    """the illuminated pushbutton in a well: a steel collar round a lens (the pixel icon sits on the lens)"""
    zt = 1.7 if down else 2.5
    o = WELL_O / 2
    col_ = ring('collar', box(cx - o, WELL_C - o, cx + o, WELL_C + o, 1.0), box(cx - o + 2, WELL_C - o + 2, cx + o - 2, WELL_C + o - 2, 0.5), zt - 1.6, zt, M_.collar)
    bevel(col_, 0.8, 1, 30)
    mat = M_.lens if col is None else smoked('lit_' + col, LENS[col], 0.5, (cx, WELL_C))
    ln = prism('lens', box(cx - o + 2, WELL_C - o + 2, cx + o - 2, WELL_C + o - 2), zt - 1.6, zt - 0.4, mat)
    bevel(ln, 0.4, 1, 30)
    return [col_, ln]


def gear_train(M_, f):
    a = f / FRAMES * TAU / GB['T']                      # the big gear turns one tooth a loop
    pp = TAU / GP['T']
    big = gear('big', GB['T'], GB['c'], math.pi / 2 + a, 0.4, 1.4, M_.gear, M_.steel, holes=4)
    pin = gear('pin', GP['T'], GP['c'], 1.5 * math.pi + pp / 2 - a * GB['T'] / GP['T'], 0.8, 1.8, M_.bronze, M_.steel)
    idl = gear('idl', GI['T'], GI['c'], 1.5 * math.pi + a * GB['T'] / GI['T'], 0.4, 1.4, M_.gear, M_.steel)
    return big + pin + idl


def encoder(M_, f):
    a = f / FRAMES * TAU / 6
    disc = prism('disc', circle(ER - 0.6, 48, *EC), 0.6, 1.2, M_.steel)
    for k in range(6):
        t = a + TAU * k / 6
        cut(disc, circle(1.15, 16, EC[0] + 4.0 * math.cos(t), EC[1] + 4.0 * math.sin(t)))
    bevel(disc, 0.3, 1, 30)
    hub = prism('ehub', circle(1.6, 24, *EC), 1.2, 1.9, M_.bolt)
    bevel(hub, 0.35, 1, 30)
    mark = prism('emark', box(-0.5, -1.0, 0.5, 1.0), 1.9, 2.0, M_.brass)
    mark.rotation_euler = (0, 0, a)
    mark.location = (EC[0], EC[1], 0)
    return [disc, hub, mark]


def carriage(M_, cx):
    cy = (DECK[0] + DECK[1]) / 2
    objs = []
    for ry in ROD_Y:
        b = prism('brg', box(cx - 6, ry - 1.6, cx + 6, ry + 1.6, 0.8), 2.0, 4.0, M_.dark)
        bevel(b, 0.5, 1, 30)
        objs.append(b)
    sad = prism('saddle', [(cx - 5, DECK[0] - 0.5), (cx + 5, DECK[0] - 0.5), (cx + 7, DECK[0] + 1.5), (cx + 7, DECK[1] + 0.5), (cx - 7, DECK[1] + 0.5), (cx - 7, DECK[0] + 1.5)], 4.0, 5.4, M_.yellow)
    bevel(sad, 1.0, 1, 30)
    nose = prism('nose', [(cx - 3, DECK[0] - 0.4), (cx + 3, DECK[0] - 0.4), (cx, DECK[0] - 3.5)], 4.1, 5.2, M_.yellow)
    bevel(nose, 0.5, 1, 30)
    objs += [sad, nose]
    for sx, sy in ((-4.5, DECK[1] - 1.8), (4.5, DECK[1] - 1.8), (-4.5, DECK[0] + 2.2), (4.5, DECK[0] + 2.2)):
        objs += bolt(cx + sx, sy, 5.4, M_.bolt, 0.8, 0.5)
    lr = ring('clampring', circle(2.2, 24, cx, cy), circle(1.3, 24, cx, cy), 5.4, 6.2, M_.dark)
    s = NB('clamp')
    s.out(srgb('#e2a43c', 0.6), 0.0, 0.1, emit=srgb('#f0b448'), emit_k=1.4, coat=1.0)
    ln = prism('clamp', circle(1.4, 24, cx, cy), 5.4, 6.0, s.m)
    smooth(ln)
    return objs + [lr, ln]


# ---------------------------------------------------------------- render plumbing
def scene():
    reset(SAMPLES)
    sc = bpy.context.scene
    sc.cycles.pixel_filter_type = 'BOX'
    sc.cycles.filter_width = 1.0
    sc.render.dither_intensity = 0.0
    cam = bpy.data.cameras.new('cam')
    cam.type = 'ORTHO'
    cam.ortho_scale = FX1 - FX0
    o = link(bpy.data.objects.new('cam', cam))
    o.location = ((FX0 + FX1) / 2, (FY0 + FY1) / 2, 40)
    sc.camera = o
    sc.render.resolution_x = (FX1 - FX0) * SS
    sc.render.resolution_y = (FY1 - FY0) * SS
    sun(5.0, d=(0.62, -0.7, -0.75), angle=2.0)
    # the fill is directional too: every bay must be lit alike, or the tiles step at their seams
    sun(1.1, d=(-0.3, -0.5, -1.0), angle=40.0, name='fill')
    sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.25
    return sc


def border(x0, y0, x1, y1):
    sc = bpy.context.scene
    sc.render.use_border = True
    sc.render.use_crop_to_border = False
    sc.render.border_min_x, sc.render.border_max_x = (x0 - FX0) / (FX1 - FX0), (x1 - FX0) / (FX1 - FX0)
    sc.render.border_min_y, sc.render.border_max_y = (y0 - FY0) / (FY1 - FY0), (y1 - FY0) / (FY1 - FY0)


def shot(name):
    sc = bpy.context.scene
    sc.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('wrote', name, flush=True)
    # the material-ID pass: every material an unlit flat colour (index i -> red 8 + 6 i), one sharp sample a pixel;
    # pixelize.py snaps each pixel only to its own material's ramps
    names = []
    for m in bpy.data.materials:
        if m.node_tree is None or m.name in ('c',):
            continue
        i = len(names)
        names.append(m.name)
        N, L = m.node_tree.nodes, m.node_tree.links
        em = N.new('ShaderNodeEmission')
        v = (8 + 6 * i) / 255
        em.inputs[0].default_value = (v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4, 0, 0, 1)
        out = [n for n in N if n.type == 'OUTPUT_MATERIAL'][0]
        L.new(em.outputs[0], out.inputs['Surface'])
    sc.cycles.samples = 1
    sc.cycles.use_denoising = False
    sc.cycles.filter_width = 0.01
    sc.render.filepath = os.path.join(OUT, name + '_id.png')
    bpy.ops.render.render(write_still=True)
    json.dump(names, open(os.path.join(OUT, name + '_id.json'), 'w'))


def isolate(S, keep, catch=False):
    """camera sees `keep`; every other mesh is a holdout (or a shadow catcher), still casting its shadows"""
    keep = set(keep)
    for o in bpy.data.objects:
        if o.type != 'MESH' or o.hide_render:
            continue
        o.is_holdout = (o not in keep) and not catch
        o.is_shadow_catcher = (o not in keep) and catch


def main():
    os.makedirs(OUT, exist_ok=True)
    jobs = os.environ.get('JOB', 'base,gears,enc,screw,carriage,btn,lamp').split(',')
    mid = BAY + 22
    if 'base' in jobs:
        scene(); M_ = Mats(); S = build(M_); S['gears'] = gear_train(M_, 0); S['enc'] = encoder(M_, 0)
        shot('base')
    if 'gears' in jobs:
        for f in range(FRAMES):
            scene(); M_ = Mats(); S = build(M_); g = gear_train(M_, f)
            isolate(S, g + S['floors'][:1])
            border(GW[0] - 1, GW[1] - 1, GW[2] + 1, GW[3] + 1)
            shot(f'gears_{f}')
    if 'enc' in jobs:
        for f in range(FRAMES):
            scene(); M_ = Mats(); S = build(M_); e = encoder(M_, f)
            isolate(S, e + S['floors'][1:])
            border(EC[0] - ER - 1, EC[1] - ER - 1, EC[0] + ER + 1, EC[1] + ER + 1)
            shot(f'enc_{f}')
    if 'screw' in jobs:
        scene(); M_ = Mats(); S = build(M_)
        isolate(S, S['screw'])
        border(BAY - 1, SCREW_Y - 3, 2 * BAY + 1, SCREW_Y + 3)
        shot('screw')
    if 'carriage' in jobs:
        scene(); M_ = Mats(); S = build(M_); S['gears'] = gear_train(M_, 0); S['enc'] = encoder(M_, 0)
        c = carriage(M_, mid)
        isolate(S, c, catch=True)
        border(mid - 12, DECK[0] - 8, mid + 12, H + 2)
        shot('carriage')
    if 'btn' in jobs:
        for down in (False, True):
            for col in [None] + list(LENS):
                scene(); M_ = Mats(); S = build(M_)
                for o in S['buttons'][1]:
                    o.hide_render = True
                bt = button(M_, mid, down, col)
                isolate(S, bt)
                border(mid - WELL_O / 2 - 1, WELL_C - WELL_O / 2 - 1, mid + WELL_O / 2 + 1, WELL_C + WELL_O / 2 + 1)
                shot(f"btn_{'dn' if down else 'up'}_{col or 'off'}")
    if 'lamp' in jobs:
        for name, col in LAMPS.items():
            scene(); M_ = Mats(); S = build(M_)
            ln = S['lamps'][1]
            s = NB('lamp_' + name)
            s.out(srgb(col, 0.6), 0.0, 0.1, emit=srgb(col), emit_k=0.9, coat=1.0)
            ln.data.materials.clear(); ln.data.materials.append(s.m)
            isolate(S, [ln])
            border(BAY + 36, 1, BAY + 43, 8)
            shot(f'lamp_{name}')
    meta = dict(ss=SS, frame=[FX0, FY0, FX1, FY1], bay=BAY, bays=NB_, h=H, x0=X0, x1=X1, deck=DECK, screw_y=SCREW_Y,
                well=[WELL_C, WELL_O, WELL_B], label=LABEL, gw=GW, ec=EC, er=ER, frames=FRAMES, lens=list(LENS), lamps=list(LAMPS))
    json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'), indent=1)


main()
