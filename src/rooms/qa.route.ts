// ?test=rooms: the room model's checks (logged, ending "PASS n/n") and a scene of shells on the stage renderer.
//   (default)          five 3 x 4 plank sheds with a door at 0 / 25 / 50 / 75 / 100% delivered (and laid)
//   &pct=50            one shed close up at that share delivered; &laid=30 lays less than was delivered (the stockpile)
//   &mats              the five shell materials finished, each with a door and a window
//   &shape=L|T         a merged room (two plank rects) at &pct (default 100)
//   &live[&speed=4]    a shed going up: a unit delivered every 0.4 s, the pod's drones laying at 1.5 s per unit
//   &game[&pct=60]     the real game (the rooms system installed by game.ts): a plank shed staked beside the pod
//   &tool[&unlockall]  the real game's BUILD mode driven through its pointer: the ROOM tool's drag, the material keys,
//                      the drones' deliveries, an indoor machine's red ghost, the checklist tooltip, the cutaway, the
//                      run sites (qa.tool.ts; window.__rq for {eval} steps)
//   &yaw &pitch &dist  the camera (degrees, metres); &tests=0 skips the checks
// window.__rooms: { set, view, tests, quote, ... } for {eval} steps.
import * as THREE from 'three';
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import { resetGrade } from '../gfx/post';
import { gbuf } from '../gfx/gbuf';
import { colorTex } from '../world/resources3d/paint';
import { outline, mergeOutlines, validateRect, maxSideFor, segments, describeOutline, nearestSeg, type Outline } from './grid';
import { quote, costText, STAGE_LABEL, shellPlan, Shell } from './shell';
import { RoomSet, type Room } from './rooms';
import { predictScore } from './classify';
import { SHELL_MAT_IDS, SHELL_MATS, type ShellMatId } from './materials';
import { RoomsView } from './render/view';

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  void input;
  const tests = P.get('tests') === '0' ? null : runTests();
  if (P.has('game')) return inGame(engine, input, P, tests);
  if (P.has('tool')) return (await import('./qa.tool')).inTool(engine, input, P);
  const set = new RoomSet();
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fa3b0);
  scene.fog = new THREE.Fog(0x8fa3b0, 40, 90);
  const view = new RoomsView(scene, set);
  const labels: { el: HTMLDivElement; p: THREE.Vector3 }[] = [];
  const label = (text: string, x: number, y: number, z: number) => {
    const el = document.createElement('div');
    Object.assign(el.style, { position: 'fixed', zIndex: '20', transform: 'translate(-50%, -100%)', font: '16px Title, monospace', color: '#f2e6c8', textShadow: '2px 2px 0 #1b1712, -1px -1px 0 #1b1712, 1px -1px 0 #1b1712, -1px 1px 0 #1b1712', whiteSpace: 'nowrap', pointerEvents: 'none', textAlign: 'center' });
    el.textContent = text; document.body.appendChild(el);
    labels.push({ el, p: new THREE.Vector3(x, y, z) });
  };
  const caption = document.createElement('div');
  Object.assign(caption.style, { position: 'fixed', left: '14px', top: '12px', zIndex: '20', font: '14px Body, monospace', color: '#efe3c4', background: 'rgba(24,20,16,0.82)', border: '2px solid #5b4a33', padding: '8px 10px', whiteSpace: 'pre', lineHeight: '1.35', pointerEvents: 'none' });
  document.body.appendChild(caption);

  const door = (o: Outline) => { const s = segments(o).find((q) => q.nz === 1 && !q.corner0 && !q.corner1)!; return { kind: 'door' as const, seg: s.key }; };
  const shed = (x: number, z: number, frac: number, mat: ShellMatId = 'plank', laidFrac = frac, extra?: (r: Room) => void) => {
    const o = outline({ x, z, w: 3, d: 4 });
    const r = set.add(o, mat, { openings: [door(o)] })!;
    extra?.(r);
    deliverFrac(r, frac); layTo(r, laidFrac);
    return r;
  };
  let focus = new THREE.Vector3(0, 1.2, 0), dist = 9, yaw = 35, pitch = 32;
  const pct = P.has('pct') ? Number(P.get('pct')) / 100 : null;
  if (P.has('live')) {
    const r = shed(-1.5, -2, 0);
    live(r, Number(P.get('speed') ?? 1));
    caption.textContent = live.text(r);
    setInterval(() => { caption.textContent = live.text(r); }, 200);
    dist = 10;
  } else if (P.has('mats')) {
    SHELL_MAT_IDS.forEach((m, i) => {
      const x = -11 + i * 4.6;
      const r = shed(x, -2, 1, m, 1, (q) => { const w = segments(q.outline).find((s) => s.nx === -1 && !s.corner0 && !s.corner1)!; q.addOpeningOn('window', w.key); });
      deliverFrac(r, 1); layTo(r, 1);
      label(SHELL_MATS[m].name.toUpperCase(), x + 1.5, 5.4, 0);
    });
    focus.set(0, 1.4, 0); dist = 22; yaw = 22; pitch = 30;
    caption.textContent = 'Shell materials: plank, brick, sheet iron, concrete, steel\n(3 x 4 m, a door and a window each; stand-ins until the Blender wall kits)';
  } else if (P.has('shape')) {
    const k = P.get('shape') === 'T' ? 'T' : 'L';
    const a = outline({ x: -3, z: -3, w: 6, d: 3 }), b = k === 'L' ? outline({ x: -3, z: 0, w: 3, d: 3 }) : outline({ x: -1, z: 0, w: 3, d: 3 });
    const m = mergeOutlines(a, b);
    if (!m.ok) { caption.textContent = 'merge failed: ' + m.reason; return; }
    const segs = segments(m.outline), d = segs.find((s) => s.nz === 1 && !s.corner0 && !s.corner1)!, w = segs.find((s) => s.nz === -1 && !s.corner0 && !s.corner1)!;
    const r = set.add(m.outline, (P.get('mat') as ShellMatId) ?? 'plank', { openings: [{ kind: 'door', seg: d.key }, { kind: 'window', seg: w.key }] })!;
    deliverFrac(r, pct ?? 1); layTo(r, pct ?? 1);
    const q = quote(r.outline, r.mat, { openings: r.openings });
    caption.textContent = `${k} room ${describeOutline(r.outline)}: ${costText(q.cost)}\n${STAGE_LABEL[r.shell.stageName()]}`;
    focus.set(0, 1.2, 0); dist = 15; yaw = 30; pitch = 38;
  } else if (pct !== null) {
    const laid = P.has('laid') ? Number(P.get('laid')) / 100 : pct;
    const r = shed(-1.5, -2, pct, (P.get('mat') as ShellMatId) ?? 'plank', laid);
    const q = quote(r.outline, r.mat), qd = quote(r.outline, r.mat, { openings: r.openings });
    caption.textContent = `3 x 4 ${SHELL_MATS[r.mat].name.toLowerCase()} shed, ${Math.round(r.shell.deliveredFrac() * 100)}% delivered, ${Math.round(r.shell.builtFrac() * 100)}% laid\n`
      + `stage: ${STAGE_LABEL[r.shell.stageName()]}\nshell: ${costText(q.cost)} (${q.seconds.robot} s by the drones, ${q.seconds.beast} s by a builder beast)\nwith the door: ${costText(qd.cost)}`;
  } else {
    [0, 0.25, 0.5, 0.75, 1].forEach((f, i) => {
      const x = -11.5 + i * 4.6;
      shed(x, -2, f);
      label(`${Math.round(f * 100)}%`, x + 1.5, 4.9, 0);
    });
    focus.set(-0.8, 1.0, 0.4); dist = 25; yaw = 10; pitch = 30;
    const q = quote(outline({ x: 0, z: 0, w: 3, d: 4 }), 'plank');
    caption.textContent = `3 x 4 plank shed with a door, by share delivered\nshell ${costText(q.cost)}: ${q.seconds.robot} s by the drones at 1.5 s/unit`;
  }
  if (P.has('yaw')) yaw = Number(P.get('yaw'));
  if (P.has('pitch')) pitch = Number(P.get('pitch'));
  if (P.has('dist')) dist = Number(P.get('dist'));
  if (P.has('fx')) focus.set(Number(P.get('fx')), Number(P.get('fy') ?? 1.2), Number(P.get('fz') ?? 0));

  // ground, sky light and the sun
  const gg = new THREE.PlaneGeometry(120, 120), guv = gg.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < guv.count; i++) guv.setXY(i, guv.getX(i) * 120, guv.getY(i) * 120);
  const gm = new THREE.MeshLambertMaterial({ map: colorTex(P.get('ground') ?? 'dirt') }); gbuf(gm, 0);
  const ground = new THREE.Mesh(gg, gm); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  scene.add(new THREE.HemisphereLight(0xd2e0ec, 0x6a5a44, 1.25));
  const sun = new THREE.DirectionalLight(0xffe6c4, 2.7); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  sun.position.set(-9, 16, 11); sun.target.position.set(0, 0, 0);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 }); sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);

  const cam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 200);
  const place = () => {
    const yr = (yaw * Math.PI) / 180, pr = (pitch * Math.PI) / 180;
    cam.position.set(focus.x + Math.sin(yr) * Math.cos(pr) * dist, focus.y + Math.sin(pr) * dist, focus.z + Math.cos(yr) * Math.cos(pr) * dist);
    cam.lookAt(focus);
  };
  place();
  const v = new THREE.Vector3();
  engine.setScreen({
    update() { view.update(); set.tick(); },
    render(post, t) {
      resetGrade(post.grade); post.grade.vig = 0.2; post.grade.bloom = 0.2;
      post.render(scene, cam, undefined, t);
      for (const l of labels) { v.copy(l.p).project(cam); l.el.style.left = `${((v.x + 1) / 2) * innerWidth}px`; l.el.style.top = `${((1 - v.y) / 2) * innerHeight}px`; }
    },
    resize(w, h) { cam.aspect = w / h; cam.updateProjectionMatrix(); place(); },
  });
  (window as unknown as { __rooms: unknown }).__rooms = {
    set, view, tests, quote, outline, cam, focus,
    setCam: (y: number, p: number, d: number) => { yaw = y; pitch = p; dist = d; place(); },
    /** the first room at a share delivered (and laid), for shot steps */
    setPct: (f: number, laid = f) => { const r = set.list[0]; r.shell.got = {}; r.shell.laid = 0; deliverFrac(r, f); layTo(r, laid); caption.textContent = caption.textContent.replace(/^.*\n.*\n/, `3 x 4 plank shed, ${Math.round(r.shell.deliveredFrac() * 100)}% delivered, ${Math.round(r.shell.builtFrac() * 100)}% laid\nstage: ${STAGE_LABEL[r.shell.stageName()]}\n`); return { stage: r.shell.stageName(), delivered: r.shell.deliveredFrac(), laid: r.shell.builtFrac() }; },
  };
}

