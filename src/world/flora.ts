// Flora: plant instances on the region (food for herbivores, life force for the Veyr), grown as real 3D plants
// everywhere the play camera can see (the painted sprites only past the far range, about 120 m and more), over a
// dense layer of 3D ground cover (grass tussocks, sedges, meadow flowers, clover, young ferns, mushrooms) with
// pebble, litter and twig decals.
//
// Each species is grown (plantStyle) into a few variant structures; each structure is rasterised into the sprite
// atlas (the far cards) and meshed (floraMesh) three times with hi-res painted leaves, fronds, blades and bark
// (floraTex): the full hero mesh (near), the light mesh (mid range) and the low mesh (a few hundred triangles: the
// scaffold, solid foliage masses, the main leaves, fronds and caps) that carries the plant out to the far range.
// Instances are sorted into 4 m chunks per draw (floraBatch) and only chunks in view and in a draw's LOD range are
// drawn; each plant switches LOD whole at its own distance. Everything moves in the shared wind field and in a
// physical spring field (floraField): what walks through pushes the growth aside, heavy things trample it flat for
// a while, blasts whip it about.
//
// PUBLIC API (other systems):
//   x, z, sp, bio, n, species, near(), eat(), tick(), reseat(), shade        simulation (unchanged)
//   push(x, z, r, s)      hold growth aside this frame (call every frame while something is there): r metres,
//                         s 0.3 brush past .. 1 heavy (tramples above ~0.45). setPush(list) does this for a list.
//   impulse(x, z, r, s)   one-off outward kick (explosions, impacts): s 0.5 gust .. 3 blast (flattens above ~0.8)
//   trampledAt(x, z)      0..1 how flattened the growth is
//   setGraft(i, k, fac)   modified look (steel sheath climbing from the root, veins in faction colour 0 Veyr..3)
//   setDissolve(i, k)     absorbed plant dissolves in sparks; setGrow(i, k) sown plants grow in
//   setTint(i, rgb, k)    generic per-plant colour hook (0 off .. 1 full), e.g. poisoned, highlighted
//   addPlant(kind, seed, x, z) -> index (spare slots), remove(i)
//   setFruit(i, k)        ripe fruit on a plant, 0 none .. 1 full (eco.ts drives it): faceted fruit or pods hang
//                         in the crown, scaled by k; fruitNear(x, z, r) -> plant index or -1, eatFruit(i) -> food
//                         (both routed to fruitSrc, the ecosystem, when it is attached)
import * as THREE from 'three';
import { Region } from './region';
import { makeFlora, buildFloraAtlas, schemeFor, type PlantSpecies, type FloraAtlas } from './plantArt';
import { RAMPS } from '../art/palette';
import type { GroundKind } from './groundArt';
import { albedo } from './albedo';
import { B } from './blockTex';
import { Rand, hash01 } from '../core/rand';
import { VEYR, RIVALS } from './palette';
import { FloraTex } from './floraTex';
import { meshPlant, meshBarrel, meshCrystal, meshGround, bladeSetOf, type GroundForm, type PlantGeo } from './floraMesh';
import { HERO, fruitGeometry, fruitFormOf, FRUIT_TOP } from './floraHero';
import type { V3 } from './plantStyle';
import { FloraField } from './floraField';
import { Batch, CH } from './floraBatch';
import { plant3dMaterial, cardMaterial, STATE_W } from './floraGL';
import { settings, onSettings, type Quality } from '../settings';
import { daylight } from '../game/daylight';
import { gbuf } from '../gfx/gbuf';
import { rampFor, rampNamed } from './pixelKit';
import { registerLiveFlora } from './floraObject';
import { floraFamily, glbPlantGeo, onFloraFamily } from './floraGlb';
import { FloraNight, GLOW_K, glowHue, nightLink, type NightPlant } from './floraNight';
import { canopy } from '../gfx/canopy';

/** spare instance slots for plants sown during play */
const SPARE = 320;
/** sqrt-based length (Math.hypot is several times slower in the hot loops) */
const hyp = (a: number, b: number, c = 0) => Math.sqrt(a * a + b * b + c * c);
/** wind strength by biome: open steppe and savanna are windy, the jungle floor is still */
const WIND: Partial<Record<string, number>> = { meadow: 1, jungle: 0.55, savanna: 1.15, marsh: 0.8, highland: 1.2, tundra: 1.25, desert: 1.05, crystal: 0.9, ashland: 0.9, coast: 1.2 };
const STIFF: Partial<Record<GroundKind, number>> = { grass: 1.2, tall: 1.45, dry: 1.1, sedge: 1.0, flower: 1.0, fern: 0.6, clover: 0.2, mush: 0.05, pebble: 0, litter: 0, twig: 0 };
/** ground cover kinds grown in 3D near the camera, and how many variants each has */
const GROUND3D: Partial<Record<GroundKind, [GroundForm, number]>> = { grass: ['grass', 4], tall: ['tall', 3], dry: ['dry', 3], sedge: ['sedge', 3], clover: ['clover', 3], flower: ['flower', 4], fern: ['fern', 3], mush: ['mush', 3] };
/** how a plant kind bends: wind flex, push response */
const BENDS: Record<string, [number, number]> = {
  tuft: [0.5, 1], reed: [0.4, 0.8], fern: [0.26, 0.7], shrub: [0.12, 0.35], broadleaf: [0.028, 0.03], umbrella: [0.03, 0.03], palm: [0.06, 0.04], weeper: [0.04, 0.04],
  spike: [0.3, 0.75], rosette: [0.05, 0.2], coral: [0.06, 0.3], fungus: [0.02, 0.15], bulb: [0.3, 0.7], barrel: [0.0, 0.02], crystalbloom: [0.0, 0.0], lily: [0.05, 0.2], eyeflower: [0.25, 0.7], fiddle: [0.22, 0.6],
  snaptrap: [0.05, 0.3], pitcher: [0.03, 0.2], sundew: [0.02, 0.15], sail: [0.05, 0.12], lure: [0.2, 0.5], bloom: [0.3, 0.75], crust: [0, 0.05],
};
/**
 * LOD ranges per quality tier (camera distance, metres). Every plant is a real 3D mesh out to the far range: the full
 * mesh to big[0], the light mesh to big[1], the low mesh to big[2], its painted card only beyond (small: plants under
 * about 1.5 m). Low quality skips the light mesh: the low mesh from the near range on. Ground cover: grass tussocks
 * are 3D to gnd and cards beyond (thinned to every keep-th); flowers, clover, ferns and mushrooms are full 3D to
 * gfl[0], their low mesh to gfl[1], cards beyond. fringe: the crowns' leaf-card fringe (high only). Each plant
 * switches whole at its own distance (a hard per-instance cut).
 */
type R3 = [number, number, number];
interface LodSet { big: R3; small: R3; gnd: number; gfl: [number, number]; keep: number; fringe: boolean }
const LODS: Record<Quality, LodSet> = {
  high: { big: [26, 62, 150], small: [18, 44, 128], gnd: 44, gfl: [30, 110], keep: 1, fringe: true },
  // medium (POLISH v8): the far switch pulled in (still past everything the default zoom shows, ~62 m; only the most
  // zoomed-out view reaches it), small plants and herbs sooner (they are a few pixels there)
  medium: { big: [14, 34, 112], small: [11, 26, 92], gnd: 26, gfl: [18, 72], keep: 1, fringe: false },
  low: { big: [9, 9, 120], small: [8, 8, 105], gnd: 12, gfl: [9, 70], keep: 2, fringe: false },
};
/** plants shorter than this use the small LOD ranges */
const SMALL_H = 1.25;
/** ground cover that stays 3D out to the far range (a low mesh beyond the full one); grass goes to cards */
const GROUND_LOW = new Set<GroundForm>(['flower', 'fern', 'mush', 'clover']);
/** LOD categories: plants big / small, ground grass / ground herbs */
const enum Cat { BIG = 0, SMALL = 1, GRASS = 2, HERB = 3 }
/** one draw: a batch shown over LODs lo..hi of its category */
interface Span { b: Batch; cat: Cat; lo: number; hi: number; band: THREE.IUniform; ri: number; keep: boolean }
/** a camera-distance range and this frame's chunk list for it */
interface Rng { a: number; b: number; list: Int32Array; n: number; sig: number }

const I3D: [string, number, number][] = [['iA', 4, 0], ['iB', 4, 4]];
const ICARD: [string, number, number][] = [['cA', 4, 0], ['cB', 4, 4], ['cR', 4, 8], ['cC', 4, 12]];

/** the least of a plant grazing leaves: a nub it grows back from (the shader hides a plant below 0.02) */
export const NUB = 0.03;
export class Flora {
  readonly species: PlantSpecies[];
  /** the painted sprites (far LOD, ground decals) */
  readonly atlas: FloraAtlas;
  /** the hi-res 3D textures */
  readonly tex: FloraTex;
  /** the physical push / trample field */
  readonly field: FloraField;
  n = 0;
  x!: Float32Array; z!: Float32Array; sp!: Uint8Array; bio!: Float32Array;
  /** spatial hash: cell (4 m) -> plant indices */
  private cells = new Map<number, number[]>();
  /** far-LOD plant cards and ground-cover cards (kept for compatibility) */
  readonly mesh: THREE.Mesh;
  readonly detail: THREE.Mesh;
  readonly U: Record<string, THREE.IUniform>;
  private recovering = new Set<number>();
  shade!: Float32Array;
  readonly group = new THREE.Group();
  /** per-species, per-variant 3D draws (one per distinct mesh: a span of LODs) */
  private p3d: Batch[][][] = [];
  private pGeo: PlantGeo[][][] = [];
  private pCards!: Batch;
  private g3d: Batch[] = [];
  private spans: Span[] = [];
  private rngs: Rng[] = []; private rFar = 0; private rGFar = 0;
  private gFar!: Batch; private gAlways!: Batch;
  private all: Batch[] = [];
  private nc: number;
  private chunkY: Float32Array;
  private state: Uint8Array; private stateTex: THREE.DataTexture; private stateRows = [1e9, -1]; private stateUp = false;
  private variants = 4;
  private lastT = -1;
  readonly stats = { gen: 0, tris3d: 0, batches: 0, drawn: 0, inst3d: 0, tAtlas: 0, tPlace: 0, tPlants: 0, tGround: 0, tMesh: 0 };
  private frustum = new THREE.Frustum(); private pm = new THREE.Matrix4();

