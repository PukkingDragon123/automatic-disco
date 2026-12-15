// The title's controls in the make of its console (V9 4.2), painted by the kit's industrial painter (kit/ind2d.ts)
// from the Blender plate kit, at the drawing resolution, the words laid over them in the stencil face.
//   mkey(label, fn, o)   a push key: an aluminium, safety-yellow or red painted cap in a dark bezel, a glass lamp on
//                        the left (lit when on), a hazard strip along its foot for the big ones. Same API as the kit's
//                        pkey (setOn, setDisabled), so a panel swaps one for the other.
//   mslider(get, o)      a slider: an LED channel sunk in a charcoal plate, a safety-yellow knob riding it, the value
//                        after it
import { DPR, onUiZoom, uiFont } from './pview';
import { uiSfx, type UiSfx } from '../kit/sound';
import type { PKey } from '../kit/panel';
import { paintKey, keyInk, indReady, indLoaded, paintTrack, paintSliderKnob } from '../kit/ind2d';
import type { Tone, KeyState } from '../kit/machine';

type KitTone = string;
type Face = 'steel' | 'amber' | 'red';
type Lamp = 'green' | 'amber' | 'red';
const LAMP: Record<Lamp, number> = { green: 0x4cff78, amber: 0xffb030, red: 0xff4a30 };
const CAPT: Record<Face, Tone> = { steel: 'cream', amber: 'yellow', red: 'red' };
const faceOf = (t?: KitTone): Face => (t === 'yellow' || t === 'amber' || t === 'brass' ? 'amber' : t === 'red' ? 'red' : 'steel');
const lampOf = (l: unknown): Lamp | null => (l === false ? null : l === 'red' ? 'red' : l === 'amber' || l === 'yellow' ? 'amber' : 'green');

const KPAD = 6;

// ------------------------------------------------------------------ measuring the text face (OW Text)
let mctx: CanvasRenderingContext2D | null = null;
function textW(t: string, px: number): number {
  mctx ??= document.createElement('canvas').getContext('2d');
  if (!mctx) return t.length * px * 0.62;
  mctx.font = px >= 27 ? `${Math.round(px * 27 / 32)}px 'OW Sub'` : `${Math.round(px * 18 / 16)}px 'OW Text'`; return mctx.measureText(t).width;
}

// ------------------------------------------------------------------ mkey
export interface MKeyOpts { w?: number; h?: number; tone?: KitTone; lamp?: unknown; hazard?: boolean; sound?: UiSfx; icon?: HTMLCanvasElement }
export function mkey(label: string, fn: () => void, o: MKeyOpts = {}): PKey {
  installCss();
  const face = faceOf(o.tone), lamp = lampOf(o.lamp), hazard = !!o.hazard;
  const b = document.createElement('button') as PKey; b.type = 'button'; b.className = 'mk mk-' + face;
  const cv = document.createElement('canvas'); cv.className = 'mk-cv';
  const leg = document.createElement('span'); leg.className = 'mk-t k7-t16'; leg.textContent = label;
  if (o.icon) { o.icon.classList.add('mk-ic'); leg.prepend(o.icon); }
  const sheen = document.createElement('i'); sheen.className = 'mk-sh';
  b.append(cv, sheen, leg);
  // the LED's light on the face around it (a rendered LED has no bloom): lit when the key is on, a breath when hot
  if (lamp) { const gl = document.createElement('i'); gl.className = 'mk-gl'; gl.style.setProperty('--lc', '#' + LAMP[lamp].toString(16).padStart(6, '0')); b.append(gl); }
  let w = 0, h = 0, down = false, on = false, dis = false, hot = false;
  // the size: what was asked, grown with the text when the title draws it bigger to stay crisp
  const layout = () => {
    const F = uiFont(), lw = textW(leg.textContent || label, F.f16) + (o.icon ? 26 : 0);
    const side = (lamp ? 30 : 14) + (hazard ? 28 : 14);
    w = Math.round(Math.max((o.w ?? 0) * F.k, lw + side, 56));
    h = Math.round(Math.max(o.h ?? 34, F.l16 + 14));
    b.style.width = w + 'px'; b.style.height = h + 'px';
    const k = DPR();
    cv.width = Math.round((w + KPAD * 2) * k); cv.height = Math.round((h + KPAD * 2) * k);
    cv.style.left = cv.style.top = -KPAD + 'px'; cv.style.width = w + KPAD * 2 + 'px'; cv.style.height = h + KPAD * 2 + 'px';
    const gl = b.querySelector<HTMLElement>('.mk-gl'); if (gl) gl.style.top = Math.round(h / 2) + 'px';
    leg.style.left = 3 + (lamp ? 24 : 6) + 'px'; leg.style.right = 3 + (hazard ? 22 : 6) + 'px';
    sheen.style.left = sheen.style.top = '4px'; sheen.style.width = w - 8 + 'px'; sheen.style.height = h - 8 + 'px';
  };
  const st = () => (dis ? 4 : down ? 2 : on ? 3 : hot ? 1 : 0);
  const draw = () => {
    // V9 4.2: the industrial push key (kit/ind2d.ts): an aluminium, safety-yellow or red cap in a dark bezel, its lamp
    const s = st(), k = cv.width / (w + KPAD * 2), c = cv.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    paintKey(c, { w, h, tone: CAPT[face], lamp: lamp ?? false, hazard }, s as KeyState, KPAD, k, lamp ? { x: 15, y: h / 2, r: 4.6 } : undefined);
    b.classList.toggle('dis', dis); b.classList.toggle('on', on && !dis); b.classList.toggle('down', down);
  };
  b.dataset.ink = keyInk(CAPT[face]);
  layout(); draw(); if (!indLoaded()) void indReady().then(draw);
  // another UI step: re-measure and redraw at the new resolution
  // (a key no longer on the page lets go)
  const unzoom: () => void = onUiZoom(() => { if (!b.isConnected) { unzoom(); return; } layout(); draw(); });
  b.addEventListener('pointerenter', () => { hot = true; b.classList.add('hot'); if (!dis) uiSfx('hover', 0.3); draw(); });
  b.addEventListener('pointerleave', () => { hot = false; down = false; b.classList.remove('hot'); draw(); });
  b.addEventListener('pointerdown', (e) => { if (e.button > 0 || dis) return; down = true; uiSfx(o.sound ?? 'click', 0.5); draw(); });
  b.addEventListener('pointerup', () => { down = false; draw(); });
  b.addEventListener('click', () => { if (!dis) fn(); });
  b.setOn = (v) => { if (v === on) return; on = v; draw(); };
  b.setDisabled = (d) => { dis = d; b.disabled = d; draw(); };
  return b;
}
/** set a key's words (a rebinding key shows PRESS while it listens) */
export function mkeyText(k: HTMLElement, t: string) { const e = k.querySelector('.mk-t'); if (e) e.textContent = t; }

