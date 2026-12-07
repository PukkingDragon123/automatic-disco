// The title screen's living backdrop (atmosphere only: the menu itself is the 2D kit UI over it, V7). V9: no ship.
// The run's world fills the lower frame from high orbit (planetHD: full resolution, baked from the real regions), the
// system's sun low over its limb, the galaxy and the stars behind (spaceHD); in front, right of centre, the UNAA drop
// pod (the colony's own model, colony/podModel.ts) just released, heat shield turned to the world, turning slowly
// as it falls. The camera drifts and leans after the pointer; the intro pushes in from the dark; the launch chases
// the pod down toward the clouds. Rendered through the game's post pipeline (outlines, bloom, grade).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { type Post, resetGrade } from '../../gfx/post';
import { Bin } from '../deployKit';
import { buildPod, type PodModel } from '../../colony/podModel';
import { makePlanet, type Planet } from '../../world/planet';
import { planetHD, freeBakes, type PlanetHD } from './planetHD';
import { spaceHD, type SpaceHD } from './spaceHD';
import { settings } from '../../settings';

const V3 = THREE.Vector3;
const smooth = (t: number) => t * t * (3 - 2 * t);
const ease = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

export interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number }

export class TitleBackdrop {
  readonly scene = new THREE.Scene();
  readonly fx = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 20000);
  readonly bin = new Bin();
  /** the pod's holder (its fall and slow turn) */
  readonly ship = new THREE.Group();
  readonly pod: PodModel;
  planet: PlanetHD;
  world: Planet;
  readonly space: SpaceHD;
  private key: THREE.DirectionalLight; private rim: THREE.DirectionalLight; private fill: THREE.DirectionalLight; private hemi: THREE.HemisphereLight;
  /** where the camera rests (the composed shot), and the planet's place relative to it */
  private rest: Shot = { pos: new V3(), look: new V3(), fov: 30 };
  private par = new THREE.Vector2(); private parGoal = new THREE.Vector2();
  private t = 0;
  /** the intro push 0 (far, dark) .. 1 (at rest) */
  intro = 1;
  /** the launch 0..1 (the pod falls away toward the world, the camera chases it) */
  launch = 0;
  /** a slow extra drift the panels ask for (0 rest, 1 a little closer and to the side, giving room to a panel) */
  side = 0; private sideK = 0;
  private sunW = new V3(0.72, 0.32, -0.62).normalize();
  /** toward the world's centre from the pod */
  private fall = new V3(0, -1, 0);
  private spin = 0;

  constructor(readonly renderer: THREE.WebGLRenderer, planetSeed = 31337) {
    this.scene.background = new THREE.Color(0x010204);
    const pm = new THREE.PMREMGenerator(renderer);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); this.bin.t(env);
    this.scene.environment = env;
    // the pod, its heat shield to the world (layout turns it), a slight tumble
    this.pod = buildPod();
    this.pod.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    this.pod.root.position.y = -3.2;
    this.ship.add(this.pod.root);
    this.scene.add(this.ship);
    // light: a hard key from the sun's side raking the hull (every panel seam and strut throws a shadow), a cool rim,
    // a thin sky fill and the world's faint planetshine from below
    this.key = new THREE.DirectionalLight(0xfff0dc, 4.2);
    this.key.castShadow = true; const sm = settings.quality === 'high' ? 4096 : 2048; this.key.shadow.mapSize.set(sm, sm); this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.02;
    const sc = this.key.shadow.camera as THREE.OrthographicCamera; sc.left = -7; sc.right = 7; sc.top = 7; sc.bottom = -7; sc.near = 1; sc.far = 200;
    this.rim = new THREE.DirectionalLight(0x9ac0ff, 1.6);
    this.hemi = new THREE.HemisphereLight(0x22304a, 0x3a6a9a, 0.12);
    this.fill = new THREE.DirectionalLight(0x9cc4ff, 0.45);
    this.scene.add(this.key, this.key.target, this.rim, this.fill, this.hemi);
    // the world below and the sky
    this.world = makePlanet(planetSeed);
    this.planet = planetHD(renderer, this.world, { size: settings.quality === 'low' ? 1024 : settings.quality === 'medium' ? 2048 : 4096 });
    this.scene.add(this.planet.group);
    this.space = spaceHD({ seed: 11, sun: this.sunW, gal: new V3(-0.55, 0.62, -0.2), core: new V3(-0.6, 0.15, -0.8), stars: settings.quality === 'low' ? 3500 : 7000 });
    this.scene.add(this.space.group);
    this.layout(16 / 9);
  }

  /** swap the world below (the NEW COLONY panel's pick) */
  setWorld(p: Planet) {
    if (p.seed === this.world.seed) return;
    this.scene.remove(this.planet.group); this.planet.dispose();
    this.world = p;
    this.planet = planetHD(this.renderer, p, { size: settings.quality === 'low' ? 1024 : settings.quality === 'medium' ? 2048 : 4096 });
    this.scene.add(this.planet.group);
    this.layout(this.cam.aspect);
  }

  /** the composition's numbers (QA: __title.bd.tune({...}) then layout) */
  T = { dist: 30, tip: 0.25, camDir: [0.7, -0.2, 0.69] as [number, number, number], shift: 0.26, lift: 0.06, shipYaw: 0.0, PR: 3300, D: 6000, pa: 0.6, pb: -0.32, prot: [0.4, 2.2, 0.15] as [number, number, number], sr: 0.8, su: 0.2, sf: 0.35, kr: 0.85, ku: 0.7, kf: -0.35 };
  tune(o: Partial<TitleBackdrop['T']>) { Object.assign(this.T, o); this.layout(this.cam.aspect); }
  /** compose the shot for the screen's shape: the pod right of centre, the limb across the bottom, the sun on it */
  layout(aspect: number) {
    const r = this.rest, a = Math.max(1, aspect), T = this.T;
    r.fov = a < 1.5 ? 34 : 30;
    // the camera a little above the pod, off its flank (the hatch and the UNAA roundel toward it)
    const shipC = new V3(0, 0, 0);
    const dist = T.dist * Math.max(1, 1.78 / a);
    const cd = new V3(...T.camDir).normalize();
    r.pos.copy(shipC).addScaledVector(cd, dist);
    const fwd0 = shipC.clone().sub(r.pos).normalize(), right0 = new V3().crossVectors(fwd0, new V3(0, 1, 0)).normalize(), up0 = new V3().crossVectors(right0, fwd0);
    // frame it right of centre (the menu takes the left): look a little left of and above its middle
    const tanH = Math.tan(THREE.MathUtils.degToRad(r.fov / 2)) * a;
    r.look.copy(shipC).addScaledVector(right0, -T.shift * dist * tanH).addScaledVector(up0, T.lift * dist);
    const fwd = r.look.clone().sub(r.pos).normalize(), right = new V3().crossVectors(fwd, new V3(0, 1, 0)).normalize(), up = new V3().crossVectors(right, fwd);
    // the planet: far below and ahead, its limb low across the frame, rising to the right
    const dir = fwd.clone().multiplyScalar(Math.cos(T.pa)).addScaledVector(up, -Math.sin(T.pa)).normalize().applyAxisAngle(up, -T.pb);
    this.planet.group.position.copy(r.pos).addScaledVector(dir, T.D);
    this.planet.group.scale.setScalar(T.PR);
    this.planet.group.rotation.set(...T.prot);
    // the sun: just over the limb, right of the pod and behind it (it is rimmed, its near flank in soft shade)
    this.sunW.copy(fwd).multiplyScalar(T.sf).addScaledVector(right, T.sr).addScaledVector(up, T.su).normalize();
    this.planet.sun.copy(this.sunW);
    this.space.sun.copy(this.sunW);
    // the galaxy runs from behind the limb (lower left) up past the sun (upper right), away from the logo
    this.space.orient(right.clone().multiplyScalar(0.62).addScaledVector(up, -0.78), fwd.clone().addScaledVector(right, 0.6).addScaledVector(up, 0.5));
    // the key on the hull is cheated off the sun (as a film would): raking along its flank, so every plate seam, strut
    // and tank shows; the sun in the frame still rims its top edges
    // the pod's heat shield (its -y) turned toward the world, its flank to the camera: the fall direction with most of
    // its part along the line of sight taken out (T.tip of it kept, so the shield's rim shows)
    this.fall.copy(this.planet.group.position).sub(shipC).normalize();
    const down = this.fall.clone().addScaledVector(fwd, -this.fall.dot(fwd) * (1 - T.tip)).normalize();
    this.ship.quaternion.setFromUnitVectors(new V3(0, -1, 0), down);
    this.key.position.copy(right).multiplyScalar(T.kr).addScaledVector(up, T.ku).addScaledVector(fwd, -T.kf).normalize().multiplyScalar(100); this.key.target.position.set(0, 0, 0);
    this.rim.position.copy(fwd).multiplyScalar(0.6).addScaledVector(right, -1).addScaledVector(up, 0.5).normalize().multiplyScalar(60);
    this.fill.position.copy(fwd).multiplyScalar(-0.7).addScaledVector(right, 0.35).addScaledVector(up, -0.6).normalize().multiplyScalar(60);
  }

  /** pointer in -1..1 (the camera leans after it) */
  point(x: number, y: number) { this.parGoal.set(x, y); }

  update(dt: number, w: number, h: number) {
    this.t += dt;
    const t = this.t;
    this.par.lerp(this.parGoal, 1 - Math.exp(-dt * 1.4));
    this.sideK += (this.side - this.sideK) * (1 - Math.exp(-dt * 1.6));
    const r = this.rest;
    const fwd = r.look.clone().sub(r.pos).normalize(), right = new V3().crossVectors(fwd, new V3(0, 1, 0)).normalize(), up = new V3().crossVectors(right, fwd);
    // the drift: a slow figure of eight, a breath in and out
    const k = ease(this.intro), L = smooth(Math.max(0, Math.min(1, this.launch)));
    const pos = r.pos.clone()
      .addScaledVector(right, Math.sin(t * 0.045) * 5 + this.par.x * 4 + this.sideK * 10)
      .addScaledVector(up, Math.sin(t * 0.07) * 2.2 + this.par.y * 2.4)
      .addScaledVector(fwd, Math.sin(t * 0.03) * 3 - (1 - k) * 120 + this.sideK * 8);
    const look = r.look.clone().addScaledVector(right, this.par.x * 1.5 + this.sideK * 7).addScaledVector(up, this.par.y * 0.8 + (1 - k) * 10);
    // the launch: the pod falls away toward the world, the camera chases it down
    if (L > 0) {
      const podAt = this.fall.clone().multiplyScalar(L * L * 90);
      this.ship.position.copy(podAt);
      const chase = podAt.clone().addScaledVector(this.fall, -9).addScaledVector(up, 2.5).addScaledVector(right, 1.5);
      pos.lerp(chase, Math.min(1, L * 1.3));
      look.lerp(podAt.clone().addScaledVector(this.fall, 30), Math.min(1, L * 1.6));
    } else this.ship.position.set(0, 0, 0);
    this.cam.position.copy(pos); this.cam.lookAt(look);
    this.cam.rotateZ(Math.sin(t * 0.05) * 0.012 + (1 - k) * 0.05);
    this.cam.fov = r.fov * (1 + (1 - k) * 0.18) * (1 - L * 0.25); this.cam.aspect = w / Math.max(1, h); this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    // the pod turns slowly about its axis as it falls, a slight nutation
    this.spin += dt * 0.08;
    this.pod.root.rotation.set(Math.sin(t * 0.21) * 0.03, this.spin, Math.sin(t * 0.17) * 0.03);
    this.pod.update(t, dt, { power: 1 });
    this.planet.group.rotation.y += dt * 0.0035;
    this.planet.update(dt, t);
    this.space.setK(0.25 + 0.75 * k);
    this.space.update(this.cam, h, t, { c: this.planet.group.position, r: this.planet.group.scale.x });
  }

  render(post: Post, t: number, fade = 0) {
    resetGrade(post.grade);
    post.grade.bloom = 0.55; post.grade.sat = 1.04; post.grade.vig = 0.55;
    post.grade.lift.setRGB(0.004, 0.008, 0.018); post.grade.gain.setRGB(1.02, 1.0, 0.97);
    post.U.uFade.value = Math.max(0, Math.min(1, fade)); (post.U.uFadeCol.value as THREE.Color).setRGB(0, 0, 0);
    post.render(this.scene, this.cam, this.fx, t);
  }

  dispose() {
    this.planet.dispose(); this.space.dispose(); this.bin.dispose(); freeBakes(this.renderer);
    this.pod.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry?.dispose(); });
  }
}
