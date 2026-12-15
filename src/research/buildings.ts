// The PATH's machine (V9 1), registered in the factory's catalogue (registerBuilding) so it is placed, powered,
// targeted by raiders and inspected like every other building:
//   RESEARCH DESK  a work bench with the Pathfinder's avionics box on it (Blender models): it reads what the colony
//                  keeps in its stores, one item every few seconds: a TISSUE SAMPLE (20 RP for a species it has not
//                  read, else 2) or SURVEY NOTES (5 RP). Research Points buy the PATH's RP nodes (game.path.addRP).
// (V9 removes the v6 Research Station and Upgrader: pod upgrades are Field Bench jobs, research/upgrades.ts.)
import { registerBuilding } from '../factory/defs';
import type { MG } from '../factory/models';
import { L } from '../factory/tex';
import type { Game } from '../game/game';
import { resolve, anyG, have, pay } from './util';
import { loadGlb, cloneGlb } from '../models/glb';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { gbuf } from '../gfx/gbuf';
import { pixelArtSampling } from '../gfx/texSample';
import { GLB_MACHINES } from '../factory/glbMachines';

// ------------------------------------------------------------------ the lowpix models (src/research/art/*.json ->
// public/models/progression/*.glb, built with the user's lowpix tool), restyled into the game's lighting
const glb = new Map<string, Promise<THREE.Group | null>>();
function lowpix(name: string, dir = 'progression'): Promise<THREE.Group | null> {
  let p = glb.get(dir + '/' + name);
  if (!p) {
    p = new Promise((res) => new GLTFLoader().load(`${import.meta.env.BASE_URL ?? '/'}models/${dir}/${name}.glb`, (g) => {
      g.scene.traverse((n) => {
        const m = n as THREE.Mesh; if (!m.isMesh) return;
        const old = m.material as THREE.MeshStandardMaterial, map = old.map;
        if (map) { map.colorSpace = THREE.SRGBColorSpace; pixelArtSampling(map); }
        const mat = new THREE.MeshLambertMaterial({ map, side: old.side, alphaTest: 0.5 }); gbuf(mat, 1);
        m.material = mat; m.castShadow = true; m.receiveShadow = true;
      });
      res(g.scene as THREE.Group);
    }, undefined, (e) => { console.warn('progression model', name, e); res(null); }));
    glb.set(dir + '/' + name, p);
  }
  return p;
}
/** a building's lowpix body: footprint-wide, standing on its base, turned with the building */
function dress(b: any, name: string, scene: () => THREE.Object3D | null, dir = 'progression', top?: string) {
  void lowpix(name, dir).then(async (src) => {
    const sc = scene(); if (!src || !sc || b.dead) return;
    const root = src.clone(true), box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3());
    const k = (Math.min(b.fw ?? 3, b.fd ?? 3) * 0.98) / Math.max(size.x, size.z);
    const holder = new THREE.Group(); holder.add(root); root.scale.setScalar(k);
    const c = box.getCenter(new THREE.Vector3()); root.position.set(-c.x * k, -box.min.y * k, -c.z * k);
    holder.position.set(b.x, b.y ?? 0, b.z); holder.rotation.y = -((b.r ?? 0) & 3) * Math.PI / 2;
    holder.name = 'lowpix:' + name; sc.add(holder); b.__dress = holder;
    // a second Blender piece on the bench top (the Research Desk's reader: the Pathfinder's avionics box)
    if (top) { await loadGlb(top); const t = cloneGlb(top); if (t && !b.dead) { const tb = new THREE.Box3().setFromObject(t), ts = tb.getSize(new THREE.Vector3()); const tk = (Math.min(b.fw ?? 2, b.fd ?? 2) * 0.42) / Math.max(ts.x, ts.z, 0.01); t.scale.setScalar(tk); t.position.set(0.15, size.y * k - tb.min.y * tk, -0.1); holder.add(t); } }
  });
}
const undress = (b: any) => { b.__dress?.removeFromParent(); b.__dress = null; };

/** what the desk reads, in order: tissue first (the species it came from rides in path.sampleQueue), then notes */
const TISSUE = ['tissue_sample', 'specimen', 'tissue'];
const NOTES = ['report'];
const READ_S = 4;
export const deskState = (b: any): { t: number; last: string; lastN: number } => (b.desk ??= { t: 0, last: '', lastN: 0 });
export function registerProgressionBuildings(G: () => Game | null) {
  registerBuilding({
    kind: 'research_desk', name: 'Research Desk', cat: 'special', w: 2, d: 2, h: 1.6, power: 0, hp: 400,
    cost: resolve({ 'plank|planks|iron_plate': 8, 'iron_plate': 4, 'glass': 2 }),
    desc: 'Reads what the colony keeps: a tissue sample (20 RP for a new species, else 2) or survey notes (5 RP). Research Points buy the PATH board\'s RP nodes.',
    hooks: {
      model: (m: MG) => { m.box([0, 0.04, 0], [1.96, 0.08, 1.96], L.CONCRETE); },
      // art-bio: the desk is its own .glb (bio_research_desk, factory/glbMachines.ts); the lowpix dress only stands in without it
      placed: (b) => { if (!GLB_MACHINES[b.kind]) dress(b, 'sawbench', () => anyG(G()!)?.world?.scene ?? null, 'logistics', 'wreck_avionics'); },
      removed: (b) => undress(b),
      tick: (b, dt) => {
        const g = G(), P = g ? anyG(g)?.path : null, st = deskState(b);
        if (!g || !P?.has?.('research_desk')) { b.status = 'idle'; b.running = false; return; }
        st.t += dt;
        // (spare tissue only: the gene bank's samples wait in the stores for the Sequencer, and the desk read each one
        // in 4 s, long before the Sequencer's 40 s were up; no gene vial was ever made once a desk stood)
        const held = Number(anyG(g)?.beasts?.bank?.samples?.length ?? 0);
        const tissue = TISSUE.find((id) => have(g, id) > held), notes = NOTES.find((id) => have(g, id) > 0);
        b.status = tissue || notes ? 'working' : 'idle'; b.running = b.status === 'working';
        if (st.t < READ_S) return;
        st.t = 0;
        if (tissue && pay(g, { [tissue]: 1 })) { const sp = P.sampleQueue?.shift?.() ?? null; st.lastN = P.readItem('sample', sp); st.last = sp ? `Tissue: ${sp}` : 'Tissue sample'; }
        else if (notes && pay(g, { [notes]: 1 })) { st.lastN = P.readItem('notes'); st.last = 'Survey notes'; }
      },
      inspect: (b) => {
        const g = G(), P = g ? anyG(g)?.path : null, st = deskState(b);
        if (!P) return '';
        return `<div>Research Points <b>${Math.floor(P.rp)}</b>${st.last ? ` · last read: ${st.last} (+${st.lastN})` : ''}</div><div>Feeds on tissue samples and survey notes in the stores.</div>`;
      },
    },
  });
}
