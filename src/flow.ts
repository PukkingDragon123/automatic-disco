// The run (V9): the title -> NEW COLONY (a world from the star system, the odds) -> the site pick on that world
// (ui/planetScreen: the orbital survey, a region, the drop point) -> the descent and the landing (game/descent.ts),
// where Teo Barrera waits -> hold the site or burn out -> the site pick again ... -> hold enough regions and the
// world becomes you (ascension) -> it hangs in the archive. The run (genes, designs, helix, the planet's map) is
// saved between regions, as save format v9 (older saves are not loaded: the title asks for a new colony).
// There is no ship in orbit any more: the space game is MERIDIAN (space.html, src/space), which this never imports.
import type { Engine } from './app/engine';
import type { Input } from './app/input';
import { Game, type GameOpts } from './game/game';
import { openLab } from './ui/forge';
import { TreeScreen } from './ui/tree';
import { openSkillTree } from './ui/skillTree';
import { PlanetScreen } from './ui/planetScreen';
import { GameDescent, bonusFor } from './game/descent';
import type { Region } from './world/region';
import { AscendScreen, type ArchiveEntry } from './ui/menu';
import { loadLook } from './game/babyLook';
import { makePlanet, owned, type Planet, type PRegion, type RState } from './world/planet';
import { Run, type PlantPrefab } from './game/run';
import { RES, type Res } from './game/skills';
import type { Design } from './life/design';
import { GENE } from './life/genes';
import { el, panel, ui, Btn, toast } from './ui/kit';
import { sfx } from './audio/audio';
import { setEmpireHost, settledLanding } from './empire/host';
import { recordSlot, SAVE_V } from './ui/title/saves';

interface Save {
  /** the save format (V9: 9); anything else is an older game's save and is not loaded */
  v: number;
  planet: number; states: RState[]; landings: number;
  run: {
    seed: number; genes: [string, number, string][]; helix: number; designs: Design[];
    /** Unit 07's progression: raw materials, skills and core cells, plant prefabs, run-level milestones */
    res?: Partial<Record<Res, number>>; skills?: { owned?: string[]; points?: number }; plants?: PlantPrefab[]; flags?: Record<string, number>;
    /** each region's works (buildings, recipes, stores, workers), by region seed */
    factories?: Record<string, unknown>;
    /** v6 progression (src/research: mastery, research, upgrades, events) */
    prog?: unknown;
    /** v7 the empire (src/empire: settlements, roads and rail, trade routes, convoys, diplomacy) */
    empire?: unknown;
  };
}
const SK = 'oddworld.save', AK = 'oddworld.archive';
/** a drop with no pin of its own: the pod comes down on the region's own landing site */
const AUTO_PIN = { x: -1, z: -1 };
const read = <T>(k: string, d: T): T => { try { const s = localStorage.getItem(k); return s ? (JSON.parse(s) as T) : d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage off */ } };

export class Flow {
  planet: Planet | null = null;
  run: Run | null = null;
  landings = 0;
  private inherit: string[] = [];
  /** the region being played (its works are written into the run when the run is saved) */
  game: Game | null = null;
  constructor(readonly engine: Engine, readonly input: Input) {
    // v7: the empire travels between its settlements (src/empire/travel.ts) and saves with the run
    setEmpireHost({ planet: () => this.planet, run: () => this.run, game: () => this.game, save: () => this.persist(), visit: (r, o) => this.land(r, o.drop, o.opts ?? {}) });
  }

