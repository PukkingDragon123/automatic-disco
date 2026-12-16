// HUD v7 · THE PAUSE PANEL (Esc on the planet with nothing else open). A kit machine panel over a dimmed view: where
// you are, the settlement's state in numbers, and three keys: RESUME, SAVE and QUIT TO TITLE (saves first). V9: no
// SHIP LINK (there is no ship in orbit). Replaces the old void-era pause plate (ASSEMBLY / TO ORBIT).
import type { Game } from '../../game/game';
import { panel, pkey, keyHint, type Panel } from '../kit/panel';
import { uiSfx } from '../kit/sound';
import { tween, ease } from '../kit/juice';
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
  const veil = document.createElement('div'); veil.className = 'p7-veil';
  const p: Panel = panel({ title: 'PAUSED', tone: 'gun', lamps: ['amber', 'green'], serial: 'UNIT 07', toggles: 2 });
  p.el.classList.add('p7-panel');
  const c = g.colony, v = c?.vitals;
  const day = g.world?.day ?? 0, hh = Math.floor(((day + 0.25) % 1) * 24), mm = Math.floor(((((day + 0.25) % 1) * 24) % 1) * 60);
  p.section(h.region.toUpperCase(), `SOL ${c?.sol ?? 1} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
  p.text('The settlement waits while you are away from the controls. Orders still work while the game is paused (SPACE).', { dim: true });
  // V9: what the pod AI watches (colony/vitals.ts podView) when no one aboard eats or breathes: no crew rows
  const pv = v?.podView?.() as { net: number; stores: { fill: number; items: number }; beasts: { n: number; fed?: number; starving?: number } | null; teo?: { well: number; o2: number | null } | null; crew: boolean } | undefined;
  if (v && pv && !pv.crew) {
    p.kv('Battery', `${Math.round(v.battery)} / ${Math.round(v.batteryCap)}`, { unit: 'kWh', bar: v.battery / Math.max(1, v.batteryCap) });
    p.kv('Power', `${pv.net >= 0 ? '+' : ''}${pv.net.toFixed(1)}`, { unit: 'kW' });
    p.kv('Stores', `${Math.round(pv.stores.fill * 100)}% · ${pv.stores.items} items`, { bar: pv.stores.fill });
    if (pv.beasts) p.kv('Beasts', `${pv.beasts.n}${pv.beasts.fed !== undefined && pv.beasts.n ? ` · ${pv.beasts.fed} fed` : ''}${pv.beasts.starving ? ` · ${pv.beasts.starving} starving` : ''}`);
    if (pv.teo) p.kv('Teo', Math.round(pv.teo.well * 100), { unit: pv.teo.o2 !== null ? `% · O2 ${Math.round(pv.teo.o2)}%` : '%', bar: pv.teo.well });
  } else if (v) {
    p.kv('Battery', `${Math.round(v.battery)} / ${Math.round(v.batteryCap)}`, { unit: 'kWh', bar: v.battery / Math.max(1, v.batteryCap) });
    p.kv('Oxygen', Math.round(v.o2), { unit: '%', bar: v.o2 / 100 });
    p.kv('Food', Math.round(v.food ?? v.rations ?? 0), { unit: 'meals' });
    p.kv('Morale', Math.round(v.morale ?? 0), { unit: '%', bar: (v.morale ?? 0) / 100 });
  }
  const st = p.status(lastSave ? `Last saved ${ago(performance.now() - lastSave)}.` : 'Not saved in this session yet: SAVE keeps the run on this device.', lastSave ? 'ok' : 'info');
  const keys = document.createElement('div'); keys.className = 'p7-keys'; p.body.append(keys);
  const close = (after?: () => void) => {
    if (!open) return; open = null;
    removeEventListener('keydown', onKey, true);
    uiSfx('swishOut', 0.45);
    void tween(180, (k) => { p.el.style.transform = `translate(-50%, calc(-50% + ${Math.round(k * k * 40)}px))`; p.el.style.opacity = String(1 - k); veil.style.opacity = String(1 - k); }, ease.inCubic).then(() => { p.dispose(); veil.remove(); });
    g.paused = was; after?.();
  };
  const save = () => { try { h.save(); lastSave = performance.now(); st.set('Saved just now: CONTINUE on the title picks the run up from here.', 'ok'); uiSfx('confirm', 0.6); } catch (e) { console.error('save', e); st.set('Could not save (browser storage is off).', 'bad'); uiSfx('error', 0.6); } };
  const add = (label: string, key: string, fn: () => void, tone: 'yellow' | 'cream' | 'red' | 'blue', tip: string) => {
    const k = pkey(`${label}  [${key}]`, fn, { tone, lamp: false, sound: 'click', w: 300, h: 34 }); k.title = tip; keys.append(k); return k;
  };
  add('RESUME', 'ESC', () => close(), 'yellow', 'Back to the settlement.');
  add('SAVE', 'S', save, 'cream', 'Write the run to this browser (the settlement also saves itself every minute).');
  add('QUIT TO TITLE', 'Q', () => { save(); close(() => h.quit()); }, 'red', 'Save, then go back to the title (CONTINUE resumes).');
  const hints = document.createElement('div'); hints.className = 'p7-hints'; hints.append(keyHint('SPACE', 'pause in play'), keyHint('1 2 3', 'speed')); p.body.append(hints);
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
  document.body.append(veil, p.el);
  uiSfx('swishIn', 0.5); uiSfx('metalClose', 0.3);
  p.el.style.opacity = '0';
  void tween(260, (k) => { p.el.style.transform = `translate(-50%, calc(-50% + ${Math.round((1 - k) * 50)}px))`; p.el.style.opacity = String(k); veil.style.opacity = String(k); }, ease.outBack);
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
