// UNIT 07's Blender parts (tools/blender/models/unit07_arm.py, unit07_drones.py) dressed onto the code-built rigs: the
// manipulator arm keeps its joints, IK and rams (arms.ts) and only its looks change; a scout or carrier drone keeps
// its flight code (drones.ts) and swaps its stand-in for the model, props spinning on their part nodes.
//   dressArm(arm, rams, reskin)   the manipulator: GLB parts on the turret / shoulder / elbow / wrist / head / fingers,
//                                 the rams' barrels and rods; the code-built meshes hide. Loads the model if it has to
//                                 and then re-skins the arm (reskin: the caller's rigidSkin call)
//   dressHead(arm, kind, reskin)  the drill / welder / grabber / gravity arms: the scrap-built tool head (tool_diy.py)
//   unit07Drone(kind, s, flag)    a scout's or carrier's model (null: no model for that kind): { model, hook, fans }
import * as THREE from 'three';
import { glbInfo, glbReady, loadGlb, type GlbAsset } from '../models/glb';
import { gbuf, type GFlag } from '../gfx/gbuf';
import { unskin } from '../gfx/rigidSkin';

const ARM = 'unit07_arm';
const DRONE: Record<string, string> = { scout: 'unit07_survey', carrier: 'unit07_hauler' };
for (const n of [ARM, ...Object.values(DRONE)]) if (glbInfo(n)) void loadGlb(n);

const _m = new THREE.Matrix4();
/** a float copy of a mesh's (quantized) geometry with its transform relative to `node` baked in: rigidSkin and
 *  merging want plain float attributes */
function bake(me: THREE.Mesh, node: THREE.Object3D): THREE.BufferGeometry {
  const src = me.geometry, g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) {
    const a = src.getAttribute(k) as THREE.BufferAttribute | undefined;
    if (!a) continue;
    const n = a.itemSize, out = new Float32Array(a.count * n);
    for (let i = 0; i < a.count; i++) {
      out[i * n] = a.getX(i); if (n > 1) out[i * n + 1] = a.getY(i); if (n > 2) out[i * n + 2] = a.getZ(i);
    }
    g.setAttribute(k, new THREE.BufferAttribute(out, n));
  }
  if (src.index) g.setIndex(src.index.clone());
  node.updateWorldMatrix(true, true);
  g.applyMatrix4(_m.copy(node.matrixWorld).invert().multiply(me.matrixWorld));
  g.computeBoundingSphere();
  return g;
}
/** the meshes of a part node, baked about the node (its pivot) */
function partMeshes(a: GlbAsset, name: string): THREE.Mesh[] {
  const node = a.scene.getObjectByName(name);
  if (!node) return [];
  const out: THREE.Mesh[] = [], nodes = glbInfo(a.name)?.nodes ?? {};
  const walk = (o: THREE.Object3D) => {
    for (const c of o.children) {
      // a nested part or anchor node is not this part's (the body holds every part)
      if (c.name && nodes[c.name]) continue;
      const me = c as THREE.Mesh;
      if (me.isMesh) { const m = new THREE.Mesh(bake(me, node), me.material); m.castShadow = me.castShadow; m.receiveShadow = true; m.userData.glb = name; out.push(m); }
      walk(c);
    }
  };
  walk(node);
  return out;
}

// ------------------------------------------------------------------ the manipulator arm
interface ArmRig { root: THREE.Group; turret: THREE.Group; shoulder: THREE.Group; elbow: THREE.Group; wrist: THREE.Group; head: THREE.Group; fingers: THREE.Group[] }
interface RamRig { barrel: THREE.Mesh; rod: THREE.Mesh }

