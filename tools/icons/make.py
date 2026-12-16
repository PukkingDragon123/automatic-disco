"""ICONS · every icon is its 3D model rendered in Cycles (polish 3):
  tools/blender/.venv/bin/python tools/icons/make.py [--export PORT] [--only prefix,..] [--force] [--sheet DIR]
    --export PORT   first export every subject's model from the game as a .glb (tools/icons/export.mjs; needs the dev
                    server on PORT): tools/icons/r3d/src/<key>.glb + subjects.json (pose)
    then renders each subject without a frame yet (all with --force) at 256 px (blcap.render_all: exports and the
    Blender-built models of models.py), finishes each frame with its ink outline at 128, 64 and 32 px (blcap.finish)
    and writes:
  public/icons/r3d/atlas128.webp, atlas64.webp, atlas32.webp   every icon, 16 per row, the same cell order
  src/ui/icons8/r3d.gen.ts                                   that order (R3D_KEYS) for icons8/px.ts
  public/icons/colony/<k>.png, <k>_s.png                     the desk HUD's tool pictures (96 and 64 px)
  DIR/sheet_r3d.png                                          a review sheet (with --sheet)

The older 32 x 32 pixel sprites stay buildable with --px (their arguments as before):
PIXEL ICONS · build every 32 x 32 icon: tools/blender/.venv/bin/python tools/icons/make.py --px [--only prefix,..] [--sheet DIR]
                                         [--recapture machine:<kind>,..]

Sources, in priority: a hand map (hand/*.txt), a hand-drawn tool (tools.py), a family generator (gen.py), the underpaint capture (under/, made by
tools/icons/capture.sh; --recapture first reshoots the named machines from their .glb models with blcap.py, no browser,
and builds only those unless --only says otherwise). Each paint is finished by px.finish. Writes:
  public/icons/px/<key>.png         one sprite per key (':' -> '_')
  public/icons/px/atlas.png/.json   all sprites, 16 per row; json: key -> [x, y]
  src/ui/icons8/px.gen.ts           the sprites as palette + run-length base64 (decoded synchronously by icons8/px.ts)
  public/icons/colony/<k>.png, <k>_s.png   the desk HUD's tool pictures (3x and 2x: shown unscaled, objectFit none)
  DIR/sheet_<family>.png            contact sheets at 4x for review (with --sheet)
"""
import base64
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import px      # noqa: E402
import hand    # noqa: E402
import under   # noqa: E402
import gen     # noqa: E402
import tools as drawn  # noqa: E402
import hudpx  # noqa: E402

OUT = os.path.join(px.REPO, 'public', 'icons', 'px')
GEN_TS = os.path.join(px.REPO, 'src', 'ui', 'icons8', 'px.gen.ts')
COLONY = os.path.join(px.REPO, 'public', 'icons', 'colony')


def pack(img):
    """palette + run-length: [n, r g b * n, (count, index) ...], index 255 = clear"""
    pal, idx = [], np.full((px.N, px.N), 255, int)
    for y in range(px.N):
        for x in range(px.N):
            if img[y, x, 3]:
                c = tuple(int(v) for v in img[y, x, :3])
                if c not in pal:
                    pal.append(c)
                idx[y, x] = pal.index(c)
    out = [len(pal)] + [v for c in pal for v in c]
    flat = idx.ravel()
    i = 0
    while i < len(flat):
        j = i
        while j < len(flat) and flat[j] == flat[i] and j - i < 255:
            j += 1
        out += [j - i, int(flat[i])]
        i = j
    return base64.b64encode(bytes(out)).decode()


