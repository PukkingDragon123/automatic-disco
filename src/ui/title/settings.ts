// SETTINGS (MENU v8): four tabs in one kit panel, every row wired to src/settings.ts (or the desktop shell) and
// explained in a line under it. Changes apply at once and are kept in this computer's storage.
//   DISPLAY   window mode (desktop: window / borderless / fullscreen; browser: fullscreen), render resolution,
//             quality preset (what each turns on), motion blur, UI scale, screen shake
//   AUDIO     master, music, effects, voices (LED sliders: drag, or arrows / d-pad)
//   CONTROLS  the keys the game listens for, by mode
//   GAMEPLAY  pause on focus loss, tooltip detail, autosave interval
import type { PanelCtx, TitlePanel, PadBtn } from './title';
import { panel, section, status, keyHint, bindTip, hideTip, type PKey } from '../kit/panel';
import { mkey, mslider, mkeyText } from './mkit';
import { tpanel } from './housing';
import { uiSfx } from '../kit/sound';
import { settings, setSettings, resetSettings, onSettings, qualityProfile, MOTION_BLUR_LEVELS, type Settings, type Quality, type Gore } from '../../settings';
import { displayModes, displayMode, setDisplayMode, onDisplayMode, lastSavedAt } from './services';
import { desktop } from '../../desktop';
import { agoText } from './saves';
import { KEY_SLOTS, RESERVED, bindingOf, bind, resetKeys, anyRebound, keyName } from './keys';

const div = (cls: string, parent?: HTMLElement | null, text?: string) => { const e = document.createElement('div'); e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };
const CSS = `
.st-body { flex: 1; min-height: 0; }
.st-row { display: grid; grid-template-columns: calc(210px * var(--fk, 1)) minmax(0, 1fr); gap: 4px 16px; padding: 7px 4px 8px; box-shadow: 0 2px 0 -1px #060708, 0 3px 0 -1px rgba(150,160,150,.12); align-items: center; }
.st-l.k7-t16 { color: #f2c862; letter-spacing: .04em; }
.st-c { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
.st-v.k7-t16 { color: #9fd0d8; margin-left: 8px; }
.st-d.k7-t16 { grid-column: 2; color: #9aa294; white-space: normal; line-height: var(--l16, 18px); }
.st-sl { display: inline-flex; cursor: ew-resize; padding: 2px; }
.st-keys { display: grid; grid-template-columns: repeat(auto-fill, minmax(calc(300px * var(--fk, 1)), 1fr)); gap: 4px 24px; }
.st-k { display: grid; grid-template-columns: calc(150px * var(--fk, 1)) 1fr; align-items: center; gap: 8px; padding: 3px 0; }
.st-k .kp-kh { margin: 0; justify-self: start; }
.st-k .a.k7-t16 { color: #ddd8c2; white-space: normal; }
.st-k.st-bind { grid-template-columns: calc(104px * var(--fk, 1)) 1fr; padding: 2px 4px; }
.st-k.st-bind.on { background: linear-gradient(90deg, rgba(255,176,72,.22), rgba(255,176,72,0)); }
.st-dft.k7-t16 { color: #8a9490; }
`;
let styled = false;
type Tab = 'display' | 'audio' | 'controls' | 'gameplay';
const TABS: [Tab, string][] = [['display', 'DISPLAY'], ['audio', 'AUDIO'], ['controls', 'CONTROLS'], ['gameplay', 'GAMEPLAY']];
// what cannot be rebound (mouse, fixed keys, the controller): listed under the rebindable slots
const FIXED: [string, [string, string][]][] = [
  ['FIXED KEYS AND MOUSE', [['ESC', 'pause panel; back out of any screen'], ['1  2  3', 'game speed (1 - 9 recall a troop group)'], ['CTRL + 1-9', 'set a troop group'], ['SHIFT', 'queue orders'], ['ARROWS', 'pan the view'], ['DEL', 'take down the selection (build mode)'], ['CLICK', 'select, use the tool, place'], ['RIGHT-CLICK', 'order / the arsenal'], ['WHEEL', 'zoom']]],
  ['CONTROLLER (MENUS)', [['D-PAD / STICK', 'move'], ['A', 'open / confirm'], ['B', 'back'], ['LB / RB', 'tabs or worlds']]],
];

