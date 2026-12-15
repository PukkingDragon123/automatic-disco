// THE BEASTS SCREEN (the dock's BEASTS slot, V9 2.4-2.5): the colony's herd, in kit housings.
//   THE HERD (left)  the roster as beast cards (ui/lab7/cards.ts: portrait well, life bar, icon chips, the four needs,
//                    the rogue meter with its ticks; SAMPLE sends one to the Sampler, FIND looks at it); click selects.
//   WORK GRID        a row per beast (its portrait, name, tier), a column per job (the job's icon, name and tier on the
//                    column head); each cell is a lit key where its body and tier allow the job, with the body's score
//                    for it as pips under the key; a hatched, padlocked cell says why not. The auto-assigned best job is
//                    lit to begin with. The PRIORITIES 1-4 key turns the cells into 1-4 counters (1 first): the beast
//                    works its jobs in that order, as many as its neural tier allows (the JOBS column's pips).
//   THE LOG          the herd's recent events with their icons and times.
// Every head, cell, pip and key has a tooltip with the numbers. Also the card over a single selected beast in the world
// (bottom left, live).
import type { Game } from '../../game/game';
import type { Ranch } from '../../beasts/ranch';
import { ranchOf } from '../../beasts/ranch';
import type { Beast } from '../../beasts/beast';
import { scores, tier } from '../../beasts/beast';
import { JOBS, JOB, jobSlots, type JobId } from '../../beasts/jobs';
import { panel, pkey, bindTip, type Panel, type PKey } from '../kit/panel';
import { uiSfx } from '../kit/sound';
import { onFrame } from '../kit/juice';
import { beastCard, cardCSS, portraitOf, ico, chip, t16, JOB_ICON } from './cards';
import { installRogueCards } from './rogueCard';
import { indKitURL } from '../kit/ind2d';

