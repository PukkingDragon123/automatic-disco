// SETTINGS (MENU v8): four tabs in one kit panel, every row wired to src/settings.ts (or the desktop shell) and
// explained in a line under it. Changes apply at once and are kept in this computer's storage.
//   DISPLAY   window mode (desktop: window / borderless / fullscreen; browser: fullscreen), render resolution,
//             quality preset (what each turns on), motion blur, UI scale, screen shake
//   AUDIO     master, music, effects, voices (LED sliders: drag, or arrows / d-pad)
//   CONTROLS  the keys the game listens for, by mode
//   GAMEPLAY  pause on focus loss, tooltip detail, autosave interval
import type { PanelCtx, TitlePanel, PadBtn } from './title';
import { panel, pkey, section, para, status, keyHint, meter, type PKey } from '../kit/panel';
import { uiSfx } from '../kit/sound';
import { settings, setSettings, resetSettings, onSettings, qualityProfile, MOTION_BLUR_LEVELS, type Settings, type Quality } from '../../settings';
import { displayModes, displayMode, setDisplayMode, onDisplayMode, lastSavedAt } from './services';
import { desktop } from '../../desktop';
import { agoText } from './saves';

const div = (cls: string, parent?: HTMLElement | null, text?: string) => { const e = document.createElement('div'); e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };
const CSS = `
.st-body { flex: 1; min-height: 0; }
.st-row { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 4px 16px; padding: 9px 4px 10px; box-shadow: 0 2px 0 -1px #060708, 0 3px 0 -1px rgba(150,160,150,.12); align-items: center; }
.st-l.k7-t16 { color: #f2c862; letter-spacing: .04em; }
.st-c { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
.st-v.k7-t16 { color: #9fd0d8; margin-left: 8px; }
.st-d.k7-t16 { grid-column: 2; color: #9aa294; white-space: normal; line-height: 18px; }
.st-sl { display: inline-flex; cursor: ew-resize; padding: 2px; }
.st-sl .kmeter { grid-template-columns: 0 auto 56px; gap: 10px; }
.st-sl .kmeter-l { display: none; }
.st-keys { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 4px 24px; }
.st-k { display: grid; grid-template-columns: 150px 1fr; align-items: center; gap: 8px; padding: 3px 0; }
.st-k .kp-kh { margin: 0; justify-self: start; }
.st-k .a.k7-t16 { color: #ddd8c2; white-space: normal; }
`;
let styled = false;
type Tab = 'display' | 'audio' | 'controls' | 'gameplay';
const TABS: [Tab, string][] = [['display', 'DISPLAY'], ['audio', 'AUDIO'], ['controls', 'CONTROLS'], ['gameplay', 'GAMEPLAY']];
const CONTROLS: [string, [string, string][]][] = [
  ['CAMERA', [['W A S D', 'pan the view (or the arrows, or the screen edges)'], ['Q / E', 'turn the view'], ['WHEEL', 'zoom in and out'], ['MIDDLE DRAG', 'pan'], ['ALT + DRAG', 'orbit']]],
  ['TIME AND MENUS', [['SPACE', 'pause / resume (orders still work)'], ['1  2  3', 'game speed'], ['ESC', 'pause panel; back out of any screen']]],
  ['MODES', [['B', 'BUILD mode'], ['V', 'normal / blueprint view (build mode)'], ['K', 'RESEARCH: the skill tree'], ['T', 'TROOPS roster'], ['M', 'the survey map'], ['O', 'EMPIRE overview']]],
  ['TOOLS', [['CLICK', 'use the current tool'], ['HOLD / G', 'the arsenal (right-click too)'], ['[  ]', 'previous / next tool'], ['1 - 4', 'dock a tool to a quick slot (arsenal)']]],
  ['TROOPS', [['CLICK / DRAG', 'select, box-select'], ['RIGHT-CLICK', 'the order under the pointer'], ['SHIFT', 'queue orders'], ['CTRL + 1-9', 'set a control group; 1-9 recalls it'], ['A  S  H  P', 'attack-move, stop, hold, patrol'], ['F', 'next formation']]],
  ['BUILD MODE', [['CLICK', 'take a building, set it down'], ['R', 'turn it a quarter'], ['X', 'take-down tool'], ['DEL', 'take down the selection']]],
  ['CONTROLLER (MENUS)', [['D-PAD / STICK', 'move between entries'], ['A', 'open / confirm'], ['B', 'back'], ['LB / RB', 'switch tabs or worlds']]],
];

