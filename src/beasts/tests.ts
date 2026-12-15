// BEASTS: the model's checks (?test=beasts runs them and logs "PASS n/n"). Pure: no DOM, no GL.
//   forecast   per-slot odds (and job odds) against 10 000 seeded births, within +-3% (three crosses, splices included)
//   archetypes each of the ten genomes derives its table job (genome alone, and with its implants at its tier),
//              fodder, comfort expectation, tier and diet
//   paths      each archetype bred for real from the species open at its CI tier (biomes.ts), within the rig's 2 slots
//   meter      the 50/80/100 thresholds and their timings, the 60 s pre-alert, catharsis at 30 with 4 min immunity,
//              Docile/Volatile shifts, the Inhibitor's sulk, escapes, the falls, overjoyed's 5 min + 10%/min
//   life       capture and taming, growing up, the long life (about 3 h, age seldom kills), litters, needs, load
//   save       save -> load round-trips, and the loaded colony runs on identically
import { Rand } from '../core/rand';
import { SLOTS, BREED, wildGenome, breed, expressed, alleleKey, makeVial, shown, type Genome, type Slot, type SpliceOpts } from './genome';
import { bodyOf, designOf, lineageName } from './pheno';
import { forecast, predictedJob } from './forecast';
import { jobScores, bestJob, JOB } from './jobs';
import { ARCHETYPES, archetypeGenome, archetypeOf } from './archetypes';
import { freshStress, tickStress, thresholds, STRESS, stressWork, type Stress, type StressIn, type StressEvent } from './stress';
import { AGE, ageHazard, lifespanOf } from './age';
import { NEEDS, freshNeeds, tickNeeds, feed, expectation } from './needs';
import { tierOf, fitOf, neuralLoad, capacityOf, type Implant } from './implants';
import { catchWild, makeBeast, tick, install, conceive, deliver, canBreed, workMul, stage, fodder as fodderOf, scores, assignJobs, TAME_AFTER, type Beast } from './beast';
import { LineageBook, saveBeasts, loadBeasts } from './save';
import { allPaths, reachableAt } from './paths';
import { openSpecies, BIOME_TABLE } from './biomes';
import { SPECIES_GENES } from './species';
import { recipeFor } from '../life/species';
import { buildRig } from '../life/morph';

export interface Check { name: string; ok: boolean; info: string }

