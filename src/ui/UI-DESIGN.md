# UI design (Polish 3, from scratch)

The HUD is ONE machine: a heavy dashboard lip that wraps the bottom of the view and climbs into two towers, with two scopes hung in the top corners. Cables and a drive belt tie the pieces together.

This page lays out every module and cites the research takeaways (T1 to T10, from `UI-RESEARCH.md`) and the anti-slop rules (R1 to R17, from `CREATURE-BIBLE.md` §4). The mockup is `public/ui/ind/v11/mock.png`, rendered by `tools/blender/ui/v11.py mock`.

## Style (binding)

- **Low-poly parts.** Parts are built in Blender with flat shading and one-segment bevels.
- **Textures.**
  - Every procedural texture snaps to a texel grid of 20 texels per unit (2 CSS px).
  - Each sprite is finished as pixel art: hard alpha, a palette of 48 colours or fewer with no dither, and a 1 px black outline.
  - This follows T10. The texel grid is the anti-plastic rule R1 at pixel scale.
- **Scale.**
  - Sprites are rendered at 1 px per CSS px.
  - Display is `image-rendering: pixelated`, and the HUD zoom snaps to 1x, 2x or 3x only (T9).
- **Palette.**
  - Worn gunmetal and painted steel, with brass fittings and rubber grips.
  - Safety yellow appears on keys and alarms only, and orange on the active state only (T5, R3).
  - Glass is two tones plus a glint (T10).
- **Text.**
  - Engraved stencil for fixed labels.
  - Live text uses the game's pixel face at its native size, as cream on dark wells (T5, T9).

## Composition (1600 x 900 reference; 70 % of the world stays open, T4)

```
 ┌─PORTHOLE──┐                                            ┌──SCOPE──┐
 │ globe/oct │═cable═╗                                    │ minimap │
 └─┬─plate───┘       ║                                    └──┬──────┘
   ╞ chain           ║                                       ║ pipe
 ┌─┴─CLIPBOARD─┐     ║                                       ║
 │ quest card  │     ║                                       ║
 └─────────────┘     ║                                       ║
                     ║                                       ║
 ┌────GEARBOX────────╨─┐╭──────────── DASH LIP ──────────╮┌──╨─TOWER─┐
 │ gauge drum (vitals) ││ order levers │ TOOL RACK 1-8 + ││ throttle  │
 │ stores odometers    ││  B H L K T   │ collar on rail  ││ gear train│
 └─────────────────────┘╰──────────── ticker slot ──────╯└──clock────┘
```

## Modules

1. **Gearbox (bottom left, about 400 x 190).**
   - A cast housing with a horizontal gauge DRUM: six dials (power, O2, meals, hull, mood, crew). The needles read in the periphery (T1, T4).
   - Below the drum, five odometer counters for the stores roll digit by digit.
   - It is the heaviest mass, so the composition is asymmetric (T2).
   - The cable from the porthole enters it through a gland (T3, R17).
2. **Dash lip (bottom centre, about 760 x 120).**
   - A curved steel lip, so the view looks out over it (T2).
   - Left end: five ORDER LEVERS (build, beasts, lab, path, troops). A pull drops the lever into its detent and opens the bay with a clunk (T6, T7, T8).
   - Centre: the TOOL RACK, eight dark sockets with spring jaws, rendered tools, engraved key tags 1 to 8, and a charge slot under each socket (T1, T5). A brass collar rides a toothed rail on a pinion carriage to the chosen socket.
   - Front edge: the TICKER slot, where toasts print as paper slips and feed up (T3).
3. **Tower (bottom right, about 200 x 230).**
   - A round housing carrying the CLOCK THROTTLE: STOP, 1, 2 and 3 notches in a brass gate (T6).
   - Its output gear drives a visible gear train behind a cut-out window. The train turns at game speed and stops when paused (T3, T8).
   - The sol and time counters sit under it.
   - A belt runs from its spare pulley to the lip's rack carriage, so the carriage visibly belongs to the same drive (R17).
4. **Porthole (top left, about 150 x 150).**
   - An octagonal bezel with the globe behind glass (T1), and a riveted name plate below.
   - The quest CLIPBOARD hangs from it on a short chain (T1 pouch metaphor), with its card in the game's pixel face.
5. **Scope (top right, about 230 x 230).**
   - An octagonal radar scope with N, E, S and W bezel plates and a heading counter.
   - The minimap is clipped round behind its glass (Alien tracker, York study).
   - A pipe runs from it down the right edge into the tower.
6. **Revolver (hold R, centre).**
   - A drum with eight chambers around the cursor. Each step clicks a pawl and plays a recorded ratchet. Releasing takes the chamber under the index (T2, T6).
7. **Tags and print.**
   - Tooltips hang as stamped steel tags on a wire.
   - Toasts print from the ticker slot.
   - Dialogs are clipboards that slide in on a rail and latch (T8).
8. **Screens (build, beasts, lab, path, troops, codex, inventory, arsenal, settings, title).**
   - Each one is a single large machine module that slides in on rails from the dash lip and latches with a clunk.
   - Content sits in dark wells on a painted plate.
   - Every screen keeps the same lip, so the game always reads as one machine (T2).

## Motion and feedback (T7, T8)

- **Pointer-down response.**
  - The part moves within one frame: a 1 px press, or 2 px for levers.
  - A recorded click or clunk plays (`uiSfx`) at the same time.
- **Travel.** Travel takes 120 to 200 ms with ease-out and a 1-step overshoot into the detent. Nothing blocks input.
- **Gears.** Gears step by sprite frames (8 per tooth). The tooth pitch is shared (12 CSS px), so meshing gears never slip.

## Anti-slop check (CREATURE-BIBLE §4)

- **R1, no plastic.** The texel grid and flat shading are in place.
- **R2, wear where hands touch.** The lever grips, the socket lips and the throttle knob show bare metal.
- **R3, no glow-everything.** Only the active socket and alarms are lit.
- **R4, muted palette.** Yes.
- **R5, real fonts.** The fonts are bundled.
- **R6, no floating parts.** Every module is bolted to the lip, or hung by a chain, pipe or cable.
- **R17, no fake decoration.** Each gear, belt and cable has a named job in this document.

## Mockup self-review (`public/ui/ind/v11/mock.png`, over a real world shot)

**Passes**

- **One machine (T2).** The lip, the gearbox and the tower form one silhouette. The cable, pipe and belt tie the top scopes into it.
- **About 75 % of the world stays open (T4).**
- **Every moving part has a named drive (R17).**
  - The belt runs from the tower's motor pulley.
  - The gear window sits on the clock train.
  - The big lip gear is the belt's reduction stage.
- **Crisp text.** The pixel face is used at its native 11 and 22 px (T9).
- **Fixes carried into the build**
  - **Lever knobs.** They read too muted, so they now carry their safety colours at full value (T5).
  - **Dial labels.** They engrave too small, so they move to the DOM pixel face.
  - **Gear window.** The tower window is empty in the mockup. The DOM turns the gear sheets there.
  - **Porthole, scope and sockets.** These hold live content (the globe, the map and the tool icons), so they are empty in the mockup.
