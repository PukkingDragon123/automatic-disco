// BEASTS (V9 2.3-2.4): the rogue alert card. A beast about to break gets a short amber card under the minimap: its
// portrait, its name, the episode it is about to have (STAMPEDE, WEBS THE DOOR...) with the table's line, and the
// seconds left before it goes; when it goes rogue the card turns red (GOES ROGUE, the episode's own seconds running
// down on a bar); when the episode ends it reads SPENT (stress down, 4 min immune) and slides away. FIND swings the
// camera onto the beast. Up to three stack; the ranch's own warning toasts are off while the cards are installed
// (rogue.cards). Listens to beast-alert / beast-rogue / beast-rogue-end / beast-died / beast-escaped.
import type { Game } from '../../game/game';
import type { Ranch } from '../../beasts/ranch';
import { ranchOf } from '../../beasts/ranch';
import { rogueLabel } from '../../beasts/rogue';
import { JOB } from '../../beasts/jobs';
import { STRESS } from '../../beasts/stress';
import { frame8, type Frame8 } from '../hud7/frame8';
import { onFrame } from '../kit/juice';
import { uiSfx } from '../kit/sound';
import { cardCSS, portraitOf, t16, ico } from './cards';

type Phase = 'alert' | 'rogue' | 'spent';
interface Card { id: number; el: HTMLDivElement; fr: Frame8 | null; phase: Phase; until: number; dur: number; t: number; bar: HTMLElement; secs: HTMLElement; head: HTMLElement; line: HTMLElement }

let css = false;
function rogueCSS() {
  if (css) return; css = true;
  const st = document.createElement('style'); st.id = 'rc-css';
  st.textContent = `
.rc-col { position: fixed; right: 12px; top: 290px; z-index: 31; display: flex; flex-direction: column; gap: 8px; width: 344px; pointer-events: none; zoom: var(--h8z, 1); }
.rc-card { position: relative; display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 4px 10px; padding: 36px 14px 12px; pointer-events: auto; animation: rc-in .3s cubic-bezier(.2,.9,.3,1.3); transition: opacity .35s, transform .35s; }
.rc-card.out { opacity: 0; transform: translateX(30px); }
.rc-pic { grid-row: 1 / span 3; position: relative; width: 64px; height: 64px; background: radial-gradient(#4a3a32, #140e0c 75%); box-shadow: inset 0 0 0 2px #08090c; }
.rc-pic canvas { display: block; width: 64px; height: 64px; image-rendering: pixelated; }
.rc-card.rogue .rc-pic { animation: rc-throb .7s steps(3) infinite; }
.rc-hd { display: flex; align-items: center; gap: 6px; min-width: 0; }
.rc-hd .k7-t16 { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rc-what { color: #ffc560 !important; }
.rc-card.rogue .rc-what { color: #ff7a5a !important; }
.rc-card.spent .rc-what { color: #9fe08a !important; }
.rc-line { font: 16px/17px 'OW Text', monospace; color: #e8dfc4; white-space: normal; overflow-wrap: anywhere; -webkit-font-smoothing: none; }
.rc-foot { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; min-width: 0; }
.rc-bar { position: relative; flex: 1; min-width: 0; height: 10px; background: #060708; box-shadow: inset 0 0 0 1px #3a3a30, 0 0 0 1px #08090c; }
.rc-bar i { position: absolute; left: 2px; top: 2px; bottom: 2px; background: linear-gradient(#ffd070, #c88a20); }
.rc-card.rogue .rc-bar i { background: linear-gradient(#ff7a5a, #b8261a); }
.rc-card.spent .rc-bar i { background: linear-gradient(#9fe08a, #3c7a34); }
.rc-secs { flex: none; min-width: 46px; text-align: right; font: 16px 'OW Num', monospace; color: #f4eed8; }
.rc-find { flex: none; font: 16px 'OW Text', monospace; color: #1a1408; background: linear-gradient(#e0b052, #9a7020); border: 2px solid #08090c; box-shadow: inset 0 1px 0 #f8d880, inset 0 -2px 0 #5a4410; padding: 0 8px; height: 22px; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
.rc-find:hover { filter: brightness(1.15); } .rc-find:active { transform: translateY(1px); }
@keyframes rc-in { from { opacity: 0; transform: translateX(40px); } to { opacity: 1; transform: none; } }
@keyframes rc-throb { 50% { filter: brightness(1.45) saturate(1.3); } }
`;
  document.head.append(st);
}

