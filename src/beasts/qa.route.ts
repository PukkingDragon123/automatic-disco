// ?test=beasts: the beast model's checks (logged, ending "PASS n/n") and a pen of sculpted beasts on the stage renderer.
//   (default)          Stiltwool x Mossback with an extra-rump vial on the Stiltwool: the parents behind, three of
//                      their offspring in front (the first three distinct bodies of the seeded litter), the forecast;
//                      the offspring walk away from a camera over their left haunch, so the spliced rump shows beside
//                      the beast's own (two butts side by side, each with its tail stub and stapled scar)
//   &arch              the ten archetypes of V9 2.3, each built from its genome
//   &cross=a,b&vial=sp:slot&seed=n   another cross (species ids; the vial's donor species and slot)
//   &game              the bio loop in the real game (beasts/qa.game.ts: archetypes, Splice Rig, cards, rogue, implants)
//   &yaw &pitch &dist  the camera (degrees, metres); &kyaw the offspring's heading (degrees); &tests=0 skips the checks
// window.__beasts: { tests, forecast, kids, setCam } for {eval} steps.
import * as THREE from 'three';
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import { resetGrade } from '../gfx/post';
import { gbuf } from '../gfx/gbuf';
import { colorTex } from '../world/resources3d/paint';
import { buildSpeciesModel, makeInstance } from '../life/creatureMesh';
import { Animator } from '../life/anim';
import { TITAN_BUILD } from '../life/titans';
import { Rand } from '../core/rand';
import { wildGenome, breed, makeVial, expressed, rumpsOf, armsOf, type Genome, type BirthLog, type Slot, type SpliceOpts } from './genome';
import { designOf, bodyOf, bodySig, lineageName } from './pheno';
import { forecast, predictedJob } from './forecast';
import { JOB } from './jobs';
import { ARCHETYPES, archetypeGenome } from './archetypes';
import { speciesName } from './species';
import { runTests } from './tests';

