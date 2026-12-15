// TEO'S CAMP: six years of living beside the wreck of the UNAA Pathfinder's cargo pod. MODELS v8: built as real
// salvage. The WRECK is a section of the cargo pod's pressure hull (skin with thickness, frames and stringers inside,
// the gold insulation quilt hanging out of the torn end, the bulkhead and its hatch wheel at the closed end, rivet
// rows, the faded UNAA orange band with rust running from its seams), half sunk and tilted, torn plates in the dirt.
// The LEAN-TO is two lashed branch poles and a ridge with a sagging, patched tent canvas pegged out on guy ropes, a
// hull plate propped as a windbreak. The FIRE is a ring of cleaved stones (the resource models), a teepee of real logs
// over an ember bed and ash, flames that flicker, a lashed tripod with a chain to the enamel pot. A sleeping bag and a
// rolled wool blanket under the canvas, a firewood stack, the seat log, a rain still (a funnel of hull sheet and a
// hose to the jerrycan), a salvaged pipe mast on guy wires with the dead dish and a rag, a cracked solar panel cabled
// to the radio. Every surface from the MATERIAL LIBRARY (hd 2); the hub's lowpix Poly Haven props (CC0) as before.
import * as THREE from 'three';
import { placeModel } from '../models/polyProps';
import { mergeStatic } from '../gfx/mergeStatic';
import { matMaterial } from '../gfx/mat';
import { gbuf, F_EMIT } from '../gfx/gbuf';
import { halos } from '../gfx/halo';
import { unitOf } from '../world/resources3d/piles';
import { meshesOf } from '../world/resources3d/mats';

export interface Camp { root: THREE.Group; fire: THREE.Vector3; seat: THREE.Vector3; bed: THREE.Vector3; update(dt: number, t: number): void; light: THREE.PointLight }
const V = THREE.Vector3;
const TAU = Math.PI * 2;
const hash = (a: number, b = 0, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

const MATS = new Map<string, THREE.Material>();
/** one shared library material per name + options (the camp folds into one mesh per material) */
function M(name: string, o: { side?: THREE.Side; color?: number; key?: string } = {}) {
  const k = name + '|' + (o.side ?? 0) + '|' + (o.color ?? '') + (o.key ?? '');
  let m = MATS.get(k);
  if (!m) MATS.set(k, (m = matMaterial(name, { hd: 2, side: o.side, color: o.color })));
  return m;
}
const glowMat = (color: number, k = 1.6) => gbuf(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) }), F_EMIT);

/** a round bar from a to b (r0 at a, r1 at b) */
function rod(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, mat: THREE.Material, seg = 6) {
  const d = new V().subVectors(b, a), L = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, L, seg, 1); g.translate(0, L / 2, 0);
  const m = new THREE.Mesh(g, mat); m.position.copy(a); m.quaternion.setFromUnitVectors(new V(0, 1, 0), d.normalize());
  return m;
}
/** a bent branch: a few tapered segments wandering off the straight line */
function branch(a: THREE.Vector3, b: THREE.Vector3, r: number, seed: number, mat: THREE.Material) {
  const g = new THREE.Group(), n = 3, pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().lerp(b, t); if (i > 0 && i < n) p.add(new V(hash(seed, i, 1) - 0.5, 0, hash(seed, i, 2) - 0.5).multiplyScalar(0.07)); pts.push(p); }
  for (let i = 0; i < n; i++) g.add(rod(pts[i], pts[i + 1], r * (1 - i * 0.12), r * (1 - (i + 1) * 0.12), mat, 7));
  // a sawn-off side twig
  const mid = pts[1].clone(); g.add(rod(mid, mid.clone().add(new V(0.12, 0.1, 0.05)), r * 0.5, r * 0.3, mat, 5));
  return g;
}
/** a lashing: a few turns of rope round a joint */
function lashing(p: THREE.Vector3, r: number, axis: THREE.Vector3, mat: THREE.Material) {
  const g = new THREE.Group();
  for (let k = 0; k < 3; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(r + 0.012, 0.011, 4, 10), mat); t.position.copy(p).addScaledVector(axis, (k - 1) * 0.026); t.quaternion.setFromUnitVectors(new V(0, 0, 1), axis); t.rotateX(0.25 * (k - 1)); g.add(t); }
  return g;
}
/** a resource model (stones, logs) as meshes */
function unit(id: string, v: number, s: number) { return meshesOf(unitOf(id, v, s).M.build()); }

