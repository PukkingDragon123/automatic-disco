// The region screen: the crashed pod's colony on one region. Selection and orders for the colony's beasts, the works
// (src/factory), the colony (src/colony) and every V9 system. V9 cut the Veyr layer from it (src/game/V9.md 2.6): the
// field powers, growth painting, grown structures, corpse digestion, the rival asteroid, the golem child and the
// legacy story are gone; nothing here makes an item from nothing.
import * as THREE from 'three';
import { daylight } from './daylight';
import type { Engine, Screen } from '../app/engine';
import type { Input } from '../app/input';
import { RtsCam } from '../app/rtsCam';
import { Region, BIOMES, type BiomeKey } from '../world/region';
import { planetPalette, VEYR } from '../world/palette';
import { World } from './world';
import { Hive } from './hive';
import { Fx } from './fx';
import { Vision } from './vision';
import { Creature, MACHINES, type Machine } from './creature';
import type { Building } from './buildings';
import { Harvest } from './dnaHarvest';
import { Run } from './run';
import { Hud, type Cmd } from '../ui/hud';
import { setupUI, toast, ui, el, S } from '../ui/kit';
import { qteActive } from '../ui/qte';
import { sfx, setNight } from '../audio/audio';
import { Rand, clamp } from '../core/rand';
import { initThumbs } from '../ui/thumbs';
import type { Post } from '../gfx/post';
import type { Species } from './species';
import { aimCorePod, startCrashSite, defaultSkid } from './podCore';
import { Factions } from './factions';
import { creatureCall } from '../juice/sounds';
import { Factory } from '../factory/factory';
import { installInventory, type Inventory } from '../inv';
import type { Storage } from '../inv/storage';
import { tickRobots, type RobotUnit } from '../robots/unit';
import { CoreAura } from './coreAura';
import { Player } from './player';
import { Details } from './details';
import { installBiotech } from '../biotech';
import { installTroops } from '../troops';
import { installLabSlot } from '../ui/lab7/fit';
import { installEmpire } from '../empire';
import { installProgression } from '../research';
import { attachEco } from '../eco/view';
import { attachOcean, type Ocean } from '../ocean/ocean';
import { GeoLive, type GeoHost } from '../world/geo/live';
import { registerGeoItems } from '../world/geo/items';
import { floatText } from '../ui/floatText';
import { Colony } from '../colony/colony';
import { clawReach } from '../colony/arms';
import { starterSeam } from '../world/geo/ores';

/** V9 systems: `src/<dir>/system.ts` exports `install(game)`; each one is installed once per region, after the built-in
 *  layers (factory, storage, progression, troops) exist, in path order. */
type GameSystem = { install(g: Game): void };
const SYSTEMS = Object.entries(import.meta.glob('../*/system.ts', { eager: true }) as Record<string, GameSystem>).sort(([a], [b]) => a.localeCompare(b));

type Mode = { k: 'normal' } | { k: 'amove' } | { k: 'rally' } | { k: 'factory' };

export interface GameOpts { seed: number; biome: BiomeKey; pal?: string; regionName?: string; run?: Run; hooks?: GameHooks; story?: boolean; /** planet danger 1..3: which enemy programmes hold the region (factions/plan.ts) */ danger?: number; /** where the drop pod actually came down (deploy sequence); snapped to open ground */ landing?: { x: number; z: number }; /** descent mode: Unit 07 is still falling (game/descent.ts flies the pod down; touchdown() lands it, beginStory() starts the story) */ descent?: boolean; /** v6: rebuild the colony from a save (colony.snapshot(); true: the last one) */ resumeColony?: unknown; /** v6: the old golem story (src/game/story.ts); off unless asked for */ legacyStory?: boolean }
export interface GameHooks { /** v6: a retry rebuilt the region as a new Game */ onRetry?(g: Game): void; onWin?(g: Game): void; onLose?(g: Game): void; openBuilder?(g: Game): void; openTree?(g: Game): void; openMenu?(g: Game): void; openSkills?(g: Game): void; openLab?(g: Game): void }

const _v = new THREE.Vector3(), _ray = new THREE.Ray();

const _focus = new THREE.Vector3();
export class Game implements Screen {
  readonly run: Run;
  readonly region: Region;
  readonly world: World;
  readonly veyr: Hive;
  readonly fx: Fx;
  readonly vision: Vision;
  readonly cam: RtsCam;
  readonly hud: Hud;
  readonly harvest: Harvest;
  sel: Creature[] = [];
  selB: Building | null = null;
  mode: Mode = { k: 'normal' };
  menu: 'main' | 'build' = 'main';
  paused = false; speed = 1;
  private overlay: HTMLCanvasElement; private og: CanvasRenderingContext2D;
  private drag: { x: number; y: number; on: boolean } | null = null;
  private hoverC: Creature | null = null; private hoverB: Building | null = null;
  private lastClick = { t: 0, id: 0 };
  private landN = 1;
  private won = false; private lostFlag = false;
  update$: ((dt: number) => void)[] = [];
  readonly regionName: string;
  /** a dialogue or cutscene holds the sim (factions' expeditions, src/story) */
  storyBlock = false;
  /** cutscene camera hook (cinema.ts): runs right after the game camera updates and may overwrite it */
  cineCam: ((cam: THREE.PerspectiveCamera, dt: number) => void) | null = null;
  /** the Soviet / PRC robot programmes and human expeditions on this region (factions/*) */
  factions: Factions | null = null;
  /** the industrial layer: grid buildings, belts, power, workers (src/factory) */
  factory!: Factory;
  /** the real-item stores: containers, the pod's hold, the crate HUD (src/inv) */
  storage!: Storage;
  inventory?: Inventory;
  /** every robot, soldier and rover on the field, any faction (src/robots; spawnRobot registers them) */
  robots: RobotUnit[] = [];
  aura: CoreAura | null = null;
  /** the sea: swell, underwater, sea life, diving, pontoons, splashdowns (src/ocean) */
  ocean: Ocean | null = null;
  /** the living geology: geysers on their timers, scalding pools, steam vents, mist off the falls (world/geo/live.ts) */
  geo: GeoLive | null = null;
  /** v6: the stationary stand-in other systems target (player.ts): the pod */
  player!: Player;
  /** v6: the landed colony pod, its arms, drones, structures, crew, vitals and tool slots (src/colony; null until touchdown) */
  colony: Colony | null = null;
  /** descent mode: the pod is still in the air (no core, no crater, no hatching yet) */
  descending = false;
  private handlers: Record<string, ((d: any) => void)[]> = {};
  on(ev: string, f: (d: any) => void) { (this.handlers[ev] ??= []).push(f); }
  emit(ev: string, d?: any) { for (const f of this.handlers[ev] ?? []) { try { f(d); } catch (e) { console.error('event', ev, e); } } }

