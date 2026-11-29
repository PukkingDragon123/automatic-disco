// The title's CSS (MENU v8). Alagard at 16 / 32 px through the kit's ink-outlined text classes; every box is a kit
// housing; motion is eased with a small overshoot; the intro and the panels slide, never pop.
export const TITLE_CSS = /* css */`
.tt { position: fixed; inset: 0; z-index: 3; pointer-events: none; color: #e8e2c8; font-family: 'Alagard', monospace; }
.tt > * { pointer-events: auto; }
.tt .tt-scrim, .tt .tt-grain { pointer-events: none; }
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
.tt-glint { position: absolute; left: 0; top: 0; pointer-events: none; mix-blend-mode: screen; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
  background: linear-gradient(100deg, rgba(255,255,255,0) 42%, rgba(255,244,214,.75) 49%, rgba(255,255,255,.95) 50%, rgba(255,232,190,.6) 51.5%, rgba(255,255,255,0) 58%) no-repeat;
  background-size: 260% 100%; background-position: 160% 0; animation: tt-glint 9s 2.2s infinite; }
@keyframes tt-glint { 0% { background-position: 160% 0; } 16% { background-position: -60% 0; } 100% { background-position: -60% 0; } }
.tt-subl { width: 560px; display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: -2px 0 0 18px; opacity: 0; transform: translateY(6px); transition: opacity .7s, transform .7s cubic-bezier(.2,.9,.3,1.2); }
.tt-subl canvas { flex: 1 1 auto; min-width: 20px; }
.tt.s-sub .tt-subl { opacity: 1; transform: none; }
.tt-prog.k7-t16 { color: #f0b860; letter-spacing: 4px; white-space: nowrap; }
.tt-shipl.k7-t16 { margin: 8px 0 0 12px; color: #9aa6a8; letter-spacing: 2px; opacity: 0; transition: opacity .8s .25s; }
.tt-shipl b { color: #d8e0e0; font-weight: normal; }
.tt.s-sub .tt-shipl { opacity: 1; }
.tt.tt-open .tt-logo { transform: scale(.5); }
.tt.tt-open .tt-shipl { opacity: 0; }

/* ---- the nav */
.tt-nav { position: absolute; left: 40px; top: 236px; width: 360px; transition: top .5s cubic-bezier(.2,.9,.25,1.05); }
.tt.tt-open .tt-nav { top: 104px; }
.tt-item { position: relative; display: grid; grid-template-columns: 64px 1fr; align-items: center; column-gap: 8px; padding: 2px 8px 2px 10px; cursor: pointer;
  opacity: 0; transform: translateX(-36px); transition: opacity .45s calc(var(--i) * 70ms), transform .55s calc(var(--i) * 70ms) cubic-bezier(.2,.9,.25,1.25); }
.tt.s-nav .tt-item { opacity: 1; transform: none; }
.tt-ic { width: 60px; height: 60px; display: grid; place-items: center; transition: transform .25s cubic-bezier(.3,1.6,.5,1), filter .2s; filter: drop-shadow(1px 0 0 #07080b) drop-shadow(-1px 0 0 #07080b) drop-shadow(0 1px 0 #07080b) drop-shadow(0 -1px 0 #07080b) drop-shadow(0 5px 6px rgba(0,0,0,.6)); }
.tt-ic canvas { display: block; }
.tt-tx { min-width: 0; transition: transform .22s cubic-bezier(.3,1.5,.5,1); }
.tt-nm.k7-t32 { position: relative; display: inline-flex; align-items: center; gap: 10px; color: #cfc8b0; transition: color .15s; }
.tt-kc.k7-t16 { color: #1a1408; text-shadow: none; background: #d8ceb0; padding: 0 5px; line-height: 16px; box-shadow: inset -1px -2px 0 #8a8068, inset 1px 1px 0 #fff4d8, 0 0 0 1px #0a0b0c, 1px 2px 0 #0a0b0c; opacity: 0; transform: translateY(2px); transition: opacity .15s, transform .15s; }
.tt-ds.k7-t16 { color: #a9b0a4; white-space: normal; line-height: 18px; max-height: 0; overflow: hidden; opacity: 0; transition: max-height .3s cubic-bezier(.2,.9,.3,1), opacity .25s, margin .3s; }
.tt-item.on .tt-nm { color: #fff6da; }
.tt-item.on .tt-kc { opacity: 1; transform: none; }
.tt-item.on .tt-tx { transform: translateX(10px); }
.tt-item.on .tt-ic { transform: translateY(-2px); filter: drop-shadow(1px 0 0 #07080b) drop-shadow(-1px 0 0 #07080b) drop-shadow(0 1px 0 #07080b) drop-shadow(0 -1px 0 #07080b) drop-shadow(0 6px 8px rgba(0,0,0,.65)) drop-shadow(0 0 12px rgba(255,170,70,.35)); }
.tt-item.on .tt-ds { max-height: 56px; opacity: 1; margin-top: 2px; }
.tt-item.dis .tt-nm { color: #6c6e66; }
.tt-item.dis .tt-ic { filter: grayscale(1) brightness(.55); }
.tt-item.latched .tt-nm { color: #ffd890; }
.tt.tt-open .tt-item .tt-ds { max-height: 0; opacity: 0; margin-top: 0; }
.tt.tt-open .tt-item .tt-kc { display: none; }
.tt.tt-open .tt-item.on .tt-tx { transform: translateX(6px); }
.tt-item.deny { animation: tt-deny .32s; }
@keyframes tt-deny { 20% { transform: translateX(-6px); } 45% { transform: translateX(5px); } 70% { transform: translateX(-3px); } }
/* the selection: a brass rail with a lamp, and the lamp's light washing out along the entry */
.tt-sel { position: absolute; left: 0; right: -30px; top: 0; height: 60px; pointer-events: none; opacity: 0; transition: transform .28s cubic-bezier(.25,1.35,.45,1), height .28s, opacity .3s;
  background: radial-gradient(120% 90% at 0% 50%, rgba(255,176,72,.20), rgba(255,150,60,.07) 45%, rgba(255,150,60,0) 75%); }
.tt.s-foot .tt-sel { opacity: 1; }
.tt-sel::before { content: ''; position: absolute; left: 0; top: 10%; bottom: 10%; width: 4px; background: linear-gradient(180deg, #6a4416, #f0c060 30%, #fff0c0 50%, #f0c060 70%, #6a4416); box-shadow: 0 0 0 1px #07080b, 0 0 12px rgba(255,180,80,.7); }
.tt-sel::after { content: ''; position: absolute; left: -3px; top: calc(50% - 5px); width: 10px; height: 10px; background: radial-gradient(circle at 35% 35%, #fff8e0, #ffb040 55%, #7a3a08); box-shadow: 0 0 0 1px #07080b, 0 0 14px 3px rgba(255,170,60,.65); }
.tt.tt-open .tt-sel { opacity: 0; }

/* ---- the continue card */
.tt-card { position: absolute; left: 420px; top: 220px; width: 330px; opacity: 0; transform: translateX(-16px); pointer-events: none !important; transition: opacity .25s, transform .35s cubic-bezier(.2,.9,.25,1.2), top .28s cubic-bezier(.25,1.35,.45,1); }
.tt-card.on { opacity: 1; transform: none; }
.tt-cardp { width: 100%; }
.tt-shot { position: relative; height: 168px; margin: 0 0 8px; background: #05070a; box-shadow: inset 0 0 0 2px #07080b, inset 0 2px 0 3px #1a1e22, 0 1px 0 rgba(255,255,255,.08); overflow: hidden; display: grid; place-items: center; }
.tt-shot img { width: 100%; height: 100%; object-fit: cover; display: block; }
.tt-shot.globe { background: radial-gradient(circle at 50% 60%, #12202c, #05070a 70%); }
.tt-shot::after { content: ''; position: absolute; inset: 0; background: linear-gradient(160deg, rgba(200,230,255,.10), rgba(255,255,255,0) 40%), linear-gradient(0deg, rgba(0,0,0,.45), rgba(0,0,0,0) 40%); pointer-events: none; }
.tt-shot-tag.k7-t16 { position: absolute; left: 8px; bottom: 6px; z-index: 1; color: #ffd890; }
.tt-cname.k7-t16 { color: #fff0c8 !important; margin: 0 !important; }

/* ---- the transmission card, the footer */
.tt-news { position: absolute; right: 22px; bottom: 20px; width: 360px; opacity: 0; transform: translateY(14px); transition: opacity .6s .2s, transform .6s .2s cubic-bezier(.2,.9,.3,1.2); }
.tt.s-foot .tt-news { opacity: 1; transform: none; }
.tt.tt-open .tt-news, .tt.tt-leave .tt-news { opacity: 0; transform: translateY(14px); pointer-events: none; }
.tt-newsp { cursor: pointer; }
.tt-news-box { position: relative; height: 54px; overflow: hidden; }
.tt-news-r { position: absolute; inset: 0; display: grid; grid-template-columns: 40px 1fr; gap: 6px; align-items: start; transition: transform .45s cubic-bezier(.2,.9,.3,1.1), opacity .35s; }
.tt-news-r.in { animation: tt-nin .45s cubic-bezier(.2,.9,.3,1.1); }
.tt-news-r.out { opacity: 0; transform: translateY(-18px); }
@keyframes tt-nin { from { opacity: 0; transform: translateY(18px); } }
.tt-news-pg.k7-t16 { color: #7f8a88; text-align: right; letter-spacing: 2px; margin-top: 2px; }
.tt-news-k.k7-t16 { color: #9ad8c8; }
.tt-news-k.new.k7-t16 { color: #ffd060; }
.tt-news-r .kp-p { margin: 0 !important; }
.tt-foot { position: absolute; left: 50px; bottom: 18px; opacity: 0; transition: opacity .7s; pointer-events: none !important; }
.tt.s-foot .tt-foot { opacity: 1; }
.tt-ver.k7-t16 { color: #7f8a88; display: flex; align-items: center; gap: 8px; letter-spacing: 1px; }
.tt-lnk { width: 7px; height: 7px; background: #4cff78; box-shadow: 0 0 0 1px #050607, 0 0 8px #4cff78; animation: kp-blink 1.6s steps(2) infinite; }
.tt-keys { display: flex; gap: 2px; margin-top: 6px; }
.tt.tt-leave .tt-foot, .tt.tt-leave .tt-nav, .tt.tt-leave .tt-logo, .tt.tt-leave .tt-card { opacity: 0 !important; transform: translateX(-40px); transition: opacity .5s, transform .6s cubic-bezier(.5,0,.8,.2); }
.tt.tt-leave .tt-scrim { opacity: 0; }

/* ---- the panel host: kit panels slide in beside the nav */
.tt-host { position: absolute; left: 404px; top: 26px; right: 22px; bottom: 58px; pointer-events: none !important; display: flex; align-items: stretch; }
.tt-host > * { pointer-events: auto; }
.tt-pane { position: relative; flex: 0 1 1180px; max-width: 1180px; min-width: 0; display: flex; flex-direction: column; opacity: 0; transform: translateX(70px); transition: transform .42s cubic-bezier(.2,.9,.25,1.08), opacity .3s; }
.tt-pane.in { opacity: 1; transform: none; }
.tt-pane.out { opacity: 0; transform: translateX(50px); transition: transform .26s cubic-bezier(.5,0,.8,.3), opacity .22s; }
.tt-pane > .kp-body { flex: 1; min-height: 0; display: flex; flex-direction: column; }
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
.tt-input { font-family: 'Alagard', monospace; font-size: 32px; line-height: 34px; height: 40px; padding: 0 12px; color: #ffe8a8; background: #05070a; border: 0; outline: 0; letter-spacing: 3px; text-transform: uppercase; box-shadow: inset 0 0 0 2px #07080b, inset 0 3px 0 3px #14181c, 0 1px 0 rgba(255,255,255,.1); text-shadow: 0 0 8px rgba(255,200,90,.45); caret-color: #ffc860; -webkit-font-smoothing: none; }
.tt-input::placeholder { color: #5a5444; }
.tt-input:focus { box-shadow: inset 0 0 0 2px #07080b, inset 0 3px 0 3px #14181c, 0 0 0 2px #c89a40, 0 0 14px rgba(255,180,70,.35); }
`;
