// The progression layer on a planet game (V9 1): ONE PATH (src/research/path.ts) instead of mastery, the research
// queue, the knowledge kinds, the Upgrader and the mission. installProgression(game) attaches:
//   game.path = game.unlocks   the PATH (lesson steps, Colony Index, Research Points; every gate in the game reads it)
//   game.research              compat for v7 callers: unlocked(id) / has(id) / requirementOf(id) read the PATH
//   game.upgrades              pod upgrades as 20 s Field Bench jobs (research/upgrades.ts)
//   game.director              PHOEBE, the event director (story/director.ts)
//   game.quests                Teo's lessons (story/questData.ts; no rewards)
//   game.teo                   Teo's last half hour (story/teo.ts)     game.notes  Teo's notes cards (story/notes.ts)
//   game.social / game.subs    Teo's bond and the subtitle strip (src/social)
// The PATH's steps are counted here from the game's own events and from the herd (game.beasts.all(), beasts agent):
//   landing   the colony is down                    plates   iron plate by hand (fabricator, salvage)
//   shed      a room enclosed                       machine_plate  a machine made iron plate ('produced')
//   capture   a beast in the herd ('beast-captured')   hauls  a tamed, implanted beast with the hauler job
//   second_species  two species in the herd       dungbull / fourhand  that archetype in the herd
//   n2_machine  a Cortex Chip beast on a machine job (assembler)
// The Colony Index: +5 the first room of each type, +3 per working beast, +5 per new lineage, +1 per 100 machine items.
import type { Game } from '../game/game';
import { Path, herdOf, featureOfKind, CI_POINTS, SKILL_FEATURE, ROWS, menuCap, type HerdBeast } from './path';
import { entryCountWith, rowGrants } from './menu';
import { Upgrades } from './upgrades';
import { Director, CALM_UNTIL } from '../story/director';
import { registerProgressionBuildings } from './buildings';
import { anyG, resolve } from './util';
import { bindWorld } from './world';
import { Quests } from '../story/quests';
import { Tracker } from '../story/tracker';
import { Notes } from '../story/notes';
import { installTeo } from '../story/teo';
import { installSocial } from '../social';
import { installPodHome, enterPod } from '../pod/interior';
import { hookDock } from './dock';
import { Skills } from '../game/skills';
import { archetypeOf } from '../beasts/archetypes';
import { bodyOf } from '../beasts/pheno';
import { roomsOf } from '../rooms/system';
import { toast } from '../ui/kit';

export { Path, Upgrades, Director };

let pending: Game | null = null;
// registered at import, before any Factory builds its catalogue
registerProgressionBuildings(() => pending);
/** the test pages run the buildings against a stand-in host (src/research/test.ts) */
export function bindTestHost(host: unknown) { pending = host as Game; }

/** the species a herd beast is (its genome's base species, else its own field) */
function speciesOf(b: HerdBeast): string | null {
  try { if (b.genome) return bodyOf(b.genome as never).base; } catch { /* a stand-in */ }
  return b.species ?? null;
}
function archOf(b: HerdBeast): string | null {
  if (b.archetype) return b.archetype;
  try { return b.genome ? archetypeOf(b.genome as never)?.id ?? null : null; } catch { return null; }
}

