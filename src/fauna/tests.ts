// The fauna's pure checks (no scene): the ability genes, their carriers, inheritance and splicing through the beast
// genome, the courtship displays and the Breeding Pen odds. ?test=fauna logs "FAUNA PASS n/n".
import { ABILITY_LIST, ABILITIES, CARRIERS, abilityOfTag, abilitiesOfDesign } from '../life/abilities/defs';
import { ABILITY_GENES } from '../life/genesBio';
import { FAUNA_SOUND_IDS } from '../life/abilities/sounds';
import { DISPLAYS, displayFor, displayTime } from '../life/courtship/defs';
import { PEN_ODDS } from '../life/courtship/runtime';
import { wildGenome, breed, makeVial, vialAllele, abilityTag, SLOTS, type Slot } from '../beasts/genome';
import { bodyOf } from '../beasts/pheno';
import { SPECIES_IDS } from '../beasts/species';
import { BEASTS } from '../life/bestiary';
import { wildDesign } from '../life/design';
import { PALETTES } from '../world/palette';
import { Rand } from '../core/rand';
import { BIRDS, BIOME_BIRDS } from '../life/avian/species';
import { BIRD_MODELS } from '../life/avian/birds.gen';
import { BUGS, BIOME_BUGS } from '../life/invert/species';
import { BUG_MODELS } from '../life/invert/bugs.gen';
import { FAUNA_GENES, vialsOf } from '../life/invert/splice';
import { isAbilityTag } from '../life/abilities/defs';

export interface Check { name: string; ok: boolean; info: string }

