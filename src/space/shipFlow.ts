// MERIDIAN's ship flow (space.html?test=ship): the earlier ship-hub front end, kept as a QA route while the asteroid
// base (flow.ts) is the game. The ship hub is both the title and the game here.
//   title()      the MERIDIAN from outside, her title keys over it: CONTINUE (when a save exists) and NEW MISSION
//   newGame()    a fresh mission: the camera boards her (the roof lifts), the crew's opening plays once per profile,
//                then the managed ship (src/space/sim) runs
//   continue()   the saved mission, aboard
// Backing out of the ship to her exterior brings the title back. The ship run saves to its own slot (SHIP_KEY in save.ts)
// so it never touches the base's 'meridian.save1'.
// The bridge monitor's DEPLOY drops a survey pod on the picked site: the drop is logged on the run (flags.drops)
// and the ship carries on; the surface itself belongs to ODDWORLD, not to this game.
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import { toast } from '../ui/kit';
import { makeHub } from './base/flowHub';
import { setShipHubOpener, setShipLander, type ShipHub } from './base';
import { makePlanet, type Planet, type PRegion } from './compat';
import { readSave, writeSave, SAVE_V, SHIP_KEY } from './save';

export interface SpaceRun { seed: number; created: number; flags: Record<string, unknown> }
interface Drop { world: number; region: number; name: string; at: number }

export class SpaceFlow {
  run: SpaceRun | null = null;
  private planet: Planet | null = null;
  constructor(readonly engine: Engine, readonly input: Input) {
    setShipHubOpener(() => this.aboard());
    setShipLander({
      runSeed: () => this.ensureRun().seed,
      planet: () => this.planet,
      land: (seed, r) => this.drop(seed, r),
      homes: () => [],
      canReturn: false,
    });
  }
  hasSave() { return !!readSave(SHIP_KEY); }
  ensureRun(): SpaceRun { if (!this.run) this.run = { seed: Math.floor(Math.random() * 1e9), created: Date.now(), flags: {} }; return this.run; }
  save() {
    const r = this.run; if (!r) return;
    writeSave({ v: SAVE_V, seed: r.seed, created: r.created, saved: Date.now(), flags: r.flags }, SHIP_KEY);
  }
  private load(): boolean {
    const s = readSave(SHIP_KEY); if (!s) return false;
    this.run = { seed: s.seed, created: s.created, flags: { ...s.flags } };
    const last = (this.run.flags.drops as Drop[] | undefined)?.slice(-1)[0];
    this.planet = last ? makePlanet(last.world) : null;
    return true;
  }

  /** the ship from outside with her title keys */
  title() {
    const hub = makeHub(this, { hasSave: this.hasSave(), onNew: () => this.newGame(), onContinue: () => this.continue() });
    this.engine.setScreen(hub);
    this.backToTitle(hub);
  }
  /** NEW MISSION: a fresh run, the camera boards her, the opening plays */
  newGame() {
    this.run = null; this.planet = null; this.ensureRun();
    const hub = makeHub(this, { isNewGame: true });
    this.engine.setScreen(hub);
    this.backToTitle(hub);
    this.save();
    void hub.board();
  }
  /** CONTINUE: the saved mission, aboard */
  continue() {
    if (!this.load()) { this.newGame(); return; }
    this.aboard();
  }
  /** aboard the ship (the cutaway), the run as it is */
  aboard() {
    this.ensureRun();
    const hub = makeHub(this, { inside: true });
    this.engine.setScreen(hub);
    this.backToTitle(hub);
  }
  /** the bridge monitor's DEPLOY, after the pod-drop cinematic: log the drop, back aboard */
  private drop(world: number, r: PRegion) {
    const run = this.ensureRun();
    if (!this.planet || this.planet.seed !== world) this.planet = makePlanet(world);
    const drops = ((run.flags.drops as Drop[] | undefined) ?? []).slice();
    drops.push({ world, region: r.id, name: r.name, at: Date.now() });
    run.flags.drops = drops;
    this.save();
    this.aboard();
    toast(`Pod away. The survey team is down on <b>${r.name}</b>, ${this.planet.name}.`, 'story', 5200);
  }
  /** the hub's exterior is the title: backing out of the ship brings the title keys back */
  private backToTitle(hub: ShipHub) {
    let inside = false, outT = 0;
    hub.onUpdate((dt) => {
      if (hub.mode === 'overview' || hub.mode === 'room') inside = true;
      if (inside && hub.mode === 'exterior') { outT += dt; if (outT > 1.2 && this.engine.screen === hub) { inside = false; this.title(); } }
    });
  }
}
