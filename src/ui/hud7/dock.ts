// HUD v7 · THE MAIN DOCK. Five floating 3D icons along the bottom centre (BUILD a blueprint sheet and its roll,
// RESEARCH a brass microscope, TROOPS a soldier's helmet, LAB a gene tank with an embryo in lit fluid, SHIP the
// research ship with its turning hab ring), each with its name floating under it in Alagard. Hover lifts, glows and
// tilts the model toward the pointer; a press squashes it in 3D with a click; a badge pops when something needs you.
// Each slot opens its mode through its own TRANSITION (BUILD swoops, RESEARCH and SHIP iris on the icon, TROOPS slams
// the blast shutters, LAB dissolves). The modes belong to other agents: they plug in with dock.register(id, open);
// until then a slot opens a stub stage (its model on a painted plate) or a known game hook.
import type { Game } from '../../game/game';
import { floatIcon, type FloatIcon } from '../kit/floatIcon';
import { DOCK_MODELS, DOCK_ANIM } from '../kit/models';
import { transition, cover, reveal, type TransitionKind } from '../kit/transitions';
import { ModelView } from '../kit/model3d';
import { plate, skin, type Mat } from '../kit/mat';
import { uiSfx } from '../kit/sound';
import { installKitStyle } from '../kit/style';
import { bindTip, panel, keyHint } from '../kit/panel';
import { shake } from '../kit/juice';
import { QUEST } from '../../story/questData';
import { PEOPLE } from '../../social/social';
import { ITEMS } from '../../factory/items';
import { NODE } from '../../research/unlocks';
import { hudIcon } from './icons3d';
/** what each mode is for (tooltip) and its key */
const INFO: Record<DockId, [string, string]> = {
  build: ['Place and move buildings on a top-down blueprint of the region: costs, locked and unlocked builds.', 'B'],
  research: ['The skill tree: spend knowledge and closeness to learn new functions one by one.', 'K'],
  troops: ['Your people and units: select, group, give orders; health, morale and needs.', 'T'],
  lab: ['Bio-engineering: fit robotic parts to your worker creatures and file the design.', 'L'],
  ship: ['The MERIDIAN in orbit: its rooms and functions, the crew, the main monitor.', 'U'],
};
/** the dock's hotkeys (the game routes them to dock.open: game.ts key()) */
export const DOCK_KEYS: Record<DockId, string> = { build: 'B', research: 'K', troops: 'T', lab: 'L', ship: 'U' };
const KEY_DOCK: Record<string, DockId> = { b: 'build', k: 'research', t: 'troops', l: 'lab', u: 'ship' };
/** for screens that hold the keyboard (troops, lab, ship): a dock hotkey switches mode (its own key closes it).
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

export type DockId = 'build' | 'research' | 'troops' | 'lab' | 'ship';
export const DOCK_IDS: DockId[] = ['build', 'research', 'troops', 'lab', 'ship'];
const NAMES: Record<DockId, string> = { build: 'BUILD', research: 'RESEARCH', troops: 'TROOPS', lab: 'LAB', ship: 'SHIP' };
const KIND: Record<DockId, TransitionKind> = { build: 'swoop', research: 'iris', troops: 'shutter', lab: 'dissolve', ship: 'iris' };
const STAGE: Record<DockId, Mat> = { build: 'blueprint', research: 'brass', troops: 'olive', lab: 'enamel', ship: 'steel' };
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
    for (const id of DOCK_IDS) {
      const fi = floatIcon({
        build: DOCK_MODELS[id], name: NAMES[id], size: [64, 58], scale: 2, sound: '',
        view: { pitch: id === 'build' ? 0.75 : id === 'ship' ? 0.5 : 0.42, spin: 0, yaw0: id === 'build' ? 0.35 : id === 'troops' ? 0.5 : id === 'ship' ? 0.55 : 0.75, hotSpin: id === 'build' ? 1.2 : 2.2, anim: DOCK_ANIM[id], liveFps: id === 'lab' ? 10 : undefined, zoom: id === 'troops' ? 1.3 : id === 'build' ? 1.15 : id === 'ship' ? 1.3 : 1.05, lift: id === 'troops' ? 0.03 : 0 },
        onClick: () => this.open(id),
      });
      fi.el.dataset.dock = id;
      // its hotkey on a small cream keycap at the icon's shoulder, always there (brighter while hot)
      const kc = document.createElement('b'); kc.className = 'h7-dkey k7-t16'; kc.textContent = INFO[id][1]; fi.el.querySelector('.k7-ic')?.append(kc);
      bindTip(fi.el, () => {
        const s = this.slots.get(id), locked = fi.el.classList.contains('lock'), on = fi.el.classList.contains('on');
        return { title: NAMES[id], desc: INFO[id][0], status: locked ? [this.lockWhy(id), 'warn'] : on ? ['Open now: click again (or Esc) to close it', 'ok'] : s?.open ? ['Click to open', 'ok'] : ['Opens a preview: this mode is still being built', 'info'], hint: locked ? undefined : [[INFO[id][1], on ? 'close' : 'open'], ['ESC', 'back to the settlement']] };
      });
      el.append(fi.el);
      this.slots.set(id, { id, fi, open: null, kind: KIND[id] });
    }
    // narrower screens (under 1680 px) get a compact dock: slots as wide as their model, names at 16 px, so it fits
    // between the storage shelf and the tool turret down to about 1440 px
    const fit = () => {
      const compact = innerWidth < 1680;
      el.classList.toggle('compact', compact);
      for (const n of el.querySelectorAll<HTMLElement>('.k7-name')) { n.classList.toggle('k7-t16', compact); n.classList.toggle('k7-t32', !compact); }
    };
    fit(); addEventListener('resize', fit); this.offResize = () => removeEventListener('resize', fit);
    // events that raise a badge until the slot is opened
    const bump = (id: DockId) => { this.counts[id] = (this.counts[id] ?? 0) + 1; this.badge(id, this.counts[id]!); };
    g?.on?.('scan', () => bump('research'));
    g?.on?.('specimen-delivered', () => bump('lab'));
    g?.on?.('sample', () => bump('lab'));
  }
  private offResize: (() => void) | null = null;
  /** keep the dock clear of the storage shelf (left) and the tool turret (right): centred on the screen when it fits
   *  there, else centred in the free span between them (the HUD calls this every few frames) */
  place(left: number, right: number) {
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
    type R = { k: string; ok: boolean; id?: string; npc?: string; kind?: string; have?: number; need?: number; n?: number; of?: number };
    const u = (this.g as unknown as { unlocks?: { nodeFor?(f: string): { id: string; name: string } | null; reqs?(id: string): R[] } } | null)?.unlocks;
    const node = u?.nodeFor?.('dock:' + id); if (!node) return 'Locked: not learned yet';
    const miss = (u?.reqs?.(node.id) ?? []).filter((r) => !r.ok).map((r) => {
      if (r.k === 'quest') return `finish the quest ${(QUEST[r.id!]?.title ?? r.id!).toUpperCase()}`;
      if (r.k === 'close') return `closeness ${r.need} with ${PEOPLE[r.npc!]?.name ?? r.npc} (now ${r.have})`;
      if (r.k === 'know') return `${r.need} ${String(r.kind).toUpperCase()} knowledge (have ${r.have})`;
      if (r.k === 'item') return `${r.need} ${ITEMS[r.id as keyof typeof ITEMS]?.name ?? r.id} (have ${r.have})`;
      return r.k === 'need' && NODE[r.id!] ? `learn ${NODE[r.id!].name.toUpperCase()} first` : 'an earlier node first';
    });
    return `Locked: learn ${node.name.toUpperCase()}${miss.length ? `. Needs ${miss.slice(0, 2).join(', ')}` : ' on the skill tree'}`;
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
      } else if (!this.hook(id, ctx)) await this.stub(id, ctx);
    } finally { this.busy = false; }
  }
  /** the game's own screens for the slots nobody registered yet */
  private hook(id: DockId, ctx: DockCtx): boolean {
    const g = this.g as unknown as { colony?: { shipLink(): void } | null; opts?: { hooks?: Record<string, ((g: Game) => void) | undefined> } } | null;
    if (!g) return false;
    const h = g.opts?.hooks ?? {};
    const run = (f: () => void) => { void transition(ctx.kind === 'none' ? 'iris' : ctx.kind, f, { x: ctx.x, y: ctx.y }); return true; };
    if (id === 'ship' && g.colony) return run(() => g.colony!.shipLink());
    if (id === 'lab' && h.openLab) return run(() => h.openLab!(this.g!));
    if (id === 'research' && h.openSkills) return run(() => h.openSkills!(this.g!));
    return false;
  }
  /** a stub stage: the slot's model big on a plate of its material, a BACK icon */
  private async stub(id: DockId, ctx: DockCtx) {
    const kind = ctx.kind === 'none' ? 'iris' : ctx.kind;
    let st: HTMLDivElement | null = null, view: ModelView | null = null;
    await transition(kind, () => {
      st = document.createElement('div'); st.className = 'h7-stub';
      const card = document.createElement('div'); card.className = 'h7-stub-card';
      st.append(card);
      skin(card, (w, h) => plate(w, h, { mat: STAGE[id], seed: 70 + id.length, screws: true, rivets: id !== 'build', wear: 0.7, chamfer: 6, hazard: id === 'troops' ? 6 : 0 }));
      view = new ModelView(DOCK_MODELS[id], { w: 150, h: 130, scale: 2, spin: 0.5, hotSpin: 1.6, pitch: 0.45, anim: DOCK_ANIM[id], liveFps: 12 });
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
