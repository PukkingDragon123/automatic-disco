"""Pixel-art texture painter for the v9 model pipeline (MODELS v9, src/game/V7.md).

Pure numpy + Pillow: lib.py rasterises a model's UV atlas into per-texel buffers (which material zone, the world
position and normal under the texel, ambient occlusion, the distance to the nearest convex and concave hard edge)
and hands them here. Every colour comes from the game's MASTER PALETTE (src/art/palette.ts, parsed at import so the
props always match the world flora's ramps), picked by light index with 4x4 ordered dithering: no gradients, no
blur, no colours outside the ramps.

ZONES are the painted materials (paint_white, steel, rubber, glass, glow_green...): a ramp, a base light index and a
surface pattern (brushed, tread, fabric, wood, grate, tiles, hazard...), how much edge wear, grime and noise it shows,
optional panel seams and rivets. A model script uses zone names; `zone(name, **overrides)` makes a variant.

DECALS are projected in 3D (centre, normal, up, size): stencilled text, numbers, hazard stripes, warning triangles,
vent grilles, gauges, bands. Every texel whose surface lies in the decal's rectangle and faces its way gets painted,
whatever UV island it is on, so labels read upright on the model.
"""
from __future__ import annotations

import math
import os
import re

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))

# ------------------------------------------------------------------------------------------------ the master palette
def _load_ramps():
    src = open(os.path.join(REPO, 'src', 'art', 'palette.ts'), encoding='utf8').read()
    body = src[src.index('export const RAMPS'):src.index('} as const')]
    out = {}
    for m in re.finditer(r"(\w+):\s*R\(([^)]*)\)", body):
        out[m.group(1)] = [int(h[1:], 16) for h in re.findall(r"'(#[0-9a-fA-F]{6})'", m.group(2))]
    return out


RAMPS = _load_ramps()


def rgb(c):
    return ((c >> 16) & 255, (c >> 8) & 255, c & 255)


def ramp(*names, lo=None, hi=None):
    """A ramp from master ramps (joined dark -> light when several), optionally trimmed [lo:hi]."""
    r = []
    for n in names:
        r += RAMPS[n] if isinstance(n, str) else list(n)
    return r[lo:hi]


# glow colours (unlit, they bloom): the master palette's two glow ramps plus the few lamp colours a ship needs
GLOW = {
    'teal': RAMPS['glowTeal'], 'amber': RAMPS['glowAmber'],
    'green': [0x2c5a34, 0x3f8f58, 0x6ad08a, 0xa8f0b8, 0xd8ffe0],
    'red': [0x5a1410, 0x8c2920, 0xd8503a, 0xff8a6a, 0xffc0a8],
    'white': [0x8a8a80, 0xb8b8a8, 0xe8e4d4, 0xf8f4e8, 0xffffff],
    'warm': [0x8a6a3a, 0xc89a54, 0xf0c888, 0xffe2b0, 0xfff4dc],
    'cyan': [0x1e4a54, 0x2f7a88, 0x5fb8c8, 0x9fe0f0, 0xd8f8ff],
    'blue': [0x1e2a5a, 0x34508c, 0x5a86d0, 0x9ab8f0, 0xd8e4ff],
    'violet': [0x3a2050, 0x6a3a8c, 0xa86ad0, 0xd8a0ff, 0xf0dcff],
    'orange': [0x5a2a10, 0x9a4a1a, 0xe07a2a, 0xffa040, 0xffd090],
}

# ------------------------------------------------------------------------------------------------ zones
# class: 'body' (lit), 'emit' (unlit, blooms), 'glass' (transparent, lit), 'screen' (a live screen goes there)
DEFAULT = dict(ramp=RAMPS['steel'], base=3.0, pat='plain', wear=0.35, grime=0.4, noise=0.35, edge=1.0, crease=1.0,
               seams=None, rivets=None, light=1.0, ao=1.0, cls='body', alpha=255, bare=None, top=0.0, pat2=None, streaks=0.0)


def Z(**k):
    z = dict(DEFAULT)
    z.update(k)
    return z


