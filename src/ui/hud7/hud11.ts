// HUD v11 · ONE MACHINE ROUND THE VIEW (polish 3, from scratch: src/ui/UI-DESIGN.md). The sprites are low-poly Blender
// parts with pixel-art textures (tools/blender/ui/v11.py, 1 px a CSS px, shown pixelated at the HUD's integer zoom):
//   GEARBOX  bottom left: the vitals' gauge drum (six needles on the corner's live readings) and the stores' counters
//   DASH LIP bottom centre: five ORDER LEVERS (a pull drops the lever and opens its bay), the TOOL RACK with its
//            belt-carried collar, the reduction gear the belt turns
//   TOWER    bottom right: the clock THROTTLE, the train it drives in the window, the sol counters, the motor pulley
//   PORTHOLE top left: the live globe behind an octagonal bezel, the settlement's name plate, the orders CLIPBOARD
//            hung on a chain (the quest tracker's rows on its paper)
//   SCOPE    top right: the survey map in an octagonal bezel
// A cable bundle runs from the porthole down the left edge into the gearbox's gland, another from the scope down the
// right edge into the tower's. The old HUD's logic stays (corner, storage, dock, minimap, tool turret): only its skin
// goes; `?hud10` keeps the previous console.
import type { Game } from '../../game/game';
import type { Corner } from './corner';
import type { StorageWidget } from './storage';
import type { Dock, DockId } from './dock';
import { Gear, type ToolRack, type Throttle } from './console10';
import { uiSfx } from '../kit/sound';
import { bindTip } from '../kit/panel';
import { pxCanvas } from '../icons8/px';

type G = Game & Record<string, any>;
const B = (import.meta.env.BASE_URL ?? '/') + 'ui/ind/';
const V = (n: string) => `url("${B}v11/${n}.png")`;
const M = (n: string) => `url("${B}mech/${n}.png")`;
export const HUD11_ON = typeof location === 'undefined' || !location.search.includes('hud10');

const DIALS: [string, string][] = [['power', 'POWER'], ['oxygen', 'O2'], ['food', 'FOOD'], ['hull', 'HULL'], ['morale', 'MOOD'], ['crew', 'CREW']];
const STORES: [string, string, string][] = [['wood', 'TIMBER', 'item:wood'], ['stone', 'STONE', 'item:rock_granite'], ['ore', 'ORE', 'item:ore'], ['food', 'FOOD', 'item:berries'], ['parts', 'PARTS', 'item:iron_plate']];
const LEVERS: [DockId, string, string][] = [['build', 'B', 'BUILD'], ['beasts', 'H', 'BEASTS'], ['lab', 'L', 'LAB'], ['path', 'K', 'PATH'], ['troops', 'T', 'TROOPS']];

