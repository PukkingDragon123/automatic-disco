// HUD v7 · THE TOOL TURRET (bottom right; replaces the drum). A machined, anodised four-arm TURRET on a geared pedestal
// (src/ui/kit/hardware.ts), drawn in 3D with a black outline: the four QUICK SLOTS' tools stand in its cradles and the
// current one faces you. Swipe it left / right (or the wheel, [ and ]): the head turns to the next tool, driving the
// exposed gear train and pumping the piston, the slot LEDs follow, the power lamp blinks while it moves. CLICK it to use
// the tool (its unit takes it: the colony's useSlot); the lens and the light ring blink while it runs; a refusal shakes
// it and says why. HOLD it: an amber ring of cells fills round it and the ARSENAL opens (arsenal.ts).
import type { Game } from '../../game/game';
import { hudZoom } from './frame8';
import { customModel, fitVisible } from './parts3d';
import { TOOL_ANIM, toolModel, hasToolModelProvider, type ToolLod } from '../kit/models';
import { type TurretState } from '../kit/hardware';
import { StudioView } from '../icons8/studio';
import { mTurret8, animTurret8 } from '../icons8/turret';
import { shadowBlob, pxCanvas } from '../kit/mat';
import { Px, P, INK } from '../kit/px';
import { uiSfx } from '../kit/sound';
import { shake, burst, bounceEl, onFrame, floatUp, pop } from '../kit/juice';
import { installKitStyle } from '../kit/style';
import { TOOLS, quickCustom, statText, STAT_INFO, type ToolId, type Stats } from './tools';
import { panel, kv, keyHint, type Panel, type Kv, type Status } from '../kit/panel';
import { Arsenal } from './arsenal';
import { Bench } from './bench';
import { driveToolModels } from '../../tools/models';
import { blKey, blCanvas } from '../icons8/bl';

type G = Game & Record<string, any>;
const HOLD_MS = 420;
/** polish 4: the Blender-made pixel icon a tool shows in the turret, the arsenal and the holsters (a custom tool shows
 *  its bench head), or null */
export function toolIconKey(tool: ToolId | null, custom?: { parts: Record<string, string> } | null): string | null {
  if (custom) return blKey('head_' + (custom.parts.head ?? ''));
  return tool ? blKey(tool) : null;
}
/** a tool's model (the TOOL MODELS agent's when registered, else the kit's); custom tools are built from their parts */
export function toolBuild(tool: ToolId | null, custom?: { parts: Record<string, string> } | null, lod: ToolLod = 'hud') {
  if (custom) return () => fitVisible(customModel(custom.parts, 'hud'));
  return toolModel(tool ?? 'scanner', lod);
}
/** the kit's own per-tool animation (only for its own models) */
export const toolAnim = (t: ToolId | null) => (t && !hasToolModelProvider() ? TOOL_ANIM[t] : undefined);
/** three level lamps (brass bezels, amber when lit) */
function lamps(level: number): Px {
  const p = new Px(26, 8);
  for (let i = 0; i < 3; i++) {
    const x = 1 + i * 8, on = i < level;
    p.disc(x + 3, 4, 3.2, (d, l) => (d > 2.6 ? P.brass[l > 0 ? 4 : 2] : on ? (l > 0.3 ? P.glowAmber[4] : P.glowAmber[2]) : (l > 0.3 ? P.steel[2] : P.ink[1])));
  }
  p.outline(INK);
  return p;
}
/** the hold ring: amber cells round a circle, filled to k */
function holdRing(k: number, R = 70): Px {
  const S = R * 2 + 4, p = new Px(S, S), c = S / 2, n = 40;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2, on = i / n < k;
    const x = Math.round(c + Math.cos(a) * R), y = Math.round(c + Math.sin(a) * R);
    p.rect(x - 1, y - 1, 3, 3, INK); p.rect(x - 1, y - 1, 2, 2, on ? P.glowAmber[4] : P.steel[2]); if (on) p.set(x - 1, y - 1, P.glowAmber[4]);
  }
  return p;
}

