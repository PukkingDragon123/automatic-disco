// EXTANT's entry (DESIGN.md 15/17): the engine and the routes (title over the living valley, a run, CENTURY, the
// evolution tree) and the QA hooks: ?test=core starts a run at once and exposes window.__ex; ?century=1 shows a
// CENTURY of a made-up group; ?species= ?mode= ?seed= pick the run.
import './ui/style.css';
import './ui/pixel.css';
import { Engine } from '../app/engine';
import { Input } from '../app/input';
import { Game, type RunEnd } from './game/play';
import { Hud } from './ui/hud';
import { Title } from './ui/title';
import { CenturyView } from './ui/century';
import { Skills } from './ui/skills';
import { loadMeta, saveMeta } from './sim/progress';
import { PLAYABLE } from './sim/species';
import { baseGenome, type Genome } from './sim/genome';
import type { CenturyResult } from './sim/century';
import type { Cause } from './sim/vitals';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const engine = new Engine(canvas);
const input = new Input(canvas);
const meta = loadMeta();
const q = new URLSearchParams(location.search);
let game: Game | null = null, title: Title | null = null, cent: CenturyView | null = null, skills: Skills | null = null;
let veilEl: HTMLElement | null = null, lastMode: 'pack' | 'solo' = 'pack', token = 0;

function veil(text: string | null) {
  if (text === null) { veilEl?.remove(); veilEl = null; return; }
  if (!veilEl) { veilEl = document.createElement('div'); veilEl.className = 'ex-loading'; ui.appendChild(veilEl); }
  veilEl.textContent = text;
}
function clearOverlays() {
  title?.dispose(); title = null; cent?.dispose(); cent = null; skills?.dispose(); skills = null;
}
async function toTitle() {
  const my = ++token;
  clearOverlays();
  veil('Hollow River');
  const G = await Game.create({ sp: 'rhakka', mode: 'solo', seed: 4242, attract: true }, input, meta);
  if (my !== token) { G.dispose(); return; }
  engine.setScreen(G); game = G; veil(null);
  title = new Title(ui, meta, { start: (sp, mode, lin) => void start(sp, mode, lin), skills: (sp) => openSkills(sp, null) });
}
async function start(sp: string, mode: 'pack' | 'solo', lineage: boolean, seed?: number) {
  const my = ++token;
  clearOverlays();
  lastMode = mode;
  const L = lineage && meta.lineage && meta.lineage.sp === sp ? meta.lineage : null;
  veil(L ? `Year ${L.year}. Generation ${L.gen}.` : 'Hollow River');
  const G = await Game.create({ sp, mode, seed: seed ?? L?.worldSeed ?? ((Math.random() * 1e9) | 0), genome: L?.genome ?? null, year: L?.year ?? 0 }, input, meta);
  if (my !== token) { G.dispose(); return; }
  engine.setScreen(G); game = G; veil(null);
  G.hud = new Hud(G, ui, {
    skills: (open) => { if (open) openSkills(sp, G); else { skills?.dispose(); skills = null; } },
    endLife: () => { if (G.player && !G.player.dead) { G.player.vit.die('exposure'); G.kill(G.player, 'ended by choice', null); } },
    title: () => void toTitle(),
  });
  G.onEnd = (e) => showCentury(e);
}
function openSkills(sp: string, G: Game | null) {
  skills?.dispose();
  const base: Genome | null = meta.lineage?.sp === sp ? meta.lineage.genome : null;
  skills = new Skills(ui, meta, sp, base, () => { skills?.dispose(); skills = null; if (G) G.skills = false; else title?.sync(); });
}
function showCentury(e: RunEnd) {
  if (game) { game.frozen = true; game.hud?.dispose(); game.hud = null; }
  cent = new CenturyView(ui, e, {
    next: () => void start(e.sp, lastMode, true),
    fresh: () => void toTitle(),
    title: () => void toTitle(),
  }, (res, genome) => record(e, res, genome));
}
/** the run is history: EP for the verdict, the lineage carried on (or ended) */
function record(e: RunEnd, res: CenturyResult, genome: Genome): number {
  meta.runs++;
  meta.history.push({ sp: e.sp, gen: e.gen, verdict: res.verdict, p: res.p, cause: e.cause, minutes: e.minutes });
  if (meta.history.length > 40) meta.history.shift();
  const ep = res.verdict === 'EXTANT' ? 3 : res.verdict === 'ENDANGERED' ? 1 : 0;
  meta.ep += ep;
  if (res.verdict === 'EXTINCT') { if (meta.lineage?.sp === e.sp) meta.lineage = null; }
  else meta.lineage = { sp: e.sp, gen: e.gen + 1, genome, year: e.year + 100, worldSeed: (Math.random() * 1e9) | 0, predators: e.input.predators };
  saveMeta(meta);
  return ep;
}