/** the episode's name beside the beast's, whole: the full label, then without its articles (FOULS ROOM), then its
 *  verb alone (the line under it carries the rest); never cut off with an ellipsis */
function fitHead(what: HTMLElement, label: string) {
  const hd = what.parentElement; if (!hd) return;
  const over = () => [...hd.children].some((e) => (e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth + 1);
  const words = label.split(/\s+/).filter(Boolean), bare = words.filter((w) => !/^(THE|ITS|A|AN)$/.test(w));
  for (const t of [label, bare.join(' '), bare.slice(0, 1).join(' ')]) { what.textContent = t; if (!over()) return; }
}

const PLATE: Record<Phase, string[]> = { alert: ['ABOUT TO GO ROGUE', 'ROGUE ALERT'], rogue: ['GONE ROGUE', 'ROGUE'], spent: ['EPISODE OVER', 'SPENT'] };
// dark housings so the light text reads; the phase is in the plate's ground, the lamp and the accents
const TONE = { alert: 'gun', rogue: 'red', spent: 'gun' } as const;
const GROUND = { alert: 'yellow', rogue: 'dark', spent: 'cream' } as const;
const LAMPS = { alert: ['amber'], rogue: ['red'], spent: ['green'] } as const;

export class RogueCards {
  private col: HTMLDivElement;
  private cards = new Map<number, Card>();
  constructor(readonly g: Game, readonly R: Ranch) {
    cardCSS(); rogueCSS();
    this.col = document.createElement('div'); this.col.className = 'rc-col'; document.body.append(this.col);
    R.rogue.cards = true;
    const on = (ev: string, f: (d: { id: number } & Record<string, unknown>) => void) => g.on(ev as never, f as never);
    on('beast-alert', (d) => this.show(d.id, 'alert', Number(d.eta) || 60, String(d.label ?? 'ROGUE'), String(d.text ?? '')));
    on('beast-rogue', (d) => this.show(d.id, 'rogue', Number(d.dur) || 60, String(d.label ?? 'ROGUE'), String(d.text ?? '')));
    on('beast-rogue-end', (d) => { if (this.cards.has(d.id)) this.show(d.id, 'spent', 5, '', ''); });
    on('beast-died', (d) => this.drop(d.id));
    on('beast-escaped', (d) => this.drop(d.id));
    onFrame((dt) => { this.tick(dt); return true; });
  }
  /** a card for the beast in a phase (made, or turned) */
  show(id: number, phase: Phase, secs: number, label: string, text: string) {
    const b = this.R.byId(id); if (!b) return;
    let k = this.cards.get(id);
    if (!k) {
      const el = document.createElement('div'); el.className = 'rc-card'; el.dataset.beast = String(id);
      const pic = document.createElement('div'); pic.className = 'rc-pic';
      try { pic.append(portraitOf(this.R, b, 64)); } catch { /* no portrait */ }
      const hd = document.createElement('div'); hd.className = 'rc-hd';
      hd.append(t16(b.name.toUpperCase()), t16('', 'rc-what'));
      const line = document.createElement('div'); line.className = 'rc-line';
      const foot = document.createElement('div'); foot.className = 'rc-foot';
      const bar = document.createElement('div'); bar.className = 'rc-bar'; const fill = document.createElement('i'); bar.append(fill);
      const s = document.createElement('span'); s.className = 'rc-secs';
      const find = document.createElement('button'); find.className = 'rc-find'; find.append(ico('lens', 14), document.createTextNode('FIND'));
      find.addEventListener('pointerdown', (e) => e.stopPropagation());
      find.addEventListener('click', (e) => { e.stopPropagation(); this.find(id); });
      foot.append(bar, s, find);
      el.append(pic, hd, line, foot);
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.col.append(el);
      k = { id, el, fr: null, phase, until: 0, dur: 1, t: 0, bar: fill, secs: s, head: hd.children[1] as HTMLElement, line };
      this.cards.set(id, k);
      while (this.cards.size > 3) { const first = this.cards.values().next().value as Card; this.drop(first.id, true); }
    }
    k.phase = phase; k.t = 0;
    k.el.classList.toggle('rogue', phase === 'rogue'); k.el.classList.toggle('spent', phase === 'spent');
    const j = b.jobs[0];
    if (phase === 'alert') { k.head.textContent = label; k.line.textContent = `${text || (j ? JOB[j].rogue.text : 'it will lash out')}. Feed it, bed it, settle it.`; }
    if (phase === 'rogue') { k.head.textContent = label; k.line.textContent = text || (j ? JOB[j].rogue.text : 'it storms round its pen'); }
    if (phase === 'spent') { k.head.textContent = 'SPENT'; k.line.textContent = `Stress down to ${Math.round(b.stress.v)}; ${Math.round(STRESS.immunity / 60)} min before it can go again.`; }
    fitHead(k.head, k.head.textContent ?? '');
    k.dur = Math.max(1, secs); k.until = this.R.now + k.dur;
    // the housing in the phase's colour (the plate is painted, so a new one)
    k.fr?.dispose(); k.fr = null;
    const el = k.el;
    requestAnimationFrame(() => { if (!el.isConnected || this.cards.get(id) !== k) return; k!.fr = frame8(el, { tone: TONE[phase], plate: PLATE[phase], plateGround: GROUND[phase], lamps: [...LAMPS[phase]], seed: 37 + id, guards: false, pad: 8 }); k!.fr.lamp(0, true); });
    if (phase === 'alert') uiSfx('error', 0.4);
    this.place();
  }
  private find(id: number) {
    const rt = this.R.rtOf(id), c = rt?.c; if (!c) return;
    this.g.cam?.lookAt(c.x, c.z);
    uiSfx('tick', 0.4);
  }
  private drop(id: number, now = false) {
    const k = this.cards.get(id); if (!k) return;
    this.cards.delete(id);
    if (now) { k.fr?.dispose(); k.el.remove(); return; }
    k.el.classList.add('out'); setTimeout(() => { k.fr?.dispose(); k.el.remove(); }, 380);
  }
  /** under the minimap (beside a selected beast's card when one is open) */
  private place() {
    const z = (this.col as unknown as { currentCSSZoom?: number }).currentCSSZoom || 1;
    const mini = document.querySelector('.h7-mini') as HTMLElement | null, sel = document.querySelector('.bz-sel') as HTMLElement | null;
    const mb = mini?.getBoundingClientRect();
    this.col.style.top = (mb && mb.height ? Math.round(mb.bottom / z + 8) : 290) + 'px';
    this.col.style.right = sel ? Math.round((innerWidth - sel.getBoundingClientRect().left) / z + 8) + 'px' : '12px';
    // never down over the dock (three cards at 720p reach it): the oldest settled card goes first, then the oldest
    const dock = document.querySelector('.h7-dock') as HTMLElement | null, dt = dock?.getBoundingClientRect().top;
    if (!dt) return;
    for (let n = 0; n < 3 && this.cards.size > 1 && this.col.getBoundingClientRect().bottom > dt - 6; n++) {
      const ks = [...this.cards.values()], k = ks.find((q) => q.phase === 'spent') ?? ks[0];
      this.drop(k.id, true);
    }
  }
  private tick(dt: number) {
    if (!this.cards.size) return;
    const now = this.R.now;
    for (const k of [...this.cards.values()]) {
      k.t += dt;
      const b = this.R.byId(k.id);
      if (!b || b.dead) { this.drop(k.id); continue; }
      // the episode's own clock when it is running (the model's until), else the card's
      const until = k.phase === 'rogue' && b.stress.phase === 'rogue' ? b.stress.until : k.until;
      const left = Math.max(0, until - now);
      k.bar.style.width = `calc(${Math.round((left / k.dur) * 1000) / 10}% - 4px)`;
      k.secs.textContent = k.phase === 'spent' ? '' : `${Math.ceil(left)} S`;
      if (k.phase === 'spent' && k.t > 5) this.drop(k.id);
      // settled before it broke (the alert called off), or it sulks or escapes instead
      if (k.phase === 'alert' && k.t > 1 && b.stress.phase !== 'rogue' && (b.stress.alertAt === null || b.stress.phase === 'sulk' || b.stress.phase === 'escaped')) this.drop(k.id);
    }
    this.place();
  }
}

/** the card column, once per game (ui/lab7/beasts.ts installBeastsUI) */
export function installRogueCards(game: Game) {
  let tries = 0;
  onFrame(() => {
    const R = ranchOf(game);
    if (R) { new RogueCards(game, R); return false; }
    return ++tries < 900;
  });
}
