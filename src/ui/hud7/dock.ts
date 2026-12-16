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
import { plate, skin, type Mat } from '../kit/mat';
import { uiSfx } from '../kit/sound';
import { installKitStyle } from '../kit/style';
import { bindTip, panel, keyHint } from '../kit/panel';
import { shake } from '../kit/juice';
import { NODE, ROWS, STEP_TEXT } from '../../research/path';
import { hudIcon } from './icons3d';
import { bigHud } from './frame8';
import { IconLive } from '../icons8/studio';
import { DOCK8, DOCK8_ANIM } from '../icons8/dock';
import { mCompass } from '../icons8/hud';
import * as THREE from 'three';
import { designOf } from '../../beasts/pheno';
import { wildGenome } from '../../beasts/genome';
import { buildSpeciesModel, makeInstance } from '../../life/creatureMesh';
import { blCanvas } from '../icons8/bl';

/** the BEASTS slot's hero prop: the first archetype sculpted from its genome (the gene tank if the sculpt fails) */
function mBeast(): THREE.Group | Promise<THREE.Group> {
  try {
    // the first beast a colony pens: a Stiltwool (a plain species, its Blender body streamed in; a splice would wait
    // on every donor's body)
    const m = buildSpeciesModel(designOf(wildGenome('stiltwool', 3))), { mesh } = makeInstance(m);
    const fit = () => {
      const g = new THREE.Group(), box = new THREE.Box3().setFromObject(mesh), sz = box.getSize(new THREE.Vector3()), k = 1.6 / Math.max(sz.x, sz.y, sz.z, 0.01);
      mesh.scale.setScalar(k); mesh.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k - 0.6, -((box.min.z + box.max.z) / 2) * k); mesh.rotation.y = -0.6;
      g.add(mesh); return g;
    };
    // a streamed model holds a placeholder until its body lands (the model's live list empties then) and the dock's
    // still is shot once, so the icon waits for it (framed on a placeholder it would be blank; a slow machine takes
    // a minute or more to parse the bodies at boot); if it never lands, the jar stands in
    const arrived = () => !(m as unknown as { live?: unknown }).live;
    if (arrived()) return fit();
    return new Promise((res) => { const t0 = performance.now(), f = () => { if (arrived()) res(fit()); else if (performance.now() - t0 > 240000) res(DOCK8.lab()); else setTimeout(f, 250); }; f(); });
  } catch (e) { console.warn('dock beast icon', e); return DOCK8.lab(); }
}
const BL_DOCK: Partial<Record<DockId, string>> = { build: 'dock_build', lab: 'dock_lab', path: 'dock_path' };
const MODEL: Record<DockId, () => THREE.Group | Promise<THREE.Group>> = { build: DOCK8.build, beasts: mBeast, lab: DOCK8.lab, path: mCompass, troops: DOCK8.troops };
const ANIM: Partial<Record<DockId, (r: THREE.Object3D, t: number, hot: number) => void>> = { lab: DOCK8_ANIM.lab };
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
    el.className = 'h7-dock';
    // HUD v8: each slot is a BAY sunk in the bottom console (the bar's housing paints the well under it): the 3D icon
    // stands in it and lifts out on hover, its name under it, its hotkey on a cream keycap on the lip, a status LED
    // (dim green ready, bright on hover, amber while its mode is open, red and a padlock while locked)
    const big = bigHud(), IW = big ? 100 : 80, IH = big ? 88 : 70;
    for (const id of DOCK_IDS) {
      // ICONS v8: each slot's hero prop is a studio still (detailed PBR model, rig, AO, thin ink) that turns while hovered
      // polish 4: BUILD, LAB and PATH stand as their Blender-made pixel icons (a whole multiple, crisp); BEASTS keeps the
      // first penned species' own model
      const bl = BL_DOCK[id] ? blCanvas(BL_DOCK[id]!, IH, 'd8-bl') : null;
      const fi = floatIcon({
        ...(bl ? { canvas: bl } : { live: new IconLive(MODEL[id], { w: IW, h: IH, hotSpin: id === 'build' ? 1.2 : 1.8, anim: ANIM[id] }) }), name: NAMES[id], size: [IW / 2, IH / 2], scale: 2, sound: '', nameSize: 16,
        onClick: () => this.open(id),
      });
      fi.el.dataset.dock = id;
      const bay = document.createElement('div'); bay.className = 'd8-bay'; bay.dataset.w8 = 'win'; bay.dataset.bay = id;
      const led = document.createElement('i'); led.className = 'd8-led';
      const lk = hudIcon('lock', 22, '', 'd8-lock');
      // its hotkey on a small cream keycap on the bay's lip, always there (brighter while hot)
      const kc = document.createElement('b'); kc.className = 'h7-dkey k7-t16'; kc.textContent = INFO[id][1];
      bay.append(fi.el, led, kc, lk);
      bindTip(fi.el, () => {
        const s = this.slots.get(id), locked = fi.el.classList.contains('lock'), on = fi.el.classList.contains('on');
        return { title: NAMES[id], desc: INFO[id][0], status: locked ? [this.lockWhy(id), 'warn'] : on ? ['Open now: click again (or Esc) to close it', 'ok'] : s?.open ? ['Click to open', 'ok'] : ['Opens a preview: this mode is still being built', 'info'], hint: locked ? undefined : [[INFO[id][1], on ? 'close' : 'open'], ['ESC', 'back to the settlement']] };
      });
      el.append(bay);
      this.slots.set(id, { id, fi, open: null, kind: KIND[id] });
    }
    // narrower screens (under 1680 px) get a compact dock: slots as wide as their model, names at 16 px, so it fits
    // between the storage shelf and the tool turret down to about 1440 px
    // a window resized across the big layout keeps its icon renders and shows them at the bay's size
    const fit = () => { const b = bigHud(); el.classList.toggle('big', b); for (const s of this.slots.values()) { const cv = s.fi.view?.cv; if (cv) { cv.style.width = (b ? 100 : 80) + 'px'; cv.style.height = (b ? 88 : 70) + 'px'; } } };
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
      const card = document.createElement('div'); card.className = 'h7-stub-card';
      st.append(card);
      skin(card, (w, h) => plate(w, h, { mat: STAGE[id], seed: 70 + id.length, screws: true, rivets: id !== 'build', wear: 0.7, chamfer: 6, hazard: id === 'troops' ? 6 : 0 }));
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
/* HUD v8: the dock in the bottom console */
.b8 .h7-dock { position: relative; left: auto !important; bottom: auto; transform: none; display: flex; align-items: flex-end; gap: 8px; z-index: 1; pointer-events: auto; }
.d8-bay { position: relative; width: 88px; height: 90px; flex: none; transition: box-shadow .2s; }
.h7-dock.big .d8-bay { width: 108px; height: 108px; }
.d8-bay::before { content: ''; position: absolute; inset: 0; z-index: 0; pointer-events: none; opacity: 0; transition: opacity .2s; background: radial-gradient(ellipse 70% 55% at 50% 78%, rgba(255,196,110,.30), rgba(255,196,110,0) 70%); }
.d8-bay:hover::before, .d8-bay:has(.k7-fi.on)::before { opacity: 1; }
.d8-bay:has(.k7-fi.lock)::before { opacity: 0; }
.d8-bay .k7-fi { position: absolute; left: 0; right: 0; bottom: 0; top: -14px; width: auto !important; justify-content: flex-end; padding-bottom: 3px; z-index: 1; }
.d8-bay .k7-fi .k7-bob, .d8-bay .k7-fi .k7-sh { animation: none; }
.d8-bay .k7-fi .k7-sh { bottom: 2px; }
.d8-bay .k7-fi .k7-name { transform: none !important; margin-top: -4px; color: #e8dcb8; letter-spacing: .03em; }
.d8-bay .k7-fi.hot .k7-ic { transform: translateY(-10px); }
.d8-bay .k7-fi.hot .k7-name, .d8-bay .k7-fi.on .k7-name { color: #ffe39a; }
.d8-bay .k7-fi .k7-glow { bottom: 6px; }
.d8-bay .k7-fi .k7-badge { right: -2px; top: 2px; }
.d8-led { position: absolute; left: 6px; top: 6px; z-index: 3; width: 7px; height: 7px; background: #1f4a26; box-shadow: 0 0 0 1px #050607, inset 1px 1px 0 rgba(255,255,255,.25); transition: background .15s, box-shadow .15s; pointer-events: none; }
.d8-bay:hover .d8-led { background: #7ccc6a; box-shadow: 0 0 0 1px #050607, 0 0 0 3px rgba(124,204,106,.22), inset 1px 1px 0 rgba(255,255,255,.4); }
.d8-bay:has(.k7-fi.on) .d8-led { background: #ffb02a; box-shadow: 0 0 0 1px #050607, 0 0 0 3px rgba(255,176,42,.22), inset 1px 1px 0 rgba(255,255,255,.4); animation: k8-led 1.2s ease-in-out infinite; }
.d8-bay:has(.k7-fi.lock) .d8-led { background: #a0281a; box-shadow: 0 0 0 1px #050607, inset 1px 1px 0 rgba(255,160,140,.35); }
.d8-lock { position: absolute; right: 6px; bottom: 22px; z-index: 3; display: none; pointer-events: none; filter: drop-shadow(1px 1px 0 #08090c); }
.d8-bay:has(.k7-fi.lock) .d8-lock { display: block; }
.d8-bay:has(.k7-fi.lock) .k7-name { color: #8f8670 !important; }
.b8 .h7-dock .h7-dkey { position: absolute; right: 5px; top: 3px; z-index: 3; }
.h7-crumb { position: fixed; left: 50%; bottom: 2px; transform: translate(-50%, 12px); z-index: 9450; opacity: 0; pointer-events: none; transition: opacity .2s, transform .25s cubic-bezier(.2,.9,.3,1.3); }
.h7-crumb.on { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
.h7-crumb .kp-body { display: flex; align-items: center; gap: 10px; white-space: nowrap; }
.h7-crumb-home { border: 0; background: none; padding: 0; cursor: pointer; color: #d8ceb0; }
.h7-crumb-home:hover { color: #fff4cf; }
.h7-crumb-sep { color: #8a8068; }
.h7-crumb-here { color: #ffd98a; margin-right: 6px; }
body.cine-on .h7-crumb, body.bp-on .h7-crumb { display: none; }
.h7-stub { position: fixed; inset: 0; z-index: 9400; display: flex; align-items: center; justify-content: center; background: radial-gradient(ellipse at 50% 45%, rgba(8,9,12,.55), rgba(8,9,12,.88)); }
.h7-stub-card { position: relative; width: 560px; height: 420px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; }
.h7-stub-card > * { position: relative; z-index: 1; }
.h7-stub-model { display: block; }
.h7-stub-back { position: absolute !important; right: 18px; top: 14px; }
`;
  document.head.append(s);
}
