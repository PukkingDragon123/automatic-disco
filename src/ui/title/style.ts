// The title's CSS (MENU v8). OW Text (small) and OW Sub (large) through the kit's ink-outlined text classes; every box is a kit
// housing; motion is eased with a small overshoot; the intro and the panels slide, never pop.
export const TITLE_CSS = /* css */`
.tt { position: fixed; inset: 0; z-index: 3; pointer-events: none; color: #e8e2c8; font-family: 'OW Text', monospace; }
.tt > * { pointer-events: auto; }
.tt .tt-scrim, .tt .tt-grain { pointer-events: none; }
/* the pixel faces snapped to whole multiples of their grids on the device (title.zoom sets the sizes from uiFont: OW Text
   on its 9 px grid, OW Sub on its 27 px one), the ink outline one font pixel in whole device px */
.tt .k7-t16 { font-size: var(--f16, 18px); line-height: var(--l16, 20px); text-shadow: var(--ts16); }
.tt .k7-t32 { font-size: var(--f32, 27px); line-height: var(--l32, 33px); text-shadow: var(--ts32); }
.tt .k7-t16.kp-p, .tt .kp-st .kp-st-t { line-height: var(--l16, 18px); }
/* key hints: floating amber glyphs (the kit style; no keycap) */
.tt .kp-kh span.k7-t16 { color: #b8bcae; }
.tt-scrim { position: absolute; inset: 0;
  background: linear-gradient(90deg, rgba(1,2,5,.86) 0%, rgba(1,2,5,.62) 22%, rgba(1,2,5,.18) 44%, rgba(1,2,5,0) 58%),
              linear-gradient(0deg, rgba(1,2,5,.65) 0%, rgba(1,2,5,0) 18%),
              linear-gradient(180deg, rgba(1,2,5,.45) 0%, rgba(1,2,5,0) 16%);
  transition: opacity .6s; }
.tt.tt-open .tt-scrim { background: linear-gradient(90deg, rgba(1,2,5,.9) 0%, rgba(1,2,5,.7) 30%, rgba(1,2,5,.35) 60%, rgba(1,2,5,.2) 100%); }

/* ---- the logo */
.tt-logo { position: absolute; left: 50px; top: 34px; transform-origin: 0 0; transition: transform .55s cubic-bezier(.2,.9,.25,1.05), opacity .4s; opacity: 0; pointer-events: none !important; }
.tt.s-logo .tt-logo { opacity: 1; }
.tt-wm { position: relative; margin-left: -14px; }
.tt-mech { filter: drop-shadow(0 6px 10px rgba(0,0,0,.65)) drop-shadow(0 0 1px rgba(0,0,0,.9)); }
.tt-wm-cv { display: block; }
.tt-subl { width: 560px; display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: -2px 0 0 18px; opacity: 0; transform: translateY(6px); transition: opacity .7s, transform .7s cubic-bezier(.2,.9,.3,1.2); }
.tt-subl canvas { flex: 1 1 auto; min-width: 20px; }
.tt.s-sub .tt-subl { opacity: 1; transform: none; }
.tt-prog.k7-t16 { color: #f0b860; letter-spacing: 4px; white-space: nowrap; }
.tt.tt-open .tt-logo { opacity: 0; transform: translateY(-24px); }

/* ---- the nav: a machined console in 3D (navConsole.ts); the labels are DOM laid over its wings */
.tt-nav { position: absolute; left: 24px; top: 196px; width: 440px; opacity: 0; transform: translateX(-40px); transition: opacity .5s, transform .6s cubic-bezier(.2,.9,.25,1.12), top .5s cubic-bezier(.2,.9,.25,1.05); }
.tt.s-nav .tt-nav { opacity: 1; transform: none; }
.tt.tt-open .tt-nav { top: 28px; }
.tt-console { position: absolute; left: 0; top: 0; filter: drop-shadow(0 10px 14px rgba(0,0,0,.6)); pointer-events: none; }
.tt-item { position: absolute; display: flex; align-items: center; box-sizing: border-box; padding-left: 14px; cursor: pointer; }
.tt-tx { min-width: 0; transition: opacity .25s, transform .2s cubic-bezier(.3,1.5,.5,1); }
.tt-nm { display: block; color: #d8d2bc; transition: color .15s; white-space: nowrap; }
.tt-item.prim .tt-nm { color: #f2e6c4; }
.tt-sub.k7-t16 { display: block; color: #8fc8d8; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tt-item.on .tt-nm { color: #fff6da; text-shadow: 0 0 1px #000, 1px 1px 0 #07080b, -1px -1px 0 #07080b, 1px -1px 0 #07080b, -1px 1px 0 #07080b, 0 0 14px rgba(255,180,80,.45); }
.tt-item.on .tt-tx { transform: translateX(4px); }
.tt-item.dis .tt-nm { color: #6c6e66; }
.tt-item.dis .tt-sub { color: #5a6264; }
.tt-item.latched .tt-nm { color: #ffd890; }
.tt.tt-open .tt-item .tt-tx { opacity: 0; pointer-events: none; }
.tt-item.deny { animation: tt-deny .32s; }
@keyframes tt-deny { 20% { margin-left: -6px; } 45% { margin-left: 5px; } 70% { margin-left: -3px; } }
/* ---- the continue card */
.tt-card { position: absolute; left: 486px; top: 220px; width: 330px; opacity: 0; transform: translateX(-16px); pointer-events: none !important; transition: opacity .25s, transform .35s cubic-bezier(.2,.9,.25,1.2), top .28s cubic-bezier(.25,1.35,.45,1); }
.tt-card.on { opacity: 1; transform: none; }
.tt-cardp { width: 100%; }
.tt-shot { position: relative; height: 168px; margin: 0 0 8px; background: #05070a; box-shadow: inset 0 0 0 2px #07080b, inset 0 2px 0 3px #1a1e22, 0 1px 0 rgba(255,255,255,.08); overflow: hidden; display: grid; place-items: center; }
.tt-shot img { width: 100%; height: 100%; object-fit: cover; display: block; }
.tt-shot.globe { background: radial-gradient(circle at 50% 60%, #12202c, #05070a 70%); }
.tt-shot::after { content: ''; position: absolute; inset: 0; background: linear-gradient(160deg, rgba(200,230,255,.10), rgba(255,255,255,0) 40%), linear-gradient(0deg, rgba(0,0,0,.45), rgba(0,0,0,0) 40%); pointer-events: none; }
.tt-shot-tag.k7-t16 { position: absolute; left: 8px; bottom: 6px; z-index: 1; color: #ffd890; }
.tt-cname.k7-t16 { color: #fff0c8 !important; margin: 0 !important; }

/* ---- the footer */
.tt-foot { position: absolute; right: 22px; bottom: 18px; opacity: 0; transition: opacity .7s; pointer-events: none !important; }
.tt.tt-open .tt-foot { opacity: 0 !important; }
.tt.s-foot .tt-foot { opacity: 1; }
.tt-ver.k7-t16 { color: #7f8a88; display: flex; align-items: center; gap: 8px; letter-spacing: 1px; }
.tt-lnk { width: 7px; height: 7px; background: #4cff78; box-shadow: 0 0 0 1px #050607, 0 0 8px #4cff78; animation: kp-blink 1.6s steps(2) infinite; }
.tt-keys { display: flex; gap: 2px; margin-top: 6px; justify-content: flex-end; }
.tt-foot .tt-ver { justify-content: flex-end; }
.tt.tt-leave .tt-foot, .tt.tt-leave .tt-nav, .tt.tt-leave .tt-logo, .tt.tt-leave .tt-card { opacity: 0 !important; transform: translateX(-40px); transition: opacity .5s, transform .6s cubic-bezier(.5,0,.8,.2); }
.tt.tt-leave .tt-scrim { opacity: 0; }

/* ---- the panel host: kit panels slide in beside the nav */
.tt-host { position: absolute; left: 146px; top: 22px; right: 22px; bottom: 22px; pointer-events: none !important; display: flex; align-items: stretch; }
.tt-host > * { pointer-events: auto; }
.tt-pane { position: relative; flex: 0 1 1180px; max-width: 1180px; min-width: 0; display: flex; flex-direction: column; opacity: 0; transform: translateX(70px); transition: transform .42s cubic-bezier(.2,.9,.25,1.08), opacity .3s; }
.tt-pane.in { opacity: 1; transform: none; }
.tt-pane.out { opacity: 0; transform: translateX(50px); transition: transform .26s cubic-bezier(.5,0,.8,.3), opacity .22s; }
.tt-pane > .kp-body, .tt-pane > .tp-body { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.tt-scroll { overflow-y: auto; overflow-x: hidden; min-height: 0; scrollbar-width: thin; scrollbar-color: #8a7040 #0a0c0e; padding-right: 6px; }
.tt-scroll::-webkit-scrollbar { width: 8px; } .tt-scroll::-webkit-scrollbar-track { background: #07090b; box-shadow: inset 0 0 0 1px #1c2024; } .tt-scroll::-webkit-scrollbar-thumb { background: linear-gradient(90deg, #6a5228, #c8a050, #6a5228); box-shadow: inset 0 0 0 1px #07080b; }
.tt-cols { display: grid; gap: 18px; flex: 1; min-height: 0; }
.tt-col { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.tt-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.tt-tabs { display: flex; gap: 6px; margin: 0 0 10px; flex-wrap: wrap; align-items: center; }
.tt-tabs .tt-tabhint { margin-left: auto; }
.tt-foot2 { display: flex; align-items: center; gap: 12px; margin-top: 10px; padding-top: 10px; box-shadow: inset 0 2px 0 #060708, inset 0 3px 0 rgba(150,160,150,.18); }
.tt-foot2 .kp-st { flex: 1; margin: 0; }
.tt-pf { outline: 2px solid #ffc860 !important; outline-offset: 3px; box-shadow: 0 0 14px rgba(255,190,80,.55); }
.tt-black { position: fixed; inset: 0; background: #000; z-index: 9990; transition: opacity .85s; pointer-events: none; }
.tt-black.off { opacity: 0; }
.tt-veil { position: absolute; inset: 0; z-index: 20; background: rgba(1,2,5,.55); display: grid; place-items: center; animation: tt-fade .2s; }
@keyframes tt-fade { from { opacity: 0; } }
.tt-confirm { width: 500px; animation: tt-pop .32s cubic-bezier(.2,.9,.3,1.3); }
@keyframes tt-pop { from { transform: scale(.9) translateY(10px); opacity: 0; } }
.tt-crow { display: flex; justify-content: flex-end; gap: 14px; margin-top: 12px; }
/* a well for pictures and fields: a sunk recess */
.tt-well { background: #05070a; box-shadow: inset 0 0 0 2px #07080b, inset 0 2px 0 3px #161a1e, 0 1px 0 rgba(255,255,255,.08); }
.tt-input { font-family: 'OW Sub', monospace; font-size: var(--f32, 27px); line-height: var(--l32, 33px); height: calc(var(--l32, 33px) + 6px); padding: 0 12px; color: #ffe8a8; background: #05070a; border: 0; outline: 0; letter-spacing: 3px; text-transform: uppercase; box-shadow: inset 0 0 0 2px #07080b, inset 0 3px 0 3px #14181c, 0 1px 0 rgba(255,255,255,.1); text-shadow: 0 0 8px rgba(255,200,90,.45); caret-color: #ffc860; -webkit-font-smoothing: none; }
.tt-input::placeholder { color: #5a5444; }
.tt-input:focus { box-shadow: inset 0 0 0 2px #07080b, inset 0 3px 0 3px #14181c, 0 0 0 2px #c89a40, 0 0 14px rgba(255,180,70,.35); }
/* V9 4.2: the Blender logo (1800 x 660 render) drops in with a clunk; the nav console sits under it */
.tt-wm.tt-ind { margin: 0 0 0 -16px; }
.tt-logo-im { display: block; width: 640px; height: auto; filter: drop-shadow(0 6px 0 rgba(0,0,0,.35)) drop-shadow(0 14px 22px rgba(0,0,0,.55)); }
.tt.s-logo .tt-logo-im { animation: tt-clunk .55s cubic-bezier(.3,1.4,.5,1) both; }
@keyframes tt-clunk { 0% { transform: translateY(-40px); opacity: 0; } 60% { transform: translateY(3px); opacity: 1; } 100% { transform: none; } }
.tt-logo { left: 30px; top: 18px; }
.tt-nav { top: 262px; }
.tt-card { top: 268px; }
`;
