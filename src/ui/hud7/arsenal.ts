// HUD v7 · THE ARSENAL (hold the tool turret, right-click it, or G). A machined tool RACK unfolds out of the HUD on two
// hydraulic pistons: a riveted steel plate under a hazard rail (V9 4.2); every tool the colony owns stands in its own 3D
// CRADLE (an anodised hex pad, two hinged clamp arms that open when the tool is picked, a light ring, a status LED); tools
// not owned yet sit dark with a red LED and a padlock. Swipe the rack left / right (drag with a fling, the wheel, the
// arrow keys): the centred tool lifts out of its clamps into the light with its name and numbers. Under the
// rack the DOCK RAIL holds the four QUICK SLOT bays (socket, clamp jaws, an amber ring on the live one): drag a tool down
// into a bay (or press 1-4, or click a bay) to assign it; it drops in with a puff and a clunk. The BENCH opens the custom
// tool bench. Esc, G or a click outside closes it (the rack folds back down).
import type { Game } from '../../game/game';
import { ModelView } from '../kit/model3d';
import { hash } from '../kit/px';
import { paintKey, indReady, indLoaded } from '../kit/ind2d';
import { installIndCSS, indURL } from './ind';
import { uiSfx } from '../kit/sound';
import { Spring, onFrame, bounceEl, placeDust, shake, pop, squash } from '../kit/juice';
import { floatIcon } from '../kit/floatIcon';
import { customModel, fitVisible } from './parts3d';
import { installKitStyle } from '../kit/style';
import { arsenal, setQuickCustom, quickCustom, TOOLS, STAT_INFO, statText, type ArmEntry, type Stats } from './tools';
import { panel, kv, keyHint, section, type Panel, type Status } from '../kit/panel';
import { toolBuild, toolAnim, type ToolWidget } from './toolWidget';
import { lockGlyph } from './glyphs';
import { hudIcon } from './icons3d';
import { driveToolModels } from '../../tools/models';
import { mCradle, animCradle, mBay, animBay, mPiston, animPiston } from '../kit/hardware';

type G = Game & Record<string, any>;
const GAP = 224;
/** the screen's side column the TOOL DATA card stands in (the rack and the bays stay clear of it) */
const SIDE = 344;
/** a browse key: a safety-yellow cap in its dark bezel with a black chevron (the kit's industrial painter) */
function arrowKey(d: number): HTMLCanvasElement {
  const W = 34, H = 54, R = 2 * Math.max(1, Math.min(2, devicePixelRatio || 1)), cv = document.createElement('canvas');
  cv.width = W * R; cv.height = H * R; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const paint = () => {
    const c = cv.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    paintKey(c, { w: W, h: H, tone: 'yellow' }, 0, 0, R);
    c.setTransform(R, 0, 0, R, 0, 0);
    const x = W / 2 + (d < 0 ? -1 : 1), y = H / 2 - 1, s = 8, t = 4.2;
    c.beginPath();
    if (d < 0) { c.moveTo(x + s * 0.55, y - s); c.lineTo(x - s * 0.55, y); c.lineTo(x + s * 0.55, y + s); c.lineTo(x + s * 0.55 + t, y + s - t * 0.9); c.lineTo(x - s * 0.55 + t * 1.25, y); c.lineTo(x + s * 0.55 + t, y - s + t * 0.9); }
    else { c.moveTo(x - s * 0.55, y - s); c.lineTo(x + s * 0.55, y); c.lineTo(x - s * 0.55, y + s); c.lineTo(x - s * 0.55 - t, y + s - t * 0.9); c.lineTo(x + s * 0.55 - t * 1.25, y); c.lineTo(x - s * 0.55 - t, y - s + t * 0.9); }
    c.closePath(); c.fillStyle = 'rgba(255,240,170,.4)'; c.translate(0, 1); c.fill(); c.translate(0, -1); c.fillStyle = '#17150f'; c.fill();
  };
  paint(); if (!indLoaded()) void indReady().then(paint);
  return cv;
}

