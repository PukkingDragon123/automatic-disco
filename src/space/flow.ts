// MERIDIAN's flow (space.html, V9 section 3): TITLE -> CREW PICK -> the asteroid BASE.
//   title()        the rock turning under the stars; CONTINUE (when a base is saved) / NEW MISSION
//   pick()         three of the eight for the landing party
//   start(crew)    a fresh rock, the lander in its cave, the three stepping out; saved at once
//   continue()     the saved base as it was left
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
import { installFleet } from './fleet/system';

export interface StartOpts { seed?: number; auto?: boolean; ff?: number }

export class SpaceFlow {
  private bd: Backdrop | null = null;
  private created = Date.now();
  screen: BaseScreen | null = null;
  constructor(readonly engine: Engine, readonly input: Input) { portraitRenderer(engine.renderer); installFleet(engine, input); }
  /** the base in the save, or null */
  saved(): BaseSave | null { const s = readSave(); const b = s?.flags.base as BaseSave | undefined; return b && typeof b === 'object' ? b : null; }
  hasSave() { return !!this.saved(); }
  private backdrop() { return (this.bd ??= new Backdrop()); }
  private dropBackdrop() { this.bd?.dispose(); this.bd = null; }

  title() {
    this.screen = null;
    this.engine.setScreen(new TitleScreen(this.engine, this.backdrop(), { hasSave: this.hasSave(), onNew: () => this.pick(), onContinue: () => this.continue() }));
  }
  pick(preset: CrewId[] = []) {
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
  continue() {
    const s = this.saved(), base = s ? Base.load(s) : null;
    if (!base || base.lost) { this.pick(); return; }
    this.created = readSave()?.created ?? Date.now();
    this.play(base);
  }
  play(base: Base, auto = false) {
    const scr = new BaseScreen(this.engine, this.input, base, { save: (s) => this.save(s), onNew: () => this.pick(), onTitle: () => this.title(), auto });
    this.engine.setScreen(scr);
    this.screen = scr;
    this.dropBackdrop();
  }
  /** the base rides in flags.base; other systems' flags (flags.sector: the fleet) are kept unless the mission is new */
  save(b: BaseSave, fresh = false) { writeSave({ v: SAVE_V, seed: b.seed, created: this.created, saved: Date.now(), flags: { ...(fresh ? {} : readSave()?.flags ?? {}), base: b } }); }
}
