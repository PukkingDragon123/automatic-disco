// HUD v7 · THE MAIN DOCK. V9: BUILD (a blueprint sheet and its roll), BEASTS (a sculpted stiltwool, the colony's first
// beast), LAB (a gene tank with an embryo in lit fluid), PATH (a brass compass: the PATH board) and TROOPS (a soldier's
// helmet: hidden until the Guard job is on the PATH), each with its name floating under it in Alagard. Hover lifts, glows and
// tilts the model toward the pointer; a press squashes it in 3D with a click; a badge pops when something needs you.
// Each slot opens its mode through its own TRANSITION (BUILD swoops, PATH irises on the icon, TROOPS slams the blast
// shutters, BEASTS and LAB dissolve). The modes belong to other agents: they plug in with dock.register(id, open);
// until then a slot opens a stub stage (its model on a painted plate) or a known game hook.
import type { Game } from '../../game/game';
import { floatIcon, type FloatIcon } from '../kit/floatIcon';
import { transition, cover, reveal, type TransitionKind } from '../kit/transitions';
import type { Mat } from '../kit/mat';
import { uiSfx } from '../kit/sound';
import { installKitStyle } from '../kit/style';
import { bindTip, panel, keyHint } from '../kit/panel';
import { shake, wobble } from '../kit/juice';
import { NODE, ROWS, STEP_TEXT } from '../../research/path';
import { hudIcon } from './icons3d';
import { bigHud, hudZoom } from './frame8';
import { IconLive } from '../icons8/studio';
import { DOCK8, DOCK8_ANIM } from '../icons8/dock';
import { pxCanvas as pxIcon } from '../icons8/px';
import { accVars, type Sys } from './enamel';
import { button, lamp, type BtnC } from './ind';
/** V9 4.2: each mode is a heavy push-button whose key cap is painted in its safety colour */
const BTN: Record<DockId, BtnC> = { build: 'yellow', beasts: 'green', lab: 'blue', path: 'orange', troops: 'red' };

/** V9 UI: each slot is its 32 x 32 pixel sprite at 2x, floating over a machined plinth in the system's own colour */
const SPRITE: Record<DockId, string> = { build: 'hud:wrench', beasts: 'item:egg', lab: 'hud:flask', path: 'hud:compass', troops: 'hud:badge' };
export const DOCK_SYS: Record<DockId, Sys> = { build: 'build', beasts: 'beasts', lab: 'lab', path: 'path', troops: 'troops' };
/** what each mode is for (tooltip) and its key */
const INFO: Record<DockId, [string, string]> = {
  build: ['Place machines and draw rooms on a top-down blueprint of the region: costs, locked and open builds.', 'B'],
  beasts: ['The herd: every beast, its jobs, needs and rogue meter; implants and lineages.', 'H'],
  lab: ['The Gene Lab: sample, sequence and splice; fit cyber parts to your beasts.', 'L'],
  path: ['The PATH: what is open, what the next lesson, Colony Index tier or Research Points open.', 'K'],
  troops: ['Beast squads: group your guards, give orders; health, morale and the rogue meter.', 'T'],
};
/** the dock's hotkeys (the game routes them to dock.open: game.ts key()) */
export const DOCK_KEYS: Record<DockId, string> = { build: 'B', beasts: 'H', lab: 'L', path: 'K', troops: 'T' };
const KEY_DOCK: Record<string, DockId> = { b: 'build', h: 'beasts', l: 'lab', k: 'path', t: 'troops' };
/** for screens that hold the keyboard (troops, lab, beasts): a dock hotkey switches mode (its own key closes it).
 *  Returns true when it took the key. The open runs a tick later, after every listener has seen this key. */
export function dockHotkey(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return false;
  const t = e.target as HTMLElement | null; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return false;
  const id = KEY_DOCK[e.key.length === 1 ? e.key.toLowerCase() : ''];
  const d = (window as unknown as { __dock?: Dock }).__dock;
  if (!id || !d) return false;
  e.preventDefault(); e.stopImmediatePropagation();
  setTimeout(() => void d.open(id), 0);
  return true;
}

