// BEASTS in the game: the V9 system (game.ts installs every src/<dir>/system.ts). It makes the ranch (game.beasts,
// beasts/ranch.ts) and the lead (game.lead, robot/lead.ts), registers the pen and lab furniture as buildings
// (beasts/furniture.ts), and hooks them into the rest of the game:
//   the factory   a fouled room's machines run at -50% (machine and extractor steps take rogue.slow(b)), a beast
//                 operator's Assembler job +50% (2x overjoyed: ranch.machineBoost); a Cage Trap
//                 wants its 2 fodder of bait from the haulers
//   the harvest   a harvested carcass gives 3 tissue samples (game/dnaHarvest.ts Harvest.onSamples)
//   the world     the Stiltwool herd walks in on the PATH's 0:12 world change ('stiltwool-herd'; at 12:00 anyway), a
//                 Mossback herd on the 0:16 one ('mossback-herd')
//   the dock      BEASTS opens the herd screen (ui/lab7/beasts.ts); LAB the Splice Rig (ui/lab7/fit.ts installLabSlot)
//   the save      the ranch saves itself every 20 s and loads with a resumed colony
// Events out: beast-caught, beast-tamed, beast-born, beast-conceived, beast-rogue, beast-rogue-end, beast-escaped,
// beast-overjoyed, beast-died, beast-installed, beast-uninstalled, beast-sample, beast-vial, room-fouled, room-cleaned,
// beast-alert, room-webbed, beast-wrecked, beast-spilled, beast-burst, beast-undermined, beast-fleece-burst, biome-open.
import type { Game } from '../game/game';
import type { FBuilding } from '../factory/factory';
import type { ItemId } from '../factory/items';
import { Rand, hashi } from '../core/rand';
import { registerBioFurniture, FODDER, type BioKind } from './furniture';
import { Ranch, ranchOf, fmt } from './ranch';
import { Lead } from '../robot/lead';
import { Harvest } from '../game/dnaHarvest';
import { SPECIES_IDS, speciesName } from './species';
import { BIOME_TABLE } from './biomes';
import { toast } from '../ui/kit';
import { installBeastsUI } from '../ui/lab7/beasts';

/** what each piece of furniture says in the inspector (its live state from the ranch) */
function inspect(k: BioKind) {
  return (b: FBuilding, f: { g: Game }): string => {
    const R = ranchOf(f.g); if (!R) return '';
    const fod = Math.floor(b.inBuf.get(FODDER() as ItemId) ?? 0);
    switch (k) {
      case 'trough': { const r = R.roomAt(b.x, b.z); return `${fod} fodder · ${r ? `in the ${r.label()}` : 'outside any room: no beast eats here'}`; }
      case 'straw_bed': { const q = [...R.rt.values()].find((x) => x.bed === b && x.act === 'sleep'); return q ? `${q.b.name} sleeps here (rest ${Math.round(q.b.needs.rest)})` : 'empty'; }
      case 'nest': { const q = [...R.rt.values()].find((x) => x.b.pregnancy && R.roomOf(x)?.contains(b.x, b.z)); return q ? `${q.b.name}'s litter is due in ${fmt(q.b.pregnancy!.due - R.now)}` : 'no litter due'; }
      case 'cage_trap': { const q = [...R.rt.values()].find((x) => x.trap === b); return q ? `holds ${q.b.name} the ${q.b.lineageName} (stress ${Math.round(q.b.stress.v)}): the drone leads it to a pen` : fod >= 2 ? 'baited: waiting for a beast of medium size or smaller (or a giant bug up to 2 m)' : `bait: ${fod}/2 fodder`; }
      case 'shearing_post': { const q = [...R.rt.values()].find((x) => x.shear === b); const n = [...R.rt.values()].filter((x) => x.b.jobs.includes('wool') && !x.b.dead).length; return q ? `${q.b.name} ${q.c && Math.hypot(q.c.x - b.x, q.c.z - b.z) < 2 ? 'is being clipped' : 'walks up to be clipped'}` : `${n} wool beast${n === 1 ? '' : 's'} clipped here when their fleece has grown`; }
      case 'sampler': return `${R.bank.samples.length} tissue sample${R.bank.samples.length === 1 ? '' : 's'} in the bank`;
      case 'sequencer': { const q = R.bank.queue[0]; return q ? `reading a ${q.slot.toUpperCase()} vial: ${Math.round(q.t)}/40 s (${R.bank.queue.length} queued)` : `${R.bank.vials.length} vial${R.bank.vials.length === 1 ? '' : 's'} sequenced · queue empty`; }
      case 'splice_rig': return R.rig ? `pairing booked: ${R.byId(R.rig.mother)?.name ?? '?'} x ${R.byId(R.rig.father)?.name ?? '?'} with ${R.rig.vials.length} vial(s)` : `${R.rigSlots()} vial slots · open it from the LAB`;
      case 'implant_table': { const q = [...R.rt.values()].find((x) => x.op?.table === b && x.op.phase !== 'walk'); return q ? `${q.b.name}: ${q.op!.phase === 'table' ? 'on the table' : 'resting'} ${Math.round(q.op!.t)}/${Math.round(q.op!.dur)} s` : `${R.spares.length} spare part${R.spares.length === 1 ? '' : 's'} on the shelf`; }
    }
    return '';
  };
}
registerBioFurniture((k) => ({ inspect: inspect(k) }));

