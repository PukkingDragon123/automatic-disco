// THE GENE HOLOGRAMS (src/scenes; V9 2.3): the Splice Lab shows a beast's genes as its body parts, each part its real
// geometry cut from the sculpted creature (life/partPreview's body regions; legs split fore and hind by the rig's leg
// pairs, the trunk split into torso and rump, a flank of skin for the cover, a modelled symbol for the organ).
// The parts draw as holograms: fresnel edges, scanlines, a 2 x 2 pixel dither, a flicker-in and a slow spin, tinted
// by where the part comes from (mother cyan, father amber, a vial or a mutation magenta).
//   const P = slotParts(model, { organ, extra })        every slot's cut: unit-radius geometry, centre, radius
//   const H = new Hologram(stage); H.build(list, k)       parts laid out round their body centre, exploded by k
//   H.update(dt); H.part(slot)?.mesh                      hover targets, world points for the leader lines
//   const L = new Leaders(stage); L.set(pairs); L.update(dt)
import * as THREE from 'three';
import { GN_DECL } from '../gfx/gbuf';
import { attachRegions, symbolFor } from '../life/partPreview';
import type { SpeciesModel } from '../life/creatureMesh';
import { SLOTS, type Slot } from '../beasts/genome';
import type { Stage } from './stage';

export type Src = 'a' | 'b' | 'm';
export const SRC_COL: Record<Src, number> = { a: 0x56e6ff, b: 0xffb23c, m: 0xff4fd8 };
export const SRC_CSS: Record<Src, string> = { a: '#56e6ff', b: '#ffb23c', m: '#ff4fd8' };

// partPreview's region ids
const TORSO = 1, BACK = 2, HEAD = 3, EYES = 4, CROWN = 5, JAW = 6, FEELERS = 7, LEGS = 8, ARMS = 9, TAIL = 10, WINGS = 11;
const ORGAN_SYM: Record<string, string> = { gizzard: 'ferment_gut', oil: 'fat_stores', silk: 'tentacles', fleece: 'endotherm' };

export interface PartGeo { geo: THREE.BufferGeometry; c: THREE.Vector3; r: number }

