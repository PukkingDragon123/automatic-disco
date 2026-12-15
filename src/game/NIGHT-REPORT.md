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
