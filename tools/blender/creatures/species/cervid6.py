"""CERVID6 (wild base): the cervid's frame on six legs, for the six-limbed grazers (hexapodV): a longer barrel carried
on a third pair of cloven-hoofed legs under the belly; the same head, crowns and coat as species/cervid.py."""
from species.cervid import *  # noqa: F401,F403
from species import cervid as _c


def build():
    return _c.build(six=True, name='cervid6')