/** the rooms system inside a real game: a shed beside the pod on the region's own ground */
async function inGame(engine: Engine, input: Input, P: URLSearchParams, tests: unknown) {
  const { Game } = await import('../game/game');
  const { roomsOf } = await import('./system');
  const g = new Game(engine, input, { seed: Number(P.get('seed') ?? 11), biome: (P.get('biome') ?? 'meadow') as import('../world/region').BiomeKey, story: false });
  engine.setScreen(g);
  const sys = roomsOf(g);
  if (!sys) { console.error('rooms: the system was not installed'); return; }
  const f = P.has('pct') ? Number(P.get('pct')) / 100 : 1;
  setTimeout(async () => {
    const p = g.colony?.pod ?? (g.player as unknown as { x?: number; z?: number } | null);
    const px = Math.floor(p?.x ?? 0), pz = Math.floor(p?.z ?? 0);
    // the first spot near the pod that the rooms system takes (flat, dry, clear of the pod and trees), on the camera's side
    let r: Room | null = null;
    const skipped: Record<string, number> = {};
    for (let k = 0; k < 96 && !r; k++) {
      const x = px + 3 + Math.round(((k % 6) - 2.5) * 2.5), z = pz + 5 + Math.floor(k / 6) * 2;
      const o = outline({ x, z, w: 3, d: 4 }), why = sys.siteWhy(o);
      if (why) skipped[why] = (skipped[why] ?? 0) + 1; else r = sys.place(o, 'plank');
    }
    console.log('rooms in game: spots turned down ' + JSON.stringify(skipped));
    // the crash site turns a room down: a salvage piece, the draped chute, the pod, Teo's camp (each for its own reason)
    const { wreckIn } = await import('../models/debris');
    const piece = wreckIn(g.world.scene)?.left()[0], cm = g.world.scene.getObjectByName('pod-chute') as THREE.Mesh | undefined;
    const on = (x: number, z: number) => sys.siteReasons(outline({ x: Math.floor(x) - 1, z: Math.floor(z) - 1, w: 3, d: 3 }));
    const expect = (what: string, x: number, z: number, re: RegExp) => { const w = on(x, z); console.log(`${w.some((q) => re.test(q)) ? 'ok  ' : 'FAIL'} in game: a room on ${what}: ${w.join('; ')}`); };
    if (piece) expect('the ' + piece.name, piece.x, piece.z, /Wreckage/);
    if (cm) {
      // every 3 x 3 outline over a point of the draped cloth is turned down for the chute
      const pos = cm.geometry.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
      let n = 0, hit = 0;
      for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 60))) {
        v.fromBufferAttribute(pos, i).applyMatrix4(cm.matrixWorld);
        n++; if (on(v.x, v.z).includes('The parachute is in the way')) hit++;
      }
      console.log(`${hit === n ? 'ok  ' : 'FAIL'} in game: rooms over the chute turned down for it: ${hit}/${n}`);
    }
    if (p) expect('the pod', p.x ?? 0, p.z ?? 0, /the pod/);
    const camp = g.world.scene.getObjectByName('guide-camp');
    if (camp) expect("Teo's camp", camp.position.x + 2.5, camp.position.z + 1, /Teo's camp/);
    if (!r) { console.error('rooms: no flat ground near the pod'); return; }
    r.addOpening('door', r.outline.rects[0].x + 1.5, r.outline.rects[0].z + 4);
    deliverFrac(r, f); layTo(r, f);
    const b = r.outline.rects[0];
    g.cam.lookAt(b.x + 1.5, b.z + 2, true); g.cam.distGoal = Number(P.get('dist') ?? 13);
    // nothing may still grow inside the walls (placing cleared it)
    let left = 0;
    const F = g.world.flora, room = r;
    F.near(b.x + 1.5, b.z + 2, 3.5, (i) => { if (F.bio[i] > 0.02 && room.contains(F.x[i], F.z[i])) left++; });
    let chuteD = Infinity;
    if (cm) {
      const pos = cm.geometry.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(cm.matrixWorld); chuteD = Math.min(chuteD, Math.hypot(Math.max(b.x - v.x, 0, v.x - b.x - b.w), Math.max(b.z - v.z, 0, v.z - b.z - b.d))); }
    }
    const pod = g.colony?.pod;
    console.log(`rooms in game: ${r.label()} at ${b.x},${b.z} y ${r.y.toFixed(2)}, ${r.shell.stageName()}, ${r.classify().text}; plants left inside: ${left}; chute ${chuteD.toFixed(2)} m away; pod at ${pod ? pod.x.toFixed(1) + ',' + pod.z.toFixed(1) : '-'}`);
  }, Number(P.get('after') ?? 2500));
  (window as unknown as { __rooms: unknown }).__rooms = { sys, tests, game: g };
}

