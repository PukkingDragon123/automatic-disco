// HUD v10 · THE CONSOLE'S MOVING PARTS (polish 3). Rendered in Blender (tools/blender/ui/hud10.py, mech.py: worn
// gunmetal, brass, rubber, a black ink line) and moved here in CSS / JS, only while something moves:
//   TOOL RACK   the bottom-centre hotbar: the colony's eight tool slots (src/colony/tools.ts ToolSlots) in sunk sockets
//               with spring jaws, each with its rendered tool, an engraved key tag (1-8) and a CHARGE bar (the slot's
//               cooldown run back up). A brass selector collar rides a toothed rail along the beam's top on a carriage:
//               its pinion rolls along the rail as the collar travels to the chosen socket. Locked slots wear a hasp.
//               Click a socket to choose it, click the chosen one to use its tool; 1-8 choose, F uses (toolWidget).
//   THROTTLE    the clock: a lever in a notched brass gate (STOP, 1, 2, 3); drag it, click a notch or scroll. The gate
//               drives the clock's gear train beside it, which turns at the settlement's speed and stops when paused.
//   TOOL WHEEL  hold R: a revolver drum with the eight slots in its chambers; point (or scroll) to turn it, a chamber a
//               click; let go to take the tool under the index pawl.
//   ORDER RATCHET  on the dock: every order key pressed lifts the pawl and steps the ratchet a tooth, and the ratchet
//               turns the order counter beside it.
import type { Game } from '../../game/game';
import { TOOLS, type ToolId } from '../../colony/tools';
import { pxCanvas } from '../icons8/px';
import { uiSfx } from '../kit/sound';
import { bindTip } from '../kit/panel';
import type { ToolWidget } from './toolWidget';

type G = Game & Record<string, any>;
const B = (import.meta.env.BASE_URL ?? '/') + 'ui/ind/';
const H10 = (n: string) => `url("${B}v11/${n}.png")`;
const MECH = (n: string) => `url("${B}mech/${n}.png")`;
const TOOTH = 12;                                     // one tooth of every gear, rack, chain and belt (CSS px)
/** a gear sheet's frame size in CSS px (tools/blender/ui/mech.py at 1 px a CSS px, pixel style) */
const GPX: Record<string, number> = { gear10: 51, gear16: 74, gear24: 105, ratchet12: 59, pulley: 39 };
const SOCK = 8, CELL = 64, GAP = 8, RW = 612, RH = 104;
const sockX = (i: number) => RW / 2 - (SOCK * CELL + (SOCK - 1) * GAP) / 2 + CELL / 2 + i * (CELL + GAP);
const SOCK_Y = 42;
const ICON: Partial<Record<ToolId, string>> = {};
const iconOf = (t: ToolId) => ICON[t] ?? 'tool:' + t;