  /** MENU v8: the title screen (src/ui/title): CONTINUE, NEW COLONY, LOAD, SETTINGS, CODEX, QUIT */
  title(o: { quick?: boolean } = {}) { this.game = null; void import('./ui/title/index').then((m) => m.openTitle(this, o)); }
  /** NEW COLONY's launch (src/ui/title/newgame.ts): the run, the odds, the world, then the site pick on it (the region
   *  chosen in the panel is dived into at once) */
  newColony(cfg: { seed: number; difficulty: number; world: number; region: number | null }) {
    this.startRun(cfg.seed);
    const f = this.run!.flags as Record<string, number>;
    f['difficulty'] = cfg.difficulty;
    f['meta.created'] = Math.round(Date.now() / 1000);
    if (cfg.region !== null) { f['site.world'] = cfg.world; f['site.region'] = cfg.region + 1; }
    this.choosePlanet(cfg.world);
    this.sitePick({ pick: cfg.region, note: 'CHOOSE A REGION, THEN THE DROP POINT. TEO BARRERA WAITS SOMEWHERE DOWN THERE.' });
  }
  /** CONTINUE: the live save, back down to the settlement it was saved in (else the site pick); false: no v9 save */
  continueRun(): boolean {
    if (!this.loadSave()) return false;
    const run = this.run!, planet = this.planet!;
    const emp = (run as unknown as { empire?: { live?: number; seat?: number; settlements?: { id: number; region: number }[] } }).empire;
    const s = emp?.settlements?.find((x) => x.id === emp.live) ?? emp?.settlements?.find((x) => x.id === emp?.seat) ?? emp?.settlements?.[0];
    const r = s ? planet.regions[s.region] : null;
    const settled = r ? settledLanding(run, r) : null;
    if (r && settled) this.land(r, undefined, settled);
    else this.sitePick();
    return true;
  }
  /** a new run: the star system's seed (the world is chosen on NEW COLONY) */
  startRun(seed: number) { this.run = new Run(seed); this.planet = null; this.landings = 0; this.inherit = []; }
  ensureRun() { if (!this.run) this.startRun(Math.floor(Math.random() * 1e9)); }
  /** the world picked on NEW COLONY */
  choosePlanet(seed: number) { if (!this.planet || this.planet.seed !== seed) { this.planet = makePlanet(seed); this.landings = 0; } this.persist(); }
  /** the pod is away: the region loop starts (the descent plays in the game) */
  landAt(r: PRegion, pin: { x: number; z: number }) {
    // a region that already holds one of the empire's settlements is resumed, not dropped on again
    const settled = settledLanding(this.run, r); if (settled) { this.land(r, undefined, settled); return; }
    this.land(r, { pin, first: this.landings === 0 });
  }
  save() { this.persist(); }
  /** load the saved run without leaving the screen */
  loadSave(): boolean {
    const s = read<Save | null>(SK, null); if (!s || s.v !== SAVE_V) return false;
    this.planet = makePlanet(s.planet); s.states.forEach((st, i) => { if (this.planet!.regions[i]) this.planet!.regions[i].state = st; });
    const run = new Run(s.run.seed);
    for (const [id, lvl, from] of s.run.genes) if (GENE[id]) { run.add(id, from, 0); run.genes.get(id)!.level = lvl; }
    run.helix = s.run.helix;
    for (const k of RES) run.res[k] = Math.max(0, Number(s.run.res?.[k]) || 0);
    run.skills.load(s.run.skills);
    run.plants = Array.isArray(s.run.plants) ? s.run.plants.filter((p) => p && typeof p.name === 'string') : [];
    if (s.run.flags) Object.assign(run.flags, s.run.flags);
    if (s.run.factories && typeof s.run.factories === 'object') run.factories = s.run.factories;
    if (s.run.prog && typeof s.run.prog === 'object') (run as unknown as { prog?: unknown }).prog = s.run.prog;
    if (s.run.empire && typeof s.run.empire === 'object') (run as unknown as { empire?: unknown }).empire = s.run.empire;
    for (const d of s.run.designs) run.reg.add(d, 'veyr', null, 'design', 0);
    this.run = run; this.landings = s.landings;
    return true;
  }
  newWorld(seed: number, inherit: string[]) {
    this.planet = makePlanet(seed); this.run = new Run(seed); this.landings = 0; this.inherit = inherit;
    for (const g of inherit) if (GENE[g]) this.run.add(g, 'offspring', 0);
    this.persist();
    this.sitePick({ note: inherit.length ? `YOUR OFFSPRING CARRIES ${inherit.map((g) => GENE[g]?.name.toUpperCase()).join(', ')}` : `A NEW WORLD. CHOOSE WHERE TO FALL.` });
  }
  private persist() {
    if (!this.planet || !this.run) return;
    const r = this.run;
    try { this.game?.factory?.store(); } catch (e) { console.error('factory save', e); }
    const save = {
      v: SAVE_V, planet: this.planet.seed, states: this.planet.regions.map((x) => x.state), landings: this.landings,
      run: { seed: r.seed, genes: [...r.genes.values()].map((g) => [g.id, g.level, g.from]), helix: r.helix, designs: r.reg.list.filter((s) => s.owner === 'veyr' && s.role === 'design').map((s) => s.design),
        res: { ...r.res }, skills: r.skills.toJSON(), plants: r.plants, flags: r.flags, factories: r.factories, prog: (r as unknown as { prog?: unknown }).prog, empire: (r as unknown as { empire?: unknown }).empire },
    } satisfies Save;
    write(SK, save);
    // MENU v8: file it as this expedition's slot (LOAD's save cards: thumbnail, world, settlements, play time)
    try { recordSlot(save, this); } catch (e) { console.error('save slot', e); }
  }
  /** the site pick: the run's world from orbit (ui/planetScreen: a region, its ground survey, the drop point); DEPLOY
   *  starts the descent at once (no carrier any more: the pod falls from the PATHFINDER's old orbit) */
  sitePick(o: { note?: string; pick?: number | null } = {}) {
    this.game = null;
    const p = this.planet!;
    this.engine.setScreen(new PlanetScreen(p, {
      canLand: (r) => (r.state === 'veyr' ? 'Already yours.' : r.state === 'lost' ? 'Burnt out. Nothing will take root here again.' : null),
      onLand: (r, lz) => this.landAt(r, lz ?? AUTO_PIN), onBack: () => this.title({ quick: true }), note: o.note, pick: o.pick ?? undefined, back: 'TITLE',
    }));
  }

