// CENTURY (DESIGN.md 3): what the next hundred years make of what you leave behind. Yearly steps: logistic births from
// brood traits, carrying capacity from the range's habitat, food security and diet breadth; background deaths,
// predation against defence, climate events against adaptations, inbreeding and disease against genetic diversity;
// selection drifts the traits the events test. 200 Monte-Carlo runs give the survival odds; the median run is the
// story the screen animates. Pure data, seeded.
import { Rand, clamp01, clamp } from '../../core/rand';
import { SPECIES } from './species';
import { TRAITS, tr, type Genome } from './genome';

export interface CenturyInput {
  sp: string; genome: Genome; seed: number;
  /** alive now (eggs count half), of which adults */
  pop: number; adults: number;
  diversity: number;
  /** 50 m cells the group used in the run (its home range), a den/nest claimed, food security 0..1 */
  cells: number; den: boolean; food: number; established: boolean;
  /** predation pressure 0..1 in the world it leaves (predators and the apex alive) */
  predators: number;
}
export type Verdict = 'EXTANT' | 'ENDANGERED' | 'EXTINCT';
export interface CEvent { year: number; id: string; name: string; dead: number }
export interface CRun { pop: number[]; div: number[]; range: number[]; events: CEvent[]; traits: Record<string, number>[]; maps: Uint8Array[]; extinct: number | null }
export type Tier = 'THRIVING' | 'ESTABLISHED' | 'ENDANGERED' | 'EXTINCT';
export interface CenturyResult {
  input: CenturyInput; p: number; verdict: Verdict; median: CRun;
  /** the stamp the player sees: EXTANT splits into THRIVING (nearly every future lives and the median line has grown
   *  well past what was left) and ESTABLISHED */
  tier: Tier;
  band: { lo: number[]; med: number[]; hi: number[] };
  /** start and end trait means of the median run (selection's drift) */
  start: Record<string, number>; end: Record<string, number>;
  habitat: Float32Array; runs: number;
}
export const MAP = 24, YEARS = 100, RUNS = 200;

const EVENTS: { id: string; name: string; odds: number; trait: string; kill: number }[] = [
  { id: 'drought', name: 'Drought', odds: 0.11, trait: 'heat', kill: 0.12 },
  { id: 'flood', name: 'Great flood', odds: 0.07, trait: 'stamina', kill: 0.08 },
  { id: 'cold', name: 'Cold snap', odds: 0.07, trait: 'cold', kill: 0.14 },
  { id: 'heat', name: 'Heat wave', odds: 0.06, trait: 'heat', kill: 0.1 },
  { id: 'plague', name: 'Plague', odds: 0.05, trait: 'immune', kill: 0.28 },
  { id: 'apex', name: 'Apex migration', odds: 0.06, trait: 'armour', kill: 0.1 },
  { id: 'famine', name: 'Famine', odds: 0.06, trait: 'diet', kill: 0.12 },
  { id: 'bloom', name: 'Bloom year', odds: 0.1, trait: 'fertility', kill: 0 },
];

/** the region's habitat quality per map cell (the valley in the middle, the river line rich, uplands poor) */
export function habitat(seed: number): Float32Array {
  const r = new Rand(seed ^ 0x7c3), H = new Float32Array(MAP * MAP), rx = r.range(-2, 2), bends = r.range(1.5, 3.5);
  for (let z = 0; z < MAP; z++) for (let x = 0; x < MAP; x++) {
    const river = MAP / 2 + rx + Math.sin((z / MAP) * Math.PI * bends) * 3;
    const d = Math.abs(x - river), up = Math.hypot(x - MAP / 2, z - MAP / 2) / (MAP / 2);
    H[z * MAP + x] = clamp01(0.9 - d * 0.06 - up * 0.35 + (r.next() - 0.5) * 0.35);
  }
  return H;
}

