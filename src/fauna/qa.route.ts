// ?test=fauna: the fauna in the real game (story off), under the game's sun, sky and grade.
//   &scene=abilities  (default) every weird ability on a stage: each carrier faces a threat in its own bay; __fq.fire(i)
//                     fires bay i (free: no cost, no cooldown) and pauses the sim after &frames frames for the shot;
//                     __fq.bay(i, dist?, yaw?) frames bay i; __fq.all() the RTS view of every bay
//   &scene=court      courting pairs in the wild (Stilt Dance, Push-up Bob, Moss Offering, Rut Strut, Firefly Code) and
//                     a Breeding Pen pair through the pen gate; __fq.court(i) frames pair i
//   &scene=ai         predators loose among carriers: the AI's own triggers (logged) and courtship in the herds
//   &scene=birds      flocks perched, foraging, flying, soaring, a wader and a displaying peacock: __fq.flock(k), bird(k, i),
//                     display(k), flush(k), birds() (&perch, &ground, &fly, &show, &wade pick other species)
//   &scene=bugs       swarms (glimmerflies flashing, sailwings at flowers, glass darters, a weaver-ant trail) and the four
//                     giants: __fq.swarm(k), bug(k, i), giant(k), walk(k), threaten(k), display(k), night(on), bugs()
// window.__fq: { g, A (abilities), C (courtship), tests, fire, bay, all, court, log, step } for {eval} steps.
// The checks (pure: genes, carriers, inheritance, splicing, odds) log "FAUNA PASS n/n".
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { Game } from '../game/game';
import type { Creature } from '../game/creature';
import { TITAN_BUILD } from '../life/titans';
import { wildDesign } from '../life/design';
import { ABILITY_LIST, ABILITIES } from '../life/abilities/defs';
import { faunaOf } from './system';
import { findYard } from '../beasts/qa.game';
import { runFaunaTests } from './tests';