export function buildCamp(ground: (x: number, z: number) => number, x: number, z: number, yaw: number): Camp {
  const root = new THREE.Group(); root.name = 'guide-camp';
  root.position.set(x, ground(x, z), z); root.rotation.y = yaw;
  const L = (lx: number, lz: number) => { const p = new V(lx, 0, lz).applyAxisAngle(new V(0, 1, 0), yaw); return ground(x + p.x, z + p.z) - root.position.y; };
  const add = (m: THREE.Object3D, lx: number, lz: number, ly = 0) => { m.position.set(lx, L(lx, lz) + ly, lz); root.add(m); m.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return m; };
  const put = (m: THREE.Object3D) => { root.add(m); m.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return m; };
  const at = (lx: number, ly: number, lz: number) => new V(lx, L(lx, lz) + ly, lz);
  const rope = M('zw_rope'), bark = M('q_bark'), poleWood = M('q_bark'), rust = M('metal_rusty'), sheet = M('metal_sheet', { side: THREE.DoubleSide });
  // ---- the trampled floor: an irregular patch of beaten dirt, a darker ash-scattered ring round the fire
  {
    const n = 40, sh = new THREE.Shape();
    for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, r = 4.0 + Math.sin(a * 3 + 1) * 0.35 + Math.sin(a * 7) * 0.18 + hash(i, 9) * 0.12; const px = Math.cos(a) * r, py = Math.sin(a) * r; if (i === 0) sh.moveTo(px, py); else sh.lineTo(px, py); }
    const floor = new THREE.Mesh(new THREE.ShapeGeometry(sh, 2), M('dirt'));
    floor.rotation.x = -Math.PI / 2; add(floor, 0.2, 0.2, 0.03); floor.castShadow = false;
  }
  // ---- the wreck: a section of the Pathfinder's cargo pod, half sunk, its end torn open
  {
    const wreck = new THREE.Group(), shell = new THREE.Group(), R = 1.5, LEN = 3.6, arc = Math.PI * 1.55, a0 = 0;
    wreck.add(shell); shell.rotation.z = Math.PI / 2;
    const tear = (y: number, a: number) => (y > LEN / 2 - 0.01 ? -(0.15 + hash(Math.round(a * 30), 3) * 0.45 + Math.sin(a * 5) * 0.12) : 0);
    // skin: outer (painted hull plate) and inner (the insulation quilt), the torn end jagged
    for (const [rr, mat] of [[R, M('panel_hull_white', { color: 0xc9c2b0, side: THREE.DoubleSide })]] as const) {
      const g = new THREE.CylinderGeometry(rr, rr, LEN, 30, 8, true, a0, arc), p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), a = Math.atan2(px, pz);
        const dent = 1 - Math.max(0, Math.sin(a * 2.3 + 1.1)) * 0.06 * (py / LEN + 0.5) - hash(Math.round(a * 8), Math.round(py * 3)) * 0.012;
        p.setXYZ(i, px * dent, py + tear(py, a), pz * dent);
      }
      g.computeVertexNormals();
      shell.add(new THREE.Mesh(g, mat));
    }
    // the cut edges of the skin (the long edges of the 1.55 pi arc): a thick lip
    for (const a of [a0, a0 + arc]) { const lip = new THREE.Mesh(new THREE.BoxGeometry(0.08, LEN * 0.92, 0.09), rust); lip.position.set(Math.sin(a) * (R - 0.035), -0.1, Math.cos(a) * (R - 0.035)); lip.rotation.y = a; shell.add(lip); }
    // the faded UNAA band and a second, thinner one; rust bleeding from the seams below them
    for (const [y, h, col] of [[0.7, 0.62, 0xd07a3a], [-0.3, 0.12, 0xd07a3a]] as const) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.006, R + 0.006, h, 30, 1, true, 0.25, 1.75), M('enamel_white', { color: col }));
      band.position.y = y; shell.add(band);
    }
    // frames (rings) and stringers inside
    for (const y of [-1.4, -0.5, 0.4, 1.25]) { const fg = new THREE.TorusGeometry(R - 0.1, 0.045, 5, 30, arc); fg.rotateX(-Math.PI / 2); fg.rotateY(a0 - Math.PI / 2); const fr = new THREE.Mesh(fg, rust); fr.position.y = y; shell.add(fr); }
    for (let k = 0; k < 7; k++) { const a = a0 + 0.2 + (k / 6) * (arc - 0.4), st = new THREE.Mesh(new THREE.BoxGeometry(0.05, LEN - 0.4, 0.09), rust); st.position.set(Math.sin(a) * (R - 0.14), -0.15, Math.cos(a) * (R - 0.14)); st.rotation.y = a; shell.add(st); }
    // rivet rows along the band edges and the frames (one merged geometry)
    { const geos: THREE.BufferGeometry[] = [];
      for (const y of [0.39, 1.01, -0.5, 0.4]) for (let k = 0; k < 26; k++) { const a = 0.27 + (k / 25) * 1.7, s = new THREE.SphereGeometry(0.018, 5, 3, 0, TAU, 0, Math.PI / 2); s.rotateX(Math.PI / 2); s.rotateY(a); s.translate(Math.sin(a) * (R + 0.004), y, Math.cos(a) * (R + 0.004)); geos.push(s); }
      import('three/examples/jsm/utils/BufferGeometryUtils.js').then(({ mergeGeometries }) => { const g = mergeGeometries(geos); if (g) { const rv = new THREE.Mesh(g, sheet); shell.add(rv); rv.castShadow = true; } }); }
    // the closed end: a bulkhead with a round hatch and its wheel
    { const bh = new THREE.Mesh(new THREE.CircleGeometry(R - 0.02, 30), rust); bh.position.y = -LEN / 2; bh.rotation.x = Math.PI / 2; shell.add(bh);
      const hf = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 6, 20), sheet); hf.position.y = -LEN / 2 - 0.03; hf.rotation.x = Math.PI / 2; shell.add(hf);
      const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 20), rust); hd.position.y = -LEN / 2 - 0.04; shell.add(hd);
      const wh = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 5, 16), rust); wh.position.y = -LEN / 2 - 0.11; wh.rotation.x = Math.PI / 2; shell.add(wh);
      for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 0.02), rust); sp.position.y = -LEN / 2 - 0.11; sp.rotation.y = (k / 3) * Math.PI; shell.add(sp); } }
    // insulation quilt and a cable loom spilling out of the torn end
    { const qg = new THREE.PlaneGeometry(0.9, 1.1, 4, 6), p = qg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const py = p.getY(i); p.setZ(i, Math.sin(py * 3 + p.getX(i) * 2) * 0.06 + (0.55 - py) * (0.55 - py) * 0.4); }
      qg.computeVertexNormals();
      const q = new THREE.Mesh(qg, M('foil_gold', { side: THREE.DoubleSide })); q.position.set(Math.sin(1.0) * 1.25, LEN / 2 - 0.1, Math.cos(1.0) * 1.25); q.rotation.set(-1.2, 1.0, 0.2); shell.add(q);
      for (let k = 0; k < 4; k++) { const a = 2.0 + k * 0.25, p0 = new V(Math.sin(a) * 1.3, LEN / 2 - 0.4, Math.cos(a) * 1.3), p1 = p0.clone().add(new V(0.1 * k - 0.1, 0.5 + k * 0.08, -0.15)); shell.add(rod(p0, p1, 0.022, 0.018, M('rubber_black'), 5)); } }
    wreck.rotation.set(0.12, 0.5, 0.18);
    add(wreck, -3.4, -2.6, -0.25);
    // torn plates in the dirt, bent
    for (let k = 0; k < 5; k++) {
      const g = new THREE.BoxGeometry(0.7 + hash(k, 1) * 0.6, 0.035, 0.5 + hash(k, 2) * 0.4, 4, 1, 3), p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin(p.getX(i) * 3 + k) * 0.05 * hash(k, 6));
      g.computeVertexNormals();
      const pl = new THREE.Mesh(g, k % 2 ? M('panel_hull_white', { color: 0xc9c2b0, side: THREE.DoubleSide }) : rust); pl.rotation.set(hash(k, 3) * 0.4 - 0.2, hash(k, 4) * 3, hash(k, 5) * 0.3); add(pl, -1.5 - k * 0.45, -3.8 + k * 0.55, 0.05);
    }
  }
  // ---- the lean-to: two lashed branch poles and a ridge; the patched canvas sags from it to pegs at the back
  {
    const p1 = at(1.7, 0, -1.4), p2 = at(-0.5, 0, -1.4), top1 = p1.clone().setY(p1.y + 1.92), top2 = p2.clone().setY(p2.y + 1.92);
    put(branch(p1, top1, 0.05, 1, bark)); put(branch(p2, top2, 0.05, 2, bark));
    put(rod(top1.clone().add(new V(0.25, -0.02, 0)), top2.clone().add(new V(-0.25, -0.02, 0)), 0.04, 0.035, bark, 7));
    put(lashing(top1.clone().add(new V(0, -0.04, 0)), 0.05, new V(1, 0, 0), rope)); put(lashing(top2.clone().add(new V(0, -0.04, 0)), 0.05, new V(1, 0, 0), rope));
    // canvas: from the ridge down and back to the ground, sagging between the poles, wrinkled
    const W = 2.6, D = 2.5, tg = new THREE.PlaneGeometry(W, D, 12, 10), tp = tg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tp.count; i++) {
      const u = tp.getX(i) / W + 0.5, v = tp.getY(i) / D + 0.5; // v = 1 at the ridge
      const sag = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.16 + Math.sin(u * 17 + v * 5) * 0.012 + Math.sin(u * 7 - v * 11) * 0.015;
      tp.setZ(i, -sag);
    }
    tg.computeVertexNormals();
    const tarp = new THREE.Mesh(tg, M('fabric_grey', { side: THREE.DoubleSide, color: 0xa4a070 }));
    const mid = top1.clone().lerp(top2, 0.5);
    tarp.position.set(mid.x, mid.y - 0.95, mid.z - 0.88); tarp.rotation.set(-Math.PI / 2 + 0.86, 0, 0); put(tarp);
    // a patch sewn over a tear, and the front flap tied up
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.5), M('q_wool_blanket')); patch.position.copy(tarp.position).add(new V(0.4, 0.12, 0.1)); patch.rotation.copy(tarp.rotation); patch.translateZ(0.01); put(patch);
    // guy ropes to pegs at the back corners and the ridge ends
    for (const [a, b] of [[top1.clone().add(new V(0.3, 0, 0)), at(2.6, 0.08, -0.6)], [top2.clone().add(new V(-0.3, 0, 0)), at(-1.4, 0.08, -0.6)], [at(1.85, 0.05, -2.95), at(2.3, 0.1, -3.4)], [at(-0.65, 0.05, -2.95), at(-1.1, 0.1, -3.4)]] as const) {
      put(rod(a, b, 0.008, 0.008, rope, 4));
      put(rod(b.clone().add(new V(0, -0.18, 0)), b.clone().add(new V(0, 0.05, 0)), 0.02, 0.014, poleWood, 5));
    }
    // a hull plate propped as a windbreak on the east side
    const wb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.2, 1.6), M('panel_hull_white', { color: 0xc9c2b0, side: THREE.DoubleSide })); wb.rotation.set(0, 0.2, -0.25); add(wb, 2.15, -2.2, 0.55);
    const wbr = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.4, 1.6), M('enamel_white', { color: 0xd07a3a })); wbr.rotation.copy(wb.rotation); add(wbr, 2.12, -2.2, 0.85);
  }
  // ---- the sleeping bag and the rolled blanket under the canvas, a pillow of folded clothes
  {
    const bg = new THREE.BoxGeometry(0.72, 0.13, 1.85, 6, 2, 12), p = bg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), k = 1 - Math.pow(Math.abs(px) / 0.36, 4) * 0.5; p.setY(i, py > 0 ? py * k + Math.sin(pz * 9) * 0.012 : py); p.setX(i, px * (1 - Math.max(0, pz - 0.6) * 0.15)); }
    bg.computeVertexNormals();
    const bag = new THREE.Mesh(bg, M('q_sleeping_bag')); bag.rotation.y = Math.PI / 2 + 0.06; add(bag, 0.6, -2.1, 0.07);
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.72, 12), M('q_wool_blanket')); roll.rotation.set(0, 0.06, Math.PI / 2); roll.rotation.order = 'YXZ'; roll.rotation.set(Math.PI / 2, Math.PI / 2 + 0.06, 0); add(roll, -0.4, -2.1, 0.16);
    for (const s of [-0.22, 0.22]) { const st = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.012, 4, 14), M('q_wool_blanket')); st.rotation.y = 0.06; add(st, -0.4, -2.1 + s, 0.16); }
  }
  // ---- the fire: a ring of cleaved stones, a teepee of logs on an ember bed with ash, flickering flames, the tripod
  const fire = new V(1.4, 0, 1.1);
  {
    const ash = new THREE.Mesh(new THREE.CircleGeometry(0.62, 16), M('q_ash')); ash.rotation.x = -Math.PI / 2; add(ash, fire.x, fire.z, 0.035); ash.castShadow = false;
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * TAU + hash(k, 7) * 0.2, s = unit(k % 4 === 3 ? 'rock_basalt' : 'rock_granite', k % 4, k % 3), sc = 1.0 + hash(k, 8) * 0.45;
      s.scale.setScalar(sc); s.rotation.y = hash(k, 9) * TAU; add(s, fire.x + Math.cos(a) * 0.56, fire.z + Math.sin(a) * 0.56, 0.0);
    }
    for (let k = 0; k < 5; k++) {
      const lg = unit('wood', k % 4, k % 3), a = (k / 5) * TAU + 0.3;
      // a teepee: the foot of each log out on the ash, its head leaning in over the coals
      lg.scale.setScalar(0.6); lg.position.y = -0.075; const hold = new THREE.Group(); hold.add(lg);
      const lo = at(fire.x + Math.cos(a) * 0.36, 0.06, fire.z + Math.sin(a) * 0.36), hi = at(fire.x + Math.cos(a) * 0.05, 0.4, fire.z + Math.sin(a) * 0.05);
      hold.quaternion.setFromUnitVectors(new V(1, 0, 0), hi.clone().sub(lo).normalize()); hold.position.copy(lo).lerp(hi, 0.5); put(hold);
    }
    const coals = new THREE.Mesh(new THREE.CircleGeometry(0.3, 10), glowMat(0xff5018, 1.4)); coals.rotation.x = -Math.PI / 2; add(coals, fire.x, fire.z, 0.045); coals.castShadow = false;
    // the tripod: three sticks lashed at the top, a chain to the pot
    const apex = at(fire.x, 1.28, fire.z);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.4, foot = at(fire.x + Math.cos(a) * 0.62, 0, fire.z + Math.sin(a) * 0.62); put(branch(foot, apex.clone().add(new V(Math.cos(a) * 0.05, 0.08, Math.sin(a) * 0.05)), 0.022, 10 + k, bark)); }
    put(lashing(apex, 0.04, new V(0, 1, 0), rope));
    for (let k = 0; k < 6; k++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 4, 8), rust); l.position.set(apex.x, apex.y - 0.06 - k * 0.04, apex.z); l.rotation.y = k * Math.PI / 2; root.add(l); }
  }
  const flames: THREE.Mesh[] = [];
  const flameM = [glowMat(0xffa030, 2.2), glowMat(0xffd070, 2.6), glowMat(0xff6020, 1.8)];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.ConeGeometry(0.09 + (k % 3) * 0.04, 0.42 + (k % 2) * 0.18, 6, 3), p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 9 + k) * 0.025); p.setZ(i, p.getZ(i) + Math.cos(y * 7 + k) * 0.02); }
    const f = new THREE.Mesh(g, flameM[k % 3]); f.castShadow = false; root.add(f);
    f.position.set(fire.x + Math.cos(k * 2.4) * (k ? 0.13 : 0), L(fire.x, fire.z) + 0.3, fire.z + Math.sin(k * 2.4) * (k ? 0.13 : 0)); flames.push(f);
  }
  const embers = flames[0];
  placeModel(root, 'pot_enamel_01', { x: fire.x, y: L(fire.x, fire.z) + 0.62, z: fire.z, s: 0.9 });
  // the fire's light: a warm pool on the ground, the seat and the camp's things round it, flickering with the flames
  const light = new THREE.PointLight(0xff9440, 8, 12, 1.5); light.position.set(fire.x, L(fire.x, fire.z) + 0.6, fire.z); root.add(light);
  halos.add(light);
  // ---- the seat: a log by the fire facing the pod side; a firewood stack against the wreck
  const seatLog = unit('wood', 1, 2); seatLog.scale.set(1.25, 1.35, 1.35); seatLog.rotation.y = 0.4; add(seatLog, fire.x - 0.15, fire.z - 0.95, 0);
  const seat = new V(fire.x - 0.15, 0, fire.z - 0.85);
  for (let k = 0; k < 7; k++) { const lg = unit('wood', k % 4, (k + 1) % 3), row = k < 4 ? 0 : k < 6 ? 1 : 2, i = k < 4 ? k : k < 6 ? k - 4 : 0; lg.scale.setScalar(0.85); lg.rotation.y = Math.PI / 2 + 0.25; add(lg, -2.3 + (i - (row === 0 ? 1.5 : row === 1 ? 0.5 : 0)) * 0.21 + row * 0.02, -0.9 + (i - 1) * 0.05, row * 0.19); }
  // ---- stores: crates, cans, the radio, the rain still, boots by the bed
  placeModel(root, 'old_military_crate', { x: -0.9, y: L(-0.9, 0.3), z: 0.3, ry: 0.4, s: 1 });
  placeModel(root, 'vintage_radio_transceiver', { x: -0.9, y: L(-0.9, 0.3) + 0.42, z: 0.3, ry: 0.9, s: 0.8 });
  placeModel(root, 'metal_jerrycan', { x: -1.5, y: L(-1.5, 1.2), z: 1.2, ry: -0.6, s: 1 });
  placeModel(root, 'russian_food_cans_01', { x: 0.4, y: L(0.4, 1.7), z: 1.7, ry: 0.3, s: 1 });
  placeModel(root, 'propane_tank', { x: 2.5, y: L(2.5, -1.2), z: -1.2, ry: 0.2, s: 0.9 });
  placeModel(root, 'rubber_boots', { x: 1.5, y: L(1.5, -2.6), z: -2.6, ry: 1.2, s: 1 });
  placeModel(root, 'cardboard_box_01', { x: -1.7, y: L(-1.7, -0.6), z: -0.6, ry: 0.8, s: 0.9 });
  placeModel(root, 'tea_set_01', { x: 2.2, y: L(2.2, 0.6), z: 0.6, ry: -0.5, s: 0.8 });
  placeModel(root, 'metal_toolbox', { x: -0.2, y: L(-0.2, 1.9), z: 1.9, ry: 1.9, s: 1 });
  // the rain still: a funnel of hull sheet on three legs, a hose down into the jerrycan
  {
    const fg = new THREE.ConeGeometry(0.42, 0.36, 14, 1, true); fg.rotateX(Math.PI);
    const funnel = new THREE.Mesh(fg, M('metal_sheet', { side: THREE.DoubleSide })); add(funnel, -1.5, 1.2, 1.0);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.015, 4, 20), rust); rim.rotation.x = Math.PI / 2; add(rim, -1.5, 1.2, 1.18);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; put(rod(at(-1.5 + Math.cos(a) * 0.5, 0, 1.2 + Math.sin(a) * 0.5), at(-1.5 + Math.cos(a) * 0.34, 1.12, 1.2 + Math.sin(a) * 0.34), 0.015, 0.015, sheet, 5)); }
    put(rod(at(-1.5, 0.82, 1.2), at(-1.52, 0.5, 1.22), 0.018, 0.018, M('rubber_black'), 6));
  }
  // ---- a salvaged pipe mast on guy wires with the dead dish, a rag; a cracked solar panel cabled to the radio
  const mastBase = at(-2.6, 0, 0.9), mastTop = mastBase.clone().setY(mastBase.y + 3.4);
  put(rod(mastBase, mastTop, 0.06, 0.04, rust, 8));
  put(rod(mastBase.clone().add(new V(0, 1.1, 0)), mastBase.clone().add(new V(0, 1.4, 0)), 0.075, 0.075, sheet, 8));
  for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.5, peg = at(-2.6 + Math.cos(a) * 1.5, 0.05, 0.9 + Math.sin(a) * 1.5); put(rod(mastTop.clone().add(new V(0, -0.3, 0)), peg, 0.006, 0.006, M('rubber_black'), 3)); put(rod(peg.clone().add(new V(0, -0.15, 0)), peg.clone().add(new V(0, 0.08, 0)), 0.02, 0.015, poleWood, 5)); }
  {
    const dish = new THREE.Group();
    const prof: THREE.Vector2[] = []; for (let i = 0; i <= 8; i++) { const r = (i / 8) * 0.5; prof.push(new THREE.Vector2(r, r * r * 0.9)); }
    const dg = new THREE.LatheGeometry(prof, 18); dish.add(new THREE.Mesh(dg, M('metal_sheet', { side: THREE.DoubleSide })));
    const drim = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.018, 4, 22), rust); drim.rotation.x = Math.PI / 2; drim.position.y = 0.225; dish.add(drim);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; dish.add(rod(new V(Math.cos(a) * 0.45, 0.2, Math.sin(a) * 0.45), new V(0, 0.48, 0), 0.008, 0.008, sheet, 4)); }
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.1, 8), sheet); horn.position.y = 0.5; dish.add(horn);
    dish.rotation.set(2.1, 0.3, 0); add(dish, -2.42, 0.9, 3.05);
  }
  const rag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.32, 4, 2), M('fabric_red', { side: THREE.DoubleSide })); add(rag, -2.35, 0.9, 3.0);
  {
    const panel = new THREE.Group();
    const fr = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.6), rust); panel.add(fr);
    const cells = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.012, 0.54), M('metal_anodised_blue')); cells.position.y = 0.024; panel.add(cells);
    panel.add(rod(new V(-0.3, -0.02, 0.25), new V(-0.3, -0.42, 0.55), 0.015, 0.015, sheet, 5)); panel.add(rod(new V(0.3, -0.02, 0.25), new V(0.3, -0.42, 0.55), 0.015, 0.015, sheet, 5));
    panel.rotation.set(-0.85, 0.7, 0); add(panel, -1.7, 0.75, 0.45);
    // the cable along the ground to the radio
    const c0 = at(-1.55, 0.04, 0.65), c1 = at(-1.2, 0.03, 0.45), c2 = at(-0.95, 0.45, 0.36);
    put(rod(c0, c1, 0.012, 0.012, M('rubber_black'), 5)); put(rod(c1, c2, 0.012, 0.012, M('rubber_black'), 5));
  }
  // POLISH v8: the camp's still parts fold into one mesh per material (the flames, the coals, the rag in the wind and the
  // fire light stay); the props loading from their .glb files fold in as they arrive
  // small and flat things cast no shadow: their merged meshes skip the shadow pass (budget)
  const noShadow = new Set<THREE.Material>([rope, M('q_ash'), M('rubber_black'), M('enamel_white', { color: 0xd07a3a }), M('foil_gold', { side: THREE.DoubleSide }), M('metal_anodised_blue')]);
  root.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && noShadow.has(m.material as THREE.Material)) m.castShadow = false; });
  rag.castShadow = false;
  const moving = new Set<THREE.Object3D>([...flames, rag, light]);
  const fold = () => { mergeStatic(root, { keep: (o) => moving.has(o), name: 'camp' }); };
  setTimeout(fold, 0); for (const ms of [2500, 7000, 16000]) setTimeout(fold, ms);
  void embers;
  return {
    root, fire, seat, bed: new V(0.6, 0, -2.1), light,
    update(dt, t) {
      flames.forEach((f, k) => { const s = 0.75 + Math.sin(t * (9 + k * 2.3) + k) * 0.2 + Math.sin(t * 23 + k * 5) * 0.08; f.scale.set(s * 0.9, s * (1.1 + Math.sin(t * 6 + k) * 0.25), s * 0.9); f.rotation.y = t * (1 + k * 0.3); });
      light.intensity = 7.5 + Math.sin(t * 11) * 0.9 + Math.sin(t * 27) * 0.6 + Math.sin(t * 2.3 + Math.sin(t * 0.7) * 2) * 0.7;
      light.position.x = fire.x + Math.sin(t * 13) * 0.04; light.position.z = fire.z + Math.cos(t * 9.7) * 0.04;
      rag.rotation.y = Math.sin(t * 2.1) * 0.35; rag.rotation.x = Math.sin(t * 3.3) * 0.12;
      void dt;
    },
  };
}
