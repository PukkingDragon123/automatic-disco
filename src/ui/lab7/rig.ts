// THE SPLICE RIG (the dock's LAB slot, V9 2.3): pair two beasts and load gene vials, with the live odds. It replaces
// the free-form creature editor (ui/forge.ts) and the baby editor: nothing is drawn by hand, every offspring is a
// crossover of its parents' genomes, and a vial only replaces one parent's passed-on allele at 70% (a Gene Lab +10%,
// lab nodes +10% each).
//   PARENT CARDS   left the mother (the vials' target), right the father; arrows step through the tame adults
//   SLOT GRID      the eleven slots: what each parent shows (and carries hidden), and the vial loaded into it
//   VIALS          the bank's sequenced vials: click one to load it into its slot (the rig has 2 slots, 3-4 on the PATH);
//                  SAMPLES lists the tissue samples and queues a slot of one at the Sequencer (40 s, a reagent)
//   FORECAST       each slot's outcomes with their odds, the splice's chance, and the predicted job's odds; the most
//                  likely offspring sculpted between the parents
//   PAIR           books the pairing: the two go to the Breeding Pen and conceive there (2 fodder in the trough)
// FITTING BENCH opens ui/lab7/fit.ts on the mother (implants are installed on one beast at the Implant Table).
import type { Game } from '../../game/game';
import type { Ranch, Sample } from '../../beasts/ranch';
import { ranchOf, fmt } from '../../beasts/ranch';
import type { Beast } from '../../beasts/beast';
import { canBreed, stage } from '../../beasts/beast';
import { SLOTS, SLOT_NAME, shown, hidden, type Slot, type Vial, type Genome, type Allele } from '../../beasts/genome';
import { alleleLabel, designOf } from '../../beasts/pheno';
import { forecast } from '../../beasts/forecast';
import { spliceOdds } from '../../beasts/genome';
import { JOB } from '../../beasts/jobs';
import { speciesName } from '../../beasts/species';
import { panel, meter, type Panel } from '../kit/panel';
import { uiSfx } from '../kit/sound';
import { onFrame } from '../kit/juice';
import { beastCard, cardCSS, portrait } from './cards';

const CSS = `
.rg-scr { position: fixed; inset: 0; z-index: 60; display: grid; grid-template-columns: minmax(290px, 340px) minmax(0, 1fr) minmax(290px, 340px); grid-template-rows: auto minmax(0, 1fr) auto; gap: 10px; padding: 12px 14px; background: radial-gradient(ellipse at 50% 35%, rgba(26,38,40,.93), rgba(6,8,9,.97)); }
.rg-top { grid-column: 1 / -1; display: flex; align-items: center; gap: 14px; }
.rg-top .sp { margin-left: auto; }
.rg-par { grid-column: 1; grid-row: 2; display: flex; flex-direction: column; gap: 8px; min-height: 0; overflow-y: auto; }
.rg-step { display: flex; gap: 6px; align-items: center; justify-content: space-between; }
.rg-mid { grid-column: 2; grid-row: 2; display: flex; flex-direction: column; gap: 8px; min-height: 0; overflow-y: auto; }
.rg-slots { border-collapse: separate; border-spacing: 2px 3px; width: 100%; }
.rg-slots td { padding: 1px 6px; background: rgba(0,0,0,.25); vertical-align: middle; }
.rg-slots td.od { width: 42%; min-width: 150px; }
.rg-slots td .k7-t16 { display: block; line-height: 17px; }
.rg-slots td.sl { color: var(--k7-amber) !important; }
.rg-slots tr.vial td { background: rgba(60,140,130,.22); }
.rg-hid { color: #8a8470 !important; font-size: 13px !important; }
.rg-odds { display: flex; flex-direction: column; gap: 3px; }
.rg-row { display: grid; grid-template-columns: 1fr; gap: 4px; margin-top: 8px; }
.rg-bars { display: flex; height: 18px; border: 2px solid #08090c; background: #101210; }
.rg-bar { position: relative; overflow: hidden; border-right: 2px solid #08090c; display: flex; align-items: center; padding-left: 4px; }
.rg-bar:last-child { border-right: 0; }
.rg-bar span { font: 12px 'Alagard', monospace; color: #08090c; white-space: nowrap; }
.rg-kid { display: flex; align-items: center; gap: 10px; }
.rg-bank { grid-row: 2; grid-column: 3; display: flex; flex-direction: column; gap: 8px; min-height: 0; overflow-y: auto; }
.rg-list { display: flex; flex-direction: column; gap: 3px; overflow-y: auto; max-height: 150px; }
.rg-it { display: flex; align-items: center; gap: 6px; justify-content: space-between; padding: 2px 6px; background: rgba(0,0,0,.25); }
.rg-foot { grid-column: 1 / -1; display: flex; gap: 12px; align-items: center; justify-content: center; }
.rg-sel { font: 16px 'Alagard', monospace; background: #1a1c18; color: var(--k7-cream); border: 2px solid #08090c; }
`;
/** an allele label short enough for an odds bar ("Mossback", "2 butts") */
const short = (l: string) => (l.length > 11 ? l.split(/[ (]/)[0] : l);
const BAR = ['#9fe08a', '#ffc560', '#a8c4db', '#e36a4c', '#c8a0e0', '#f2ead2'];
let css = false;
function installCSS() { cardCSS(); if (css) return; css = true; const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); }
const t16 = (text: string, cls = '') => { const e = document.createElement('span'); e.className = 'k7-t16 ' + cls; e.textContent = text; return e; };
const btn = (label: string, fn: () => void, cls = '') => { const e = document.createElement('button'); e.className = 'bz-btn ' + cls; e.textContent = label; e.onclick = (ev) => { ev.stopPropagation(); fn(); }; return e; };

