// Dev contact sheet for the EXTANT creatures (/extant-zoo.html): every cell its own camera on one sloped valley floor,
// straight to the screen under studio sun and sky. Cells: a standing 3/4 look, the walk and the run on the slope (feet
// planted by IK), acts (roar, bite), a ragdoll flinch, a torn carcass, and a hybrid (or the young and the old).
//   ?sp=rhakka   &mix=vireth (the hybrid's donor; same family)   &t=3.2 seconds simulated before the capture
//   &cells=look,walk,run,roar,bite,hit,torn,hybrid   &live=1 keeps animating after the capture   &seed=4
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { CreatureBody, Gait } from '../body';
import { baseGenome } from '../sim/genome';
import { SPECIES } from '../sim/species';
import { loadRapier } from '../../physics/rapier';
import { createBody } from './index';
import { ROSTER } from './roster.gen';

const Q = new URLSearchParams(location.search);
const SP = Q.get('sp') ?? 'rhakka', MIX = Q.get('mix'), T = Number(Q.get('t') ?? 3.2), LIVE = Q.get('live') === '1', SEED = Number(Q.get('seed') ?? 4);
const NAMES = (Q.get('cells') ?? 'look,walk,run,roar,bite,hit,torn,hybrid').split(',');
const sp = SPECIES[SP], rec = ROSTER[SP];
const ground = (x: number, z: number) => 0.14 * x + 0.22 * Math.sin(x * 0.45 + z * 0.3) * Math.cos(z * 0.21) + 0.08 * Math.sin(x * 1.3 - z * 0.9);
const water = () => -100;

const cv = document.getElementById('c') as HTMLCanvasElement;
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
R.setPixelRatio(1); R.setSize(innerWidth, innerHeight);
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9c0d2);
scene.fog = new THREE.Fog(0xa9c0d2, 60, 220);
const pm = new THREE.PMREMGenerator(R);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;
scene.add(new THREE.HemisphereLight(0xcfe2ff, 0x6b5b42, 0.9));
const sun = new THREE.DirectionalLight(0xfff0dc, 2.8);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
// the valley floor
{
  const D = Math.max(160, 8 * Math.max(8, sp.length * 4) + 60);
  const g = new THREE.PlaneGeometry(400, D, 400, Math.min(240, Math.round(D))); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + 140, z = p.getZ(i) + D / 2 - 40;
    p.setXYZ(i, x, ground(x, z), z);
    const n = 0.5 + 0.5 * Math.sin(x * 2.1 + Math.sin(z * 1.7) * 2) * Math.cos(z * 1.3 - x * 0.4);
    c.setRGB(0.36 + 0.08 * n, 0.33 + 0.07 * n, 0.22 + 0.04 * n, THREE.SRGBColorSpace); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  m.receiveShadow = true; scene.add(m);
}

interface Cell {
  name: string; label: string; body: CreatureBody | null; extra: CreatureBody[]; pos: THREE.Vector3; vel: THREE.Vector3; face: number; gait: Gait;
  cam: THREE.PerspectiveCamera; yaw: number; pitch: number; dist: number; look: THREE.Vector3 | null; ev: { t: number; f: (c: Cell) => void; done?: boolean }[];
}
const cells: Cell[] = [];
const len = sp.length, hip = rec ? rec.hip * len / rec.length : len * 0.3;
const lane = (i: number) => i * Math.max(8, len * 4);

async function make(i: number, name: string): Promise<Cell> {
  const c: Cell = { name, label: name, body: null, extra: [], pos: new THREE.Vector3(10, 0, lane(i)), vel: new THREE.Vector3(), face: 0.7, gait: 'walk', cam: new THREE.PerspectiveCamera(30, 1, 0.1, 500), yaw: 0.9, pitch: 0.18, dist: len * 2.45 + 1.5, look: null, ev: [] };
  const g = baseGenome(SP, SEED + i);
  const add = async (gen: Record<string, number | string>, age: number, dx = 0) => {
    const b = await createBody(SP, gen); b.setAge(age); b.root.position.set(c.pos.x + dx, ground(c.pos.x + dx, c.pos.z), c.pos.z); b.root.rotation.y = c.face; scene.add(b.root); return b;
  };
  const spd = sp.speed;
  switch (name) {
    case 'look': c.label = `${sp.name}: standing`; break;
    case 'walk': c.label = 'walk on the slope'; c.face = Math.PI / 2; c.vel.set(spd.walk, 0, 0); c.yaw = 0.15; c.pitch = 0.06; c.pos.x = 10 - spd.walk * T; break;
    case 'run': c.label = 'run'; c.face = Math.PI / 2; c.gait = 'run'; c.vel.set(spd.run, 0, 0); c.yaw = -0.2; c.pitch = 0.1; c.pos.x = 10 - spd.run * T; c.dist *= 1.15; break;
    case 'roar': c.label = 'act: roar'; c.yaw = 0.55; c.face = 0.2; c.ev.push({ t: T - 1.25, f: (k) => void k.body!.act('roar') }); break;
    case 'bite': c.label = 'act: bite'; c.yaw = 1.35; c.face = 0.1; c.pitch = 0.08; c.ev.push({ t: T - 0.27, f: (k) => void k.body!.act('bite') }); break;
    case 'hit': c.label = 'hit: active ragdoll'; c.yaw = 1.2; c.face = -0.2; c.ev.push({ t: T - 0.16, f: (k) => {
      const s = k.body!.socket('chest')!, p = s.getWorldPosition(new THREE.Vector3());
      k.body!.hit(p, new THREE.Vector3(1, 0.25, 0.2).normalize().multiplyScalar(Math.cbrt(k.body!.mass) * 2), 'torso');
    } }); break;
    case 'torn': c.label = 'dead, torn'; c.yaw = 2.2; c.pitch = 0.45; c.ev.push({ t: 0.2, f: (k) => k.body!.die() }, { t: T - 0.4, f: (k) => {
      const b = k.body!; let n = 0;
      for (const r of ['torso', 'torso', 'torso', 'neck', 'legHL', 'tail', 'torso', 'torso']) {
        const o = b.tear(r); if (!o) continue;
        const a = n++ * 0.9, d = len * 0.35;
        o.position.set(k.pos.x + Math.cos(a) * d, 0, k.pos.z + Math.sin(a) * d - len * 0.25);
        o.position.y = ground(o.position.x, o.position.z) + 0.05;
        scene.add(o);
      }
    } }); break;
    case 'hybrid': {
      if (MIX && ROSTER[MIX]) {
        c.label = `hybrid ${SP} × ${MIX}`;
        const h = { ...g, slot_head: MIX, slot_tail: MIX, slot_cover: MIX, hybrid: `${SP}×${MIX}` };
        c.body = await add(h, 0.6);
      } else {
        c.label = 'young (0.1) and old (0.97)'; c.dist *= 1.3; c.yaw = 0.7;
        c.body = await add(g, 0.1, -len * 0.35);
        c.extra.push(await add(baseGenome(SP, SEED + 20), 0.97, len * 0.35));
      }
      break;
    }
  }
  c.body ??= await add(g, 0.55);
  return c;
}

