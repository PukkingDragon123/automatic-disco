// The ascension finale (AscendScreen): the newsreel at the end of a world. The regions go over one by one, the
// borders dissolve, a flag goes up; then back to the title. (MENU v8: the old "void" main menu that lived here, the
// carrier VANGUARD with words built from blocks and the floating apple, is gone: the title is src/ui/title.)
import * as THREE from 'three';
import type { Screen } from '../app/engine';
import { type Post, resetGrade } from '../gfx/post';
import { el, ui } from './kit';
import { makeGlobe, stars, type Globe } from './globe';
import type { Planet } from '../world/planet';
import { VEYR } from '../world/palette';
import { Fx } from '../game/fx';
import { Cinema } from '../game/cinema';
import { csfx } from './cineAudio';
import { mat, tex, roundelTex, Pix } from './cineKit';
import { fontVars } from './cineUI';
import { RAMPS } from '../art/palette';
import { pkey } from './kit/panel';

/** a world claimed for the archive (flow.ts keeps the list in 'oddworld.archive') */
export interface ArchiveEntry { seed: number; name: string; date: string; species: number; genes: string[]; regions: number }

const V3 = THREE.Vector3;
const CSS = `.mn3 { position: fixed; inset: 0; pointer-events: none !important; z-index: 3; }
.mn3 > * { pointer-events: auto; }`;
let styled = false;
function style() {
  fontVars();
  if (styled) return; styled = true;
  const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
}

