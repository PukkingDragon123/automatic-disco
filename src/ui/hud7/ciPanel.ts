// HUD v9 · THE COLONY INDEX PANEL (V9 1): under the command cluster once the Colony Index opens (Teo's death, PATH row
// 0:24). One small housing in the HUD's frame language: its plate reads COLONY INDEX; a TIER badge, a segmented gauge
// of the points toward the next tier (one segment a point, the ones just earned flashing cream) and the count; under
// it what the next tier opens (its PATH nodes' icons), or for six seconds after a gain the gain itself ("+5 FIRST
// BREEDING PEN"). The tooltip has the rules (what earns points), the tiers and the last gains.
//   const ci = new CiPanel(game); corner.el.insertBefore(ci.el, alerts); ci.update(dt)
import type { Game } from '../../game/game';
import { CI_TIERS, CI_POINTS, ROWS, NODE, type Path } from '../../research/path';
import { frame8, type Frame8 } from './frame8';
import { hudIcon, ICON3D_ALIAS } from './icons3d';
import { bindTip, type TipContent } from '../kit/panel';
import { indKitURL } from '../kit/ind2d';
import { uiSfx } from '../kit/sound';
import { Counter } from '../kit/juice';

const GAUGE_W = 118, GAUGE_H = 10, SCALE = 2;
/** the gauge's LED colours: lit amber segments, the points just earned cream, dark glass between */
const C = { seg: '#ffae1a', segGlow: 'rgba(255,170,40,.8)', fresh: '#fff2cc', freshDk: '#ffd27a', freshGlow: 'rgba(255,240,200,.9)', off: '#271e13' };
let css = false;
function ciCSS() {
  if (css) return; css = true;
  const s = document.createElement('style'); s.id = 'ci9-css';
  s.textContent = `
.ci9 { position: relative; padding: 36px 16px 12px; pointer-events: auto; display: none; flex-direction: column; gap: 6px; }
.ci9.on { display: flex; animation: ci9-in .45s cubic-bezier(.2,.9,.3,1.2); }
@keyframes ci9-in { from { opacity: 0; transform: translateY(-10px); } }
.ci9-r1 { display: flex; align-items: center; gap: 10px; height: 26px; }
.ci9-tier.k7-t16 { flex: none; padding: 0 5px; border: 5px solid transparent; border-image: url("${indKitURL('plate_yellow')}") 40 fill / 5px round; filter: drop-shadow(0 1px 1px rgba(0,0,0,.6)); font-family: 'IND Stencil', monospace; font-weight: 800; font-size: 15px; line-height: 16px; letter-spacing: .14em; color: #17150f; text-shadow: 0 1px 0 rgba(255,240,180,.4) !important; -webkit-font-smoothing: antialiased; }
.ci9-g { flex: none; width: ${GAUGE_W * SCALE}px; height: ${GAUGE_H * SCALE}px; }
.ci9-n { flex: 1; display: flex; justify-content: flex-end; color: var(--k8-val); }
.ci9-n i { font-style: normal; color: var(--k8-cap); white-space: pre; }
.ci9-r2 { display: flex; align-items: center; gap: 8px; height: 26px; }
.ci9-r2 .k8-cap { flex: none; }
/* the count in stamped figures, the captions stencilled (V9 4.2) */
.ci9 .ci9-n, .ci9 .ci9-n .k7-count { font-family: 'IND Plate', monospace; font-size: 18px; letter-spacing: .04em; text-shadow: 0 1px 0 #000; -webkit-font-smoothing: antialiased; }
.ci9 .ci9-r2 :is(.k8-cap, .ci9-gain) { font-family: 'IND Stencil', monospace; font-weight: 800; font-size: 15px; letter-spacing: .12em; text-transform: uppercase; text-shadow: 0 1px 0 #000; -webkit-font-smoothing: antialiased; }
.ci9-ics { display: flex; gap: 6px; }
.ci9-ics canvas { display: block; width: 22px; height: 22px; }
.ci9-gain { display: none; color: var(--k8-good); }
.ci9.fresh .ci9-gain { display: block; animation: ci9-gain 6s steps(1) forwards; }
.ci9.fresh .ci9-next { display: none; }
@keyframes ci9-gain { 0%, 8%, 16% { color: #fff2cc; } 4%, 12%, 20%, 100% { color: var(--k8-good); } }
.ci9-next { display: flex; align-items: center; gap: 8px; }
body.cine-on .ci9 { display: none !important; }`;
  document.head.append(s);
}