  constructor(readonly engine: Engine, readonly input: Input, readonly opts: GameOpts) {
    setupUI();
    initThumbs(engine.renderer);
    this.run = opts.run ?? new Run(opts.seed);
    const pal = planetPalette(opts.seed, opts.pal);
    this.region = new Region(opts.seed, BIOMES[opts.biome], pal);
    this.regionName = opts.regionName ?? BIOMES[opts.biome].name;
    if (opts.landing) {
      const N = this.region.N, cx = Math.min(N - 6, Math.max(6, opts.landing.x)), cz = Math.min(N - 6, Math.max(6, opts.landing.z));
      const f = this.region.freeNear(cx, cz, 12);
      if (f) this.region.landing = { x: f[0], z: f[1] };
    }
    const L = this.region.landing;
    // no crater: the pod comes down on intact ground (game/podCore.ts: a skid, small fires, the jungle still standing)
    this.region.dirty.clear();
    this.world = new World(this.region, this.run.reg, opts.seed);
    this.fx = new Fx(this.world.fxScene, this.world.scene);
    this.veyr = new Hive(this.world, 'veyr', this.fx);
    this.world.hives.push(this.veyr);
    this.veyr.plantCore(L.x, L.z);
    this.world.spawnFauna(new Rand(opts.seed ^ 0xfa));
    this.vision = new Vision(this.world, this.veyr);
    this.world.ownedSupply = (f) => (f === 'veyr' ? this.veyr.supplyCap - this.veyr.supplyUsed : 4);
    for (let i = 0; i < this.region.N * this.region.N; i++) if (this.region.h[i] >= this.region.water) this.landN++;
    this.cam = new RtsCam(innerWidth / innerHeight);
    this.cam.bounds = { x0: 6, z0: 6, x1: this.region.N - 6, z1: this.region.N - 6 };
    this.cam.ground = (x, z) => this.region.groundSmooth(x, z);
    this.cam.lookAt(L.x, L.z + 4, true);
    this.cam.dist = this.cam.distGoal = 30;
    this.harvest = new Harvest(this.world.scene, this.world.fxScene, this.run, this.fx);
    this.on('absorb', (d: { species?: string }) => { if (d?.species) this.absorbSeen.set(d.species, performance.now()); });
    this.world.hooks = {
      onDeath: (c, by) => {
        sfx('death', Math.max(0.5, c.size), this.audible(c.x, c.z));
        this.fx.burst(c.x, c.y + c.size * 0.4, c.z, 10 + Math.floor(c.size * 6), c.sp.design.lineage === 'arthropod' ? 0x8ad04a : 0xa82a2a, { speed: 2, up: 2, size: 3, life: 0.8 });
        if (by?.faction === 'veyr') this.run.kills++;
        if (c.selected) this.sel = this.sel.filter((s) => s !== c);
      },
      onBirth: (kid, _p, nsp) => {
        if (kid.faction === 'veyr' && nsp) toast(`A new subspecies branches from your line: <b>${nsp.name}</b>`, 'good', 5000);
      },
      onDamage: (c, amt) => { if (amt > 2 && Math.random() < 0.5) sfx('hit', Math.max(0.5, c.size), this.audible(c.x, c.z) * 0.7); },
    };
    this.hud = new Hud({
      hive: this.veyr, world: this.world, vision: this.vision, cam: this.cam, game: this,
      sel: () => this.sel, selB: () => this.selB, commands: () => this.commands(), ctxKey: () => this.ctxKey(),
      conquest: () => this.conquest(), regionName: this.regionName,
      minimap: (x, z, b) => this.minimapClick(x, z, b),
      openTree: () => opts.hooks?.openTree?.(this), openBuilder: () => opts.hooks?.openBuilder?.(this), openMenu: () => opts.hooks?.openMenu?.(this),
      // the legacy HUD's mirror pool dressed the golem child, which V9 removed
      openMirror: () => toast('Unit 07 is the pod now: there is no body to dress', 'warn', 1800),
    });
    this.overlay = el('canvas', 'overlay2d', document.body);
    this.og = this.overlay.getContext('2d')!;
    this.resizeOverlay();
    this.bindInput();
    this.veyr.onEvent = (e, d) => this.emit(e, d);
    this.onHarvest = (sp, chosen) => this.emit('harvest', { sp, chosen });
    this.world.hooks.onBirth = ((prev) => (kid: Creature, p: Creature, nsp: Species | null) => { prev?.(kid, p, nsp); if (kid.faction === 'veyr') this.emit('birth', kid); })(this.world.hooks.onBirth);
    const core = this.veyr.core!;
    this.veyr.attach(this);
    // (the core is the drop pod: no rock cap to burst)
    this.cam.followFn(() => new THREE.Vector3(core.x, 0, core.z)); this.cam.dist = this.cam.distGoal = 13;
    if (!opts.descent) { const sk = defaultSkid(L.x, L.z); aimCorePod(core.mesh.userData.podGroup, Math.atan2(sk.x, sk.z)); if (!opts.resumeColony) startCrashSite(this, L.x, L.z, sk.x, sk.z, { chute: true }); this.starterSeam(L.x, L.z, sk.x, sk.z); }
    this.vision.update(0, true);
    this.veyr.flushCov();
    this.player = new Player(this);
    new Details(this); // footprints, wetness, ripples, weather, hand-drawn VFX (game/details.ts; runs in update$)
    attachEco(this); // the ecosystem's overlay, activity bubbles, field survey sheet and API as game.eco (src/eco/view.ts)
    attachOcean(this); // the sea, its life, diving and pontoons (src/ocean/ocean.ts; runs in update$)
    registerGeoItems(); // gold, sulphur, lumen and gravium and what is made of them, before the works build their catalogue
    installInventory(this); // containers, the pod's hold and the crate HUD (src/inv), before the works load
    this.factory = new Factory(this);
    this.geo = new GeoLive(this.region);
    this.on('geyser', (d: { x: number; z: number; phase: 'warn' | 'erupt' }) => this.geyser(d));
    this.factions = new Factions(this);
    installBiotech(this); // engineered creatures and plants at work, Bio-Works structures, work orders (src/biotech)
    installProgression(this); // v6: mastery, research, the Upgrader, mission quotas, random events (src/research, src/story)
    installTroops(this); // v7: RTS control, unit cards, squads and the TROOPS screen (src/troops)
    installLabSlot(this); // the dock's LAB slot (src/ui/lab7/fit.ts); V9: no SHIP slot, the ship is MERIDIAN's
    if (opts.descent) this.awaitPod();
    else this.landColony();
    installEmpire(this); // v7: settlements, roads and rail, trade, diplomacy and the EMPIRE overview (src/empire)
    for (const [path, sys] of SYSTEMS) { try { sys.install?.(this); } catch (e) { console.error('system', path, e); } }
    (window as any).__game = this;
  }

