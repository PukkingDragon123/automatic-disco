// MODELS v8 + V9 SALVAGE: the wreckage the pod shed on the way in, strewn along its skid. Two kinds of things lie there:
//   SALVAGE PIECES (V9 2.1, the only starting stock): steel-backed heat-shield segments, crumpled hull panels with
//     their stringers, a snapped landing strut, the avionics loom, an RCS thruster quad, the avionics box and the pod's
//     auxiliary burner engine. Each is its own object with a yield; together they give exactly WRECK_YIELD (12 iron
//     plate, 8 copper wire, 1 burner engine). The pod's arms dismantle the ones in reach and the carrier drone fetches
//     the rest (src/colony/salvage.ts), DISMANTLE_S seconds each, and a piece is gone from the world once taken.
//     The machined pieces are Blender models (tools/blender/models/wreck.py, MODELS v9); the sheet-metal ones are
//     crumpled here from the material library.
//   DECOR (MODELS v8): charred tile chips, foil shreds, small fragments and the earth the pod ploughed up heaped along
//     both sides of the furrow, folded into one mesh per material (a handful of draw calls).
// `crashDebris` registers the wreck on the scene; `wreckIn(scene)` finds it again.
import * as THREE from 'three';
import { matMaterial } from '../gfx/mat';
import { mergeStatic } from '../gfx/mergeStatic';
import { unitOf } from '../world/resources3d/piles';
import { meshesOf } from '../world/resources3d/mats';
import { glbInfo, placeGlb } from './glb';