export class ToolWidget {
  readonly el: HTMLDivElement;
  private stage: HTMLButtonElement; private view: StudioView | null = null; private viewKey = ''; private icon: HTMLCanvasElement | null = null; private gear: HTMLCanvasElement | null = null; private gearA = 0;
  private nameEl: HTMLDivElement; private lampCv: HTMLCanvasElement; private ring: HTMLCanvasElement;
  focus = 0;
  private press: { t0: number; x: number; y: number; moved: boolean; opened: boolean } | null = null;
  readonly arsenal: Arsenal; readonly bench: Bench;
  private acc = 0;
  private card: Panel; private cDesc: HTMLDivElement; private cRows: HTMLDivElement; private cStatus: Status;
  constructor(readonly g: G) {
    installKitStyle(); injectToolCSS();
    const el = this.el = document.createElement('div'); el.className = 'h7-tool';
    // the stage: the big model, its shadow, the hold ring
    const st = this.stage = document.createElement('button'); st.type = 'button'; st.className = 'h7-stage'; st.setAttribute('aria-label', 'Use tool (hold for the arsenal)');
    st.append(pxCanvas(shadowBlob(110, 14, 0.6), 2, 'h7-stage-sh'));
    this.ring = pxCanvas(holdRing(0), 2, 'h7-ring'); st.append(this.ring);
    const hint = document.createElement('span'); hint.className = 'k7-hint k7-t16 h7-hold'; hint.textContent = 'HOLD'; st.append(hint);
    // HUD v8: the name sits on the console under the turret: TOOL, the tool's name, its level lamps and the keys
    this.nameEl = document.createElement('div'); this.nameEl.className = 'k8-val h7-tname';
    this.lampCv = pxCanvas(lamps(1), 2, 'h7-lamps');
    const tl = document.createElement('span'); tl.className = 'k8-label h7-tlab'; tl.textContent = 'TOOL';
    const nameRow = document.createElement('div'); nameRow.className = 'h7-trow'; nameRow.append(tl, this.nameEl, this.lampCv);
    const keysRow = document.createElement('div'); keysRow.className = 'h7-tk8'; keysRow.append(keyHint('F', 'use'), keyHint('G', 'arsenal'));
    const right = document.createElement('div'); right.className = 'h7-tright'; right.append(st, nameRow, keysRow);
    // the TOOL CARD beside the turret: what it is, what it does, its numbers with units, who carries it, what to press
    this.card = panel({ title: 'TOOL', tone: 'gun', serial: 'QUICK SLOTS', lamps: ['green', 'amber'], glands: 1, vents: false, foot: 14, cls: 'h7-tcard' });
    this.cDesc = this.card.text('', { dim: true });
    this.cRows = document.createElement('div'); this.card.body.append(this.cRows);
    this.cStatus = this.card.status('', 'info');
    const hk = document.createElement('div'); hk.className = 'h7-tkeys'; hk.append(keyHint('F', 'use'), keyHint('G', 'arsenal'), keyHint('[ ]', 'switch')); this.card.body.append(hk);
    right.prepend(this.card.el);
    el.append(right);
    this.wire();
    this.arsenal = new Arsenal(g, this);
    this.bench = new Bench(g, this);
  }
  /** the quick slot shown (the colony's live slot when one is running) */
  get current() { const a = this.g.colony?.slots?.active ?? -1; return a >= 0 && a < 4 ? a : this.focus; }
  private slotTool(i: number): { tool: ToolId | null; level: number; custom: ReturnType<typeof quickCustom> } {
    const s = this.g.colony?.slots?.slots?.[i];
    return { tool: s?.tool ?? null, level: s?.level ?? 0, custom: quickCustom(this.g, i) };
  }
  private wire() {
    const st = this.stage;
    st.addEventListener('pointerenter', (e) => { this.view?.hot(true); st.classList.add('hot'); if (e.pointerType === 'mouse') uiSfx('hover', 0.5); });
    st.addEventListener('pointerleave', () => { this.view?.hot(false); st.classList.remove('hot'); });
    st.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return; e.stopPropagation();
      st.setPointerCapture(e.pointerId);
      this.press = { t0: performance.now(), x: e.clientX, y: e.clientY, moved: false, opened: false };
      this.view?.press(0.8); uiSfx('tick', 0.4, 0.8);
      onFrame(() => {
        const p = this.press; if (!p) { holdRing(0).canvas(this.ring); this.ring.classList.remove('on'); return false; }
        if (p.moved || p.opened) return false;
        const k = (performance.now() - p.t0) / HOLD_MS;
        if (k > 0.15) { this.ring.classList.add('on'); holdRing(Math.min(1, (k - 0.15) / 0.85)).canvas(this.ring); }
        if (k >= 1) { p.opened = true; this.ring.classList.remove('on'); holdRing(0).canvas(this.ring); uiSfx('winch', 0.5, 1.3); this.openArsenal(); return false; }
        return true;
      });
    });
    st.addEventListener('pointermove', (e) => {
      this.view?.point(e.clientX, e.clientY);
      const p = this.press; if (!p || p.opened) return;
      const dx = e.clientX - p.x;
      if (!p.moved && Math.abs(dx) > 14) { p.moved = true; this.ring.classList.remove('on'); }
      if (p.moved && Math.abs(dx) > 34) { this.cycle(dx < 0 ? 1 : -1); p.x = e.clientX; }
    });
    const up = () => {
      const p = this.press; this.press = null;
      if (!p || p.moved || p.opened) return;
      this.use();
    };
    st.addEventListener('pointerup', up); st.addEventListener('pointercancel', () => { this.press = null; });
    st.addEventListener('wheel', (e) => { e.preventDefault(); this.cycle(e.deltaY > 0 ? 1 : -1); }, { passive: false });
    st.addEventListener('contextmenu', (e) => { e.preventDefault(); this.openArsenal(); });
  }
  select(i: number) {
    if (i === this.focus && this.g.colony?.slots?.active < 0) return;
    this.focus = i;
    const c = this.g.colony;
    if (c && c.slots.active >= 0 && c.slots.active !== i) c.release?.();
    uiSfx('switch', 0.6); this.refresh();
  }
  cycle(d: number) { this.dir = d >= 0 ? 1 : -1; this.select((this.focus + d + 4) % 4); }
  /** use the current tool: its unit takes it */
  use() {
    const c = this.g.colony, i = this.current, s = this.slotTool(i);
    const r = this.stage.getBoundingClientRect();
    if (!c) { this.refuse('NO SETTLEMENT'); return; }
    const why = c.useSlot(i);
    if (why) { this.refuse(why); return; }
    this.view?.press(1.3);
    const ts = this.view?.state<TurretState>(); if (ts) ts.flash = performance.now() / 1000 + 0.6;
    burst(r.left + r.width / 2, r.top + r.height * 0.45, { n: 12, ramp: s.tool === 'weld' ? P.sapphire : s.tool === 'lift' || s.tool === 'grab' ? P.amethyst : P.glowAmber, speed: 240, life: 0.45 });
    uiSfx('confirm', 0.55); uiSfx('metal', 0.3, 1.4);
  }
  private refuse(why: string) {
    shake(this.stage, 6); this.view?.poke(-8); uiSfx('error', 0.55);
    const r = this.stage.getBoundingClientRect();
    floatUp(r.left + r.width / 2, r.top - 10, why.toUpperCase().slice(0, 34), { size: 16, color: '#f09a7a' });
    // the folded card opens for a moment with the status line that says why
    this.el.classList.add('h7-open'); clearTimeout(this.openT); this.openT = setTimeout(() => this.el.classList.remove('h7-open'), 2600);
  }
  private openT: ReturnType<typeof setTimeout> | undefined;
  openArsenal() { this.arsenal.open(true); }
  openBench() { this.bench.open(true); }
  key(k: string) {
    if (this.arsenal.isOpen || this.bench.isOpen) return false;
    if (k === '[' || k === ']') { this.cycle(k === ']' ? 1 : -1); return true; }
    if (k === 'f') { this.use(); return true; }
    if (k === 'g') { this.openArsenal(); return true; }
    return false;
  }
  private lastAng = 0; private dir = 1;
  /** the turret shows the CURRENT tool large and alone: rebuilt on a change (the head spins on, the tool rises in) */
  refresh(force = false) {
    const i = this.current, s = this.slotTool(i);
    const all = [0, 1, 2, 3].map((q) => this.slotTool(q));
    const key = `${i}|${s.tool}|${s.custom?.id ?? ''}|${s.level}`;
    if (key !== this.viewKey || force) {
      const changed = this.viewKey !== '';
      this.viewKey = key;
      const prev = this.view?.state<TurretState>();
      if (prev) this.lastAng = prev.ang;
      const ik = s.tool && s.level > 0 ? toolIconKey(s.tool, s.custom) : null;
      const build = s.tool && s.level > 0 && !ik ? toolBuild(s.tool, s.custom, 'hero') : null;
      const anim = toolAnim(s.tool);
      // ICONS v8: the turret in the studio look (detailed PBR model, the icon rig, thin ink), re-shot live
      const v = new StudioView(() => mTurret8(build), { w: 300, h: 256, res: (devicePixelRatio || 1) * hudZoom(), yaw: -0.32, rock: 0.12, pitch: 0.3, fill: 0.9, fps: 12, idleFps: 6, anim: (r, t, hot) => { animTurret8(r, t); anim?.(r, t, hot > 0.5); }, busy: (r) => { const st = r.userData.state as TurretState | undefined; return !!st && (Math.abs(st.goal - st.ang) > 0.01 || st.rise < 1 || st.live || st.flash > performance.now() / 1000); } });
      v.cv.classList.add('h7-tmodel');
      this.view?.dispose(); this.view = v;
      this.stage.insertBefore(v.cv, this.ring);
      // the tool itself: its Blender pixel icon held over the turret's head, swung in from the side it turns from
      // a small Blender-made gear on the stage turns a notch with the turret (and spins while the tool runs)
      if (!this.gear) { this.gear = blCanvas('gear', 32, 'h7-gear'); this.stage.append(this.gear); }
      if (changed) { this.gearA += this.dir * 45; this.gear.style.rotate = this.gearA + 'deg'; uiSfx('ratchet', 0.5); }
      this.icon?.remove(); this.icon = ik ? blCanvas(ik, 128, 'h7-ticon') : null;
      if (this.icon) { this.stage.insertBefore(this.icon, this.ring); if (changed) this.icon.animate([{ translate: `${this.dir * 40}px 6px`, opacity: 0, rotate: `${this.dir * 25}deg` }, { translate: '0 0', opacity: 1, rotate: '0deg' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.3)' }); }
      const a0 = this.lastAng, goal = changed ? a0 + this.dir * (Math.PI / 2) : a0;
      const init = () => { const st = v.state<TurretState>(); if (!st) { requestAnimationFrame(init); return; } st.ang = a0; st.goal = goal; st.rise = changed ? 0 : 1; st.slot = i; };
      init();
      if (changed) { uiSfx('winch', 0.35, 1.4); uiSfx('clunk', 0.35, 1.3); }
      const nm = s.custom?.name ?? (s.level <= 0 ? 'LOCKED' : s.tool ? TOOLS[s.tool].name.toUpperCase() : 'EMPTY');
      this.nameEl.textContent = nm; if (changed) pop(this.nameEl, 0.4);
      lamps(s.level).canvas(this.lampCv);
      this.fillCard(i, s);
    }
    const st = this.view?.state<TurretState>();
    if (st) { st.leds = all.map((t) => t.level > 0 && !!t.tool); st.locked = s.level <= 0 || !s.tool; st.live = this.g.colony?.slots?.active === i; st.slot = i; }
  }
  /** the tool card: name plate, one-line description, the numbers spelled out with units */
  private fillCard(i: number, s: { tool: ToolId | null; level: number; custom: ReturnType<typeof quickCustom> }) {
    const d = s.tool ? TOOLS[s.tool] : null;
    this.card.setTitle(s.custom?.name ?? (d ? d.name.toUpperCase() : 'EMPTY SLOT'));
    this.cDesc.textContent = !d ? 'No tool in this quick slot. Hold the turret (or G) to open the arsenal and dock one.' : s.level <= 0 ? `${d.name}: not unlocked yet. Research it or bond with the guide to learn it.` : d.desc;
    this.cRows.textContent = '';
    if (d && s.level > 0) {
      this.cRows.append(kv('Quick slot', `${i + 1} of 4`).el, kv('Level', `${s.level} / 3`).el, kv('Power draw', d.kw, { unit: 'kW' }).el, kv('Use', d.hold ? 'hold the button' : d.cd > 0 ? `click, ${d.cd} s cooldown` : 'click').el);
      const st = s.custom?.stats as Stats | undefined;
      if (st) for (const k of ['power', 'reach', 'speed'] as (keyof Stats)[]) this.cRows.append(kv(STAT_INFO[k].name, statText(k, st[k])).el);
      const who = this.g.colony?.slots?.candidates?.(s.tool!) as { name: string }[] | undefined;
      this.cRows.append(kv('Carried by', who?.length ? who.slice(0, 2).map((w) => w.name).join(', ') + (who.length > 2 ? ` +${who.length - 2}` : '') : 'nobody yet', { color: who?.length ? undefined : '#ff9a7a' }).el);
    }
  }
  /** what the tool is doing right now, or why it cannot */
  private cardStatus() {
    const c = this.g.colony, i = this.current, s = this.slotTool(i);
    if (!s.tool) { this.cStatus.set('Empty: dock a tool here from the arsenal.', 'warn'); return; }
    if (s.level <= 0) { this.cStatus.set('Locked: not learned yet.', 'warn'); return; }
    if (c?.slots?.active === i) { this.cStatus.set(`In use: ${TOOLS[s.tool].hold ? 'release to stop' : 'aim and click'}.`, 'busy'); return; }
    const who = c?.slots?.candidates?.(s.tool) as unknown[] | undefined;
    if (c && !who?.length) { this.cStatus.set('No unit can carry it: build an arm, a drone or a structure for it.', 'bad'); return; }
    this.cStatus.set('Ready: click the turret (or F) to use it.', 'ok');
  }
  update(dt: number) {
    this.acc -= dt; if (this.acc > 0) return; this.acc = 0.15;
    this.refresh(); this.cardStatus();
    const c = this.g.colony;
    this.stage.classList.toggle('live', !!c && c.slots?.active === this.current);
  }
}

let css = false;
function injectToolCSS() {
  if (css) return; css = true;
  const s = document.createElement('style');
  s.textContent = `
.h7-tool { position: fixed; right: 14px; bottom: 8px; z-index: 35; display: flex; align-items: flex-end; gap: 4px; pointer-events: none; }
.h7-quick { display: grid; grid-template-columns: 80px 80px; gap: 0 2px; margin-bottom: 34px; pointer-events: auto; }
.h7-q { position: relative; width: 80px; height: 68px; border: 0; background: none; padding: 0; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: transform .2s cubic-bezier(.2,.9,.3,1.6), filter .15s; filter: drop-shadow(2px 3px 0 rgba(5,6,8,.4)); }
.h7-q .k7-model { display: block; }
.h7-q .h7-qn { position: absolute; left: 2px; top: 0; color: var(--k7-dim); }
.h7-q:hover { transform: translateY(-3px); filter: brightness(1.2) drop-shadow(2px 5px 0 rgba(5,6,8,.35)); }
.h7-q.on { filter: drop-shadow(0 0 1px #e0b052) drop-shadow(0 0 1px #e0b052) drop-shadow(2px 3px 0 rgba(5,6,8,.4)); }
.h7-q.on .h7-qn { color: var(--k7-amber); }
.h7-q.lock { opacity: .45; }
.h7-tcard { width: 300px; margin-bottom: 2px; pointer-events: auto; }
body.h7-short .h7-tcard { display: none; }
body.h7-short .h7-tool:hover .h7-tcard { display: block; position: absolute; right: 100%; bottom: 40px; margin-right: 6px; }
.h7-tkeys { margin-top: 6px; display: flex; flex-wrap: wrap; row-gap: 4px; }
.h7-tright { display: flex; flex-direction: column; align-items: center; pointer-events: auto; }
.h7-stage { position: relative; width: 300px; height: 256px; border: 0; background: none; padding: 0; cursor: pointer; display: flex; align-items: center; justify-content: center; touch-action: none; }
.h7-stage .h7-tmodel { position: relative; z-index: 1; display: block; transition: transform .22s cubic-bezier(.2,.9,.3,1.5), filter .18s; }
.h7-stage.hot .h7-tmodel { transform: translateY(-4px); filter: brightness(1.12) drop-shadow(0 3px 0 rgba(6,7,9,.55)); }
.h7-stage.live .h7-tmodel { filter: brightness(1.15) drop-shadow(0 0 1px #e0a040) drop-shadow(0 3px 0 rgba(6,7,9,.55)); }
.h7-stage .h7-tmodel.dim { filter: grayscale(.85) brightness(.55); }
.h7-stage .h7-gear { position: absolute; left: 6px; bottom: 6px; z-index: 2; pointer-events: none; transition: rotate .26s steps(4); filter: drop-shadow(1px 2px 0 rgba(5,6,8,.5)); }
.h7-stage.live .h7-gear { animation: h7-gear 1.2s steps(8) infinite; }
@keyframes h7-gear { to { transform: rotate(360deg); } }
.h7-stage .h7-ticon { position: absolute; left: 50%; top: 2px; z-index: 2; margin-left: -64px; pointer-events: none; filter: drop-shadow(2px 3px 0 rgba(5,6,8,.45)); transition: translate .16s steps(2); }
.h7-stage.hot .h7-ticon { translate: 0 -4px; }
.h7-stage:active .h7-ticon { translate: 0 2px; }
.h7-stage-sh { position: absolute; left: 50%; bottom: 8px; transform: translateX(-50%); z-index: 0; }
.h7-ring { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%) scale(.9); z-index: 2; opacity: 0; transition: opacity .1s, transform .2s; pointer-events: none; }
.h7-ring.on { opacity: 1; transform: translate(-50%, -50%) scale(1); }
.h7-stage .h7-hold { top: 2px; opacity: 0; position: absolute; left: 50%; transform: translateX(-50%); transition: opacity .15s; color: #ffd98a; z-index: 3; pointer-events: none; }
.h7-stage.hot .h7-hold { opacity: 1; }
.h7-trow { display: flex; align-items: center; gap: 8px; margin-top: -10px; }
.h7-lamps { display: block; margin-top: 4px; }
/* HUD v8: the tool section of the bottom console: the turret stands on the console's right end, rising above it */
.b8 .h7-tool { position: relative; right: auto; bottom: auto; z-index: 2; width: 220px; align-self: stretch; pointer-events: none; }
.b8.big .h7-tool { width: 268px; }
.b8 .h7-tright { position: absolute; left: 0; right: 0; bottom: 0; top: 0; display: block; }
.b8 .h7-stage { position: absolute; left: 50%; bottom: 40px; width: 216px; height: 184px; transform: translateX(-50%); pointer-events: auto; }
.b8 .h7-stage .h7-tmodel { width: 216px !important; height: 184px !important; }
.b8.big .h7-stage { width: 268px; height: 228px; bottom: 44px; }
.b8.big .h7-stage .h7-tmodel { width: 268px !important; height: 228px !important; }
.b8 .h7-stage-sh { bottom: 4px; }
.b8 .h7-trow { position: absolute; left: 0; right: 0; bottom: 22px; margin: 0; justify-content: center; gap: 8px; pointer-events: auto; }
.b8 .h7-tname { color: #ffe7a8; }
.b8 .h7-lamps { margin-top: 0; }
.b8 .h7-tk8 { position: absolute; left: 0; right: 0; bottom: 0; display: flex; justify-content: center; pointer-events: none; }
.b8 .h7-tk8 .kp-kh { margin-right: 8px; }
/* the card (quick slots, what the tool is doing) folds away at every screen size: it covered the view's right side at
   1080p. It opens beside the turret while the pointer is on the tool section, and while the tool runs or refuses */
.b8 .h7-tcard { display: none; position: absolute; right: calc(100% + 8px); bottom: 24px; margin: 0; width: 300px; }
.b8 .h7-tool:hover .h7-tcard, .b8 .h7-tool.h7-open .h7-tcard { display: block; }
/* narrower screens: a smaller turret (its canvas is rendered at screen resolution, so it scales down cleanly) */
@media (max-width: 1499px) {
  .h7-stage { width: 232px; height: 198px; }
  .h7-stage .h7-tmodel { width: 232px !important; height: 198px !important; }
}
`;
  document.head.append(s);
}
