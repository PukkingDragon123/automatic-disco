// The stand-in BodyFactory (DESIGN.md 15) until the creatures team's src/extant/creatures lands: ODDWORLD's realistic
// creature standard (src/life: the Blender-built theropod / ankylo / varanid / suid bases with their optional parts,
// re-proportioned by design sliders and painted in the species' colours) driven by src/life's procedural Animator (feet
// IK'd to the ground, gait, breathing, flinches, death fall). Drawn inkless with linear-filtered maps. Meat chunks
// are torn as procedural gore pieces.
import * as THREE from 'three';
import type { CreatureBody, BodyFactory, BodyAct, DriveState } from '../body';
import { SPECIES } from '../sim/species';
import { buildSpeciesModel, makeInstance, type SpeciesModel } from '../../life/creatureMesh';
import { Animator, type AnimState } from '../../life/anim';
import { loadCreature } from '../../life/anatomy/real/load';
import { wildBase } from '../../life/anatomy/real/wild';
import type { Design, Pattern } from '../../life/design';
import { smoothTex, inkless } from './look';
import { clamp, damp, dampA, wrapA } from '../../core/rand';

const PART_GENE: Record<string, string> = { crest: 'crest', frill: 'frill', horns: 'horns', club: 'tail_club', sail: 'sail', tusks: 'tusks', feathers: 'quills' };
const models = new Map<string, SpeciesModel>();
const lerpHex = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

function designOf(spId: string, g: Record<string, number | string>): Design {
  const sp = SPECIES[spId], b = sp.body;
  // a hybrid carries the other parent's part genes and a blend of both coats
  const other = typeof g.hybrid === 'string' ? SPECIES[(g.hybrid as string).split('×').find((x) => x !== spId) ?? ''] : null;
  const genes = b.genes.filter((x) => !Object.values(PART_GENE).includes(x));
  for (const [part, gene] of Object.entries(PART_GENE)) if (Number(g['part_' + part] ?? 0) > 0.2) genes.push(gene);
  const plan = b.plan;
  const c = b.colors.map((x, i) => (other ? lerpHex(x, other.body.colors[i], 0.45) : x));
  return {
    name: sp.name, latin: sp.latin, plan, lineage: 'vertebrate', genes: [...new Set(genes)],
    size: b.s[0], len: b.s[1], girth: b.s[2], legLen: b.s[3], legThick: b.s[4], neck: b.s[5], head: b.s[6], tail: b.s[7], segs: 3,
    colors: { base: c[0], belly: c[1], pattern: c[2], accent: c[3], eye: c[4] }, pattern: b.pattern as Pattern, patScale: 1.1, cover: b.cover, seed: 1000 + spId.length * 7,
  };
}

/** a torn piece of meat: an irregular lump, wet red muscle with pale fat and fascia */
let chunkGeo: THREE.BufferGeometry | null = null;
function meatChunk(size: number): THREE.Mesh {
  if (!chunkGeo) {
    const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position as THREE.BufferAttribute, col: number[] = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = Math.sin(v.x * 5.1 + v.y * 3.3) * 0.12 + Math.sin(v.z * 7.7 - v.x * 2.1) * 0.08 + Math.sin(v.y * 11) * 0.04;
      v.multiplyScalar(1 + n); v.y *= 0.62; v.x *= 1.25; p.setXYZ(i, v.x, v.y, v.z);
      const fat = Math.max(0, Math.sin(v.x * 9 + v.z * 4) - 0.75) * 3, raw = 0.45 + n * 1.5;
      const c = new THREE.Color(0.38 * raw + 0.05, 0.05 * raw, 0.045 * raw).lerp(new THREE.Color(0.78, 0.66, 0.5), clamp(fat, 0, 0.8));
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    chunkGeo = g;
  }
  const m = new THREE.Mesh(chunkGeo, inkless(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 })));
  m.scale.setScalar(size); m.castShadow = true;
  return m;
}