let css = false;
function installCss() {
  if (css) return; css = true;
  const s = document.createElement('style'); s.textContent = `
.mc-gear { position: absolute; background-repeat: no-repeat; pointer-events: none; transform: translate(-50%, -50%); image-rendering: pixelated; }
.r10, .r10 *, .t10, .t10 *, .w10 *, .d10-rat * { image-rendering: pixelated; }
.r10 { position: relative; width: ${RW}px; height: ${RH}px; flex: none; align-self: flex-end; background: ${H10('rack')} 0 0 / ${RW}px ${RH}px no-repeat; pointer-events: auto; filter: drop-shadow(0 3px 0 rgba(5,6,8,.55)); }
.r10-belt { position: absolute; left: 16px; right: -40px; top: -10px; height: 8px; background: ${MECH('belt')} 0 0 / 24px 8px repeat-x; pointer-events: none; z-index: 1; }
.r10-s { position: absolute; width: 50px; height: 50px; top: ${SOCK_Y - 25}px; margin-left: -25px; cursor: pointer; border: 0; padding: 0; background: none; transition: translate .08s; }
.r10-s:hover { translate: 0 -1px; } .r10-s:active { translate: 0 1px; }
.r10-s canvas { position: absolute; left: -7px; top: -7px; width: 64px; height: 64px; image-rendering: pixelated; filter: drop-shadow(1px 2px 0 rgba(0,0,0,.6)); transition: transform .12s cubic-bezier(.2,.9,.3,1.6); }
.r10-s:hover canvas { transform: scale(1.07) rotate(-3deg); }
.r10-s.lock canvas { filter: grayscale(1) brightness(.35); }
.r10-s.lock::after { content: ''; position: absolute; left: -3px; top: 7px; width: 56px; height: 36px; background: ${H10('rack_lock')} 0 0 / 56px 36px no-repeat; }
.r10-s.act canvas { filter: drop-shadow(0 0 6px rgba(255,170,60,.85)) drop-shadow(1px 2px 0 rgba(0,0,0,.6)); }
.r10-bar { position: absolute; top: 83px; height: 6px; width: 34px; margin-left: -7px; border-radius: 1px; background: linear-gradient(#8fd27a, #3f8a3a); box-shadow: 0 0 4px rgba(120,220,100,.35); transform-origin: 0 50%; pointer-events: none; }
.r10-bar.low { background: linear-gradient(#f0b25a, #a8621e); box-shadow: 0 0 4px rgba(240,160,60,.35); }
.r10-col { position: absolute; top: ${SOCK_Y - 33}px; width: 66px; height: 66px; margin-left: -33px; background: ${H10('rack_sel')} 0 0 / 66px 66px no-repeat; pointer-events: none; z-index: 2; }
.r10-strap { position: absolute; top: -12px; width: 6px; height: 24px; margin-left: -3px; background: linear-gradient(90deg, #4a4f52, #9a9e9d 40%, #4a4f52); box-shadow: 0 0 0 1px #08090a; z-index: 3; pointer-events: none; }
.r10-lab { position: absolute; top: -30px; padding: 1px 6px; background: linear-gradient(#2a2d2e, #17191a); box-shadow: 0 0 0 1px #050606, inset 0 1px 0 rgba(255,255,255,.12); border-radius: 2px; z-index: 5; font: 700 13px/16px 'IND Stencil', 'OW Text', monospace; color: #f2c862; letter-spacing: .12em; white-space: nowrap; text-shadow: 0 1px 0 #000; pointer-events: none; }
.t10 { position: relative; width: 120px; height: 104px; flex: none; align-self: flex-end; background: ${H10('throttle')} 0 0 / 120px 104px no-repeat; pointer-events: auto; cursor: grab; filter: drop-shadow(0 3px 0 rgba(5,6,8,.55)); }
.t10-lever { position: absolute; left: 48px; top: 18px; width: 24px; height: 144px; background: ${H10('lever')} 0 0 / 24px 144px no-repeat; transform-origin: 50% 50%; transition: transform .16s cubic-bezier(.3,1.6,.5,1); pointer-events: none; z-index: 2; }
.t10.drag { cursor: grabbing; } .t10.drag .t10-lever { transition: none; }
.t10-train { position: absolute; left: 96px; top: 14px; width: 120px; height: 80px; pointer-events: none; z-index: 1; }
.o10 { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); background: no-repeat 0 0 / 100% 100%; pointer-events: none; z-index: 6; }
.o10-g { width: 110px; height: 110px; background-image: ${H10('oct_globe')}; }
.o10-m { background-image: ${H10('oct_map')}; }
.o10-on.ind-fr::after, .o10-on > .k7-skin, .o10-on::before { display: none !important; }
.o10-on .h7-mini-cv, .c8-globe.o10-on > canvas { clip-path: circle(50%); }
.w10 { position: fixed; left: 50%; top: 50%; width: 352px; height: 352px; margin: -176px 0 0 -176px; z-index: 60; pointer-events: none; opacity: 0; transform: scale(.85); transition: opacity .12s, transform .16s cubic-bezier(.2,.9,.3,1.4); }
.w10.on { opacity: 1; transform: none; }
.w10-drum { position: absolute; inset: 0; background: ${H10('revolver')} 0 0 / 352px 352px no-repeat; transition: transform .14s cubic-bezier(.3,1.5,.5,1); filter: drop-shadow(0 8px 10px rgba(0,0,0,.55)); }
.w10-ch { position: absolute; width: 64px; height: 64px; margin: -32px 0 0 -32px; transition: transform .14s cubic-bezier(.3,1.5,.5,1); }
.w10-ch canvas { width: 64px; height: 64px; display: block; image-rendering: pixelated; }
.w10-ch.lock canvas { filter: grayscale(1) brightness(.3); }
.w10-fr { position: absolute; left: 56px; top: -40px; width: 240px; height: 64px; background: ${H10('revolver_frame')} 0 0 / 240px 64px no-repeat; }
.w10-name { position: absolute; left: 30px; right: 30px; top: 13px; height: 24px; display: grid; place-items: center; font: 700 18px/24px 'IND Stencil', 'OW Text', monospace; color: #ffd27a; letter-spacing: .12em; text-shadow: 0 1px 0 #000, 0 0 6px rgba(255,170,60,.45); }
.d10-rat { position: absolute; right: -86px; top: 10px; width: 84px; height: 70px; pointer-events: none; }
.d10-num { position: absolute; left: 0; top: 50px; width: 70px; text-align: center; font: 15px/18px 'IND Plate', 'OW Num', monospace; color: #e8e0c4; letter-spacing: 2px; }
`; document.head.append(s);
}