/** cut a model into its gene slots (rest pose, creature space: +z forward, +y up) */
export function slotParts(m: SpeciesModel, o: { organ?: string; extra?: string } = {}): Partial<Record<Slot, PartGeo>> {
  const g = m.geo, rig = m.rig, regs = attachRegions(m);
  const P = g.attributes.position as THREE.BufferAttribute, idx = g.index;
  const SI = g.attributes.skinIndex as THREE.BufferAttribute | undefined, SW = g.attributes.skinWeight as THREE.BufferAttribute | undefined;
  if (!idx) return {};
  const dom = (i: number) => { if (!SI || !SW) return -1; let bi = SI.getX(i), bw = SW.getX(i); for (let k = 1; k < 4; k++) { const w = SW.getComponent(i, k); if (w > bw) { bw = w; bi = SI.getComponent(i, k); } } return bi; };
  // the leg pairs: the front pair are the forelimbs, the back pair the hindlimbs (a biped's one pair: hind)
  const legs = rig.legs ?? [], pairs = [...new Set(legs.map((l) => l.pair))].sort((a, b) => a - b);
  const foreB = new Set<number>(), hindB = new Set<number>();
  for (const l of legs) {
    const fore = l.kind === 'fore' || (l.kind !== 'hind' && l.kind !== 'bird' && pairs.length > 1 && l.pair === pairs[0]);
    for (const b of l.bones) (fore ? foreB : hindB).add(b);
  }
  // the trunk's length (torso vertices): the back third is the rump
  let z0 = Infinity, z1 = -Infinity, xm = 0;
  for (let i = 0; i < P.count; i++) if (regs[i] === TORSO || regs[i] === BACK) { const z = P.getZ(i); z0 = Math.min(z0, z); z1 = Math.max(z1, z); xm = Math.max(xm, Math.abs(P.getX(i))); }
  const zr = z0 + (z1 - z0) * 0.34;
  const S: Slot[] = [...SLOTS], sid = new Int8Array(P.count).fill(-1), at = (s: Slot) => S.indexOf(s);
  for (let i = 0; i < P.count; i++) {
    const r = regs[i], b = dom(i);
    let s: Slot | null = null;
    if (foreB.has(b)) s = 'forelimbs'; else if (hindB.has(b)) s = 'hindlimbs';
    else if (r === HEAD || r === EYES || r === CROWN || r === FEELERS) s = 'head';
    else if (r === JAW) s = 'jaw';
    else if (r === TAIL) s = 'tail';
    else if (r === BACK || r === WINGS) s = 'back';
    else if (r === LEGS) s = 'hindlimbs';
    else if (r === ARMS) s = o.extra === 'arms' ? 'extra' : foreB.size ? 'extra' : 'forelimbs';
    else if (r === TORSO) s = P.getZ(i) < zr ? 'rump' : 'torso';
    if (s) sid[i] = at(s);
  }
  const tris: number[][] = S.map(() => []), cover: number[] = [];
  for (let t = 0; t < idx.count; t += 3) {
    const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
    const s = sid[a] === sid[b] || sid[a] === sid[c] ? sid[a] : sid[b] === sid[c] ? sid[b] : -1;
    if (s >= 0) tris[s].push(a, b, c);
    // the cover: a flank of skin off the trunk (the right side, out past half its width)
    if ((s === at('torso') || s === at('rump')) && P.getX(a) > xm * 0.42 && P.getX(b) > xm * 0.42 && P.getX(c) > xm * 0.42) cover.push(a, b, c);
  }
  tris[at('cover')] = cover;
  if (o.extra === 'rump' && !tris[at('extra')].length) tris[at('extra')] = tris[at('rump')];
  const out: Partial<Record<Slot, PartGeo>> = {};
  S.forEach((s, k) => { const pg = cutOut(P, tris[k]); if (pg) out[s] = pg; });
  // a back with no plates of its own: the trunk's ridge
  if (!out.back) { const ridge: number[] = []; const yTop = topOf(P, tris[at('torso')]); for (let t = 0; t < tris[at('torso')].length; t += 3) { const q = tris[at('torso')]; if (P.getY(q[t]) > yTop && P.getY(q[t + 1]) > yTop && P.getY(q[t + 2]) > yTop) ridge.push(q[t], q[t + 1], q[t + 2]); } const pg = cutOut(P, ridge); if (pg) out.back = pg; }
  if (o.extra === 'rump' && out.extra) out.extra.c.z -= out.extra.r * 0.9;
  // the organ: a modelled symbol inside the belly
  const t0 = out.torso;
  if (t0) {
    const sym = symbolFor(ORGAN_SYM[o.organ ?? ''] ?? 'scav_gut').geo.toNonIndexed();
    sym.deleteAttribute('uv'); sym.computeVertexNormals();
    const pg = unit(sym); pg.c.set(t0.c.x, t0.c.y - t0.r * 0.15, t0.c.z); pg.r = t0.r * 0.38; out.organ = pg;
  }
  return out;
}
function topOf(P: THREE.BufferAttribute, q: number[]) { let y0 = Infinity, y1 = -Infinity; for (const i of q) { y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); } return y0 + (y1 - y0) * 0.72; }
function cutOut(P: THREE.BufferAttribute, q: number[]): PartGeo | null {
  if (q.length < 9) return null;
  const map = new Map<number, number>(), pos: number[] = [], ind: number[] = [];
  for (const i of q) { let j = map.get(i); if (j === undefined) { j = pos.length / 3; map.set(i, j); pos.push(P.getX(i), P.getY(i), P.getZ(i)); } ind.push(j); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(ind); geo.computeVertexNormals();
  return unit(geo);
}
/** centre on the box, scale to unit radius; c and r are the cut's place and size before */
function unit(geo: THREE.BufferGeometry): PartGeo {
  geo.computeBoundingBox(); const c = geo.boundingBox!.getCenter(new THREE.Vector3());
  geo.translate(-c.x, -c.y, -c.z); geo.computeBoundingSphere(); const r = geo.boundingSphere!.radius || 1;
  geo.scale(1 / r, 1 / r, 1 / r); geo.computeBoundingSphere();
  return { geo, c, r };
}

// ------------------------------------------------------------------------------------------------ the hologram look
const HV = `varying vec3 vN; varying vec3 vV; varying float vY;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vY = wp.y; vec4 mv = viewMatrix * wp; vV = -mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`;
const HF = GN_DECL + `uniform vec3 uCol; uniform float uK, uT, uHi, uDim;
varying vec3 vN; varying vec3 vV; varying float vY;
void main(){
  vec3 n = normalize(vN), v = normalize(vV); float f = 1.0 - abs(dot(n, v)); f = f * f;
  // scan lines drifting up the body (edges filtered to the pixel, so they never alias into a moire)
  float sp = vY * 34.0 - uT * 1.6, sw = max(fwidth(sp), 1e-3);
  float scan = 0.6 + 0.4 * smoothstep(0.5 - sw, 0.5 + sw, fract(sp)) * (1.0 - smoothstep(1.0 - sw, 1.0, fract(sp)));
  float a = (0.3 + 0.95 * f) * scan * uK * mix(1.0, 0.28, uDim) * (1.0 + uHi * 0.9);
  a *= 0.9 + 0.1 * sin(uT * 41.0 + vY * 11.0);
  // (additive light: the faint body simply fades, no stipple)
  a *= smoothstep(0.0, 0.1, a);
  gl_FragColor = vec4(uCol * a * (1.0 + uHi * 0.6), a); gNormal = vec4(0.0);
}`;
export function holoMat(col: number) {
  return new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(col) }, uK: { value: 0 }, uT: { value: 0 }, uHi: { value: 0 }, uDim: { value: 0 } }, vertexShader: HV, fragmentShader: HF, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
}

