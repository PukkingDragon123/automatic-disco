"""The game's one UI face: Alagard by Hewett Tsoi (supplied by the project owner; the download had no licence file,
see CREDITS.md), derived into public/fonts/alagard/ow-alagard.woff2 (polish 5: Alagard is the ONLY UI font).

    python tools/posters/fonts.py [--check]      (needs fonttools + brotli)

Alagard is a pixel font on a 16 px em (64 units a font pixel at 1024 units/em): crisp only at 16 / 32 / 48 px. The
old role names ('OW Text', 'OW Num', 'OW Sub', 'OW Head' and the legacy ones) all point at this one face in
src/art/fonts.css, each with a size-adjust that turns the sizes its screens use into whole multiples of 16.
What the derivation does:
  - maps the Cyrillic letters that look like Latin ones onto Alagard's own capitals;
  - accented letters: Alagard's own base letter with the accent from Pixeloid Sans (OFL, kept only as a build donor in
    tools/posters/donor/) lifted onto Alagard's x-height, one donor pixel = one Alagard pixel;
  - the symbols Alagard lacks (middle dot, times, ellipsis, dashes, arrows, degree, check, blocks, ...) from Pixeloid,
    one donor pixel = one Alagard pixel, so every glyph stays on Alagard's grid;
  - subsets to what the UI can show, renames it 'OW Alagard' and writes woff2.
It then lists every UI character the face still lacks (it must lack none).
"""
import os
import re
import sys

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools import subset
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
FONTS = os.path.join(REPO, 'public', 'fonts')
PIX = os.path.join(REPO, 'tools', 'posters', 'donor', 'PixeloidSans.ttf')
SRC = os.path.join(FONTS, 'alagard', 'alagard.ttf')

# a code point the face lacks -> an existing glyph of the same face that reads the same
LOOK = {0x410: 'A', 0x412: 'B', 0x415: 'E', 0x41A: 'K', 0x41C: 'M', 0x41D: 'H', 0x41E: 'O', 0x420: 'P', 0x421: 'C', 0x422: 'T', 0x425: 'X',
        0x430: 'a', 0x435: 'e', 0x43E: 'o', 0x440: 'p', 0x441: 'c', 0x445: 'x', 0x423: 'Y', 0x417: '3'}
ALIAS = {0x21C4: 0x2192, 0x2717: 0x2715, 0x2718: 0x2715, 0x271D: 0x2020, 0x25C9: 0x2609, 0x25B8: 0x25BA, 0x2665: 0x2764, 0x2714: 0x2713}
BASE = set(range(0x20, 0x7F)) | set(range(0xA0, 0x180)) | set(range(0x400, 0x460)) | set(range(0x2010, 0x2028)) \
    | {0x2030, 0x2032, 0x2033, 0x2039, 0x203A, 0x20AC, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x221E, 0x2248,
       0x2260, 0x2264, 0x2265, 0x2588, 0x2591, 0x2592, 0x2593, 0x25A0, 0x25A1, 0x25B2, 0x25B6, 0x25BA, 0x25BC, 0x25C0,
       0x25C4, 0x25CF, 0x2609, 0x2713, 0x2715, 0x2764, 0x2020}
# scripts the UI can show; CJK in robot liveries is painted onto textures, not set in these faces
SKIP = lambda u: 0x2E80 <= u <= 0x9FFF or 0xAC00 <= u <= 0xD7AF


def ui_chars():
    """every non-ASCII character inside a string literal in src/ (comments stripped), the way a UI string uses it"""
    strre = re.compile(r"'(?:[^'\\\n]|\\.)*'|\"(?:[^\"\\\n]|\\.)*\"|`(?:[^`\\]|\\.)*`", re.S)
    out = {}
    for root, _, files in os.walk(os.path.join(REPO, 'src')):
        for fn in files:
            if not fn.endswith(('.ts', '.css', '.html')):
                continue
            p = os.path.join(root, fn)
            t = open(p, encoding='utf-8').read()
            t = re.sub(r'/\*.*?\*/', '', t, flags=re.S)
            t = '\n'.join(l for l in t.split('\n') if not l.strip().startswith('//'))
            for m in strre.finditer(t):
                for ch in m.group(0):
                    u = ord(ch)
                    if u > 126 and not SKIP(u) and ch not in '​️':
                        out.setdefault(u, os.path.relpath(p, REPO))
    return out