export function runFaunaTests(): Check[] {
  const out: Check[] = [];
  const t = (name: string, ok: boolean, info = '') => out.push({ name, ok, info });
  const pal = Object.values(PALETTES)[0];

  // the core game's own recorded samples an ability may reuse (audio.ts table: public/sfx/game/zap_1..3.mp3)
  const CORE_SAMPLES = ['zap'];
  t('ten or more abilities', ABILITY_LIST.length >= 10, `${ABILITY_LIST.length}`);
  const bad = ABILITY_LIST.filter((a) => !a.tag.startsWith('ab_') || (a.cooldown <= 0 && !a.cost.life) || !a.triggers.length || !(a.cost.hunger || a.cost.blood || a.cost.life) || a.reach <= 0);
  t('each has a tag, trigger, cooldown, cost and reach', !bad.length, bad.map((a) => a.id).join(' '));
  const noGene = ABILITY_LIST.filter((a) => !ABILITY_GENES.some((g) => g.id === a.tag));
  t('each is a gene (genesBio ABILITY_GENES)', !noGene.length, noGene.map((a) => a.id).join(' '));
  const snd = ABILITY_LIST.flatMap((a) => (a.look.snd ?? []).filter((s) => !FAUNA_SOUND_IDS.includes(s) && !CORE_SAMPLES.includes(s)).map((s) => `${a.id}:${s}`));
  t('each sound is a recorded sample', !snd.length, snd.join(' '));
  const named = ['blood_squirt', 'autothysis', 'bombardier', 'electric', 'ink_cloud', 'quill_volley', 'glow_lure', 'chroma_camo', 'sonic_snap', 'venom_spit'];
  t('the asked-for ten are there', named.every((n) => ABILITIES[n]), named.filter((n) => !ABILITIES[n]).join(' '));

  // every ability has a carrier species, its wild allele bears the tag, the body expresses it
  const carried = new Set(Object.values(CARRIERS).flatMap((l) => l.map((c) => c.ab)));
  const orphan = ABILITY_LIST.filter((a) => !carried.has(a.id));
  t('each ability has a carrier species', !orphan.length, orphan.map((a) => a.id).join(' '));
  const expr: string[] = [];
  for (const [sp, list] of Object.entries(CARRIERS)) {
    if (!BEASTS[sp]) { expr.push(`${sp}: not in the bestiary`); continue; }
    const body = bodyOf(wildGenome(sp, 7));
    for (const c of list) if (!body.abilities.includes(c.ab)) expr.push(`${sp}/${c.slot}:${c.ab}`);
  }
  t('a carrier\'s body expresses its ability', !expr.length, expr.join(' '));
  const wd = abilitiesOfDesign(wildDesign('scaleback', pal, 3));
  t('wild designs carry their abilities', wd.includes('blood_squirt'), wd.join(' '));

  // inheritance: a carrier x non-carrier cross, the slot's allele passes the gene on in about half the young
  {
    const [sp, list] = Object.entries(CARRIERS).find(([, l]) => l.length)!, slot = list[0].slot as Slot;
    const plain = SPECIES_IDS.find((b) => !CARRIERS[b]?.length && b !== sp) ?? 'woolpuff';
    const A = wildGenome(sp, 1), B = wildGenome(plain, 2), r = new Rand(5);
    let got = 0; const N = 60;
    for (let i = 0; i < N; i++) {
      const kid = breed(A, B, r);
      if (kid.slots[slot].some((a) => abilityOfTag(abilityTag(slot, a))?.id === list[0].ab)) got++;
    }
    t('the gene is inherited with its body region', got > N * 0.3 && got <= N, `${sp} ${slot}: ${got}/${N} young carry ${list[0].ab}`);
  }
  // splicing: a vial from a carrier's slot puts the gene into another beast
  {
    const v = makeVial('lancehorn', 'back');
    const host = wildGenome('woolpuff', 9);
    const a = v ? vialAllele(v, host) : null;
    t('a splice vial carries the gene', !!v?.ab && !!a && abilityTag('back', a) === 'ab_quill_volley', `${v?.ab ?? 'no vial'}`);
    if (a) { host.slots.back = [a, a]; }
    t('a spliced beast expresses it', bodyOf(host).abilities.includes('quill_volley'), bodyOf(host).abilities.join(' '));
  }
  void SLOTS;

  // courtship: every bestiary species has its own display; lengths sane; the pen odds a probability
  const missing = Object.keys(BEASTS).filter((b) => !DISPLAYS[b]);
  t('every bestiary species courts its own way', !missing.length, missing.join(' '));
  const long = Object.entries(DISPLAYS).filter(([, d]) => { const s = displayTime(d); return s < 3 || s > 22; });
  t('displays last 3 to 22 seconds', !long.length, long.map(([k, d]) => `${k} ${displayTime(d).toFixed(1)}s`).join(' '));
  const fallbacks = ['hexapod', 'octopod', 'serpent', 'gastropod', 'quadruped'].map((plan) => displayFor({ plan, genes: [] }).name);
  t('other body plans get a display', new Set(fallbacks).size >= 4, fallbacks.join(', '));
  t('pen odds stay a probability', PEN_ODDS.base > 0 && PEN_ODDS.base + PEN_ODDS.display <= 1, `${PEN_ODDS.base}+${PEN_ODDS.display}`);

  // birds and invertebrates: built models, three or more bird species a biome, displays, splice genes the lab knows
  const noBird = Object.keys(BIRDS).filter((id) => !BIRD_MODELS[id]);
  t('every bird species has its model', !noBird.length, noBird.join(' '));
  const thin = (['meadow', 'jungle', 'savanna', 'marsh', 'highland', 'tundra', 'desert', 'crystal', 'ashland', 'coast', 'archipelago', 'reef', 'ocean'] as const).filter((b) => (BIOME_BIRDS[b]?.length ?? 0) < 3);
  t('three or more bird species in every biome', !thin.length, thin.join(' '));
  const noBug = Object.keys(BUGS).filter((id) => !BUG_MODELS[id] || BUG_MODELS[id].kind !== BUGS[id].kind);
  t('every invertebrate has its model (swarm or giant)', !noBug.length, noBug.join(' '));
  const kinds = Object.values(BUGS);
  t('swarms and solitary giants', kinds.filter((b) => b.kind === 'swarm').length >= 4 && kinds.filter((b) => b.kind === 'giant').length >= 4);
  const winged = kinds.filter((b) => b.kind === 'swarm' && b.habit !== 'trail' && !(BUG_MODELS[b.id]?.hinge && BUG_MODELS[b.id].attrs.includes('wing')));
  const walkers = kinds.filter((b) => b.habit === 'trail' && !BUG_MODELS[b.id]?.attrs.includes('leg'));
  t('swarm wings beat and ants walk (vertex attributes)', !winged.length && !walkers.length, [...winged, ...walkers].map((b) => b.id).join(' '));
  const gen = [...Object.values(BIRDS).flatMap((b) => b.genes), ...kinds.flatMap((b) => b.genes)].filter((g2) => !FAUNA_GENES[g2]);
  t('every bird and bug gene splices', !gen.length, gen.join(' '));
  const badVial = Object.entries(FAUNA_GENES).filter(([, f]) => !BEASTS[f.vial.sp] || (f.vial.ab && !isAbilityTag(f.vial.ab)));
  t('fauna vials name real donors and ability genes', !badVial.length, badVial.map(([k]) => k).join(' '));
  const need = ['carapace', 'mandibles', 'silk', 'venom'].filter((k) => !kinds.some((b) => b.genes.includes(k)));
  t('bugs give carapace, mandibles, silk and venom', !need.length, need.join(' '));
  const sv = vialsOf(BUGS.siegetail);
  t('a scorpion splices venom (ab_venom_spit)', sv.some((v) => v.ab === 'ab_venom_spit'), JSON.stringify(sv));
  const dull = kinds.filter((b) => !b.display || !b.display.moves.length);
  t('every invertebrate has a display', !dull.length, dull.map((b) => b.id).join(' '));
  t('the first region (meadow) only holds gentle giants', (BIOME_BUGS.meadow ?? []).every((id) => BUGS[id].kind !== 'giant' || BUGS[id].gentle));
  return out;
}
