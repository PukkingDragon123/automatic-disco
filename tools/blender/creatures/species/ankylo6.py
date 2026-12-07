"""ANKYLO6 (wild base): the armoured grazer's frame on six pillar legs, for the six-limbed tanks (hexapodV): a longer
barrel carried on a third pair of legs under the belly; the same armour, options and hide as species/ankylo.py."""
from species.ankylo import *  # noqa: F401,F403
from species import ankylo as _a


def build():
    return _a.build(six=True, name='ankylo6')
