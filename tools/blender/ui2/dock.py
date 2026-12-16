"""THE MODE-SELECT DOCK (UI remake, sample): a working machine, modelled and rendered in Blender.

    tools/blender/.venv/bin/python tools/blender/ui2/dock.py [out_dir]

What it is, part by part (every part does a job):
  - a cast console body with a raised RAIL DECK across its back and five recessed BUTTON WELLS (the HTML push keys
    sit in them), a label slot under each well;
  - a LINEAR GUIDE on the deck: two polished guide rods and a lead screw between them, held by bolted pillow blocks;
    the CARRIAGE (safety yellow: it moves) rides the rods and points at the selected mode;
  - the DRIVE DRUM (left): a gearmotor seen through an open window; its pinion turns the big gear, whose shaft drives
    the lead screw through a bevel pair under the deck cover;
  - the ENCODER DRUM (right): a slotted encoder disc on the screw's far end and the optical fork that counts it.

Layers rendered (orthographic, from above, key light top left; 1 unit = 10 CSS px, rendered at 2x):
  dock_base.png            the whole machine at rest, without the carriage
  dock_gears_{0..5}.png    the drive window only (gears + cavity), one big-gear tooth of rotation: loops
  dock_enc_{0..5}.png      the encoder window only, one slot of rotation: loops
  dock_screw_{0..5}.png    the lead screw only, one thread pitch of rotation: loops
  dock_carriage.png        the carriage alone with its soft shadow (moved by CSS)
  dock.json                where each layer sits (px of dock_base)
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'ui'))
import bpy  # noqa: E402,I001
from _ind import (TAU, area, bevel, camera, circle, cylinder_x, flat, hexbolt, metal, paint, prism, rect, ring,  # noqa: E402
                  render, reset, rot2, smooth, sun, NB, srgb)

OUT = os.path.abspath(sys.argv[-1]) if len(sys.argv) > 1 and not sys.argv[-1].endswith('.py') else os.path.join(HERE, '..', '..', '..', 'public', 'ui', 'ind2')
PPU = 20                      # render px per unit (2x of 10 CSS px)
WU, HU = 62.0, 18.0           # frame in units
FRAMES = 6
SAMPLES = int(os.environ.get('SAMPLES', '64'))

# ---------------------------------------------------------------- layout (units; y up, x right; z toward the camera)
WELLS = [-13.6, -6.8, 0.0, 6.8, 13.6]
WELL_Y, WELL_S = -1.0, 5.8
DRUM_L, DRUM_LR = (-24.2, -0.6), 5.4
DRUM_R, DRUM_RR = (24.0, -0.6), 4.3
RAIL_Y0, RAIL_Y1, SCREW_Y, RAIL_Z = 4.35, 6.05, 5.2, 2.25
GB_C = (DRUM_L[0] + 0.7, DRUM_L[1] - 0.7)          # big gear centre
GP_A = math.radians(140)                            # pinion direction from the big gear
GB_T, GP_T = 16, 8                                  # teeth
GB_PR, GP_PR = 2.4, 1.2                             # pitch radii (module 0.3)
GP_C = (GB_C[0] + (GB_PR + GP_PR) * math.cos(GP_A), GB_C[1] + (GB_PR + GP_PR) * math.sin(GP_A))
ENC_C = (DRUM_R[0] - 0.2, DRUM_R[1] + 0.1)
ENC_SLOTS = 12


def gear_outline(teeth, pr, phase, m=0.3, seg=3):
    """a spur gear's outline: trapezoid teeth (addendum m, dedendum 1.25 m), tooth centres at phase + i * pitch"""
    ra, rd, p = pr + m, pr - 1.25 * m, TAU / teeth
    pts = []
    for i in range(teeth):
        c = phase + i * p
        # root arc, flank up, tip, flank down (tooth centred on c)
        for k in range(seg):
            a = c - 0.5 * p + (0.18 * p) * (k / seg) - 0.09 * p
            pts.append((rd * math.cos(a), rd * math.sin(a)))
        for a, r in ((c - 0.17 * p, ra), (c + 0.17 * p, ra)):
            pts.append((r * math.cos(a), r * math.sin(a)))
        a = c + 0.33 * p
        pts.append((rd * math.cos(a), rd * math.sin(a)))
    return pts


