// BEASTS (V9 2.3): the Splice Rig's forecast. Per slot, the exact odds of what the offspring will show (each parent
// passes either allele, a vial replaces the target parent's at the rig's odds, the higher dominance shows), the
// 4% mutation chance, and the predicted job: the job odds over every combination of the slots' outcomes (exact when
// there are at most 4096 combinations, else 4000 seeded samples). "extra: 3 butts 70% / 2 butts 15% / 1 butt 15%".
import { Rand, hashi } from '../core/rand';
import { SLOTS, SLOT_NAME, slotOdds, breed, expressed, alleleKey, type Genome, type Slot, type Allele, type SpliceOpts, type SlotOdds } from './genome';
import { bodyOf, designOf, alleleLabel } from './pheno';
import { jobScores, bestJob, JOB, type JobId } from './jobs';

export interface Forecast {
  slots: SlotOdds[];
  /** predicted job odds (null: no job scores 1) */
  jobs: { job: JobId | null; p: number }[];
  exact: boolean;
  /** one line per slot with more than one outcome or a splice: "EXTRA: 3 butts 70% / 2 butts 15% / 1 butt 15%" */
  lines: string[];
}

const jobMemo = new Map<string, JobId | null>();
/** the job a body of these shown alleles is built for (canonical: the alleles' categories, a fixed seed) */
export function predictedJob(shownBy: Record<Slot, Allele>): JobId | null {
  const key = SLOTS.map((s) => alleleKey(s, shownBy[s])).join('|');
  let j = jobMemo.get(key);
  if (j === undefined) {
    const g: Genome = { seed: 1, slots: {} as Genome['slots'] };
    for (const s of SLOTS) { const a = { ...shownBy[s], dom: 1, mut: 0, sp1: undefined }; g.slots[s] = [a, { ...a }]; }
    j = bestJob(jobScores(bodyOf(g), designOf(g)));
    if (jobMemo.size > 20000) jobMemo.clear();
    jobMemo.set(key, j);
  }
  return j;
}

export function forecast(A: Genome, B: Genome, o: SpliceOpts = {}): Forecast {
  const slots = slotOdds(A, B, o);
  let combos = 1; for (const s of slots) combos *= s.out.length;
  const acc = new Map<JobId | null, number>();
  const exact = combos <= 4096;
  if (exact) {
    const pick = {} as Record<Slot, Allele>;
    const rec = (i: number, p: number) => {
      if (i === slots.length) { const j = predictedJob(pick); acc.set(j, (acc.get(j) ?? 0) + p); return; }
      for (const e of slots[i].out) { pick[slots[i].slot] = e.allele; rec(i + 1, p * e.p); }
    };
    rec(0, 1);
  } else {
    const r = new Rand(hashi(A.seed, B.seed, 0xf0)), N = 4000;
    for (let k = 0; k < N; k++) { const j = predictedJob(expressed(breed(A, B, r, o))); acc.set(j, (acc.get(j) ?? 0) + 1 / N); }
  }
  const jobs = [...acc.entries()].map(([job, p]) => ({ job, p })).sort((a, b) => b.p - a.p);
  const pc = (p: number) => `${Math.round(p * 100)}%`;
  const lines = slots.filter((s) => s.out.length > 1 || s.spliceP > 0).map((s) => `${SLOT_NAME[s.slot]}: ${s.out.map((e) => `${alleleLabel(s.slot, e.allele)} ${pc(e.p)}`).join(' / ')}`);
  lines.push(`JOB: ${jobs.map((j) => `${j.job ? JOB[j.job].name.toLowerCase() : 'none'} ${pc(j.p)}`).join(' / ')}`);
  return { slots, jobs, exact, lines };
}