export function runTests(log: (s: string) => void = console.log): Check[] {
  const out: Check[] = [];
  const check = (name: string, ok: boolean, info: unknown = '') => {
    const s = typeof info === 'string' ? info : JSON.stringify(info);
    out.push({ name, ok, info: s });
    log(`${ok ? 'ok  ' : 'FAIL'} ${name}${s ? ': ' + s : ''}`);
  };
  const guard = (name: string, f: () => void) => { try { f(); } catch (e) { check(name, false, 'threw ' + (e as Error).message + ' ' + ((e as Error).stack ?? '').split('\n').slice(1, 3).join(' ')); } };

  // ------------------------------------------------------------------------------------------- forecast vs births
  const sampleCheck = (name: string, A: Genome, B: Genome, o: SpliceOpts, n = 10000, seed = 7) => {
    const f = forecast(A, B, o), r = new Rand(seed);
    const counts = new Map<string, number>(), muts = new Map<Slot, number>(), jobs = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const c = breed(A, B, r, o), X = expressed(c);
      for (const s of SLOTS) { const k = s + ':' + alleleKey(s, X[s]); counts.set(k, (counts.get(k) ?? 0) + 1); if (c.slots[s].some((a, j) => (a.mut ?? 0) !== ((j === 0 ? A : B).slots[s].find((p) => p.sp === a.sp && p.v === a.v)?.mut ?? 0))) muts.set(s, (muts.get(s) ?? 0) + 1); }
      const j = String(predictedJob(X)); jobs.set(j, (jobs.get(j) ?? 0) + 1);
    }
    let worst = 0, where = '';
    for (const so of f.slots) {
      const keys = new Set([...so.out.map((e) => e.key), ...[...counts.keys()].filter((k) => k.startsWith(so.slot + ':')).map((k) => k.slice(so.slot.length + 1))]);
      for (const k of keys) {
        const p = so.out.find((e) => e.key === k)?.p ?? 0, q = (counts.get(so.slot + ':' + k) ?? 0) / n, d = Math.abs(p - q);
        if (d > worst) { worst = d; where = `${so.slot} ${k} forecast ${(p * 100).toFixed(1)}% sampled ${(q * 100).toFixed(1)}%`; }
      }
    }
    check(`${name}: every slot's forecast within 3% of ${n} births`, worst <= 0.03, `worst ${(worst * 100).toFixed(2)}% (${where})`);
    let wj = 0, wjw = '';
    const jk = new Set([...f.jobs.map((e) => String(e.job)), ...jobs.keys()]);
    for (const k of jk) { const p = f.jobs.find((e) => String(e.job) === k)?.p ?? 0, q = (jobs.get(k) ?? 0) / n, d = Math.abs(p - q); if (d > wj) { wj = d; wjw = `${k} ${(p * 100).toFixed(1)}% vs ${(q * 100).toFixed(1)}%`; } }
    check(`${name}: predicted job odds within 3%`, wj <= 0.03, `worst ${(wj * 100).toFixed(2)}% (${wjw}); ${f.lines[f.lines.length - 1]}`);
    return f;
  };
  guard('forecast', () => {
    // 1. the screenshot's cross: a wild Stiltwool x a wild Mossback, an extra-rump vial on the Stiltwool's side
    const st = wildGenome('stiltwool', 101), mo = wildGenome('mossback', 202);
    const f1 = sampleCheck('Stiltwool x Mossback + rump vial', st, mo, { vials: [makeVial('mossback', 'extra')!] });
    const mixed = f1.slots.filter((s) => s.out.length === 2).length, sums = f1.slots.every((s) => Math.abs(s.out.reduce((a, e) => a + e.p, 0) - 1) < 1e-9);
    check('every slot\'s odds sum to 1; the cross can show either parent in most slots', sums && mixed >= 5, `${mixed}/11 slots mixed; ${f1.lines.slice(0, 2).join(' | ')}`);
    // 2. V9's example: a 2-butt parent (one rump allele, hidden none under it) x a 1-butt parent, a rump vial
    const a = wildGenome('mossback', 303), b = wildGenome('mossback', 404);
    a.slots.extra = [{ sp: 'mossback', v: 'rump', n: 1, dom: 0.6, sp1: true }, { sp: 'mossback', v: '', dom: 0.15 }];
    const f2 = sampleCheck('2-butt x 1-butt + rump vial', a, b, { vials: [makeVial('mossback', 'extra')!] });
    const ex = f2.slots.find((s) => s.slot === 'extra')!.out.map((e) => `${e.key} ${Math.round(e.p * 100)}`).join(' / ');
    check('V9 example forecast: 3 butts 74% / 2 butts 13% / 1 butt 13%', ex === 'rump2 74 / rump1 13 / none 13', f2.lines.find((l) => l.startsWith('EXTRA')) ?? '');
    // 3. two heterozygous hybrids, two vials in a Gene Lab (80%), mutations stacking on mutated parents
    const r = new Rand(55), h1 = breed(wildGenome('knuckler', 5), wildGenome('lancehorn', 6), r), h2 = breed(wildGenome('gapejaw', 7), wildGenome('scaleback', 8), r);
    h1.slots.head[0].mut = 99;
    const o3: SpliceOpts = { vials: [makeVial('spiracle', 'extra')!, makeVial('ribbon', 'organ')!], geneLab: true, target: 'b' };
    const f3 = sampleCheck('hybrid x hybrid + arms and silk vials (Gene Lab)', h1, h2, o3);
    check('splice odds: 74% + 10% Gene Lab', Math.abs(f3.slots.find((s) => s.slot === 'organ')!.spliceP - 0.84) < 1e-9);
    // mutation: 4% per slot
    let m = 0; const rr = new Rand(9); const N = 20000;
    for (let i = 0; i < N; i++) { const c = breed(st, mo, rr); for (const s of SLOTS) if (c.slots[s].some((x) => x.mut)) m++; }
    const mr = m / (N * SLOTS.length);
    check('mutation rate 4% per slot', Math.abs(mr - BREED.mutation) < 0.004, `${(mr * 100).toFixed(2)}%`);
    // determinism
    const d1 = JSON.stringify(breed(st, mo, new Rand(4), { vials: [makeVial('mossback', 'extra')!] })), d2 = JSON.stringify(breed(st, mo, new Rand(4), { vials: [makeVial('mossback', 'extra')!] }));
    check('breeding is deterministic for a seed', d1 === d2);
  });

  // ------------------------------------------------------------------------------------------- archetypes
  guard('archetypes', () => {
    for (const a of ARCHETYPES) {
      const g = archetypeGenome(a, 3), b = bodyOf(g);
      const bare = bestJob(jobScores(b, designOf(g)));
      const imp: Implant[] = a.implants.map((id) => ({ id, wear: 0 })), t = tierOf(imp);
      const fitted = jobScores(b, designOf(g, { fit: fitOf(imp) })), withImp = bestJob(fitted, t);
      const exp = expectation(t, b.comfort);
      const ok = bare === a.job && withImp === a.job && t === a.tier && JOB[a.job].tier === a.tier && Math.abs(b.fodder - a.fodder) < 1e-9 && exp === a.comfort && b.diet === a.diet && archetypeOf(g)?.id === a.id;
      check(`archetype ${a.name}: ${JOB[a.job].name}`, ok, `job ${bare}/${withImp} (top ${Object.entries(fitted).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => k + ' ' + v).join(', ')}), fodder ${b.fodder}${b.diet === 'meat' ? ' meat' : ''}, comfort ${exp}, N${t}, ${lineageName(g)}`);
    }
    const fh = designOf(archetypeGenome(ARCHETYPES[1])), db = designOf(archetypeGenome(ARCHETYPES[0]));
    check('Fourhand builds six-limbed with the spliced pair; Dungbull with 2 extra rumps', fh.plan === 'hexapodV' && fh.splice?.arms === 'spiracle' && db.splice?.rumps === 2 && db.splice.torso === 'gapejaw', { fourhand: fh.splice, dungbull: db.splice });
    const rc = recipeFor(db), rig = buildRig(db), spec = rc ? rc(db, rig) : null;
    check('a spliced design composes its sculpt recipe from its donors', !!spec && spec.parts.some((p) => p.k === 'rumps') && spec.parts.some((p) => p.k === 'carapace') && spec.head.skull === 'browser', spec ? spec.parts.map((p) => p.k).join(',') : 'no recipe');
    // the art bible: every spliced region shows a stapled graft seam where it joins
    const seamsOf = (id: string) => { const a = ARCHETYPES.find((x) => x.id === id)!, d = designOf(archetypeGenome(a, 3)), f = recipeFor(d)!, sp = f(d, buildRig(d)); return sp.parts.filter((p) => p.k === 'graftRing').map((p) => (p as { at: string }).at).sort().join(','); };
    const want: Record<string, string> = { dungbull: 'hips,nape', fourhand: 'mid', longstride: 'back', burrowsnout: 'nape', puffram: 'organ', gravelmaw: 'muzzle', snapjack: 'muzzle,nape' };
    const got = Object.fromEntries(Object.keys(want).map((k) => [k, seamsOf(k)]));
    check('every spliced region gets its stapled graft seam', Object.keys(want).every((k) => got[k] === want[k]), got);
    const wild = designOf(wildGenome('stiltwool', 4));
    check('a wild beast is its bestiary species unchanged', !wild.splice && wild.beast === 'stiltwool' && wild.plan === 'quadruped');
  });

  // ------------------------------------------------------------------------------------------- splice paths
  guard('paths', () => {
    // every archetype comes out of a real breeding path from the species of the biomes open at its CI tier, within
    // the rig's 2 slots: catch two of the base, sample the donors, load the vials (paths.ts)
    for (const p of allPaths({ n: 1500 })) {
      const open = new Set(openSpecies(p.ci)), last = p.steps[p.steps.length - 1];
      const ok = p.ok && p.species.every((sp) => open.has(sp)) && p.vialsMax <= 2 && !!last && last.p > 0.3;
      check(`splice path ${p.name}`, ok, `${p.line} [${p.steps.map((st) => `gen ${st.gen} ${(st.p * 100).toFixed(0)}%`).join(', ')}]`);
    }
    check('the first region (CI 0) reaches the Dungbull and the Puffram; CI 4 reaches all ten', reachableAt(0).join() === 'dungbull,puffram' && reachableAt(4).length === 10, { 0: reachableAt(0), 1: reachableAt(1), 3: reachableAt(3) });
    check('the first region has exactly its five species', openSpecies(0).join() === 'stiltwool,woolpuff,mossback,scaleback,gapejaw', openSpecies(0));
    check('every bio-loop species lives in one biome', Object.keys(SPECIES_GENES).every((sp) => BIOME_TABLE.filter((b) => b.species.includes(sp)).length === 1));
  });

  // ------------------------------------------------------------------------------------------- the rogue meter
  guard('meter', () => {
    const base: StressIn = { reds: 1, comfortAbove: false, joyful: false, temper: null, inhibitor: false, escapes: false, joyDur: 120 };
    const run = (s: Stress, inp: StressIn, t0: number, secs: number, dt = 0.25, r = new Rand(1)) => {
      const ev: { t: number; e: StressEvent }[] = [];
      for (let t = t0; t < t0 + secs - 1e-9; t += dt) for (const e of tickStress(s, inp, t, dt, r)) ev.push({ t: t + dt, e });
      return ev;
    };
    const at = (ev: { t: number; e: StressEvent }[], k: StressEvent['k']) => ev.find((x) => x.e.k === k)?.t ?? -1;
    const near = (a: number, b: number, e = 0.6) => Math.abs(a - b) <= e;
    // one need in the red from 0: +4/min
    let s = freshStress(0), ev = run(s, base, 0, 1501);
    const tU = at(ev, 'uneasy'), tB = at(ev, 'breaking'), tA = at(ev, 'alert'), tR = at(ev, 'rogue');
    check('uneasy at 50 (12:30 at +4/min)', near(tU, 750), tU);
    check('about to break at 80 (20:00)', near(tB, 1200), tB);
    check('pre-alert 60 s ahead (at 96), episode at 100 (25:00)', near(tA, 1440) && near(tR, 1500) && near(tR - tA, 60, 0.3), { alert: tA, rogue: tR });
    const dur = (ev.find((x) => x.e.k === 'rogue')!.e as { dur: number }).dur;
    check('a rogue episode lasts 45-90 s', dur >= 45 && dur <= 90, dur);
    check('work: x1 calm, -20% uneasy, 0 in an episode', (() => { const q = freshStress(55); q.phase = 'uneasy'; return stressWork(freshStress(0)) === 1 && stressWork(q) === 0.8 && s.phase === 'rogue' && stressWork(s) === 0; })(), s.phase);
    // catharsis: stress 30, then 4 minutes it cannot climb even with every need red
    const tEnd = tR + dur;
    ev = run(s, { ...base, reds: 4 }, 1501, dur + 1);
    check('after the episode (45-90 s): stress 30, immune for 4 min', near(at(ev, 'rogueEnd'), tEnd, 0.3) && s.v === 30 && near(s.immuneUntil, tEnd + 240, 0.3), { end: at(ev, 'rogueEnd'), v: s.v, immuneUntil: s.immuneUntil, expect: tEnd + 240 });
    ev = run(s, { ...base, reds: 4 }, 1501 + dur + 1, 230);
    check('4 min immunity: no climb with 4 needs red', s.v <= 30 + 1e-9, s.v.toFixed(2));
    ev = run(s, { ...base, reds: 4 }, 1501 + dur + 231, 60);
    check('after immunity it climbs again (+16/min with 4 red)', s.v > 40 && s.v < 50, s.v.toFixed(2));
    // four reds from 79: alert at 84 (ETA 60 s), the episode 60 s later
    s = freshStress(79); ev = run(s, { ...base, reds: 4 }, 0, 120);
    check('4 reds from 79: alert at ETA 60 s, episode 60 s after it', near(at(ev, 'alert'), 18.75) && near(at(ev, 'rogue') - at(ev, 'alert'), 60, 0.3), { alert: at(ev, 'alert'), rogue: at(ev, 'rogue') });
    // a jump to the top without warning still gets its full minute
    s = freshStress(99.9); ev = run(s, { ...base, reds: 4 }, 0, 90);
    check('the episode never comes sooner than 60 s after its alert', near(at(ev, 'rogue') - at(ev, 'alert'), 60, 0.3), { alert: at(ev, 'alert'), rogue: at(ev, 'rogue') });
    // fixing the needs in the breaking zone calls it off
    s = freshStress(90); ev = run(s, base, 0, 20); run(s, { ...base, reds: 0 }, 20, 120);
    check('needs met while breaking: the alert is called off', s.phase === 'uneasy' && s.alertAt === null && s.v < 80, { v: s.v, phase: s.phase });
    // falls
    s = freshStress(60); run(s, { ...base, reds: 0 }, 0, 60);
    const f1 = 60 - s.v; s = freshStress(60); run(s, { ...base, reds: 0, comfortAbove: true }, 0, 60);
    check('all green -6/min, -8/min with comfort above the expectation', near(f1, 6, 0.01) && near(60 - s.v, 8, 0.01), { green: f1, comfy: 60 - s.v });
    // temperament
    const T0 = thresholds(null), Td = thresholds('docile'), Tv = thresholds('volatile');
    check('thresholds 50/80/100; Docile +15, Volatile -15', T0.uneasy === 50 && T0.brk === 80 && T0.rogue === 100 && Td.uneasy === 65 && Td.brk === 95 && Td.rogue === 115 && Tv.uneasy === 35 && Tv.brk === 65 && Tv.rogue === 85);
    s = freshStress(0); ev = run(s, { ...base, temper: 'volatile' }, 0, 1400);
    check('Volatile: uneasy 35 (8:45), episode 85 (21:15)', near(at(ev, 'uneasy'), 525) && near(at(ev, 'rogue'), 1275), { uneasy: at(ev, 'uneasy'), rogue: at(ev, 'rogue') });
    s = freshStress(0); ev = run(s, { ...base, temper: 'docile' }, 0, 1800);
    check('Docile: uneasy 65 (16:15), episode 115 (28:45)', near(at(ev, 'uneasy'), 975) && near(at(ev, 'rogue'), 1725), { uneasy: at(ev, 'uneasy'), rogue: at(ev, 'rogue') });
    // the Inhibitor's sulk, the escape
    s = freshStress(99); ev = run(s, { ...base, reds: 2, inhibitor: true }, 0, 200);
    const tS = at(ev, 'sulk');
    check('N3 Inhibitor: a 2 min sulk instead', tS > 0 && near(at(ev, 'sulkEnd') - tS, 120, 0.3) && at(ev, 'rogue') < 0, { sulk: tS, end: at(ev, 'sulkEnd') });
    s = freshStress(99); ev = run(s, { ...base, reds: 2, escapes: true }, 0, 100);
    check('untamed / N0 without a job: escapes instead', at(ev, 'escape') > 0 && s.phase === 'escaped' && at(ev, 'rogue') < 0);
    // overjoyed: nothing in the first 5 minutes, then 10%/min
    let early = 0, minute = 0; const M = 2000, rj = new Rand(77);
    for (let i = 0; i < M; i++) {
      const q = freshStress(10), inp = { ...base, reds: 0, comfortAbove: true, joyful: true };
      let hit = -1;
      for (let t = 0; t < 360 && hit < 0; t += 1) if (tickStress(q, inp, t, 1, rj).some((e) => e.k === 'overjoyed')) hit = t + 1;
      if (hit > 0 && hit <= 300) early++; else if (hit > 300) minute++;
    }
    check('overjoyed: never before 5 min of joy, then 10% in the next minute', early === 0 && Math.abs(minute / M - 0.1) < 0.025, `${early} early, ${(minute / M * 100).toFixed(1)}% in minute 6`);
  });

  // ------------------------------------------------------------------------------------------- the beast's life
  guard('life', () => {
    const r = new Rand(3);
    const b = catchWild(1, 'stiltwool', 11);
    check('a new catch starts at stress 60, untamed', b.stress.v === STRESS.catch && !b.tamed);
    let t = 0, tamedAt = -1;
    while (t < 300 && tamedAt < 0) { const o = tick(b, { food: 1, room: 30 }, t, 1, r); if (o.events.some((e) => e.k === 'tamed')) tamedAt = t + 1; t += 1; }
    check('tame (N0) after 2 min fed and rested', tamedAt === TAME_AFTER, tamedAt);
    check('a tame N0 Stiltwool grows wool; with a Neural Tab it hauls', (() => { const j0 = b.jobs[0]; install(b, 'neural_tab'); return j0 === 'wool' && b.jobs[0] === 'hauler'; })(), { jobs: b.jobs, scores: scores(b) });
    // needs
    const n = freshNeeds(); n.food = 100;
    tickNeeds(n, {}, 60); const drain = 100 - n.food;
    feed(n, 1.5, 1.5); tickNeeds(n, {}, 60);
    check('food: -10/min; eating its fodder per minute holds it level', Math.abs(drain - 10) < 1e-9 && Math.abs(n.food - 90) < 1e-6, { drain, food: n.food });
    const n2 = freshNeeds(); n2.rest = 100; tickNeeds(n2, { working: true }, 8 * 60); const r0 = n2.rest; tickNeeds(n2, { inBed: true }, 120);
    check('rest: 8 min of work empty it, 2 min in a bed fill it', r0 === 0 && n2.rest === 100);
    check('comfort expectation 10 +15 per tier', expectation(0, 0) === 10 && expectation(2, 0) === 40 && expectation(3, -5) === 50);
    check('neural load 5/job, 4/limb, 3/sensor, 2/armour; capacity 10/20/35/50', neuralLoad(1, [{ id: 'cy_gripper', wear: 0 }, { id: 'cy_visor', wear: 0 }, { id: 'cy_plating', wear: 0 }]) === 14 && capacityOf(1) === 10 && capacityOf(2) === 20 && capacityOf(3) === 35 && capacityOf(4) === 50);
    // growing up and old
    const kid = makeBeast(2, wildGenome('woolpuff', 5), { tamed: true });
    check('a newborn is a juvenile for 6:00, eating 1.5x, not working', stage(kid) === 'juvenile' && fodderOf(kid) === 1.5 && workMul(kid, 0) === 0);
    kid.age = AGE.grow; assignJobs(kid);
    check('grown at 6:00', stage(kid) === 'adult' && fodderOf(kid) === 1);
    const spans = Array.from({ length: 500 }, (_, i) => lifespanOf(i * 7919 + 1) / 60);
    check('lifespan about 3 h (162-198 min)', Math.min(...spans) >= 162 && Math.max(...spans) <= 198 && Math.abs(spans.reduce((a, x) => a + x, 0) / spans.length - 180) < 2, { min: Math.min(...spans).toFixed(0), max: Math.max(...spans).toFixed(0) });
    const old = makeBeast(3, wildGenome('mossback', 6), { tamed: true, age: 0 });
    old.age = old.lifespan * 0.74; const wa = workMul(old, 0); old.age = old.lifespan * 0.76;
    check('elder past 3/4 of its life (V9: -30% after 45 of 60 min): -30% work', wa === 1 && workMul(old, 0) === 0.7, { before: wa, after: workMul(old, 0) });
    const pBefore = ageHazard(old.lifespan - 1, old.lifespan, 3600 * 2), pAfter = 1 - Math.pow(1 - ageHazard(old.lifespan, old.lifespan, 60), 60);
    check('age cannot kill before the lifespan; past it ~26%/h', pBefore === 0 && Math.abs(pAfter - (1 - Math.pow(0.995, 60))) < 1e-9, pAfter.toFixed(3));
    // starvation kills, slowly
    const hungry = makeBeast(4, wildGenome('stiltwool', 9), { tamed: true, age: AGE.grow }); hungry.needs.food = 0;
    let died = -1; for (let s = 0; s < 3000 && died < 0; s++) if (tick(hungry, {}, s, 1, r).events.some((e) => e.k === 'died')) died = s + 1;
    check('starving: dies after 20 min at an empty stomach', Math.abs(died - 1200) <= 2 && hungry.dead?.cause === 'starvation', died);
    // breeding: gestation 3:00, litter 2 if small, cooldown 4:00
    const ma = makeBeast(5, wildGenome('woolpuff', 21), { tamed: true, age: 3600 }), pa = makeBeast(6, wildGenome('woolpuff', 22), { tamed: true, age: 3600 });
    const p = conceive(ma, pa, 100, r);
    const early = deliver(ma, pa, 279, () => 99), born = deliver(ma, pa, 280, (() => { let k = 7; return () => k++; })());
    check('gestation 3:00, litter of 2 when small, cooldown 4:00 after', p.due === 280 && early.length === 0 && born.length === 2 && born[0].gen === 1 && ma.cooldownUntil === 520 && !!canBreed(ma, pa, 400) && !canBreed(ma, pa, 520));
  });

  // ------------------------------------------------------------------------------------------- save / load
  guard('save', () => {
    const r = new Rand(12), book = new LineageBook();
    let id = 1; const nid = () => id++;
    const list: Beast[] = [catchWild(nid(), 'stiltwool', 1), catchWild(nid(), 'mossback', 2)];
    for (const a of ARCHETYPES.slice(0, 4)) { const b = makeBeast(nid(), archetypeGenome(a, 8), { tamed: true, age: 1800 }); for (const i of a.implants) install(b, i); list.push(b); }
    for (const b of list) book.note(b.genome, 0);
    for (let t = 0; t < 200; t++) for (const b of list) tick(b, { food: 1, room: 25, working: t % 3 === 0 }, t, 1, r);
    const [st, mo] = list; st.tamed = mo.tamed = true; st.age = mo.age = 3600; st.cooldownUntil = mo.cooldownUntil = 0;
    conceive(st, mo, 200, r, { vials: [makeVial('mossback', 'extra')!] });
    const json = JSON.stringify(saveBeasts(list, book, id));
    const L = loadBeasts(JSON.parse(json));
    check('save -> load: loads', !!L && L.beasts.length === list.length && L.book.size === book.size && L.nextId === id);
    const again = JSON.stringify(saveBeasts(L!.beasts, L!.book, L!.nextId));
    check('save -> load -> save is identical', again === json, `${json.length} chars`);
    // the loaded colony runs on exactly as the original
    const ra = new Rand(5), rb = new Rand(5);
    for (let t = 200; t < 500; t++) { for (const b of list) tick(b, { food: 1, room: 12, working: true }, t, 1, ra); for (const b of L!.beasts) tick(b, { food: 1, room: 12, working: true }, t, 1, rb); }
    check('the loaded colony runs on identically', JSON.stringify(saveBeasts(list, book, id)) === JSON.stringify(saveBeasts(L!.beasts, L!.book, L!.nextId)));
    check('a bad save is refused', loadBeasts({ v: 99 }) === null && loadBeasts(null) === null);
    void shown;
  });

  const pass = out.filter((c) => c.ok).length;
  log(`${pass === out.length ? 'PASS' : 'FAIL'} ${pass}/${out.length}`);
  return out;
}
