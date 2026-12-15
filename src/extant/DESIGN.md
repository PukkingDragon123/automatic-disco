# EXTANT — design (binding for every EXTANT team)

A top-down creature-survival roguelike. One run is one creature's life; the goal is to leave an ESTABLISHED species
behind before you die. On death the CENTURY screen simulates the next 100 years and stamps a verdict.
Separate game in the ODDWORLD repo: `extant.html` → `src/extant/main.ts`; `npm run extant:dev | extant:build | extant:win`.

## 1. Look and feel
- **ODDWORLD's engine and look** (the separate photoreal pipeline was rejected): the same renderer (src/gfx Post +
  Sun, soft shadows, natural light), black ink outlines on every opaque material (`game/look.ts`, ODD_LOOK: G-buffer
  flag 1; see-through effects flag 0, water 16), texel-crisp hand-painted pixel textures (no screen pixelate filter, no
  dither), ODDWORLD's gore (src/gore decals, spray, wounds) and physics ragdolls. Creatures follow
  src/life/CREATURE-BIBLE.md: design cards, anatomy validator, pixel skins (tools/blender/creatures/extant).
- UI: detailed pixel art with claw, bone and genetics motifs (`ui/pixel.css`, art from tools/extant_ui/px.py: bone
  frames with knuckle ends, DNA-helix rules, claw gouges), set in the repo's OFL pixel faces (Pixeloid Sans, Departure
  Mono, Jersey 15).
- Camera: Project-Zomboid-like 3/4 view on the player; wheel zooms from close (6 m) to tactical (140 m). In tactical
  zoom the view detaches for RTS orders.
- Monsters are original dinosaur-like animals with Monster-Hunter-readable parts: horns, crests, frills, plates,
  sails, tail clubs, sickle claws. Parts are genes, visible on the body, and change stats.
- Sound: recorded samples only (CC0, CREDITS.md, src/audio), pitched by body size. Nothing synthesised.

## 2. The run
- Pick a species (title → SPECIES). Mode: **PACK** (3–5 founders, RTS commands) or **SOLO** (1 founder + mate later).
- Life length by species in real minutes (`sim/species.ts lifeMin`). Age stages by life fraction: hatchling < 0.08,
  juvenile < 0.25, subadult < 0.4, adult < 0.85, elder after. The founder you play starts as a young adult (0.3).
