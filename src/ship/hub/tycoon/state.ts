// SHIP TYCOON v8 · the ship's economy and its save. One `Tycoon` per hub: the sections' state (sealed / open, level,
// condition, power bars, modules), the stocks (oxygen, rations, data, parts), crew posts, crew jobs (repairs, salvage,
// upgrades, builds, alarms answered) and alerts (fire, breach, faults; low air, food, power, morale). It ticks on the
// ship's clock (pause, 1x, 2x, 3x) and is kept in the run's flags (`run.flags['ship.v8']`) so it travels with the save;
// without a run (QA) in localStorage. A run from before v8 opens with every deck repaired (legacy).
//   const ty = new Tycoon(store, { newGame })   ty.tick(dt)   ty.repair(id) / salvage / upgrade / build / assign ...
import type { CrewId } from '../../crew/roster';
import { CREW_IDS } from '../../crew/roster';
import { crew } from '../../crew/index';
import { CREW_SKILLS, TRAIT, TRAPPED_IN } from '../../crew/skills';
import { SEC, SEC_IDS, MOD, BAY_MODS, CAP, CAP_CARGO, USE, CELLS, STRAIN, LEVEL_K, REACTOR, ALERT, RES_KEYS, type SecId, type ResK, type OutK, type Cost, type ModId, type AlertK } from './data';

export interface SecState {
  open: boolean; lvl: number;
  /** 0..100 */
  cond: number;
  /** the player's power switch: false = cut (draws nothing, makes nothing) */
  on: boolean;
  mods: ModId[];
  salvaged: boolean;
}
export type JobKind = 'repair' | 'salvage' | 'upgrade' | 'build' | 'alert' | 'maintain';
export interface Job { id: number; kind: JobKind; sec: SecId; t: number; dur: number; crew: CrewId | null; mod?: ModId; alert?: number; arrived: boolean; wait: number }
export interface Alert { id: number; k: AlertK; sec: SecId; t: number; job: number | null }
export interface TySave {
  v: 1; phase: 'pre' | 'run';
  secs: Record<SecId, SecState>;
  res: Record<ResK, number>;
  assign: Partial<Record<CrewId, SecId>>;
  freed: CrewId[];
  jobs: Job[]; alerts: Alert[];
  /** ship seconds run, the wall clock at the last tick, the next random event (ship seconds) */
  t: number; last: number; nextEv: number;
  /** story beats seen in this save (the pod build, the bridge's monitor) */
  beats: Record<string, boolean>;
  speed: number; seq: number;
  /** lifetime counters (the objective lines, the toasts) */
  made: Record<ResK, number>;
}
export interface Store { get(): unknown; set(v: TySave): void; save(): void }

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const costOk = (c: Cost, r: Record<ResK, number>) => (c.parts ?? 0) <= r.parts + 1e-6 && (c.data ?? 0) <= r.data + 1e-6 && (c.food ?? 0) <= r.food + 1e-6;
export const costText = (c: Cost) => [c.parts ? `${c.parts} PARTS` : '', c.data ? `${c.data} DATA` : '', c.food ? `${c.food} RATIONS` : ''].filter(Boolean).join(' + ') || 'FREE';

function fresh(open: boolean): TySave {
  const secs = {} as Record<SecId, SecState>;
  for (const id of SEC_IDS) secs[id] = { open: open || id === 'lab', lvl: 1, cond: open || id === 'lab' ? 92 : 40, on: true, mods: [], salvaged: false };
  return {
    v: 1, phase: open ? 'run' : 'pre', secs,
    res: { o2: 72, food: 64, data: 6, parts: 30 },
    assign: open ? {} : { solano: 'lab', kowalczyk: 'lab' },
    freed: open ? CREW_IDS.slice() : CREW_IDS.filter((c) => !TRAPPED_IN[c]),
    jobs: [], alerts: [], t: 0, last: Date.now(), nextEv: 240, beats: open ? { pod: true, monitor: true, lockdown: true } : {}, speed: 1, seq: 1,
    made: { o2: 0, food: 0, data: 0, parts: 0 },
  };
}

type Ev = 'change' | 'open' | 'job' | 'jobdone' | 'alert' | 'tick' | 'phase' | 'refuse';
export interface SecOut { out: Partial<Record<OutK, number>>; draw: number; pk: number; crewK: number; posts: CrewId[]; why: string[] }
export interface Rates { net: Record<ResK | 'morale', number>; cap: Record<ResK, number>; power: { cap: number; draw: number }; secs: Partial<Record<SecId, SecOut>>; aboard: number; use: { o2: number; food: number } }

