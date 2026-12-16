// The title's controls in the make of its nav console (MENU v8): every key, tab, toggle and slider inside the panels
// is a machined part rendered in 3D with the library metals (stage3d.flatShot), drawn once per size at the
// drawing resolution, with the words laid over it in Alagard (crisp: the title snaps its text sizes, pview.uiFont).
//   mkey(label, fn, o)   a push key: a brushed-steel bevel round an anodised face (steel / amber / red), a brass-ringed
//                        LED on the left, a light strip along its foot (dim teal; brighter when hot; amber when on),
//                        rivets, a hazard plate on the right for the big ones; a glass sheen sweeps it when hot.
//                        Same API as the kit's pkey (setOn, setDisabled), so a panel swaps one for the other.
//   mslider(get, o)      a slider: a recessed channel with LED segments behind a lip, a machined knob riding it, the
//                        value in Alagard after it
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flatShot, pbr, PBR } from './stage3d';
import { DPR, onUiZoom, uiFont } from './pview';
import { uiSfx, type UiSfx } from '../kit/sound';
import type { PKey } from '../kit/panel';

type KitTone = string;
type Face = 'steel' | 'amber' | 'red';
type Lamp = 'green' | 'amber' | 'red';
const FACE: Record<Face, number> = { steel: 0x39414a, amber: 0xc0862c, red: 0x9a2e24 };
const LAMP: Record<Lamp, number> = { green: 0x4cff78, amber: 0xffb030, red: 0xff4a30 };
const faceOf = (t?: KitTone): Face => (t === 'yellow' || t === 'amber' || t === 'brass' ? 'amber' : t === 'red' ? 'red' : 'steel');
const lampOf = (l: unknown): Lamp | null => (l === false ? null : l === 'red' ? 'red' : l === 'amber' || l === 'yellow' ? 'amber' : 'green');
const rb = (W: number, H: number, d: number, rr: number) => new RoundedBoxGeometry(Math.max(1, W), Math.max(1, H), d, 3, Math.max(0.4, Math.min(rr, W / 2 - 0.1, H / 2 - 0.1)));