class PlaceholderBody implements CreatureBody {
  readonly root: THREE.SkinnedMesh;
  readonly regions: string[];
  private anim: Animator;
  private bones: THREE.Bone[];
  private fx: ReturnType<typeof makeInstance>['fx'];
  private byName = new Map<string, THREE.Bone>();
  private age = 0.5; private baseScale = 1;
  private turn = 0; private lastFace = 0;
  private state: AnimState = 'idle';
  private actQ: { a: BodyAct; t: number; dur: number; key: number; done: boolean; resolve: () => void } | null = null;
  private lying = false; private dead = false;
  private chunks = new Map<string, number>();
  private regionBone: Record<string, string> = {};
  constructor(readonly mass: number, private model: SpeciesModel, private lengthM: number) {
    const inst = makeInstance(model);
    this.root = inst.mesh; this.bones = inst.bones; this.fx = inst.fx;
    this.fx.flag.value = 0; this.fx.glowAuto = false; this.fx.glow.value = 0;
    inkless(this.root.material as THREE.Material);
    for (const b of this.bones) this.byName.set(b.name, b);
    this.anim = new Animator(model.rig, this.bones, this.root);
    const quad = this.byName.has('foot0-1');
    this.regions = quad ? ['head', 'neck', 'torso', 'legFL', 'legFR', 'legHL', 'legHR', 'tail'] : ['head', 'neck', 'torso', 'legHL', 'legHR', 'tail'];
    this.regionBone = { head: 'head', neck: 'neck1', torso: 'ribs', legFL: 'leg01b', legFR: 'leg0-1b', legHL: 'leg11b', legHR: 'leg1-1b', tail: 'tail1' };
    const per = Math.max(2, Math.ceil(25 / this.regions.length));
    for (const r of this.regions) this.chunks.set(r, per);
    this.baseScale = lengthM / Math.max(0.3, model.rig.length);
    this.root.scale.setScalar(this.baseScale);
  }
  socket = (name: 'jaw' | 'head' | 'chest' | 'belly' | 'tail' | 'footFL' | 'footFR' | 'footHL' | 'footHR'): THREE.Object3D | null => {
    const quad = this.byName.has('foot0-1');
    const map: Record<string, string> = { jaw: 'jaw', head: 'head', chest: 'chest', belly: 'ribs', tail: 'tail3', footFL: quad ? 'foot01' : 'hand1', footFR: quad ? 'foot0-1' : 'hand-1', footHL: 'foot11', footHR: 'foot1-1' };
    return this.byName.get(map[name]) ?? this.byName.get('hips') ?? null;
  };
  get scaleNow() { return this.root.scale.x; }
  drive(dt: number, s: DriveState) {
    const r = this.root;
    // linear-filtered maps (the model's texture is swapped in when its bake lands)
    smoothTex((r.material as THREE.MeshLambertMaterial).map);
    const sp = Math.hypot(s.vel.x, s.vel.z);
    if (!this.dead) {
      const prev = r.rotation.y;
      r.rotation.y = dampA(prev, s.face, sp > 0.2 ? 7 : 4, dt);
      this.turn = damp(this.turn, wrapA(r.rotation.y - this.lastFace) / Math.max(dt, 1e-3), 6, dt);
      this.lastFace = r.rotation.y;
    }
    const gy = s.ground(r.position.x, r.position.z);
    const wy = s.water ? s.water(r.position.x, r.position.z) : -Infinity;
    // swimming: the body floats with its back at the surface
    const h = this.model.rig.rideH * this.root.scale.y;
    r.position.y = s.gait === 'swim' && wy > gy + h * 0.9 ? wy - h * 0.9 : gy;
    if (sp > 0.25 && this.lying) this.lying = false;
    // one-shot actions
    let state: AnimState = this.dead ? 'dead' : sp > 0.08 ? 'move' : 'idle', act = 0;
    const q = this.actQ;
    if (q && !this.dead) {
      q.t += dt;
      const k = q.t / q.dur;
      if (!q.done && k >= q.key) { q.done = true; q.resolve(); }
      if (k >= 1) { this.actQ = null; this.anim.probe(0); this.anim.curl(0); }
      else if (q.a === 'bite' || q.a === 'tear' || q.a === 'call' || q.a === 'roar' || q.a === 'vomit') { state = 'attack'; act = q.a === 'call' ? 0.25 + Math.sin(k * Math.PI) * 0.15 : q.a === 'tear' ? 0.4 + k * 0.5 : k; }
      else if (q.a === 'gulp' || q.a === 'drink' || q.a === 'graze') state = 'eat';
      else if (q.a === 'shake') state = 'stunned';
    }
    this.anim.posture = this.dead ? 'relaxed' : this.lying ? 'sleep' : q?.a === 'roar' ? 'threat' : q?.a === 'mate' || q?.a === 'sniff' ? 'alert' : 'relaxed';
    this.state = state;
    this.fx.flash.value = Math.max(0, this.fx.flash.value - dt * 4);
    r.updateMatrixWorld();
    let lookYaw = 0;
    if (s.lookAt && !this.dead) lookYaw = clamp(wrapA(Math.atan2(s.lookAt.x - r.position.x, s.lookAt.z - r.position.z) - r.rotation.y), -1, 1);
    this.anim.update(dt, { speed: sp / this.root.scale.x, turn: this.turn, state, act, lookYaw, lookPitch: 0, ground: s.ground, air: 0 });
    // the young carry big heads
    const hb = this.byName.get('head');
    if (hb) hb.scale.setScalar(1 + Math.max(0, 1 - this.age / 0.4) * 0.4);
  }
  act(a: BodyAct, intensity = 1): Promise<void> {
    if (this.dead) return Promise.resolve();
    if (a === 'lie' || a === 'sleep') { this.lying = true; return new Promise((res) => setTimeout(res, 600)); }
    const D: Record<BodyAct, [number, number]> = {
      bite: [0.42, 0.55], tear: [0.6, 0.8], gulp: [0.55, 0.45], drink: [1.1, 0.9], graze: [0.9, 0.6], call: [0.8, 0.3], roar: [1.5, 0.35], sniff: [0.8, 0.6],
      mate: [1.6, 0.9], lie: [1, 1], sleep: [1, 1], poop: [1.3, 0.7], shake: [0.7, 0.6], vomit: [1.1, 0.55],
    };
    const [dur, key] = D[a];
    this.actQ?.resolve();
    if (a === 'graze' || a === 'sniff' || a === 'drink') this.anim.probe(1);
    if (a === 'poop') this.anim.curl(0.35);
    return new Promise((resolve) => { this.actQ = { a, t: 0, dur: dur / clamp(intensity, 0.5, 2), key, done: false, resolve }; });
  }
  hit(_p: THREE.Vector3, _imp: THREE.Vector3, _region: string) { this.fx.flash.value = 1; this.fx.flashCol.value.setRGB(1, 0.35, 0.3); }
  die() { this.dead = true; this.lying = false; this.actQ?.resolve(); this.actQ = null; }
  tear(region: string): THREE.Object3D | null {
    const left = this.chunks.get(region) ?? 0;
    if (left <= 0) return null;
    this.chunks.set(region, left - 1);
    // the region visibly thins as it is stripped
    const b = this.byName.get(this.regionBone[region] ?? '');
    if (b) b.scale.multiplyScalar(0.94);
    const chunkKg = Math.max(0.15, this.mass * 0.02);
    const m = meatChunk(Math.cbrt(chunkKg / 1000 / 4.2) * 1.15);
    const at = (b ?? this.root).getWorldPosition(new THREE.Vector3());
    m.position.copy(at); m.userData.kg = chunkKg;
    return m;
  }
  setAge(t01: number) {
    this.age = t01;
    const grow = Math.min(1, 0.03 + 0.97 * Math.pow(Math.min(1, t01 / 0.4), 1.6));
    this.root.scale.setScalar(this.baseScale * Math.cbrt(grow));
  }
  dispose() { this.root.removeFromParent(); (this.root.material as THREE.Material).dispose(); this.root.skeleton.dispose(); }
}