function dress(arm: ArmRig, rams: RamRig[], a: GlbAsset) {
  const joints = new Set<THREE.Object3D>([arm.turret, arm.shoulder, arm.elbow, arm.wrist, arm.head, ...arm.fingers]);
  const ramMeshes = new Set<THREE.Object3D>(rams.flatMap((r) => [r.barrel, r.rod]));
  const put: [THREE.Object3D, string][] = [[arm.root, 'body'], [arm.turret, 'turret'], [arm.shoulder, 'upper'], [arm.elbow, 'fore'], [arm.wrist, 'wrist'], [arm.head, 'palm'], ...arm.fingers.map((f) => [f, 'finger'] as [THREE.Object3D, string])];
  for (const [g, name] of put) {
    const ms = partMeshes(a, name);
    if (!ms.length) continue;
    // the code-built looks of this joint hide (its child joints and the rams stay)
    for (const c of g.children) if (!joints.has(c) && !ramMeshes.has(c) && !c.userData.glb && !(c as THREE.SkinnedMesh).isSkinnedMesh) c.visible = false;
    for (const m of ms) g.add(m);
  }
  // the rams: one metre up +y from their node, stretched between their lugs each frame (arms.ts Ram)
  rams.forEach((r, i) => {
    const k = i === 0 ? 's' : 'e';
    const b = partMeshes(a, `ram_${k}_barrel`)[0], d = partMeshes(a, `ram_${k}_rod`)[0];
    if (b) { r.barrel.geometry = b.geometry; r.barrel.material = b.material; }
    if (d) { r.rod.geometry = d.geometry; r.rod.material = d.material; }
  });
}

/** dress a manipulator in the Blender model (now if it has loaded, else when it does, re-skinning the arm) */
export function dressArm(arm: ArmRig, rams: RamRig[], reskin: () => void) {
  if (!glbInfo(ARM)) return;
  const a = glbReady(ARM);
  if (a) { dress(arm, rams, a); return; }
  void loadGlb(ARM).then((b) => {
    if (!b || !arm.root.parent) return;
    unskin(arm.root);
    dress(arm, rams, b);
    reskin();
  });
}

// ------------------------------------------------------------------ the other arms' tool heads
/** V9 4.2: the drill, welder, grabber and gravity arms wear the scrap-built tool heads (tools/blender/models/tool_diy.py,
 *  built along +x from the flange) on their code-built booms: the flange on the head, the tool along the head's +z,
 *  scaled so the welder's nozzle sits at the arm's tip() (tilt turns its bent neck onto the axis; the drill's tooth
 *  reaches a little past the bit's working point, into the rock); the drill's auger goes on the arm's spinning bit group */
const HEAD: Record<string, { glb: string; tip?: number; scale?: number; tilt?: number; spin?: string }> = {
  drill: { glb: 'tool_drill', scale: 1, spin: 'bit' }, welder: { glb: 'tool_weld', tip: 0.95, tilt: 0.26 },
  grabber: { glb: 'tool_grab', scale: 0.9 }, gravity: { glb: 'tool_lift', scale: 1.3 },
};
for (const h of Object.values(HEAD)) if (glbInfo(h.glb)) void loadGlb(h.glb);
interface HeadRig { root: THREE.Group; head: THREE.Group; bit: THREE.Group | null }
function dressHeadNow(arm: HeadRig, kind: string, a: GlbAsset) {
  const h = HEAD[kind]; if (!h || arm.head.getObjectByName('v9:' + h.glb)) return;
  const frame = () => { const g = new THREE.Group(); g.rotation.set(0, -Math.PI / 2, 0); const t = new THREE.Group(); t.rotation.z = h.tilt ?? 0; g.add(t); return [g, t] as const; };
  const [hold, tilt] = frame(); hold.name = 'v9:' + h.glb;
  const parts = Object.keys(glbInfo(h.glb)?.nodes ?? {}).filter((n) => glbInfo(h.glb)!.nodes[n].kind === 'part');
  const spinHold = h.spin && arm.bit ? frame() : null;
  for (const p of ['body', ...parts]) {
    const node = a.scene.getObjectByName(p), g = new THREE.Group();
    if (node && p !== 'body') { node.updateWorldMatrix(true, false); g.position.setFromMatrixPosition(node.matrixWorld); }
    for (const m of partMeshes(a, p)) g.add(m);
    (spinHold && p === h.spin ? spinHold[1] : tilt).add(g);
  }
  // scaled so the working end (the farthest point along the tool) lands at the tip
  tilt.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(tilt);
  if (spinHold) { spinHold[1].updateMatrixWorld(true); box.union(new THREE.Box3().setFromObject(spinHold[1])); }
  const k = h.scale ?? (h.tip ?? 1) / Math.max(0.1, box.max.x);
  hold.scale.setScalar(k);
  // the code-built head hides (the bit group stays: it carries the auger now)
  for (const c of arm.head.children) if (c !== arm.bit && !c.userData.glb) c.visible = false;
  arm.head.add(hold);
  if (spinHold && arm.bit) { for (const c of arm.bit.children) c.visible = false; spinHold[0].scale.setScalar(k); arm.bit.add(spinHold[0]); }
}
/** dress a drill / welder / grabber / gravity arm's head in its scrap-built tool (now if loaded, else when it loads,
 *  re-skinning the arm) */
