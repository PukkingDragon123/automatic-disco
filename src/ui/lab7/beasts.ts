// THE BEASTS SCREEN (the dock's BEASTS slot, V9 2.4-2.5): the colony's herd. Left, the roster as beast cards (needs,
// the rogue meter with its ticks, job and implants; SAMPLE sends one to the Sampler, FIND looks at it). Right, the WORK
// GRID: a row per beast, a column per job, a checkbox where its body and tier allow the job (the auto-assigned best job
// is ticked to begin with); an opt-in PRIORITIES toggle turns the boxes into 1-4 buttons (1 first) and the beast works
// its jobs in that order, as many as its neural tier allows. Under it, the herd's log. Also the card over a single
// selected beast in the world (bottom left, live).
import type { Game } from '../../game/game';
import type { Ranch } from '../../beasts/ranch';
import { ranchOf } from '../../beasts/ranch';
import type { Beast } from '../../beasts/beast';
import { scores, tier } from '../../beasts/beast';
import { JOBS, JOB, jobSlots, type JobId } from '../../beasts/jobs';
import { panel, type Panel } from '../kit/panel';
import { uiSfx } from '../kit/sound';
import { onFrame } from '../kit/juice';
import { beastCard, cardCSS } from './cards';

const CSS = `
.bz-scr { position: fixed; inset: 0; z-index: 60; display: grid; grid-template-columns: minmax(340px, 400px) 1fr; grid-template-rows: auto 1fr; gap: 10px; padding: 14px; background: radial-gradient(ellipse at 50% 30%, rgba(30,34,28,.92), rgba(8,9,8,.97)); }
.bz-top { grid-column: 1 / -1; display: flex; align-items: center; gap: 16px; }
.bz-top .x { margin-left: auto; }
.bz-col { display: flex; flex-direction: column; gap: 8px; min-height: 0; }
.bz-scroll { overflow-y: auto; display: flex; flex-direction: column; gap: 8px; padding-right: 4px; min-height: 0; }
.bz-grid { border-collapse: separate; border-spacing: 2px; }
.bz-grid th { padding: 2px 4px; vertical-align: bottom; }
.bz-grid th span { display: inline-block; writing-mode: vertical-rl; transform: rotate(180deg); }
.bz-grid td { text-align: center; }
.bz-grid td.nm { text-align: left; padding-right: 10px; }
.bz-cb { width: 26px; height: 26px; padding: 0; font: 16px 'Alagard', monospace; color: #1a1408; background: #1a1c18; border: 2px solid #08090c; box-shadow: inset 0 0 0 1px #4a4a3e; cursor: pointer; }
.bz-cb.on { background: #9fe08a; box-shadow: inset 0 0 0 1px #d8ffc0, inset 0 -3px 0 #4a8a3a; }
.bz-cb.on::after { content: 'X'; }
.bz-cb.p { color: #1a1408; background: #ffc560; box-shadow: inset 0 0 0 1px #ffe7a8, inset 0 -3px 0 #a87a20; }
.bz-cb.no { background: repeating-linear-gradient(45deg, #2a2420 0 3px, #1a1614 3px 6px); cursor: not-allowed; opacity: .6; }
.bz-log { display: flex; flex-direction: column; gap: 2px; max-height: 180px; overflow-y: auto; }
.bz-sel { position: fixed; left: 12px; bottom: 120px; z-index: 30; pointer-events: auto; }
.bz-empty { padding: 20px; max-width: 360px; white-space: normal !important; }
`;
let css = false;
function installCSS() { cardCSS(); if (css) return; css = true; const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); }
const t16 = (text: string, cls = '') => { const e = document.createElement('span'); e.className = 'k7-t16 ' + cls; e.textContent = text; return e; };

