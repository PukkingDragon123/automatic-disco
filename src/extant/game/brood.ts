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
    // a scraped hollow: a disc that follows the ground, dipping in the middle, painted with trodden earth and a rim of
    // pulled-up grass, twigs and soil (the texture carries the ragged edge, the mesh only the gentle bowl)
    const W = this.G.W, seg = 48, rings = 8, R = r * 1.35, rot = Math.random() * Math.PI * 2, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    pos.push(0, W.height(p.x, p.z) - p.y + 0.03 - 0.05 * r, 0); uv.push(0.5, 0.5);
    for (let j = 1; j <= rings; j++) {
      const t = j / rings;
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2, x = Math.cos(a) * R * t, z = Math.sin(a) * R * t;
        const prof = t < 0.55 ? -0.05 * (1 - t / 0.55) : t < 0.8 ? 0.035 * Math.sin(((t - 0.55) / 0.25) * Math.PI) : 0;
        pos.push(x, W.height(p.x + x, p.z + z) - p.y + 0.03 + prof * r, z); uv.push(0.5 + Math.cos(a + rot) * t * 0.5, 0.5 + Math.sin(a + rot) * t * 0.5);
      }
    }
    for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i);
    for (let j = 0; j < rings - 1; j++) for (let i = 0; i < seg; i++) {
      const a = 1 + j * seg + i, b = 1 + j * seg + ((i + 1) % seg), c = a + seg, d = b + seg;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, inkless(new THREE.MeshStandardMaterial({ map: nestTexture(), transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })));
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

/** the painted scrape: soft-edged trodden earth, a shadowed inner wall, a rim of straw, twigs and clods (one texture, shared) */
let nestTex: THREE.Texture | null = null;
function nestTexture(): THREE.Texture {
  if (nestTex) return nestTex;
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d')!, r = new Rand(9071), C = S / 2;
  const rad = (a: number) => 0.62 + 0.05 * Math.sin(a * 3 + 1.3) + 0.03 * Math.sin(a * 7 + 0.4);
  // the disturbed earth: blotches, densest in the bowl, thinning raggedly towards the edge
  for (let k = 0; k < 900; k++) {
    const a = r.range(0, Math.PI * 2), d = Math.pow(r.next(), 0.7) * rad(a) * S * 0.5, x = C + Math.cos(a) * d, y = C + Math.sin(a) * d, s = r.range(10, 34);
    const l = r.range(24, 36), gr = c.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, `hsla(${r.range(26, 36)},${r.range(22, 34)}%,${l}%,${r.range(0.16, 0.3)})`); gr.addColorStop(1, `hsla(30,28%,${l}%,0)`);
    c.fillStyle = gr; c.fillRect(x - s, y - s, s * 2, s * 2);
  }
  // the inner wall's shade, lit from no particular side (the sun does the rest)
  const sh = c.createRadialGradient(C, C, S * 0.16, C, C, S * 0.31);
  sh.addColorStop(0, 'rgba(30,22,14,0.22)'); sh.addColorStop(0.75, 'rgba(30,22,14,0.32)'); sh.addColorStop(1, 'rgba(30,22,14,0)');
  c.fillStyle = sh; c.beginPath(); c.arc(C, C, S * 0.31, 0, Math.PI * 2); c.fill();
  // the rim: clods, then dry grass and twigs laid roughly round the bowl
  for (let k = 0; k < 260; k++) {
    const a = r.range(0, Math.PI * 2), d = (rad(a) * 0.52 + r.range(-0.05, 0.06)) * S, x = C + Math.cos(a) * d, y = C + Math.sin(a) * d, s = r.range(3, 9);
    c.fillStyle = `hsla(${r.range(24, 34)},${r.range(20, 30)}%,${r.range(20, 34)}%,${r.range(0.5, 0.85)})`;
    c.beginPath(); c.ellipse(x, y, s, s * r.range(0.5, 0.9), r.range(0, 3.14), 0, Math.PI * 2); c.fill();
  }
  c.lineCap = 'round';
  for (let k = 0; k < 1400; k++) {
    const a = r.range(0, Math.PI * 2), d = (rad(a) * 0.5 + r.range(-0.09, 0.09) * (r.next() < 0.2 ? 2.2 : 1)) * S, x = C + Math.cos(a) * d, y = C + Math.sin(a) * d;
    const tw = r.next() < 0.12, len = tw ? r.range(22, 52) : r.range(8, 26), dir = a + Math.PI / 2 + r.range(-0.6, 0.6);
    c.strokeStyle = tw ? `hsla(${r.range(22, 30)},${r.range(18, 30)}%,${r.range(16, 26)}%,0.9)` : `hsla(${r.range(36, 48)},${r.range(24, 40)}%,${r.range(36, 58)}%,${r.range(0.55, 0.9)})`;
    c.lineWidth = tw ? r.range(1.6, 3.2) : r.range(0.7, 1.6);
    c.beginPath(); c.moveTo(x - Math.cos(dir) * len / 2, y - Math.sin(dir) * len / 2);
    c.quadraticCurveTo(x + r.range(-3, 3), y + r.range(-3, 3), x + Math.cos(dir) * len / 2, y + Math.sin(dir) * len / 2); c.stroke();
  }
  // a few crushed fronds and down feathers in the bowl
  for (let k = 0; k < 40; k++) {
    const a = r.range(0, Math.PI * 2), d = r.range(0, 0.26) * S, x = C + Math.cos(a) * d, y = C + Math.sin(a) * d;
    c.strokeStyle = `hsla(${r.range(34, 46)},${r.range(10, 24)}%,${r.range(44, 62)}%,${r.range(0.3, 0.6)})`; c.lineWidth = r.range(0.6, 1.2);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + r.range(-8, 8), y + r.range(-8, 8)); c.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.smooth = true;
  return (nestTex = t);
}
