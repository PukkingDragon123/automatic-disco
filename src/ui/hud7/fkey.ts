// HUD v9 · FLOATING KEYS. A menu button as a floating object (Limbophobia's rule: never a boxed key): its 32 x 32
// pixel sprite at 2x (or a given icon canvas) hovering over a small machined plinth whose ring lights in the system's
// colour when the key is on, its short name floating under it in that colour, its hotkey as a small letter beside it.
// Hover lifts and wobbles it with a recorded tick; a press runs the kit's 0.92 -> 1.04 -> 1 pop (juice.ts).
//   const k = fkey({ icon: 'hud:scroll', name: 'BLUEPRINT', sys: 'path', key: 'V', onClick }); k.setOn(true)
import { pxCanvas as pxIcon } from '../icons8/px';
import { pxCanvas } from '../kit/mat';
import { uiSfx, type UiSfx } from '../kit/sound';
import { wobble, pop } from '../kit/juice';
import { padPx, accVars, type Sys } from './enamel';
import { hudZoom } from './frame8';

export type FKey = HTMLButtonElement & { setOn(on: boolean): void };
export function fkey(o: { icon: string | HTMLCanvasElement; name: string; sys: Sys; key?: string; onClick: () => void; sound?: UiSfx; small?: boolean }): FKey {
  css();
  const b = document.createElement('button') as FKey; b.type = 'button'; b.className = 'f9' + (o.small ? ' f9-s' : ''); accVars(b, o.sys);
  const S = o.small ? 32 : 64, dev = Math.max(1, Math.round((devicePixelRatio || 1) * hudZoom()));
  const ic = typeof o.icon === 'string' ? (pxIcon(o.icon, S * dev) ?? document.createElement('canvas')) : o.icon;
  ic.classList.add('f9-ic'); ic.style.width = ic.style.height = S + 'px';
  const pad = pxCanvas(padPx(o.small ? 24 : 36, o.sys, false), 2, 'f9-pad'), padOn = pxCanvas(padPx(o.small ? 24 : 36, o.sys, true), 2, 'f9-pad f9-on');
  const nm = document.createElement('span'); nm.className = 'f9-nm'; nm.textContent = o.name;
  b.append(pad, padOn, ic, nm);
  if (o.key) { const k = document.createElement('b'); k.className = 'f9-k'; k.textContent = o.key; b.append(k); }
  b.setOn = (on: boolean) => { if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); if (on) pop(ic, 0.3); } };
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { uiSfx('hover', 0.35); wobble(ic); } });
  b.addEventListener('click', () => { uiSfx(o.sound ?? 'click', 0.55); o.onClick(); });
  return b;
}

let done = false;
function css() {
  if (done) return; done = true;
  const O = '-2px 0 #08090c, 2px 0 #08090c, 0 -2px #08090c, 0 2px #08090c, 2px 2px #08090c';
  const s = document.createElement('style'); s.id = 'f9-css';
  s.textContent = `
.f9 { position: relative; display: inline-flex; flex-direction: column; align-items: center; justify-content: flex-end; min-width: 84px; height: 104px; padding: 0 0 2px; margin: 0; border: 0; background: none; cursor: pointer; }
.f9.f9-s { min-width: 60px; height: 64px; }
.f9-pad { position: absolute; left: 50%; bottom: 22px; transform: translateX(-50%); pointer-events: none; transition: opacity .2s; }
.f9.f9-s .f9-pad { bottom: 20px; }
.f9-pad.f9-on { opacity: 0; }
.f9:hover .f9-pad.f9-on, .f9.on .f9-pad.f9-on { opacity: 1; }
.f9-ic { position: relative; z-index: 1; display: block; margin-bottom: 14px; image-rendering: pixelated; filter: drop-shadow(2px 3px 0 rgba(5,6,8,.6)); transition: transform .22s cubic-bezier(.2,.9,.3,1.6), filter .15s; animation: f9-bob 3.4s ease-in-out infinite alternate; }
.f9.f9-s .f9-ic { margin-bottom: 8px; }
.f9:nth-child(2) .f9-ic { animation-delay: -1.2s; } .f9:nth-child(3) .f9-ic { animation-delay: -2.1s; }
@keyframes f9-bob { from { translate: 0 1px; } to { translate: 0 -3px; } }
.f9:hover .f9-ic { transform: translateY(-8px); filter: drop-shadow(2px 3px 0 rgba(5,6,8,.6)) drop-shadow(0 0 6px var(--acc)); }
.f9.on .f9-ic { transform: translateY(-6px) scale(1.06); filter: drop-shadow(2px 3px 0 rgba(5,6,8,.6)) drop-shadow(0 0 8px var(--acc)); }
.f9-nm { position: relative; z-index: 1; font: 18px/18px 'OW Text', monospace; -webkit-font-smoothing: none; white-space: nowrap; color: var(--acc); text-shadow: ${O}; transition: color .15s; }
.f9:hover .f9-nm, .f9.on .f9-nm { color: var(--acc-top); }
.f9-k { position: absolute; right: 2px; top: 8px; z-index: 2; font: 18px/18px 'OW Text', monospace; -webkit-font-smoothing: none; color: var(--acc); opacity: .85; text-shadow: ${O}; pointer-events: none; }
`;
  document.head.append(s);
}
