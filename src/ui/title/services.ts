// What the SETTINGS panel's gameplay and display rows do while the game runs (installed once, by the title):
//   autosave        every `settings.autosave` minutes of unpaused play on a planet, the run is saved (a toast says so)
//   pauseOnBlur     the window loses focus (alt-tab, another app): the game's pause panel opens
//   renderScale     the 3D's internal resolution (engine.scale): 0 = native (CSS pixels), else 0.5 .. 2
// and the window mode outside the desktop build (the browser's fullscreen; the desktop build has its own API).
import type { Flow } from '../../flow';
import { settings, onSettings } from '../../settings';
import { desktop, DISPLAY_MODES, type DisplayMode } from '../../desktop';
import { installKeyRemap } from './keys';

let installed = false;
let lastSave = Date.now();
export function noteSaved() { lastSave = Date.now(); }
export function lastSavedAt() { return lastSave; }

/** the render scale the setting asks for (the title may ask for more while it is up) */
export function renderScale() { return settings.renderScale > 0 ? settings.renderScale : 1; }

export function installServices(flow: Flow) {
  if (installed) return; installed = true;
  const e = flow.engine;
  const live = () => { const g = flow.game; return g && e.screen === (g as unknown) ? g : null; };
  // autosave
  setInterval(() => {
    const g = live(); if (!g || g.paused || !settings.autosave) return;
    if (Date.now() - lastSave < settings.autosave * 60000) return;
    try { flow.save(); lastSave = Date.now(); void import('../kit').then((k) => k.toast('Autosaved. The expedition is filed on the MERIDIAN.', 'good', 2200)); } catch (err) { console.error('autosave', err); }
  }, 15000);
  // pause on focus loss
  const blur = () => {
    if (!settings.pauseOnBlur) return;
    const g = live() as (null | { paused: boolean; opts?: { hooks?: { openMenu?: (g: unknown) => void } } }); if (!g || g.paused) return;
    if (document.querySelector('.p7-pause, .kp-pause')) return;
    try { g.opts?.hooks?.openMenu?.(g); } catch (err) { console.error('pause on blur', err); }
  };
  addEventListener('blur', blur);
  document.addEventListener('visibilitychange', () => { if (document.hidden) blur(); });
  // the player's key bindings (SETTINGS > CONTROLS), in play on the planet only
  installKeyRemap(() => !!live());
  // the render resolution
  const apply = () => { const k = renderScale(); if (Math.abs(e.scale - k) > 1e-3 && !(e.screen as unknown as { isTitle?: boolean })?.isTitle) { e.scale = k; e.resize(); } };
  onSettings((_s, ch) => { if (ch.includes('renderScale')) apply(); });
  apply();
}

// ------------------------------------------------------------------ the window mode
export function displayModes(): [DisplayMode, string][] {
  return desktop ? DISPLAY_MODES : DISPLAY_MODES.filter(([m]) => m !== 'borderless');
}
export function displayMode(): DisplayMode {
  if (desktop) return desktop.getDisplayMode();
  return document.fullscreenElement ? 'fullscreen' : 'windowed';
}
export async function setDisplayMode(m: DisplayMode): Promise<DisplayMode> {
  if (desktop) return desktop.setDisplayMode(m);
  try {
    if (m === 'fullscreen' && !document.fullscreenElement) await document.documentElement.requestFullscreen();
    else if (m !== 'fullscreen' && document.fullscreenElement) await document.exitFullscreen();
  } catch { /* the browser refused (no gesture, or not allowed in a frame) */ }
  return displayMode();
}
export function onDisplayMode(fn: (m: DisplayMode) => void): () => void {
  if (desktop) return desktop.onDisplayMode(fn);
  const h = () => fn(displayMode()); document.addEventListener('fullscreenchange', h);
  return () => document.removeEventListener('fullscreenchange', h);
}
