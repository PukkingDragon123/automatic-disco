// The title's controls in the make of its nav console (MENU v8; polish 5: drawn from the Blender V1 parts,
// kit/v1parts.ts, tools/blender/ui_v1/parts.py), with the words laid over them in Alagard.
//   mkey(label, fn, o)   a push key: a brushed-steel bevel round an anodised face (steel / amber / red) per state (idle,
//                        hot, down, on, off), an LED in a brass ring on the left, a light strip along its foot (dim;
//                        cool when hot; amber when held or on), rivets, a hazard plate on the right for the big ones;
//                        a glass sheen sweeps it when hot. Same API as the kit's pkey (setOn, setDisabled).
//   mslider(get, o)      a slider: a recessed channel with LED segments behind a lip, a machined thumb riding it
//                        (normal, hover, pressed), a small drive gear at the channel's end that turns only while the
//                        value moves, the value in Alagard after it
import { v1Ok, v1Ready, v1Nine, v1At, v1Sprite, v1Gear } from '../kit/v1parts';
import { DPR, onUiZoom, uiFont } from './pview';
import { uiSfx, type UiSfx } from '../kit/sound';
import type { PKey } from '../kit/panel';

type KitTone = string;
type Face = 'steel' | 'amber' | 'red';
type Lamp = 'green' | 'amber' | 'red';
const faceOf = (t?: KitTone): Face => (t === 'yellow' || t === 'amber' || t === 'brass' ? 'amber' : t === 'red' ? 'red' : 'steel');
const lampOf = (l: unknown): Lamp | null => (l === false ? null : l === 'red' ? 'red' : l === 'amber' || l === 'yellow' ? 'amber' : 'green');

