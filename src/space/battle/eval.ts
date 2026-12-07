// The battle eval (V9 acceptance: "auto-resolve 20 battles with plausible outcomes by fleet strength"). Twenty seeded
// match-ups of the player's hulls against pirate packs of 2-6, from lopsided to even, each fought out blind by
// autoResolve(); the report lists both sides' worth, the winner, the time and the survivors, and sums up how often the
// stronger side won (it should, mostly) and how close fights went (either way). Run it from the console or a QA step:
//   __fleet.evalBattles(20)
import { autoResolve, sideWorth, type ShipSpec } from './sim';
import { CLASSES, type ClassId } from '../fleet/data';

export interface EvalRow { n: number; a: string; b: string; wa: number; wb: number; ratio: number; winner: string; t: number; aLeft: number; bLeft: number; kills: number; salvage: number }
export function evalBattles(n = 20, seed = 9001) {
  let r = seed >>> 0;
  const rnd = () => { r = (Math.imul(r ^ (r >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return r / 4294967296; };
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const rows: EvalRow[] = [];
  for (let i = 0; i < n; i++) {
    const na = 1 + Math.floor(rnd() * 3), nb = 2 + Math.floor(rnd() * 5);
    const a: ShipSpec[] = [], b: ShipSpec[] = [];
    for (let k = 0; k < na; k++) { const c: ClassId = rnd() < 0.55 ? 'cutter' : 'frigate'; a.push({ id: 'a' + k, cls: c, name: c, hull: CLASSES[c].hull * (0.55 + rnd() * 0.45), missiles: CLASSES[c].magazine * (rnd() < 0.7 ? 1 : 0) }); }
    for (let k = 0; k < nb; k++) { const c: ClassId = rnd() < 0.7 ? 'raider' : 'marauder'; b.push({ id: 'b' + k, cls: c, name: c, hull: CLASSES[c].hull * (0.6 + rnd() * 0.4) }); }
    const wa = sideWorth(a), wb = sideWorth(b);
    const res = autoResolve({ seed: 77 + i * 131, a, b, kind: 'pirates' });
    const left = (s: 0 | 1) => res.ships.filter((q) => q.side === s && q.alive && !q.escaped).length;
    rows.push({ n: i + 1, a: a.map((q) => q.cls[0].toUpperCase()).join(''), b: b.map((q) => q.cls[0].toUpperCase()).join(''), wa: Math.round(wa), wb: Math.round(wb), ratio: +(wa / wb).toFixed(2), winner: res.winner === 0 ? 'FLEET' : res.winner === 1 ? 'PIRATES' : 'DRAW', t: Math.round(res.t), aLeft: left(0), bLeft: left(1), kills: res.kills, salvage: res.loot.chunks });
    void pick;
  }
  const decided = rows.filter((q) => q.winner !== 'DRAW');
  const strongerWon = decided.filter((q) => (q.ratio >= 1) === (q.winner === 'FLEET')).length;
  const clear = decided.filter((q) => q.ratio > 1.35 || q.ratio < 0.74);
  const clearOk = clear.filter((q) => (q.ratio >= 1) === (q.winner === 'FLEET')).length;
  return { rows, summary: { battles: rows.length, decided: decided.length, strongerWon, strongerRate: +(strongerWon / Math.max(1, decided.length)).toFixed(2), clearCut: clear.length, clearCutOk: clearOk, fleetWins: rows.filter((q) => q.winner === 'FLEET').length, avgT: Math.round(rows.reduce((t, q) => t + q.t, 0) / rows.length) } };
}