interface Card { e: ArmEntry; el: HTMLDivElement; view: ModelView | null }
export class Arsenal {
  readonly el: HTMLDivElement; isOpen = false;
  private rack: HTMLDivElement; private track: HTMLDivElement; private info: HTMLDivElement;
  private cards: Card[] = []; private idx = 0; private off = new Spring(0, { k: 160, d: 20 }); private vel = 0;
  private holsters: { el: HTMLDivElement; view: ModelView | null; key: string }[] = [];
  private drag: { x: number; y: number; lx: number; lt: number; card: Card | null; mode: '' | 'swipe' | 'carry'; ghost: HTMLCanvasElement | null } | null = null;
  private live: (() => void) | null = null;
  private pistons: ModelView[] = []; private liftK = new Spring(0, { k: 90, d: 14 });
  private key = (e: KeyboardEvent) => this.onKey(e);
  private card!: Panel; private cSub!: HTMLDivElement; private cDesc!: HTMLDivElement; private cRows!: HTMLDivElement; private cStatus!: Status;
  constructor(readonly g: G, readonly w: ToolWidget) {
    installKitStyle(); installIndCSS(); injectArsenalCSS();
    const el = this.el = document.createElement('div'); el.className = 'h7-ars';
    // the rack: a painted grey steel plate (the Blender plate kit) with a hazard rail, the cradles behind a bolted
    // window frame in a dark bay
    const rack = this.rack = document.createElement('div'); rack.className = 'h7-rack ind-p';
    const win = document.createElement('div'); win.className = 'h7-rack-win ind-fr';
    const spot = document.createElement('div'); spot.className = 'h7-spot'; win.append(spot);
    this.track = document.createElement('div'); this.track.className = 'h7-track';
    win.append(this.track);
    this.info = document.createElement('div'); this.info.className = 'h7-ars-info';
    const belt = document.createElement('div'); belt.className = 'h7-belt';
    const pockets = [0, 1, 2, 3].map((i) => 135 + i * 150);
    // the dock rail the four bays stand on: a charcoal steel bar with a hazard strip
    const bc = document.createElement('div'); bc.className = 'h7-belt-art ind-p dark'; const hz = document.createElement('div'); hz.className = 'ind-hz'; bc.append(hz); belt.append(bc);
    for (let i = 0; i < 4; i++) {
      const h = document.createElement('div'); h.className = 'h7-hol'; h.style.left = (pockets[i] * 2 - 80) + 'px';
      const n = document.createElement('span'); n.className = 'k7-t32 h7-hol-n'; n.textContent = String(i + 1); h.append(n);
      const lb = document.createElement('span'); lb.className = 'ind-np h7-hol-l'; lb.textContent = `SLOT ${i + 1}`; h.append(lb);
      h.addEventListener('click', (e) => { e.stopPropagation(); this.assign(i); });
      h.addEventListener('pointerenter', () => { h.classList.add('hot'); uiSfx('hover', 0.35); this.holsters[i].view?.hot(true); });
      h.addEventListener('pointerleave', () => { h.classList.remove('hot'); this.holsters[i].view?.hot(false); });
      belt.append(h); this.holsters.push({ el: h, view: null, key: '' });
    }
    // the hydraulic pistons that lift the rack (the old blue gearboxes at its ends are gone: V9 4.2 plates only)
    for (const side of ['l', 'r']) { const v = new ModelView(mPiston, { w: 36, h: 96, scale: 2, spin: 0, yaw0: 0.3, rock: 0.02, pitch: 0.15, anim: (r) => animPiston(r), liveFps: 20 }); v.cv.classList.add('h7-pist', side); this.pistons.push(v); }
    const bench = floatIcon({ build: () => fitVisible(customModel({ head: 'bit', core: 'reactor', grip: 'brace', mod: 'scope' }, 'hud')), name: 'BENCH', size: [52, 44], nameSize: 32, sound: 'open', hint: 'B', view: { pitch: 0.4, spin: 0.3 }, onClick: () => { this.open(false); this.w.openBench(); } });
    bench.el.classList.add('h7-ars-bench');
    const back = floatIcon({ canvas: hudIcon('close', 44, '', 'k7-model'), name: 'BACK', nameSize: 16, sound: 'back', hint: 'ESC', cls: 'k7-keyed', onClick: () => this.open(false) });
    back.el.classList.add('h7-ars-back');
    const arrows = (d: number) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'h7-arw ' + (d < 0 ? 'l' : 'r'); b.append(arrowKey(d)); b.addEventListener('click', (e) => { e.stopPropagation(); this.go(this.idx + d); squash(b, 0.6); }); return b; };
    rack.append(win, this.info, arrows(-1), arrows(1), bench.el, back.el);
    // the TOOL DATA card: the centred tool spelled out
    this.card = panel({ title: 'TOOL DATA', tone: 'gun', serial: 'ARSENAL', lamps: ['green', 'amber'], glands: 1, cls: 'h7-ars-card' });
    this.cSub = this.card.text('', { color: '#8fd8c8' }); this.cDesc = this.card.text('');
    this.cRows = document.createElement('div'); this.card.body.append(this.cRows);
    this.cStatus = this.card.status('', 'info');
    this.card.body.append(section('CONTROLS'));
    const hk = document.createElement('div'); hk.className = 'h7-ars-keys';
    hk.append(keyHint('< >', 'browse'), keyHint('DRAG', 'onto a bay'), keyHint('1-4', 'dock in slot'), keyHint('B', 'workshop'), keyHint('ESC', 'close'));
    this.card.body.append(hk);
    // the guide: what this screen is
    const guide = panel({ title: 'ARSENAL', tone: 'olive', lamps: ['green'], glands: 1, cls: 'h7-ars-guide' });
    guide.text('Every tool the empire owns, in its cradle. Swipe the rack to browse; drop a tool on one of the four QUICK SLOT bays below to carry it on the turret.', { dim: true });
    guide.kv('Quick slots', '4 bays (keys 1-4)'); guide.kv('Custom tools', 'built in the WORKSHOP (B)');
    el.append(rack, belt, this.card.el, guide.el, ...this.pistons.map((v) => v.cv));
    el.addEventListener('pointerdown', (e) => { if (e.target === el) this.open(false); });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); this.open(false); });
    this.wireTrack(win);
  }
  open(on: boolean) {
    if (on === this.isOpen) return;
    this.isOpen = on;
    if (on) {
      if (!this.el.isConnected) document.body.append(this.el);
      // smaller than the rack (1320 x 500) over the bays' belt (1440 x 200): both scale to the screen (their 3D is
      // rendered at screen resolution); the HUD behind steps away (its counters showed through the belt's labels)
      // they stand left of the TOOL DATA card's column (it covered the rack's right end on short screens)
      const k = Math.min(1, (innerWidth - 24 - SIDE) / 1440, (innerHeight - 56) / 706), z = k < 0.999 ? k.toFixed(3) : '';
      this.rack.style.zoom = z; (this.el.querySelector('.h7-belt') as HTMLElement | null)?.style.setProperty('zoom', z);
      this.el.style.setProperty('--ars-k', k.toFixed(3));
      document.body.classList.add('h7-ars-open');
      this.build();
      this.el.classList.add('on');
      this.liftK.snap(0); this.liftK.target = 1;
      this.rack.animate([{ transform: 'scaleY(0.04)', filter: 'brightness(.4)' }, { transform: 'scaleY(1.03)', offset: 0.75 }, { transform: 'scaleY(1)', filter: 'none' }], { duration: 520, easing: 'cubic-bezier(.3,.7,.3,1)' });
      uiSfx('winch', 0.5, 0.9);
      this.el.querySelector('.h7-belt')!.animate([{ transform: 'translateY(160%)' }, { transform: 'translateY(0)' }], { duration: 480, delay: 80, easing: 'cubic-bezier(.2,.9,.3,1.3)', fill: 'backwards' });
      this.cards.forEach((c, i) => c.el.animate([{ transform: 'translateY(-60px) rotate(-10deg)', opacity: 0 }, { transform: 'translateY(6px) rotate(4deg)', opacity: 1, offset: 0.6 }, { transform: 'translateY(0) rotate(0)' }], { duration: 420, delay: 120 + Math.abs(i - this.idx) * 50, easing: 'ease-out', fill: 'backwards' }));
      uiSfx('swishIn', 0.6); uiSfx('chain', 0.4);
      addEventListener('keydown', this.key, true);
      this.live = onFrame((dt) => { this.step(dt); return this.isOpen; });
    } else {
      document.body.classList.remove('h7-ars-open');
      removeEventListener('keydown', this.key, true);
      uiSfx('swishOut', 0.5);
      this.liftK.target = 0;
      const a = this.rack.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(0.04)', filter: 'brightness(.4)' }], { duration: 300, easing: 'cubic-bezier(.5,0,.9,.4)' });
      a.onfinish = () => { this.el.classList.remove('on'); for (const c of this.cards) c.view?.dispose(); };
    }
  }
  private build() {
    for (const c of this.cards) c.view?.dispose();
    this.track.innerHTML = ''; this.cards = [];
    const list = arsenal(this.g), cur = this.w.current, s = this.g.colony?.slots?.slots?.[cur], qc = quickCustom(this.g, cur);
    for (const e of list) {
      const el = document.createElement('div'); el.className = 'h7-card' + (e.owned ? '' : ' lock');
      let view: ModelView | null = null;
      view = new ModelView(() => mCradle(e.owned ? toolBuild(e.tool, e.custom) : toolBuild(e.tool, e.custom, 'icon'), e.owned), { w: 96, h: 92, scale: 2, spin: 0, yaw0: 0.3 + hash(this.cards.length, 3) * 0.3, rock: 0.15, hotSpin: 0, pitch: 0.42, anim: (r, t, hot) => { animCradle(r, t, hot); toolAnim(e.tool)?.(r, t, hot); driveToolModels(r, t, { mode: hot ? 'active' : 'idle', level: Math.max(1, ...(this.g.colony?.slots?.slots ?? []).filter((q: { tool: string | null }) => q.tool === e.tool).map((q: { level: number }) => q.level)) }); }, frames: 32, zoom: 1.05 });
      el.append(view.cv);
      if (!e.owned) el.append(hudIcon('lock', 30, '', 'h7-card-lock'));
      const nm = document.createElement('div'); nm.className = 'k7-t16 h7-card-n'; nm.textContent = e.name; el.append(nm);
      el.addEventListener('pointerenter', () => { if (this.cards[this.idx]?.el !== el) uiSfx('hover', 0.3); });
      this.track.append(el);
      this.cards.push({ e, el, view });
    }
    const at = this.cards.findIndex((c) => (qc ? c.e.custom?.id === qc.id : !c.e.custom && c.e.tool === s?.tool));
    this.idx = Math.max(0, at); this.off.snap(this.idx * GAP);
    this.syncInfo(); this.syncHolsters();
  }
  private wireTrack(win: HTMLDivElement) {
    win.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return; e.stopPropagation();
      const cardEl = (e.target as HTMLElement).closest('.h7-card'), card = this.cards.find((c) => c.el === cardEl) ?? null;
      this.drag = { x: e.clientX, y: e.clientY, lx: e.clientX, lt: performance.now(), card, mode: '', ghost: null };
      win.setPointerCapture(e.pointerId); this.vel = 0;
    });
    win.addEventListener('pointermove', (e) => {
      const d = this.drag; if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.mode) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { d.mode = 'swipe'; uiSfx('scroll', 0.35); }
        else if (Math.abs(dy) > 12 && d.card?.e.owned) { d.mode = 'carry'; d.ghost = this.lift(d.card); }
      }
      if (d.mode === 'swipe') { const now = performance.now(); this.off.x -= e.clientX - d.lx; this.off.target = this.off.x; this.vel = -(e.clientX - d.lx) / Math.max(0.001, (now - d.lt) / 1000) * 0.6 + this.vel * 0.4; d.lx = e.clientX; d.lt = now; }
      if (d.mode === 'carry' && d.ghost) { d.ghost.style.left = e.clientX + 'px'; d.ghost.style.top = e.clientY + 'px'; this.holsters.forEach((h) => h.el.classList.toggle('drop', inside(h.el, e))); }
    });
    const up = (e: PointerEvent) => {
      const d = this.drag; this.drag = null; if (!d) return;
      if (d.mode === 'swipe') { const proj = this.off.x + this.vel * 0.25; this.go(Math.round(proj / GAP)); return; }
      if (d.mode === 'carry') {
        d.ghost?.remove(); const hi = this.holsters.findIndex((h) => inside(h.el, e)); this.holsters.forEach((h) => h.el.classList.remove('drop'));
        if (hi >= 0 && d.card) { this.go(this.cards.indexOf(d.card), true); this.assign(hi); } else uiSfx('back', 0.4);
        return;
      }
      if (d.card) { const i = this.cards.indexOf(d.card); if (i === this.idx) { d.card.view?.press(1); d.card.view?.poke(10); uiSfx('select', 0.5); } else this.go(i); }
    };
    win.addEventListener('pointerup', up); win.addEventListener('pointercancel', () => { this.drag?.ghost?.remove(); this.drag = null; });
    win.addEventListener('wheel', (e) => { e.preventDefault(); this.go(this.idx + (e.deltaY + e.deltaX > 0 ? 1 : -1)); }, { passive: false });
  }
  private lift(c: Card): HTMLCanvasElement {
    const g = document.createElement('canvas'); g.width = c.view!.w; g.height = c.view!.h;
    g.getContext('2d')!.drawImage(c.view!.cv, 0, 0);
    g.className = 'h7-ghost'; g.style.width = g.width * 2 + 'px'; g.style.height = g.height * 2 + 'px';
    document.body.append(g); uiSfx('pluck', 0.5); c.el.classList.add('lifted');
    setTimeout(() => c.el.classList.remove('lifted'), 400);
    return g;
  }
  private go(i: number, quiet = false) {
    const n = Math.max(0, Math.min(this.cards.length - 1, i));
    if (n !== this.idx) { this.idx = n; if (!quiet) uiSfx('tick', 0.5, 0.9 + (n % 3) * 0.08); this.syncInfo(); this.cards[n]?.view?.poke(6); }
    this.off.target = n * GAP; this.vel = 0;
  }
  private step(dt: number) {
    if (!this.drag || this.drag.mode !== 'swipe') this.off.step(dt);
    const W = this.track.parentElement!.clientWidth;
    this.track.style.transform = `translateX(${Math.round(W / 2 - 92 - this.off.x)}px)`;
    this.cards.forEach((c, i) => { const on = i === this.idx; c.el.classList.toggle('on', on); c.view?.hot(on); });
    const lv = this.liftK.step(1 / 60);
    for (const pv of this.pistons) { const st = pv.state<{ v: number }>(); if (st) st.v = lv; }
  }
  private syncInfo() {
    const c = this.cards[this.idx]; if (!c) return;
    const t = TOOLS[c.e.tool], who = (this.g.colony?.slots?.candidates?.(c.e.tool) ?? []) as { name: string }[], st = c.e.custom?.stats as Stats | undefined;
    const kw = st ? t.kw + st.draw : t.kw, cd = st ? Math.max(0.1, t.cd * (1 - st.speed * 0.08)) : t.cd;
    this.info.innerHTML = '';
    const nm = document.createElement('div'); nm.className = 'ind-p yellow h7-ars-name'; nm.textContent = c.e.name; this.info.append(nm);
    const sub = document.createElement('div'); sub.className = 'h7-ars-sub'; sub.textContent = c.e.custom ? `CUSTOM ${t.name.toUpperCase()} · ${this.idx + 1} OF ${this.cards.length}` : `${t.name.toUpperCase()} · ${this.idx + 1} OF ${this.cards.length}`; this.info.append(sub);
    pop(nm, 0.3);
    // the card
    this.card.setTitle(c.e.name);
    this.cSub.textContent = c.e.custom ? `Custom tool, works as the ${t.name}` : 'Standard UNAA tool';
    this.cDesc.textContent = t.desc;
    this.cRows.textContent = '';
    const row = (k: string, v: string | number, o: Parameters<typeof kv>[2] = {}) => this.cRows.append(kv(k, v, o).el);
    row('Power draw', kw, { unit: 'kW' });
    row('Use', t.hold ? 'hold the button' : cd > 0 ? 'click' : 'click');
    if (!t.hold && cd > 0) row('Cooldown', cd.toFixed(1), { unit: 's' });
    if (st) for (const k of ['power', 'reach', 'speed', 'mass'] as (keyof Stats)[]) row(STAT_INFO[k].name, statText(k, st[k]));
    row('Units able to carry it', who.length, { color: who.length ? undefined : '#ff9a7a' });
    if (who.length) row('Carriers', who.slice(0, 3).map((w) => w.name).join(', ') + (who.length > 3 ? ` +${who.length - 3}` : ''));
    const slots = (this.g.colony?.slots?.slots ?? []) as { tool: string | null }[], inSlot = slots.findIndex((q, i) => (c.e.custom ? quickCustom(this.g, i)?.id === c.e.custom.id : q.tool === c.e.tool && !quickCustom(this.g, i)));
    row('Quick slot', inSlot >= 0 ? `docked in ${inSlot + 1}` : 'not docked');
    if (!c.e.owned) this.cStatus.set('Locked: no unit or structure can carry this tool yet. Unlock it through research.', 'warn');
    else if (!who.length) this.cStatus.set('Owned, but nobody can carry it: build an arm, a drone or a structure for it.', 'bad');
    else if (inSlot >= 0) this.cStatus.set(`On the turret as quick slot ${inSlot + 1}.`, 'ok');
    else this.cStatus.set('Drag it onto a bay (or press 1-4) to carry it on the turret.', 'info');
  }
  private syncHolsters() {
    for (let i = 0; i < 4; i++) {
      const H = this.holsters[i], s = this.g.colony?.slots?.slots?.[i], qc = quickCustom(this.g, i), key = `${s?.tool}|${qc?.id ?? ''}|${s?.level}`;
      H.el.classList.toggle('lock', (s?.level ?? 1) <= 0);
      H.el.classList.toggle('h7-cur', i === this.w.current);
      { const st = H.view?.state<{ cur: boolean }>(); if (st) st.cur = i === this.w.current; }
      if (key === H.key) continue;
      { const lb = H.el.querySelector('.h7-hol-l'); if (lb) lb.textContent = `SLOT ${i + 1}: ${(s?.level ?? 1) <= 0 ? 'LOCKED' : qc ? qc.name : s?.tool ? TOOLS[s.tool as keyof typeof TOOLS].name.toUpperCase() : 'EMPTY'}`; }
      H.key = key; H.view?.dispose(); H.view = null;
      H.view = new ModelView(() => mBay(s?.tool && s.level > 0 ? toolBuild(s.tool, qc, 'icon') : null), { w: 80, h: 70, scale: 2, spin: 0, yaw0: 0.4, rock: 0.12, pitch: 0.5, anim: (r, t, hot) => animBay(r, t, hot), frames: 24 }); H.view.cv.classList.add('h7-hol-model'); H.el.prepend(H.view.cv);
    }
  }
  /** put the centred tool into quick slot i */
  private assign(i: number) {
    const c = this.cards[this.idx], H = this.holsters[i], col = this.g.colony;
    if (!c || !H) return;
    if (!c.e.owned) { shake(H.el, 5); uiSfx('error', 0.5); return; }
    if (!col || !col.slots.assign(i, c.e.tool)) { shake(H.el, 6); uiSfx('error', 0.5); return; }
    setQuickCustom(this.g, i, c.e.custom?.id ?? null);
    H.key = ''; this.syncHolsters();
    if (H.view) bounceEl(H.view.cv, 0.45);
    const r = H.el.getBoundingClientRect();
    placeDust(r.left + r.width / 2, r.top + r.height * 0.62, 0.3, { layer: 'ui', ground: 'clay' });
    uiSfx('clunk', 0.5);
    this.w.focus = i; this.w.refresh(true);
  }
  private onKey(e: KeyboardEvent) {
    if (!this.isOpen) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    let used = true;
    if (k === 'Escape' || k === 'g') this.open(false);
    else if (k === 'ArrowLeft' || k === 'a') this.go(this.idx - 1);
    else if (k === 'ArrowRight' || k === 'd') this.go(this.idx + 1);
    else if (k >= '1' && k <= '4') this.assign(Number(k) - 1);
    else if (k === 'Enter') { this.assign(this.w.current); this.open(false); }
    else if (k === 'b') { this.open(false); this.w.openBench(); }
    else used = false;
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
  }
}
function inside(el: HTMLElement, e: { clientX: number; clientY: number }) { const r = el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }

