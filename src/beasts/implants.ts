// BEASTS (V9 2.5): what is installed in a beast. The neural implant sets its tier (N1 Neural Tab, N2 Cortex Chip, N3
// Cortex Lattice, N4 Mind Crown): the jobs it can run and the neural load it can carry. The cyber parts are the
// life/cyber/catalog.ts cy_* parts; each adds load by kind (4 per cyber limb or tool arm, 3 per sensor, 2 for armour
// and back rigs), the N3 Inhibitor adds 4 and turns a rogue episode into a sulk. Removal returns the part at +10% wear.
import { CYBER } from '../life/cyber/catalog';

export interface Implant { id: string; wear: number }
export const NEURAL: Record<string, { tier: number; name: string; jobs: number }> = {
  neural_tab: { tier: 1, name: 'Neural Tab', jobs: 1 },
  cortex_chip: { tier: 2, name: 'Cortex Chip', jobs: 2 },
  cortex_lattice: { tier: 3, name: 'Cortex Lattice', jobs: 3 },
  mind_crown: { tier: 4, name: 'Mind Crown', jobs: 3 },
};
export const INHIBITOR = 'inhibitor';
/** neural capacity by tier (N0, a tame beast without an implant, carries one passive producer's job) */
export const CAPACITY = [5, 10, 20, 35, 50];
export const LOAD = { job: 5, limb: 4, sensor: 3, armour: 2, inhibitor: 4 };
export const isImplantId = (id: string) => id in NEURAL || id === INHIBITOR || !!CYBER[id];

export const tierOf = (imp: readonly Implant[]) => imp.reduce((t, i) => Math.max(t, NEURAL[i.id]?.tier ?? 0), 0);
/** the cyber parts and the neural implant fitted (for the sculptor, which draws both; workerProfile reads the parts) */
export const fitOf = (imp: readonly Implant[]) => imp.filter((i) => CYBER[i.id] || NEURAL[i.id]).map((i) => i.id);
/** the load an implant puts on the mind */
export function implantLoad(id: string): number {
  if (id === INHIBITOR) return LOAD.inhibitor;
  const c = CYBER[id]; if (!c) return 0;
  return c.slot === 'fore' || c.slot === 'hind' || c.slot === 'tool' ? LOAD.limb : c.slot === 'head' ? LOAD.sensor : LOAD.armour;
}
export const neuralLoad = (jobs: number, imp: readonly Implant[]) => jobs * LOAD.job + imp.reduce((s, i) => s + implantLoad(i.id), 0);
export const capacityOf = (tier: number) => CAPACITY[Math.max(0, Math.min(4, tier))];
/** install: a neural implant replaces the one in the head (returned); an Inhibitor needs N3 */
export function installImplant(imp: Implant[], id: string): { ok: boolean; reason?: string; removed?: Implant } {
  if (!isImplantId(id)) return { ok: false, reason: 'not an implant' };
  if (id === INHIBITOR && tierOf(imp) < 3) return { ok: false, reason: 'the Inhibitor needs a Cortex Lattice (N3)' };
  if (imp.some((i) => i.id === id) && !CYBER[id]) return { ok: false, reason: 'already installed' };
  let removed: Implant | undefined;
  if (NEURAL[id]) { const k = imp.findIndex((i) => NEURAL[i.id]); if (k >= 0) removed = { ...imp.splice(k, 1)[0] }; }
  imp.push({ id, wear: 0 });
  if (removed) removed.wear = Math.min(1, removed.wear + 0.1);
  return { ok: true, removed };
}
/** remove: the part comes back with 10% more wear */
export function uninstallImplant(imp: Implant[], id: string): Implant | null {
  const k = imp.findIndex((i) => i.id === id); if (k < 0) return null;
  const r = imp.splice(k, 1)[0];
  return { id: r.id, wear: Math.min(1, r.wear + 0.1) };
}
