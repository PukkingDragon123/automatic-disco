// Settings, in the field guide's hand (pause and title): sound (the shared store's master, effects and ambience
// levels drive the audio buses), gore, picture quality and motion blur (the post pass reads them live), and the
// interface's own: its scale, the key hints (and forgetting what was learned), calmer motion.
import { settings, setSettings, onSettings, MOTION_BLUR_LEVELS, type Settings } from '../../settings';
import { el } from './ink';
import { prefs, savePrefs, forgetHints } from './prefs';

type Opt<T> = [string, T];
export class SettingsPanel {
  readonly root: HTMLElement;
  private off: (() => void)[] = [];
  constructor(parent: HTMLElement, readonly close: () => void) {
    const r = (this.root = el('div', 'x-settings', parent));
    const head = el('div', 'x-settings-h', r, '<h2 class="x-sc">Settings</h2>');
    const x = el('button', 'x-btn quiet', head, 'Back'); x.onclick = () => this.close();
    const sec = (t: string) => el('div', 'x-sec x-sc', r, t);
    sec('Sound');
    this.slider(r, 'Master', () => settings.master, (v) => setSettings({ master: v }), 'master');
    this.slider(r, 'Animals & effects', () => settings.sfx, (v) => setSettings({ sfx: v }), 'sfx');
    this.slider(r, 'Ambience', () => settings.music, (v) => setSettings({ music: v }), 'music');
    sec('Picture');
    this.choice<Settings['quality']>(r, 'Quality', [['low', 'low'], ['medium', 'medium'], ['high', 'high']], () => settings.quality, (v) => setSettings({ quality: v }));
    this.choice<number>(r, 'Motion blur', MOTION_BLUR_LEVELS.map(([n, v]) => [n.toLowerCase(), v] as Opt<number>), () => MOTION_BLUR_LEVELS.reduce((b, [, v]) => (Math.abs(v - settings.motionBlur) < Math.abs(b - settings.motionBlur) ? v : b), 0), (v) => setSettings({ motionBlur: v }));
    this.choice<Settings['gore']>(r, 'Blood', [['full', 'on'], ['reduced', 'reduced'], ['none', 'off']], () => settings.gore, (v) => setSettings({ gore: v }));
    sec('Field notes');
    this.choice<number>(r, 'Interface size', [['small', 0.88], ['regular', 1], ['large', 1.15], ['larger', 1.3]], () => prefs.scale, (v) => { prefs.scale = v; savePrefs(); });
    this.choice<boolean>(r, 'Key hints', [['shown', true], ['hidden', false]], () => prefs.hints, (v) => { prefs.hints = v; savePrefs(); });
    this.choice<boolean>(r, 'Motion', [['full', false], ['calm', true]], () => prefs.calm, (v) => { prefs.calm = v; savePrefs(); });
    const row = el('div', 'x-row', r); el('span', 'x-sc lab', row, 'Learned keys');
    const f = el('button', 'x-btn quiet', row, 'Show every hint again'); f.onclick = () => { forgetHints(); f.textContent = 'Hints restored'; };
  }
  private slider(parent: HTMLElement, label: string, get: () => number, set: (v: number) => void, k: keyof Settings) {
    const row = el('div', 'x-row', parent); el('span', 'x-sc lab', row, label);
    const s = el('div', 'x-slider', row), fill = el('i', '', s), knob = el('b', '', s), val = el('span', 'x-num val', row);
    const draw = () => { const v = get(); fill.style.width = `${v * 100}%`; knob.style.left = `${v * 100}%`; val.textContent = `${Math.round(v * 100)}`; };
    const at = (e: PointerEvent) => { const b = s.getBoundingClientRect(); set(Math.max(0, Math.min(1, Math.round(((e.clientX - b.left) / b.width) * 20) / 20))); draw(); };
    s.addEventListener('pointerdown', (e) => { s.setPointerCapture(e.pointerId); at(e); const mv = (ev: PointerEvent) => at(ev); s.addEventListener('pointermove', mv); s.addEventListener('pointerup', () => s.removeEventListener('pointermove', mv), { once: true }); });
    this.off.push(onSettings((_s, ch) => { if (ch.includes(k)) draw(); }));
    draw();
  }
  private choice<T>(parent: HTMLElement, label: string, opts: Opt<T>[], get: () => T, set: (v: T) => void) {
    const row = el('div', 'x-row', parent); el('span', 'x-sc lab', row, label);
    const g = el('div', 'x-choice', row);
    const bs = opts.map(([t, v]) => { const b = el('button', '', g, t); b.onclick = () => { set(v); draw(); }; return [b, v] as const; });
    const draw = () => { const cur = get(); for (const [b, v] of bs) b.classList.toggle('on', v === cur); };
    draw();
  }
  dispose() { for (const f of this.off) f(); this.root.remove(); }
}