ZONES = {
    # paint on metal (ship fittings): worn edges show the bare steel under it
    'paint_white': Z(ramp=ramp('snow'), base=3.6, wear=0.45, bare=ramp('steel'), grime=0.5),
    'paint_cream': Z(ramp=ramp('paper'), base=3.2, wear=0.45, bare=ramp('steel')),
    'paint_grey': Z(ramp=ramp('steel'), base=4.0, wear=0.4, bare=ramp('quartz')),
    'paint_dark': Z(ramp=ramp('steel'), base=2.3, wear=0.4, bare=ramp('steel'), noise=0.3),
    'paint_slate': Z(ramp=ramp('slate'), base=3.2, wear=0.4, bare=ramp('steel')),
    'paint_olive': Z(ramp=ramp('olive'), base=3.3, wear=0.5, bare=ramp('steel')),
    'paint_orange': Z(ramp=ramp('rust'), base=4.2, wear=0.45, bare=ramp('steel')),
    'paint_yellow': Z(ramp=ramp('ochre'), base=4.6, wear=0.5, bare=ramp('steel')),
    'paint_red': Z(ramp=ramp('coral'), base=2.8, wear=0.45, bare=ramp('steel')),
    'paint_blue': Z(ramp=ramp('sapphire'), base=3.0, wear=0.4, bare=ramp('steel')),
    'paint_teal': Z(ramp=ramp('teal'), base=3.6, wear=0.4, bare=ramp('steel')),
    'paint_green': Z(ramp=ramp('malachite'), base=2.6, wear=0.4, bare=ramp('steel')),
    # bare and plated metals
    'steel': Z(ramp=ramp('steel'), base=4.0, pat='brushed', wear=0.2, edge=1.3),
    'steel_dark': Z(ramp=ramp('steel'), base=2.2, pat='brushed', wear=0.25, noise=0.3),
    'iron': Z(ramp=ramp('iron'), base=2.6, wear=0.2, noise=0.5),
    'chrome': Z(ramp=ramp('quartz'), base=3.6, pat='brushed', wear=0.0, edge=1.6, grime=0.2),
    'alu': Z(ramp=ramp('quartz'), base=3.0, pat='brushed', wear=0.0, edge=1.2),
    'copper': Z(ramp=ramp('copper'), base=3.6, pat='brushed', wear=0.1, edge=1.4),
    'brass': Z(ramp=ramp('brass'), base=3.8, pat='brushed', wear=0.1, edge=1.4),
    'rust': Z(ramp=ramp('rust'), base=2.4, noise=0.7, wear=0.0),
    'tread': Z(ramp=ramp('steel'), base=3.3, pat='tread', wear=0.25, grime=0.6),
    'grate': Z(ramp=ramp('steel'), base=3.0, pat='grate', wear=0.15, grime=0.6, edge=0.6),
    'perf': Z(ramp=ramp('steel'), base=3.2, pat='perf', wear=0.2),
    # plastics, rubber, composites
    'rubber': Z(ramp=ramp('basalt'), base=2.0, wear=0.0, edge=0.5, noise=0.25, grime=0.2),
    'plastic_black': Z(ramp=ramp('basalt'), base=2.8, wear=0.1, edge=0.8),
    'plastic_grey': Z(ramp=ramp('stone'), base=4.0, wear=0.1),
    'plastic_white': Z(ramp=ramp('snow'), base=3.8, wear=0.1, grime=0.5),
    'plastic_beige': Z(ramp=ramp('paper'), base=2.6, wear=0.1),
    'plastic_red': Z(ramp=ramp('ruby'), base=3.4, wear=0.1),
    'plastic_blue': Z(ramp=ramp('sapphire'), base=3.4, wear=0.1),
    'plastic_yellow': Z(ramp=ramp('gold'), base=4.4, wear=0.1),
    'plastic_orange': Z(ramp=ramp('rust'), base=4.4, wear=0.1),
    'plastic_green': Z(ramp=ramp('malachite'), base=3.2, wear=0.1),
    'epoxy': Z(ramp=ramp('ink', 'basalt'), base=3.0, wear=0.05, edge=0.6, noise=0.2),
    'composite': Z(ramp=ramp('slate'), base=2.4, pat='weave', wear=0.1),
    # wood, fabric, soft things
    'wood': Z(ramp=ramp('fur'), base=4.0, pat='wood', wear=0.2, bare=ramp('bone'), noise=0.25),
    'wood_dark': Z(ramp=ramp('soil'), base=3.0, pat='wood', wear=0.2, bare=ramp('fur')),
    'plywood': Z(ramp=ramp('sand'), base=3.4, pat='wood', wear=0.1),
    'cardboard': Z(ramp=ramp('sand'), base=2.8, pat='plain', wear=0.15, edge=0.7, noise=0.5),
    'paper': Z(ramp=ramp('paper'), base=4.2, wear=0.0, edge=0.4, grime=0.2, noise=0.15),
    'fabric_blue': Z(ramp=ramp('sapphire'), base=2.6, pat='fabric', wear=0.0, edge=0.4),
    'fabric_red': Z(ramp=ramp('coral'), base=2.6, pat='fabric', wear=0.0, edge=0.4),
    'fabric_olive': Z(ramp=ramp('olive'), base=3.0, pat='fabric', wear=0.0, edge=0.4),
    'fabric_grey': Z(ramp=ramp('stone'), base=3.6, pat='fabric', wear=0.0, edge=0.4),
    'fabric_teal': Z(ramp=ramp('teal'), base=3.2, pat='fabric', wear=0.0, edge=0.4),
    'fabric_plum': Z(ramp=ramp('plum'), base=2.8, pat='fabric', wear=0.0, edge=0.4),
    'fabric_ochre': Z(ramp=ramp('ochre'), base=3.6, pat='fabric', wear=0.0, edge=0.4),
    'linen': Z(ramp=ramp('snow'), base=3.8, pat='fabric', wear=0.0, edge=0.4, grime=0.2),
    'mattress': Z(ramp=ramp('paper'), base=3.4, pat='quilt', wear=0.0, edge=0.4, grime=0.3),
    'leather': Z(ramp=ramp('hide'), base=2.6, wear=0.25, bare=ramp('hide'), noise=0.3),
    'vinyl_seat': Z(ramp=ramp('slate'), base=2.4, pat='quilt', wear=0.15, edge=0.7),
    'insulation': Z(ramp=ramp('ochre'), base=4.0, pat='quilt', wear=0.0, edge=0.3, noise=0.5),
    'carpet': Z(ramp=ramp('slate'), base=2.2, pat='carpet', wear=0.0, edge=0.2, grime=0.4),
    'vinyl': Z(ramp=ramp('stone'), base=4.2, pat='tiles', wear=0.1, grime=0.5),
    'soil': Z(ramp=ramp('soil'), base=2.2, pat='clumps', wear=0.0, edge=0.2, noise=0.8, grime=0.0),
    'gravel': Z(ramp=ramp('stone'), base=3.0, pat='clumps', wear=0.0, edge=0.2, noise=0.9, grime=0.0),
    'concrete': Z(ramp=ramp('stone'), base=4.0, noise=0.6, wear=0.2, dens=0.5),
    'hazard': Z(ramp=ramp('ochre'), base=4.6, pat='hazard', pat2=ramp('ink', 'basalt'), wear=0.5, bare=ramp('steel')),
    'cable_black': Z(ramp=ramp('basalt'), base=2.4, wear=0.0, edge=0.6, noise=0.2, grime=0.1),
    'cable_red': Z(ramp=ramp('stampRed', 'coral'), base=3.0, wear=0.0, edge=0.6, noise=0.2),
    'cable_yellow': Z(ramp=ramp('ochre'), base=4.4, wear=0.0, edge=0.6, noise=0.2),
    'cable_blue': Z(ramp=ramp('sapphire'), base=3.2, wear=0.0, edge=0.6, noise=0.2),
    'cable_green': Z(ramp=ramp('malachite'), base=3.0, wear=0.0, edge=0.6, noise=0.2),
    'ceramic': Z(ramp=ramp('snow'), base=4.4, wear=0.0, edge=1.0, noise=0.1),
    'terracotta': Z(ramp=ramp('clay'), base=3.6, wear=0.1, noise=0.4),
    # furnace firebrick (soot gathers low and round openings: grime) and its sooty, heat-browned stack
    'firebrick': Z(ramp=ramp('coral'), base=3.0, pat='bricks', wear=0.0, grime=0.7, noise=0.25, edge=0.6),
    'firebrick_soot': Z(ramp=ramp('clay'), base=2.2, pat='bricks', wear=0.0, grime=0.5, noise=0.35, edge=0.5),
    # a conveyor belt (rubber with cleats) and its steel rollers
    'belt': Z(ramp=ramp('basalt'), base=2.4, pat='cleats', wear=0.0, grime=0.3, noise=0.2, edge=0.4),
    'bone': Z(ramp=ramp('bone'), base=3.6, wear=0.0),
    'fur_tabby': Z(ramp=ramp('fur'), base=3.6, pat='tabby', wear=0.0, edge=0.3, noise=0.4, grime=0.0),
    'fur_dark': Z(ramp=ramp('fur'), base=1.6, pat='fabric', wear=0.0, edge=0.3, noise=0.4, grime=0.0),
    'fur_white': Z(ramp=ramp('bone'), base=4.6, pat='fabric', wear=0.0, edge=0.3, noise=0.3, grime=0.0),
    'flesh': Z(ramp=ramp('flesh'), base=3.6, wear=0.0, noise=0.3),
    # see-through (class glass: alpha-blended, lit)
    'glass': Z(ramp=ramp('sky'), base=4.0, cls='glass', alpha=90, wear=0.0, grime=0.2, noise=0.1, edge=1.6, crease=0.0, pat='glass'),
    'glass_dark': Z(ramp=ramp('slate'), base=2.0, cls='glass', alpha=150, wear=0.0, grime=0.1, noise=0.1, edge=1.2, crease=0.0, pat='glass'),
    'fluid_green': Z(ramp=ramp('malachite'), base=4.0, cls='glass', alpha=120, wear=0.0, grime=0.0, noise=0.2, edge=0.0, crease=0.0, ao=0.3),
    'fluid_teal': Z(ramp=ramp('teal'), base=4.6, cls='glass', alpha=120, wear=0.0, grime=0.0, noise=0.2, edge=0.0, crease=0.0, ao=0.3),
    'fluid_amber': Z(ramp=ramp('ochre'), base=5.0, cls='glass', alpha=130, wear=0.0, grime=0.0, noise=0.2, edge=0.0, crease=0.0, ao=0.3),
    'water': Z(ramp=ramp('water'), base=4.6, cls='glass', alpha=140, wear=0.0, grime=0.0, noise=0.2, edge=0.6, crease=0.0, ao=0.3),
    # unlit, they bloom
    'screen': Z(ramp=GLOW['green'], base=0.5, cls='screen', wear=0.0, grime=0.0, edge=0.0, crease=0.0, ao=0.0, light=0.0),
    # a lit control display painted into the body texture (a live screen is Model.screen instead)
    'display': Z(ramp=GLOW['teal'], base=1.2, pat='scan', cls='emit', wear=0.0, grime=0.0, edge=0.0, crease=0.0, ao=0.0, light=0.0, noise=0.0),
    'led_panel': Z(ramp=ramp('ink', 'basalt'), base=1.0, pat='leds', cls='emit', wear=0.0, grime=0.0, edge=0.0, crease=0.0, ao=0.0, light=0.0, noise=0.0),
}
for _k, _r in GLOW.items():
    ZONES['glow_' + _k] = Z(ramp=_r, base=3.0, cls='emit', wear=0.0, grime=0.0, edge=0.0, crease=0.0, ao=0.0, light=0.0, noise=0.0, pat='glow')


