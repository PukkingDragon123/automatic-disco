// TREE FELLING (V9 LEAD DECISIONS, PHYSICS): a tree is cut and FALLS. The claw (an arm, or the carrier's winch grab)
// works a tree through salvage.ts's claw path, which asks this module first (Salvage.ext):
//   CUT     stroke by stroke the saw goes in on the side away from the fall: chips fly, the tree shudders and starts to
//           lean; on the last stroke it creaks (a recorded creak).
//   FALL    the tree becomes one rigid body (trunk and crown) hinged on the uncut wood at the fall side of the cut: it
//           tips over slowly, then faster, the hinge tears at 45-60 degrees and the butt drops off the stump; it lands
//           with real rotation from the cut, bounces and settles. The crash: a recorded crash heard by distance, the
//           camera shaken by distance, leaves and dust bursting along it, the growth under it flattened, crushing
//           damage to the creatures and robots it lands on. Standing trees in its way are solid (it can hang up).
//   BUCK    the trunk lies there. Stroke by stroke the claw saws a log off its butt end: each LOG is a real item, a
//           physical body that rolls and settles, sized from the trunk (1-4 Log Wood). The claw picks each log up and
//           it flies into the crate in reach (or the hold); the last cut takes the crown off (limbing) and the leafy
//           crown can be stripped for Leaves, or left to rot away.
// The model is the world's own plant (its flora mesh, yaw, scale and growth) drawn standalone with a clip slab
// (floraGL plant3dMaterial `clip`): the stump keeps what is under the cut, the tree what is over it, and every sawn
// end wears the end grain and bark rim of the resource logs. A blast near trees blows them over the same way.
//
//   const F = new Felling(game, physics)        (src/physics/system.ts makes it)
//   F.provider(x, z) -> ExtClaw | null          what salvage asks
//   F.fell(i, dir, push?)                       fell flora plant i toward dir {x, z} now (blasts, QA)
//   F.cut(i, from, strokes?)                    start cutting it as a claw would (QA)
//   F.stroke(i, from)                           one saw stroke as a claw's (a worker's axe, QA): the last one fells it
//   F.buck(t)                                   saw the next log off felled tree t (a worker's bucking, QA)
//   F.trees (each Felled with its logs)          the records (QA)
// Events: tree-cut (the saw went in), tree-falling, tree-crash, log-bucked, log-picked, tree-limbed, tree-cleared.
//
// FLORA CONTRACT (what felling needs from the flora; a flora rebuild keeps these or moves this file with it):
//   floraGL plant3dMaterial(U, atlas, { ..., clip })   the uClip slab (lowest y, highest y, bark only, still) on a posed plant;
//     a still one (falling or down) is left out of the canopy cutaway (floraGL clipCut)
//   Flora.plantGeo(si, v, 0)  .remove(i)  .near(x, z, r, fn)  .impulse(x, z, r, s)  .crown(i)  .U  .tex.tex
//   Flora x/z/bio/sp/species/n, and its per-plant pvar/pseed/state (variant, seed, growth at state[i*12+3]); the instance
//   pose is yaw hash01(i, seed, 41) * 2pi, scale 0.9 + hash01(i, seed, 43) * 0.2 (as Flora draws it)
//   floraMesh KIND/PlantGeo, floraTex BARK, floraHero trunkStyle (bark and the sawn ends)
import * as THREE from 'three';
import type { Game } from '../game/game';
import { G, groups, type PBody, type PhysicsWorld, type Contact, type ShapeSpec, type Q } from '../physics/world';
import type { Chips } from '../physics/chips';
import type { ExtClaw } from '../colony/salvage';
import type { Arm } from '../colony/arms';
import type { Drone } from '../colony/drones';
import type { Flora } from './flora';
import { plant3dMaterial } from './floraGL';
import { KIND, type PlantGeo } from './floraMesh';
import { BARK } from './floraTex';
import { trunkStyle } from './floraHero';
import type { PlantSpecies } from './plantArt';
import { Mesher } from './resources3d/mesh';
import { log as logForm, disc, S as solid } from './resources3d/forms';
import { meshesOf } from './resources3d/mats';
import { hash01 } from '../core/rand';
import { sfx } from '../audio/audio';
import { vfx2d } from '../game/vfx2d';
import { ITEMS } from '../factory/items';
import type { RampName } from '../art/palette';

/** bucked log length (m) and the most Log Wood one log can be */
const LOG_LEN = 1.3, LOG_MAX = 12;
/** the volume (m3) of one Log Wood (the item's own log model is drawn bigger: the thin trunks round here would give one
 *  Log Wood a log at true volume, too little for the first plank rooms) */
const UNIT_VOL = 0.01;
/** seconds of claw work per cut stroke, per bucking cut, per log picked up, per armful of crown stripped */
const STROKE = 2, BUCK_S = 2, PICK_S = 0.9, STRIP_S = 1.5;
/** Leaves in one armful stripped off a felled crown (three armfuls a crown: a beast eats a crown in about 15 minutes) */
const LEAVES_ARMFUL = 16;
/** a crown left lying rots away after this long (s) */
const SLASH_LIFE = 150;
/** seconds after a tree comes down before its stump puts up a shoot; the sapling grows back over its species'
 *  regrow time (world/plantArt.ts, 9 min for a tree), and once full grown it can be felled again (V9 pacing round 3) */
const RESPROUT_S = 45;
const SAVE_KEY = (seed: number) => `oddworld.fell.${seed}`;

/** the flora's per-plant variant, seed and state (its instance records: private there, read here) */
type FloraPriv = { pvar: Uint8Array; pseed: Float32Array; state: Uint8Array };
type Unit = Arm | Drone;
const isArm = (u: Unit): u is Arm => 'hpt' in u;

/** a tree's build: where its trunk runs, how thick, where its crown hangs (tree-local metres: the yawed, scaled plant
 *  standing at the origin) */
interface Shape {
  S: number; yaw: number; H: number;
  cutY: number;
  /** trunk axis per band (band m tall): x, z offsets and radius */
  band: number; nb: number; ax: Float32Array; az: Float32Array; ar: Float32Array;
  crownY: number; crown: THREE.Vector3; crownR: number;
  /** the clear trunk logs come from: cutY .. boleTop */
  boleTop: number;
  /** the stem carries on into the crown up to here */
  stemTop: number;
}
type Phase = 'cut' | 'falling' | 'down' | 'cleared';
export interface LogRec { body: PBody; L: number; r: number; n: number; tree: Felled | null }
export class Felled {
  phase: Phase = 'cut';
  /** cut strokes done / needed, seconds on the current stroke (creak timing), the lean (rad) and its target */
  cuts = 0; strokes = 3; acc = 0; lean = 0; leanTo = 0; shudder = 0; creaked = false;
  /** the fall direction (unit, xz) and the hinge axis */
  readonly dir = new THREE.Vector3(); readonly axis = new THREE.Vector3(); readonly hingeP = new THREE.Vector3();
  release = 0.9; hinge: unknown = null;
  body: PBody | null = null; stump: PBody | null = null;
  t = 0; crashT = -1; stillT = 0;
  /** down and dragging: the crown's limbs dig in once it has bounced */
  dug = false;
  /** what is left of the bole (logs come off its butt end) and whether the crown has been cut off */
  lo = 0; limbed = false;
  logs: LogRec[] = [];
  slashT = 0; stripped = 0;
  readonly pivot = new THREE.Group();
  stumpObj: THREE.Group | null = null;
  top: THREE.Mesh | null = null; clip = new THREE.Vector4(0, 1e9, 0, 0);
  butt: THREE.Object3D | null = null;
  bucked = 0;
  /** seconds down, and whether the stump has put up its shoot */
  sproutT = 0; sprouted = false;
  /** the next bucking cut (tree-local height) when a cutter with a limited reach picked its own, else -1 (LOG_LEN on) */
  cutHi = -1;
  constructor(readonly i: number, readonly sp: PlantSpecies, readonly si: number, readonly v: number, readonly base: THREE.Vector3, readonly sh: Shape, readonly seedF: number, readonly flex: number) {}
  /** a point on the trunk axis at height y (tree-local) */
  axisAt(y: number, out = new THREE.Vector3()) {
    const s = this.sh, k = Math.max(0, Math.min(s.nb - 1.001, y / s.band - 0.5)), a = Math.floor(k), f = k - a, b = Math.min(s.nb - 1, a + 1);
    return out.set(s.ax[a] + (s.ax[b] - s.ax[a]) * f, y, s.az[a] + (s.az[b] - s.az[a]) * f);
  }
  radiusAt(y: number) { const s = this.sh, k = Math.max(0, Math.min(s.nb - 1, Math.round(y / s.band - 0.5))); return s.ar[k]; }
  get mass() { return this.body?.mass() ?? 0; }
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const qOf = (q: THREE.Quaternion): Q => ({ x: q.x, y: q.y, z: q.z, w: q.w });

/** a prism's hull points round a segment a -> b (radii ra, rb), n sides */
function prism(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, n = 7): Float32Array {
  const d = _w.subVectors(b, a).normalize(), u = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(d).normalize() : new THREE.Vector3(1, 0, 0).cross(d).normalize(), w = new THREE.Vector3().crossVectors(d, u);
  const out = new Float32Array(n * 2 * 3);
  for (let e = 0; e < 2; e++) for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, r = e ? rb : ra, c = e ? b : a, o = (e * n + i) * 3;
    out[o] = c.x + (u.x * Math.cos(t) + w.x * Math.sin(t)) * r; out[o + 1] = c.y + (u.y * Math.cos(t) + w.y * Math.sin(t)) * r; out[o + 2] = c.z + (u.z * Math.cos(t) + w.z * Math.sin(t)) * r;
  }
  return out;
}