def gear(name, teeth, pr, centre, phase, z0, z1, mat, hub_mat, spokes=5, hole=None):
    """a spoked spur gear: toothed rim, web cut by lightening holes, hub boss with a keyed bore and a nut"""
    cx, cy = centre
    out = gear_outline(teeth, pr, phase)
    n = len(out)
    rim_in = [((pr - 0.75) * math.cos(TAU * i / n + phase), (pr - 0.75) * math.sin(TAU * i / n + phase)) for i in range(n)]
    o = ring(name, [(x + cx, y + cy) for x, y in out], [(x + cx, y + cy) for x, y in rim_in], z0, z1, mat)
    bevel(o, 0.05, 1, 30)
    parts = [o]
    # the web: a thinner disc with round lightening holes between the spokes
    web = prism(name + '_web', circle(pr - 0.7, 64, cx, cy), z0, z0 + (z1 - z0) * 0.55, mat)
    parts.append(web)
    if spokes:
        hr = (pr - 0.75 - 0.9) / 2 * 0.8
        rr = 0.9 + (pr - 0.75 - 0.9) / 2
        for k in range(spokes):
            a = phase + TAU * (k + 0.5) / spokes
            hole_pts = circle(hr, 24, cx + rr * math.cos(a), cy + rr * math.sin(a))
            cut = prism(name + '_cut', hole_pts, z0 - 0.2, z1 + 0.2, None)
            md = web.modifiers.new('cut', 'BOOLEAN')
            md.operation = 'DIFFERENCE'
            md.object = cut
            md.solver = 'EXACT'
            cut.hide_render = True
            cut.hide_viewport = True
    hub = prism(name + '_hub', circle(0.85, 48, cx, cy), z0, z1 + 0.25, hub_mat)
    bevel(hub, 0.08, 2, 30)
    nut = prism(name + '_nut', circle(0.48, 6, cx, cy, phase), z1 + 0.25, z1 + 0.55, hub_mat)
    bevel(nut, 0.06, 1, 30)
    parts += [hub, nut]
    return parts


def body_outline():
    """the console's plan: a long cast body with chamfered corners and canted shoulders"""
    return [(-21.2, -7.0), (21.2, -7.0), (22.6, -5.6), (22.6, 2.4), (20.6, 4.0), (-20.6, 4.0), (-22.6, 2.4), (-22.6, -5.6)]


def screw_mat(phase):
    """the lead screw: a polished steel rod with a helical thread (shader stripes along x, shifted by phase)"""
    s = NB('screw')
    x, y, z = s.co()
    pitch = 0.42
    # thread: fract(x / pitch + angle / tau + phase); angle round the rod's axis (x) from the object's y and z
    at = s.new('ShaderNodeMath', operation='ARCTAN2')
    s.put(at.inputs[0], z)
    s.put(at.inputs[1], y)
    f = s.math('FRACT', s.math('ADD', s.math('ADD', s.math('DIVIDE', x, pitch), s.math('DIVIDE', at.outputs[0], TAU)), phase))
    crest = s.math('ABSOLUTE', s.math('SUBTRACT', f, 0.5))
    groove = s.step(crest, 0.18, 0.3)
    base = s.mixc(groove, srgb('#c4c7c8'), srgb('#3a3631'))
    return s.out(base, 1.0, s.math('ADD', 0.22, s.math('MULTIPLY', groove, 0.3)), s.bump(crest, 0.9, 0.06))


def encoder_mat():
    s = NB('enc')
    return s.out(srgb('#9ea2a3'), 1.0, 0.3)