// ------------------------------------------------------------------ mslider
const SPAD = 6;
export interface MSlider { el: HTMLDivElement; hit: HTMLElement; set(frac: number, value?: string): void }
const LED: Record<string, [string, string]> = { amber: ['#ffb02a', '#3a2606'], teal: ['#40f0e0', '#08302e'], green: ['#5cff7a', '#0c3014'] };
export function mslider(frac: number, o: { w?: number; segs?: number; col?: 'amber' | 'teal' | 'green'; value?: string } = {}): MSlider {
  installCss();
  const W = o.w ?? 300, H = 28, segs = o.segs ?? 25, KW = 16, KH = 34;
  const el = document.createElement('div'); el.className = 'ms';
  const tr = document.createElement('div'); tr.className = 'ms-tr'; tr.style.width = W + 'px'; tr.style.height = H + 'px';
  const base = document.createElement('canvas'), leds = document.createElement('canvas'), knob = document.createElement('canvas');
  base.className = 'ms-cv'; leds.className = 'ms-led'; knob.className = 'ms-kn';
  const num = document.createElement('span'); num.className = 'ms-v k7-t16'; if (o.value !== undefined) num.textContent = o.value;
  tr.append(base, leds, knob); el.append(tr, num);
  // the channel's inside, css px
  const cx0 = 9, cy0 = 8, cw = W - 18, ch = H - 16;
  let cur = frac;
  const paintBase = () => {
    const k = DPR();
    base.width = Math.round((W + SPAD * 2) * k); base.height = Math.round((H + SPAD * 2) * k);
    base.style.left = base.style.top = -SPAD + 'px'; base.style.width = W + SPAD * 2 + 'px'; base.style.height = H + SPAD * 2 + 'px';
    const c = base.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, base.width, base.height); paintTrack(c, W, H, SPAD, k);
    knob.width = Math.round((KW + SPAD * 2) * k); knob.height = Math.round((KH + SPAD * 2) * k);
    knob.style.width = KW + SPAD * 2 + 'px'; knob.style.height = KH + SPAD * 2 + 'px';
    const kc = knob.getContext('2d')!; kc.setTransform(1, 0, 0, 1, 0, 0); kc.clearRect(0, 0, knob.width, knob.height); paintSliderKnob(kc, KW, KH, SPAD, k);
    leds.width = Math.round(cw * k); leds.height = Math.round(ch * k);
    leds.style.left = cx0 + 'px'; leds.style.top = cy0 + 'px'; leds.style.width = cw + 'px'; leds.style.height = ch + 'px';
  };
  const paint = (f: number) => {
    f = Math.max(0, Math.min(1, f));
    const k = DPR(), c = leds.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, leds.width, leds.height); c.setTransform(k, 0, 0, k, 0, 0);
    const [on, off] = LED[o.col ?? 'amber'];
    const gap = 2, sw = (cw - 4 - gap * (segs - 1)) / segs, lit = Math.round(f * segs);
    for (let i = 0; i < segs; i++) {
      const x = 2 + i * (sw + gap), isOn = i < lit;
      c.fillStyle = isOn ? on : off; c.fillRect(x, 2, sw, ch - 4);
      if (isOn) { c.fillStyle = 'rgba(255,255,240,.5)'; c.fillRect(x, 2, sw, 1.5); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x, ch - 4, sw, 2); }
    }
    // glass glare across the channel
    c.fillStyle = 'rgba(190,220,255,.08)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(cw * 0.4, 0); c.lineTo(cw * 0.28, ch); c.lineTo(0, ch); c.fill();
    knob.style.left = Math.round(cx0 + f * cw - KW / 2 - SPAD) + 'px'; knob.style.top = Math.round((H - KH) / 2 - SPAD) + 'px';
  };
  paintBase(); paint(frac); if (!indLoaded()) void indReady().then(() => { paintBase(); paint(cur); });
  const unzoom: () => void = onUiZoom(() => { if (!el.isConnected) { unzoom(); return; } paintBase(); paint(cur); });
  return {
    el, hit: tr,
    set(f, v) { if (f !== cur) { cur = f; paint(f); } if (v !== undefined) num.textContent = v; },
  };
}