export function settingsPanel(ctx: PanelCtx): TitlePanel {
  if (!styled) { styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }
  const P = panel({ title: 'SETTINGS', tone: 'gun', serial: 'SYS CONFIG', lamps: ['green', 'amber'], glands: 2, toggles: 3, knobs: 2, stencil: 'UNIT 07 CORE PARAMETERS' });
  P.el.style.flex = '1';
  let tab: Tab = 'display';
  const tabs = div('tt-tabs', P.body);
  const tkeys = TABS.map(([id, name]) => { const k = pkey(name, () => show(id), { tone: 'cream', lamp: 'green', w: 128, h: 34, sound: 'tab' }); tabs.append(k); return k; });
  const th = div('tt-tabhint', tabs); th.append(keyHint('LB / RB', 'tab'));
  const body = div('st-body tt-scroll', P.body);
  const off: (() => void)[] = [];
  const sliders: { el: HTMLElement; get(): number; set(v: number): void }[] = [];

  const row = (label: string, desc: string, build: (c: HTMLElement) => void) => {
    const r = div('st-row', body); div('k7-t16 st-l', r, label); const c = div('st-c', r); build(c); div('k7-t16 st-d', r, desc); return r;
  };
  const choice = <T>(c: HTMLElement, opts: [T, string][], cur: () => T, set: (v: T) => void, w = 0) => {
    const ks: [T, PKey][] = opts.map(([v, l]) => { const k = pkey(l, () => { set(v); uiSfx('toggle', 0.6); paint(); }, { tone: 'cream', lamp: 'green', w: w || Math.max(64, l.length * 10 + 30), h: 32 }); c.append(k); return [v, k]; });
    const paint = () => ks.forEach(([v, k]) => k.setOn(v === cur()));
    paint(); return paint;
  };
  const slider = (c: HTMLElement, get: () => number, set: (v: number) => void, col: 'amber' | 'teal' | 'green' = 'amber') => {
    const wrap = div('st-sl', c); wrap.dataset.nav = '1'; wrap.dataset.slider = '1'; wrap.tabIndex = -1;
    const pct = () => `${Math.round(get() * 100)}%`;
    const m = meter('', get(), { w: 300, segs: 25, col, value: pct() });
    wrap.append(m.el);
    const cv = m.el.querySelector('canvas') as HTMLCanvasElement;
    const apply = (v: number) => { v = Math.max(0, Math.min(1, Math.round(v * 100) / 100)); if (Math.abs(v - get()) < 1e-3) return; set(v); m.set(v, pct()); };
    const at = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); apply((e.clientX - r.left - 3) / Math.max(1, r.width - 6)); };
    let drag = false;
    cv.addEventListener('pointerdown', (e) => { drag = true; cv.setPointerCapture(e.pointerId); at(e); uiSfx('tick', 0.5); });
    cv.addEventListener('pointermove', (e) => { if (drag) at(e); });
    cv.addEventListener('pointerup', () => { drag = false; uiSfx('click', 0.4); });
    cv.style.cursor = 'ew-resize';
    const s = { el: wrap, get, set: (v: number) => { apply(v); uiSfx('tick', 0.45, 0.8 + get() * 0.6); } };
    sliders.push(s);
    return () => m.set(get(), pct());
  };

  const show = (t: Tab) => {
    tab = t; tkeys.forEach((k, i) => k.setOn(TABS[i][0] === t));
    body.textContent = ''; sliders.length = 0; body.scrollTop = 0;
    if (t === 'display') {
      body.append(section('WINDOW AND RESOLUTION', desktop ? `DESKTOP ${desktop.version}` : 'BROWSER'));
      let paintMode = () => {};
      row('WINDOW MODE', desktop ? 'How the game window sits on the desktop. F11 or Alt+Enter toggles fullscreen at any time.' : 'Fullscreen hides the browser around the game. Esc leaves fullscreen (the browser insists).', (c) => {
        paintMode = choice(c, displayModes(), () => displayMode(), (m) => { void setDisplayMode(m).then(() => paintMode()); }, 130);
      });
      off.push(onDisplayMode(() => paintMode()));
      const resV = document.createElement('span'); resV.className = 'k7-t16 st-v';
      const paintRes = () => { const k = settings.renderScale || 1; resV.textContent = `${Math.round(innerWidth * k)} x ${Math.round(innerHeight * k)} PX`; };
      row('RESOLUTION', "The 3D view's internal resolution. Lower runs faster on weak graphics; above native supersamples for cleaner edges. The interface always draws at full resolution.", (c) => {
        choice<number>(c, [[0.5, '50%'], [0.75, '75%'], [0, 'NATIVE'], [1.5, '150%'], [2, '200%']], () => settings.renderScale, (v) => { setSettings({ renderScale: v }); paintRes(); });
        c.append(resV); paintRes();
      });
      body.append(section('QUALITY'));
      const qd = (q: Quality) => { const p = qualityProfile(q); return `${q.toUpperCase()}: ${p.shadows ? `${p.shadowMap} px shadows` : 'no shadows'}, ${p.ssao ? `contact shadows (${p.ssaoTaps} taps)` : 'no contact shadows'}, ${p.bloom ? 'bloom' : 'no bloom'}, ${p.blurTaps ? `${p.blurTaps}-tap motion blur` : 'no motion blur'}${p.pixelRatio < 1 ? `, ${Math.round(p.pixelRatio * 100)}% resolution` : ''}.`; };
      const qDesc = row('QUALITY PRESET', '', (c) => { choice<Quality>(c, [['low', 'LOW'], ['medium', 'MEDIUM'], ['high', 'HIGH']], () => settings.quality, (v) => { setSettings({ quality: v }); (qDesc.querySelector('.st-d') as HTMLElement).textContent = qd(v); }, 100); });
      (qDesc.querySelector('.st-d') as HTMLElement).textContent = qd(settings.quality);
      row('MOTION BLUR', 'Camera and fast-object blur, like a film camera. Always off on LOW quality and when your system asks for reduced motion.', (c) => { choice<number>(c, MOTION_BLUR_LEVELS.map(([l, v]) => [v, l] as [number, string]), () => MOTION_BLUR_LEVELS.reduce((b, [, v]) => (Math.abs(v - settings.motionBlur) < Math.abs(b - settings.motionBlur) ? v : b), 0), (v) => setSettings({ motionBlur: v })); });
      body.append(section('INTERFACE'));
      row('UI SCALE', 'The size of the interface. AUTO follows the window height; larger sizes suit TVs and very dense screens.', (c) => { choice<number>(c, [[0, 'AUTO'], [2, '1X'], [3, '1.5X'], [4, '2X']], () => settings.uiScale, (v) => setSettings({ uiScale: v })); });
      row('SCREEN SHAKE', 'Shake on impacts, heavy placements and explosions.', (c) => { choice<boolean>(c, [[true, 'ON'], [false, 'OFF']], () => settings.shake, (v) => setSettings({ shake: v })); });
    } else if (t === 'audio') {
      body.append(section('VOLUME', 'DRAG, OR ARROWS ON A SELECTED SLIDER'));
      const vol = (label: string, k: keyof Settings, desc: string, col: 'amber' | 'teal' | 'green') => row(label, desc, (c) => { const p = slider(c, () => settings[k] as number, (v) => setSettings({ [k]: v } as Partial<Settings>), col); off.push(onSettings((_s, ch) => { if (ch.includes(k)) p(); })); });
      vol('MASTER', 'master', 'Everything at once.', 'amber');
      vol('MUSIC', 'music', 'The score and ambient beds, like the pad on this screen.', 'teal');
      vol('EFFECTS', 'sfx', 'The world, machines, creatures and the interface.', 'green');
      vol('VOICES', 'voice', 'Spoken lines from the crew, Teo Barrera and the radio.', 'green');
      body.append(para('Sound is recorded CC0 material (see CODEX & CREDITS). Volumes are kept on this computer.', { dim: true }));
    } else if (t === 'controls') {
      body.append(para('The keys the game listens for. Rebinding is not offered yet; a controller drives every menu.', { dim: true }));
      for (const [name, list] of CONTROLS) {
        body.append(section(name));
        const g = div('st-keys', body);
        for (const [k, a] of list) { const r = div('st-k', g); r.append(keyHint(k, '')); div('k7-t16 a', r, a); }
      }
    } else {
      body.append(section('PLAY'));
      row('PAUSE ON FOCUS LOSS', 'When the window loses focus (another app, alt-tab), the game pauses and opens its pause panel.', (c) => { choice<boolean>(c, [[true, 'ON'], [false, 'OFF']], () => settings.pauseOnBlur, (v) => setSettings({ pauseOnBlur: v })); });
      row('TOOLTIPS', 'FULL shows every number and hint; BRIEF only the name and status; OFF hides them.', (c) => { choice<number>(c, [[0, 'OFF'], [1, 'BRIEF'], [2, 'FULL']], () => settings.tips, (v) => setSettings({ tips: v })); });
      const asD = row('AUTOSAVE', '', (c) => { choice<number>(c, [[0, 'OFF'], [2, '2 MIN'], [5, '5 MIN'], [10, '10 MIN'], [15, '15 MIN']], () => settings.autosave, (v) => { setSettings({ autosave: v }); paintAs(); }); });
      const paintAs = () => { (asD.querySelector('.st-d') as HTMLElement).textContent = settings.autosave ? `Saves the expedition every ${settings.autosave} minutes of unpaused play on a planet. Last save: ${agoText(lastSavedAt())}.` : 'Off: the expedition saves only when you save (pause panel, the AI core) or leave.'; };
      paintAs();
    }
  };
  // ---- foot
  const foot = div('tt-foot2', P.body);
  const st = status('Changes apply at once and are kept on this computer.', 'ok'); foot.append(st.el);
  const def = pkey('DEFAULTS', () => ctx.title.confirm({ title: 'RESTORE DEFAULTS', text: 'Put every setting (display, audio, gameplay) back to its default?', yes: 'RESTORE', no: 'CANCEL', tone: 'yellow', then: () => { resetSettings(); show(tab); } }), { tone: 'cream', lamp: false, w: 140, h: 38 });
  foot.append(def);
  show('display');
  const cycle = (d: number) => { const i = TABS.findIndex(([id]) => id === tab); show(TABS[(i + d + TABS.length) % TABS.length][0]); uiSfx('tab', 0.5); };
  const focusedSlider = () => sliders.find((s) => s.el.classList.contains('tt-pf'));
  return {
    el: P.el, side: 1,
    key(e) {
      if (e.key === 'Tab') { cycle(e.shiftKey ? -1 : 1); return true; }
      const s = focusedSlider();
      if (s && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { s.set(s.get() + (e.key === 'ArrowRight' ? 0.05 : -0.05)); return true; }
      return false;
    },
    pad(b: PadBtn) {
      if (b === 'lb' || b === 'rb') { cycle(b === 'rb' ? 1 : -1); return true; }
      const s = focusedSlider();
      if (s && (b === 'left' || b === 'right')) { s.set(s.get() + (b === 'right' ? 0.05 : -0.05)); return true; }
      return false;
    },
    dispose() { off.forEach((f) => f()); P.dispose(); },
  };
}