let css = false;
function installCss() {
  if (css) return; css = true;
  const s = document.createElement('style'); s.textContent = `
@font-face { font-family: 'OW Pixel'; src: url("${(import.meta.env.BASE_URL ?? '/')}fonts/departure-mono/DepartureMono-Regular.otf") format('opentype'); font-display: swap; }
.h11 { position: fixed; inset: 0; z-index: 34; pointer-events: none; zoom: var(--h8z, 1); }
.h11 i, .h11 b { position: absolute; display: block; background-repeat: no-repeat; image-rendering: pixelated; font-style: normal; font-weight: normal; }
.h11-px { font: 11px/11px 'OW Pixel', monospace; -webkit-font-smoothing: none; font-smooth: never; letter-spacing: 0; }
.h11-px2 { font: 22px/22px 'OW Pixel', monospace; -webkit-font-smoothing: none; }
.h11 .h11-cab { background-repeat: repeat-y; } .h11 .h11-chain { background-repeat: repeat-x; }
.h11-gb { left: 6px; bottom: -10px; width: 408px; height: 216px; background-image: ${V('gearbox')}; z-index: 3; }
.h11-lip { left: calc(50% + 80px - 494px); bottom: -4px; width: 988px; height: 172px; background-image: ${V('lip')}; z-index: 2; }
.h11-tw { right: 2px; bottom: -4px; width: 208px; height: 256px; background-image: ${V('tower')}; z-index: 3; }
.h11-port { left: 24px; top: 24px; width: 136px; height: 136px; background-image: ${V('oct_globe')}; z-index: 4; }
.h11-np { left: 22px; top: 170px; width: 140px; height: 32px; background-image: ${V('nameplate')}; z-index: 4; }
.h11-np span { position: absolute; left: 14px; right: 14px; top: 11px; color: #e8e0c4; text-align: center; white-space: nowrap; overflow: hidden; }
.h11-card { left: 30px; top: 238px; width: 220px; height: 120px; background-image: ${V('card')}; z-index: 4; }
.h11-scope { right: 4px; top: 12px; width: 224px; height: 224px; background-image: ${V('oct_map')}; z-index: 4; }
.h11-chain { left: 112px; top: 200px; width: 10px; height: 40px; background: ${M('chain')} 0 0 / 24px 10px repeat-x; transform-origin: 0 0; rotate: 90deg; translate: 10px 0; width: 40px; height: 10px; z-index: 3; }
.h11-cab { width: 25px; background: ${M('cable_v')} 0 0 / 25px 48px repeat-y; z-index: 1; }
.h11-gl { width: 20px; height: 20px; background-image: ${M('gland')}; z-index: 5; }
.h11-ndl { width: 3px; height: 20px; margin: -18px 0 0 -1px; background: linear-gradient(90deg, #08090a 0 1px, #2a2c2c 1px 2px, #08090a 2px); transform-origin: 50% 18px; transition: rotate .5s cubic-bezier(.3,1.4,.5,1); z-index: 2; }
.h11-dl { width: 42px; margin-left: -21px; text-align: center; color: #e8e0c4; pointer-events: none; }
.h11-dial { width: 52px; height: 52px; margin: -26px 0 0 -26px; border-radius: 50%; pointer-events: auto; cursor: help; z-index: 3; }
.h11-dial.warn ~ .h11-dl { color: #ffc45c; } .h11-dial.crit ~ .h11-dl { color: #ff7a5c; }
.h11-cnt { width: 52px; height: 22px; margin: -11px 0 0 -26px; color: #141515; text-align: center; letter-spacing: 2px; pointer-events: auto; cursor: help; overflow: hidden; }
.h11-cnt.roll { animation: h11roll .18s steps(3); }
@keyframes h11roll { from { text-indent: 0; transform: translateY(-6px); } to { transform: none; } }
.h11-sic { width: 16px; height: 16px; margin: -8px 0 0 0; pointer-events: none; }
.h11-lv { width: 32px; height: 128px; margin-left: -16px; pointer-events: auto; cursor: pointer; transition: translate .14s cubic-bezier(.3,1.6,.5,1); z-index: 3; }
.h11-lv:hover { translate: 0 -1px; } .h11-lv.pull { translate: 0 24px; transition-duration: .09s; }
.h11-lv.lock { filter: brightness(.55) saturate(.4); }
.h11-gw { position: absolute; left: 36px; top: 120px; width: 136px; height: 76px; overflow: hidden; z-index: 2; }
.h11-sol { left: 28px; top: 211px; width: 152px; height: 22px; color: #141515; letter-spacing: 1px; white-space: pre; z-index: 3; pointer-events: auto; cursor: help; }
.h11-al { left: calc(50% + 80px - 494px + 300px); bottom: 172px; width: 400px; color: #ffc45c; text-shadow: 1px 1px 0 #000; text-align: center; z-index: 3; }
body.h11-on .b8 .h7-stor, body.h11-on .b8 .b8-left, body.h11-on .b8 .b8-mid, body.h11-on .b8 .b9-rail { display: none !important; }
body.h11-on .b8 { left: 0; right: 0; transform: none; bottom: 0; height: 0; padding: 0; }
body.h11-on .c8 > :not(.t10) { visibility: hidden; }
body.h11-on .c8 .c8-globe { visibility: visible; position: fixed !important; left: 40px !important; top: 40px !important; width: 104px !important; height: 104px !important; z-index: 33; background: #050607 !important; border-radius: 50%; overflow: hidden; }
body.h11-on .c8 .c8-globe::after, body.h11-on .c8 .c8-globe .o10 { display: none !important; }
body.h11-on .h7-mini { right: 32px !important; top: 40px !important; }
body.h11-on .m8-well { padding: 0 !important; width: 168px !important; height: 168px !important; border-radius: 50%; overflow: hidden; }
body.h11-on .m8-well::before, body.h11-on .m8-well::after, body.h11-on .m8-well .k7-skin, body.h11-on .m8-well .o10, body.h11-on .h7-mini .m8-rail, body.h11-on .h7-mini .m9-key, body.h11-on .m8-box::before, body.h11-on .m8-box::after, body.h11-on .m8-box > .k7-skin { display: none !important; }
body.h11-on .m8-box, body.h11-on .m8-row { padding: 0 !important; margin: 0 !important; gap: 0 !important; background: none !important; border: 0 !important; box-shadow: none !important; }
body.h11-on { --sub7-y: 190px; }
.h11-cardtx { left: 44px; top: 262px; width: 192px; color: #3a352a; z-index: 5; }
body.h11-on .h7-mini-cv { width: 168px !important; height: 168px !important; }
body.h11-on .qt7 { left: 44px !important; top: 262px !important; width: 192px !important; zoom: var(--h8z, 1); }
body.h11-on .qt7 .q8-box { padding: 0 !important; gap: 4px; max-height: 88px; overflow: hidden; }
body.h11-on .qt7 .q8-box::before, body.h11-on .qt7 .q8-box::after, body.h11-on .qt7 .kp-f, body.h11-on .qt7 .k7-skin { display: none !important; }
body.h11-on .qt7 * { color: #24211a !important; text-shadow: none !important; font-family: 'OW Pixel', monospace !important; font-size: 11px !important; line-height: 12px !important; -webkit-font-smoothing: none; }
body.h11-on .qt7 .q8-ic { width: 16px; height: 16px; }
body.h11-on .qt7 .q8-h { grid-template-columns: 16px 1fr auto; }
`; document.head.append(s);
}

