// UI KIT · CSS. Body text is pixel text at its crisp size with an 8-way ink outline (k7-t16: OW Text, Pixeloid Sans, at
// 18 px); headings (k7-t32, k7-t48) are spray-stencilled in the industrial kit's stencil face (V9.md 4.2). The floating
// icon, the rolling counter, the floating numbers, badges, and the console-kit dressing of screens that paint their own
// 2D parts. Injected once by installKitStyle().
import { indKitURL, installIndFonts } from './ind2d';

let done = false;
const ink = (px: number, c = 'var(--k7-ink)') => {
  const o: string[] = [];
  for (let y = -px; y <= px; y += px) for (let x = -px; x <= px; x += px) if (x || y) o.push(`${x}px ${y}px 0 ${c}`);
  return o.join(', ');
};
const extrude = (px: number, n: number, col: string) => { const o: string[] = []; for (let k = 1; k <= n; k++) o.push(`${px * k}px ${px * (k + 1)}px 0 ${col}`); return o.join(', '); };
/** the charcoal plate of the industrial kit as a border-image source */
const PD = `url("${indKitURL('plate_dark')}")`;
export function installKitStyle() {
  if (done) return; done = true;
  installIndFonts();
  // a button clicked with the pointer keeps the keyboard focus in the browser, and Space / Enter then "click" it again:
  // after a click on a dock slot, Space (pause) reopened that mode; after a click on the pause key, Space toggled twice.
  // Pointer clicks hand the focus back to the page (keyboard focus by Tab still works)
  if (typeof window !== 'undefined') addEventListener('pointerup', () => {
    const a = document.activeElement;
    if (a instanceof HTMLButtonElement || (a instanceof HTMLElement && a.getAttribute('role') === 'button')) setTimeout(() => { if (document.activeElement === a) a.blur(); }, 0);
  }, true);
  const st = document.createElement('style');
  st.id = 'k7-kit-style';
  st.textContent = `
:root { --k7-ink: #08090c; --k7-cream: #f2ead2; --k7-warm: #ffe7a8; --k7-dim: #b9ad8f; --k7-red: #e36a4c; --k7-amber: #ffc560; --k7-green: #9fe08a; --k7-blue: #a8c4db; }
.k7-t16, .k7-t32, .k7-t48 { font-family: 'OW Text', monospace; font-weight: normal; color: var(--k7-cream); white-space: nowrap; -webkit-font-smoothing: none; font-smooth: never; text-rendering: optimizeSpeed; letter-spacing: 0; }
.k7-t16 { font-size: 18px; line-height: 18px; text-shadow: ${ink(2)}, ${extrude(2, 1, 'var(--k7-ink)')}; }
.k7-t32 { font-family: 'OW Sub', monospace; font-size: 27px; line-height: 33px; text-shadow: ${ink(2)}, ${extrude(2, 1, 'var(--k7-ink)')}; }
.k7-t48 { font-family: 'OW Head', monospace; font-size: 41px; line-height: 49px; text-shadow: ${ink(3)}, ${extrude(3, 1, 'var(--k7-ink)')}; }
/* the floating name: a stepped brown extrusion under the ink, tipped back a little (the world text's letters) */
.k7-name { display: block; transform: perspective(240px) rotateX(14deg); transform-origin: 50% 0; transition: transform .22s cubic-bezier(.2,.9,.3,1.4), color .15s; }
.k7-name.k7-t32 { text-shadow: ${ink(2)}, 2px 4px 0 #3a2a14, 4px 6px 0 var(--k7-ink), 0 10px 10px rgba(0,0,0,.55); }
.k7-name.k7-t16 { text-shadow: ${ink(2)}, 2px 4px 0 #3a2a14, 2px 5px 0 var(--k7-ink), 0 6px 6px rgba(0,0,0,.5); }

/* the floating icon: the 3D model over its shadow, its name floating under it; no box, tile or key */
.k7-fi { position: relative; display: inline-flex; flex-direction: column; align-items: center; gap: 0; margin: 0; padding: 0; border: 0; background: none; outline: none;
  cursor: pointer; pointer-events: auto; -webkit-tap-highlight-color: transparent; --glow: #ffd27a; }
.k7-fi, .k7-fi * { border-radius: 0 !important; }
.k7-fi .k7-ic { position: relative; display: block; line-height: 0; transition: transform .24s cubic-bezier(.2,.9,.3,1.5), filter .18s ease; transform-origin: 50% 90%; }
.k7-fi .k7-bob { position: relative; z-index: 1; display: block; animation: k7-bob 3.6s ease-in-out var(--ph, 0s) infinite alternate; }
.k7-fi .k7-model, .k7-fi .k7-sh { display: block; image-rendering: pixelated; pointer-events: none; }
.k7-fi .k7-sh { position: absolute; left: 50%; bottom: -2px; z-index: 0; transform: translateX(-50%); animation: k7-shade 3.6s ease-in-out var(--ph, 0s) infinite alternate; transition: opacity .2s; }
@keyframes k7-bob { from { transform: translateY(2px); } to { transform: translateY(-4px); } }
@keyframes k7-shade { from { opacity: .95; } to { opacity: .7; } }
.k7-fi .k7-name { position: relative; z-index: 2; margin-top: -6px; color: #efe4c4; pointer-events: none; }
.k7-fi .k7-glow { position: absolute; left: 50%; bottom: -14px; width: 150%; height: 70%; transform: translateX(-50%) scale(.6); z-index: 0; opacity: 0; pointer-events: none; transition: opacity .2s, transform .25s cubic-bezier(.2,.9,.3,1.4);
  background: radial-gradient(ellipse 50% 40% at 50% 60%, color-mix(in srgb, var(--glow) 55%, transparent), color-mix(in srgb, var(--glow) 18%, transparent) 55%, transparent 75%); }
.k7-fi.hot .k7-glow, .k7-fi:focus-visible .k7-glow { opacity: 1; transform: translateX(-50%) scale(1); }
.k7-fi.hot .k7-ic, .k7-fi:focus-visible .k7-ic { transform: translateY(-14px); filter: brightness(1.2) drop-shadow(0 0 3px color-mix(in srgb, var(--glow) 90%, transparent)) drop-shadow(0 0 10px color-mix(in srgb, var(--glow) 60%, transparent)); }
.k7-fi.hot .k7-sh { opacity: .45; }
.k7-fi.hot .k7-name, .k7-fi:focus-visible .k7-name { color: #fff4cf; transform: perspective(240px) rotateX(6deg) translateY(-3px); }
.k7-fi.down .k7-ic { transform: translateY(2px) scale(.97); filter: brightness(1.35) drop-shadow(0 0 10px var(--glow)); transition-duration: .05s; }
.k7-fi.on .k7-ic { filter: brightness(1.12) drop-shadow(0 0 7px color-mix(in srgb, var(--glow) 60%, transparent)); }
.k7-fi.on .k7-name { color: #ffe39a; }
.k7-fi.lock { cursor: default; }
.k7-fi.lock .k7-model { filter: grayscale(.85) brightness(.6); }
.k7-fi.lock .k7-name { color: #8f8670; }
.k7-fi .k7-badge { position: absolute; right: 2px; top: 4px; z-index: 3; pointer-events: none; image-rendering: pixelated; }
.k7-fi .k7-badge.pulse { animation: k7-pulse 1.1s ease-in-out infinite; }
@keyframes k7-pulse { 50% { transform: translateY(-3px) scale(1.08); filter: brightness(1.25); } }
.k7-fi .k7-hint { position: absolute; left: 50%; top: -4px; transform: translateX(-50%); z-index: 3; opacity: 0; transition: opacity .15s; pointer-events: none; color: #ffd98a; }
.k7-fi.hot .k7-hint { opacity: 1; }
.k7-fi.k7-keyed .k7-hint { opacity: .9; top: auto; bottom: -20px; color: #1a1408; text-shadow: none; background: #d8ceb0; padding: 0 5px; line-height: 18px; box-shadow: inset -1px -2px 0 #8a8068, inset 1px 1px 0 #fff4d8, 0 0 0 1px #0a0b0c, 1px 2px 0 #0a0b0c; }
.k7-fi.k7-keyed.hot .k7-hint { opacity: 1; background: #f2e6c0; }
@media (prefers-reduced-motion: reduce) { .k7-fi .k7-bob, .k7-fi .k7-sh { animation: none; } }

/* the rolling counter: digit columns, whole-pixel offsets set by juice.ts */
.k7-count { display: inline-flex; vertical-align: top; }
.k7-count .k7-col { display: inline-block; overflow: hidden; text-align: center; transition: width .18s ease-out; }
.k7-t16.k7-count .k7-col { height: 20px; margin: 0 -1px; }
.k7-t32.k7-count .k7-col { height: 38px; margin: 0 -2px; }
.k7-t48.k7-count .k7-col { height: 54px; margin: 0 -3px; }
.k7-count .k7-strip { display: flex; flex-direction: column; will-change: transform; }
.k7-count .k7-strip i { display: block; font-style: normal; color: inherit; }
.k7-t16.k7-count .k7-strip i { height: 20px; line-height: 18px; }
.k7-t32.k7-count .k7-strip i { height: 38px; line-height: 35px; }
.k7-t48.k7-count .k7-strip i { height: 54px; line-height: 51px; }

.k7-float { position: fixed; z-index: 9100; pointer-events: none; transform: translate(-50%, 0); }
.k7-tip { position: fixed; z-index: 9200; pointer-events: none; transform: translate(-50%, -100%); opacity: 0; transition: opacity .12s; }
.k7-tip.on { opacity: 1; }

/* V9 4.2 · the industrial console: a floating icon is an object on a charcoal push key (pressed in while its mode is on),
   its name stencilled on an embossed aluminium plate; the dock and the pause keys dress their own (hud7) */
:is(.k7-fi):not(.d8-bay .k7-fi):not(.p9 .k7-fi) .k7-ic::before { content: ''; position: absolute; left: 50%; top: 50%; width: calc(100% + 16px); height: calc(100% + 16px); transform: translate(-50%, -50%); z-index: 0; pointer-events: none; background: url("${indKitURL('key_up')}") center / 100% 100% no-repeat; filter: drop-shadow(0 2px 2px rgba(0,0,0,.5)); }
:is(.k7-fi.on, .k7-fi.down):not(.d8-bay .k7-fi):not(.p9 .k7-fi) .k7-ic::before { background-image: url("${indKitURL('key_down')}"); }
:is(.k7-fi):not(.d8-bay .k7-fi):not(.p9 .k7-fi) .k7-sh { display: none; }
:is(.k7-fi):not(.d8-bay .k7-fi):not(.p9 .k7-fi) .k7-name { transform: none !important; margin-top: 6px; padding: 1px 7px 0; border: 5px solid transparent; border-image: url("${indKitURL('nameplate')}") 24 fill / 5px round; font-family: 'IND Stencil', monospace; font-size: 13px; line-height: 15px; letter-spacing: .12em; text-transform: uppercase; color: #1b1a16; text-shadow: 0 1px 0 rgba(255,250,230,.35); -webkit-font-smoothing: antialiased; white-space: nowrap; }
:is(.k7-fi.hot, .k7-fi.on):not(.d8-bay .k7-fi):not(.p9 .k7-fi) .k7-name { color: #000; }
:is(.k7-fi.lock):not(.d8-bay .k7-fi):not(.p9 .k7-fi) .k7-name { color: #5a5444; }
:is(.k7-fi):not(.d8-bay .k7-fi):not(.p9 .k7-fi) .k7-hint { font-family: 'IND Stencil', monospace; font-size: 11px; line-height: 15px; letter-spacing: .08em; padding: 0 5px; color: #ebe3c9; background: #1c1e1f; box-shadow: inset 0 0 0 1px #45494b, 0 1px 0 #000; text-shadow: none; -webkit-font-smoothing: antialiased; }
/* headings and big labels are spray-stencilled (the rolling counters keep their stamped digits) */
:is(.k7-t32, .k7-t48):not(.k7-count) { font-family: 'IND Stencil', 'OW Sub', monospace; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; -webkit-font-smoothing: antialiased; text-rendering: auto; }
.k7-t32:not(.k7-count) { font-size: 28px; text-shadow: 0 2px 0 rgba(0,0,0,.75), 0 0 2px rgba(0,0,0,.6); }
.k7-t48:not(.k7-count) { font-size: 44px; letter-spacing: .14em; text-shadow: 0 3px 0 rgba(0,0,0,.7), 0 0 3px rgba(0,0,0,.6); }
.k7-name.k7-t48 { transform: none; }

/* screens that dress their own 2D parts get the console kit too (CSS hooks only; their code and 3D are untouched) */
/* the splice lab's overlay (src/scenes/lab.ts): charcoal plates, icons on key caps, stencilled words */
body .sl-ttl, body .sl-steps, body .sl-bot, body .sl-tip { background: none; box-shadow: none; border: 9px solid transparent; border-image: ${PD} 40 fill / 9px round; filter: drop-shadow(0 3px 4px rgba(0,0,0,.5)); }
body .sl-ttl { padding: 0 10px 0 4px; }
body .sl-ttl .k7-t32 { font-size: 23px; line-height: 28px; color: #f2b518; }
body .sl-steps { padding: 0 2px; gap: 2px; }
body .sl-steps .ar { font: 800 15px 'IND Stencil', monospace; letter-spacing: -.1em; color: #f2b518; padding: 0 2px 14px; }
body .sl-fi { padding: 0 3px; gap: 2px; }
body .sl-fi > canvas, body .sl-fi > img { box-sizing: content-box; padding: 7px; background: url("${indKitURL('key_up')}") center / 100% 100% no-repeat; filter: drop-shadow(0 2px 2px rgba(0,0,0,.55)); }
body .sl-fi.on > canvas, body .sl-fi.on > img { background-image: url("${indKitURL('key_down')}"); filter: drop-shadow(0 0 6px rgba(242,181,24,.6)) drop-shadow(0 2px 2px rgba(0,0,0,.55)); }
body .sl-fi span { font: 800 13px/15px 'IND Stencil', monospace; letter-spacing: .12em; color: #e3dcc4; text-shadow: 0 1px 0 #000, 0 0 3px rgba(0,0,0,.8); -webkit-font-smoothing: antialiased; }
body .sl-fi.on span { color: #f2b518; }
body .sl-bot { padding: 0 4px; bottom: 10px; }
body .sl-say { font: 800 16px/20px 'IND Stencil', monospace; letter-spacing: .06em; color: #ffbe3a; text-shadow: 0 0 5px rgba(255,170,40,.4), 0 1px 0 #000; -webkit-font-smoothing: antialiased; }
body .sl-say.err { color: #ff6a4a; text-shadow: 0 0 5px rgba(255,75,50,.45), 0 1px 0 #000; }
body .sl-say.ok { color: #7ee676; text-shadow: 0 0 5px rgba(102,214,94,.4), 0 1px 0 #000; }
body .sl-plate .n { font: 800 17px 'IND Stencil', monospace; letter-spacing: .1em; text-transform: uppercase; text-shadow: 0 1px 0 #000, 0 0 4px rgba(0,0,0,.8); }
body .sl-plate .r { font: 800 12px 'IND Stencil', monospace; letter-spacing: .12em; }
body .sl-tip { padding: 0 4px; font: 800 15px 'IND Stencil', monospace; letter-spacing: .08em; color: #f2b518; -webkit-font-smoothing: antialiased; }
body .sl-tip .s { font: 800 12px 'IND Stencil', monospace; letter-spacing: .1em; color: #d8d0b4; }
body .sl-row { background: #0b0d0d; box-shadow: inset 1px 2px 3px rgba(0,0,0,.95), 0 1px 0 rgba(255,255,240,.12); }
body .sl-row:hover { background: #15140e; box-shadow: inset 0 0 0 1px #f2b518, inset 1px 2px 3px rgba(0,0,0,.9); }
body .sl-row.on { box-shadow: inset 0 0 0 2px #f2b518; }
body .sl-row .t .bz-sub { font: 800 12px 'IND Stencil', monospace; letter-spacing: .1em; color: #a69f8a; }
body.sl-open .h7-crumb.on { left: 12px; transform: none; }
/* TROOPS (src/troops): squad and group tags on aluminium data plates, the column heads stencilled */
body .trp-sqtag > .k7-skin, body .trp-gtag > .k7-skin { display: none; }
body .trp-sqtag, body .trp-gtag { height: 14px; padding: 0 6px; border: 5px solid transparent; border-image: url("${indKitURL('nameplate')}") 24 fill / 5px round; filter: drop-shadow(0 1px 1px rgba(0,0,0,.6)); }
body .trp-sqtag .k7-t16, body .trp-gtag .k7-t16 { font: 800 13px/14px 'IND Stencil', monospace; letter-spacing: .12em; color: #1b1a16; text-shadow: 0 1px 0 rgba(255,250,230,.35); -webkit-font-smoothing: antialiased; }
body .trp-gtag.on { filter: drop-shadow(0 0 5px rgba(242,181,24,.85)); }
body .trs-colh.k7-t16 { font: 800 15px/18px 'IND Stencil', monospace; letter-spacing: .12em; color: #f2b518; text-shadow: 0 1px 0 rgba(0,0,0,.8); -webkit-font-smoothing: antialiased; }
body .trs-crumb .k7-t16 { font-family: 'IND Stencil', monospace; font-weight: 800; font-size: 17px; letter-spacing: .1em; text-transform: uppercase; text-shadow: 0 1px 0 #000; -webkit-font-smoothing: antialiased; }
body .trs-compact .trs-hd .k7-t48, body .trs-compact .trs-dcall.k7-t48 { text-shadow: 0 3px 0 rgba(0,0,0,.7), 0 0 3px rgba(0,0,0,.6); }
`;
  document.head.append(st);
}