export class Tycoon {
  s: TySave;
  private ev = new Map<Ev, Set<(d?: unknown) => void>>();
  private moodAcc = 0;
  private saveAcc = 0;
  private rc: Rates | null = null; private rcT = 0;
  /** jobs and alerts that need a crew member walking somewhere (the 3D side reads these) */
  readonly legacy: boolean;
  /** the settlement game when the hub is over the planet (research gates, the shared clock) */
  game: Record<string, any> | null = null;
  /** the first drop is still to come (no settlement on the planet yet): the objective points at the monitor */
  dropPending: (() => boolean) | null = null;
  constructor(readonly store: Store, o: { newGame?: boolean } = {}) {
    const raw = store.get() as TySave | null | undefined;
    if (raw && typeof raw === 'object' && raw.v === 1 && raw.secs) { this.s = this.patch(raw); this.legacy = false; }
    else if (o.newGame) { this.s = fresh(false); this.legacy = false; store.set(this.s); try { store.save(); } catch { /* no mission yet */ } }
    else { this.s = fresh(true); this.legacy = true; store.set(this.s); }
  }
  /** a save from an older build of v8: fill what is missing */
  private patch(r: TySave): TySave {
    const f = fresh(false);
    for (const id of SEC_IDS) r.secs[id] = { ...f.secs[id], ...(r.secs[id] ?? {}) };
    r.res = { ...f.res, ...(r.res ?? {}) }; r.made = { ...f.made, ...(r.made ?? {}) };
    r.jobs = (r.jobs ?? []).map((j) => ({ ...j, arrived: false, wait: 0 })); r.alerts = r.alerts ?? []; r.assign = r.assign ?? {}; r.freed = r.freed ?? f.freed; r.beats = r.beats ?? {};
    r.speed = typeof r.speed === 'number' ? r.speed : 1; r.seq = r.seq ?? 1; r.nextEv = r.nextEv ?? 240; r.last = r.last ?? Date.now();
    return r;
  }
  on(e: Ev, fn: (d?: unknown) => void) { let s = this.ev.get(e); if (!s) this.ev.set(e, (s = new Set())); s.add(fn); return () => { s!.delete(fn); }; }
  emit(e: Ev, d?: unknown) { for (const f of this.ev.get(e) ?? []) try { f(d); } catch (err) { console.error('tycoon', e, err); } }
  private dirty(save = false) { this.rc = null; this.emit('change'); if (save) this.persist(); }
  persist() { this.s.last = Date.now(); this.store.set(this.s); try { this.store.save(); } catch (e) { console.error('tycoon save', e); } }

  // ================================================================ reading
  sec(id: SecId) { return this.s.secs[id]; }
  isOpen(id: SecId) { return this.s.phase === 'pre' || this.s.secs[id].open; }
  /** the 3D look: sealed decks render dark (not before the lockdown) */
  sealed(id: SecId) { return this.s.phase === 'run' && !this.s.secs[id].open; }
  get running() { return this.s.phase === 'run'; }
  get speed() { return this.s.speed; }
  setSpeed(n: number) { this.s.speed = clamp(Math.round(n), 0, 3); const g = this.game; if (g) { if (n > 0) g.speed = n; } this.emit('change'); }
  openCount() { return SEC_IDS.filter((id) => this.s.secs[id].open).length; }
  alive(c: CrewId) { return crew.alive(c); }
  /** aboard and free to work (freed from the lockdown, alive, not down on the planet) */
  aboard(c: CrewId) { return this.s.freed.includes(c) && crew.alive(c) && !crew.away(c); }
  crewState(c: CrewId): 'free' | 'trapped' | 'away' | 'lost' {
    if (!crew.alive(c)) return 'lost';
    if (!this.s.freed.includes(c)) return 'trapped';
    if (crew.away(c)) return 'away';
    return 'free';
  }
  post(c: CrewId): SecId | null { const p = this.s.assign[c]; return p && this.s.secs[p].open ? p : null; }
  posted(id: SecId): CrewId[] { return CREW_IDS.filter((c) => this.s.assign[c] === id && this.aboard(c)); }
  posts(id: SecId) { const d = SEC[id]; return d.posts[this.s.secs[id].lvl - 1] ?? 0; }
  bays(id: SecId) { return SEC[id].bays[this.s.secs[id].lvl - 1] ?? 0; }
  jobOf(c: CrewId) { return this.s.jobs.find((j) => j.crew === c) ?? null; }
  jobsAt(id: SecId) { return this.s.jobs.filter((j) => j.sec === id); }
  alertsAt(id: SecId) { return this.s.alerts.filter((a) => a.sec === id); }
  capOf(k: ResK) { return this.rates().cap[k]; }

