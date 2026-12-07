// V9 production (src/game/V9.md 2.5, 2.6): the cyberware parts as real items made at the Implant Fab, the grow shed's
// recipes for THIS planet's own species (a species' locally harvested seed and water in, what that plant gives out)
// with that species itself growing in its beds, and the looks the V9 machines borrow until their Blender models land
// (R3): the lowpix sawbench, kiln and feed vat.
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
import { buildPlantObject } from '../world/floraObject';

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

// ------------------------------------------------------------------ the grow shed's beds: what it really grows
/** the six bed spots (the shed's own frame, on the soil at 0.56 m) and the tallest a plant may stand under the glass */
const BEDS: [number, number][] = [[-0.85, -0.6], [0, -0.6], [0.85, -0.6], [-0.85, 0.6], [0, 0.6], [0.85, 0.6]];
const BED_Y = 0.56, UNDER_GLASS = 0.85;
/** the glasshouse's panes (the shed model keeps only their frame): the two roof slopes and the two gables, faintly
 *  tinted and see-through, so the crop shows from the camera */
const PANES: { p: [number, number, number]; s: [number, number, number]; rz: number }[] = [
  { p: [-0.68, 1.62, 0], s: [1.5, 0.03, 2.66], rz: 0.5 }, { p: [0.68, 1.62, 0], s: [1.5, 0.03, 2.66], rz: -0.5 },
  { p: [0, 0.95, -1.3], s: [2.6, 0.9, 0.02], rz: 0 }, { p: [0, 0.95, 1.3], s: [2.6, 0.9, 0.02], rz: 0 },
];
let glassMat: THREE.Material | null = null, paneGeo: THREE.BufferGeometry | null = null;
function glazing(): THREE.Group {
  glassMat ??= new THREE.MeshStandardMaterial({ color: 0xbfe6dc, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  paneGeo ??= new THREE.BoxGeometry(1, 1, 1);
  const g = new THREE.Group(); g.name = 'shed-glass';
  for (const q of PANES) { const m = new THREE.Mesh(paneGeo, glassMat); m.position.set(...q.p); m.scale.set(...q.s); m.rotation.z = q.rz; m.renderOrder = 2; g.add(m); }
  return g;
}
interface Beds { g: THREE.Group; sp: string; plants: { o: THREE.Object3D; s: number }[]; k: number }
type ShedB = { x: number; y: number; z: number; r: number; id: number; dead: boolean; rise: number; running: boolean; prog: number; status: string; recipe: Recipe | null; __beds?: Beds };
/** the shed's recipe (a species of THIS planet, factory/v9.ts registerGrowRecipes) grows in its beds as that plant:
 *  the live flora's own meshes (world/floraObject.ts), six seedlings sized to the glass that grow with the cycle and
 *  are cut back when it ends; an idle shed's beds lie bare */
FDEFS.shed.hooks = {
  placed: (b: ShedB, f: { render: { group: THREE.Object3D } }) => {
    const g = new THREE.Group(); g.name = 'shed-beds';
    g.position.set(b.x, b.y, b.z); g.rotation.y = -b.r * Math.PI / 2;
    g.add(glazing());
    f.render.group.add(g);
    b.__beds = { g, sp: '', plants: [], k: -1 };
  },
  tick: (b: ShedB) => {
    const st = b.__beds; if (!st || b.dead) return;
    const r = b.recipe, name = r && r.id.startsWith('grow:') && (b.running || b.status === 'working') ? r.name : st.sp && b.status === 'blocked' ? st.sp : '';
    if (name !== st.sp) {
      for (const p of st.plants) p.o.removeFromParent();
      st.plants = []; st.sp = name; st.k = -1;
      if (name) BEDS.forEach(([x, z], i) => {
        let o: THREE.Object3D;
        try { o = buildPlantObject(name, b.id * 7 + i, 'light'); } catch { return; }
        const h = (o.userData.plant as { height?: number } | undefined)?.height ?? 1;
        const s = Math.min(1, UNDER_GLASS / Math.max(0.05, h));
        o.position.set(x + Math.sin(i * 2.3) * 0.08, BED_Y, z + Math.cos(i * 1.7) * 0.06); o.rotation.y = i * 1.9;
        st.g.add(o); st.plants.push({ o, s });
      });
    }
    // seedlings at the cycle's start, full grown at its end (a blocked shed's crop stands ripe, waiting)
    const k = !st.plants.length ? 0 : b.running ? 0.25 + 0.75 * Math.min(1, b.prog) : 1;
    if (Math.abs(k - st.k) > 0.01) { st.k = k; const rise = Math.min(1, b.rise); for (const p of st.plants) p.o.scale.setScalar(Math.max(0.001, p.s * k * rise)); }
  },
  removed: (b: ShedB) => { b.__beds?.g.removeFromParent(); },
};
registerCyberLine();