# hero paint (V9 4.1 "more colour"): saturated machine enamels per family from the palette's signal ramps, worn to
# bare steel at the edges and weeping rust; their hazard stripes; and a magenta lamp for the bio family
GLOW.setdefault('magenta', [0x4a1440, 0x8a2478, 0xd04ca8, 0xf68ad0, 0xffd0ec])
ZONES['glow_magenta'] = Z(ramp=GLOW['magenta'], base=3.0, cls='emit', wear=0.0, grime=0.0, edge=0.0, crease=0.0, ao=0.0, light=0.0, noise=0.0, pat='glow')
for _k, _rn, _b in (('yellow', 'signalYellow', 4.0), ('orange', 'signalOrange', 3.8), ('blue', 'powerBlue', 3.4),
                    ('teal', 'bioTeal', 3.0), ('magenta', 'bioMagenta', 3.3)):
    ZONES['enamel_' + _k] = Z(ramp=ramp(_rn), base=_b, wear=0.5, bare=ramp('steel'), grime=0.5, streaks=0.5, noise=0.16, dither=0.6)
    ZONES['sheet_' + _k + '_hero'] = Z(ramp=ramp(_rn), base=_b, wear=0.5, bare=ramp('steel'), grime=0.5, streaks=0.6, seams=(0.6, 0.5), rivets=0.1, noise=0.16, dither=0.6)