const labels: HTMLDivElement[] = [];
function layout() {
  const n = cells.length, cols = Math.min(4, n), rows = Math.ceil(n / cols), W = innerWidth, H = innerHeight;
  return cells.map((c, i) => {
    const w = Math.floor(W / cols), h = Math.floor(H / rows), x = (i % cols) * w, y = Math.floor(i / cols) * h;
    c.cam.aspect = w / h; c.cam.updateProjectionMatrix();
    const L = labels[i] ?? (labels[i] = document.body.appendChild(document.createElement('div')));
    L.textContent = c.label;
    Object.assign(L.style, { position: 'fixed', left: x + 6 + 'px', top: y + 4 + 'px', font: '12px monospace', color: '#132', textShadow: '0 0 3px #fff' });
    return { x, y: H - y - h, w, h };
  });
}

let t = 0;
const _p = new THREE.Vector3();
function step(dt: number) {
  t += dt;
  for (const c of cells) {
    for (const e of c.ev) if (!e.done && t >= e.t) { e.done = true; e.f(c); }
    c.pos.addScaledVector(c.vel, dt);
    for (const b of [c.body!, ...c.extra]) {
      const off = b === c.body ? 0 : 0;
      b.root.position.x = c.pos.x + (b.root.userData.dx ?? off); b.root.position.z = c.pos.z;
      b.drive(dt, { vel: c.vel, face: c.face, gait: c.gait, ground, water, lookAt: c.look });
    }
  }
}
function render() {
  const vp = layout();
  R.setScissorTest(true);
  cells.forEach((c, i) => {
    const b = c.body!;
    _p.set(c.pos.x, ground(c.pos.x, c.pos.z) + hip * 0.75, c.pos.z);
    const yaw = c.yaw + (LIVE ? t * 0.0 : 0), d = c.dist;
    c.cam.position.set(_p.x + Math.sin(yaw) * Math.cos(c.pitch) * d, _p.y + Math.sin(c.pitch) * d, _p.z + Math.cos(yaw) * Math.cos(c.pitch) * d);
    c.cam.position.y = Math.max(c.cam.position.y, ground(c.cam.position.x, c.cam.position.z) + Math.max(0.4, hip * 0.4));
    c.cam.lookAt(_p);
    sun.position.set(_p.x + 30, _p.y + 50, _p.z + 20); sun.target.position.copy(_p);
    const sc = sun.shadow.camera as THREE.OrthographicCamera, e = len * 1.6 + 2;
    sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 1; sc.far = 140; sc.updateProjectionMatrix();
    void b;
    const v = vp[i];
    R.setViewport(v.x, v.y, v.w, v.h); R.setScissor(v.x, v.y, v.w, v.h);
    R.render(scene, c.cam);
  });
}

(async () => {
  await loadRapier().catch(() => null);
  for (let i = 0; i < NAMES.length; i++) cells.push(await make(i, NAMES[i]));
  for (const c of cells) if (c.extra.length) { c.body!.root.userData.dx = -len * 0.35; c.extra[0].root.userData.dx = len * 0.35; }
  const dt = 1 / 60;
  while (t < T) step(dt);
  render();
  (window as unknown as { __zoo: unknown }).__zoo = { cells, step, render, ready: true };
  document.title = 'extant zoo: ready';
  if (LIVE) { let last = performance.now(); const loop = () => { const now = performance.now(); step(Math.min(0.05, (now - last) / 1000)); last = now; render(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
})().catch((e) => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;left:8px;bottom:8px;color:#900">${String(e?.stack ?? e)}</pre>`); });
