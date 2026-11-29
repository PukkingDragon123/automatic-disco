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
  for (const x of [dock, corner, storage, tool, mini, sel]) if (x) root.append(x.el);
  if (dock) { g.dock = dock; (window as unknown as { __dock: Dock }).__dock = dock; }
  if (map) g.map7 = map;
  let alive = true, lastPing = -1, qtN = 0, qtY = -1;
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
    // the game's other floating layers (quest tracker, subtitles, people's marks) follow: they floated over the ship hub
    // and the workshop pushed over the game
    const off = !pinged; if (document.body.classList.contains('h7-off') !== off) document.body.classList.toggle('h7-off', off);
    if (!show) return true;
    // the body class that hides the old HUD's pieces (the logistics hotbar, the crate plate) must hold while this HUD
    // is live: the game it replaced removed it on dispose after this one was built (a continue, a travel)
    if (!document.body.classList.contains('h7')) document.body.classList.add('h7');
    corner?.update(dt); storage?.update(dt); tool?.update(dt); try { sel?.update(dt); } catch (e) { console.error('selection panel', e); }
    // the dock sits in the free span between the storage shelf and the tool turret (narrow screens)
    if (dock && storage && tool && (qtN < 3 || qtN % 10 === 5)) { const a = storage.el.getBoundingClientRect(), b = (tool.el.querySelector('.h7-stage') ?? tool.el).getBoundingClientRect(); if (a.width && b.width) dock.place(a.right, b.left); }
    document.body.classList.toggle('h7-short', innerHeight < 900);
    // the quest tracker floats just under the corner's status panel, whatever height its text gives it
    if (corner && (qtN++ % 10 === 0 || qtN < 40)) { let b = 0; for (const e of [corner.el, ...Array.from(corner.el.children)]) { const q = e.getBoundingClientRect(); if (q.height > 0) b = Math.max(b, q.bottom); } const y = Math.round(b + 12); if (b > 0 && Math.abs(y - qtY) > 2) { qtY = y; document.documentElement.style.setProperty('--qt7-y', y + 'px'); } }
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
    dispose() { alive = false; document.body.classList.remove('h7-off'); dock?.dispose(); sel?.dispose(); root.remove(); map?.el.remove(); corner?.dispose(); map?.dispose(); if (--liveHuds <= 0) { liveHuds = 0; document.body.classList.remove('h7'); } if ((window as unknown as { __dock?: Dock }).__dock === dock) delete (window as unknown as { __dock?: Dock }).__dock; },
  };
  g.hud7 = hud;
  return hud;
}

let css = false;
function injectHideCSS() {
  if (css) return; css = true;
  const s = document.createElement('style');
  s.textContent = `
.h7-root { position: fixed; inset: 0; z-index: 30; pointer-events: none; }
.h7-root > * { pointer-events: none; }
.h7-root > .h7-sel { pointer-events: auto; }
body.h7 .hud .cx-top, body.h7 .hud .cx-wheel, body.h7 .hud .cx-map, body.h7 .crate-hud { display: none !important; }
body.h7:not(.bp-on) .hb { display: none !important; }
body.cine-on .h7-root, body.cine-on .h7-map, body.cine-on .h7-ars, body.cine-on .h7-bench { visibility: hidden !important; }
body.h7 .hud .cx-alerts { top: 330px !important; right: 12px !important; width: 300px !important; }
body.h7 .hud .cx-al, body.h7 .hud .cx-al .tm, body.h7 .hud .cx-al .n { font-family: 'Alagard', monospace; font-size: 16px; line-height: 18px; -webkit-font-smoothing: none; }
body.h7-short .hud .cx-al:nth-child(n+4) { display: none; }
body.h7 .hud .cx-sel { display: none !important; }
body.h7 .hud .cx-pausebar { display: none !important; }
body.h7 .hud .cx-ctl { top: 22px !important; }
body.h7 .hud .cx-count { display: none !important; }
body.h7-off:not(.pod7-on) .qt7, body.h7-off:not(.pod7-on) .sub7, body.h7-off .npc7, body.h7-off .bond7 { visibility: hidden !important; }
`;
  document.head.append(s);
}