ZONES['hazard_hero'] = Z(ramp=ramp('signalYellow'), base=4.4, pat='hazard', pat2=ramp('ink', 'basalt'), wear=0.5, bare=ramp('steel'), streaks=0.3)
ZONES['steel_rusty'] = Z(ramp=ramp('steel'), base=3.4, pat='brushed', wear=0.2, edge=1.2, streaks=0.9, grime=0.6)
ZONES['iron_rusty'] = Z(ramp=ramp('iron'), base=2.6, wear=0.2, noise=0.5, streaks=0.8)
ZONES['pad_teal'] = Z(ramp=ramp('bioTeal'), base=2.8, pat='quilt', wear=0.1, grime=0.6, noise=0.3, edge=0.6)
# painted boards (pens, barns): enamel over wood grain, chipped back to bare wood at the edges
for _k, _rn, _b in (('red', 'ruby', 3.2), ('teal', 'bioTeal', 3.4), ('ochre', 'signalYellow', 3.8), ('blue', 'powerBlue', 3.3)):
    ZONES['wood_paint_' + _k] = Z(ramp=ramp(_rn), base=_b, pat='wood', wear=0.35, bare=ramp('fur'), noise=0.15, dither=0.5, grime=0.5)


def zone(name, **over):
    """A zone spec by name with overrides (a new zone: register it with `ZONES[key] = zone(...)`)."""
    z = dict(ZONES[name])
    z.update(over)
    return z


# ------------------------------------------------------------------------------------------------ a 3x5 pixel font
_F = {
    'A': '010101111101101', 'B': '110101110101110', 'C': '011100100100011', 'D': '110101101101110', 'E': '111100110100111',
    'F': '111100110100100', 'G': '011100101101011', 'H': '101101111101101', 'I': '111010010010111', 'J': '001001001101010',
    'K': '101101110101101', 'L': '100100100100111', 'M': '101111111101101', 'N': '110101101101101', 'O': '010101101101010',
    'P': '110101110100100', 'Q': '010101101110011', 'R': '110101110101101', 'S': '011100010001110', 'T': '111010010010010',
    'U': '101101101101111', 'V': '101101101101010', 'W': '101101111111101', 'X': '101101010101101', 'Y': '101101010010010',
    'Z': '111001010100111', '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110',
    '4': '101101111001001', '5': '111100110001110', '6': '011100111101111', '7': '111001010010010', '8': '111101111101111',
    '9': '111101111001110', '-': '000000111000000', '.': '000000000000010', '/': '001001010100100', '+': '000010111010000',
    ':': '000010000010000', '#': '101111101111101', "'": '010010000000000', '!': '010010010000010', '%': '101001010100101',
    '>': '100010001010100', '<': '001010100010001', '=': '000111000111000', ' ': '000000000000000', '_': '000000000000111',
}


def text_mask(s, scale=1):
    """A boolean (h, w) bitmap of s in the 3x5 font (1 px gaps)."""
    s = s.upper()
    w = max(1, len(s) * 4 - 1)
    m = np.zeros((5, w), bool)
    for i, ch in enumerate(s):
        g = _F.get(ch, _F[' '])
        for k, b in enumerate(g):
            if b == '1':
                m[k // 3, i * 4 + k % 3] = True
    if scale > 1:
        m = np.kron(m, np.ones((scale, scale), bool))
    return m


# ------------------------------------------------------------------------------------------------ noise and dither
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], np.float32) / 16.0 - 0.47


