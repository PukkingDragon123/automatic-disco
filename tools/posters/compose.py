"""The posters, composed from the renders (render.py), the WPA print elements (elements.py), ambientCG paper and the
game's fonts, in four inks. Nothing is drawn by hand: every shape is a model render or a cut from a print scan.

    python tools/posters/compose.py [id ...]     (build.py runs it)

Writes public/posters/<id>.png (372 x 512, the codex) and public/posters/wall/<id>.png (128 x 176, the wall texture,
drawn with nearest filtering), and tools/posters/out/contact.png (every poster at both sizes, the wall ones also 3x).

Layout (the WPA silkscreen posters at the Library of Congress were the reference): cream stock; the picture in the
top two thirds on a diagonal (stripes fanning from a corner, the subject on a tilted camera); a tilted panel across
the lower third holding the title; a thin rule round the sheet. The art is made at 768 x 1056 as ink indices, cut
down to each size by ink coverage (no blending, so it stays four flat inks), and the type is then set at that size
in the pixel faces at native sizes with antialiasing off: the codex title in Jersey 25 at 41 px, its slogan in
Pixeloid Sans Bold at 18 and the office line in Pixeloid Sans at 9; the wall title in Jersey 15 at 27.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
REN = os.path.join(HERE, 'out', 'render')
ELE = os.path.join(HERE, 'out', 'elements')
PAPER = os.path.join(HERE, 'src', 'ambientcg')
OUTP = os.path.join(REPO, 'public', 'posters')
FONT = os.path.join(REPO, 'public', 'fonts')

MW, MH = 768, 1056
SIZES = {'codex': (372, 512), 'wall': (128, 176)}
PANEL_TOP = 0.63  # the panel's top edge across the middle of the sheet
CREAM, RED, NAVY, BLACK = 0, 1, 2, 3
INKS = [(236, 225, 196), (196, 52, 42), (32, 47, 94), (24, 20, 18)]
NAMES = {'cream': CREAM, 'red': RED, 'navy': NAVY, 'black': BLACK}

# subject ink table: [albedo band dark / mid / light][light band shadow / mid / lit]
TABLE = {
    40: [[BLACK, BLACK, NAVY], [NAVY, RED, RED], [NAVY, CREAM, CREAM]],      # skin
    120: [[BLACK, BLACK, NAVY], [BLACK, NAVY, CREAM], [NAVY, CREAM, CREAM]],  # metal
    200: [[BLACK, RED, RED], [BLACK, RED, RED], [RED, CREAM, CREAM]],        # accent
}
# the navy scheme swaps the skin's red for navy (for subjects on a red field)
TABLE_NAVY = {40: [[BLACK, BLACK, NAVY], [BLACK, NAVY, NAVY], [NAVY, CREAM, CREAM]], 120: TABLE[120], 200: TABLE[200]}

POSTERS = [
    dict(id='build_for_the_colony', title=['BUILD FOR', 'THE COLONY'], sub='EVERY ARM ON THE LINE', shot='fourhand_hero',
         bg=[('fan', RED, dict(corner='tr', scale=2.3))], field=None, panel=NAVY, tilt=-6, subject=dict(w=0.86, cx=0.46, by=0.7)),
    dict(id='keep_em_fed', title=["KEEP 'EM", 'FED'], sub='A FULL TROUGH IS A FULL SHIFT', shot='dungbull_hero', smooth=5,
         bg=[('wave', NAVY, dict(corner='tl', scale=1.9))], field=None, panel=RED, tilt=6, subject=dict(w=0.9, cx=0.52, by=0.71)),
    dict(id='the_eagle_watches', title=['THE EAGLE', 'WATCHES'], sub='REPORT A ROGUE BEAST AT ONCE', shot='eagle_watch',
         bg=[('fan', RED, dict(corner='tr', scale=2.0)), ('stars', CREAM, dict(field=NAVY, corner='tl', scale=0.75))], field=None, panel=RED, tilt=-6,
         subject=dict(w=1.0, cx=0.5, by=0.6)),
    dict(id='splice_for_strength', title=['SPLICE FOR', 'STRENGTH'], sub='STRONGER STOCK  STRONGER COLONY', shot='fourhand_splice',
         bg=[('fan', NAVY, dict(corner='tl', scale=2.3))], field=None, panel=RED, tilt=6, subject=dict(w=0.84, cx=0.54, by=0.7), scheme='red'),
    dict(id='every_plate_counts', title=['EVERY PLATE', 'COUNTS'], sub='SALVAGE THE WRECK  PIECE BY PIECE', shot='unit07_hero',
         bg=[('eagle', RED, dict(center=(0.5, 0.4), scale=1.02))], field=None, panel=NAVY, tilt=-6, subject=dict(w=0.6, cx=0.5, by=0.7)),
    dict(id='quiet_hands_full_bellies', title=['QUIET HANDS', 'FULL BELLIES'], sub='A CALM HERD IS A WORKING HERD', shot='dungbull_calm', smooth=5,
         bg=[('fan', RED, dict(corner='tl', scale=2.0))], field=None, panel=NAVY, tilt=-6, subject=dict(w=0.9, cx=0.5, by=0.7)),
    dict(id='care_or_chaos', title=['CARE OR', 'CHAOS'], sub='TEND YOUR BEASTS', shot='eagle_hero',
         bg=[('wave', RED, dict(corner='tr', scale=2.1))], field=None, panel=BLACK, tilt=6, subject=dict(w=1.0, cx=0.5, by=0.62)),
    dict(id='teo_barrera_he_taught_us', title=['TEO BARRERA', 'HE TAUGHT US'], sub='REMEMBER THE LESSONS', shot=None,
         bg=[('fan', NAVY, dict(corner='tr', scale=2.2)), ('stars', CREAM, dict(field=NAVY, corner='tl', scale=0.62)),
             ('smith', RED, dict(center=(0.5, 0.43), scale=0.98)), ('smith_line', CREAM, dict(center=(0.5, 0.43), scale=0.98))],
         field=None, panel=BLACK, tilt=-6, subject=None),
]


# ------------------------------------------------------------------ helpers
def mask(name):
    return Image.open(os.path.join(ELE, name + '.png')).convert('L')


def place(m, W, H, corner=None, center=None, scale=1.0, angle=0.0, flip=False):
    """a mask scaled (relative to the sheet width), rotated, mirrored and put at a corner or centre; returns a bool array"""
    if flip:
        m = m.transpose(Image.FLIP_LEFT_RIGHT)
    k = W * scale / max(m.width, 1) * (m.width / max(m.width, m.height))
    m = m.resize((max(1, round(m.width * k)), max(1, round(m.height * k))), Image.NEAREST)
    if angle:
        m = m.rotate(angle, Image.NEAREST, expand=True)
    out = Image.new('L', (W, H), 0)
    if corner:
        x = 0 if 'l' in corner else W - m.width
        y = 0 if 't' in corner else H - m.height
        if corner in ('tr',):
            m = m.transpose(Image.FLIP_LEFT_RIGHT) if not flip else m
            x = W - m.width
    else:
        x = round(center[0] * W - m.width / 2)
        y = round(center[1] * H - m.height / 2)
    out.paste(m, (x, y))
    return np.asarray(out) > 127


def top_edge_angle(m):
    """the angle of a mask's top edge (degrees, rising to the right is positive): a line fitted to the topmost ink of
    each column across the middle 70 % of the mask"""
    a = np.asarray(m) > 127
    cols = np.nonzero(a.any(0))[0]
    x0, x1 = cols.min(), cols.max()
    xs = np.arange(round(x0 + (x1 - x0) * 0.15), round(x1 - (x1 - x0) * 0.15))
    ys = a[:, xs].argmax(0)
    slope = np.polyfit(xs, ys, 1)[0]
    return -math.degrees(math.atan(slope))


def turn_to(m, tilt):
    """rotate a mask so that its top edge rises at `tilt` degrees (two passes: the edge's ends move as it turns)"""
    r = tilt - top_edge_angle(m)
    out = m.rotate(r, Image.NEAREST, expand=True)
    r += tilt - top_edge_angle(out)
    return m.rotate(r, Image.NEAREST, expand=True)


def majority(ink, cover, r):
    """each pixel takes the ink most of its (2r+1)^2 neighbours carry: the texture's speckle merges into flat shapes"""
    H, W = ink.shape
    best, bestn = ink.copy(), np.zeros((H, W), np.int32)
    for i in range(4):
        m = np.pad(((ink == i) & cover).astype(np.int32), r)
        c = np.cumsum(np.cumsum(m, 0), 1)
        c = np.pad(c, ((1, 0), (1, 0)))
        n = c[2 * r + 1:, 2 * r + 1:] - c[:-2 * r - 1, 2 * r + 1:] - c[2 * r + 1:, :-2 * r - 1] + c[:-2 * r - 1, :-2 * r - 1]
        win = n > bestn
        best[win], bestn[win] = i, n[win]
    return np.where(cover, best, ink).astype(np.uint8)


def subject(shot, scheme, smooth=2):
    d = np.asarray(Image.open(os.path.join(REN, shot + '_data.png')).convert('RGBA')).astype(np.float32) / 255
    ln = np.asarray(Image.open(os.path.join(REN, shot + '_lines.png')).convert('RGBA')).astype(np.float32) / 255
    L, S, C, A = d[..., 0], d[..., 1], np.round(d[..., 2] * 255), d[..., 3]
    ab = np.where(L < 0.3, 0, np.where(L < 0.62, 1, 2))
    sb = np.where(S < 0.45, 0, np.where(S < 0.72, 1, 2))
    tab = TABLE_NAVY if scheme == 'red' else TABLE
    ink = np.zeros(L.shape, np.uint8)
    for cls, t in tab.items():
        sel = np.abs(C - cls) < 30
        for i in range(3):
            for j in range(3):
                ink[sel & (ab == i) & (sb == j)] = t[i][j]
    cover = A > 0.5
    ink = majority(ink, cover, smooth)  # a mottled hide reads as noise in four inks: wider for those
    lines = (ln[..., 3] > 0.45) & (ln[..., :3].sum(-1) < 1.0)
    ink[lines] = BLACK
    cover |= lines
    ys, xs = np.nonzero(cover)
    box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    return ink[box[1]:box[3], box[0]:box[2]], cover[box[1]:box[3], box[0]:box[2]]


def paste_subject(canvas, ink, cover, w, cx, by):
    W, H = canvas.shape[1], canvas.shape[0]
    k = min(W * w / ink.shape[1], H * 0.62 / ink.shape[0])
    nw, nh = max(1, round(ink.shape[1] * k)), max(1, round(ink.shape[0] * k))
    # ink indices resized by coverage of each ink (never blended)
    covs = [np.asarray(Image.fromarray(((ink == i) & cover).astype(np.uint8) * 255).resize((nw, nh), Image.BOX)).astype(np.float32) for i in range(4)]
    cov = np.asarray(Image.fromarray(cover.astype(np.uint8) * 255).resize((nw, nh), Image.BOX)) > 110
    sub = np.argmax(np.stack(covs), 0).astype(np.uint8)
    x0, y0 = round(cx * W - nw / 2), round(by * H - nh)
    for yy in range(nh):
        Y = y0 + yy
        if 0 <= Y < H:
            xs = slice(max(0, x0), min(W, x0 + nw))
            row = slice(max(0, -x0), max(0, -x0) + (xs.stop - xs.start))
            c = cov[yy, row]
            canvas[Y, xs][c] = sub[yy, row][c]


def paper_wear(W, H, seed):
    """ink breakup from the paper (ambientCG Paper006): where the stock is darkest the ink misses"""
    p = Image.open(os.path.join(PAPER, 'Paper006_Color.jpg')).convert('L')
    p = p.rotate(90 * (seed % 4), expand=True).resize((W, H), Image.BILINEAR).filter(ImageFilter.GaussianBlur(1.6))
    a = np.asarray(p).astype(np.float32)
    return a < np.percentile(a, 1.1)


def downsize(art, W, H):
    covs = [np.asarray(Image.fromarray((art == i).astype(np.uint8) * 255).resize((W, H), Image.BOX)).astype(np.float32) for i in range(4)]
    # the dark inks win ties (lines and shadows hold up when the sheet shrinks)
    covs[BLACK] *= 1.18
    covs[NAVY] *= 1.06
    return np.argmax(np.stack(covs), 0).astype(np.uint8)


# ------------------------------------------------------------------ type
def font(face, px):
    path = {'head': 'jersey25/Jersey25-Regular.ttf', 'sub': 'jersey15/Jersey15-Regular.ttf',
            'text': 'pixeloid/PixeloidSans.ttf', 'bold': 'pixeloid/PixeloidSans-Bold.ttf'}[face]
    return ImageFont.truetype(os.path.join(FONT, path), px)


def text_w(f, s, track=0):
    return sum(f.getlength(ch) for ch in s) + track * (len(s) - 1)


def put_text(img, f, s, x, y, fill, shadow=None, track=0, sh=1):
    """set a line one glyph at a time on whole pixels, antialiasing off; a hard drop shadow one font pixel down-right"""
    d = ImageDraw.Draw(img)
    d.fontmode = '1'
    if shadow is not None:
        cx = x
        for ch in s:
            d.text((cx + sh, y + sh), ch, font=f, fill=shadow)
            cx += round(f.getlength(ch)) + track
    cx = x
    for ch in s:
        d.text((cx, y), ch, font=f, fill=fill)
        cx += round(f.getlength(ch)) + track


def cap(f):
    """(cap top below the draw origin, cap height) of a face"""
    x0, y0, x1, y1 = f.getbbox('H')
    return y0, y1 - y0


def set_type(img, P, size, panel_top):
    """the title (OW Head 41 on the codex, OW Sub 27 on the wall), the slogan and the office line, centred in the panel
    between its top edge and the foot; every face at its native size, so each font pixel is one sheet pixel"""
    W, H = img.size
    title_ink = INKS[CREAM]
    shadow = INKS[BLACK] if P['panel'] != BLACK else INKS[RED]
    sub_ink = INKS[RED] if P['panel'] == BLACK else INKS[CREAM]
    if size == 'codex':
        f, gap, sh, margin = font('head', 41), 7, 2, 24
        subf, foot, bottom = font('bold', 18), font('text', 9), H - 24
    else:
        f, gap, sh, margin = font('sub', 27), 4, 1, 8
        subf, foot, bottom = None, None, H - 7
    lines = P['title']
    # fit: tighten the tracking by one pixel if need be (two would run the letters together)
    track = -1 if max(text_w(f, s) for s in lines) > W - margin else 0
    off, ch = cap(f)
    lh = ch + gap
    block = len(lines) * lh - gap + sh
    subs = [P['sub']]
    if subf is not None:
        if text_w(subf, P['sub']) > W - margin:
            # two lines, broken at the space nearest the middle (a double space marks a preferred break)
            words = P['sub'].replace('  ', ' / ').split(' ')
            best = min(range(1, len(words)), key=lambda i: ('/' not in words[i - 1:i + 1]) * 1000 + abs(len(' '.join(words[:i])) - len(' '.join(words[i:]))))
            subs = [' '.join(w for w in words[:best] if w != '/'), ' '.join(w for w in words[best:] if w != '/')]
        so, sc = cap(subf)
        block += 10 + sc + (len(subs) - 1) * (sc + 6)
    y = panel_top + max(4, (bottom - panel_top - block) // 2)
    for s in lines:
        w = text_w(f, s, track)
        put_text(img, f, s, (W - round(w)) // 2, y - off, title_ink, shadow, track, sh)
        y += lh
    if subf is not None:
        y += sh - gap + 10
        for sub in subs:
            w = text_w(subf, sub)
            put_text(img, subf, sub, (W - round(w)) // 2, y - so, sub_ink)
            y += sc + 6
    if foot is not None:
        s = 'UNIT 07  COLONY MORALE OFFICE'
        fo, fc = cap(foot)
        w = text_w(foot, s)
        put_text(img, foot, s, (W - round(w)) // 2, H - 19 - fc - fo, INKS[CREAM])


# ------------------------------------------------------------------ one poster
def compose(P):
    W, H = MW, MH
    art = np.zeros((H, W), np.uint8)
    seed = sum(map(ord, P['id']))
    for name, ink, o in P['bg']:
        o = dict(o)
        field = o.pop('field', None)
        m = mask(name)
        if field is not None:
            fm = place(mask('canton'), W, H, **o)
            art[fm] = field
        art[place(m, W, H, **o)] = ink
    if P['shot']:
        ink, cover = subject(P['shot'], P.get('scheme'), P.get('smooth', 2))
        s = P['subject']
        paste_subject(art, ink, cover, s['w'], s['cx'], s['by'])
    # the panel: the WPA slab turned to the poster's tilt, wider than the sheet, its top edge across the lower third
    slab = mask('slab')
    sl = turn_to(slab, P['tilt'])
    ys, xs = np.nonzero(np.asarray(sl) > 127)
    sl = sl.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    k = W * 1.5 / sl.width
    sl = sl.resize((round(sl.width * k), round(sl.height * k)), Image.NEAREST)
    pm = Image.new('L', (W, H + sl.height), 0)
    pm.paste(sl, (round(W / 2 - sl.width / 2), 0))
    pmask = np.asarray(pm) > 127
    # its top edge, column by column; then moved so that across the middle (where the type goes) it is no lower than
    # PANEL_TOP of the sheet: the picture keeps the top two thirds
    col_top = np.where(pmask.any(0), pmask.argmax(0), H)
    mid = col_top[round(W * 0.12):round(W * 0.88)]
    col_top = col_top + (round(H * PANEL_TOP) - int(mid.max()))
    # below its top edge the panel runs to the sheet's foot
    yy = np.arange(H)[:, None]
    pmask = yy >= col_top[None, :]
    art[pmask] = P['panel']
    # the rule round the sheet (scanned), and its echo in the second ink just inside it
    rule = mask('rule')
    r1 = np.asarray(rule.resize((W - 28, H - 28), Image.NEAREST)) > 127
    r2 = np.asarray(rule.resize((W - 52, H - 52), Image.NEAREST)) > 127
    art[14:H - 14, 14:W - 14][r1] = RED if P['panel'] != RED else NAVY
    art[26:H - 26, 26:W - 26][r2 & ~pmask[26:H - 26, 26:W - 26]] = NAVY if P['panel'] != NAVY else RED
    # ink misses where the paper is darkest
    wear = paper_wear(W, H, seed)
    art[wear & (art != CREAM)] = CREAM
    return art, pmask, int(round(H * PANEL_TOP))


def render(P):
    art, pmask, top = compose(P)
    out = {}
    for size, (W, H) in SIZES.items():
        a = downsize(art, W, H)
        img = Image.fromarray(np.array(INKS, np.uint8)[a], 'RGB')
        # the type goes under the panel's top edge (at its lowest across the middle)
        set_type(img, P, size, math.ceil(top * H / MH))
        # four inks, exactly
        q = Image.new('P', (1, 1))
        q.putpalette(sum(INKS, ()) + (0, 0, 0) * 252)
        img = img.quantize(palette=q, dither=Image.Dither.NONE).convert('RGB')
        out[size] = img
    os.makedirs(os.path.join(OUTP, 'wall'), exist_ok=True)
    out['codex'].save(os.path.join(OUTP, P['id'] + '.png'), optimize=True)
    out['wall'].save(os.path.join(OUTP, 'wall', P['id'] + '.png'), optimize=True)
    return out


def contact(results):
    n = len(results)
    cw, ch = 372, 512
    sheet = Image.new('RGB', (n * (cw + 12) + 12, ch + 176 * 3 + 36), (40, 38, 36))
    for i, (pid, o) in enumerate(results):
        x = 12 + i * (cw + 12)
        sheet.paste(o['codex'], (x, 12))
        sheet.paste(o['wall'].resize((128 * 3, 176 * 3), Image.NEAREST), (x - 6, ch + 24))
    path = os.path.join(HERE, 'out', 'contact.png')
    sheet.save(path)
    small = Image.new('RGB', (n * 140 + 12, 200), (40, 38, 36))
    for i, (pid, o) in enumerate(results):
        small.paste(o['wall'], (12 + i * 140, 12))
    small.save(os.path.join(HERE, 'out', 'contact_wall_1x.png'))
    print('contact sheet ->', os.path.relpath(path, REPO))


if __name__ == '__main__':
    want = [a for a in sys.argv[1:] if not a.startswith('-')]
    res = []
    for P in POSTERS:
        if want and P['id'] not in want:
            continue
        res.append((P['id'], render(P)))
        print('poster', P['id'])
    json.dump([{'id': P['id'], 'title': ' '.join(P['title']), 'sub': P['sub']} for P in POSTERS],
              open(os.path.join(OUTP, 'posters.json'), 'w'), indent=1)
    contact(res)
