# Creature Bible

Rules for every creature in ODDWORLD (`src/life`) and EXTANT (`tools/blender/creatures`, `src/extant/creatures`), under `src/game/V9.md` §4.1/§4.2: low-poly realistic forms, crisp hand-painted pixel textures (~32 px/m), black outlines, realistic light. All designs are original; franchise monsters teach method, never shape. Stat names are the `Stats` fields in `src/life/genes.ts`.

---

## 1. Real anatomy rules

### 1.1 Body plans

| Plan | Real basis | Spine | Mass centre | Load |
|---|---|---|---|---|
| **Theropod** | big ground birds, theropods | level; S-neck; tail counterweight | just ahead of hip | 2 pillars, hip is the fulcrum |
| **Ceratopsian / ankylosaur** | rhino, tortoise | hip above shoulder; low head | low, over belly | 4 pillars; forelimbs semi-erect, wider |
| **Sauropod-like** | elephant, giraffe | neck + tail cantilever over girdles | between girdles | 4 near-vertical columns |
| **Crocodilian sprawler** | crocodile, monitor | flat, flexes sideways | low | limbs out sideways; belly down at rest |
| **Large mammal** | bear, bison, cats | flexes up/down; withers hump on grazers | behind shoulder | forelimbs carry ~60% |

### 1.2 Landmarks and muscle

