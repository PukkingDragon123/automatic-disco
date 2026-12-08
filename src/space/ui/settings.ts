// MERIDIAN's settings (V9 section 3; src/settings.ts createSettings, saved under 'meridian.settings'): the common
// settings both games share (volumes, UI scale, screen shake) plus MERIDIAN's gore level, and the SETTINGS screen that
// edits them, in the kit's riveted housing:
//   SOUND     MASTER / MUSIC / EFFECTS: LED sliders (click or drag along the well, or the - + keys); a recorded tick
//   DISPLAY   UI SCALE (AUTO / 100 / 150 / 200 %), FULLSCREEN (the desktop shell's window mode, or the browser's),
//             SCREEN SHAKE (strength)
//   CONTENT   GORE: ON (the fallen lie where they fell), REDUCED (carried off after a while), OFF (no bodies left)
// The shared kits (UI sounds, tooltips, the base's audio) read src/settings.ts's live store: every change here is
// mirrored into it, so the two stay one. applyScale() sets --mz (MERIDIAN's housings) and --h8z (the kit's tooltips).
//   meridianSettings / setMeridian(patch) / applyScale() / openSettings({ onClose, onTitle }) (onTitle: SAVE & TITLE)
import { createSettings, setSettings, type CommonSettings, type Gore } from '../../settings';
import { desktop } from '../../desktop';
import { panel, pkey, bindTip, type Panel, type PKey } from '../../ui/kit/panel';
import { uiSfx } from '../../ui/kit/sound';
import { pop } from '../../ui/kit/juice';
import { installMeridianCSS, ledBar } from './theme';

const GORES: Gore[] = ['on', 'reduced', 'off'];
export const store = createSettings('meridian', { gore: 'on' as Gore }, (d, D) => ({ gore: GORES.includes(d.gore as Gore) ? d.gore as Gore : D.gore }));
export const meridianSettings = store.settings;
const COMMON: (keyof CommonSettings)[] = ['master', 'music', 'sfx', 'uiScale', 'shake', 'shakeK'];
export function setMeridian(patch: Partial<CommonSettings & { gore: Gore }>) {
  store.set(patch);
  const mirror: Record<string, unknown> = {};
  for (const k of Object.keys(patch)) if ((COMMON as string[]).includes(k) || k === 'gore') mirror[k] = (patch as Record<string, unknown>)[k];
  setSettings(mirror);
  if ('uiScale' in patch) applyScale();
}
/** the UI zoom for MERIDIAN's housings: whole steps of the 1280 x 720 layout (AUTO: 2x from 1440 lines up) */
export function uiZoom() { const v = meridianSettings.uiScale; return v === 3 ? 1.5 : v === 4 ? 2 : v === 2 ? 1 : innerHeight >= 1400 && innerWidth >= 2400 ? 2 : 1; }
export function applyScale() {
  const z = uiZoom(), r = document.documentElement.style;
  r.setProperty('--mz', String(z)); r.setProperty('--h8z', String(z));
}
addEventListener('resize', () => applyScale());

