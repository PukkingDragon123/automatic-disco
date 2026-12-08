// MERIDIAN's flow (space.html, V9 section 3): TITLE -> CREW PICK -> the asteroid BASE.
//   title()        the rock turning under the stars; CONTINUE (when a base is saved) / NEW MISSION
//   pick()         three of the eight for the landing party
//   start(crew)    a fresh rock, the lander in its cave, the three stepping out; saved at once
//   continue()     the saved base as it was left
//   settings()     the SETTINGS screen (title key, the HUD's CFG, Esc with nothing selected, F10 anywhere)
// The base saves itself into 'meridian.save1' (flags.base) every 20 s and on each goal (BaseScreen's `save`). Losing
// (the crew dead, the air gone) offers NEW MISSION / TITLE from the game-over panel.
// QA: start(crew, { auto, ff, seed }) lets the autopilot play `ff` seconds before the screen opens (main.ts params).
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import { portraitRenderer } from '../limbo/human/portrait';
import { Base, type BaseSave } from './rock/sim';
import { Bot } from './rock/bot';
import { BaseScreen } from './rock/screen';
import { Backdrop, TitleScreen, PickScreen } from './ui/title';
import type { CrewId } from './crew/roster';
import { readSave, writeSave, SAVE_V } from './save';
import { installFleet, type FleetSystem } from './fleet/system';
import { openEnding, type EndHandle, type EndReport } from './ui/ending';
import type { SaveCard } from './ui/title';
import { GOALS } from './data/goals';
import { DAY } from './rock/sim';
import { WIN_NODES } from './starmap/sector';
import { openSettings, settingsOpen, applyScale } from './ui/settings';

export interface StartOpts { seed?: number; auto?: boolean; ff?: number }
/** the base's loss reasons (Base.lost) told as the last log's line */
const LOSS: Record<string, string> = {
  'THE WHOLE CREW IS DEAD': 'The last of the landing party is gone. The lander\'s lamps burn on in the cave for no one.',
  'THE AIR RAN OUT': 'The tanks ran dry and the tunnels went thin. The rock keeps its silence.',
};

export class SpaceFlow {
  private bd: Backdrop | null = null;
  private created = Date.now();
  readonly fleet: FleetSystem;
  private end: EndHandle | null = null;
  screen: BaseScreen | null = null;
  constructor(readonly engine: Engine, readonly input: Input) {
    portraitRenderer(engine.renderer);
    this.fleet = installFleet(engine, input);
    // five nodes held: the win screen over whatever is up (FLY ON plays on)
    this.fleet.on((e) => { if (e.k === 'won' && this.screen) setTimeout(() => this.ending('win'), 900); });
    applyScale();
    addEventListener('keydown', (e) => { if (e.key === 'F10') { e.preventDefault(); this.settings(); } });
  }
  /** the SETTINGS screen over whatever is up; the base pauses under it and gets SAVE & TITLE */
  settings() {
    if (settingsOpen()) return;
    const s = this.screen && this.engine.screen === this.screen && !this.end ? this.screen : null, was = s?.speed ?? 0;
    if (s) s.speed = 0;
    openSettings({ onClose: () => { if (s && this.screen === s && !s.speed) s.speed = was; }, onTitle: s ? () => { s.saveNow(); this.title(); } : undefined });
  }
  /** the mission report for the ending screens */
  report(why: string): EndReport {
    const b = this.screen!.base, sec = this.fleet.sector, st = sec?.stats ?? { battles: 0, won: 0, kills: 0, hullsLost: 0, claims: 0 };
    return {
      why, time: b.t, sol: Math.floor(b.t / DAY) + 1, goals: [b.goal, GOALS.length],
      crew: b.crew.map((c) => ({ id: c.id, alive: c.alive, cause: c.cause || null })),
      dug: b.dugTotal, machines: b.buildings.filter((q) => q.done && q.def !== 'pod').length, drones: b.drones.length,
      held: sec?.held() ?? 1, need: WIN_NODES, ships: sec?.fleet.ships.length ?? 0, credits: Math.round(sec?.fleet.credits ?? 0), ...st,
    };
  }
  /** the composed win or lose screen (src/space/ui/ending.ts) */
  ending(kind: 'win' | 'lose', why?: string) {
    if (!this.screen || this.end) return;
    const text = why ?? (kind === 'win' ? 'Claim beacons burn on five nodes. The stations fly Meridian\'s colours beside their own; the Red Thirteen keep to the dark edge.' : 'The mission is lost.');
    this.fleet.closeAll();
    this.end = openEnding(kind, this.report(text), {
      onNew: () => { this.end = null; this.pick(); },
      onTitle: () => { this.end = null; this.title(); },
      onFlyOn: kind === 'win' ? () => { this.end = null; } : undefined,
    });
  }
  private dropEnd() { this.end?.dispose(); this.end = null; }
  /** the base in the save, or null */
  saved(): BaseSave | null { const s = readSave(); const b = s?.flags.base as BaseSave | undefined; return b && typeof b === 'object' ? b : null; }
  /** the saved mission in a line for the title's CONTINUE: sol, crew alive, objective, nodes held, when saved */
  saveInfo(): SaveCard | null {
    const sv = readSave(), b = this.saved(); if (!sv || !b) return null;
    const sec = sv.flags.sector as { nodes?: { owner: string }[] } | undefined, held = sec?.nodes ? sec.nodes.filter((n) => n.owner === 'player').length : 1;
    const ago = Math.max(0, Math.round((Date.now() - sv.saved) / 60000)), when = ago < 1 ? 'JUST NOW' : ago < 60 ? `${ago} MIN AGO` : ago < 2880 ? `${Math.round(ago / 60)} H AGO` : `${Math.round(ago / 1440)} DAYS AGO`;
    return { sol: Math.floor(b.t / DAY) + 1, crew: b.crew.map((c) => ({ id: c.id, alive: c.alive })), goal: Math.min(b.goal, GOALS.length), goals: GOALS.length, title: GOALS[Math.min(b.goal, GOALS.length - 1)].title, held, need: WIN_NODES, when };
  }
  /** a base to CONTINUE (a lost mission is not offered) */
  hasSave() { const b = this.saved(); return !!b && !b.lost; }
  private backdrop() { return (this.bd ??= new Backdrop()); }
  private dropBackdrop() { this.bd?.dispose(); this.bd = null; }

