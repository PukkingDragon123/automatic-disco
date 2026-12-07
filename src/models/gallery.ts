// MODELS v8 QA: ?test=models, a gallery of every in-world model builder in one lit, outlined scene (the game's post
// pipeline), laid out on a grid with names. Sets: &set=colony|factory|units|rival|camp|world|tools|life|all (default all).
//   window.__gal.list()                     every exhibit: [i, name, tris, meshes]
//   window.__gal.focus(i, 'play' | 'close', yaw?)   aims the camera (play = the RTS view at its default zoom; close = filling the frame)
//   window.__gal.grid(cols?)                the overview
//   window.__gal.stats()                    draw calls / triangles of the last frame
// Every exhibit is built in its own try/catch (a broken builder shows as a red post with its error in the list).
import * as THREE from 'three';
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import { Fx } from '../game/fx';
import { gbuf } from '../gfx/gbuf';
import { matMaterial } from '../gfx/mat';

export interface Exhibit { name: string; obj: THREE.Object3D; r: number; h: number; tick?: (dt: number, t: number) => void; err?: string; x?: number; z?: number }
type Ctx = { scene: THREE.Scene; fx: Fx; colony: any; P: URLSearchParams };

function trisOf(o: THREE.Object3D) {
  let tris = 0, meshes = 0;
  o.traverse((n) => {
    const m = n as THREE.Mesh; if (!m.isMesh || !m.visible) return;
    meshes++;
    const g = m.geometry as THREE.BufferGeometry, c = g.index ? g.index.count : (g.attributes.position?.count ?? 0);
    tris += (c / 3) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
  });
  return { tris: Math.round(tris), meshes };
}
function sizeOf(o: THREE.Object3D) {
  const b = new THREE.Box3().setFromObject(o);
  if (b.isEmpty()) return { r: 1, h: 1 };
  const s = b.getSize(new THREE.Vector3());
  return { r: Math.max(0.4, Math.hypot(s.x, s.z) / 2), h: Math.max(0.3, b.max.y) };
}

// ------------------------------------------------------------------------------------------------ the sets
async function colonySet(c: Ctx): Promise<Exhibit[]> {
  const out: Exhibit[] = [];
  const { buildPod } = await import('../colony/podModel');
  const { Arm } = await import('../colony/arms');
  const { Drone } = await import('../colony/drones');
  const { Structure } = await import('../colony/structures');
  // the pod with all six arms fitted
  const pod = buildPod(); const arms: any[] = [];
  const kinds = ['manipulator', 'grabber', 'drill', 'welder', 'cannon', 'gravity'] as const;
  pod.hardpoints.forEach((hp, i) => { try { arms.push(new Arm(c.colony, kinds[i], hp)); } catch (e) { console.warn('arm', e); } });
  out.push({ name: 'crash pod + 6 arms', obj: pod.root, r: 7, h: 7.4, tick: (dt, t) => { pod.update(t, dt, { power: 1 }); for (const a of arms) { a.target = null; a.update(dt, dt); } } });
  // a bare pod (the hull alone)
  const pod2 = buildPod();
  out.push({ name: 'crash pod (bare)', obj: pod2.root, r: 4.6, h: 7.4, tick: (dt, t) => pod2.update(t, dt, { power: 1 }) });
  // the stand-in hull (shown until the lowpix pod has loaded, and in the descent)
  const pod4 = buildPod({ lowpix: false });
  out.push({ name: 'crash pod (stand-in)', obj: pod4.root, r: 4.6, h: 7.4, tick: (dt, t) => pod4.update(t, dt, { power: 1 }) });
  // one arm reaching, close
  { const p3 = buildPod(); const a = new Arm(c.colony, 'drill', p3.hardpoints[0]); p3.root.userData.reach = a;
    out.push({ name: 'drill arm working', obj: p3.root, r: 5, h: 7, tick: (dt, t) => { p3.update(t, dt, {}); a.target = p3.root.localToWorld(new THREE.Vector3(4.5, 0.2, 3.5)); a.working = true; a.update(dt, dt); } }); }
  // the teammates' stand-in EVA suits (shown until the crew agent's models have loaded)
  try {
    const { Teammate } = await import('../colony/teammates');
    for (const acc of ['#c8642c', '#2b7a6a']) {
      const fake = { flag: { value: 1 } } as unknown as { rig: { armR: THREE.Object3D; elbowR: THREE.Object3D; legL: THREE.Object3D; kneeL: THREE.Object3D } };
      const top = (Teammate.prototype as unknown as { buildSuit(this: unknown, a: string): THREE.Object3D }).buildSuit.call(fake, acc);
      const g = new THREE.Group(); g.add(top);
      out.push({ name: 'EVA suit (stand-in) ' + acc, obj: g, r: 0.7, h: 1.9, tick: (_dt, t) => { const r = fake.rig; r.armR.rotation.x = Math.sin(t * 2) * 0.5; r.elbowR.rotation.x = -0.4; r.legL.rotation.x = Math.sin(t * 2) * 0.3; r.kneeL.rotation.x = 0.3; } });
    }
  } catch (e) { out.push(errEx('EVA suit', e)); }
  { const { crashDebris } = await import('./debris'); const g = new THREE.Group(); crashDebris(g, 0, 4, 0, 1, () => 0, 7); out.push({ name: 'crash debris (skid)', obj: g, r: 5, h: 0.6 }); }
  for (const k of ['scout', 'carrier', 'repair'] as const) {
    try {
      const d = new Drone(c.colony, k, 0); d.root.removeFromParent();
      d.root.position.set(0, 0, 0);
      out.push({ name: 'drone ' + k, obj: d.root, r: 1.4, h: 1.6, tick: (dt) => { try { (d as any).body.position.y = 1.0; (d as any).fans.forEach((f: THREE.Object3D) => (f.rotation.y += dt * 30)); } catch { /* */ } } });
    } catch (e) { out.push(errEx('drone ' + k, e)); }
  }
  for (const k of ['gravpole', 'relay', 'lamp', 'sensor'] as const) {
    try {
      const s = new Structure(c.colony, k, 0, 0, true); s.root.removeFromParent(); s.root.position.set(0, 0, 0);
      out.push({ name: 'structure ' + k, obj: s.root, r: 1.6, h: s.height, tick: (dt) => { try { s.update(dt, 0); } catch { /* */ } } });
    } catch (e) { out.push(errEx('structure ' + k, e)); }
  }
  return out;
}

