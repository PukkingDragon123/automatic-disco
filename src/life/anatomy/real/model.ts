// Realistic creature models (types.ts THE CREATURE STANDARD): a design's rig straight from the species' skeleton in
// creatures.gen.ts (synchronous, so the game can place, ride and animate the beast at once), its geometry and texture
// from the species .glb when it has arrived (instances are upgraded in place). The design's sliders re-proportion the
// species: legs, neck and tail lengthen along their bones, the trunk's girth and the limbs' thickness swell across
// them, the head scales about the poll, the whole beast scales to the design's body length.
import * as THREE from 'three';
import { buildRig, type Rig, type LegDef, type V3 } from '../../morph';
import { bodyLength, type Design } from '../../design';
import { BEASTS } from '../../bestiary';
import { CREATURES } from './creatures.gen';
import type { CreatureRec, SocketName } from './types';
import { loadCreature, creatureReady, type CreatureSrc } from './load';
import { colourise, creatureTexture, zoneTable } from './paint';
import { composeSplice, spliceSpecies, splicePlan, type Composite } from './compose';
import { fitCyber } from './cyber';
import { cyModels, cyLoad, cyReady } from '../../cyber/parts';
import { farGeometry } from './lod';
import { WILD, wildBase, optionsOf } from './wild';

/** the species whose realistic model a design uses (its own, a splice's torso donor, a wild design's base), or null */
export function realSpecies(d: Design): string | null {
  if (d.splice) { const s = spliceSpecies(d); return s && CREATURES[s] ? s : null; }
  if (!d.beast) return wildBase(d);
  return CREATURES[d.beast] ? d.beast : null;
}
/** the proportions a species was modelled at: its bestiary entry, or a wild base's (wild.ts) */
const refOf = (sp: string) => BEASTS[sp] ?? WILD[sp];

