// Player settings, persisted in localStorage under the running app's own namespace: ODDWORLD (index.html) saves
// 'oddworld.settings', MERIDIAN (space.html) 'meridian.settings', so the two games never share a key. Any system can
// read `settings` and subscribe with onSettings(fn); the menu's settings plate writes them with setSettings(patch).
//   quality: 'low' | 'medium' | 'high'  -> qualityProfile() says what each tier turns on (SSAO, bloom, shadows, pixel ratio)
//   uiScale: 0 = automatic (by window height), or a fixed UI scale in half steps 1.5..4 (the HUD shows it as 75%..200%:
//     hudZoom() = uiScale / 2; the older kit's whole-pixel --s rounds it)
//   motionBlur: 0..1 strength of the camera and object motion blur (MOTION_BLUR_LEVELS names the steps; 'high' is the
//     desktop default). Low quality and the OS reduced-motion preference turn it off: read motionBlurK(), not this.
//   shake / shakeK: screen shake on or off, and its strength 0..1 (the slider, default 60%): read shakeK(), not these
//   gore: 'on' | 'reduced' | 'off' (ODDWORLD; the physics and combat teams read settings.gore): blood, wounds, gibs
// For MERIDIAN: `CommonSettings` is the shape both games share and `createSettings(ns, extraDefaults, extraLoad)` makes a
// namespaced store of it (plus its own fields); the default store here already picks 'meridian' on space.html.
export type Quality = 'low' | 'medium' | 'high';
/** ODDWORLD's gore level: full, reduced (no gibs or severing, fewer and darker blood specks, no wounds on the mesh), off */
export type Gore = 'on' | 'reduced' | 'off';
/** the settings both games have (MERIDIAN can import this shape and createSettings) */
export interface CommonSettings {
  master: number; music: number; sfx: number; quality: Quality; uiScale: number; shake: boolean; motionBlur: number;
  /** screen shake strength 0..1 (the slider; 0.6 by default); `shake` false turns it off whatever this says */
  shakeK: number;
  /** MENU v8: spoken lines (0..1); the render resolution (0 = native CSS px, else a scale 0.5..2 of it); pause when the
   *  window loses focus; tooltip detail (0 off, 1 brief, 2 full); autosave every n minutes (0 = off) */
  voice: number; renderScale: number; pauseOnBlur: boolean; tips: number; autosave: number;
  /** MENU v8: key rebinding, logical key -> the physical key the player chose (only changed ones; src/ui/title/keys.ts) */
  keys: Record<string, string>;
}
/** ODDWORLD's settings: the common ones and the gore level */
export interface Settings extends CommonSettings { gore: Gore; /** polish 4: the HUD's compact mode (vitals, stores strip and map rail folded away) */ compactHud: boolean }
/** the motion blur steps a settings row offers (label, strength) */
export const MOTION_BLUR_LEVELS: [string, number][] = [['OFF', 0], ['LOW', 0.3], ['MEDIUM', 0.55], ['HIGH', 0.8], ['MAX', 1]];
/** the OS asks for less motion (no motion blur then, whatever the slider says) */
export function reducedMotion() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } }
const coarse = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };
/** the running app's storage namespace: 'meridian' on MERIDIAN's page (space.html, the app://meridian shell), else 'oddworld' */
export function appNamespace(): 'oddworld' | 'meridian' {
  try { return /space\.html$/i.test(location.pathname) || location.host === 'meridian' ? 'meridian' : 'oddworld'; } catch { return 'oddworld'; }
}
/** a localStorage key in the running app's namespace ('oddworld.<k>' or 'meridian.<k>') */
export const nsKey = (k: string, ns: string = appNamespace()) => `${ns}.${k}`;
/** a first-run quality guess: phones and tablets start low, integrated or software GPUs medium, everything else high */
function guessQuality(): Quality {
  try {
    if (matchMedia('(pointer: coarse)').matches) return 'low';
    const gl = document.createElement('canvas').getContext('webgl2') as WebGL2RenderingContext | null;
    if (!gl) return 'low';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /intel|mali|adreno|powervr|swiftshader|llvmpipe|software/.test(r) ? 'medium' : 'high';
  } catch { return 'medium'; }
}
/** the common defaults (a first-run quality guess; motion blur off on touch devices and under reduced motion) */
export function commonDefaults(): CommonSettings {
  return { master: 0.8, music: 0.55, sfx: 0.9, quality: guessQuality(), uiScale: 0, shake: true, shakeK: 0.6, motionBlur: reducedMotion() || coarse() ? 0 : 0.8, voice: 1, renderScale: 0, pauseOnBlur: true, tips: 2, autosave: 5, keys: {} };
}
const num = (v: unknown, def: number, lo: number, hi: number) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
/** a saved object read back field by field (anything missing, mistyped or out of range takes its default) */
function loadCommon(d: Partial<CommonSettings>, D: CommonSettings): CommonSettings {
  return {
    master: num(d.master, D.master, 0, 1), music: num(d.music, D.music, 0, 1), sfx: num(d.sfx, D.sfx, 0, 1),
    quality: d.quality === 'low' || d.quality === 'medium' || d.quality === 'high' ? d.quality : D.quality,
    uiScale: Math.round(num(d.uiScale, 0, 0, 4) * 2) / 2, shake: typeof d.shake === 'boolean' ? d.shake : D.shake,
    // shakeK arrived with V9: an older save's ON keeps the default strength
    shakeK: num(d.shakeK, D.shakeK, 0, 1),
    motionBlur: num(d.motionBlur, D.motionBlur, 0, 1),
    voice: num(d.voice, D.voice, 0, 1), renderScale: num(d.renderScale, 0, 0, 2), pauseOnBlur: typeof d.pauseOnBlur === 'boolean' ? d.pauseOnBlur : D.pauseOnBlur,
    tips: num(d.tips, D.tips, 0, 2) | 0, autosave: num(d.autosave, D.autosave, 0, 60) | 0,
    keys: d.keys && typeof d.keys === 'object' ? Object.fromEntries(Object.entries(d.keys).filter(([a, b]) => typeof a === 'string' && typeof b === 'string' && b.length > 0 && b.length < 12)) : {},
  };
}
export interface SettingsStore<T extends CommonSettings> {
  /** the live settings (read freely; write through set) */
  readonly settings: T;
  /** subscribe to changes; returns an unsubscribe */
  on(fn: (s: T, changed: (keyof T)[]) => void): () => void;
  set(patch: Partial<T>): void;
  reset(): void;
  /** the localStorage key it saves under */
  readonly key: string;
}
/**
 * a settings store saved under '<ns>.settings': the common settings plus a game's own (`extra` gives their defaults,
 * `loadExtra` reads them back from a saved object). MERIDIAN: createSettings('meridian', { ... }, (d, D) => ({ ... })).
 */