interface Pen { g: Genome; title: string; sub: string; x: number; z: number; yaw: number }

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  if (P.has('game')) { const { runGame } = await import('./qa.game'); return runGame(engine, input, P); }
  void input;
  const tests = P.get('tests') === '0' ? null : runTests();
  TITAN_BUILD.mode = 'sync'; // the full sculpt now, not a placeholder upgraded later

  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fa3b0);
  scene.fog = new THREE.Fog(0x8fa3b0, 40, 90);
  const labels: { el: HTMLDivElement; p: THREE.Vector3 }[] = [];
  const label = (title: string, sub: string, p: THREE.Vector3) => {
    const el = document.createElement('div');
    Object.assign(el.style, { position: 'fixed', zIndex: '20', transform: 'translate(-50%, -100%)', color: '#f2e6c8', textShadow: '2px 2px 0 #1b1712, -1px -1px 0 #1b1712, 1px -1px 0 #1b1712, -1px 1px 0 #1b1712', whiteSpace: 'nowrap', pointerEvents: 'none', textAlign: 'center', lineHeight: '1.25' });
    const a = document.createElement('div'); a.style.font = '16px Title, monospace'; a.textContent = title;
    const b = document.createElement('div'); b.style.font = '13px Body, monospace'; b.style.color = '#d9cfb4'; b.textContent = sub;
    el.append(a, b); document.body.appendChild(el);
    labels.push({ el, p });
  };
  const caption = document.createElement('div');
  Object.assign(caption.style, { position: 'fixed', left: '14px', bottom: '12px', zIndex: '20', font: '14px Body, monospace', color: '#efe3c4', background: 'rgba(24,20,16,0.82)', border: '2px solid #5b4a33', padding: '8px 10px', whiteSpace: 'pre', lineHeight: '1.35', pointerEvents: 'none' });
  document.body.appendChild(caption);

  const pens: Pen[] = [];
  const describe = (g: Genome) => {
    const b = bodyOf(g), X = expressed(g), j = predictedJob(X), butts = 1 + rumpsOf(X.extra);
    const bits = [butts > 1 ? `${butts} BUTTS` : '', armsOf(X.extra) ? '4 ARMS' : '', b.organ ? b.organ.toUpperCase() : '', j ? JOB[j].name : 'NO JOB'].filter(Boolean);
    return bits.join(' · ');
  };
  let kids: { g: Genome; log: BirthLog }[] = [];
  let fc: ReturnType<typeof forecast> | null = null;
  let focus = new THREE.Vector3(0, 1.1, 0.2), dist = 13.5, yaw = 16, pitch = 19;
  if (P.has('arch')) {
    // the big bodies in the back row; the small ones in front, between the back row's columns, so none hides another
    const AT: Record<string, [number, number]> = {
      dungbull: [-9, -3.5], fourhand: [-4.5, -3.5], bulwark: [0, -3.5], loomback: [4.5, -3.5], longstride: [9, -3.5],
      snapjack: [-6.8, 2.0], burrowsnout: [-2.4, 2.4], puffram: [0.9, 2.8], tankfrog: [3.6, 2.8], gravelmaw: [6.6, 2.4],
    };
    ARCHETYPES.forEach((a) => {
      const [x, z] = AT[a.id] ?? [0, 0];
      pens.push({ g: archetypeGenome(a, 3), title: a.name.toUpperCase(), sub: `${JOB[a.job].name} · ${speciesName(a.base)}`, x, z, yaw: -0.5 });
    });
    focus.set(0, 0.8, -0.6); dist = 24; yaw = 12; pitch = 24;
    caption.textContent = 'The ten archetypes (V9 2.3), each sculpted from its genome:\nthe base species with the table\'s regions spliced in';
  } else {
    const [sa, sb] = (P.get('cross') ?? 'stiltwool,mossback').split(','), [vsp, vslot] = (P.get('vial') ?? `${sb}:extra`).split(':');
    const A = wildGenome(sa, 101), B = wildGenome(sb, 202);
    const vial = makeVial(vsp, vslot as Slot);
    const o: SpliceOpts = { vials: vial ? [vial] : [], target: 'a' };
    fc = forecast(A, B, o);
    // the litter: seeded births until three distinct bodies that took the splice
    const r = new Rand(Number(P.get('seed') ?? 9)), seen = new Set<string>();
    for (let k = 0; k < 400 && kids.length < 3; k++) {
      const log: BirthLog = { spliced: [], failed: [], mutated: [] }, g = breed(A, B, r, o, log);
      if (vial && !log.spliced.length) continue;
      const sig = bodySig(g); if (seen.has(sig)) continue;
      seen.add(sig); kids.push({ g, log });
    }
    pens.push({ g: A, title: `${speciesName(sa).toUpperCase()} (MOTHER)`, sub: describe(A), x: -1.2, z: -6.6, yaw: -1.0 });
    pens.push({ g: B, title: `${speciesName(sb).toUpperCase()} (FATHER)`, sub: describe(B), x: 3.4, z: -5.4, yaw: -1.0 });
    const kyaw = ((P.has('kyaw') ? Number(P.get('kyaw')) : -150) * Math.PI) / 180;
    focus.set(1.0, 1.1, -0.8); dist = 15; yaw = 40; pitch = 20;
    kids.forEach((k, i) => pens.push({ g: k.g, title: `${lineageName(k.g).toUpperCase()} #${i + 1}`, sub: describe(k.g) + (k.log.mutated.length ? ` · MUTATED ${k.log.mutated.join(', ').toUpperCase()}` : ''), x: -4.4 + i * 4.4, z: 1.4, yaw: kyaw }));
    caption.textContent = `${speciesName(sa)} x ${speciesName(sb)}, ${vial ? `${speciesName(vsp)} ${vslot} vial on the ${speciesName(sa)}, splice ${Math.round((fc.slots.find((s) => s.spliceP > 0)?.spliceP ?? 0) * 100)}%` : 'no vial'}\n`
      + `forecast:\n  ${fc.lines.join('\n  ')}`;
  }
  if (P.has('yaw')) yaw = Number(P.get('yaw'));
  if (P.has('pitch')) pitch = Number(P.get('pitch'));
  if (P.has('dist')) dist = Number(P.get('dist'));
  if (P.has('fx')) focus.set(Number(P.get('fx')), Number(P.get('fy') ?? 1), Number(P.get('fz') ?? 0));

  // the beasts: sculpted from their genomes (the bestiary's recipes, composed per donor when spliced)
  const anims: Animator[] = [];
  const t0 = performance.now();
  for (const p of pens) {
    const d = designOf(p.g), m = buildSpeciesModel(d), { mesh, bones } = makeInstance(m), an = new Animator(m.rig, bones, mesh);
    mesh.position.set(p.x, 0, p.z); mesh.rotation.y = p.yaw; mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh); mesh.updateMatrixWorld(true);
    for (let t = 0; t < 0.5; t += 1 / 30) an.update(1 / 30, { speed: 0, turn: 0, state: 'idle', act: 0, lookYaw: 0, lookPitch: 0, ground: () => 0, air: 0 });
    anims.push(an);
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    label(p.title, p.sub, new THREE.Vector3(p.x, box.max.y + 0.25, p.z));
    console.log(`beast ${p.title}: ${d.name}, ${d.splice ? 'spliced ' + JSON.stringify(d.splice) : 'wild'}, L ${m.rig.length.toFixed(2)} m, tris ${(m.geo.index?.count ?? 0) / 3}`);
  }
  console.log(`beasts: ${pens.length} sculpted in ${Math.round(performance.now() - t0)} ms`);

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
    update() { for (const an of anims) an.update(1 / 60, { speed: 0, turn: 0, state: 'idle', act: 0, lookYaw: 0, lookPitch: 0, ground: () => 0, air: 0 }); },
    render(post, t) {
      resetGrade(post.grade); post.grade.vig = 0.2; post.grade.bloom = 0.2;
      post.render(scene, cam, undefined, t);
      for (const l of labels) { v.copy(l.p).project(cam); l.el.style.left = `${((v.x + 1) / 2) * innerWidth}px`; l.el.style.top = `${((1 - v.y) / 2) * innerHeight}px`; }
    },
    resize(w, h) { cam.aspect = w / h; cam.updateProjectionMatrix(); place(); },
  });
  (window as unknown as { __beasts: unknown }).__beasts = {
    tests, forecast: fc, kids, pens, cam, focus,
    setCam: (y: number, p: number, d: number) => { yaw = y; pitch = p; dist = d; place(); },
  };
}
