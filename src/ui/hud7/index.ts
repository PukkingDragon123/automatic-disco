// HUD v7 (UI CORE): installs the main dock, the tool widget (arsenal + bench), the storage widget, the survey window and
// the full map, and the top-left corner, over the colony view; hides the old pieces they replace (the top bar's colony
// plate, vitals strip and time plate, the tool drum, the old minimap, the crate plate, and the logistics hotbar outside
// build mode). `?hud6` keeps the old HUD. Exposes `game.dock`, `game.map7`, `game.hud7`, `window.__dock`.
import type { Game } from '../../game/game';
import { Dock } from './dock';
import { Corner } from './corner';
import { StorageWidget } from './storage';
import { ToolWidget } from './toolWidget';
import { MiniMap, MapScreen } from './map';
import { SelPanel } from './select';
import { onFrame } from '../kit/juice';
import { installKitStyle } from '../kit/style';
import { frame8, hudZoom, bigHud, vhz } from './frame8';
import { onSettings, settings } from '../../settings';
import { uiSfx } from '../kit/sound';

type G = Game & Record<string, any>;
export interface Hud7 {
  root: HTMLDivElement; dock: Dock | null; corner: Corner | null; storage: StorageWidget | null; tool: ToolWidget | null; mini: MiniMap | null; map: MapScreen | null;
  key(k: string): boolean; setVisible(on: boolean): void; dispose(): void;
  /** the game HUD calls this every frame it runs: without it (another screen on top) the HUD v7 hides */
  ping(): void;
}
let liveHuds = 0;
export const HUD7_ON = typeof location === 'undefined' || !location.search.includes('hud6');