function isFull() { return desktop ? desktop.getDisplayMode() === 'fullscreen' : !!document.fullscreenElement; }
async function setFull(on: boolean) {
  if (desktop) { await desktop.setDisplayMode(on ? 'fullscreen' : 'windowed'); return; }
  try { if (on && !document.fullscreenElement) await document.documentElement.requestFullscreen(); else if (!on && document.fullscreenElement) await document.exitFullscreen(); } catch { /* the browser refused (no gesture) */ }
}

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  installMeridianCSS();
  const s = document.createElement('style'); s.id = 'meridian-set-css';
  s.textContent = `
.mr-set { position: fixed; inset: 0; z-index: 85; display: grid; place-items: center; background: radial-gradient(ellipse at center, rgba(2,3,8,.45), rgba(2,3,8,.82)); font-family: 'OW Text', monospace; }
.mr-set > .kp { width: 620px; max-height: calc(100vh / var(--mz, 1) - 24px); }
.mr-set .kp-body { display: grid; gap: 6px; }
.mr-set .row { display: grid; grid-template-columns: 150px 1fr; align-items: center; gap: 10px; padding: 4px 8px 4px 10px; background: linear-gradient(#14181c, #0c0f12); box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #2a3036, inset -1px -1px 0 #08090b; }
.mr-set .row:hover { box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #3a424a, inset -1px -1px 0 #08090b, 0 0 0 1px rgba(242,200,98,.25); }
.mr-set .row > .k7-t16 { color: #e8e2c8; }
.mr-set .ctl { display: flex; align-items: center; gap: 6px; justify-content: flex-end; }
.mr-set .sl { display: flex; align-items: center; gap: 6px; }
.mr-set .sl canvas { width: 220px; height: 16px; cursor: pointer; image-rendering: pixelated; }
.mr-set .sl .v { width: 48px; text-align: right; color: #fff4d0; }
.mr-set .keys { display: flex; gap: 10px; justify-content: space-between; margin-top: 4px; }
.mr-set .note { color: #9aa294; white-space: normal; line-height: 13px; }
`;
  document.head.append(s);
}

