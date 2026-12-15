# Open issues (all known, 2026-12-15) — each tagged with the queue step in HANDOFF.md that fixes it

Tags: [Q1] colour/light/texture/declutter · [Q2] creature remake · [Q3] ODDWORLD Blender UI ·
[Q4] EXTANT on ODDWORLD engine · [G] gameplay (step 5) · [R] release QA (step 5) · [M] MERIDIAN (step 5)

## User's big complaints (top priority)
- [Q1] ODDWORLD looks messy: about 3,000 deco pieces, leaf litter, flowers, sparks, glows. Colours are oversaturated and the lighting ugly and unrealistic.
- [Q3] The ODDWORLD UI looks flat and cheap: olive slabs, empty black screens, pixel body text. It must be detailed, Blender-made heavy machinery.
- [Q2] Creatures are not realistic enough and have too few parts. Bodies are sack-like with stumpy legs and plasticky skin. Follow src/life/CREATURE-BIBLE.md.
- [Q4] EXTANT has its own world/look/gore stack; it must use ODDWORLD's. Its §1 in src/extant/DESIGN.md is outdated. Its UI must be detailed pixel art with claws, bone and genetics motifs.
- [all] No "AI slop" anywhere (checklist in CREATURE-BIBLE.md §4).

## Gameplay [G]
- ODDWORLD is unwinnable after ~1:45. Leaf fodder within the pod's 26 m range runs out by ~1:25: felled trees don't regrow, and the field and feed mixer wait on the Dungbull. The herd starves from 1:27.
- At 1:45 every faction wave fires at once (tank, troopers, drones, scouts, towers) and kills the pod by 1:58. There is no defence before the 1:50 guard job. The timing is in research/index.ts (waveT / CALM_UNTIL).
- Pacing rows 10, 12 and 14 miss their target times and row 15 never opens:
  - The Dungbull needs 2 generations and has a 34% splice chance.
  - N2 needs plastic → the refinery draws 30 MW against the core's 20 MW → a steam generator (~70 plates, 25 wire).
  - Knucklers are gone from the region by 1:10, so there is no Fourhand.
  - Grippers unlock only at CI 4.
- Most wild species die out by 1:40, with no repopulation or migration.
- CI 100 by 2:00 may be unreachable (room types cap at 60).
- Pacing round 3 was partly done: herds walk back to the camp, plus the patch leash (up to c54712f). Plan given earlier: tame grazing with regrowth, stumps that resprout, staggered raids scaled to defence, refinery at 18 MW, splice 55% +15%/fail, wildlife breeding back and walking in.

## ODDWORLD visuals [Q1]
- Big fronds near the camera show 2–3 px steps (source flora atlases are 128²). Repaint them at 256–512².
- Camp ground litter is the terrain texture at only 48 px/m.
- Far view: cliff edges show 1 m stair steps and a cobble pattern (terrain geometry and art).
- Canopy dapple is barely visible from the RTS camera.
- Mushroom caps are smooth and untextured, with weak ink.
- UI 3D previews (src/ui/kit/model3d.ts) need ink.
- Extra ground cover costs performance.
- Poly Haven GLBs take ~30 s to arrive under load, so rooms are empty in quick shots. Preload them or raise their priority.
- The drone blocks the camp shot.
- Night re-check of fauna/meadow/jungle/lantern/snaptrap/savanna (lost at a reset).

## ODDWORLD models and icons [Q2/Q3]
- Machine sprites (tools/icons/blcap.py) are brighter than browser captures and have white specks.
- cage_trap and burner have no sprite keys.
- HUD dock resource icons (TIMBER/STONE/ORE/FOOD/PARTS) look like 3D renders. Verify the px icons are used everywhere.
- Foundry robot icons are blank.
- Machine GLBs grew 1.65→2.67 MB (1024 atlases). The shimmer fix is in, but it is only checked on stills.
- ?test=models lands in the art-bio rooms (route clash); machines are under ?test=machines&all.
- Archetypes: re-shoot the gallery (SNAPJACK label), re-run the Gravelmaw episode, and the cage-trap door shows in the shot.
- Combat/gore final acceptance shots (ragdoll neck junction, craters, gore settings) were lost at a reset.
- Fourhand stump cuff sits −19 cm (cy_stump in life/cyber/parts.ts fitStump); needs a repro.
- steel_plank_deck is referenced in old notes but exists nowhere; needs the original repro.
- src/life/sculpt.ts is still the fallback mesh (4 importers). Retire it in the creature remake [Q2].
- Zoo bloom too strong.

## ODDWORLD UI [Q3]
- src/troops/screen.ts cuts robot names at 9 chars ("WORKER BO").
- Body text is still the pixel font; switch to a crisp condensed industrial sans.
- The factory blueprint sheet is plain blueprint paper; frame it in steel.
- Minimap labels render in a serif font, and CRYSTAL SEAM touches the N marker.
- ?test=hud7 stand-in map (src/ui/hud7/mapPaint.ts) paints cube trees (test only).
- The title logo subtitle is small, and the knob is used only in the clock panel.

## EXTANT [Q4]
- The ESTABLISHED/THRIVING verdict is computed in the UI only; move it to sim/century.ts.
- The calm-motion setting doesn't damp camera shake (play.ts).
- Death slow-motion is done by the HUD wrapping the game update; use a proper timeScale in play.ts.
- The CENTURY result is null ~40 ms after the screen opens (QA only).
- scripts/check-spawns flags src/extant/game/feed.ts (pop-out?).
- Commit aae1a0b (photoreal Poly Haven ground and water) belongs to the rejected direction; replace or revert it in Q4.
- The EB Garamond / IBM Plex Mono fonts are uncredited; they go away with the pixel-art UI.
- A big dark octagon once covered the start area at zoom 40 (never reproduced).
- Only Rhakka had a Blender body at first; all 8 now exist but need the Q2 remake (Ommuk's flank fur, Kharvos' mask, Vireth's feather clumps, Skirl's hands, Rhakka's feet, Sawjaw's sprawl, hairline part seams, big messy tear shards).

## MERIDIAN [M]
- Build-menu machine icons are still 3D renders (switch to pixel icons).
- Battle explosion squares are too big and hide the target ship.
- The win-screen foreground rock is untextured.

## Release [R]
- The single-file build is ~39 MB of assets, over the 16 MB Artifact page limit, so it needs a slim variant.
- Unused at runtime: public/icons/px (310 PNG, 1.5 MB), but it is make.py's output.
- Then: republish the artifact, build the Windows zips, open a draft PR.