// ------------------------------------------------------------------------------------------------ proportions
/** per bone: a linear map (column-major 3x3) about the bone's joint, and the joint's new rest position */
export interface Pose { A: Float32Array; at: Float32Array; k: number; lift: number }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function refDesign(id: string): Design {
  const B = refOf(id);
  return { plan: B.plan, lineage: B.lineage, genes: B.genes, size: B.sliders.size, len: B.sliders.len, beast: BEASTS[id] ? id : undefined } as unknown as Design;
}
/** the design's proportions against its species' own (bestiary or wild base) proportions */
export function poseOf(d: Design, rec: CreatureRec, sp: string): Pose {
  const s = refOf(sp).sliders;
  const fL = clamp(1 + (d.legLen - s.legLen) * 1.0, 0.7, 1.45), gL = clamp(1 + (d.legThick - s.legThick) * 0.9, 0.7, 1.5);
  const fN = clamp(1 + (d.neck - s.neck) * 1.2, 0.6, 1.6), fH = clamp(1 + (d.head - s.head) * 0.7, 0.75, 1.35);
  const fG = clamp(1 + (d.girth - s.girth) * 0.7, 0.75, 1.35), fT = clamp(1 + (d.tail - s.tail) * 1.5, 0.4, 2);
  const k = (bodyLength(d) / bodyLength(refDesign(sp))) * (rec.scale ?? 1);
  const bones = rec.bones, n = bones.length;
  const name = bones.map((b) => b.name);
  const kid = (i: number): number => {
    const nm = name[i];
    const m = /^leg(\d+)(-?1)(b|c)?$/.exec(nm);
    if (m) return name.indexOf(m[3] === 'c' ? `foot${m[1]}${m[2]}` : `leg${m[1]}${m[2]}${m[3] === 'b' ? 'c' : 'b'}`);
    const t = /^tail(\d)$/.exec(nm);
    if (t) return name.indexOf(`tail${+t[1] + 1}`);
    if (nm === 'neck0') return name.indexOf('neck1');
    if (nm === 'neck1') return name.indexOf('head');
    return -1;
  };
  const A = new Float32Array(n * 9), at = new Float32Array(n * 3);
  const set = (i: number, f: number, g: number, u: V3 | null, iso = 0) => {
    // g I + (f - g) u u^T   (or an isotropic scale)
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) A[i * 9 + c * 3 + r] = iso ? (r === c ? iso : 0) : (r === c ? g : 0) + (u ? (f - g) * u[r] * u[c] : 0);
  };
  const headI = name.indexOf('head');
  const under = (i: number, a: number) => { for (let j = i; j >= 0; j = bones[j].parent) if (j === a) return true; return false; };
  for (let i = 0; i < n; i++) {
    const nm = name[i], ki = kid(i);
    let u: V3 | null = null;
    const p = bones[i].pos;
    if (ki >= 0) { const q = bones[ki].pos; const v: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...v) || 1; u = [v[0] / l, v[1] / l, v[2] / l]; }
    if (/^(leg|foot)/.test(nm)) set(i, /^foot/.test(nm) ? 1 : fL, gL, u ?? [0, -1, 0]);
    else if (/^tail/.test(nm)) set(i, fT, Math.sqrt(fG), u ?? [0, 0, -1]);
    else if (/^neck/.test(nm)) set(i, fN, Math.sqrt(fG), u);
    else if (headI >= 0 && under(i, headI)) set(i, 1, 1, null, fH);
    else if (nm === 'hips' || nm === 'chest' || nm === 'ribs') { set(i, 1, 1, null, 1); A[i * 9] = fG; A[i * 9 + 4] = Math.sqrt(fG); }
    else set(i, 1, 1, null, 1);
  }
  // joints: each child moves with its parent's map
  for (let i = 0; i < n; i++) {
    const pi = bones[i].parent, p = bones[i].pos;
    if (pi < 0) { at.set(p, i * 3); continue; }
    const q = bones[pi].pos, v = [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    for (let r = 0; r < 3; r++) at[i * 3 + r] = at[pi * 3 + r] + A[pi * 9 + r] * v[0] + A[pi * 9 + 3 + r] * v[1] + A[pi * 9 + 6 + r] * v[2];
  }
  // stand it back on its feet: the lowest fetlock returns to its rest height
  let lift = 0;
  for (const lg of rec.legs) { const f = lg.bones[lg.bones.length - 1]; lift = Math.max(lift, lg.footY - at[f * 3 + 1]); }
  if (!rec.legs.length) lift = 0;
  return { A, at, k, lift };
}

/** a bat's wing-arm bones in the Animator's order: shoulder, elbow, wrist, the finger spars, then the flank and leading-edge sheets' bones (types.ts wingFold) */
const WING_BONES = ['wing', 'wingb', 'wingc', 'wingd3', 'wingd4', 'wingd5', 'wingm', 'wingp'];
const pt = (P: Pose, i: number): V3 => [P.at[i * 3] * P.k, (P.at[i * 3 + 1] + P.lift) * P.k, P.at[i * 3 + 2] * P.k];