  /** V9: a ferrite seam inside the claw's reach of the pod (world/geo/ores.ts starterSeam): the manipulator's
   *  hardpoint faces back along the skid (colony.ts turns it to the wreck), the seam sits off to one side of that */
  private starterSeam(x: number, z: number, dirX: number, dirZ: number) {
    try { if (starterSeam(this.region, x, z, -dirX, -dirZ, clawReach()) >= 0) this.world.terrain.flushDirty(); } catch (e) { console.warn('starter seam', e); }
  }

  // ------------------------------------------------------------------ descent mode (game/descent.ts)
  /** the core was planted at the pin to build the game; until the pod is down it is hidden and claims nothing */
  private awaitPod() {
    this.descending = true;
    const core = this.veyr.core!, hv = this.veyr as unknown as { claim: Float32Array; cov: Float32Array; claimDirty: boolean };
    for (let i = 0; i < hv.claim.length; i++) if (hv.claim[i] >= 0.5) hv.cov[i] = 0;
    core.x = core.z = -999; hv.claimDirty = true;
    core.mesh.visible = false;
    this.veyr.flushCov();
  }
  /** the pod is down at (x, z), skidding along (dirX, dirZ): the core (the pod), the crash site, the golem and the
   *  camera all key off this point (the story waits for beginStory) */
  touchdown(x: number, z: number, dirX = 0, dirZ = 1) {
    if (!this.descending) return;
    const R = this.region, N = R.N, old = this.veyr.core!, hv = this.veyr as unknown as { buildings: Building[] };
    // a splashdown (src/ocean): the pod stays where it hit the water, the ocean takes it from there
    const ocean = (this as unknown as { ocean?: { splashdown?(x: number, z: number): void } }).ocean;
    const wet = !!ocean && R.isWater(x, z);
    const f = wet ? null : R.freeNear(clamp(x, 6, N - 6), clamp(z, 6, N - 6), 12);
    R.landing = f ? { x: f[0], z: f[1] } : { x: clamp(x, 6, N - 6), z: clamp(z, 6, N - 6) };
    const L = R.landing;
    if (wet) ocean!.splashdown?.(L.x, L.z);
    else this.world.flora.impulse(L.x, L.z, 5, 1.6); // only what is right under the pod goes down
    old.mesh.removeFromParent(); hv.buildings = hv.buildings.filter((b) => b !== old);
    this.veyr.plantCore(L.x, L.z);
    const core = this.veyr.core!;
    aimCorePod(core.mesh.userData.podGroup, Math.atan2(dirX, dirZ));
    if (!wet) { startCrashSite(this, L.x, L.z, dirX, dirZ); this.starterSeam(L.x, L.z, dirX, dirZ); }
    this.cam.lookAt(L.x, L.z + 4, true);
    this.cam.followFn(() => new THREE.Vector3(core.x, 0, core.z)); this.cam.dist = this.cam.distGoal = 13;
    this.vision.update(0, true); this.veyr.flushCov();
  }
  /** the pod is down: the colony takes over (descent mode calls touchdown() first) */
  emerge() { this.descending = false; if (!this.colony) this.landColony(); }
  /** the opening and everything after it (descent mode calls it when control is handed over) */
  beginStory() { if (this.colony) { this.colony.ready = true; this.emit('colony-ready', this.colony); } }
  /** v6: build the colony on the landed pod (or rebuild it from a save) */
  private landColony() {
    let restore = this.opts.resumeColony;
    if (restore === true) { try { const s = localStorage.getItem(`oddworld.colony.${this.opts.seed}`); restore = s ? JSON.parse(s) : undefined; } catch { restore = undefined; } }
    this.colony = new Colony(this, { restore });
    this.cam.followFn(null); this.cam.lookAt(this.colony.pod.x + 2, this.colony.pod.z + 2, true); this.cam.dist = this.cam.distGoal = 34;
    this.cam.minDist = 7;
    if (!this.opts.descent) { this.colony.ready = true; this.colony.save(); queueMicrotask(() => this.emit('colony-ready', this.colony)); }
  }