/** deliver a share of the bill (whole items, in bill order) */
function deliverFrac(r: Room, f: number) {
  const need = r.shell.need, total = Object.values(need).reduce((a, b) => a + Math.ceil(b - 1e-6), 0);
  let left = Math.round(total * f);
  // material first, the door's rod last (the order a hauler brings them)
  for (const id of Object.keys(need).sort((a, b) => (a === SHELL_MATS[r.mat].item ? -1 : b === SHELL_MATS[r.mat].item ? 1 : 0))) {
    const k = Math.min(left, Math.ceil(need[id] - 1e-6) - (r.shell.got[id] ?? 0));
    if (k > 0) { r.shell.deliver(id, k); left -= k; }
  }
}
/** a builder lays up to a share of the plan (never past the deliveries) */
function layTo(r: Room, f: number) { r.shell.laid = Math.min(r.shell.cap(), r.shell.plan.work * f + 1e-9); }

/** the live build: a unit arrives every 0.4 s / speed; the drones lay at their rate */
function live(r: Room, speed: number) {
  let t = 0;
  const step = () => {
    t += 0.1 * speed;
    if (t >= 0.4) { t = 0; const m = r.shell.missing(); const id = Object.keys(m)[0]; if (id) r.shell.deliver(id, 1); }
    r.shell.work(0.1 * speed, 'robot');
  };
  setInterval(step, 100);
}
live.text = (r: Room) => `live build: ${Math.round(r.shell.deliveredFrac() * 100)}% delivered, ${Math.round(r.shell.builtFrac() * 100)}% laid\nstage: ${STAGE_LABEL[r.shell.stageName()]}\n${r.classify().text}`;

