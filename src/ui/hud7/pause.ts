// HUD v7 · THE PAUSE PANEL (Esc on the planet with nothing else open). A kit machine panel over a dimmed view: where
// you are, the settlement's state in numbers, and three keys: RESUME, SAVE and QUIT TO TITLE (saves first). V9: no
// SHIP LINK (there is no ship in orbit). Replaces the old void-era pause plate (ASSEMBLY / TO ORBIT).
import type { Game } from '../../game/game';
import { panel, pkey, keyHint, type Panel } from '../kit/panel';
import { uiSfx } from '../kit/sound';
import { tween, ease, pop, wobble } from '../kit/juice';
import { status as kStatus } from '../kit/panel';
import { floatIcon } from '../kit/floatIcon';
import { pxURL, pxCanvas as pxIcon } from '../icons8/px';
import { accVars, type Sys } from './enamel';
import { gauge, button, type BtnC } from './ind';
import { hudZoom } from './frame8';
import { installKitStyle } from '../kit/style';

type G = Game & Record<string, any>;
export interface PauseHooks { region: string; save(): void; quit(): void }

let open: { close(): void } | null = null;
let lastSave = 0;
const ago = (ms: number) => { const s = Math.round(ms / 1000); return s < 60 ? `${s} s ago` : `${Math.floor(s / 60)} min ago`; };