// ------------------------------------------------------------------------------------------------ rig
export function realRig(d: Design, rec: CreatureRec, P: Pose): Rig {
  const base = buildRig(d);
  const names = rec.bones.map((b) => b.name), bi = (n: string) => names.indexOf(n);
  const W = rec.bones.map((_, i) => pt(P, i));
  const bones = rec.bones.map((b, i) => {
    const w = W[i], pw = b.parent >= 0 ? W[b.parent] : ([0, 0, 0] as V3);
    return { name: b.name, parent: b.parent, pos: [w[0] - pw[0], w[1] - pw[1], w[2] - pw[2]] as V3 };
  });
  const legs: LegDef[] = rec.legs.map((lg) => {
    const J = lg.bones.map((b) => W[b]);
    const lens = [0, 1, 2].map((s) => Math.hypot(J[s + 1][0] - J[s][0], J[s + 1][1] - J[s][1], J[s + 1][2] - J[s][2]));
    const old = base.legs.find((o) => o.pair === lg.pair && o.side === lg.side) ?? base.legs.find((o) => o.kind === lg.kind && o.side === lg.side) ?? base.legs[0];
    const f = J[3];
    return { side: lg.side, pair: lg.pair, kind: lg.kind, bones: lg.bones, lens, foot: [f[0], f[2]], phase: old?.phase ?? 0, tarsus: lg.tarsus, pole: lg.pole ?? undefined, rest: lg.rest, footY: f[1] };
  });
  const lids = [-1, 1].map((s) => ({ s, b: bi(`lid${s}`) })).filter((x) => x.b >= 0).map(({ s, b }) => {
    // the lid turns about the eye's horizontal axis, its top edge sweeping out over the cornea and down
    const e = W[bi(`eye${s}`)], h = W[bi('head')];
    void h;
    return { bone: b, axis: [0, 0, -s] as V3, amp: rec.lid.amp, at: e };
  });
  const hipsY = W[0][1];
  let legLen = 0; for (const l of legs) legLen = Math.max(legLen, l.lens.reduce((a, b) => a + b, 0) + (l.footY ?? 0));
  const stride = base.dims.legLen > 0 ? base.stride * (legLen / Math.max(0.05, base.dims.legLen)) : base.stride;
  return {
    ...base, bones, boxes: [], cards: [], legs,
    root: 0, head: bi('head'), jaw: bi('jaw'), tongue: -1, throat: -1,
    neck: [bi('neck0'), bi('neck1')].filter((x) => x >= 0), tail: [0, 1, 2, 3].map((i) => bi(`tail${i}`)).filter((x) => x >= 0),
    spine: [0, bi('chest')], wings: [], antennae: [], mandibles: [], stalks: [],
    // a bat's hand-wings: shoulder, elbow and wrist per side with the local rotations that fold them (anim.ts)
    ...(rec.wingFold ? { wingArms: ([-1, 1] as const).map((s) => { const nm = WING_BONES.filter((n) => bi(n + s) >= 0); return { side: s, bones: nm.map((n) => bi(n + s)), fold: nm.map((n) => rec.wingFold![n + s] ?? [0, 0, 0, 1]), scale: nm.map((n) => rec.wingFoldScale?.[n + s] ?? 1) }; }).filter((a) => a.bones.length >= 3) } : {}),
    lids: lids.map((l) => ({ bone: l.bone, axis: l.axis, amp: l.amp })), ears: [bi('ear-1'), bi('ear1')].filter((x) => x >= 0), ribs: bi('ribs'),
    eyes: [-1, 1].map((s) => ({ bone: bi(`eye${s}`), pupil: bi(`pupil${s}`) })).filter((e) => e.bone >= 0),
    rideH: hipsY, length: rec.length * P.k, height: (rec.height + P.lift) * P.k, width: rec.width * P.k, stride,
    dims: { ...base.dims, legLen, hindLen: legs.find((l) => l.kind === 'hind')?.lens.reduce((a, b) => a + b, 0) ?? legLen },
  };
}

// ------------------------------------------------------------------------------------------------ geometry
export interface Baked { geo: THREE.BufferGeometry; tex: THREE.DataTexture }