  constructor(readonly region: Region, moss: THREE.Texture, vis: THREE.Texture) {
    const t0 = performance.now();
    const pal = region.pal, N = region.N;
    this.species = makeFlora(pal, region.biome.key, region.seed);
    this.atlas = buildFloraAtlas(this.species, pal, region.seed, this.variants, region.biome.key);
    this.stats.tAtlas = performance.now() - t0;
    this.tex = new FloraTex(region.seed);
    this.field = new FloraField(N);
    this.nc = Math.ceil(N / CH);
    this.chunkY = new Float32Array(this.nc * this.nc * 2);
    for (let c = 0; c < this.nc * this.nc; c++) { this.chunkY[c * 2] = 1e9; this.chunkY[c * 2 + 1] = -1e9; }
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const c = Math.floor(z / CH) * this.nc + Math.floor(x / CH), h = region.h[z * N + x];
      this.chunkY[c * 2] = Math.min(this.chunkY[c * 2], h); this.chunkY[c * 2 + 1] = Math.max(this.chunkY[c * 2 + 1], h);
    }
    this.U = {
      uTime: { value: 0 }, uN: { value: N }, uLean: { value: 0.42 }, uHComp: { value: 1.08 },
      uCamRight: { value: new THREE.Vector3(1, 0, 0) }, uCamBack: { value: new THREE.Vector3(0, 0, 1) }, uCamPos: { value: new THREE.Vector3(0, 50, 0) },
      // the cards' fade-in ranges (set by setQuality: big plants, small plants, grass, ground herbs; each 3D draw has its
      // own LOD band) and the crowns' leaf-card fringe (high quality)
      uLod: { value: new THREE.Vector2() }, uLodS: { value: new THREE.Vector2() }, uLodGr: { value: new THREE.Vector2() }, uLodGr2: { value: new THREE.Vector2() },
      uFringe: { value: 1 },
      uMoss: { value: moss }, uVis: { value: vis }, uDark: { value: new THREE.Color(0x07080c) },
      uField: { value: this.field.tex }, uBark: { value: this.tex.bark },
      uFocus: { value: new THREE.Vector3() }, uCut: { value: new THREE.Vector4(0, 2.2, 3.4, 0) }, uDay: { value: 1 },
      uSeasonA: { value: new THREE.Vector4(0, 0, 0, 0) }, uSeasonB: { value: new THREE.Vector4(0, 0, 0, 0) },
      uAutumn: { value: [rampNamed('rust')[4], rampNamed('ochre')[5], rampNamed('coral')[4], rampNamed('plum')[3]].map((c) => new THREE.Color(albedo(c, 'ground'))) },
      uWindDir: { value: new THREE.Vector2(Math.cos(region.seed * 1.7), Math.sin(region.seed * 1.7)) }, uWind: { value: WIND[region.biome.key] ?? 1 },
      uGraftCol: { value: [VEYR.vein, ...RIVALS.map((r) => r.vein)].slice(0, 4).map((c) => new THREE.Color(c)) },
      // meadow flower tints: the world's accent ramps and a pale one (not every bloom hue at full strength)
      // (look3: at a flower's real albedo, converted to linear once)
      uBloom: { value: bloomTints(pal, region.biome.key).map((c) => new THREE.Color(albedo(c, 'plant')).multiplyScalar(0.8)) },
      // night: the biome's glow colour, lit in growth something walks through (floraNight)
      uNightGlow: nightLink(region).uNightGlow, uGlowPool: nightLink(region).uGlowPool, uNightK: nightLink(region).uNightK,
    };
    let tq = performance.now();
    const { inst, det } = this.place();
    this.stats.tPlace = performance.now() - tq; tq = performance.now();
    const cap = inst.length + SPARE;
    // per-plant state (2 texels each)
    const rows = Math.ceil((cap * 3) / STATE_W);
    this.state = new Uint8Array(STATE_W * rows * 4);
    for (let i = 0; i < this.n; i++) { this.state[i * 12] = 255; this.state[i * 12 + 3] = 255; }
    this.stateTex = new THREE.DataTexture(this.state, STATE_W, rows, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.stateTex.magFilter = this.stateTex.minFilter = THREE.NearestFilter; this.stateTex.generateMipmaps = false; this.stateTex.flipY = false;
    this.stateTex.needsUpdate = true; this.stateTex.onUpdate = () => { this.stateUp = true; };
    this.U.uState = { value: this.stateTex };
    const grow = <T extends Float32Array | Uint8Array>(a: T, b: T) => { b.set(a); return b; };
    this.x = grow(this.x, new Float32Array(cap)); this.z = grow(this.z, new Float32Array(cap));
    this.sp = grow(this.sp, new Uint8Array(cap)); this.bio = grow(this.bio, new Float32Array(cap));
    this.pvar = new Uint8Array(cap); this.pseed = new Float32Array(cap);
    this.buildPlants(inst);
    this.paintCanopy();
    for (let i = 0; i < this.n; i++) this.trapCheck(i);
    this.stats.tPlants = performance.now() - tq; tq = performance.now();
    this.buildGround(det);
    this.stats.tGround = performance.now() - tq;
    this.mesh = this.pCards.mesh; this.detail = this.gFar.mesh;
    this.tex.finish();
    for (const b of this.all) this.group.add(b.mesh);
    this.night = this.makeNight(inst, vis);
    if (this.night.motes) this.group.add(this.night.motes);
    this.stats.batches = this.all.length;
    this.setQuality(settings.quality);
    this.offSettings = onSettings((st, ch) => { if (ch.includes('quality')) this.setQuality(st.quality); });
    this.stats.gen = performance.now() - t0;
    registerLiveFlora(this);
    // species whose Blender family lands later swap onto it
    this.offFam = onFloraFamily((name) => this.glbSwap(name));
  }
  /** the canopy map for the sun flecks (gfx/canopy.ts): where the crowns of the trees and the big shrubs hang, and
   *  the height of their underside (the ground under the stem plus the lower part of the crown; where crowns overlap,
   *  the highest, so the understory under a tree is in its leaf shade too) */
  private canopyTex: THREE.DataTexture | null = null;
  /** plants came, went or grew since the map was painted (it is painted again a few seconds on, update) */
  private canopyDirty = false; private canopyT = 0;
  private paintCanopy() {
    const N = this.region.N, R = this.region;
    const y = new Float32Array(N * N).fill(-1e4), c = new Float32Array(N * N);
    for (let i = 0; i < this.n; i++) {
      const s = this.species[this.sp[i]];
      if (!s || !(s.tree || s.hmax >= 1.5) || this.bio[i] <= 0.05) continue;
      const cr = this.crown(i);
      if (cr.r < 0.6 || cr.h < 1.3) continue;
      const x0 = this.x[i], z0 = this.z[i], r = cr.r * 0.9, yb = R.heightAt(x0, z0) + cr.h * (s.tree ? 0.45 : 0.3);
      for (let z = Math.max(0, Math.floor(z0 - r)); z <= Math.min(N - 1, Math.ceil(z0 + r)); z++) for (let x = Math.max(0, Math.floor(x0 - r)); x <= Math.min(N - 1, Math.ceil(x0 + r)); x++) {
        const d = Math.hypot(x + 0.5 - x0, z + 0.5 - z0) / r;
        if (d >= 1) continue;
        const k = z * N + x, cv = Math.min(1, (1 - d) * 3);
        c[k] = Math.max(c[k], cv); y[k] = Math.max(y[k], yb);
      }
    }
    const h = new Uint16Array(N * N * 2);
    for (let k = 0; k < N * N; k++) { h[k * 2] = THREE.DataUtils.toHalfFloat(c[k] > 0 ? y[k] * c[k] : 0); h[k * 2 + 1] = THREE.DataUtils.toHalfFloat(c[k]); }
    this.canopyTex?.dispose();
    const t = (this.canopyTex = new THREE.DataTexture(h, N, N, THREE.RGFormat, THREE.HalfFloatType));
    t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = false; t.needsUpdate = true;
    canopy.tex = t; canopy.N = N;
  }
  /** the night's light beside the plants: glow pools on the ground, spore motes, footfall glow (floraNight) */
  readonly night: FloraNight;
  private makeNight(inst: number[][], vis: THREE.Texture): FloraNight {
    const plants: NightPlant[] = [], col = this.species.map((s) => glowHue(s.glowRamp));
    for (const p of inst) {
      // only the real lanterns throw light on the ground and loose motes (ferns' faint hearts, the traps' veins and
      // the blooms' hearts do not: under a jungle of them the whole floor would glow)
      const s = this.species[p[3]], k = GLOW_K[s.arch] ?? 0;
      if (k < 0.6) continue;
      const pg = this.pGeo[p[3]]?.[p[4] % this.variants]?.[0];
      plants.push({ x: p[0], y: p[1], z: p[2], k, r: pg ? Math.min(3, pg.R) : 0.5, h: pg ? pg.H : s.hmax, col: col[p[3]] });
    }
    const glowR = this.species.find((s) => (GLOW_K[s.arch] ?? 0) > 0.5) ?? this.species[0];
    return new FloraNight(this.region, this.region.N, vis, this.field.tex, glowHue(glowR.glowRamp), plants);
  }
  /** the built mesh of species si, variant v, LOD lod (0 full, 1 light, 2 low; a coarser LOD that saved little is the
   *  finer one's mesh): shared with standalone plants (floraObject) */
  plantGeo(si: number, v: number, lod: number): PlantGeo | null { return this.pGeo[si]?.[v]?.[lod] ?? null; }
  /** V9: plant i's crown as it stands: radius over the ground and height (m), from its variant's mesh at its instance
   *  scale and growth (factory flatten clears the crowns that would hang over a placed crate or machine) */
  crown(i: number): { r: number; h: number } {
    const g = this.pGeo[this.sp[i]]?.[this.pvar[i]]?.[0];
    if (!g || i < 0 || i >= this.n) return { r: 0, h: 0 };
    const k = (0.9 + hash01(i, this.pseed[i], 43) * 0.2) * Math.max(0.3, this.state[i * 12 + 3] / 255);
    return { r: g.R * k, h: g.H * k };
  }

