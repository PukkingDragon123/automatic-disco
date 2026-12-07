"""The posters and the game's web fonts, from a clean checkout, with one command:

    python3 tools/posters/build.py            (npm run posters:build)
    python3 tools/posters/build.py compose    (only the named stages: sources fonts elements render compose)

Stages, in order:
  sources   fetch any missing outside source into tools/posters/src/ (they are committed, so normally nothing)
  fonts     public/fonts/<face>/ow-*.woff2 from the OFL originals beside them (src/art/fonts.css loads them)
  elements  cut the stars, stripes, eagle, slab and rule from the WPA scans -> tools/posters/out/elements/
  render    Blender (bpy): the subjects' toon data and Freestyle lines -> tools/posters/out/render/
  compose   the 8 posters in four inks -> public/posters/<id>.png (codex), public/posters/wall/<id>.png, posters.json,
            and the contact sheet tools/posters/out/contact.png
Two virtual environments, made on first use: tools/blender/.venv (bpy, tools/blender/requirements.txt, shared with
the model pipeline) for the render, tools/posters/.venv (requirements.txt here) for the rest.
"""
import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
STAGES = ['sources', 'fonts', 'elements', 'render', 'compose']


def venv(path, req):
    py = os.path.join(path, 'bin', 'python')
    stamp = os.path.join(path, '.req')
    want = open(req).read()
    if os.path.exists(py) and os.path.exists(stamp) and open(stamp).read() == want:
        return py
    if not os.path.exists(py):
        print('making', os.path.relpath(path, REPO), flush=True)
        subprocess.check_call([sys.executable, '-m', 'venv', path])
    subprocess.check_call([py, '-m', 'pip', 'install', '-q', '-r', req])
    open(stamp, 'w').write(want)
    return py


def main():
    want = [a for a in sys.argv[1:] if not a.startswith('-')] or STAGES
    bad = [w for w in want if w not in STAGES]
    if bad:
        sys.exit('unknown stage %s (stages: %s)' % (', '.join(bad), ' '.join(STAGES)))
    py = venv(os.path.join(HERE, '.venv'), os.path.join(HERE, 'requirements.txt'))
    bpy = venv(os.path.join(REPO, 'tools', 'blender', '.venv'), os.path.join(REPO, 'tools', 'blender', 'requirements.txt')) if 'render' in want else None
    for s in STAGES:
        if s not in want:
            continue
        t = time.time()
        exe = bpy if s == 'render' else py
        # -I: isolated, so nothing in the working directory shadows a module
        subprocess.check_call([exe, '-I', os.path.join(HERE, s + '.py')], cwd=REPO)
        print('%s: %.1fs' % (s, time.time() - t), flush=True)


if __name__ == '__main__':
    main()