/** a gear (or ratchet / pulley) sprite sheet of 8 frames turning through one tooth */
export class Gear {
  readonly el = document.createElement('i'); private f = -1; readonly px: number;
  constructor(parent: HTMLElement, readonly n: number, x: number, y: number, sheet = 'gear' + n) {
    this.px = GPX[sheet] ?? 51;
    this.el.className = 'mc-gear';
    Object.assign(this.el.style, { left: x + 'px', top: y + 'px', width: this.px + 'px', height: this.px + 'px', backgroundImage: MECH(sheet), backgroundSize: `${this.px * 8}px ${this.px}px` });
    parent.append(this.el); this.set(0);
  }
  /** turned `s` teeth counter-clockwise */
  set(s: number) { const f = ((Math.floor(s * 8) % 8) + 8) % 8; if (f === this.f) return; this.f = f; this.el.style.backgroundPosition = `${-f * this.px}px 0`; }
}

// ------------------------------------------------------------------ the tool rack
export class ToolRack {
  readonly el = document.createElement('div');
  private socks: HTMLButtonElement[] = []; private bars: HTMLElement[] = []; private keys: string[] = [];
  private col: HTMLElement; private strap: HTMLElement; private pin: Gear; private lab: HTMLElement; private belt: HTMLElement;
  private x = sockX(0); private xGoal = sockX(0);
  constructor(private g: G, private tool: ToolWidget | null) {
    installCss();
    const el = this.el; el.className = 'r10';
    // the collar rides a toothed belt (driven from the clock tower's motor pulley, round an idler at the rack's left end)
    this.belt = document.createElement('i'); this.belt.className = 'r10-belt'; el.append(this.belt);
    for (let i = 0; i < SOCK; i++) {
      const b = document.createElement('button'); b.className = 'r10-s'; b.style.left = sockX(i) + 'px'; b.setAttribute('aria-label', 'tool slot ' + (i + 1));
      b.addEventListener('click', () => this.click(i));
      bindTip(b, () => this.tip(i));
      const bar = document.createElement('i'); bar.className = 'r10-bar'; bar.style.left = sockX(i) + 'px';
      el.append(b, bar); this.socks.push(b); this.bars.push(bar); this.keys.push('');
    }
    this.col = document.createElement('i'); this.col.className = 'r10-col';
    this.strap = document.createElement('i'); this.strap.className = 'r10-strap';
    this.lab = document.createElement('div'); this.lab.className = 'r10-lab';
    el.append(this.col, this.strap, this.lab);
    this.pin = new Gear(el, 0, 16, -6, 'pulley'); // the idler: one pulley period (a fifth of a turn) is 19 px of belt
    this.pin.el.style.zIndex = '2';
    this.place();
  }
  private slots(): { tool: ToolId | null; level: number; cd: number }[] { return this.g.colony?.slots?.slots ?? []; }
  get focus() { return this.tool?.focus ?? 0; }
  private tip(i: number) {
    const s = this.slots()[i]; if (!s) return null;
    if (s.level <= 0) return { title: 'SLOT ' + (i + 1) + ' · LOCKED', desc: 'Fit this socket at the arsenal (G) to carry one more tool.' };
    if (!s.tool) return { title: 'SLOT ' + (i + 1) + ' · EMPTY', desc: 'Assign a tool to it in the arsenal (G).' };
    const d = TOOLS[s.tool], ch = d.cd > 0 ? 1 - s.cd / d.cd : 1;
    return { title: d.name.toUpperCase(), sub: 'SLOT ' + (i + 1) + ' · MK ' + s.level, desc: d.desc, rows: [['CHARGE', Math.round(ch * 100) + ' %'], ['DRAW', d.kw + ' kW'], ['KEY', String(i + 1)]] as [string, string][] };
  }
  click(i: number) {
    const s = this.slots()[i]; if (!s || s.level <= 0 || !s.tool) { uiSfx('error', 0.4); return; }
    if (i === this.focus) { this.tool?.use(); return; }
    this.select(i);
  }
  /** the belt's travel (CSS px), for the tower's motor pulley */
  onMove: ((x: number) => void) | null = null;
  select(i: number) {
    const s = this.slots()[i]; if (!s || s.level <= 0 || !s.tool || !this.tool) return;
    if (i === this.tool.focus) return;
    this.tool.focus = i; const c = this.g.colony; if (c && c.slots.active >= 0 && c.slots.active !== i) c.release?.();
    this.xGoal = sockX(i); uiSfx('ratchet', 0.5, 0.95 + Math.random() * 0.1);
  }
  private place() {
    this.col.style.left = this.x + 'px'; this.strap.style.left = this.x + 'px';
    this.lab.style.left = this.x + 26 + 'px'; this.belt.style.backgroundPositionX = Math.round(this.x) + 'px'; this.pin.set(-this.x / 19);
    this.onMove?.(this.x);
  }
  update(dt: number) {
    const ss = this.slots(), act = this.g.colony?.slots?.active ?? -1;
    for (let i = 0; i < SOCK; i++) {
      const s = ss[i], b = this.socks[i];
      const key = s ? `${s.tool}|${s.level}` : 'none';
      if (key !== this.keys[i]) {
        this.keys[i] = key; b.replaceChildren();
        if (s?.tool) { const cv = pxCanvas(iconOf(s.tool), Math.round(64 * Math.max(1, Math.round(devicePixelRatio || 1)))); if (cv) b.append(cv); }
        b.classList.toggle('lock', !s || s.level <= 0);
      }
      b.classList.toggle('act', act === i);
      const d = s?.tool ? TOOLS[s.tool] : null, ch = d && d.cd > 0 ? Math.max(0, Math.min(1, 1 - s!.cd / d.cd)) : s?.tool ? 1 : 0;
      this.bars[i].style.transform = `scaleX(${ch})`; this.bars[i].classList.toggle('low', ch < 1);
    }
    const f = this.focus; if (Math.abs(sockX(f) - this.xGoal) > 1) this.xGoal = sockX(f);
    if (Math.abs(this.xGoal - this.x) > 0.3) { this.x += (this.xGoal - this.x) * Math.min(1, dt * 14); if (Math.abs(this.xGoal - this.x) < 0.3) { this.x = this.xGoal; uiSfx('clunk', 0.25, 1.3); } this.place(); }
    const t = ss[f]?.tool; const n = t ? TOOLS[t].name.toUpperCase() : ''; if (this.lab.textContent !== n) this.lab.textContent = n;
  }
}

