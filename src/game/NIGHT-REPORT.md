# Night report (2026-12-15, queue steps 2-5 run by the night lead without the user's sample OKs)

## Step 2: creatures
- Changed: design cards for all 8 EXTANT species + anatomy validator gating the Blender build (R4/R9/R11/R12/R16/R17, §1.2-1.3, §3.8); Kharvos crown and Ommuk brow horns + tail club cut to 1 weapon / ≤2 display; Sawjaw 4 toes + 5 fingers; pixel-art skins (72 texels/m, 40-colour palette, crisp mips), AO in albedo ≤15 %, ink on the hide; creature assets 41 → 36 MB.
- Commits: 127553e. Shot: /tmp/claude-0/s/812398838353/scratchpad/q2/compare.png (top before, bottom after; zoo renders without Post, so ink shows only in game).
- Open: history marks are on the cards but not painted on the skins; no per-part mesh variants yet; bodies keep their old forms (sack-like torsos not re-sculpted); ODDWORLD src/life beasts not touched; sculpt.ts not retired.

## Step 3: ODDWORLD UI
- Changed: body text is Barlow Condensed (OFL) instead of the pixel face (bitmap canvas text keeps Pixeloid); new Blender pieces: recessed smoked-glass screen bezel (painted into every panel well), odometer drum cells + slot shades under the stores' rolling counters, glass dome over every gauge; blueprint sheet in the steel frame; troop names 14 chars; map names wait for the font and keep clear of N. public/ui +0.3 MB.
- Commits: 22e4f43. Shot: /tmp/claude-0/s/812398838353/scratchpad/q3/compare.png (left before, right after; HUD top, panels bottom).
- Open: panels/plates themselves are not re-modelled (still the old Blender plates), no new 3D buttons/toggles/knob states, no stamped nameplate set, title logo subtitle and knob use not touched, inventory slot trays still plain black, HUD dock icon check not done.

## Step 4: EXTANT on ODDWORLD's engine
- Changed: reverted the photoreal ground/water (aae1a0b); ink on every opaque EXTANT material + texel-crisp maps (look.ts ODD_LOOK); terrain samples ODDWORLD's painted ground layers (blockTex adapter); pixel-art UI (bone frames, DNA-helix rules, claw gouges; OFL pixel faces; Garamond/Plex removed); verdict tier in sim/century.ts; calm motion damps shake; DESIGN.md §1 updated. Gore and physics were already ODDWORLD's.
- Commits: 9ea786e (revert), see the "EXTANT on ODDWORLD's look" commit after it. Shots: /tmp/claude-0/s/812398838353/scratchpad/q4/compare.png (before/after) and q4/fix_s.jpg (after the fix round, with ground crops).
- Open: water is the old dark material (reads as a dark smudge); the ground reads a little dark; flora/rocks are still EXTANT's own meshes; ragdolls are EXTANT's own (creatures/ragdoll.ts); title plate labels overlap a little (CREST/QUILL MANE); death slow-mo timeScale, CENTURY null-at-open and check-spawns feed.ts not done.

