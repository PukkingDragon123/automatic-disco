// THE SPLICE RIG (the dock's LAB slot, V9 2.3): pair two beasts and load gene vials, with the live odds. It replaces
// the free-form creature editor (ui/forge.ts) and the baby editor: nothing is drawn by hand, every offspring is a
// crossover of its parents' genomes, and a vial only replaces one parent's passed-on allele at 70% (a Gene Lab +10%,
// lab nodes +10% each). Kit housings throughout, pixel fonts, icons, a tooltip on every part:
//   MOTHER / FATHER  beast cards (ui/lab7/cards.ts) under stepping keys: the mother is the vials' target
//   SLOT GRID        the eleven slots, each a row: the slot's plate, each parent's allele as a tile (its species'
//                    swatch, what it shows, what it hides, its ability gene), the rig's vial socket (a kit slot: the
//                    vial in it, or how many the bank holds for that slot) and the offspring's odds as a segmented bar
//   FORECAST         the most likely offspring sculpted in a well (its archetype named), the splice chance per vial,
//                    gestation and growth, and the predicted job as icon rows with their odds
//   GENE BANK        three tabs: VIALS (the sequenced vials as kit slots: click one to load it into its slot, the rig
//                    holds 2, then 3, 4 and 6 on the PATH), SAMPLES (tissue samples: pick a slot, or a gene of a bird's
//                    or a bug's, and queue it at the Sequencer, 40 s and a reagent), FIELD (the birds, swarms and giant
//                    bugs seen near the pod: the drone's NET or JAR brings one in, giants come to a Cage Trap)
//   PAIR             books the pairing: the two go to the Breeding Pen and conceive there (2 fodder in the trough)
// FITTING BENCH opens ui/lab7/fit.ts on the mother (implants are installed on one beast at the Implant Table).
import type { Game } from '../../game/game';
import type { Ranch, Sample } from '../../beasts/ranch';
import { ranchOf, fmt } from '../../beasts/ranch';
import type { Beast } from '../../beasts/beast';
import { canBreed, stage } from '../../beasts/beast';
import { SLOTS, SLOT_NAME, shown, hidden, abilityTag, type Slot, type Vial, type Genome, type Allele } from '../../beasts/genome';
import { alleleLabel, designOf } from '../../beasts/pheno';
import { forecast } from '../../beasts/forecast';
import { spliceOdds } from '../../beasts/genome';
import { JOB } from '../../beasts/jobs';
import { speciesName, SPECIES_GENES } from '../../beasts/species';
import { archetypeOf } from '../../beasts/archetypes';
import { AGE } from '../../beasts/age';
import { FAUNA_GENES } from '../../life/invert/splice';
import { abilityOfTag } from '../../life/abilities/defs';
import { genesFor, geneLabel, TRAP_MAX_LEN, type FieldTarget } from '../../beasts/specimens';
import { panel, pkey, slot as kslot, meter, bindTip, type Panel, type PKey, type TipContent } from '../kit/panel';
import { uiSfx } from '../kit/sound';
import { onFrame } from '../kit/juice';
import { beastCard, cardCSS, portrait, ico, chip, t16, house, fitWords, JOB_ICON } from './cards';

