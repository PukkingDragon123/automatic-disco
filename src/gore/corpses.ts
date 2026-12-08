// GORE · CORPSES AND BUTCHERY. A beast killed in a fight stays where it fell (the world's own rot never clears it while
// there is anything on it) until it is butchered through the normal item path: the pod's claw (an arm in reach, or the
// carrier's winch grab beyond it) works it like any other claw source (colony/salvage.ts ext), stroke by stroke:
//   DNA    a tissue sample first: the ranch's carcass() puts 3 samples (its species) in the stores and the gene bank
//   HIDE   the hide comes off in strips: the carcass shows raw flesh where it was (a wound over the whole body)
//   MEAT   cut away a portion at a time: the carcass sinks and darkens as it is emptied
//   BONE   what is left goes as bone: the last stroke takes the last of it (the body leaves as items, never pops)
// A severed limb lying about is a source too (its meat, then its bone). Yields scale with the body's mass, like the
// self-detonation remnant's table (fauna: meat mass*0.02, bone mass*0.008, 1 hide).
//   corpses.provider(x, z)  what salvage asks (combat/system.ts hooks it in)
//   corpses.add(c)          a corpse to keep (every combat death; the ragdoll moves it)
//   corpses.list            the records (QA)
import * as THREE from 'three';
import type { Game } from '../game/game';
import type { Creature } from '../game/creature';
import type { ExtClaw } from '../colony/salvage';
import { ITEMS } from '../factory/items';
import { floatText } from '../ui/floatText';
import type { Gore, LivePiece } from './gore';
import { fluidOf } from './fluids';
import { goreSfx } from './sounds';
import { speciesName } from '../beasts/species';

export type Stage = 'dna' | 'hide' | 'meat' | 'bone' | 'done';
export interface Corpse {
  c: Creature; born: number;
  yields: { meat: number; bone: number; hide: number };
  got: { meat: number; bone: number; hide: number; dna: number };
  stage: Stage;
  /** strokes left in the stage */
  left: number;
  claw: ExtClaw | null;
}
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const _v = new THREE.Vector3();

export class Corpses {
  readonly list: Corpse[] = [];
  private limbClaws = new WeakMap<LivePiece, ExtClaw>();
  constructor(readonly g: Game, readonly gore: Gore) {}
  has(c: Creature) { return this.list.some((x) => x.c === c); }
  of(c: Creature) { return this.list.find((x) => x.c === c) ?? null; }
  add(c: Creature): Corpse {
    const o = this.of(c); if (o) return o;
    const m = Math.max(1, c.mass);
    const yields = { meat: Math.max(1, Math.round(m * 0.02)), bone: Math.max(1, Math.round(m * 0.008)), hide: c.sp.design.lineage === 'arthropod' || c.sp.design.lineage === 'mollusc' ? 0 : 1 };
    const k: Corpse = { c, born: this.g.world.time, yields, got: { meat: 0, bone: 0, hide: 0, dna: 0 }, stage: 'dna', left: 1, claw: null };
    if (!this.spId(c)) { k.stage = yields.hide ? 'hide' : 'meat'; k.left = yields.hide ? 1 : yields.meat; }
    this.list.push(k);
    return k;
  }
  private spId(c: Creature): string | null { const id = (c.sp.design as unknown as { beast?: string }).beast; return id ?? null; }
  private name(c: Creature) { const id = this.spId(c); try { return id ? speciesName(id) : c.sp.name; } catch { return c.sp.name; } }

