// V9 4.2 · THE INDUSTRIAL KIT. Every panel of the HUD, the title and the pause screen is a physical part of a factory
// control console, modelled and rendered in Blender (tools/blender/ui/kit.py → public/ui/ind/*.png): worn painted steel
// plates with hex bolts (olive, grey, safety yellow, charcoal), a bolted window frame with a rubber gasket, an embossed
// aluminium data plate, hazard trim, cable conduit, analogue gauges with a needle, lamps behind glass lenses, toggle
// switches, heavy push-buttons and push keys, a rotary knob and an intercom grille. Text is minimal, in a stencil face
// (Big Shoulders Stencil, bold condensed) and a stamped-plate face (Black Ops One) for numbers.
// Plates are 9-slices drawn by a ::before layer (`.ind-p` + a paint class), so they never change an element's layout:
//   el.classList.add('ind-p', 'olive')     a painted steel plate under el's content (--ind-b sets the corner size)
//   .ind-fr                                 the bolted window frame OVER el's content (::after)
//   .ind-np                                 the aluminium data plate under el's content
// Safety colours carry meaning: green running / good, amber attention, red danger / locked, blue information.
import { installIndFonts } from '../kit/ind2d';
const B = (import.meta.env.BASE_URL ?? '/') + 'ui/ind/';
export const indURL = (n: string) => `${B}${n}.png`;
export type Paint = 'olive' | 'grey' | 'yellow' | 'dark';
export type LampC = 'green' | 'amber' | 'red' | 'blue';
export type BtnC = 'yellow' | 'green' | 'blue' | 'orange' | 'red';

export function img(name: string, cls = ''): HTMLImageElement {
  const i = document.createElement('img'); i.src = indURL(name); i.alt = ''; i.draggable = false; if (cls) i.className = cls; return i;
}

export type Gauge = { el: HTMLDivElement; ndl: HTMLImageElement; set(frac: number): void };
/** an analogue gauge: the Blender face, its needle turned by CSS (0 → 1 sweeps -135° → +135°), the hub and the glass */
export function gauge(cls = ''): Gauge {
  installIndCSS();
  const el = document.createElement('div'); el.className = 'ind-g' + (cls ? ' ' + cls : '');
  const ndl = img('needle', 'ind-g-n');
  el.append(img('gauge', 'ind-g-f'), ndl, img('gauge_top', 'ind-g-t'));
  let last = NaN;
  return { el, ndl, set(f: number) { const a = Math.round((-135 + 270 * Math.max(0, Math.min(1, f))) * 4) / 4; if (a !== last) { last = a; ndl.style.transform = `rotate(${a}deg)`; } } };
}

export type Lamp = HTMLElement & { set(on: boolean, c?: LampC): void };
/** an indicator lamp: a glass lens in a knurled bezel, lit or dark; its colour may change (green → amber → red) */
export function lamp(c: LampC, cls = ''): Lamp {
  installIndCSS();
  const el = document.createElement('i') as unknown as Lamp; el.className = 'ind-lamp' + (cls ? ' ' + cls : '');
  const off = img(`lamp_${c}_off`, 'ind-l0'), on = img(`lamp_${c}_on`, 'ind-l1');
  el.append(off, on); el.dataset.c = c;
  el.set = (v: boolean, c2?: LampC) => {
    if (c2 && c2 !== el.dataset.c) { el.dataset.c = c2; off.src = indURL(`lamp_${c2}_off`); on.src = indURL(`lamp_${c2}_on`); }
    el.classList.toggle('on', v);
  };
  return el;
}

/** a toggle switch: lever up when its nearest `.on` ancestor (or itself) is on */
export function toggle(cls = ''): HTMLElement {
  installIndCSS();
  const el = document.createElement('span'); el.className = 'ind-tog' + (cls ? ' ' + cls : '');
  el.append(img('toggle_off', 'ind-t0'), img('toggle_on', 'ind-t1'));
  return el;
}

/** a heavy push-button with a glass window (an icon goes in `.ind-btn-win`): pressed while it or an ancestor is `.down`,
 *  pressed with its light guide lit while `.on` */
export function button(c: BtnC, cls = ''): HTMLElement {
  installIndCSS();
  const el = document.createElement('span'); el.className = 'ind-btn' + (cls ? ' ' + cls : '');
  const win = document.createElement('span'); win.className = 'ind-btn-win';
  el.append(img(`btn_${c}_up`, 'ind-b0'), img(`btn_${c}_down`, 'ind-b1'), img(`btn_${c}_lit`, 'ind-b2'), win);
  return el;
}