def build(phase_g=0.0, phase_e=0.0, phase_s=0.0, carriage_only=False):
    reset(SAMPLES)
    sc = bpy.context.scene
    camera(WU, HU, PPU)
    sun(4.2, d=(0.62, -0.7, -0.75), angle=3.0)
    area((-14, 12, 18), (0, 0, 0), 260, 14.0, 'fill')
    area((20, -10, 10), (0, 0, 0), 60, 10.0, 'rim')
    bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.3
    olive = paint('olive', '#454a38', P=12.0, wear=1.05, seed=2.0, chip=0.62, grime=1.25)
    deck = paint('deck', '#34372f', P=12.0, wear=0.95, seed=5.0, chip=0.64, grime=1.4)
    dark = paint('dark', '#26292a', P=10.0, wear=0.6, seed=7.0, chip=0.7, grime=1.2)
    steel = metal('steel', '#8a8e90', rough=0.32, P=10.0, seed=1.0, brushed=0.6)
    polished = metal('polished', '#c9cccd', rough=0.12, P=10.0, seed=3.0, brushed=0.9, grime=0.35)
    gearm = metal('gear', '#6c6a64', rough=0.36, P=10.0, seed=4.0, grime=1.1)
    bronze = metal('bronze', '#8a7048', rough=0.3, P=10.0, seed=6.0, grime=0.9)
    oil = flat('oil', '#0d0d0c', rough=0.08)
    bolt = metal('bolt', '#5a5c5c', rough=0.4, P=10.0, seed=8.0, grime=1.0)
    yellow = paint('yel', '#c99a1c', P=10.0, wear=0.8, seed=9.0, chip=0.66, grime=0.7)
    holdouts, gears, encs, screws = [], [], [], []

    if carriage_only:
        return carriage(yellow, polished, dark, bolt)

    # ---- the body: a cast slab, its top plate with the wells cut through
    body = prism('body', body_outline(), 0.0, 1.2, olive)
    bevel(body, 0.22, 3, 30)
    # the drums' windows go down through the body to the cavity floors
    for (cx, cy), r in ((DRUM_L, DRUM_LR - 0.95), (DRUM_R, DRUM_RR - 0.85)):
        cut = prism('dcut', circle(r, 96, cx, cy), -0.5, 3.0, None)
        md = body.modifiers.new('d', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = cut; md.solver = 'EXACT'
        cut.hide_render = cut.hide_viewport = True
    for wx in WELLS:
        cut = prism('wcut', rect(WELL_S, WELL_S, 0.5, wx, WELL_Y), -0.5, 2.0, None)
        md = body.modifiers.new('w', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = cut; md.solver = 'EXACT'
        cut.hide_render = cut.hide_viewport = True
        # the well: a dark floor and a machined bezel ring round the opening, four bolts
        prism('wfloor', rect(WELL_S + 0.2, WELL_S + 0.2, 0.5, wx, WELL_Y), -0.2, 0.15, dark)
        bz = ring('bezel', rect(WELL_S + 1.1, WELL_S + 1.1, 0.8, wx, WELL_Y), rect(WELL_S, WELL_S, 0.5, wx, WELL_Y), 1.2, 1.45, steel)
        bevel(bz, 0.1, 2, 30)
        for sx in (-1, 1):
            for sy in (-1, 1):
                hexbolt((wx + sx * (WELL_S / 2 + 0.05), WELL_Y + sy * (WELL_S / 2 + 0.05), 1.45), 0.2, bolt, rot=0.3 + sx * 0.4)
        # the label slot under the well
        ls = prism('lslot', rect(4.8, 1.15, 0.2, wx, -5.35), 1.05, 1.22, dark)
        bevel(ls, 0.05, 1)
    # ---- the rail deck: a raised channel across the back, the guide's bed
    dk = prism('deck', rect(40.0, 3.4, 0.9, 0, (RAIL_Y0 + RAIL_Y1) / 2), 1.0, 1.65, deck)
    bevel(dk, 0.12, 2, 30)
    # ---- the guide: two polished rods, the lead screw between, pillow blocks at the ends
    for ry in (RAIL_Y0, RAIL_Y1):
        cylinder_x('rod', 0.3, 37.6, (0, ry, RAIL_Z), polished)
    sw = cylinder_x('screw', 0.3, 36.8, (0, SCREW_Y, RAIL_Z - 0.05), None)
    sw.data.materials.append(screw_mat(phase_s))
    screws.append(sw)
    for bx in (-19.2, 19.2):
        pb = prism('pblock', rect(1.6, 3.6, 0.25, bx, (RAIL_Y0 + RAIL_Y1) / 2), 1.6, 3.0, steel)
        bevel(pb, 0.12, 2, 30)
        for by in (RAIL_Y0 - 0.7, RAIL_Y1 + 0.7):
            hexbolt((bx, by, 3.0), 0.22, bolt, rot=0.5)
    # ---- the drive drum (left): a cast housing with an open window onto the gearmotor
    dl = ring('drumL', circle(DRUM_LR, 96, *DRUM_L), circle(DRUM_LR - 1.0, 96, *DRUM_L), 0.0, 2.1, olive)
    bevel(dl, 0.18, 3, 30)
    lip = ring('lipL', circle(DRUM_LR - 0.9, 96, *DRUM_L), circle(DRUM_LR - 1.15, 96, *DRUM_L), 1.6, 2.15, steel)
    bevel(lip, 0.05, 1)
    for k in range(8):
        a = TAU * (k + 0.5) / 8
        hexbolt((DRUM_L[0] + (DRUM_LR - 0.5) * math.cos(a), DRUM_L[1] + (DRUM_LR - 0.5) * math.sin(a), 2.1), 0.2, bolt, rot=a)
    floorL = prism('floorL', circle(DRUM_LR - 0.95, 96, *DRUM_L), -0.1, 0.05, oil)
    # the gearmotor: pinion on the motor shaft, the big gear on the output shaft (meshed: the pinion turns twice)
    pb_ = TAU / GB_T
    # the big gear shows a gap on the contact line where the pinion shows a tooth (the pinion turns twice as fast)
    ph_p = (GP_A + math.pi) - 2.0 * phase_g * pb_
    ph_b = GP_A + 0.5 * pb_ + phase_g * pb_
    gears += gear('big', GB_T, GB_PR, GB_C, ph_b, 0.4, 0.95, gearm, steel, spokes=5)
    gears += gear('pin', GP_T, GP_PR, GP_C, ph_p, 0.55, 1.25, bronze, steel, spokes=0)
    # ---- the encoder drum (right): slotted disc and the optical fork that reads it
    dr = ring('drumR', circle(DRUM_RR, 96, *DRUM_R), circle(DRUM_RR - 0.9, 96, *DRUM_R), 0.0, 1.9, olive)
    bevel(dr, 0.16, 3, 30)
    for k in range(6):
        a = TAU * k / 6 + 0.3
        hexbolt((DRUM_R[0] + (DRUM_RR - 0.45) * math.cos(a), DRUM_R[1] + (DRUM_RR - 0.45) * math.sin(a), 1.9), 0.18, bolt, rot=a)
    floorR = prism('floorR', circle(DRUM_RR - 0.85, 96, *DRUM_R), -0.1, 0.05, oil)
    em = encoder_mat()
    disc = prism('enc', circle(2.9, 96, *ENC_C), 0.6, 0.75, em)
    for k in range(ENC_SLOTS):
        a = phase_e * TAU / ENC_SLOTS + TAU * k / ENC_SLOTS
        cut = prism('slot', rot2(rect(0.85, 0.32, 0.1, 2.3, 0.0), a, *ENC_C), 0.3, 1.0, None)
        md = disc.modifiers.new('s', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = cut; md.solver = 'EXACT'
        cut.hide_render = cut.hide_viewport = True
    ehub = prism('ehub', circle(0.7, 48, *ENC_C), 0.6, 1.2, steel)
    bevel(ehub, 0.08, 2, 30)
    encs += [disc, ehub]
    fork = prism('fork', rot2(rect(1.3, 2.0, 0.2, 2.55, 0.0), math.radians(40), *ENC_C), 0.4, 1.7, dark)
    bevel(fork, 0.1, 2, 30)
    # (no lettering is rendered: every word in the game is set in the pixel faces, in HTML over the plates)
    static = [o for o in bpy.data.objects if o.type in ('MESH', 'FONT') and o not in gears + encs + screws and not o.hide_render]
    return dict(gears=gears, encs=encs, screws=screws, static=static, floors=[floorL, floorR])


def carriage(yellow, polished, dark, bolt):
    """the carriage: a yellow saddle on two linear bearings, a pointer nose and a lamp, bolted"""
    cy = (RAIL_Y0 + RAIL_Y1) / 2
    sad = prism('saddle', [(-1.9, cy - 1.7), (1.9, cy - 1.7), (2.3, cy - 1.2), (2.3, cy + 1.6), (-2.3, cy + 1.6), (-2.3, cy - 1.2)], 2.5, 3.2, yellow)
    bevel(sad, 0.15, 3, 30)
    for ry in (RAIL_Y0, RAIL_Y1):
        b = cylinder_x('brg', 0.62, 3.8, (0, ry, RAIL_Z), dark)
        bevel(b, 0.08, 2)
    nose = prism('nose', [(-0.9, cy - 1.7), (0.9, cy - 1.7), (0, cy - 3.0)], 2.55, 3.1, yellow)
    bevel(nose, 0.1, 2, 30)
    for sx in (-1.5, 1.5):
        hexbolt((sx, cy + 1.05, 3.2), 0.2, bolt, rot=0.4)
        hexbolt((sx, cy - 0.9, 3.2), 0.2, bolt, rot=0.9)
    ln = prism('lensb', circle(0.48, 32, 0, cy + 0.08), 3.2, 3.45, dark)
    bevel(ln, 0.06, 1)
    s = NB('lamp')
    s.out(srgb('#ffb43a', 0.5), 0.0, 0.1, emit=srgb('#ffb43a'), emit_k=2.0, coat=1.0)
    lamp = prism('lamp', circle(0.34, 32, 0, cy + 0.08), 3.45, 3.62, s.m)
    smooth(lamp)
    # a shadow catcher at the deck's height
    cat = prism('catch', rect(14, 10, 0, 0, cy), 1.64, 1.65, flat('c', '#808080'))
    cat.is_shadow_catcher = True
    return dict()


def only(objs, hold):
    """camera sees `objs`; `hold` are holdouts (they hide what is behind them but render clear); the rest unchanged"""
    for o in hold:
        o.is_holdout = True


def crop(x0, y0, x1, y1):
    """render only this box (units) and crop the image to it; returns its pixel box in dock_base"""
    sc = bpy.context.scene
    W, H = sc.render.resolution_x, sc.render.resolution_y
    px0, px1 = (x0 + WU / 2) * PPU, (x1 + WU / 2) * PPU
    py0, py1 = (HU / 2 - y1) * PPU, (HU / 2 - y0) * PPU
    px0, py0, px1, py1 = int(math.floor(px0)), int(math.floor(py0)), int(math.ceil(px1)), int(math.ceil(py1))
    sc.render.use_border = True
    sc.render.use_crop_to_border = True
    sc.render.border_min_x, sc.render.border_max_x = px0 / W, px1 / W
    sc.render.border_min_y, sc.render.border_max_y = 1 - py1 / H, 1 - py0 / H
    return [px0, py0, px1 - px0, py1 - py0]


def main():
    os.makedirs(OUT, exist_ok=True)
    only_job = os.environ.get('JOB', 'all')
    meta = {'size': [round(WU * PPU), round(HU * PPU)], 'ppu': PPU, 'frames': FRAMES, 'wells': [[(x + WU / 2) * PPU, (HU / 2 - WELL_Y) * PPU] for x in WELLS], 'well': WELL_S * PPU,
            'rail': {'x0': (-17.0 + WU / 2) * PPU, 'x1': (17.0 + WU / 2) * PPU, 'y': (HU / 2 - (RAIL_Y0 + RAIL_Y1) / 2) * PPU}}
    if only_job in ('all', 'base'):
        S = build()
        for o in S['gears']:
            o.hide_render = True
        render(os.path.join(OUT, 'dock_base.png'))
    if only_job in ('all', 'gears'):
        for f in range(FRAMES):
            S = build(phase_g=f / FRAMES)
            only(S['gears'], [o for o in S['static'] if o not in S['floors'][:1]] + S['encs'] + S['screws'])
            meta['gears'] = crop(DRUM_L[0] - DRUM_LR + 0.6, DRUM_L[1] - DRUM_LR + 0.6, DRUM_L[0] + DRUM_LR - 0.6, DRUM_L[1] + DRUM_LR - 0.6)
            render(os.path.join(OUT, f'dock_gears_{f}.png'))
    if only_job in ('all', 'enc'):
        for f in range(FRAMES):
            S = build(phase_e=f / FRAMES)
            only(S['encs'], [o for o in S['static'] if o not in S['floors'][1:]] + S['gears'] + S['screws'])
            meta['enc'] = crop(DRUM_R[0] - DRUM_RR + 0.6, DRUM_R[1] - DRUM_RR + 0.6, DRUM_R[0] + DRUM_RR - 0.6, DRUM_R[1] + DRUM_RR - 0.6)
            render(os.path.join(OUT, f'dock_enc_{f}.png'))
    if only_job in ('all', 'screw'):
        for f in range(FRAMES):
            S = build(phase_s=f / FRAMES)
            only(S['screws'], S['static'] + S['gears'] + S['encs'])
            meta['screw'] = crop(-18.4, SCREW_Y - 0.5, 18.4, SCREW_Y + 0.5)
            render(os.path.join(OUT, f'dock_screw_{f}.png'))
    if only_job in ('all', 'carriage'):
        build(carriage_only=True)
        meta['carriage'] = crop(-3.2, (RAIL_Y0 + RAIL_Y1) / 2 - 3.6, 3.2, (RAIL_Y0 + RAIL_Y1) / 2 + 2.6)
        render(os.path.join(OUT, 'dock_carriage.png'))
    mp = os.path.join(OUT, 'dock.json')
    old = json.load(open(mp)) if os.path.exists(mp) else {}
    old.update(meta)
    json.dump(old, open(mp, 'w'), indent=1)


main()