/** the tier's span: points from its floor to the next tier's mark (the last tier counts on to its own mark) */
function span(ci: number, tier: number) {
  const lo = tier > 0 ? CI_TIERS[tier - 1] : 0, hi = CI_TIERS[Math.min(tier, CI_TIERS.length - 1)];
  return { lo, hi, n: Math.max(1, hi - lo), have: Math.max(0, Math.min(hi, ci) - lo) };
}

export class CiPanel {
  readonly el: HTMLDivElement;
  private fr: Frame8 | null = null;
  private tierEl: HTMLSpanElement; private gauge: HTMLCanvasElement; private nEl: HTMLSpanElement; private nC: Counter; private ofEl: HTMLElement;
  private ics: HTMLDivElement; private atEl: HTMLSpanElement; private gainEl: HTMLDivElement;
  private key = ''; private nextKey = ''; private freshAt = -1e9; private freshFrom = 0; private gainT = 0;
  private acc = 0;
  constructor(readonly g: Game) {
    ciCSS();
    const el = this.el = document.createElement('div'); el.className = 'ci9';
    const r1 = document.createElement('div'); r1.className = 'ci9-r1';
    this.tierEl = document.createElement('span'); this.tierEl.className = 'k7-t16 ci9-tier'; this.tierEl.style.textShadow = 'none';
    this.gauge = document.createElement('canvas'); this.gauge.className = 'ci9-g'; this.gauge.width = GAUGE_W; this.gauge.height = GAUGE_H;
    // the points roll digit by digit (the kit Counter), "/ next mark" after them
    this.nEl = document.createElement('span'); this.nEl.className = 'k8-val ci9-n';
    this.nC = new Counter(this.nEl, { size: 16, sound: false });
    this.ofEl = document.createElement('i'); this.nEl.append(this.ofEl);
    r1.append(this.tierEl, this.gauge, this.nEl);
    const r2 = document.createElement('div'); r2.className = 'ci9-r2';
    const next = document.createElement('div'); next.className = 'ci9-next';
    this.atEl = document.createElement('span'); this.atEl.className = 'k8-cap';
    this.ics = document.createElement('div'); this.ics.className = 'ci9-ics';
    next.append(this.atEl, this.ics);
    this.gainEl = document.createElement('div'); this.gainEl.className = 'k8-label ci9-gain';
    r2.append(next, this.gainEl);
    el.append(r1, r2);
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    bindTip(el, () => this.tip());
    g.on('ci', (d: { n: number; total: number; why: string }) => {
      if (!this.on()) return;
      this.freshFrom = Math.max(0, (d?.total ?? 0) - (d?.n ?? 0)); this.freshAt = performance.now();
      this.gainEl.textContent = `+${d?.n ?? 0} ${String(d?.why ?? '').toUpperCase()}`;
      el.classList.remove('fresh'); void el.offsetWidth; el.classList.add('fresh');
      this.gainT = 6; this.key = '';
      uiSfx('tick', 0.5);
    });
  }
  private get path(): Path | null { return (this.g as unknown as { path?: Path }).path ?? null; }
  private on() { return !!this.path?.has('sys:colony_index'); }
  update(dt: number) {
    if (this.gainT > 0) { this.gainT -= dt; if (this.gainT <= 0) this.el.classList.remove('fresh'); }
    this.acc -= dt; if (this.acc > 0) return; this.acc = 0.25;
    const p = this.path, show = this.on();
    if (show !== this.el.classList.contains('on')) {
      this.el.classList.toggle('on', show);
      if (show && !this.fr) requestAnimationFrame(() => { this.fr = frame8(this.el, { tone: 'gun', plate: ['COLONY INDEX', 'INDEX'], lamps: ['amber'], seed: 41, glands: 0 }); });
    }
    if (!show || !p) return;
    const ci = Math.floor(p.ci), tier = p.tier, top = tier >= CI_TIERS.length;
    const fresh = performance.now() - this.freshAt < 6000;
    const key = `${ci}|${tier}|${fresh ? Math.floor(performance.now() / 250) % 2 : 'x'}`;
    if (key !== this.key) {
      this.key = key;
      this.tierEl.textContent = `TIER ${tier}`;
      const s = span(ci, Math.min(tier, CI_TIERS.length - 1));
      this.nC.set(ci); this.ofEl.textContent = top ? ' CI' : ` / ${s.hi}`;
      this.paint(s, fresh ? Math.max(0, this.freshFrom - s.lo) : s.have, fresh && Math.floor(performance.now() / 250) % 2 === 0);
    }
    // what the next tier opens: its PATH row's nodes
    const nk = String(tier);
    if (nk !== this.nextKey) {
      this.nextKey = nk;
      const row = ROWS.find((r) => 'ci' in r.gate && r.gate.ci === tier + 1);
      this.ics.replaceChildren();
      if (row && !top) {
        this.atEl.textContent = `AT ${CI_TIERS[tier]} CI`;
        for (const id of row.unlocks) { const n = NODE[id]; if (!n) continue; const cv = hudIcon(ICON3D_ALIAS[n.icon] ?? n.icon, 22); this.ics.append(cv); bindTip(cv, () => ({ title: n.name.toUpperCase(), sub: `OPENS AT COLONY INDEX TIER ${tier + 1}`, desc: n.card.words })); }
      } else this.atEl.textContent = 'EVERY TIER REACHED';
    }
  }
  /** the gauge: an LED bar sunk in the steel, one segment a point (lit amber; the points just earned cream), drawn at
   *  the screen's resolution */
  private paint(s: { n: number; have: number }, old: number, flash: boolean) {
    const W = GAUGE_W * SCALE, H = GAUGE_H * SCALE, R = Math.max(1, Math.min(3, devicePixelRatio || 1)), cv = this.gauge;
    if (cv.width !== Math.round(W * R)) { cv.width = Math.round(W * R); cv.height = Math.round(H * R); }
    const c = cv.getContext('2d')!; c.setTransform(R, 0, 0, R, 0, 0); c.clearRect(0, 0, W, H);
    // the channel: black glass under a shadowed top lip and a lit bottom one
    c.fillStyle = '#050607'; c.fillRect(0, 0, W, H);
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(0.4, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,240,.18)'; c.fillRect(1, H - 1, W - 2, 1); c.fillStyle = 'rgba(0,0,0,.9)'; c.fillRect(0, 0, W, 1);
    const seg = (W - 8) / s.n, gap = Math.min(2, seg * 0.25);
    for (let i = 0; i < s.n; i++) {
      const x = 4 + i * seg + gap / 2, w = seg - gap, on = i < s.have, nu = on && i >= old;
      c.shadowColor = on ? (nu ? C.freshGlow : C.segGlow) : 'transparent'; c.shadowBlur = on ? 6 : 0;
      c.fillStyle = on ? (nu ? (flash ? C.fresh : C.freshDk) : C.seg) : C.off; c.fillRect(x, 4, w, H - 8);
      if (on) { c.shadowColor = 'transparent'; c.fillStyle = 'rgba(255,255,230,.45)'; c.fillRect(x, 4, w, 1.5); }
    }
    c.shadowColor = 'transparent';
  }
  private tip(): TipContent {
    const p = this.path, ci = Math.floor(p?.ci ?? 0), tier = p?.tier ?? 0;
    const rows: [string, string | number, string?][] = [
      ['First room of each type', `+${CI_POINTS.room}`], ['Each working beast', `+${CI_POINTS.worker}`], ['Each new lineage born', `+${CI_POINTS.lineage}`], [`Per ${CI_POINTS.perItems} machine-made items`, '+1'],
    ];
    const log = (p?.ciLog ?? []).slice(-4).reverse();
    for (const l of log) rows.push([l.why, `+${l.n}`, 'good']);
    const nx = tier < CI_TIERS.length ? ROWS.find((r) => 'ci' in r.gate && r.gate.ci === tier + 1) : null;
    return {
      title: 'COLONY INDEX', sub: `TIER ${tier} OF ${CI_TIERS.length} · ${ci} CI`,
      desc: 'The colony grows by what it builds and breeds. Each tier opens the next part of the PATH.',
      rows,
      status: nx ? [`Tier ${tier + 1} at ${CI_TIERS[tier]}: ${nx.unlocks.map((id) => NODE[id]?.name ?? id).join(', ')}`, 'info'] : ['Every tier reached', 'ok'],
    };
  }
  dispose() { this.fr?.dispose(); this.el.remove(); }
}