export function install(g: Game) {
  const R = new Ranch(g);
  (g as unknown as { beasts: Ranch }).beasts = R;
  const lead = new Lead(g, R);
  (g as unknown as { lead: Lead }).lead = lead;
  g.on('beast-caught', (d: { id: number }) => lead.lead(d.id));
  g.on('beast-clean', (d: { room: number }) => lead.clean(d.room));
  g.update$.push((dt) => { R.update(dt); lead.update(dt); });

  // the factory: a fouled room's machines at half speed; the trap's bait
  const F = g.factory as unknown as Record<string, unknown> & { wants(t: FBuilding, id: ItemId): number };
  if (F) {
    for (const k of ['machineStep', 'extractStep']) {
      const o = F[k] as ((b: FBuilding, dt: number) => void) | undefined;
      if (typeof o === 'function') { const f0 = o.bind(F); F[k] = (b: FBuilding, dt: number) => f0(b, dt * R.rogue.slow(b) * R.machineBoost(b)); }
    }
    const w0 = F.wants.bind(F);
    F.wants = (t: FBuilding, id: ItemId) => (t.kind === 'cage_trap' ? (id === FODDER() ? Math.max(0, 2 - (t.inBuf.get(id) ?? 0)) : 0) : w0(t, id));
  }

  // a harvested carcass: its 3 samples
  Harvest.onSamples = (name, at) => {
    const id = SPECIES_IDS.find((s) => speciesName(s) === name || speciesName(s).toLowerCase() === name.toLowerCase());
    if (id) { const n = R.carcass(id, at.x, at.z); if (n) R.note(`${n} tissue samples from a ${name} carcass`); }
  };

  // the Stiltwool herd walks in at the PATH's 0:12 world change (or at 12:00)
  let herd = false;
  const stilt = () => { if (herd) return; herd = true; g.world.spawnBioHerds(new Rand(hashi(g.world.seed, 0x571)), ['stiltwool']); };
  g.on('world-change', (d: { id?: string }) => { if (d?.id === 'stiltwool-herd') stilt(); });
  g.update$.push(() => { if (!herd && g.world.time > 12 * 60) stilt(); });
  // and a Mossback herd at the first capture (0:16): the 0:28 row is the Mossback, the Dungbull's two parents, and the
  // landing's own Mossbacks had often wandered out of the traps' reach by then
  let moss = false;
  g.on('world-change', (d: { id?: string }) => { if (d?.id === 'mossback-herd' && !moss) { moss = true; g.world.spawnBioHerds(new Rand(hashi(g.world.seed, 0x3055)), ['mossback']); } });

  // the other biomes open with the CI tiers (beasts/biomes.ts): their herds wander into reach; a loaded run brings
  // back those of the tiers it had reached
  const opened = new Set<string>();
  const openBiomes = (tier: number, quiet = false) => {
    for (const bt of BIOME_TABLE) {
      if (bt.ci <= 0 || bt.ci > tier || opened.has(bt.key)) continue;
      opened.add(bt.key);
      const at = g.world.spawnBioHerds(new Rand(hashi(g.world.seed, 0xb10e + bt.ci)), bt.species);
      if (quiet || !at.length) continue;
      const names = at.map((h) => speciesName(h.id));
      const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
      toast(`<b>${list}</b> herds come ${bt.from}. New genes for the rig.`, 'story', 6500);
      R.note(`${list} herds came ${bt.from}`);
      g.emit('biome-open' as never, { biome: bt.key, ci: bt.ci, herds: at } as never);
    }
  };
  g.on('ci-tier', (d: { tier?: number }) => openBiomes(d?.tier ?? 0));
  const tierNow = () => (g as unknown as { path?: { tier?: number } }).path?.tier ?? 0;
  if (g.opts.resumeColony) {
    if (g.colony?.ready) queueMicrotask(() => openBiomes(tierNow(), true)); else g.on('colony-ready', () => openBiomes(tierNow(), true));
  }

  // the save
  if (g.opts.resumeColony) R.load();
  installBeastsUI(g);
}
