// DECO · the LIMBOPHOBIA item models (the user's own game, same author) as ODDWORLD set dressing. Its item defs
// (c_*.ts: their `model`) and its hand-detailed models (detail*.ts: `build`, or `add` laid over the def's model) are
// ported as they are, with their pixel textures (kit.ts, painted into the material library's atlas at 32 px/m or at
// item "icon density"); only what makes no sense on a frontier colony is left out (hotel minibar, fast food, toys,
// earth game, weapons, the Backrooms' lore). The G-buffer ink outlines them like everything else.
//
//   LP_KEYS                    every key in the deco library        lpInfo(key) -> { name, group, size [w, h, d] }
//   lpGeometry(key)            the model (cached; metres, resting on y = 0): position, normal, uv, color, aAtlas, aFx
//   lpMaterial()               the one material they all draw with (Lambert + gbuf, the atlas sampled per vertex rect)
//   LP_GROUPS[group]           keys by what they are: tool, hardware, scrap, cloth, med, lab, kitchen, food, personal,
//                              camp, store, paper, light, elec
import * as THREE from 'three';
import '../../gfx/mat';
import { ModelBuilder } from '../../limbo/gfx/modelBuilder';
import { registerAllTextures } from '../../gfx/mat/textures/index';
import { atlas } from '../../gfx/mat/atlas';
import { gbuf } from '../../gfx/gbuf';
import { allItemDefs, type ItemDef } from './item';
import './c_tools';
import './c_materials';
import './c_misc';
import './c_medical';
import './c_electronics';
import './c_containers';
import './c_craftParts';
import './c_zh_parts';
import './c_drink';
import './c_research';
import './c_literature';
import './c_seeds';
import './c_bags';
import './c_fill';
import { DETAIL, type Detail } from './detail1';
import { DETAIL3 } from './detail3';
import { DETAIL4 } from './detail4';
import { DETAIL5 } from './detail5';

/** the later art passes take over from the older entries for the same item (as in LIMBOPHOBIA's itemMeshes.ts) */
const D: Record<string, Detail> = Object.assign({}, DETAIL, DETAIL3, DETAIL4, DETAIL5);

export type LpGroup = 'tool' | 'hardware' | 'scrap' | 'cloth' | 'med' | 'lab' | 'kitchen' | 'food' | 'personal' | 'camp' | 'store' | 'paper' | 'light' | 'elec';
const G: Record<LpGroup, string> = {
  tool: 'hammer screwdriver saw wrench crowbar trowel scissors pliers multitool box_cutter bolt_cutters whetstone axe sledgehammer tape_measure soldering_iron multimeter crude_axe crude_hammer hand_drill tin_snips pipe_wrench glass_cutter hacksaw spirit_level shovel hoe shears can_opener chalk marker stapler build_kit tool_kit2 scrap_knife',
  hardware: 'nails screws duct_tape glue zip_ties wire fuse spring gear hinge spark_plug copper_pipe solder_spool brass_fittings epoxy_tin battery lightbulb relay_board electronics_scrap wiring_harness vacuum_tube jumper_cables rubber_hose padlock key_generic keyring',
  scrap: 'scrap_metal sheet_metal pipe glass_shard steel_plate chair_leg sharp_iron plank fluoro_tube car_battery soda_can_empty garbage_bag',
  cloth: 'rag rag_dirty bedsheet cloth denim_strips leather_strips towel_item blanket pillow_item sleeping_bag_item tarp cloth_strips thread needle sewing_kit rope down_liner',
  med: 'bandage bandage_dirty gauze cotton_balls disinfectant alcohol_wipes painkillers antibiotics vitamins cold_pills suture_needle splint adrenaline first_aid_kit tweezers forceps scalpel syringe poultice burn_gel butterfly_strips hemostatic_gauze elastic_wrap smelling_salts cough_syrup iron_tonic cold_pack silk_bandage herb_salve tincture_hush sleeping_pills hush_lozenges',
  lab: 'beaker sample_tissue sample_fluid sample_spores sample_residue tool_dart tool_pinger tool_lure tool_foam tool_filter tool_inhaler empty_jar tincture_bluecap incubator mite_spray calculator laptop timer spawn_bluecap grub_silk hen_down',
  kitchen: 'pot kettle frying_pan mug bowl knife_kitchen water_jug water_bottle empty_bottle canteen thermos bucket coffee_brewed tea_brewed hush_tea',
  food: 'salted_eggs potted_meat moon_cheese food_scraps soda_can juice_box energy_drink su_canned_coffee pallid_egg pickle_jar candy_bar chips pk_sunflower_seeds su_meat_pie feed_sack beer',
  personal: 'wallet toothbrush toothpaste soap toilet_paper sunscreen deck_of_cards dice marbles toy_rubber_duck toy_car wristwatch alarm_clock whistle headphones cassette_player camera_polaroid sticky_notes compass binoculars chlorine_tablets matches lighter',
  camp: 'firewood twigs charcoal tent_kit campfire_kit rain_collector_kit watering_can gas_can fertilizer compost seeds_carrot seeds_tomato seeds_cabbage seeds_lettuce seeds_strawberry seeds_cress seeds_cotton seeds_pepper seeds_mint trap_box_item trap_snare_item bait stone bone backpack_hiking backpack_crafted duffel_bag',
  store: 'kit_crate kit_table kit_chair kit_bed kit_planter kit_workbench iron_cube tool_roll toolbox_item fire_extinguisher bleach spray_paint plastic_bag briefcase',
  paper: 'notebook paper note journal newspaper novel blueprint_sheet blueprint_tube mag_carpentry mag_electrical mag_cooking mag_farming mag_firstaid mag_mechanics mag_tailoring mag_trapping mag_survival book_carpentry book_electrical book_firstaid book_farming book_cooking pen pencil',
  light: 'flashlight lantern candle glowstick torch signal_lantern',
  elec: 'radio_portable walkie_talkie power_bank',
};
export const LP_GROUPS = Object.fromEntries(Object.entries(G).map(([k, v]) => [k, v.split(' ')])) as Record<LpGroup, string[]>;
const GROUP_OF = new Map<string, LpGroup>();
for (const [g, ks] of Object.entries(LP_GROUPS) as [LpGroup, string[]][]) for (const k of ks) GROUP_OF.set(k, g);

