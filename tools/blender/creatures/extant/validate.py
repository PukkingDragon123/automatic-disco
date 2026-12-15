"""Anatomy validator for EXTANT's species (CREATURE-BIBLE.md §1.3, §1.4, §3.8, §4 R4/R9/R11/R12/R16/R17).
Runs before every build (build.py refuses a species that fails) and on its own:
    tools/blender/.venv/bin/python tools/blender/creatures/extant/validate.py [ids...]
Hard errors fail the build; proportion drift outside the bible's ranges is printed as a warning.
"""
import math
import os
import sys

if __package__ in (None, ''):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    from extant import species, anatomy
    from extant.cards import CARDS
else:
    from . import species, anatomy
    from .cards import CARDS

AO_DARKEN = 0.15          # R12: painted cavity/AO darkens the albedo at most this much (build.py save_textures)
PLAN_FAMILY = dict(theropod='theropod', ceratopsian='quadruped', sauropod='quadruped', mammal='quadruped', sprawler='quadruped')
# §3.8 digit counts per limb (min, max) by plan; the hallux / dewclaw is counted with the foot
DIGITS = dict(theropod=dict(toe=(3, 4), finger=(2, 3), hand=(3, 3)), ceratopsian=dict(toe=(3, 5), finger=(3, 5)),
              sauropod=dict(toe=(3, 5), finger=(1, 5)), mammal=dict(toe=(2, 5), finger=(2, 5)), sprawler=dict(toe=(4, 5), finger=(3, 5)))
# §1.3 proportions in head lengths (H); warnings only, the bible's adult ranges widened 25 %
PROP = dict(theropod=dict(neckL=(1.2, 1.6), TL=(4.0, 5.0), femur=(0.9, 1.4)))
BANNED = ('glowing eye', 'flame', 'smoke', 'tentacle')


def digit_counts(sp):
    """build the anatomy (no Blender) and count the digits each limb gets"""
    seen = {}
    orig = anatomy.Creature.digits

    def rec(self, base_bone, tip_pt, fwd, up, spec, part, bone, claw_mat='claw'):
        seen[bone.rsplit('_', 1)[0]] = len(spec)
        return orig(self, base_bone, tip_pt, fwd, up, spec, part, bone, claw_mat)
    anatomy.Creature.digits = rec
    try:
        anatomy.Creature(sp)
    finally:
        anatomy.Creature.digits = orig
    return seen


def check(sid, build_anatomy=True):
    sp, card = species.SPECIES[sid], CARDS.get(sid)
    err, warn = [], []
    if not card:
        return [f'{sid}: no design card'], warn
    for k in ('niche', 'blend', 'plan', 'weapon', 'silhouette', 'feats', 'breakables', 'history'):
        if not card.get(k):
            err.append(f'card field {k} is empty')
    plan = card['plan']
    if PLAN_FAMILY.get(plan) != sp['family']:
        err.append(f'plan {plan} does not fit family {sp["family"]}')
    names = [f.__name__ for f in sp['features']]
    for n in names:
        if n not in card['feats']:
            err.append(f'R2: feature {n} has no job on the card')
    for n in card['feats']:
        if n not in names:
            err.append(f'card names {n}, which the species does not build')
    kinds = [card['feats'][n][0] for n in names if n in card['feats']]
    if kinds.count('weapon') > 1:
        err.append(f'R17: {kinds.count("weapon")} weapon parts (exactly one)')
    if kinds.count('display') > 2:
        err.append(f'R17: {kinds.count("display")} display features (at most two)')
    if not 2 <= len(card['breakables']) <= 4:
        err.append(f'{len(card["breakables"])} breakables (2-4)')
    if len(card['history']) != 3 or any(not c for _, c in card['history']):
        err.append('R16: needs exactly three history marks, each with a cause')
    text = (sp['blurb'] + ' ' + ' '.join(j for _, j in card['feats'].values())).lower()
    for b in BANNED:
        if b in text:
            err.append(f'R11: "{b}" without an ecology reason')
    em = card.get('emissive')
    if em and not em[1]:
        err.append('R9: the emissive part has no job')
    pt = sp['paint']
    for k in ('back', 'belly', 'pattern'):
        c = pt[k]
        if max(c) < 0.04 or min(c) > 0.96:
            err.append(f'§1.7: {k} colour is pure black or white')
    if sum(pt['back']) > sum(pt['belly']):
        err.append('§1.7: no countershading (back lighter than belly)')
    P = sp['P']
    if sp['family'] == 'theropod':
        a1, a2, a3 = P['legA']
        if not 0.3 <= a1 <= 0.8:
            err.append(f'R4: femur slope {math.degrees(a1):.0f} deg (20-45 at rest, 17-46 allowed)')
        knee = 180 - math.degrees(a1 + a2)
        if not 30 <= 180 - knee <= 150:
            err.append(f'R4: knee flexion {180 - knee:.0f} deg outside 30-150')
        if min(a1, a2, a3) <= 0:
            err.append('R4: a leg joint bends the wrong way (knee forward, ankle back)')
        if P['TR0'] < 0.85 * P['thighR']:
            err.append(f'§1.2: tail base {P["TR0"]:.3f} thinner than the thigh {P["thighR"]:.3f} (caudofemoralis)')
        g = P['thighR'] / P['shinR']
        if not 1.6 <= g <= 3.2:
            err.append(f'§1.2: thigh/shank girth {g:.2f} (2-3x)')
        if P['tibia'] < P['femur'] and sp['mass'] < 500:
            warn.append('§1.3: a light runner with tibia shorter than femur')
        H = P['HL']
        for k, (lo, hi) in PROP['theropod'].items():
            r = P[k] / H
            if not lo / 1.25 <= r <= hi * 1.25:
                warn.append(f'§1.3: {k} {r:.2f} H (bible {lo}-{hi} H)')
    if build_anatomy:
        lim = DIGITS[plan]
        for limb, n in digit_counts(sp).items():
            lo, hi = lim.get(limb, (1, 5))
            if not lo <= n <= hi:
                err.append(f'R4/§3.8: {limb} has {n} digits ({lo}-{hi} for a {plan})')
    return err, warn


def main(ids=None, build_anatomy=True):
    ids = ids or [s for s in species.ORDER if s in species.SPECIES]
    bad = []
    for sid in ids:
        err, warn = check(sid, build_anatomy)
        for w in warn:
            print(f'  warn {sid}: {w}')
        for e in err:
            print(f'  FAIL {sid}: {e}')
        if err:
            bad.append(sid)
        else:
            print(f'  ok   {sid}')
    return bad


if __name__ == '__main__':
    sys.exit(1 if main([a for a in sys.argv[1:] if not a.startswith('--')]) else 0)
