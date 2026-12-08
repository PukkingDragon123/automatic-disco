// MERIDIAN's one door into ODDWORLD's code (V9 section 3). Every other file in src/space imports only src/space,
// the shared libraries (app, core, gfx, art, audio, models, limbo, ui/kit, ui/kit3d, ui/hud7/frame8, ui/cine*,
// ui/globe, robots/kit, robots/atlas, settings, desktop) and npm packages; scripts/check-split.mjs enforces it.
// Each line here is a debt, and none of them is on the game's own path: the MERIDIAN flow (title, crew pick, the
// asteroid base, the star map, battles, trade, the endings) never loads this file. Only the older QA routes do
// (?test=crew / unit07 / intro / shipext and crew/qa.html: the ship hub of round 2 and its cinematic intro).

// ---- ODDWORLD's page sheet (housings, CRT wells, keys) for those older routes; space.html itself loads none of it
import '../style.css';
// ---- the planet under the ship (the ship hub's bridge monitor)
export { makePlanet, type Planet, type PRegion } from '../world/planet';
export { planetHD, type PlanetHD } from '../ui/title/planetHD';
// ---- the ship hub's housings, plates and icons
export { hudIcon, hudIconBitmap, ICON3D_STATE } from '../ui/hud7/icons3d';
export { Pix, text as machineText } from '../ui/machine';
export { screw, platePix, fontsReady } from '../ui/desk/pxPanel';
// ---- the intro's cinematic player
export { Cinema } from '../game/cinema';