// ------------------------------------------------------------------ the clock throttle and its gear train
const NOTCH = [-45, -15, 15, 45];
export class Throttle {
  readonly el = document.createElement('div'); private lever = document.createElement('i');
  private big: Gear; private small: Gear; private s = 0; private shown = -1;
  constructor(private g: G, train?: HTMLElement) {
    installCss();
    const el = this.el; el.className = 't10'; this.lever.className = 't10-lever'; el.append(this.lever);
    // the clock's train: a 16-tooth gear on the gate's output shaft meshing a 10-tooth one (in the tower's window when
    // the HUD gives one, else on the housing's right edge)
    const tr = train ?? document.createElement('div'); if (!train) { tr.className = 't10-train'; el.append(tr); }
    const cd = (16 + 10) * TOOTH / (2 * Math.PI), cx = train ? 68 - cd / 2 + 8 : 24, cy = train ? 38 : 40;
    this.big = new Gear(tr, 16, cx, cy); this.small = new Gear(tr, 10, cx + cd, cy);
    bindTip(el, () => ({ title: 'CLOCK THROTTLE', desc: 'Drag the lever to a notch, click a notch or scroll: STOP pauses, 1 2 3 run the settlement faster. The gear train turns at the clock\'s speed.', rows: [['KEYS', 'SPACE · + / -']] }));
    let drag = false;
    const pick = (e: PointerEvent) => {
      const r = el.getBoundingClientRect(), z = r.width / 120, px = (e.clientX - r.left) / z - 60, py = (e.clientY - r.top) / z - 90;
      const a = Math.atan2(px, -py) * 180 / Math.PI;
      let best = 0; for (let i = 1; i < 4; i++) if (Math.abs(NOTCH[i] - a) < Math.abs(NOTCH[best] - a)) best = i;
      return best;
    };
    el.addEventListener('pointerdown', (e) => { drag = true; el.classList.add('drag'); el.setPointerCapture(e.pointerId); this.set(pick(e)); });
    el.addEventListener('pointermove', (e) => { if (drag) this.set(pick(e)); });
    el.addEventListener('pointerup', () => { drag = false; el.classList.remove('drag'); });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.set(Math.max(0, Math.min(3, this.cur() + (e.deltaY < 0 ? 1 : -1)))); }, { passive: false });
  }
  private cur() { return this.g.paused ? 0 : Math.max(1, Math.min(3, this.g.speed ?? 1)); }
  set(i: number) {
    if (i === this.cur()) return;
    const c = this.g.colony;
    if (i === 0) { if (c) { if (!this.g.paused) c.togglePause(); } else this.g.paused = true; }
    else if (c) { if (this.g.paused) c.togglePause(); c.setSpeed(i); } else { this.g.speed = i; this.g.paused = false; }
    uiSfx('clunk', 0.45, 1.1); uiSfx('ratchet', 0.3, 1.2);
  }
  update(dt: number) {
    const i = this.cur();
    if (i !== this.shown) { this.shown = i; this.lever.style.transform = `rotate(${NOTCH[i]}deg)`; }
    // the train turns at the clock's speed (about a tooth a second at 1x)
    this.s += dt * 1.6 * i;
    this.big.set(this.s); this.small.set(-this.s + 0.5); // in mesh: the small gear sits at theta = 0 from the big one, c = 10 * 0.5 - 0.5 = 0.5 (mod 1)
  }
}