interface Bay { id: string; user: Creature; foe: Creature | null; x: number; z: number }
/** each ability's stage: its carrier and what it faces */
const STAGE: Record<string, { user: string; foe: string | null; n?: number }> = {
  blood_squirt: { user: 'scaleback', foe: 'gallowneck' },
  autothysis: { user: 'spiracle', foe: 'knuckler', n: 3 },
  bombardier: { user: 'knuckler', foe: 'gallowneck' },
  electric: { user: 'gillnewt', foe: 'woolpuff', n: 3 },
  ink_cloud: { user: 'duskwing', foe: 'gallowneck' },
  quill_volley: { user: 'lancehorn', foe: 'knuckler' },
  glow_lure: { user: 'ribbon', foe: 'woolpuff', n: 2 },
  chroma_camo: { user: 'fanfin', foe: 'gallowneck' },
  sonic_snap: { user: 'shellhunter', foe: 'scaleback' },
  venom_spit: { user: 'reedneck', foe: 'gallowneck' },
  tail_drop: { user: 'woolpuff', foe: 'gallowneck' },
  stomach_oil: { user: 'gapejaw', foe: 'gallowneck' },
  dreamspore: { user: 'mossback', foe: 'gallowneck' },
  quake_drum: { user: 'stiltwool', foe: 'woolpuff', n: 3 },
  sun_mirror: { user: 'gallowneck', foe: 'knuckler' },
};

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  const seed = Number(P.get('seed') ?? 11), biome = (P.get('biome') ?? 'meadow') as import('../world/region').BiomeKey;
  TITAN_BUILD.mode = 'sync';
  // (a crash in the checks is a failed check, not a dead stage)
  const tests = P.get('tests') === '0' ? null : (() => { try { return runFaunaTests(); } catch (e) { return [{ name: 'the checks ran', ok: false, info: String(e) }]; } })();
  const { Game } = await import('../game/game');
  try { localStorage.removeItem(`oddworld.colony.${seed}`); } catch { /* storage off */ }
  const g = new Game(engine, input, { seed, biome, story: false });
  engine.setScreen(g);
  g.cam.edgePan = false;
  // the stages sit in unexplored land: see past the fog of war (&fog=1 keeps it, to check the fauna hides in it)
  if (!P.has('fog')) { g.vision.revealAll = true; g.vision.update(0, true); }
  const F = faunaOf(g)!;
  const A = F.abilities, C = F.courtship;
  const scene = P.get('scene') ?? 'abilities';
  const frames = Number(P.get('frames') ?? 6);
  // no subtitles, toasts or float slips over the shots
  const st = document.createElement('style'); st.textContent = '.sub7,.toast,.toasts{display:none!important}'; document.head.append(st);
  const spawn = (sp: string, x: number, z: number, yaw: number, faction: 'wild' | 'veyr' = 'wild') => {
    const d = wildDesign(sp, g.region.pal, 4000 + sp.length * 31 + Math.round(x * 7 + z * 13));
    const s = g.run.reg.add(d, faction, null, 'grazer', g.world.time);
    const c = g.world.spawn(s, faction, x, z, false);
    if (!c) return null;
    c.yaw = yaw; c.energy = 0.95; c.thirst = 0; c.tired = 0; (c as unknown as { __job?: number }).__job = 1; c.mind = 'idle';
    return c;
  };
  const clearYard = (x0: number, z0: number, x1: number, z1: number) => { const Fl = g.world.flora, cut: number[] = []; Fl.near((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 1, (i) => { if (Fl.x[i] >= x0 && Fl.x[i] <= x1 && Fl.z[i] >= z0 && Fl.z[i] <= z1) cut.push(i); }); for (const i of cut) Fl.remove(i); };
  // keep the stage's wild out of it
  const quiet = (x: number, z: number, r: number) => { for (const c of g.world.creatures) if (!c.dead && c.faction === 'wild' && !(c as unknown as { __job?: number }).__job && Math.hypot(c.x - x, c.z - z) < r) g.world.remove(c); };
  let pauseAt = -1, seen = 0;
  g.update$.push(() => { seen++; if (pauseAt >= 0 && seen >= pauseAt) { g.paused = true; pauseAt = -1; } });
  const look = (x: number, z: number, d = 9, yawDeg = 200) => { g.cam.lookAt(x, z, true); g.cam.dist = g.cam.distGoal = d; g.cam.yaw = g.cam.yawGoal = (yawDeg * Math.PI) / 180; return [x, z]; };
  /** eye d metres from a point at height y (a bird in the air, a bug on a stem): the RTS camera targets the ground, so slide the target down the view ray */
  const aim = (x: number, y: number, z: number, d: number, yawDeg: number) => {
    const yaw = (yawDeg * Math.PI) / 180, up = y - g.world.region.heightAt(x, z) - 0.5;
    let D = d, p = g.cam.pitch(D);
    for (let k = 0; k < 3; k++) { D = Math.max(0.6, d + up / Math.sin(p)); p = g.cam.pitch(D); }
    const s = up / Math.tan(p);
    g.cam.lookAt(x - Math.sin(yaw) * s, z - Math.cos(yaw) * s, true); g.cam.dist = g.cam.distGoal = D; g.cam.yaw = g.cam.yawGoal = yaw;
  };

  const bays: Bay[] = [];
  const pairs: { a: Creature; b: Creature; x: number; z: number; pen: boolean }[] = [];
  const Q = {
    g, A, C, tests, bays, pairs,
    log: () => ({ abilities: A.log.slice(-40), courtship: C.log.slice(-20) }),
    /** fog of war on (the fauna out of sight hides) or off */
    fog: (on: boolean) => { g.vision.revealAll = !on; g.vision.update(0, true); return on; },
    /** fire bay i and pause the sim after n frames (the effect mid-flight) */
    fire: (i: number, n = frames) => {
      const b = bays[i]; if (!b) return 'no bay';
      g.paused = false;
      const ok = A.use(b.user, b.id, b.foe ?? null, { free: true });
      seen = 0; pauseAt = n;
      return `${b.id}: ${ok ? 'fired' : 'FAILED'}`;
    },
    resume: () => { g.paused = false; pauseAt = -1; return true; },
    /** set up another stage in the same game (abilities, court, ai, birds) */
    stage: (n: string) => { g.paused = false; stages[n]?.(); return n; },
    step: (n: number) => { g.paused = false; seen = 0; pauseAt = n; return n; },
    bay: (i: number, d = 6.5, yaw = 200) => { const b = bays[i]; if (!b) return null; return look(b.x, b.z, d, yaw); },
    all: (d = 46, yaw = 200) => { if (!bays.length) return null; const x = bays.reduce((s, b) => s + b.x, 0) / bays.length, z = bays.reduce((s, b) => s + b.z, 0) / bays.length; return look(x, z, d, yaw); },
    court: (i: number, d = 6, yaw = 200) => { const p = pairs[i]; if (!p) return null; return look(p.x, p.z, d, yaw); },
    status: () => bays.map((b) => ({ id: b.id, user: b.user.sp.name, dead: b.user.dead, foe: b.foe ? { mind: b.foe.mind, stun: +b.foe.stunT.toFixed(1), st: A.statusOf(b.foe).map((e) => e.s), hp: Math.round(b.foe.hp) } : null })),
  };
  (window as unknown as { __fq: typeof Q }).__fq = Q;

  const stages: Record<string, () => void> = {
  abilities: () => {
    // five bays a row, three rows: each carrier on the left facing its threat on the right
    const W = 5, gapX = 7, gapZ = 7;
    const [ax, az] = findYard(g, W * gapX, 3 * gapZ);
    clearYard(ax - 2, az - 2, ax + W * gapX + 2, az + 3 * gapZ + 2);
    quiet(ax + W * gapX / 2, az + 1.5 * gapZ, 50);
    ABILITY_LIST.forEach((a, i) => {
      const S = STAGE[a.id]; if (!S) return;
      const x = ax + 1.5 + (i % W) * gapX, z = az + 2 + Math.floor(i / W) * gapZ;
      const user = spawn(S.user, x, z, Math.PI / 2);
      if (!user) return;
      let foe: Creature | null = null;
      const n = S.n ?? 1;
      for (let k = 0; k < n && S.foe; k++) {
        const ang = n === 1 ? 0 : (k - (n - 1) / 2) * 0.7, r = a.effect.k === 'blast' ? 2 + user.radius : Math.min(a.reach * 0.7, 3.2) + user.radius;
        const f = spawn(S.foe, x + Math.cos(ang) * r, z + Math.sin(ang) * r, -Math.PI / 2 + ang * 0.5);
        if (f && !foe) foe = f;
        if (f) { f.target = user.id; f.yaw = Math.atan2(user.x - f.x, user.z - f.z); }
      }
      user.target = foe?.id ?? 0;
      bays.push({ id: a.id, user, foe, x: x + 1.4, z });
    });
    console.log(`FQ abilities: ${bays.length}/${ABILITY_LIST.length} bays at ${ax},${az}: ${bays.map((b) => `${b.id}<${b.user.sp.name}>`).join(', ')}`);
    Q.all();
  },
  court: () => {
    const SPP = ['stiltwool', 'scaleback', 'mossback', 'lancehorn', 'ribbon'];
    const [ax, az] = findYard(g, 30, 10);
    clearYard(ax - 2, az - 2, ax + 32, az + 12);
    quiet(ax + 15, az + 5, 50);
    SPP.forEach((sp, i) => {
      const x = ax + 3 + i * 6, z = az + 4;
      const a = spawn(sp, x - 1.2, z, Math.PI / 2), b = spawn(sp, x + 1.4, z + 0.3, -Math.PI / 2);
      if (!a || !b) return;
      for (const c of [a, b]) { (c as unknown as { __job?: number }).__job = 0; c.mind = 'mate'; c.breedCD = 0; c.cdDisplay = 999; }
      a.mate = b.id; b.mate = a.id;
      C.begin(a, b);
      pairs.push({ a, b, x, z, pen: false });
    });
    // a Breeding Pen pair: tame beasts displaying where they stand, through the pen gate
    const x = ax + 15, z = az + 9;
    const pa = spawn('woolpuff', x - 0.6, z, Math.PI / 2, 'veyr'), pb = spawn('woolpuff', x + 0.6, z, -Math.PI / 2, 'veyr');
    if (pa && pb) { pairs.push({ a: pa, b: pb, x, z, pen: true }); C.penGate(pa, pb); }
    console.log(`FQ court: ${pairs.length} pairs: ${pairs.map((p) => `${p.a.sp.name}${p.pen ? ' (pen)' : ''}: ${C.pairOf(p.a)?.disp.name}`).join(', ')}`);
    Q.court(0);
  },
  ai: () => {
    // carriers in herds, hungry hunters let loose among them: the AI's own triggers
    const [ax, az] = findYard(g, 30, 30);
    quiet(ax + 15, az + 15, 60);
    const herds: string[] = ['scaleback', 'woolpuff', 'mossback', 'stiltwool', 'gapejaw', 'lancehorn'];
    herds.forEach((sp, i) => {
      const hx = ax + 5 + (i % 3) * 10, hz = az + 6 + Math.floor(i / 3) * 14, herd = g.world.newHerd();
      for (let k = 0; k < 3; k++) { const c = spawn(sp, hx + k * 1.6, hz + (k % 2) * 1.4, Math.random() * 6); if (c) { (c as unknown as { __job?: number }).__job = 0; c.herd = herd; g.world.herds.get(herd)!.push(c); } }
    });
    for (const [i, sp] of ['knuckler', 'gallowneck', 'reedneck', 'shellhunter'].entries()) {
      const c = spawn(sp, ax + 3 + i * 8, az + 26, 0);
      if (c) { (c as unknown as { __job?: number }).__job = 0; c.energy = 0.25; c.cdHunt = 0; }
    }
    Q.all(40);
  },
  birds: () => {
    // birds: a finch flock perched in a tree crown, ground foragers, swallows sweeping low, a kite soaring, a peacock
    // displaying (&biome picks the region; the region's own flocks are cleared off the stage)
    const AV = F.avian;
    AV.clear();
    const [ax, az] = findYard(g, 24, 24);
    quiet(ax + 12, az + 12, 60);
    const fl = {
      perch: AV.addFlock(P.get('perch') ?? 'emberfinch', ax + 4, az + 4, 'rest', 8),
      ground: AV.addFlock(P.get('ground') ?? 'frostgrouse', ax + 12, az + 10, 'forage', 6),
      fly: AV.addFlock(P.get('fly') ?? 'ribbonswallow', ax + 12, az + 12, 'soar', 7),
      soar: AV.addFlock('galekite', ax + 14, az + 14, 'soar', 2),
      show: AV.addFlock(P.get('show') ?? 'haloplume', ax + 18, az + 6, 'forage', 2),
      wade: AV.addFlock(P.get('wade') ?? 'sickleheron', ax + 20, az + 20, 'forage', 2),
    };
    Object.assign(Q, {
      AV, fl,
      birds: () => AV.flocks.map((f) => ({ sp: f.sp.id, mode: f.mode, spot: f.spot, at: [Math.round(f.cx), Math.round(f.cz)], states: f.birds.map((b) => b.state).join(','), ready: f.birds.every((b) => !!b.m) })),
      flock: (k: keyof typeof fl, d = 5, yaw = 200) => { const f = fl[k]; if (!f?.birds.length) return null; const n = f.birds.length, c = f.birds.reduce((a, b) => [a[0] + b.x / n, a[1] + b.y / n, a[2] + b.z / n], [0, 0, 0]); aim(c[0], c[1], c[2], d, yaw); return [f.mode, ...c.map((v) => +v.toFixed(1))]; },
      bird: (k: keyof typeof fl, i = 0, d = 2.5, yaw = 200) => { const b = fl[k]?.birds[i]; if (!b) return null; aim(b.x, b.y, b.z, d, yaw); return [b.x, b.y, b.z, b.state]; },
      display: (k: keyof typeof fl = 'show') => { const f = fl[k]; const m = f?.birds.find((b) => b.male) ?? f?.birds[0]; return m ? AV.display(m) : false; },
      flush: (k: keyof typeof fl) => { const f = fl[k]; if (f) AV.flush(f); return !!f; },
    });
    console.log(`FQ birds: ${AV.flocks.map((f) => `${f.sp.id}:${f.mode}@${f.spot}`).join(', ')}`);
    Q.all = () => look(ax + 12, az + 12, 40);
    look(ax + 12, az + 12, 30);
  },
  bugs: () => {
    // invertebrates: four swarms and the four giants on a cleared stage (&night=1 starts at night)
    const IV = F.invert;
    IV.clear();
    const [ax, az] = findYard(g, 30, 30);
    quiet(ax + 15, az + 15, 60);
    const sw = {
      fireflies: IV.addSwarm('glimmerfly', ax + 7, az + 7, 26),
      butterflies: IV.addSwarm('sailwing', ax + 16, az + 7, 9),
      darters: IV.addSwarm('glassdarter', ax + 24, az + 10, 6),
      ants: IV.addSwarm('weaverant', ax + 8, az + 16, 34),
    };
    const gi = {
      beetle: IV.addGiant('ironhorn', ax + 17, az + 15),
      centipede: IV.addGiant('lanternpede', ax + 8, az + 24),
      scorpion: IV.addGiant('siegetail', ax + 23, az + 22),
      octopus: IV.addGiant('mirecrawler', ax + 15, az + 25),
    };
    for (const k of Object.values(gi)) if (k) { k.state = 'rest'; k.dur = 1e9; }
    const night = (on: boolean) => { IV.night = on; g.world.day = on ? 0.78 : 0.32; return on; };
    if (P.get('night') === '1') night(true);
    Object.assign(Q, {
      IV, sw, gi, night,
      bugs: () => ({ swarms: IV.swarms.map((s) => ({ sp: s.sp.id, n: s.bugs.length, ready: !!s.sm, modes: [...new Set(s.bugs.map((b) => b.mode))].join(',') })),
        giants: IV.giants.map((x) => ({ sp: x.sp.id, state: x.state, ready: !!x.m, at: [+x.x.toFixed(1), +x.z.toFixed(1)] })), log: IV.log.slice(-12) }),
      swarm: (k: keyof typeof sw, d = 4, yaw = 200) => { const s = sw[k]; if (!s) return null; const b = s.bugs[0]; return look(b ? (b.x + s.cx) / 2 : s.cx, b ? (b.z + s.cz) / 2 : s.cz, d, yaw); },
      /** frame bug i of a swarm close up and freeze the sim two frames on (resume() to go on) */
      bug: (k: keyof typeof sw, i = 0, d = 1.6, yaw = 200) => { const b = sw[k]?.bugs[i]; if (!b) return null; g.paused = false; aim(b.x, b.y, b.z, d, yaw); seen = 0; pauseAt = 2; return [+b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2), b.mode]; },
      giant: (k: keyof typeof gi, d = 4, yaw = 200) => { const x = gi[k]; return x ? look(x.x, x.z, d, yaw) : null; },
      walk: (k: keyof typeof gi) => { const x = gi[k]; if (!x) return false; x.tx = x.x + 5; x.tz = x.z - 4; x.state = 'walk'; x.t = 0; x.dur = 30; return true; },
      threaten: (k: keyof typeof gi) => { const x = gi[k]; if (!x) return false; x.cdThreat = 0; return IV.threaten(x, x.x + Math.sin(x.yaw) * 3, x.z + Math.cos(x.yaw) * 3); },
      display: (k: keyof typeof gi) => { const x = gi[k]; return x ? IV.display(x) : false; },
    });
    console.log(`FQ bugs: ${IV.swarms.map((s) => s.sp.id).join(', ')} | ${IV.giants.map((x) => x.sp.id).join(', ')}`);
    Q.all = () => look(ax + 15, az + 15, 42);
    look(ax + 15, az + 15, 30);
  },
  };
  (stages[scene] ?? stages.abilities)();
  console.log(`FQ ready: scene=${scene}${tests ? `, FAUNA ${tests.every((t) => t.ok) ? 'PASS' : 'FAIL'} ${tests.filter((t) => t.ok).length}/${tests.length}` : ''}`);
  if (tests) for (const t of tests) if (!t.ok) console.log(`FAUNA FAIL: ${t.name} ${t.info}`);
  void ABILITIES;
}
