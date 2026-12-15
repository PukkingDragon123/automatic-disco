"""Poly Haven sources for Hollow River (all CC0, credited in CREDITS.md). Downloaded once into the build cache
(tools/blender/out/extant_env/src, not committed); the packed results go to public/extant/env."""
import json
import os
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
CACHE = os.path.join(REPO, 'tools', 'blender', 'out', 'extant_env', 'src')

# ground layers (terrain texture array, in this order): slug, what it stands for
GROUND = [
    ('sparse_grass', 'floodplain grass'),
    ('forrest_ground_01', 'moss and short turf'),
    ('mud_forest', 'damp dark soil'),
    ('brown_mud_02', 'wallow mud'),
    ('forrest_sand_01', 'sand bars'),
    ('ganges_river_pebbles', 'gravel bars and river stones'),
    ('forest_leaves_04', 'leaf litter under the conifers'),
    ('aerial_rocks_02', 'outcrop rock seen from above'),
    ('rock_face_03', 'boulder rock'),
]
GROUND_MAPS = ['Diffuse', 'nor_gl', 'arm', 'Displacement']
# plant and wood sources (model texture sets): slug, maps
PLANTS = [
    ('fern_02', ['Diffuse', 'Alpha']),
    ('fir_tree_01', ['twig_diff', 'twig_alpha']),
    ('pine_tree_01', ['twig_diff', 'twig_alpha']),
    ('grass_medium_01', ['Diffuse', 'Alpha', 'dry_diff']),
    ('grass_medium_02', ['Diffuse', 'Alpha']),
    ('moss_01', ['Diffuse', 'Alpha']),
    ('shrub_02', ['Diffuse', 'Alpha']),
]
BARK = [
    ('palm_bark', ['Diffuse', 'nor_gl']),
    ('pine_bark', ['Diffuse', 'nor_gl']),
    ('bark_brown_02', ['Diffuse', 'nor_gl']),
]


def _get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'asset-build/1.0'})
    with urllib.request.urlopen(req, timeout=90) as r:
        return r.read()


def fetch(slug, maps, res='1k'):
    """{map: local path} for one asset (jpg preferred), downloaded on first use"""
    d = os.path.join(CACHE, slug)
    os.makedirs(d, exist_ok=True)
    meta = os.path.join(d, 'files.json')
    if not os.path.exists(meta):
        open(meta, 'wb').write(_get(f'https://api.polyhaven.com/files/{slug}'))
    files = json.load(open(meta))
    out = {}
    for m in maps:
        e = files[m].get(res) or files[m]['1k']
        fmt = 'jpg' if 'jpg' in e else 'png'
        url = e[fmt]['url']
        dst = os.path.join(d, os.path.basename(url))
        if not os.path.exists(dst):
            open(dst, 'wb').write(_get(url))
        out[m] = dst
    return out


def info(slug):
    """the asset's name and authors (Poly Haven's info record, cached beside its files)"""
    d = os.path.join(CACHE, slug)
    os.makedirs(d, exist_ok=True)
    f = os.path.join(d, 'info.json')
    if not os.path.exists(f):
        open(f, 'wb').write(_get(f'https://api.polyhaven.com/info/{slug}'))
    j = json.load(open(f))
    return j.get('name', slug), ', '.join(j.get('authors', {}).keys())


def credits():
    """CREDITS.md rows: | slug | name | url | authors | CC0 1.0 |"""
    rows = []
    for slug, what in GROUND:
        n, a = info(slug)
        rows.append(f'| ground: {what} | {n} | https://polyhaven.com/a/{slug} | {a} | CC0 1.0 |')
    for slug, _ in PLANTS + BARK:
        n, a = info(slug)
        rows.append(f'| plant atlas | {n} | https://polyhaven.com/a/{slug} | {a} | CC0 1.0 |')
    return rows


def all_sources():
    g = {s: fetch(s, GROUND_MAPS) for s, _ in GROUND}
    p = {s: fetch(s, m) for s, m in PLANTS}
    b = {s: fetch(s, m) for s, m in BARK}
    return g, p, b


if __name__ == '__main__':
    import sys
    if '--credits' in sys.argv:
        print('\n'.join(credits()))
        sys.exit(0)
    g, p, b = all_sources()
    for k, v in {**g, **p, **b}.items():
        print(k, {m: os.path.getsize(f) for m, f in v.items()})