const CSS = `
.rg-scr { position: fixed; inset: 0; z-index: 60; display: grid; grid-template-columns: minmax(290px, 312px) minmax(0, 1fr) minmax(290px, 312px); grid-template-rows: auto minmax(0, 1fr) auto; gap: 10px; padding: 10px 14px 12px; background: radial-gradient(ellipse at 50% 35%, rgba(26,38,40,.94), rgba(6,8,9,.97)); }
.rg-top { grid-column: 1 / -1; display: flex; align-items: center; gap: 12px; }
.rg-top .sp { margin-left: auto; }
.rg-colm { display: flex; flex-direction: column; gap: 10px; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 4px 6px 4px 4px; }
.rg-step { display: flex; gap: 6px; align-items: center; justify-content: space-between; margin: -2px 0 4px; }
.rg-step .nm { flex: 1; text-align: center; }
.rg-rows { display: flex; flex-direction: column; gap: 4px; }
.rg-hd, .rg-row { display: grid; grid-template-columns: 100px minmax(0, 1fr) minmax(0, 1fr) 42px minmax(0, 1.2fr); gap: 5px; align-items: center; }
.rg-hd span { text-align: center; min-width: 0; white-space: nowrap; overflow: hidden; }
.rg-hd span:nth-child(4) { margin: 0 -5px; }
.rg-row { min-height: 38px; }
.rg-plate { display: flex; align-items: center; gap: 6px; height: 30px; padding: 0 6px; background: linear-gradient(#2a2c26, #16170f); box-shadow: inset 0 0 0 1px #4a4a3a, 0 0 0 2px #08090c, inset 0 -3px 0 rgba(0,0,0,.4); cursor: help; }
.rg-plate .k7-t16 { color: var(--k7-amber); font-size: 16px; }
.rg-row.vial .rg-plate { background: linear-gradient(#24504a, #10261f); box-shadow: inset 0 0 0 1px #5ac8b0, 0 0 0 2px #08090c, 0 0 8px rgba(90,200,176,.35); }
.rg-al { position: relative; display: flex; flex-direction: column; justify-content: center; min-width: 0; height: 32px; padding: 0 4px 0 15px; background: rgba(0,0,0,.32); box-shadow: inset 0 0 0 1px #2e3028; cursor: help; }
.rg-al::before { content: ''; position: absolute; left: 4px; top: 4px; bottom: 4px; width: 7px; background: var(--sw, #888); box-shadow: 0 0 0 1px #08090c, inset 0 1px 0 rgba(255,255,255,.35); }
.rg-al .k7-t16 { font-size: 16px; line-height: 16px; overflow: hidden; text-overflow: ellipsis; }
.rg-al .h { font: 11px 'OW Num', monospace; color: #9a9480; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rg-al .ab { position: absolute; right: 3px; top: 3px; width: 8px; height: 8px; background: #c8a0e0; box-shadow: 0 0 0 1px #08090c, 0 0 5px #c8a0e0; }
.rg-vs { display: flex; justify-content: center; }
.rg-vs .kslot { cursor: pointer; }
.rg-bars { position: relative; display: flex; height: 22px; border: 2px solid #08090c; background: #0a0b09; box-shadow: 0 1px 0 rgba(150,160,150,.15); cursor: help; }
.rg-bar { position: relative; overflow: hidden; border-right: 2px solid #08090c; display: flex; align-items: center; padding-left: 4px; background-image: repeating-linear-gradient(90deg, rgba(0,0,0,0) 0 6px, rgba(0,0,0,.18) 6px 8px); }
.rg-bar:last-child { border-right: 0; }
.rg-bar::after { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 3px; background: rgba(255,255,240,.35); }
.rg-bar span { font: 11px 'OW Num', monospace; color: #08090c; white-space: nowrap; position: relative; z-index: 1; min-width: 0; overflow: hidden; }
.rg-kid { display: flex; align-items: flex-start; gap: 10px; }
.rg-kv { display: flex; flex-direction: column; gap: 4px; min-width: 0; flex: 1; }
.rg-kv .k7-t16 { white-space: normal; line-height: 17px; }
.rg-jobs { display: flex; flex-direction: column; gap: 1px; margin-top: 2px; }
.rg-job { display: grid; grid-template-columns: 18px 112px minmax(24px, 1fr) 44px; gap: 6px; align-items: center; cursor: help; height: 20px; }
.rg-job > .k7-t16 { font-size: 16px; line-height: 18px; min-width: 0; overflow: hidden; white-space: nowrap; }
.rg-job > .k7-t16:last-child { text-align: right; }
.rg-when { display: flex; min-width: 0; overflow: hidden; }
.rg-when > .k7-t16 { min-width: 0; overflow: hidden; white-space: nowrap; }
.rg-jb { height: 12px; background: #0a0b09; box-shadow: inset 0 0 0 1px #2e3028, 0 0 0 1px #08090c; position: relative; }
.rg-jb i { position: absolute; left: 1px; top: 1px; bottom: 1px; background: linear-gradient(#ffe7a8, #c89030); }
.rg-jb i.top { background: linear-gradient(#c8ffb0, #5a9a40); }
.rg-tabs { display: flex; gap: 4px; margin-bottom: 8px; }
.rg-vgrid { display: grid; grid-template-columns: repeat(5, 46px); gap: 8px 8px; justify-content: start; padding: 4px; }
.rg-vgrid .kslot { cursor: pointer; }
.rg-lamps { display: flex; gap: 4px; align-items: center; margin: 2px 0 8px; }
.rg-lamps i { width: 12px; height: 12px; border-radius: 50%; border: 2px solid #08090c; background: #2a2c24; }
.rg-lamps i.on { background: #5ac8b0; box-shadow: 0 0 6px #5ac8b0, inset 1px 1px 0 rgba(255,255,255,.6); }
.rg-it { display: flex; align-items: center; gap: 6px; padding: 3px 4px; background: rgba(0,0,0,.28); box-shadow: inset 0 0 0 1px #2e3028; }
.rg-it .t { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.rg-it > :not(.t) { flex: none; }
.rg-it .t .k7-t16 { font-size: 16px; line-height: 16px; overflow: hidden; text-overflow: ellipsis; }
.rg-list { display: flex; flex-direction: column; gap: 4px; }
.rg-gch { display: flex; flex-wrap: wrap; gap: 3px; }
.rg-sel { font: 16px 'OW Text', monospace; background: #14160f; color: var(--k7-cream); border: 2px solid #08090c; box-shadow: inset 0 0 0 1px #3a3a30; width: 92px; }
.rg-foot { grid-column: 1 / -1; display: flex; gap: 12px; align-items: center; justify-content: center; }
.rg-say { min-width: 260px; }
`;
/** an allele label short enough for an odds bar ("Mossback", "2 butts") */
const short = (l: string) => (l.length > 11 ? l.split(/[ (]/)[0] : l);
/** each species' swatch (the allele tiles, the odds bars): earthy, told apart at a glance */
const SWATCH: Record<string, string> = {
  mossback: '#6a9a4a', stiltwool: '#e0d2a8', lancehorn: '#c06a3a', scaleback: '#7a8a9a', gallowneck: '#b89a6a', shellhunter: '#9a5a5a', fanfin: '#4ab0c0',
  gillnewt: '#8ac0a0', woolpuff: '#f2ece0', spiracle: '#5a9a8a', ribbon: '#d890b0', reedneck: '#a8b060', knuckler: '#8a6a4a', duskwing: '#8a6ab0', gapejaw: '#a89a4a',
};
export const swatch = (sp: string) => SWATCH[sp] ?? '#9a9a8a';
const SLOT_TIP: Record<Slot, string> = {
  head: 'Skull, eyes and ears: horns (mine, guard), keen eyes and big ears (scout). The head carries the temper: Docile shifts the rogue ticks up 15, Volatile down 15.',
  jaw: 'The bite: a crushing jaw (crusher, guard), fangs (guard, scout). A hunter\'s jaw eats meat.',
  torso: 'Trunk and gut: the body\'s size and girth; a big gut makes fertilizer.',
  forelimbs: 'Front legs or arms: hands assemble, claws dig, long legs haul.',
  hindlimbs: 'Hind legs: long legs haul fast, a runner\'s scout.',
  back: 'A broad back carries more (hauler); a shell or plates guard.',
  rump: 'The hindquarters: girth, the tail\'s root.',
  tail: 'Balance and display.',
  cover: 'Hide, wool or scales: a woolly cover grows wool, plates armour.',
  organ: 'A product gland: silk, oil, a gizzard (crushes ore) or a fleece.',
  extra: 'A spare rump (each butt a Dungbull\'s dung) or a second pair of arms (an assembler\'s).',
};
const SLOT_ABBR: Record<Slot, string> = { head: 'HD', jaw: 'JW', torso: 'TR', forelimbs: 'FL', hindlimbs: 'HL', back: 'BK', rump: 'RP', tail: 'TL', cover: 'CV', organ: 'OR', extra: 'EX' };
let css = false;
function installCSS() { cardCSS(); if (css) return; css = true; const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); }
const key = (label: string, fn: () => void, o: { w?: number; h?: number; icon?: string; lamp?: 'amber' | 'green' | false; tone?: 'cream' | 'brass' | 'steel'; tip?: () => TipContent | null } = {}): PKey => {
  const k = pkey(label, fn, { w: o.w, h: o.h ?? 28, tone: (o.tone ?? 'cream') as never, lamp: o.lamp ?? false, icon: o.icon ? ico(o.icon, 18) as HTMLCanvasElement : undefined, sound: 'click' });
  if (o.tip) bindTip(k, o.tip);
  return k;
};
const vialIcon = (px = 30) => ico('flask', px);
const vialSame = (a: Vial, b: Vial) => a.slot === b.slot && a.sp === b.sp && (a.v ?? '') === (b.v ?? '') && (a.n ?? 0) === (b.n ?? 0) && (a.ab ?? '') === (b.ab ?? '');
/** a vial's tooltip: what it carries, where it goes, the odds */
function vialTip(R: Ranch, v: Vial, loaded: boolean): TipContent {
  const ab = abilityOfTag(v.ab ?? abilityTag(v.slot, { sp: v.sp, dom: 1 } as Allele));
  const odds = spliceOdds(R.spliceOpts([v]));
  return { title: `${SLOT_NAME[v.slot]} VIAL`, sub: vialLabel(v).toUpperCase(), desc: `Loaded into the rig it replaces the mother's passed-on ${SLOT_NAME[v.slot].toLowerCase()} allele as dominant at ${Math.round(odds * 100)}%; a failure uses the vial and inheritance runs normally.`, rows: [['Donor', speciesName(v.sp)], ['Slot', SLOT_NAME[v.slot]], ...(ab ? [['Ability gene', ab.name] as [string, string]] : []), ['Splice odds', `${Math.round(odds * 100)}%`]], status: loaded ? ['Loaded: click to take it out', 'ok'] : ['Click to load it', 'info'] };
}

