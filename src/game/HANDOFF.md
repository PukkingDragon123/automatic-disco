# HANDOFF — read this first in a new session (2026-12-15)

Repo `PukkingDragon123/automatic-disco`, branch `claude/fervent-fermat-0l62pf`. TypeScript 5.9 + three r186 + Vite 8 + Rapier.
Two games share this repo: **ODDWORLD** (colony sim, `index.html`) and **EXTANT** (creature-survival roguelike,
`extant.html`, `src/extant/`). MERIDIAN (`space.html`) is a third, finished side game.

## How the user wants you to work (binding)
- **Credits are precious.** One team (subagent) at a time, short rounds. Show the user ONE small sample (one creature,
  one panel, one before/after image) and get an OK before mass-producing. Short replies.
- **Ask before any style or direction choice.** Never pick a look yourself. Past waste came from guessing.
- **Quality bar: professional, handmade, zero "AI slop".** Every part/element has a function; detail is densest at
  focal points (head, weapon part, key gauge); wear follows use; muted palette, one accent; no random spikes or
  greebles, no plastic gloss, no oversaturated teal/orange, no glow-everything, correct anatomy and digit counts.
  The full checklist is in `src/life/CREATURE-BIBLE.md` (when its research commit lands).
- **Tools:** real Blender via bpy in `tools/blender/.venv` (bpy 5.3, Cycles, sculpt, bake). ImageMagick `convert`.
  Krita/Inkscape/GIMP are not installed; install them if the UI work needs them.
- **Sounds:** recorded CC0 samples only, never synthesized. **Nothing pops in or out of existence.**
- **Security:** the user once pasted an Epic Games login in chat. Never use, store or repeat it.
  Never put AI model names or IDs in code, commits or PRs (except the commit trailer below).
- Commit trailer (exactly):
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_016xGrUsETkjvsH8k2kAsrR8`

## Art direction (the user's own words, condensed)
- **ODDWORLD look:** low-poly but realistic forms, crisp hand-painted pixel-art textures (no screen pixelate
  filter, no dither), black outlines on all 3D objects, 32×32 item-style pixel icons, realistic beautiful lighting
  (soft shadows, AO, natural colour, believable night). The user hates: oversaturated colour, ugly lighting,
  messy clutter.
- **ODDWORLD UI:** industrial heavy machinery (worn steel, rivets, hazard stripes, stencil labels, gauges,
  toggles, lamps), physical plates, no rounded corners or speech bubbles. Must be **made in Blender, detailed and
  beautiful**; the current kit (`tools/blender/ui/`, `public/ui/ind`) is judged flat and cheap. 3D title logo.
- **EXTANT:** must run on the **same engine and look as ODDWORLD** (same world, renderer, outlines, pixel
  textures, gore, ragdolls). Its own separate photoreal pipeline was REJECTED. EXTANT UI = **detailed pixel art
  with claws, bone and genetics motifs** (the serif field-guide UI was rejected).
- **Creatures:** dinosaur-like monsters with Monster-Hunter-grade design: far more realistic, many more parts,
  original designs only (references are inspiration, never copied).

## Queue (one at a time, user OK before each)
1. **Running now:** ODDWORLD colours + lighting + textures + declutter (cut ~65% of scattered props, less leaf
   litter, 1–2 sparse flower species, muted real-world albedo, neutral light, AgX vs ACES). Deliverable:
   `scratchpad/v9/look3/compare.png` + saturation/edge-density stats. Also running: the creature research doc.
2. **Creature system remake** (ODDWORLD `src/life` + EXTANT `tools/blender/creatures`, `src/extant/creatures`):
   one shared, far more realistic, many-part system following CREATURE-BIBLE.md, ODDWORLD art style.
   Sample one species first.
3. **ODDWORLD UI rebuilt in Blender** (render panels, screens, buttons, gauges, odometer counters; crisp
   condensed sans for body text). Sample one panel first.
4. **EXTANT on ODDWORLD's engine** + pixel-art claws/bone/genetics UI, using the new creature system.
5. **Gameplay + release cleanup** (added by the user, runs last): finish the pacing round 3 plan (ODDWORLD is
   unwinnable after about 1:45: fodder runs out and all faction waves hit at once; partial fixes up to c54712f),
   then the [G], [M] and [R] items in `src/game/ISSUES.md`: blocked pacing rows, wildlife die-off, MERIDIAN fixes,
   a slim single-file build under 16 MB, republishing the artifact, the Windows zips and a draft PR.

## Useful facts
- Checks: `npx tsc --noEmit` and `node scripts/check-split.mjs` (there is no npm script for check-split).
- Dev server: `NOHMR=1 npx vite --port <p> 9>&-` (EXTANT: see `npm run extant:dev`). Screenshots:
  `node scripts/shot.mjs`. The machine is 4-core software GL (about 0.4 fps), so compare FPS relatively.
- Blender builds: `npm run models:build`, `npm run creatures:build`, icons `python tools/icons/make.py`.
- EXTANT design: `src/extant/DESIGN.md` (its §1 look line is outdated; it now must match ODDWORLD).
  Body contract: `src/extant/body.ts`.
- Team rules: `src/game/V9-team.md`. ODDWORLD design: `src/game/V9.md` (+ V7.md where V9 is silent).
- Unfinished work from stopped EXTANT teams was stashed locally in the old container only; its direction is
  dropped, so nothing in it is needed.
- Release, when the user asks:
  - Build the single-file ODDWORLD and republish it to https://claude.ai/artifact/RZ3YFDY8aEhdiXRTYWyCjU.
  - Build the Windows zips: `npm run desktop:win`, `space:win`, `extant:win`.
  - Open a draft PR via `gh api` (REST).

## Known open issues
FULL list, tagged by queue step: `src/game/ISSUES.md`. Short version:
- ODDWORLD: in the far view, cliff edges show 1 m stair steps. TROOPS names are cut at 9 chars. Foundry robot
  icons are blank. The machine sprites have white specks.
- EXTANT: the CENTURY verdict tiers are computed in the UI, not in the sim. `scripts/check-spawns` flags
  `src/extant/game/feed.ts`.