  // ================================================================ the numbers
  /** every room's output and the ship's net rates per minute (cached a quarter second) */
  rates(): Rates {
    if (this.rc && this.rcT < 0.25) return this.rc;
    this.rcT = 0;
    const s = this.s, run = s.phase === 'run';
    const cap = { ...CAP } as Record<ResK, number>;
    const net = { o2: 0, food: 0, data: 0, parts: 0, morale: 0 };
    let pcap = CELLS, draw = 0;
    const secs: Partial<Record<SecId, SecOut>> = {};
    const open = SEC_IDS.filter((id) => s.secs[id].open);
    // power first: capacity and the draw of every room switched on
    for (const id of open) {
      const st = s.secs[id], d = SEC[id];
      if (!st.on) continue;
      const cK = st.cond >= 50 ? 1 : 0.5 + st.cond / 100;
      const alertK = this.alertsAt(id).some((a) => a.k === 'fire') ? 0 : 1;
      if (id === 'engineering') pcap += REACTOR[st.lvl - 1] * cK * alertK;
      else if (d.out.power) pcap += d.out.power * cK * alertK;
      for (const m of st.mods) { pcap += MOD[m].add?.power ?? 0; draw += MOD[m].draw ?? 0; }
      draw += d.draw[st.lvl - 1];
      if (id === 'cargo') for (const k of RES_KEYS) cap[k] += CAP_CARGO[k] * LEVEL_K[st.lvl - 1] / LEVEL_K[0];
      for (const m of st.mods) for (const [k, v] of Object.entries(MOD[m].cap ?? {})) cap[k as ResK] += v as number;
    }
    pcap = Math.floor(pcap + 1e-6);
    const pk = draw <= pcap ? 1 : pcap / Math.max(1, draw);
    const mood = crew.mood?.() ?? 0.7, moodK = 0.65 + 0.35 * Math.min(1, mood / 0.6);
    for (const id of SEC_IDS) {
      const st = s.secs[id], d = SEC[id];
      if (!st.open) continue;
      const posts = this.posted(id);
      const why: string[] = [];
      const o: Partial<Record<OutK, number>> = {};
      if (!st.on) { secs[id] = { out: o, draw: 0, pk: 0, crewK: 0, posts, why: ['Switched off'] }; continue; }
      const cK = st.cond >= 50 ? 1 : 0.5 + st.cond / 100; if (st.cond < 50) why.push('Worn');
      const al = this.alertsAt(id); const aK = al.some((a) => a.k === 'fire') ? 0 : al.some((a) => a.k === 'fault') ? 0.5 : 1;
      if (aK < 1) why.push(aK === 0 ? 'On fire' : 'Faulty');
      if (pk < 1) why.push('Power short');
      // the crew posted here: automation alone runs a room at 35%; each person adds by their skill in the room's line
      let crewK = 1;
      if (d.skill) {
        let k = 0.35, room = 0;
        for (const c of posts) { const sk = CREW_SKILLS[c]; k += 0.25 + 0.07 * sk.skills[d.skill]; for (const t of sk.traits) { k += (TRAIT[t].k.out ?? 0) * 0.5; room += TRAIT[t].k.room ?? 0; } }
        crewK = Math.min(2.6, k * (1 + room)) * moodK;
        if (!posts.length) why.push('No crew');
      }
      let mul = LEVEL_K[st.lvl - 1] * pk * cK * aK;
      for (const m of st.mods) mul *= MOD[m].mul ?? 1;
      const tr = (k: 'food' | 'o2') => posts.reduce((a, c) => a + CREW_SKILLS[c].traits.reduce((b, t) => b + (k === 'food' && t === 'thrifty' ? 0 : TRAIT[t].k[k] ?? 0), 0), 0);
      for (const [k, v] of Object.entries(d.out) as [OutK, number][]) {
        if (k === 'power') continue;
        const crewRun = k === 'data' || k === 'parts' || k === 'food' || (k === 'morale' && d.skill === 'med');
        let x = v * mul * (crewRun ? crewK : 1);
        if (k === 'food' || k === 'o2') x *= 1 + tr(k);
        o[k] = x;
      }
      for (const m of st.mods) for (const [k, v] of Object.entries(MOD[m].add ?? {}) as [OutK, number][]) { if (k === 'power') continue; o[k] = (o[k] ?? 0) + v * pk * cK * aK; }
      if (id === 'engineering') o.power = REACTOR[st.lvl - 1] * cK * aK; else if (d.out.power) o.power = d.out.power * cK * aK;
      const dr = d.draw[st.lvl - 1] + st.mods.reduce((a, m) => a + (MOD[m].draw ?? 0), 0);
      secs[id] = { out: o, draw: dr, pk, crewK, posts, why };
      for (const k of ['o2', 'food', 'data', 'parts', 'morale'] as const) net[k] += o[k] ?? 0;
    }
    // what the crew aboard uses
    const aboard = CREW_IDS.filter((c) => this.aboard(c));
    const thrift = aboard.some((c) => CREW_SKILLS[c].traits.includes('thrifty')) ? 0.85 : 1;
    const use = { o2: aboard.length * USE.o2, food: aboard.length * USE.food * thrift };
    net.o2 -= use.o2; net.food -= use.food;
    // breaches vent air
    for (const a of s.alerts) if (a.k === 'breach') net.o2 -= 4;
    // morale: the lockdown's strain while decks stay sealed, the people themselves, hunger and thin air
    if (run) {
      const sealedN = SEC_IDS.filter((id) => !s.secs[id].open).length;
      net.morale += sealedN ? STRAIN * Math.min(1, sealedN / 4) : -0.15;
      for (const c of aboard) for (const t of CREW_SKILLS[c].traits) net.morale += (TRAIT[t].k.mood ?? 0) * 2;
      if (!s.secs.quarters.open) net.morale -= 0.2;
      if (s.res.food <= 0.5) net.morale -= 3;
      if (s.res.o2 < 15) net.morale -= 3;
    }
    this.rc = { net, cap, power: { cap: pcap, draw }, secs, aboard: aboard.length, use };
    return this.rc;
  }
  /** the output of one room per minute (null when sealed) */
  secOut(id: SecId) { return this.rates().secs[id] ?? null; }