/** read a plant mesh's build: the trunk walked up band by band from the root (the bark rings nearest the last band's
 *  centre), the crown from its leaves. null: no single trunk to fell */
function analyse(pg: PlantGeo, S: number, yaw: number): Shape | null {
  const pa = pg.geo.attributes.position, ka = pg.geo.attributes.aP;
  if (!pa || !ka) return null;
  const P = pa.array as ArrayLike<number>, K = ka.array as ArrayLike<number>, ks = ka.itemSize, n = pa.count;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  // leaves: the crown
  const ly: number[] = []; let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) { const k = Math.round(K[i * ks + 3]); if (k === KIND.LEAF || k === KIND.MASS) { const y = P[i * 3 + 1]; if (K[i * ks + 1] < -50) continue; ly.push(y); cx += P[i * 3]; cy += y; cz += P[i * 3 + 2]; } }
  const H = pg.H * S;
  let crownY = H * 0.6, crownR = pg.R * S * 0.7;
  const crown = new THREE.Vector3(0, H * 0.7, 0);
  if (ly.length > 12) {
    cx /= ly.length; cy /= ly.length; cz /= ly.length;
    ly.sort((a, b) => a - b); crownY = ly[Math.floor(ly.length * 0.12)] * S;
    let rr = 0, m = 0;
    for (let i = 0; i < n; i++) { const k = Math.round(K[i * ks + 3]); if (k !== KIND.LEAF && k !== KIND.MASS) continue; rr += Math.hypot(P[i * 3] - cx, P[i * 3 + 2] - cz); m++; }
    crownR = Math.max(0.6, (rr / Math.max(1, m)) * S * 1.15);
    crown.set((c * cx - s * cz) * S, cy * S, (s * cx + c * cz) * S);
  }
  // bark: the trunk, band by band, from where the bark's triangles cross each band's middle (a coarse model's rings
  // can lie a metre apart, so its vertices alone leave bands empty)
  const band = 0.3, bu = band / S, nb0 = Math.ceil(pg.H / bu) + 1;
  const I = pg.geo.index?.array as ArrayLike<number> | undefined, nT = I ? Math.floor(I.length / 3) : Math.floor(n / 3), bark: number[] = [];
  for (let t = 0; t < nT; t++) {
    const a = I ? I[t * 3] : t * 3, b = I ? I[t * 3 + 1] : t * 3 + 1, c2 = I ? I[t * 3 + 2] : t * 3 + 2;
    if (Math.round(K[a * ks + 3]) === KIND.BARK && Math.round(K[b * ks + 3]) === KIND.BARK && Math.round(K[c2 * ks + 3]) === KIND.BARK) bark.push(a, b, c2);
  }
  const xs: number[] = [], zs: number[] = [];
  const ax: number[] = [], az: number[] = [], ar: number[] = [];
  let px = 0, pz = 0, pr = -1;
  for (let b = 0; b < nb0; b++) {
    const yc = (b + 0.5) * bu;
    xs.length = 0; zs.length = 0;
    for (let k = 0; k < bark.length; k += 3) for (let e = 0; e < 3; e++) {
      const i = bark[k + e], j = bark[k + ((e + 1) % 3)], yi = P[i * 3 + 1], yj = P[j * 3 + 1];
      if (yi === yj || (yi - yc) * (yj - yc) > 0) continue;
      const f = (yc - yi) / (yj - yi);
      xs.push(P[i * 3] + (P[j * 3] - P[i * 3]) * f); zs.push(P[i * 3 + 2] + (P[j * 3 + 2] - P[i * 3 + 2]) * f);
    }
    if (!xs.length) break;
    let sx = 0, sz = 0, m = 0;
    const lim = pr < 0 ? 1e9 : Math.max(pr * 2.2, pr + 0.12 / S);
    for (let k = 0; k < xs.length; k++) { if (Math.hypot(xs[k] - px, zs[k] - pz) > lim) continue; sx += xs[k]; sz += zs[k]; m++; }
    if (m < 3) break;
    const mx = sx / m, mz = sz / m; let rs = 0, rm = 0;
    for (let k = 0; k < xs.length; k++) { const d = Math.hypot(xs[k] - mx, zs[k] - mz); if (d > lim) continue; rs += d; rm++; }
    const r = rs / Math.max(1, rm);
    if (pr > 0 && r > pr * 1.8) break; // a fork or the crown's limbs spreading: the trunk ends here
    px = mx; pz = mz; pr = r;
    ax.push((c * mx - s * mz) * S); az.push((s * mx + c * mz) * S); ar.push(Math.max(0.04, Math.min(1.2, r * S)));
  }
  if (ax.length < 3) return null;
  const nb = ax.length, trunkTop = nb * band;
  const r0 = ar[Math.min(nb - 1, 1)];
  const cutY = Math.min(0.6, Math.max(0.32, r0 * 1.4));
  const boleTop = Math.max(cutY + 0.5, Math.min(crownY, trunkTop));
  const stemTop = Math.min(H * 0.9, Math.max(boleTop + 0.5, crown.y));
  return { S, yaw, H, cutY, band, nb, ax: Float32Array.from(ax), az: Float32Array.from(az), ar: Float32Array.from(ar), crownY, crown, crownR, boleTop, stemTop };
}

/** the resource bark matching a species' bark style (logs and sawn ends) */
function barkOf(sp: PlantSpecies): { bark: string; rim: string } {
  const slot = trunkStyle(sp, false).slot;
  if (slot === BARK.PEEL) return { bark: 'barkBirch', rim: solid('m_birch', 2) };
  if (slot === BARK.SCALE || slot === BARK.PLATE) return { bark: 'barkPine', rim: solid('m_barkP', 1) };
  return { bark: 'bark', rim: solid('m_bark', 1) };
}
/** a sawn end: the bark rim and the end grain's rings, a disc of radius r at the origin facing up (or down) */
function sawnEnd(r: number, rim: string, seed: number, down: boolean): THREE.Group {
  const M = new Mesher(), n = 11, pts: [number, number, number][] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, k = 1 + (hash01(seed, i, 3) - 0.5) * 0.12; pts.push([Math.cos(a) * r * k, 0, Math.sin(a) * r * k]); }
  disc(M, pts, [0.86], [rim, 'endgrain'], down);
  const g = meshesOf(M.build(), undefined, true);
  g.name = 'sawn-end';
  return g;
}
const logCache = new Map<string, THREE.Group>();
/** a bucked log's model: the resource log (bark, rim, end grain) at this length and radius, centred on its axis */
function logModel(L: number, r: number, bark: string, seed: number): THREE.Object3D {
  const key = `${L.toFixed(2)}|${r.toFixed(3)}|${bark}|${seed % 4}`;
  let g = logCache.get(key);
  if (!g) {
    const M = new Mesher();
    M.at([0, -r, 0], [0, 0, 0], 1, () => logForm(M, { len: L, r, seed: 101 + (seed % 4) * 7, bark, taper: 0.035, n: 10 }));
    g = meshesOf(M.build(), undefined, true);
    logCache.set(key, g);
  }
  const o = g.clone(); o.name = 'log';
  return o;
}

export class Felling {
  readonly trees: Felled[] = [];
  readonly byPlant = new Map<number, Felled>();
  /** standing trees near a fall, solid (fixed trunk colliders) */
  private proxies = new Map<number, PBody>();
  private saveT = 5; private dirty = false; private proxyT = 0;
  constructor(readonly g: Game, readonly P: PhysicsWorld, readonly chips: Chips | null) {
    P.onExplode((at, r, power) => this.blast(at, r, power));
  }
  private get F(): Flora { return this.g.world.flora; }
  private get FP(): FloraPriv { return this.g.world.flora as unknown as FloraPriv; }
  private gy(x: number, z: number) { const N = this.g.region.N; return this.g.region.heightAt(Math.max(0, Math.min(N - 0.01, x)), Math.max(0, Math.min(N - 0.01, z))); }