export interface RigOpts { close?: (after: () => void) => Promise<void> | void; mother?: number; father?: number }
export class SpliceRig {
  static current: SpliceRig | null = null;
  readonly el: HTMLDivElement;
  mother: number | null = null; father: number | null = null;
  vials: Vial[] = [];
  private pA: Panel; private pB: Panel; private grid: Panel; private fc: Panel; private bank: Panel; private seq: Panel;
  private foot: HTMLDivElement; private say: HTMLSpanElement;
  private off: () => void; private t = 0; private sig = '';
  constructor(readonly g: Game, readonly R: Ranch, private o: RigOpts = {}) {
    installCSS();
    SpliceRig.current = this;
    const el = this.el = document.createElement('div'); el.className = 'rg-scr';
    const top = document.createElement('div'); top.className = 'rg-top';
    top.append(t16('SPLICE RIG', 'k7-t32'), t16(`${String((g as unknown as { regionName?: string }).regionName ?? 'SETTLEMENT').toUpperCase()} > LAB > SPLICE RIG`, 'bz-sub'));
    top.append(Object.assign(document.createElement('span'), { className: 'sp' }));
    top.append(btn('FITTING BENCH', () => this.bench()), btn('BEASTS', () => { void import('./beasts').then(({ openBeasts }) => { this.close(); openBeasts(g); }); }), btn('CLOSE  ESC', () => this.close()));
    el.append(top);
    this.pA = panel({ title: 'MOTHER', tone: 'olive', serial: 'TARGET' });
    this.pB = panel({ title: 'FATHER', tone: 'olive' });
    const left = document.createElement('div'); left.className = 'rg-par';
    const mid = document.createElement('div'); mid.className = 'rg-mid';
    this.grid = panel({ title: 'SLOT GRID', tone: 'gun', serial: '11 SLOTS · ODDS PER SLOT' });
    this.fc = panel({ title: 'FORECAST', tone: 'gun', serial: 'LITTER' });
    left.append(this.pA.el, this.fc.el);
    mid.append(this.grid.el);
    const right = document.createElement('div'); right.className = 'rg-bank';
    right.append(this.pB.el);
    this.bank = panel({ title: 'VIALS', tone: 'steel' });
    this.seq = panel({ title: 'SAMPLES', tone: 'steel', serial: 'SEQUENCER' });
    right.append(this.bank.el, this.seq.el);
    el.append(left, mid, right);
    this.foot = document.createElement('div'); this.foot.className = 'rg-foot';
    this.say = t16('', 'bz-sub');
    el.append(this.foot);
    // the parents: the asked-for pair, else the first two that may breed
    const ad = this.adults();
    this.mother = o.mother ?? ad[0]?.id ?? null;
    this.father = o.father ?? ad.find((b) => b.id !== this.mother)?.id ?? null;
    document.body.append(el);
    addEventListener('keydown', this.onKey, true);
    this.paint(true);
    this.off = onFrame((dt) => { if (!el.isConnected) return false; this.t += dt; if (this.t > 0.6) { this.t = 0; this.paint(false); } return true; }) as unknown as () => void;
    uiSfx('swishIn', 0.6);
    g.emit('screen-open', { id: 'lab' });
  }
  private onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); } };
  /** tame, grown beasts (the parents a pairing can take) */
  adults(): Beast[] { return this.R.all().filter((b) => b.tamed && stage(b) !== 'juvenile'); }
  private beast(id: number | null) { return id === null ? null : this.R.byId(id); }
  private stepParent(which: 'm' | 'f', dir: number) {
    const ad = this.adults(); if (!ad.length) return;
    const cur = which === 'm' ? this.mother : this.father, other = which === 'm' ? this.father : this.mother;
    let i = ad.findIndex((b) => b.id === cur);
    for (let k = 0; k < ad.length; k++) { i = (i + dir + ad.length) % ad.length; if (ad[i].id !== other) break; }
    if (which === 'm') this.mother = ad[i].id; else this.father = ad[i].id;
    this.vials = []; uiSfx('click', 0.5); this.paint(true);
  }
  /** load or unload a vial (one per slot, the rig's slot count) */
  load(v: Vial) {
    const i = this.vials.findIndex((x) => x.slot === v.slot);
    if (i >= 0 && this.vials[i].sp === v.sp) { this.vials.splice(i, 1); uiSfx('click', 0.4); this.paint(true); return; }
    if (i >= 0) this.vials.splice(i, 1);
    if (this.vials.length >= this.R.rigSlots()) { uiSfx('error', 0.5); this.note(`The rig holds ${this.R.rigSlots()} vials (more slots on the PATH)`); return; }
    this.vials.push(v); uiSfx('confirm', 0.5); this.paint(true);
  }
  private note(s: string) { this.say.textContent = s; }
  paint(force: boolean) {
    const R = this.R, A = this.beast(this.mother), B = this.beast(this.father);
    const sig = JSON.stringify([this.mother, this.father, this.vials, R.bank.vials.length, R.bank.samples.length, R.bank.queue.map((q) => Math.floor(q.t / 5)), A?.stress.v ? Math.round(A.stress.v) : 0, B?.stress.v ? Math.round(B.stress.v) : 0, A?.cooldownUntil, B?.cooldownUntil]);
    if (!force && sig === this.sig) return;
    this.sig = sig;
    // parents
    for (const [p, b, which] of [[this.pA, A, 'm'], [this.pB, B, 'f']] as [Panel, Beast | null, 'm' | 'f'][]) {
      p.body.replaceChildren();
      const st = document.createElement('div'); st.className = 'rg-step';
      st.append(btn('<', () => this.stepParent(which, -1)), t16(b ? b.name.toUpperCase() : 'NO BEAST'), btn('>', () => this.stepParent(which, 1)));
      p.body.append(st);
      if (b) p.body.append(beastCard(R, b, { pic: 112 }));
      else p.body.append(t16('Two tame adults are needed. Catch beasts with a Cage Trap and tame them in a pen.', 'bz-empty'));
    }
    // the odds (the forecast of the litter)
    const opts = R.spliceOpts(this.vials), f = A && B ? forecast(A.genome, B.genome, opts) : null;
    const oddsOf = (sl: Slot) => f?.slots.find((x) => x.slot === sl) ?? null;
    const bars = (parts: { p: number; label: string; tip: string }[], c0 = 0) => {
      const w = document.createElement('div'); w.className = 'rg-bars';
      parts.forEach((e, i) => {
        const b = document.createElement('div'); b.className = 'rg-bar'; b.style.flex = String(Math.max(0.02, e.p)); b.style.background = BAR[(i + c0) % BAR.length]; b.title = e.tip;
        const sp = document.createElement('span'); sp.textContent = e.p >= 0.18 ? e.label : ''; b.append(sp); w.append(b);
      });
      return w;
    };
    // slot grid: what each parent shows (and hides), the vial loaded, the offspring's odds
    const G = this.grid.body; G.replaceChildren();
    const tb = document.createElement('table'); tb.className = 'rg-slots';
    const hr = document.createElement('tr'); for (const h of ['SLOT', 'MOTHER', 'FATHER', 'VIAL', 'OFFSPRING']) { const td = document.createElement('td'); td.append(t16(h, 'bz-sub')); hr.append(td); } tb.append(hr);
    for (const s of SLOTS) {
      const tr = document.createElement('tr'), v = this.vials.find((x) => x.slot === s);
      if (v) tr.className = 'vial';
      const c0 = document.createElement('td'); c0.append(t16(SLOT_NAME[s], 'sl'));
      const cell = (g: Genome | undefined) => { const td = document.createElement('td'); if (g) { const a = shown(g.slots[s]), h = hidden(g.slots[s]); td.append(t16(alleleLabel(s, a))); if (alleleLabel(s, h) !== alleleLabel(s, a)) td.append(t16(`hides ${alleleLabel(s, h)}`, 'rg-hid')); } return td; };
      const cv = document.createElement('td');
      if (v) cv.append(btn(`${vialLabel(v)}  X`, () => this.load(v), 'on'));
      else { const have = R.bank.vials.filter((x) => x.slot === s); if (have.length) cv.append(btn(`LOAD (${have.length})`, () => this.load(have[0]))); else cv.append(t16('-', 'bz-sub')); }
      const od = document.createElement('td'); od.className = 'od';
      const so = oddsOf(s);
      if (so) od.append(bars(so.out.map((e) => ({ p: e.p, label: `${short(alleleLabel(s, e.allele))} ${Math.round(e.p * 100)}%`, tip: `${alleleLabel(s, e.allele)} ${Math.round(e.p * 100)}%` }))));
      tr.append(c0, cell(A?.genome), cell(B?.genome), cv, od); tb.append(tr);
    }
    G.append(tb);
    if (f && !f.exact) G.append(t16('(sampled odds: too many combinations to count exactly)', 'bz-sub'));
    // forecast: the most likely offspring, the splice odds, the litter's job
    const F = this.fc.body; F.replaceChildren();
    if (A && B && f) {
      const kid = document.createElement('div'); kid.className = 'rg-kid';
      try {
        const g = likely(f.slots, A.genome.seed ^ B.genome.seed);
        kid.append(portrait(designOf(g), 'likely|' + JSON.stringify(f.slots.map((x) => x.out[0]?.key)), 96));
      } catch { /* no sculpt */ }
      const kv = document.createElement('div'); kv.style.display = 'flex'; kv.style.flexDirection = 'column'; kv.style.gap = '4px';
      kv.append(t16('MOST LIKELY OFFSPRING'), t16(this.vials.length ? `Splice ${Math.round(spliceOdds(opts) * 100)}% per vial${opts.geneLab ? ' (Gene Lab +10%)' : ''}` : 'No vials: a plain crossover', 'bz-sub'));
      const why = canBreed(A, B, R.now); kv.append(t16(why ? `NOT NOW: ${why.toUpperCase()}` : `Gestation ${fmt(180 * 0.8)} in a Breeding Pen, grown in 6:00`, why ? '' : 'bz-sub'));
      kid.append(kv); F.append(kid);
      const row = document.createElement('div'); row.className = 'rg-row'; row.append(t16('PREDICTED JOB', 'sl'));
      row.append(bars(f.jobs.slice(0, 5).map((j) => ({ p: j.p, label: `${j.job ? JOB[j.job].name : 'NONE'} ${Math.round(j.p * 100)}%`, tip: `${j.job ? JOB[j.job].name : 'no job'} ${Math.round(j.p * 100)}%` })), 2));
      F.append(row);
    } else F.append(t16('Pick a mother and a father.', 'bz-sub'));
    // vial bank
    const V = this.bank.body; V.replaceChildren();
    V.append(t16(`RIG: ${this.vials.length} / ${R.rigSlots()} VIALS LOADED`, 'bz-sub'));
    const vl = document.createElement('div'); vl.className = 'rg-list';
    if (!R.bank.vials.length) vl.append(t16('No vials yet: sequence a sample below.', 'bz-sub'));
    R.bank.vials.forEach((v) => { const it = document.createElement('div'); it.className = 'rg-it'; it.append(t16(`${SLOT_NAME[v.slot]} · ${vialLabel(v)}`)); const on = this.vials.some((x) => x.slot === v.slot && x.sp === v.sp && x.v === v.v); it.append(btn(on ? 'LOADED' : 'LOAD', () => this.load(v), on ? 'on' : '')); vl.append(it); });
    V.append(vl);
    // samples and the sequencer's queue
    const S = this.seq.body; S.replaceChildren();
    const sl = document.createElement('div'); sl.className = 'rg-list';
    if (!R.bank.samples.length) sl.append(t16('No tissue samples: SAMPLE a beast at the Sampler, or harvest a carcass.', 'bz-sub'));
    R.bank.samples.forEach((s, i) => {
      const it = document.createElement('div'); it.className = 'rg-it';
      it.append(t16(sampleLabel(s)));
      const sel = document.createElement('select'); sel.className = 'rg-sel';
      for (const sl2 of SLOTS) { if (!R.vialOf(s, sl2)) continue; const o = document.createElement('option'); o.value = sl2; o.textContent = SLOT_NAME[sl2]; sel.append(o); }
      it.append(sel, btn('SEQUENCE', () => { const why = R.sequence(i, sel.value as Slot); if (why) { uiSfx('error', 0.5); this.note(why); } else { uiSfx('confirm', 0.5); this.note(`Queued: ${SLOT_NAME[sel.value as Slot]} of ${sampleLabel(s)} (40 s)`); } this.paint(true); }));
      sl.append(it);
    });
    S.append(sl);
    if (R.bank.queue.length) { S.append(t16('SEQUENCER QUEUE', 'bz-sub')); for (const q of R.bank.queue) S.append(meter(`${SLOT_NAME[q.slot]}`, Math.min(1, q.t / 40), { w: 220, segs: 10, col: 'teal', value: `${Math.round(q.t)}/40 S` }).el); }
    // foot
    this.foot.replaceChildren();
    const why = A && B ? canBreed(A, B, R.now) : 'Pick two beasts';
    const pair = btn(this.R.rig && this.R.rig.mother === this.mother && this.R.rig.father === this.father ? 'PAIRING BOOKED' : 'PAIR IN THE BREEDING PEN', () => this.pair(), 'y');
    if (why) pair.disabled = true;
    const sa = btn('SAMPLE MOTHER', () => { if (A) this.note(R.sample(A.id) ?? `${A.name} walks to the Sampler`); });
    const sb = btn('SAMPLE FATHER', () => { if (B) this.note(R.sample(B.id) ?? `${B.name} walks to the Sampler`); });
    this.foot.append(sa, pair, sb, this.say);
  }
  private pair() {
    if (this.mother === null || this.father === null) return;
    const why = this.R.pair(this.mother, this.father, this.vials);
    if (why) { uiSfx('error', 0.5); this.note(why); return; }
    uiSfx('confirm', 0.8); this.note('Booked: the pair goes to the Breeding Pen; the vials are taken from the stores at the mating.');
    this.paint(true);
  }
  private bench() {
    const id = this.mother;
    void import('./fit').then(({ openLabFit }) => { this.close(); void openLabFit(this.g, { beast: id ?? undefined }); });
  }
  close() {
    if (!this.el.isConnected) return;
    removeEventListener('keydown', this.onKey, true);
    this.off?.(); SpliceRig.current = null;
    uiSfx('swishOut', 0.5);
    const done = () => this.el.remove();
    if (this.o.close) void this.o.close(done); else done();
    this.g.emit('screen-close', { id: 'lab' });
  }
}
/** "Lancehorn", "fleece coat", "extra arms" with the donor */
export function vialLabel(v: Vial): string { return v.slot === 'organ' || v.slot === 'extra' ? `${alleleLabel(v.slot, { sp: v.sp, dom: 1, v: v.v, n: v.n } as Allele)} (${speciesName(v.sp)})` : speciesName(v.sp); }
const sampleLabel = (s: Sample) => (s.from ? `${s.name} (${speciesName(s.sp)})` : `${speciesName(s.sp)} carcass`);
/** a genome of each slot's most likely outcome (the forecast's sculpt) */
function likely(slots: ReturnType<typeof forecast>['slots'], seed: number): Genome {
  const g = { seed: seed >>> 0, slots: {} as Genome['slots'] };
  for (const so of slots) { const a = so.out[0].allele; g.slots[so.slot] = [{ ...a }, { ...a }]; }
  return g;
}
export async function openRig(game: Game, o: RigOpts = {}): Promise<SpliceRig | null> {
  if (SpliceRig.current) return SpliceRig.current;
  const R = ranchOf(game); if (!R) { await o.close?.(() => undefined); return null; }
  return new SpliceRig(game, R, o);
}