const CSS = `
.bz-scr { position: fixed; inset: 0; z-index: 60; display: grid; grid-template-columns: minmax(380px, 420px) minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); gap: 12px; padding: 12px 16px 14px; background: radial-gradient(ellipse at 50% 30%, rgba(30,34,28,.93), rgba(8,9,8,.97)); }
.bz-top { grid-column: 1 / -1; display: flex; align-items: center; gap: 14px; }
.bz-top .sp { margin-left: auto; }
.bz-col { display: flex; flex-direction: column; gap: 10px; min-height: 0; }
.bz-scroll { overflow-y: auto; display: flex; flex-direction: column; gap: 12px; padding: 6px 10px 6px 6px; min-height: 0; }
.bz-wbar { display: flex; gap: 12px; align-items: center; margin-bottom: 8px; flex-wrap: wrap; }
.bz-legend { display: flex; gap: 10px; align-items: center; }
.bz-legend span.k { display: inline-flex; align-items: center; gap: 4px; }
.bz-gwrap { overflow: auto; min-height: 0; }
.bz-grid { border-collapse: separate; border-spacing: 3px 4px; }
.bz-grid th { padding: 0 2px 4px; vertical-align: bottom; cursor: help; }
.bz-jh { display: flex; flex-direction: column; align-items: center; gap: 3px; width: 40px; }
.bz-jh .v { writing-mode: vertical-rl; transform: rotate(180deg); font-size: 16px; line-height: 16px; height: 96px; text-align: left; }
.bz-jh .n { font: 800 11px/12px 'IND Stencil', monospace; letter-spacing: .08em; color: #1b1a16; padding: 0 2px; border: 3px solid transparent; border-image: url("${indKitURL('nameplate')}") 24 fill / 3px round; filter: drop-shadow(0 1px 0 rgba(0,0,0,.6)); -webkit-font-smoothing: antialiased; }
.bz-grid td { text-align: center; vertical-align: middle; }
.bz-grid tr.sel td.nm { background: rgba(255,197,96,.12); box-shadow: inset 3px 0 0 #ffc560; }
.bz-grid td.nm { text-align: left; padding: 2px 10px 2px 4px; cursor: pointer; background: rgba(0,0,0,.22); }
.bz-rn { display: flex; align-items: center; gap: 8px; }
.bz-rn canvas.bz-pic { width: 40px; height: 40px; box-shadow: 0 0 0 2px #08090c, inset 0 0 0 1px #5a5a48; }
.bz-rn .t { display: flex; flex-direction: column; gap: 2px; }
.bz-cell { display: flex; flex-direction: column; align-items: center; gap: 2px; }
/* the work grid's cells are console keys: a steel key (off), a green-rimmed lit button (may do), a yellow-rimmed one
   holding its order number (priority), hazard stripes (not its body or tier) */
.bz-cb { position: relative; width: 34px; height: 30px; padding: 0; border: 0; cursor: pointer; font: 18px 'IND Plate', monospace; color: #ffcf5a; text-shadow: 0 0 5px rgba(255,170,40,.55), 0 1px 0 #000;
  background: url("${indKitURL('key_up')}") center / 100% 100% no-repeat; filter: drop-shadow(0 2px 1px rgba(0,0,0,.5)); }
.bz-cb:hover { filter: brightness(1.18) drop-shadow(0 2px 1px rgba(0,0,0,.5)); } .bz-cb:active { transform: translateY(1px); }
.bz-cb.on { background-image: url("${indKitURL('btn_green_down')}"); filter: drop-shadow(0 0 5px rgba(102,214,94,.45)) drop-shadow(0 2px 1px rgba(0,0,0,.5)); }
.bz-cb.on::after { content: ''; position: absolute; left: 50%; top: 50%; width: 14px; height: 14px; margin: -7px 0 0 -7px; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='none' stroke='%237ee676' stroke-width='3' stroke-linecap='square' d='M2.5 8.5l3.5 3.5 7.5-8'/%3E%3C/svg%3E") no-repeat center / 14px 14px; filter: drop-shadow(0 0 3px rgba(102,214,94,.9)); }
.bz-cb.p { background-image: url("${indKitURL('btn_yellow_down')}"); filter: drop-shadow(0 0 5px rgba(255,174,26,.4)) drop-shadow(0 2px 1px rgba(0,0,0,.5)); }
.bz-cb.p.n1 { color: #fff0c8; }
.bz-cb.no { cursor: not-allowed; background: url("${indKitURL('hazard')}") 0 0 / auto 100% repeat-x; filter: brightness(.42) saturate(.7); box-shadow: inset 0 0 0 1px rgba(0,0,0,.8); }
.bz-cb.no .bz-ico { opacity: .55; }
.bz-pips { display: flex; gap: 2px; height: 4px; }
.bz-pips i { width: 6px; height: 4px; background: #15170f; box-shadow: 0 0 0 1px #08090c; }
.bz-pips i.on { background: #74e46c; box-shadow: 0 0 0 1px #08090c, 0 0 4px rgba(102,214,94,.7); } .bz-pips i.hi { background: #ffae1a; box-shadow: 0 0 0 1px #08090c, 0 0 4px rgba(255,174,26,.7); }
.bz-slots { display: flex; gap: 3px; justify-content: center; }
.bz-slots i { width: 9px; height: 14px; background: #101210; box-shadow: 0 0 0 1px #08090c, inset 0 1px 2px rgba(0,0,0,.9); }
.bz-slots i.on { background: #5aa2ff; box-shadow: 0 0 0 1px #08090c, 0 0 5px rgba(90,162,255,.7), inset 0 1px 0 rgba(255,255,255,.35); }
.bz-log { display: flex; flex-direction: column; gap: 3px; max-height: 190px; overflow-y: auto; }
.bz-ll { display: flex; align-items: center; gap: 8px; padding: 1px 4px; background: rgba(0,0,0,.2); }
.bz-ll .tm { font: 11px 'OW Num', monospace; color: #1a1408; background: #d8ceb0; padding: 0 4px; box-shadow: 0 0 0 1px #08090c; }
.bz-empty { padding: 20px; max-width: 360px; white-space: normal !important; line-height: 20px; }
`;
let css = false;
function installCSS() { cardCSS(); if (css) return; css = true; const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); }