  // ------------------------------------------------------------------ a region
  /** drop: the pod is in the air over this region (the game starts in descent mode; the landing is where it comes down) */
  land(r: PRegion, drop?: { pin: { x: number; z: number }; first: boolean }, extra?: Partial<GameOpts>) {
    const p = this.planet!, run = this.run!;
    this.landings++;
    for (const s of run.reg.list) s.alive = 0;
    const engine = this.engine;
    const gopts: GameOpts = {
      seed: r.seed, biome: r.biome, pal: p.palKey, regionName: r.name, run, story: this.landings === 1, danger: r.danger, landing: drop && drop.pin !== AUTO_PIN ? drop.pin : undefined, descent: !!drop,
      ...(extra ?? {}),
      hooks: {
        openBuilder: (game) => openLab(engine, game),
        openLab: (game) => openLab(engine, game),
        openTree: (game) => engine.push(new TreeScreen(game.run.reg, {
          close: () => engine.pop(), time: game.world.time,
          evolve: (sp) => openLab(engine, game, sp),
        })),
        openSkills: (game) => openSkillTree(engine, game),
        openMenu: (game) => this.pause(game, r),
        onWin: (game) => this.won(game, r),
        onLose: (game) => this.lost(game, r),
      },
    };
    const g: Game = new Game(engine, this.input, gopts);
    this.game = g;
    g.veyr.res.helix += run.helix;
    engine.setScreen(g);
    if (this.landings > 1 && !extra) toast(`You fall on <b>${r.name}</b>. Everything you have absorbed came with you.`, 'story', 5000);
    if (drop) new GameDescent({
      game: g, lz: drop.pin === AUTO_PIN ? { ...g.region.landing } : drop.pin, first: drop.first, planetName: p.name,
      onDone: (res) => { const b = bonusFor(res.grade); if (b.cells || Object.keys(b.res).length) toast(`Drop ${res.grade === 'BULLSEYE' ? '<b>dead on the pin</b>' : 'scored'}: ${b.text.toLowerCase()}.`, 'good', 6000); },
    });
  }
  /** a region's outcome as a v7 kit panel (src/ui/hud7/pause.ts) */
  private result(title: string, sub: string, lines: string[], btn: string, then: () => void, tone: 'yellow' | 'red' = 'yellow') {
    void import('./ui/hud7/pause').then((m) => m.openResult({ title, sub, lines, key: btn, tone, then }));
  }

  private stats(g: Game) {
    const c = g.colony, b = g.factory?.buildings?.length ?? 0, sp = g.run.reg.list.filter((s) => s.owner === 'veyr' && s.role === 'design').length;
    return [`Held for ${c?.sol ?? 1} sol${(c?.sol ?? 1) === 1 ? '' : 's'}: ${b} building${b === 1 ? '' : 's'} raised.`, `${sp} creature design${sp === 1 ? '' : 's'} filed in the lab.`];
  }
  private won(g: Game, r: PRegion) {
    const p = this.planet!;
    r.state = 'veyr'; g.paused = true;
    this.run!.helix = g.veyr.res.helix;
    this.persist(); sfx('absorb', 0.7, 1);
    const n = owned(p);
    this.result('REGION SECURED', `${r.name} is held. ${n} of ${p.goal} regions.`, this.stats(g), n >= p.goal ? 'THE WORLD IS OURS' : 'CHOOSE THE NEXT SITE', () => { this.game = null; if (n >= p.goal) this.ascend(); else this.sitePick(); });
  }
  private lost(g: Game, r: PRegion) {
    const p = this.planet!;
    r.state = 'lost'; g.paused = true; sfx('crack', 2, 1);
    if (!owned(p)) {
      write(SK, null);
      this.result('SETTLEMENT LOST', `${r.name} failed and nothing else on this world holds. The mission is over.`, this.stats(g), 'BACK TO THE TITLE', () => { this.game = null; this.title(); }, 'red');
    } else {
      this.run!.helix = g.veyr.res.helix; this.persist();
      this.result('SETTLEMENT LOST', `${r.name} failed. Your other settlements still hold.`, this.stats(g), 'CHOOSE THE NEXT SITE', () => { this.game = null; this.sitePick(); }, 'red');
    }
  }
  private ascend() {
    const p = this.planet!, run = this.run!;
    const look = loadLook();
    this.engine.setScreen(new AscendScreen(p, look.name, () => {
      const a = read<ArchiveEntry[]>(AK, []);
      a.push({ seed: p.seed, name: p.name, date: new Date().toISOString().slice(0, 10), species: run.reg.list.length, genes: [...run.genes.keys()], regions: owned(p) });
      write(AK, a); write(SK, null);
      this.title();
    }));
  }
  /** Esc on the planet: the v7 pause panel (src/ui/hud7/pause.ts: RESUME, SAVE, QUIT TO TITLE) */
  private pause(g: Game, r: PRegion) {
    void import('./ui/hud7/pause').then((m) => m.openPause(g, { region: r.name, save: () => { this.run!.helix = g.veyr.res.helix; g.colony?.save?.(); this.persist(); }, quit: () => { this.game = null; this.title(); } }));
  }

}