// ================================================================== ASCENSION
/** the newsreel at the end of a world: the regions go over one by one, the borders dissolve, a flag goes up */
export class AscendScreen implements Screen {
  private scene = new THREE.Scene(); private fxScene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(32, 1, 0.05, 200);
  private globe: Globe; private root: HTMLDivElement;
  private cine: Cinema; private fx: Fx;
  private flag = new THREE.Group(); private cloth: THREE.Mesh; private clothBase: Float32Array;
  private t = 0; private flipped = 0; private order: number[];
  private finished = false;
  constructor(readonly planet: Planet, readonly name: string, readonly done: () => void) {
    style();
    this.scene.background = new THREE.Color(0x02040a);
    this.scene.add(stars(1800, 80));
    this.fx = new Fx(this.fxScene, this.scene);
    const hemi = new THREE.HemisphereLight(0xdde8ff, 0x302820, 1.4); this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff0dc, 2.4); key.position.set(-3, 4, 5); this.scene.add(key);
    this.globe = makeGlobe(planet, 1); this.scene.add(this.globe.group);
    this.order = planet.regions.filter((r) => r.state !== 'veyr').map((r) => r.id);
    // the flag: a pole, a cloth with the Corps roundel, planted at the top of the world
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.34, 6), mat({ color: RAMPS.steel[6], phong: true })); pole.position.y = 0.17; this.flag.add(pole);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), mat({ color: RAMPS.brass[5], phong: true })); knob.position.y = 0.345; this.flag.add(knob);
    const fp = new Pix(32, 20);
    for (let y = 0; y < 20; y++) for (let x = 0; x < 32; x++) fp.set(x, y, Math.floor(y / 3) % 2 ? RAMPS.paper[4] : RAMPS.stampRed[2]);
    for (let y = 0; y < 11; y++) for (let x = 0; x < 13; x++) fp.set(x, y, RAMPS.slate[1]);
    for (const [x, y] of [[2, 2], [6, 2], [10, 2], [4, 5], [8, 5], [2, 8], [6, 8], [10, 8]]) fp.set(x, y, RAMPS.paper[5]);
    const cg = new THREE.PlaneGeometry(0.2, 0.125, 10, 4); cg.translate(0.1, 0, 0);
    this.cloth = new THREE.Mesh(cg, mat({ map: tex(fp), side: THREE.DoubleSide, flat: false }));
    this.cloth.position.set(0.006, 0.27, 0); this.flag.add(this.cloth);
    this.clothBase = Float32Array.from((cg.attributes.position as THREE.BufferAttribute).array as Float32Array);
    const em = new THREE.Mesh(new THREE.CircleGeometry(0.05, 12), mat({ map: roundelTex() })); (em.material as THREE.MeshLambertMaterial).alphaTest = 0.5; em.position.set(0, 0.05, 0.004); void em;
    this.flag.position.set(0, 1.0, 0); this.flag.scale.setScalar(0.001); this.globe.group.add(this.flag);
    this.root = el('div', 'mn3', ui());
    this.cine = new Cinema({}); this.cine.ui.root.remove(); ui().appendChild(this.cine.ui.root);
    this.cam.position.set(0, 0.4, 4.2); this.cam.lookAt(0, 0, 0);
    void this.run();
  }
  private async run() {
    const P = this.planet, n = this.order.length;
    await this.cine.play(async (c) => {
      c.ui.fade(1, 0);
      c.cam.cut(new V3(0, 0.5, 4.6), new V3(0, 0, 0), 30);
      c.cam.orbit({ center: new V3(0, 0, 0), radius: 4.6, height: 0.5, from: 0, to: 1.4, dur: n * 0.5 + 22, ease: 'inOut', radiusTo: 3.2, heightTo: 1.1 });
      c.fade(0, 2);
      const drone = c.loop('drone', 0.5);
      await c.card('SURVEY COMPLETE', P.name.toUpperCase(), 'UNAA COLONISATION PROGRAMME NEWSREEL', 3.2);
      // the regions go over, one by one
      let k = 0;
      c.task((dt) => {
        k += dt;
        const want = Math.min(n, Math.floor(k / 0.5));
        while (this.flipped < want) {
          const r = P.regions[this.order[this.flipped]]; r.state = 'veyr'; this.flipped++; this.globe.refresh();
          c.sfx('chime', 0.25, 0.8 + this.flipped * 0.05);
          const v = new V3(...r.c).normalize().multiplyScalar(1.02).applyMatrix4(this.globe.group.matrixWorld);
          this.fx.burst(v.x, v.y, v.z, 10, VEYR.vein, { glow: true, speed: 0.25, up: 0.2, size: 3, life: 0.9 });
        }
        return this.flipped >= n;
      });
      const lines = [`${P.name} answers to the UNAA now.`, 'Every root, every river, every beast: logged, tagged, settled.', 'The Concord and the Consortium pack up their landers. The survey is complete.', `${this.name} plants the flag.`];
      for (let i = 0; i < 3; i++) { await c.say(lines[i], { who: 'Newsreel', style: 'film', pitch: 0.75 }); await c.wait(0.4); }
      await c.until(() => this.flipped >= n, n * 0.5 + 2);
      // the borders dissolve
      this.globe.mat.uniforms.uAsc.value = 1; (this.globe.atmo.material as THREE.ShaderMaterial).uniforms.uCol.value.set(VEYR.vein);
      c.sfx('swell', 0.7); c.flash('#c0fff0', 0.6, 0.35);
      await c.wait(0.8);
      // the flag goes up at the top of the world
      c.cam.move({ pos: new V3(0.9, 1.55, 1.9), look: new V3(0, 1.08, 0), fov: 26, dur: 3.5, ease: 'inOut' });
      await c.wait(1.6);
      c.sfx('thud', 0.6); c.sfx('sting', 0.8);
      c.tween(0.9, (u) => this.flag.scale.setScalar(Math.max(0.001, u)), 'outBack');
      await c.say(lines[3], { who: 'Newsreel', style: 'film', pitch: 0.75 });
      drone.set(0.8);
      await c.wait(1.2);
      await c.fade(1, 1.2);
      await c.card(`${P.name.toUpperCase()}`, 'CLAIMED FOR HUMANITY', 'UNAA · WORLD ' + String(P.seed % 1000).padStart(3, '0'), 3.6, 'CLAIMED');
      c.fade(0, 1.2);
      c.cam.cut(new V3(0, 0.35, 3.4), new V3(0, 0, 0), 32);
    }, { name: 'ascend' });
    // make sure the end state holds after a skip
    for (const id of this.order) this.planet.regions[id].state = 'veyr';
    this.flipped = this.order.length; this.globe.refresh(); this.globe.mat.uniforms.uAsc.value = 1; this.flag.scale.setScalar(1);
    this.finished = true;
    // the way out: a kit push key at the foot (the archive is the title's LOAD and CODEX now)
    const b = pkey('BACK TO THE TITLE', () => { csfx('button'); this.dispose(); this.done(); }, { tone: 'yellow', lamp: 'green', hazard: true, w: 240, h: 44, sound: 'confirm' });
    b.style.cssText = 'position:absolute;left:50%;bottom:36px;transform:translateX(-50%)';
    this.root.append(b);
  }
  update(dt: number) {
    this.t += dt;
    this.cine.update(dt);
    this.globe.group.rotation.y += dt * (this.cine.active ? 0.06 : 0.15);
    this.globe.mat.uniforms.uT.value = this.t;
    // the cloth ripples
    const pa = (this.cloth.geometry.attributes.position as THREE.BufferAttribute), arr = pa.array as Float32Array;
    for (let i = 0; i < pa.count; i++) { const x = this.clothBase[i * 3]; arr[i * 3 + 2] = Math.sin(this.t * 6 - x * 40) * x * 0.12; arr[i * 3 + 1] = this.clothBase[i * 3 + 1] - x * x * 0.4; }
    pa.needsUpdate = true;
    this.fx.update(dt, innerHeight, this.cam.fov);
    if (this.cine.active || !this.finished) this.cine.apply(this.cam);
    else { const a = this.t * 0.05; this.cam.position.set(Math.sin(a) * 3.4, 0.35, Math.cos(a) * 3.4); this.cam.lookAt(0, 0, 0); this.cam.updateMatrixWorld(); }
  }
  render(post: Post, t: number) { resetGrade(post.grade); post.grade.bloom = 0.5; post.render(this.scene, this.cam, this.fxScene, t); }
  resize(w: number, h: number) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  dispose() { this.root.remove(); this.cine.dispose(); }
}