  // ================================================================ the clock
  tick(dtReal: number) {
    this.rcT += dtReal;
    if (this.s.phase !== 'run') return;
    const dt = dtReal * this.s.speed;
    if (dt <= 0) return;
    this.step(dt, true);
    this.saveAcc += dtReal;
    if (this.saveAcc > 45) { this.saveAcc = 0; this.persist(); }
    else this.store.set(this.s);
  }
  /** advance the ship by dt ship seconds */
  private step(dt: number, live: boolean) {
    const s = this.s, r = this.rates();
    s.t += dt;
    for (const k of RES_KEYS) {
      const d = (r.net[k] * dt) / 60;
      if (d > 0) s.made[k] += d;
      s.res[k] = clamp(s.res[k] + d, 0, r.cap[k]);
    }
    this.moodAcc += (r.net.morale * dt) / 60 / 100;
    if (Math.abs(this.moodAcc) > 0.004) { try { crew.moodShift?.(this.moodAcc); } catch { /* no crew */ } this.moodAcc = 0; this.rc = null; }
    // wear: posted crew halve it; coolant loops halve it again
    for (const id of SEC_IDS) {
      const st = s.secs[id]; if (!st.open || !st.on) continue;
      let w = SEC[id].wear * (this.posted(id).length ? 0.5 : 1);
      for (const m of st.mods) w *= MOD[m].wear ?? 1;
      for (const a of this.alertsAt(id)) if (a.k === 'fire') w += 60;
      st.cond = clamp(st.cond - (w * dt) / 60, 5, 100);
    }
    // jobs: the clock runs once the crew member is there (or after a grace when nothing walks them: no 3D)
    for (const j of s.jobs.slice()) {
      if (!j.arrived) { j.wait += dt; if (j.wait > (live ? 25 : 0)) j.arrived = true; else continue; }
      j.t += dt;
      if (j.t >= j.dur) this.finish(j);
    }
    // alerts: fires burn out with damage; random events once the ship is running
    for (const a of s.alerts.slice()) {
      a.t += dt;
      if (a.k === 'fire' && a.t > 60 && !a.job) { s.secs[a.sec].cond = Math.min(s.secs[a.sec].cond, 18); this.clearAlert(a.id); this.emit('alert', { gone: a, burned: true }); }
    }
    if (live && this.openCount() >= 5) {
      s.nextEv -= dt;
      if (s.nextEv <= 0) { s.nextEv = 200 + Math.random() * 220; this.randomEvent(); }
    }
    this.emit('tick', dt);
  }
  /** time passed while the hub was closed (the wall clock, capped at 30 minutes, 1x, no events): what it made */
  catchUp(): Record<ResK, number> | null {
    if (this.s.phase !== 'run') return null;
    const sec = Math.min(1800, Math.max(0, (Date.now() - (this.s.last || Date.now())) / 1000));
    if (sec < 20) return null;
    const before = { ...this.s.res };
    for (let t = 0; t < sec; t += 5) { this.rc = null; this.step(Math.min(5, sec - t), false); }
    this.s.last = Date.now();
    const got = {} as Record<ResK, number>;
    for (const k of RES_KEYS) got[k] = this.s.res[k] - before[k];
    this.dirty(true);
    return got;
  }