def sheet(items, path, scale=4, cols=12):
    cell = px.N * scale + 8
    rows = (len(items) + cols - 1) // cols
    im = Image.new('RGB', (cols * cell, rows * (cell + 10)), (46, 52, 48))
    d = ImageDraw.Draw(im)
    for i, (k, img) in enumerate(items):
        x, y = (i % cols) * cell + 4, (i // cols) * (cell + 10) + 4
        sp = Image.fromarray(img, 'RGBA').resize((px.N * scale, px.N * scale), Image.NEAREST)
        im.paste(sp, (x, y), sp)
        d.text((x, y + px.N * scale + 1), k.split(':', 1)[1][:21], fill=(200, 196, 170))
    im.save(path)


def px_main():
    args = sys.argv[1:]
    only = args[args.index('--only') + 1].split(',') if '--only' in args else None
    sheet_dir = args[args.index('--sheet') + 1] if '--sheet' in args else None
    if '--recapture' in args:
        import blcap
        got = blcap.recapture(args[args.index('--recapture') + 1].split(','))
        only = only or got
    os.makedirs(OUT, exist_ok=True)
    subs = under.load()
    maps = hand.all_maps()
    gens = {**gen.GEN, **drawn.TOOLS, **hudpx.HUD}
    keys = list(subs) + [k for k in list(maps) + list(gens) if k not in subs]
    if only:
        keys = [k for k in keys if any(k.startswith(o) for o in only)]
    done = {}
    for k in keys:
        if k in maps:
            p, src = hand.paint(*maps[k]), 'hand'
        elif k in gens:
            p, src = gens[k](), 'gen'
        else:
            A, B, kind = subs[k]
            p, src = under.paint(A, B, kind), 'under'
        img = px.finish(p)
        done[k] = img
        Image.fromarray(img, 'RGBA').save(os.path.join(OUT, k.replace(':', '_') + '.png'))
    # everything built so far (a partial run keeps the others)
    allk = sorted(f[:-4] for f in os.listdir(OUT) if f.endswith('.png') and f != 'atlas.png')
    imgs = {}
    for f in allk:
        key = f.replace('_', ':', 1)
        imgs[key] = np.asarray(Image.open(os.path.join(OUT, f + '.png')).convert('RGBA'))
    cols = 16
    rows = (len(imgs) + cols - 1) // cols
    atlas = Image.new('RGBA', (cols * px.N, rows * px.N), (0, 0, 0, 0))
    where = {}
    for i, (k, img) in enumerate(sorted(imgs.items())):
        x, y = (i % cols) * px.N, (i // cols) * px.N
        atlas.paste(Image.fromarray(img, 'RGBA'), (x, y))
        where[k] = [x, y]
    atlas.save(os.path.join(OUT, 'atlas.png'))
    json.dump(where, open(os.path.join(OUT, 'atlas.json'), 'w'), separators=(',', ':'), sort_keys=True)
    with open(GEN_TS, 'w') as f:
        f.write('// GENERATED by tools/icons/make.py: the 32 x 32 pixel-art icons (Minecraft item style; tools/icons/px.py\n')
        f.write('// rules). Do not edit by hand: change the hand maps, generators or underpaint and run the script.\n')
        f.write('// Each entry is base64 of [n, r g b * n (its palette), then run-length pairs [count, index]] (index 255 = clear).\n')
        f.write('export const PX_SIZE = 32;\nexport const PX: Record<string, string> = {\n')
        for k, img in sorted(imgs.items()):
            f.write("  '%s': '%s',\n" % (k, pack(img)))
        f.write('};\n')
    # the desk HUD's colony pictures (32 px and the ~56 px "_s": 2x)
    for k, img in imgs.items():
        fam, name = k.split(':', 1)
        if fam == 'tool' and (k in maps or k in drawn.TOOLS) and os.path.exists(os.path.join(COLONY, name + '.png')):
            im = Image.fromarray(img, 'RGBA')
            im.resize((96, 96), Image.NEAREST).save(os.path.join(COLONY, name + '.png'))       # the ~90 px box: 3x
            im.resize((64, 64), Image.NEAREST).save(os.path.join(COLONY, name + '_s.png'))     # the ~58 px box: 2x
    if sheet_dir:
        os.makedirs(sheet_dir, exist_ok=True)
        fams = {}
        for k, img in sorted(imgs.items()):
            fams.setdefault(k.split(':')[0], []).append((k, img))
        for fam, items in fams.items():
            sheet(items, os.path.join(sheet_dir, 'sheet_%s.png' % fam))
        sheet(sorted(imgs.items()), os.path.join(sheet_dir, 'sheet_all.png'), cols=16)
    print('icons: %d built (%d total)' % (len(done), len(imgs)))


R3D_OUT = os.path.join(px.REPO, 'public', 'icons', 'r3d')
R3D_TS = os.path.join(px.REPO, 'src', 'ui', 'icons8', 'r3d.gen.ts')
LEVELS = (128, 64, 32)


def r3d_main():
    import subprocess
    import blcap
    args = sys.argv[1:]
    only = args[args.index('--only') + 1].split(',') if '--only' in args else None
    sheet_dir = args[args.index('--sheet') + 1] if '--sheet' in args else None
    if '--export' in args:
        cmd = ['node', os.path.join(px.HERE, 'export.mjs'), args[args.index('--export') + 1]] + ([','.join(only)] if only else [])
        subprocess.run(cmd, check=True)
    blcap.render_all(only, force='--force' in args)
    raw = os.path.join(blcap.R3D, 'raw')
    keys = sorted(f[:-4].replace('_', ':', 1) for f in os.listdir(raw) if f.endswith('.png'))
    os.makedirs(R3D_OUT, exist_ok=True)
    cols = 16
    rows = (len(keys) + cols - 1) // cols
    for lv in LEVELS:
        atlas = Image.new('RGBA', (cols * lv, rows * lv), (0, 0, 0, 0))
        for i, k in enumerate(keys):
            img = blcap.finish(os.path.join(raw, k.replace(':', '_') + '.png'), lv)
            atlas.paste(Image.fromarray(img, 'RGBA'), ((i % cols) * lv, (i // cols) * lv))
        atlas.save(os.path.join(R3D_OUT, 'atlas%d.webp' % lv), 'WEBP', quality=90, method=6)
        if lv == 128 and sheet_dir:
            os.makedirs(sheet_dir, exist_ok=True)
            bg = Image.new('RGBA', atlas.size, (52, 56, 52, 255))
            bg.alpha_composite(atlas)
            bg.convert('RGB').save(os.path.join(sheet_dir, 'sheet_r3d.png'))
    with open(R3D_TS, 'w') as f:
        f.write('// GENERATED by tools/icons/make.py: the rendered icons\' cell order in public/icons/r3d/atlas<level>.webp\n')
        f.write('// (16 per row). Do not edit by hand: change the models (tools/icons/models.py, the game\'s own) and rerun.\n')
        f.write('export const R3D_COLS = 16;\nexport const R3D_LEVELS = [%s] as const;\n' % ', '.join(str(v) for v in sorted(LEVELS)))
        f.write('export const R3D_KEYS: readonly string[] = [\n')
        for i in range(0, len(keys), 6):
            f.write('  ' + ' '.join("'%s'," % k for k in keys[i:i + 6]) + '\n')
        f.write('];\n')
    # the desk HUD's colony tool pictures
    for k in keys:
        fam, name = k.split(':', 1)
        if fam == 'tool' and os.path.exists(os.path.join(COLONY, name + '.png')):
            src = os.path.join(raw, k.replace(':', '_') + '.png')
            Image.fromarray(blcap.finish(src, 96), 'RGBA').save(os.path.join(COLONY, name + '.png'))
            Image.fromarray(blcap.finish(src, 64), 'RGBA').save(os.path.join(COLONY, name + '_s.png'))
    print('icons: %d rendered icons in %d levels' % (len(keys), len(LEVELS)))


if __name__ == '__main__':
    if '--px' in sys.argv:
        sys.argv.remove('--px')
        px_main()
    else:
        r3d_main()