def hash3(ix, iy, iz, s=0):
    """Integer lattice hash -> [0, 1) (numpy arrays)."""
    h = (ix.astype(np.int64) * 73856093) ^ (iy.astype(np.int64) * 19349663) ^ (iz.astype(np.int64) * 83492791) ^ (s * 2654435761)
    h = (h ^ (h >> 13)) * 1274126177
    h = h ^ (h >> 16)
    return (h & 0xFFFF).astype(np.float32) / 65536.0


def vnoise(p, scale, s=0):
    """Value noise at world positions p (..., 3), cell size 1/scale metres, trilinear."""
    q = p * scale
    i = np.floor(q)
    f = q - i
    f = f * f * (3 - 2 * f)
    i = i.astype(np.int64)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                out = out + w * hash3(i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz, s)
    return out


# ------------------------------------------------------------------------------------------------ the painter
def paint(buf, zones, decals, dots, density, seed=1):
    """
    buf: dict of per-texel arrays (H, W): 'zone' (int, -1 empty), 'pos' (H,W,3) game space metres, 'nrm' (H,W,3),
    'ao' 0..1 (1 open), 'dcv' / 'dcc' metres to the nearest convex / concave hard edge, 'face' (int, a polygon key),
    'ref' (H,W,3) the texel's position in the model's rest frame (for patterns that must not swim on moving parts).
    zones: list of zone specs (index = zone id). decals: list of dicts (see lib.Model.decal). dots: rivets / bolts
    (lib.Model.rivets). Returns an RGBA uint8 image (H, W, 4).
    """
    Zi = buf['zone']
    H, W = Zi.shape
    yy, xx = np.mgrid[0:H, 0:W]
    filled = Zi >= 0
    pos, nrm, ao = buf['pos'], buf['nrm'], buf['ao']
    tx = 1.0 / density  # one texel in metres
    rgba = np.zeros((H, W, 4), np.uint8)
    idx_all = np.zeros((H, W), np.float32)
    dith = BAYER[yy & 3, xx & 3]
    Lg = np.array([-0.38, 0.82, 0.43], np.float32)
    Lg /= np.linalg.norm(Lg)
    fr = hash3(buf['face'], buf['face'] * 3 + 1, np.zeros_like(buf['face']), seed)
    for zi, z in enumerate(zones):
        m = filled & (Zi == zi)
        if not m.any():
            continue
        P, N = pos[m], nrm[m]
        n = len(P)
        v = np.full(n, float(z['base']), np.float32)
        # light baked in softly (top lit, a key from the upper front left), ambient occlusion
        v += z['light'] * (0.55 * N[:, 1] + 0.35 * (N @ Lg))
        v -= z['ao'] * (1.0 - ao[m]) * 3.0
        # surface noise: a broad mottle and texel grain
        if z['noise']:
            # a broad mottle (paint and metal are never even) and a little texel grain; calm, not speckled
            v += z['noise'] * ((vnoise(P, 2.5, seed + zi) - 0.5) * 1.1 + (hash3(*(np.floor(P * density).T.astype(np.int64)), s=seed + 7) - 0.5) * 0.45)
        px, py = xx[m], yy[m]
        pat = z['pat']
        alt = np.zeros(n, bool)
        if pat == 'brushed':
            v += (hash3(py // 1, np.zeros(n, np.int64), fr[m].astype(np.int64) * 0 + zi, seed) - 0.5) * 0.7
        elif pat == 'tread':
            u, w = (px + py) % 6, (px - py) % 6
            bump = ((u == 0) & (py % 3 == 0)) | ((w == 0) & (py % 3 == 1))
            v += np.where(bump, 1.2, 0) - np.where(np.roll(bump, 1), 0.5, 0)
        elif pat == 'grate':
            hole = (px % 4 != 0) & (py % 4 != 0)
            v -= np.where(hole, 2.2, -0.3)
        elif pat == 'perf':
            v -= np.where((px % 3 == 1) & (py % 3 == 1), 2.0, 0)
        elif pat == 'fabric':
            v += np.where((px + py) % 2 == 0, 0.35, -0.2)
        elif pat == 'weave':
            v += np.where(((px // 2) + (py // 2)) % 2 == 0, 0.4, -0.3)
        elif pat == 'quilt':
            line = ((px + py) % 8 == 0) | ((px - py) % 8 == 0)
            v -= np.where(line, 1.1, 0)
        elif pat == 'wood':
            g = np.sin(P[:, 0] * 3.0 + P[:, 2] * 2.0 + vnoise(P, 3.0, seed + 3) * 9.0 + py * 0.0)
            ring = (np.floor((py + (vnoise(P, 4.0, seed + 5) * 6).astype(np.int64)) / 3) % 4 == 0)
            v += g * 0.35 - np.where(ring, 0.8, 0)
        elif pat == 'tiles':
            v -= np.where((px % 16 == 0) | (py % 16 == 0), 1.6, 0)
            v += np.where((px % 16 == 1) | (py % 16 == 1), 0.5, 0)
            v += (hash3(px // 16, py // 16, np.full(n, zi), seed) - 0.5) * 0.8
        elif pat == 'bricks':
            # running bond in the texel grid: courses 3 texels high, bricks 8 long, a tone per brick, mortar lines
            course = py // 3
            bx = (px + (course % 2) * 4) // 8
            mortar = (py % 3 == 0) | ((px + (course % 2) * 4) % 8 == 0)
            v += (hash3(bx, course, np.full(n, zi), seed) - 0.5) * 1.2
            v -= np.where(mortar, 1.5, 0)
        elif pat == 'cleats':
            # a conveyor belt: transverse cleats every 6 texels along the run
            v += np.where(py % 6 == 0, 1.3, 0) - np.where(py % 6 == 1, 0.6, 0)
        elif pat == 'scan':
            # a terminal: rows of text blocks, a brighter header line, scanlines
            row = py // 3
            on = (py % 3 != 2) & (hash3(px // 2, row, np.full(n, zi), seed) > 0.45) & (px % 2 == 0)
            v += np.where(on, 1.6, 0) + np.where(row % 6 == 0, 0.8, 0) - np.where(py % 2 == 1, 0.3, 0)
        elif pat == 'carpet':
            v += (hash3(px, py, np.full(n, 3), seed) - 0.5) * 1.6
        elif pat == 'clumps':
            v += (vnoise(P, 24.0, seed + 11) - 0.5) * 3.0
            v += np.where(hash3(px, py, np.full(n, 9), seed) > 0.9, 1.5, 0)
        elif pat == 'hazard':
            alt = ((np.floor((P[:, 0] + P[:, 1] + P[:, 2]) / 0.12)).astype(np.int64) % 2) == 0
        elif pat == 'tabby':
            st = np.sin(P[:, 2] * 38.0 + vnoise(P, 8.0, seed) * 5.0)
            v -= np.where(st > 0.35, 1.6, 0)
        elif pat == 'leds':
            on = (px % 3 == 1) & (py % 2 == 0) & (hash3(px, py, np.full(n, 1), seed) > 0.45)
            alt = on
        elif pat == 'glow':
            v += np.where((px + py) % 5 == 0, 0.4, 0) - (1 - np.abs(N[:, 1])) * 0.0
        elif pat == 'glass':
            streak = ((px - py) % 11 == 0) | ((px - py) % 11 == 1)
            v += np.where(streak, 1.2, 0)
        # panel seams (in the atlas's texel grid: square-on to most panels) and the rivets along them
        if z['seams']:
            su = max(2, int(round(z['seams'][0] * density)))
            sv = max(2, int(round(z['seams'][1] * density)))
            sx, sy = px % su == 0, py % sv == 0
            v -= np.where(sx | sy, 1.4, 0)
            v += np.where(((px % su) == 1) | ((py % sv) == 1), 0.6, 0)
            if z['rivets']:
                rv = max(3, int(round(z['rivets'] * density)))
                riv = (((px % su) == 2) & (py % rv == 2)) | (((py % sv) == 2) & (px % rv == 2))
                v += np.where(riv, 1.3, 0)
        # grime: low down, in the creases, and a broad mottle
        if z['grime']:
            low = np.clip(1.0 - P[:, 1] / 0.35, 0, 1)
            gm = vnoise(P, 3.0, seed + 21)
            v -= z['grime'] * (low * 1.1 + np.clip(gm - 0.55, 0, 1) * 2.4 + (1 - ao[m]) * 0.6)
        # hard edges: a lit line along convex edges, a dark crease along concave ones, chipped paint near the edge
        dcv, dcc = buf['dcv'][m], buf['dcc'][m]
        if z['edge']:
            v += z['edge'] * np.where(dcv < tx * 0.85, 1.25, 0)
        if z['crease']:
            v -= z['crease'] * np.where(dcc < tx * 0.85, 1.3, 0)
        chip = np.zeros(n, bool)
        if z['wear'] and z['bare'] is not None:
            hn = hash3(np.floor(P * density * 0.5).astype(np.int64)[:, 0], np.floor(P * density * 0.5).astype(np.int64)[:, 1], np.floor(P * density * 0.5).astype(np.int64)[:, 2], seed + 31)
            chip = (dcv < tx * 1.0) & (hn < z['wear'] * 0.7)
            chip &= ~((P[:, 1] > 0) & (N[:, 1] < -0.9))
        # rust streaks (hero paint): one-texel runs weeping down vertical faces from bands every 0.4 m (seams, bolt
        # rows), a darker head and a dithered tail; `streaks` is the share of columns that weep
        streak = np.zeros(n, bool)
        if z.get('streaks'):
            alongx = np.abs(N[:, 2]) >= np.abs(N[:, 0])
            colc = np.where(alongx, np.floor(P[:, 0] * density), np.floor(P[:, 2] * density)).astype(np.int64)
            plane = np.where(alongx, np.floor(P[:, 2] * 6), np.floor(P[:, 0] * 6) + 977).astype(np.int64)
            band = np.ceil(P[:, 1] / 0.4).astype(np.int64)
            below = band * 0.4 - P[:, 1]
            hs = hash3(colc, plane * 37 + band, np.full(n, 51), seed)
            ln = 0.06 + hash3(colc, plane * 37 + band, np.full(n, 52), seed) * 0.3
            f = below / ln
            streak = (np.abs(N[:, 1]) < 0.5) & (hs < z['streaks'] * 0.22) & (f < 1) & ~((f > 0.55) & (dith[m] > 0.0))
            streak_head = streak & (below < tx * 1.5)
        r = np.array(z['ramp'], np.int64)
        # dither only where the value sits near halfway between two tones: flat areas stay flat (one tone), the
        # dither shows only in the bands between them
        fv = v - np.floor(v)
        wd = np.clip(1.0 - np.abs(fv - 0.5) * 3.5, 0, 1) * z.get('dither', 0.95)
        i = np.clip(np.floor(v + 0.5 + dith[m] * wd), 0, len(r) - 1).astype(np.int64)
        col = r[i]
        if pat == 'hazard' and z['pat2'] is not None:
            r2 = np.array(z['pat2'], np.int64)
            i2 = np.clip(np.floor(v - z['base'] + 2.2 + dith[m] + 0.5), 0, len(r2) - 1).astype(np.int64)
            col = np.where(alt, r2[i2], col)
        if pat == 'leds':
            leds = np.array([GLOW['green'][3], GLOW['amber'][3], GLOW['cyan'][3], GLOW['red'][3], GLOW['green'][2]], np.int64)
            pick = (hash3(px, py, np.full(n, 5), seed) * len(leds)).astype(np.int64) % len(leds)
            col = np.where(alt, leds[pick], col)
        if chip.any():
            b = np.array(z['bare'], np.int64)
            ib = np.clip(np.floor(4.2 + (v - z['base']) * 0.6 + dith[m] + 0.5), 0, len(b) - 1).astype(np.int64)
            col = np.where(chip, b[ib], col)
        if streak.any():
            rr = np.array(RAMPS['rust'], np.int64)
            col = np.where(streak, np.where(streak_head, rr[1], rr[np.clip(np.floor(v - z['base'] + 2.6).astype(np.int64), 1, 3)]), col)
        idx_all[m] = v
        rgba[m, 0] = (col >> 16) & 255
        rgba[m, 1] = (col >> 8) & 255
        rgba[m, 2] = col & 255
        rgba[m, 3] = z['alpha']
    # decals, then rivets and bolts
    for d in decals:
        _decal(rgba, buf, d, density, dith, zones)
    for d in dots:
        _dots(rgba, buf, d, density)
    _dilate(rgba, filled, 3)
    return rgba


def _frame(d):
    n = np.array(d['normal'], np.float32)
    n /= np.linalg.norm(n)
    up = np.array(d.get('up', (0, 1, 0)), np.float32)
    if abs(float(up @ n)) > 0.95:
        up = np.array((0, 0, -1), np.float32)
    rt = np.cross(up, n)
    rt /= np.linalg.norm(rt)
    up = np.cross(n, rt)
    return n, rt, up


def _decal(rgba, buf, d, density, dith, zones):
    """paint one projected decal (see lib.Model.decal)"""
    Zi, pos, nrm = buf['zone'], buf['pos'], buf['nrm']
    c = np.array(d['at'], np.float32)
    n, rt, up = _frame(d)
    w, h = d['size']
    rel = pos - c
    s = rel @ rt / w + 0.5
    t = rel @ up / h + 0.5
    dep = rel @ n
    m = (Zi >= 0) & (s >= 0) & (s < 1) & (t >= 0) & (t < 1) & (np.abs(dep) < d.get('depth', 0.03)) & ((nrm @ n) > 0.6)
    if d.get('zones'):
        m &= np.isin(Zi, d['zones'])
    if not m.any():
        return
    S, T = s[m], t[m]
    kind = d['kind']
    pw, ph = max(1, int(round(w * density))), max(1, int(round(h * density)))
    U = np.clip((S * pw).astype(np.int64), 0, pw - 1)
    V = np.clip(((1 - T) * ph).astype(np.int64), 0, ph - 1)
    fg = d.get('fg', 0xe8e2cc)
    bg = d.get('bg')
    ink = None
    if kind == 'text':
        tm = text_mask(d['text'], d.get('scale', 1))
        th, tw = tm.shape
        if tw > pw or th > ph:
            print('  ! decal text %r needs %dx%d texels, has %dx%d: make it larger or shorter' % (d['text'], tw, th, pw, ph))
        ox, oy = (pw - tw) // 2, (ph - th) // 2
        a, b = U - ox, V - oy
        inside = (a >= 0) & (a < tw) & (b >= 0) & (b < th)
        ink = np.zeros(len(U), bool)
        ink[inside] = tm[b[inside], a[inside]]
    elif kind == 'hazard':
        ink = ((U + V) // max(2, int(d.get('stripe', 3)))) % 2 == 0
        if bg is None:
            bg = 0x1e232c
        fg = d.get('fg', RAMPS['ochre'][5])
    elif kind == 'band':
        ink = np.ones(len(U), bool)
    elif kind == 'grille':
        ink = (V % 2 == 0) & (U > 0) & (U < pw - 1)
        fg = d.get('fg', RAMPS['basalt'][0])
    elif kind == 'warn':
        cx = (pw - 1) / 2.0
        tri = (V >= (ph - 1) * np.abs(U - cx) / max(1, cx)) & (V < ph)
        edge = tri & ~((V >= 1 + (ph - 1) * np.abs(U - cx) / max(1, cx - 1)) & (V < ph - 1))
        mark = (np.abs(U - cx) < 0.6) & (V > ph * 0.3) & (V < ph * 0.85) & (V != int(ph * 0.72))
        ink = tri
        col = np.where(edge | mark, RAMPS['ink'][0], RAMPS['ochre'][5])
        _put(rgba, m, ink, col)
        return
    elif kind == 'gauge':
        cx, cy, r = (pw - 1) / 2.0, (ph - 1) / 2.0, min(pw, ph) / 2.0
        dd = np.hypot(U - cx, V - cy)
        face = dd < r
        ring = face & (dd > r - 1.2)
        ang = d.get('needle', 0.6)
        needle = face & (np.abs((U - cx) * math.cos(ang) - (V - cy) * -math.sin(ang)) < 0.6) & (((U - cx) * math.sin(ang) + (V - cy) * -math.cos(ang)) < 0) & (dd < r - 1)
        col = np.where(ring, RAMPS['steel'][1], np.where(needle, RAMPS['stampRed'][3], RAMPS['paper'][5]))
        _put(rgba, m, face, col)
        return
    elif kind == 'arrow':
        cx = (pw - 1) / 2.0
        head = V < ph * 0.45
        ink = np.where(head, np.abs(U - cx) <= (V + 0.5) * (pw / 2.0) / max(1, ph * 0.45), np.abs(U - cx) < pw * 0.18)
    elif kind == 'leds':
        ink = (U % 2 == 0) & (V % 2 == 0)
    elif kind == 'stencil':
        tm = text_mask(d['text'], d.get('scale', 1))
        th, tw = tm.shape
        if tw > pw or th > ph:
            print('  ! decal text %r needs %dx%d texels, has %dx%d: make it larger or shorter' % (d['text'], tw, th, pw, ph))
        ox, oy = (pw - tw) // 2, (ph - th) // 2
        a, b = U - ox, V - oy
        inside = (a >= 0) & (a < tw) & (b >= 0) & (b < th)
        ink = np.zeros(len(U), bool)
        ink[inside] = tm[b[inside], a[inside]]
        # stencil gaps: every third row of a glyph left out (sprayed through a template)
        ink &= ~((b % 6 == 2) & inside & (d.get('scale', 1) > 1))
    else:
        raise ValueError('decal kind ' + kind)
    if bg is not None:
        _put(rgba, m, np.ones(len(U), bool), np.full(len(U), bg))
    if d.get('worn', 0.2):
        hn = hash3(U, V, np.full(len(U), 77), int(d.get('seed', 3)))
        ink = ink & (hn > d.get('worn', 0.2) * 0.6)
    _put(rgba, m, ink, np.full(len(U), fg) if np.isscalar(fg) else fg)


def _put(rgba, m, sel, col):
    ys, xs = np.nonzero(m)
    ys, xs, col = ys[sel], xs[sel], np.asarray(col)[sel] if np.ndim(col) else np.full(sel.sum(), col)
    rgba[ys, xs, 0] = (col >> 16) & 255
    rgba[ys, xs, 1] = (col >> 8) & 255
    rgba[ys, xs, 2] = col & 255


def _dots(rgba, buf, d, density):
    """rivets / bolt heads: a lit texel with a dark one below-right, at each point (in the texels whose surface
    passes within half a texel of it)"""
    Zi, pos = buf['zone'], buf['pos']
    pts = np.array(d['pts'], np.float32)
    if not len(pts):
        return
    tx = 1.0 / density
    filled = Zi >= 0
    P = pos[filled]
    ys, xs = np.nonzero(filled)
    hi, lo = d.get('hi', RAMPS['quartz'][4]), d.get('lo', RAMPS['steel'][0])
    for p in pts:
        dd = np.linalg.norm(P - p, axis=1)
        k = np.nonzero(dd < tx * 0.75)[0]
        if not len(k):
            continue
        j = k[np.argmin(dd[k])]
        y, x = ys[j], xs[j]
        rgba[y, x, :3] = rgb(hi)
        if y + 1 < rgba.shape[0] and Zi[y + 1, x] >= 0:
            rgba[y + 1, x, :3] = rgb(lo)


def _dilate(rgba, filled, n):
    """grow the painted islands into the empty texels (no seams at the island borders)"""
    f = filled.copy()
    for _ in range(n):
        g = f.copy()
        out = rgba.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            sh = np.roll(np.roll(f, dy, 0), dx, 1)
            src = np.roll(np.roll(rgba, dy, 0), dx, 1)
            take = sh & ~g
            out[take] = src[take]
            g |= take
        rgba[:] = out
        f = g