const hash = (a: number, b = 0, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const MATS = new Map<string, THREE.Material>();
const M = (name: string, color?: number, side?: THREE.Side) => { const k = name + (color ?? '') + (side ?? ''); let m = MATS.get(k); if (!m) MATS.set(k, (m = matMaterial(name, { color, side }))); return m; };

/** seconds of claw or winch work to strip one piece */
export const DISMANTLE_S = 3;
/** everything the wreck gives, summed over its pieces (V9 2.1) */
export const WRECK_YIELD: Readonly<Record<string, number>> = Object.freeze({ iron_plate: 12, copper_wire: 8, burner_engine: 1 });

export type WreckKind = 'shield' | 'panel' | 'strut' | 'loom' | 'rcs' | 'avionics' | 'engine';
interface KindDef { name: string; yield: Record<string, number>; mass: number; r: number; glb?: string }
const KIND: Record<WreckKind, KindDef> = {
  shield: { name: 'Heat-Shield Segment', yield: { iron_plate: 1 }, mass: 7, r: 0.5 },
  panel: { name: 'Hull Panel', yield: { iron_plate: 2 }, mass: 15, r: 0.75 },
  strut: { name: 'Landing Strut', yield: { iron_plate: 2 }, mass: 24, r: 0.8, glb: 'wreck_strut' },
  loom: { name: 'Cable Loom', yield: { copper_wire: 4 }, mass: 10, r: 0.6, glb: 'wreck_loom' },
  rcs: { name: 'RCS Thruster Quad', yield: { copper_wire: 2 }, mass: 16, r: 0.5, glb: 'wreck_rcs' },
  avionics: { name: 'Avionics Box', yield: { copper_wire: 2 }, mass: 12, r: 0.5, glb: 'wreck_avionics' },
  engine: { name: 'Auxiliary Burner', yield: { burner_engine: 1 }, mass: 38, r: 0.65, glb: 'wreck_engine' },
};
/** where each piece lies: metres behind the pod along the skid, metres to the side, yaw, tilt (x, z) */
const LAYOUT: [WreckKind, number, number, number, number, number][] = [
  // in the arm's reach (the pod turns its first hardpoint to face the skid: src/colony/colony.ts)
  ['shield', 3.3, 0.7, 0.4, 0.12, -0.08], ['shield', 4.4, -0.5, 2.1, -0.1, 0.06], ['shield', 5.4, 0.9, 4.0, 0.08, 0.1], ['shield', 6.4, -0.3, 1.2, -0.05, -0.1],
  ['panel', 3.9, -2.0, 0.9, 0.22, 0.15], ['loom', 4.8, -1.6, 0.5, 0, 0], ['strut', 5.7, 1.7, 0.7, 0, 0.12],
  // beyond it: the carrier drone's
  ['panel', 8.3, 1.9, 2.6, -0.24, 0.12], ['rcs', 9.2, -0.8, 2.1, 0.35, 0.25], ['panel', 10.5, -1.5, 4.4, 0.2, -0.15],
  ['avionics', 11.3, 1.1, 0.8, 0.06, -0.1], ['engine', 12.2, -2.7, 2.6, 0.04, 0.12],
];

export interface WreckPiece {
  readonly id: number; readonly kind: WreckKind; readonly name: string;
  readonly yield: Readonly<Record<string, number>>;
  /** kg (what a carrier lifts) and the radius it covers on the ground (picking, the tool's work zone) */
  readonly mass: number; readonly r: number;
  x: number; z: number; y: number;
  readonly obj: THREE.Group;
  /** seconds of dismantling done (DISMANTLE_S strips it) */
  work: number;
  /** the arm or drone working on it, or carrying it */
  by: object | null;
  /** off the ground: in a claw or on a hook */
  held: boolean;
  /** taken: its yield went to the stores and it is gone from the world */
  taken: boolean;
}
export interface Skid { x: number; z: number; dirX: number; dirZ: number; seed: number }

const _ray = new THREE.Raycaster();
export class Wreck {
  readonly pieces: WreckPiece[] = [];
  constructor(readonly scene: THREE.Object3D, readonly decor: THREE.Group, readonly layer: THREE.Group, readonly skid: Skid, readonly gy: (x: number, z: number) => number) {}
  /** the pieces still lying out there (not taken; held ones too) */
  left() { return this.pieces.filter((p) => !p.taken); }
  /** what is still out there, summed */
  remaining(): Record<string, number> { const o: Record<string, number> = {}; for (const p of this.left()) for (const [k, n] of Object.entries(p.yield)) o[k] = (o[k] ?? 0) + n; return o; }
  /** the piece on the ground whose footprint covers (x, z) (with `pad` metres to spare), nearest first */
  at(x: number, z: number, pad = 0.35): WreckPiece | null {
    let best: WreckPiece | null = null, bd = Infinity;
    for (const p of this.pieces) { if (p.taken || p.held) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < p.r + pad && d < bd) { bd = d; best = p; } }
    return best;
  }
  /** the piece under a camera ray (ndc), if any */
  pick(ndc: THREE.Vector2, cam: THREE.Camera): WreckPiece | null {
    _ray.setFromCamera(ndc, cam);
    const live = this.pieces.filter((p) => !p.taken && !p.held);
    const hits = _ray.intersectObjects(live.map((p) => p.obj), true);
    for (const h of hits) { let o: THREE.Object3D | null = h.object; while (o) { const p = o.userData.wreckPiece as WreckPiece | undefined; if (p) return p; o = o.parent; } }
    return null;
  }
  /** set a piece down on the ground at (x, z) (a carrier let go of it away from the pod) */
  setDown(p: WreckPiece, x: number, z: number) {
    p.x = x; p.z = z; p.y = this.gy(x, z); p.held = false; p.by = null;
    p.obj.position.set(x, p.y, z); p.obj.rotation.x = p.obj.rotation.z = 0; p.obj.scale.setScalar(1);
    if (p.obj.parent !== this.layer) this.layer.attach(p.obj);
    p.obj.position.set(x, p.y, z);
  }
  /** the piece is stripped: it leaves the world (the caller delivers its yield) */
  remove(p: WreckPiece) {
    if (p.taken) return;
    p.taken = true; p.held = false; p.by = null;
    p.obj.removeFromParent();
  }
  /** ids of the pieces taken so far (saves) */
  takenIds() { return this.pieces.filter((p) => p.taken).map((p) => p.id); }
  dispose() { this.decor.removeFromParent(); this.layer.removeFromParent(); WRECKS.delete(this.scene); }
}
const WRECKS = new WeakMap<THREE.Object3D, Wreck>();
/** the wreck strewn in this scene (crashDebris put it there), or null */
export const wreckIn = (scene: THREE.Object3D): Wreck | null => WRECKS.get(scene) ?? null;

