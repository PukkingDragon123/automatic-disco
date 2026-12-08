"""DECO · fetch Poly Haven (CC0) models for the deco library: python3 -I tools/deco/ph_fetch.py <outdir> id [id ...]
Downloads each model's 1k glTF (the .gltf, its .bin and only the diffuse texture: the pixel converter bakes colour
only) into <outdir>/<id>/ and its API record (name, authors, dimensions) into <outdir>/<id>/info.json."""
import json
import os
import sys
import urllib.request

API = 'https://api.polyhaven.com'


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'deco-fetch/1.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def fetch(out, aid):
    d = os.path.join(out, aid)
    if os.path.exists(os.path.join(d, 'info.json')):
        return 'cached'
    os.makedirs(os.path.join(d, 'textures'), exist_ok=True)
    files = json.loads(get('%s/files/%s' % (API, aid)))
    g = files['gltf']['1k']['gltf']
    open(os.path.join(d, os.path.basename(g['url'])), 'wb').write(get(g['url']))
    for rel, f in g['include'].items():
        low = rel.lower()
        if low.endswith('.bin') or '_diff_' in low or '_diffuse' in low or 'col' in os.path.basename(low).split('_')[-2:-1]:
            p = os.path.join(d, rel)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            open(p, 'wb').write(get(f['url']))
    info = json.loads(get('%s/info/%s' % (API, aid)))
    json.dump({'id': aid, 'name': info.get('name'), 'authors': list(info.get('authors', {}).keys()),
               'dimensions': info.get('dimensions'), 'categories': info.get('categories')}, open(os.path.join(d, 'info.json'), 'w'))
    return 'ok'


if __name__ == '__main__':
    out = sys.argv[1]
    for aid in sys.argv[2:]:
        try:
            print(aid, fetch(out, aid), flush=True)
        except Exception as e:  # noqa: BLE001
            print(aid, 'FAIL', e, flush=True)