export function installHud7(game: Game, o: { only?: string } = {}): Hud7 {
  installKitStyle(); injectHideCSS();
  const g = game as G, want = (k: string) => !o.only || o.only === k || (o.only === 'arsenal' || o.only === 'bench' ? k === 'tool' : false) || (o.only === 'storage' && k === 'storage');
  const root = document.createElement('div'); root.className = 'h7-root';
  document.body.append(root);
  document.body.classList.add('h7'); liveHuds++;
  const dock = want('dock') ? new Dock(game) : null;
  const corner = want('corner') || !o.only ? new Corner(g) : null;
  const storage = want('storage') ? new StorageWidget(g) : null;
  const tool = want('tool') ? new ToolWidget(g) : null;
  const map = want('map') || !o.only ? new MapScreen(g) : null;
  const mini = (want('map') || !o.only) && map ? new MiniMap(g, (from) => map.open(true, from)) : null;
  // the settlement's own selection (pod works, arms, structures, creatures) in a kit panel; not on the QA stand-ins
  const sel = !o.only && (game as G).colony !== undefined ? new SelPanel(g) : null;
  // HUD v8: storage, dock and tool turret share ONE bottom console (a single housing in the HUD's frame language),
  // the dock's bays in the middle; the corner cluster, the survey window and the selection keep their own housings
  const bar = document.createElement('div'); bar.className = 'b8';
  const bl = document.createElement('div'), bm = document.createElement('div'), br = document.createElement('div');
  bl.className = 'b8-sec b8-left'; bm.className = 'b8-sec b8-mid'; br.className = 'b8-sec b8-right';
  if (storage) bl.append(storage.el); if (dock) bm.append(dock.el); if (tool) br.append(tool.el);
  const vent = () => { const v = document.createElement('div'); v.className = 'b8-vent'; v.dataset.v8 = '1'; return v; };
  bar.append(bl, vent(), bm, vent(), br);
  if (storage || dock || tool) root.append(bar);
  // the HUD's scale (--h8z: 2x from 2560 x 1440 up, or the player's UI SCALE) and the big layout on 1080p screens
  const sizeBar = () => { document.documentElement.style.setProperty('--h8z', String(hudZoom())); bar.classList.toggle('big', bigHud()); };
  sizeBar(); addEventListener('resize', sizeBar);
  // polish 4: the COMPACT HUD setting, and ` (the key left of 1) hides the whole HUD and brings it back
  const look = () => { document.body.classList.toggle('h7-compact', !!settings.compactHud); };
  look();
  const offSet = onSettings((_s, ch) => { if (ch.includes('uiScale')) sizeBar(); if (ch.includes('compactHud')) look(); });
  const hideKey = (e: KeyboardEvent) => {
    if (e.code !== 'Backquote' || e.repeat || e.ctrlKey || e.metaKey || (e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
    const off = document.body.classList.toggle('h7-nohud'); uiSfx(off ? 'swishOut' : 'swishIn', 0.4); uiSfx('switch', 0.4);
  };
  addEventListener('keydown', hideKey);
  let barFr: ReturnType<typeof frame8> | null = null;
  requestAnimationFrame(() => requestAnimationFrame(() => { if (bar.isConnected) barFr = frame8(bar, { tone: 'gun', seed: 31, stencil: 'UNAA · CP-07 COMMAND', guards: true }); }));
  for (const x of [corner, mini, sel]) if (x) root.append(x.el);
  if (dock) { g.dock = dock; (window as unknown as { __dock: Dock }).__dock = dock; }
  if (map) g.map7 = map;
  let alive = true, lastPing = -1, qtN = 0, qtY = -1, barH = 0, subY = 0, entered = false;
  onFrame((dt) => {
    if (!alive) return false;
    // on top = the game is the engine's live screen (the ship hub, the pod interior, a lab pushed over it hide the HUD).
    // Asked directly: the old 'pinged lately' timer hid the whole HUD, dock included, on any frame slower than its window
    // (a shader-compile hitch, a slow machine). Stand-ins without an engine (QA pages) keep the ping.
    const now = performance.now(), eng = (g as unknown as { engine?: { screen?: unknown; stack?: unknown[] } }).engine;
    const live = !!eng && (eng.screen === g || !!eng.stack?.includes(g));
    const c = g.colony, pinged = live ? eng!.screen === g : lastPing < 0 || now - lastPing < 1000;
    const show = pinged && (!c || (c.ready !== false && !c.fail$?.on && c.ctl?.k !== 'cannon'));
    root.style.display = show ? '' : 'none';
    // the HUD's entrance the first time it shows (the console rises, the cluster and the survey window slide in)
    if (show && !entered && !document.body.classList.contains('cine-on')) { entered = true; root.classList.add('h8-in'); uiSfx('swishIn', 0.35); uiSfx('clunk', 0.25, 0.8); }
    // the game's other floating layers (quest tracker, subtitles, people's marks) follow: they floated over the ship hub
    // and the workshop pushed over the game
    const off = !pinged; if (document.body.classList.contains('h7-off') !== off) document.body.classList.toggle('h7-off', off);
    if (!show) return true;
    // the body class that hides the old HUD's pieces (the logistics hotbar, the crate plate) must hold while this HUD
    // is live: the game it replaced removed it on dispose after this one was built (a continue, a travel)
    if (!document.body.classList.contains('h7')) document.body.classList.add('h7');
    corner?.update(dt); storage?.update(dt); tool?.update(dt); try { sel?.update(dt); } catch (e) { console.error('selection panel', e); }
    // the console's height for the layers that float above it (subtitles, the troops card)
    if (qtN < 3 || qtN % 10 === 5) { const bt = bar.getBoundingClientRect().top; let over = 0; for (const mt of bar.querySelectorAll<HTMLElement>('.m1-on > .m1-drum, .m2-on .m2-bl')) over = Math.max(over, (bt - mt.getBoundingClientRect().top) / hudZoom()); const h = bar.isConnected ? Math.round(bar.offsetHeight + 8 + over) : 0; if (h && h !== barH) { barH = h; document.documentElement.style.setProperty('--b8-h', h + 'px'); barFr?.repaint(); } }
    document.body.classList.toggle('h7-short', vhz() < 900);
    // build mode: the catalogue rises over the console, so a speaker's subtitles float above the catalogue, not behind it
    if (qtN < 3 || qtN % 10 === 7) { const cat = document.body.classList.contains('bp-on') ? document.querySelector<HTMLElement>('.kp.bk') : null; const r = cat?.getBoundingClientRect(); const y = r && r.height > 0 && r.top < innerHeight ? Math.round((innerHeight - r.top) / hudZoom() + 14) : 0; if (y !== subY) { subY = y; if (y) document.documentElement.style.setProperty('--sub7-y', y + 'px'); else document.documentElement.style.removeProperty('--sub7-y'); } }
    // the quest tracker floats just under the corner's status panel, whatever height its text gives it
    if (corner && (qtN++ % 10 === 0 || qtN < 40)) { let b = 0; for (const e of [corner.el, ...Array.from(corner.el.children)]) { const q = e.getBoundingClientRect(); if (q.height > 0) b = Math.max(b, q.bottom); } const y = Math.round(b / hudZoom() + 12); if (b > 0 && Math.abs(y - qtY) > 2) { qtY = y; document.documentElement.style.setProperty('--qt7-y', y + 'px'); } }
    return true;
  });
  const hud: Hud7 = {
    root, dock, corner, storage, tool, mini, map,
    key(k: string) {
      if (k === 'm' && map) { const r = mini?.el.getBoundingClientRect(); map.open(!map.isOpen, r ? { x: r.left + r.width / 2, y: r.top + 140 } : undefined); return true; }
      return tool?.key(k) ?? false;
    },
    ping() { lastPing = performance.now(); },
    setVisible(on: boolean) { root.style.visibility = on ? '' : 'hidden'; },
    dispose() { alive = false; removeEventListener('resize', sizeBar); removeEventListener('keydown', hideKey); document.body.classList.remove('h7-nohud', 'h7-compact'); offSet?.(); if (liveHuds <= 1) document.documentElement.style.removeProperty('--h8z'); barFr?.dispose(); document.body.classList.remove('h7-off'); dock?.dispose(); sel?.dispose(); root.remove(); map?.el.remove(); corner?.dispose(); map?.dispose(); if (--liveHuds <= 0) { liveHuds = 0; document.body.classList.remove('h7'); } if ((window as unknown as { __dock?: Dock }).__dock === dock) delete (window as unknown as { __dock?: Dock }).__dock; },
  };
  g.hud7 = hud;
  return hud;
}

let css = false;
function injectHideCSS() {
  if (css) return; css = true;
  const s = document.createElement('style');
  s.textContent = `
.h7-root { position: fixed; inset: 0; z-index: 30; pointer-events: none; zoom: var(--h8z, 1); }
.h7-root, .h7-ars { transition: opacity .18s ease-out, translate .18s ease-out; }
body.h7-nohud .h7-root, body.h7-nohud .h7-ars { opacity: 0 !important; translate: 0 6px; visibility: hidden; transition: opacity .18s ease-in, translate .18s ease-in, visibility 0s .18s; }
body.h7-compact .c8-grid, body.h7-compact .h7-store, body.h7-compact .m8-rail { display: none !important; }
.qt7, .sub7, .toasts7, .h7-crumb { zoom: var(--h8z, 1); }
.h7-root > * { pointer-events: none; }
.h7-root > .h7-sel { pointer-events: auto; }
.b8 { position: fixed; left: 50%; bottom: 8px; transform: translateX(-50%); z-index: 36; display: flex; align-items: stretch; gap: 14px; padding: 12px 16px 12px 18px; height: 116px; box-sizing: border-box; max-width: calc(100vw / var(--h8z, 1) - 16px); pointer-events: none; transition: translate .35s cubic-bezier(.2,.9,.3,1.2), opacity .25s; }
.b8.big { height: 136px; gap: 22px; padding: 14px 22px; }
.b8-sec { position: relative; display: flex; align-items: stretch; pointer-events: none; }
.b8-mid { align-items: flex-end; }
.b8-vent { width: 10px; align-self: center; height: 56%; flex: none; }
.h8-in .b8 { animation: h8-up .7s cubic-bezier(.2,.9,.3,1.15) backwards; }
.h8-in .c8 { animation: h8-left .6s .12s cubic-bezier(.2,.9,.3,1.15) backwards; }
.h8-in .h7-mini { animation: h8-right .6s .2s cubic-bezier(.2,.9,.3,1.15) backwards; }
@keyframes h8-up { from { translate: 0 160px; opacity: 0; } to { translate: 0 0; opacity: 1; } }
@keyframes h8-left { from { translate: -420px 0; opacity: 0; } to { translate: 0 0; opacity: 1; } }
@keyframes h8-right { from { translate: 340px 0; opacity: 0; } to { translate: 0 0; opacity: 1; } }
body.trp-cards-on .b8 .h7-dock { transform: translateY(150px); opacity: 0; pointer-events: none; }
body.bp-on .b8 { translate: 0 calc(100% + 40px); opacity: 0; pointer-events: none !important; }
body.bp-on .b8 * { pointer-events: none !important; }
body.h7 .hud .cx-top, body.h7 .hud .cx-wheel, body.h7 .hud .cx-map, body.h7 .crate-hud { display: none !important; }
body.h7:not(.bp-on) .hb { display: none !important; }
body.cine-on .h7-root, body.cine-on .h7-map, body.cine-on .h7-ars, body.cine-on .h7-bench { visibility: hidden !important; }
body.h7 .hud .cx-alerts { display: none !important; }
body.h7 .hud .cx-al, body.h7 .hud .cx-al .tm, body.h7 .hud .cx-al .n { font-family: 'OW Text', monospace; font-size: 18px; line-height: 20px; -webkit-font-smoothing: none; }
body.h7-short .hud .cx-al:nth-child(n+4) { display: none; }
body.h7 .hud .cx-sel { display: none !important; }
body.h7 .hud .cx-pausebar { display: none !important; }
body.h7 .hud .cx-ctl { top: 22px !important; }
body.h7 .hud .cx-count { display: none !important; }
body.h7-off:not(.pod7-on) .qt7, body.h7-off:not(.pod7-on) .sub7, body.h7-off .npc7, body.h7-off .bond7 { visibility: hidden !important; }
`;
  document.head.append(s);
}