let css = false;
function injectArsenalCSS() {
  if (css) return; css = true;
  const s = document.createElement('style');
  s.textContent = `
.h7-ars { position: fixed; inset: 0; z-index: 9200; display: none; flex-direction: column; align-items: center; justify-content: flex-end; padding: 0 ${SIDE}px 40px 0; box-sizing: border-box; gap: 0; background: radial-gradient(ellipse at 50% 70%, rgba(8,9,12,.45), rgba(8,9,12,.85)); }
.h7-ars.on { display: flex; }
.h7-rack { position: relative; width: 1320px; height: 500px; transform-origin: 50% 100%; --ind-b: 34px; }
.h7-rack::after { content: ''; position: absolute; left: 70px; right: 70px; top: 15px; height: 16px; z-index: 0; pointer-events: none; background: url("${indURL('hazard')}") repeat-x 0 0 / auto 100%; box-shadow: 0 1px 0 rgba(255,255,240,.18), 0 -1px 0 rgba(0,0,0,.6); }
.h7-pist { position: absolute; bottom: 150px; z-index: 1; image-rendering: pixelated; pointer-events: none; }
.h7-pist.l { left: calc(50% - ${SIDE / 2}px - 600px * var(--ars-k, 1)); } .h7-pist.r { right: calc(50% + ${SIDE / 2}px - 600px * var(--ars-k, 1)); }
.h7-rack > * { position: relative; z-index: 1; }
.h7-rack-win { position: absolute !important; left: 40px; right: 40px; top: 46px; height: 280px; overflow: hidden; cursor: grab; touch-action: none; background: #07090a; box-shadow: inset 0 4px 10px rgba(0,0,0,.95), 0 1px 0 rgba(255,255,240,.16); --ind-fb: 18px; }
.h7-spot { position: absolute; left: 50%; top: -30px; width: 420px; height: 330px; transform: translateX(-50%); pointer-events: none; background: radial-gradient(ellipse 50% 46% at 50% 44%, rgba(255,214,140,.22), rgba(255,190,100,.08) 55%, rgba(255,190,100,0) 72%); }
.h7-track { position: absolute; left: 0; top: 0; height: 100%; display: flex; gap: 38px; will-change: transform; }
.h7-card { position: relative; width: 192px; height: 270px; display: flex; flex-direction: column; align-items: center; transition: transform .25s cubic-bezier(.2,.9,.3,1.4), filter .2s, opacity .2s; opacity: .72; filter: brightness(.82); transform-origin: 50% 0; }
.h7-card.on { opacity: 1; filter: brightness(1.15) drop-shadow(0 0 10px rgba(140,230,215,.45)); transform: translateY(-6px); }
.h7-card.lock .k7-model { filter: grayscale(.6) brightness(.55); }
.h7-card.lifted { opacity: .25; }
.h7-hook { display: block; margin-bottom: -6px; }
.h7-card .k7-model { display: block; filter: drop-shadow(4px 5px 0 rgba(5,6,8,.5)); }
.h7-card-lock { position: absolute; left: 50%; top: 40px; transform: translateX(-50%); }
.h7-card-n.k7-t16 { margin-top: 2px; font-family: 'IND Stencil', monospace; font-size: 15px; letter-spacing: .12em; text-transform: uppercase; color: #d8d0b4; text-shadow: 0 1px 0 #000, 0 0 3px rgba(0,0,0,.8); -webkit-font-smoothing: antialiased; }
.h7-card.on .h7-card-n.k7-t16 { color: #f2b518; }
.h7-ars-info { position: absolute !important; left: 0; right: 0; top: 330px; display: flex; flex-direction: column; align-items: center; gap: 6px; pointer-events: none; }
.h7-ars-stats { display: flex; gap: 34px; }
.h7-ars-stats small { margin-left: 6px; color: var(--k7-dim); }
.h7-arw { position: absolute !important; top: 158px; border: 0; background: none; padding: 0; cursor: pointer; line-height: 0; transition: transform .12s, filter .15s; filter: drop-shadow(0 3px 3px rgba(0,0,0,.55)); z-index: 6 !important; }
.h7-arw.l { left: 4px; } .h7-arw.r { right: 4px; }
.h7-arw:hover { filter: brightness(1.12) drop-shadow(0 0 6px rgba(242,181,24,.55)); }
.h7-arw:active { transform: translateY(2px); }
.h7-ars-card { position: absolute; right: 24px; top: 24px; width: 320px; pointer-events: auto; }
.h7-ars-guide { position: absolute; left: 24px; top: 24px; width: 300px; pointer-events: auto; }
body.h7-ars-open .h7-root, body.h7-ars-open .sub7, body.h7-ars-open .qt7 { visibility: hidden; }
/* short screens: the guide folds away (the rack, the data card and the keys say the same) and the card stays clear */
body.h7-short .h7-ars-guide { display: none; }
body.h7-short .h7-ars-card { top: 10px; width: 300px; }
.h7-hol-l { position: absolute; left: 50%; bottom: -10px; transform: translateX(-50%); white-space: nowrap; pointer-events: none; z-index: 3; --ind-b: 7px; padding: 4px 11px 3px; font-family: 'IND Stencil', monospace; font-weight: 800; font-size: 14px; line-height: 16px; letter-spacing: .12em; text-transform: uppercase; color: #1b1a16; text-shadow: 0 1px 0 rgba(255,250,230,.35); -webkit-font-smoothing: antialiased; }
.h7-ars-keys { display: flex; flex-wrap: wrap; row-gap: 6px; }
.h7-ars-name { --ind-b: 12px; padding: 5px 26px 3px; font-family: 'IND Stencil', monospace; font-weight: 800; font-size: 32px; line-height: 36px; letter-spacing: .16em; text-transform: uppercase; color: #17150f; text-shadow: 0 1px 0 rgba(255,240,180,.4); white-space: nowrap; -webkit-font-smoothing: antialiased; }
.h7-ars-sub { font-family: 'IND Stencil', monospace; font-weight: 800; font-size: 15px; letter-spacing: .14em; text-transform: uppercase; color: #d8d0b4; text-shadow: 0 1px 0 #000; -webkit-font-smoothing: antialiased; }
.h7-ars-bench { position: absolute !important; right: 46px; bottom: 20px; }
.h7-ars-back { position: absolute !important; left: 46px; bottom: 26px; }
.h7-belt { position: relative; width: 1440px; height: 200px; margin-top: 6px; z-index: 2; }
.h7-belt-art { position: absolute; left: 0; top: 118px; width: 1440px; height: 52px; --ind-b: 20px; }
.h7-belt-art .ind-hz { position: absolute; left: 24px; right: 24px; bottom: 10px; height: 12px; }
.h7-hol { position: absolute; top: 0; width: 160px; height: 200px; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; cursor: pointer; transition: transform .2s cubic-bezier(.2,.9,.3,1.6), filter .15s; }
.h7-hol .h7-hol-model { display: block; filter: drop-shadow(3px 4px 0 rgba(5,6,8,.5)); }
.h7-hol-n { position: absolute; bottom: 8px; color: var(--k7-dim); }
.h7-hol.h7-cur .h7-hol-n { color: var(--k7-amber); }
.h7-hol.hot, .h7-hol.drop { transform: translateY(-6px); filter: brightness(1.2) drop-shadow(0 0 10px rgba(255,200,110,.7)); }
.h7-hol.lock { filter: grayscale(.8) brightness(.55); }
.h7-ghost { position: fixed; z-index: 9600; transform: translate(-50%, -50%) rotate(-8deg); pointer-events: none; image-rendering: pixelated; filter: drop-shadow(6px 10px 0 rgba(5,6,8,.45)) brightness(1.15); }
`;
  document.head.append(s);
}