async function factorySet(c: Ctx): Promise<Exhibit[]> {
  const out: Exhibit[] = [];
  const { FDEFS, FKINDS } = await import('../factory/defs');
  const { modelFor, beltGeo } = await import('../factory/models');
  const { isBelt } = await import('../factory/defs');
  const { machineMaterial } = await import('../factory/tex');
  try { const { registerColonyBuildings } = await import('../logistics/catalog'); registerColonyBuildings(); } catch (e) { console.warn(e); }
  try { const { registerBioBuildings } = await import('../biotech/structures'); registerBioBuildings(); } catch (e) { console.warn(e); }
  const mat = machineMaterial(1);
  const only = c.P.get('kinds')?.split(',');
  for (const kind of FKINDS) {
    if (only && !only.includes(kind)) continue;
    const def = FDEFS[kind];
    try {
      const md = isBelt(kind) ? { base: beltGeo('straight', kind === 'pipe'), parts: [] as ReturnType<typeof modelFor>['parts'] } : modelFor(kind, def.model, def.hooks?.model);
      const g = new THREE.Group(); g.name = 'fk:' + kind;
      const base = new THREE.Mesh(md.base, mat); base.castShadow = base.receiveShadow = true; g.add(base);
      const parts: { o: THREE.Object3D; p: typeof md.parts[number] }[] = [];
      for (const p of md.parts) { const pm = new THREE.Mesh(p.geo, mat); pm.position.set(...p.pivot); pm.castShadow = true; g.add(pm); parts.push({ o: pm, p }); }
      // a lowpix building's .glb (set down by its placed hook)
      if (def.hooks?.placed) { try { def.hooks.placed({ x: 0, y: 0, z: 0, r: 0, dead: false } as any, { render: { group: g } } as any); } catch { /* */ } }
      out.push({ name: `${kind} (${def.name})`, obj: g, r: Math.max(def.w, def.d) * 0.75, h: def.h, tick: (_dt, t) => {
        for (const { o, p } of parts) {
          const a = t * p.speed;
          if (p.mode === 'spin') o.rotation[p.axis] = a;
          else if (p.mode === 'rock' || p.mode === 'yaw') o.rotation[p.axis] = Math.sin(a) * (p.amp ?? 0.3);
          else if (p.mode === 'bob' || p.mode === 'press') o.position.y = p.pivot[1] - Math.max(0, Math.sin(a)) * (p.amp ?? 0.2);
        }
      } });
    } catch (e) { out.push(errEx(kind, e)); }
  }
  return out;
}