- **ESTABLISHED** = all of: ≥ 12 of your species alive, ≥ 2 generations alive (founders and young), a nest/den site claimed,
  food secure (the group's mean energy ≥ 45 % over the last 120 s). Reaching it banks a bonus EP and the CENTURY sim
  starts from a strong position; dying earlier still runs CENTURY on what is left.
- **Death of the player creature ends the run** (pack members do not continue it). Causes: starvation, thirst,
  predation, bleeding out, drowning, disease, old age.

## 3. CENTURY (sim/century.ts, pure data; ui/century.ts draws it)
Input: survivors (count, age mix, genetic diversity), traits (mean genome), territory (cells claimed), diet breadth,
den, relations. Yearly step for 100 years, per run:
- births = N·fem·fertility·broodSize·juvSurvival·(1 − N/K); K = territory × food × dietBreadth × season mean.
- deaths: background (1/lifespanYears), predation = pressure × (1 − defence), climate events (drought, flood, cold
  snap, plague, apex migration; yearly odds) × (1 − matching adaptation), inbreeding = f(1 − diversity) when N < 30.
- diversity drifts down with small N (drift), up with hybrids/migrants; disease odds scale with (1 − diversity).
- traits drift by selection: each event nudges the matching adaptation trait up in survivors (± noise).
- range: territory grows when N > 0.8 K, shrinks when N < 0.3 K (drawn as a 24×24 range map).
**200 Monte-Carlo runs**; the median run is the one animated. Verdict by survival odds p (N ≥ 2 at year 100):
EXTANT p ≥ 0.6, ENDANGERED 0.2 ≤ p < 0.6, EXTINCT p < 0.2 (or median N < 2 at year 100).
- EXTANT/ENDANGERED: **PLAY 100 YEARS LATER** → next run as a descendant: drifted traits, generation +1, world
  shifted (river course and vegetation reseeded, apex pressure from the sim). EXTINCT: pick a new species; meta
  unlocks (EP, skill nodes per lineage, completed quests) are kept (`sim/progress.ts`, localStorage `extant.meta1`).

## 4. Body sim (sim/stomach.ts, sim/vitals.ts; all rates per real second at 1× speed)
- **Stomach** capacity = mass × 0.07 (carnivore) … 0.12 (herbivore) kg. Contents: pieces {kind, mass, digested 0..1}.
  kinds: meat, fat, organ, bone, leaf, grass, fruit, carrion, water. Digest rate = base[kind] × diet adaptation
  (fibre slow, protein fast, fat medium). Digested mass → energy (kcal), fat store, protein (healing, growth),
  hydration (fruit, water). Indigestible residue → **bowel**. Over 105 % fill, or toxin ≥ 1 (rotten/carrion without
  scavenger gut) → **vomit** (the stomach empties onto the ground as a decal + pieces).
- **Bowel** 0..1 fills from residue; P poops (≥ 0.25), forced at 1. Scat = physics object; colour and size by diet
  (meat dark brown-black, plants olive-green, fruit with seeds); it leaves a scent marker (owner, species, age) others
  smell and track (senses view).
- Needs: energy (starve at 0 → health loss), hydration (F at water; thirst faster in heat and dry season), stamina
  (sprint/fight; regen at rest), temperature (shade, water, night cold vs body size), fatigue (sleep at a den: L).
- Health: wounds per region {bleed, infection}, blood volume (bleed out < 40 %), fractures per leg (limp, speed ×0.55),
  infection from rot and untreated wounds → disease. Old age: health decays in the elder stage.

## 5. Eating piece by piece
- A dead animal becomes a **carcass**: physics body with meat regions (body.regions). Hold E / LMB on it: bite, then
  **tug** (pull the mouse back / hold S) until the chunk tears (light QTE: a tension meter, too slow loses the grip).
  `body.tear(region)` returns the chunk (gore piece), which is gulped and joins the stomach. Bones stay.
- Meat rots: fresh → ripe (≈ 3 min) → rotten (≈ 6 min). Smell radius grows; flies gather; scavengers come; rotten
  meat adds toxin (Skirl's scavenger gut ignores it).
- Plants: shrubs lose foliage per bite (visibly thinner), grass patches shrink and regrow (season-dependent), fruit
  hangs on cycads/trees: bite to pick, a charge/headbutt drops it.

## 6. Calls (hold C: radial; ui/hud.ts draws it, game/calls.ts)
Contact, Alarm, Threat, Mating, Distress, Roar. Hearing radius by call and body size. Reactions: pack regroups
(Contact), flees (Alarm); prey of other species alert and flee; rivals posture or answer (Threat/Roar); predators
investigate prey Distress; Mating starts courtship with a bonded, adult partner.

## 7. Senses view (hold V)
Scent trails (recent paths, scat markers, carcass plumes, coloured by species), sound ripples (calls, fights), vision
cone (species see-range and FOV). Smell/hearing/vision ranges are traits.

## 8. Pack (RTS)
1 Follow, 2 Hold, 3 Hunt my target, 4 Scatter. In tactical zoom: drag-select, right-click ground (move) or creature
(hunt). Members have their own needs and act on them when not ordered. Bond 0..100 per member: grooming (G near a
member), sharing food (dropping a chunk near them), fighting together raise it; hunger and being ignored lower it.
Bond < 20 → leaves the pack; dominance challenge when bond < 35 and its strength > yours.

## 9. Breeding
Courtship: bond ≥ 60 + Mating call + display (hold the call while close) → mating (tasteful: fade). Egg layers lay a
clutch in a nest (guard it; eggs hatch after `incubate`); live-bearers give birth. Offspring inherit the parents'
genome with mutation (sim/genome.ts), follow the parent and grow during the run. **Cross-breed** with another species
when: same body-plan family, genetic distance < 0.35, relationship trust ≥ 70 → hybrid with mixed parts per slot.

## 10. Ecology AI (game/ai.ts)
Herds graze, flock and flee; predators stalk and ambush; scavengers follow smell and flies; the apex patrols a
territory. Day/night (6 real minutes a day). Seasons WET and DRY alternate (10 real minutes each): in DRY water
shrinks, grass browns and herds MIGRATE along the river to the lake. Relationships: per individual (trust, fear,
rivalry with memory of events) and per species (tolerance, fear, alliance, symbiosis) in sim/world.ts (Relations, beside the Clock).

## 11. Combat
Attacks by parts: lunge bite (jaws), claw (sickle/arms), charge/headbutt (horns, plates), tail strike (club, spikes).
Hit locations: head, neck, body, legs, tail. Damage = mass^⅓ × speed × sharpness − armour (by location); costs
stamina. Grapple when a bite connects on a smaller animal: QTE (mash A/D to struggle, hold to pin, flick to throw).
Gore through src/gore (blood spray and decals); deaths leave carcasses.

## 12. Skill tree and quests (sim/progress.ts; ui/skills.ts)
6 branches — Body, Weapons, Senses, Metabolism, Social, Brood — 5 nodes each, per lineage. Nodes cost EP from
**quests** (16, e.g. bring down prey heavier than you, raise a clutch to juvenile, lead the herd across the river,
cross-breed, survive a dry season, win a dominance fight). Some nodes require a named quest. Nodes change genome
traits and visible parts; the tree shows a 3D turntable of the result.

## 13. World M1: Hollow River (game/world.ts)
600 × 600 m valley: the river from north to south with shallows and pools, floodplain grass, fern and cycad forest
edges, mud wallows, rock outcrops, a lake in the south-east. Heightfield 1 m physics, 2 m mesh. The environment team
later remakes assets in Blender (keep world data in world.ts tables; meshes are replaceable).

## 14. Roster (sim/species.ts)
| id | role | mass | life | notes |
|---|---|---|---|---|
| rhakka | playable pack omnivore theropod | 60 kg | 30 min | crest, sickle claws, pack |
| ommuk | playable horned armoured herbivore | 3 t | 60 min | brow horns, osteoderm plates, tail club |
| skirl | playable frilled gliding scavenger | 8 kg | 10 min | neck frill, gliding membranes, scavenger gut |
| lofthorn | prey, sail-backed long-neck grazer | 1.8 t | — | herds, migrates |
| wallowmaw | prey, river hippo-beast | 2.2 t | — | wallows, aggressive in water |
| sawjaw | predator, semi-aquatic ambusher | 450 kg | — | lurks in pools |
| vireth | predator, feathered sickle-claw pack hunter | 35 kg | — | hunts in threes |
| kharvos | apex, 14 m flightless wyvern-like | 9 t | — | territory around the outcrops |

## 15. Code layout and ownership
- `src/extant/sim/*` pure data and rules (no three.js, no DOM): species, genome, stomach, vitals, century,
  progress (quests, skills, meta), world (clock, relations). Deterministic with a seed; headless-testable.
- `src/extant/game/*` the three.js runtime: world, creatures, AI, carcasses, scat, combat, calls, senses, camera.
- `src/extant/ui/*` DOM UI (HUD, radial, title, species pick, CENTURY, skill tree). A UI team owns polish next round;
  keep UI reading sim state only through `game/play.ts` getters.
- `src/extant/creatures/**` the creatures team: `src/extant/creatures/index.ts` exports `createBody: BodyFactory`.
  The game loads it through `import.meta.glob` when it exists, else the placeholder (`game/placeholder.ts`, src/life).
- **Body contract (body.ts) semantics:** the game owns x/z (it sets `root.position.x/z` each frame); `drive()` sets
  y from `ground`/`water`, turns toward `face`, animates gait from `vel`. `regions` must include head, neck, torso,
  legFL, legFR, legHL, legHR (bipeds: legHL, legHR only), tail. `tear()` works after `die()`; each region gives
  ⌈mass·0.5/regions/chunk⌉ chunks (chunk ≈ 2 % body mass, min 0.15 kg). `act()` resolves at the key moment (bite:
  jaws close; gulp: swallowed; poop: dropped). `setAge` scales and re-proportions (big head and eyes when young).
  Units: metres, kilograms, seconds; +z forward in body space.

## 16. Controls
WASD move · Shift sprint · Ctrl sneak · mouse face · LMB bite/attack · E eat (hold, pull mouse back to tear) · F drink ·
P poop · C calls (radial) · V senses · Space dodge · L lie/sleep · G groom · 1–4 pack orders · wheel zoom · Tab skill
tree · Esc pause.

## 17. QA
`extant.html?test=core` boots straight into a Rhakka run and exposes `window.__ex`: `spawn(id, dx, dz)`, `eatChunk()`,
`poop()`, `breed()`, `kill(cause)` (→ CENTURY), `state()`, `step(sec)`. `?species=<id>&mode=solo|pack&seed=<n>` skip
the title; `?century=1` shows the CENTURY screen from a canned run.