/** a thin plate crumpled by noise (w x d, t thick), bent about its length */
function crumpled(w: number, d: number, t: number, seed: number, bend: number) {
  const g = new THREE.BoxGeometry(w, t, d, 6, 1, 5), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const y = Math.sin(x / w * Math.PI * 1.3 + seed) * bend + (hash(Math.round(x * 9), Math.round(z * 9), seed) - 0.5) * 0.05 + Math.abs(z) * bend * 0.4;
    p.setY(i, p.getY(i) + y);
    // torn corner: pull one edge in
    if (x > w * 0.3 && z > d * 0.2) p.setX(i, x - (x - w * 0.3) * 0.6 * hash(seed, 3));
  }
  g.computeVertexNormals();
  return g;
}
/** the height of a crumpled plate's top surface at local (x, z) (what was added in `crumpled`, near enough) */
const crumpleY = (x: number, w: number, z: number, seed: number, bend: number) => Math.sin(x / w * Math.PI * 1.3 + seed) * bend + Math.abs(z) * bend * 0.4;

/** a heat-shield segment: the charred ablative tile bonded to its crumpled steel carrier plate, bolt heads at the
 *  corners, the carrier's torn flange showing at one edge */
function shieldPiece(seed: number): THREE.Group {
  const g = new THREE.Group(), w = 0.78 + hash(seed, 1) * 0.2, d = 0.56 + hash(seed, 2) * 0.12, bend = 0.05;
  const steel = M('metal_rusty', 0x7c746c), tile = M('metal_rusty', 0x3a332f), bolt = M('metal_machined');
  g.add(new THREE.Mesh(crumpled(w, d, 0.03, seed, bend), steel));
  const t = new THREE.Mesh(crumpled(w * 0.9, d * 0.86, 0.05, seed, bend), tile); t.position.set(-w * 0.03, 0.035, 0); g.add(t);
  const fl = new THREE.Mesh(crumpled(w * 0.86, 0.09, 0.02, seed + 5, bend), steel); fl.position.set(0, 0.05, d * 0.47); fl.rotation.x = -1.1; g.add(fl);
  const bg = new THREE.CylinderGeometry(0.022, 0.026, 0.03, 6);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [0.6, 1]]) { const x = sx * w * 0.36, z = sz * d * 0.32; const b = new THREE.Mesh(bg, bolt); b.position.set(x, 0.07 + crumpleY(x, w, z, seed, bend), z); g.add(b); }
  return g;
}
/** a hull panel: the white skin crumpled, two hat-section stringers riveted under it, the orange band on one */
function panelPiece(seed: number, banded: boolean): THREE.Group {
  const g = new THREE.Group(), w = 1.25, d = 0.85, bend = 0.12;
  const hull = M('panel_hull_white', 0xd2ccbc), band = M('enamel_white', 0xe0803a), steel = M('metal_machined'), dark = M('metal_rusty', 0x5c5650);
  g.add(new THREE.Mesh(crumpled(w, d, 0.035, seed, bend), hull));
  if (banded) { const b = new THREE.Mesh(crumpled(w, 0.18, 0.04, seed, bend), band); b.position.set(0, 0.012, -0.14); g.add(b); }
  // the stringers (bent with the skin, standing proud underneath where it tore away)
  for (const z of [-0.26, 0.24]) {
    const s = new THREE.Mesh(crumpled(w * 0.94, 0.07, 0.06, seed + 9, bend), dark); s.position.set(-0.02, -0.045, z); g.add(s);
    const rg = new THREE.CylinderGeometry(0.012, 0.012, 0.012, 5);
    for (let k = 0; k < 6; k++) { const x = -w * 0.42 + k * w * 0.16; const r = new THREE.Mesh(rg, steel); r.position.set(x, 0.022 + crumpleY(x, w, z, seed, bend), z); g.add(r); }
  }
  // a torn frame doubler at the end
  const f = new THREE.Mesh(crumpled(0.12, d * 0.9, 0.05, seed + 3, 0.04), dark); f.position.set(-w * 0.46, -0.03, 0); g.add(f);
  return g;
}
// procedural stand-ins for the Blender pieces (shown only if the .glb is missing from this build; shieldPiece and
// panelPiece above are the sheet pieces' stand-ins)
function strutFallback(): THREE.Group {
  const g = new THREE.Group(), hull = M('panel_hull_white', 0xd2ccbc), chrome = M('metal_machined'), steel = M('metal_machined');
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.9, 12), hull); cyl.rotation.z = Math.PI / 2; g.add(cyl);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 10), chrome); rod.rotation.z = Math.PI / 2; rod.position.x = 0.7; g.add(rod);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.08, 14), steel); pad.position.set(1.05, -0.05, 0.1); pad.rotation.set(0.3, 0, 1.2); g.add(pad);
  g.position.y = 0.1; const h = new THREE.Group(); h.add(g); return h;
}
function boxFallback(w: number, h: number, d: number, color: number): THREE.Group {
  const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M('metal_rusty', color)); m.position.y = h / 2; g.add(m); return g;
}