  // ================================================================ requirements
  /** what opening a sealed section needs, line by line, and whether it can start now */
  reqs(id: SecId): { ok: boolean; lines: { text: string; ok: boolean; k: string }[] } {
    const d = SEC[id], st = this.s.secs[id], r = this.rates();
    const lines: { text: string; ok: boolean; k: string }[] = [];
    for (const n of d.repair.needs) lines.push({ k: 'need', text: `${SEC[n].name} OPEN`, ok: this.s.secs[n].open });
    const c = d.repair.cost;
    if (c.parts) lines.push({ k: 'parts', text: `${Math.floor(Math.min(this.s.res.parts, c.parts))} / ${c.parts} PARTS`, ok: this.s.res.parts >= c.parts });
    if (c.data) lines.push({ k: 'data', text: `${Math.floor(Math.min(this.s.res.data, c.data))} / ${c.data} DATA`, ok: this.s.res.data >= c.data });
    if (d.repair.power) { const free = r.power.cap - r.power.draw; lines.push({ k: 'power', text: `${Math.max(0, Math.min(free, d.repair.power))} / ${d.repair.power} POWER BAR${d.repair.power > 1 ? 'S' : ''} FREE`, ok: free >= d.repair.power }); }
    const busy = this.jobsAt(id).some((j) => j.kind === 'repair');
    if (!st.open && !busy) lines.push({ k: 'crew', text: 'A CREW MEMBER TO WORK', ok: !!this.freeCrew('eng') });
    return { ok: !st.open && !busy && lines.every((l) => l.ok), lines };
  }
  /** the next section to open, by the tutorial order */
  nextSealed(): SecId | null { return SEC_IDS.filter((id) => !this.s.secs[id].open).sort((a, b) => SEC[a].order - SEC[b].order)[0] ?? null; }
  /** what levelling a room up needs */
  upReqs(id: SecId): { ok: boolean; cost: Cost | null; lines: { text: string; ok: boolean }[] } {
    const st = this.s.secs[id], d = SEC[id];
    if (!st.open || st.lvl >= 3 || id === 'corridor') return { ok: false, cost: null, lines: [] };
    const cost = d.up[st.lvl - 1], lines: { text: string; ok: boolean }[] = [];
    if (cost.parts) lines.push({ text: `${Math.floor(Math.min(this.s.res.parts, cost.parts))} / ${cost.parts} PARTS`, ok: this.s.res.parts >= cost.parts });
    if (cost.data) lines.push({ text: `${Math.floor(Math.min(this.s.res.data, cost.data))} / ${cost.data} DATA`, ok: this.s.res.data >= cost.data });
    // a settlement's research tree also gates the second level (no gate from the ship before any landing)
    const U = this.game?.unlocks as { has?(f: string): boolean; lockLine?(f: string): string } | undefined;
    if (d.feat && U?.has && st.lvl === 1) lines.push({ text: U.has(d.feat) ? `RESEARCH: ${d.feat.slice(5).toUpperCase()}` : (U.lockLine?.(d.feat) ?? `RESEARCH ${d.feat}`).toUpperCase(), ok: !!U.has(d.feat) });
    const busy = this.jobsAt(id).some((j) => j.kind === 'upgrade');
    return { ok: !busy && lines.every((l) => l.ok) && !!this.freeCrew('eng'), cost, lines };
  }