/** EXTANT's animals carry no photophores: the src/life maps paint glow marks into the hide (alpha 129..249 codes the
 *  emission); they are painted out with the hide texel beside them, and the map filters linearly with GPU mips */
const cleaned = new WeakSet<object>();
function paintOutGlow(m: SpeciesModel) {
  if (cleaned.has(m) || !m.tex?.image) return;
  cleaned.add(m);
  const t = m.tex, img = t.image as { data: Uint8Array; width: number; height: number };
  const w = img.width, h = img.height, src = img.data;
  if (!src || src.length < w * h * 4) return;
  const out = new Uint8Array(src), glow = (a: number) => a > 128 && a < 250;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (!glow(src[i + 3])) continue;
    let j = -1;
    for (let r = 1; r < 16 && j < 0; r++) for (const [dx, dy] of dirs) {
      const xx = x + dx * r, yy = y + dy * r;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const k = (yy * w + xx) * 4;
      if (src[k + 3] === 255) { j = k; break; }
    }
    if (j >= 0) { out[i] = src[j]; out[i + 1] = src[j + 1]; out[i + 2] = src[j + 2]; }
    out[i + 3] = 255;
  }
  const nt = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  nt.colorSpace = t.colorSpace; nt.flipY = t.flipY; nt.wrapS = t.wrapS; nt.wrapT = t.wrapT;
  nt.generateMipmaps = true; nt.magFilter = THREE.LinearFilter; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.anisotropy = 4;
  nt.userData.smooth = true; nt.needsUpdate = true;
  m.tex = nt;
}

export const placeholderBody: BodyFactory = async (speciesId, genome) => {
  const sp = SPECIES[speciesId];
  const d = designOf(speciesId, genome);
  const key = speciesId + '|' + d.genes.join(',') + '|' + (genome.hybrid ?? '');
  let m = models.get(key);
  if (!m) {
    const base = wildBase(d);
    if (base) await loadCreature(base);
    m = buildSpeciesModel(d);
    paintOutGlow(m);
    models.set(key, m);
  }
  const sizeK = 0.75 + 0.55 * Number(genome.size ?? 0.5);
  return new PlaceholderBody(sp.mass * sizeK, m, sp.length * Math.cbrt(sizeK));
};
