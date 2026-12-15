// Breeding (DESIGN.md 9): a den or nest claimed by lying at one spot; courtship (the Mating call answered by a bonded
// adult, a display, then mating behind a tasteful fade); eggs laid in the nest, guarded, hatching after the species'
// incubation; hatchlings inherit both parents' genomes with mutation, follow their mother and grow. A compatible
// animal of another species (same body-plan family, genetic distance under the threshold, trust ≥ 70) can sire or bear
// a hybrid with parts of both.
import * as THREE from 'three';
import type { Game } from './play';
import type { Creature } from './creature';
import { compatible } from './calls';
import { inherit } from '../sim/genome';
import { Rand } from '../../core/rand';
import { inkless } from './look';

export interface Nest { x: number; z: number; eggs: { g: Record<string, number | string>; mother: Creature; t: number; mesh: THREE.Mesh }[]; ring: THREE.Mesh }
const eggGeo = new THREE.SphereGeometry(1, 14, 10).scale(1, 1.32, 1);

export class Brood {
  readonly nests: Nest[] = [];
  den: THREE.Vector3 | null = null;
  private lieT = 0; private matingT = 0; private pending: { mother: Creature; father: Creature; t: number }[] = [];
  fade = 0;
  private r = new Rand(77);
  constructor(readonly G: Game) {}
  /** does `o` answer the caller's Mating call? */
  answers(caller: Creature, o: Creature): boolean {
    const trust = this.G.rel.get(o.id, caller.id).trust;
    const kind = compatible(caller, o, trust);
    if (!kind) return false;
    if (kind === 'same') return o.group === caller.group ? o.bond >= 60 : trust >= 60;
    return true;
  }
  /** the player lies down: after a while at one dry spot it becomes the den */
  lie(P: Creature, dt: number) {
    if (this.den && P.dist(this.den) < 8) return;
    this.lieT += dt;
    if (this.lieT > 4 && this.G.W.depth(P.pos.x, P.pos.z) < 0.05) {
      this.den = P.pos.clone(); this.lieT = 0;
      this.G.facts.den = true;
      this.G.toast('This is your den. Sleep here; eggs are laid here.');
      this.nests.push({ x: P.pos.x, z: P.pos.z, eggs: [], ring: this.ringMesh(P.pos, P.length * 0.6) });
    }
  }
  stopLie() { this.lieT = 0; }
  private ringMesh(p: THREE.Vector3, r: number) {
    // a scraped hollow: trodden earth inside, a low rim of pulled-up grass and soil, ragged, fading into the ground
    const W = this.G.W, N = W.noise, seg = 56, rings = 7, pos: number[] = [], col: number[] = [], idx: number[] = [];
    for (let j = 0; j <= rings; j++) {
      const t = j / rings;
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2, jit = 1 + N.n2(p.x + Math.cos(a) * 2.5, p.z + Math.sin(a) * 2.5) * 0.25;
        const rr = r * (0.08 + 0.92 * t) * (t > 0.55 ? jit : 1), x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        const prof = t < 0.6 ? -0.05 * (1 - t / 0.6) : t < 0.85 ? 0.06 * Math.sin(((t - 0.6) / 0.25) * Math.PI / 2) : 0.06 * (1 - (t - 0.85) / 0.15);
        pos.push(x, W.height(p.x + x, p.z + z) - p.y + 0.025 + prof * r, z);
        const k = 0.75 + 0.5 * (N.n2((p.x + x) * 1.9, (p.z + z) * 1.9) * 0.5 + 0.5), dry = THREE.MathUtils.smoothstep(t, 0.4, 0.75);
        col.push((0.19 + dry * 0.2) * k, (0.15 + dry * 0.15) * k, (0.09 + dry * 0.07) * k, t > 0.86 ? (1 - t) / 0.14 : 1);
      }
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const a = j * seg + i, b = j * seg + ((i + 1) % seg), c = a + seg, d = b + seg;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, inkless(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 1, depthWrite: false, side: THREE.DoubleSide })));
    m.position.set(p.x, p.y, p.z); m.receiveShadow = true; m.renderOrder = 1; this.G.scene.add(m);
    return m;
  }
  update(dt: number) {
    const G = this.G, P = G.player;
    // courting animals walk up to their caller and display; close and together for a while, they mate
    for (const c of G.creatures) {
      if (c.mode !== 'court' || c.dead) continue;
      const t = c.target; if (!t || t.dead) { c.mode = 'idle'; continue; }
      const d = c.dist(t);
      if (d > 3) { const s = c.topSpeed('walk'); c.want.set((t.pos.x - c.pos.x) / d * s, 0, (t.pos.z - c.pos.z) / d * s); c.gait = 'walk'; }
      else { c.want.set(0, 0, 0); c.face = Math.atan2(t.pos.x - c.pos.x, t.pos.z - c.pos.z); if (c.modeT % 2 < dt) void c.body?.act('mate'); }
      if (d < 4.5) {
        this.matingT += dt;
        if (this.matingT > 3) { this.matingT = 0; c.mode = 'follow'; this.mate(t, c); }
      }
      if (c.modeT > 40) c.mode = 'idle';
    }
    // a mated female lays her clutch at the den (or where she stands)
    for (const p of [...this.pending]) {
      p.t -= dt;
      if (p.t > 0 || p.mother.dead) { if (p.mother.dead) this.pending.splice(this.pending.indexOf(p), 1); continue; }
      this.pending.splice(this.pending.indexOf(p), 1);
      this.lay(p.mother, p.father);
    }
    // eggs: incubate (cold and unguarded slow it), then hatch
    for (const n of this.nests) for (const e of [...n.eggs]) {
      const guarded = G.creatures.some((c) => c.group === 1 && !c.dead && c.dist(n) < 15);
      e.t -= dt * (guarded ? 1 : 0.6) * (G.clock.night ? 0.8 : 1);
      e.mesh.rotation.z = e.t < 8 ? Math.sin(G.clock.t * 18) * 0.15 : 0;
      if (e.t <= 0) { n.eggs.splice(n.eggs.indexOf(e), 1); e.mesh.removeFromParent(); this.hatch(n, e.g, e.mother); }
    }
    this.fade = Math.max(0, this.fade - dt * 0.6);
    void P;
  }
  /** courtship done: a fade, then (if the female is fertile) a clutch on the way */
  mate(a: Creature, b: Creature) {
    const G = this.G, mother = a.sex === 'f' ? a : b, father = a.sex === 'f' ? b : a;
    this.fade = 1.6;
    G.rel.note(a.id, b.id, 'mated', 1, G.clock.t); G.rel.note(b.id, a.id, 'mated', 1, G.clock.t);
    if (a.sp.id !== b.sp.id) { G.toast(`A cross: ${a.sp.name} × ${b.sp.name}.`); if (b.group !== 1) { b.group = 1; b.bond = 70; } }
    this.pending.push({ mother, father, t: 18 });
    G.toast(mother.isPlayer ? 'You will lay your clutch soon. Get to the den.' : `${mother.sp.name} will lay her clutch at the den.`);
  }
  lay(mother: Creature, father: Creature) {
    const G = this.G, sp = mother.sp;
    const at = this.den && mother.dist(this.den) < 60 ? this.den : mother.pos;
    let n = this.nests.find((x) => Math.hypot(x.x - at.x, x.z - at.z) < 10);
    if (!n) { n = { x: at.x, z: at.z, eggs: [], ring: this.ringMesh(at.clone ? at.clone() : new THREE.Vector3(at.x, at.y, at.z), mother.length * 0.6) }; this.nests.push(n); }
    const k = Number(mother.g.fertility ?? 0.5) * 0.6 + 0.7;
    const count = Math.max(1, Math.round(this.r.int(sp.brood.clutch[0], sp.brood.clutch[1]) * k));
    const size = Math.cbrt(mother.mass) * 0.028;
    const mat = inkless(new THREE.MeshStandardMaterial({ color: 0xd8cfb8, roughness: 0.55 }));
    for (let i = 0; i < count; i++) {
      const g = inherit(mother.g, father.g, this.r);
      const mesh = new THREE.Mesh(eggGeo, mat);
      const a = i / count * Math.PI * 2, rr = count > 1 ? size * 1.8 : 0;
      mesh.position.set(n.x + Math.sin(a) * rr, G.W.height(n.x, n.z) + size * 1.1, n.z + Math.cos(a) * rr);
      mesh.scale.setScalar(size); mesh.castShadow = true;
      G.scene.add(mesh);
      n.eggs.push({ g, mother, t: sp.brood.incubate * (father.g.fastgrow ? 0.8 : 1), mesh });
    }
    G.toast(`${count} eggs in the nest. Guard them.`);
  }
  hatch(n: Nest, g: Record<string, number | string>, mother: Creature) {
    const G = this.G;
    const c = G.spawn(String(g.sp), n.x + (Math.random() - 0.5) * 2, n.z + (Math.random() - 0.5) * 2, { age: 0.004, group: mother.group || 1, genome: g, sex: Math.random() < 0.5 ? 'f' : 'm' });
    c.mother = mother; c.bond = 75; c.parents = [mother.id, String(g.line ?? '')];
    if (g.hybrid) G.facts.hybrids++;
    G.sound('ex-hatch', c.pos, 0.6, 0.9);
    G.toast(g.hybrid ? `A hybrid hatches: ${g.hybrid}.` : `A ${c.sp.name} hatchling.`);
  }
}
