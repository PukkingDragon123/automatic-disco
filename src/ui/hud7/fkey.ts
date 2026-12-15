// HUD v9 · MENU KEYS (V9 4.2: industrial). A menu button is a heavy push-button rendered in Blender (ind.ts): its
// 32 x 32 pixel sprite behind the glass window of a key cap in the system's safety colour, its short name stencilled
// on an aluminium data plate under it, its hotkey stamped on a tag, a lamp lit while it is on.
//   const k = fkey({ icon: 'hud:scroll', name: 'BLUEPRINT', sys: 'path', key: 'V', onClick }); k.setOn(true)
import { pxCanvas as pxIcon } from '../icons8/px';
import { uiSfx, type UiSfx } from '../kit/sound';
import { pop } from '../kit/juice';
import { accVars, type Sys } from './enamel';
import { button, lamp, installIndCSS, type BtnC } from './ind';
import { hudZoom } from './frame8';

export type FKey = HTMLButtonElement & { setOn(on: boolean): void };
/** V9 4.2: a heavy push-button (its key cap in the system's safety colour) with the sprite behind its glass window and
 *  the name stencilled on an aluminium data plate under it; on = pressed in with its lamp lit */
const CAP: Partial<Record<Sys, BtnC>> = { build: 'yellow', power: 'yellow', stores: 'yellow', beasts: 'green', teo: 'green', lab: 'blue', path: 'blue', map: 'blue', troops: 'red', rogue: 'red', hull: 'orange', tool: 'orange' };
export function fkey(o: { icon: string | HTMLCanvasElement; name: string; sys: Sys; key?: string; onClick: () => void; sound?: UiSfx; small?: boolean }): FKey {
  css();
  const b = document.createElement('button') as FKey; b.type = 'button'; b.className = 'f9' + (o.small ? ' f9-s' : ''); accVars(b, o.sys);
  const S = 32, dev = Math.max(1, Math.round((devicePixelRatio || 1) * hudZoom()));
  const ic = typeof o.icon === 'string' ? (pxIcon(o.icon, S * dev) ?? document.createElement('canvas')) : o.icon;
  ic.classList.add('f9-ic'); ic.style.width = ic.style.height = S + 'px';
  const btn = button(CAP[o.sys] ?? 'yellow', 'f9-btn'); btn.querySelector('.ind-btn-win')!.append(ic);
  const led = lamp('green', 'f9-led');
  const nm = document.createElement('span'); nm.className = 'f9-nm ind-np ind-st'; nm.textContent = o.name;
  b.append(btn, nm, led);
  if (o.key) { const k = document.createElement('b'); k.className = 'f9-k'; k.textContent = o.key; b.append(k); }
  b.setOn = (on: boolean) => { if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); led.set(on); if (on) pop(btn, 0.15); } };
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') uiSfx('hover', 0.35); });
  b.addEventListener('pointerdown', () => b.classList.add('down')); b.addEventListener('pointerup', () => b.classList.remove('down')); b.addEventListener('pointerleave', () => b.classList.remove('down'));
  b.addEventListener('click', () => { uiSfx(o.sound ?? 'click', 0.55); o.onClick(); });
  return b;
}

let done = false;
function css() {
  if (done) return; done = true;
  installIndCSS();
  const s = document.createElement('style'); s.id = 'f9-css';
  s.textContent = `
.f9 { position: relative; display: inline-flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 4px; min-width: 84px; height: 104px; padding: 0; margin: 0; border: 0; background: none; cursor: pointer; }
.f9.f9-s { min-width: 64px; height: 84px; }
.f9-btn { width: 68px; height: 68px; }
.f9.f9-s .f9-btn { width: 56px; height: 56px; }
.f9.f9-s .ind-btn-win { width: 30px; height: 30px; margin: -16px 0 0 -15px; }
.f9-ic { display: block; image-rendering: pixelated; filter: drop-shadow(0 0 3px rgba(0,0,0,.6)); }
.f9.f9-s .f9-ic { width: 28px !important; height: 28px !important; }
.f9:hover .f9-btn { filter: brightness(1.12); }
.f9-nm { padding: 3px 9px 2px; --ind-b: 9px; font-size: 12px; line-height: 14px; letter-spacing: .14em; white-space: nowrap; }
.f9-led { position: absolute; right: 0; top: 0; width: 16px; height: 16px; }
.f9-k { position: absolute; left: 0; top: 0; z-index: 2; font-family: 'IND Stencil', monospace; font-size: 11px; line-height: 15px; padding: 0 4px; color: var(--ind-paint); background: #1c1e1f; box-shadow: inset 0 0 0 1px #45494b, 0 1px 0 #000; pointer-events: none; }
`;
  document.head.append(s);
}