export function pauseOpen() { return !!open; }
export function openPause(game: Game, h: PauseHooks) {
  if (open) return;
  installKitStyle(); css();
  const g = game as G, was = g.paused; g.paused = true;
  // V9 UI · PAUSED as a scene, not a form: the word big over a dithered veil, the place and the hour on a brass plate,
  // the settlement's state as a row of DIALS (each in its system's colour, its sprite on the face), and three FLOATING
  // ICONS on lit plinths (RESUME green, SAVE amber, QUIT red), each name under its sprite and its key beside it
  const veil = document.createElement('div'); veil.className = 'p7-veil p9-veil';
  // V9 4.2: an olive steel console with hazard trim; PAUSED stencilled on a safety-yellow plate, the place on an
  // aluminium data plate, the state on analogue gauges on a grey plate, three heavy push-buttons
  const root = document.createElement('div'); root.className = 'p9 ind-p olive';
  const hz = document.createElement('i'); hz.className = 'p9-hz ind-hz'; root.append(hz);
  const title = document.createElement('div'); title.className = 'p9-title ind-p yellow'; title.textContent = 'PAUSED';
  const c = g.colony, v = c?.vitals;
  const day = g.world?.day ?? 0, hh = Math.floor(((day + 0.25) % 1) * 24), mm = Math.floor(((((day + 0.25) % 1) * 24) % 1) * 60);
  const plateEl = document.createElement('div'); plateEl.className = 'p9-plate ind-np ind-st';
  plateEl.textContent = `${h.region.toUpperCase()} · SOL ${c?.sol ?? 1} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  // the dials: what the pod AI watches (colony/vitals.ts podView) when no one aboard eats or breathes, else the crew's
  const dials = document.createElement('div'); dials.className = 'p9-dials ind-p grey';
  const dial = (name: string, sys: Sys, sprite: string, frac: number, val: string, lvl: 'ok' | 'warn' | 'crit' = 'ok') => {
    const d = document.createElement('div'); d.className = 'p9-dial'; accVars(d, sys);
    const w = document.createElement('div'); w.className = 'p9-dw';
    const f = frac > 0 ? Math.max(0, Math.min(1, frac)) : 0;
    const gg = gauge('p9-g'); d.classList.add(lvl);
    const u = pxURL(sprite, 32); if (u) { const im = document.createElement('img'); im.className = 'p9-spr'; im.src = u; im.alt = ''; gg.el.insertBefore(im, gg.ndl); }
    gg.set(0); requestAnimationFrame(() => requestAnimationFrame(() => gg.set(f)));
    w.append(gg.el);
    const n = document.createElement('span'); n.className = 'ind-st p9-dn'; n.textContent = name;
    const vv = document.createElement('span'); vv.className = 'ind-num p9-dv'; vv.textContent = val;
    d.append(w, n, vv); dials.append(d);
  };
  const pv = v?.podView?.() as { gen: number; draw: number; net: number; charge: number; hull: number; stores: { fill: number; items: number }; beasts: { n: number; fed?: number; starving?: number } | null; teo?: { well: number; o2: number | null } | null; crew: boolean } | undefined;
  if (v && pv && !pv.crew) {
    dial('POWER', 'power', 'hud:bolt', pv.draw > 0 ? pv.gen / Math.max(pv.gen, pv.draw) : 1, `${pv.net >= 0 ? '+' : ''}${pv.net.toFixed(1)}kW`, pv.net < 0 ? 'warn' : 'ok');
    dial('BATTERY', 'battery', 'item:lumen_cell', v.battery / Math.max(1, v.batteryCap), `${Math.round(v.battery)}kWh`);
    dial('STORES', 'stores', 'hud:crate', pv.stores.fill, `${pv.stores.items}`, pv.stores.fill > 0.97 ? 'crit' : pv.stores.fill > 0.85 ? 'warn' : 'ok');
    dial('HULL', 'hull', 'item:reinforced_plate', pv.hull ?? 1, `${Math.round((pv.hull ?? 1) * 100)}%`);
    if (pv.beasts) dial('BEASTS', 'beasts', 'item:egg', Math.min(1, pv.beasts.n / 8), `${pv.beasts.n}`, pv.beasts.starving ? 'crit' : 'ok');
    if (pv.teo) dial('TEO', 'teo', 'hud:medkit', pv.teo.well, `${Math.round(pv.teo.well * 100)}%`, pv.teo.well < 0.35 ? 'crit' : pv.teo.well < 0.6 ? 'warn' : 'ok');
  } else if (v) {
    dial('BATTERY', 'battery', 'item:lumen_cell', v.battery / Math.max(1, v.batteryCap), `${Math.round(v.battery)}kWh`);
    dial('OXYGEN', 'path', 'hud:core', v.o2 / 100, `${Math.round(v.o2)}%`);
    dial('FOOD', 'food', 'hud:meal', Math.min(1, (v.food ?? v.rations ?? 0) / 40), `${Math.round(v.food ?? v.rations ?? 0)}`);
    dial('MORALE', 'teo', 'hud:badge', (v.morale ?? 0) / 100, `${Math.round(v.morale ?? 0)}%`);
  }
  const st = kStatus(lastSave ? `Saved ${ago(performance.now() - lastSave)}` : 'Not saved yet this session', lastSave ? 'ok' : 'info');
  st.el.classList.add('p9-st');
  const keys = document.createElement('div'); keys.className = 'p9-keys';
  const close = (after?: () => void) => {
    if (!open) return; open = null;
    removeEventListener('keydown', onKey, true);
    uiSfx('swishOut', 0.45);
    void tween(180, (k) => { root.style.transform = `translate(-50%, calc(-50% + ${Math.round(k * k * 40)}px)) scale(${1 - k * 0.06})`; root.style.opacity = String(1 - k); veil.style.opacity = String(1 - k); }, ease.inCubic).then(() => { root.remove(); veil.remove(); });
    g.paused = was; after?.();
  };
  const save = () => { try { h.save(); lastSave = performance.now(); st.set('Saved just now', 'ok'); uiSfx('confirm', 0.6); pop(st.el, 0.4); } catch (e) { console.error('save', e); st.set('Could not save: browser storage is off', 'bad'); uiSfx('error', 0.6); } };
  const dev = Math.max(1, Math.round((devicePixelRatio || 1) * hudZoom()));
  const BC: Partial<Record<Sys, BtnC>> = { beasts: 'green', power: 'yellow', troops: 'red' };
  const add = (label: string, key: string, sprite: string, sys: Sys, fn: () => void, tip: string) => {
    const cv = pxIcon(sprite, 64 * dev) ?? document.createElement('canvas'); cv.style.width = cv.style.height = '64px'; cv.style.imageRendering = 'pixelated';
    const fi = floatIcon({ canvas: cv, name: label, size: [34, 34], scale: 2, sound: 'click', nameSize: 16, onClick: () => fn() });
    const slot = document.createElement('div'); slot.className = 'p9-key'; accVars(slot, sys);
    const btn = button(BC[sys] ?? 'yellow', 'p9-btn');
    fi.el.querySelector('.k7-name')?.classList.add('ind-np', 'ind-st');
    const kc = document.createElement('b'); kc.className = 'ind-st p9-kc'; kc.textContent = key;
    fi.el.title = tip;
    fi.el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') wobble(cv); });
    slot.append(btn, fi.el, kc); keys.append(slot);
  };
  add('RESUME', 'ESC', 'hud:drone', 'beasts', () => close(), 'Back to the settlement.');
  add('SAVE', 'S', 'hud:scroll', 'power', save, 'Write the run to this browser (the settlement also saves itself every minute).');
  add('QUIT', 'Q', 'hud:dish', 'troops', () => { save(); close(() => h.quit()); }, 'Save, then go back to the title (CONTINUE resumes).');
  root.append(title, plateEl, dials, keys, st.el);
  const onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (k === 'escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
    if (k === 's') { e.preventDefault(); e.stopImmediatePropagation(); save(); return; }
    if (k === 'q') { e.preventDefault(); e.stopImmediatePropagation(); save(); close(() => h.quit()); return; }
    // nothing else reaches the game under the panel
    e.stopImmediatePropagation();
  };
  addEventListener('keydown', onKey, true);
  veil.addEventListener('pointerdown', (e) => { if (e.target === veil) close(); });
  document.body.append(veil, root);
  uiSfx('swishIn', 0.5); uiSfx('metalClose', 0.3);
  root.style.opacity = '0';
  // the scene slides in with an ease-out-back (180 ms), the dials and keys follow in a stagger
  void tween(180, (k) => { root.style.transform = `translate(-50%, calc(-50% + ${Math.round((1 - k) * 50)}px)) scale(${0.94 + k * 0.06})`; root.style.opacity = String(Math.min(1, k * 1.6)); veil.style.opacity = String(Math.min(1, k * 1.4)); }, ease.outBack);
  open = { close: () => close() };
}
export function closePause() { open?.close(); }

let done = false;
function css() {
  if (done) return; done = true;
  const s = document.createElement('style');
  s.textContent = `
.p7-veil { position: fixed; inset: 0; z-index: 9300; background: radial-gradient(ellipse at 50% 50%, rgba(8,9,12,.45), rgba(8,9,12,.82)); }
.p7-panel { position: fixed !important; left: 50%; top: 50%; width: 460px; z-index: 9301; transform: translate(-50%, -50%); zoom: var(--h8z, 1); }
.p7-keys { display: flex; flex-direction: column; align-items: center; gap: 8px; margin: 12px 0 6px; }
.p7-hints { display: flex; gap: 16px; justify-content: center; margin-top: 6px; }
.p9-veil { background: radial-gradient(ellipse at 50% 45%, rgba(10,22,26,.5), rgba(6,8,12,.86) 75%); backdrop-filter: saturate(.55) brightness(.8); }
.p9 { position: fixed; left: 50%; top: 50%; z-index: 9301; transform: translate(-50%, -50%); zoom: var(--h8z, 1); display: flex; flex-direction: column; align-items: center; gap: 14px; pointer-events: none; }
.p9 > * { pointer-events: auto; }
.p9-title { font-family: 'OW Head', monospace; font-size: 82px; line-height: 76px; color: #ffe39a; letter-spacing: .04em; -webkit-font-smoothing: none;
  text-shadow: -4px 0 #08090c, 4px 0 #08090c, 0 -4px #08090c, 0 4px #08090c, 4px 4px #08090c, 4px 8px #6a3a10, 8px 12px #08090c, 0 18px 18px rgba(0,0,0,.5); animation: p9-float 3.2s ease-in-out infinite alternate; }
@keyframes p9-float { from { translate: 0 2px; rotate: -.6deg; } to { translate: 0 -3px; rotate: .6deg; } }
.p9-plate { position: relative; isolation: isolate; padding: 2px 16px; color: #2a1c08 !important; text-shadow: 0 1px 0 rgba(255,236,170,.6) !important; }
.p9-plate .k7-skin { z-index: -1 !important; }
.p9-dials { display: flex; gap: 10px; margin-top: 6px; }
.p9-dial { display: flex; flex-direction: column; align-items: center; width: 80px; animation: p9-in .3s cubic-bezier(.34,1.56,.64,1) backwards; }
.p9-dial:nth-child(2) { animation-delay: .04s; } .p9-dial:nth-child(3) { animation-delay: .08s; } .p9-dial:nth-child(4) { animation-delay: .12s; } .p9-dial:nth-child(5) { animation-delay: .16s; } .p9-dial:nth-child(6) { animation-delay: .2s; }
@keyframes p9-in { from { opacity: 0; transform: translateY(16px) scale(.8); } }
.p9-dw { position: relative; width: 68px; height: 68px; filter: drop-shadow(2px 3px 0 rgba(5,6,8,.55)); }
.p9-dw > * { position: absolute; image-rendering: pixelated; }
.p9-face, .p9-ndl { left: 0; top: 0; }
.p9-spr { left: 18px; top: 16px; width: 32px; height: 32px; }
.p9-dn { margin-top: 2px; font-family: 'OW Num', monospace; font-size: 11px; line-height: 12px; letter-spacing: .06em; color: var(--acc); text-shadow: -2px 0 #08090c, 2px 0 #08090c, 0 -2px #08090c, 0 2px #08090c; }
.p9-dv { color: #fff4d8; }
.p9-keys { display: flex; gap: 26px; margin-top: 10px; }
.p9-key { position: relative; width: 112px; height: 118px; animation: p9-in .34s cubic-bezier(.34,1.56,.64,1) .1s backwards; }
.p9-key:nth-child(2) { animation-delay: .16s; } .p9-key:nth-child(3) { animation-delay: .22s; }
.p9-pad, .p9-halo { position: absolute; left: 50%; transform: translateX(-50%); pointer-events: none; }
.p9-pad { bottom: 22px; }
.p9-halo { bottom: 26px; opacity: .35; transition: opacity .2s; }
.p9-key:hover .p9-halo { opacity: 1; }
.p9-key .k7-fi { position: absolute; inset: 0 0 0 0; justify-content: flex-end; --glow: var(--acc); }
.p9-key .k7-fi .k7-ic { margin-bottom: 16px; }
.p9-key .k7-fi .k7-glow { display: none; }
.p9-key .k7-fi .k7-name { color: var(--acc); transform: none !important; }
.p9-key .k7-fi.hot .k7-name { color: var(--acc-top); }
.p9-key .k7-fi.hot .k7-ic { transform: translateY(-10px); }
.p9-kc { position: absolute; right: 4px; top: 10px; color: var(--acc); font-size: 18px; opacity: .85; pointer-events: none; }
.p9-st { margin-top: 2px; }

/* ---- V9 4.2 · the pause console */
.p9 { padding: 30px 34px 22px; gap: 12px; --ind-b: 22px; }
.p9-hz { position: absolute; left: 24px; right: 24px; top: 8px; height: 12px; }
.p9-title { font-family: 'IND Stencil', monospace !important; font-size: 40px !important; line-height: 44px !important; letter-spacing: .2em !important; color: var(--ind-ink) !important; text-shadow: 0 0 1px rgba(23,21,15,.5) !important; padding: 10px 30px 8px 36px; --ind-b: 16px; -webkit-font-smoothing: antialiased; }
.p9-plate { padding: 3px 14px 2px; --ind-b: 10px; font-size: 14px; letter-spacing: .14em; }
.p9-dials { gap: 6px; padding: 14px 16px 10px; --ind-b: 16px; margin-top: 2px; }
.p9-dial { width: 76px; }
.p9-dw { width: 64px; height: 64px; filter: none; }
.p9-dw > .ind-g { position: relative; width: 64px; height: 64px; }
.p9-g .p9-spr { position: absolute; inset: auto; left: 16px; top: 27px; width: 32px; height: 32px; image-rendering: pixelated; mix-blend-mode: multiply; }
.p9-dial.warn .p9-dw { filter: drop-shadow(0 0 6px rgba(255,174,26,.75)); }
.p9-dial.crit .p9-dw { filter: drop-shadow(0 0 8px rgba(255,75,50,.9)); }
.p9-dn { font-family: 'IND Stencil', monospace; font-size: 10px; letter-spacing: .12em; color: var(--ind-paint); text-shadow: 0 1px 0 rgba(0,0,0,.75); margin-top: 3px; }
.p9-dv { font-size: 14px; line-height: 17px; }
.p9-keys { gap: 22px; margin-top: 4px; }
.p9-key { width: 104px; height: 122px; }
.p9-btn { position: absolute; left: 50%; top: 4px; margin-left: -36px; }
.p9-key:has(.k7-fi.down) .p9-btn .ind-b0 { opacity: 0; } .p9-key:has(.k7-fi.down) .p9-btn .ind-b1 { opacity: 1; }
.p9-key:has(.k7-fi.hot) .p9-btn { filter: brightness(1.12); }
.p9-key .k7-fi { justify-content: flex-start; }
.p9-key .k7-fi .k7-ic { position: absolute; left: 50%; top: 22px; margin: 0 0 0 -18px !important; width: 36px; height: 36px; display: grid; place-items: center; transform: none !important; }
.p9-key .k7-fi.down .k7-ic { translate: 0 1px; }
.p9-key .k7-fi .k7-bob { animation: none !important; transform: none !important; display: grid; place-items: center; }
.p9-key .k7-fi .k7-model { width: 32px !important; height: 32px !important; image-rendering: pixelated; }
.p9-key .k7-fi .k7-sh { display: none !important; }
.p9-key .k7-fi .k7-name { position: absolute; left: 50%; bottom: 4px; translate: -50% 0; padding: 3px 10px 2px; --ind-b: 9px; font-size: 13px !important; line-height: 15px !important; letter-spacing: .14em; color: var(--ind-ink) !important; text-shadow: none !important; white-space: nowrap; }
.p9-kc { right: 0; top: 0; font-size: 11px; line-height: 15px; padding: 0 4px; color: var(--ind-paint); background: #1c1e1f; box-shadow: inset 0 0 0 1px #45494b, 0 1px 0 #000; opacity: 1; }
.p9-st { margin-top: 0; }
`;
  document.head.append(s);
}

/** a region's outcome (the settlement lost, a region secured): a kit panel with what happened and one key onward */
export function openResult(o: { title: string; sub: string; lines: string[]; key: string; tone?: 'yellow' | 'red'; then(): void }) {
  installKitStyle(); css();
  const veil = document.createElement('div'); veil.className = 'p7-veil';
  const p: Panel = panel({ title: o.title, tone: o.tone === 'red' ? 'red' : 'gun', lamps: [o.tone === 'red' ? 'red' : 'green'], toggles: 2 });
  p.el.classList.add('p7-panel');
  p.section(o.sub);
  for (const l of o.lines) p.text(l);
  const keys = document.createElement('div'); keys.className = 'p7-keys'; p.body.append(keys);
  const k = pkey(o.key, () => { p.dispose(); veil.remove(); o.then(); }, { tone: o.tone ?? 'yellow', lamp: false, sound: 'confirm', w: 300, h: 34 });
  keys.append(k);
  document.body.append(veil, p.el);
  uiSfx('bong', 0.5);
}

/** a choice the game puts to you (a rival's demand, a story fork): a kit panel with the situation in words and one
 *  push key per answer (a disabled one says why); returns a handle to close it from outside */
export function openChoice(o: { title: string; sub: string; lines: string[]; keys: { label: string; tone?: 'yellow' | 'cream' | 'red' | 'blue'; tip?: string; off?: string | false; run(): void }[] }) {
  installKitStyle(); css();
  const veil = document.createElement('div'); veil.className = 'p7-veil';
  const p: Panel = panel({ title: o.title, tone: 'gun', lamps: ['amber', 'red'], toggles: 2, hazard: true });
  p.el.classList.add('p7-panel'); p.el.style.width = '560px';
  p.section(o.sub);
  for (const l of o.lines) p.text(l);
  const keys = document.createElement('div'); keys.className = 'p7-keys'; keys.style.flexDirection = 'row'; keys.style.justifyContent = 'center'; keys.style.gap = '12px'; p.body.append(keys);
  let done = false;
  const close = () => { if (done) return; done = true; p.dispose(); veil.remove(); };
  for (const k of o.keys) {
    const b = pkey(k.label, () => { if (k.off) { uiSfx('error', 0.5); return; } close(); k.run(); }, { tone: k.tone ?? 'cream', lamp: k.off ? 'red' : 'green', sound: 'confirm', h: 34 });
    if (k.off) b.setDisabled(true);
    b.title = k.off ? `${k.tip ?? ''} (${k.off})`.trim() : (k.tip ?? '');
    keys.append(b);
  }
  const why = o.keys.filter((k) => k.off).map((k) => `${k.label}: ${k.off}`);
  if (why.length) p.status(why.join(' · '), 'warn');
  document.body.append(veil, p.el);
  uiSfx('bong', 0.5); uiSfx('glitch', 0.3);
  return { close };
}
