// V9 production (src/game/V9.md 2.5, 2.6): the cyberware parts as real items made at the Implant Fab, the grow shed's
// recipes for THIS planet's own species (a species' locally harvested seed and water in, what that plant gives out),
// and the looks the V9 machines borrow until their Blender models land (R3): the lowpix sawbench, kiln and feed vat.
import * as THREE from 'three';
import { ITEMS, registerItem, type ItemId, type ItemDef } from './items';
import { RA } from './paint';
import { RECIPES, RECIPE, registerRecipe, type Recipe } from './recipes';
import { FDEFS, type BuildingHooks } from './defs';
import type { MG } from './models';
import { L } from './tex';
import { CYBER_PARTS, type Slot } from '../life/cyber/catalog';
import { lowpixModel } from '../ui/build/vignette';
import { mergeStatic } from '../gfx/mergeStatic';
import { seedOfArch } from '../inv/storage';
import type { PlantSpecies } from '../world/plantArt';

// ------------------------------------------------------------------ the cy_* parts (life/cyber/catalog.ts) as items
const SLOT_SIDE: Record<Slot, number> = {
  head: RA.sky[3], collar: RA.glowTeal[2], back: RA.ochre[3], power: RA.olive[3], fore: RA.rust[3], hind: RA.rust[3], tool: RA.brass[3], armour: RA.slate[3],
};
const SLOT_SIZE: Record<Slot, [number, number]> = { head: [1, 1], collar: [1, 1], back: [2, 2], power: [2, 1], fore: [2, 1], hind: [2, 1], tool: [2, 1], armour: [2, 2] };
/** seconds the Implant Fab takes over a part: longer for the bigger bills */
export function partTime(cost: Record<string, number>) { const n = Object.values(cost).reduce((s, v) => s + v, 0); return Math.min(60, 16 + n * 2); }
let cyberDone = false;
/** every cy_* part becomes an item (with its bill as an Implant Fab recipe); idempotent */
export function registerCyberLine() {
  if (cyberDone) return; cyberDone = true;
  for (const p of CYBER_PARTS) {
    if (!ITEMS[p.id]) {
      const value = Object.entries(p.cost).reduce((s, [k, n]) => s + (ITEMS[k]?.value ?? 20) * n, 0);
      const def: ItemDef = { id: p.id, name: p.name, cat: 'advanced', side: SLOT_SIDE[p.slot], desc: `${p.desc} Made at the Implant Fab; fitted at the Implant Table.`, size: SLOT_SIZE[p.slot], stack: 2, mass: p.slot === 'armour' || p.slot === 'back' ? 18 : 6, value: Math.round(value * 1.2) };
      registerItem(def);
    }
    registerRecipe({ id: 'cy:' + p.id, at: 'implant', name: p.name, in: { ...p.cost } as Recipe['in'], out: { [p.id]: 1 } as Recipe['out'], t: partTime(p.cost) });
  }
}

// ------------------------------------------------------------------ the grow shed: this planet's own species
type Yield = Partial<Record<ItemId, number>>;
/** what one shed cycle of a species gives (the plant's own harvest table, in the same proportions as cutting it in
 *  the wild: src/inv/storage.ts plantTable), and its seed back two-fold */
export function growYield(arch: string, tree: boolean, seed: ItemId): Yield {
  if (tree) return { wood: 2, leaves: 3, [seed]: 2, ...(arch === 'spike' ? { sap: 1 } : {}) };
  switch (arch) {
    case 'shrub': case 'rosette': return { berries: 3, leaves: 2, [seed]: 2 };
    case 'tuft': case 'reed': case 'sail': case 'lily': return { fibre: 4, leaves: 1, [seed]: 2 };
    case 'fern': case 'fiddle': return { leaves: 5, fibre: 1, [seed]: 2 };
    case 'fungus': case 'coral': case 'crust': return { mushroom: 4, [seed]: 2 };
    case 'bulb': return { tuber: 4, leaves: 1, [seed]: 2 };
    case 'barrel': return { fibre: 3, carbon: 2, [seed]: 2 };
    case 'crystalbloom': return { glass_bead: 2, carbon: 2, [seed]: 1 };
    case 'snaptrap': case 'pitcher': case 'sundew': return { leaves: 3, carbon: 2, [seed]: 2 };
    default: return { leaves: 3, fibre: 2, [seed]: 2 };
  }
}
/** a shed recipe id for a species (stable across saves of the same planet) */
export const growId = (name: string) => 'grow:' + name;
/** replace the shed's recipes with this region's species (one per species, named by its binomial) */
export function registerGrowRecipes(species: readonly PlantSpecies[]) {
  for (let i = RECIPES.length - 1; i >= 0; i--) if (RECIPES[i].at === 'shed') { delete RECIPE[RECIPES[i].id]; RECIPES.splice(i, 1); }
  const seen = new Set<string>();
  for (const sp of species) {
    if (!sp || seen.has(sp.name)) continue;
    seen.add(sp.name);
    const seed = seedOfArch(sp.arch);
    if (!ITEMS[seed]) continue;
    const out = growYield(sp.arch, sp.tree, seed);
    for (const k of Object.keys(out)) if (!ITEMS[k]) delete out[k];
    registerRecipe({ id: growId(sp.name), at: 'shed', name: sp.name, in: { [seed]: 1, water: sp.tree ? 2 : 1 } as Recipe['in'], out, t: sp.tree ? 60 : 30 });
  }
}

// ------------------------------------------------------------------ looks until the R3 models land
/** a building drawn by one of the user's lowpix models (public/models/logistics/<glb>.glb), set down when placed */
function lowpixHooks(glb: string): BuildingHooks {
  return {
    model: (m: MG) => { m.box([0, -3, 0], [0.01, 0.01, 0.01], L.CONCRETE); },
    placed: (b: { x: number; y: number; z: number; r: number; dead: boolean; __lp?: THREE.Object3D }, f: { render: { group: THREE.Object3D } }) => {
      const put = () => {
        if (b.dead || b.__lp) return;
        const g = lowpixModel(glb); if (!g) return;
        const o = g.clone(true);
        o.position.set(b.x, b.y, b.z); o.rotation.y = -b.r * Math.PI / 2;
        f.render.group.add(o); b.__lp = o;
        o.traverse((n) => { delete n.userData.part; delete n.userData.mirrored; delete n.userData.name; });
        mergeStatic(o, { name: 'lp:' + glb });
      };
      if (lowpixModel(glb, put)) put();
    },
    removed: (b: { __lp?: THREE.Object3D }) => { b.__lp?.removeFromParent(); },
  };
}
for (const [kind, glb] of [['sawbench', 'sawbench'], ['kiln', 'kiln'], ['feed_mixer', 'feedvat']] as const) if (FDEFS[kind]) FDEFS[kind].hooks = lowpixHooks(glb);
registerCyberLine();