function oneRun(I: CenturyInput, H: Float32Array, r: Rand): CRun {
  const sp = SPECIES[I.sp], g = I.genome;
  const T: Record<string, number> = {}; for (const t of TRAITS) T[t] = tr(g, t);
  const lifeY = sp.lifeMin * 0.6, mature = Math.max(1, Math.round(lifeY * 0.2));
  const K0 = 2800 / Math.pow(sp.mass, 0.6);
  const diet = clamp01(Math.max(sp.diet.meat, sp.diet.plant) * 0.6 + Math.min(sp.diet.meat, sp.diet.plant) * 0.7 + sp.diet.carrion * 0.2 + (T.diet - 0.5) * 0.6);
  // occupied range: a blob round the valley's middle sized by the cells used
  const occ = new Uint8Array(MAP * MAP), c0 = (MAP / 2) | 0;
  const want = clamp(Math.round(1 + I.cells / 12 + (I.established ? 3 : 0) + (I.den ? 1 : 0)), 1, 30);
  const order = [...Array(MAP * MAP).keys()].sort((a, b) => Math.hypot(a % MAP - c0, (a / MAP | 0) - c0) - Math.hypot(b % MAP - c0, (b / MAP | 0) - c0));
  for (let i = 0; i < want; i++) occ[order[i]] = 1;
  let N = Math.max(0, I.pop), adults = Math.min(N, I.adults), div = clamp01(I.diversity);
  const run: CRun = { pop: [], div: [], range: [], events: [], traits: [], maps: [], extinct: null };
  let apexYears = 0;
  const pois = (m: number) => { if (m <= 0) return 0; if (m > 30) return Math.max(0, Math.round(m + r.gauss() * Math.sqrt(m))); let k = 0, p = Math.exp(-m), s = p; const u = r.next(); while (u > s && k < 200) { k++; p *= m / k; s += p; } return k; };
  const binom = (n: number, p: number) => { p = clamp01(p); if (n <= 0 || p <= 0) return 0; if (n > 40) return clamp(Math.round(n * p + r.gauss() * Math.sqrt(n * p * (1 - p))), 0, n); let k = 0; for (let i = 0; i < n; i++) if (r.next() < p) k++; return k; };
  for (let y = 0; y <= YEARS; y++) {
    let cells = 0, K = 0;
    for (let i = 0; i < occ.length; i++) if (occ[i]) { cells++; K += H[i] * K0; }
    K *= (0.55 + 0.45 * I.food) * (0.6 + 0.6 * diet);
    run.pop.push(N); run.div.push(div); run.range.push(cells);
    if (y % 25 === 0) run.maps.push(occ.slice());
    if (y % 10 === 0) run.traits.push({ ...T });
    if (y === YEARS) break;
    if (N < 2) { if (run.extinct === null) run.extinct = y; N = 0; continue; }
    // events this year
    let foodK = 1, kill = 0;
    for (const ev of EVENTS) {
      if (!r.chance(ev.odds * (ev.id === 'plague' ? 0.6 + (1 - div) * 1.4 : 1))) continue;
      if (ev.id === 'bloom') { foodK *= 1.35; run.events.push({ year: y, id: ev.id, name: ev.name, dead: 0 }); continue; }
      if (ev.id === 'drought' || ev.id === 'famine') foodK *= 0.6;
      if (ev.id === 'apex') apexYears = 3;
      const resist = clamp01(T[ev.trait] * 0.9 + (ev.id === 'cold' ? Math.min(0.3, Math.log10(sp.mass) * 0.08) : 0) + (ev.id === 'flood' && sp.aquatic ? 0.4 : 0));
      const d = binom(N, ev.kill * (1.25 - resist) * (1 - Math.min(0.4, Math.log10(sp.mass) * 0.1)));
      kill += d; N -= d;
      // selection: the survivors carry more of what saved them
      T[ev.trait] = clamp01(T[ev.trait] + 0.015 + d / Math.max(1, N + d) * 0.05);
      run.events.push({ year: y, id: ev.id, name: ev.name, dead: d });
    }
    // predation against defence (armour, size, group, speed, senses); small groups suffer more (Allee)
    const defence = clamp01(sp.armour * 0.7 + (T.armour - 0.5) * 0.5 + Math.min(0.35, Math.log10(sp.mass) * 0.09) + (sp.social === 'solo' ? 0 : 0.1) + (T.speed - 0.5) * 0.3 + (T.senses - 0.5) * 0.2);
    const pred = (I.predators * 0.11 + (apexYears > 0 ? 0.08 : 0)) * (1 - defence) * (1 + 2.5 / Math.max(2, N));
    apexYears = Math.max(0, apexYears - 1);
    const dp = binom(N, pred); N -= dp;
    if (dp > N * 0.05) { T.armour = clamp01(T.armour + 0.004); T.speed = clamp01(T.speed + 0.004); T.senses = clamp01(T.senses + 0.003); }
    // background deaths
    N -= binom(N, 1 / lifeY);
    // births: logistic on K, brood traits, food; inbreeding costs young when small and uniform
    const ad = Math.max(0, Math.min(N, adults));
    const clutch = (sp.brood.clutch[0] + sp.brood.clutch[1]) / 2 * (0.7 + T.fertility * 0.6);
    const juv = clamp01((0.25 + 0.1 * Math.log10(sp.mass)) * (0.7 + T.brood * 0.6) * foodK * (I.den ? 1.1 : 1) * (1 - (N < 30 ? (1 - div) * 0.45 : 0)));
    const room = Math.max(0, 1 - N / Math.max(1, K * foodK));
    // Allee: a thin population finds mates and guards young badly
    const births = pois(ad * 0.5 * clutch * juv * room * clamp(11 / lifeY, 0.5, 1.75) * (N / (N + 6)));
    // the young mature into adults over `mature` years
    adults = Math.min(N, ad + Math.round((N - ad) / mature));
    N += births;
    // diversity: drift loses it in small groups, mutation and size keep it
    div = clamp01(div - div / (2 * Math.max(2, N) * mature) + 0.002 + (g.hybrid ? 0.002 : 0));
    // genetic drift of every trait
    for (const t of TRAITS) T[t] = clamp01(T[t] + r.gauss() * 0.05 / Math.sqrt(Math.max(4, N)));
    // range: spreads when crowded, shrinks when thin
    if (N > 0.75 * K && r.chance(0.65)) {
      const edge: number[] = [];
      for (let i = 0; i < occ.length; i++) if (!occ[i]) { const x = i % MAP, z = (i / MAP) | 0; if ((x > 0 && occ[i - 1]) || (x < MAP - 1 && occ[i + 1]) || (z > 0 && occ[i - MAP]) || (z < MAP - 1 && occ[i + MAP])) edge.push(i); }
      edge.sort((a, b) => H[b] - H[a]);
      if (edge.length) occ[edge[Math.min(edge.length - 1, Math.floor(r.next() * 3))]] = 1;
    } else if (N < 0.25 * K && cells > 1 && r.chance(0.5)) {
      let worst = -1, wv = 9;
      for (let i = 0; i < occ.length; i++) if (occ[i] && H[i] < wv) { wv = H[i]; worst = i; }
      if (worst >= 0) occ[worst] = 0;
    }
    N = Math.max(0, Math.round(N));
    void kill;
  }
  return run;
}