  /** each frame: corpses keep (the world's rot never takes one that still has something on it) */
  update() {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const k = this.list[i], c = k.c;
      if (!this.g.world.creatures.includes(c)) { this.list.splice(i, 1); continue; }
      if (k.stage !== 'done') { c.rot = Math.min(c.rot, 240); c.bio = Math.max(c.bio, 0.5); }
    }
  }

  // ------------------------------------------------------------------ the claw
  provider(x: number, z: number): ExtClaw | null {
    for (const k of this.list) {
      if (k.stage === 'done') continue;
      const c = k.c, ch = this.gore.chestOf(c, _v);
      const d = Math.min(Math.hypot(ch.x - x, ch.z - z), Math.hypot(c.x - x, c.z - z));
      if (d < c.radius + 0.7) return (k.claw ??= this.claw(k));
    }
    for (const lp of this.gore.piecesNear(x, z, 0.9)) if (lp.limb && !lp.harvested) { let e = this.limbClaws.get(lp); if (!e) { e = this.limbClaw(lp); this.limbClaws.set(lp, e); } return e; }
    return null;
  }
  private item(st: Stage) { return st === 'hide' ? 'hide' : st === 'meat' ? 'meat' : st === 'bone' ? 'bone' : 'meat'; }
  private claw(k: Corpse): ExtClaw {
    const self = this, c = k.c, f = fluidOf(c);
    let just: string | null = null;
    return {
      get name() { return `${self.name(c)} carcass`; },
      get item() { return just ?? self.item(k.stage); },
      stroke: 2.5,
      work(dt: number, tip: THREE.Vector3) {
        just = null;
        // the knife in it: blood wells and drips off the claw, wet sounds
        if (Math.random() < dt * 6) self.gore.spray.emit(tip.x + rnd(-0.1, 0.1), tip.y, tip.z + rnd(-0.1, 0.1), rnd(-0.4, 0.4), rnd(0.3, 1.4), rnd(-0.4, 0.4), rnd(0.012, 0.026), f, 2);
        if (Math.random() < dt * 1.2) goreSfx('gore-squelch', 1, self.g.audible(tip.x, tip.z) * 0.5);
      },
      done(tip: THREE.Vector3) { const r = self.stroke(k, tip); just = r.item; return r.n; },
    };
  }
  /** one stroke on a corpse: what comes off (n of item), the stage moving on */
  private stroke(k: Corpse, tip: THREE.Vector3): { n: number; item: string } {
    const c = k.c, g = this.g, st = k.stage, now = g.world.time;
    const skin = this.gore.skinOf(c);
    k.left--;
    let n = 0;
    if (st === 'dna') {
      const id = this.spId(c), R = (g as unknown as { beasts?: { carcass(sp: string, x?: number, z?: number): number } }).beasts;
      const got = id && R ? R.carcass(id, tip.x, tip.z) : 0;
      k.got.dna += got;
      floatText(g, tip.x, tip.y + 1.3, tip.z, got ? `+${got} TISSUE SAMPLES` : 'NO SAMPLE TAKEN', got ? 'good' : 'info', { life: 1.6 });
      goreSfx('gore-squelch', 1.2, g.audible(tip.x, tip.z) * 0.6);
    } else if (st === 'hide') {
      n = 1; k.got.hide++;
      // flayed: the raw body where the hide was
      if (skin) { const ch = this.gore.chestOf(c, new THREE.Vector3()), rp = new THREE.Vector3(); skin.rest(ch, rp); skin.wound(rp, c.sp.pheno.length * 0.75, now, true); const hips = c.anim.bones[0].getWorldPosition(new THREE.Vector3()); skin.rest(hips, rp); skin.wound(rp, c.sp.pheno.length * 0.6, now, true); }
      goreSfx('gore-rip', Math.max(0.7, c.size), g.audible(tip.x, tip.z));
    } else if (st === 'meat') {
      n = 1; k.got.meat++;
      const left = 1 - k.got.meat / Math.max(1, k.yields.meat);
      // emptied: the carcass sinks into itself and darkens
      c.shrink = 0.62 + 0.38 * Math.max(0, left);
      c.fx.decay.value = Math.max(c.fx.decay.value, 0.25 + 0.5 * (1 - left));
      goreSfx(Math.random() < 0.5 ? 'gore-rip' : 'gore-squelch', Math.max(0.7, c.size), g.audible(tip.x, tip.z));
      this.gore.mark(tip.x + rnd(-0.3, 0.3), tip.z + rnd(-0.3, 0.3), rnd(0.3, 0.5), fluidOf(c), 1);
    } else if (st === 'bone') {
      n = 1; k.got.bone++;
      c.shrink = Math.max(0.2, c.shrink - 0.4 / Math.max(1, k.yields.bone));
      goreSfx('gore-crunch', Math.max(0.7, c.size), g.audible(tip.x, tip.z));
    }
    const item = n && !ITEMS[this.item(st)] ? '' : this.item(st);
    if (k.left <= 0) this.next(k);
    if (k.stage === 'done') {
      // the last of it went into the claw: the body is gone as items
      try { g.emit('corpse-butchered' as never, { id: c.id, x: c.x, z: c.z, got: k.got } as never); } catch { /* listener */ }
      this.gore.forget(c);
      g.world.remove(c);
      const i = this.list.indexOf(k); if (i >= 0) this.list.splice(i, 1);
    }
    return { n: item ? n : 0, item: item || 'meat' };
  }
  private next(k: Corpse) {
    const order: Stage[] = ['dna', 'hide', 'meat', 'bone', 'done'];
    let i = order.indexOf(k.stage);
    for (;;) {
      i++; k.stage = order[i];
      if (k.stage === 'done') return;
      k.left = k.stage === 'hide' ? k.yields.hide : k.stage === 'meat' ? k.yields.meat : k.yields.bone;
      if (k.left > 0) return;
    }
  }
  /** a severed limb: its meat, then its bone */
  private limbClaw(lp: LivePiece): ExtClaw {
    const self = this, sz = lp.p.size, f = lp.f;
    let meat = Math.max(1, Math.round(lp.p.mass * 0.25)), bone = 1, just: string | null = null;
    const name = lp.c ? `${self.name(lp.c)} ${lp.p.size > 0.6 ? 'leg' : 'limb'}` : 'severed limb';
    return {
      name, stroke: 2,
      get item() { return just ?? (meat > 0 ? 'meat' : 'bone'); },
      work(dt: number, tip: THREE.Vector3) { just = null; if (Math.random() < dt * 4) self.gore.spray.emit(tip.x, tip.y, tip.z, rnd(-0.3, 0.3), rnd(0.2, 1), rnd(-0.3, 0.3), rnd(0.01, 0.022), f, 2); },
      done(tip: THREE.Vector3) {
        if (meat > 0) { meat--; just = 'meat'; goreSfx('gore-squelch', 1, self.g.audible(tip.x, tip.z) * 0.6); lp.p.mesh.scale.multiplyScalar(0.88); return 1; }
        bone--; just = 'bone';
        goreSfx('gore-crunch', Math.max(0.8, sz * 2), self.g.audible(tip.x, tip.z) * 0.6);
        // the bone goes with the claw: the piece itself flies to the crate
        const obj = lp.p.mesh;
        self.gore.takePiece(lp, true);
        return { n: 1, obj };
      },
    };
  }
}