def grid(font):
    """the font's pixel size in units (the gcd of the letters' outline coordinates)"""
    import math
    gs, cmap, g = font.getGlyphSet(), font.getBestCmap(), 0
    for ch in 'HOnox0':
        pen = DecomposingRecordingPen(gs)
        gs[cmap[ord(ch)]].draw(pen)
        for _, args in pen.value:
            for pt in args:
                for v in pt:
                    g = math.gcd(g, int(round(v)))
    return g


def transplant(font, donor, u, k):
    """copy donor's glyph for u into font, scaled so one donor pixel is k pixels of the font's grid"""
    dcm, dgs = donor.getBestCmap(), donor.getGlyphSet()
    src = dcm.get(u) or dcm.get(ALIAS.get(u, -1))
    if not src:
        return False
    s = k * grid(font) / grid(donor)
    pen = TTGlyphPen(None)
    dgs[src].draw(TransformPen(pen, (s, 0, 0, s, 0, 0)))
    g = pen.glyph()
    name = 'ow.uni%04X' % u
    order = font.getGlyphOrder()
    if name not in order:
        font.setGlyphOrder(order + [name])
    font['glyf'][name] = g
    g.recalcBounds(font['glyf'])
    adv = round(dgs[src].width * s)
    font['hmtx'][name] = (adv, getattr(g, 'xMin', 0))
    for t in font['cmap'].tables:
        if t.isUnicode():
            t.cmap[u] = name
    return True


def to_glyf(font):
    """CFF outlines to TrueType ones (a pixel face is all straight lines, so nothing is approximated)"""
    from fontTools.ttLib import newTable
    gs, order = font.getGlyphSet(), font.getGlyphOrder()
    glyf = newTable('glyf')
    glyf.glyphOrder = order
    glyf.glyphs = {}
    for n in order:
        pen = TTGlyphPen(gs)
        gs[n].draw(pen)
        glyf.glyphs[n] = pen.glyph()
    font['loca'] = newTable('loca')
    font['glyf'] = glyf
    del font['CFF ']
    if 'VORG' in font:
        del font['VORG']
    font['maxp'].tableVersion = 0x00010000
    for a in ('maxZones', 'maxTwilightPoints', 'maxStorage', 'maxFunctionDefs', 'maxInstructionDefs', 'maxStackElements',
              'maxSizeOfInstructions', 'maxComponentElements', 'maxPoints', 'maxContours', 'maxCompositePoints',
              'maxCompositeContours', 'maxComponentDepth'):
        setattr(font['maxp'], a, 0)
    font['maxp'].maxZones = 1
    font['head'].indexToLocFormat = 0
    font['head'].glyphDataFormat = 0
    font['post'].formatType = 2.0
    font['post'].extraNames = []
    font['post'].mapping = {}
    font.sfntVersion = '\x00\x01\x00\x00'
    glyf.compile(font)  # recalc bounds


def rename(font, family):
    ps = family.replace(' ', '')
    for rec in font['name'].names:
        if rec.nameID in (1, 16, 21):
            rec.string = family
        elif rec.nameID == 4:
            rec.string = family
        elif rec.nameID in (6, 20):
            rec.string = ps
        elif rec.nameID == 3:
            rec.string = ps + ';OW'