// ------------------------------------------------------------------ the tool wheel (hold R)
export class ToolWheel {
  readonly el = document.createElement('div'); private drum = document.createElement('div'); private name = document.createElement('div');
  private chs: HTMLElement[] = []; private open = false; private at = 0; private turn = 0;
  constructor(private g: G, private rack: ToolRack) {
    installCss();
    const el = this.el; el.className = 'w10';
    this.drum.className = 'w10-drum'; el.append(this.drum);
    for (let i = 0; i < SOCK; i++) {
      const c = document.createElement('div'); c.className = 'w10-ch';
      const a = -Math.PI / 2 + i * Math.PI / 4; c.style.left = 176 + Math.cos(a) * 110 + 'px'; c.style.top = 176 + Math.sin(a) * 110 + 'px';
      this.drum.append(c); this.chs.push(c);
    }
    const fr = document.createElement('div'); fr.className = 'w10-fr'; this.name.className = 'w10-name'; fr.append(this.name); el.append(fr);
    document.body.append(el);
    addEventListener('keyup', (e) => { if (this.open && (e.key === 'r' || e.key === 'R')) this.close(true); });
    addEventListener('pointermove', (e) => { if (!this.open) return; const dx = e.clientX - innerWidth / 2, dy = e.clientY - innerHeight / 2; if (dx * dx + dy * dy < 900) return; const a = Math.atan2(dy, dx) + Math.PI / 2; this.point(Math.round(((a / (Math.PI / 4)) % 8 + 8) % 8)); });
    addEventListener('wheel', (e) => { if (this.open) this.point((this.at + (e.deltaY > 0 ? 1 : 7)) % 8); }, { passive: true });
  }
  get isOpen() { return this.open; }
  show() {
    if (this.open) return; this.open = true;
    const ss = this.g.colony?.slots?.slots ?? [];
    this.chs.forEach((c, i) => { c.replaceChildren(); const s = ss[i]; c.classList.toggle('lock', !s || s.level <= 0 || !s.tool); if (s?.tool) { const cv = pxCanvas(iconOf(s.tool), Math.round(64 * Math.min(3, devicePixelRatio || 1))); if (cv) c.append(cv); } });
    this.at = this.rack.focus; this.turn = -this.at * 45; this.apply(); this.el.classList.add('on'); uiSfx('metalClose', 0.4);
  }
  private point(i: number) {
    if (i === this.at) return;
    let d = i - this.at; if (d > 4) d -= 8; if (d < -4) d += 8;
    this.at = i; this.turn -= d * 45; this.apply();
    for (let k = 0; k < Math.abs(d); k++) setTimeout(() => uiSfx('ratchet', 0.45, 1 + k * 0.05), k * 45);
  }
  private apply() {
    this.drum.style.transform = `rotate(${this.turn}deg)`;
    this.chs.forEach((c) => { c.style.transform = `rotate(${-this.turn}deg)`; });
    const s = (this.g.colony?.slots?.slots ?? [])[this.at];
    this.name.textContent = s?.tool ? TOOLS[s.tool as ToolId].name.toUpperCase() : s && s.level > 0 ? 'EMPTY' : 'LOCKED';
  }
  close(take: boolean) {
    if (!this.open) return; this.open = false; this.el.classList.remove('on');
    if (take) this.rack.select(this.at);
  }
}