const el = (cls: string, parent: HTMLElement, tag: 'i' | 'b' = 'i') => { const e = document.createElement(tag); e.className = cls; parent.append(e); return e; };
const at = (e: HTMLElement, x: number, y: number) => { e.style.left = x + 'px'; e.style.top = y + 'px'; return e; };

export class Hud11 {
  readonly el = document.createElement('div');
  private ndl: HTMLElement[] = []; private dial: HTMLElement[] = []; private cnt: HTMLElement[] = []; private cntV: number[] = [];
  private levers: HTMLElement[] = []; private name: HTMLSpanElement; private sol: HTMLElement; private al: HTMLElement;
  private motor: Gear; private red: Gear; private acc = 0; private cardTx!: HTMLElement;
  constructor(private g: G, private p: { corner: Corner | null; storage: StorageWidget | null; dock: Dock | null; rack: ToolRack | null; throttle: Throttle | null; train: HTMLElement }) {
    installCss();
    document.body.classList.add('h11-on');
    const root = this.el; root.className = 'h11';
    // ---- the gearbox: gauge drum and counters
    const gb = el('h11-gb', root);
    DIALS.forEach(([k, nm], i) => {
      const x = 56 + 59.2 * i;
      const d = at(el('h11-dial', gb), x, 70); this.dial.push(d);
      this.ndl.push(at(el('h11-ndl', gb), x, 70));
      const lb = at(el('h11-dl h11-px', gb, 'b'), x, 109); lb.textContent = nm;
      bindTip(d, () => p.corner?.vitalTip(k) ?? null);
      d.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') uiSfx('tick', 0.3); });
    });
    STORES.forEach(([k, nm, ic], i) => {
      const x = 64 + 70 * i;
      const c = at(el('h11-cnt h11-px2', gb, 'b'), x, 160); c.textContent = '000'; this.cnt.push(c); this.cntV.push(-1);
      const icon = pxCanvas(ic, 32); if (icon) { const w = at(el('h11-sic', gb), x + 28, 160); icon.style.width = icon.style.height = '16px'; w.append(icon); }
      bindTip(c, () => ({ title: nm, desc: `${nm.toLowerCase()} in the stores. Click to open the stores.`, rows: [['Count', String(Math.max(0, this.cntV[i]))]] }));
      c.addEventListener('click', () => { uiSfx('clunk', 0.4); p.storage?.expand(true); });
      void k;
    });
    // the bundle from the porthole into the gearbox's gland
    // ---- the dash lip: order levers, rack, reduction gear
    const lip = el('h11-lip', root);
    LEVERS.forEach(([id, key, nm], i) => {
      const lv = at(el('h11-lv', lip), 44 + 44.8 * i, 34); lv.style.backgroundImage = V('olever' + i); this.levers.push(lv);
      bindTip(lv, () => ({ title: nm, desc: lv.classList.contains('lock') ? 'Locked for now: the path opens it.' : 'Pull to open ' + nm.toLowerCase() + '.', hint: [[key, 'pull']] }));
      lv.addEventListener('pointerdown', (e) => { e.stopPropagation(); lv.classList.add('pull'); uiSfx('clunk', 0.5, 1.05); });
      const up = () => { if (!lv.classList.contains('pull')) return; setTimeout(() => lv.classList.remove('pull'), 140); };
      lv.addEventListener('pointerup', () => { up(); if (lv.classList.contains('lock')) { uiSfx('error', 0.45); return; } uiSfx('ratchet', 0.4); void p.dock?.open(id); });
      lv.addEventListener('pointerleave', up);
    });
    if (p.rack) { const r = p.rack.el; r.style.position = 'absolute'; r.style.left = '238px'; r.style.top = '28px'; r.style.zIndex = '3'; lip.append(r); }
    this.red = new Gear(lip, 24, 908, 94);
    // ---- the tower: throttle, train window, sol counters, motor pulley
    const tw = el('h11-tw', root);
    if (p.throttle) { const t = p.throttle.el; t.style.position = 'absolute'; t.style.left = '44px'; t.style.top = '0px'; t.style.zIndex = '3'; tw.append(t); }
    p.train.className = 'h11-gw'; tw.append(p.train);
    this.sol = el('h11-sol h11-px2', tw, 'b');
    bindTip(this.sol, () => ({ title: 'CLOCK', desc: 'Sol and local time on the settlement. The throttle above sets its speed.' }));
    this.motor = new Gear(tw, 0, 22, 102, 'pulley');
    if (p.rack) p.rack.onMove = (x) => { this.motor.set(-x / 19); this.red.set(x / 57); };
    // ---- the porthole, the name plate, the clipboard and its chain
    el('h11-port', root);
    const np = el('h11-np', root); this.name = document.createElement('span'); this.name.className = 'h11-px'; np.append(this.name);
    el('h11-chain', root); el('h11-card', root);
    this.cardTx = el('h11-cardtx h11-px', root, 'b');
    // ---- the scope
    el('h11-scope', root);
    // ---- the cable runs and their glands (porthole -> gearbox, scope -> tower)
    const c1 = el('h11-cab', root); c1.style.left = '10px'; c1.style.top = '196px'; c1.style.bottom = '196px';
    const c2 = el('h11-cab', root); c2.style.right = '8px'; c2.style.top = '228px'; c2.style.bottom = '244px';
    at(el('h11-gl', root), 13, 188); const g2 = el('h11-gl', root); g2.style.left = '13px'; g2.style.bottom = '190px';
    const g3 = el('h11-gl', root); g3.style.right = '11px'; g3.style.top = '222px'; const g4 = el('h11-gl', root); g4.style.right = '11px'; g4.style.bottom = '238px';
    // ---- the alert line over the lip
    this.al = el('h11-al h11-px', root, 'b');
    document.body.append(root);
    for (const k of ['b', 'h', 'l', 'k', 't']) void k;
  }
  update(dt: number) {
    this.acc -= dt; if (this.acc > 0) return; this.acc = 0.2;
    const c = this.p.corner;
    DIALS.forEach(([k], i) => {
      const v = c?.vals[k as never] as { v: number; fill?: number; lvl?: string } | undefined;
      const f = Math.max(0, Math.min(1, v?.fill ?? (k === 'crew' ? Math.min(1, (v?.v ?? 0) / 12) : 0)));
      // the dial runs counter-clockwise from the red sector (lower right, empty) to the lower left (full)
      const deg = 90 - (-30 + 240 * f);
      const r = Math.round(deg) + 'deg'; if (this.ndl[i].style.rotate !== r) this.ndl[i].style.rotate = r;
      this.dial[i].classList.toggle('warn', v?.lvl === 'warn'); this.dial[i].classList.toggle('crit', v?.lvl === 'crit');
    });
    const t = this.p.storage?.totals() ?? {};
    STORES.forEach(([k], i) => {
      const n = Math.round(t[k] ?? 0); if (n === this.cntV[i]) return;
      if (this.cntV[i] >= 0) { this.cnt[i].classList.remove('roll'); void this.cnt[i].offsetWidth; this.cnt[i].classList.add('roll'); uiSfx('tick', 0.2, 1.3); }
      this.cntV[i] = n; this.cnt[i].textContent = n > 999 ? Math.min(99, Math.round(n / 1000)) + 'k' : String(n).padStart(3, '0');
    });
    const ce = c?.el;
    const sol = ce?.querySelector('.c8-sol')?.textContent ?? '', hr = ce?.querySelector('.c8-hour')?.textContent ?? '';
    const sv = (sol.replace(/\D/g, '') || '1').padStart(3, ' ') + '  ' + hr; if (this.sol.textContent !== sv) this.sol.textContent = sv;
    const nm = String(this.g.regionName ?? 'SETTLEMENT').toUpperCase() + '  ' + sol; if (this.name.textContent !== nm) this.name.textContent = nm;
    const alert = ce?.querySelector('.c8-st')?.textContent ?? ''; const show = /low|fail|starv|blackout|breach|danger/i.test(alert) ? alert : '';
    if (this.al.textContent !== show) this.al.textContent = show;
    const qt = document.querySelector('.qt7') as HTMLElement | null, none = !qt || qt.classList.contains('empty') || qt.getBoundingClientRect().height < 4; const ct = none ? 'ORDERS\n\nNo orders pinned yet.' : '';
    if (this.cardTx.textContent !== ct) { this.cardTx.textContent = ct; this.cardTx.style.whiteSpace = 'pre'; }
    LEVERS.forEach(([id], i) => { const lk = !!this.p.dock?.icon(id)?.classList.contains('lock'); this.levers[i].classList.toggle('lock', lk); });
  }
  key(k: string) {
    const i = LEVERS.findIndex((l) => l[1].toLowerCase() === k); if (i < 0) return;
    const lv = this.levers[i]; lv.classList.add('pull'); uiSfx('clunk', 0.45); setTimeout(() => lv.classList.remove('pull'), 180);
  }
  dispose() { this.el.remove(); document.body.classList.remove('h11-on'); }
}
