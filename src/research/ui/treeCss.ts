// SCREENS v8 · the skill tree's stylesheet (Alagard 16 / 32 with the kit's ink outline; 8 px grid; colours from the kit).
export const TREE_CSS = `
.rt8 { position: fixed; left: 0; top: 0; z-index: 720; overflow: hidden; user-select: none; color: #ece4c8; font-family: 'OW Text', monospace;
  background-color: #15181b; background-repeat: repeat; image-rendering: pixelated; opacity: 0; transition: opacity .22s ease-out; }
.rt8.on { opacity: 1; }
.rt8 canvas { display: block; }
.rt8 .rt8-wipe { position: absolute; inset: 0; z-index: 99; pointer-events: none; background: #08090c; }
.rt8 .rt8-vig { position: absolute; inset: 0; pointer-events: none; z-index: 0; background: radial-gradient(ellipse at 50% 40%, rgba(0,0,0,0) 40%, rgba(0,0,0,.55) 100%); }

/* ---------------------------------------------------------------- top bar */
.rt8-top { position: absolute; z-index: 5; box-sizing: border-box; display: flex; align-items: center; gap: 16px; padding: 0 16px 0 20px; }
.rt8-title { display: flex; flex-direction: column; justify-content: center; min-width: 0; flex: none; padding: 0 16px 0 14px; height: 56px; position: relative; }
.rt8-title .k7-t32 { color: #ffe39a; }
.rt8-crumb { display: flex; gap: 8px; align-items: center; }
.rt8-crumb .k7-t16 { color: #b8b8a0; } .rt8-crumb .here { color: #f2c862; } .rt8-crumb .sep { color: #6a6a5a; }
.rt8-res { display: flex; gap: 8px; flex: 1 1 auto; min-width: 0; }
.rt8-kc { position: relative; flex: 1 1 0; min-width: 0; max-width: 248px; height: 52px; box-sizing: border-box; padding: 6px 10px 6px 54px; display: flex; flex-direction: column; justify-content: center; cursor: help; }
.rt8-kc > .ic { position: absolute; left: 8px; top: 8px; width: 36px; height: 36px; }
.rt8-kc .l1 { display: flex; align-items: baseline; gap: 6px; white-space: nowrap; overflow: hidden; }
.rt8-kc .lab { color: #d8a848; } .rt8-kc .val { color: #fff4d0; } .rt8-kc .unit { color: #9aa294; }
.rt8-kc .rate { color: #8ad890; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .rt8-kc .rate.none { color: #7a8276; }
.rt8-tgt { position: relative; flex: 0 1 300px; min-width: 200px; height: 52px; box-sizing: border-box; padding: 6px 12px 6px 54px; cursor: pointer; display: flex; flex-direction: column; justify-content: center; }
.rt8-tgt > .ic { position: absolute; left: 8px; top: 8px; width: 36px; height: 36px; }
.rt8-tgt .l1 { display: flex; gap: 8px; align-items: baseline; white-space: nowrap; overflow: hidden; }
.rt8-tgt .lab { color: #d8a848; flex: none; } .rt8-tgt .nm { color: #fff4d0; overflow: hidden; text-overflow: ellipsis; }
.rt8-tgt .l2 { display: flex; gap: 8px; align-items: center; white-space: nowrap; }
.rt8-tgt .l2 .k7-t16 { color: #b8b8a0; flex: none; }
.rt8-tgt:hover .nm { color: #ffe39a; }
/* narrow windows (1280): the target block gives the knowledge banks room */
.rt8-top.narrow { gap: 12px; padding-left: 16px; }
.rt8-top.narrow .rt8-tgt { flex: 0 1 236px; min-width: 190px; }
.rt8-top.narrow .rt8-kc { padding-right: 6px; }
.rt8-top.narrow .rt8-crumb .lv, .rt8-top.narrow .rt8-crumb .lvs { display: none; }
.rt8-close { position: relative; flex: none; display: flex; flex-direction: column; align-items: center; cursor: pointer; transition: transform .15s; }
.rt8-close:hover { transform: translateY(-2px); filter: brightness(1.2); }
.rt8-esc { color: #1a1408 !important; text-shadow: none !important; background: #d8ceb0; padding: 0 5px; line-height: 18px; margin-top: -2px; box-shadow: inset -1px -2px 0 #8a8068, inset 1px 1px 0 #fff4d8, 0 0 0 1px #0a0b0c, 1px 2px 0 #0a0b0c; }

/* LED bars (sunk well, lit segments) */
.rt8-led { position: relative; height: 8px; background: #050607; box-shadow: inset 0 1px 0 #000, 0 1px 0 rgba(170,180,170,.18); overflow: hidden; }
.rt8-led > i { position: absolute; left: 1px; top: 1px; bottom: 1px; width: calc((100% - 2px) * var(--k, 0)); background: repeating-linear-gradient(90deg, var(--c, #ffb02a) 0 5px, transparent 5px 7px); box-shadow: 0 0 6px -1px var(--c, #ffb02a); }
.rt8-led > i::after { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 2px; background: repeating-linear-gradient(90deg, rgba(255,255,240,.45) 0 5px, transparent 5px 7px); }

/* ---------------------------------------------------------------- the board */
.rt8-bw { position: absolute; z-index: 2; }
.rt8-vp { position: absolute; overflow: hidden; cursor: grab; background-color: #0b0d0f; touch-action: none; }
.rt8-vp.drag { cursor: grabbing; }
.rt8-vp::after { content: ''; position: absolute; inset: 0; pointer-events: none; z-index: 30; box-shadow: inset 0 0 0 2px #040506, inset 0 10px 18px -6px rgba(0,0,0,.85), inset 0 -6px 14px -6px rgba(0,0,0,.6), inset 10px 0 16px -8px rgba(0,0,0,.7); }
.rt8-world { position: absolute; left: 0; top: 0; will-change: transform; }
.rt8-band { position: absolute; left: 0; box-sizing: border-box; border-top: 1px solid rgba(255,255,255,.05); border-bottom: 2px solid #050607; }
.rt8-band.alt { background: rgba(255,255,255,.025); }
.rt8-band > b { position: absolute; left: 0; right: 0; top: 0; height: 2px; opacity: .55; }
.rt8-band > em { position: absolute; bottom: 6px; font-style: normal; color: rgba(255,255,255,.07); text-shadow: none; letter-spacing: 6px; pointer-events: none; white-space: nowrap; }
.rt8-cols { position: absolute; left: 0; top: 0; pointer-events: none; }
.rt8-cols > span { position: absolute; top: 4px; color: rgba(220,210,170,.28); text-shadow: none !important; }
svg.rt8-w { position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none; }
.rt8-w path { fill: none; stroke-linejoin: miter; stroke-linecap: square; shape-rendering: crispEdges; }
.rt8-w .c { stroke: #050607; stroke-width: 6; }
.rt8-w .m { stroke: #4e575d; stroke-width: 4; }
.rt8-w .k { stroke: #221c16; stroke-width: 2; }
.rt8-w .f { stroke: none; stroke-width: 2; }
.rt8-w rect { shape-rendering: crispEdges; }
.rt8-w .clp { fill: #5f696f; stroke: #050607; stroke-width: 1; }
.rt8-w .plug { fill: #737c80; stroke: #050607; stroke-width: 1; }
.rt8-w g.off { opacity: .6; } .rt8-w g.off .c { stroke-width: 4; } .rt8-w g.off .m { stroke: #3a4247; stroke-width: 2; }
.rt8-w g.off.path { opacity: 1; } .rt8-w g.off .clp, .rt8-w g.off .plug { fill: #3b4348; }
.rt8-w g.feed .k { stroke: #7a5418; }
.rt8-w g.live .k { stroke: #c87a1c; }
.rt8-w g.live .f { stroke: #ffe2a0; stroke-dasharray: 2 10; animation: rt8-flow 0.8s linear infinite; }
.rt8-w g.own .k { stroke: #46c45e; }
.rt8-w g.own .f { stroke: #b8ffc4; stroke-dasharray: 2 22; animation: rt8-flow 2.4s linear infinite; opacity: .7; }
.rt8-w g.mute { opacity: .22; }
.rt8-w g.path .m { stroke: #8d989e; } .rt8-w g.path .clp, .rt8-w g.path .plug { fill: #a8b2b6; }
.rt8-w g.path.off .k { stroke: #e8705a; }
.rt8-w g.next .m { stroke: #6e7a80; } .rt8-w g.next .k { stroke: #8fd8c8; }
.rt8-w g.charge .f { stroke: #ffffff; animation: none; opacity: 1; }
.rt8.lv0 .rt8-w .c { stroke-width: 4; } .rt8.lv0 .rt8-w .m { stroke-width: 2; } .rt8.lv0 .rt8-w .k, .rt8.lv0 .rt8-w .f { stroke-width: 2; }
.rt8.lv0 .rt8-w .clp { display: none; }
@keyframes rt8-flow { to { stroke-dashoffset: -12; } }
.rt8-w g.own .f { animation-name: rt8-flow2; } @keyframes rt8-flow2 { to { stroke-dashoffset: -24; } }

/* ---------------------------------------------------------------- the cards */
.rt8-card { position: absolute; box-sizing: border-box; cursor: pointer; transition: transform .14s cubic-bezier(.3,1.5,.5,1), filter .2s; }
.rt8-card .rt8-ib { position: absolute; overflow: hidden; }
.rt8-card .rt8-ib > canvas.k7-model { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.rt8-card.st-locked .rt8-ib > canvas.k7-model { filter: brightness(.5) saturate(.25) contrast(.95); }
.rt8-card.st-poor .rt8-ib > canvas.k7-model { filter: brightness(.86) saturate(.75); }
.rt8-card .rt8-tx { position: absolute; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.rt8-card .rt8-nm { color: #fff4d0; overflow: hidden; text-overflow: ellipsis; padding-right: 14px; }
.rt8-card .rt8-sw { display: flex; align-items: center; gap: 6px; overflow: hidden; white-space: nowrap; }
.rt8-card .rt8-sw > i { flex: none; width: 6px; height: 6px; background: var(--sc); box-shadow: 0 0 0 1px #050607, 0 0 6px var(--sc); }
.rt8-card .rt8-sw > span { color: var(--sc); overflow: hidden; text-overflow: ellipsis; }
.rt8-card .rt8-chips { display: flex; gap: 4px; margin-top: 4px; overflow: hidden; }
.rt8-chip { flex: none; display: inline-flex; align-items: center; gap: 3px; height: 24px; padding: 0 5px 0 2px; background: #0b0d0f; box-shadow: inset 0 1px 0 #000, inset 0 0 0 1px #1d2226, 0 1px 0 rgba(200,200,180,.15); }
.rt8-chip > img, .rt8-chip > canvas { width: 20px; height: 20px; }
.rt8-chip .k7-t16 { color: #e8e0c0; } .rt8-chip.no .k7-t16 { color: #ff9a80; } .rt8-chip.ok .k7-t16 { color: #9ae8a4; }
.rt8-chip.more .k7-t16 { color: #b8b8a0; padding-left: 3px; }
.rt8-card .rt8-bar { position: absolute; }
.rt8-card .rt8-lk { position: absolute; pointer-events: none; }
.rt8-card .rt8-tags { position: absolute; display: flex; gap: 2px; pointer-events: none; }
.rt8-card .rt8-tags > canvas { box-shadow: 0 0 0 1px #050607; background: #15181b; }
.rt8-card::before { content: ''; position: absolute; inset: -5px; pointer-events: none; opacity: 0; z-index: 3;
  background:
    linear-gradient(var(--bc), var(--bc)) 0 0 / 12px 2px no-repeat, linear-gradient(var(--bc), var(--bc)) 0 0 / 2px 12px no-repeat,
    linear-gradient(var(--bc), var(--bc)) 100% 0 / 12px 2px no-repeat, linear-gradient(var(--bc), var(--bc)) 100% 0 / 2px 12px no-repeat,
    linear-gradient(var(--bc), var(--bc)) 0 100% / 12px 2px no-repeat, linear-gradient(var(--bc), var(--bc)) 0 100% / 2px 12px no-repeat,
    linear-gradient(var(--bc), var(--bc)) 100% 100% / 12px 2px no-repeat, linear-gradient(var(--bc), var(--bc)) 100% 100% / 2px 12px no-repeat; }
.rt8-card.hov { transform: translateY(-2px); z-index: 4; filter: brightness(1.08); }
.rt8-card.hov::before { opacity: 1; --bc: #c8c8b8; }
.rt8-card.sel { z-index: 5; }
.rt8-card.sel::before { opacity: 1; --bc: #ffe08a; }
.rt8-card.path::before { opacity: .9; --bc: #8fd8c8; }
.rt8-card.sel.path::before { --bc: #ffe08a; }
.rt8-card.st-open::after { content: ''; position: absolute; inset: -3px; pointer-events: none; box-shadow: 0 0 0 2px #ffb030, 0 0 0 3px #050607, 0 0 14px 2px rgba(255,170,40,.45); animation: rt8-ready 1.4s steps(6) infinite; }
@keyframes rt8-ready { 50% { box-shadow: 0 0 0 2px #ffd070, 0 0 0 3px #050607, 0 0 20px 4px rgba(255,190,60,.6); } }
.rt8-card.flash { animation: rt8-pop .5s cubic-bezier(.3,1.8,.5,1); }
@keyframes rt8-pop { 0% { transform: scale(.92); filter: brightness(2.4); } 60% { transform: scale(1.06); filter: brightness(1.4); } 100% { transform: scale(1); } }
.rt8-card.shake { animation: rt8-shake .26s; }
@keyframes rt8-shake { 20% { transform: translateX(-6px); } 45% { transform: translateX(5px); } 70% { transform: translateX(-3px); } }
.rt8.lv0 .rt8-card .rt8-tx, .rt8.lv0 .rt8-card .rt8-chips, .rt8.lv1 .rt8-card .rt8-chips { display: none; }

/* ---------------------------------------------------------------- the pinned lane headers */
.rt8-heads { position: absolute; left: 0; top: 0; z-index: 10; will-change: transform; }
.rt8-head { position: absolute; left: 6px; box-sizing: border-box; cursor: pointer; }
.rt8-head .hic { position: absolute; }
.rt8-head .hx { position: absolute; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.rt8-head .hn { color: #fff4d0; overflow: hidden; text-overflow: ellipsis; }
.rt8-head .hc { color: #b8b8a0; white-space: normal; } .rt8-head .hc b { font-weight: normal; color: #f2c862; }
.rt8-head .hs { position: absolute; top: 10px; bottom: 10px; left: 0; width: 4px; box-shadow: 0 0 0 1px #050607; }
.rt8-headsh { position: absolute; top: 0; bottom: 0; z-index: 9; width: 16px; pointer-events: none; background: linear-gradient(90deg, rgba(0,0,0,.55), rgba(0,0,0,0)); }

/* ---------------------------------------------------------------- the dock (map + view keys) in the header column's foot */
.rt8-hclip { position: absolute; left: 0; top: 0; overflow: hidden; z-index: 10; }
.rt8-dock { position: absolute; z-index: 32; box-sizing: border-box; }
.rt8-dock canvas { position: absolute; cursor: crosshair; }
.rt8-mmcap { position: absolute; left: 10px; top: 4px; color: #d8a848; }
.rt8-vk { position: absolute; display: flex; gap: 6px; align-items: center; justify-content: space-between; }

/* ---------------------------------------------------------------- the readout strip over the board */
.rt8-ro { position: absolute; z-index: 3; box-sizing: border-box; padding: 4px 12px 4px 52px; background: linear-gradient(#0d1012, #0a0c0e); box-shadow: inset 0 0 0 1px #1e2428, inset 0 1px 0 #000, 0 1px 0 rgba(200,200,180,.14); display: flex; flex-direction: column; justify-content: center; gap: 2px; overflow: hidden; }
.rt8-ro-ic { position: absolute; left: 10px; top: 8px; width: 30px; height: 30px; display: grid; place-items: center; background: #050607; box-shadow: inset 0 0 0 1px #22282c; }
.rt8-ro-l1 { display: flex; align-items: center; gap: 10px; min-width: 0; white-space: nowrap; }
.rt8-ro-t { color: #ffe39a; } .rt8-ro-sub { color: #8fd8c8; }
.rt8-ro-s { color: #d8d0b8; white-space: nowrap; }
.rt8-ro-k { position: absolute; right: 10px; top: 4px; display: flex; }
.rt8-ro .rt8-badge { height: 20px; }
 

/* ---------------------------------------------------------------- the node file (detail panel) */
.rt8-side { position: absolute; z-index: 5; box-sizing: border-box; }
.rt8-side > .kp-body { height: 100%; display: flex; flex-direction: column; }
.rt8-ds { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; padding-right: 6px; margin-right: -4px; scrollbar-width: thin; scrollbar-color: #8a7a4a #0a0c0e; }
.rt8-ds::-webkit-scrollbar { width: 8px; } .rt8-ds::-webkit-scrollbar-track { background: #0a0c0e; box-shadow: inset 0 0 0 1px #1c2024; }
.rt8-ds::-webkit-scrollbar-thumb { background: #8a7a4a; box-shadow: inset 1px 1px 0 #c8b070, inset -1px -1px 0 #4a3a1a; }
.rt8-hero { position: relative; margin: 2px 2px 12px; }
.rt8-hero canvas.k7-model { position: absolute; z-index: 1; }
.rt8-hero .tierp { position: absolute; z-index: 2; right: 14px; top: 10px; color: #b8b8a0; }
.rt8-dn { color: #fff4d0; white-space: normal; line-height: 34px; }
.rt8-dsub { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; margin: 2px 0 8px; }
.rt8-dsub .k7-t16 { color: #8fd8c8; }
.rt8-badge { display: inline-flex; align-items: center; gap: 6px; padding: 0 8px; height: 22px; background: #0b0d0f; box-shadow: inset 0 0 0 1px #24292d, 0 1px 0 rgba(200,200,180,.14); }
.rt8-badge > i { width: 8px; height: 8px; background: var(--sc); box-shadow: 0 0 0 1px #050607, 0 0 6px var(--sc); }
.rt8-badge .k7-t16 { color: var(--sc); }
.rt8-prog { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: center; margin: 4px 0 6px; }
.rt8-prog .k7-t16 { color: #d8a848; } .rt8-prog .k7-t16.v { color: #fff4d0; }
.rt8-stats { margin: 2px 0 4px; } .rt8-stats .kp-kv-v { white-space: normal; }
.rt8-req { display: grid; grid-template-columns: 14px 28px 1fr auto; column-gap: 8px; align-items: center; padding: 4px 6px; margin: 0 0 4px; background: rgba(0,0,0,.28); box-shadow: inset 0 0 0 1px rgba(255,255,255,.04); }
.rt8-req.ok { background: rgba(60,120,70,.12); }
.rt8-req > .ck { width: 13px; height: 9px; image-rendering: pixelated; }
.rt8-req > .ri { width: 28px; height: 28px; display: grid; place-items: center; }
.rt8-req > .ri > * { max-width: 28px; max-height: 28px; }
.rt8-req .rl { color: #ece4c8; white-space: normal; min-width: 0; } .rt8-req.ok .rl { color: #c8d8c0; }
.rt8-req .rv { color: #fff4d0; text-align: right; white-space: nowrap; } .rt8-req.no .rv { color: #ffab90; } .rt8-req.ok .rv { color: #9ae8a4; }
.rt8-req .rn { grid-column: 3 / 5; color: #9aa294; white-space: normal; }
.rt8-req .rb { grid-column: 3 / 5; margin-top: 3px; }
.rt8-req.link { cursor: pointer; } .rt8-req.link:hover .rl { color: #ffe39a; }
.rt8-un { display: grid; grid-template-columns: 40px 1fr; column-gap: 10px; align-items: center; padding: 4px 6px; margin: 0 0 4px; background: rgba(0,0,0,.22); }
.rt8-un > .ui { width: 40px; height: 40px; display: grid; place-items: center; background: #0a0c0e; box-shadow: inset 0 1px 0 #000, inset 0 0 0 1px #20262a, 0 1px 0 rgba(200,200,180,.14); }
.rt8-un .ut { color: #ece4c8; white-space: normal; min-width: 0; }
.rt8-kids { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
.rt8-kid { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 8px 0 3px; cursor: pointer; background: #0b0d0f; box-shadow: inset 0 0 0 1px #24292d, 0 1px 0 rgba(200,200,180,.14); }
.rt8-kid > i { width: 6px; height: 6px; background: var(--sc); box-shadow: 0 0 0 1px #050607; }
.rt8-kid .k7-t16 { color: #ece4c8; } .rt8-kid:hover .k7-t16 { color: #ffe39a; }
.rt8-da { flex: none; display: flex; gap: 8px; align-items: center; padding-top: 10px; margin-top: 6px; box-shadow: 0 -2px 0 #060708, 0 -3px 0 rgba(150,160,150,.18); }
.rt8-da .kkey { flex: none; }
.rt8 .kkey.dis .kkey-t.k7-t16 { color: #d8d0b8; text-shadow: 0 1px 0 #000, 1px 0 0 #000, -1px 0 0 #000, 0 -1px 0 #000 !important; }

/* ---------------------------------------------------------------- footer */
.rt8-foot { position: absolute; z-index: 5; box-sizing: border-box; display: flex; align-items: center; justify-content: space-between; padding: 0 16px; }
.rt8-foot .fl, .rt8-foot .fr { display: flex; align-items: center; gap: 4px 12px; white-space: nowrap; }
.rt8-foot.narrow .wide-only { display: none; }
.rt8-lg { display: inline-flex; align-items: center; gap: 6px; } .rt8-lg > i { width: 8px; height: 8px; background: var(--sc); box-shadow: 0 0 0 1px #050607, 0 0 5px var(--sc); }
.rt8-lg .k7-t16 { color: #c8c4ae; }

`;