  // ------------------------------------------------------------------ helpers
  audible(x: number, z: number) { const d = Math.hypot(x - this.cam.target.x, z - this.cam.target.z); return clamp(1.2 - d / 45, 0, 1); }
  conquest() { return this.veyr.territory(); }
  private resizeOverlay() { this.overlay.width = innerWidth; this.overlay.height = innerHeight; }
  resize(w: number, h: number) { this.cam.cam.aspect = w / h; this.cam.cam.updateProjectionMatrix(); this.resizeOverlay(); }
  screenOf(x: number, y: number, z: number): [number, number, boolean] {
    _v.set(x, y, z).project(this.cam.cam);
    return [(_v.x * 0.5 + 0.5) * innerWidth, (-_v.y * 0.5 + 0.5) * innerHeight, _v.z < 1];
  }
  /** heightfield ray march from a screen pixel */
  groundAt(mx: number, my: number): THREE.Vector3 | null {
    const rc = this.cam.ray(mx, my);
    _ray.copy(rc.ray);
    const R = this.region;
    let prev = 0;
    for (let t = 1; t < 400; t += 0.35) {
      _ray.at(t, _v);
      if (_v.x < -20 || _v.z < -20 || _v.x > R.N + 20 || _v.z > R.N + 20) { if (t > 120) break; continue; }
      const gy = this.world.surfaceY(clamp(_v.x, 0, R.N - 0.01), clamp(_v.z, 0, R.N - 0.01));
      if (_v.y <= gy) {
        let a = prev, b = t;
        for (let k = 0; k < 10; k++) { const m = (a + b) / 2; _ray.at(m, _v); if (_v.y <= this.world.surfaceY(clamp(_v.x, 0, R.N - 0.01), clamp(_v.z, 0, R.N - 0.01))) b = m; else a = m; }
        _ray.at(b, _v);
        return new THREE.Vector3(clamp(_v.x, 0, R.N - 0.01), _v.y, clamp(_v.z, 0, R.N - 0.01));
      }
      prev = t;
    }
    return null;
  }
  pickCreature(mx: number, my: number, filter?: (c: Creature) => boolean): Creature | null {
    let best: Creature | null = null, bs = 1e9;
    for (const c of this.world.creatures) {
      if (!c.visibleNow || !c.mesh.visible && !c.dead) continue;
      if (filter && !filter(c)) continue;
      const [sx, sy, ok] = this.screenOf(c.x, c.y + c.size * 0.35 + c.air, c.z);
      if (!ok) continue;
      const [, sy2] = this.screenOf(c.x, c.y + c.size * 0.35 + c.air + Math.max(0.4, c.size * 0.5), c.z);
      const rad = Math.max(12, Math.abs(sy - sy2) * 1.2);
      const d = Math.hypot(sx - mx, sy - my);
      if (d < rad) { const s = d / rad + (c.dead ? 0.5 : 0); if (s < bs) { bs = s; best = c; } }
    }
    return best;
  }
  pickBuilding(mx: number, my: number): Building | null {
    let best: Building | null = null, bs = 1e9;
    for (const h of this.world.hives) for (const b of h.buildings) {
      if (!b.visibleNow) continue;
      const [sx, sy, ok] = this.screenOf(b.x, b.y + 1, b.z);
      if (!ok) continue;
      const [, sy2] = this.screenOf(b.x, b.y + 1 + b.def.radius * 1.2, b.z);
      const rad = Math.max(16, Math.abs(sy - sy2) * 1.3);
      const d = Math.hypot(sx - mx, sy - my);
      if (d < rad && d < bs) { bs = d; best = b; }
    }
    return best;
  }