export type DockId = 'build' | 'beasts' | 'lab' | 'path' | 'troops';
/** the slots the dock draws (V9 1: BUILD, BEASTS, LAB, PATH; TROOPS appears once the Guard job is on the PATH) */
export const DOCK_IDS: DockId[] = ['build', 'beasts', 'lab', 'path', 'troops'];
const NAMES: Record<DockId, string> = { build: 'BUILD', beasts: 'BEASTS', lab: 'LAB', path: 'PATH', troops: 'TROOPS' };
const KIND: Record<DockId, TransitionKind> = { build: 'swoop', beasts: 'dissolve', lab: 'dissolve', path: 'iris', troops: 'shutter' };
const STAGE: Record<DockId, Mat> = { build: 'blueprint', beasts: 'olive', lab: 'enamel', path: 'brass', troops: 'olive' };
export interface DockCtx {
  id: DockId; x: number; y: number;
  /** the transition this slot played (already covering when open() runs, unless 'none') */
  kind: TransitionKind | 'none';
  /** play the slot's transition back to the game (call it when your screen closes) */
  close(after?: () => void): Promise<void>;
}
export type DockOpen = (ctx: DockCtx) => void | Promise<void>;
interface Slot { id: DockId; fi: FloatIcon; open: DockOpen | null; kind: TransitionKind | 'none' }