export interface HoloPart { slot: Slot; src: Src; mesh: THREE.Mesh; mat: THREE.ShaderMaterial; home: THREE.Vector3; dir: THREE.Vector3; r: number; k: number; delay: number; hi: number; hiGoal: number; dim: boolean }
export interface PartSpec { slot: Slot; src: Src; geo: PartGeo; at: THREE.Vector3; r: number; dim?: boolean }

/** a floating set of hologram parts round a body centre; root is placed and scaled by the owner */
export class Hologram {
  readonly root = new THREE.Group(); readonly spin = new THREE.Group();
  parts: HoloPart[] = []; gain = 1; explode = 1; explodeGoal = 1; spinRate = 0.22; swing = 0; t = 0; on = true;
  private geos: THREE.BufferGeometry[] = [];
  constructor(readonly st: Stage) { this.root.add(this.spin); st.scene.add(this.root); }
  /** lay out the parts: each at its place on the body (creature units round the body centre), pushed out by k */
  build(list: PartSpec[], centre: THREE.Vector3) {
    this.clear();
    list.forEach((p, i) => {
      const mat = holoMat(SRC_COL[p.src]), mesh = new THREE.Mesh(p.geo.geo, mat);
      mesh.renderOrder = 4; mesh.frustumCulled = false; mesh.userData.slot = p.slot;
      const home = p.at.clone().sub(centre), dir = home.lengthSq() > 1e-6 ? home.clone().normalize() : new THREE.Vector3(0, 1, 0);
      if (p.slot === 'organ') dir.set(0, -1, 0); if (p.slot === 'cover') dir.set(1, 0.15, 0).normalize();
      this.spin.add(mesh); this.geos.push(p.geo.geo);
      this.parts.push({ slot: p.slot, src: p.src, mesh, mat, home, dir, r: p.r, k: 0, delay: 0.15 + i * 0.09, hi: 0, hiGoal: 0, dim: !!p.dim });
    });
  }
  part(s: Slot) { return this.parts.find((p) => p.slot === s) ?? null; }
  /** a part's world centre now */
  worldOf(s: Slot, out = new THREE.Vector3()) { const p = this.part(s); return p ? p.mesh.getWorldPosition(out) : null; }
  flash() { for (const p of this.parts) { p.k = 0; p.delay = Math.random() * 0.4; } }
  update(dt: number) {
    this.t += dt;
    this.explode += (this.explodeGoal - this.explode) * Math.min(1, dt * 2.5);
    this.spin.rotation.y = this.swing ? Math.sin(this.t * this.spinRate) * this.swing : this.spin.rotation.y + dt * this.spinRate;
    this.root.visible = this.on;
    for (const p of this.parts) {
      if (p.delay > 0) p.delay -= dt; else p.k = Math.min(1, p.k + dt * 2.2);
      p.hi += (p.hiGoal - p.hi) * Math.min(1, dt * 9);
      const flick = p.k < 1 ? (Math.random() < 0.35 + p.k * 0.6 ? p.k : 0.1) : 1;
      const u = p.mat.uniforms; u.uK.value = flick * this.gain; u.uT.value = this.t; u.uHi.value = p.hi; u.uDim.value = p.dim ? 1 : 0;
      const push = this.explode * (0.08 + p.r * 0.42) + p.hi * 0.1;
      p.mesh.position.copy(p.home).addScaledVector(p.dir, push); p.mesh.position.y += Math.sin(this.t * 1.3 + p.delay * 7) * 0.025 * this.explode;
      p.mesh.scale.setScalar(p.r * (1 + p.hi * Math.max(0.12, 0.6 - p.r * 0.9)));
      p.mesh.rotation.y = p.hi * Math.sin(this.t * 0.8) * 0.5;
    }
  }
  clear() { for (const p of this.parts) { p.mesh.removeFromParent(); p.mat.dispose(); } for (const g of this.geos) g.dispose(); this.parts = []; this.geos = []; }
  dispose() { this.clear(); this.root.removeFromParent(); }
}