// ------------------------------------------------------------------ the key, drawn from the Blender V1 parts (polish 5)
const KPAD = 6;
// states: 0 idle, 1 hot, 2 down, 3 on, 4 off (disabled)
function drawKey(c: CanvasRenderingContext2D, w: number, h: number, face: Face, lamp: Lamp | null, hazard: boolean, f: number, k: number) {
  c.save(); c.imageSmoothingEnabled = false; c.setTransform(k, 0, 0, k, 0, 0); c.translate(KPAD, KPAD);
  // the brushed bevel, then the anodised face (hot lifts it, down sinks and darkens it, on warms it, off greys it)
  v1Nine(c, 'mbev', -6, -6, w + 12, h + 12);
  v1Nine(c, `mface.${face}.${f}`, -6, -6, w + 12, h + 12);
  // the light strip along the face's foot: dim, a cool breath when hot, amber when held or on
  const fx0 = 3, fx1 = w - 3, lx0 = fx0 + (lamp ? 24 : 8), lx1 = fx1 - (hazard ? 22 : 8), ly = Math.round(h - 3 - 4.4);
  if (lx1 - lx0 > 8) {
    c.fillStyle = '#08090b'; c.fillRect(lx0 - 1, ly - 1, lx1 - lx0 + 2, 4);
    c.fillStyle = f === 3 || f === 2 ? '#e0a03a' : f === 1 ? '#86aebb' : f === 4 ? '#16181a' : '#33505c'; c.fillRect(lx0, ly, lx1 - lx0, 2);
    if (f === 3 || f === 2) { c.fillStyle = '#f6d890'; c.fillRect(lx0 + 1, ly, lx1 - lx0 - 2, 1); }
  }
  // the LED in its brass ring, lit when held or on
  if (lamp) v1At(c, `led.${lamp}.${f === 3 || f === 2 ? 1 : 0}`, fx0 + 12, h / 2);
  // the hazard plate on the right end of the big keys
  if (hazard) v1Nine(c, 'hazard', fx1 - 4 - 14 - 2, 7 - 2, 14 + 4, h - 14 + 4);
  // rivets in the bevel's corners (bigger keys)
  if (w >= 90 && h >= 30) for (const [x, y] of [[4.2, 3.6], [w - 4.2, 3.6], [4.2, h - 3.6], [w - 4.2, h - 3.6]]) v1At(c, 'rivet.steel', x, y);
  c.restore();
}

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
    const s = st(), c = cv.getContext('2d')!; c.clearRect(0, 0, cv.width, cv.height);
    if (v1Ok()) drawKey(c, w, h, face, lamp, hazard, s, DPR());
    b.classList.toggle('dis', dis); b.classList.toggle('on', on && !dis); b.classList.toggle('down', down);
  };
  layout(); draw(); void v1Ready().then(draw);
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
const LED: Record<string, [string, string]> = { amber: ['#ffb02a', '#3a2606'], teal: ['#5cbfb4', '#08302e'], green: ['#7ccc6a', '#0c3014'] };
export function mslider(frac: number, o: { w?: number; segs?: number; col?: 'amber' | 'teal' | 'green'; value?: string } = {}): MSlider {
  installCss();
  const W = o.w ?? 300, H = 28, segs = o.segs ?? 25, KW = 16, KH = 34;
  const el = document.createElement('div'); el.className = 'ms';
  const tr = document.createElement('div'); tr.className = 'ms-tr'; tr.style.width = W + 'px'; tr.style.height = H + 'px';
  const base = document.createElement('canvas'), leds = document.createElement('canvas'), knob = document.createElement('canvas');
  base.className = 'ms-cv'; leds.className = 'ms-led'; knob.className = 'ms-kn';
  const num = document.createElement('span'); num.className = 'ms-v k7-t16'; if (o.value !== undefined) num.textContent = o.value;
  // the drive gear at the channel's end: it turns only while the value is being moved (a step per change, its way)
  const gear = document.createElement('canvas'); gear.className = 'ms-gr';
  tr.append(base, leds, gear, knob); el.append(tr, num);
  let kst = 0, gstep = 0;
  const paintKnob = () => { const k = DPR(), kc = knob.getContext('2d')!; kc.clearRect(0, 0, knob.width, knob.height); if (v1Ok()) { kc.save(); kc.imageSmoothingEnabled = false; kc.setTransform(k, 0, 0, k, 0, 0); v1Sprite(kc, `mthumb.${kst}`, 0, 0); kc.restore(); } };
  const paintGear = () => { const k = DPR(), gc = gear.getContext('2d')!; gc.clearRect(0, 0, gear.width, gear.height); if (v1Ok()) { gc.save(); gc.imageSmoothingEnabled = false; gc.setTransform(k, 0, 0, k, 0, 0); v1Gear(gc, 8, 8, gstep); gc.restore(); } };
  const knobState = (v: number) => { if (v !== kst) { kst = v; paintKnob(); } };
  let over = false;
  tr.addEventListener('pointerenter', () => { over = true; if (kst !== 2) knobState(1); });
  tr.addEventListener('pointerleave', () => { over = false; if (kst !== 2) knobState(0); });
  tr.addEventListener('pointerdown', () => knobState(2));
  for (const ev of ['pointerup', 'pointercancel'] as const) addEventListener(ev, () => { if (kst === 2) knobState(over ? 1 : 0); });
  // the channel's inside, css px
  const cx0 = 9, cy0 = 8, cw = W - 18, ch = H - 16;
  let cur = frac;
  const paintBase = () => {
    const k = DPR();
    base.width = Math.round((W + SPAD * 2) * k); base.height = Math.round((H + SPAD * 2) * k);
    base.style.left = base.style.top = -SPAD + 'px'; base.style.width = W + SPAD * 2 + 'px'; base.style.height = H + SPAD * 2 + 'px';
    const c = base.getContext('2d')!; c.clearRect(0, 0, base.width, base.height);
    if (v1Ok()) { c.save(); c.imageSmoothingEnabled = false; c.setTransform(k, 0, 0, k, 0, 0); v1Nine(c, 'mtrack', 0, 0, W + 12, H + 12); c.restore(); }
    knob.width = Math.round((KW + SPAD * 2) * k); knob.height = Math.round((KH + SPAD * 2) * k);
    knob.style.width = KW + SPAD * 2 + 'px'; knob.style.height = KH + SPAD * 2 + 'px';
    paintKnob();
    gear.width = gear.height = Math.round(16 * k); gear.style.width = gear.style.height = '16px';
    gear.style.left = W - 6 + 'px'; gear.style.top = Math.round(H / 2 - 8) + 'px'; paintGear();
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
  paintBase(); paint(frac); void v1Ready().then(() => { paintBase(); paint(cur); });
  const unzoom: () => void = onUiZoom(() => { if (!el.isConnected) { unzoom(); return; } paintBase(); paint(cur); });
  return {
    el, hit: tr,
    set(f, v) { if (f !== cur) { gstep += f > cur ? 1 : -1; cur = f; paint(f); paintGear(); } if (v !== undefined) num.textContent = v; },
  };
}

// ------------------------------------------------------------------ css
let css = false;
function installCss() {
  if (css) return; css = true;
  const s = document.createElement('style'); s.textContent = `
.mk { position: relative; display: inline-block; flex: none; padding: 0; margin: 0; border: 0; background: none; cursor: pointer; outline: none; isolation: isolate; -webkit-tap-highlight-color: transparent; vertical-align: middle; }
.mk-cv { position: absolute; z-index: -1; pointer-events: none; filter: drop-shadow(0 3px 4px rgba(0,0,0,.5)); }
.mk-t.k7-t16 { position: absolute; top: 0; bottom: 0; display: flex; align-items: center; justify-content: center; gap: 6px; color: #efe6cc; pointer-events: none; overflow: hidden; transition: transform .06s; }
.mk.on .mk-t.k7-t16 { color: #ffd27a; }
.mk-amber .mk-t.k7-t16, .mk-red .mk-t.k7-t16 { color: #fff3d6; }
.mk-gl { position: absolute; left: 15px; width: 0; height: 0; pointer-events: none; opacity: 0; transition: opacity .18s; }
.mk-gl::before { content: ''; position: absolute; left: -15px; top: -15px; width: 30px; height: 30px; border-radius: 50%; background: radial-gradient(circle, color-mix(in srgb, var(--lc) 85%, white) 0 3px, color-mix(in srgb, var(--lc) 55%, transparent) 4px, transparent 70%); mix-blend-mode: screen; }
.mk.on .mk-gl { opacity: 1; }
.mk.hot:not(.on):not(.dis) .mk-gl { opacity: .35; }
.mk.dis { cursor: default; }
.mk.dis .mk-t.k7-t16 { color: #6c7074; }
.mk.down .mk-t { transform: translateY(1px); }
.mk-ic { image-rendering: auto; }
/* the glass sheen: one sweep across the face when the key is hot or picked by the pad */
.mk-sh { position: absolute; pointer-events: none; overflow: hidden; border-radius: 3px; opacity: 0; mix-blend-mode: screen; }
.mk-sh::before { content: ''; position: absolute; top: 0; bottom: 0; width: 60%; left: -70%; background: linear-gradient(100deg, rgba(255,250,235,0) 0%, rgba(255,250,235,.0) 30%, rgba(255,248,226,.42) 48%, rgba(255,255,255,.14) 54%, rgba(255,250,235,0) 70%); }
.mk.hot:not(.dis) .mk-sh, .mk.tt-pf .mk-sh { opacity: 1; }
.mk.hot:not(.dis) .mk-sh::before, .mk.tt-pf .mk-sh::before { animation: mk-sheen 1.1s cubic-bezier(.3,.6,.3,1) 1; animation-fill-mode: forwards; }
@keyframes mk-sheen { from { left: -70%; } to { left: 120%; } }
.mk.tt-pf { outline: none !important; box-shadow: none !important; }
.mk.tt-pf .mk-cv { filter: drop-shadow(0 0 3px #ffc860) drop-shadow(0 0 9px rgba(255,190,80,.55)); }
.ms { display: inline-flex; align-items: center; gap: 12px; }
.ms-tr { position: relative; cursor: ew-resize; flex: none; }
.ms-cv, .ms-led, .ms-kn, .ms-gr { position: absolute; pointer-events: none; }
.ms-gr { image-rendering: pixelated; }
.ms-cv { filter: drop-shadow(0 3px 4px rgba(0,0,0,.5)); }
.ms-kn { filter: drop-shadow(1px 3px 3px rgba(0,0,0,.6)); }
.ms-v.k7-t16 { min-width: calc(56px * var(--fk, 1)); color: #9fd0d8; }
`; document.head.append(s);
}