/** re-pose a species' vertices for a design: v' = sum_b w_b (joint'_b + A_b (v - joint_b)), scaled, lifted */
export function bakeGeometry(src: Pick<CreatureSrc, 'P' | 'N' | 'J' | 'W' | 'FLARE'>, rec: CreatureRec, P: Pose, out?: { P: Float32Array; N: Float32Array; F: Float32Array | null }) {
  const n = src.P.length / 3, bp = rec.bones.map((b) => b.pos);
  const Po = out?.P ?? new Float32Array(n * 3), No = out?.N ?? new Float32Array(n * 3), Fo = src.FLARE ? out?.F ?? new Float32Array(n * 3) : null;
  const { A, at, k, lift } = P;
  for (let v = 0; v < n; v++) {
    let x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0, fx = 0, fy = 0, fz = 0;
    for (let j = 0; j < 4; j++) {
      const w = src.W[v * 4 + j]; if (w <= 0) continue;
      const b = src.J[v * 4 + j], o = b * 9, q = bp[b];
      const dx = src.P[v * 3] - q[0], dy = src.P[v * 3 + 1] - q[1], dz = src.P[v * 3 + 2] - q[2];
      x += w * (at[b * 3] + A[o] * dx + A[o + 3] * dy + A[o + 6] * dz);
      y += w * (at[b * 3 + 1] + A[o + 1] * dx + A[o + 4] * dy + A[o + 7] * dz);
      z += w * (at[b * 3 + 2] + A[o + 2] * dx + A[o + 5] * dy + A[o + 8] * dz);
      const ax = src.N[v * 3], ay = src.N[v * 3 + 1], az = src.N[v * 3 + 2];
      // normals: the inverse scale (a diagonal-dominant map: dividing by the diagonal is close enough)
      nx += w * ax / A[o]; ny += w * ay / A[o + 4]; nz += w * az / A[o + 8];
      if (src.FLARE) { const ex = src.FLARE[v * 3], ey = src.FLARE[v * 3 + 1], ez = src.FLARE[v * 3 + 2]; fx += w * (A[o] * ex + A[o + 3] * ey + A[o + 6] * ez); fy += w * (A[o + 1] * ex + A[o + 4] * ey + A[o + 7] * ez); fz += w * (A[o + 2] * ex + A[o + 5] * ey + A[o + 8] * ez); }
    }
    Po[v * 3] = x * k; Po[v * 3 + 1] = (y + lift) * k; Po[v * 3 + 2] = z * k;
    const l = Math.hypot(nx, ny, nz) || 1;
    No[v * 3] = nx / l; No[v * 3 + 1] = ny / l; No[v * 3 + 2] = nz / l;
    if (Fo) { Fo[v * 3] = fx * k; Fo[v * 3 + 1] = fy * k; Fo[v * 3 + 2] = fz * k; }
  }
  return { P: Po, N: No, F: Fo };
}