/** strew the crash debris round the pod at (x, z) skidding along (dirX, dirZ); gy(x, z) is the ground height.
 *  `taken`: ids of salvage pieces already stripped (a restored colony). Returns the decor group (the salvage pieces
 *  sit in a sibling group, see wreckIn(scene).layer). */
/** sheet metal torn off in the crash is sooted and dulled (clean white sheets lying face up read as paper) */
const SOOT = new THREE.Color(0.74, 0.7, 0.64), sooted = new WeakMap<THREE.Material, THREE.Material>();
function sootIt(m: THREE.Mesh) {
  const one = (a: THREE.Material) => {
    let b = sooted.get(a);
    if (!b) { b = a.clone(); const c = (b as THREE.MeshStandardMaterial).color; if (c) c.multiply(SOOT); sooted.set(a, b); }
    return b;
  };
  m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material);
}
export function crashDebris(scene: THREE.Object3D, x: number, z: number, dirX: number, dirZ: number, gy: (x: number, z: number) => number, seed = 1, o: { taken?: number[] } = {}): THREE.Group {
  wreckIn(scene)?.dispose();
  const dl = Math.hypot(dirX, dirZ) || 1; dirX /= dl; dirZ /= dl;
  const root = new THREE.Group(); root.name = 'crash-debris';
  const layer = new THREE.Group(); layer.name = 'wreck-salvage';
  const sx = -dirZ, sz = dirX;
  const P = (along: number, side: number) => [x + dirX * along + sx * side, z + dirZ * along + sz * side] as const;
  const put = (o: THREE.Object3D, along: number, side: number, lift = 0, yaw = 0, tilt: [number, number] = [0, 0], parent: THREE.Object3D = root) => {
    const [px, pz] = P(along, side); o.position.set(px, gy(px, pz) + lift, pz);
    o.rotation.set(tilt[0], Math.atan2(dirX, dirZ) + yaw, tilt[1]); parent.add(o);
    o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    return o;
  };
  const wreck = new Wreck(scene, root, layer, { x, z, dirX, dirZ, seed }, gy);
  const taken = new Set(o.taken ?? []);
  // ---- the salvage pieces (behind the pod: `along` counts back up the skid)
  LAYOUT.forEach(([kind, along, side, yaw, tx, tz], i) => {
    const K = KIND[kind], id = i + 1;
    const holder = new THREE.Group(); holder.name = 'wreck:' + kind;
    let model: THREE.Object3D;
    // the sheet pieces come in two Blender variants each (tools/blender/models/wreck_sheet.py): shields from two rings
    // of the heat shield, and the one panel from the pod's orange waist band
    const glb = kind === 'shield' ? (i % 2 ? 'wreck_shield_b' : 'wreck_shield') : kind === 'panel' ? (i === 7 ? 'wreck_panel_band' : 'wreck_panel') : K.glb;
    const isGlb = !!glb && !!glbInfo(glb);
    if (glb && isGlb) { model = placeGlb(holder, glb); (model.userData.ready as Promise<THREE.Object3D | null>).then((c) => c?.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.receiveShadow = true; if (kind === 'panel' || kind === 'shield') sootIt(m as THREE.Mesh); } })); }
    else if (kind === 'shield') model = shieldPiece(seed * 7 + i);
    else if (kind === 'panel') model = panelPiece(seed * 5 + i, i === 7);
    else model = kind === 'strut' ? strutFallback() : kind === 'engine' ? boxFallback(0.7, 0.55, 0.5, 0x8a5a3a) : boxFallback(0.5, 0.3, 0.45, 0x5c5650);
    if (model.parent !== holder) holder.add(model);
    // sheet metal lies with its own lift (it is bent up; the Blender panel's stringers hang 8 cm under its origin);
    // machined pieces stand on their base
    model.position.y += kind === 'panel' ? (isGlb ? 0.06 : 0.05) : kind === 'shield' && !isGlb ? 0.05 : 0;
    // the tilt goes on the model inside the holder, so the holder's position is the piece's ground point
    model.rotation.set(tx, 0, tz);
    put(holder, -along, side, 0, yaw, [0, 0], layer);
    const [px, pz] = P(-along, side);
    const piece: WreckPiece = { id, kind, name: K.name, yield: Object.freeze({ ...K.yield }), mass: K.mass, r: K.r, x: px, z: pz, y: gy(px, pz), obj: holder, work: 0, by: null, held: false, taken: false };
    holder.userData.wreckPiece = piece;
    wreck.pieces.push(piece);
    if (taken.has(id)) wreck.remove(piece);
  });
  // ---- decor: what is not worth stripping
  const shield = M('metal_rusty', 0x8a7f78), hull = M('panel_hull_white', 0xd2ccbc), rubber = M('rubber_black'), foil = M('foil_gold', undefined, THREE.DoubleSide);
  // charred tile chips along the skid, half buried
  for (let k = 0; k < 5; k++) {
    const along = -2.4 - k * 1.7 - hash(k, seed) * 0.5, side = (hash(k, 2, seed) - 0.5) * 2.8;
    const tile = new THREE.Mesh(crumpled(0.22 + hash(k, 4) * 0.16, 0.18 + hash(k, 5) * 0.12, 0.025, k + seed, 0.03), shield);
    put(tile, along, side, 0.0, hash(k, 6) * 3, [hash(k, 7) * 0.5 - 0.25, hash(k, 8) * 0.4 - 0.2]);
  }
  // loose cable ends torn out of the hull, foil shreds
  {
    const pts = [new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0.3, 0.04, 0.15), new THREE.Vector3(0.6, 0.02, 0.08)];
    for (let k = 0; k < 2; k++) { const c = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().add(new THREE.Vector3(0, k * 0.02, k * 0.05)))); put(new THREE.Mesh(new THREE.TubeGeometry(c, 8, 0.012, 4), rubber), -2.9, 1.5, 0, 1.4 + k * 0.1); }
    for (let k = 0; k < 4; k++) { const f = new THREE.Mesh(crumpled(0.35, 0.25, 0.01, k + 20, 0.05), foil); put(f, -2.2 - k * 2.1, (hash(k, 30) - 0.5) * 3.6, 0.02, hash(k, 31) * 3); }
  }
  // small fragments scattered round the impact
  for (let k = 0; k < 14; k++) {
    const a = hash(k, 40, seed) * Math.PI * 2, r = 2.8 + hash(k, 41, seed) * 3.5;
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.08 + hash(k, 42) * 0.14, 0.03, 0.06 + hash(k, 43) * 0.1), k % 3 ? hull : shield);
    put(f, Math.cos(a) * r - 1, Math.sin(a) * r, 0.015, hash(k, 44) * 3, [hash(k, 45) * 0.6, hash(k, 46) * 0.6]);
  }
  // the ploughed earth heaped along both sides of the furrow (the resource model's soil clods)
  for (let k = 0; k < 10; k++) {
    const along = -1.8 - k * 0.85, side = (k % 2 ? 1 : -1) * (1.15 + hash(k, 50) * 0.3);
    const u = meshesOf(unitOf(k % 3 ? 'soil' : 'topsoil', k % 3, k % 3).M.build());
    u.scale.set(2.2 + hash(k, 51), 1.4 + hash(k, 52) * 0.8, 2.2 + hash(k, 53)); put(u, along, side, -0.03, hash(k, 54) * 3);
  }
  // small pieces cast no shadow (their own merged meshes skip the shadow pass)
  root.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && (m.material === foil || m.material === rubber)) m.castShadow = false; });
  scene.add(root); scene.add(layer);
  mergeStatic(root, { name: 'debris' });
  root.userData.wreck = wreck;
  WRECKS.set(scene, wreck);
  return root;
}