async function unitsSet(c: Ctx): Promise<Exhibit[]> {
  const out: Exhibit[] = [];
  const { spawnRobot, tickRobots, ROBOT_KINDS } = await import('../robots/unit');
  const st = { world: { scene: c.scene, surfaceY: () => 0, time: 0 }, region: { N: 400, isSolid: () => false }, fx: c.fx, robots: [] as any[] };
  const fac = (k: string) => (k.startsWith('sov_') ? 'soviet' : k.startsWith('prc_') ? 'prc' : k.startsWith('expedition') ? 'expedition' : 'veyr');
  let first = true;
  for (const kind of ROBOT_KINDS) {
    try {
      const u = spawnRobot(st as any, kind as any, fac(kind) as any, 0, 0);
      u.yaw = 0.5; u.demo = { speed: 0, fire: false }; u.update(0.016);
      u.mesh.removeFromParent();
      const holder = new THREE.Group(); holder.add(u.mesh);
      const isFirst = first; first = false;
      out.push({ name: 'unit ' + kind, obj: holder, r: Math.max(0.6, u.radius * 1.4), h: u.height, tick: (dt) => { if (isFirst) { st.world.time += dt; } u.x = 0; u.z = 0; try { u.update(dt); } catch { /* */ } if (u.mesh.parent !== holder) holder.add(u.mesh); u.mesh.position.set(0, 0, 0); } });
    } catch (e) { out.push(errEx('unit ' + kind, e)); }
  }
  void tickRobots;
  // the crew (Limbophobia rigs) and the cyborg workers come with the life set
  return out;
}

async function rivalSet(c: Ctx): Promise<Exhibit[]> {
  const out: Exhibit[] = [];
  const { structureModel } = await import('../game/factions/models');
  const { kitMesh, bodyMat } = await import('../game/factions/livery');
  for (const f of ['soviet', 'prc'] as const) for (const k of ['lander', 'miner', 'factory', 'bunker', 'artillery', 'tower', 'mast', 'depot', 'tent'] as const) {
    try {
      const M = structureModel(f, k, 'TEST');
      const g = new THREE.Group(); const main = kitMesh(M.main, f, 'TEST', bodyMat(k === 'tent' ? 'fabric_grey' : undefined)); g.add(main);
      if (M.turn) { const t = kitMesh(M.turn, f, 'TEST', bodyMat()); t.position.set(...M.turnAt!); main.add(t); }
      out.push({ name: `${f} ${k}`, obj: g, r: sizeOf(g).r, h: M.height });
    } catch (e) { out.push(errEx(`${f} ${k}`, e)); }
  }
  return out;
}

async function campSet(c: Ctx): Promise<Exhibit[]> {
  const out: Exhibit[] = [];
  const { buildCamp } = await import('../social/camp');
  const camp = buildCamp(() => 0, 0, 0, 0);
  out.push({ name: "Teo's camp", obj: camp.root, r: 5, h: 3.5, tick: (dt, t) => camp.update(dt, t) });
  try {
    const { registerGuide, GUIDE_ID } = await import('../social/guide');
    registerGuide();
    const { buildCrewModel } = await import('../limbo/human/model');
    const m = buildCrewModel(GUIDE_ID as any, { scale: 1 });
    out.push({ name: 'Teo Barrera', obj: m.rig.root, r: 0.6, h: 1.8, tick: (dt) => { try { m.update(dt, {}); } catch { /* */ } } });
  } catch (e) { out.push(errEx('Teo Barrera', e)); }
  return out;
}