export interface RigOpts { close?: (after: () => void) => Promise<void> | void; mother?: number; father?: number }
type Tab = 'vials' | 'samples' | 'field';
export class SpliceRig {
  static current: SpliceRig | null = null;
  readonly el: HTMLDivElement;
  mother: number | null = null; father: number | null = null;
  vials: Vial[] = [];
  tab: Tab = 'vials';
  private pA: Panel; private pB: Panel; private grid: Panel; private fc: Panel; private bank: Panel;
  private foot: HTMLDivElement; private say: HTMLSpanElement;
  private off: () => void; private t = 0; private sig = '';
  constructor(readonly g: Game, readonly R: Ranch, private o: RigOpts = {}) {
    installCSS();
    SpliceRig.current = this;
    const el = this.el = document.createElement('div'); el.className = 'rg-scr';
    const top = document.createElement('div'); top.className = 'rg-top';
    top.append(ico('helix', 34), t16('SPLICE RIG', 'k7-t32'), t16(`${String((g as unknown as { regionName?: string }).regionName ?? 'SETTLEMENT').toUpperCase()} > LAB > SPLICE RIG`, 'bz-sub'));
    top.append(Object.assign(document.createElement('span'), { className: 'sp' }));
    top.append(
      key('FITTING BENCH', () => this.bench(), { icon: 'wrench', tip: () => ({ title: 'FITTING BENCH', desc: 'Fit cyber parts on the mother; INSTALL books them at the Implant Table (30 s on the table, 60 s of rest).' }) }),
      key('BEASTS', () => { void import('./beasts').then(({ openBeasts }) => { this.close(); openBeasts(g); }); }, { icon: 'beast', tip: () => ({ title: 'BEASTS', desc: 'The herd: cards, the work grid and the log.' }) }),
      key('CLOSE  ESC', () => this.close()),
    );
    el.append(top);
    this.pA = panel({ title: 'MOTHER', tone: 'olive', serial: 'VIAL TARGET' });
    this.pB = panel({ title: 'FATHER', tone: 'olive', serial: 'DONOR' });
    const left = document.createElement('div'); left.className = 'rg-colm';
    const mid = document.createElement('div'); mid.className = 'rg-colm';
    this.grid = panel({ title: 'SLOT GRID', tone: 'gun', serial: '11 SLOTS · 2 ALLELES · ODDS PER SLOT', knobs: 2 });
    this.fc = panel({ title: 'FORECAST', tone: 'gun', serial: 'THE LITTER' });
    left.append(this.pA.el, this.fc.el);
    mid.append(this.grid.el);
    const right = document.createElement('div'); right.className = 'rg-colm';
    this.bank = panel({ title: 'GENE BANK', tone: 'steel', serial: 'SEQUENCER' });
    right.append(this.pB.el, this.bank.el);
    el.append(left, mid, right);
    this.foot = document.createElement('div'); this.foot.className = 'rg-foot';
    this.say = t16('', 'bz-sub rg-say');
    el.append(this.foot);
    // the parents: the asked-for pair, else the first two that may breed
    const ad = this.adults();
    this.mother = o.mother ?? ad[0]?.id ?? null;
    this.father = o.father ?? ad.find((b) => b.id !== this.mother)?.id ?? null;
    document.body.append(el); document.body.classList.add('menu7');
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
    if (i >= 0 && vialSame(this.vials[i], v)) { this.vials.splice(i, 1); uiSfx('click', 0.4); this.paint(true); return; }
    if (i >= 0) this.vials.splice(i, 1);
    if (this.vials.length >= this.R.rigSlots()) { uiSfx('error', 0.5); this.note(`The rig holds ${this.R.rigSlots()} vials (more slots on the PATH)`); return; }
    this.vials.push(v); uiSfx('confirm', 0.5); this.paint(true);
  }
  private note(s: string) { this.say.textContent = s; }
  paint(force: boolean) {
    const R = this.R, A = this.beast(this.mother), B = this.beast(this.father);
    const fieldSig = this.tab === 'field' ? R.fauna.targets().map((t) => `${t.species}${t.n}${Math.round(t.dist / 10)}`).join() + R.fauna.tasks.map((t) => t.phase).join() : '';
    const sig = JSON.stringify([this.tab, this.mother, this.father, this.vials, R.bank.vials.length, R.bank.samples.length, R.bank.queue.map((q) => Math.floor(q.t / 4)), A?.stress.v ? Math.round(A.stress.v) : 0, B?.stress.v ? Math.round(B.stress.v) : 0, A?.cooldownUntil, B?.cooldownUntil, A && Math.round(A.needs.food / 5), B && Math.round(B.needs.food / 5), R.rig, fieldSig]);
    if (!force && sig === this.sig) return;
    this.sig = sig;
    // the parents
    for (const [p, b, which] of [[this.pA, A, 'm'], [this.pB, B, 'f']] as [Panel, Beast | null, 'm' | 'f'][]) {
      p.body.replaceChildren();
      const st = document.createElement('div'); st.className = 'rg-step';
      const ad = this.adults(), at = b ? ad.findIndex((x) => x.id === b.id) : -1;
      st.append(key('<', () => this.stepParent(which, -1), { w: 34, h: 24, tip: () => ({ title: 'PREVIOUS', desc: 'The previous tame adult.' }) }), t16(b ? `${which === 'm' ? 'MOTHER' : 'FATHER'} ${at + 1} / ${ad.length}` : 'NO BEAST', 'nm bz-sub'), key('>', () => this.stepParent(which, 1), { w: 34, h: 24, tip: () => ({ title: 'NEXT', desc: 'The next tame adult.' }) }));
      p.body.append(st);
      if (b) p.body.append(beastCard(R, b, { pic: 64, w: 268, house: false }));
      else p.body.append(t16('Two tame adults are needed. Catch beasts with a Cage Trap and tame them in a pen.', 'bz-empty'));
    }
    const opts = R.spliceOpts(this.vials), f = A && B ? forecast(A.genome, B.genome, opts) : null;
    this.paintGrid(A, B, f);
    this.paintForecast(A, B, f, opts);
    this.paintBank();
    // foot
    this.foot.replaceChildren();
    const why = A && B ? canBreed(A, B, R.now) : 'Pick two beasts';
    const booked = !!R.rig && R.rig.mother === this.mother && R.rig.father === this.father;
    const pair = key(booked ? 'PAIRING BOOKED' : 'PAIR IN THE BREEDING PEN', () => this.pair(), { tone: 'brass', lamp: 'green', icon: 'heart', h: 34, tip: () => ({ title: 'PAIR IN THE BREEDING PEN', desc: 'The two walk to the Breeding Pen; with 2 fodder in its trough they conceive there, the loaded vials taken from the stores at the mating.', status: why ? [why, 'warn'] : booked ? ['Booked', 'ok'] : ['Ready', 'ok'] }) });
    pair.setOn(booked); if (why) pair.setDisabled(true);
    const sa = key('SAMPLE MOTHER', () => { if (A) this.note(R.sample(A.id) ?? `${A.name} walks to the Sampler`); }, { icon: 'flask', tip: () => ({ title: 'SAMPLE THE MOTHER', desc: '10 s at the Sampler and +10 stress: one tissue sample showing her alleles.' }) });
    const sb = key('SAMPLE FATHER', () => { if (B) this.note(R.sample(B.id) ?? `${B.name} walks to the Sampler`); }, { icon: 'flask', tip: () => ({ title: 'SAMPLE THE FATHER', desc: '10 s at the Sampler and +10 stress: one tissue sample showing his alleles.' }) });
    this.foot.append(sa, pair, sb, this.say);
  }
  // ------------------------------------------------------------------------------------------ the slot grid
  private paintGrid(A: Beast | null, B: Beast | null, f: ReturnType<typeof forecast> | null) {
    const R = this.R, G = this.grid.body; G.replaceChildren();
    const rows = document.createElement('div'); rows.className = 'rg-rows';
    const hd = document.createElement('div'); hd.className = 'rg-hd';
    for (const h of ['SLOT', 'MOTHER', 'FATHER', 'VIAL']) hd.append(t16(h, 'bz-sub'));
    const oh = t16('', 'bz-sub'); hd.append(oh); fitWords(oh, ['OFFSPRING ODDS', 'ODDS']);
    rows.append(hd);
    for (const s of SLOTS) {
      const v = this.vials.find((x) => x.slot === s);
      const row = document.createElement('div'); row.className = 'rg-row' + (v ? ' vial' : '');
      const plate = document.createElement('div'); plate.className = 'rg-plate'; plate.append(t16(SLOT_NAME[s]));
      bindTip(plate, () => ({ title: SLOT_NAME[s], sub: 'GENOME SLOT · 2 ALLELES', desc: SLOT_TIP[s], rows: [['Mother shows', A ? alleleLabel(s, shown(A.genome.slots[s])) : '-'], ['Father shows', B ? alleleLabel(s, shown(B.genome.slots[s])) : '-']] }));
      row.append(plate, this.allele(A, s), this.allele(B, s));
      // the vial socket
      const vs = document.createElement('div'); vs.className = 'rg-vs';
      const have = R.bank.vials.filter((x) => x.slot === s);
      const sk = kslot(40, { tone: v ? 'brass' : 'gun', n: SLOT_ABBR[s], onClick: () => { if (v) this.load(v); else if (have.length) this.load(have[0]); else { uiSfx('error', 0.4); this.note(`No ${SLOT_NAME[s].toLowerCase()} vial in the bank: sequence a sample (GENE BANK, SAMPLES)`); } } });
      sk.set({ icon: v || have.length ? vialIcon(26) as HTMLImageElement : null, count: v ? '' : have.length ? have.length : '', state: v ? 3 : have.length ? 1 : 0 });
      bindTip(sk.el, () => (v ? vialTip(R, v, true) : have.length ? { ...vialTip(R, have[0], false), sub: `${have.length} IN THE BANK · ${vialLabel(have[0]).toUpperCase()}` } : { title: `${SLOT_NAME[s]} VIAL`, desc: 'Empty. Sequence a tissue sample\'s slot at the Sequencer to make one.', status: ['No vial for this slot', 'info'] }));
      vs.append(sk.el); row.append(vs);
      // the odds
      const so = f?.slots.find((x) => x.slot === s) ?? null;
      const od = document.createElement('div');
      if (so) {
        const bars = document.createElement('div'); bars.className = 'rg-bars';
        so.out.forEach((e) => {
          const b = document.createElement('div'); b.className = 'rg-bar'; b.style.flex = String(Math.max(0.03, e.p)); b.style.backgroundColor = e.allele.v === 'rump' || e.allele.v === 'arms' ? '#e0b060' : swatch(e.allele.sp);
          // the label the bar has room for: the allele and its share, the share alone, or nothing (the tooltip has all)
          const sp = document.createElement('span'); b.append(sp); bars.append(b);
          const pc = `${Math.round(e.p * 100)}%`;
          fitWords(sp, e.p >= 0.05 ? [`${alleleLabel(s, e.allele)} ${pc}`, `${short(alleleLabel(s, e.allele))} ${pc}`, pc, ''] : [''], b);
        });
        bindTip(bars, () => ({ title: `${SLOT_NAME[s]}: THE LITTER'S ODDS`, desc: so.spliceP ? `A vial is loaded: it lands at ${Math.round(so.spliceP * 100)}%, else the mother passes one of her own.` : 'One allele from each parent, at random; the dominant one shows. 4% mutation per slot.', rows: so.out.map((e) => [alleleLabel(s, e.allele), `${Math.round(e.p * 100)}%`] as [string, string]) }));
        od.append(bars);
      }
      row.append(od);
      rows.append(row);
    }
    G.append(rows);
    if (f && !f.exact) G.append(t16('(sampled odds: too many combinations to count exactly)', 'bz-sub'));
  }
  /** a parent's allele tile: the shown allele on its species' swatch, what it hides, its ability gene */
  private allele(b: Beast | null, s: Slot): HTMLDivElement {
    const el = document.createElement('div'); el.className = 'rg-al';
    if (!b) { el.append(t16('-', 'bz-sub')); return el; }
    const a = shown(b.genome.slots[s]), h = hidden(b.genome.slots[s]);
    el.style.setProperty('--sw', swatch(a.sp));
    el.append(t16(alleleLabel(s, a)));
    const hl = alleleLabel(s, h);
    const sub = document.createElement('span'); sub.className = 'h'; sub.textContent = hl !== alleleLabel(s, a) ? `hides ${hl}` : a.sp1 ? 'spliced' : `${Math.round(a.dom * 100)}% dom`;
    el.append(sub);
    const ab = abilityOfTag(abilityTag(s, a));
    if (ab) { const d = document.createElement('i'); d.className = 'ab'; el.append(d); }
    bindTip(el, () => {
      const tags = SPECIES_GENES[a.sp]?.tags?.[s] ?? [];
      return { title: alleleLabel(s, a).toUpperCase(), sub: `${b.name.toUpperCase()} · ${SLOT_NAME[s]}`, desc: `Shows: ${alleleLabel(s, a)} (${speciesName(a.sp)}).${hl !== alleleLabel(s, a) ? ` Carries ${hl} hidden (a Carrier Test on the PATH reads it).` : ''}`, rows: [['Dominance', `${Math.round(a.dom * 100)}%`], ['Body tags', tags.join(', ') || 'none'], ...(ab ? [['Ability gene', ab.name] as [string, string]] : []), ...(a.sp1 ? [['Spliced', 'yes'] as [string, string]] : [])] };
    });
    return el;
  }
  // ------------------------------------------------------------------------------------------ the forecast
  private paintForecast(A: Beast | null, B: Beast | null, f: ReturnType<typeof forecast> | null, opts: ReturnType<Ranch['spliceOpts']>) {
    const R = this.R, F = this.fc.body; F.replaceChildren();
    if (!(A && B && f)) { F.append(t16('Pick a mother and a father.', 'bz-sub')); return; }
    const kid = document.createElement('div'); kid.className = 'rg-kid';
    const g = likely(f.slots, A.genome.seed ^ B.genome.seed), arch = archetypeOf(g);
    const well = document.createElement('div'); well.className = 'bz-well';
    try { well.append(portrait(designOf(g), 'likely|' + JSON.stringify(f.slots.map((x) => x.out[0]?.key)), 62)); } catch { /* no sculpt */ }
    const stamp = document.createElement('span'); stamp.className = 'bz-stamp'; stamp.textContent = arch ? arch.name.toUpperCase() : 'CROSSBRED'; well.append(stamp);
    house(well, { tone: 'dark', well: true, pad: 6 });
    bindTip(well, () => ({ title: 'MOST LIKELY OFFSPRING', sub: arch ? `ARCHETYPE · ${arch.name.toUpperCase()}` : 'A NEW COMBINATION', desc: arch ? `${arch.name}: ${JOB[arch.job].does}. Rogue: ${arch.rogue}. Overjoyed: ${arch.joy}.` : 'Each slot\'s most likely allele, sculpted. New combinations become lineages in the family tree.' }));
    const kv = document.createElement('div'); kv.className = 'rg-kv';
    const odds = spliceOdds(opts);
    const nv = this.vials.length, vl = t16('', 'bz-sub');
    kv.append(t16(arch ? arch.name.toUpperCase() : 'CROSSBRED', ''), vl);
    fitWords(vl, nv ? [`${nv} VIAL${nv > 1 ? 'S' : ''} · ${Math.round(odds * 100)}% EACH`, `${nv} VIAL${nv > 1 ? 'S' : ''} · ${Math.round(odds * 100)}%`] : ['NO VIALS: A PLAIN CROSSOVER', 'NO VIALS'], kv);
    // sized to the forecast's narrow column (label 44 + gaps + value): it must not run past the panel at 720p
    const sm = meter('ODDS', this.vials.length ? odds : 0, { w: 84, segs: 7, col: 'teal', value: this.vials.length ? `${Math.round(odds * 100)}%` : '-' });
    bindTip(sm.el, () => ({ title: 'SPLICE ODDS', desc: 'Each loaded vial lands at this chance; a failure uses the vial and inheritance runs normally.', rows: [['Base', '70%'], ['Gene Lab', opts.geneLab ? '+10%' : 'none (build one)'], ['Lab nodes', `+${(opts.labNodes ?? 0) * 10}%`]] }));
    kv.append(sm.el);
    const why = canBreed(A, B, R.now);
    if (why) kv.append(t16(`NOT NOW: ${why.toUpperCase()}`));
    kid.append(well, kv); F.append(kid);
    // one line (the forecast has to fit under the mother's card at 720p)
    if (!why) { const w = document.createElement('div'); w.className = 'rg-when'; const t = t16('', 'bz-sub'); w.append(t); F.append(w); fitWords(t, [`BORN IN ${fmt(AGE.gestation * 0.8)} · ADULT AT ${fmt(AGE.grow)}`, `BORN ${fmt(AGE.gestation * 0.8)} · ADULT ${fmt(AGE.grow)}`, `BORN ${fmt(AGE.gestation * 0.8)}`], w); }
    const jobs = document.createElement('div'); jobs.className = 'rg-jobs';
    jobs.append(t16('PREDICTED JOB', 'bz-sub'));
    f.jobs.slice(0, 3).forEach((j, i) => {
      const r = document.createElement('div'); r.className = 'rg-job';
      r.append(j.job ? ico(JOB_ICON[j.job], 16) : ico('lock', 16), t16(j.job ? JOB[j.job].name : 'NO JOB'));
      const bar = document.createElement('div'); bar.className = 'rg-jb'; const fill = document.createElement('i'); if (i === 0) fill.className = 'top'; fill.style.width = `calc(${Math.round(j.p * 100)}% - 2px)`; bar.append(fill);
      r.append(bar, t16(`${Math.round(j.p * 100)}%`));
      bindTip(r, () => ({ title: j.job ? JOB[j.job].name : 'NO JOB', sub: `${Math.round(j.p * 100)}% OF THE LITTER`, desc: j.job ? `${JOB[j.job].does}. Needs N${JOB[j.job].tier}.` : 'No job its body allows: a pet, or breed it on.' }));
      jobs.append(r);
    });
    F.append(jobs);
  }
  // ------------------------------------------------------------------------------------------ the gene bank
  private paintBank() {
    const R = this.R, P = this.bank.body; P.replaceChildren();
    const tabs = document.createElement('div'); tabs.className = 'rg-tabs';
    const tab = (id: Tab, label: string, icon: string, n: number, tip: string) => { const k = key(label, () => { this.tab = id; this.paint(true); }, { icon, w: Math.max(84, 36 + label.length * 10), h: 28, tip: () => ({ title: `${label} · ${n}`, desc: tip }) }); k.setOn(this.tab === id); tabs.append(k); };
    tab('vials', 'VIALS', 'flask', R.bank.vials.length, 'The sequenced gene vials: click one to load it into the rig.');
    tab('samples', 'TISSUE', 'helix', R.bank.samples.length, 'Tissue samples: queue a slot (or a bird\'s or bug\'s gene) at the Sequencer.');
    tab('field', 'FIELD', 'swarm', R.fauna.targets().length, 'Birds, swarms and giant bugs near the pod: their genes splice too.');
    P.append(tabs);
    if (this.tab === 'vials') {
      const n = R.rigSlots(), lamps = document.createElement('div'); lamps.className = 'rg-lamps';
      lamps.append(t16('RIG', 'bz-sub')); for (let i = 0; i < n; i++) { const l = document.createElement('i'); if (i < this.vials.length) l.className = 'on'; lamps.append(l); }
      lamps.append(t16(`${this.vials.length} / ${n} LOADED`, 'bz-sub'));
      bindTip(lamps, () => ({ title: 'RIG SLOTS', desc: 'The rig holds 2 vials, 3 and 4 on the PATH, 6 after two hours.', rows: [['Loaded', this.vials.length], ['Slots', n]] }));
      P.append(lamps);
      if (!R.bank.vials.length) { P.append(t16('No vials yet: sequence a sample (SAMPLES).', 'bz-sub')); return; }
      // identical vials stack in one socket
      const stacks: { v: Vial; n: number }[] = [];
      for (const v of R.bank.vials) { const s = stacks.find((x) => vialSame(x.v, v)); if (s) s.n++; else stacks.push({ v, n: 1 }); }
      const grid = document.createElement('div'); grid.className = 'rg-vgrid';
      for (const { v, n: cnt } of stacks) {
        const on = this.vials.some((x) => vialSame(x, v));
        const sk = kslot(46, { tone: on ? 'brass' : 'steel', n: SLOT_ABBR[v.slot], onClick: () => this.load(v) });
        sk.set({ icon: vialIcon(30) as HTMLImageElement, count: cnt > 1 ? cnt : '', state: on ? 3 : 1 });
        bindTip(sk.el, () => vialTip(R, v, on));
        grid.append(sk.el);
      }
      P.append(grid);
      return;
    }
    if (this.tab === 'samples') {
      const sl = document.createElement('div'); sl.className = 'rg-list';
      if (!R.bank.samples.length) sl.append(t16('No tissue samples: SAMPLE a beast at the Sampler, harvest a carcass, or bring in a bird or a bug (FIELD).', 'bz-empty'));
      R.bank.samples.forEach((s, i) => {
        const it = document.createElement('div'); it.className = 'rg-it';
        it.append(ico(s.fauna ? (s.fauna.kind === 'bird' ? 'i:egg' : 'swarm') : 'helix', 24));
        const tt = document.createElement('div'); tt.className = 't'; tt.append(t16(sampleLabel(s)), t16(s.fauna ? `${s.fauna.kind.toUpperCase()} · ${s.fauna.genes.length} GENES` : s.from ? 'LIVE SAMPLE' : 'CARCASS', 'bz-sub')); it.append(tt);
        const sel = document.createElement('select'); sel.className = 'rg-sel';
        if (s.fauna) { for (const sl2 of SLOTS) for (const gn of genesFor(s, sl2)) { const o = document.createElement('option'); o.value = `${sl2}|${gn}`; o.textContent = FAUNA_GENES[gn].name; sel.append(o); } }
        else for (const sl2 of SLOTS) { if (!R.vialOf(s, sl2)) continue; const o = document.createElement('option'); o.value = sl2; o.textContent = SLOT_NAME[sl2]; sel.append(o); }
        sel.addEventListener('pointerdown', (e) => e.stopPropagation());
        it.append(sel, key('SEQ', () => {
          const [slv, gene] = sel.value.split('|') as [Slot, string | undefined];
          const why = R.sequence(i, slv, gene);
          if (why) { uiSfx('error', 0.5); this.note(why); } else { uiSfx('confirm', 0.5); this.note(`Queued: ${gene ? geneLabel(gene) : SLOT_NAME[slv]} of ${sampleLabel(s)} (40 s)`); }
          this.paint(true);
        }, { w: 48, tip: () => ({ title: 'SEQUENCE', desc: 'The Sequencer reads the chosen slot (or gene) of this sample into a gene vial: 40 s and a reagent.' }) }));
        bindTip(tt, () => ({ title: sampleLabel(s).toUpperCase(), sub: s.fauna ? `A ${s.fauna.kind.toUpperCase()}'S TISSUE` : s.from ? 'FROM A LIVING BEAST' : 'FROM A CARCASS', desc: s.fauna ? 'Its genes are sequenced onto the bestiary donor that grows the part the same way; an ability gene rides on the allele.' : 'A slot read from it makes a vial of the allele it shows.', rows: s.fauna ? s.fauna.genes.map((gn) => [FAUNA_GENES[gn]?.name ?? gn, `${SLOT_NAME[FAUNA_GENES[gn]?.vial.slot ?? 'head']}${FAUNA_GENES[gn]?.vial.ab ? ` + ${abilityOfTag(FAUNA_GENES[gn].vial.ab)?.name ?? ''}` : ''}`] as [string, string]) : [] }));
        sl.append(it);
      });
      P.append(sl);
      if (R.bank.queue.length) {
        P.append(t16('SEQUENCER QUEUE', 'bz-sub'));
        for (const q of R.bank.queue) { const m = meter(q.gene ? (FAUNA_GENES[q.gene]?.name ?? q.gene).toUpperCase() : SLOT_NAME[q.slot], Math.min(1, q.t / 40), { w: 150, segs: 10, col: 'teal', value: `${Math.round(q.t)}/40 S` }); P.append(m.el); }
      }
      return;
    }
    // the field: birds, swarms and giant bugs seen near the pod
    const fl = document.createElement('div'); fl.className = 'rg-list';
    const tg = R.fauna.targets();
    if (!tg.length) fl.append(t16('No birds or bugs seen near the pod. Survey further, or wait for dusk (the glimmerflies rise).', 'bz-empty'));
    for (const t of tg.slice(0, 8)) {
      const it = document.createElement('div'); it.className = 'rg-it';
      it.append(ico(t.kind === 'bird' ? 'i:egg' : t.kind === 'swarm' ? 'swarm' : 'beast', 24));
      const tt = document.createElement('div'); tt.className = 't';
      tt.append(t16(t.name.toUpperCase()), t16(`${t.kind === 'bird' ? `FLOCK OF ${t.n}` : t.kind === 'swarm' ? `SWARM OF ${t.n}` : `GIANT · ${t.len.toFixed(1)} M`} · ${Math.round(t.dist)} M`, 'bz-sub'));
      const gch = document.createElement('div'); gch.className = 'rg-gch';
      for (const gn of t.genes) { const fg = FAUNA_GENES[gn]; if (!fg) continue; gch.append(chip(fg.name.toUpperCase(), { cls: fg.vial.ab ? 'n' : '', tip: () => ({ title: fg.name.toUpperCase(), sub: `${SLOT_NAME[fg.vial.slot]} GENE`, desc: `Sequenced onto a ${speciesName(fg.vial.sp)}'s ${SLOT_NAME[fg.vial.slot].toLowerCase()}.`, rows: fg.vial.ab ? [['Ability gene', abilityOfTag(fg.vial.ab)?.name ?? fg.vial.ab]] : [] }) })); }
      tt.append(gch); it.append(tt);
      const busy = R.fauna.tasks.find((x) => x.species === t.species);
      if (t.kind === 'giant') {
        const c = chip(t.trap ? 'CAGE TRAP' : 'TOO BIG', { cls: t.trap ? 'ok' : 'warn', icon: t.trap ? 'lock' : 'danger', tip: () => fieldTip(t) });
        it.append(c);
      } else {
        const k = key(busy ? busy.phase.toUpperCase() : t.kind === 'bird' ? 'NET' : 'JAR', () => { const why = R.fauna.net(t); if (why) { uiSfx('error', 0.5); this.note(why); } else { this.note(`A drone goes out for the ${t.name}`); } this.paint(true); }, { w: 76, icon: 'drone', tip: () => fieldTip(t) });
        if (busy) { k.setOn(true); k.setDisabled(true); }
        it.append(k);
      }
      bindTip(tt, () => fieldTip(t));
      fl.append(it);
    }
    P.append(fl);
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
    this.off?.(); SpliceRig.current = null; document.body.classList.remove('menu7');
    uiSfx('swishOut', 0.5);
    const done = () => this.el.remove();
    if (this.o.close) void this.o.close(done); else done();
    this.g.emit('screen-close', { id: 'lab' });
  }
}
function fieldTip(t: FieldTarget): TipContent {
  const genes = t.genes.map((g) => [FAUNA_GENES[g]?.name ?? g, geneLabel(g).includes('+') ? geneLabel(g).split(' + ')[1] : SLOT_NAME[FAUNA_GENES[g]?.vial.slot ?? 'head']] as [string, string]);
  if (t.kind === 'giant') return { title: t.name.toUpperCase(), sub: `GIANT · ${t.len.toFixed(1)} M LONG`, desc: t.trap ? `Bait a Cage Trap within 14 m of it: it walks in for the fodder and the door shuts (the trap holds a body up to ${TRAP_MAX_LEN} m).` : `Too long for the Cage Trap (up to ${TRAP_MAX_LEN} m): the Sedative Dart on the PATH takes the large ones.`, rows: genes, status: t.trap ? ['Cage Trap size', 'ok'] : ['Too big for the trap', 'warn'] };
  return { title: t.name.toUpperCase(), sub: `${t.kind === 'bird' ? 'BIRD' : 'SWARM BUG'} · ${Math.round(t.dist)} M FROM THE POD`, desc: `A drone flies out with its ${t.kind === 'bird' ? 'net' : 'net and a specimen jar'}, takes one ${t.kind === 'bird' ? 'bird of the flock' : 'bug of the swarm'} and flies it home: the lab draws 3 tissue samples from it.`, rows: genes };
}
/** "Lancehorn", "fleece coat", "extra arms" with the donor; a fauna vial names its ability */
export function vialLabel(v: Vial): string {
  const base = v.slot === 'organ' || v.slot === 'extra' ? `${alleleLabel(v.slot, { sp: v.sp, dom: 1, v: v.v, n: v.n } as Allele)} (${speciesName(v.sp)})` : speciesName(v.sp);
  const ab = v.ab ? abilityOfTag(v.ab) : null;
  return ab ? `${base} + ${ab.name}` : base;
}
const sampleLabel = (s: Sample) => (s.fauna ? `${s.name} specimen` : s.from ? `${s.name} (${speciesName(s.sp)})` : `${speciesName(s.sp)} carcass`);
/** a genome of each slot's most likely outcome (the forecast's sculpt) */
export function likely(slots: ReturnType<typeof forecast>['slots'], seed: number): Genome {
  const g = { seed: seed >>> 0, slots: {} as Genome['slots'] };
  for (const so of slots) { const a = so.out[0].allele; g.slots[so.slot] = [{ ...a }, { ...a }]; }
  return g;
}
/** the Splice Lab: the 3D scene (scenes/lab.ts) over the running game; `console` (or no engine) opens this table */
export async function openRig(game: Game, o: RigOpts & { console?: boolean } = {}): Promise<SpliceRig | import('../../scenes/lab').SpliceLab | null> {
  if (SpliceRig.current) return SpliceRig.current;
  const R = ranchOf(game); if (!R) { await o.close?.(() => undefined); return null; }
  if (!o.console) { const { openLab } = await import('../../scenes/lab'); const L = openLab(game, o); if (L) return L; }
  return new SpliceRig(game, R, o);
}