// ------------------------------------------------------------------------------------------------ QA hooks
const wait = (f: () => boolean, ms = 15000) => new Promise<boolean>((res) => { const t0 = performance.now(); const k = () => (f() ? res(true) : performance.now() - t0 > ms ? res(false) : setTimeout(k, 50)); k(); });
/** advance the game frame by frame (no drawing) until f holds: headless browsers draw too slowly to wait on */
const run = (f: () => boolean, frames = 600) => { for (let i = 0; i < frames && !f(); i++) engine.step(1 / 60, false); return f(); };
const ex = {
  get G() { return game; },
  /** an animal beside the player */
  spawn(sp = 'lofthorn', dx = 8, dz = 0, age = 0.5) { const G = game!, P = G.player!; return G.spawn(sp, P.pos.x + dx, P.pos.z + dz, { age }).id; },
  /** a carcass in front (made if none), bite, tear, swallow: the stomach afterwards */
  async eatChunk() {
    const G = game!, P = G.player!;
    let k = G.feed.nearCarcass(P, 14);
    if (!k) {
      const d = P.reach + 1.6, c = G.spawn('lofthorn', P.pos.x + Math.sin(P.face) * d, P.pos.z + Math.cos(P.face) * d, { age: 0.3 });
      G.kill(c, 'predation', P); k = G.feed.of(c);
    }
    await wait(() => !!k!.c.body);
    P.face = Math.atan2(k.c.pos.x - P.pos.x, k.c.pos.z - P.pos.z);
    // E held through the bite and the tug (the hook holds the key the player would)
    input.keys.add('e');
    try {
      if (!G.feed.playerBite(P)) return { ok: false, why: 'no bite' };
      run(() => !!G.feed.tug?.grip, 240);
      const before = P.st.load, grip = !!G.feed.tug?.grip;
      const torn = G.feed.tearNow(P);
      run(() => !G.feed.tug, 240);
      engine.step(1 / 60, true);
      return { ok: P.st.load > before, grip, torn, load: +P.st.load.toFixed(3), pieces: P.st.pieces.map((p) => `${p.kind}:${p.mass.toFixed(2)}`), chunks: G.facts.chunks, items: G.feed.items.length };
    } finally { input.keys.delete('e'); }
  },
  /** fill the bowel and pass it: the scat on the ground */
  async poop() {
    const G = game!, P = G.player!;
    P.st.bowel = Math.max(P.st.bowel, P.st.bowelCap * 0.6); P.st.bowelMeat = P.st.bowel * 0.7; P.busy = 0;
    const ok = G.feed.poop(P);
    run(() => G.feed.scats.length > 0, 240);
    await wait(() => G.feed.scats.length > 0, 1000);
    engine.step(1 / 60, true);
    return { ok, scats: G.feed.scats.length, bowel: +P.st.bowelFill.toFixed(2) };
  },
  /** a mate of the group (made if none), mating, the clutch laid; hatch: true hatches it now */
  async breed(hatch = true) {
    const G = game!, P = G.player!;
    let m = G.creatures.find((c) => c.group === 1 && !c.isPlayer && !c.dead && c.sp.id === P.sp.id && c.sex !== P.sex);
    if (!m) m = G.spawn(P.sp.id, P.pos.x + 3, P.pos.z, { age: 0.4, group: 1, genome: baseGenome(P.sp.id, 99), sex: P.sex === 'f' ? 'm' : 'f' });
    m.bond = 80;
    G.brood.mate(P, m);
    G.brood.lay(P.sex === 'f' ? P : m, P.sex === 'f' ? m : P);
    const eggs = G.brood.nests.reduce((s, n) => s + n.eggs.length, 0);
    if (hatch) for (const n of G.brood.nests) for (const e of [...n.eggs]) { n.eggs.splice(n.eggs.indexOf(e), 1); e.mesh.removeFromParent(); G.brood.hatch(n, e.g, e.mother); }
    return { eggs, group: G.creatures.filter((c) => c.group === 1 && !c.dead).length, gens: G.estab.gens };
  },
  /** end the life now (the run goes to CENTURY after the fade) */
  kill(cause: Cause = 'predation') { game?.die(cause); run(() => !!cent, 400); return ex.state(); },
  state() {
    const G = game, P = G?.player;
    return {
      route: cent ? 'century' : title ? 'title' : G ? (G.over ? 'dying' : 'run') : 'none',
      sp: P?.sp.id, stage: P?.stage, age: P ? +P.age.toFixed(3) : null,
      vit: P ? { energy: +P.vit.energy.toFixed(1), hydration: +P.vit.hydration.toFixed(1), stamina: +P.vit.stamina.toFixed(0), health: +P.vit.health.toFixed(0), fatigue: +P.vit.fatigue.toFixed(0) } : null,
      stomach: P ? { load: +P.st.load.toFixed(2), fill: +P.st.fill.toFixed(2), bowel: +P.st.bowelFill.toFixed(2) } : null,
      creatures: G?.creatures.length, bodies: G?.creatures.filter((c) => c.body).length, group: G?.estab.alive, facts: G ? { chunks: G.facts.chunks, kills: G.facts.kills.length, den: G.facts.den, juveniles: G.facts.juveniles } : null,
      clock: G?.clock.clock(), season: G?.clock.season, over: G?.over ?? null,
      century: cent?.res ? { verdict: cent.res.verdict, p: cent.res.p } : null, ep: meta.ep,
    };
  },
  /** advance n frames by dt without waiting for the display */
  step(n = 60, dt = 1 / 60) { for (let i = 0; i < n; i++) engine.step(dt, i === n - 1); return ex.state(); },
};
(window as unknown as { __ex: typeof ex }).__ex = ex;

// ------------------------------------------------------------------------------------------------ boot
engine.start();
if (q.get('century')) {
  const sp = PLAYABLE.includes(q.get('species') ?? '') ? q.get('species')! : 'rhakka';
  const g = baseGenome(sp, 3);
  showCentury({ sp, gen: 2, cause: 'old age', minutes: 24, year: 0, genomes: [g], input: { sp, genome: g, seed: 11, pop: 10, adults: 6, diversity: 0.5, cells: 14, den: true, food: 0.62, established: false, predators: 0.5 } });
} else if (q.get('test') || q.get('species')) {
  const sp = PLAYABLE.includes(q.get('species') ?? '') ? q.get('species')! : 'rhakka';
  void start(sp, q.get('mode') === 'solo' ? 'solo' : 'pack', false, Number(q.get('seed') ?? 1));
} else void toTitle();
