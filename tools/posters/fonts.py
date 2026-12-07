"""The game's web fonts, derived from the licensed OFL originals in public/fonts/<face>/ (V9.md section 4).

    python tools/posters/fonts.py        (build.py runs it; needs fonttools + brotli)

Every face is a pixel font drawn on a grid; it is crisp only at whole multiples of its native size:
    OW Head      Jersey 25      native 41 px   (41 / 82)     headings
    OW Sub       Jersey 15      native 27 px   (27 / 54)     subheads
    OW Text      Pixeloid Sans  native  9 px   (18 / 27 / 36) body
    OW Text Bold Pixeloid Bold  native  9 px
    OW Num       Departure Mono native 11 px   (11 / 22 / 33) numbers

What the derivation does (no glyph is drawn by hand):
  - subsets each face to the characters the game can show (Latin, Latin-1, Latin Ext-A, Cyrillic, the punctuation,
    arrows, blocks and symbols the UI strings use) and writes woff2 next to the original;
  - maps a few symbols the UI uses onto an existing glyph of the same face (BALLOT X onto the face's own
    MULTIPLICATION X, LATIN CROSS onto the dagger, FISHEYE onto the circled dot, the small right triangle onto the
    pointer, the heart onto the heavy heart);
  - copies the symbols a Jersey face lacks (check mark, arrows, superscripts, infinity, ...) from Pixeloid, scaled by a
    whole number so they land on the Jersey pixel grid (3x in Jersey 25, 2x in Jersey 15).
The derived faces are renamed ('OW ...'): Pixeloid's licence reserves its name for unmodified copies.
It then lists every UI character a face still lacks (the check: the body faces must lack none).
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
PIX = os.path.join(FONTS, 'pixeloid', 'PixeloidSans.ttf')

# (out name, family, source, donor scale for missing symbols (0 = none), native px)
FACES = [
    ('jersey25/ow-head.woff2', 'OW Head', 'jersey25/Jersey25-Regular.ttf', 3, 41),
    ('jersey15/ow-sub.woff2', 'OW Sub', 'jersey15/Jersey15-Regular.ttf', 2, 27),
    ('pixeloid/ow-text.woff2', 'OW Text', 'pixeloid/PixeloidSans.ttf', 0, 9),
    ('pixeloid/ow-text-bold.woff2', 'OW Text Bold', 'pixeloid/PixeloidSans-Bold.ttf', 0, 9),
    ('departure-mono/ow-num.woff2', 'OW Num', 'departure-mono/DepartureMono-Regular.otf', 1, 11),
]
# a code point the face lacks -> an existing glyph of the same face that reads the same
ALIAS = {0x2717: 0x2715, 0x2718: 0x2715, 0x271D: 0x2020, 0x25C9: 0x2609, 0x25B8: 0x25BA, 0x2665: 0x2764, 0x2714: 0x2713}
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


def build(check_only=False):
    need = ui_chars()
    donor = TTFont(PIX)
    report = []
    for out, family, src, k, native in FACES:
        f = TTFont(os.path.join(FONTS, src))
        cmap = f.getBestCmap()
        want = (BASE | set(need)) - {u for u in need if SKIP(u)}
        # aliases onto the face's own glyphs
        for u, v in ALIAS.items():
            if u not in cmap and v in cmap:
                for t in f['cmap'].tables:
                    if t.isUnicode():
                        t.cmap[u] = cmap[v]
        cmap = f.getBestCmap()
        # symbols a Jersey face lacks, from Pixeloid on the face's grid
        if k and 'CFF ' in f:
            to_glyf(f)
        if k and 'glyf' in f:
            for u in sorted(need):
                if u not in cmap and (0x2000 <= u or u in (0xB2, 0xB3, 0xB5, 0xBD, 0xB9)):
                    transplant(f, donor, u, k)
            for tag in ('hdmx', 'LTSH', 'VDMX'):
                if tag in f:
                    del f[tag]
        cmap = f.getBestCmap()
        lacks = sorted(u for u in need if u not in cmap)
        report.append((family, native, lacks))
        if check_only:
            continue
        rename(f, family)
        for tag in ('SVG ', 'DSIG'):
            if tag in f:
                del f[tag]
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
        dst = os.path.join(FONTS, out)
        f.flavor = 'woff2'
        # the source's own dates, so a rebuild with the same UI strings writes the same bytes
        f.recalcTimestamp = False
        f.save(dst)
        print('wrote', os.path.relpath(dst, REPO), os.path.getsize(dst), 'bytes')
    print('UI characters (non-ASCII):', len(need))
    bad = False
    for family, native, lacks in report:
        miss = ' '.join('%s(U+%04X %s)' % (chr(u), u, need[u]) for u in lacks)
        print('  %-13s native %2d px  lacks %d %s' % (family, native, len(lacks), miss))
        if family.startswith('OW Text') and lacks:
            bad = True
    if bad:
        print('the body face must cover every UI character')
        sys.exit(1)


if __name__ == '__main__':
    build('--check' in sys.argv)
