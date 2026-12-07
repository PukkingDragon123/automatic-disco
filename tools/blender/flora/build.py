"""Build the planet's plant families: tools/blender/.venv/bin/python tools/blender/flora/build.py [families...]
[--sheet out.png] [--night] [--lod N] [--view play|side]

Writes public/models/v9/flora/<family>.glb for each family (species.BUILDERS; all when none are named), the family
list public/models/v9/flora/manifest.json, the atlases (preview palette) in tools/blender/out/flora/, and with --sheet
a Cycles contact sheet of every variant of the built families (judge silhouettes and values there, then in game).
"""
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import flib  # noqa: E402
import species  # noqa: E402


def main(argv):
    sheet = None
    night = '--night' in argv
    lod = 0
    view = 'play'
    args = [a for a in argv if a != '--night']
    if '--sheet' in args:
        i = args.index('--sheet'); sheet = args[i + 1]; del args[i:i + 2]
    if '--lod' in args:
        i = args.index('--lod'); lod = int(args[i + 1]); del args[i:i + 2]
    if '--view' in args:
        i = args.index('--view'); view = args[i + 1]; del args[i:i + 2]
    names = args or list(species.BUILDERS)
    fams = []
    for n in names:
        t = time.time()
        f = species.BUILDERS[n]()
        f.write()
        fams.append(f)
        print('  %s built in %.1fs' % (n, time.time() - t), flush=True)
    man_path = os.path.join(flib.OUT, 'manifest.json')
    man = json.load(open(man_path)) if os.path.exists(man_path) else {}
    for f in fams:
        man[f.name] = {'file': 'models/v9/flora/%s.glb' % f.name, 'variants': len(f.variants()), 'notes': f.notes,
                       'tris': {'%d/%d' % k: g.tris for k, g in sorted(f.meshes.items())}}
    man = {k: v for k, v in sorted(man.items()) if os.path.exists(os.path.join(flib.REPO, 'public', v['file']))}
    json.dump(man, open(man_path, 'w'), indent=1)
    if sheet:
        flib.contact_sheet(fams, os.path.abspath(sheet), night=night, lod=lod, view=view)


if __name__ == '__main__':
    main(sys.argv[1:])