export class Dock {
  readonly el: HTMLDivElement;
  private slots = new Map<DockId, Slot>();
  private busy = false;
  private counts: Partial<Record<DockId, number>> = {};
  constructor(readonly g: Game | null) {
    installKitStyle(); injectDockCSS();
    const el = this.el = document.createElement('div');
    el.className = 'h7-dock ind-p olive';
    // V9 UI: no bays and no keycaps. Each slot is a FLOATING sprite (its 32 x 32 pixel icon at 2x) hovering over a
    // machined plinth whose ring is lit in the system's colour (build orange, beasts green, lab magenta, path cyan),
    // its name floating under it in that colour, its hotkey a small letter beside the name, a lamp on the plinth's rim
    // (dim ready, lit on hover, blinking while its mode is open, red and a padlock while locked); hover wobbles it
    const dev = Math.max(1, Math.round((devicePixelRatio || 1) * hudZoom()));
    for (const id of DOCK_IDS) {
      const sys = DOCK_SYS[id];
      const cv = pxIcon(SPRITE[id], 64 * dev) ?? hudIcon('gear', 64); cv.style.width = cv.style.height = '64px';
      const fi = floatIcon({ canvas: cv, name: NAMES[id], size: [34, 34], scale: 2, sound: '', nameSize: 16, onClick: () => this.open(id) });
      fi.el.dataset.dock = id;
      fi.el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !fi.el.classList.contains('lock')) wobble(cv); });
      const bay = document.createElement('div'); bay.className = 'd8-bay d9-bay'; bay.dataset.bay = id; accVars(bay, sys);
      // V9 4.2: a heavy push-button in a bolted collar (the sprite behind its glass window), a lamp over it (dark ready,
      // amber on hover, green blinking while its mode is open, red while locked), the name stencilled on an aluminium
      // data plate under it, the hotkey stamped on a tag
      const btn = button(BTN[id], 'd9-btn');
      const led = lamp('amber', 'd8-led');
      fi.el.querySelector('.k7-name')?.classList.add('ind-np', 'ind-st');
      const lk = hudIcon('lock', 22, '', 'd8-lock');
      const kc = document.createElement('b'); kc.className = 'h7-dkey ind-st'; kc.textContent = INFO[id][1];
      bay.append(btn, fi.el, led, kc, lk);
      bindTip(fi.el, () => {
        const s = this.slots.get(id), locked = fi.el.classList.contains('lock'), on = fi.el.classList.contains('on');
        return { title: NAMES[id], desc: INFO[id][0], status: locked ? [this.lockWhy(id), 'warn'] : on ? ['Open now: click again (or Esc) to close it', 'ok'] : s?.open ? ['Click to open', 'ok'] : ['Opens a preview: this mode is still being built', 'info'], hint: locked ? undefined : [[INFO[id][1], on ? 'close' : 'open'], ['ESC', 'back to the settlement']] };
      });
      const lampSync = () => { const c = fi.el.classList; led.set(c.contains('lock') || c.contains('on') || c.contains('hot'), c.contains('lock') ? 'red' : c.contains('on') ? 'green' : 'amber'); led.classList.toggle('blink', c.contains('on')); };
      new MutationObserver(lampSync).observe(fi.el, { attributes: true, attributeFilter: ['class'] }); lampSync();
      el.append(bay);
      this.slots.set(id, { id, fi, open: null, kind: KIND[id] });
    }
    // narrower screens (under 1680 px) get a compact dock: slots as wide as their model, names at 16 px, so it fits
    // between the storage shelf and the tool turret down to about 1440 px
    // a window resized across the big layout keeps its icon renders and shows them at the bay's size
    const fit = () => { el.classList.toggle('big', bigHud()); };
    fit(); addEventListener('resize', fit); this.offResize = () => removeEventListener('resize', fit);
    // events that raise a badge until the slot is opened
    const bump = (id: DockId) => { this.counts[id] = (this.counts[id] ?? 0) + 1; this.badge(id, this.counts[id]!); };
    g?.on?.('rp', () => bump('path'));
    g?.on?.('unlock', () => bump('path'));
    g?.on?.('specimen-delivered', () => bump('lab'));
    g?.on?.('sample', () => bump('lab'));
  }
  private offResize: (() => void) | null = null;
  /** keep the dock clear of the storage shelf (left) and the tool turret (right): centred on the screen when it fits
   *  there, else centred in the free span between them (the HUD calls this every few frames) */
  place(left: number, right: number) {
    // HUD v8: inside the bottom console the dock is laid out by the console itself
    if (this.el.closest('.b8')) { if (this.el.style.left) this.el.style.left = ''; return; }
    const w = this.el.offsetWidth; if (!w) return;
    let x = innerWidth / 2 - w / 2;
    if (x < left + 8 || x + w > right - 8) x = left + Math.max(8, (right - left - w) / 2);
    // left is the dock's centre (its CSS keeps translateX(-50%), which the troops cards' sink transform also uses)
    const want = Math.round(x + w / 2) + 'px';
    if (this.el.style.left !== want) this.el.style.left = want;
  }
  dispose() { this.offResize?.(); this.offResize = null; this.crumbEl?.remove(); this.crumbP?.dispose?.(); this.crumbEl = null; }
  /** plug a mode in: open(ctx) runs while the slot's transition covers the screen */
  register(id: DockId, open: DockOpen, o: { transition?: TransitionKind | 'none' } = {}) {
    const s = this.slots.get(id); if (!s) return;
    s.open = open; if (o.transition) s.kind = o.transition;
  }
  /** a badge on a slot (a count, '!' or null) */
  badge(id: DockId, n: number | string | null) { this.slots.get(id)?.fi.setBadge(n); if (!n) this.counts[id] = 0; }
  lock(id: DockId, on: boolean) { this.slots.get(id)?.fi.lock(on); }
  setOn(id: DockId, on: boolean) { this.slots.get(id)?.fi.setOn(on); this.crumb(on ? id : this.current()); }
  // ---------------------------------------------------------------- the breadcrumb (POLISH v8)
  private crumbEl: HTMLDivElement | null = null; private crumbP: ReturnType<typeof panel> | null = null; private crumbFor: DockId | null = null;
  /** the trail over every dock screen: SETTLEMENT NAME > MODE, the mode's key and ESC; the settlement part goes back */
  private crumb(id: DockId | null) {
    if (id === this.crumbFor) return; this.crumbFor = id;
    if (!this.crumbEl) {
      const p = this.crumbP = panel({ tone: 'dark', head: 5, foot: 5, side: 10, lamps: [], glands: 0, vents: false, hazard: false, guards: false, cls: 'h7-crumb' });
      const el = this.crumbEl = p.el;
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      document.body.append(el);
    }
    const el = this.crumbEl, b = this.crumbP!.body;
    if (!id) { el.classList.remove('on'); return; }
    const G = this.g as unknown as { regionName?: string } | null;
    b.replaceChildren();
    const home = document.createElement('button'); home.type = 'button'; home.className = 'h7-crumb-home k7-t16'; home.textContent = String(G?.regionName ?? 'SETTLEMENT').toUpperCase();
    home.title = 'Back to the settlement (Esc)';
    home.addEventListener('click', (e) => { e.stopPropagation(); uiSfx('back', 0.5); void this.closeCurrent(); });
    const sep = document.createElement('span'); sep.className = 'h7-crumb-sep k7-t16'; sep.textContent = '>';
    const here = document.createElement('span'); here.className = 'h7-crumb-here k7-t16'; here.textContent = NAMES[id];
    b.append(home, sep, here, keyHint(INFO[id][1], 'close'), keyHint('ESC', 'back'));
    el.classList.add('on');
  }
  icon(id: DockId) { return this.slots.get(id)?.fi.el ?? null; }
  /** open a slot's mode with its transition */
  /** why a locked slot is locked: the skill-tree node that opens it, in words */
  private lockWhy(id: DockId) {
    const u = (this.g as unknown as { unlocks?: { nodeFor?(f: string): { id: string; name: string; row: number } | null } } | null)?.unlocks;
    const node = u?.nodeFor?.('dock:' + id); if (!node) return 'Locked: not on the PATH yet';
    const row = ROWS[node.row], rg = row?.gate, gate = !rg ? '' : 'step' in rg ? STEP_TEXT[rg.step] : `Colony Index tier ${rg.ci}`;
    return `Locked: opens with ${NODE[node.id]?.name.toUpperCase() ?? node.name.toUpperCase()}${gate ? ` (${gate.toLowerCase()}, about ${row.t} in)` : ''}`;
  }
  /** fold the HUD's own overlays and end a conversation before a mode opens */
  clearOverlays() {
    type O = { isOpen?: boolean; open?(on: boolean): void; close?(anim?: boolean): void };
    const G = this.g as unknown as { talk?: { open: boolean; end(): void }; map7?: O; empireScreen?: O; hud7?: { tool?: { arsenal?: O }; storage?: { expand?(on: boolean): void } } } | null;
    if (!G) return;
    try { if (G.talk?.open) G.talk.end(); } catch { /* no talk */ }
    try { if (G.map7?.isOpen) G.map7.open?.(false); } catch { /* no map */ }
    try { if (G.empireScreen?.isOpen) G.empireScreen.close?.(false); } catch { /* no empire */ }
    try { if (G.hud7?.tool?.arsenal?.isOpen) G.hud7.tool.arsenal.open?.(false); } catch { /* no arsenal */ }
    try { G.hud7?.storage?.expand?.(false); } catch { /* no stores */ }
  }
  /** the mode open now (its slot latched), if any */
  current(): DockId | null { for (const [id, s] of this.slots) if (s.fi.el.classList.contains('on')) return id; return null; }
  /** close the open mode the way the player would (its own Esc; build mode through its toggle) and wait for it */
  private async closeCurrent(): Promise<boolean> {
    const cur = this.current(); if (!cur) return true;
    const G = this.g as unknown as { factory?: { build?: { toggle?(): void; on?: boolean } } } | null;
    if (cur === 'build' && G?.factory?.build?.toggle) G.factory.build.toggle();
    else { const ev = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }); (ev as KeyboardEvent & { __dockSwap?: boolean }).__dockSwap = true; document.body.dispatchEvent(ev); }
    for (let i = 0; i < 100 && this.current() === cur; i++) await new Promise((r) => setTimeout(r, 100));
    // let its cover lift before the next one comes down
    await new Promise((r) => setTimeout(r, 120));
    return this.current() !== cur;
  }
  async open(id: DockId) {
    if (this.busy) return;
    const s = this.slots.get(id); if (!s) return;
    // a slot not learned yet refuses (the tooltip says what opens it)
    if (s.fi.el.classList.contains('lock')) { uiSfx('error', 0.5); shake(s.fi.el, 3, 260); return; }
    // ONE MODE AT A TIME: the open slot again closes it; another slot closes the open one first, then opens
    const cur = this.current();
    if (cur) {
      this.busy = true;
      try { await this.closeCurrent(); } finally { this.busy = false; }
      if (cur === id) return;
      if (this.current()) { uiSfx('error', 0.4); return; }
    }
    this.busy = true;
    // a conversation with Teo ends when a mode opens (its choices floated over the new screen), and the overlays (the
    // survey map, the empire board, the arsenal, the stores) fold away: one thing open at a time, Esc closes what you see
    this.clearOverlays();
    const r = s.fi.el.querySelector('.k7-model')?.getBoundingClientRect() ?? s.fi.el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    this.badge(id, null);
    const kind = s.kind;
    const close = async (after?: () => void) => { if (kind === 'none') { after?.(); this.setOn(id, false); return; } await cover(kind, { x, y }); after?.(); this.setOn(id, false); await reveal(kind, { x, y }); };
    const ctx: DockCtx = { id, x, y, kind, close };
    try {
      if (s.open) {
        if (kind === 'none') await s.open(ctx);
        else { await cover(kind, { x, y }); try { await s.open(ctx); } finally { await reveal(kind, { x, y }); } }
        this.setOn(id, true);
        // the modes that do not announce themselves tell the lessons they were opened (story quests' 'open:<id>')
        if (id !== 'beasts' && id !== 'lab') this.g?.emit('screen-open', { id });
      } else if (!this.hook(id, ctx)) await this.stub(id, ctx);
    } finally { this.busy = false; }
  }
  /** the game's own screens for the slots nobody registered yet */
  private hook(id: DockId, ctx: DockCtx): boolean {
    const g = this.g as unknown as { opts?: { hooks?: Record<string, ((g: Game) => void) | undefined> } } | null;
    if (!g) return false;
    const h = g.opts?.hooks ?? {};
    const run = (f: () => void) => { void transition(ctx.kind === 'none' ? 'iris' : ctx.kind, f, { x: ctx.x, y: ctx.y }); return true; };
    if (id === 'lab' && h.openLab) return run(() => h.openLab!(this.g!));
    if (id === 'path' && h.openSkills) return run(() => h.openSkills!(this.g!));
    return false;
  }
  /** a stub stage: the slot's model big on a plate of its material, a BACK icon */
  private async stub(id: DockId, ctx: DockCtx) {
    const kind = ctx.kind === 'none' ? 'iris' : ctx.kind;
    let st: HTMLDivElement | null = null, view: IconLive | null = null;
    await transition(kind, () => {
      st = document.createElement('div'); st.className = 'h7-stub';
      // the slot's stage: a painted steel plate of the console kit (olive for the beasts' and troops' screens)
      const card = document.createElement('div'); card.className = 'h7-stub-card ind-p' + (STAGE[id] === 'olive' ? ' olive' : '');
      st.append(card);
      view = new IconLive(DOCK8[id], { w: 300, h: 260, hotSpin: 1.2, anim: DOCK8_ANIM[id] }); // ICONS v8: the studio prop
      view.cv.classList.add('h7-stub-model');
      const nm = document.createElement('div'); nm.className = 'k7-name k7-t48'; nm.textContent = NAMES[id];
      const back = floatIcon({ canvas: hudIcon('close', 44, '', 'k7-model'), name: 'BACK', nameSize: 16, sound: 'back', hint: 'ESC', cls: 'k7-keyed', onClick: () => close() });
      back.el.classList.add('h7-stub-back');
      card.append(view.cv, nm, back.el);
      card.addEventListener('pointermove', (e) => { view?.hot(true); view?.point(e.clientX, e.clientY); });
      document.body.append(st);
      this.setOn(id, true);
      uiSfx('open', 0.5);
    }, { x: ctx.x, y: ctx.y });
    const close = () => { void transition(kind, () => { view?.dispose(); (st as HTMLDivElement | null)?.remove(); this.setOn(id, false); }, { x: ctx.x, y: ctx.y }); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && (st as HTMLDivElement | null)?.isConnected) { e.stopImmediatePropagation(); removeEventListener('keydown', esc, true); close(); } };
    addEventListener('keydown', esc, true);
  }
}

