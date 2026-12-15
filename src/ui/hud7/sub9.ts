// HUD v9 · THE SUBTITLE STRIP (src/social/subs.ts keeps the lines, the typing, the choices). No housing: the speaker's
// portrait in a round brass PORTHOLE (the same bezel as the planet's), overlapping the left end of a slim dark-glass
// strip with a brass bead along its top and bottom that fades out in a dither on the right; the name in the speaker's
// colour, the line in cream. The portrait breathes, bobs while the line types and its lamp blinks; the strip slides
// up with an ease-out-back. A small blinking arrow replaces the "click: next" words.
//   const s = skinSub(box, face); s.repaint()
import { Px, INK, bayer } from '../kit/px';
import { skin, pxCanvas } from '../kit/mat';
import { RAMPS } from '../../art/palette';
import { bezel, lampPx } from './enamel';

const F = 120, BZ = 60; // the porthole in CSS px, its art size

function stripPx(w: number, h: number): Px {
  const p = new Px(w, h), x0 = Math.round(F / 4), y0 = 7, y1 = h - 7, B = RAMPS.brass, S = RAMPS.slate;
  for (let y = y0; y <= y1; y++) for (let x = x0; x < w; x++) {
    const fade = Math.max(0, (x - (w - 30)) / 30);
    if (fade > 0 && bayer(x, y) < fade) continue;
    let c: number, a = 255;
    if (y === y0 || y === y1) c = INK;
    else if (y === y0 + 1) c = B[5];
    else if (y === y0 + 2) c = B[2];
    else if (y === y1 - 1) c = B[1];
    else if (y === y1 - 2) c = B[4];
    else { c = (y & 1) ? S[0] : S[1]; a = 222; if (y === y0 + 3) c = INK; }
    p.set(x, y, c, a);
  }
  // brass clips along the beads
  for (let x = x0 + 40; x < w - 40; x += 56) for (const y of [y0 + 1, y1 - 2]) { p.rect(x, y - 1, 3, 3, B[4]); p.set(x, y - 1, B[5]); p.set(x + 2, y + 1, B[1]); }
  return p;
}

let css = false;
export function skinSub(box: HTMLElement, face: HTMLElement) {
  if (!css) {
    css = true;
    const s = document.createElement('style'); s.id = 'sub9-css';
    s.textContent = `
.sub7.s9 { transition: opacity .18s ease-out, transform .18s cubic-bezier(.34,1.56,.64,1); transform: translate(-50%, 22px) scale(.97); }
.sub7.s9.on { transform: translate(-50%, 0) scale(1); }
.sub7.s9 .s8-box { grid-template-columns: ${F}px 1fr; column-gap: 12px; padding: 0 22px 0 0; min-height: ${F}px; align-items: center; isolation: isolate; }
.sub7.s9 .s8-box > .k7-skin { z-index: -1 !important; filter: drop-shadow(2px 3px 0 rgba(5,6,8,.45)); }
.sub7.s9 .s8-face { width: ${F}px; height: ${F}px; overflow: visible; background: none; align-self: center; }
.sub7.s9 .s8-face > canvas:not(.s9-bz):not(.s9-lamp), .sub7.s9 .s8-face > img { position: absolute; left: 50%; top: 50%; translate: -50% -50%; transform: none; clip-path: circle(45px at 50% 50%); animation: s9-breathe 2.6s ease-in-out infinite alternate; }
.sub7.s9 .s8-face::before { content: ''; position: absolute; inset: 14px; background: radial-gradient(circle at 40% 35%, #2e4a50, #0b1214 72%); clip-path: circle(46px at 50% 50%); }
.sub7.s9.talk .s8-face > canvas:not(.s9-bz):not(.s9-lamp) { animation: s9-talk .15s steps(2) infinite alternate; }
.sub7.s9 .s9-bz { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); translate: none; z-index: 2; image-rendering: pixelated; pointer-events: none; filter: drop-shadow(2px 3px 0 rgba(5,6,8,.55)); }
.sub7.s9 .s9-lamp { position: absolute; right: 12px; bottom: 12px; left: auto; top: auto; transform: none; translate: none; z-index: 3; image-rendering: pixelated; opacity: .35; }
.sub7.s9.talk .s9-lamp { opacity: 1; animation: k8-led .3s steps(2) infinite; filter: drop-shadow(0 0 4px #ffc24a); }
@keyframes s9-breathe { from { translate: -50% -50%; } to { translate: -50% calc(-50% - 1px); } }
@keyframes s9-talk { from { translate: -50% -50%; scale: 1 1; } to { translate: -50% calc(-50% - 2px); scale: 1.01 1.03; } }
.sub7.s9 .s8-col { padding: 16px 0 14px; gap: 4px; }
.sub7.s9 .s8-head { align-items: center; }
.sub7.s9 .s8-name { font-family: 'OW Sub', monospace; font-size: 27px; line-height: 28px; letter-spacing: .02em; text-shadow: -2px 0 #08090c, 2px 0 #08090c, 0 -2px #08090c, 0 2px #08090c, 2px 3px #08090c; }
.sub7.s9 .s8-role { display: none; }
.sub7.s9 .s8-head::after { content: ''; flex: 1; }
.sub7.s9 .s8-skip { order: 3; font-size: 0; width: 12px; height: 14px; opacity: 1; background: #ffd86a; clip-path: polygon(0 0, 100% 50%, 0 100%); filter: drop-shadow(1px 1px 0 #08090c); animation: s9-nudge .8s steps(2) infinite; }
@keyframes s9-nudge { 50% { translate: 3px 0; } }
.sub7.s9 .s8-text { font-size: 18px; line-height: 22px; min-height: 44px; }
`;
    document.head.append(s);
  }
  box.parentElement?.classList.add('s9');
  const bz = new Px(BZ, BZ); bezel(bz, BZ / 2, BZ / 2, BZ / 2, 7, { screws: 6, phase: -Math.PI / 2 });
  face.append(pxCanvas(bz, 2, 's9-bz'), pxCanvas(lampPx('power', true), 2, 's9-lamp'));
  return skin(box, (w, h) => stripPx(w, h));
}
/** keep the porthole's ring and lamp when the portrait is swapped */
export function keepBezel(face: HTMLElement): HTMLElement[] { return Array.from(face.querySelectorAll<HTMLElement>('.s9-bz, .s9-lamp')); }