export function installProgression(game: Game) {
  const G = anyG(game);
  if (G.path) return G.progression?.parts;
  pending = game;
  const path = new Path(game);
  const upgrades = new Upgrades(game);
  const director = new Director(game);
  const quests = new Quests(game);
  const notes = new Notes();
  // v7 callers (colony.canBuild, logistics, MERIDIAN's compat) read these; every answer comes from the PATH
  const research = {
    unlocked: (id: string) => path.has(id), has: (id: string) => path.has(id),
    requirementOf: (id: string) => (path.covers(id) && !path.has(id) ? path.lockLine(id) : null),
    data: {}, total: {}, log: [], addData: () => 0, gate: path,
  };
  G.path = path; G.unlocks = path; G.research = research; G.upgrades = upgrades; G.director = director; G.quests = quests; G.notes = notes;
  // V9 1 "No threats before 1:45": the rival programmes' first wave waits for the director's calm too (their own
  // timer sent the first raid at the pod about four minutes in, and every two minutes after)
  // (and their scouts: a scout drone circled the pod within two minutes, and a wild apex that fought it turned on the
  // pod next; a pod with no defences yet is gone in a minute)
  const F = G.factions as { test?: boolean; programmes?: { waveT: number; scoutT: number }[] } | undefined;
  // pacing round 3: the programmes' first waves are staggered six minutes apart after the calm (all of them firing at
  // 1:45 at once killed the pod by 1:58), their scouts two minutes ahead of each wave
  if (F && !F.test) (F.programmes ?? []).forEach((p, i) => { p.waveT = Math.max(p.waveT, CALM_UNTIL + i * 360); p.scoutT = Math.max(p.scoutT, CALM_UNTIL + Math.max(0, i * 360 - 120)); });
  G.mastery = undefined; G.mission = undefined;
  // game/skills.ts: every id the PATH names follows the PATH, and so do the old skills it replaced (SKILL_FEATURE:
  // 'works' no longer says "Needs Field Works" where a placement skips the PATH's own check)
  Skills.gate = (id: string) => { const f = Object.prototype.hasOwnProperty.call(SKILL_FEATURE, id) ? SKILL_FEATURE[id] : null; return f ? path.has(f) : path.covers(id) ? path.has(id) : null; };
  path.quests = quests;
  // the build menu's cap holds a row whose new entries would run the menu over it (research/menu.ts)
  path.capOk = (row: number) => entryCountWith(game, rowGrants(ROWS[row].unlocks)) <= menuCap(path.played() / 60);
  path.capFits = (grants: string[]) => entryCountWith(game, new Set(grants)) <= menuCap(path.played() / 60);
  const people = installSocial(game, quests);
  G.social = people.social; G.subs = people.subs;
  const home = installPodHome(game);
  const teo = installTeo(game, { path, director, quests, notes }); G.teo = teo;
  bindWorld(game, path);
  // a saved run carries the progression (flow.ts writes run.prog)
  const saved = G.run?.prog;
  if (saved && typeof saved === 'object' && !(saved instanceof Function)) {
    try { path.load(saved.path); upgrades.load(saved.upgrades); director.load(saved.director); people.social.load(saved.social); quests.load(saved.quests); home.load(saved.home); teo.load(saved.teo); } catch (e) { console.error('progression load', e); }
  }
  const save = () => ({ v: 9, path: path.toJSON(), upgrades: upgrades.toJSON(), director: director.toJSON(), quests: quests.toJSON(), social: people.social.toJSON(), home: home.toJSON(), teo: teo.toJSON() });
  try { Object.defineProperty(G.run, 'prog', { configurable: true, enumerable: true, get: save, set: () => { /* the live state wins */ } }); } catch { /* a stand-in run */ }
  const parts = { path, upgrades, director, quests, teo, notes, social: people.social };
  G.progression = { save, open: (tab?: string) => openTerminal(game, tab), parts };
  const tracker = new Tracker(quests); G.questTracker = tracker;
  { const d0 = game.dispose.bind(game); game.dispose = () => { try { tracker.dispose(); people.dispose(); notes.dispose(); teo.dispose(); } catch (e) { console.error('progression dispose', e); } d0(); }; }
  hookDock(game, path);
  // clicking the pod zooms inside it (a real click on the canvas, not a selection from elsewhere)
  let lastDown = 0;
  addEventListener('pointerdown', (e) => { if (e.button === 0 && e.target === G.engine?.canvas) lastDown = performance.now(); }, true);
  game.on('colony-select', (s: { kind?: string } | null) => { if (s?.kind === 'pod' && performance.now() - lastDown < 450) void enterPod(game); });
  G.enterPod = () => enterPod(game);
  // difficulty: the planet's danger and the run's preset scale Phoebe
  const P = new URLSearchParams(location.search);
  if (G.opts?.danger) director.difficulty = Math.max(0.8, Math.min(1.4, 0.8 + 0.2 * Number(G.opts.danger)));
  { const dk = Number((G as { run?: { flags?: Record<string, number> } }).run?.flags?.['difficulty'] ?? 100) / 100; if (dk > 0 && Math.abs(dk - 1) > 0.01) director.difficulty = Math.max(0.5, Math.min(2.2, director.difficulty * dk)); }
  if (P.has('difficulty')) director.difficulty = Math.max(0.6, Math.min(1.6, Number(P.get('difficulty')) || 1));

  // ---------------------------------------------------------------- lesson steps and quest steps from the game's events
  const ciOn = () => path.has('sys:colony_index');
  const plates = (out: Record<string, number> | undefined) => { const n = Number(out?.iron_plate ?? 0); if (n > 0) path.step('plates', n); };
  game.on('hand-crafted', (d: { id: string; out?: Record<string, number> }) => { plates(d?.out); quests.hit('hand:' + d?.id); });
  // (the wreck's own 12 plates are salvage, not plates by hand: the step counts the fabricator's)
  game.on('salvaged', () => quests.hit('salvage'));
  game.on('hand-mined', () => quests.hit('mine'));
  game.on('room-enclosed', () => { path.step('shed'); quests.hit('room'); });
  game.on('produced', (d: { item: string; n: number }) => {
    if (d?.item === 'iron_plate') path.step('machine_plate');
    if (!ciOn()) return;
    path.paid.items += Number(d?.n ?? 1) || 0;
    while (path.paid.items >= CI_POINTS.perItems) { path.paid.items -= CI_POINTS.perItems; path.addCI(1, '100 machine-made items'); }
  });
  game.on('built', (d: { kind: string }) => { if (!d?.kind) return; quests.hit('build:' + d.kind); const f = featureOfKind(d.kind); if (f !== d.kind) quests.hit('build:' + f); });
  // (a rival expedition's own 'captured' { by: 'expedition' } is not the colony's catch)
  for (const ev of ['beast-captured', 'beast-caught', 'captured']) game.on(ev, (d: { expedition?: boolean; by?: string } | null) => { if (!d?.expedition && d?.by !== 'expedition') path.step('capture'); });
  for (const ev of ['beast-hauls', 'beast-work']) game.on(ev, (d: { job?: string } | null) => { if (!d?.job || d.job === 'hauler') path.step('hauls'); });
  game.on('squad-order', () => quests.hit('order'));
  game.on('screen-open', (d: { id: string }) => quests.hit('open:' + d?.id));
  game.on('pod-enter', () => quests.hit('enter:pod'));
  game.on('story-event', (d: { id: string; phase: string }) => { if (d?.phase === 'end') quests.hit('event:' + d.id); });
  // a tissue sample of a creature goes into the stores; the Research Desk reads them in order (RP: new species 20)
  game.on('sample', (d: { kind?: string; species?: string; item?: string | null }) => { if (d?.kind === 'creature' && d.species && d.item) path.sampleQueue.push(d.species); });
  // the ranch's sampler bench (beasts/ranch.ts 'beast-sample' { sp, n }): each sample read in turn
  game.on('beast-sample' as never, ((d: { sp?: string; n?: number }) => { if (d?.sp) for (let k = 0; k < Math.min(12, d.n ?? 1); k++) path.sampleQueue.push(d.sp); }) as never);
  path.on('tier', (d: { tier: number }) => toast(`<b>COLONY INDEX TIER ${d.tier}</b>`, 'good', 4200));

  // ---------------------------------------------------------------- polled: the herd, the rooms, the Colony Index
  // the Colony Index opens with Teo's death (row 0:24): what stood before it is its baseline and pays nothing, so the
  // first tier comes from the colony's own growth after him (the table: CI 1 at about 0:35)
  const pollHerd = () => {
    const herd = herdOf(game); if (!herd.length) return;
    if (!path.done('capture')) path.step('capture');
    const species = new Set<string>();
    // a lineage born in the colony: one no wild-caught beast carries (a pure-bred calf is its parents' lineage)
    const wild = new Set(herd.filter((b) => !(b.gen ?? 0)).map((b) => b.lineage));
    for (const b of herd) {
      const sp = speciesOf(b); if (sp) species.add(sp);
      const implanted = (b.implants?.length ?? 0) > 0, jobs = b.jobs ?? [];
      if (b.tamed !== false && implanted && jobs.includes('hauler') && !path.done('hauls')) path.step('hauls');
      const a = archOf(b);
      if (a === 'dungbull' && !path.done('dungbull')) path.step('dungbull');
      if (a === 'fourhand' && !path.done('fourhand')) path.step('fourhand');
      if (b.implants?.some((i) => i.id === 'cortex_chip') && jobs.includes('assembler') && !path.done('n2_machine')) path.step('n2_machine');
      // CI: a working beast (+3 once), a new lineage born in the colony (+5 once)
      // (what stands when the CI opens at Teo's death pays then: the pen, the shed's workshop, the first hauler)
      if (jobs.length && !path.paid.workers.has(b.id) && ciOn()) { path.paid.workers.add(b.id); path.addCI(CI_POINTS.worker, 'A working beast'); }
      if ((b.gen ?? 0) > 0 && b.lineage && !wild.has(b.lineage) && !path.paid.lineages.has(b.lineage) && ciOn()) { path.paid.lineages.add(b.lineage); path.addCI(CI_POINTS.lineage, 'A new lineage'); }
    }
    if (species.size >= 2 && !path.done('second_species')) path.step('second_species');
  };
  const pollRooms = () => {
    const R = roomsOf(game); if (!R) return;
    for (const r of R.set.list) { const t = r.type; if (t && !path.paid.rooms.has(t) && ciOn()) { path.paid.rooms.add(t); path.addCI(CI_POINTS.room, `First ${t.replace(/_/g, ' ')}`); } }
  };

  // ---------------------------------------------------------------- the pod's tool slots and fabricator follow the PATH
  let slotsHooked: unknown = null, fabHooked: unknown = null;
  const SLOT_COST = [{ iron_plate: 8, gear: 4, copper_wire: 10 }, { iron_plate: 12, gear: 8, copper_wire: 16 }];
  const hookColony = () => {
    const C = G.colony; if (!C) return;
    if (C.slots?.setUpgrader && slotsHooked !== C) { slotsHooked = C; C.slots.setUpgrader({ ready: () => upgrades.upgraderReady(), name: 'FIELD BENCH', cost: (_slot: number, level: number) => resolve(SLOT_COST[Math.max(0, Math.min(1, level - 1))] as Record<string, number>) }); }
    if (C.fab?.setGate && fabHooked !== C.fab) { fabHooked = C.fab; C.fab.setGate((id: string) => (path.has('hand:' + id) ? null : path.lockLine('hand:' + id) ?? 'NOT ON THE PATH')); }
  };

  // ---------------------------------------------------------------- the clocks (game time: pause and speed apply)
  let fast = 0, slow = 0;
  G.update$?.push((dt: number) => {
    hookColony();
    if (G.colony && !path.done('landing')) path.step('landing');
    fast += Math.max(dt, 1 / 60);
    if (fast >= 0.5) { fast = 0; try { pollHerd(); quests.poll(); path.tick(); } catch (e) { console.error('path tick', e); } }
    // V9 1: no threat before 1:45. A wild predator provoked near the pod (a felled tree, the claw) would otherwise go
    // for the hull in the first minutes: the pod is "calm" to the wild until then (game/ai.ts golemMind)
    const PT = G.colony?.podTarget as { calm?: boolean } | undefined; if (PT) PT.calm = path.played() < CALM_UNTIL;
    // (and the expeditions' towers and bunkers: a watchtower by a rig 25 m out shot the shed's machines at 0:20)
    const FC = G.factions as { test?: boolean; calm?: boolean; t: number; raidGate: number; raids: number; defence: number } | undefined;
    if (FC && !FC.test) {
      // V9 pacing round 3, the storyteller (game/factions/index.ts): the first raid 90 s after the colony can defend
      // itself (the guard job, or a turret up), never inside the opening calm; the towers hold fire until it goes
      const fb = (G.factory?.buildings ?? []) as { kind: string; dead?: boolean; inBuf?: Map<string, number> }[];
      const turrets = fb.filter((b) => b.kind === 'turret' && !b.dead);
      if (FC.raidGate === Infinity && (path.has('job:guard') || turrets.length > 0)) FC.raidGate = FC.t + Math.max(90, CALM_UNTIL - path.played());
      // (a turret counts toward the defence while it has ammunition to fire)
      const armed = turrets.filter((b) => (b.inBuf?.get('ammo') ?? 0) > 0).length;
      const guards = [...((G.beasts?.rt as Map<number, { b: { dead?: boolean; jobs?: string[] } }> | undefined)?.values() ?? [])].filter((r) => !r.b.dead && r.b.jobs?.[0] === 'guard').length;
      FC.defence = armed * 2 + guards;
      FC.calm = path.played() < CALM_UNTIL || FC.raids === 0;
    }
    if (dt <= 0) return;
    slow += dt;
    if (slow >= 2) { slow = 0; try { pollRooms(); } catch (e) { console.error('path rooms', e); } }
    try { upgrades.tick(dt); } catch (e) { console.error('bench tick', e); }
    try { teo.tick(dt); } catch (e) { console.error('teo tick', e); }
    try { if (!G.descending) director.tick(dt); } catch (e) { console.error('director tick', e); }
  });
  upgrades.on('install', (d: { def: { name: string } }) => toast(`Field Bench: <b>${d.def.name}</b> installed.`, 'good', 4500));
  return parts;
}

/** open the PATH board from anywhere in the game */
export function openTerminal(game: Game, tab?: string) {
  const G = anyG(game);
  void import('../ui/skillTree').then((m) => m.openSkillTree(G.engine, G, tab as never));
}
