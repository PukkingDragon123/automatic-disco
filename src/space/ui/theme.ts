// MERIDIAN's interface look (V9: an extremely detailed, handmade UI). The housings, keys, slots, meters and tooltips are
// the shared UI kit's (src/ui/kit: 3D-rendered machine panels with bevels, bolts, rivets, nameplates, lamps); the text is
// the project's pixel font (OW Text, the kit's k7-t16/32/48) with Silkscreen (OFL, public/fonts) for the small stencilled
// labels. Icons are the Blender models themselves (the item props, the machines, the heaps) rendered through the kit's
// ink pass into outlined pixel art, cached. This module holds the CSS for every MERIDIAN screen, the icon makers and the
// few pixel glyphs drawn in code (trend arrows, pips).
import * as THREE from 'three';
import { cloneGlb, preloadGlb, glbReady } from '../../models/glb';
import { pixIcon, pixSilhouette } from './pixicons';
import { snapshot, toon, fitRoot } from '../../ui/kit/model3d';
import { installKitStyle } from '../../ui/kit/style';
import type { ResK } from '../data/res';
import { RES } from '../data/res';
import { BUILD, type BuildId } from '../data/build';

const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

// ------------------------------------------------------------------ icons from the models
/** an outlined pixel-art still of a GLB (loaded first with preloadGlb); silhouette: black cut-out (a locked entry) */
export function glbIcon(name: string, w = 24, h = 24, o: { yaw?: number; pitch?: number; zoom?: number; silhouette?: boolean } = {}): HTMLCanvasElement | null {
  const key = `mer|${name}|${w}x${h}|${o.yaw ?? 0.6}|${o.pitch ?? 0.5}|${o.zoom ?? 1}|${o.silhouette ? 's' : ''}`;
  // (a model still loading gives no icon rather than a blank one cached for good)
  if (!glbReady(name)) return null;
  return snapshot(key, () => {
    const g = cloneGlb(name);
    if (!g) return new THREE.Group();
    g.traverse((x) => {
      const me = x as THREE.Mesh; if (!me.isMesh) return;
      const m = me.material as THREE.MeshBasicMaterial;
      const basic = !!m.isMeshBasicMaterial, map = (m.map ?? null) as THREE.Texture | null;
      me.material = o.silhouette ? toon({ color: 0x0c0e10, light: 0.15, rim: 0.3 }) : basic ? toon({ map, emissive: 0xffffff, emissiveK: 0.9, light: 1 }) : toon({ map, metal: 0.25, gloss: 0.3, rim: 0.18 });
    });
    return fitRoot(g);
  }, w, h, { yaw: o.yaw ?? 0.6, pitch: o.pitch ?? 0.5, zoom: o.zoom ?? 1.05, ink: 1, shadow: [1, 1, 0.35] });
}
export const RES_MODEL: Record<ResK, string> = { o2: 'space/item_o2', water: 'space/item_water', power: 'space/item_power', food: 'space/item_food', ore: 'space/pile_ore', ice: 'space/pile_ice', carbon: 'space/pile_carbon' };
/** a resource's 32 x 32 pixel sprite (src/space/ui/pixicons.ts; V9 4.1: drawn, not rendered); `_s` is the old studio size */
export function resIcon(k: ResK, _s = 32) { return pixIcon(k); }
/** a machine's 32 x 32 pixel sprite (pixicons.ts; V9 4.1: drawn, not rendered), a dark silhouette while locked; `_s` is the old studio size */
export function buildIcon(id: BuildId, _s = 30, silhouette = false) { return silhouette ? pixSilhouette(id) : pixIcon(id); }
/** a drone's or the pod's 32 x 32 pixel sprite by its model name ('space/drone_miner' -> drone_miner) */
export function modelIcon(model: string) { return pixIcon(model.replace(/^space\//, '')); }
export function preloadIcons() { return preloadGlb([...Object.values(RES_MODEL), ...Object.values(BUILD).map((d) => d.model), 'space/drone_miner', 'space/drone_hauler', 'space/pod']); }
/** show a canvas at k x its art size, crisp */
export function px(cv: HTMLCanvasElement | null, k = 2, cls = ''): HTMLCanvasElement {
  const c = cv ? (cv.cloneNode(false) as HTMLCanvasElement) : document.createElement('canvas');
  if (cv) { c.width = cv.width; c.height = cv.height; c.getContext('2d')!.drawImage(cv, 0, 0); }
  c.style.width = c.width * k + 'px'; c.style.height = c.height * k + 'px'; c.style.imageRendering = 'pixelated';
  if (cls) c.className = cls;
  return c;
}

// ------------------------------------------------------------------ glyphs drawn in code
/** a trend arrow, 9 x 9 art px: up (green) / down (red) / level (a grey bar); `strong` doubles the chevron */
export function trendArrow(cv: HTMLCanvasElement, dir: -1 | 0 | 1, strong: boolean, bad: boolean) {
  cv.width = 9; cv.height = 9;
  const c = cv.getContext('2d')!; c.clearRect(0, 0, 9, 9);
  const col = dir === 0 ? '#8e9190' : bad ? '#ff5a3a' : '#5cff7a', dark = '#08090c', lit = dir === 0 ? '#b1b2aa' : bad ? '#ffb0a0' : '#c8ffd0';
  const dot = (x: number, y: number, k: string) => { c.fillStyle = k; c.fillRect(x, y, 1, 1); };
  if (dir === 0) { c.fillStyle = dark; c.fillRect(1, 3, 7, 3); c.fillStyle = col; c.fillRect(2, 4, 5, 1); return; }
  const rows = strong ? [[4], [3, 5], [2, 6], [4], [3, 5], [2, 6]] : [[4], [3, 4, 5], [2, 3, 5, 6], [1, 2, 6, 7], [4], [4]];
  rows.forEach((xs, j) => {
    const y = dir > 0 ? 1 + j : 7 - j;
    for (const x of xs) { dot(x, y + (dir > 0 ? 1 : -1), dark); }
  });
  rows.forEach((xs, j) => { const y = dir > 0 ? 1 + j : 7 - j; for (const x of xs) dot(x, y, j === 0 ? lit : col); });
}
/** an LED bar: `segs` lit cells in a sunk glass well (the kit's meter look, any size) */
export function ledBar(cv: HTMLCanvasElement, w: number, h: number, frac: number, col: string, dark: string, o: { segs?: number; warn?: number; blink?: boolean; marks?: number[] } = {}) {
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const c = cv.getContext('2d')!;
  c.fillStyle = '#060708'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#2c3238'; c.fillRect(0, h - 1, w, 1); c.fillRect(w - 1, 0, 1, h);
  c.fillStyle = '#000'; c.fillRect(0, 0, w, 1); c.fillRect(0, 0, 1, h);
  const segs = o.segs ?? Math.max(4, Math.floor((w - 4) / 4)), gw = (w - 4 - (segs - 1)) / segs, lit = Math.round(Math.max(0, Math.min(1, frac)) * segs);
  for (let i = 0; i < segs; i++) {
    const x = Math.round(2 + i * (gw + 1)), on = i < lit && !(o.blink && i === lit - 1);
    c.fillStyle = on ? col : dark; c.fillRect(x, 2, Math.max(1, Math.round(gw)), h - 4);
    if (on) { c.fillStyle = 'rgba(255,255,240,0.45)'; c.fillRect(x, 2, Math.max(1, Math.round(gw)), 1); }
  }
  for (const m of o.marks ?? []) { const x = Math.round(2 + m * (w - 4)); c.fillStyle = '#e8e2c8'; c.fillRect(x, 1, 1, h - 2); }
  c.fillStyle = 'rgba(190,220,255,0.08)'; c.fillRect(0, 0, Math.round(w * 0.4), h);
}
/** stat pips: n of 5 lit (amber), the rest sunk */
export function pips(cv: HTMLCanvasElement, n: number, col = '#f2c862') {
  cv.width = 29; cv.height = 5;
  const c = cv.getContext('2d')!; c.clearRect(0, 0, 29, 5);
  for (let i = 0; i < 5; i++) {
    const x = i * 6;
    c.fillStyle = '#060708'; c.fillRect(x, 0, 5, 5);
    c.fillStyle = i < n ? col : '#24282c'; c.fillRect(x + 1, 1, 3, 3);
    if (i < n) { c.fillStyle = 'rgba(255,255,230,0.6)'; c.fillRect(x + 1, 1, 3, 1); }
  }
}
export const RES_COL = (k: ResK) => RES[k].col;

// ------------------------------------------------------------------ CSS
let css = false;
export function installMeridianCSS() {
  if (css) return; css = true;
  // the kit's text classes (k7-t16 / 32 / 48: the pixel face, its ink outline and extrusion) and key legends
  installKitStyle();
  const s = document.createElement('style'); s.id = 'meridian-css';
  s.textContent = `
:root { --mr-amber: #f2c862; --mr-cream: #e8e2c8; --mr-dim: #9aa294; --mr-teal: #62e8d8; --mr-red: #ff5a3a; --mr-green: #5cff7a; --mr-ink: #08090c; }
.mr-st { font-family: 'OW Num', monospace; font-size: 11px; line-height: 11px; letter-spacing: 0; color: #d8c890; text-transform: uppercase; -webkit-font-smoothing: none; text-shadow: 1px 1px 0 #08090c; white-space: nowrap; }
.mr-st.b { font-family: 'OW Num', monospace; text-shadow: 1px 0 0 currentColor; }
.mr-st.x2 { font-size: 22px; line-height: 22px; text-shadow: 2px 2px 0 #08090c; }
.mr-hud { position: fixed; inset: 0; pointer-events: none; z-index: 40; font-family: 'OW Text', monospace; user-select: none; }
.mr-hud > * { pointer-events: auto; position: absolute; }
.mr-hud canvas { image-rendering: pixelated; }
/* resources */
.mr-res { left: 14px; top: 12px; }
.mr-res .kp-body { display: grid; grid-template-columns: repeat(6, 44px); gap: 6px; }
.mr-g { grid-column: span 3; position: relative; display: grid; grid-template-columns: 40px 1fr; grid-template-rows: 18px 18px; column-gap: 6px; align-items: center; padding: 3px 4px; background: linear-gradient(#14181c, #0c0f12); box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #2a3036, inset -1px -1px 0 #050607; cursor: default; }
.mr-g.mat { grid-column: span 2; grid-template-columns: 24px 1fr; grid-template-rows: 16px 18px; column-gap: 4px; padding: 3px; }
.mr-g.mat .bar { display: none; }
.mr-g.mat .v { color: #fff4d0; }
.mr-g:hover { background: linear-gradient(#1c2228, #11151a); box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #3a424a, inset -1px -1px 0 #050607, 0 0 0 1px #f2c86266; }
.mr-g .ic { grid-row: 1 / 3; width: 36px; height: 36px; display: grid; place-items: center; }
.mr-g.mat .ic { width: 32px; height: 32px; }
.mr-g .ic canvas { width: 32px; height: 32px; }
.mr-g .top { display: flex; align-items: center; gap: 5px; min-width: 0; }
.mr-g .top .k7-t16 { color: #fff4d0; }
.mr-g .top .mr-st { margin-right: auto; }
.mr-g .bar { width: 64px; height: 8px; }
.mr-g .tr { width: 18px; height: 18px; }
.mr-g.warn .top .k7-t16 { color: #ffd89a; }
.mr-g.bad { animation: mr-bad .5s steps(2) infinite; }
.mr-g.bad .top .k7-t16 { color: #ff9a80; }
@keyframes mr-bad { 50% { box-shadow: inset 0 0 0 1px #050607, 0 0 0 2px #ff5a3a; } }
.mr-sep { grid-column: 1 / -1; height: 0; box-shadow: 0 1px 0 #060708, 0 2px 0 rgba(150,160,150,.2); margin: 1px 0 2px; }
/* top strip */
.mr-top { left: calc(50% + 24px); top: 12px; transform: translateX(-50%); }
/* (centred in the gap between LIFE SUPPORT and OBJECTIVE, which is a little right of the middle) */
.mr-top .kp-body { display: grid; grid-template-columns: auto auto auto; grid-template-areas: "clk spd cfg" "clk lay flt"; align-items: center; gap: 4px 6px; }
.mr-top .mr-clock { grid-area: clk; align-self: stretch; align-content: center; padding-right: 4px; }
.mr-top .g-spd { grid-area: spd; } .mr-top .g-lay { grid-area: lay; } .mr-top .g-flt { grid-area: flt; } .mr-top .g-cfg { grid-area: cfg; }
.mr-clock { display: grid; grid-template-columns: auto auto; align-items: center; gap: 2px 8px; min-width: 104px; }
.mr-clock .k7-t16 { color: #f2c862; }
.mr-grp { display: flex; gap: 4px; align-items: center; padding: 2px 2px 2px 6px; box-shadow: inset 1px 0 0 #060708, inset 2px 0 0 rgba(150,160,150,.2); }
.mr-grp > .mr-st { writing-mode: vertical-rl; transform: rotate(180deg); color: #8e9190; }
/* objective */
.mr-goal { right: 14px; top: 12px; width: 300px; }
.mr-goal .gl { color: #ddd8c2; white-space: normal; line-height: 18px; margin: 2px 0 6px; }
.mr-goal .pr { display: flex; align-items: center; gap: 8px; }
.mr-goal .un { display: flex; gap: 4px; margin-top: 6px; align-items: center; flex-wrap: wrap; }
.mr-goal .un canvas { width: 40px; height: 40px; }
.mr-alerts { right: 14px; top: 196px; width: 300px; display: flex; flex-direction: column; gap: 6px; pointer-events: none; }
.mr-alert { pointer-events: auto; animation: mr-in .25s cubic-bezier(.3,1.6,.5,1); }
@keyframes mr-in { from { transform: translateX(30px); opacity: 0; } }
/* crew */
.mr-crew { left: 14px; top: 232px; display: flex; flex-direction: column; gap: 10px; }
.mr-cc { width: 276px; cursor: pointer; }
.mr-cc .kp-body { display: grid; grid-template-columns: 72px 1fr; gap: 0 8px; }
.mr-cc .face { width: 72px; height: 72px; grid-row: 1 / 4; position: relative; background: #0a0c0e; box-shadow: inset 0 0 0 2px #050607, inset 2px 2px 0 #000, inset -1px -1px 0 #3a424a; overflow: hidden; }
.mr-cc .face canvas { width: 72px; height: 72px; }
.mr-cc .face .dept { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; }
.mr-cc.dead .face canvas { filter: grayscale(1) brightness(.5); }
.mr-cc.dead .face::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(45deg, transparent 0 6px, rgba(255,90,58,.35) 6px 8px); }
.mr-cc .nm { display: flex; align-items: baseline; gap: 6px; }
.mr-cc .nm .k7-t16 { color: #f2c862; }
.mr-cc .task { color: #ddd8c2; font-size: 16px; }
.mr-cc .needs { display: grid; grid-template-columns: repeat(5, 1fr); gap: 3px; }
.mr-cc .nd { display: grid; gap: 2px; }
.mr-cc .nd canvas { width: 34px; height: 6px; }
.mr-cc.sel { filter: drop-shadow(0 0 0 #62e8d8) drop-shadow(0 0 3px #62e8d8); }
.mr-cc:hover { filter: brightness(1.12); }
/* build bar */
.mr-build { left: 300px; right: 14px; bottom: 10px; width: fit-content; margin: 0 auto; }
.mr-build .kp-body { display: flex; flex-direction: column; gap: 6px; }
.mr-build .row { display: flex; align-items: flex-end; gap: 6px; }
.mr-build .cat { display: flex; flex-direction: column; gap: 3px; }
.mr-build .cat > .mr-st { color: #8e9190; padding-left: 2px; }
.mr-build .cat .sl { display: flex; gap: 5px; }
.mr-build .vsep { width: 2px; align-self: stretch; background: #060708; box-shadow: 1px 0 0 rgba(150,160,150,.2); margin: 0 4px; }
.mr-build .kslot .cost { position: absolute; left: 4px; top: 3px; pointer-events: none; }
.mr-build .kslot.on .kslot-ic { transform: translate(0, -3px) scale(1.08); }
.mr-build .kslot.on::after { content: ''; position: absolute; inset: -3px; box-shadow: 0 0 0 2px #62e8d8, 0 0 8px #62e8d8; pointer-events: none; }
.mr-build .kslot.cant .kslot-ic { filter: saturate(.3) brightness(.7); }
.mr-build .ft { display: flex; align-items: center; gap: 14px; min-height: 28px; }
.mr-build .rooms { display: flex; gap: 6px; align-items: center; }
.mr-build .hint { color: #9aa294; flex: 1; text-align: right; }
/* info */
.mr-info { right: 14px; bottom: 176px; width: 312px; }
.mr-info .rows { display: grid; gap: 1px; }
.mr-info .keys { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.mr-info .parts { display: grid; grid-template-columns: auto 1fr; gap: 3px 8px; align-items: center; margin-top: 4px; }
.mr-info .parts canvas { width: 120px; height: 8px; }
.mr-info .pic { float: right; margin: -4px -2px 4px 8px; }
/* overlay legend */
.mr-legend { left: 50%; top: 84px; transform: translateX(-50%); }
.mr-legend .kp-body { display: flex; gap: 10px; align-items: center; }
.mr-legend i { display: inline-block; width: 14px; height: 10px; box-shadow: 0 0 0 1px #050607; margin-right: 4px; vertical-align: middle; }
/* world labels */
.mr-tags { position: fixed; inset: 0; pointer-events: none; z-index: 35; }
.mr-tag { position: absolute; transform: translate(-50%, -100%); white-space: nowrap; display: flex; align-items: center; gap: 4px; padding: 1px 4px 2px; background: rgba(8,9,12,.78); box-shadow: 0 0 0 1px #050607, inset 0 1px 0 rgba(255,255,255,.08); }
.mr-tag .k7-t16 { line-height: 16px; }
.mr-tag.ov { padding: 2px 5px; }
.mr-tag.ov.gen .k7-t16 { color: #5cff7a; } .mr-tag.ov.use .k7-t16 { color: #ffb02a; } .mr-tag.ov.off .k7-t16 { color: #8e9190; } .mr-tag.ov.bad .k7-t16 { color: #ff5a3a; }
.mr-tag .bar { width: 26px; height: 4px; }
/* full screens: title, pick, game over */
.mr-screen .kkey-t.k7-t16, .mr-hud .kkey-t.k7-t16, .kp-tip .k7-t16 { font-family: 'OW Text', monospace !important; }
.mr-screen { position: fixed; inset: 0; z-index: 50; pointer-events: none; font-family: 'OW Text', monospace; }
.mr-screen > * { pointer-events: auto; }
.mr-logo { position: absolute; left: 50%; top: 11%; transform: translateX(-50%); text-align: center; pointer-events: none; }
.mr-logo .k7-t48 { font-size: 96px; line-height: 96px; letter-spacing: 6px; color: #f2c862; text-shadow: 0 0 0 #000, 4px 0 0 #08090c, -4px 0 0 #08090c, 0 4px 0 #08090c, 0 -4px 0 #08090c, 4px 8px 0 #5a3a10, 8px 12px 0 #08090c, 0 18px 24px rgba(0,0,0,.6); }
.mr-logo .sub { margin: 18px auto 0; color: #e0dcc6; letter-spacing: 2px; display: table; padding: 3px 12px 4px; background: rgba(4, 5, 8, .78); box-shadow: 0 0 0 1px #050607, 0 0 12px rgba(4,5,8,.8); }
.mr-logo .mr-st { margin: 8px auto 0; color: #b8b49e; letter-spacing: 3px; display: table; padding: 3px 10px; background: rgba(4, 5, 8, .7); }
.mr-menu { position: absolute; left: 50%; top: 52%; transform: translateX(-50%); width: 340px; }
.mr-menu .kp-body { display: flex; flex-direction: column; align-items: stretch; gap: 10px; padding: 4px 6px; }
.mr-menu .mr-save { display: grid; grid-template-columns: auto 1fr; gap: 8px; align-items: center; padding: 4px 6px; margin: -4px 0 2px; }
.mr-save .faces { display: flex; gap: 2px; }
.mr-save .faces .f { width: 36px; height: 36px; overflow: hidden; position: relative; background: #0c0f12; box-shadow: inset 0 0 0 1px #050607; }
.mr-save .faces .f canvas { width: 36px; height: 36px; }
.mr-save .faces .f.dead canvas { filter: grayscale(1) brightness(.5); }
.mr-save .faces .f.dead::after { content: ''; position: absolute; inset: 0; background: linear-gradient(135deg, transparent 46%, #ff5a3a 46% 54%, transparent 54%); }
.mr-save .rows { display: grid; gap: 3px; }
.mr-save .row { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.mr-save .row .mr-st { color: #a8a890; }
.mr-save .row canvas { image-rendering: pixelated; }
.mr-save .row canvas.pp { width: 58px; height: 10px; }
.mr-foot { position: absolute; left: 0; right: 0; bottom: 10px; text-align: center; color: #6c6862; pointer-events: none; }
.mr-pick { position: absolute; inset: 12px 20px; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; gap: 10px; }
.mr-pick .head .kp-body { display: flex; align-items: center; gap: 16px; }
.mr-pick .head .k7-t32 { color: #f2c862; }
.mr-pick .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: repeat(2, minmax(0, 1fr)); gap: 12px 14px; min-height: 0; }
.mr-pc { cursor: pointer; transition: transform .14s cubic-bezier(.3,1.6,.5,1); min-height: 0; }
.mr-pc:hover { transform: translateY(-3px); }
.mr-pc:active { transform: translateY(1px) scale(.99); }
.mr-pc.on { transform: translateY(-6px); }
.mr-pc.on::after { content: ''; position: absolute; inset: -4px; box-shadow: 0 0 0 3px #62e8d8, 0 0 14px #62e8d8; pointer-events: none; z-index: 2; }
.mr-pc .kp-body { display: grid; grid-template-columns: 108px minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto auto; gap: 6px 10px; height: 100%; box-sizing: border-box; }
.mr-pc .face { grid-row: 1 / 3; grid-column: 1; width: 108px; height: 108px; position: relative; background: radial-gradient(circle at 40% 35%, #2a323e, #0c0f12 75%); box-shadow: inset 0 0 0 2px #050607, inset 3px 3px 0 #000, inset -1px -1px 0 #3a424a; overflow: hidden; }
.mr-pc .face canvas { width: 108px; height: 108px; }
.mr-pc .face .dept { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; }
.mr-pc .face .no { position: absolute; left: 4px; top: 4px; }
.mr-pc .face .org { position: absolute; left: 0; right: 0; bottom: 4px; padding: 2px 2px 1px; background: rgba(5,6,7,.78); display: grid; }
.mr-pc .face .org .mr-st { text-align: center; color: #b8b4a0; overflow: hidden; }
.mr-pc .who .k7-t16.nm { color: #f2c862; display: block; white-space: normal; }
.mr-pc .who .role { color: #ddd8c2; display: block; white-space: normal; }
.mr-pc .who .mr-st { display: block; margin-top: 4px; color: #8e9190; white-space: normal; line-height: 13px; }
.mr-pc .stats { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(3, auto 44px); gap: 5px 8px; justify-content: space-between; align-items: center; padding: 3px 7px; background: #0a0c0e; box-shadow: inset 0 0 0 1px #050607, inset 2px 2px 0 #000, inset -1px -1px 0 #2c3238; }
.mr-pc .stats .mr-st { cursor: help; color: #c8c4ae; }
.mr-pc .stats canvas { width: 44px; height: 8px; image-rendering: pixelated; cursor: help; }
.mr-pc .traits { grid-column: 2; display: flex; gap: 4px; flex-wrap: wrap; align-content: flex-end; }
.mr-pc .pitch { grid-column: 1 / -1; color: #b8b8a0; white-space: normal; line-height: 16px; }
.mr-chip { display: inline-flex; align-items: center; gap: 5px; padding: 2px 7px 3px 5px; background: linear-gradient(#262c32, #1a1e22); box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #3a424a; cursor: help; }
.mr-chip i { width: 6px; height: 6px; box-shadow: 0 0 0 1px #050607, 0 0 4px currentColor; }
.mr-chip.good i { background: #5cff7a; color: #5cff7a; } .mr-chip.bad i { background: #ff5a3a; color: #ff5a3a; }
.mr-chip .k7-t16 { color: #e8e2c8; }
.mr-pick .foot .kp-body { display: flex; align-items: center; gap: 14px; }
.mr-pick .foot .team { display: flex; gap: 10px; flex: 1; align-items: center; }
.mr-pick .foot .team .sl { width: 48px; height: 48px; background: #0a0c0e; box-shadow: inset 0 0 0 2px #050607, inset 2px 2px 0 #000, inset -1px -1px 0 #3a424a; display: grid; place-items: center; }
.mr-pick .foot .team .sl canvas { width: 45px; height: 45px; }
.mr-pick .foot .sum { color: #c8c4ae; white-space: normal; flex: 1.4; line-height: 18px; }
.mr-over { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 460px; }
.mr-over .k7-t32 { color: #ff8a70; display: block; text-align: center; margin: 4px 0 8px; }
.mr-over .keys { display: flex; gap: 10px; justify-content: center; margin-top: 12px; }
.mr-fade { position: fixed; inset: 0; background: #020308; z-index: 60; pointer-events: none; transition: opacity .6s; }
`;
  document.head.append(s);
}