  // ================================================================ actions
  private pay(c: Cost) { this.s.res.parts -= c.parts ?? 0; this.s.res.data -= c.data ?? 0; this.s.res.food -= c.food ?? 0; }
  /** the best crew member free for a job in a line (not already on a job) */
  freeCrew(skill: 'eng' | 'sec' | 'sci', near?: SecId): CrewId | null {
    const c = CREW_IDS.filter((x) => this.aboard(x) && !this.jobOf(x));
    if (!c.length) return null;
    const score = (x: CrewId) => CREW_SKILLS[x].skills[skill] * 2 + (CREW_SKILLS[x].traits.includes('mechanic') && skill === 'eng' ? 6 : 0) + (CREW_SKILLS[x].traits.includes('firefighter') && skill === 'sec' ? 6 : 0) + (near && this.s.assign[x] === near ? 1 : 0);
    return c.sort((a, b) => score(b) - score(a))[0];
  }
  private speedOf(c: CrewId | null, kind: JobKind, sec: SecId) {
    if (!c) return 1;
    const sk = CREW_SKILLS[c];
    let k = 1 + sk.skills.eng * 0.08;
    if (kind === 'alert') k = 1 + sk.skills.sec * 0.1 + sk.traits.reduce((a, t) => a + (TRAIT[t].k.respond ?? 0), 0);
    else k += sk.traits.reduce((a, t) => a + (TRAIT[t].k.repair ?? 0), 0);
    for (const id of SEC_IDS) for (const m of this.s.secs[id].open ? this.s.secs[id].mods : []) k += MOD[m].repair ?? 0;
    void sec;
    return k;
  }
  private newJob(kind: JobKind, sec: SecId, work: number, skill: 'eng' | 'sec' | 'sci', extra: Partial<Job> = {}): Job | null {
    const c = this.freeCrew(skill, sec);
    if (!c) { this.emit('refuse', 'Nobody is free: every crew member is on a job.'); return null; }
    const j: Job = { id: this.s.seq++, kind, sec, t: 0, dur: Math.max(4, work / this.speedOf(c, kind, sec)), crew: c, arrived: false, wait: 0, ...extra };
    this.s.jobs.push(j);
    this.emit('job', j); this.dirty(false);
    return j;
  }
  repair(id: SecId): string | null {
    const q = this.reqs(id); if (!q.ok) { const why = q.lines.find((l) => !l.ok)?.text ?? 'Not now'; this.emit('refuse', why); return why; }
    this.pay(SEC[id].repair.cost);
    return this.newJob('repair', id, SEC[id].repair.work, 'eng') ? null : 'Nobody is free.';
  }
  salvage(id: SecId): string | null {
    const st = this.s.secs[id], d = SEC[id];
    if (st.open || st.salvaged || !d.salvage) return 'Nothing to salvage.';
    if (this.jobsAt(id).some((j) => j.kind === 'salvage')) return 'Already being stripped.';
    // the wreck at its door is reached from the corridor (the corridor's own door is the lab's)
    if (id !== 'corridor' && !this.s.secs.corridor.open) { this.emit('refuse', 'The corridor is blocked: clear it first.'); return 'The corridor is blocked.'; }
    return this.newJob('salvage', id, 16, 'eng') ? null : 'Nobody is free.';
  }
  upgrade(id: SecId): string | null {
    const q = this.upReqs(id); if (!q.ok || !q.cost) { const why = q.lines.find((l) => !l.ok)?.text ?? (this.freeCrew('eng') ? 'Not now' : 'Nobody is free'); this.emit('refuse', why); return why; }
    this.pay(q.cost);
    return this.newJob('upgrade', id, 20 + this.s.secs[id].lvl * 10, 'eng') ? null : 'Nobody is free.';
  }
  canBuild(id: SecId, m: ModId): string | null {
    const st = this.s.secs[id];
    if (!st.open) return 'Sealed';
    if (!BAY_MODS[id].includes(m)) return 'Does not fit here';
    if (st.mods.length + this.jobsAt(id).filter((j) => j.kind === 'build').length >= this.bays(id)) return 'No free bay: upgrade the room';
    if (st.mods.includes(m) || this.jobsAt(id).some((j) => j.mod === m)) return 'Already fitted';
    if (!costOk(MOD[m].cost, this.s.res)) return `Needs ${costText(MOD[m].cost)}`;
    if (!this.freeCrew('eng')) return 'Nobody is free';
    return null;
  }
  build(id: SecId, m: ModId): string | null {
    const why = this.canBuild(id, m); if (why) { this.emit('refuse', why); return why; }
    this.pay(MOD[m].cost);
    return this.newJob('build', id, 12, 'eng', { mod: m }) ? null : 'Nobody is free.';
  }
  scrap(id: SecId, m: ModId) {
    const st = this.s.secs[id], i = st.mods.indexOf(m); if (i < 0) return;
    st.mods.splice(i, 1); this.s.res.parts += Math.floor((MOD[m].cost.parts ?? 0) * 0.5); this.dirty(true);
  }
  maintainCost(id: SecId) { return Math.ceil((100 - this.s.secs[id].cond) / 8); }
  maintain(id: SecId): string | null {
    const st = this.s.secs[id]; if (!st.open || st.cond > 90) return 'Nothing to fix.';
    if (this.jobsAt(id).some((j) => j.kind === 'maintain')) return 'Already being fixed.';
    const c = this.maintainCost(id); if (this.s.res.parts < c) { this.emit('refuse', `Needs ${c} PARTS`); return `Needs ${c} parts`; }
    this.s.res.parts -= c;
    return this.newJob('maintain', id, 10, 'eng') ? null : 'Nobody is free.';
  }
  toggle(id: SecId, on?: boolean) { const st = this.s.secs[id]; if (!st.open || id === 'engineering') return; st.on = on ?? !st.on; this.dirty(true); }
  /** post a crew member to a room (null: off duty) */
  assign(c: CrewId, id: SecId | null): string | null {
    if (!this.aboard(c)) return this.crewState(c) === 'trapped' ? 'Trapped behind a sealed bulkhead.' : this.crewState(c) === 'away' ? 'On the surface.' : 'Lost.';
    if (id) {
      const st = this.s.secs[id];
      if (!st.open) return 'That deck is sealed.';
      if (!SEC[id].skill) return 'Nobody works there.';
      if (this.s.assign[c] !== id && this.posted(id).length >= this.posts(id)) return 'Every post there is taken.';
      this.s.assign[c] = id;
    } else delete this.s.assign[c];
    this.dirty(true);
    return null;
  }
  respond(alertId: number): string | null {
    const a = this.s.alerts.find((x) => x.id === alertId); if (!a) return null;
    if (a.job) return 'Already answered.';
    const def = ALERT[a.k];
    if (def.fix && !costOk(def.fix, this.s.res)) { this.emit('refuse', `Needs ${costText(def.fix)}`); return `Needs ${costText(def.fix)}`; }
    if (def.fix) this.pay(def.fix);
    const j = this.newJob('alert', a.sec, def.work ?? 10, 'sec', { alert: a.id });
    if (j) { a.job = j.id; this.dirty(false); return null; }
    return 'Nobody is free.';
  }
  /** a job finished: its effect */
  private finish(j: Job) {
    const s = this.s, st = s.secs[j.sec];
    s.jobs = s.jobs.filter((x) => x !== j);
    let save = true;
    if (j.kind === 'repair') {
      st.open = true; st.cond = 100; st.lvl = 1; st.on = true;
      // the people trapped behind it are free; they take a post here if there is one
      for (const c of CREW_IDS) if (TRAPPED_IN[c] === j.sec && !s.freed.includes(c)) { s.freed.push(c); if (SEC[j.sec].skill && this.posted(j.sec).length < this.posts(j.sec)) s.assign[c] = j.sec; }
      this.emit('open', j.sec);
      const q = this.game?.quests as { hit?(k: string, n?: number): void } | undefined; q?.hit?.('event:ship-' + j.sec);
    } else if (j.kind === 'salvage') { st.salvaged = true; const n = SEC[j.sec].salvage; s.res.parts = Math.min(this.rates().cap.parts, s.res.parts + n); s.made.parts += n; }
    else if (j.kind === 'upgrade') { st.lvl = Math.min(3, st.lvl + 1); st.cond = 100; }
    else if (j.kind === 'build' && j.mod) { if (!st.mods.includes(j.mod)) st.mods.push(j.mod); }
    else if (j.kind === 'maintain') st.cond = 100;
    else if (j.kind === 'alert' && j.alert) { const a = s.alerts.find((x) => x.id === j.alert); if (a) { if (a.k === 'fire') st.cond = Math.max(st.cond, 40); this.clearAlert(a.id); this.emit('alert', { gone: a }); } save = false; }
    this.emit('jobdone', j);
    this.dirty(save);
  }
  private clearAlert(id: number) { this.s.alerts = this.s.alerts.filter((a) => a.id !== id); for (const j of this.s.jobs) if (j.alert === id) j.alert = undefined; this.rc = null; }
  /** a random event on an open deck (fire, breach, fault) */
  randomEvent(k?: AlertK, at?: SecId) {
    const cand = SEC_IDS.filter((id) => id !== 'corridor' && this.s.secs[id].open && !this.alertsAt(id).length);
    if (!cand.length) return null;
    const sec = at ?? cand[Math.floor(Math.random() * cand.length)];
    const r = Math.random(), kind: AlertK = k ?? (r < 0.4 ? 'fire' : r < 0.7 ? 'breach' : 'fault');
    const a: Alert = { id: this.s.seq++, k: kind, sec, t: 0, job: null };
    this.s.alerts.push(a);
    if (kind === 'fault') this.s.secs[sec].cond = Math.min(this.s.secs[sec].cond, 35);
    this.emit('alert', { add: a }); this.dirty(false);
    return a;
  }
  /** the ship-wide warnings that come from the numbers (not stored) */
  warnings(): { k: AlertK; level: 'warn' | 'bad'; text: string }[] {
    if (this.s.phase !== 'run') return [];
    const r = this.rates(), out: { k: AlertK; level: 'warn' | 'bad'; text: string }[] = [];
    const s = this.s.res, eta = (v: number, rate: number) => (rate < 0 ? Math.max(0, v / -rate) : Infinity);
    if (s.o2 < 30 || (r.net.o2 < 0 && eta(s.o2, r.net.o2) < 6)) out.push({ k: 'o2', level: s.o2 < 15 ? 'bad' : 'warn', text: r.net.o2 < 0 ? `Air gone in ${Math.ceil(eta(s.o2, r.net.o2))} min` : `Air at ${Math.round(s.o2)}%` });
    if (s.food < 15 || (r.net.food < 0 && eta(s.food, r.net.food) < 8)) out.push({ k: 'food', level: s.food < 5 ? 'bad' : 'warn', text: r.net.food < 0 ? `Rations out in ${Math.ceil(eta(s.food, r.net.food))} min` : `${Math.round(s.food)} rations left` });
    if (r.power.draw > r.power.cap) out.push({ k: 'power', level: 'warn', text: `Drawing ${r.power.draw} of ${r.power.cap} bars` });
    const m = (crew.mood?.() ?? 0.7) * 100; if (m < 35) out.push({ k: 'morale', level: m < 20 ? 'bad' : 'warn', text: `Morale ${Math.round(m)}%` });
    return out;
  }