export class BeastsScreen {
  static current: BeastsScreen | null = null;
  readonly el: HTMLDivElement;
  private roster: Panel; private work: Panel; private logP: Panel;
  private sel: number | null = null;
  private prioMode = false;
  private off: () => void;
  private t = 0;
  private wasPaused = false;
  constructor(readonly g: Game, readonly R: Ranch, private onClose?: (after: () => void) => Promise<void> | void) {
    installCSS();
    BeastsScreen.current = this;
    const el = this.el = document.createElement('div'); el.className = 'bz-scr';
    const top = document.createElement('div'); top.className = 'bz-top';
    top.append(t16('BEASTS', 'k7-t32'), t16(`${String((g as unknown as { regionName?: string }).regionName ?? 'SETTLEMENT').toUpperCase()} > BEASTS`, 'bz-sub'));
    const lin = document.createElement('button'); lin.className = 'bz-btn x'; lin.textContent = 'LINEAGES';
    lin.title = 'The family tree on its RANCH LINEAGES page: who was bred from whom';
    lin.onclick = () => { const open = (g.opts.hooks as { openTree?: (g: Game) => void } | undefined)?.openTree; if (!open) return; this.close(); void import('../tree').then(({ TREE_WANT }) => { TREE_WANT.ranch = true; open(g); }); };
    const x = document.createElement('button'); x.className = 'bz-btn x'; x.textContent = 'CLOSE  ESC'; x.onclick = () => this.close(); top.append(lin, x);
    el.append(top);
    const left = document.createElement('div'); left.className = 'bz-col';
    this.roster = panel({ title: 'THE HERD', tone: 'olive', serial: 'B-07' }); this.roster.el.style.minHeight = '0'; this.roster.el.style.flex = '1';
    this.roster.body.classList.add('bz-scroll');
    left.append(this.roster.el);
    const right = document.createElement('div'); right.className = 'bz-col';
    this.work = panel({ title: 'WORK GRID', tone: 'gun', serial: 'JOBS' });
    this.logP = panel({ title: 'LOG', tone: 'gun' });
    right.append(this.work.el, this.logP.el);
    el.append(left, right);
    document.body.append(el);
    this.wasPaused = !!(g as unknown as { paused?: boolean }).paused;
    addEventListener('keydown', this.onKey, true);
    this.paint();
    this.off = onFrame((dt) => { if (!el.isConnected) return false; this.t += dt; if (this.t > 0.5) { this.t = 0; this.paint(); } return true; }) as unknown as () => void;
    uiSfx('swishIn', 0.6);
    g.emit('screen-open', { id: 'beasts' });
  }
  private onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); } };
  /** the beasts in the order the screen lists them: tame grown workers first, then the young, then the caught */
  list(): Beast[] { return this.R.all().slice().sort((a, b) => Number(b.tamed) - Number(a.tamed) || b.age - a.age); }
  paint() {
    const R = this.R, list = this.list();
    if (this.sel === null && list.length) this.sel = list[0].id;
    // roster
    const sc = this.roster.body.scrollTop;
    this.roster.body.replaceChildren();
    if (!list.length) { const e = t16('No beasts yet. Build a Cage Trap, bait it with 2 fodder and wait: the drone leads what it catches to a pen.', 'bz-empty'); this.roster.body.append(e); }
    for (const b of list) {
      const c = beastCard(R, b, { acts: true, sel: b.id === this.sel });
      c.onclick = () => { this.sel = b.id; uiSfx('click', 0.4); this.paint(); };
      this.roster.body.append(c);
    }
    this.roster.body.scrollTop = sc;
    this.paintGrid(list);
    // log
    this.logP.body.replaceChildren();
    const lg = document.createElement('div'); lg.className = 'bz-log';
    for (const l of R.log.slice(0, 12)) lg.append(t16(`${fmtT(l.t)}  ${l.text}`, 'bz-sub'));
    if (!R.log.length) lg.append(t16('Nothing yet.', 'bz-sub'));
    this.logP.body.append(lg);
  }
  private paintGrid(list: Beast[]) {
    const W = this.work.body; W.replaceChildren();
    const bar = document.createElement('div'); bar.style.display = 'flex'; bar.style.gap = '10px'; bar.style.alignItems = 'center'; bar.style.marginBottom = '6px';
    const tg = document.createElement('button'); tg.className = 'bz-btn' + (this.prioMode ? ' on' : ''); tg.textContent = this.prioMode ? 'PRIORITIES 1-4: ON' : 'PRIORITIES 1-4: OFF';
    tg.onclick = () => { this.prioMode = !this.prioMode; uiSfx('click', 0.5); this.paint(); };
    bar.append(tg, t16(this.prioMode ? 'Click a box: 1 first ... 4 last, then off. A beast works as many as its tier allows.' : 'Tick the jobs each beast may do. The best one is picked for it to begin with.', 'bz-sub'));
    W.append(bar);
    const tb = document.createElement('table'); tb.className = 'bz-grid';
    const hr = document.createElement('tr'); hr.append(document.createElement('th'));
    for (const j of JOBS) { const th = document.createElement('th'); th.append(t16(JOB[j].name)); th.title = `${JOB[j].name}: ${JOB[j].does} (N${JOB[j].tier})`; hr.append(th); }
    hr.append(Object.assign(document.createElement('th'), { innerHTML: '' }));
    tb.append(hr);
    for (const b of list) {
      const tr = document.createElement('tr');
      const nm = document.createElement('td'); nm.className = 'nm'; nm.append(t16(b.name.toUpperCase()), t16(` N${tier(b)}`, 'bz-sub')); tr.append(nm);
      const sc = scores(b), t = tier(b), pr = this.R.prio.get(b.id) ?? {};
      for (const j of JOBS) {
        const td = document.createElement('td'), cb = document.createElement('button');
        const ok = b.tamed && sc[j] >= 1 && JOB[j].tier <= t;
        const on = b.jobs.includes(j);
        cb.className = 'bz-cb' + (!ok ? ' no' : this.prioMode ? (pr[j] ? ' p' : '') : on ? ' on' : '');
        if (this.prioMode && ok && pr[j]) cb.textContent = String(pr[j]);
        cb.title = !b.tamed ? 'Not tame yet' : sc[j] < 1 ? `Its body is not built for ${JOB[j].name} (score ${sc[j].toFixed(1)})` : JOB[j].tier > t ? `Needs an N${JOB[j].tier} implant` : `${JOB[j].name}: ${JOB[j].does} (score ${sc[j].toFixed(1)})`;
        cb.onclick = () => {
          if (!ok) { uiSfx('error', 0.4); return; }
          if (this.prioMode) { const p = ((pr[j] ?? 0) + 1) % 5; this.R.setPrio(b, j as JobId, p); }
          else { import('../../beasts/beast').then(({ setJob }) => { setJob(b, j as JobId, !on); this.paint(); }); }
          uiSfx('click', 0.5); this.paint();
        };
        td.append(cb); tr.append(td);
      }
      const slots = document.createElement('td'); slots.append(t16(`${b.jobs.length}/${jobSlots(t)}`, 'bz-sub')); tr.append(slots);
      tb.append(tr);
    }
    W.append(tb);
  }
  close() {
    if (!this.el.isConnected) return;
    removeEventListener('keydown', this.onKey, true);
    this.off?.();
    BeastsScreen.current = null;
    uiSfx('swishOut', 0.5);
    const done = () => this.el.remove();
    if (this.onClose) void this.onClose(done); else done();
    this.g.emit('screen-close', { id: 'beasts' });
  }
}
const fmtT = (s: number) => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${h}:${String(m).padStart(2, '0')}`; };

/** the dock's BEASTS slot opens the screen (locked until the PATH grants dock:beasts); the card over a selected beast */
export function installBeastsUI(game: Game) {
  const G = game as unknown as { dock?: { register(id: string, open: (ctx: { close(after?: () => void): Promise<void> }) => void | Promise<void>, o?: { transition?: string }): void }; unlocks?: { has(f: string): boolean } };
  let hooked: unknown = null, tries = 0;
  const hook = () => {
    const d = G.dock ?? (window as unknown as { __dock?: typeof G.dock }).__dock ?? null;
    if (!d || d === hooked) return;
    hooked = d;
    d.register('beasts', (ctx) => {
      if (!(G.unlocks?.has('dock:beasts') ?? true)) { uiSfx('error', 0.5); void ctx.close(); return; }
      const R = ranchOf(game); if (!R) { void ctx.close(); return; }
      new BeastsScreen(game, R, (after) => ctx.close(after));
    }, { transition: 'dissolve' });
  };
  onFrame(() => { hook(); return !hooked && ++tries < 600; });
  // the selected beast's card
  let card: HTMLDivElement | null = null, t = 0, last = '';
  onFrame((dt) => {
    t += dt; if (t < 0.3) return true; t = 0;
    const R = ranchOf(game); if (!R) return true;
    const sel = game.sel.length === 1 ? R.of(game.sel[0]) : null;
    if (!sel || BeastsScreen.current) { card?.remove(); card = null; last = ''; return true; }
    cardCSS();
    const n = beastCard(R, sel.b, { pic: 72 });
    n.classList.add('bz-sel');
    const sig = n.innerText;
    if (sig === last && card?.isConnected) return true;
    last = sig; card?.remove(); card = n; document.body.append(n);
    return true;
  });
}
export function openBeasts(game: Game) { const R = ranchOf(game); return R ? new BeastsScreen(game, R) : null; }