// ------------------------------------------------------------------ the dock's order ratchet and counter
export class OrderRatchet {
  readonly el = document.createElement('div'); private wheel: Gear; private pawl = document.createElement('i'); private num = document.createElement('div');
  private s = 0; private n = 0;
  constructor(host: HTMLElement) {
    installCss();
    this.el.className = 'd10-rat';
    this.wheel = new Gear(this.el, 12, 30, 26, 'ratchet12');
    Object.assign(this.pawl.style, { position: 'absolute', left: '44px', top: '-2px', width: '32px', height: '16px', background: `${MECH('pawl')} 0 0 / 32px 16px no-repeat`, transformOrigin: '50% 50%', transform: 'rotate(150deg)', transition: 'transform .07s' });
    const cnt = document.createElement('i'); cnt.className = 'd10-cnt'; Object.assign(cnt.style, { position: 'absolute', left: '0', top: '46px', width: '77px', height: '38px', background: `${MECH('counter')} 0 0 / 77px 38px no-repeat` });
    this.num.className = 'd10-num';
    this.el.append(this.pawl, cnt, this.num);
    host.append(this.el);
    host.addEventListener('pointerdown', (e) => { if ((e.target as HTMLElement).closest('.d8-bay')) this.trip(); }, true);
    this.show();
  }
  private show() { this.num.textContent = String(this.n % 1000).padStart(3, '0'); }
  trip() {
    this.pawl.style.transform = 'rotate(132deg)';
    setTimeout(() => { this.pawl.style.transform = 'rotate(150deg)'; }, 90);
    const s0 = this.s, t0 = performance.now();
    const step = () => { const k = Math.min(1, (performance.now() - t0) / 110); this.wheel.set(-(s0 + k)); if (k < 1) requestAnimationFrame(step); };
    this.s += 1; requestAnimationFrame(step);
    this.n++; this.show(); uiSfx('ratchet', 0.4, 1.05);
  }
}

// ------------------------------------------------------------------ octagon bezels on the globe and the survey window
/** the globe's and the survey window's wells in octagonal bezels (brass ring, compass plates on the map), their
 *  pictures cut round to the ring; tries until both exist (the corner and the minimap build after the HUD) */
export function fitBezels(): boolean {
  installCss();
  let done = 0;
  const gl = document.querySelector('.c8-globe') as HTMLElement | null;
  if (gl) { if (!gl.querySelector('.o10')) { const o = document.createElement('i'); o.className = 'o10 o10-g'; gl.append(o); gl.classList.add('o10-on'); } done++; }
  const mw = document.querySelector('.m8-well') as HTMLElement | null, cv = mw?.querySelector('.h7-mini-cv') as HTMLCanvasElement | null;
  if (mw && cv && cv.clientWidth > 0) {
    let o = mw.querySelector('.o10') as HTMLElement | null;
    if (!o) { o = document.createElement('i'); o.className = 'o10 o10-m'; mw.append(o); mw.classList.add('o10-on'); }
    const w = Math.round(cv.clientWidth * 224 / 180) + 'px'; if (o.style.width !== w) { o.style.width = o.style.height = w; }
    done++;
  }
  return done === 2;
}