  // ================================================================ the story
  /** the lockdown: every deck but the lab sealed, the crew trapped where they were */
  lockdown() {
    if (this.s.phase === 'run') return;
    const f = fresh(false); f.phase = 'run'; f.beats = { ...this.s.beats, lockdown: true }; f.speed = this.s.speed || 1;
    this.s = f; this.store.set(this.s);
    this.emit('phase', 'run'); this.dirty(true);
  }
  /** QA: open decks at once, finish every job now, fill the stores */
  qaOpen(...ids: SecId[]) { for (const id of ids) { const j: Job = { id: this.s.seq++, kind: 'repair', sec: id, t: 0, dur: 0, crew: null, arrived: true, wait: 0 }; this.s.jobs.push(j); this.finish(j); } }
  qaFinish() { for (const j of this.s.jobs.slice()) { j.arrived = true; j.t = j.dur; this.finish(j); } }
  qaGive(n = 200) { for (const k of RES_KEYS) this.s.res[k] = Math.min(this.rates().cap[k], this.s.res[k] + n); this.dirty(false); }
  /** can the pod drop yet: the hangar open (the pod built there) */
  deployBlock(): string | null {
    if (this.s.phase !== 'run' || this.legacy) return null;
    if (!this.s.secs.bridge.open) return 'The bridge is sealed: open it to reach the monitor.';
    if (!this.s.secs.workshop.open) return 'The pod is sealed in the HANGAR: repair the hangar to build it and drop.';
    return null;
  }
  /** the tutorial line: the next thing to do (step n of m) */
  objective(): { step: number; of: number; title: string; desc: string; sec: SecId | null; lines: { text: string; ok: boolean }[]; done: boolean } {
    const order = SEC_IDS.slice().sort((a, b) => SEC[a].order - SEC[b].order);
    const of = order.length - 1, n = order.filter((id) => this.s.secs[id].open).length - 1;
    const next = this.nextSealed();
    if (this.s.secs.workshop.open && this.s.secs.bridge.open && this.dropPending?.()) {
      return { step: n + 1, of, title: 'DEPLOY THE POD', desc: 'The pod is built. Pick a landing site on the bridge\'s MONITOR and drop with Tupaq and Ivalu.', sec: 'bridge', lines: [], done: false };
    }
    if (!next) {
      const up = SEC_IDS.find((id) => id !== 'corridor' && this.s.secs[id].lvl < 2);
      return { step: of, of, title: 'THE SHIP IS YOURS', desc: up ? `Level the decks up and fill their bays. Next: ${SEC[up].name}.` : 'Every deck open. Keep the crew fed and the air good.', sec: up ?? null, lines: [], done: true };
    }
    const busy = this.jobsAt(next).find((j) => j.kind === 'repair');
    const q = this.reqs(next);
    const verb = next === 'corridor' ? 'CLEAR' : next === 'engineering' ? 'RESTART' : 'OPEN';
    return {
      step: n + 1, of, title: `${verb} THE ${SEC[next].name}`, desc: busy ? `${busy.crew ? crew.member(busy.crew).short : 'The crew'} is working on it: ${Math.round((busy.t / busy.dur) * 100)}%.` : SEC[next].opens,
      sec: next, lines: busy ? [] : q.lines.filter((l) => l.k !== 'crew' || !l.ok).map((l) => ({ text: l.text, ok: l.ok })), done: false,
    };
  }
}

// ------------------------------------------------------------------ stores
const LS = 'oddworld.ship8';
/** the run's flags (the mission save) when there is a run, else localStorage (QA, the menu before a mission) */
export function runStore(flow: { run: { flags: Record<string, unknown> } | null; save(): void } | null): Store {
  return {
    get: () => { const r = flow?.run; if (r) return clone(r.flags['ship.v8'] ?? null); try { const s = localStorage.getItem(LS); return s ? JSON.parse(s) : null; } catch { return null; } },
    set: (v) => { const r = flow?.run; if (r) r.flags['ship.v8'] = v as unknown; else try { localStorage.setItem(LS, JSON.stringify(v)); } catch { /* storage off */ } },
    save: () => { if (flow?.run) flow.save(); },
  };
}
export function memStore(init: TySave | null = null): Store { let v: unknown = init; return { get: () => (v ? clone(v) : null), set: (x) => { v = x; }, save: () => {} }; }
