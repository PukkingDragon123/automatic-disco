// A creature body (src/extant/body.ts contract) from the creatures team's models: the species' (or a hybrid's) parts
// skinned to the shared skeleton, two levels of detail, the hide material, the procedural motion, the active ragdoll,
// and the carcass that tears into gore pieces region by region.
import * as THREE from 'three';
import type { BodyAct, CreatureBody, DriveState } from '../body';
import { SPECIES, growth, sizeK } from '../sim/species';
import { ROSTER, type PartName } from './roster.gen';
import { loadAsset, plan, assemble, REG, type Asset, type Donors, type Built } from './assets';
import { Rig, NB, BI, PARENT, clamp, sstep } from './rig';
import { Motion } from './motion';
import { bodyUniforms, hideMaterial, depthMaterial, ratios, GENES, MAXCR, type BodyU } from './skin';
import { Rag, segOfRegion } from './ragdoll';
import { loadRapier, rapierNow } from '../../physics/rapier';
import { cutPiece } from '../../gore/pieces';
import { BLOOD } from '../../gore/fluids';
import { BloodDecals } from '../../gore/decals';
import { inkless } from '../game/look';

const SLOT: Record<PartName, string> = { torso: 'slot_torso', neck: 'slot_head', head: 'slot_head', crown: 'slot_head', back: 'slot_back', fore: 'slot_forelimbs', hind: 'slot_hindlimbs', tail: 'slot_tail' };
const PARTS: PartName[] = ['torso', 'neck', 'head', 'crown', 'back', 'fore', 'hind', 'tail'];
/** parts grown in as the young mature (genes the young barely show) */
const YOUNG_K: Record<string, number> = { crest: 0.8, horns: 0.85, plates: 0.6, club: 0.8, sail: 0.7, frill: 0.6, tusks: 0.85, sickle: 0.4, feathers: 0.45, membranes: 0.3, jaws: 0.3 };
export const NOW = { value: 0 };
const decals = new WeakMap<THREE.Object3D, BloodDecals>();
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion();

const hash = (s: string | number) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };

/** the donor species of each part: the genome's body slots where they are modelled and of the same family */
export function donorsOf(spId: string, g: Record<string, number | string>): Donors {
  const fam = ROSTER[spId].family, ok = (id: unknown) => typeof id === 'string' && !!ROSTER[id] && ROSTER[id].family === fam;
  const d = {} as Donors;
  for (const p of PARTS) { const id = g[SLOT[p]]; d[p] = ok(id) ? (id as string) : spId; }
  return d;
}

export async function makeBody(spId: string, g: Record<string, number | string>): Promise<GlbBody> {
  void loadRapier().catch(() => null);
  const donors = donorsOf(spId, g);
  const ids = [...new Set(Object.values(donors))];
  const list = await Promise.all(ids.map((id) => loadAsset(id)));
  const A: Record<string, Asset> = {}; ids.forEach((id, i) => (A[id] = list[i]));
  const P = plan(A, donors);
  const fam = ROSTER[donors.torso].family;
  const rig = new Rig(P.pos, P.tip, P.rad, fam);
  const built = assemble(A, P, fam !== 'theropod', rig.sideL);
  const cover = typeof g.slot_cover === 'string' && ROSTER[g.slot_cover as string] ? (g.slot_cover as string) : spId;
  const body = new GlbBody(spId, g, rig, built, ROSTER[cover].paint);
  body.motion.wing = !!ROSTER[donors.fore].gait.wing;
  return body;
}