export class BeastsScreen {
  static current: BeastsScreen | null = null;
  readonly el: HTMLDivElement;
  private roster: Panel; private work: Panel; private logP: Panel;
  private sel: number | null = null;
  private prioMode = false;
  private off: () => void;
  private t = 0;
  private sig = '';
  constructor(readonly g: Game, readonly R: Ranch, private onClose?: (after: () => void) => Promise<void> | void) {
    installCSS();
    BeastsScreen.current = this;
    const el = this.el = document.createElement('div'); el.className = 'bz-scr';
    const top = document.createElement('div'); top.className = 'bz-top';
    top.append(ico('beast', 34), t16('BEASTS', 'k7-t32'), t16(`${String((g as unknown as { regionName?: string }).regionName ?? 'SETTLEMENT').toUpperCase()} > BEASTS`, 'bz-sub'));
    top.append(Object.assign(document.createElement('span'), { className: 'sp' }));
    const lin = pkey('LINEAGES', () => { const open = (g.opts.hooks as { openTree?: (g: Game) => void } | undefined)?.openTree; if (!open) return; this.close(); void import('../tree').then(({ TREE_WANT }) => { TREE_WANT.ranch = true; open(g); }); }, { h: 30, tone: 'cream', lamp: false, icon: ico('helix', 18) as HTMLCanvasElement });
    bindTip(lin, () => ({ title: 'LINEAGES', desc: 'The family tree on its RANCH LINEAGES page: who was bred from whom, and every new combination.' }));
    const rig = pkey('SPLICE RIG', () => { this.close(); void import('./rig').then(({ openRig }) => openRig(g)); }, { h: 30, tone: 'cream', lamp: false, icon: ico('flask', 18) as HTMLCanvasElement });
    bindTip(rig, () => ({ title: 'SPLICE RIG', desc: 'Pair two beasts, load gene vials and read the litter\'s odds.' }));
    const x = pkey('CLOSE  ESC', () => this.close(), { h: 30, tone: 'cream', lamp: false });
    top.append(lin, rig, x);
    el.append(top);
    const left = document.createElement('div'); left.className = 'bz-col';
    this.roster = panel({ title: 'THE HERD', tone: 'olive', serial: 'B-07' }); this.roster.el.style.minHeight = '0'; this.roster.el.style.flex = '1';
    this.roster.body.classList.add('bz-scroll'); this.roster.body.style.height = '100%';
    left.append(this.roster.el);
    const right = document.createElement('div'); right.className = 'bz-col';
    this.work = panel({ title: 'WORK GRID', tone: 'gun', serial: 'JOBS · BODY SCORES', knobs: 2 }); this.work.el.style.minHeight = '0'; this.work.el.style.flex = '1';
    this.work.body.style.display = 'flex'; this.work.body.style.flexDirection = 'column'; this.work.body.style.height = '100%';
    this.logP = panel({ title: 'HERD LOG', tone: 'gun', serial: 'LAST 12' });
    right.append(this.work.el, this.logP.el);
    el.append(left, right);
    document.body.append(el); document.body.classList.add('menu7');
    addEventListener('keydown', this.onKey, true);
    this.paint();
    this.off = onFrame((dt) => { if (!el.isConnected) return false; this.t += dt; if (this.t > 0.5) { this.t = 0; this.paint(); } return true; }) as unknown as () => void;
    uiSfx('swishIn', 0.6);
    g.emit('screen-open', { id: 'beasts' });
  }
  private onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); } };
  /** the beasts in the order the screen lists them: tame grown workers first, then the young, then the caught */
  list(): Beast[] { return this.R.all().slice().sort((a, b) => Number(b.tamed) - Number(a.tamed) || b.age - a.age); }
  /** what the screen shows, coarsely: it is rebuilt only when this changes */
  private signature(list: Beast[]) {
    const R = this.R, now = R.now;
    return JSON.stringify([this.sel, this.prioMode, R.log.length && R.log[0].t, list.map((b) => [b.id, b.jobs, b.implants.map((i) => i.id), Math.round(b.needs.food / 4), Math.round(b.needs.rest / 4), Math.round(b.needs.comfort / 4), b.needs.load, Math.round(b.stress.v), b.stress.phase, b.tamed, Math.floor(b.age / 30), R.rtOf(b)?.act, b.pregnancy ? Math.floor((b.pregnancy.due - now) / 10) : 0, [...Object.entries(R.prio.get(b.id) ?? {})]])]);
  }
  paint(force = false) {
    const R = this.R, list = this.list();
    if ((this.sel === null || !list.some((b) => b.id === this.sel)) && list.length) this.sel = list[0].id;
    const sig = this.signature(list);
    if (!force && sig === this.sig) return;
    this.sig = sig;
    // roster
    const sc = this.roster.body.scrollTop;
    this.roster.body.replaceChildren();
    if (!list.length) this.roster.body.append(t16('No beasts yet. Build a Cage Trap, bait it with 2 fodder and wait: the drone leads what it catches to a pen.', 'bz-empty'));
    for (const b of list) {
      const c = beastCard(R, b, { acts: true, sel: b.id === this.sel, w: 340, pic: 92 });
      c.onclick = () => { this.sel = b.id; uiSfx('click', 0.4); this.paint(true); };
      this.roster.body.append(c);
    }
    this.roster.body.scrollTop = sc;
    this.paintGrid(list);
    // log
    this.logP.body.replaceChildren();
    const lg = document.createElement('div'); lg.className = 'bz-log';
    for (const l of R.log.slice(0, 12)) {
      const row = document.createElement('div'); row.className = 'bz-ll';
      const tm = document.createElement('span'); tm.className = 'tm'; tm.textContent = fmtT(l.t);
      row.append(tm, ico(logIcon(l.text), 18), t16(l.text, 'bz-sub'));
      lg.append(row);
    }
    if (!R.log.length) lg.append(t16('Nothing yet.', 'bz-sub'));
    this.logP.body.append(lg);
  }
  private paintGrid(list: Beast[]) {
    const W = this.work.body; W.replaceChildren();
    const bar = document.createElement('div'); bar.className = 'bz-wbar';
    const tg: PKey = pkey('PRIORITIES 1-4', () => { this.prioMode = !this.prioMode; this.paint(true); }, { h: 30, tone: 'cream', lamp: 'amber', sound: 'switch' });
    tg.setOn(this.prioMode);
    bindTip(tg, () => ({ title: 'PRIORITIES 1-4', desc: 'Off: tick the jobs each beast may do (its best job is picked for it to begin with). On: each cell counts 1 (first) .. 4 (last), then off; the beast works its jobs in that order, as many as its neural tier allows.', status: this.prioMode ? ['On', 'ok'] : ['Off', 'info'] }));
    const lg = document.createElement('div'); lg.className = 'bz-legend';
    const key = (cls: string, txt: string, inner?: HTMLElement) => { const k = document.createElement('span'); k.className = 'k'; const b = document.createElement('i'); b.className = 'bz-cb ' + cls; b.style.width = '22px'; b.style.height = '20px'; b.style.display = 'inline-block'; if (inner) b.append(inner); if (cls === 'on') b.style.setProperty('--x', '0'); k.append(b, t16(txt, 'bz-sub')); return k; };
    lg.append(key('on', 'MAY DO'), key('p', 'ORDER'), key('no', 'NOT ITS BODY / TIER'));
    bar.append(tg, lg);
    W.append(bar);
    const wrap = document.createElement('div'); wrap.className = 'bz-gwrap';
    const tb = document.createElement('table'); tb.className = 'bz-grid';
    const hr = document.createElement('tr'); hr.append(document.createElement('th'));
    for (const j of JOBS) {
      const th = document.createElement('th'), h = document.createElement('div'); h.className = 'bz-jh';
      const n = document.createElement('span'); n.className = 'n'; n.textContent = `N${JOB[j].tier}`;
      h.append(t16(JOB[j].name, 'v'), ico(JOB_ICON[j], 26), n); th.append(h);
      bindTip(th, () => ({ title: JOB[j].name, sub: `JOB · NEEDS N${JOB[j].tier}`, desc: `${JOB[j].does}.`, rows: [['Rogue episode', JOB[j].rogue.text], ['Overjoyed', JOB[j].joy.text], ['Doing it now', list.filter((b) => b.jobs.includes(j)).length], ['May do it', list.filter((b) => b.tamed && scores(b)[j] >= 1 && JOB[j].tier <= tier(b)).length]] }));
      hr.append(th);
    }
    const sh = document.createElement('th'); const shh = document.createElement('div'); shh.className = 'bz-jh'; shh.append(t16('JOBS', 'v'), ico('brain', 26)); sh.append(shh);
    bindTip(sh, () => ({ title: 'JOB SLOTS', desc: 'How many jobs a beast works at once: its neural tier allows 1 (N0, N1), 2 (N2) or 3 (N3, N4).' }));
    hr.append(sh);
    tb.append(hr);
    if (!list.length) { const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = JOBS.length + 2; td.append(t16('No beasts in the herd yet.', 'bz-sub')); tr.append(td); tb.append(tr); }
    for (const b of list) {
      const tr = document.createElement('tr'); if (b.id === this.sel) tr.className = 'sel';
      const nm = document.createElement('td'); nm.className = 'nm';
      const rn = document.createElement('div'); rn.className = 'bz-rn';
      const tt = document.createElement('div'); tt.className = 't';
      tt.append(t16(b.name.toUpperCase()), t16(b.lineageName, 'bz-sub'));
      rn.append(portraitOf(this.R, b, 40), tt, chip(`N${tier(b)}`, { cls: 'n', icon: 'brain' }));
      nm.append(rn); nm.onclick = () => { this.sel = b.id; uiSfx('click', 0.4); this.paint(true); };
      tr.append(nm);
      const sc = scores(b), t = tier(b), pr = this.R.prio.get(b.id) ?? {};
      for (const j of JOBS) {
        const td = document.createElement('td'), cell = document.createElement('div'); cell.className = 'bz-cell';
        const cb = document.createElement('button'), ok = b.tamed && sc[j] >= 1 && JOB[j].tier <= t, on = b.jobs.includes(j);
        cb.className = 'bz-cb' + (!ok ? ' no' : this.prioMode ? (pr[j] ? ` p n${pr[j]}` : '') : on ? ' on' : '');
        if (this.prioMode && ok && pr[j]) cb.textContent = String(pr[j]);
        if (!ok && sc[j] >= 1) cb.append(ico('lock', 16));
        cb.onclick = (e) => {
          e.stopPropagation();
          if (!ok) { uiSfx('error', 0.4); return; }
          if (this.prioMode) { const p = ((pr[j] ?? 0) + 1) % 5; this.R.setPrio(b, j as JobId, p); this.paint(true); }
          else { void import('../../beasts/beast').then(({ setJob }) => { setJob(b, j as JobId, !on); this.paint(true); }); }
          uiSfx('click', 0.5);
        };
        // the body's score for the job as pips (1 pip a point, up to 5; amber past 3)
        const pips = document.createElement('div'); pips.className = 'bz-pips';
        for (let i = 0; i < 5; i++) { const p = document.createElement('i'); if (sc[j] >= i + 1) p.className = i >= 3 ? 'hi' : 'on'; pips.append(p); }
        cell.append(cb, pips); td.append(cell);
        bindTip(td, () => ({
          title: `${b.name.toUpperCase()} · ${JOB[j].name}`, sub: `BODY SCORE ${sc[j].toFixed(1)} · NEEDS N${JOB[j].tier}`, desc: `${JOB[j].does}.`,
          rows: [['Its tier', `N${t}`], ['Score', sc[j].toFixed(1)], ...(this.prioMode && pr[j] ? [['Priority', pr[j]] as [string, number]] : [])],
          status: !b.tamed ? ['Not tame yet', 'warn'] : sc[j] < 1 ? [`Its body is not built for it (needs a score of 1)`, 'bad'] : JOB[j].tier > t ? [`Needs an N${JOB[j].tier} implant at the Implant Table`, 'warn'] : on ? ['Working it', 'ok'] : ['May do it: click to tick', 'info'],
        }));
        tr.append(td);
      }
      const sl = document.createElement('td'), sw = document.createElement('div'); sw.className = 'bz-slots';
      const n = jobSlots(t); for (let i = 0; i < Math.max(n, b.jobs.length); i++) { const p = document.createElement('i'); if (i < b.jobs.length) p.className = 'on'; sw.append(p); }
      sl.append(sw); bindTip(sl, () => ({ title: 'JOB SLOTS', rows: [['Working', b.jobs.map((x) => JOB[x].name).join(', ') || 'none'], ['Slots', `${b.jobs.length} / ${n}`]] }));
      tr.append(sl);
      tb.append(tr);
    }
    wrap.append(tb);
    W.append(wrap);
  }
  close() {
    if (!this.el.isConnected) return;
    removeEventListener('keydown', this.onKey, true);
    this.off?.();
    BeastsScreen.current = null; document.body.classList.remove('menu7');
    uiSfx('swishOut', 0.5);
    const done = () => this.el.remove();
    if (this.onClose) void this.onClose(done); else done();
    this.g.emit('screen-close', { id: 'beasts' });
  }
}
/** a log time: m:ss in the first hour, then h:mm */
const fmtT = (s: number) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`; };
const logIcon = (t: string) => (/caught|trap/i.test(t) ? 'lock' : /died|rogue|escaped/i.test(t) ? 'danger' : /born|litter|pairing|conceiv/i.test(t) ? 'helix' : /sample|vial|specimen/i.test(t) ? 'flask' : /implant|install|table/i.test(t) ? 'wrench' : /drone/i.test(t) ? 'drone' : 'beast');

/** the dock's BEASTS slot opens the screen (locked until the PATH grants dock:beasts); the card over a selected beast */
export function installBeastsUI(game: Game) {
  installRogueCards(game);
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
  // the selected beast's card (rebuilt only when what it shows changes)
  let card: HTMLDivElement | null = null, t = 0, last = '';
  onFrame((dt) => {
    t += dt; if (t < 0.3) return true; t = 0;
    const R = ranchOf(game); if (!R) return true;
    const sel = game.sel.length === 1 ? R.of(game.sel[0]) : null;
    if (!sel || BeastsScreen.current) { card?.remove(); card = null; last = ''; return true; }
    const b = sel.b;
    const sig = JSON.stringify([b.id, b.jobs, b.implants, Math.round(b.needs.food), Math.round(b.needs.rest), Math.round(b.needs.comfort), b.needs.load, Math.round(b.stress.v), b.stress.phase, b.tamed, Math.floor(b.tameT), Math.floor(b.age / 10), sel.act]);
    if (sig === last && card?.isConnected) return true;
    cardCSS();
    const n = beastCard(R, b, { pic: 72, w: 330 });
    n.classList.add('bz-sel');
    last = sig; card?.remove(); card = n; document.body.append(n);
    return true;
  });
}
export function openBeasts(game: Game) { const R = ranchOf(game); return R ? new BeastsScreen(game, R) : null; }