  // ------------------------------------------------------------------ input
  private bindInput() {
    const cv = this.engine.canvas;
    cv.addEventListener('pointerdown', (e) => {
      if (!this.act) return;
      if (this.colony?.pointerDown(e)) return;
      if (this.harvest.blocking || qteActive() || this.storyBlock) {
        if (this.harvest.blocking && e.button === 0) this.harvest.click(e.clientX, e.clientY, this.cam.cam);
        return;
      }
      if (e.button === 0) {
        if (this.mode.k === 'normal' && !this.player?.leftDown(e)) this.drag = { x: e.clientX, y: e.clientY, on: false };
        else this.clickMode(e.clientX, e.clientY, e.shiftKey);
      } else if (e.button === 2) {
        if (this.mode.k !== 'normal') { this.setMode({ k: 'normal' }); return; }
        this.command(e.clientX, e.clientY, e.shiftKey);
      }
    });
    addEventListener('pointermove', (e) => {
      if (!this.act) return;
      if (this.harvest.blocking) { this.harvest.hoverAt(e.clientX, e.clientY, this.cam.cam); return; }
      if (this.drag && Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y) > 6) this.drag.on = true;
    });
    addEventListener('pointerup', (e) => {
      if (!this.act) return;
      this.colony?.pointerUp(e);
      if (e.button !== 0 || !this.drag) return;
      const d = this.drag; this.drag = null;
      if (this.mode.k !== 'normal') return;
      if (d.on) this.boxSelect(d.x, d.y, e.clientX, e.clientY, e.shiftKey);
      else this.clickSelect(e.clientX, e.clientY, e.shiftKey);
    });
    this.offKey = this.input.onKey((e) => { if (this.act) this.key(e); });
  }
  private key(e: KeyboardEvent) {
    if (this.harvest.blocking || qteActive() || this.storyBlock) return;
    if (this.factory?.build.ate(e)) return; // build mode used it (hotbar 1-0, Esc one step back, B, R, X)
    // the dock closing the open mode (dock.ts closeCurrent): an Escape nobody else wanted is not a pause
    if ((e as KeyboardEvent & { __dockSwap?: boolean }).__dockSwap) return;
    if (this.colony?.key(e)) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    // the dock's hotkeys (B BUILD, K RESEARCH, T TROOPS, L LAB): the slot's transition, its lock refusal, one
    // mode at a time (the old evolution tree and program terminal answered T and K, and B asked for a v5 skill)
    const dk = ({ b: 'build', k: 'research', t: 'troops', l: 'lab' } as Record<string, 'build' | 'research' | 'troops' | 'lab'>)[k];
    const dock = (this as unknown as { dock?: { open(id: string): Promise<void> } }).dock;
    const bOn = k === 'b' && !!(this.factory?.build as unknown as { active?: boolean } | undefined)?.active; // build mode's own B closes it
    if (dk && dock && !bOn && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !(k === 'b' && e.shiftKey)) { setTimeout(() => void dock.open(dk), 0); return; }
    if (k === 'Escape') { if (this.mode.k !== 'normal') this.setMode({ k: 'normal' }); else if (this.menu !== 'main') { this.menu = 'main'; } else if (this.sel.length || this.selB) this.clearSel(); else if (!this.hud.escape()) this.opts.hooks?.openMenu?.(this); return; }
    if (k === 'p') { this.paused = !this.paused; toast(this.paused ? 'Paused' : 'Resumed'); return; }
    // under the HUD v7 the old Veyr-era screens (the tree of descent, the gene forge, the assembly-bay mirror) are not
    // reachable by stray keys any more (T, C and V opened them over the settlement, even mid-conversation)
    const h7 = document.body.classList.contains('h7');
    if (k === 't' && !h7) { this.opts.hooks?.openTree?.(this); return; }
    if (k === 'k') { if (this.opts.hooks?.openSkills) this.opts.hooks.openSkills(this); else (this as unknown as { progression?: { open(): void } }).progression?.open(); return; } // v6: the program terminal (src/ui/skillTree.ts)
    if (k === 'c' && !h7) { this.opts.hooks?.openBuilder?.(this); return; }
    if (k === ' ') { this.paused = !this.paused; return; }
    if (k === 'Tab') { this.clearSel(); for (const c of this.world.creatures) if (!c.dead && c.faction === 'veyr') this.addSel(c); return; }
    if (e.ctrlKey || e.metaKey) return;
    if (this.hud.key(k)) return;
    // v6: the old moss powers (number keys) are retired; letter commands (build, forge) still answer
    for (const cm of this.commands()) if (cm && cm.key.toLowerCase() === k && !/^[0-9]$/.test(k) && !(h7 && (k === 'c' || k === 'b'))) { if (!cm.disabled?.()) { sfx('click'); cm.run(); } else { sfx('deny'); toast(String(cm.disabled?.()), 'warn', 1600); } return; }
  }
  setMode(m: Mode) {
    this.mode = m;
    document.body.classList.toggle('c-target', m.k === 'amove' || m.k === 'rally');
    this.hud.invalidate();
  }
  clearSel() { for (const c of this.sel) c.selected = false; this.sel = []; if (this.selB) this.selB.selected = false; this.selB = null; this.menu = 'main'; this.hud.invalidate(); }
  private addSel(c: Creature) { if (!this.sel.includes(c)) { c.selected = true; this.sel.push(c); } }
  private clickSelect(mx: number, my: number, add: boolean) {
    const c = this.pickCreature(mx, my);
    const b = c ? null : this.pickBuilding(mx, my);
    if (!add) this.clearSel();
    if (c) {
      const now = performance.now();
      if (now - this.lastClick.t < 320 && this.lastClick.id === c.id && c.faction === 'veyr') {
        for (const o of this.world.creatures) if (!o.dead && o.sp === c.sp && o.faction === 'veyr' && o.mesh.visible) this.addSel(o);
      } else if (c.faction === 'veyr' || !this.sel.some((s) => s.faction === 'veyr')) this.addSel(c);
      this.lastClick = { t: now, id: c.id };
      sfx('click', 1, 0.6);
      if (c.faction === 'veyr' && Math.random() < 0.5) sfx('call', c.size, 0.4);
    } else if (b) { this.selB = b; b.selected = true; sfx('click', 1, 0.6); }
    this.hud.invalidate();
  }
  private boxSelect(x0: number, y0: number, x1: number, y1: number, add: boolean) {
    if (!add) this.clearSel();
    const [ax, bx] = [Math.min(x0, x1), Math.max(x0, x1)], [ay, by] = [Math.min(y0, y1), Math.max(y0, y1)];
    for (const c of this.world.creatures) {
      if (c.dead || c.faction !== 'veyr') continue;
      const [sx, sy, ok] = this.screenOf(c.x, c.y + c.size * 0.3, c.z);
      if (ok && sx >= ax && sx <= bx && sy >= ay && sy <= by) this.addSel(c);
    }
    if (this.sel.length) sfx('click', 1, 0.6);
    this.hud.invalidate();
  }
  private command(mx: number, my: number, queue: boolean) {
    // allies only answer orders once Unit 07 carries the Pack Relay
    const own = this.run.skills.has('command') ? this.sel.filter((c) => c.faction === 'veyr' && !c.dead) : [];
    if (!own.length) { this.player?.moveTo(mx, my); return; }
    const tgt = this.pickCreature(mx, my, (c) => !c.dead && c.faction !== 'veyr');
    if (tgt) {
      for (const c of own) { c.order = { kind: 'attack', x: tgt.x, z: tgt.z, target: tgt.id }; c.path = null; }
      tgt.fx.flash.value = 0.7; tgt.fx.flashCol.value.setRGB(1, 0.3, 0.2);
      creatureCall(own[0], 0.5);
      return;
    }
    const g = this.groundAt(mx, my);
    if (!g) return;
    this.formation(own, g.x, g.z, 'move');
    this.fx.burst(g.x, g.y + 0.1, g.z, 6, VEYR.vein, { glow: true, up: 0.8, speed: 1.2, size: 2, life: 0.5 });
    creatureCall(own[0], 0.35);
    void queue;
  }
  formation(units: Creature[], x: number, z: number, kind: 'move' | 'amove') {
    const n = units.length, cols = Math.ceil(Math.sqrt(n));
    const sp = Math.max(0.8, Math.max(...units.map((u) => u.radius * 2.2)));
    units.forEach((c, i) => {
      const gx = x + ((i % cols) - (cols - 1) / 2) * sp, gz = z + (Math.floor(i / cols) - (Math.ceil(n / cols) - 1) / 2) * sp;
      c.order = { kind, x: clamp(gx, 1, this.region.N - 1), z: clamp(gz, 1, this.region.N - 1) }; c.path = null; c.mind = 'order'; c.homeX = gx; c.homeZ = gz;
    });
  }
  private minimapClick(x: number, z: number, b: number) {
    if (b === 2 && this.sel.some((c) => c.faction === 'veyr')) { this.formation(this.sel.filter((c) => c.faction === 'veyr'), x, z, 'move'); sfx('click'); }
    else this.cam.lookAt(x, z);
  }
  // ------------------------------------------------------------------ modes: attack-move
  private clickMode(mx: number, my: number, _shift: boolean) {
    const m = this.mode;
    if (m.k === 'amove') {
      const g = this.groundAt(mx, my); if (!g) return;
      this.formation(this.sel.filter((c) => c.faction === 'veyr'), g.x, g.z, 'amove');
      this.setMode({ k: 'normal' }); sfx('click');
      return;
    }
  }
  onHarvest?: (sp: Species, chosen: string[]) => void;
  private absorbSeen = new Map<string, number>();

  // ------------------------------------------------------------------ command card
  ctxKey() { return `${this.menu}|${this.mode.k}|${this.sel.length ? 'u' : ''}|${this.selB ? this.selB.def.kind + (this.selB.done ? 'd' : '') + (this.selB.faction) : ''}|${this.run.reg.list.filter((s) => s.owner === 'veyr').length}`; }
  commands(): Cmd[] {
    const units = this.sel.filter((c) => c.faction === 'veyr' && !c.dead);
    if (units.length) {
      return [
        { icon: 'move', key: 'M', name: 'Move', tip: () => 'Right-click the ground to move. Right-click a creature to attack it.', run: () => toast('Right-click where they should go') },
        { icon: 'attack', key: 'Z', name: 'Attack-move', tip: () => 'Advance and fight anything hostile on the way.', active: () => this.mode.k === 'amove', run: () => this.setMode({ k: 'amove' }) },
        { icon: 'stop', key: 'X', name: 'Stop', tip: () => 'Drop all orders.', run: () => { for (const c of units) { c.order = null; c.mind = 'idle'; c.homeX = c.x; c.homeZ = c.z; } } },
        { icon: 'hold', key: 'H', name: 'Hold ground', tip: () => 'Stay put, strike anything in reach.', run: () => { for (const c of units) { c.order = { kind: 'hold', x: c.x, z: c.z }; c.homeX = c.x; c.homeZ = c.z; } } },
      ] as Cmd[];
    }
    return [
      { icon: 'brood', key: 'B', name: 'Build', tip: () => 'Open the works catalogue: drills, belts, machines, power. Everything is built from real items, delivered and raised on site.', disabled: () => (this.run.skills.has('works') ? false : 'Unlock Field Works first'), run: () => this.factory.build.toggle() },
      { icon: 'builder', key: 'C', name: 'Gene Forge', tip: () => 'Design a species from the genes you own.', run: () => this.opts.hooks?.openBuilder?.(this) },
    ];
  }

  // ------------------------------------------------------------------ tick
  update(dt: number) {
    const inp = this.input;
    const block = this.harvest.blocking || this.storyBlock;
    const simDt = block || this.paused ? 0 : dt * this.speed * (qteActive() ? 0.22 : 1);
    this.cam.enabled = !this.harvest.blocking && !this.colony?.camLocked;
    this.cam.update(dt, inp);
    this.cineCam?.(this.cam.cam, dt);
    // the machines the wildlife flees or fights (ai.ts): every robot, plus any stand-in faction units
    const stubs = this.factions?.stubs;
    MACHINES.list = (stubs?.length ? (this.robots as unknown[]).concat(stubs) : this.robots) as Machine[];
    this.world.update(simDt, this.cam.cam);
    if (simDt > 0) {
      for (const h of this.world.hives) h.update(simDt);
      // the space race: the robot programmes and the human expeditions (factions/*)
      this.factions?.update(simDt);
      if (Math.random() < simDt * 0.4) { const c = this.world.creatures[Math.floor(Math.random() * this.world.creatures.length)]; if (c && !c.dead && c.mesh.visible) creatureCall(c, this.audible(c.x, c.z) * 0.35); }
    } else for (const h of this.world.hives) for (const b of h.buildings) b.sync(dt, this.world.time);
    // v6: the colony (pod, arms, drones, structures, crew, vitals); servos and the UI run on real time, work on sim time
    try { this.colony?.update(dt, simDt); } catch (e) { if (this.colErr++ < 5) console.error('colony', e); }
    for (const f of this.update$) f(simDt);
    try { this.geo?.update(simDt, this as unknown as GeoHost, this.cam.cam.position); } catch (e) { if (this.geoErr++ < 3) console.error('geo', e); }
    tickRobots(this, simDt);
    this.fx.update(simDt > 0 ? simDt : dt * 0.15, this.engine.h, this.cam.cam.fov);
    this.vision.update(simDt > 0 ? simDt : 0);
    this.harvest.update(dt, this.cam.cam);
    this.daylight();
    this.world.sun.follow(this.cam.target, this.cam.dist);
    // the ground's relief shading follows the sun (world/terrain.ts)
    (this.world.terrain.U.uSunW?.value as THREE.Vector3 | undefined)?.copy(this.world.sun.dir);
    this.hover(inp);
    this.hud.update(dt);
    this.drawOverlay();
    this.checkEnd();
    inp.endFrame();
  }
  private geoErr = 0; private colErr = 0; private geyserNote = new Map<string, number>();
  /** a geyser boils over or erupts: heard by how close it is; the golem is warned when it stands by the vent */
  private geyser(d: { x: number; z: number; phase: 'warn' | 'erupt' }) {
    if (!d) return;
    const v = this.audible(d.x, d.z), p = this.player, near = !!p?.started && Math.hypot(p.x - d.x, p.z - d.z) < 9;
    if (d.phase === 'erupt') {
      if (v > 0.03) { sfx('pulse', 0.45, v * 0.9); sfx('squelch', 0.5, v * 0.5); }
      if (v > 0.5) this.cam.shake(0.08 * v, 0.6);
    } else if (v > 0.05) sfx('grow', 0.6, v * 0.6);
    if (d.phase === 'warn' && near) {
      const key = `${Math.round(d.x)},${Math.round(d.z)}`, t = this.world.time;
      if (t - (this.geyserNote.get(key) ?? -1e9) > 60) { this.geyserNote.set(key, t); floatText(this, d.x, this.region.heightAt(d.x, d.z) + 1.2, d.z, 'GEYSER: STAND CLEAR', 'warn', { life: 2.6 }); }
    }
  }
  private daylight() {
    if ((this as unknown as { climate?: { daylight(): boolean } }).climate?.daylight()) return; // game/climate.ts lights the world
    const d = this.world.day;
    const ang = (d - 0.25) * Math.PI * 2;
    const elev = Math.cos(ang);
    const k = clamp(elev * 1.4 + 0.25, 0.16, 1);
    daylight.k = k;
    const pal = this.region.pal, sun = this.world.sun;
    sun.dir.set(Math.sin(ang) * 0.7, Math.max(0.25, Math.abs(elev) * 0.9 + 0.2), -0.35 + Math.cos(ang) * 0.2).normalize();
    sun.setColors(pal, k);
    if (k < 0.5) { sun.hemi.color.lerp(new THREE.Color(0x3a4a8a), (0.5 - k) * 1.5); sun.light.color.lerp(new THREE.Color(0x8a9adf), (0.5 - k) * 1.5); }
    else if (elev < 0.45) sun.light.color.lerp(new THREE.Color(0xffa060), (0.45 - elev) * 1.2);
    const gr = this.engine.post.grade;
    gr.sat = 1.14 - (1 - k) * 0.25; gr.vig = 0.42 + (1 - k) * 0.35; gr.bloom = 0.3 + (1 - k) * 0.45;
    this.world.terrain.U.uVeinGain.value = 1 + (1 - k) * 0.8;
    setNight(1 - k);
  }
  private hover(inp: Input) {
    if (this.hoverC) this.hoverC.hovered = false;
    if (this.hoverB) this.hoverB.hovered = false;
    this.hoverC = null; this.hoverB = null;
    if (!inp.overCanvas || this.harvest.blocking) return;
    const c = this.pickCreature(inp.mx, inp.my);
    if (c) { c.hovered = true; this.hoverC = c; }
    else { const b = this.pickBuilding(inp.mx, inp.my); if (b) { b.hovered = true; this.hoverB = b; } }
    const hostile = c && c.faction !== 'veyr' && !c.dead && this.sel.some((s) => s.faction === 'veyr');
    document.body.classList.toggle('c-attack', !!hostile && this.mode.k === 'normal');
  }
  private checkEnd() {
    if (this.won || this.lostFlag) return;
    // v6: losing is the colony's (colony.fail: collapse, the pod destroyed, a recall)
    const rivalsAlive = this.world.hives.some((h) => h !== this.veyr && !h.lost);
    if (this.conquest() >= this.veyr.winAt && !rivalsAlive && (this.factions?.cleared() ?? true)) { this.won = true; this.opts.hooks?.onWin?.(this); }
  }

  // ------------------------------------------------------------------ 2D overlay: bars, drag box, brushes, ranges
  private drawOverlay() {
    const g = this.og, W = this.overlay.width, H = this.overlay.height;
    g.clearRect(0, 0, W, H);
    g.imageSmoothingEnabled = false;
    const px = S;
    for (const c of this.world.creatures) {
      if (c.dead || !c.mesh.visible || (c as unknown as { __troopSel?: number }).__troopSel) continue; // v7: the troops' own pips
      const show = c.selected || c.hovered || c.hp < c.maxHp * 0.98 || c.mind === 'held';
      if (!show) continue;
      const [sx, sy, ok] = this.screenOf(c.x, c.y + c.air + c.sp.pheno.height * c.growth + 0.25, c.z);
      if (!ok) continue;
      const w = Math.round(Math.max(10, Math.min(36, c.size * 9))) * px / 2;
      const x = Math.round(sx - w / 2), y = Math.round(sy);
      g.fillStyle = '#0a0910'; g.fillRect(x - px, y - px, w + px * 2, px * 4);
      g.fillStyle = c.faction === 'veyr' ? '#3a2a1a' : '#2a1010'; g.fillRect(x, y, w, px * 2);
      const f = Math.max(0, c.hp / c.maxHp);
      g.fillStyle = c.faction === 'veyr' ? '#7affe0' : c.faction === 'rival' ? '#ff8ab0' : f > 0.5 ? '#ffe070' : '#ff7050';
      g.fillRect(x, y, Math.round(w * f), px * 2);
    }
    this.factions?.drawOverlay(g);
    this.colony && this.colonyOverlay(g);
    // drag box
    if (this.drag?.on && this.mode.k === 'normal') {
      const x0 = Math.min(this.drag.x, this.input.mx), y0 = Math.min(this.drag.y, this.input.my);
      const w = Math.abs(this.input.mx - this.drag.x), h = Math.abs(this.input.my - this.drag.y);
      g.fillStyle = 'rgba(122,255,224,0.08)'; g.fillRect(x0, y0, w, h);
      g.strokeStyle = '#7affe0'; g.lineWidth = px; g.setLineDash([px * 3, px * 2]); g.strokeRect(x0 + 0.5, y0 + 0.5, w, h); g.setLineDash([]);
    }
  }
  /** v6: the colony's ground marks: the controlled arm's reach, the signal edge while placing, selection rings, crew bars */
  private colonyOverlay(g: CanvasRenderingContext2D) {
    const c = this.colony!, ctl = c.ctl;
    if (ctl.k === 'arm') this.circle(new THREE.Vector3(c.pod.x, 0, c.pod.z), ctl.arm.reach, '#e0b050');
    if (ctl.k === 'place') this.circle(new THREE.Vector3(c.pod.x, 0, c.pod.z), c.controlRadius, '#7fd48a');
    if (ctl.k === 'drone') { const d = ctl.drone; this.circle(new THREE.Vector3(d.x, 0, d.z), 1.2, '#7fd48a'); }
    const s = c.sel;
    if (s && (s.kind === 'crew' || s.kind === 'drone')) this.circle(new THREE.Vector3(s.ref.x, 0, s.ref.z), s.kind === 'crew' ? 0.7 : 1.1, '#9fe0a8');
    if (s && s.kind === 'struct') this.circle(new THREE.Vector3(s.ref.x, 0, s.ref.z), s.ref.kind === 'gravpole' ? 6 : s.ref.radius + 0.6, '#9fe0a8');
    if (s && s.kind === 'pod') this.circle(new THREE.Vector3(c.pod.x, 0, c.pod.z), 3.6, '#9fe0a8');
    const px = S;
    for (const t of c.teammates) {
      if (!t.alive || !t.root.visible || (t as unknown as { __troopSel?: number }).__troopSel) continue;
      const [sx, sy, ok] = this.screenOf(t.x, t.y + 2.05, t.z); if (!ok) continue;
      const w = 22 * px, x = Math.round(sx - w / 2), y = Math.round(sy);
      g.fillStyle = 'rgba(10,14,12,0.8)'; g.fillRect(x - px, y - px, w + 2 * px, 5 * px);
      g.fillStyle = t.hp > 50 ? '#7fd48a' : t.hp > 25 ? '#e0b050' : '#e0604a'; g.fillRect(x, y, Math.round(w * t.hp / 100), px);
      g.fillStyle = t.suit > 30 ? '#7ab8e0' : '#e0604a'; g.fillRect(x, y + 2 * px, Math.round(w * t.suit / 100), px);
    }
    for (const d of c.drones) {
      if ((d.docked && d.battery > d.def.battery * 0.95) || (d as unknown as { __troopSel?: number }).__troopSel) continue;
      const [sx, sy, ok] = this.screenOf(d.x, d.y + 0.7, d.z); if (!ok) continue;
      const w = 18 * px, x = Math.round(sx - w / 2), y = Math.round(sy);
      g.fillStyle = 'rgba(10,14,12,0.8)'; g.fillRect(x - px, y - px, w + 2 * px, 3 * px);
      g.fillStyle = d.battery > 30 ? '#e0b050' : '#e0604a'; g.fillRect(x, y, Math.round(w * d.battery / d.def.battery), px);
    }
  }
  private circle(p: THREE.Vector3, r: number, col: string) {
    const g = this.og;
    g.fillStyle = col;
    const n = Math.max(24, Math.floor(r * 10));
    for (let i = 0; i < n; i++) {
      if (i % 2) continue;
      const a = (i / n) * Math.PI * 2;
      const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      const [sx, sy, ok] = this.screenOf(x, this.world.surfaceY(clamp(x, 0, this.region.N - 0.01), clamp(z, 0, this.region.N - 0.01)) + 0.08, z);
      if (ok) g.fillRect(Math.round(sx) - S, Math.round(sy) - S, S * 2, S * 2);
    }
  }

  render(post: Post, t: number) {
    post.render(this.world.scene, this.cam.cam, this.world.fxScene, t);
    // v6: the selection's living vignette, drawn into its frame in the HUD after the main image
    const r = this.colony && this.hud.vignetteRect(); if (r) this.hud.vignetteDrawn(this.colony!.renderVignette(this.engine.renderer, r, Math.max(0, t - this.lastRenderT)), this.colony!.vcam, r);
    // the HUD's 3D hardware (plates, instruments, keys, the tool drum), lit, over everything
    if (this.colony) this.hud.render3d(this.engine.renderer, Math.min(0.1, Math.max(0, t - this.lastRenderT)));
    this.lastRenderT = t;
  }
  private lastRenderT = 0;
  private act = true; private offKey: (() => void) | null = null;
  suspend() { this.act = false; this.hud.root.style.display = 'none'; this.overlay.style.display = 'none'; }
  resume() { this.act = true; this.hud.root.style.display = ''; this.overlay.style.display = ''; this.hud.invalidate(); this.input.endFrame(); this.colony?.resumed(); }
  /** a finished design becomes a species of yours */
  addDesign(design: import('../life/design').Design, parent: number | null, helixCost: number) {
    const sp = this.run.reg.add(design, 'veyr', parent, 'design', this.world.time);
    this.emit('design', sp);
    this.veyr.res.helix -= helixCost;
    toast(`New species: <b>${sp.name}</b>. Gestate it in a Brood Womb.`, 'good', 5000);
    this.hud.invalidate();
    return sp;
  }
  /** Gene Vaults were grown Veyr structures; V9 has none (the Sequencer makes gene vials), so the forge gets no bonus */
  get vaults() { return 0; }
  dispose() { this.inventory?.dispose(); this.colony?.dispose(); MACHINES.list = []; this.act = false; this.ocean?.dispose(); this.factions?.dispose(); this.offKey?.(); (window as any).__game === this && ((window as any).__game = null); this.hud.dispose(); this.overlay.remove(); ui().innerHTML = ''; }
}
