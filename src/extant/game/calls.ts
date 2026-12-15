// Calls and sound (DESIGN.md 6): Contact, Alarm, Threat, Mating, Distress and the Roar. Recorded samples only (the
// CC0 creature, impact and ambience recordings already credited in CREDITS.md, played through src/audio), pitched by
// body size. Each call carries by its kind and the caller's size; the group, prey, rivals and predators that hear it
// react: regroup, flee, posture, court, come to defend, or come to investigate a wounded animal.
import { defineSfx } from '../../audio/audio';
import type { Game } from './play';
import type { Creature } from './creature';
import { distance, CROSS_MAX, tr } from '../sim/genome';

export type Call = 'contact' | 'alarm' | 'threat' | 'mating' | 'distress' | 'roar';
export const CALLS: { id: Call; name: string; text: string }[] = [
  { id: 'contact', name: 'Contact', text: 'Where are you? The group gathers to you.' },
  { id: 'alarm', name: 'Alarm', text: 'Danger! The group scatters from the threat.' },
  { id: 'threat', name: 'Threat', text: 'Back off. Rivals posture or yield.' },
  { id: 'mating', name: 'Mating', text: 'Courtship: a bonded adult answers.' },
  { id: 'distress', name: 'Distress', text: 'Help! The group comes. So do predators.' },
  { id: 'roar', name: 'Roar', text: 'The species roar. The weak flee.' },
];
const RANGE: Record<Call, number> = { contact: 120, alarm: 140, threat: 60, mating: 90, distress: 160, roar: 260 };
const G0 = 'sfx/game/', C0 = 'sfx/cine/';
const v = (p: string, n: number, from = 1) => Array.from({ length: n }, (_, i) => `${p}${i + from}`);
let registered = false;
export function registerSounds() {
  if (registered) return; registered = true;
  defineSfx({
    'ex-contact-s': { f: v(G0 + 'call_s_', 5), g: 0.5, e: 0.5, w: 0.25 },
    'ex-contact-l': { f: v(G0 + 'call_l_', 5), g: 0.55, e: 0.45, w: 0.3 },
    'ex-alarm': { f: [G0 + 'call_s_2', G0 + 'call_s_4', G0 + 'court_chirp_1', G0 + 'court_chirp_2'], g: 0.6, r: 1.35, e: 0.4, w: 0.25 },
    'ex-threat': { f: [G0 + 'ab_hiss_1', G0 + 'ab_hiss_2', G0 + 'ab_snakehiss_1', G0 + 'ab_snakehiss_2'], g: 0.65, e: 0.5, w: 0.15 },
    'ex-mating-s': { f: [G0 + 'court_coo_1', G0 + 'court_coo_2', G0 + 'court_hoot_1', G0 + 'court_rattle_1'], g: 0.55, e: 0.5, w: 0.3 },
    'ex-mating-l': { f: [G0 + 'court_bellow_1', G0 + 'court_bellow_2', G0 + 'court_croak_1'], g: 0.6, e: 0.45, w: 0.35 },
    'ex-distress': { f: [C0 + 'scream_1', C0 + 'scream_2', G0 + 'die_1', G0 + 'die_3'], g: 0.55, e: 0.5, w: 0.3 },
    'ex-roar': { f: v(G0 + 'roar_', 4), g: 0.85, r: 0.9, e: 0.45, w: 0.45 },
    'ex-death': { f: v(G0 + 'die_', 4), g: 0.6, e: 0.5, w: 0.25 },
    'ex-bite': { f: [G0 + 'ab_snap_1', G0 + 'ab_snap_2'], g: 0.75, e: 0.35, j: 0.08 },
    'ex-tear': { f: [C0 + 'crunch_1', C0 + 'crunch_2', G0 + 'squelch_1', G0 + 'squelch_3'], g: 0.8, e: 0.3, l: v(G0 + 'squelch_', 4), lg: 0.4 },
    'ex-gulp': { f: [G0 + 'squelch_2', G0 + 'squelch_4', G0 + 'ab_bubble_1'], g: 0.45, r: 0.8, e: 0.4 },
    'ex-drink': { f: [G0 + 'ab_bubble_1', G0 + 'ab_squirt_1', G0 + 'ab_squirt_3'], g: 0.35, r: 0.7, e: 0.3 },
    'ex-poop': { f: v(G0 + 'squelch_', 4), g: 0.5, r: 0.75, e: 0.4 },
    'ex-vomit': { f: [G0 + 'ab_vomit_1'], g: 0.7, e: 0.4 },
    'ex-flies': { f: [G0 + 'bug_buzz_1', G0 + 'bug_buzz_2'], g: 0.25, j: 0.15 },
    'ex-hit': { f: v(G0 + 'hit_', 4), g: 0.8, e: 0.5, l: [C0 + 'rsquelch_1', C0 + 'rsquelch_2'], lg: 0.35 },
    'ex-thud': { f: v(G0 + 'ab_thud_', 3), g: 0.9, e: 0.5, l: v(G0 + 'crack_', 4), lg: 0.3 },
    'ex-whoosh': { f: v(G0 + 'ab_whoosh_', 3), g: 0.4, e: 0.3 },
    'ex-wing': { f: [G0 + 'wing_flap_1', G0 + 'wing_flap_2'], g: 0.45, e: 0.3 },
    'ex-hatch': { f: [G0 + 'birth_1', G0 + 'birth_2'], g: 0.5, l: v(G0 + 'call_s_', 5), lg: 0.25, lr: 1.5 },
  });
}