// ------------------------------------------------------------------ css
let css = false;
function installCss() {
  if (css) return; css = true;
  const s = document.createElement('style'); s.textContent = `
.mk { position: relative; display: inline-block; flex: none; padding: 0; margin: 0; border: 0; background: none; cursor: pointer; outline: none; isolation: isolate; -webkit-tap-highlight-color: transparent; vertical-align: middle; }
.mk-cv { position: absolute; z-index: -1; pointer-events: none; }
.mk-t.k7-t16 { position: absolute; top: 0; bottom: 0; display: flex; align-items: center; justify-content: center; gap: 6px; color: #efe6cc; pointer-events: none; overflow: hidden; transition: transform .06s; }
.mk .mk-t.k7-t16 { font-family: 'IND Stencil', monospace; font-size: 15px; letter-spacing: .1em; text-transform: uppercase; color: #1b1a16; text-shadow: 0 1px 0 rgba(255,250,230,.35); -webkit-font-smoothing: antialiased; }
.mk[data-ink=light] .mk-t.k7-t16 { color: #fff1dc; text-shadow: 0 1px 0 rgba(0,0,0,.75); }
.mk-gl { position: absolute; left: 15px; width: 0; height: 0; pointer-events: none; opacity: 0; transition: opacity .18s; }
.mk-gl::before { content: ''; position: absolute; left: -15px; top: -15px; width: 30px; height: 30px; border-radius: 50%; background: radial-gradient(circle, color-mix(in srgb, var(--lc) 85%, white) 0 3px, color-mix(in srgb, var(--lc) 55%, transparent) 4px, transparent 70%); mix-blend-mode: screen; }
.mk.on .mk-gl { opacity: 1; }
.mk.hot:not(.on):not(.dis) .mk-gl { opacity: .35; }
.mk.dis { cursor: default; }
.mk.dis .mk-t.k7-t16 { color: #5a5444; text-shadow: none; }
.mk.down .mk-t { transform: translateY(1px); }
.mk-ic { image-rendering: auto; }
/* the glass sheen: one sweep across the face when the key is hot or picked by the pad */
.mk-sh { position: absolute; pointer-events: none; overflow: hidden; border-radius: 3px; opacity: 0; mix-blend-mode: screen; }
.mk-sh::before { content: ''; position: absolute; top: 0; bottom: 0; width: 60%; left: -70%; background: linear-gradient(100deg, rgba(255,250,235,0) 0%, rgba(255,250,235,.0) 30%, rgba(255,248,226,.42) 48%, rgba(255,255,255,.14) 54%, rgba(255,250,235,0) 70%); }
.mk.hot:not(.dis) .mk-sh, .mk.tt-pf .mk-sh { opacity: 1; }
.mk.hot:not(.dis) .mk-sh::before, .mk.tt-pf .mk-sh::before { animation: mk-sheen 1.1s cubic-bezier(.3,.6,.3,1) 1; animation-fill-mode: forwards; }
@keyframes mk-sheen { from { left: -70%; } to { left: 120%; } }
.mk.tt-pf { outline: none !important; box-shadow: none !important; }
.mk.tt-pf .mk-cv { filter: drop-shadow(0 0 2px #ffc860) drop-shadow(0 0 7px rgba(255,190,80,.5)); }
.ms { display: inline-flex; align-items: center; gap: 12px; }
.ms-tr { position: relative; cursor: ew-resize; flex: none; }
.ms-cv, .ms-led, .ms-kn { position: absolute; pointer-events: none; }
.ms-v.k7-t16 { min-width: calc(56px * var(--fk, 1)); color: #9fd0d8; }
`; document.head.append(s);
}
