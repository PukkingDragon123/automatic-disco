// TITLE v9 · FLOATING NAV. The main menu entries as floating 32 x 32 pixel sprites at 2x hovering over enamel
// plinths, each in its own system colour (continue green, new colony orange, load amber, settings cyan, codex
// magenta, quit red), the name floating beside it in that colour and the hotkey as a small letter. The entries
// drop in one by one with an ease-out-back; the focused one lifts, lights its plinth and glows. With a panel open
// the column folds to the bare icons (the name stays as a tooltip). Pure DOM: no housing, no boxed keys.
import { pxCanvas as pxIcon } from '../icons8/px';
import { pxCanvas } from '../kit/mat';
import { wobble, pop } from '../kit/juice';
import { padPx, accVars, type Sys } from '../hud7/enamel';

const SPR: Record<string, [string, Sys]> = {
  continue: ['hud:drone', 'beasts'], new: ['item:seed_tree', 'build'], load: ['item:tape', 'power'],
  settings: ['hud:wrench', 'path'], codex: ['hud:scroll', 'lab'], quit: ['hud:dish', 'troops'],
};

/** dress a .tt-item: plinth (off/on), sprite, hotkey letter; returns the sprite for the press pop */
export function navIcon(el: HTMLElement, id: string, key: string): HTMLElement {
  css();
  const [k, sys] = SPR[id] ?? ['hud:core', 'base'];
  accVars(el, sys); el.classList.add('n9');
  const dev = Math.max(1, Math.round(devicePixelRatio || 1));
  const ic = (pxIcon(k, 64 * dev) ?? document.createElement('canvas')) as HTMLElement;
  ic.className = 'n9-ic'; ic.style.width = ic.style.height = '64px';
  const w = div('n9-w');
  w.append(pxCanvas(padPx(34, sys, false), 2, 'n9-pad'), pxCanvas(padPx(34, sys, true), 2, 'n9-pad n9-on'), ic);
  const kb = document.createElement('b'); kb.className = 'n9-k'; kb.textContent = key; w.append(kb);
  el.prepend(w);
  el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') wobble(ic); });
  return ic;
}
export const navPress = (ic: HTMLElement | undefined) => { if (ic) pop(ic, 1); };

const div = (c: string) => { const d = document.createElement('div'); d.className = c; return d; };
let done = false;
function css() {
  if (done) return; done = true;
  const O = '-2px 0 #08090c, 2px 0 #08090c, 0 -2px #08090c, 0 2px #08090c, 2px 2px #08090c';
  const s = document.createElement('style'); s.id = 'n9-css';
  s.textContent = `
.tt-nav.n9-nav { display: flex; flex-direction: column; gap: 2px; height: auto !important; }
.tt-nav.n9-nav .tt-item.n9 { position: relative; left: auto !important; top: auto !important; width: auto !important; height: 64px !important; padding-left: 0; gap: 10px; }
.tt.s-nav .tt-item.n9 { animation: n9-in .42s cubic-bezier(.2,.9,.3,1.35) both; animation-delay: calc(var(--i) * 55ms + 80ms); }
@keyframes n9-in { from { opacity: 0; transform: translateX(-36px); } to { opacity: 1; transform: none; } }
.n9-w { position: relative; flex: none; width: 84px; height: 64px; transition: transform .3s cubic-bezier(.2,.9,.3,1.4); transform-origin: 0 50%; }
.n9-pad { position: absolute; left: 7px; bottom: -2px; pointer-events: none; transition: opacity .2s; }
.n9-pad.n9-on { opacity: 0; }
.tt-item.n9:hover .n9-on, .tt-item.n9.on .n9-on { opacity: 1; }
.n9-ic { position: absolute; left: 10px; top: -8px; image-rendering: pixelated; filter: drop-shadow(2px 3px 0 rgba(5,6,8,.6)); transition: transform .22s cubic-bezier(.2,.9,.3,1.6), filter .15s; animation: n9-bob 3.1s ease-in-out infinite alternate; }
.tt-item.n9:nth-child(2n) .n9-ic { animation-delay: -1.3s; } .tt-item.n9:nth-child(3n) .n9-ic { animation-delay: -2.2s; }
@keyframes n9-bob { from { translate: 0 1px; } to { translate: 0 -3px; } }
.tt-item.n9:hover .n9-ic { transform: translateY(-5px); filter: drop-shadow(2px 3px 0 rgba(5,6,8,.6)) drop-shadow(0 0 6px var(--acc)); }
.tt-item.n9.on .n9-ic { transform: translateY(-7px) scale(1.08); filter: drop-shadow(2px 3px 0 rgba(5,6,8,.6)) drop-shadow(0 0 10px var(--acc)); }
.tt-item.n9.dis .n9-ic { filter: grayscale(1) brightness(.6) drop-shadow(2px 3px 0 rgba(5,6,8,.6)); animation: none; }
.tt-item.n9.dis .n9-pad { filter: grayscale(1) brightness(.7); }
.n9-k { position: absolute; right: 2px; top: 0; z-index: 2; font: 18px/18px 'OW Text', monospace; -webkit-font-smoothing: none; color: var(--acc); opacity: .9; text-shadow: ${O}; pointer-events: none; }
.tt-item.n9 .tt-nm { color: var(--acc); }
.tt-item.n9.prim .tt-nm { color: var(--acc-top); }
.tt-item.n9.on .tt-nm { color: #fff6da; text-shadow: 0 0 1px #000, 1px 1px 0 #07080b, -1px -1px 0 #07080b, 1px -1px 0 #07080b, -1px 1px 0 #07080b, 0 0 14px var(--acc); }
.tt-item.n9.dis .tt-nm { color: #6c6e66; }
.tt-item.n9 .tt-sub.k7-t16 { color: var(--acc-top); opacity: .8; }
.tt.tt-open .tt-nav.n9-nav { gap: 0; }
.tt.tt-open .tt-item.n9 { height: 56px !important; }
.tt.tt-open .n9-w { transform: scale(.82); }
.tt.tt-open .n9-k { opacity: 0; }
`;
  document.head.append(s);
}