/** a call: the sound, the ripple (senses view) and everyone's reaction */
export class Calls {
  /** recent calls (senses ripples): where, kind, age, range */
  readonly ripples: { x: number; z: number; t: number; r: number; call: Call; sp: string }[] = [];
  constructor(readonly G: Game) { registerSounds(); }
  call(c: Creature, call: Call) {
    const G = this.G, k = Math.cbrt(c.mass / 60) / c.sp.voice.k ** 1.5;
    const big = c.mass > 300;
    const snd = call === 'contact' ? (big ? 'ex-contact-l' : 'ex-contact-s') : call === 'mating' ? (big ? 'ex-mating-l' : 'ex-mating-s') : 'ex-' + call;
    G.sound(snd, c.pos, Math.max(0.35, k), 1.2);
    void c.body?.act(call === 'roar' ? 'roar' : 'call');
    const R = RANGE[call] * Math.pow(c.mass / 60, 0.18) * (c.g.voice ? 1.4 : 1);
    this.ripples.push({ x: c.pos.x, z: c.pos.z, t: 0, r: R, call, sp: c.sp.id });
    let answered = 0;
    for (const o of G.creatures) {
      if (o === c || o.dead || o.dist(c) > R) continue;
      const same = o.group !== 0 && o.group === c.group;
      switch (call) {
        case 'contact':
          if (same) { if (o.mode !== 'follow' && !o.isPlayer) { o.target = c; o.mode = 'follow'; o.modeT = 0; } answered++; o.bond = Math.min(100, o.bond + 1); }
          break;
        case 'alarm':
          if (same || o.sp.id === c.sp.id || o.sp.diet.meat < 0.3) { o.alarmT = 4; if (!o.isPlayer && o.mode !== 'chase') { o.mode = 'flee'; o.modeT = 0; o.goal = o.pos.clone().sub(c.pos).setY(0).normalize().multiplyScalar(40).add(o.pos); o.threat = null; } }
          break;
        case 'threat': case 'roar':
          if (same) break;
          if (o.strength < c.strength * (call === 'roar' ? 1.2 : 0.9)) { G.rel.note(o.id, c.id, 'threatened', 1, G.clock.t); if (!o.isPlayer) { o.mode = 'flee'; o.modeT = 0; o.threat = c; } }
          else if (!o.isPlayer && (o.sp.id === c.sp.id || o.sp.diet.meat > 0.5)) { o.mode = 'posture'; o.modeT = 0; void o.body?.act('roar'); if (Math.random() < 0.5) setTimeout(() => !o.dead && this.call(o, call), 900); }
          break;
        case 'mating':
          if (!o.isPlayer && G.brood.answers(c, o)) { o.mode = 'court'; o.target = c; o.modeT = 0; answered++; }
          break;
        case 'distress':
          if (same && !o.isPlayer) { o.mode = 'chase'; o.target = c.killer && !c.killer.dead ? c.killer : c.threat; o.modeT = 0; if (!o.target) { o.mode = 'follow'; o.target = c; } }
          else if (o.sp.diet.meat > 0.5 && !o.isPlayer && o.vit.energy < 85) { o.mode = 'wander'; o.goal = c.pos.clone(); o.modeT = 0; }
          break;
      }
    }
    if (call === 'contact' && c.isPlayer) G.facts.answered = Math.max(G.facts.answered, answered);
    if (call === 'mating' && c.isPlayer && !answered) G.toast('No one answers. A mate needs a strong bond (60+) or, across species, trust.');
    return answered;
  }
  update(dt: number) { for (const r of this.ripples) r.t += dt; while (this.ripples.length && this.ripples[0].t > 4) this.ripples.shift(); }
}
/** can these two mate (same species or a compatible cross)? */
export function compatible(a: Creature, b: Creature, trust: number): 'same' | 'cross' | null {
  if (!a.adult || !b.adult || a.sex === b.sex || a.dead || b.dead) return null;
  if (a.sp.id === b.sp.id) return 'same';
  const d = distance(a.g, b.g), max = CROSS_MAX + tr(a.g, 'crossbreed', 0);
  return d < max && trust >= 70 ? 'cross' : null;
}