export function createSettings<X extends object>(ns: string, extra: X, loadExtra: (d: Record<string, unknown>, D: X) => X): SettingsStore<CommonSettings & X> {
  type T = CommonSettings & X;
  const key = nsKey('settings', ns), D = { ...commonDefaults(), ...extra } as T;
  let live: T;
  try {
    const raw = localStorage.getItem(key), d = raw ? JSON.parse(raw) as Record<string, unknown> : null;
    live = d && typeof d === 'object' ? { ...loadCommon(d as Partial<CommonSettings>, D), ...loadExtra(d, extra) } as T : { ...D };
  } catch { live = { ...D }; }
  const fns: ((s: T, changed: (keyof T)[]) => void)[] = [];
  const store: SettingsStore<T> = {
    settings: live, key,
    on(fn) { fns.push(fn); return () => { const i = fns.indexOf(fn); if (i >= 0) fns.splice(i, 1); }; },
    set(patch) {
      const changed: (keyof T)[] = [];
      for (const k of Object.keys(patch) as (keyof T)[]) if (patch[k] !== undefined && (patch[k] as unknown) !== live[k]) { (live as Record<keyof T, unknown>)[k] = patch[k]; changed.push(k); }
      if (!changed.length) return;
      try { localStorage.setItem(key, JSON.stringify(live)); } catch { /* storage off */ }
      for (const f of fns) { try { f(live, changed); } catch (e) { console.error('settings listener', e); } }
    },
    reset() { store.set({ ...D }); },
  };
  return store;
}

const GORE: Gore[] = ['on', 'reduced', 'off'];
/** the running game's settings ('oddworld.settings'; 'meridian.settings' on MERIDIAN's page) */
const store = createSettings(appNamespace(), { gore: 'on' as Gore, compactHud: false }, (d, D) => ({ gore: GORE.includes(d.gore as Gore) ? d.gore as Gore : D.gore, compactHud: typeof d.compactHud === 'boolean' ? d.compactHud : D.compactHud }));
/** the live settings (read freely; write through setSettings) */
export const settings: Settings = store.settings;
/** subscribe to changes; returns an unsubscribe */
export function onSettings(fn: (s: Settings, changed: (keyof Settings)[]) => void) { return store.on(fn); }
export function setSettings(patch: Partial<Settings>) { store.set(patch); }
export function resetSettings() { store.reset(); }
/** the screen shake strength to use right now: the slider, 0 when shake is off or the OS asks for reduced motion */
export function shakeK() { return !settings.shake || reducedMotion() ? 0 : Math.max(0, Math.min(1, settings.shakeK)); }

/**
 * What a quality tier enables (the renderer and post pass read this). ssaoTaps: contact-shadow samples (0 = off);
 * blurTaps: motion blur gather samples (0 = off); blurObjects: fast objects get their own velocity (not just the
 * camera's); beams: interior light shafts (volumetric glow under the ceiling lights); area: the area-light shading
 * (soft ceiling panels) on interior materials.
 */
export function qualityProfile(q: Quality = settings.quality) {
  return q === 'low' ? { ssao: false, ssaoTaps: 0, bloom: false, shadows: false, pixelRatio: 0.75, shadowMap: 1024, blurTaps: 0, blurObjects: false, beams: false, area: true }
    : q === 'medium' ? { ssao: true, ssaoTaps: 6, bloom: true, shadows: true, pixelRatio: 1, shadowMap: 1024, blurTaps: 10, blurObjects: true, beams: true, area: true }
    : { ssao: true, ssaoTaps: 12, bloom: true, shadows: true, pixelRatio: 1, shadowMap: 2048, blurTaps: 16, blurObjects: true, beams: true, area: true };
}
/** the motion blur strength to use right now: the slider, off on low quality and under the OS reduced-motion setting */
export function motionBlurK() { return settings.quality === 'low' || reducedMotion() ? 0 : Math.max(0, Math.min(1, settings.motionBlur)); }
/** the UI scale to use right now (the setting, or automatic by window height) */
export function uiScale() { return settings.uiScale ? Math.max(2, Math.round(settings.uiScale)) : (innerHeight >= 1040 ? 3 : 2); }