export class GlbBody implements CreatureBody {
  readonly root = new THREE.Object3D();
  readonly inner = new THREE.Group();
  readonly bones: THREE.Bone[];
  readonly skeleton: THREE.Skeleton;
  readonly near: THREE.SkinnedMesh[] = [];
  readonly far: THREE.SkinnedMesh[] = [];
  readonly lod = new THREE.LOD();
  readonly U: BodyU;
  readonly motion: Motion;
  readonly regions: string[];
  private socks: Record<string, THREE.Object3D> = {};
  private mats: THREE.Material[] = [];
  private age = 0.5;
  private rag: Rag | null = null;
  private dead = false; private wantRag = false; private disposed = false;
  private frozen: { q: THREE.Quaternion[]; hip: THREE.Vector3 } | null = null;
  private fq = Array.from({ length: NB }, () => new THREE.Quaternion());
  private ground: ((x: number, z: number) => number) | null = null;
  private chunks: Record<string, { left: number; total: number; kg: number }> | null = null;
  private nCr = 0;
  private regVerts = new Map<string, { m: number; i: number }[]>();
  constructor(readonly spId: string, readonly g: Record<string, number | string>, readonly rig: Rig, built: Built[], paint: Built['rec']['paint']) {
    this.root.name = 'creature:' + spId;
    this.root.add(this.inner);
    // the skeleton: identity rest rotations, joints at the (hybrid) rest positions
    this.bones = rig.off.map((o, i) => { const b = new THREE.Bone(); b.name = 'b' + i; b.position.copy(o); return b; });
    for (let i = 0; i < NB; i++) { const p = PARENT[i]; if (p >= 0) this.bones[p].add(this.bones[i]); }
    this.inner.add(this.bones[0]);
    this.skeleton = new THREE.Skeleton(this.bones, rig.rest.map((p) => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)));
    // the meshes: one per donor atlas, near and far
    this.U = bodyUniforms();
    for (let b = 0; b < NB; b++) { this.U.uBoneA.value[b].copy(rig.rest[b]); this.U.uBoneB.value[b].copy(rig.tip[b]); }
    const jit = (hash(g.seed ?? 1) - 0.5) * 0.12;
    const depth = depthMaterial(this.U); this.mats.push(depth);
    const lv0 = new THREE.Group(), lv1 = new THREE.Group();
    const sphere = new THREE.Sphere(new THREE.Vector3(0, rig.hipH * 0.8, (rig.rest[BI.head].z + rig.tip[BI.tail[7]].z) / 2), rig.length * 0.8);
    for (const B of built) {
      const mat = hideMaterial(B.tex, this.U, ratios(B.rec.paint, paint, jit));
      this.mats.push(mat);
      B.lod.forEach((geo, l) => {
        if (!geo) return;
        const m = new THREE.SkinnedMesh(geo, mat);
        m.bind(this.skeleton, new THREE.Matrix4());
        m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = depth;
        m.boundingSphere = sphere.clone();
        (l === 0 ? this.near : this.far).push(m);
        (l === 0 ? lv0 : lv1).add(m);
      });
    }
    this.lod.addLevel(lv0, 0);
    if (this.far.length) this.lod.addLevel(lv1, 40);
    this.inner.add(this.lod);
    this.motion = new Motion(rig, this.root, this.inner);
    const quad = rig.fam !== 'theropod';
    this.regions = quad ? ['head', 'neck', 'torso', 'legFL', 'legFR', 'legHL', 'legHR', 'tail'] : ['head', 'neck', 'torso', 'legHL', 'legHR', 'tail'];
    // sockets
    const sock = (name: string, b: number, at: THREE.Vector3) => { const o = new THREE.Object3D(); o.name = name; o.position.copy(at); this.bones[b].add(o); this.socks[name] = o; };
    const tipOff = (b: number, k: number) => rig.tip[b].clone().sub(rig.rest[b]).multiplyScalar(k);
    sock('jaw', BI.jaw, tipOff(BI.jaw, 0.85));
    sock('head', BI.head, tipOff(BI.head, 0.45));
    sock('chest', BI.chest, new THREE.Vector3(0, -rig.rad[BI.chest] * 0.35, 0));
    sock('belly', BI.spine1, new THREE.Vector3(0, -rig.rad[BI.spine1] * 0.5, 0));
    sock('tail', BI.tail[2], tipOff(BI.tail[2], 0.5));
    sock('footHL', BI.toe[0], new THREE.Vector3()); sock('footHR', BI.toe[1], new THREE.Vector3());
    if (quad) { sock('footFL', BI.finger[0], new THREE.Vector3()); sock('footFR', BI.finger[1], new THREE.Vector3()); }
    this.setAge(0.5);
  }

  get mass() { const sp = SPECIES[this.spId]; return (sp ? sp.mass : 60) * growth(this.age) * sizeK(this.g); }
  socket(name: 'jaw' | 'head' | 'chest' | 'belly' | 'tail' | 'footFL' | 'footFR' | 'footHL' | 'footHR') { return this.socks[name] ?? null; }

  drive(dt: number, s: DriveState) {
    if (this.disposed) return;
    NOW.value = performance.now() / 1000;
    this.ground = s.ground;
    this.motion.update(dt, s);
    if (this.dead && this.wantRag) {
      const R = rapierNow();
      if (R) { this.rag?.free(); this.rag = new Rag(R, this.rig, this.motion, this.inner, this.mass, s.ground, true); }
      this.wantRag = false;
    }
    const r = this.rag;
    if (r) {
      r.step(dt, this.motion, this.inner, this.rig);
      if (!r.dead && r.w <= 0) { r.free(); this.rag = null; }
    }
    this.pose();
    if (r && r.dead && r.settled) { this.frozen = { q: this.bones.map((b) => b.quaternion.clone()), hip: this.bones[BI.hips].position.clone() }; r.free(); this.rag = null; }
    const M = this.motion, U = this.U;
    U.uFlush.value = M.flush; U.uGlow.value = M.glow; U.uWet.value = M.wet;
    for (const m of [...this.near, ...this.far]) if (m.morphTargetInfluences) m.morphTargetInfluences[0] = M.quill;
    const d = this.root.parent ? decals.get(this.root.parent) : null;
    if (d) d.update(NOW.value);
  }

  /** the motion's pose on the bones, the ragdoll blended in (or the settled carcass held) */
  private pose() {
    const M = this.motion, B = this.bones, r = this.rag, w = r ? r.w : 0;
    if (this.frozen) {
      for (let i = 0; i < NB; i++) B[i].quaternion.copy(this.frozen.q[i]);
      B[BI.hips].position.copy(this.frozen.hip);
    } else if (r && w > 0.001) {
      for (let b = 0; b < NB; b++) {
        const p = PARENT[b];
        if (r.driver[b] >= 0) {
          this.fq[b].slerpQuaternions(M.gq[b], r.outQ[b], w);
          B[b].quaternion.copy(p < 0 ? this.fq[b] : _qi.copy(this.fq[p]).invert().multiply(this.fq[b]));
        } else {
          B[b].quaternion.copy(M.lq[b]);
          if (p < 0) this.fq[b].copy(M.lq[b]); else this.fq[b].multiplyQuaternions(this.fq[p], M.lq[b]);
        }
      }
      B[BI.hips].position.lerpVectors(M.hip, r.outHip, w);
    } else {
      for (let i = 0; i < NB; i++) B[i].quaternion.copy(M.lq[i]);
      B[BI.hips].position.copy(M.hip);
    }
    for (let i = 0; i < NB; i++) B[i].scale.setScalar(M.ls[i]);
    const k = M.breathK, s2 = M.ls[BI.spine2], sc = M.ls[BI.chest];
    B[BI.spine2].scale.set(s2 * (1 + k), s2 * (1 + 1.3 * k), s2);
    B[BI.chest].scale.set(sc / (1 + k), sc / (1 + 1.3 * k), sc);
  }

  act(a: BodyAct, intensity = 1): Promise<void> { return this.disposed ? Promise.resolve() : this.motion.act(a, intensity); }

  hit(point: THREE.Vector3, impulse: THREE.Vector3, region: string) {
    if (this.disposed) return;
    // the game's impulse is a blow's weight (∛attacker mass × kind); the struck segment's speed scales with it over
    // the target's own ∛mass, so a big animal shrugs off a small one's bite
    const m = Math.max(1, this.mass), dv = clamp((impulse.length() * 1.2) / Math.cbrt(m), 0.3, 5);
    _w.copy(impulse); if (_w.lengthSq() < 1e-8) _w.set(0, 0, -1); _w.normalize();
    _qi.copy(this.root.quaternion).invert();
    _v.copy(_w).applyQuaternion(_qi);
    const R = rapierNow();
    if (!this.dead) this.motion.kick(_v, R ? dv / 12 : dv / 3);
    if (!R || !this.ground || this.frozen) return;
    if (!this.rag) {
      if (this.dead) return;
      this.root.updateMatrixWorld(true);
      this.rag = new Rag(R, this.rig, this.motion, this.inner, m, this.ground, false);
    }
    this.rag.hit(segOfRegion(this.rag.segs, region), point, _w, dv);
  }

  die() {
    if (this.dead || this.disposed) return;
    this.dead = true; this.wantRag = true;
    this.rag?.free(); this.rag = null;
    this.motion.kill();
    const m = this.mass, chunk = Math.max(0.15, m * 0.02), n = Math.max(1, Math.ceil((m * 0.5) / this.regions.length / chunk));
    this.chunks = {};
    for (const r of this.regions) this.chunks[r] = { left: n, total: n, kg: chunk };
  }

  /** a rest-space point on a region's surface (a random vertex of the near mesh) */
  private pickVertex(region: string): { m: number; i: number } | null {
    let list = this.regVerts.get(region);
    if (!list) {
      list = [];
      const ri = REG.indexOf(region as (typeof REG)[number]);
      this.near.forEach((mesh, mi) => {
        const a = mesh.geometry.getAttribute('aReg') as THREE.BufferAttribute, gn = mesh.geometry.getAttribute('aGene') as THREE.BufferAttribute;
        const n = a.count, step = Math.max(1, Math.floor(n / 4000));
        for (let i = 0; i < n; i += step) if (Math.round(a.getX(i)) === ri && gn.getX(i) < 0.5) list!.push({ m: mi, i });
      });
      this.regVerts.set(region, list);
    }
    if (!list.length) return null;
    const cr = this.U.uCr.value;
    for (let t = 0; t < 12; t++) {
      const c = list[Math.floor(Math.random() * list.length)], p = this.near[c.m].geometry.getAttribute('position') as THREE.BufferAttribute;
      _v.fromBufferAttribute(p, c.i);
      let ok = true;
      for (let k = 0; k < Math.min(this.nCr, MAXCR); k++) if (_v.distanceTo(_w.set(cr[k].x, cr[k].y, cr[k].z)) < cr[k].w * 0.9) { ok = false; break; }
      if (ok || t === 11) return c;
    }
    return null;
  }

  /** the near mesh without its genome-sized parts (quills, crest, horns: a torn chunk carries no stray spines) */
  private meatGeo: THREE.BufferGeometry[] = [];
  private meat(mi: number) {
    if (this.meatGeo[mi]) return this.meatGeo[mi];
    const src = this.near[mi].geometry, gn = src.getAttribute('aGene') as THREE.BufferAttribute, ix = src.index!, keep: number[] = [];
    for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2); if (gn.getX(a) + gn.getX(b) + gn.getX(c) < 0.5) keep.push(a, b, c); }
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]);
    g.morphAttributes = src.morphAttributes; g.morphTargetsRelative = true;
    g.setIndex(keep);
    return (this.meatGeo[mi] = g);
  }

  tear(region: string): THREE.Object3D | null {
    if (!this.dead || this.disposed || !this.chunks) return null;
    const st = this.chunks[region];
    if (!st || st.left <= 0) return null;
    st.left--;
    const ri = REG.indexOf(region as (typeof REG)[number]);
    if (ri >= 0) this.U.uFlay.value[ri] = Math.pow(1 - st.left / st.total, 1.4);
    const sc = this.inner.scale.x, kg = st.kg;
    const rW = Math.cbrt((3 * kg) / 1000 / (2 * Math.PI)) * 1.25, r = Math.max(this.rig.length * 0.025, rW / sc);
    const pv = this.pickVertex(region);
    this.root.updateMatrixWorld(true);
    let obj: THREE.Object3D | null = null;
    if (pv) {
      const mesh = this.near[pv.m];
      _v.fromBufferAttribute(mesh.geometry.getAttribute('position') as THREE.BufferAttribute, pv.i);
      const c = this.U.uCr.value[this.nCr % MAXCR];
      c.set(_v.x, _v.y, _v.z, r);
      this.nCr++; this.U.uNCr.value = Math.min(this.nCr, MAXCR);
      this.skeleton.update();
      const adapter = { mesh, sp: { model: { geo: this.meat(pv.m), tex: (mesh.material as THREE.MeshStandardMaterial).map }, pheno: { height: this.rig.hipH * sc } }, growth: 1 };
      const piece = cutPiece(adapter as never, BLOOD, { crater: c.clone() }, NOW);
      if (piece) { inkless(piece.mat, 0); piece.mesh.position.copy(piece.at); obj = piece.mesh; }
    }
    if (!obj) {
      // nothing modelled there to cut: a plain lump of meat
      const s = Math.cbrt(kg / 1000) * 0.8;
      const m = inkless(new THREE.MeshStandardMaterial({ color: BLOOD.flesh, roughness: 0.35 }), 0);
      obj = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), m);
      (this.socks[region === 'tail' ? 'tail' : region === 'head' ? 'head' : 'belly'] ?? this.root).getWorldPosition(obj.position);
    }
    obj.userData.kg = kg;
    // a pool where it tore
    const scene = this.root.parent;
    if (scene && this.ground) {
      let d = decals.get(scene);
      if (!d) { d = new BloodDecals(scene); decals.set(scene, d); }
      const p = obj.position;
      d.add(_w.set(p.x, this.ground(p.x, p.z) + 0.01, p.z), null, Math.max(0.2, r * sc * 3), BLOOD, { grow: 3 }, NOW.value);
    }
    return obj;
  }

  setAge(t01: number) {
    this.age = clamp(t01, 0, 1);
    const sp = SPECIES[this.spId], len = sp ? sp.length : this.rig.length;
    const k = Math.cbrt(growth(this.age) * sizeK(this.g));
    this.inner.scale.setScalar((len / this.rig.length) * k);
    if (this.lod.levels[1]) this.lod.levels[1].distance = 14 + len * k * 9;
    const j = 1 - sstep(0.02, 0.45, this.age), e = sstep(0.75, 1, this.age), M = this.motion;
    M.headK = 1 + 0.5 * j; M.eyeK = 1 + 0.3 * j; M.legK = 1 + 0.1 * j; M.tailK = 1 - 0.2 * j; M.elder = e; M.young = j;
    this.U.uYoung.value = j; this.U.uElder.value = e;
    GENES.forEach((name, i) => {
      const v = this.g['part_' + name], base = typeof v === 'number' ? clamp(v / 0.6, 0, 1.6) : 1;
      this.U.uGene.value[i + 1] = base * (1 - (YOUNG_K[name] ?? 0.5) * j);
    });
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    this.rag?.free(); this.rag = null;
    for (const m of this.mats) m.dispose();
    this.skeleton.dispose();
  }
}
