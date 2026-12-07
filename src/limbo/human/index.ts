// The shared human builder (V9 section 3: extracted from the old ship crew). Both games build their people here:
// ODDWORLD's only human is Teo Barrera (src/social/guide.ts), MERIDIAN's are its crew (src/space/crew/roster.ts).
//   registerHuman(def)          make a person known by id (portraits, name tapes, buildHuman(id))
//   buildHuman(def | id, o)     the rigged, geared model: { root, rig, update, showProp, die, dispose }
//   crewMats() / crewPage()     the shared gear materials and the patch / name-tape page
export { buildHuman, type HumanModel } from './model';
export { registerHuman, humanDef, humanIds, onHuman, type HumanDef, type Gear } from './types';
export { crewMats, crewPage, pageMaterial, pageRegion, paintPlaque, unaaAtlas, registerTape } from './paint';