export function settingsPanel(ctx: PanelCtx): TitlePanel {
  if (!styled) { styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }
  const P = tpanel({ title: 'SETTINGS', tone: 'gun', serial: 'SYS CONFIG' });
  P.el.style.flex = '1';
  let tab: Tab = 'display';
  const tabs = div('tt-tabs', P.body);
  const tkeys = TABS.map(([id, name]) => { const k = mkey(name, () => show(id), { tone: 'cream', lamp: 'green', w: 128, h: 34, sound: 'tab' }); tabs.append(k); return k; });
  const th = div('tt-tabhint', tabs); th.append(keyHint('LB / RB', 'tab'));
  const body = div('st-body tt-scroll', P.body);
  const off: (() => void)[] = [];
  const sliders: { el: HTMLElement; get(): number; set(v: number): void }[] = [];

  // a row: its name and its control; what it does is in the tooltip on the name (little text on the panels)
  const row = (label: string, desc: string, build: (c: HTMLElement) => void) => {
    const r = div('st-row', body); const l = div('k7-t16 st-l', r, label); const c = div('st-c', r); build(c);
    const d = div('k7-t16 st-d', r, desc); d.style.display = 'none';
    bindTip(l, () => ({ title: label, desc: d.textContent ?? '' })); bindTip(c, () => ({ title: label, desc: d.textContent ?? '' }));
    return r;
  };
  const choice = <T>(c: HTMLElement, opts: [T, string][], cur: () => T, set: (v: T) => void, w = 0) => {
    const ks: [T, PKey][] = opts.map(([v, l]) => { const k = mkey(l, () => { set(v); uiSfx('toggle', 0.6); paint(); }, { tone: 'cream', lamp: 'green', w: w || Math.max(64, l.length * 10 + 30), h: 32 }); c.append(k); return [v, k]; });
    const paint = () => ks.forEach(([v, k]) => k.setOn(v === cur()));
    paint(); return paint;
  };
  const slider = (c: HTMLElement, get: () => number, set: (v: number) => void, col: 'amber' | 'teal' | 'green' = 'amber') => {
    const wrap = div('st-sl', c); wrap.dataset.nav = '1'; wrap.dataset.slider = '1'; wrap.tabIndex = -1;
    const pct = () => `${Math.round(get() * 100)}%`;
    const m = mslider(get(), { w: 300, segs: 25, col, value: pct() });
    wrap.append(m.el);
    const cv = m.hit;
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

  // ---- rebinding: the next key pressed takes the slot (Esc cancels; a key in use swaps with its slot)
  let listening: string | null = null; let capEl: HTMLElement | null = null;
  const listen = (slot: string, cap: HTMLElement, row: HTMLElement) => {
    if (listening && capEl) capEl.closest('.st-bind')?.classList.remove('on');
    listening = slot; capEl = cap; row.classList.add('on');
    mkeyText(cap, 'PRESS');
    st.set(`Press the new key for: ${KEY_SLOTS.find((x) => x.key === slot)?.does}. Esc cancels.`, 'busy');
  };
  const onKey = (e: KeyboardEvent) => {
    if (!listening) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const slot = listening; listening = null;
    if (e.key === 'Escape') { uiSfx('back', 0.5); st.set('Unchanged.', 'info'); show('controls'); return; }
    if (RESERVED.has(e.key) || e.key.length > 1 && !/^(F[1-9]|F10|PageUp|PageDown|Home|End|Insert)$/.test(e.key)) { uiSfx('error', 0.5); st.set(`${keyName(e.key)} is kept for menus, groups and speeds. Pick another key.`, 'warn'); show('controls'); return; }
    const was = bindingOf(slot), { swapped } = bind(slot, e.key);
    uiSfx('confirm', 0.5);
    const what = KEY_SLOTS.find((x) => x.key === slot)?.does ?? slot;
    if (swapped) st.set(`${keyName(e.key)} was in use (${KEY_SLOTS.find((x) => x.key === swapped)?.does}): it moved to ${keyName(was)}.`, 'warn');
    else st.set(`${what}: ${keyName(e.key)}.`, 'ok');
    show('controls');
  };
  addEventListener('keydown', onKey, { capture: true });
  off.push(() => removeEventListener('keydown', onKey, { capture: true }));
  const show = (t: Tab) => {
    tab = t; tkeys.forEach((k, i) => k.setOn(TABS[i][0] === t));
    hideTip(); body.textContent = ''; sliders.length = 0; body.scrollTop = 0;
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
      row('UI SCALE', 'The size of the interface. AUTO follows the window height; 100% is the HUD drawn one art pixel to a screen pixel (sharpest), larger sizes suit TVs and very dense screens.', (c) => { choice<number>(c, [[0, 'AUTO'], [1.5, '75%'], [2, '100%'], [2.5, '125%'], [3, '150%'], [4, '200%']], () => settings.uiScale, (v) => setSettings({ uiScale: v })); });
      row('COMPACT HUD', 'Folds the vitals, the stores strip and the map rail away: the clock, the dock, the tool and the map stay. Press ` (the key left of 1) in play to hide the whole HUD.', (c) => { choice<boolean>(c, [[false, 'FULL'], [true, 'COMPACT']], () => !!settings.compactHud, (v) => setSettings({ compactHud: v })); });
      row('SCREEN SHAKE', 'How hard the view shakes for heavy machines (2 t and up) set down, explosions, titan stomps and the storm. Nothing else shakes. 0% turns it off; your system asking for reduced motion does too.', (c) => { const p = slider(c, () => (settings.shake ? settings.shakeK : 0), (v) => setSettings({ shakeK: v, shake: v > 0 }), 'amber'); off.push(onSettings((_s, ch) => { if (ch.includes('shakeK') || ch.includes('shake')) p(); })); });
    } else if (t === 'audio') {
      body.append(section('VOLUME'));
      const vol = (label: string, k: keyof Settings, desc: string, col: 'amber' | 'teal' | 'green') => row(label, desc, (c) => { const p = slider(c, () => settings[k] as number, (v) => setSettings({ [k]: v } as Partial<Settings>), col); off.push(onSettings((_s, ch) => { if (ch.includes(k)) p(); })); });
      vol('MASTER', 'master', 'Everything at once.', 'amber');
      vol('MUSIC', 'music', 'The score and ambient beds, like the pad on this screen.', 'teal');
      vol('EFFECTS', 'sfx', 'The world, machines, creatures and the interface.', 'green');
      vol('VOICES', 'voice', 'Spoken lines from the crew, Teo Barrera and the radio.', 'green');
    } else if (t === 'controls') {
      const head = div('tt-row', body); head.style.justifyContent = 'space-between'; head.style.marginBottom = '4px';
      head.append(keyHint('CLICK', 'a key, then press the new one'));
      const rk = mkey('RESET KEYS', () => { resetKeys(); listening = null; uiSfx('back', 0.5); st.set('Every key is back on its default.', 'ok'); show('controls'); }, { tone: 'cream', lamp: false, w: 130, h: 32 });
      rk.setDisabled(!anyRebound()); head.append(rk);
      let group = '';
      let g: HTMLElement = body;
      for (const sl of KEY_SLOTS) {
        if (sl.group !== group) { group = sl.group; body.append(section(group)); g = div('st-keys', body); }
        const r = div('st-k st-bind', g);
        const b = bindingOf(sl.key), moved = b !== sl.key;
        const cap = mkey(keyName(b), () => listen(sl.key, cap, r), { tone: moved ? 'yellow' : 'cream', lamp: false, w: 96, h: 30, sound: 'select' });
        cap.dataset.nav = '1'; r.append(cap);
        const a = div('k7-t16 a', r, sl.does);
        if (moved) { const dft = document.createElement('span'); dft.className = 'k7-t16 st-dft'; dft.textContent = `  (was ${keyName(sl.key)})`; a.append(dft); }
      }
      for (const [name, list] of FIXED) {
        body.append(section(name));
        const fg = div('st-keys', body);
        for (const [k, a] of list) { const r = div('st-k', fg); r.append(keyHint(k, '')); div('k7-t16 a', r, a); }
      }
    } else {
      body.append(section('PLAY'));
      row('PAUSE ON FOCUS LOSS', 'When the window loses focus (another app, alt-tab), the game pauses and opens its pause panel.', (c) => { choice<boolean>(c, [[true, 'ON'], [false, 'OFF']], () => settings.pauseOnBlur, (v) => setSettings({ pauseOnBlur: v })); });
      row('GORE', 'ON: blood sprays and stains, wounds, severed limbs and corpses. REDUCED: a few dark specks, no wounds or severing. OFF: no blood at all.', (c) => { choice<Gore>(c, [['on', 'ON'], ['reduced', 'REDUCED'], ['off', 'OFF']], () => settings.gore, (v) => setSettings({ gore: v })); });
      row('TOOLTIPS', 'FULL shows every number and hint; BRIEF only the name and status; OFF hides them.', (c) => { choice<number>(c, [[0, 'OFF'], [1, 'BRIEF'], [2, 'FULL']], () => settings.tips, (v) => setSettings({ tips: v })); });
      const asD = row('AUTOSAVE', '', (c) => { choice<number>(c, [[0, 'OFF'], [2, '2 MIN'], [5, '5 MIN'], [10, '10 MIN'], [15, '15 MIN']], () => settings.autosave, (v) => { setSettings({ autosave: v }); paintAs(); }); });
      const paintAs = () => { (asD.querySelector('.st-d') as HTMLElement).textContent = settings.autosave ? `Saves the colony every ${settings.autosave} minutes of unpaused play. Last save: ${agoText(lastSavedAt())}.` : 'Off: the colony saves only when you save (the pause panel) or leave.'; };
      paintAs();
    }
  };
  // ---- foot
  const foot = div('tt-foot2', P.body);
  const st = status('Changes apply at once.', 'ok'); foot.append(st.el);
  const def = mkey('DEFAULTS', () => ctx.title.confirm({ title: 'RESTORE DEFAULTS', text: 'Put every setting (display, audio, gameplay) back to its default?', yes: 'RESTORE', no: 'CANCEL', tone: 'yellow', then: () => { resetSettings(); show(tab); } }), { tone: 'cream', lamp: false, w: 140, h: 38 });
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
