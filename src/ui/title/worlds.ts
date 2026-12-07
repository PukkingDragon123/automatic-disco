// The star system's five worlds for NEW COLONY (newgame.ts): the same seed always charts the same worlds, each with
// its survey facts and a difficulty rating; the gentlest is clearly marked as the first landing.
//   systemWorlds(runSeed) -> World[]
import { hashi } from '../../core/rand';
import { makePlanet, type Planet } from '../../world/planet';

export interface World { seed: number; planet: Planet; diff: number; orbit: number; size: number; ph: number; facts: [string, string][]; tag: string }
const HARSH = new Set(['tundra', 'desert', 'ashland', 'crystal', 'ocean', 'reef']);
export function systemWorlds(runSeed: number): World[] {
  const out: World[] = [];
  for (let i = 0; i < 5; i++) {
    const seed = (hashi(runSeed, 4421, i) % 900000) + 1000;
    const planet = makePlanet(seed);
    const avg = planet.regions.reduce((a, r) => a + r.danger, 0) / planet.regions.length;
    const harsh = planet.regions.filter((r) => HARSH.has(r.biome)).length / planet.regions.length;
    const h = (k: number) => (hashi(seed, k) % 1000) / 1000;
    const g = 0.62 + h(1) * 0.7, temp = Math.round(-30 + (1 - harsh) * 40 + h(2) * 25 - (i * 6));
    let diff = Math.round(1 + (avg - 1) * 1.4 + harsh * 2.4 + Math.abs(g - 1) * 2.2);
    diff = Math.max(1, Math.min(5, diff));
    const biomes = new Map<string, number>(); for (const r of planet.regions) biomes.set(r.biome, (biomes.get(r.biome) ?? 0) + 1);
    const top = [...biomes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([b]) => b.toUpperCase()).join(' · ');
    const water = Math.round(20 + h(3) * 60);
    out.push({
      seed, planet, diff, orbit: 9 + i * 6.2 + h(4) * 2, size: 0.9 + h(5) * 1.3, ph: h(6) * Math.PI * 2, tag: top,
      facts: [['GRAVITY', `${g.toFixed(2)} G`], ['ATMOSPHERE', h(7) > 0.3 ? `N2-O2 ${(0.6 + h(8) * 0.7).toFixed(1)} ATM` : 'THIN CO2'], ['MEAN TEMP', `${temp} C`], ['SURFACE WATER', `${water}%`], ['LIFE SIGNS', h(9) > 0.15 ? `${Math.round(30 + h(10) * 400)} SPECIES` : 'NONE'], ['REGIONS', `${planet.regions.length}`]],
    });
  }
  // the gentlest world is the recommended first landing: make sure one is clearly the easiest
  const min = Math.min(...out.map((w) => w.diff));
  const easiest = out.find((w) => w.diff === min)!;
  easiest.diff = Math.max(1, Math.min(easiest.diff, 2));
  return out;
}