/** a small square push key (a glyph goes over it) */
export function key(cls = ''): HTMLElement {
  installIndCSS();
  const el = document.createElement('span'); el.className = 'ind-key' + (cls ? ' ' + cls : '');
  el.append(img('key_up', 'ind-k0'), img('key_down', 'ind-k1'));
  return el;
}

export function knob(cls = ''): HTMLImageElement { installIndCSS(); return img('knob', 'ind-knob' + (cls ? ' ' + cls : '')); }

let done = false;
export function installIndCSS() {
  if (done || typeof document === 'undefined') return; done = true;
  installIndFonts();
  const u = (n: string) => `url("${B}${n}")`;
  const s = document.createElement('style'); s.id = 'ind-kit';
  s.textContent = `
:root { --ind-paint: #ebe3c9; --ind-ink: #17150f; --ind-yel: #f2b518; --ind-amb: #ffae1a; --ind-red: #ff4b32; --ind-grn: #66d65e; --ind-blu: #5aa2ff; --ind-dim: #a69f8a;
  --ind-drop: drop-shadow(0 2px 0 rgba(0,0,0,.5)) drop-shadow(0 5px 8px rgba(0,0,0,.4)); }
/* the plates: a 9-slice on a ::before layer; --ind-b is the drawn corner (the bolt sits in it) */
:where(.ind-p, .ind-np, .ind-fr) { position: relative; isolation: isolate; }
.ind-p::before, .ind-np::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; border-style: solid; border-width: var(--ind-b, 20px);
  border-image: ${u('plate_grey.png')} 40 fill / var(--ind-b, 20px) round; filter: var(--ind-drop); }
.ind-p.olive::before { border-image-source: ${u('plate_olive.png')}; }
.ind-p.yellow::before { border-image-source: ${u('plate_yellow.png')}; }
.ind-p.dark::before { border-image-source: ${u('plate_dark.png')}; }
.ind-np::before { border-width: var(--ind-b, 12px); border-image: ${u('nameplate.png')} 24 fill / var(--ind-b, 12px) round; filter: drop-shadow(0 1px 0 rgba(0,0,0,.55)); }
.ind-fr::after { content: ''; position: absolute; inset: calc(var(--ind-fo, 0px) * -1); z-index: 5; pointer-events: none; border-style: solid; border-width: var(--ind-fb, 16px);
  border-image: ${u('frame.png')} 32 / var(--ind-fb, 16px) round; filter: drop-shadow(0 2px 1px rgba(0,0,0,.55)); }
/* glass over a screen: a cool sheen and a hard reflection band */
.ind-glass { position: absolute; inset: 0; z-index: 4; pointer-events: none; background: linear-gradient(128deg, rgba(220,235,240,.16) 0%, rgba(220,235,240,.05) 22%, rgba(220,235,240,0) 23%, rgba(220,235,240,0) 58%, rgba(220,235,240,.06) 59%, rgba(220,235,240,0) 72%); box-shadow: inset 0 0 18px rgba(0,0,0,.65); }
.ind-hz { background: ${u('hazard.png')} repeat-x 0 0 / auto 100%; height: 12px; filter: drop-shadow(0 1px 0 rgba(0,0,0,.5)); }
.ind-cd { background: ${u('conduit.png')} repeat-x 0 0 / auto 100%; height: 24px; }
/* text: spray-stencilled labels and stamped numbers */
.ind-st { font-family: 'IND Stencil', 'OW Text', monospace; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; color: var(--ind-paint);
  text-shadow: 0 0 1px rgba(235,227,201,.55), 0 1px 0 rgba(0,0,0,.55); -webkit-font-smoothing: antialiased; }
.ind-num { font-family: 'IND Plate', 'OW Num', monospace; letter-spacing: .04em; color: var(--ind-paint); text-shadow: 0 1px 0 rgba(0,0,0,.7), 0 0 1px rgba(0,0,0,.8); -webkit-font-smoothing: antialiased; }
.ind-np .ind-st, .ind-st.ink, .ind-p.yellow .ind-st { color: var(--ind-ink); text-shadow: 0 0 1px rgba(23,21,15,.45), 0 1px 0 rgba(255,255,255,.18); }
/* a recessed readout window (black glass in the steel) */
.ind-well { position: relative; background: #0b0d0d; box-shadow: inset 0 2px 3px rgba(0,0,0,.9), inset 0 -1px 0 rgba(255,255,255,.08), 0 1px 0 rgba(255,255,255,.12), 0 -1px 0 rgba(0,0,0,.6); }
/* gauges */
.ind-g { position: relative; width: 58px; height: 58px; flex: none; }
.ind-g > img { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.ind-g-f { filter: drop-shadow(0 2px 1px rgba(0,0,0,.55)); }
.ind-g::after { content: ''; position: absolute; inset: 9%; border-radius: 50%; pointer-events: none; background: radial-gradient(ellipse 60% 40% at 34% 26%, rgba(255,255,255,.32), rgba(255,255,255,0) 70%), linear-gradient(150deg, rgba(255,255,255,0) 55%, rgba(255,255,255,.08) 56%, rgba(255,255,255,0) 70%); }
.ind-g-n { transform-origin: 50% 50%; transition: transform .35s cubic-bezier(.3,1.5,.5,1); filter: drop-shadow(1px 2px 1px rgba(0,0,0,.45)); }
/* lamps */
.ind-lamp { position: relative; display: inline-block; width: 18px; height: 18px; flex: none; }
.ind-lamp > img { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.ind-lamp .ind-l1 { opacity: 0; transition: opacity .12s; }
.ind-lamp.on .ind-l1 { opacity: 1; }
.ind-lamp.on[data-c=green] .ind-l1 { filter: drop-shadow(0 0 4px rgba(102,214,94,.8)); }
.ind-lamp.on[data-c=amber] .ind-l1 { filter: drop-shadow(0 0 4px rgba(255,174,26,.85)); }
.ind-lamp.on[data-c=red] .ind-l1 { filter: drop-shadow(0 0 5px rgba(255,75,50,.9)); }
.ind-lamp.on[data-c=blue] .ind-l1 { filter: drop-shadow(0 0 4px rgba(90,162,255,.85)); }
.ind-lamp.blink.on .ind-l1 { animation: ind-blink 1s steps(2) infinite; }
@keyframes ind-blink { 50% { opacity: 0; } }
/* toggles, buttons, keys, knob */
.ind-tog { position: relative; display: inline-block; width: 27px; height: 38px; flex: none; }
.ind-tog > img { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; filter: drop-shadow(0 2px 1px rgba(0,0,0,.5)); }
.ind-tog .ind-t1, .on > .ind-tog .ind-t0, .on .ind-tog .ind-t0, .ind-tog.on .ind-t0 { opacity: 0; }
.on > .ind-tog .ind-t1, .on .ind-tog .ind-t1, .ind-tog.on .ind-t1 { opacity: 1; }
.ind-btn { position: relative; display: block; width: 72px; height: 72px; flex: none; }
.ind-btn > img { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; filter: drop-shadow(0 3px 2px rgba(0,0,0,.5)); }
.ind-btn .ind-b1, .on .ind-btn .ind-b0, .down .ind-btn .ind-b0 { opacity: 0; }
.on .ind-btn .ind-b1, .down .ind-btn .ind-b1 { opacity: 1; }
.ind-btn .ind-b2, .on .ind-btn .ind-b1 { opacity: 0; }
.on .ind-btn .ind-b2 { opacity: 1; }
.ind-btn-win { position: absolute; left: 50%; top: 50%; width: 36px; height: 36px; margin: -19px 0 0 -18px; display: grid; place-items: center; overflow: hidden; transition: translate .08s; }
.on .ind-btn-win, .down .ind-btn-win { translate: 0 1px; }
.ind-btn-win::after { content: ''; position: absolute; inset: 0; background: linear-gradient(135deg, rgba(230,240,245,.2), rgba(230,240,245,0) 45%); pointer-events: none; }
.ind-key { position: relative; display: inline-block; width: 30px; height: 30px; flex: none; }
.ind-key > img { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; filter: drop-shadow(0 2px 1px rgba(0,0,0,.45)); }
.ind-key .ind-k1, .on > .ind-key .ind-k0, .ind-key.on .ind-k0, :active > .ind-key .ind-k0 { opacity: 0; }
.on > .ind-key .ind-k1, .ind-key.on .ind-k1, :active > .ind-key .ind-k1 { opacity: 1; }
.ind-knob { width: 40px; height: 40px; transition: transform .25s cubic-bezier(.3,1.5,.5,1); filter: drop-shadow(0 3px 2px rgba(0,0,0,.55)); }

/* ---- build mode (V9 4.2): the catalogue, the data sheet and the placing cards are kit panels (the industrial painter,
   kit/ind2d.ts); the VIEW bar's keys fill its whole face, so it is a bare charcoal plate with no title plate */
.bv.kp > .kp-cv { visibility: hidden; }
.bv.kp::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; border-style: solid; border-width: 16px;
  border-image: ${u('plate_dark.png')} 40 fill / 16px round; filter: var(--ind-drop); }
.bk .bk-head .bk-head-t, .bk .kp-sec-t.k7-t16, .bd .kp-sec-t.k7-t16 { font-family: 'IND Stencil', monospace !important; font-size: 14px !important; letter-spacing: .14em; color: var(--ind-yel) !important; text-shadow: 0 1px 0 rgba(0,0,0,.7) !important; -webkit-font-smoothing: antialiased; }
.bk9-tab .bk9-pad { display: none; }
.bk9-tab { isolation: isolate; }
.bk9-tab::before { content: ''; position: absolute; left: 50%; top: 4px; width: 42px; height: 42px; margin-left: -21px; z-index: 0; background: ${u('key_up.png')} center / contain no-repeat; filter: drop-shadow(0 2px 1px rgba(0,0,0,.5)); pointer-events: none; }
.bk9-tab.on::before { background-image: ${u('key_down.png')}; }
.bk9-tab .bk9-ic { animation: none !important; margin-bottom: 1px; transform: none !important; }
.bk9-tab.on .bk9-ic { translate: 0 1px; filter: drop-shadow(0 0 4px rgba(255,174,26,.8)) !important; }
.bk9-tab .bk9-nm { font-family: 'IND Stencil', monospace !important; font-size: 12px !important; line-height: 14px !important; letter-spacing: .12em; color: var(--ind-paint) !important; text-shadow: 0 1px 0 rgba(0,0,0,.75) !important; -webkit-font-smoothing: antialiased; }
.bk9-tab.on .bk9-nm { color: var(--ind-yel) !important; }
.bk9-tab .bk-tab-n { font-family: 'IND Plate', monospace !important; background: var(--ind-yel) !important; color: var(--ind-ink) !important; }
/* the catalogue cards' words: the tier on a stencilled aluminium tag (a dark one on the teaser), the name and the facts
   stencilled on the steel, the built count and the variant stepper in stamped figures */
.bk-card .bk-tier.k7-t16, .bk-card.teaser .bk-tier.k7-t16 { top: 8px; padding: 0 3px; border: 4px solid transparent; border-image: ${u('nameplate.png')} 24 fill / 4px round;
  background: none !important; box-shadow: none !important; filter: drop-shadow(0 1px 1px rgba(0,0,0,.6));
  font: 800 12px/12px 'IND Stencil', monospace !important; letter-spacing: .14em; color: var(--ind-ink) !important; text-shadow: 0 1px 0 rgba(255,250,230,.35) !important; -webkit-font-smoothing: antialiased; }
.bk-card.teaser .bk-tier.k7-t16 { border-image-source: ${u('plate_dark.png')}; border-image-slice: 40 fill; color: var(--ind-amb) !important; text-shadow: 0 1px 0 #000 !important; }
.bk-card .bk-name.k7-t16 { font: 800 16px/18px 'IND Stencil', monospace !important; letter-spacing: .07em; text-transform: uppercase; text-shadow: 0 1px 0 #000, 0 0 3px rgba(0,0,0,.85) !important; -webkit-font-smoothing: antialiased; }
.bk-card .bk-facts.k7-t16 { font: 700 14px/18px 'IND Stencil', monospace !important; letter-spacing: .1em; text-shadow: 0 1px 0 #000 !important; -webkit-font-smoothing: antialiased; }
.bk-card .bk-built.k7-t16, .bk-var.step .bk-vn.k7-t16 { font: 14px/18px 'IND Plate', monospace !important; letter-spacing: .04em; text-shadow: 0 1px 0 #000, 0 0 4px rgba(0,0,0,.8) !important; -webkit-font-smoothing: antialiased; }
/* odometer counters (tools/blender/ui/kit.py odometer): every rolling digit on a matte drum under the slot's shadow
   and glass; the digits stay real type (OW Num) */
:is(.h7-res-n, .s8-total, .c8-odo, .ind-odo) .k7-count .k7-col { position: relative; padding: 0 2px; margin: 0 1px !important;
  background: ${u('odo_cell.png')} 0 0 / 100% 100%; box-shadow: 0 0 0 1px #050505; }
:is(.h7-res-n, .s8-total, .c8-odo, .ind-odo) .k7-count .k7-col::after { content: ''; position: absolute; inset: 0; pointer-events: none;
  background: ${u('odo_shade.png')} 0 0 / 100% 100%; }
.b8 .s8-cell .h7-res-n .k7-count .k7-col, .b8 .s8-cell .h7-res-n .k7-count .k7-col *, .b8 .s8-total .k7-count .k7-col * { color: #ece3cb !important; text-shadow: none !important; }
/* a recessed glass screen behind content (the same Blender bezel the canvas wells use) */
.ind-scr { position: relative; isolation: isolate; }
.ind-scr::before { content: ''; position: absolute; inset: -6px; z-index: -1; pointer-events: none; border-style: solid; border-width: 12px;
  border-image: ${u('screen.png')} 40 fill / 12px stretch; }
`;
  document.head.append(s);
}