const DEFS = new Map<string, ItemDef>(allItemDefs().map((d) => [d.key, d]));
/** every key that has a model here (a def's model or a detail build) and a group (the curated set) */
export const LP_KEYS: string[] = [...GROUP_OF.keys()].filter((k) => DEFS.get(k)?.model || D[k]?.build);

const geo = new Map<string, THREE.BufferGeometry | null>();
const nice = (k: string) => k.replace(/^(su|pk|pl|ml|lb|ht)_/, '').replace(/_item$/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** the item's model, cached (metres, resting on y = 0, its longest side along x or z as LIMBOPHOBIA laid it) */
export function lpGeometry(key: string): THREE.BufferGeometry | null {
  let g = geo.get(key);
  if (g !== undefined) return g;
  registerAllTextures();
  const d = DEFS.get(key), det = D[key];
  const mb = new ModelBuilder();
  mb.setFaceShading(false);
  try {
    if (det?.build) det.build(mb);
    else if (d?.model) d.model(mb);
    if (det?.add && !mb.isEmpty) { const g0 = mb.build(); g0.computeBoundingBox(); det.add(mb, g0.boundingBox!.clone()); g0.dispose(); }
    g = mb.isEmpty ? null : mb.build();
  } catch (e) { console.warn('deco item', key, e); g = null; }
  if (g) {
    // rest it on y = 0 (a few detail builds dip a millimetre under) and drop what the deco shader does not read
    g.computeBoundingBox();
    const y0 = g.boundingBox!.min.y;
    if (Math.abs(y0) > 1e-4) g.translate(0, -y0, 0);
    g.deleteAttribute('aHd');
    g.computeBoundingBox(); g.computeBoundingSphere();
  }
  geo.set(key, g);
  return g;
}

export interface LpInfo { key: string; name: string; group: LpGroup; size: [number, number, number]; /** the footprint centre (x, z) */ off: [number, number] }
const infos = new Map<string, LpInfo>();
export function lpInfo(key: string): LpInfo | null {
  let i = infos.get(key);
  if (i) return i;
  const g = lpGeometry(key), grp = GROUP_OF.get(key);
  if (!g || !grp) return null;
  const b = g.boundingBox!;
  i = { key, name: (DEFS.get(key)?.name as string) || nice(key), group: grp, size: [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], off: [(b.max.x + b.min.x) / 2, (b.max.z + b.min.z) / 2] };
  infos.set(key, i);
  return i;
}

// ------------------------------------------------------------------ the material
const VERT_PARS = 'attribute vec4 aAtlas;\nattribute vec2 aFx;\nvarying vec4 vAtlas;\nvarying float vEmis;\n';
const FRAG_PARS = 'uniform float uAtlasSize;\nvarying vec4 vAtlas;\nvarying float vEmis;\n';
/** LIMBOPHOBIA's atlas lookup (its worldMaterial's FRAG_MAP): the uv wraps inside the texture's rect, texel-snapped */
const FRAG_MAP = /* glsl */`
#ifdef USE_MAP
  vec2 texPx = max(vAtlas.zw * uAtlasSize, vec2(1.0));
#ifdef DECO_CLAMP
  vec2 tuv = clamp(vMapUv, 0.0, 0.9999) * texPx;
  vec2 fuv = (floor(tuv) + 0.5) / texPx;
  vec2 auv = vAtlas.xy + fuv * vAtlas.zw;
#else
  vec2 tuv = fract(vMapUv) * texPx;
  vec2 fuv = (floor(tuv) + 0.5) / texPx;
  vec2 auv = vAtlas.xy + vec2(fuv.x, 1.0 - fuv.y) * vAtlas.zw;
#endif
  diffuseColor *= texture2D(map, auv);
#endif
`;
/** a Lambert that samples a packed atlas per vertex rect (aAtlas: u0, v0, du, dv) and glows by aFx.x, gbuf'd.
 *  clamp: the rect holds one whole texture (a .glb's own, packed by ph.ts) instead of a tiling one */
export function atlasMaterial(map: THREE.Texture, size: number, clamp = false): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true });
  const uSize = { value: size };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uAtlasSize = uSize;
    sh.vertexShader = VERT_PARS + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vAtlas = aAtlas;\n  vEmis = aFx.x;');
    sh.fragmentShader = (clamp ? '#define DECO_CLAMP\n' : '') + FRAG_PARS + sh.fragmentShader
      .replace('#include <map_fragment>', FRAG_MAP)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vEmis * 1.4;');
  };
  m.customProgramCacheKey = () => 'deco-atlas' + (clamp ? '-c' : '');
  m.userData.gloss = 0.2;
  return gbuf(m, 1);
}

let mat: THREE.MeshLambertMaterial | null = null;
/** the shared material of every LIMBOPHOBIA deco item (the material library's atlas) */
export function lpMaterial(): THREE.MeshLambertMaterial {
  if (mat) return mat;
  registerAllTextures();
  const A = atlas();
  mat = atlasMaterial(A.texture, A.size);
  return mat;
}