async function worldSet(c: Ctx): Promise<Exhibit[]> {
  const out: Exhibit[] = [];
  try {
    const { pileGeo } = await import('../world/resources3d/piles');
    const { meshesOf } = await import('../world/resources3d/mats');
    for (const [id, n] of [['wood', 12], ['rock_granite', 20], ['ore', 20], ['soil', 30], ['plank', 16], ['iron_plate', 16], ['copper_ore', 14], ['concrete', 8]] as const) {
      try { const parts = pileGeo(id, n, 3) as any; const g = meshesOf(parts); out.push({ name: `pile ${id} x${n}`, obj: g, r: sizeOf(g).r, h: sizeOf(g).h }); } catch (e) { out.push(errEx('pile ' + id, e)); }
    }
  } catch (e) { out.push(errEx('piles', e)); }
  return out;
}

async function toolsSet(): Promise<Exhibit[]> {
  const out: Exhibit[] = [];
  const { buildToolModel, TOOL_MODEL_IDS } = await import('../tools/models');
  for (const id of TOOL_MODEL_IDS) {
    try {
      const m = buildToolModel(id, { lod: 'world', animated: true })!;
      const g = new THREE.Group(); g.add(m); m.position.y = 0.4;
      out.push({ name: 'tool ' + id, obj: g, r: 0.6, h: 0.9, tick: (dt) => m.update(dt, 'active') });
    } catch (e) { out.push(errEx('tool ' + id, e)); }
  }
  return out;
}

async function lifeSet(c: Ctx): Promise<Exhibit[]> {
  const out: Exhibit[] = [];
  const { wildDesign } = await import('../life/design');
  const { buildSpeciesModel, makeInstance } = await import('../life/creatureMesh');
  const { planetPalette } = await import('../world/palette');
  const { Animator } = await import('../life/anim');
  const specs: [string, number, string[]][] = [['grazer', 3, []], ['boar', 2, []], ['stalker', 4, []], ['crab', 5, []], ['bear', 3, []],
    ['boar', 7, ['cy_cargo', 'cy_collar', 'cy_visor']], ['grazer', 6, ['cy_hopper', 'cy_hydhind', 'cy_sensor']], ['bear', 5, ['cy_drill', 'cy_plating', 'cy_power']], ['crab', 8, ['cy_gripper', 'cy_welder']]];
  for (const [kind, seed, fit] of specs) {
    try {
      const d = wildDesign(kind as any, planetPalette(seed, 'amber'), seed * 100);
      if (fit.length) d.fit = [...fit];
      const m = buildSpeciesModel(d); const inst = makeInstance(m);
      const an = new (Animator as any)(m.rig ?? (m as any).skel, inst.bones, d);
      const g = new THREE.Group(); g.add(inst.mesh);
      const s = sizeOf(g);
      out.push({ name: `${fit.length ? 'cyborg ' : ''}${kind}:${seed}${fit.length ? ' ' + fit.join('+') : ''}`, obj: g, r: s.r, h: s.h, tick: (dt) => { try { an.update(dt, { speed: 0, turn: 0, state: 'idle', act: 0, lookYaw: 0, lookPitch: 0, ground: () => 0, air: 1 }); } catch { /* */ } } });
    } catch (e) { out.push(errEx(`${kind}:${seed}`, e)); }
  }
  return out;
}

/** &set=mats&names=a,b,c: candidate library materials on 1 m cubes (hd 2) */
async function matsSet(c: Ctx): Promise<Exhibit[]> {
  const names = (c.P.get('names') ?? 'enamel_olive,metal_painted_green,panel_anodised_grey,metal_machined').split(',');
  return names.map((n) => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matMaterial(n, { hd: 2 })); m.position.y = 0.5; g.add(m);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 16), matMaterial(n, { hd: 2 })); cyl.position.set(0.9, 0.6, 0.2); g.add(cyl);
    return { name: n, obj: g, r: 1.0, h: 1.2 };
  });
}

function errEx(name: string, e: unknown): Exhibit {
  console.warn('gallery', name, e);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 6), gbuf(new THREE.MeshBasicMaterial({ color: 0xff2020 }), 1)); m.position.y = 0.75;
  const g = new THREE.Group(); g.add(m);
  return { name: name + ' [ERROR]', obj: g, r: 0.5, h: 1.5, err: String((e as Error)?.message ?? e) };
}