  // ---------------------------------------------------------------- placement (where everything grows)
  private place() {
    const R = this.region, N = R.N, r = new Rand(R.seed ^ 0xf1), bi = R.biome, sp = this.species, nz = R.noise;
    const inst: number[][] = [], det: number[][] = [];
    const treeAt: number[][] = [];
    const L = R.landing;
    const totalW = sp.reduce((s, p) => s + p.weight, 0);
    // habitats: river banks and shores (riparian), wet low flats and deltas (marsh), high slopes up to the snow line
    // (alpine), hot-spring crusts (from the geology, when it has marked them: region.geo alpha >= 128)
    const snowLine = 8 + bi.temp * 26, geo = (R as unknown as { geo?: Uint8Array }).geo;
    const RIP: Partial<Record<string, number>> = { weeper: 2.6, reed: 2.4, palm: 1.4, fern: 1.3, lily: 1, bloom: 1, fungus: 1.2, snaptrap: 0.8, pitcher: 0.8 };
    const DRY: Partial<Record<string, number>> = { barrel: 0.1, sail: 0.3, umbrella: 0.45, crystalbloom: 0.5, rosette: 0.6 };
    const MARSH: Partial<Record<string, number>> = { snaptrap: 3, pitcher: 3, sundew: 3.2, reed: 1.6, lily: 1.2, bloom: 0.5 };
    const ALP: Partial<Record<string, number>> = { tuft: 1.5, rosette: 2.2, bloom: 1.7, shrub: 1.1, sundew: 1.2, fern: 0.9, fungus: 0.6, spike: 1.1 };
    const habitat = (p: PlantSpecies, i: number, x: number, z: number) => {
      const h = R.h[i], damp = R.damp[i];
      let k = 1 + (RIP[p.arch] ?? 0) * damp - (1 - (DRY[p.arch] ?? 1)) * damp;
      const marsh = Math.min(1, Math.max(0, (R.wet[i] - 0.62) * 3)) * Math.min(1, Math.max(0, 1 - (h - R.water) / 0.9));
      k *= 1 + (MARSH[p.arch] ?? 0) * marsh;
      const alp = Math.min(1, Math.max(0, (h - (snowLine - 10)) / 10)), snow = Math.min(1, Math.max(0, (h - snowLine) / 5));
      if (alp > 0) k *= p.tree ? 1 - alp * 0.85 : 1 + ((ALP[p.arch] ?? 0.4) - 1) * alp;
      if (snow > 0) k *= 1 - snow * (p.arch === 'tuft' || p.arch === 'rosette' ? 0.7 : 0.97);
      const xa = Math.max(0, x - 1), xb = Math.min(N - 1, x + 1), za = Math.max(0, z - 1), zb = Math.min(N - 1, z + 1);
      const slope = Math.min(1, Math.max(0, (Math.abs(R.h[z * N + xb] - R.h[z * N + xa]) + Math.abs(R.h[zb * N + x] - R.h[za * N + x]) - 0.5) / 1.4));
      return k * (1 - slope * (p.tree ? 0.75 : 0.3));
    };
    const crustI = sp.findIndex((p) => p.arch === 'crust');
    // clearings around rock formations: thin soil, no trees, low growth only
    const rocky = new Float32Array(N * N);
    for (const p of R.rocks) {
      if (p.kind === 'pebble' || p.kind === 'river' || p.kind === 'log' || p.kind === 'stump') continue;
      const rr = Math.max(p.sx, p.sz) * (p.kind === 'arch' ? 1.2 : 1), ext = Math.ceil(rr + 5);
      for (let z = Math.floor(p.z) - ext; z <= Math.floor(p.z) + ext; z++) for (let x = Math.floor(p.x) - ext; x <= Math.floor(p.x) + ext; x++) {
        if (!R.inside(x, z)) continue;
        const d = hyp(x + 0.5 - p.x, z + 0.5 - p.z) - rr, i = z * N + x;
        rocky[i] = Math.max(rocky[i], Math.min(1, 1 - d / 5));
      }
    }
    // fallen logs and stumps keep a little space around them so they read on the forest floor
    for (const p of R.rocks) {
      if (p.kind !== 'log' && p.kind !== 'stump') continue;
      const c = Math.cos(p.yaw), s2 = Math.sin(p.yaw), half = p.kind === 'log' ? p.sx : 0, ext = Math.ceil(half + 2);
      for (let z = Math.floor(p.z) - ext; z <= Math.floor(p.z) + ext; z++) for (let x = Math.floor(p.x) - ext; x <= Math.floor(p.x) + ext; x++) {
        if (!R.inside(x, z)) continue;
        const dx = x + 0.5 - p.x, dz = z + 0.5 - p.z, u = Math.max(-half, Math.min(half, dx * c + dz * s2));
        const d = hyp(dx - u * c, dz - u * s2) - p.sy;
        if (d < 1.6) rocky[z * N + x] = Math.max(rocky[z * N + x], 0.85);
      }
    }
    // the forest floor: ferns and fungi thrive in the shade; bushes crowd the woodland edges and thin out inside
    const under = new Set(['fern', 'fungus', 'fiddle', 'eyeflower']), edge = new Set(['shrub', 'bulb', 'coral']);
    const dryLand = bi.key === 'savanna' || bi.key === 'desert';
    // shore plants: water within three cells along the axes
    const wet = new Uint8Array(N * N), nearW = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) wet[i] = R.h[i] < R.water || (R.riverY[i] > 0 && R.h[i] < R.riverY[i] - 0.05) ? 1 : 0;
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      let near = 0;
      for (let d = 1; d <= 3 && !near; d++) near = (x + d < N && wet[z * N + x + d]) || (x - d >= 0 && wet[z * N + x - d]) || (z + d < N && wet[(z + d) * N + x]) || (z - d >= 0 && wet[(z - d) * N + x]) ? 1 : 0;
      nearW[z * N + x] = near;
    }
    // keep-off ground: ore seams and outcrops (a deposit's radius and 1.5 m round it: the nodes and the miners stand
    // there), the feet of cave mouths and rock overhangs (the dark under them reads, and dens and roosts go there)
    const keep = new Uint8Array(N * N);
    const keepDisc = (cx: number, cz: number, rad: number) => {
      for (let z = Math.floor(cz - rad); z <= Math.ceil(cz + rad); z++) for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x++) if (R.inside(x, z) && hyp(x + 0.5 - cx, z + 0.5 - cz) < rad) keep[z * N + x] = 1;
    };
    for (const d of R.deposits) keepDisc(d.x, d.z, d.r + 1.5);
    const G = R as unknown as { caves?: { x: number; z: number; dir: [number, number]; r: number }[]; overhangs?: { x: number; z: number; dir: [number, number] }[] };
    for (const c of G.caves ?? []) { keepDisc(c.x, c.z, c.r + 1); keepDisc(c.x + c.dir[0] * (c.r + 0.8), c.z + c.dir[1] * (c.r + 0.8), c.r + 0.6); }
    for (const o of G.overhangs ?? []) { keepDisc(o.x, o.z, 1.5); keepDisc(o.x + o.dir[0] * 1.2, o.z + o.dir[1] * 1.2, 1.1); }
    // ground cover sprites by kind (flowers by bloom colour)
    const kinds = new Map<GroundKind, number[]>(), flowers: number[][] = [];
    this.atlas.detailInfo.forEach((g, i) => { let l = kinds.get(g.kind); if (!l) kinds.set(g.kind, (l = [])); l.push(i); if (g.kind === 'flower') (flowers[g.tint] ??= []).push(i); });
    const pick = (k: GroundKind) => { const l = kinds.get(k); return l ? l[r.int(0, l.length - 1)] : -1; };
    // look3: calmer ground: the scatter thinned by kind (dead leaves, twigs and flowers the most) by a hash of the
    // spot, so the rng's sequence and with it every plant's place stay as they were
    const THIN: Partial<Record<GroundKind, number>> = { litter: 0.3, twig: 0.35, flower: 0.35, pebble: 0.6, clover: 0.5, mush: 0.5, fern: 0.65, grass: 0.75, tall: 0.7, dry: 0.7, sedge: 0.7 };
    const keepK = this.atlas.detailInfo.map((g) => THIN[g.kind] ?? 1);
    const putD = (k: number, dx: number, dz: number, y?: number) => { if (k >= 0 && hash01(Math.floor(dx * 64), Math.floor(dz * 64), 0x7d3) < keepK[k]) det.push([dx, y ?? R.heightAt(dx, dz), dz, k]); };
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const i = z * N + x, f = R.fert[i], w = R.wet[i], h = R.h[i];
      const dl = hyp(x + 0.5 - L.x, z + 0.5 - L.z);
      // the pod pushes the plants aside itself: only a small gap right under it
      if (dl < 2.5) continue;
      // and it came down hard: a clearing of flattened growth round it, low cover only near the pod, the bushes and
      // trees coming back over the next few metres (the jungle stood right up to the hull and the base never read)
      const clr = Math.min(1, Math.max(0, (dl - 4.5) / 7));
      if (R.solid[i]) continue;
      const ry = R.riverY[i], inRiver = ry > 0 && h < ry + 0.05;
      const water = h < R.water || inRiver, surf = inRiver ? ry : R.water;
      if (R.b[i] === B.SOIL && !water && r.chance(0.85)) continue;
      const depth = surf - h, fo = R.forest[i], rk = rocky[i];
      // ground cover: dense tussocks in the meadows, clover and flower patches, litter and ferns under trees,
      // sedges in damp margins, pebbles on stony ground
      // glades: open ground between the stands (only grass tufts and low herbs there), so clumps and clearings read
      const glade = Math.min(1, Math.max(0, (nz.n2(x * 0.045 - 71.3, z * 0.045 + 19.7) - 0.02) * 4.5)) * (1 - Math.min(1, fo * 1.6));
      if (!water) {
        const bk = R.b[i], lush = Math.min(1.4, f * bi.flora), patch = (nz.n2(x * 0.09, z * 0.09) + 1) * 0.5, damp = R.damp[i];
        // the dry plains' straw grows in stands: clumps of tussocks with bare ground between them, not an even stipple
        const stand = dryLand ? Math.min(1, Math.max(0, (nz.n2(x * 0.19 + 140, z * 0.19 - 60) - 0.06) * 2.6)) : 1;
        const clumps = (base: number) => Math.floor(stand * (base + lush * (0.7 + patch * 1.6)) + hash01(x, z, 3) * stand * 0.9) + (stand < 0.05 && r.chance(0.03) ? 1 : 0);
        let nG = 0, nTall = 0, nDry = 0, nClover = 0, nFl = 0, nFern = 0, nMush = 0, nLit = 0, nSedge = 0, nPeb = 0;
        if (bk === B.GRASS || bk === B.CLAY) {
          nG = dryLand ? clumps(0.3) : Math.floor(0.3 + lush * (0.6 + patch * patch * 3.4) * (1 - glade * 0.45) + hash01(x, z, 3) * 1.1);
          if (patch > 0.62 && glade < 0.3 && r.chance(dryLand ? 0.3 * stand : 0.7)) nTall = r.int(1, 2);
          if (nz.n2(x * 0.16 + 30, z * 0.16) > (glade > 0.4 ? 0.15 : 0.42)) nClover = r.int(1, 2);
          // glades are flowering lawns (patches of one bloom), so a clearing reads from above as well as by its edge
          nFl = nz.n2(x * 0.11 + 50, z * 0.11 - 20) > (glade > 0.4 ? 0.1 : 0.38) ? r.int(1, 3) : r.chance(0.04) ? 1 : 0;
          if (fo > 0.25 && r.chance(fo * 0.5)) nFern = 1;
        } else if (bk === B.DRY) {
          nDry = dryLand ? clumps(0.4) : Math.floor(0.3 + lush * (0.5 + patch * patch * 2.6) + hash01(x, z, 3) * 1.1);
          nG = r.chance(dryLand ? 0.12 * stand : 0.25) ? 1 : 0;
          nFl = nz.n2(x * 0.11 + 50, z * 0.11 - 20) > 0.5 ? 1 : 0;
        } else if (bk === B.LITTER) {
          // the forest floor's own growth: ferns in colonies, toadstools in the damp, leaf drifts and fallen sticks
          const colony = nz.n2(x * 0.14 + 70, z * 0.14 - 35);
          nLit = r.chance(0.7) ? 1 : 0; nG = r.chance(0.35) ? 1 : 0; nFern = colony > 0.3 ? 1 + (r.chance(0.5) ? 1 : 0) : r.chance(0.18) ? 1 : 0;
          nMush = r.chance(0.06 + damp * 0.12) ? 1 + (r.chance(0.3) ? 1 : 0) : 0;
          if (r.chance(0.2)) nLit++;
          if (r.chance(0.22)) putD(pick('twig'), x + r.next(), z + r.next());
        } else if (bk === B.SAND || bk === B.GRAVEL || bk === B.MUD) {
          if (damp > 0.3 && r.chance(0.55 * damp + (bk === B.MUD ? 0.3 : 0))) nSedge = 1;
          if (r.chance(0.12)) nPeb = 1;
          if (bk === B.MUD && r.chance(0.5)) nG = 1;
        } else if (bk === B.ROCK || bk === B.BASALT) { if (r.chance(0.25)) nPeb = 1; if (r.chance(0.3)) nG = 1; }
        else if (bk === B.SOIL) { if (r.chance(0.3)) nG = 1; if (r.chance(0.1)) nPeb = 1; }
        else if (bk !== B.SNOW && bk !== B.CRATER && f > 0.2) nG = r.chance(0.5) ? 1 : 0;
        if (damp > 0.45 && bk !== B.SAND && r.chance(damp * 0.5)) nSedge++;
        if (rk > 0.5 && r.chance(rk * 0.25)) nPeb++;
        if (keep[i]) { nG = nTall = nDry = nClover = nFl = nFern = nMush = nLit = nSedge = 0; }
        if (clr < 1) { const k = 0.35 + 0.65 * clr; nG = Math.round(nG * k); nTall = clr < 0.5 ? 0 : nTall; nFern = clr < 0.6 ? 0 : nFern; nFl = Math.round(nFl * k); nDry = Math.round(nDry * k); }
        for (let k = 0; k < nG; k++) putD(pick('grass'), x + r.next(), z + r.next());
        for (let k = 0; k < nTall; k++) putD(pick('tall'), x + r.next(), z + r.next());
        for (let k = 0; k < nDry; k++) putD(pick('dry'), x + r.next(), z + r.next());
        for (let k = 0; k < nClover; k++) putD(pick('clover'), x + r.next(), z + r.next());
        if (nFl) {
          // flowers grow in patches of one kind
          // (look3: two bloom colours a world, not every accent at once)
          const tint = Math.floor(hash01(Math.floor(x / 7), Math.floor(z / 7), 11) * Math.min(2, flowers.length)), list = flowers[tint] ?? flowers[0];
          if (list) for (let k = 0; k < nFl; k++) putD(list[r.int(0, list.length - 1)], x + r.next(), z + r.next());
        }
        for (let k = 0; k < nFern; k++) putD(pick('fern'), x + r.next(), z + r.next());
        for (let k = 0; k < nMush; k++) putD(pick('mush'), x + r.next(), z + r.next());
        for (let k = 0; k < nLit; k++) putD(pick('litter'), x + r.next(), z + r.next());
        for (let k = 0; k < nSedge; k++) putD(pick('sedge'), x + r.next(), z + r.next());
        for (let k = 0; k < nPeb; k++) putD(pick('pebble'), x + r.next(), z + r.next());
      }
      // plants: each species rolls with clustered noise, trees gather into woods, nothing tall by the rocks
      if (keep[i]) continue;
      for (const p of sp) {
        if (p.water !== water) continue;
        if (water && (depth > 1.4 || depth < 0.2)) continue;
        if (water && inRiver && (p.arch !== 'lily' || depth > 0.7)) continue;
        if (!water && (f < p.fert * 0.7 || w < p.wetMin - 0.08 || w > p.wetMax + 0.08)) continue;
        if (p.shore && !water && !nearW[i]) continue;
        const cl = (nz.n2(x * 0.07 + p.id * 13.1, z * 0.07 - p.id * 7.3) + 1) * 0.5;
        const clusterK = Math.pow(cl, 1 + p.cluster * 3) * (1 + p.cluster * 2.5);
        let mul = p.tree ? (bi.key === 'desert' || bi.key === 'savanna' ? 0.35 + fo * 2 : 0.1 + fo * 2.5) : under.has(p.arch) ? 0.45 + fo * 0.6 : edge.has(p.arch) ? 1 + 1.6 * fo * (1 - fo) - fo * fo * 0.55 : 1.15 - fo * 0.7;
        if (p.tree) mul *= 1 - rk; else if (p.hmax > 1.2) mul *= 1 - rk * 0.75;
        if (!water && clr < 1) mul *= p.tree ? clr * clr * clr : p.hmax > 0.6 ? 0.08 + 0.92 * clr * clr : 0.4 + 0.6 * clr;
        mul *= habitat(p, i, x, z);
        // glades: open lawns between the stands, only grass tufts and the odd low herb in them
        if (!water && glade > 0 && p.arch !== 'tuft') mul *= 1 - glade * (p.tree || p.hmax > 0.6 ? 0.97 : 0.88);
        const chance = (p.weight / totalW) * clusterK * (water ? 1.2 : (1.6 + f * 4.4)) * bi.flora * (p.tree ? 0.5 : 1) * mul;
        if (r.next() > chance) continue;
        const px = x + r.range(0.15, 0.85), pz = z + r.range(0.15, 0.85);
        // land plants keep their feet dry: no drowned rosettes on the shoreline's sloping lip
        if (!water && p.arch !== 'reed' && R.heightAt(px, pz) < R.water + 0.04) continue;
        if (p.tree) {
          if (treeAt.some((t) => (t[0] - px) ** 2 + (t[1] - pz) ** 2 < 5.5)) continue;
          treeAt.push([px, pz]);
        }
        inst.push([px, water ? surf : R.heightAt(px, pz), pz, p.id, r.int(0, p.sprites.length - 1)]);
      }
    }
    // mineral-crust algae mats round the hot springs, where the geology marks them
    if (geo && crustI >= 0 && geo.length >= N * N * 4) for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const i = z * N + x;
      if (geo[i * 4 + 3] < 128 || R.h[i] < R.water || keep[i] || r.next() > 0.45) continue;
      const px = x + r.range(0.1, 0.9), pz = z + r.range(0.1, 0.9);
      inst.push([px, R.heightAt(px, pz), pz, crustI, r.int(0, sp[crustI].sprites.length - 1)]);
    }
    // mushrooms and ferns on the fallen logs
    for (const p of R.rocks) {
      if (p.kind !== 'log') continue;
      const c = Math.cos(p.yaw), s2 = Math.sin(p.yaw);
      for (let k = r.int(0, 3); k > 0; k--) {
        const t = r.range(-0.8, 0.8) * p.sx, dy = -Math.sin(p.tilt) * t * Math.cos(p.tiltDir - p.yaw);
        putD(r.chance(0.7) ? pick('mush') : pick('fern'), p.x + c * t, p.z + s2 * t, p.y + p.sz * 1.75 + dy);
      }
    }
    // canopy shade: trees darken a wide ring of ground, shrubs a little patch
    this.shade = new Float32Array(N * N).fill(1);
    for (const p of inst) {
      const sp = this.species[p[3]];
      const rad = sp.tree ? 2.6 : sp.hmax > 0.9 ? 1.2 : 0.7, k = sp.tree ? 0.22 : 0.07;
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
        const X = Math.floor(p[0]) + dx, Z = Math.floor(p[2]) + dz; if (X < 0 || Z < 0 || X >= N || Z >= N) continue;
        const d = hyp(X + 0.5 - p[0], Z + 0.5 - p[2]); if (d > rad) continue;
        this.shade[Z * N + X] = Math.max(0.45, this.shade[Z * N + X] - k * (1 - d / rad));
      }
    }
    // contact occlusion: the ground darkens where it tucks in under rocks and logs
    for (const p of R.rocks) {
      if (p.kind === 'pebble') continue;
      const rr = Math.max(p.sx, p.sz) + 1.1, ext = Math.ceil(rr);
      for (let z = Math.floor(p.z) - ext; z <= Math.floor(p.z) + ext; z++) for (let x = Math.floor(p.x) - ext; x <= Math.floor(p.x) + ext; x++) {
        if (!R.inside(x, z)) continue;
        const d = hyp(x + 0.5 - p.x, z + 0.5 - p.z) / rr; if (d > 1) continue;
        const i = z * N + x; this.shade[i] = Math.max(0.45, this.shade[i] - 0.22 * (1 - d) * (p.kind === 'river' ? 0.5 : 1));
      }
    }
    this.n = inst.length;
    this.x = new Float32Array(this.n); this.z = new Float32Array(this.n); this.sp = new Uint8Array(this.n); this.bio = new Float32Array(this.n).fill(1);
    inst.forEach((p, i) => {
      this.x[i] = p[0]; this.z[i] = p[2]; this.sp[i] = p[3];
      const key = (Math.floor(p[2] / 4) << 8) | Math.floor(p[0] / 4);
      let c = this.cells.get(key); if (!c) this.cells.set(key, (c = [])); c.push(i);
    });
    return { inst, det };
  }

  private isSmall(s: PlantSpecies) { return !s.tree && s.hmax < SMALL_H + 0.3 && s.arch !== 'shrub'; }
  private chunk(x: number, z: number) { const nc = this.nc; return Math.min(nc - 1, Math.max(0, Math.floor(z / CH))) * nc + Math.min(nc - 1, Math.max(0, Math.floor(x / CH))); }

  // ---------------------------------------------------------------- plants: 3D near, cards far
  /** one plant's 3D record: x y z yaw | scale id seed flex */
  private rec3d(i: number, x: number, y: number, z: number, seed: number, out: number[] = []) {
    out.push(x, y, z, hash01(i, seed, 41) * Math.PI * 2, 0.9 + hash01(i, seed, 43) * 0.2, i, hash01(i, 7, seed), 0.8 + hash01(i, 3, seed) * 0.4);
    return out;
  }
  /** one plant's card record (far LOD) */
  private recCard(i: number, x: number, y: number, z: number, spi: number, v: number, seed: number, out: number[] = []) {
    const s = this.species[spi], spr = s.sprites[v], k = 0.92 + hash01(i, seed, 5) * 0.16, flat = s.arch === 'lily';
    const stiff = s.tree ? 0.35 : flat ? 1 : 0.75 + hash01(i, seed, 9) * 0.4;
    out.push(x, y, z, (hash01(i, seed, 13) < 0.5 ? 1 : -1) * (flat ? 2 : 1), spr.w * k, spr.h * k, hash01(i, seed, 17) * 6.28, stiff, spr.u0, spr.v0, spr.du, spr.dv, i, s.anim, 0.8 + hash01(i, seed, 19) * 0.45, this.isSmall(s) ? 2 : 1);
    return out;
  }
  private buildPlants(inst: number[][]) {
    const nc2 = this.nc * this.nc, sp = this.species, V = this.variants;
    const per3d: number[][][][] = sp.map(() => Array.from({ length: V }, () => [] as number[][]));
    const perCard: number[][] = [];
    inst.forEach((p, i) => {
      const c = this.chunk(p[0], p[2]), v = p[4] % V;
      this.rec3d(i, p[0], p[1], p[2], 1, (per3d[p[3]][v][c] ??= [])); this.pvar[i] = v; this.pseed[i] = 1;
      this.recCard(i, p[0], p[1], p[2], p[3], p[4], 1, (perCard[c] ??= []));
    });
    let tris = 0;
    sp.forEach((_, si) => { tris += this.buildSpecies(si, per3d[si]); });
    this.stats.tris3d = tris;
    const { mat, depth } = cardMaterial(this.U, this.atlas.tex, false, true);
    this.pCards = new Batch('flora-cards', cardGeo(4), mat, depth, 16, ICARD, perCard, nc2, SPARE);
    this.all.push(this.pCards);
  }

  /** species si's 3D draws (every variant at its LOD spans) over its instances (per[v][chunk]: flat records);
   *  returns the triangles of one of each */
  private buildSpecies(si: number, per: number[][][]): number {
    const s = this.species[si], V = this.variants, nc2 = this.nc * this.nc;
    let tris = 0;
    this.p3d[si] = []; this.pGeo[si] = [];
    const bset = bladeSetOf(s.forms ?? []);
    const [flex, pushK] = BENDS[s.arch] ?? [0.2, 0.5];
    const shadow = s.tree || s.hmax > 1.05 || s.arch === 'shrub';
    const small = this.isSmall(s), cat = small ? Cat.SMALL : Cat.BIG;
    const decid = s.arch === 'broadleaf' || s.arch === 'umbrella' || s.arch === 'shrub' || s.arch === 'weeper' || s.arch === 'bloom';
    for (let v = 0; v < V; v++) {
      const form = s.forms?.[v], h = s.heights?.[v] ?? s.hmax, seed = this.region.seed * 131 + si * 17 + v;
      const pgs: PlantGeo[] = [], tm = performance.now();
      // full, light and low meshes: the species' Blender model when its family has loaded (floraGlb), else grown here
      const fam = floraFamily(s.arch);
      if (fam) for (let l = 0; l < 3; l++) pgs.push(glbPlantGeo(fam, s, v, l, this.tex, h)!);
      else if (form) { for (let l = 0; l < 3; l++) pgs.push(meshPlant(form, s, this.tex, seed, bset, l)); s.forms![v] = null; }
      else if (HERO[s.arch]) for (let l = 0; l < 3; l++) pgs.push(HERO[s.arch](s, h, this.tex, seed, l));
      else if (s.arch === 'barrel') for (let l = 0; l < 3; l++) pgs.push(meshBarrel(s, h, this.tex, seed, l));
      else { const pg = meshCrystal(s, h, this.tex, seed, this.region.pal); pgs.push(pg, pg, pg); }
      // a coarser mesh that saves little is dropped: the finer one carries on over its range (one draw fewer)
      if (pgs[1] !== pgs[0] && pgs[1].tris > pgs[0].tris * 0.85) pgs[1] = pgs[0];
      if (pgs[2] !== pgs[1] && pgs[2].tris > pgs[1].tris * 0.8) pgs[2] = pgs[1];
      this.stats.tMesh += performance.now() - tm;
      this.pGeo[si][v] = pgs; this.p3d[si][v] = []; (this.anchors[si] ??= [])[v] = pgs[0].anchors ?? [];
      for (let lo = 0; lo < 3;) {
        let hi = lo; while (hi < 2 && pgs[hi + 1] === pgs[lo]) hi++;
        const pg = pgs[lo];
        tris += pg.tris;
        const band = { value: new THREE.Vector4() };
        const { mat, depth } = plant3dMaterial(this.U, this.tex.tex, { uH: pg.H, uFlex: flex, uPushK: pushK, uBob: s.arch === 'lily' ? 1 : 0, lod: band, decid, fungus: s.arch === 'fungus', small: small && !s.tree, glow: (GLOW_K[s.arch] ?? 0) >= 0.3 ? glowHue(s.glowRamp) : undefined });
        // far off, only trees and bushes still cast shadows (a herb's shadow is a few pixels there)
        const cast = shadow && (lo < 2 || s.tree || s.arch === 'shrub');
        const b = new Batch(`flora3d:${s.arch}:${v}:${lo}${hi > lo ? '-' + hi : ''}`, pg.geo, mat, cast ? depth : null, 8, I3D, per[v], nc2, 24);
        this.p3d[si][v].push(b); this.all.push(b);
        this.spans.push({ b, cat, lo, hi, band, ri: 0, keep: false });
        lo = hi + 1;
      }
    }
    this.glbUsed[si] = !!floraFamily(s.arch);
    this.spTris[si] = tris;
    return tris;
  }
  /** which species wear their Blender model (the rest are grown until their family loads) */
  private glbUsed: boolean[] = [];
  private spTris: number[] = [];
  private offFam: (() => void) | null = null;
  /** a family loaded after the world was built: its species move onto the model (same instances, new draws) */
  private glbSwap(arch: string) {
    if (!floraFamily(arch)) return;
    let any = false;
    this.species.forEach((s, si) => {
      if (s.arch !== arch || this.glbUsed[si] || !this.p3d[si]) return;
      const per: number[][][] = [];
      for (let v = 0; v < this.variants; v++) per[v] = this.p3d[si][v]?.[0]?.chunks() ?? [];
      const old = new Set(this.p3d[si].flat());
      for (const b of old) { this.group.remove(b.mesh); (b.mesh.material as THREE.Material).dispose(); (b.mesh.customDepthMaterial as THREE.Material | undefined)?.dispose(); b.mesh.geometry.dispose(); }
      this.all = this.all.filter((b) => !old.has(b));
      this.spans = this.spans.filter((sp) => !old.has(sp.b));
      const was = this.spTris[si] ?? 0;
      this.stats.tris3d += this.buildSpecies(si, per) - was;
      for (const b of this.p3d[si].flat()) { this.group.add(b.mesh); }
      any = true;
    });
    if (any) { this.tex.refresh(); this.stats.batches = this.all.length; this.setQuality(settings.quality); this.paintCanopy(); }
  }

  // ---------------------------------------------------------------- ground cover
  private buildGround(det: number[][]) {
    const nc2 = this.nc * this.nc, info = this.atlas.detailInfo, pal = this.region.pal;
    const forms: { key: string; form: GroundForm; v: number; per: number[][] }[] = [];
    const formIdx = new Map<string, number>();
    const farCards: number[][] = [], alwaysCards: number[][] = [];
    const r = new Rand(this.region.seed ^ 0xd7);
    det.forEach((p, j) => {
      const gi = info[p[3]], s = this.atlas.detail[p[3]], c = this.chunk(p[0], p[2]);
      const g3 = GROUND3D[gi.kind];
      const k = r.range(0.85, 1.15), stiff = (STIFF[gi.kind] ?? 1) * r.range(0.75, 1.3);
      const L = ((g3 ? farCards : alwaysCards)[c] ??= []);
      L.push(p[0], p[1], p[2], (r.chance(0.5) ? 1 : -1) * (gi.flat ? 2 : 1), s.w * k, s.h * k, r.range(0, 6.28), stiff, s.u0, s.v0, s.du, s.dv, -1, 0, r.range(0.8, 1.25), g3 ? (GROUND_LOW.has(g3[0]) ? 4 : 3) : 0);
      if (!g3) return;
      const [form, nv] = g3, v = gi.kind === 'flower' ? (hash01(gi.tint, 3, this.region.seed) * 4) | 0 : (p[3] + j) % nv;
      const key = form + v;
      let fi = formIdx.get(key);
      if (fi === undefined) { fi = forms.length; formIdx.set(key, fi); forms.push({ key, form, v, per: [] }); }
      const tint = gi.kind === 'flower' ? gi.tint % 8 : 0;
      (forms[fi].per[c] ??= []).push(p[0], p[1], p[2], r.range(0, 6.2832), k, -1, tint + r.range(0, 0.999), r.range(0.75, 1.3));
    });
    for (const f of forms) {
      const flex = f.form === 'mush' ? 0.02 : f.form === 'clover' ? 0.12 : f.form === 'fern' ? 0.3 : f.form === 'flower' ? 0.38 : 0.55;
      const pushK = f.form === 'mush' ? 0.15 : f.form === 'clover' ? 0.5 : 1;
      // grass: full 3D near, cards beyond; flowers, clover, ferns and mushrooms: full near, their low mesh far
      const herb = GROUND_LOW.has(f.form), cat = herb ? Cat.HERB : Cat.GRASS;
      for (const lod of herb ? [0, 2] : [0]) {
        const pg = meshGround(f.form, f.v, this.tex, pal, this.region.seed, lod, this.region.biome.key), band = { value: new THREE.Vector4() };
        const { mat } = plant3dMaterial(this.U, this.tex.tex, { uH: pg.H, uFlex: flex, uPushK: pushK, uGround: true, lod: band, fungus: f.form === 'mush', small: true });
        const b = new Batch(`ground3d:${f.key}${lod ? ':low' : ''}`, pg.geo, mat, null, 8, I3D, f.per, nc2);
        this.g3d.push(b); this.all.push(b);
        this.spans.push({ b, cat, lo: lod, hi: lod, band, ri: 0, keep: !herb });
        this.stats.tris3d += pg.tris;
      }
    }
    const cg = cardGeo(2);
    const far = cardMaterial(this.U, this.atlas.tex, true, false);
    this.gFar = new Batch('ground-cards', cg, far.mat, null, 16, ICARD, farCards, nc2);
    const alw = cardMaterial(this.U, this.atlas.tex, true, false);
    this.gAlways = new Batch('ground-decals', cg, alw.mat, null, 16, ICARD, alwaysCards, nc2);
    this.all.push(this.gFar, this.gAlways);
  }

  // ---------------------------------------------------------------- quality
  private L: LodSet = LODS.high;
  private offSettings: (() => void) | null = null;
  /** switch LOD tier ('low' | 'medium' | 'high'); follows settings.quality automatically */
  setQuality(q: Quality) {
    const L = (this.L = LODS[q] ?? LODS.high), U = this.U, E = 0.05, nc2 = this.nc * this.nc;
    // the distance range each draw covers: from the end of the finer LOD before it to the end of its last LOD
    const ends = (c: Cat): number[] => (c === Cat.BIG ? L.big : c === Cat.SMALL ? L.small : c === Cat.GRASS ? [L.gnd, L.gnd, L.gnd] : [L.gfl[0], L.gfl[0], L.gfl[1]]);
    const rngs: Rng[] = [], rngOf = (a: number, b: number) => {
      let i = rngs.findIndex((g) => g.a === a && g.b === b);
      if (i < 0) { i = rngs.length; rngs.push({ a, b, list: new Int32Array(nc2), n: 0, sig: 0 }); }
      return i;
    };
    for (const s of this.spans) {
      const e = ends(s.cat), a = s.lo === 0 ? -2 : e[s.lo - 1], b = e[s.hi], v = s.band.value as THREE.Vector4;
      if (a >= b) { v.set(1e6, 1e6 + 1, 1e6, 1e6 + 1); s.ri = -1; continue; }
      v.set(a, a + E, b, b + E); s.ri = rngOf(a, b + E);
    }
    this.rFar = rngOf(Math.min(L.big[2], L.small[2]), 1e9); this.rGFar = rngOf(Math.min(L.gnd, L.gfl[1]), 1e9);
    this.rngs = rngs;
    (U.uLod.value as THREE.Vector2).set(L.big[2], L.big[2] + E); (U.uLodS.value as THREE.Vector2).set(L.small[2], L.small[2] + E);
    (U.uLodGr.value as THREE.Vector2).set(L.gnd, L.gnd + E); (U.uLodGr2.value as THREE.Vector2).set(L.gfl[1], L.gfl[1] + E);
    U.uFringe.value = L.fringe ? 1 : 0;
    for (const b of this.all) b.dirty = true;
  }
  /** stop following the settings (call when the world is thrown away) */
  dispose() {
    this.offSettings?.(); this.offSettings = null; this.offFam?.(); this.offFam = null; registerLiveFlora(null); this.night.dispose();
    if (canopy.tex === this.canopyTex) canopy.tex = null;
    this.canopyTex?.dispose(); this.canopyTex = null;
  }

  // ---------------------------------------------------------------- per frame
  /** camera basis for the cards, LOD chunk lists, physics field (call each frame before rendering) */
  update(t: number, cam: THREE.Camera) {
    const dt = this.lastT < 0 ? 1 / 60 : Math.max(0, Math.min(0.1, t - this.lastT));
    this.lastT = t;
    if (this.canopyDirty && Math.abs(t - this.canopyT) > 3) { this.canopyDirty = false; this.canopyT = t; this.paintCanopy(); }
    this.U.uTime.value = t;
    this.U.uDay.value = daylight.k;
    this.night.update(t, daylight.k);
    const e = cam.matrixWorld.elements;
    const right = this.U.uCamRight.value as THREE.Vector3, back = this.U.uCamBack.value as THREE.Vector3;
    right.set(e[0], 0, e[2]).normalize();
    back.set(e[8], 0, e[10]).normalize();
    // lean the cards back with the camera so they read at nearly full height from a steep view
    const pitch = Math.asin(Math.min(1, Math.max(-1, e[9])));
    const lean = pitch * 0.62;
    this.U.uLean.value = lean;
    this.U.uHComp.value = 1 / Math.max(0.7, Math.cos(pitch - lean));
    const cp = (this.U.uCamPos.value as THREE.Vector3).set(e[12], e[13], e[14]);
    this.updateCut(cp, e, t);
    this.field.step(dt);
    this.stepTraps(dt);
    this.cull(cam as THREE.PerspectiveCamera, cp);
    this.flushState();
    this.fruitFrame(dt, cp, e);
  }

  private vis = new Int32Array(0);
  private box = new THREE.Box3();
  private cull(cam: THREE.PerspectiveCamera, cp: THREE.Vector3) {
    cam.updateMatrixWorld();
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pm);
    const nc = this.nc, box = this.box, M = 2.5, R = this.rngs, nR = R.length;
    if (this.vis.length !== nc * nc) this.vis = new Int32Array(nc * nc);
    const vis = this.vis;
    let nV = 0, sV = 3;
    for (let k = 0; k < nR; k++) { R[k].n = 0; R[k].sig = 17 + k * 6; }
    const mix = (h: number, c: number) => (Math.imul(h ^ (c + 0x9e37), 0x01000193) >>> 0);
    for (let cz = 0; cz < nc; cz++) for (let cx = 0; cx < nc; cx++) {
      const c = cz * nc + cx, y0 = this.chunkY[c * 2], y1 = this.chunkY[c * 2 + 1];
      if (y0 > 1e8) continue;
      // a margin for crowns overhanging the chunk, bending growth and shadows cast into view
      const x0 = cx * CH, z0 = cz * CH, x1 = x0 + CH, z1 = z0 + CH;
      box.min.set(x0 - M, y0 - 1.5, z0 - M); box.max.set(x1 + M, y1 + 7, z1 + M);
      if (!this.frustum.intersectsBox(box)) continue;
      const qx = Math.max(x0, Math.min(cp.x, x1)), qy = Math.max(y0, Math.min(cp.y, y1 + 3)), qz = Math.max(z0, Math.min(cp.z, z1));
      const dmin = hyp(qx - cp.x, qy - cp.y, qz - cp.z) - M;
      const fx = Math.abs(cp.x - x0) > Math.abs(cp.x - x1) ? x0 : x1, fz = Math.abs(cp.z - z0) > Math.abs(cp.z - z1) ? z0 : z1;
      const dmax = hyp(fx - cp.x, cp.y - y0, fz - cp.z) + M;
      vis[nV++] = c; sV = mix(sV, c);
      for (let k = 0; k < nR; k++) { const g = R[k]; if (dmax > g.a && dmin < g.b) { g.list[g.n++] = c; g.sig = mix(g.sig, c); } }
    }
    let drawn = 0, i3 = 0;
    for (const s of this.spans) {
      if (s.ri < 0) s.b.rebuild(vis, 0, 1);
      else { const g = R[s.ri]; s.b.rebuild(g.list, g.n, g.sig, s.keep ? this.L.keep : 1); }
      drawn += s.b.count; i3 += s.b.count;
    }
    const F = R[this.rFar], GF = R[this.rGFar];
    this.pCards.rebuild(F.list, F.n, F.sig); this.gFar.rebuild(GF.list, GF.n, GF.sig, this.L.keep); this.gAlways.rebuild(vis, nV, sV);
    drawn += this.pCards.count + this.gFar.count + this.gAlways.count;
    this.stats.drawn = drawn; this.stats.inst3d = i3;
  }

  /** triangles drawn by the flora this frame (colour pass), by group and LOD (0 full, 1 light, 2 low) */
  frameTris() {
    const t = (b: Batch) => b.count * ((b.mesh.geometry.index?.count ?? 0) / 3);
    let plants = 0, ground = 0, cards = 0;
    const byLod = [0, 0, 0], inst = [0, 0, 0];
    for (const s of this.spans) {
      const n = t(s.b);
      if (s.cat === Cat.BIG || s.cat === Cat.SMALL) { plants += n; byLod[s.lo] += n; inst[s.lo] += s.b.count; } else ground += n;
    }
    cards = t(this.pCards) + t(this.gFar) + t(this.gAlways);
    return { plants: Math.round(plants), ground: Math.round(ground), cards: Math.round(cards), plantLod: byLod.map(Math.round), plantInst: inst, cardInst: this.pCards.count, draws: this.all.filter((b) => b.mesh.visible).length };
  }

  // ---------------------------------------------------------------- seasons (climate.ts calls it)
  private seasonId = ''; private seasonPrev = '';
  /** the planet's season and its progress k 0..1 (ids from the Climate contract): the growth answers it. bloom: every
   *  flower out and wide open; highsun: leaves wilt and curl, grass cures; ember: autumn colour and leaf drop; frost:
   *  bare deciduous crowns, herbs die back, rime on the tips; eclipse: flowers shut, leaves fold, the luminous species
   *  blaze; bloodtide: fungi flush red and puff glowing spores; monsoon: wet, darker, wind-thrashed; thaw: fresh growth.
   *  A new season eases in over its first sixth while the last one eases out. */
  setSeason(id: string, k: number) {
    if (id !== this.seasonId) { this.seasonPrev = this.seasonId; this.seasonId = id; }
    const w = Math.min(1, Math.max(0, k / 0.16)), e = w * w * (3 - 2 * w), A = this.U.uSeasonA.value as THREE.Vector4, B = this.U.uSeasonB.value as THREE.Vector4;
    A.set(0, 0, 0, 0); B.set(0, 0, 0, 0);
    const add = (s: string, v: number) => {
      switch (s) {
        case 'bloom': A.x += v; break; case 'highsun': A.y += v; break; case 'ember': A.z += v; break; case 'frost': A.w += v; break;
        case 'eclipse': B.x += v; break; case 'bloodtide': B.y += v; break; case 'monsoon': B.z += v; break; case 'thaw': B.w += v; break;
      }
    };
    add(this.seasonId, e);
    if (this.seasonPrev && this.seasonPrev !== this.seasonId) add(this.seasonPrev, 1 - e);
  }

  // ---------------------------------------------------------------- canopy cutaway
  private focusT = -1e9; private cutOn = true;
  /** the point the player must always see (the golem): growth between it and the camera is cut away. Call every
   *  frame; without it the flora focuses where the camera's centre ray meets the ground. */
  setFocus(x: number, y: number, z: number) { (this.U.uFocus.value as THREE.Vector3).set(x, y, z); this.focusT = this.lastT; }
  /** switch the cutaway on or off (e.g. off in cinematics) */
  setCutaway(on: boolean) { this.cutOn = on; }
  private cutOver: { x: number; y: number; z: number; r0: number; r1: number } | null = null;
  /** hold the cutaway on a point with these radii (focus, toward the camera) until called with null: the pod
   *  interior clears the growth over and round the open cabin with it */
  setCutOverride(o: { x: number; y: number; z: number; r0: number; r1: number } | null) { this.cutOver = o; if (o) { (this.U.uFocus.value as THREE.Vector3).set(o.x, o.y, o.z); (this.U.uCut.value as THREE.Vector4).set(1, o.r0, o.r1, 0); } }
  private updateCut(cp: THREE.Vector3, e: ArrayLike<number>, t: number) {
    const f = this.U.uFocus.value as THREE.Vector3, c = this.U.uCut.value as THREE.Vector4;
    if (this.cutOver) { const o = this.cutOver; f.set(o.x, o.y, o.z); c.set(1, o.r0, o.r1, 0); return; }
    if (t - this.focusT > 0.5) {
      // the centre of the view on the ground
      const dx = -e[8], dy = -e[9], dz = -e[10], R = this.region;
      let hit = false;
      for (let s = 2; s < 160 && !hit; s += 1.5) { const x = cp.x + dx * s, y = cp.y + dy * s, z = cp.z + dz * s; if (y <= R.heightAt(x, z)) { f.set(x, R.heightAt(x, z), z); hit = true; } }
      if (!hit) { c.x = 0; return; }
    }
    const d = cp.distanceTo(f);
    // a cone: about 2 m round the focus at the default view, wider toward the camera
    // a narrow cylinder that opens a little toward the camera: only what is really in the way goes
    c.set(this.cutOn ? 1 : 0, 1.3 + d * 0.02, 1.6 + d * 0.03, 0);
  }

  // ---------------------------------------------------------------- carnivorous plants
  /** snap traps, sundews and pitchers: plant index, kind (1 snap, 2 sundew, 3 pitcher lid); closure 0 open .. 1 shut, hold timer */
  private traps: number[] = []; private trapKind: number[] = []; private trapK: number[] = []; private trapHold: number[] = [];
  /** movers seen this frame (x, z pairs: pushes, the focus) */
  private movers: number[] = [];
  private trapCheck(i: number) {
    const a = this.species[this.sp[i]]?.arch, k = a === 'snaptrap' ? 1 : a === 'sundew' ? 2 : a === 'pitcher' ? 3 : 0;
    if (k) { this.traps.push(i); this.trapKind.push(k); this.trapK.push(0); this.trapHold.push(0); }
  }
  /** snap traps shut fast on anything that comes close, hold, then slowly reopen; sundews curl in and pitchers lower
   *  their lids while it stays */
  private stepTraps(dt: number) {
    const M = this.movers, f = this.U.uFocus.value as THREE.Vector3;
    if (this.lastT - this.focusT < 0.5) M.push(f.x, f.z);
    for (let t = 0; t < this.traps.length; t++) {
      const i = this.traps[t], x = this.x[i], z = this.z[i], snap = this.trapKind[t] === 1, reach = snap ? 1.0 : this.trapKind[t] === 3 ? 1.0 : 0.6;
      let near = false;
      for (let m = 0; m < M.length && !near; m += 2) near = (M[m] - x) ** 2 + (M[m + 1] - z) ** 2 < reach * reach;
      let k = this.trapK[t];
      if (snap) {
        if (near && k < 0.25 && this.trapHold[t] <= 0) this.trapHold[t] = 4.5;
        if (this.trapHold[t] > 0) { this.trapHold[t] -= dt; k = Math.min(1, k + dt / 0.12); }
        else k = Math.max(0, k - dt / 3);
      } else k = near ? Math.min(1, k + dt / 1.6) : Math.max(0, k - dt / 5);
      if (k !== this.trapK[t]) { this.trapK[t] = k; this.sset(i, 2, 0, (snap ? 1 - (1 - k) * (1 - k) : k) * 255); }
    }
    M.length = 0;
  }

  // ---------------------------------------------------------------- physics hooks
  /** movers that part the plants: [x, z, radius, strength] (creatures, each frame) */
  setPush(list: [number, number, number, number][]) { for (const p of list) this.push(p[0], p[1], p[2], p[3]); }
  /** hold growth aside this frame (call every frame while something is there): s 0.3 brush .. 1 heavy (tramples).
   *  Snap traps and sundews near it react. */
  push(x: number, z: number, r: number, s: number) { this.field.push(x, z, r, s); if (this.movers.length < 256) this.movers.push(x, z); }
  /** one-off outward kick: explosions, thrown rocks landing (s 0.5 gust .. 3 blast; flattens above ~0.8) */
  impulse(x: number, z: number, r: number, s: number) { this.field.impulse(x, z, r, s); }
  /** how flattened the growth is at a point, 0..1 */
  trampledAt(x: number, z: number) { return this.field.trampled(x, z); }

  // ---------------------------------------------------------------- simulation hooks
  near(x: number, z: number, rad: number, fn: (i: number, d2: number) => void) {
    const c0 = Math.floor((x - rad) / 4), c1 = Math.floor((x + rad) / 4), r0 = Math.floor((z - rad) / 4), r1 = Math.floor((z + rad) / 4);
    for (let cz = r0; cz <= r1; cz++) for (let cx = c0; cx <= c1; cx++) {
      const c = this.cells.get((cz << 8) | cx); if (!c) continue;
      for (const i of c) { const d2 = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d2 <= rad * rad) fn(i, d2); }
    }
  }
  /** re-seat plants after the ground moved: they ride the earth up or down; drowned ones die back */
  reseat(x: number, z: number, rad: number) {
    const R = this.region, c0x = Math.floor((x - rad - 1) / CH), c1x = Math.floor((x + rad + 1) / CH), c0z = Math.floor((z - rad - 1) / CH), c1z = Math.floor((z + rad + 1) / CH);
    for (const b of this.all) {
      let hit = false;
      b.forEach(c0x, c0z, c1x, c1z, this.nc, (a, o) => {
        const px = a[o], pz = a[o + 2];
        if ((px - x) ** 2 + (pz - z) ** 2 > rad * rad) return;
        a[o + 1] = R.heightAt(px, pz); hit = true;
      });
      if (hit) b.dirty = true;
    }
    for (let cz = Math.max(0, c0z); cz <= Math.min(this.nc - 1, c1z); cz++) for (let cx = Math.max(0, c0x); cx <= Math.min(this.nc - 1, c1x); cx++) {
      const c = cz * this.nc + cx;
      for (let zz = cz * CH; zz < (cz + 1) * CH; zz++) for (let xx = cx * CH; xx < (cx + 1) * CH; xx++) {
        if (!R.inside(xx, zz)) continue;
        const h = R.h[zz * R.N + xx]; this.chunkY[c * 2] = Math.min(this.chunkY[c * 2], h); this.chunkY[c * 2 + 1] = Math.max(this.chunkY[c * 2 + 1], h);
      }
    }
    this.near(x, z, rad, (i) => { if (R.heightAt(this.x[i], this.z[i]) < R.water - 0.05 && this.bio[i] > 0) { this.bio[i] = 0; this.setHealth(i); } });
  }
  /** take up to amt (fraction of the plant); returns biomass gained. A plant cropped to the root keeps a nub (NUB) it
   *  grows back from over its species' regrow time: nothing grazed winks out and pops back (V9 pacing round 3) */
  eat(i: number, amt: number): number {
    const take = Math.min(this.bio[i] - NUB, amt);
    if (take <= 0) return 0;
    this.bio[i] -= take;
    this.setHealth(i);
    this.recovering.add(i);
    return take * this.species[this.sp[i]].food;
  }
  private sset(i: number, texel: number, ch: number, v: number) {
    const o = (i * 3 + texel) * 4 + ch, b = Math.max(0, Math.min(255, Math.round(v)));
    if (this.state[o] === b) return;
    this.state[o] = b;
    const row = ((i * 3 + texel) / STATE_W) | 0;
    if (row < this.stateRows[0]) this.stateRows[0] = row;
    if (row > this.stateRows[1]) this.stateRows[1] = row;
  }
  private flushState() {
    const [a, b] = this.stateRows;
    if (b < a) return;
    const t = this.stateTex;
    if (this.stateUp && b - a < 24) for (let r = a; r <= b; r++) t.addUpdateRange(r * STATE_W * 4, STATE_W * 4);
    else t.clearUpdateRanges();
    t.needsUpdate = true;
    this.stateRows[0] = 1e9; this.stateRows[1] = -1;
  }
  private setHealth(i: number) { this.sset(i, 0, 0, this.bio[i] * 255); }

  // ---------------------------------------------------------------- grafting, sowing, tinting (game/hive.ts)
  private fac = new Uint8Array(0); private tintK = new Uint8Array(0);
  private packB(i: number) {
    if (this.fac.length <= i) { const f = new Uint8Array(this.x.length), k = new Uint8Array(this.x.length); f.set(this.fac); k.set(this.tintK); this.fac = f; this.tintK = k; }
    this.sset(i, 1, 3, this.fac[i] * 64 + this.tintK[i]);
  }
  /** modified look: k 0..1 (sheathing climbs from the root), faction colour slot (0 Veyr, 1..3 rivals) */
  setGraft(i: number, k: number, faction: number) {
    this.packB(i); this.fac[i] = Math.max(0, Math.min(3, Math.round(faction))); this.packB(i);
    this.sset(i, 0, 1, k * 255);
  }
  /** dissolve 0..1 (absorbed) */
  setDissolve(i: number, k: number) { this.sset(i, 0, 2, k * 255); }
  /** growth scale 0..1 (sown plants grow in) */
  setGrow(i: number, k: number) { this.sset(i, 0, 3, k * 255); this.canopyDirty = true; }
  /** generic colour hook: blend the plant toward rgb (0xRRGGBB) by k 0..1 */
  setTint(i: number, rgb: number, k: number) {
    this.packB(i);
    this.sset(i, 1, 0, (rgb >> 16) & 255); this.sset(i, 1, 1, (rgb >> 8) & 255); this.sset(i, 1, 2, rgb & 255);
    this.tintK[i] = Math.max(0, Math.min(63, Math.round(k * 63))); this.packB(i);
  }
  /** a felled tree's stump puts up a shoot (world/fell.ts): plant i stands again at a nub and grows back over its
   *  species' regrow time (8-10 min for a tree); only a plant `remove` took out */
  resprout(i: number) {
    if (i < 0 || i >= this.n || this.bio[i] > 0) return;
    const key = (Math.floor(this.z[i] / 4) << 8) | Math.floor(this.x[i] / 4);
    let c = this.cells.get(key); if (!c) this.cells.set(key, (c = [])); if (!c.includes(i)) c.push(i);
    // (a shoot, not the old tree: the ecosystem sets its sapling size; without one it stands small)
    this.bio[i] = NUB; this.setHealth(i); this.setGrow(i, 0.1); this.recovering.add(i); this.canopyDirty = true;
    this.onResprout?.(i);
  }
  /** set by the ecosystem: a plant that stands again (its life cycle restarts) */
  onResprout: ((i: number) => void) | null = null;
  /** take a plant out of the world for good */
  remove(i: number) {
    this.bio[i] = 0; this.setHealth(i); this.recovering.delete(i); this.canopyDirty = true;
    const c = this.cells.get((Math.floor(this.z[i] / 4) << 8) | Math.floor(this.x[i] / 4));
    if (c) { const k = c.indexOf(i); if (k >= 0) c.splice(k, 1); }
  }
  /** plant a new instance of species `kind` (variant chosen by seed) in a spare slot; returns its index or -1 */
  addPlant(kind: number, seed: number, x: number, z: number): number {
    const sp = this.species[kind];
    if (this.n >= this.x.length || !sp) return -1;
    const i = this.n++, R = this.region, V = this.variants, v = ((seed % V) + V) % V;
    const h = R.heightAt(x, z), ry = R.riverAt(x, z), y = R.isWater(x, z) ? (ry > 0 && h < ry + 0.05 ? ry : R.water) : h;
    const c = this.chunk(x, z);
    for (const b of this.p3d[kind][v]) b.add(c, this.rec3d(i, x, y, z, seed + 1));
    this.pvar[i] = v; this.pseed[i] = seed + 1;
    this.pCards.add(c, this.recCard(i, x, y, z, kind, v % sp.sprites.length, seed + 1));
    this.x[i] = x; this.z[i] = z; this.sp[i] = kind; this.bio[i] = 1;
    this.sset(i, 0, 0, 255); this.sset(i, 0, 1, 0); this.sset(i, 0, 2, 0); this.sset(i, 0, 3, 255);
    const key = (Math.floor(z / 4) << 8) | Math.floor(x / 4);
    let cl = this.cells.get(key); if (!cl) this.cells.set(key, (cl = [])); cl.push(i);
    this.sset(i, 2, 0, 0); this.trapCheck(i);
    this.canopyDirty = true;
    return i;
  }
  // ---------------------------------------------------------------- fruit (eco.ts sets it; animals, workers, the golem pick it)
  private fruitK = new Uint8Array(0);
  private fruiting = new Set<number>();
  private fruitMesh: THREE.InstancedMesh[] = [];
  private fruitT = 0; private fruitDirty = true; private fruitAt0 = new THREE.Vector3(1e9, 0, 1e9);
  /** the ecosystem, when attached, owns the fruit counts: fruitNear / eatFruit go to it (it calls setFruit back) */
  fruitSrc: { fruitNear(x: number, z: number, r: number): number; eatFruit(i: number): number } | null = null;
  /** ripe fruit on plant i: k 0 (none) .. 1 (laden); shown as up to three fruits (trees bear twice as many) */
  setFruit(i: number, k: number) {
    if (!(i >= 0 && i < this.x.length)) return;
    if (this.fruitK.length < this.x.length) { const a = new Uint8Array(this.x.length); a.set(this.fruitK); this.fruitK = a; }
    const q = Math.max(0, Math.min(3, Math.round(k * 3)));
    if (this.fruitK[i] === q) return;
    this.fruitK[i] = q;
    if (q) this.fruiting.add(i); else this.fruiting.delete(i);
    this.fruitDirty = true;
  }
  /** how laden plant i is, 0..1 */
  fruitOn(i: number) { return (this.fruitK[i] ?? 0) / 3; }
  /** the nearest plant with ripe fruit within r of (x, z), or -1 */
  fruitNear(x: number, z: number, r: number): number {
    if (this.fruitSrc) return this.fruitSrc.fruitNear(x, z, r);
    let best = -1, bd = r * r;
    this.near(x, z, r, (i, d2) => { if (this.fruitK[i] && this.bio[i] > 0 && d2 < bd) { bd = d2; best = i; } });
    return best;
  }
  /** pick one fruit off plant i; returns the food in it (0 if there was none) */
  eatFruit(i: number): number {
    if (this.fruitSrc) return this.fruitSrc.eatFruit(i);
    if (!this.fruitK[i]) return 0;
    this.setFruit(i, (this.fruitK[i] - 1) / 3);
    return 0.18 + this.species[this.sp[i]].food * 0.006;
  }
  /** each plant's variant and instance seed (its yaw and size), and per species-variant where its fruit hangs */
  private pvar = new Uint8Array(0); private pseed = new Float32Array(0);
  private anchors: V3[][][] = [];
  /** where fruit hangs on plant i (k: which fruit) and how big it is; 0 if it has none to show. Fruit hangs from the
   *  plant's own twigs (the points its model grew fruit at), its stalk reaching up to the twig. */
  fruitPos(i: number, k: number, out: THREE.Vector3): number {
    const s = this.species[this.sp[i]], g = Math.max(0.3, this.state[i * 12 + 3] / 255), form = fruitFormOf(s);
    const R = this.region, ry = R.riverAt(this.x[i], this.z[i]), gy = R.isWater(this.x[i], this.z[i]) ? Math.max(R.water, ry) : R.heightAt(this.x[i], this.z[i]);
    const sz = (s.tree ? (form === 'nut' ? 0.085 : 0.075) : form === 'berries' ? 0.06 : form === 'pod' ? 0.05 : 0.055) * (0.85 + hash01(i, k, 64) * 0.3) * (0.6 + 0.4 * g);
    const A = this.anchors[this.sp[i]]?.[this.pvar[i]];
    if (A && A.length) {
      const a = A[(k * 5 + i) % A.length], sd = this.pseed[i], yaw = hash01(i, sd, 41) * Math.PI * 2, sc = (0.9 + hash01(i, sd, 43) * 0.2) * g;
      const c = Math.cos(yaw), sn = Math.sin(yaw), ax = a[0] * sc, az = a[2] * sc;
      out.set(this.x[i] + c * ax - sn * az, gy + a[1] * sc - sz * FRUIT_TOP, this.z[i] + sn * ax + c * az);
      return sz;
    }
    const h = s.hmax * 0.92 * g, pod = !s.tree && s.arch !== 'shrub', an = hash01(i, k, 61) * Math.PI * 2 + k * 2.4;
    const rr = (s.tree ? h * 0.16 : pod ? h * 0.1 : h * 0.26) * (0.75 + hash01(i, k, 62) * 0.4);
    const yk = s.tree ? 0.64 + hash01(i, k, 63) * 0.14 : pod ? 0.8 + hash01(i, k, 63) * 0.14 : 0.45 + hash01(i, k, 63) * 0.34;
    out.set(this.x[i] + Math.cos(an) * rr, gy + h * yk - sz * FRUIT_TOP, this.z[i] + Math.sin(an) * rr);
    return sz;
  }
  /** each species' own fruit (drupe, pear, nut, berries, pod, lantern, capsule) on its stalk, faceted in its palette
   *  ramps with a calyx and a glint; one instanced mesh per fruiting species, built when first needed */
  private fruitMeshes = new Map<number, THREE.InstancedMesh>();
  private fruitMeshFor(s: PlantSpecies) {
    let m = this.fruitMeshes.get(s.id);
    if (m) return m;
    const geo = fruitGeometry(fruitFormOf(s), rampFor(s.accent), rampFor(s.leaf), rampFor(s.tree ? s.trunk : s.leaf));
    m = new THREE.InstancedMesh(geo, gbuf(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), 1), s.tree ? 220 : 140);
    m.count = 0; m.frustumCulled = false; m.name = 'flora-fruit:' + s.arch;
    this.group.add(m); this.fruitMeshes.set(s.id, m); this.fruitMesh.push(m);
    return m;
  }
  private fruitCand: number[] = [];
  private fruitFrame(dt: number, cp: THREE.Vector3, e: ArrayLike<number>) {
    if (!this.fruiting.size && !this.fruitMesh.length) return;
    this.fruitT -= dt;
    // the ground point the camera looks at
    const fy = e[9], t = Math.max(0, Math.min(90, (cp.y - this.region.water) / Math.max(0.25, fy)));
    const lx = cp.x - e[8] * t, lz = cp.z - e[10] * t;
    const moved = (lx - this.fruitAt0.x) ** 2 + (lz - this.fruitAt0.z) ** 2 > 16;
    if (this.fruitT > 0 || (!this.fruitDirty && !moved)) return;
    this.fruitT = 0.3; this.fruitDirty = false; this.fruitAt0.set(lx, 0, lz);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    const vd = (this.U.uVis.value as THREE.DataTexture).image?.data as Uint8Array | undefined, N = this.region.N;
    const R2 = Math.max(30, Math.min(60, cp.y * 1.4)) ** 2;
    // nearest first, so the instance budget goes to what is in front of the camera
    const cand = this.fruitCand; cand.length = 0;
    for (const i of this.fruiting) {
      if (this.bio[i] <= 0.05) continue;
      const dx = this.x[i] - lx, dz = this.z[i] - lz, d2 = dx * dx + dz * dz; if (d2 > R2) continue;
      if (vd) { const X = Math.min(N - 1, Math.max(0, Math.floor(this.x[i]))), Z = Math.min(N - 1, Math.max(0, Math.floor(this.z[i]))); if (vd[(Z * N + X) * 4 + 1] < 8) continue; }
      cand.push(Math.floor(d2) * 65536 + i);
    }
    if (cand.length > 300) cand.sort((a, b) => a - b);
    for (const m of this.fruitMesh) m.count = 0;
    for (const ci of cand) {
      const i = ci % 65536, s = this.species[this.sp[i]], mesh = this.fruitMeshFor(s);
      const n = this.fruitK[i] * (s.tree ? 2 : 1);
      for (let k = 0; k < n; k++) {
        if (mesh.count >= mesh.instanceMatrix.count) break;
        const sz = this.fruitPos(i, k, P);
        // hanging: a little swing off the vertical, turned at random
        q.setFromAxisAngle(Y, hash01(i, k, 65) * 6.28);
        M.compose(P, q, S.setScalar(sz));
        mesh.setMatrixAt(mesh.count++, M);
      }
    }
    for (const m of this.fruitMesh) m.instanceMatrix.needsUpdate = true;
  }

  /** regrowth tick */
  tick(dt: number) {
    for (const i of this.recovering) {
      const sp = this.species[this.sp[i]];
      this.bio[i] = Math.min(1, this.bio[i] + dt / sp.regrow);
      this.setHealth(i);
      if (this.bio[i] >= 1) this.recovering.delete(i);
    }
  }
}

/** a vertical card from x -0.5..0.5, y 0..1 with seg rows */
function cardGeo(seg: number) {
  const g = new THREE.BufferGeometry(), gp: number[] = [], gu: number[] = [], gi: number[] = [];
  for (let k = 0; k <= seg; k++) { const y = k / seg; gp.push(-0.5, y, 0, 0.5, y, 0); gu.push(0, y, 1, y); if (k < seg) { const a = k * 2; gi.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(gu, 2));
  g.setIndex(gi);
  return g;
}

/** eight flower tints from the world's flora scheme: its accents at two lights, its second accent and pale bone */
function bloomTints(pal: import('./palette').Palette, biome: import('./region').BiomeKey): number[] {
  const sc = schemeFor(pal, biome), a = sc.acc;
  return [RAMPS[a[0]][4], RAMPS[a[1 % a.length]][4], RAMPS.bone[5], RAMPS[a[0]][5], RAMPS[sc.acc2][5], RAMPS[a[2 % a.length]][4], RAMPS.bone[4], RAMPS[a[1 % a.length]][5]];
}