export function dressHead(arm: HeadRig, kind: string, reskin: () => void) {
  const h = HEAD[kind]; if (!h || !glbInfo(h.glb)) return;
  const a = glbReady(h.glb);
  if (a) { dressHeadNow(arm, kind, a); return; }
  void loadGlb(h.glb).then((b) => {
    if (!b || !arm.root.parent) return;
    unskin(arm.root);
    dressHeadNow(arm, kind, b);
    reskin();
  });
}

// ------------------------------------------------------------------ the drones
/** a drone's model: the hull (scaled to the drone), the hook block to hang on its winch group, the props to spin
 *  (about y) */
export function unit07Drone(kind: string, s: number, flag: GFlag): Promise<{ model: THREE.Group; hook: THREE.Group | null; fans: THREE.Object3D[] } | null> | null {
  const name = DRONE[kind];
  if (!name || !glbInfo(name)) return null;
  return loadGlb(name).then((a) => {
    if (!a) return null;
    const mats = new Map<THREE.Material, THREE.Material>();
    // its own lit materials so the drone's G-buffer flag (selection) is its own
    const own = (m: THREE.Material) => {
      let c = mats.get(m);
      if (!c) {
        const src = m as THREE.MeshLambertMaterial;
        c = src.isMeshLambertMaterial && !src.transparent ? gbuf(new THREE.MeshLambertMaterial({ map: src.map }), flag) : m;
        if (c !== m) { c.name = m.name; c.userData.gloss = m.userData.gloss; }
        mats.set(m, c);
      }
      return c;
    };
    const model = new THREE.Group(); model.name = 'v9:' + name; model.scale.setScalar(s);
    const parts = Object.keys(glbInfo(name)?.nodes ?? {}).filter((n) => glbInfo(name)!.nodes[n].kind === 'part');
    const fans: THREE.Object3D[] = [];
    let hook: THREE.Group | null = null;
    for (const p of ['body', ...parts]) {
      const node = a.scene.getObjectByName(p);
      const ms = partMeshes(a, p);
      for (const m of ms) m.material = own(m.material as THREE.Material);
      if (p === 'hook') {
        // the hook hangs from the drone's hook group (drones.ts lowers it on the winch): about its own pivot
        hook = new THREE.Group(); hook.name = 'v9:hook'; hook.scale.setScalar(s);
        for (const m of ms) hook.add(m);
        continue;
      }
      const g = new THREE.Group(); g.name = p;
      if (node && p !== 'body') { node.updateWorldMatrix(true, false); g.position.setFromMatrixPosition(node.matrixWorld); }
      for (const m of ms) g.add(m);
      model.add(g);
      if (p.startsWith('rotor')) fans.push(g);
    }
    model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = true; });
    return { model, hook, fans };
  });
}