def accent(font, donor, u):
    """an accented letter: Alagard's base letter plus the donor's accent (the contours above the donor's x-height),
    lifted so it sits on Alagard's x-height (base letters from the decomposition of u)"""
    import unicodedata
    dec = unicodedata.decomposition(chr(u)).split()
    if len(dec) < 2 or dec[0].startswith('<'):
        return False
    base, cm, dcm = chr(int(dec[0], 16)), font.getBestCmap(), donor.getBestCmap()
    if ord(base) not in cm or u not in dcm:
        return False
    fg, dg = font.getGlyphSet(), donor.getGlyphSet()
    G, DG = grid(font), grid(donor)
    pen = DecomposingRecordingPen(dg); dg[dcm[ord('x')]].draw(pen)
    dxh = max(pt[1] for _, a in pen.value for pt in a)
    pen = DecomposingRecordingPen(fg); fg[cm[ord('x')]].draw(pen)
    fxh = max(pt[1] for _, a in pen.value for pt in a)
    pen = DecomposingRecordingPen(fg); fg[cm[ord(base)]].draw(pen)
    btop = max(pt[1] for _, a in pen.value for pt in a)
    lift = max(fxh, btop) + G - (dxh / DG + 1) * G
    out = TTGlyphPen(None)
    fg[cm[ord(base)]].draw(out)
    # the donor glyph's contours, keeping those that lie wholly above its x-height (the accent)
    rp = DecomposingRecordingPen(dg); dg[dcm[u]].draw(rp)
    cont, all_ = [], []
    for op, a in rp.value:
        cont.append((op, a))
        if op in ('closePath', 'endPath'):
            all_.append(cont); cont = []
    s = G / DG
    bw = fg[cm[ord(base)]].width
    dw = dg[dcm[u]].width * s
    shift = round((bw - dw) / 2 / G) * G
    tp = TransformPen(out, (s, 0, 0, s, shift, lift))
    for c in all_:
        ys = [pt[1] for _, a in c for pt in a]
        if ys and min(ys) >= dxh:
            for op, a in c:
                getattr(tp, op)(*a)
    g = out.glyph()
    name = 'ow.uni%04X' % u
    font.setGlyphOrder(font.getGlyphOrder() + [name])
    font['glyf'][name] = g
    g.recalcBounds(font['glyf'])
    font['hmtx'][name] = (bw, getattr(g, 'xMin', 0))
    for t in font['cmap'].tables:
        if t.isUnicode():
            t.cmap[u] = name
    return True


def build(check_only=False):
    need = ui_chars()
    donor = TTFont(PIX)
    f = TTFont(SRC)
    cmap = f.getBestCmap()
    want = (BASE | set(need)) - {u for u in need if SKIP(u)}
    for u, ch in LOOK.items():
        if u not in cmap and ord(ch) in cmap:
            for t in f['cmap'].tables:
                if t.isUnicode():
                    t.cmap[u] = cmap[ord(ch)]
    for u, v in ALIAS.items():
        if u not in cmap and v in cmap:
            for t in f['cmap'].tables:
                if t.isUnicode():
                    t.cmap[u] = cmap[v]
    for u in sorted(want):
        cmap = f.getBestCmap()
        if u in cmap or SKIP(u):
            continue
        if not accent(f, donor, u):
            transplant(f, donor, u, 1)
    for tag in ('hdmx', 'LTSH', 'VDMX', 'SVG ', 'DSIG'):
        if tag in f:
            del f[tag]
    cmap = f.getBestCmap()
    lacks = sorted(u for u in need if u not in cmap)
    if not check_only:
        rename(f, 'OW Alagard')
        opts = subset.Options()
        opts.flavor = 'woff2'
        opts.layout_features = ['*']
        opts.name_IDs = ['*']
        opts.notdef_outline = True
        opts.glyph_names = False
        opts.hinting = False
        sub = subset.Subsetter(opts)
        sub.populate(unicodes=sorted(u for u in want if u in cmap))
        sub.subset(f)
        dst = os.path.join(FONTS, 'alagard', 'ow-alagard.woff2')
        f.flavor = 'woff2'
        f.recalcTimestamp = False
        f.save(dst)
        print('wrote', os.path.relpath(dst, REPO), os.path.getsize(dst), 'bytes')
    print('UI characters (non-ASCII):', len(need), 'lacking:', ' '.join('%s(U+%04X %s)' % (chr(u), u, need[u]) for u in lacks) or 'none')
    if lacks:
        sys.exit(1)


if __name__ == '__main__':
    build('--check' in sys.argv)