// ------------------------------------------------------------------ the checks
function runTests() {
  const out: { name: string; ok: boolean; info: string }[] = [];
  const check = (name: string, ok: boolean, info: unknown = '') => { out.push({ name, ok, info: typeof info === 'string' ? info : JSON.stringify(info) }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== '' ? ': ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
  const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) <= e;
  const shed = outline({ x: 0, z: 0, w: 3, d: 4 });
  const segs = segments(shed);
  const doorSeg = segs.find((s) => s.nz === 1 && !s.corner0 && !s.corner1)!;
  const winSeg = segs.find((s) => s.nx === -1 && !s.corner0 && !s.corner1)!;

  // cost and time
  const q = quote(shed, 'plank');
  console.log(`cost: 3 x 4 plank shed = ${q.shellUnits} units = ${costText(q.cost)}; build ${q.seconds.robot} s at 1.5 s/unit (the pod's drones), ${q.seconds.beast} s at 1 unit/s (a builder beast)`);
  check('3x4 plank shell costs 20 planks (14 wall + 6 roof)', q.shellUnits === 20 && near(q.cost.plank, 20) && Object.keys(q.cost).length === 1, q.cost);
  check('build time 30 s at 1.5 s/unit, 20 s for a builder beast', near(q.seconds.robot, 30) && near(q.seconds.beast, 20), q.seconds);
  const qd = quote(shed, 'plank', { openings: [{ kind: 'door', seg: doorSeg.key }] });
  check('a door adds 2 units + 1 iron rod', near(qd.cost.plank, 22) && qd.cost.iron_rod === 1, costText(qd.cost));
  const qf = quote(shed, 'plank', { floor: 'concrete' });
  check('a floor is 0.5 unit/m² of its own item', near(qf.cost.concrete, 6) && near(qf.cost.plank, 20), costText(qf.cost));
  const qb = quote(outline({ x: 0, z: 0, w: 3, d: 3 }), 'brick');
  check('3x3 brick: 12 wall + ceil(4.5) roof = 17 bricks, 1.5 s/unit', near(qb.cost.brick, 17) && near(qb.seconds.beast, 25.5), { cost: qb.cost, s: qb.seconds });

  // shapes
  check('min 3x3', validateRect({ x: 0, z: 0, w: 2, d: 3 }) !== null && validateRect({ x: 0, z: 0, w: 3, d: 3 }) === null);
  check('max 4x4 at the start, 8x8 at CI 1, 12x12 at CI 3', validateRect({ x: 0, z: 0, w: 5, d: 4 }, maxSideFor(0)) !== null && validateRect({ x: 0, z: 0, w: 8, d: 8 }, maxSideFor(1)) === null && validateRect({ x: 0, z: 0, w: 9, d: 4 }, maxSideFor(2)) !== null && validateRect({ x: 0, z: 0, w: 12, d: 12 }, maxSideFor(3)) === null);
  check('3x4: 14 wall segments, 4 convex corners', segs.length === 14 && segs.filter((s) => s.corner0 === 'convex').length === 4 && segs.every((s) => s.corner0 !== 'concave'));
  const A = outline({ x: 0, z: 0, w: 6, d: 3 });
  const mL = mergeOutlines(A, outline({ x: 0, z: 3, w: 3, d: 3 })), mT = mergeOutlines(A, outline({ x: 1, z: 3, w: 3, d: 3 }));
  const mR = mergeOutlines(A, outline({ x: 0, z: 3, w: 6, d: 3 })), mO = mergeOutlines(A, outline({ x: 4, z: 2, w: 3, d: 3 })), mX = mergeOutlines(A, outline({ x: 0, z: 5, w: 3, d: 3 }));
  check('L merge (flush wing)', mL.ok && mL.outline.shape === 'L' && segments(mL.outline).filter((s) => s.corner0 === 'concave').length === 1 && segments(mL.outline).length === 24, mL.ok ? describeOutline(mL.outline) : mL.reason);
  check('T merge (wing in the middle)', mT.ok && mT.outline.shape === 'T' && segments(mT.outline).filter((s) => s.corner0 === 'concave').length === 2, mT.ok ? describeOutline(mT.outline) : mT.reason);
  check('a full-side merge is one bigger rectangle', mR.ok && mR.outline.shape === 'rect' && mR.outline.rects[0].d === 6);
  check('offset and apart rejected', !mO.ok && !mX.ok, [!mO.ok && mO.reason, !mX.ok && mX.reason]);
  const mOver = mergeOutlines(A, outline({ x: 2, z: 1, w: 3, d: 4 }));
  check('an overlapping wing is clipped to what sticks out', mOver.ok && mOver.outline.shape === 'T' && mOver.outline.rects[1].d === 2, mOver.ok ? mOver.outline.rects : mOver.reason);
  if (mL.ok) { const qL = quote(mL.outline, 'plank'); check('L cost: 24 wall + ceil(27 m² / 2) roof', near(qL.cost.plank, 24 + 14), qL.cost); }

  // openings
  const set = new RoomSet();
  const r = set.add(shed, 'plank', { openings: [] })!;
  check('a door snaps to the nearest wall metre', r.openingAt('door', doorSeg.mx + 0.2, doorSeg.mz + 0.3).seg === doorSeg.key);
  check('not at a corner', r.openingAt('window', 0.1, 0.1).why !== null);
  r.addOpeningOn('door', doorSeg.key);
  check('one opening per metre of wall', r.addOpeningOn('window', doorSeg.key) !== null);
  check('the door is on the plan', r.shell.plan.pieces.some((p) => p.kind === 'door') && near(r.shell.need.plank, 22));

  // stages driven by deliveries
  check('nothing is laid without deliveries', (r.shell.work(500, 'beast'), r.shell.laid === 0 && r.shell.stageName() === 'site'));
  const total = 23;
  const stages: string[] = [];
  for (const f of [0.25, 0.5, 0.75, 1]) {
    const s2 = new Shell(r.shell.plan);
    let left = Math.round(total * f);
    const k = Math.min(left, 22); s2.deliver('plank', k); left -= k; if (left > 0) s2.deliver('iron_rod', left);
    s2.work(1000, 'robot');
    stages.push(`${f * 100}%: ${s2.stageName()} (${Math.round(s2.builtFrac() * 100)}% laid)`);
  }
  console.log('stages by delivery: ' + stages.join(', '));
  check('25% frame, 50% cladding, 75% roof, 100% finished', /25%: frame/.test(stages[0]) && /50%: cladding/.test(stages[1]) && /75%: roof/.test(stages[2]) && /100%: done/.test(stages[3]), stages);
  // the drones' time once everything is on site
  const s3 = new Shell(shellPlan(shed, 'plank'));
  s3.deliver('plank', 20);
  let t = 0; while (!s3.done && t < 200) { s3.work(0.1, 'robot'); t += 0.1; }
  check('the drones lay the delivered shell in 30 s', near(t, 30, 0.11), `${t.toFixed(1)} s`);
  const s4 = new Shell(shellPlan(shed, 'plank'));
  s4.deliver('plank', 19); s4.work(1000, 'beast');
  check('one plank short never finishes', !s4.done && s4.stageName() === 'roof', s4.stageName());

  // enclosure
  r.shell.deliver('plank', 22);
  r.shell.work(1000);
  check('no rod: walls and roof but no door, not enclosed', !r.enclosed && r.enclosure().walls && r.enclosure().roof && !r.enclosure().door, r.enclosure());
  r.shell.deliver('iron_rod', 1); r.shell.work(1000);
  check('walls + roof + door = enclosed', r.enclosed && r.done);
  const noDoor = set.add(outline({ x: 10, z: 0, w: 3, d: 3 }), 'plank')!;
  noDoor.shell.deliver('plank', 99); noDoor.shell.work(1000);
  check('a finished shell without a door is not a room', noDoor.done && !noDoor.enclosed);

  // classifier
  check('an empty finished room', r.classify().type === null && /Empty room/.test(r.classify().text), r.classify().text);
  r.use = { beastsSmall: 2, beastsLarge: 0, dirt: 0 };
  r.contents = [{ defId: 'trough', x: 1, z: 1 }];
  const pen1 = r.classify();
  console.log('Pen checklist (trough, no bed, 2 beasts): ' + pen1.text);
  check('Pen: trough ✓ straw bed ✗ 2/3', pen1.best === 'pen' && pen1.type === null && pen1.text === 'Pen: trough ✓ straw bed ✗ space ✓ 2/3', pen1.text);
  r.contents.push({ defId: 'straw_bed', x: 2, z: 2.5, w: 1, d: 2 });
  const pen2 = r.classify();
  console.log('Pen checklist (+ straw bed): ' + pen2.text);
  check('Pen complete', pen2.type === 'pen' && pen2.met === 3, pen2.text);
  r.use = { beastsSmall: 4, beastsLarge: 0, dirt: 0 };
  const pen3 = r.classify();
  console.log('Pen checklist (4 beasts in 12 m²): ' + pen3.text);
  check('Pen: 4 beasts want 2 beds and 24 m²', pen3.type === null && /straw bed 1\/2 ✗/.test(pen3.text) && /space 12\/24 ✗/.test(pen3.text), pen3.text);
  r.use = { beastsSmall: 0, beastsLarge: 0, dirt: 0 };
  r.contents = [{ defId: 'field_bench', x: 1.5, z: 2, w: 1.5, d: 1 }];
  const ws = r.classify();
  console.log('Workshop checklist (field bench): ' + ws.text);
  check('Workshop: crafting machine ✓ 1/1', ws.type === 'workshop' && ws.text === 'Workshop: crafting machine ✓ 1/1', ws.text);
  r.contents = [{ defId: 'smelter', x: 1.5, z: 2, w: 2, d: 2 }];
  const sm = r.classify();
  console.log('Smelthouse checklist (smelter in a plank room): ' + sm.text);
  check('Smelthouse needs non-wood walls', sm.best === 'smelthouse' && sm.type === null && /non-wood walls ✗ 1\/2/.test(sm.text), sm.text);
  r.contents = [{ defId: 'crate', x: 1, z: 1 }, { defId: 'shelf', x: 2, z: 3 }];
  check('Storeroom: 2+ crates/shelves', r.classify().type === 'storeroom', r.classify().text);
  check('not a room yet: the shell checklist', /^Not a room yet: walls/.test(set.add(outline({ x: 20, z: 0, w: 3, d: 3 }), 'plank')!.classify().text));

  // score
  r.contents = [{ defId: 'field_bench', x: 1.5, z: 2, w: 1.5, d: 1 }];
  const sc0 = r.score();
  r.addOpeningOn('window', winSeg.key); r.shell.deliver('plank', 1); r.shell.deliver('glass', 1); r.shell.work(100);
  const sc1 = r.score();
  r.contents.push({ defId: 'poster', x: 0.2, z: 2 });
  const sc2 = r.score();
  console.log(`score: workshop ${sc0.total} (area ${sc0.area}, beauty ${sc0.beauty}, light ${sc0.light}, decor ${sc0.decor}, clean ${sc0.clean}); + window ${sc1.total} (light ${sc1.light}); + poster ${sc2.total} (decor ${sc2.decor})`);
  check('a window raises the score (light)', sc1.total > sc0.total && sc1.light > sc0.light, [sc0.total, sc1.total]);
  check('a poster raises the score (decor +5)', sc2.total === sc1.total + 5 && sc2.decor === 5, [sc1.total, sc2.total]);
  check('score is 0-100 in five parts of 20', [sc2.area, sc2.beauty, sc2.light, sc2.decor, sc2.clean].every((x) => x >= 0 && x <= 20) && sc2.total <= 100);
  const pr = predictScore(shed, 'plank'), prB = predictScore(shed, 'brick');
  console.log(`predicted score (drag readout): plank ${pr.total}, brick ${prB.total}`);
  check('the readout predicts more for brick than plank', prB.total > pr.total);
  r.use.dirt = 0.6;
  check('dirt lowers cleanliness', r.score().clean < sc2.clean);
  r.use.dirt = 0;

  // the inside rule
  check('a smelter outside: needs a room', set.canPlaceInside('smelter', { x: -5, z: -5, w: 2, d: 2 }).reason === 'needs a room');
  const open = set.add(outline({ x: 30, z: 0, w: 4, d: 4 }), 'plank')!;
  check('inside an unfinished room: needs a room', /needs a room/.test(set.canPlaceInside('smelter', { x: 32, z: 2, w: 2, d: 2 }).reason ?? ''));
  r.contents = [];
  check('inside a finished room: ok', set.canPlaceInside('smelter', { x: 1.5, z: 2, w: 2, d: 2 }).ok);
  check('too close to the wall', !set.canPlaceInside('smelter', { x: 1.0, z: 2, w: 2, d: 2 }).ok);
  check('across a wall', set.canPlaceInside('crate', { x: 3, z: 2, w: 1, d: 1 }).reason === 'Across a wall');
  r.contents = [{ defId: 'crate', x: 1.5, z: 3.2, w: 1, d: 0.8 }];
  const ports = [{ x: 1.5, z: 2.5, nx: 0, nz: 1 }];
  check('0.5 m clear at the ports', !set.canPlaceInside('assembler', { x: 1.5, z: 2, w: 1, d: 1, ports }).ok && set.canPlaceInside('assembler', { x: 1.5, z: 2, w: 1, d: 1, ports: [{ x: 1.5, z: 1.5, nx: 0, nz: -1 }] }).ok);
  check('outdoor things are exempt (belt, drill, trap)', ['belt1', 'miner1', 'cage_trap'].every((k) => set.canPlaceInside(k, { x: -5, z: -5 }).ok));
  check('a crate goes anywhere', set.canPlaceInside('crate', { x: -5, z: -5 }).ok);
  void open;

  // demolish and save
  const refund = set.remove(noDoor.id)!;
  check('demolish refunds 75% of the laid units', refund.plank === Math.floor((12 + 5) * 0.75), refund);
  const snap = set.snapshot();
  const back = RoomSet.restore(JSON.parse(JSON.stringify(snap)));
  const same = JSON.stringify(back.snapshot()) === JSON.stringify(snap);
  const rb = back.byId(r.id)!;
  check('save -> load round-trips', same && rb.enclosed && rb.classify().text === r.classify().text && rb.shell.stageName() === r.shell.stageName() && back.list.length === set.list.length, { rooms: back.list.length, text: rb.classify().text });
  check('nearest segment', nearestSeg(shed, 1.5, -0.2)?.nz === -1);

  const n = out.filter((o) => o.ok).length;
  console.log(`${n === out.length ? 'PASS' : 'FAIL'} ${n}/${out.length}`);
  return { pass: n, total: out.length, fails: out.filter((o) => !o.ok) };
}