- **Skull:** model orbit, nasal openings, jugal (cheek) and jaw joint. On predators the jaw joint sits behind the eye, and the jaw muscles bulge behind the orbit.
- **Neck** meets the skull under and behind the braincase, never mid-skull.
- **Scapula:** a blade on the side of the ribcage. In mammals it slides on muscle; in reptiles the coracoid braces it.
- **Hip:** the ilium is the widest point of a biped's back. The pubis points forward on theropods and backward on ornithischian-like plans.
- **Theropod tail base:** the caudofemoralis runs from the tail vertebrae to the femur and is the main leg retractor. The tail base is thigh-thick and tapers only after its first third ([Hutchinson 2001](https://doc.rero.ch/record/13851/files/PAL_E776.pdf); [Cau & Serventi 2017](https://www.app.pan.pl/archive/published/app62/app003622017.pdf)). A thin tail base fails review.
- **Muscle masses:** jaw, epaxial neck, shoulder cuff, thigh (2–3× shank girth), caudofemoralis, abdominal wall. Shins, forearms and feet are thin tendon and skin.
- **Mass realism:** giants need huge thighs to run ([Hutchinson & Garcia 2002](https://www.nature.com/articles/415971a)). Cap `speed` by `legMuscleFrac / mass^0.33`.

### 1.3 Proportions (adult; H = head length)

- **Theropod:** neck 1.2–1.6H, torso 2.2H, tail 4–5H, femur 1.1H. Runners have tibia > femur and metatarsus 0.8H; arms are 0.4–1.2H.
- **Ceratopsian:** skull and frill 1.2–2H, torso 3H, tail 2.5H. A femur longer than the tibia means a slow animal.
- **Sauropod-like:** neck 4–6× torso width; forefoot a semi-tube, hind foot wide and fleshy.
- **Mammal:** grazer leg length ≈ body depth; predators ~0.8×.
- **Juvenile:** head +30%, eyes +40%, legs relatively longer, display parts −60%.

### 1.4 Joints (rig limits)

| Joint | Apex points | Range | Note |
|---|---|---|---|
| Biped hip | sagittal | ~90°, ±15° abduction | femur slopes forward 20–45° at rest |
| Knee | **forward** | 30–150° | always flexed in theropods |
| Ankle | **backward** | 40–160° | the bird "backward knee" is the ankle |
| Toes | curl down | 0–90° | digitigrade: heel never touches |
| Mammal elbow / wrist | back / forward | 40–170° / 0–120° | |
| Theropod hand | palms face **inward** | elbow 60–140° | no pronation |
| Sprawler humerus | horizontal arc | ~90° | |
| Tail | mostly lateral | | stiffened tails bend only at the base third |

Every joint has one hinge axis or a declared ball. A limb that bends both ways is rejected.

### 1.5 Gaits and weight

Duty factor (DF) is the share of a stride a foot is down. DF > 0.5 is a walk, DF < 0.5 a run ([gait overview](https://en.wikipedia.org/wiki/Gait); [Cartmill et al. 2002](https://www.originalwisdom.com/wp-content/uploads/bsk-pdf-manager/2019/10/Cartmill-et-al_2002_Support-polygons-and-symmetrical-gaits-in-mammals.pdf)).

- **Biped walk:** DF 0.6–0.7 with double support. The hip dips at mid-stance, the head stays stable, and the tail counter-swings.
- **Biped run:** an aerial phase for light species only. Animals over ~5 t do a grounded run (DF ≈ 0.5, compliant knee).
- **Quadruped walk:** footfalls LH, LF, RH, RF with three feet mostly down. The diagonal sequence is more stable.
- **Trot:** diagonal pairs together, DF 0.4–0.5, still back.
- **Gallop:** hind pair, fore pair, then suspension, with spine flex (mammals only). Giants over 4 t amble instead ([Muybridge elephant](https://wellcomecollection.org/works/draq3x3v)).
- **Sprawl:** a standing wave through the trunk with diagonal limbs together. The high walk is the travel gait and the belly walk a transition ([alligator study](https://doc.rero.ch/record/15557/files/PAL_E2971.pdf)). Small crocodilians can gallop ([survey](https://pmc.ncbi.nlm.nih.gov/articles/PMC6917812)).

**Required weight cues above 500 kg:**
1. The sole spreads 5–12% at mid-stance and the toes splay.
2. Belly and dewlap follow the pelvis on a spring, 1–2 frames behind.
3. Mammal skin slides 1–3 cm over the scapula; reptile skin folds bunch at joints instead.
4. The body settles 1–3% of hip height after each footfall.
5. Each heavy step makes dust and sound scaled by load.

### 1.6 Integument by region

Archosaur skin is small **basement scales** with larger **feature scales** set into it. *Carnotaurus* had 20–65 mm cones scattered among scales under 14 mm ([Hendrickx & Bell 2021](https://ri.conicet.gov.ar/handle/11336/148293)). *Borealopelta* had keratin-capped osteoderms with polygonal scales between them ([Brown et al. 2017](https://www.pubmed.gov/28781051/)).

- **Snout, brow, jaw rim:** tight plates or a keratin sheath that follow the bone.
- **Throat, armpit, groin, inner thigh:** the finest pebbles or bare skin, with folds.
- **Back midline:** the largest feature scales and osteoderms.
- **Flanks:** medium pebbles with sparse feature scales. This is the lowest-detail zone.
- **Belly:** transverse scutes or fine pebbles.
- **Shank front:** overlapping transverse scutes. **Soles:** tubercle pads.
- **Tail:** rectangular rings.

**Feathers** cover small and medium theropods, with bare snout and feet. **Fur** follows a flow map: out from the nose, down the back, swirling at the shoulder. **Folds** are mandatory at the neck base, armpit, elbow, knee back, groin and tail base, running perpendicular to the bend.

### 1.7 Coloration

1. Countershade by default: dark back, light belly. Forest dwellers get a softer, higher transition ([Vinther et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5049543)). Even big armoured animals were countershaded ([*Borealopelta*](https://www.nationalgeographic.com/science/article/nodosaur-dinosaur-fossil-study-borealopelta-coloration-science)).
2. Disruptive patterns cross the outline, run across the long axis, ring the tail, and are never mirrored.
3. Display colour appears only on display parts (crest, frill, dewlap, sac, fan) ([Hone & Naish 2013](https://eprints.soton.ac.uk/356548)).
4. Each species gets 1 base hue, 1 pattern hue and at most 1 display hue. Juveniles are more cryptic.
5. Skin is never pure white or pure black. Black belongs to the outlines.

---

## 2. Monster-Hunter-style principles (method only)

- **Ecology decides.** Capcom asks where a monster lives, what it eats and what hunts it. Paolumu started from the Coral Highlands updrafts and a hamster's puffing cheeks ([GameBanshee](http://www.gamebanshee.com/k4ak6)). Monsters are designed "with the world in mind and not in a vacuum" ([Vice](https://vice.com/en/article/the-developers-of-monster-hunter-explain-what-its-like-to-build-monsters)), and should belong to their biome rather than look alien ([Inverse, Tokuda](https://www.inverse.com/gaming/monster-hunter-wilds-interview-capcom-tokuda)).
- **Role before shape.** Capcom maps which monster each stage of the game needs first, and early monsters get simple, readable tells ([Vice](https://vice.com/en/article/the-developers-of-monster-hunter-explain-what-its-like-to-build-monsters)).
- **Real animal motion.** Capcom uses cats and dogs and motion capture as reference, not copy, and animates by hand ([Siliconera](https://www.siliconera.com/challenges-designing-animating-monsters-monster-hunter/)).
- **Shared base skeletons** let them make many monsters ([Vice](https://vice.com/en/article/the-developers-of-monster-hunter-explain-what-its-like-to-build-monsters)). Our five plans in §1.1 play the same role.
- **Wounds, part breaks and environmental scars** are part of the core loop ([Inverse](https://www.inverse.com/gaming/monster-hunter-wilds-interview-capcom-tokuda)).
- **About a year per monster.** Iterate rather than add volume ([GamesRadar](https://gamesradar.com/games/monster-hunter/as-monster-hunter-wilds-finally-approaches-veteran-dev-says-making-a-new-monster-takes-about-one-year-and-thats-not-counting-small-detailed-adjustments)).

**Design card.** Fill every field before modelling:

```
Niche:      biome, diet, predators, prey, daily rhythm
Blend:      2–3 real animals ("cassowary × snapping turtle × hyena")
Plan:       one of §1.1
Weapon:     exactly ONE signature part; it drives the main attack and its tell
Silhouette: reads in solid black at 64 px; weapon visible from side and front
Breakables: 2–4 parts, each with a damaged mesh and material swap
History:    3 wear marks with a cause (healed bite, chipped horn, worn belly scutes)
Parts:      every part names its job (§3); a part with no job is cut
```

---

## 3. Part taxonomy

Each part has a **socket bone**, a **job** and a **stat delta**. Inheritance codes:

- **D** (dominant/recessive): presence or discrete form.
- **B** (blended): size or shape averaged, ±10% noise.
- **M** (mosaic): regional patchwork, asymmetry.

**3.1 Skull and jaw** (socket: skull). Jaw size is B; tooth type is D (cone grips, blade slices, peg crops, battery grinds).
- Deep narrow, blade teeth (monitor, theropods): attack+, reach+.
- Broad crusher (hyena): attack++, upkeep+.
- Long thin snout (gharial): swim+.
- Shear beak and cheek teeth (turtle, ceratopsians): upkeep−.
- Wide grazer (hadrosaur, hippo): regen+.

**3.2 Horns** (socket: nasal, brow above the orbit, or jugal). A horn is a bone core in a keratin sheath, with growth rings and a chipped tip. Presence is D, length B, curl and asymmetry M.
- Nasal single (rhino): attack+.
- Brow pair (buffalo): locks in wrestling, head armor+.
- Jugal spikes: face armor+.
- Curled ram (bighorn): hp+.
- Deciduous antler (deer): seasonal display.

**3.3 Crests, frills and beaks.** Size is B; display colour is D.
- Fenestrated frill (ceratopsians): display, neck-muscle anchor, stealth−.
- Solid shield frill: armor++, mass+.
- Hollow tube crest (lambeosaurs): call range+.
- Keratin casque (cassowary): pushes through brush.
- Hooked beak (raptors, turtles): tearing, attack+.

**3.4 Eyes.**
- Placement: lateral for prey (sight+), forward for predators.
- Pupils: vertical slit for ambushers, horizontal bar for grazers, round for day hunters.
- Brow ridge for fighters; nictitating membrane for swimmers and diggers.
- Reptiles never show eye whites. Show the lid rim, a wet highlight and a socket shadow.

**3.5 Nostrils and throat.**
- Nostrils sit high for swimmers; valved slits give swim+.
- Throat sac: inflates for display and calls, lies flat at rest.
- Dewlap: a skin fold on the hyoid; dumps heat (heat+), sways with gait.
- Wattles: bare warty skin in the display hue.
- Size is B; display parts are D.

**3.6 Back.** Count is D, size B, per-plate variation M.
- Neural-spine sail (*Dimetrodon*): heat+, cold+, stealth−.
- Alternating plates sitting in skin, not fused to the spine (stegosaurs): back armor+, display.
- Keeled osteoderm rows (crocodile): armor++, speed−.
- Quills raised by skin muscle (porcupine): reflect+, climb−.
- Mane (lion, bison): neck armor+, heat−.
- Hump on withers spines or fat (bison, camel): stamina+.

**3.7 Tails.** Tip type is D; length is B. Clubs and spikes need a tendon-stiffened tail that bends only at the base third.
- Bony club of fused vertebrae and an osteoderm knob: rear attack+, speed−.
- Spike cluster (stegosaurs): attack+, reach+.
- Whip: reach++.
- Vertical paddle (crocodile): swim++.
- Feather or skin fan: jump+, display.
- Prehensile: climb++.

**3.8 Limbs.** Digit count is D; claw length and webbing are B.
- Hooves are keratin walls on the last phalanx: 1, 2 or 3–4 toes; speed+, climb−.
- Blunt digging claws; hooked climbing claws (climb+); retractile claws (stealth+).
- Sickle claw on toe II, held off the ground: attack+, jump+.
- Digit counts:
  - theropod hand 2–3; theropod foot 3 plus a dewclaw;
  - sauropod-like forefoot 0–1 claw;
  - mammals 5 or fewer, lost from the outside in.
- Gliding membranes anchor on bone (patagium). Toe webbing gives swim+ and speed− on land.

**3.9 Skin.** Coverage per region is M, so a hybrid can show both parents (feathered neck, scaled legs).
- Basement and feature scales: the default.
- Scutes: armor+.
- Feathers: cold+.
- Fur: cold++.
- Bare and wrinkled (elephant): heat+.
- Moist amphibian skin: swim+, heat−−, poison possible.

**3.10 Cross-breeds.**
1. A hybrid keeps one body plan, from the dominant parent. Proportions blend only within that plan.
2. A hybrid keeps at most 2 display features and 1 weapon. The extras drop by lowest dominance.
3. Parts re-root on the child's socket bones and scale to the child's H.
4. Colour: base hue is B, pattern type D, patch placement M. Countershading always survives.
5. Joint ranges come from the plan, never from a part.

---

## 4. Anti-AI-look checklist (whole game)

Generated-image tells fall into anatomical, stylistic, functional, physics and sociocultural groups ([Kamali et al. 2024](https://arxiv.org/abs/2406.08651v1); [2025 taxonomy](https://arxiv.org/pdf/2502.11989)). Common ones are waxy, poreless, too-perfect symmetric surfaces ([Digital Camera World](https://www.digitalcameraworld.com/uk/features/generative-or-genuine-my-5-surefire-ways-to-spot-an-ai-generated-image)). Generated 3D adds undesigned topology, self-intersections and smeared UVs ([3D Artist](https://3dartist.substack.com/p/wtf-is-retopology)). Cite rule numbers in reviews.

| # | Tell | Testable rule |
|---|---|---|
| R1 | Plastic, over-smooth | Every material has a painted micro-pattern at ≥ 32 px/m. Roughness varies ≥ 0.25 between worn and recessed areas. |
| R2 | Random spikes, busy detail | Every spike or plate lists its socket bone and job, follows the scale flow, and sits only in feature-scale zones (§1.6). |
| R3 | Melted, merged forms | Every part junction is visible (fold, scale-size step, sheath line, seam). Export runs non-manifold and self-intersection checks. |
| R4 | Wrong digits, impossible joints | A rig validator checks digit counts (§3.8) and joint axes and ranges (§1.4). IK may not exceed them. |
| R5 | Symmetric noise | Patterns, scars and wear are never mirrored: ≥ 15% of colour texels differ left vs right. The mesh may stay mirrored. |
| R6 | Flat detail density | Detail budget: head and weapon ~40%, limbs and back ~40%, flanks and belly ≤ 20%. Verify with an edge-density map. |
| R7 | Glossy, over-lit | Specular only on wet zones (eyes, mouth, nose, swimmer skin). Ambient ≤ 35% of key. No rim light on every edge. |
| R8 | Teal-orange, oversaturated | Grade saturation ≤ 1.1×, no complementary split-toning, mean frame saturation ≤ the reference photo set. |
| R9 | Everything glows | At most 1 emissive per species, and only with a job (lure, warning). Scene emissive ≤ 2% of pixels outside lamps and UI. |
| R10 | Floating parts | Each part is skinned to a bone, ≥ 70% embedded, with AO at the junction. Props show ground contact shadows. |
| R11 | Generic epic fantasy | Banned without an ecology reason: glowing eyes, flame breath, horns everywhere, wings plus 4 legs, tentacle beards, smoke auras. |
| R12 | Light direction mismatch | No baked directional light in albedo. Painted cavity/AO ≤ 15% darkening. Light comes from the engine only. |
| R13 | Texture ignores form | Scale rows wrap the limbs, shrink toward joints and tips, and follow the bone axis on a UV-flow overlay. |
| R14 | Garbled glyphs | All text is set in real fonts; no pseudo-letters in decals. |
| R15 | Spaghetti topology | Edge loops follow form lines (orbit, jaw, muscle borders). Loops at joints. No fans that ignore the silhouette. |
| R16 | Too clean | Every creature has 3 history marks. Props wear where hands, feet and weather touch them. |
| R17 | Overcrowded | ≤ 2 display features and exactly 1 weapon. A 64 px silhouette must identify the species. |

A model ships only when it passes R1–R17 and an artist has written a cause for each breakable and history mark.

---

## 5. Reference sources (study, never copy)

**Scans:**
- [openVertebrate / MorphoSource CT scans](https://www.floridamuseum.ufl.edu/overt)

**Locomotion:**
- [Muybridge elephant (public domain)](https://wellcomecollection.org/works/draq3x3v)
- [Cartmill et al. 2002](https://www.originalwisdom.com/wp-content/uploads/bsk-pdf-manager/2019/10/Cartmill-et-al_2002_Support-polygons-and-symmetrical-gaits-in-mammals.pdf)
- [Hutchinson & Garcia 2002](https://www.nature.com/articles/415971a)
- [Sellers et al. 2017](https://e-space.mmu.ac.uk/618843/1/peerj-3420.pdf)
- [Alligator high walk](https://doc.rero.ch/record/15557/files/PAL_E2971.pdf)
- [Iijima et al. 2021](https://cob.silverchair.com/jeb/article-pdf/224/23/jeb242990/2152192/jeb242990.pdf)
- [Crocodylian gaits](https://pmc.ncbi.nlm.nih.gov/articles/PMC6917812)

**Muscle:**
- [Hutchinson 2001](https://doc.rero.ch/record/13851/files/PAL_E776.pdf)
- [Rhodes et al. 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC7937347)
- [Lacerda et al. 2023 (CC-BY)](https://rvc-repository.worktribe.com/output/1680820/reconstruction-of-the-pelvic-girdle-and-hindlimb-musculature-of-the-early-tetanurans-piatnitzkysauridae-theropoda-megalosauroidea)

**Skin and colour:**
- [Carnotaurus skin](https://ri.conicet.gov.ar/handle/11336/148293)
- [Borealopelta](https://www.pubmed.gov/28781051/)
- [Psittacosaurus](https://pmc.ncbi.nlm.nih.gov/articles/PMC5049543)

**Display structures:**
- [Hone & Naish 2013](https://eprints.soton.ac.uk/356548)
- [2014 rebuttal](https://sciencepress.mnhn.fr/sites/default/files/articles/pdf/comptes-rendus-palevol2014v13f2a05.pdf)