export function century(I: CenturyInput, runs = RUNS): CenturyResult {
  const H = habitat(I.seed), R = new Rand(I.seed);
  const all: CRun[] = [];
  for (let i = 0; i < runs; i++) all.push(oneRun(I, H, R.fork(i)));
  const alive = all.filter((x) => x.pop[YEARS] >= 2).length, p = alive / runs;
  const band = { lo: [] as number[], med: [] as number[], hi: [] as number[] };
  for (let y = 0; y <= YEARS; y++) {
    const v = all.map((x) => x.pop[y]).sort((a, b) => a - b);
    band.lo.push(v[Math.floor(runs * 0.1)]); band.med.push(v[Math.floor(runs * 0.5)]); band.hi.push(v[Math.floor(runs * 0.9)]);
  }
  // the median run: the one whose fate (extinction year, then final size) sits in the middle
  const key = (x: CRun) => (x.extinct === null ? 1000 + x.pop[YEARS] : x.extinct);
  const sorted = [...all].sort((a, b) => key(a) - key(b));
  const median = sorted[Math.floor(runs / 2)];
  const verdict: Verdict = p >= 0.6 && median.pop[YEARS] >= 2 ? 'EXTANT' : p >= 0.2 ? 'ENDANGERED' : 'EXTINCT';
  const tier: Tier = verdict !== 'EXTANT' ? verdict : p >= 0.9 && median.pop[YEARS] >= Math.max(12, Math.max(1, I.pop) * 1.5) ? 'THRIVING' : 'ESTABLISHED';
  return { input: I, p, verdict, tier, median, band, start: median.traits[0], end: median.traits[median.traits.length - 1], habitat: H, runs };
}