// ------------------------------------------------------------------------------------------------ the stage
export async function testModels(engine: Engine, input: Input, P: URLSearchParams) {
  void input;
  const scene = new THREE.Scene(), fxs = new THREE.Scene();
  scene.background = new THREE.Color(0x8fa6b4);
  scene.fog = new THREE.Fog(0x8fa6b4, 160, 420);
  scene.add(new THREE.HemisphereLight(0xd8e2e6, 0x5a4a38, 1.35));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.7); sun.position.set(-14, 22, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera as THREE.OrthographicCamera; sc.left = sc.bottom = -14; sc.right = sc.top = 14; sc.near = 0.5; sc.far = 90; sun.shadow.bias = -0.0005; scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0xa8c8d8, 0.8); rim.position.set(9, 6, -12); scene.add(rim);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), gbuf(new THREE.MeshLambertMaterial({ color: 0x7d7262 }), 1)); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const fx = new Fx(fxs, scene);
  const colony = {
    g: { world: { scene, surfaceY: () => 0, time: 0 }, region: { heightAt: () => 0, N: 400, water: -10 }, fx, emit() { /* */ } },
    pod: { x: 0, z: 0 }, vitals: { powerOk: true }, teammates: [], daylight: () => 0.8, alert() { /* */ }, fieldTick() { /* */ }, structureDown() { /* */ },
    padPos(_n: number, out = new THREE.Vector3()) { return out.set(0, 0, 0); },
  };
  const ctx: Ctx = { scene, fx, colony, P };
  const set = P.get('set') ?? 'all';
  const want = (s: string) => set === 'all' || set.split(',').includes(s);
  const ex: Exhibit[] = [];
  const add = async (s: string, f: () => Promise<Exhibit[]>) => { if (!want(s)) return; try { ex.push(...(await f())); } catch (e) { ex.push(errEx(s, e)); } };
  await add('colony', () => colonySet(ctx));
  await add('camp', () => campSet(ctx));
  await add('factory', () => factorySet(ctx));
  await add('rival', () => rivalSet(ctx));
  await add('units', () => unitsSet(ctx));
  await add('life', () => lifeSet(ctx));
  await add('world', () => worldSet(ctx));
  await add('tools', () => toolsSet());
  if (set.split(',').includes('mats')) await add('mats', () => matsSet(ctx));
  // ---- lay out: rows of cells sized by radius
  const cols = Number(P.get('cols') ?? 8);
  let x = 0, z = 0, rowR = 0, n = 0;
  for (const e of ex) {
    const r = Math.max(1, e.r) * 1.25 + 2.5;
    if (n && n % cols === 0) { z += rowR * 2 + 1; x = 0; rowR = 0; }
    x += r; e.x = x; e.z = z; x += r; rowR = Math.max(rowR, r); n++;
    e.obj.position.set(e.x, e.obj.position.y, e.z);
    if (!e.obj.parent) scene.add(e.obj);
    e.obj.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  }
  // ---- camera
  const cam = new THREE.PerspectiveCamera(36, engine.w / engine.h, 0.1, 900);
  let aim = { cx: x / 2, cz: z / 2, ty: 0, dist: Math.max(30, (x + z) * 0.9), pitch: 0.9, yaw: 0.6 };
  const label = document.createElement('div');
  label.style.cssText = 'position:fixed;left:10px;top:8px;font:16px monospace;color:#f2ead0;text-shadow:1px 1px 0 #000,-1px -1px 0 #000;pointer-events:none;z-index:5;white-space:pre';
  document.body.appendChild(label);
  const place = () => {
    cam.position.set(aim.cx + Math.sin(aim.yaw) * Math.cos(aim.pitch) * aim.dist, aim.ty + Math.sin(aim.pitch) * aim.dist, aim.cz + Math.cos(aim.yaw) * Math.cos(aim.pitch) * aim.dist);
    cam.lookAt(aim.cx, aim.ty, aim.cz);
    sun.target.position.set(aim.cx, 0, aim.cz); sun.position.set(aim.cx - 14, 22, aim.cz + 12);
    const k = Math.min(60, Math.max(8, aim.dist * 0.5)); sc.left = sc.bottom = -k; sc.right = sc.top = k; sc.updateProjectionMatrix();
  };
  const focus = (i: number, mode: 'play' | 'close' = 'close', yaw = 0.6, k = 1) => {
    const e = ex[i]; if (!e) return null;
    if (mode === 'play') aim = { cx: e.x!, cz: e.z!, ty: 0, dist: 42, pitch: 0.965, yaw: Math.PI * 0.25 };
    else {
      const R0 = Math.max(e.r, e.h * 0.6);
      aim = { cx: e.x!, cz: e.z!, ty: e.h * 0.42, dist: Math.max(1.2, R0 * 2.6 * k), pitch: 0.36, yaw };
    }
    label.textContent = `${i}: ${e.name}  ${JSON.stringify(trisOf(e.obj))}${e.err ? '\n' + e.err : ''}`;
    place(); return e.name;
  };
  const grid = () => { aim = { cx: x / 2, cz: z / 2, ty: 0, dist: Math.max(30, Math.max(x, z) * 1.25), pitch: 1.0, yaw: 0 }; label.textContent = ''; place(); };
  if (P.has('focus')) focus(Number(P.get('focus')), (P.get('mode') as 'play' | 'close') ?? 'close', Number(P.get('yaw') ?? 0.6)); else grid();
  const info = engine.renderer.info;
  let last = { calls: 0, tris: 0 };
  engine.setScreen({
    update(dt, t) { for (const e of ex) { try { e.tick?.(dt, t); } catch { /* */ } } fx.update(dt, engine.h, cam.fov); },
    render(post, t) { info.autoReset = false; info.reset(); post.render(scene, cam, fxs, t); last = { calls: info.render.calls, tris: info.render.triangles }; info.autoReset = true; },
    resize(w, h) { cam.aspect = w / h; cam.updateProjectionMatrix(); },
  });
  engine.start();
  // a CONTACT SHEET: each exhibit rendered full frame through the post pipeline, copied into a tile (cols x rows) of an
  // overlay canvas with its name; `sheet([i...], mode, cols)`; `unsheet()` removes it
  let over: HTMLCanvasElement | null = null;
  const frames = (n: number) => new Promise<void>((res) => { const f = () => (--n <= 0 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const sheet = async (ids: number[], mode: 'play' | 'close' = 'close', cols = 3, yaw = 0.6, k = 1) => {
    const W = innerWidth, H = innerHeight, rows = Math.ceil(ids.length / cols), tw = Math.floor(W / cols), th = Math.floor(H / rows);
    if (!over) { over = document.createElement('canvas'); over.style.cssText = 'position:fixed;left:0;top:0;z-index:9;pointer-events:none'; document.body.appendChild(over); }
    over.width = W; over.height = H; const g = over.getContext('2d')!;
    g.fillStyle = '#111'; g.fillRect(0, 0, W, H);
    over.style.visibility = 'hidden';
    for (let kk = 0; kk < ids.length; kk++) {
      const id = ids[kk];
      if (!focus(id, mode, yaw, k)) continue;
      label.textContent = '';
      // let the engine's own loop draw this view (twice: shadows and history settle), then copy it in the same frame
      await frames(3);
      const cw = engine.canvas.width, ch = engine.canvas.height, ta = tw / th, ca = cw / ch;
      let sw = cw, sh = ch; if (ca > ta) sw = ch * ta; else sh = cw / ta;
      const zoom = mode === 'play' ? 0.5 : 1;
      sw *= zoom; sh *= zoom;
      g.drawImage(engine.canvas, (cw - sw) / 2, (ch - sh) / 2, sw, sh, (kk % cols) * tw, Math.floor(kk / cols) * th, tw, th);
      g.font = '14px monospace'; g.fillStyle = '#000'; const e = ex[id], t = trisOf(e.obj);
      const s = `${id} ${e.name} ${(t.tris / 1000).toFixed(1)}k ${t.meshes}m`;
      g.fillText(s, (kk % cols) * tw + 5, Math.floor(kk / cols) * th + 16); g.fillStyle = '#ffe9a8'; g.fillText(s, (kk % cols) * tw + 4, Math.floor(kk / cols) * th + 15);
    }
    over.style.visibility = 'visible';
    return ids.length;
  };
  const unsheet = () => { over?.remove(); over = null; };
  (window as unknown as Record<string, unknown>).__gal = {
    list: () => ex.map((e, i) => [i, e.name, trisOf(e.obj).tris, trisOf(e.obj).meshes, e.err ?? '']),
    focus, grid, sheet, unsheet, stats: () => last, ex, scene, cam,
  };
  (window as unknown as Record<string, unknown>).__done = true;
}