export interface SettingsHandle { el: HTMLDivElement; dispose(): void }
let open: SettingsHandle | null = null;
/** the SETTINGS screen is up (the base ignores its keys meanwhile) */
export const settingsOpen = () => !!open;
/** the SETTINGS screen over whatever is up (Esc or BACK closes it) */
export function openSettings(o: { onClose?: () => void; onTitle?: () => void } = {}): SettingsHandle {
  if (open) return open;
  css(); applyScale();
  const S = meridianSettings;
  const root = document.createElement('div'); root.className = 'mr-set'; document.body.append(root);
  const p: Panel = panel({ title: 'SETTINGS', tone: 'gun', lamps: ['green', 'amber'], serial: 'CFG-2', stencil: 'UNAA MERIDIAN · CONSOLE PREFERENCES', knobs: 2, handles: true });
  root.append(p.el);
  const refreshers: (() => void)[] = [];
  const row = (label: string, tip: string) => {
    const r = document.createElement('div'); r.className = 'row'; p.body.append(r);
    const l = document.createElement('span'); l.className = 'k7-t16'; l.textContent = label; r.append(l);
    const c = document.createElement('div'); c.className = 'ctl'; r.append(c);
    bindTip(l, () => ({ title: label, desc: tip }));
    return c;
  };
  /** an LED slider 0..1 in tenths: the well takes clicks and drags, - and + step it */
  const slider = (label: string, tip: string, get: () => number, set: (v: number) => void, col = '#62e8d8') => {
    const c = row(label, tip), w = document.createElement('div'); w.className = 'sl'; c.append(w);
    const minus = pkey('-', () => put(get() - 0.1), { w: 30, h: 28, lamp: false, sound: 'tick' });
    const cv = document.createElement('canvas');
    const plus = pkey('+', () => put(get() + 0.1), { w: 30, h: 28, lamp: false, sound: 'tick' });
    const v = document.createElement('span'); v.className = 'k7-t16 v';
    w.append(minus, cv, plus, v);
    const draw = () => { ledBar(cv, 110, 8, get(), col, '#10262a', { segs: 20 }); v.textContent = Math.round(get() * 100) + '%'; };
    const put = (x: number) => { const q = Math.round(Math.max(0, Math.min(1, x)) * 20) / 20; if (q === get()) return; set(q); draw(); uiSfx('tick', 0.35); };
    let drag = false;
    const at = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); put((e.clientX - r.left - 4) / (r.width - 8)); };
    cv.addEventListener('pointerdown', (e) => { drag = true; cv.setPointerCapture(e.pointerId); at(e); });
    cv.addEventListener('pointermove', (e) => { if (drag) at(e); });
    cv.addEventListener('pointerup', () => { drag = false; });
    draw(); refreshers.push(draw);
  };
  /** a row of radio keys: the lit one is the current choice */
  const choice = <T>(label: string, tip: string, opts: [T, string, string][], get: () => T, set: (v: T) => void) => {
    const c = row(label, tip), keys: PKey[] = [];
    for (const [val, name, desc] of opts) {
      const k = pkey(name, () => { set(val); sync(); }, { h: 28, lamp: 'green', sound: 'toggle' });
      bindTip(k, () => ({ title: `${label}: ${name}`, desc }));
      keys.push(k); c.append(k);
    }
    const sync = () => opts.forEach(([val], i) => keys[i].setOn(get() === val));
    sync(); refreshers.push(sync);
  };
  p.section('SOUND', 'RECORDED');
  slider('MASTER', 'Every sound in the game.', () => S.master, (v) => setMeridian({ master: v }));
  slider('MUSIC', 'The score and the room tones.', () => S.music, (v) => setMeridian({ music: v }), '#f2c862');
  slider('EFFECTS', 'Machines, picks, weapons and the interface.', () => S.sfx, (v) => setMeridian({ sfx: v }), '#f2c862');
  p.section('DISPLAY', `${innerWidth} x ${innerHeight}`);
  choice<number>('UI SCALE', 'How big the panels and their text are drawn. AUTO doubles them on very large screens.', [[0, 'AUTO', 'The plain size, doubled from 2560 x 1440 up.'], [2, '100%', 'The plain size.'], [3, '150%', 'Half again as big.'], [4, '200%', 'Twice as big: for big screens far away.']], () => S.uiScale, (v) => setMeridian({ uiScale: v }));
  choice<boolean>('FULLSCREEN', 'Fill the screen, or play in a window.', [[true, 'ON', 'The game fills the screen.'], [false, 'OFF', 'The game plays in a window.']], () => isFull(), (v) => { void setFull(v).then(() => refreshers.forEach((f) => f())); });
  slider('SCREEN SHAKE', 'How hard the camera shakes for explosions and heavy machines. 0 turns it off.', () => (S.shake ? S.shakeK : 0), (v) => setMeridian({ shake: v > 0, shakeK: v }), '#ff8a5a');
  p.section('CONTENT', '');
  choice<Gore>('GORE', 'What happens to the crew who die on the rock.', [['on', 'ON', 'The fallen lie where they fell until the mission ends.'], ['reduced', 'REDUCED', 'The fallen are carried off after a little while.'], ['off', 'OFF', 'No bodies are left: the fallen fade at once.']], () => S.gore, (v) => setMeridian({ gore: v }));
  const note = document.createElement('div'); note.className = 'mr-st note'; note.textContent = 'SAVED AS YOU CHANGE THEM · ESC CLOSES'; p.body.append(note);
  const keys = document.createElement('div'); keys.className = 'keys'; p.body.append(keys);
  keys.append(pkey('DEFAULTS', () => { const d = { master: 0.8, music: 0.55, sfx: 0.9, uiScale: 0, shake: true, shakeK: 0.6, gore: 'on' as Gore }; setMeridian(d); refreshers.forEach((f) => f()); }, { h: 34, lamp: 'amber', sound: 'switch' }));
  if (o.onTitle) { const t = pkey('SAVE & TITLE', () => { const f = o.onTitle!; close(); f(); }, { h: 34, lamp: 'amber', sound: 'confirm' }); bindTip(t, () => ({ title: 'SAVE AND QUIT TO TITLE', desc: 'The base is saved as it stands; CONTINUE on the title brings it back.' })); keys.append(t); }
  keys.append(pkey('BACK', () => close(), { h: 34, w: 130, lamp: 'green', sound: 'back' }));
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } };
  addEventListener('keydown', key, true);
  const onFull = () => refreshers.forEach((f) => f());
  document.addEventListener('fullscreenchange', onFull);
  pop(p.el, 0.5);
  const close = () => { if (!open) return; removeEventListener('keydown', key, true); document.removeEventListener('fullscreenchange', onFull); p.dispose(); root.remove(); open = null; o.onClose?.(); };
  open = { el: root, dispose: close };
  return open;
}