  // ------------------------------------------------------------------ which trees can be felled
  /** flora plant i as a tree that can be felled: its species, variant, instance pose and build; null if it is not one */
  private treeOf(i: number) {
    const F = this.F;
    if (i < 0 || i >= F.n || F.bio[i] <= 0.35) return null;
    const sp = F.species[F.sp[i]]; if (!sp?.tree) return null;
    if (this.g.veyr?.isGrafted?.(i)) return null;
    const FP = this.FP, si = F.sp[i], v = FP.pvar[i], sd = FP.pseed[i];
    const pg = F.plantGeo(si, v, 0); if (!pg) return null;
    const yaw = hash01(i, sd, 41) * Math.PI * 2, sc = 0.9 + hash01(i, sd, 43) * 0.2, grow = Math.max(0.3, FP.state[i * 12 + 3] / 255);
    const moss = this.g.world.mossAtXZ(F.x[i], F.z[i]), gm = 1 - Math.max(1 - F.bio[i], Math.max(0, Math.min(1, (moss - 0.4) * 1.8))) * 0.45; // (as the flora shader withers it)
    const sh = analyse(pg, sc * grow * gm, yaw); if (!sh) return null;
    const base = new THREE.Vector3(F.x[i], this.g.region.heightAt(F.x[i], F.z[i]), F.z[i]);
    return { sp, si, v, sd, sc: sc * grow, sh, base, seedF: hash01(i, 7, sd), flex: 0.8 + hash01(i, 3, sd) * 0.4 };
  }
  /** take plant i out of the flora and stand our own copy of it there (stump + the part that will fall) */
  private take(i: number): Felled | null {
    const ex = this.byPlant.get(i); if (ex) return ex;
    const T = this.treeOf(i); if (!T) return null;
    const t = new Felled(i, T.sp, T.si, T.v, T.base, T.sh, T.seedF, T.flex);
    t.lo = T.sh.cutY;
    const F = this.F, pg = F.plantGeo(T.si, T.v, 0)!;
    const sp = T.sp, flexK: Record<string, number> = { palm: 0.06, shrub: 0.12 }, decid = ['broadleaf', 'umbrella', 'shrub', 'weeper', 'bloom'].includes(sp.arch);
    const mk = (clip: THREE.Vector4) => {
      const m = plant3dMaterial(F.U, F.tex.tex, { uH: pg.H, uFlex: flexK[sp.arch] ?? 0.04, uPushK: 0, lod: { value: new THREE.Vector4(-2, -1, 1e9, 1e9 + 1) }, decid, clip: { value: clip } });
      const g = new THREE.InstancedBufferGeometry();
      g.index = pg.geo.index;
      for (const [name, a] of Object.entries(pg.geo.attributes)) g.setAttribute(name, a);
      g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array([T.base.x, T.base.y, T.base.z, T.sh.yaw]), 4));
      g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array([T.sc, -1, T.seedF, T.flex]), 4));
      g.instanceCount = 1;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(T.base.x, T.base.y + T.sh.H * 0.5, T.base.z), T.sh.H * 0.75 + T.sh.crownR);
      const mesh = new THREE.Mesh(g, m.mat);
      mesh.customDepthMaterial = m.depth as THREE.MeshDepthMaterial;
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.position.set(-T.base.x, -T.base.y, -T.base.z);
      return mesh;
    };
    // the part that falls (the clip's lower bound is the cut; still while it stands? it sways like the rest until cut)
    t.clip.set(T.sh.cutY, 1e9, 0, 0);
    t.top = mk(t.clip); t.top.name = `felled:${sp.arch}`;
    t.pivot.add(t.top);
    t.pivot.position.copy(T.base);
    const { rim } = barkOf(sp);
    t.butt = sawnEnd(t.radiusAt(T.sh.cutY + 0.05), rim, i, true);
    t.butt.position.copy(t.axisAt(T.sh.cutY + 0.002)); t.butt.visible = false;
    t.pivot.add(t.butt);
    this.g.world.scene.add(t.pivot);
    // the stump: what is under the cut, its sawn top, a solid body
    const st = new THREE.Group(); st.position.copy(T.base);
    const sm = mk(new THREE.Vector4(-1e9, T.sh.cutY, 0, 1)); st.add(sm);
    const top = sawnEnd(t.radiusAt(T.sh.cutY), rim, i + 7, false); top.position.copy(t.axisAt(T.sh.cutY)); top.visible = false; top.name = 'stump-top';
    st.add(top);
    t.stumpObj = st; st.visible = false;
    this.g.world.scene.add(st);
    // the flora's own instance goes (its shader collapses it), ours stands in its place
    F.remove(i);
    this.byPlant.set(i, t); this.trees.push(t);
    return t;
  }
  /** fall direction: away from `from`, turned up to 60 degrees toward the side with the fewest standing trees in the way;
   *  for a cutter that can only work within reach (an arm on the pod), up to 140 degrees round (along or across the
   *  arm's ring, never onto the pod), so that the trunk lies where it can buck it */
  private aim(t: Felled, from: { x: number; z: number }, reach?: (x: number, z: number) => boolean) {
    const b = t.base, a0 = Math.atan2(b.z - from.z, b.x - from.x), F = this.F, H = t.sh.H, K = reach ? 7 : 3;
    // the lying bole, every 0.4 m (and half a metre on: the butt kicks forward off the hinge and the trunk settles)
    const ys: number[] = [];
    for (let y = t.sh.cutY + 0.5; y < t.sh.boleTop + 0.01; y += 0.4) ys.push(y);
    let best = a0, bs = Infinity;
    for (let k = -K; k <= K; k++) {
      const a = a0 + k * 0.35, dx = Math.cos(a), dz = Math.sin(a);
      let s = Math.abs(k) * 0.35;
      if (reach && ys.length) {
        let out = 0;
        for (const y of ys) out += !reach(b.x + dx * y, b.z + dz * y) ? 1 : !reach(b.x + dx * (y + 0.5), b.z + dz * (y + 0.5)) ? 0.4 : 0;
        s += (8 * out) / ys.length;
      }
      // against the tree's own lean (its weight behind the hinge that way): it takes a hard shove to go over
      s += this.backLean(t, dx, dz) * 4;
      F.near(b.x + dx * H * 0.55, b.z + dz * H * 0.55, H * 0.6, (j) => {
        if (j === t.i || F.bio[j] <= 0.2 || !F.species[F.sp[j]]?.tree) return;
        const rx = F.x[j] - b.x, rz = F.z[j] - b.z, along = rx * dx + rz * dz, off = Math.abs(rx * dz - rz * dx);
        if (along > 0.5 && along < H && off < 1.2 + (along > H * 0.55 ? t.sh.crownR * 0.6 : 0)) s += 1;
      });
      // the pod and its machines: never fall onto them
      const pod = this.g.colony?.pod;
      if (pod) { const rx = pod.x - b.x, rz = pod.z - b.z, along = rx * dx + rz * dz, off = Math.abs(rx * dz - rz * dx); if (along > 0 && along < H + 3 && off < 4.5) s += 50; }
      if (s < bs) { bs = s; best = a; }
    }
    t.dir.set(Math.cos(best), 0, Math.sin(best));
    t.axis.set(t.dir.z, 0, -t.dir.x);
    t.hingeP.copy(t.base).add(t.axisAt(t.sh.cutY, _v)).addScaledVector(t.dir, t.radiusAt(t.sh.cutY) * 0.8);
  }

  // ------------------------------------------------------------------ cutting
  /** start cutting plant i as a claw at `from` would: the tree is ours, aimed away from `from` */
  /** how far (rad) tree t standing upright must turn toward (dx, dz) about its hinge before its weight is over the
   *  hinge (0 if it already leans that way): the trunk as a tapered pole, the crown 0.45 of its weight (colliders) */
  private backLean(t: Felled, dx: number, dz: number) {
    const sh = t.sh, a = t.axisAt(sh.cutY + 0.02, new THREE.Vector3()), b = t.axisAt(sh.stemTop, new THREE.Vector3());
    const ra = t.radiusAt(a.y), rb = Math.max(0.05, t.radiusAt(Math.min(sh.stemTop, sh.boleTop)) * 0.8);
    const f = (ra * ra + 2 * ra * rb + 3 * rb * rb) / (4 * (ra * ra + ra * rb + rb * rb)), k = 0.45;
    const cx = (a.x + (b.x - a.x) * f + k * sh.crown.x) / (1 + k), cy = (a.y + (b.y - a.y) * f + k * sh.crown.y) / (1 + k), cz = (a.z + (b.z - a.z) * f + k * sh.crown.z) / (1 + k);
    const h0 = t.axisAt(sh.cutY, new THREE.Vector3()), r0 = t.radiusAt(sh.cutY) * 0.8;
    const L = (cx - h0.x - dx * r0) * dx + (cz - h0.z - dz * r0) * dz, h = cy - h0.y;
    return Math.max(0, -Math.atan2(L, Math.max(0.3, h)));
  }
  cut(i: number, from: { x: number; z: number }, strokes?: number, reach?: (x: number, z: number) => boolean): Felled | null {
    const t = this.take(i); if (!t) return null;
    if (t.phase === 'cut' && t.cuts === 0 && t.acc === 0) {
      this.aim(t, from, reach);
      t.strokes = strokes ?? Math.max(2, Math.min(4, Math.round(t.radiusAt(t.sh.cutY) / 0.1)));
      t.stumpObj!.visible = true;
      this.g.emit('tree-cut', { x: t.base.x, z: t.base.z, species: t.sp.name });
    }
    return t;
  }
  /** one stroke of the saw on plant i from `from` (what a claw's stroke does): chips, the lean; the last one fells it */
  stroke(i: number, from: { x: number; z: number }): Felled | null {
    const t = this.cut(i, from); if (!t || t.phase !== 'cut') return t;
    this.cutWork(t, STROKE * 0.5); this.cutStroke(t);
    return t;
  }
  private cutPoint(t: Felled, out = new THREE.Vector3()) { return out.copy(t.base).add(t.axisAt(t.sh.cutY, _a)).addScaledVector(t.dir, -t.radiusAt(t.sh.cutY)); }
  /** the saw in the cut for dt: chips, the creak on the last stroke */
  private cutWork(t: Felled, dt: number) {
    if (t.phase !== 'cut') return;
    t.acc += dt;
    const p = this.cutPoint(t, _b);
    if (this.chips && Math.random() < dt * 14) this.chips.spray('wood', p, 1 + (Math.random() < 0.4 ? 1 : 0), { dir: { x: -t.dir.x, y: 0.5, z: -t.dir.z }, speed: 2.6, spread: 0.55, size: 0.9 });
    if (this.chips && Math.random() < dt * 2) this.chips.spray('bark', p, 1, { dir: { x: -t.dir.x, y: 0.3, z: -t.dir.z }, speed: 1.6, spread: 0.6 });
    t.shudder = Math.max(t.shudder, 0.0035);
    if (!t.creaked && t.cuts >= t.strokes - 1) {
      t.creaked = true;
      sfx('tree-creak', Math.max(0.8, Math.min(1.25, 11 / t.sh.H)), this.g.audible(t.base.x, t.base.z));
    }
  }
  /** a cut stroke done: the cut deepens, the tree leans; the last one fells it */
  private cutStroke(t: Felled): number {
    if (t.phase !== 'cut') return 0;
    t.cuts++; t.acc = 0;
    t.leanTo = Math.min(0.035, t.cuts * 0.009);
    t.shudder = 0.012;
    const p = this.cutPoint(t, _b);
    this.chips?.spray('wood', p, 7, { dir: { x: -t.dir.x, y: 0.6, z: -t.dir.z }, speed: 3, spread: 0.6 });
    vfx2d.play('dust', p.x, p.y - 0.2, p.z, { scale: 0.5, ramp: 'soil' as RampName });
    if (t.cuts >= t.strokes) this.startFall(t, 0.18);
    this.dirty = true;
    return 0;
  }

  // ------------------------------------------------------------------ the fall
  /** fell flora plant i toward dir now (a blast, the QA): `push` scales the shove (1 a nudge) */
  fell(i: number, dir: { x: number; z: number }, push = 1): Felled | null {
    const t = this.take(i); if (!t || t.phase !== 'cut') return t;
    const b = t.base; this.aim(t, { x: b.x - dir.x, z: b.z - dir.z });
    // no choosing a gap for a blast: straight along it
    const l = Math.hypot(dir.x, dir.z) || 1; t.dir.set(dir.x / l, 0, dir.z / l); t.axis.set(t.dir.z, 0, -t.dir.x);
    t.hingeP.copy(t.base).add(t.axisAt(t.sh.cutY, _v)).addScaledVector(t.dir, t.radiusAt(t.sh.cutY) * 0.8);
    t.stumpObj!.visible = true;
    this.startFall(t, 0.18 * push);
    return t;
  }
  private colliders(t: Felled, lo: number, withBole: boolean): ShapeSpec[] {
    const sh = t.sh, out: ShapeSpec[] = [];
    const top = withBole ? sh.stemTop : sh.stemTop;
    const a = t.axisAt(withBole ? lo + 0.02 : sh.boleTop + 0.02, new THREE.Vector3()), b = t.axisAt(top, new THREE.Vector3());
    const ra = t.radiusAt(a.y), rb = Math.max(0.05, t.radiusAt(Math.min(top, sh.boleTop)) * 0.8);
    if (b.y - a.y > 0.1) out.push({ shape: { t: 'hull', pts: prism(a, b, ra, rb) }, density: 720, friction: 0.75, restitution: 0.12 });
    // the crown: three overlapping balls round its centre (a wide, springy footprint when it lands; it does not roll)
    const R = sh.crownR, mT = Math.PI * ra * ra * Math.max(0.3, b.y - a.y) * 720, vC = 3 * (4 / 3) * Math.PI * (R * 0.55) ** 3;
    const dens = Math.max(12, Math.min(260, (mT * 0.45) / vC));
    for (let k = 0; k < 3; k++) {
      const an = (k / 3) * Math.PI * 2 + sh.yaw;
      out.push({ shape: { t: 'ball', r: R * 0.55 }, at: { x: sh.crown.x + Math.cos(an) * R * 0.38, y: sh.crown.y + (k - 1) * R * 0.12, z: sh.crown.z + Math.sin(an) * R * 0.38 }, density: dens, friction: 0.9, restitution: 0.22 });
    }
    return out;
  }
  private startFall(t: Felled, push: number) {
    const P = this.P;
    t.phase = 'falling'; t.t = 0; t.release = 0.75 + hash01(t.i, 3, 9) * 0.3;
    // the standing trees round it become solid (it can hang up on them)
    this.proxiesNear(t.base.x, t.base.z, t.sh.H + 3);
    const sp = this.proxies.get(t.i); if (sp) { P.remove(sp); this.proxies.delete(t.i); }
    // the stump
    const r0 = t.radiusAt(t.sh.cutY);
    const sa = t.axisAt(0, new THREE.Vector3()).add(t.base), sb = t.axisAt(t.sh.cutY, new THREE.Vector3()).add(t.base);
    t.stump = P.addBody({ kind: 'stump', type: 'fixed', pos: { x: 0, y: 0, z: 0 }, shapes: [{ shape: { t: 'hull', pts: prism(sa, sb, r0 * 1.1, r0) } }], group: G.STATIC, data: t });
    // while the hinge wood holds, the butt turns on the stump's edge: the stump is solid to it only once it tears
    stumpSolid(t, false);
    (t.stumpObj!.getObjectByName('stump-top') as THREE.Object3D).visible = true;
    // the body: posed as the tree stands now (with its lean), hinged on the uncut wood at the fall side
    const q = _q.setFromAxisAngle(t.axis, t.lean);
    const pos = _v.copy(t.base).sub(t.hingeP).applyQuaternion(q).add(t.hingeP);
    t.body = P.addBody({ kind: 'trunk', pos, rot: qOf(q), shapes: this.colliders(t, t.lo, true), obj: t.pivot, group: G.TRUNK, collide: G.ALL, events: true, settle: false, budget: false, damping: [0.02, 0.08], data: t });
    t.butt!.visible = true;
    t.clip.w = 1;
    t.hinge = P.hinge(null, t.body, t.hingeP, t.axis);
    // the shove that starts it: at the top, toward the fall. A tree whose weight is still behind the hinge (it leans
    // back from the fall) gets the shove a wedge would give: enough to carry its weight up over the hinge line
    const top = t.body.toWorld({ x: t.sh.crown.x, y: t.sh.crown.y, z: t.sh.crown.z }, new THREE.Vector3());
    const com = t.body.com(new THREE.Vector3()).sub(t.hingeP), L = com.x * t.dir.x + com.z * t.dir.z, R = Math.hypot(L, com.y);
    const back = Math.max(0, -Math.atan2(L, Math.max(0.3, com.y))), topH = Math.max(1, top.y - t.hingeP.y);
    if (back > 0) push = Math.max(push, 1.5 * back * R * Math.sqrt(1.3 * 9.81 * R) / topH + 0.1);
    P.impulse(t.body, { x: t.dir.x * t.body.mass() * push, y: 0, z: t.dir.z * t.body.mass() * push }, top);
    P.onContact(t.body, (c) => this.onHit(t, c));
    this.g.emit('tree-falling', { x: t.base.x, z: t.base.z, species: t.sp.name, dir: { x: t.dir.x, z: t.dir.z } });
    this.dirty = true;
  }
  /** the tree (or its trunk) hits something */
  private onHit(t: Felled, c: Contact) {
    if (!c.started || c.otherKind === 'stump' || c.otherKind === 'anchor') return;
    const b = t.body; if (!b) return;
    if (t.phase === 'falling' && t.crashT < 0 && (c.speed > 1.6 || this.tilt(b) > 1.15)) { this.crash(t, c.point); return; }
    // the bounces after
    if (c.speed > 1.3 && t.t > 0.2) {
      const v = this.g.audible(c.point.x, c.point.z) * Math.min(1, c.speed / 6);
      if (v > 0.03) sfx(Math.random() < 0.5 ? 'crack' : 'hit', 0.55, v * 0.5);
      vfx2d.play('dust', c.point.x, c.point.y, c.point.z, { scale: 0.6 + Math.min(1, c.speed / 5), ramp: 'soil' as RampName });
    }
  }
  private tilt(b: PBody) { return Math.acos(Math.max(-1, Math.min(1, _w.set(0, 1, 0).applyQuaternion(b.quat).y))); }
  /** it comes down: the crash heard and felt by distance, leaves and dust, the growth flattened, what is under it hurt */
  private crash(t: Felled, at: THREE.Vector3) {
    const g = this.g, b = t.body!; t.crashT = t.t;
    const H = t.sh.H, mk = Math.max(0.4, Math.min(1.5, H / 11));
    const cw = b.toWorld({ x: t.sh.crown.x, y: t.sh.crown.y, z: t.sh.crown.z }, new THREE.Vector3());
    const v = g.audible(at.x, at.z);
    sfx('tree-crash', Math.max(0.75, Math.min(1.3, 11 / H)), Math.min(1, v * 1.1));
    const ct = g.cam.target, d = Math.hypot(cw.x - ct.x, cw.z - ct.z), k = Math.max(0, 1 - d / 55);
    if (k > 0) g.cam.shake(0.2 * mk * k * k, 0.55 + 0.35 * k);
    // along the trunk: dust, bark; under the crown: leaves, clods; the growth under it all flattened
    const F = g.world.flora, n = Math.max(2, Math.ceil(H / 1.2));
    for (let s = 0; s <= n; s++) {
      const y = t.lo + (t.sh.stemTop - t.lo) * (s / n), p = b.toWorld(t.axisAt(y, _a), _b), gy = this.gy(p.x, p.z);
      if (p.y - gy < 1.6) {
        vfx2d.play('dust', p.x, gy + 0.05, p.z, { scale: 1.1 + t.radiusAt(y) * 3, ramp: 'soil' as RampName, delay: s * 0.025 });
        if (s % 2 === 0) this.chips?.spray('bark', { x: p.x, y: gy + 0.2, z: p.z }, 2, { speed: 2.2, spread: 0.8, up: 1.2 });
      }
      F.impulse(p.x, p.z, 1.2 + t.radiusAt(y), 2.6);
    }
    const leaf = t.sp.leaf, gyc = this.gy(cw.x, cw.z);
    for (let s = 0; s < 9; s++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * t.sh.crownR;
      vfx2d.play('leaves', cw.x + Math.cos(a) * r, gyc + 0.4 + Math.random() * 1.4, cw.z + Math.sin(a) * r, { scale: 1.3 + Math.random() * 0.8, tint: leaf, vel: [Math.cos(a) * 1.5, 2 + Math.random() * 2.5, Math.sin(a) * 1.5], grav: 2.2, delay: Math.random() * 0.15 });
    }
    g.fx.burst(cw.x, gyc + 0.8, cw.z, 26, leaf, { speed: 3.2, up: 3, size: 2.6, life: 1.6, grav: 2.5, spread: t.sh.crownR });
    vfx2d.play('dust', cw.x, gyc, cw.z, { scale: 1.6 + t.sh.crownR * 0.6, ramp: 'soil' as RampName });
    this.chips?.spray('dirt', { x: cw.x, y: gyc + 0.1, z: cw.z }, 10, { speed: 3, spread: 0.9, up: 1.5 });
    F.impulse(cw.x, cw.z, t.sh.crownR * 1.3, 3);
    // crushing: what it lands on
    const dmg = 22 + 38 * mk, hit = (x: number, z: number, r: number) => {
      g.world.near(x, z, r, (c) => { if (!c.dead && !c.canFly) g.world.damage(c, dmg * (c.size < 0.8 ? 1.4 : 1), null); });
      for (const rb of g.robots) if (!rb.dead && Math.hypot(rb.x - x, rb.z - z) < r) rb.damage(dmg * 0.6, { x: t.base.x, z: t.base.z });
    };
    for (let s = 0; s <= n; s += 2) { const p = b.toWorld(t.axisAt(t.lo + (t.sh.stemTop - t.lo) * (s / n), _a), _b); hit(p.x, p.z, 0.9 + t.radiusAt(t.lo)); }
    hit(cw.x, cw.z, t.sh.crownR * 0.8);
    g.emit('tree-crash', { x: cw.x, z: cw.z, species: t.sp.name, h: H });
  }

  // ------------------------------------------------------------------ bucking, limbing, picking up
  /** what the claw should do next on a felled tree, and where: a log to pick up, the next cut, the crown */
  private next(t: Felled): { k: 'pick'; log: LogRec; at: THREE.Vector3 } | { k: 'buck' | 'strip'; at: THREE.Vector3 } | null {
    if (t.phase !== 'down') return null;
    const pod = this.g.colony?.pod;
    let best: LogRec | null = null, bd = Infinity;
    for (const l of t.logs) { const p = l.body.pos, d = pod ? Math.hypot(p.x - pod.x, p.z - pod.z) : 0; if (d < bd) { bd = d; best = l; } }
    if (best) return { k: 'pick', log: best, at: best.body.pos.clone() };
    const b = t.body; if (!b) return null;
    if (!t.limbed) return { k: 'buck', at: b.toWorld(t.axisAt(t.cutHi > t.lo + 0.3 ? t.cutHi : Math.min(t.sh.boleTop, t.lo + LOG_LEN), _a), new THREE.Vector3()) };
    if (t.stripped < 3) return { k: 'strip', at: b.toWorld({ x: t.sh.crown.x, y: t.sh.crown.y, z: t.sh.crown.z }, new THREE.Vector3()) };
    return null;
  }
  /** saw a log off the trunk's butt end (the last one takes the crown off with it); 0 (the logs are picked up after) */
  buck(t: Felled): number {
    const P = this.P, b = t.body; if (!b || t.limbed) return 0;
    const lo = t.lo, want = t.cutHi > lo + 0.3 ? t.cutHi : lo + LOG_LEN, last = t.sh.boleTop - want < LOG_LEN * 0.6, hi = last ? t.sh.boleTop : want;
    t.cutHi = -1;
    const L = hi - lo;
    if (L > 0.35) {
      const a = b.toWorld(t.axisAt(lo, _a), new THREE.Vector3()), e = b.toWorld(t.axisAt(hi, _a), new THREE.Vector3());
      const mid = a.clone().add(e).multiplyScalar(0.5), d = e.clone().sub(a).normalize();
      const r = Math.max(0.05, t.radiusAt((lo + hi) / 2) * 0.95);
      const n = Math.max(1, Math.min(LOG_MAX, Math.round((Math.PI * r * r * L) / UNIT_VOL)));
      const q = new THREE.Quaternion().setFromUnitVectors(_w.set(1, 0, 0), d);
      const { bark } = barkOf(t.sp);
      const obj = logModel(L, r, bark, t.i + t.bucked);
      const lv = b.rb.linvel();
      const lb = P.addBody({ kind: 'log', pos: mid, rot: qOf(q), vel: { x: lv.x, y: lv.y, z: lv.z }, shapes: [{ shape: { t: 'hull', pts: prism(new THREE.Vector3(-L / 2, 0, 0), new THREE.Vector3(L / 2, 0, 0), r, r * 0.94) } }], density: 650, friction: 0.8, restitution: 0.08, damping: [0.12, 0.45], obj, group: G.ITEM, events: true, expire: 'freeze' });
      const rec: LogRec = { body: lb, L, r, n, tree: t };
      lb.data = rec;
      t.logs.push(rec);
      P.onContact(lb, (c) => { if (c.started && c.speed > 1.4) { const v = this.g.audible(c.point.x, c.point.z) * Math.min(1, c.speed / 5); if (v > 0.03) sfx('hit', 0.6, v * 0.45); } });
      this.g.emit('log-bucked', { x: mid.x, z: mid.z, n, len: L });
    }
    t.bucked++;
    const cp = b.toWorld(t.axisAt(hi, _a), new THREE.Vector3());
    this.chips?.spray('wood', cp, 9, { speed: 2.4, spread: 0.8, up: 1.2, size: 0.8 });
    sfx('crack', 1.15, this.g.audible(cp.x, cp.z) * 0.6);
    if (last) {
      // limbed: what is left is the crown on its stem
      t.limbed = true; t.lo = t.sh.boleTop;
      t.clip.x = t.sh.boleTop;
      P.setShapes(b, this.colliders(t, t.lo, false), { group: G.TRUNK, events: true });
      vfx2d.play('leaves', cp.x, cp.y + 0.5, cp.z, { scale: 1.4, tint: t.sp.leaf, vel: [0, 2, 0], grav: 2 });
      this.g.emit('tree-limbed', { x: cp.x, z: cp.z });
    } else {
      t.lo = hi + 0.01;
      t.clip.x = t.lo;
      P.setShapes(b, this.colliders(t, t.lo, true), { group: G.TRUNK, events: true });
    }
    // the sawn butt end moves up the trunk
    if (t.butt) { t.butt.removeFromParent(); disposeObj(t.butt); }
    t.butt = sawnEnd(t.radiusAt(t.lo + 0.05), barkOf(t.sp).rim, t.i + t.bucked * 13, true);
    t.butt.position.copy(t.axisAt(t.lo + 0.002)); t.pivot.add(t.butt);
    b.rb.wakeUp();
    this.dirty = true;
    return 0;
  }
  /** a log comes up in the claw: it flies to the crate as itself */
  private pick(l: LogRec): { n: number; obj?: THREE.Object3D } {
    const obj = l.body.obj;
    l.body.obj = null; // the flight takes the model; the body goes
    this.P.remove(l.body);
    const t = l.tree; if (t) { const k = t.logs.indexOf(l); if (k >= 0) t.logs.splice(k, 1); }
    this.g.emit('log-picked', { n: l.n, x: l.body.pos.x, z: l.body.pos.z });
    this.dirty = true;
    if (t) this.checkCleared(t);
    return { n: ITEMS['wood'] ? l.n : 0, obj: obj ?? undefined };
  }
  /** an armful of the crown comes away (Leaves); the third takes the last of it */
  private strip(t: Felled): number {
    const b = t.body; if (!b) return 0;
    t.stripped++;
    const cw = b.toWorld({ x: t.sh.crown.x, y: t.sh.crown.y, z: t.sh.crown.z }, new THREE.Vector3());
    vfx2d.play('leaves', cw.x, cw.y, cw.z, { scale: 1.4, tint: t.sp.leaf, vel: [0, 1.5, 0], grav: 2 });
    sfx('crack', 1.4, this.g.audible(cw.x, cw.z) * 0.4);
    // the crown is torn away from the stem end, armful by armful, then gone
    t.clip.x = t.sh.boleTop + (t.sh.H - t.sh.boleTop) * (t.stripped / 3);
    if (t.stripped >= 3) this.removeSlash(t);
    this.dirty = true;
    // (an armful is a few Leaves: a crown of three gave three, a tenth of a cage trap's bait and a straw bed)
    return ITEMS['leaves'] ? LEAVES_ARMFUL : 0;
  }
  private removeSlash(t: Felled) {
    if (t.body) { t.body.obj = null; this.P.remove(t.body); t.body = null; }
    t.pivot.removeFromParent(); disposeObj(t.pivot);
    this.checkCleared(t);
  }
  private checkCleared(t: Felled) {
    if (t.body || t.logs.length || t.phase === 'cleared') return;
    t.phase = 'cleared';
    this.g.emit('tree-cleared', { x: t.base.x, z: t.base.z });
  }

  // ------------------------------------------------------------------ what the claw finds (salvage.ts asks)
  /** the claw source at (x, z): a log, a felled trunk or crown, a tree being cut or falling, a standing tree */
  provider(x: number, z: number): ExtClaw | null {
    // logs first (the claw picks up what it just sawed off before it saws again)
    for (const t of this.trees) for (const l of t.logs) { if (segDist(x, z, l.body, l.L) < l.r + 0.45) return this.pickClaw(l); }
    for (const t of this.trees) {
      if (t.phase === 'cleared') continue;
      const b = t.base, dStump = Math.hypot(x - b.x, z - b.z);
      if (t.phase === 'cut') { if (dStump < 1.3) return this.cutClaw(t.i); continue; }
      // (the claw that cut it works from within 1.3 m of the stump: it keeps its job through the fall and after)
      if (t.phase === 'falling') { if (dStump < 1.45 || (t.body && this.nearTrunk(t, x, z, 0.6))) return this.waitClaw(t); continue; }
      // down: the bole to buck, the crown to strip; at the stump, whatever is next
      if (!t.body) continue;
      if (!t.limbed && this.nearTrunk(t, x, z, 0.55)) return this.workClaw(t);
      if (t.limbed && t.stripped < 3) { const c = t.body.toWorld({ x: t.sh.crown.x, y: t.sh.crown.y, z: t.sh.crown.z }, _v); if (Math.hypot(x - c.x, z - c.z) < t.sh.crownR * 0.9) return this.workClaw(t); }
      if (dStump < 1.45 && this.next(t)) return this.workClaw(t);
    }
    // a standing tree
    const F = this.F; let tree = -1, bd = 1.3 * 1.3;
    F.near(x, z, 1.3, (i, d2) => { if (d2 < bd && F.bio[i] > 0.35 && F.species[F.sp[i]]?.tree) { bd = d2; tree = i; } });
    if (tree >= 0 && !this.byPlant.has(tree) && this.treeOf(tree)) return this.cutClaw(tree);
    return null;
  }
  private nearTrunk(t: Felled, x: number, z: number, pad: number) {
    const b = t.body!; const a = b.toWorld(t.axisAt(t.lo, _a), _a), e = b.toWorld(t.axisAt(t.limbed ? t.sh.stemTop : t.sh.boleTop, _b), _b);
    return pointSeg(x, z, a.x, a.z, e.x, e.z) < t.radiusAt(t.lo) + pad;
  }
  private cutClaw(i: number): ExtClaw {
    const self = this;
    // the cutter stands at the pod (the arms are mounted on it, the drones fly from it): the tree falls away from it
    const from = (by: Unit) => { const pod = self.g.colony?.pod; if (pod) return { x: pod.x, z: pod.z }; const p = by.tip(_v); return { x: p.x, z: p.z }; };
    // an arm bucks only what it reaches: the tree is laid down inside its sector
    const reach = (by: Unit) => (isArm(by) ? (x: number, z: number) => by.inReach(x, z) : undefined);
    return {
      name: 'Tree', item: 'wood', tree: i, stroke: STROKE,
      work(dt, _tip, by) { const t = self.cut(i, from(by), undefined, reach(by)); if (t) self.cutWork(t, dt); },
      done(_tip, by) { const t = self.cut(i, from(by), undefined, reach(by)); return t ? self.cutStroke(t) : 0; },
    };
  }
  private waitClaw(t: Felled): ExtClaw {
    // the claw waits (its stroke clock held at zero) until the tree is down, then goes to the first cut
    return { name: 'Falling tree', item: 'wood', stroke: 1e9, work: (_dt, _tip, by) => { zeroAcc(by); if (t.phase === 'down') this.retarget(t, by); }, done: () => 0 };
  }
  private workClaw(t: Felled): ExtClaw {
    const self = this, nx = this.next(t);
    if (!nx) return { name: 'Felled tree', item: 'wood', stroke: 1e9, done: () => 0 };
    if (nx.k === 'pick') return this.pickClaw(nx.log);
    const strip = nx.k === 'strip';
    return {
      name: strip ? 'Crown' : 'Felled trunk', item: strip ? 'leaves' : 'wood', stroke: strip ? STRIP_S : BUCK_S,
      work(dt, _tip, by) {
        self.retarget(t, by);
        const w = self.next(t); if (!w || !self.chips) return;
        if (Math.random() < dt * (strip ? 4 : 12)) self.chips.spray(strip ? 'bark' : 'wood', { x: w.at.x, y: w.at.y + 0.1, z: w.at.z }, 1, { speed: 2, spread: 0.7, up: 1 });
      },
      done() { const w = self.next(t); if (!w) return 0; return w.k === 'buck' ? self.buck(t) : w.k === 'strip' ? self.strip(t) : 0; },
    };
  }
  private pickClaw(l: LogRec): ExtClaw {
    return {
      name: 'Log', item: 'wood', stroke: PICK_S,
      work: (_dt, _tip, by) => { const p = this.logSpot(l, by); this.moveJob(by, p.x, p.z); },
      done: (_tip, by) => {
        if (l.body.removed) return 0;
        const r = this.pick(l);
        // on to the next piece of this tree, if any
        const t = l.tree; if (t) this.retarget(t, by);
        return r;
      },
    };
  }
  /** point a unit's job at the next piece of work on tree t (it gives up if that is out of its reach) */
  private retarget(t: Felled, by: Unit) {
    const w = this.next(t);
    if (!w) {
      if (t.phase !== 'falling') this.endJob(by, `the ${t.sp.name.toLowerCase()} is cleared`);
      return;
    }
    // an arm that cannot reach the spot works the nearest one it can: a shorter or longer log, the log's other end,
    // the near side of the crown
    if (isArm(by) && !by.inReach(w.at.x, w.at.z)) {
      const alt = w.k === 'pick' ? this.logSpot(w.log, by) : w.k === 'buck' ? this.reachCut(t, by) : this.reachCrown(t, by);
      if (alt) w.at.copy(alt);
    }
    this.moveJob(by, w.at.x, w.at.z);
  }
  /** a bucking cut the arm reaches: the tree-local height nearest a standard log length on (kept in t.cutHi) */
  private reachCut(t: Felled, by: Arm): THREE.Vector3 | null {
    const b = t.body; if (!b) return null;
    const lo = t.lo, top = Math.min(t.sh.boleTop, lo + LOG_LEN * 2), want = Math.min(t.sh.boleTop, lo + LOG_LEN);
    let best = -1, bd = Infinity;
    for (let y = lo + 0.45; y <= top + 1e-3; y += 0.1) {
      const p = b.toWorld(t.axisAt(y, _a), _b);
      if (Math.abs(y - want) < bd && by.inReach(p.x, p.z)) { bd = Math.abs(y - want); best = y; }
    }
    if (best < 0) return null;
    t.cutHi = best;
    return b.toWorld(t.axisAt(best, _a), new THREE.Vector3());
  }
  /** where an arm takes hold of a log: its middle, else the point along it nearest the middle that it reaches */
  private logSpot(l: LogRec, by: Unit): THREE.Vector3 {
    const c = l.body.pos;
    if (!isArm(by) || by.inReach(c.x, c.z)) return c;
    for (let k = 1; k <= 4; k++) for (const sg of [1, -1]) {
      const p = l.body.toWorld({ x: sg * k * 0.11 * l.L, y: 0, z: 0 }, new THREE.Vector3());
      if (by.inReach(p.x, p.z)) return p;
    }
    return c;
  }
  /** the near side of the crown an arm reaches */
  private reachCrown(t: Felled, by: Arm): THREE.Vector3 | null {
    const b = t.body; if (!b) return null;
    const c = b.toWorld({ x: t.sh.crown.x, y: t.sh.crown.y, z: t.sh.crown.z }, new THREE.Vector3());
    for (const f of [0.35, 0.7]) for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, p = new THREE.Vector3(c.x + Math.cos(a) * t.sh.crownR * f, c.y, c.z + Math.sin(a) * t.sh.crownR * f);
      if (by.inReach(p.x, p.z)) return p;
    }
    return null;
  }
  private moveJob(by: Unit, x: number, z: number) {
    const c = this.g.colony; if (!c) return;
    if (isArm(by)) {
      const j = by.job; if (!j || j.k !== 'mine') return;
      if (Math.hypot(j.x - x, j.z - z) < 0.25) return;
      if (!by.inReach(x, z)) { this.endJob(by, 'the rest lies out of the arm\'s reach: a carrier drone can finish it'); return; }
      j.x = x; j.z = z; zeroAcc(by);
    } else {
      const o = by.order; if (o?.k === 'mine') { if (Math.hypot(o.x - x, o.z - z) < 0.25) return; o.x = x; o.z = z; zeroAcc(by); }
      if (by.resume) { by.resume.x = x; by.resume.z = z; }
    }
  }
  private endJob(by: Unit, why: string) {
    const c = this.g.colony; if (!c) return;
    if (isArm(by) && !by.job) return;
    c.salvage.cancel(by);
    c.alert(`${by.name}: ${why}`, 'info', undefined, 'fell-' + by.name);
  }

  // ------------------------------------------------------------------ blasts
  /** a blast blows the trees round it over, away from it */
  private blast(at: THREE.Vector3, r: number, power: number) {
    if (power < 6) return;
    const F = this.F, R = r * 0.7;
    const hit: number[] = [];
    F.near(at.x, at.z, R, (i) => { if (F.species[F.sp[i]]?.tree && F.bio[i] > 0.35) hit.push(i); });
    for (const i of hit.slice(0, 6)) {
      const dx = F.x[i] - at.x, dz = F.z[i] - at.z, d = Math.hypot(dx, dz) || 1;
      const k = (1 - d / R) * power / 10;
      if (k < 0.25) continue;
      this.fell(i, { x: dx / d, z: dz / d }, 1 + k * 4);
    }
  }
  /** standing trees round a fall get solid trunks (their real trunk radius, up to 4 m) */
  private proxiesNear(x: number, z: number, r: number) {
    const F = this.F;
    F.near(x, z, r, (i) => {
      if (this.proxies.has(i) || this.byPlant.has(i) || F.bio[i] <= 0.2 || !F.species[F.sp[i]]?.tree) return;
      const T = this.treeOf(i); if (!T) return;
      const a = new THREE.Vector3(T.base.x + T.sh.ax[0], T.base.y - 0.3, T.base.z + T.sh.az[0]);
      const top = Math.min(T.sh.boleTop + 1, 6), k = Math.min(T.sh.nb - 1, Math.floor(top / T.sh.band));
      const e = new THREE.Vector3(T.base.x + T.sh.ax[k], T.base.y + top, T.base.z + T.sh.az[k]);
      this.proxies.set(i, this.P.addBody({ kind: 'tree', type: 'fixed', pos: { x: 0, y: 0, z: 0 }, shapes: [{ shape: { t: 'hull', pts: prism(a, e, T.sh.ar[0], T.sh.ar[k]) } }], group: G.STATIC, data: i }));
    });
  }

  // ------------------------------------------------------------------ the frame
  update(dt: number) {
    const F = this.g.world.flora;
    for (const t of this.trees) {
      // the stump puts up a shoot: the plant stands again as a sapling, and is a tree that can be felled once grown
      if (!t.sprouted && (t.phase === 'down' || t.phase === 'cleared') && (t.sproutT += dt) > RESPROUT_S) {
        t.sprouted = true; this.byPlant.delete(t.i); F.resprout(t.i); this.dirty = true;
      }
      if (t.phase === 'cleared') continue;
      t.t += dt;
      if (t.phase === 'cut') {
        // the lean as the cut deepens, a shudder with each bite of the saw
        t.lean += (t.leanTo - t.lean) * Math.min(1, dt * 3);
        t.shudder *= Math.max(0, 1 - dt * 6);
        if (t.cuts > 0 || t.shudder > 0.0005) {
          const q = _q.setFromAxisAngle(t.axis, t.lean);
          _q2.setFromAxisAngle(_w.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(), (Math.random() - 0.5) * t.shudder);
          q.premultiply(_q2);
          t.pivot.quaternion.copy(q);
          t.pivot.position.copy(t.base).sub(t.hingeP).applyQuaternion(q).add(t.hingeP);
        }
        continue;
      }
      const b = t.body;
      if (t.phase === 'falling' && b) {
        b.rb.wakeUp();
        const tl = this.tilt(b);
        if (t.hinge && (tl > t.release || t.t > 8)) {
          // the hinge wood tears: the butt drops off the stump
          this.P.unjoint(t.hinge as never); t.hinge = null; stumpSolid(t, true);
          const hp = t.hingeP;
          this.chips?.spray('wood', hp, 8, { dir: { x: -t.dir.x, y: 0.4, z: -t.dir.z }, speed: 2.5, spread: 0.7 });
          sfx('crack', 0.8, this.g.audible(hp.x, hp.z) * 0.8);
          this.P.impulse(b, { x: -t.dir.x * b.mass() * 0.35, y: 0, z: -t.dir.z * b.mass() * 0.35 }, b.toWorld(t.axisAt(t.lo, _a), _b));
        }
        if (t.crashT < 0 && t.t > 9) this.crash(t, b.pos);
        if (t.crashT >= 0) {
          // it bounces, then its limbs dig in and drag it to a stop (it does not roll away on its crown)
          if (!t.dug && t.t - t.crashT > 0.4) { t.dug = true; b.rb.setLinearDamping(0.9); b.rb.setAngularDamping(2.6); }
          const v = b.rb.linvel(), w = b.rb.angvel();
          t.stillT = v.x * v.x + v.y * v.y + v.z * v.z < 0.09 && w.x * w.x + w.y * w.y + w.z * w.z < 0.09 ? t.stillT + dt : 0;
          if (t.stillT > 0.5 || t.t - t.crashT > 6) { t.phase = 'down'; b.settle = true; this.dirty = true; }
        }
      }
      // what lies on the growth keeps it pressed down
      if (b && t.phase === 'down') {
        const n = 4;
        for (let s = 0; s <= n; s++) { const p = b.toWorld(t.axisAt(t.lo + ((t.limbed ? t.sh.stemTop : t.sh.boleTop) - t.lo) * (s / n), _a), _b); F.push(p.x, p.z, t.radiusAt(t.lo) + 0.5, 1); }
        if (t.limbed) {
          t.slashT += dt;
          if (t.slashT > SLASH_LIFE) {
            // the crown rots away: it sinks into the litter
            const k = (t.slashT - SLASH_LIFE) / 10;
            t.pivot.position.y -= dt * 0.12;
            if (k >= 1) this.removeSlash(t);
          }
        }
      }
      for (const l of t.logs) { const p = l.body.pos; F.push(p.x, p.z, l.L * 0.5 + 0.3, 0.8); }
    }
    // proxies of trees something else took out of the world go
    this.proxyT -= dt;
    if (this.proxyT <= 0) { this.proxyT = 2; for (const [i, b] of this.proxies) if (this.F.bio[i] <= 0.05) { this.P.remove(b); this.proxies.delete(i); } }
    this.saveT -= dt;
    if (this.saveT <= 0) { this.saveT = 10; if (this.dirty) this.save(); }
  }

  // ------------------------------------------------------------------ the save
  private save() {
    this.dirty = false;
    const out = this.trees.map((t) => {
      const b = t.body, p = b?.pos, q = b?.quat;
      return {
        sp: t.sprouted ? 1 : 0, i: t.i, ph: t.phase === 'cut' ? (t.cuts > 0 ? 'cut' : 'cut0') : t.phase === 'falling' ? 'down' : t.phase, cuts: t.cuts, dir: [t.dir.x, t.dir.z], lo: t.lo, limbed: t.limbed, stripped: t.stripped, slashT: t.slashT,
        pose: p && q ? [p.x, p.y, p.z, q.x, q.y, q.z, q.w] : null,
        logs: t.logs.map((l) => [l.body.pos.x, l.body.pos.y, l.body.pos.z, l.body.quat.x, l.body.quat.y, l.body.quat.z, l.body.quat.w, l.L, l.r, l.n]),
      };
    });
    try { localStorage.setItem(SAVE_KEY(this.g.opts.seed), JSON.stringify({ v: 2, trees: out })); } catch { /* storage off */ }
  }
  /** a resumed game: the felled trees stay felled, their trunks and logs lie where they were */
  restore() {
    let d: { v: number; trees: { i: number; ph: string; cuts: number; dir: [number, number]; lo: number; limbed: boolean; stripped: number; slashT: number; pose: number[] | null; logs: number[][]; sp?: number }[] } | null = null;
    try { d = JSON.parse(localStorage.getItem(SAVE_KEY(this.g.opts.seed)) ?? 'null'); } catch { d = null; }
    // v2: the plants' places changed (the landing clearing, the rivers settled into their channels); a v1 save's
    // tree numbers would fell the wrong trees, so those regrow
    if (!d || d.v !== 2) return;
    for (const s of d.trees) {
      const t = this.take(s.i); if (!t) continue;
      t.dir.set(s.dir[0], 0, s.dir[1]); t.axis.set(t.dir.z, 0, -t.dir.x);
      t.hingeP.copy(t.base).add(t.axisAt(t.sh.cutY, _v)).addScaledVector(t.dir, t.radiusAt(t.sh.cutY) * 0.8);
      t.stumpObj!.visible = true;
      if (s.ph === 'cut' || s.ph === 'cut0') { t.cuts = s.cuts; t.strokes = Math.max(2, Math.min(4, Math.round(t.radiusAt(t.sh.cutY) / 0.1))); t.leanTo = t.lean = Math.min(0.035, t.cuts * 0.009); continue; }
      // down or cleared: the stump; the trunk where it lay
      this.startFall(t, 0);
      if (t.hinge) { this.P.unjoint(t.hinge as never); t.hinge = null; }
      stumpSolid(t, true);
      if (s.sp) t.sproutT = RESPROUT_S;
      t.crashT = 0; t.phase = 'down'; t.lo = s.lo; t.limbed = s.limbed; t.stripped = s.stripped; t.slashT = s.slashT; t.clip.x = s.lo;
      const b = t.body!;
      if (s.ph === 'cleared' || !s.pose) { this.removeSlash(t); }
      else {
        b.settle = true;
        b.rb.setTranslation({ x: s.pose[0], y: s.pose[1], z: s.pose[2] }, false); b.rb.setRotation({ x: s.pose[3], y: s.pose[4], z: s.pose[5], w: s.pose[6] }, false);
        b.p0.set(s.pose[0], s.pose[1], s.pose[2]); b.p1.copy(b.p0); b.q0.set(s.pose[3], s.pose[4], s.pose[5], s.pose[6]); b.q1.copy(b.q0);
        this.P.setShapes(b, this.colliders(t, t.lo, !t.limbed), { group: G.TRUNK, events: true });
        if (t.butt) t.butt.position.copy(t.axisAt(t.lo + 0.002));
        if (t.limbed && t.stripped) t.clip.x = t.sh.boleTop + (t.sh.H - t.sh.boleTop) * (t.stripped / 3);
        b.rb.sleep();
      }
      for (const L of s.logs) {
        const { bark } = barkOf(t.sp), obj = logModel(L[7], L[8], bark, t.i + t.logs.length);
        const lb = this.P.addBody({ kind: 'log', pos: { x: L[0], y: L[1], z: L[2] }, rot: { x: L[3], y: L[4], z: L[5], w: L[6] }, shapes: [{ shape: { t: 'hull', pts: prism(new THREE.Vector3(-L[7] / 2, 0, 0), new THREE.Vector3(L[7] / 2, 0, 0), L[8], L[8] * 0.94) } }], density: 650, friction: 0.8, restitution: 0.08, damping: [0.12, 0.45], obj, group: G.ITEM, events: true, expire: 'freeze' });
        const rec: LogRec = { body: lb, L: L[7], r: L[8], n: L[9], tree: t }; lb.data = rec; t.logs.push(rec); lb.rb.sleep();
      }
      this.checkCleared(t);
    }
  }
  /** a fresh game on this seed: nothing felled yet */
  clearSave() { try { localStorage.removeItem(SAVE_KEY(this.g.opts.seed)); } catch { /* storage off */ } }
  dispose() { for (const t of this.trees) { t.pivot.removeFromParent(); t.stumpObj?.removeFromParent(); } }
}

/** the stump's collider against the falling trunk: off while the hinge holds (the butt turns on its edge), on after */
function stumpSolid(t: Felled, on: boolean) { for (const c of t.stump?.colliders ?? []) c.setCollisionGroups(groups(G.STATIC, on ? G.ALL : G.ALL & ~G.TRUNK)); }
/** a unit's stroke clock back to zero (it starts a fresh stroke where it now works) */
function zeroAcc(by: Unit) { if (isArm(by)) by.clawAcc = 0; else by.mineAcc = 0; }
function disposeObj(o: THREE.Object3D) { o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && m.geometry && !(m.geometry instanceof THREE.InstancedBufferGeometry)) m.geometry.dispose(); }); }
/** distance (xz) from a point to segment a-b */
function pointSeg(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}
/** distance (xz) from a point to a log body's axis (its local x, length L) */
function segDist(x: number, z: number, b: PBody, L: number) {
  const a = b.toWorld({ x: -L / 2, y: 0, z: 0 }, _a), e = b.toWorld({ x: L / 2, y: 0, z: 0 }, _b);
  return pointSeg(x, z, a.x, a.z, e.x, e.z);
}