// ------------------------------------------------------------------------------------------------ the leader lines
const LV = `attribute float aT; attribute vec3 aC; varying float vT; varying vec3 vC; void main(){ vT = aT; vC = aC; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const LF = GN_DECL + `uniform float uT; varying float vT; varying vec3 vC;
void main(){ float d = step(0.45, fract(vT * 14.0 - uT * 1.8)); float a = (0.25 + 0.75 * d) * (0.35 + 0.65 * smoothstep(0.0, 0.15, vT)); gl_FragColor = vec4(vC * a, a); gNormal = vec4(0.0); }`;
/** dashed light lines from where a part comes from to where it goes (the dashes run toward the offspring) */
export class Leaders {
  private geo = new THREE.BufferGeometry(); private mat: THREE.ShaderMaterial; readonly lines: THREE.LineSegments;
  private n = 0; private SEG = 12;
  pairs: { a: () => THREE.Vector3 | null; b: () => THREE.Vector3 | null; col: number }[] = [];
  constructor(readonly st: Stage, max = 16) {
    const N = max * this.SEG * 2;
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aC', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, vertexShader: LV, fragmentShader: LF, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.lines = new THREE.LineSegments(this.geo, this.mat); this.lines.frustumCulled = false; this.lines.renderOrder = 5;
    st.scene.add(this.lines); this.n = max;
  }
  update(dt: number) {
    this.mat.uniforms.uT.value += dt;
    const P = this.geo.attributes.position as THREE.BufferAttribute, T = this.geo.attributes.aT as THREE.BufferAttribute, C = this.geo.attributes.aC as THREE.BufferAttribute;
    let v = 0; const col = new THREE.Color(), a = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Vector3(), q = new THREE.Vector3();
    for (const L of this.pairs.slice(0, this.n)) {
      const pa = L.a(), pb = L.b(); if (!pa || !pb) continue;
      a.copy(pa); b.copy(pb); m.lerpVectors(a, b, 0.5); m.y += 0.35 + a.distanceTo(b) * 0.08; col.set(L.col);
      for (let i = 0; i < this.SEG; i++) for (const u of [i / this.SEG, (i + 1) / this.SEG]) {
        const w = 1 - u; q.set(0, 0, 0).addScaledVector(a, w * w).addScaledVector(m, 2 * w * u).addScaledVector(b, u * u);
        P.setXYZ(v, q.x, q.y, q.z); T.setX(v, u); C.setXYZ(v, col.r, col.g, col.b); v++;
      }
    }
    this.geo.setDrawRange(0, v); P.needsUpdate = T.needsUpdate = C.needsUpdate = true;
  }
  dispose() { this.lines.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
