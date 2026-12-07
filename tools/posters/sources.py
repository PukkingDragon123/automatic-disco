"""Every outside source the posters use: where it came from, its licence, and a fetch for a missing file.

    python tools/posters/sources.py        (build.py runs it; downloads only what is missing from tools/posters/src/)

The files are kept in tools/posters/src/ so a clean checkout builds offline; this list is how they were got and is
the record CREDITS.md cites. The Library of Congress asks for slow clients: one request every few seconds.
"""
import io
import os
import time
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'src')
UA = {'User-Agent': 'oddworld-poster-tool/1.0'}
LOC = 'https://tile.loc.gov/storage-services/service/pnp/'

# Library of Congress, Prints & Photographs, Work Projects Administration Poster Collection: WPA posters, "no known
# restrictions on publication" (public domain works of the U.S. government's Federal Art Project).
WPA = {
    '3f05214v': ('Elmhurst flag day, June 18, 1939 (Federal Art Project, Chicago)', 'https://www.loc.gov/item/98509015/', 'cph/3f00000/3f05000/3f05200/3f05214v.jpg'),
    '3f05367v': ('Defense! Long Island women: Home defense day (N.Y. State WPA Art Project, 1941)', 'https://www.loc.gov/item/98516347/', 'cph/3f00000/3f05000/3f05300/3f05367v.jpg'),
    '3f05676v': ('Save scrap for victory! (Philadelphia Salvage Committee, WPA, 1941-43)', 'https://www.loc.gov/item/98518704/', 'cph/3f00000/3f05000/3f05600/3f05676v.jpg'),
    '3f05581v': ('I pledge allegiance and silence about the war (WPA War Services of LA, 1941-43)', 'https://www.loc.gov/item/98518287/', 'cph/3f00000/3f05000/3f05500/3f05581v.jpg'),
    '07248v': ('War industry needs water: Protect production, use it wisely (Philadelphia Council of Defense, WPA)', 'https://www.loc.gov/item/98518430/', 'ds/07200/07248v.jpg'),
    '17836v': ('Forging ahead (Works Progress Administration, 1936)', 'https://www.loc.gov/item/98518700/', 'ds/17800/17836v.jpg'),
    '3f03733v': ('American guide week, Nov. 10-16: Take pride in your country (WPA Writers Projects, 1941)', 'https://www.loc.gov/item/92500637/', 'cph/3f00000/3f03000/3f03700/3f03733v.jpg'),
}
# ambientCG, CC0 1.0
PAPER = {
    'Paper006': 'https://ambientcg.com/get?file=Paper006_1K-JPG.zip',
}
# Quaternius, Animal Pack Vol.2 (OpenGameArt), CC0 1.0
EAGLE = 'https://opengameart.org/sites/default/files/Animal%20Pack%20Vol.2%20by%20%40Quaternius.zip'


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def fetch():
    os.makedirs(os.path.join(SRC, 'loc'), exist_ok=True)
    os.makedirs(os.path.join(SRC, 'ambientcg'), exist_ok=True)
    os.makedirs(os.path.join(SRC, 'quaternius'), exist_ok=True)
    for k, (_, _, path) in WPA.items():
        dst = os.path.join(SRC, 'loc', k + '.jpg')
        if not os.path.exists(dst):
            print('fetch', LOC + path)
            open(dst, 'wb').write(get(LOC + path))
            time.sleep(4)
    for k, url in PAPER.items():
        dst = os.path.join(SRC, 'ambientcg', k + '_Color.jpg')
        if not os.path.exists(dst):
            print('fetch', url)
            z = zipfile.ZipFile(io.BytesIO(get(url)))
            open(dst, 'wb').write(z.read(next(n for n in z.namelist() if n.endswith('_Color.jpg'))))
    dst = os.path.join(SRC, 'quaternius', 'Eagle.blend')
    if not os.path.exists(dst):
        print('fetch', EAGLE)
        z = zipfile.ZipFile(io.BytesIO(get(EAGLE)))
        open(dst, 'wb').write(z.read(next(n for n in z.namelist() if n.endswith('Blends/Eagle.blend'))))


if __name__ == '__main__':
    fetch()
