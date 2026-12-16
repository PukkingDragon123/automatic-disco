# UI inventory (Polish 3, 2026-12-16)

This inventory lists every screen and element the game shows today, what each one does, and where its code lives. It is the map for the from-scratch UI (`UI-DESIGN.md`): each element below gets a new home in the new system, and its old skin is deleted once it has one. The game logic and data hooks stay as they are.

The contact sheet is in the scratchpad: `polish3/ui_inventory.png`. It was captured from the real game (`?test=onboard&speed=8`) and from the title (`?tk=1&panel=…`) at 1600 x 900.

Early in onboarding the BUILD, BEASTS, LAB and TROOPS bays are still locked. In the sheet they show the lock refusal over the HUD, which is itself a UI state. Their open screens can be reached through `?test=factory`, `?test=beasts`, `?test=lab` and `?test=hud7&view=arsenal`.

## Title (src/ui/title/)

| Element | Does | Code |
|---|---|---|
| Logo plate | The game's name and programme | title.ts, housing.ts |
| Menu keys | CONTINUE, NEW COLONY, LOAD COLONY, SETTINGS, CODEX & CREDITS (keys 1 to 5) | title.ts |
| News and footer | Build string; Esc, Enter and arrow-key hints | title.ts |
| NEW COLONY | Seed field, difficulty keys, target world readout (gravity, atmosphere, temperature, water, life, regions), planet thumbnails, survivor card, landing-site list with safety lamps, CHOOSE THE SITE | newgame.ts |
| LOAD | Save slots, or an empty notice with NEW COLONY | load.ts |
| SETTINGS | Tabs (display, audio, controls, gameplay); window mode, resolution, quality, motion blur, UI scale, render-scale slider | settings.ts (mslider) |
| CODEX & CREDITS | Tabbed list (factions, units, worlds) with an emblem and description; credits | codex.ts |
| Confirm box | Yes and no on destructive picks | title.ts (kit) |

## HUD (src/ui/hud7/ plus story/tracker.ts)

| Element | Does | Code |
|---|---|---|
| Corner: settlement plate | Region name, SOL and time, part of day and speed, three status lamps | corner.ts |
| Globe well | Spinning planet with the settlement pin; opens the empire view | corner.ts, globe |
| Throttle (hud10) | Clock speed: STOP, 1, 2, 3 | console10.ts |
| Vital dials | Six needles (power, O2, meals, hull, mood, crew) with trend and hover detail | corner.ts |
| Alert strip | The most urgent alert line ("Oxygen low") | corner.ts |
| Quest tracker | Active orders with progress rows, pinned under the corner | story/tracker.ts (.qt7) |
| Minimap | Survey map with landmarks, zoom keys and filter keys; click opens the survey map | map.ts (MiniMap) |
| Stores | Crate button with five counters (timber, stone, ore, food, parts) and a total; expands to the inventory | storage.ts |
| Dock | Five bays (BUILD B, BEASTS H, LAB L, PATH K, TROOPS T) with lock states and hover cards | dock.ts |
| Tool rack (hud10) | Eight tool slots, charge bars, keys 1 to 8, a selector collar; F uses the tool, G opens the arsenal | console10.ts, toolWidget.ts |
| Tool wheel (hud10) | Hold R for a revolver of the eight slots | console10.ts |
| Selection panel | The selected unit, structure or creature, with actions | select.ts |
| Teo dialog bar | Portrait, name, line and a next key (bottom centre) | story/ (sub7) |
| Toasts | Short event lines at the top centre | toasts7 |
| Tooltips | Title, sub, description, value rows, status and key hints | kit/panel.ts bindTip |
| Crumb | Breadcrumb trail while in a mode | dock.ts (h7-crumb) |

## Mode screens

| Screen | Does | Code |
|---|---|---|
| BUILD catalogue | Category tabs, building cards (icon, cost, lock), placement hotbar 1 to 0, rotate and cancel | ui/build/catalog.ts, factory/build.ts |
| Blueprint / fabricator (C) | Recipe list, a grid of the fabricator, queue and power readout | colony/fabPanel.ts, factory/ui.ts |
| BEASTS | Ranch: pens, creature cards, breeding | lab7/beasts.ts, beasts/ |
| LAB | Gene lab shelves, carousels, splice, fitting bay | ui/forge, lab7/ |
| PATH | The tech path: lanes of nodes with requirements, a detail view, the next unlock | research/path UI (path screen) |
| TROOPS | Unit cards, orders, squad | troops UI |
| ARSENAL (G) | Tool cradle carousel, slot strip (quick slots), tool card with stats; the bench (custom tools) | hud7/arsenal.ts, bench |
| INVENTORY | Stores grid by category with item icons and counts | hud7/storage.ts (expanded), ui/crates |
| SURVEY MAP (M) | Full map with legend, filters, size and zoom | hud7/map.ts (MapScreen) |
| PAUSE (Esc) | Resume, settings, save, quit | game pause menu |
| Death / collapse / grave | Cinematic beats (the collapse, then the grave of the century); caption lines | onboard / cine |
| Empire overview (O) | Settlements of the empire on the planet | empire/ |
| Program terminal (K) | Skill tree | ui/skillTree |

## Shared kits being retired

The following kits are retired as their screens move to the new system:

- `src/ui/kit/` (the panel, frame and housing painter)
- `src/ui/hud7/ind.ts` (the `ind-*` plate CSS)
- `public/ui/ind/*.png` (the old plates and buttons)
- `src/ui/hud7/frame8.ts`
- the hud10 sprites
- the old pixel icon atlas (`public/icons/px*`)

Kept, because they are logic and data, not skin:

- `uiSfx` (recorded sounds)
- `bindTip` content providers
- `pxCanvas` and `pxURL` (the icon API)
- every screen's data and model code