export function geometryOf(src: { UV: Float32Array; J: Uint16Array; W: Float32Array; idx: Uint16Array | Uint32Array; SCAR?: Float32Array }, b: { P: Float32Array; N: Float32Array; F: Float32Array | null }): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(b.P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(b.N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(src.UV, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(src.J, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(src.W, 4));
  g.setIndex(new THREE.BufferAttribute(src.idx, 1));
  // a splice's healed graft scars along its seams (creatureMesh draws them)
  if (src.SCAR) g.setAttribute('scar', new THREE.BufferAttribute(src.SCAR, 1));
  if (b.F) { g.morphAttributes.position = [new THREE.BufferAttribute(b.F, 3)]; g.morphTargetsRelative = true; }
  g.computeBoundingSphere();
  // skinned: grow the bounds so a stretched pose is never culled
  if (g.boundingSphere) g.boundingSphere.radius *= 1.6;
  return g;
}

/** a species' optional parts for one design (wild.ts): the index without the parts it does not carry, and the rest
 *  positions with the ones it does grown by its seeded factors (each about its anchor, mirrored for the -X twin) */
export function withOptions<S extends Pick<CreatureSrc, 'P' | 'OPT' | 'idx'>>(d: Design, rec: CreatureRec, src: S): S {
  if (!src.OPT || !rec.opts?.length) return src;
  const { on, k } = optionsOf(d, rec), O = src.OPT;
  const keep: number[] = [];
  for (let t = 0; t < src.idx.length; t += 3) { const o = O[src.idx[t]]; if (!o || on[o - 1]) keep.push(src.idx[t], src.idx[t + 1], src.idx[t + 2]); }
  let P = src.P;
  if (k.some((x, i) => on[i] && Math.abs(x - 1) > 1e-3)) {
    P = src.P.slice();
    for (let v = 0; v < O.length; v++) {
      const o = O[v]; if (!o || !on[o - 1] || k[o - 1] === 1) continue;
      const a = rec.opts[o - 1].at, kk = k[o - 1], ax = a[0] !== 0 && Math.sign(P[v * 3]) !== Math.sign(a[0]) ? -a[0] : a[0];
      P[v * 3] = ax + (P[v * 3] - ax) * kk; P[v * 3 + 1] = a[1] + (P[v * 3 + 1] - a[1]) * kk; P[v * 3 + 2] = a[2] + (P[v * 3 + 2] - a[2]) * kk;
    }
  }
  const idx = (src.idx instanceof Uint16Array ? new Uint16Array(keep) : new Uint32Array(keep)) as S['idx'];
  return { ...src, P, idx };
}

function bake(d: Design, sp: string, rec: CreatureRec, P: Pose, src0: CreatureSrc): Baked {
  const src = withOptions(d, rec, src0);
  const geo = geometryOf(src, bakeGeometry(src, rec, P));
  const data = new Uint8Array(src.img.data.length);
  colourise(d, rec, src.img.data, data, zoneTable(d, rec));
  return { geo, tex: creatureTexture(data, src.img.w, src.img.h) };
}

// ------------------------------------------------------------------------------------------------ the model
export interface RealModel {
  rig: Rig; geo: THREE.BufferGeometry; tex: THREE.DataTexture; inverses: THREE.Matrix4[];
  depthMat: THREE.MeshDepthMaterial; restWorld: V3[];
  real: { species: string; pose: Pose; rec: CreatureRec; sockets: Partial<Record<SocketName, { bone: number; at: V3 }>> };
  /** instances waiting for the model to arrive (swapped in place) */
  live?: Set<{ mesh: THREE.SkinnedMesh; grow?: () => void }>;
  /** the far level of detail (lod.ts: the same vertices through a coarser index), once the model has arrived */
  far?: { geo: THREE.BufferGeometry; tex: THREE.DataTexture; depthMat: THREE.MeshDepthMaterial };
}

export function realModel(d: Design): RealModel | null {
  const sp = realSpecies(d);
  if (!sp) return null;
  // a splice: the host's skeleton grown as its donors need (a mid pair, a donor head's ears)
  const plan = d.splice ? splicePlan(d) : null;
  const rec = plan?.rec ?? CREATURES[sp];
  const P = poseOf(d, rec, sp);
  const rig = realRig(d, rec, P);
  const restWorld: V3[] = rec.bones.map((_, i) => pt(P, i));
  const inverses = restWorld.map((p) => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]));
  const sockets: RealModel['real']['sockets'] = {};
  const names = rec.bones.map((b) => b.name);
  for (const [k, s] of Object.entries(rec.sockets ?? {})) {
    const b = names.indexOf(s.bone); if (b < 0) continue;
    // a socket rides its bone: re-posed with it, kept at the same offset scaled by the bone's map
    const q = rec.bones[b].pos, o = b * 9, dx = s.pos[0] - q[0], dy = s.pos[1] - q[1], dz = s.pos[2] - q[2], A = P.A;
    const w = restWorld[b];
    sockets[k as SocketName] = { bone: b, at: [w[0] + (A[o] * dx + A[o + 3] * dy + A[o + 6] * dz) * P.k, w[1] + (A[o + 1] * dx + A[o + 4] * dy + A[o + 7] * dz) * P.k, w[2] + (A[o + 2] * dx + A[o + 5] * dy + A[o + 8] * dz) * P.k] };
  }
  // until the .glb arrives: one degenerate triangle carrying every attribute a skinned mesh reads (its bounds and
  // culling skin the vertices), so an instance made early renders nothing and fails nothing
  const empty = new THREE.BufferGeometry();
  empty.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  empty.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  empty.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
  empty.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(12), 4));
  empty.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), 4));
  empty.setIndex([0, 1, 2]);
  const placeholder = creatureTexture(new Uint8Array(4).fill(255), 1, 1);
  const m: RealModel = {
    rig, geo: empty, tex: placeholder, inverses, restWorld,
    depthMat: new THREE.MeshDepthMaterial({ map: placeholder, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }),
    real: { species: sp, pose: P, rec, sockets },
  };
  // a titan's grove seats (titans/index.ts growGrove), on its bones as re-posed for this design
  const grove = rec.grove?.map((g) => {
    const b = names.indexOf(g.bone), q = rec.bones[Math.max(0, b)].pos, o = Math.max(0, b) * 9, A = P.A;
    const dx = g.pos[0] - q[0], dy = g.pos[1] - q[1], dz = g.pos[2] - q[2];
    return { bone: Math.max(0, b), off: [(A[o] * dx + A[o + 3] * dy + A[o + 6] * dz) * P.k, (A[o + 1] * dx + A[o + 4] * dy + A[o + 7] * dz) * P.k, (A[o + 2] * dx + A[o + 5] * dy + A[o + 8] * dz) * P.k] as V3, up: g.up, size: g.size * P.k, kind: g.kind };
  });
  const finish = (b: Baked & { TV: Uint16Array }) => {
    if (grove) b.geo.userData.grove = grove;
    m.geo = b.geo; m.tex = b.tex;
    m.far = { geo: farGeometry(b.geo, b.TV), tex: b.tex, depthMat: m.depthMat };
    m.depthMat.map = b.tex; m.depthMat.needsUpdate = true;
    for (const inst of m.live ?? []) {
      inst.mesh.geometry = m.geo;
      inst.mesh.updateMorphTargets();
      // the bounds were the placeholder's: let the renderer skin the real ones
      (inst.mesh as unknown as { boundingSphere: THREE.Sphere | null; boundingBox: THREE.Box3 | null }).boundingSphere = null;
      (inst.mesh as unknown as { boundingSphere: THREE.Sphere | null; boundingBox: THREE.Box3 | null }).boundingBox = null;
      const mat = inst.mesh.material as THREE.MeshLambertMaterial; mat.map = m.tex; mat.needsUpdate = true;
      // a titan's grove takes root once its body has arrived
      inst.grow?.();
    }
    m.live = undefined;
  };
  // a cyborg worker's machinery (and a splice's seam staples) are Blender models too: the body waits for them
  const cy = cyModels(d);
  const make = (): (Baked & { TV: Uint16Array }) | null => {
    if (!cyReady(cy)) return null;
    // a cyborg worker's fitted machinery rides the same skeleton, appended to the model (cyber.ts)
    if (plan) { const c: Composite | null = composeSplice(d, plan); return c ? { ...fitCyber(d, rig, restWorld, sockets, { geo: geometryOf(c, bakeGeometry(c, rec, P)), tex: c.tex }, c.REG), TV: c.TV } : null; }
    const src = creatureReady(sp);
    return src ? { ...fitCyber(d, rig, restWorld, sockets, bake(d, sp, rec, P, src), src.REG), TV: src.TV } : null;
  };
  const now = make();
  if (now) finish(now);
  else {
    m.live = new Set();
    const need = plan ? plan.sources : [sp];
    void Promise.all([...need.map(loadCreature), cyLoad(cy)]).then(() => { const b = make(); if (b) finish(b); });
  }
  return m;
}

/** a named socket of a model built from the creature standard: its bone and the point in creature space at rest */
export function socketOf(m: { real?: RealModel['real'] }, name: SocketName): { bone: number; at: V3 } | null {
  return m.real?.sockets[name] ?? null;
}
