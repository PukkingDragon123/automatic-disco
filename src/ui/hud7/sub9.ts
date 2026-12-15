// HUD v9 · THE SUBTITLE STRIP (src/social/subs.ts keeps the lines, the typing, the choices). V9 4.2: an INTERCOM PLATE.
// The speaker's portrait sits on a dark screen behind glass in a bolted steel window frame; a green TALK lamp in the
// frame's corner lights while the line types; the name is stencilled on an aluminium data plate; the line runs in
// cream on the olive steel plate; a speaker grille is screwed to the plate's right end. A small blinking arrow
// replaces the "click: next" words.
//   const s = skinSub(box, face); s.repaint()
import { img, lamp, installIndCSS } from './ind';

const F = 112; // the portrait window in CSS px

let css = false;
export function skinSub(box: HTMLElement, face: HTMLElement) {
  installIndCSS();
  if (!css) {
    css = true;
    const s = document.createElement('style'); s.id = 'sub9-css';
    s.textContent = `
.sub7.s9 { transition: opacity .18s ease-out, transform .2s cubic-bezier(.2,.9,.3,1.1); transform: translate(-50%, 22px); }
.sub7.s9.on { transform: translate(-50%, 0); }
.sub7.s9 .s8-box { grid-template-columns: ${F}px 1fr 52px; column-gap: 16px; padding: 16px 16px 16px 18px; min-height: ${F + 32}px; align-items: center; --ind-b: 20px; }
.sub7.s9 .s8-box > .k7-skin { display: none !important; }
.sub7.s9 .s8-face { width: ${F}px; height: ${F}px; overflow: visible; background: radial-gradient(ellipse 80% 80% at 45% 40%, #1d2b2a, #060909 75%); align-self: center; --ind-fb: 14px; --ind-fo: 7px; }
.sub7.s9 .s8-face > canvas:not(.s9-bz), .sub7.s9 .s8-face > img:not(.s9-bz) { position: absolute; left: 50%; top: 50%; translate: -50% -50%; transform: none; clip-path: inset(0); max-width: ${F}px; max-height: ${F}px; animation: s9-breathe 2.6s ease-in-out infinite alternate; }
.sub7.s9.talk .s8-face > canvas:not(.s9-bz) { animation: s9-talk .15s steps(2) infinite alternate; }
.sub7.s9 .s8-face > .ind-glass { z-index: 4; }
.sub7.s9 .s9-lamp { position: absolute; right: -10px; bottom: -10px; left: auto; top: auto; width: 20px; height: 20px; z-index: 6; translate: none; }
.sub7.s9 .s9-grille { grid-column: 3; width: 52px; height: 52px; align-self: center; filter: drop-shadow(0 2px 1px rgba(0,0,0,.5)); pointer-events: none; }
@keyframes s9-breathe { from { translate: -50% -50%; } to { translate: -50% calc(-50% - 1px); } }
@keyframes s9-talk { from { translate: -50% -50%; scale: 1 1; } to { translate: -50% calc(-50% - 2px); scale: 1.01 1.03; } }
.sub7.s9 .s8-col { padding: 2px 0 0; gap: 6px; }
.sub7.s9 .s8-head { align-items: center; }
.sub7.s9 .s8-name { position: relative; isolation: isolate; padding: 3px 12px 2px; --ind-b: 10px; font-family: 'IND Stencil', monospace; font-size: 15px; line-height: 17px; letter-spacing: .14em; color: var(--ind-ink) !important; text-shadow: 0 0 1px rgba(23,21,15,.4) !important; }
.sub7.s9 .s8-name::before { content: ''; position: absolute; inset: 0; z-index: -1; border-style: solid; border-width: 10px; border-image: url("${img('nameplate').src}") 24 fill / 10px round; filter: drop-shadow(0 1px 0 rgba(0,0,0,.55)); }
.sub7.s9 .s8-role { display: none; }
.sub7.s9 .s8-head::after { content: ''; flex: 1; }
.sub7.s9 .s8-skip { order: 3; font-size: 0; width: 12px; height: 14px; opacity: 1; background: var(--ind-yel); clip-path: polygon(0 0, 100% 50%, 0 100%); filter: drop-shadow(1px 1px 0 #08090c); animation: s9-nudge .8s steps(2) infinite; }
@keyframes s9-nudge { 50% { translate: 3px 0; } }
.sub7.s9 .s8-text { font-size: 18px; line-height: 22px; min-height: 44px; color: #f2ead2; text-shadow: 0 1px 0 #000, 1px 1px 0 #000, 0 0 2px rgba(0,0,0,.8); }
`;
    document.head.append(s);
  }
  box.parentElement?.classList.add('s9');
  box.classList.add('ind-p', 'olive');
  face.classList.add('ind-fr');
  const glass = document.createElement('i'); glass.className = 'ind-glass s9-bz';
  const talk = lamp('green', 's9-lamp');
  face.append(glass, talk);
  const grille = img('grille', 's9-grille'); box.append(grille);
  // the talk lamp follows the strip's typing state
  const strip = box.parentElement;
  const sync = () => talk.set(!!strip?.classList.contains('talk'));
  const mo = strip ? new MutationObserver(sync) : null; mo?.observe(strip!, { attributes: true, attributeFilter: ['class'] });
  return { repaint() { sync(); }, dispose() { mo?.disconnect(); grille.remove(); } };
}
/** keep the window's glass and lamp when the portrait is swapped */
export function keepBezel(face: HTMLElement): HTMLElement[] { return Array.from(face.querySelectorAll<HTMLElement>('.s9-bz, .s9-lamp')); }