## Step 5: gameplay and release
- Changed: [G] the robot programmes' first scouts and waves are now staggered at least 6 min apart after the 1:45 calm. Private expeditions now land after the calm; they used to arrive at 7-9 min with a pay-or-fight parley against a one-shed colony. Physics contact listeners now run after Rapier's event drain; a mid-drain body removal panicked the wasm and broke physics for the rest of the game. The autoplay bot now answers choice panels.
- Coordinator leftovers: (a) foliage chroma k 0.74 -> 0.85 in src/world/albedo.ts, which was the overview at 0.19 saturation against a 0.22-0.26 target. (b) The workshop brick floor f_brick is now colour 0x9c9894 in src/rooms/render/common.ts, so it reads as terracotta, not salmon.
- [M] MERIDIAN explosion fire and smoke particles are about 40 % smaller (space/battle/fx.ts).
- [R] The slim single-file page is 15.4 MB. It now packs the UI kit; every single-file build before this showed broken menu icons, logo and HUD plates. The logo is 1280 px (2x its display size), and every model left out is published beside the page as glTF JSON, because the Artifact host does not serve .glb. The artifact https://claude.ai/artifact/RZ3YFDY8aEhdiXRTYWyCjU is at version 6: the page plus 341 supporting files (machines, creatures, flora, room furniture, music, posters).
- Windows zips: release/{ODDWORLD,MERIDIAN,EXTANT}/*-0.1.0-win-x64.zip, about 200 MB each. ODDWORLD and EXTANT were rebuilt after the physics fix.
- Autoplay to 3:00, pod hull at 180:01: seed 11 = 2400/2400, seed 4 = 2400/2400 (herd 42), seed 7 = 2400/2400. Seed 7's first run lost the pod at 150 after the Rapier panic; it passed on the rerun with the physics fix.
- Commits: bc6a7ba, 7a742bc, 70ec38e, 5bbe756, 62c0bea. Shots: /tmp/claude-0/s/812398838353/scratchpad/q5/slim3.png (slim page in game, every file served beside the page, no 404s) and q5/ap_{11,4,7}.png (final autoplay frames).
- Open:
  - [G] Fodder regrowth is not addressed: food reads 0 at 3:00 in the autoplay runs. Wildlife die-off is not addressed either.
  - [M] Build-menu icons and the win-screen rock are not done.
  - The HUD icon check is not done.
  - (a) has no overview saturation measurement after the change, and (b) was not seen in an interior capture.
  - A caught "ragdoll RuntimeError: unreachable" from Rapier still shows (combat/ragdoll.ts).
  - Minimap seam labels stack and overlap.
  - No PR exists: claude/fervent-fermat-0l62pf is the repository's only and default branch, so there is no base to open one against.
  - The first artifact republish after a container restart created a stray copy, https://claude.ai/artifact/S1N1TCgNhLc5LUgn33HYW1 (page only). It can be deleted.

# Polish 2 (2026-12-16)

## 1. Colour (user: "too grey")
- Foliage keeps its full chroma (k 1.02, a touch brighter, still turned off teal toward olive/yellow-green); soil, sand, litter and bark keep more of theirs; haze 70% -> 45%, mist 70% -> 50%, the mid-distance veil 0.35 -> 0.2; the key light is a warmer ~4800 K and the sky fill 16% weaker by day (more sun/shade contrast); luminance S-curve 0.2 -> 0.27. Overview saturation 0.21 -> 0.30, close 0.32 -> 0.38.
- The workshop floor is the GLB herringbone (shell_floor `sh_pavers`), not f_brick: it was painted from the pink `coral` ramp; now `rust` (terracotta), floor hue 20 -> 24, sat 0.34 -> 0.41. Composite: /tmp/claude-0/s/812398838353/scratchpad/v9/polish2/colour.png (left before, right after: overview, close, workshop).

# Polish 3 (2026-12-16)

## 1. Icons are rendered 3D models
- All 318 icons are the game's own models rendered in Cycles. That covers items, deco, machines, pod tools, cyber parts and HUD objects. The models are exported from the browser as .glb (tools/icons/export.mjs, r3dexp.ts; texture-array and deco-atlas materials are baked to per-part textures). The 27 subjects with no model were built in Blender (tools/icons/models.py), and the Poly Haven deco uses its source files.
- Every icon gets the same 3/4 warm key, cool sky fill, contact AO grime, fine grain, bevelled edges and a black ink outline. They are packed at 128/64/32 px into public/icons/r3d/atlas*.webp (1.6 MB in total). `make.py` now builds these; the old pixel sprites are `make.py --px`. `icons8/px.ts` keeps its API, so the dock, stores, vitals, build catalogue, inventory, codex and tooltips all switched over, drawn smoothed rather than pixelated.
- Shots: /tmp/claude-0/s/812398838353/scratchpad/v9/polish3/sheet_r3d.png (all icons), hud_icons.png (in the HUD).

## 2. The HUD from scratch: one machine round the view (v11)
- Research, inventory and design come first: `src/ui/UI-RESEARCH.md` (12 sources, 10 takeaways), `src/ui/UI-INVENTORY.md` (every screen and element) and `src/ui/UI-DESIGN.md` (every module cites a takeaway). The Blender mockup is `public/ui/ind/v11/mock.png`.
- `src/ui/hud7/hud11.ts` (default; `?hud10` keeps the old console) builds the HUD from low-poly Blender parts with pixel-art textures (`tools/blender/ui/v11.py`, kit `PIX` style: texel-snapped textures, flat shading, one palette per sprite, a 1 px black line), shown pixelated:
  - the gearbox: a gauge drum (six live needles) and the stores' counters
  - the dash lip: five pull levers for the dock, plus the tool rack (keys 1-8, charge bars, a collar carried on a belt from the tower's motor pulley)
  - the tower: the throttle driving the gear train in its window, and the sol counters
  - the porthole: the globe, a name plate and the orders clipboard on a chain
  - the scope: the survey map
  - cable runs between them
  - hold R for the revolver wheel, with a recorded ratchet click per chamber (freesound CC0, credited)
- Clock speed moved from 1/2/3 to `+`/`-`. Pixel fonts only: the condensed sans body face is gone (Pixeloid for body, Silkscreen for stencil labels, Departure Mono for numbers). Shots: `polish3/hud11_c.png`, `polish3/hud11_review.png`.

## 3. The tools remade
- `tools/blender/ui/tools11.py` rebuilds all ten hand tools in Blender as low-poly DIY builds in the kit's pixel style (claw, scanner, sampler, seeder, gravity grab, drill, welder, cannon, lift, carry). Each part has a job: taped rubber grips, hose clamps, zip ties, a salvaged battery or motor, a hand-wound coil, a strapped gas bottle, bone fingers and stock.
- They render as 64 px pixel icons into the icon atlas (`tool:claw` is new). The rack and the wheel show them at 64 px, pixelated. Shot: `polish3/tools11.png`.

## 4. Slim page and what is still open
- The UI sprite PNGs are palette-packed (3.6 MB to 0.5 MB) and the icon atlases re-encoded. The slim build leaves out the mockup and the 128 px atlas (64 px stands in), giving 12.4 MB. It is republished to the same artifact URL. Composite of the new pieces: `polish3/ui_all.png`.
- Still open: the build, inventory and arsenal screens and the other menus still use the old kit, the other ~309 icons are not in pixel style yet, and textures, physics and juice were not started.

## 5. Back to the V1 HUD (user's pick)
- The user chose the oldest UI, the HUD from just before the v9 layout series (parent of 7deef0b). All 65 UI files changed since then (src/ui, fonts.css, style.css, the pixel icons and colony icon pictures) are restored to that state, and the speed keys are back on 1/2/3. Non-UI game changes are kept.
- Removed because nothing uses them now: HUD v11, the v10 console, the F-key strip, the nav9 menu skin, the 3D icon atlases. Shot beside the reference: `polish3/v1_compare.png` (top is the V1 reference, bottom is now). It matches.
- Still open: Teo's subtitle bar (sub9, used by the social subtitles) still draws with the industrial plate kit, so `ui/ind` stays until it gets a V1 panel. The V1 polish pass (colour, detail, hover and press feedback) and the V1-style tools remake were not started.

# Polish 4 (2026-12-16)

- Step 1: Teo's subtitle bar is back on its V1 panel (frame8 dark riveted plate, as in the reference), and the industrial kit is gone: public/ui/ind (3.2 MB), ind.ts, ind2d.ts, sub9.ts and the Blender kit/hud10/mech/v11/logo scripts.
  Capture: /tmp/claude-0/s/812398838353/scratchpad/v9/polish4/s1_subs.png
- Step 2: V1 polish on every screen through the shared kit: a feel layer (src/ui/kit/feel.ts) lifts and brightens anything clickable on hover, sinks it on press with a recorded thock/clank and a relay click on release (CC0, via src/audio/samples.ts), slides framed panels in; housings get warm/cool light, colour mottling, dents, weld beads, polished edges and rivet rings; pixel icons get a lit rim; the vitals bars are segmented pixel gauges with a draining ghost; neon greens/cyans and soft glows are replaced with natural accents and hard pixel rims.
  Capture: /tmp/claude-0/s/812398838353/scratchpad/v9/polish4/polish4_step2.png (HUD; path, arsenal, build, pause; zoomed vitals and the PATH bay hovered vs pressed)
- Step 3: the claw, the nine tools and the bench's four heads remade in Blender as DIY low-poly builds (tools/blender/ui/tools12.py), plus 15 HUD icons (icons12.py: vitals, lock, close, the BUILD/LAB/PATH bays, a gear), all 64/32 px V1 pixel icons with texel-snapped materials, a 3/4 key, a black outline and ink between parts (bl.gen.ts); they show in the vitals, dock, turret, arsenal cards and holsters. Also from the user's feedback: UI SCALE 75/100/125/150/200%, a COMPACT HUD setting, ` hides the whole HUD, a gear on the tool stage that turns with the turret (ratchet click). tools11.py is replaced.
  Capture: /tmp/claude-0/s/812398838353/scratchpad/v9/polish4/polish4_step3.png (top: the 14 tools and 15 icons at 2x; then HUD, arsenal, compact HUD, hidden HUD)
- Step 4: the vitals tiles got quick actions (BEASTS opens the pens, STORES the hold, the rest swing the camera to the pod). The slim page is 11.3 MB, tested in the browser with its 335 side files (no 404s), and republished to https://claude.ai/artifact/RZ3YFDY8aEhdiXRTYWyCjU (version 10, same URL). The Windows zip is rebuilt: release/ODDWORLD/ODDWORLD-0.1.0-win-x64.zip (201 MB).
  Capture: /tmp/claude-0/s/812398838353/scratchpad/v9/polish4/polish4_step4.png (slim page in game, STORES tile hovered; zoomed inset). Still open from the feedback: the frames, knobs and sliders are still the kit's three.js parts, not Blender renders; the beasts bay and the speed keys keep their old icons.

# Polish 5 (2026-12-16)

- Step 1: the V1 frames, bezels and controls are Blender models now (tools/blender/ui_v1/parts.py: 198 pixel sprites in public/ui/v1/parts.png, 0.9 MB: 9-slice housings in ten tones and three rails, guards, bolts, rivets, screws, wells, vents, glands, handles, hood hinges, weld beads, hazard and name plates, lamps lit and off, toggles, knobs, sockets and key caps in every state, the title's keys, panels, slider and thumb, a drive gear, gauge needles), laid out by src/ui/kit/v1parts.ts wherever the three.js parts were drawn (every frame/frame8 housing, slot, pkey, the title's mkey, mslider and tpanel); feel.ts is untouched. Two gears turn only when driven: the clock gear by the time keys at the game's speed (still when paused) and the slider's drive gear while its value moves. Alagard (the owner's font) is the only UI face: every role name points at public/fonts/alagard/ow-alagard.woff2 with a size-adjust onto 16/32/48 px, the missing symbols added on its grid (tools/posters/fonts.py), the old faces removed, credited in CREDITS.md.
  Capture: /tmp/claude-0/s/812398838353/scratchpad/v9/polish5/polish5_step1.png (HUD and pause in game; zoomed corner panel and dock)

- Step 2: 25 new Blender icons in the icons12.py style (64/32 px, the time keys also 16 px): the beasts bay (a penned stiltwool with halter, lead rope and ear tag), the troops bay (a guard's helmet with radio), the time keys (pause, 1x, 2x, 3x as stamped steel), the map and empire keys (globe, lake, building, credits, drone, flask) and the survey map's legend (beast, rival, peak, fall, spring, geyser, cave, pass, vent, ore, crystal, danger); every icon path (hudIcon, hudIconBitmap and the studio's iconBitmap) now takes the Blender icon first. Deleted as unused: the dock's live 3D beast and compass props and the studio helmet and gene-tank models (with its animation).
  Capture: /tmp/claude-0/s/812398838353/scratchpad/v9/polish5/polish5_step2.png (HUD; zoomed time keys, dock bays, map keys)

- Step 3: every screen checked at 100% and 150% UI scale in one sheet (title menu, settings, codex, HUD, build, beasts, lab, path, troops, stores, arsenal, pause, choice dialog, Alagard 1:1). Owner order folded in: the cream chips (key hints, tier tags, stamps, help labels) are V1 steel chips now; an alien accent palette from the flora (src/ui/kit/alien.ts: violet, bio-teal, acid lime, ember, amber, 4-shade hue-shifted ramps) is used with meaning (ok lime, warn amber, critical ember, info teal, new violet) on lamps (new Blender lamp sprites), gauges, build-tab categories, a teal hover rim, a lime confirm flash with a recorded click, a violet pulse on new unlocks, three indicator lamps by the clock that blink in patterns from real power and alert state, stepped mechanical panel slides and a lamp warm-up when a panel opens.
  Capture: /tmp/claude-0/s/812398838353/scratchpad/v9/polish5/all.png

- Step 4: the slim page was rebuilt (dist-artifact/oddworld.html, 11.2 MB) and republished to the same artifact (https://claude.ai/artifact/RZ3YFDY8aEhdiXRTYWyCjU, version 11). The Windows zip was rebuilt with npm run desktop:win (release/ODDWORLD/ODDWORLD-0.1.0-win-x64.zip, 202 MB).
  Known gap: in the 150% pass of the contact sheet the beasts bay stayed open, so lab, path and troops at 150% show beasts. The 100% pass and every other screen are correct.

## Texture and polish pass (branch claude/charming-faraday-tbo64e, 2026-12-19)
- V1 kit texture (73e201e): the parts' paint mottle and wear repeated every 56 px, a visible stamped grid on big panels. It now repeats every 112 px (one whole plate middle, still seamless; `PIX tile`), the extra texture is edge wear only (an all-over speckle was tried and rejected as noise), and parts and machine sprites get a soft lit rim before quantize. parts.png and mach.png re-rendered.
- Ragdolls never read a removed body (Rapier 'unreachable' panic, 4ff6cc3). Survey map labels step aside (d7227cc). Locked foundry robots readable (92e1b6d). Machine sprite white specks folded out in place (tools/icons/despeck.py, 52ba7e4: `make.py --px` no longer reproduces the shipped icons, 156 differ, so do not run it blind). A refusing dock bay stays unlit (cf97c6b). Subtitles float above the build catalogue (7fb01a7). Dying sparks fade without a black speck (cfbbffd).
- Checked and already fine: robot names in full; the [G] pacing items in ISSUES (forage regrowth, staggered raids) landed in pacing round 3.