let css = false;
function injectDockCSS() {
  if (css) return; css = true;
  const s = document.createElement('style');
  s.textContent = `
.h7-dock { position: fixed; left: 50%; bottom: 6px; transform: translateX(-50%); z-index: 40; display: flex; align-items: flex-end; gap: 30px; pointer-events: none; }
.h7-dock .k7-fi { width: 150px; }
.h7-dock .h7-dkey { position: absolute; right: 18px; top: 2px; z-index: 4; pointer-events: none; color: #1a1408; text-shadow: none; background: #d8ceb0; padding: 0 5px;
  box-shadow: inset -1px -2px 0 #8a8068, inset 1px 1px 0 #fff4d8, 0 0 0 1px #0a0b0c, 1px 2px 0 #0a0b0c; opacity: .82; transition: opacity .15s, transform .15s; line-height: 18px; }
.h7-dock .k7-fi.hot .h7-dkey { opacity: 1; transform: translateY(-2px); background: #f2e6c0; }
.h7-dock .k7-fi.lock .h7-dkey { opacity: .45; }
.h7-dock.compact .h7-dkey { right: 6px; top: 0; }
body.cine-on .h7-dock .h7-dkey { display: none; }
.h7-dock.compact { gap: 0; }
.h7-dock.compact .k7-fi { width: 100px; }
.h7-dock.compact .k7-fi .k7-ic { margin: 0 -14px; }
/* V9 UI: the dock floats over the bottom rail: sprites on lit plinths, names in each system's colour */
.b8 .h7-dock { position: relative; left: auto !important; bottom: auto; transform: none; display: flex; align-items: flex-end; gap: 6px; z-index: 1; pointer-events: auto; }
.d8-bay { position: relative; width: 92px; height: 104px; flex: none; }
.h7-dock.big .d8-bay { width: 112px; height: 112px; }
.d9-pad, .d9-halo { position: absolute; left: 50%; transform: translateX(-50%); pointer-events: none; }
.d9-pad { bottom: 20px; z-index: 0; transition: opacity .2s; }
.d9-pad-on { opacity: 0; }
.d8-bay:hover .d9-pad-on, .d8-bay:has(.k7-fi.on) .d9-pad-on { opacity: 1; }
.d8-bay:has(.k7-fi.lock) .d9-pad-on { opacity: 0 !important; }
.d9-halo { bottom: 24px; z-index: 0; opacity: 0; transition: opacity .25s, transform .3s cubic-bezier(.2,.9,.3,1.5); transform: translateX(-50%) scale(.6); }
.d8-bay:hover .d9-halo, .d8-bay:has(.k7-fi.on) .d9-halo { opacity: .9; transform: translateX(-50%) scale(1); }
.d8-bay:has(.k7-fi.lock) .d9-halo { opacity: 0 !important; }
.d8-bay .k7-fi { position: absolute; left: -6px; right: -6px; bottom: 0; top: -10px; width: auto !important; justify-content: flex-end; z-index: 1; --glow: var(--acc); }
.d8-bay .k7-fi .k7-ic { margin-bottom: 14px; }
.d8-bay .k7-fi .k7-sh { bottom: 3px; opacity: .8; }
.d8-bay .k7-fi .k7-glow { display: none; }
.d8-bay .k7-fi .k7-name { transform: none !important; margin-top: 0; color: var(--acc); letter-spacing: .03em; transition: color .15s, translate .2s cubic-bezier(.2,.9,.3,1.6); }
.d8-bay .k7-fi.hot .k7-ic { transform: translateY(-9px); }
.d8-bay .k7-fi.hot .k7-name, .d8-bay .k7-fi.on .k7-name { color: var(--acc-top); translate: 0 -1px; }
.d8-bay .k7-fi .k7-badge { right: 8px; top: 0; }
.d8-led { position: absolute; left: 50%; bottom: 26px; margin-left: -41px; z-index: 2; width: 6px; height: 6px; background: var(--acc-ink); box-shadow: 0 0 0 1px #050607, inset 1px 1px 0 rgba(255,255,255,.18); transition: background .15s, box-shadow .15s; pointer-events: none; }
.d8-bay:hover .d8-led { background: var(--acc); box-shadow: 0 0 0 1px #050607, 0 0 6px var(--acc); }
.d8-bay:has(.k7-fi.on) .d8-led { background: var(--acc-top); box-shadow: 0 0 0 1px #050607, 0 0 9px var(--acc); animation: k8-led 1.1s steps(2) infinite; }
.d8-bay:has(.k7-fi.lock) .d8-led { background: #a0281a; box-shadow: 0 0 0 1px #050607, 0 0 4px #ff4a2a; }
.d8-lock { position: absolute; right: 12px; bottom: 30px; z-index: 3; display: none; pointer-events: none; filter: drop-shadow(1px 1px 0 #08090c); }
.d8-bay:has(.k7-fi.lock) .d8-lock { display: block; }
.d8-bay:has(.k7-fi.lock) .k7-name { color: #8f8670 !important; }
.d8-bay:has(.k7-fi.lock) .k7-model { filter: grayscale(.7) brightness(.62); }
.b8 .h7-dock .h7-dkey { position: absolute; right: 8px; top: 22px; z-index: 3; pointer-events: none; background: none; box-shadow: none; padding: 0; opacity: .9; text-shadow: -2px 0 #08090c, 2px 0 #08090c, 0 -2px #08090c, 0 2px #08090c, 2px 3px #08090c; color: var(--acc); font-size: 18px; line-height: 18px; transform: none; }
.b8 .h7-dock .d8-bay:hover .h7-dkey { color: var(--acc-top); opacity: 1; transform: translateY(-2px); }
.b8 .h7-dock .d8-bay:has(.k7-fi.lock) .h7-dkey { opacity: .35; color: #b8ae92; }
.h7-crumb { position: fixed; left: 50%; bottom: 2px; transform: translate(-50%, 12px); z-index: 9450; opacity: 0; pointer-events: none; transition: opacity .2s, transform .25s cubic-bezier(.2,.9,.3,1.3); }
.h7-crumb.on { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
.h7-crumb .kp-body { display: flex; align-items: center; gap: 10px; white-space: nowrap; }
.h7-crumb :is(.h7-crumb-home, .h7-crumb-sep, .h7-crumb-here).k7-t16 { font-family: 'IND Stencil', monospace; font-weight: 800; font-size: 17px; letter-spacing: .1em; text-transform: uppercase; text-shadow: 0 1px 0 #000; -webkit-font-smoothing: antialiased; }
.h7-crumb-home { border: 0; background: none; padding: 0; cursor: pointer; color: #d8ceb0; }
.h7-crumb-home:hover { color: #fff4cf; }
.h7-crumb-sep { color: #8a8068; }
.h7-crumb-here { color: #ffd98a; margin-right: 6px; }
body.cine-on .h7-crumb, body.bp-on .h7-crumb { display: none; }
/* THE PATH keeps its key legend along the bottom right: the crumb stands clear of it, left of centre */
body.rt8-on .h7-crumb { left: calc(50% - 100px); }
.h7-stub { position: fixed; inset: 0; z-index: 9400; display: flex; align-items: center; justify-content: center; background: radial-gradient(ellipse at 50% 45%, rgba(8,9,12,.55), rgba(8,9,12,.88)); }
.h7-stub-card { position: relative; width: 560px; height: 420px; --ind-b: 30px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; }
.h7-stub-card > * { position: relative; z-index: 1; }
.h7-stub-model { display: block; }
.h7-stub-back { position: absolute !important; right: 18px; top: 14px; }
/* ---- V9 4.2 · the industrial dock: push-buttons in bolted collars on an olive steel console, lamps, data plates */
.b8 .h7-dock { gap: 6px; padding: 9px 14px 7px; --ind-b: 16px; align-self: flex-end; }
.d8-bay { width: 88px; height: 100px; }
.h7-dock.big .d8-bay { width: 96px; height: 100px; }
.d9-btn { position: absolute; left: 50%; top: 4px; margin-left: -36px; z-index: 0; }
.d9-btn .ind-b0, .d9-btn .ind-b1, .d9-btn .ind-b2 { transition: opacity .06s; }
.d8-bay:has(.k7-fi.on) .d9-btn .ind-b0, .d8-bay:has(.k7-fi.down) .d9-btn .ind-b0 { opacity: 0; }
.d8-bay:has(.k7-fi.on) .d9-btn .ind-b1, .d8-bay:has(.k7-fi.down) .d9-btn .ind-b1 { opacity: 1; }
.d9-btn .ind-b2, .d8-bay:has(.k7-fi.on) .d9-btn .ind-b1 { opacity: 0; }
.d8-bay:has(.k7-fi.on) .d9-btn .ind-b2 { opacity: 1; }
.d8-bay:has(.k7-fi.hot) .d9-btn { filter: brightness(1.12); }
.d8-bay:has(.k7-fi.lock) .d9-btn { filter: saturate(.25) brightness(.7); }
.d8-bay .k7-fi { left: 0; right: 0; top: 0; bottom: 0; justify-content: flex-start; }
.d8-bay .k7-fi .k7-ic { position: absolute; left: 50%; top: 22px; margin: 0 0 0 -18px !important; width: 36px; height: 36px; display: grid; place-items: center; transform: none !important; transition: translate .06s; }
.d8-bay .k7-fi.on .k7-ic, .d8-bay .k7-fi.down .k7-ic { translate: 0 1px; }
.d8-bay .k7-fi .k7-bob { animation: none !important; transform: none !important; display: grid; place-items: center; }
.d8-bay .k7-fi .k7-model { width: 32px !important; height: 32px !important; filter: drop-shadow(0 0 3px rgba(0,0,0,.6)); }
.d8-bay .k7-fi .k7-sh, .d8-bay .k7-fi .k7-glow { display: none !important; }
.d8-bay .k7-fi .k7-name { position: absolute; left: 50%; bottom: 0; top: auto; translate: -50% 0 !important; padding: 3px 9px 2px; --ind-b: 9px; font-size: 13px !important; line-height: 15px !important; letter-spacing: .12em; color: var(--ind-ink) !important; text-shadow: 0 0 1px rgba(23,21,15,.4) !important; white-space: nowrap; }
.d8-bay .k7-fi.hot .k7-name, .d8-bay .k7-fi.on .k7-name { color: #000 !important; }
.d8-bay .k7-fi .k7-badge { right: 6px; top: 6px; }
.d8-bay .d8-led { position: absolute; left: auto; right: 0; top: 0; bottom: auto; margin: 0; width: 18px; height: 18px; background: none; box-shadow: none; animation: none; z-index: 2; }
.d8-bay:hover .d8-led, .d8-bay:has(.k7-fi.on) .d8-led, .d8-bay:has(.k7-fi.lock) .d8-led { background: none; box-shadow: none; animation: none; }
.b8 .h7-dock .h7-dkey { left: 0; right: auto; top: 1px; font-size: 12px; line-height: 16px; padding: 0 4px; color: var(--ind-paint); background: #1c1e1f; box-shadow: inset 0 0 0 1px #3a3d3f, 0 1px 0 #000; text-shadow: none; opacity: 1; }
.b8 .h7-dock .d8-bay:hover .h7-dkey { color: #fff; transform: none; }
.d8-bay .d8-lock { right: 22px; bottom: auto; top: 30px; }
.d8-bay:has(.k7-fi.lock) .k7-model { filter: grayscale(1) brightness(.5) !important; }
.d8-bay:has(.k7-fi.lock) .k7-name { color: #4a4740 !important; }
`;
  document.head.append(s);
}
