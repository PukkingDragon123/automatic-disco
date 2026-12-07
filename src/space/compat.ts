// MERIDIAN's one door into ODDWORLD's code (V9 section 3). Every other file in src/space imports only src/space,
// the shared libraries (app, core, gfx, art, audio, models, limbo, ui/kit, ui/kit3d, ui/hud7/frame8, ui/cine*,
// ui/globe, robots/kit, robots/atlas, settings, desktop) and npm packages; scripts/check-split.mjs enforces it.
// Each line here is a debt: R3 (space-base) and later rounds shrink this file as MERIDIAN gets its own pieces.

// ---- the worlds below the ship (the bridge monitor's survey, the exterior's planet)
export { makePlanet, BIOME_COL, type Planet, type PRegion } from '../world/planet';
export type { Region } from '../world/region';
export { planetHD, type PlanetHD } from '../ui/title/planetHD';
export { PlanetScreen } from '../ui/planetScreen';
// ---- UI pieces still living in ODDWORLD's folders
export { hudIcon, hudIconBitmap, ICON3D_STATE } from '../ui/hud7/icons3d';
export { Pix, text as machineText } from '../ui/machine';
export { screw, platePix, fontsReady } from '../ui/desk/pxPanel';
export { renderIcon } from '../tools/models/icon';
export { Cinema } from '../game/cinema';
// ---- the old ship screens' item catalogue and icons (the store helpers live in src/space/data/legacy.ts; the
//      research-tree requirement chips are gone: MERIDIAN's progression is src/space/data/goals.ts)
export { ITEMS, itemIcon } from '../factory/items';