// ------------------------------------------------------------------ the key's model, frame by frame
const KPAD = 6;
// frames: 0 idle, 1 hot, 2 down, 3 on, 4 off (disabled)
function keySheet(w: number, h: number, face: Face, lamp: Lamp | null, hazard: boolean): HTMLCanvasElement | null {
  const key = `mkey|${face}|${lamp}|${hazard}`;
  // the parts that change between frames (made only when the sheet is not cached)
  let faceM: THREE.MeshStandardMaterial | null = null, footM: THREE.MeshStandardMaterial | null = null, ledM: THREE.MeshStandardMaterial | null = null;
  let faceMesh: THREE.Mesh | null = null;
  const build = () => {
    faceM = pbr({ tex: 'metal_anodised_grey', color: FACE[face], metal: 0.72, rough: 0.42, scale: 1, env: 0.7 }).clone();
    footM = PBR.lamp(0x2a4a60, 0.35).clone(); ledM = PBR.lamp(lamp ? LAMP[lamp] : 0x000000, 0).clone();
    const g = new THREE.Group();
    const at = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, -y, z); g.add(m); return m; };
    const r = Math.min(6, h * 0.2);
    // the bevel: bright brushed steel, its front at z 0
    at(new THREE.Mesh(rb(w, h, 5, r), PBR.steel(Math.max(1, Math.round(w / 120)))), w / 2, h / 2, -2.5);
    // the face, standing proud of the bevel
    faceMesh = at(new THREE.Mesh(rb(w - 6, h - 6, 4, r - 1.5), faceM), w / 2, h / 2, 1);
    const fx0 = 3, fx1 = w - 3;
    // the light strip along the face's foot
    const lx0 = fx0 + (lamp ? 24 : 8), lx1 = fx1 - (hazard ? 22 : 8);
    if (lx1 - lx0 > 8) at(new THREE.Mesh(rb(lx1 - lx0, 1.8, 1.2, 0.7), footM), (lx0 + lx1) / 2, h - 3 - 3.4, 3.3);
    // the LED in its brass ring
    if (lamp) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(4.6, 1.2, 10, 28), PBR.brass(1)); at(ring, fx0 + 12, h / 2, 3.4);
      at(new THREE.Mesh(new THREE.SphereGeometry(3.4, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), ledM), fx0 + 12, h / 2, 3.2).rotation.x = Math.PI / 2;
    }
    // the hazard plate on the right end: yellow enamel with black chevrons
    if (hazard) {
      const hw = 14, hx = fx1 - 4 - hw / 2;
      at(new THREE.Mesh(rb(hw, h - 14, 1.6, 1.2), pbr({ color: 0xe8b432, metal: 0.25, rough: 0.5 })), hx, h / 2, 3.6);
      const st: THREE.BufferGeometry[] = [];
      // chevrons kept inside the plate
      for (let y = 7 + 4.5; y <= h - 7 - 4.5; y += 6.5) { const b = new THREE.BoxGeometry(2.4, 8, 0.6); b.rotateZ(0.7); b.translate(hx, -y, 4.5); st.push(b); }
      if (st.length) g.add(new THREE.Mesh(mergeGeometries(st), pbr({ color: 0x141518, metal: 0.2, rough: 0.6 })));
    }
    // rivets in the bevel's corners (bigger keys)
    if (w >= 90 && h >= 30) {
      const rv: THREE.BufferGeometry[] = [];
      for (const [x, y] of [[4.2, 3.6], [w - 4.2, 3.6], [4.2, h - 3.6], [w - 4.2, h - 3.6]]) { const s = new THREE.SphereGeometry(1.25, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2); s.rotateX(Math.PI / 2); s.translate(x, -y, 0.1); rv.push(s); }
      g.add(new THREE.Mesh(mergeGeometries(rv), PBR.machined(1)));
    }
    return g;
  };
  const base = new THREE.Color(FACE[face]);
  const setFrame = (f: number) => {
    if (!faceM || !footM || !ledM) return;
    // face: hot lifts it a little, down presses it in, on warms it, off darkens it
    faceM.color.copy(base).multiplyScalar(f === 1 ? 1.28 : f === 2 ? 0.8 : f === 3 ? 1.12 : f === 4 ? 0.55 : 1);
    if (f === 3 && face === 'steel') faceM.color.lerp(new THREE.Color(0x5a4a30), 0.25);
    if (faceMesh) faceMesh.position.z = f === 2 ? -0.6 : 1;
    const fe: [number, number] = f === 3 || f === 2 ? [0xffa030, 2.4] : f === 1 ? [0x58a8d0, 1.1] : f === 4 ? [0x101214, 0] : [0x2a4a60, 0.4];
    footM.color.setHex(fe[0]); footM.emissive.setHex(fe[0]).multiplyScalar(fe[1]);
    if (lamp) { const lit = f === 3 ? 2.6 : f === 2 ? 1.6 : f === 1 ? 0.35 : 0; ledM.color.setHex(lit ? LAMP[lamp] : 0x1a1612); ledM.emissive.setHex(LAMP[lamp]).multiplyScalar(lit); }
  };
  return flatShot(key, w, h, KPAD, build, { frames: 5, setFrame });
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
    const s = st(), sh = keySheet(w, h, face, lamp, hazard);
    const c = cv.getContext('2d')!; c.clearRect(0, 0, cv.width, cv.height);
    if (sh) { const FH = sh.height / 5; c.drawImage(sh, 0, s * FH, sh.width, FH, 0, 0, cv.width, cv.height); }
    b.classList.toggle('dis', dis); b.classList.toggle('on', on && !dis); b.classList.toggle('down', down);
  };
  layout(); draw();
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
function trackShot(w: number, h: number) {
  return flatShot('mslider', w, h, SPAD, () => {
    const g = new THREE.Group();
    const at = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, -y, z); g.add(m); return m; };
    at(new THREE.Mesh(rb(w, h, 5, 5), PBR.steel(Math.max(1, Math.round(w / 120)))), w / 2, h / 2, -2.5);
    at(new THREE.Mesh(rb(w - 6, h - 6, 3, 3.5), pbr({ tex: 'metal_anodised_grey', color: 0x2e343a, metal: 0.72, rough: 0.46, scale: 1, env: 0.55 })), w / 2, h / 2, 0.6);
    // the lip and the channel
    at(new THREE.Mesh(rb(w - 14, h - 12, 2, 2.5), pbr({ tex: 'metal_machined', color: 0xd0d6dc, metal: 0.95, rough: 0.25, scale: 1 })), w / 2, h / 2, 2.4);
    at(new THREE.Mesh(rb(w - 18, h - 16, 2, 2), pbr({ color: 0x040507, metal: 0, rough: 1, env: 0.05 })), w / 2, h / 2, 2.9);
    return g;
  });
}
function knobShot(kw: number, kh: number) {
  return flatShot('mknob', kw, kh, SPAD, () => {
    const g = new THREE.Group();
    const at = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, -y, z); g.add(m); return m; };
    at(new THREE.Mesh(rb(kw, kh, 9, 3), PBR.machined(1)), kw / 2, kh / 2, 4);
    // grip ribs and the amber index
    const ribs: THREE.BufferGeometry[] = [];
    for (const dx of [-4, 4]) { const b = new THREE.BoxGeometry(1.4, kh - 10, 1.2); b.translate(kw / 2 + dx, -kh / 2, 8.8); ribs.push(b); }
    g.add(new THREE.Mesh(mergeGeometries(ribs), PBR.dark(1)));
    at(new THREE.Mesh(rb(2.2, kh - 8, 1.4, 0.8), PBR.lamp(0xffa030, 2.6)), kw / 2, kh / 2, 9.2);
    // brass collar under the cap
    at(new THREE.Mesh(rb(kw + 3, kh - 10, 3, 1.5), PBR.brass(1)), kw / 2, kh / 2, 0.8);
    return g;
  });
}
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
    const s = trackShot(W, H); const c = base.getContext('2d')!; c.clearRect(0, 0, base.width, base.height); if (s) c.drawImage(s, 0, 0, base.width, base.height);
    knob.width = Math.round((KW + SPAD * 2) * k); knob.height = Math.round((KH + SPAD * 2) * k);
    knob.style.width = KW + SPAD * 2 + 'px'; knob.style.height = KH + SPAD * 2 + 'px';
    const n = knobShot(KW, KH); const kc = knob.getContext('2d')!; kc.clearRect(0, 0, knob.width, knob.height); if (n) kc.drawImage(n, 0, 0, knob.width, knob.height);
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
  paintBase(); paint(frac);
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
.ms-cv, .ms-led, .ms-kn { position: absolute; pointer-events: none; }
.ms-cv { filter: drop-shadow(0 3px 4px rgba(0,0,0,.5)); }
.ms-kn { filter: drop-shadow(1px 3px 3px rgba(0,0,0,.6)); }
.ms-v.k7-t16 { min-width: calc(56px * var(--fk, 1)); color: #9fd0d8; }
`; document.head.append(s);
}