  title() {
    this.dropEnd();
    this.screen = null;
    this.engine.setScreen(new TitleScreen(this.engine, this.backdrop(), { hasSave: this.hasSave(), saveInfo: this.saveInfo(), onNew: () => this.pick(), onContinue: () => this.continue() }));
  }
  pick(preset: CrewId[] = []) {
    this.dropEnd();
    this.screen = null;
    this.engine.setScreen(new PickScreen(this.engine, this.backdrop(), { onBack: () => this.title(), onLaunch: (c) => this.start(c), preset }));
  }
  start(crew: CrewId[], o: StartOpts = {}) {
    const base = new Base(o.seed ?? Math.floor(Math.random() * 1e9), crew);
    this.created = Date.now();
    if (o.ff) { const bot = new Bot(base); for (let t = 0; t < o.ff && !base.lost; t += 0.5) { bot.update(0.5); base.run(0.5); base.events.length = 0; } }
    this.save(base.save(), true);
    this.play(base, o.auto);
  }
  /** QA: a mission played `ff` seconds by the autopilot and saved, without opening it (the title then offers CONTINUE) */
  seedSave(crew: CrewId[], o: StartOpts = {}) {
    const base = new Base(o.seed ?? Math.floor(Math.random() * 1e9), crew);
    this.created = Date.now();
    const bot = new Bot(base); for (let t = 0; t < (o.ff ?? 0) && !base.lost; t += 0.5) { bot.update(0.5); base.run(0.5); base.events.length = 0; }
    this.save(base.save(), true);
  }
  continue() {
    const s = this.saved(), base = s ? Base.load(s) : null;
    if (!base || base.lost) { this.pick(); return; }
    this.created = readSave()?.created ?? Date.now();
    this.play(base);
  }
  play(base: Base, auto = false) {
    const scr = new BaseScreen(this.engine, this.input, base, { save: (s) => this.save(s), onNew: () => this.pick(), onTitle: () => this.title(), onLose: (why) => this.ending('lose', LOSS[why] ?? why), onSettings: () => this.settings(), auto });
    this.engine.setScreen(scr);
    this.screen = scr;
    this.dropBackdrop();
  }
  /** the base rides in flags.base; other systems' flags (flags.sector: the fleet) are kept unless the mission is new */
  save(b: BaseSave, fresh = false) { writeSave({ v: SAVE_V, seed: b.seed, created: this.created, saved: Date.now(), flags: { ...(fresh ? {} : readSave()?.flags ?? {}), base: b } }); }
}
