// A DOCK SLOT UNLOCKING (v7: the slots RESEARCH, BUILD, TROOPS, LAB and SHIP appear one by one). The screen dims, a
// steel gear ring turns slowly behind the slot's own 3D object (the dock's model, outlined) on a warm backlight, the
// model drops in spinning with a squash, its name floating under it in big Alagard; then it shrinks and flies down
// into its place in the dock, which unlocks with a burst and a clunk. A click skips ahead. (It was a dithered amber
// sunburst: a prize-wheel cliché, and the only checkerboard left on the screen.)
import * as THREE from 'three';
import { ModelView } from '../../ui/kit/model3d';
import { DOCK_MODELS, DOCK_ANIM } from '../../ui/kit/models';
import { tween, ease, burst, wait } from '../../ui/kit/juice';
import { uiSfx } from '../../ui/kit/sound';
import { bitText, bitMeasure } from '../../ui/kit/bitfont';
import { P } from '../../ui/kit/px';

const NAME: Record<string, string> = { build: 'BUILD', beasts: 'BEASTS', lab: 'LAB', path: 'PATH', troops: 'TROOPS' };
/** V9 slots on the kit's dock models (PATH: the brass microscope's desk; BEASTS: the gene tank until a beast model lands) */
const MODEL_OF: Record<string, keyof typeof DOCK_MODELS> = { build: 'build', beasts: 'lab', lab: 'lab', path: 'research', troops: 'troops' };
const CSS = `.rv7 { position: fixed; inset: 0; z-index: 900; pointer-events: auto; cursor: pointer; }
.rv7 canvas { position: absolute; image-rendering: pixelated; }
.rv7 .rv7-dim { position: absolute; inset: 0; background: radial-gradient(closest-side, rgba(10,10,14,.35), rgba(6,7,10,.82)); opacity: 0; }`;
/** where a dock slot is on screen (the dock's own element when it shows one) */
export function dockSlotAt(id: string): [number, number] {
  const d = (window as unknown as { __dock?: { slotRect?(id: string): DOMRect | null; el?: HTMLElement } }).__dock;
  const el = document.querySelector(`[data-dock="${id}"]`) as HTMLElement | null;
  const r = d?.slotRect?.(id) ?? (el?.querySelector('.k7-model') as HTMLElement | null ?? el)?.getBoundingClientRect();
  if (r && r.width > 0) return [r.left + r.width / 2, r.top + r.height / 2];
  const i = ['build', 'beasts', 'lab', 'path', 'troops'].indexOf(id);
  return [innerWidth / 2 + (i - 2) * 150, innerHeight - 70];
}
let queue: Promise<void> = Promise.resolve();
/** play the reveal for a slot (queued: several play one after another) */
export function revealDock(id: string, onLanded?: () => void): Promise<void> {
  queue = queue.then(() => play(id, onLanded)).catch((e) => console.error('reveal', e));
  return queue;
}
async function play(id: string, onLanded?: () => void) {
  if (!document.getElementById('rv7-css')) { const s = document.createElement('style'); s.id = 'rv7-css'; s.textContent = CSS; document.head.append(s); }
  const root = document.createElement('div'); root.className = 'rv7';
  const dim = document.createElement('div'); dim.className = 'rv7-dim'; root.append(dim);
  const rays = document.createElement('canvas'); const RW = 136, RH = 136; rays.width = RW; rays.height = RH; rays.style.width = RW * 3 + 'px'; rays.style.height = RH * 3 + 'px';
  root.append(rays);
  const build = DOCK_MODELS[MODEL_OF[id] ?? 'research'];
  const view = new ModelView(() => build(), { w: 96, h: 96, scale: 3, spin: 2.2, hotSpin: 2.2, zoom: 1.0, pitch: 0.42, shadow: [3, 3, 0.45], anim: DOCK_ANIM[MODEL_OF[id] ?? 'research'], liveFps: 30 });
  root.append(view.cv);
  const name = document.createElement('canvas'); root.append(name);
  const word = NAME[id] ?? id.toUpperCase(), nw = bitMeasure(word) + 8; name.width = nw; name.height = 22; name.style.width = nw * 3 + 'px'; name.style.height = 66 + 'px';
  const nc = name.getContext('2d')!; bitText(nc, word, nw / 2, 1, { color: '#ffe2a0', extrude: [2, '#6a3a10'], align: 'center' });
  document.body.append(root);
  let skip = false; root.addEventListener('pointerdown', () => { skip = true; });
  const cx = innerWidth / 2, cy = innerHeight * 0.42;
  const place = (x: number, y: number, s: number) => {
    view.cv.style.left = Math.round(x - 144 * s) + 'px'; view.cv.style.top = Math.round(y - 144 * s) + 'px';
    view.cv.style.width = Math.round(288 * s) + 'px'; view.cv.style.height = Math.round(288 * s) + 'px';
    rays.style.left = Math.round(x - RW * 1.5) + 'px'; rays.style.top = Math.round(y - RH * 1.5) + 'px';
    name.style.left = Math.round(x - nw * 1.5) + 'px'; name.style.top = Math.round(y + 192 * s) + 'px';
  };
  let t = 0, raysOn = 1;
  const rc = rays.getContext('2d')!;
  // the ring: a cut steel gear, 16 tapered teeth, its web pierced by six holes, round a dark warm plate the model
  // stands on. Flat face, a two-pixel bevel lit from the upper left (whatever edge faces the light: outer rim, teeth,
  // holes, the inner bore), inked round. It ticks round one tooth at a time like a ratchet, then holds: a machine,
  // not a spinning prize wheel. Painted per pixel in whole steps (no dither, no gradient)
  const img = rc.createImageData(RW, RH), D = img.data, mask = new Uint8Array(RW * RH);
  const ST = P.steel, AM = P.glowAmber, put = (i: number, c: number, a: number) => { D[i * 4] = (c >> 16) & 255; D[i * 4 + 1] = (c >> 8) & 255; D[i * 4 + 2] = c & 255; D[i * 4 + 3] = Math.round(a * 255 * raysOn); };
  const BORE = 42, ROOT = 54, TIP = 61, NT = 16, HOLE_R = 48, HOLE = 3.3;
  const PLATE = 0x1f1c17;
  const RR = new Float32Array(RW * RH), AA = new Float32Array(RW * RH), ring: number[] = [];
  for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
    const i = y * RW + x, dx = x - RW / 2 + 0.5, dy = y - RH / 2 + 0.5;
    RR[i] = Math.hypot(dx, dy); AA[i] = Math.atan2(dy, dx);
    if (RR[i] >= BORE - 3 && RR[i] < TIP + 3) ring.push(i);
  }
  const m = (i: number) => mask[i] === 1;
  let painted = -1;
  const paintRays = () => {
    // one tooth every 0.9 s: a quick eased step, then a hold
    const step = (Math.PI * 2) / NT, ph = t / 0.9, fr = ph - Math.floor(ph), kick = fr < 0.22 ? ease.outBack(fr / 0.22) : 1;
    const rot = (Math.floor(ph) + kick) * step, f = Math.round(t * 30);
    if (f === painted) return;
    painted = f;
    D.fill(0); mask.fill(0);
    const hx: number[] = [], hy: number[] = [];
    for (let k = 0; k < 6; k++) { const ha = rot + (k / 6) * Math.PI * 2 + step / 2; hx.push(RW / 2 + Math.cos(ha) * HOLE_R); hy.push(RH / 2 + Math.sin(ha) * HOLE_R); }
    for (const i of ring) {
      const r = RR[i];
      if (r < BORE || r >= TIP) continue;
      if (r >= ROOT) {
        // a tooth tapers from 0.52 of the pitch at the root to 0.30 at the tip
        const u = ((((AA[i] - rot) / step) % 1) + 1) % 1, half = 0.26 - 0.11 * (r - ROOT) / (TIP - ROOT);
        if (Math.abs(u - 0.5) > half) continue;
      }
      const x = (i % RW) + 0.5, y = Math.floor(i / RW) + 0.5;
      let hole = false;
      for (let k = 0; k < 6 && !hole; k++) hole = Math.hypot(x - hx[k], y - hy[k]) < HOLE;
      if (!hole) mask[i] = 1;
    }
    // the plate under the model, warm and dark
    for (let i = 0; i < RW * RH; i++) if (RR[i] < BORE) put(i, PLATE, 0.78);
    for (const i of ring) {
      if (m(i)) {
        // the bevel: an edge whose open side faces the upper left catches the light, the opposite edge falls dark
        const lit1 = !m(i - RW - 1), lit2 = !m(i - 2 * RW - 2), dark1 = !m(i + RW + 1), dark2 = !m(i + 2 * RW + 2);
        const c = lit1 ? ST[6] : dark1 ? ST[1] : lit2 ? ST[5] : dark2 ? ST[2] : ST[3];
        put(i, c, 1);
      } else if (m(i - 1) || m(i + 1) || m(i - RW) || m(i + RW)) put(i, 0x08090c, 0.92);
    }
    // the bore's lip: a thread of warm light where the plate meets the steel, strongest low (the lamp is under it)
    for (const i of ring) { const r = RR[i]; if (r >= BORE - 2 && r < BORE - 1 && !m(i)) { const lo = Math.sin(AA[i]); if (lo > 0.15) put(i, lo > 0.6 ? AM[3] : AM[2], 0.85); } }
    rc.putImageData(img, 0, 0);
  };
  let raf = 0; const loop = () => { t += 1 / 60; paintRays(); raf = requestAnimationFrame(loop); }; loop();
  // in: dim, the model drops from above with a squash, the name rises
  uiSfx('swishIn', 0.8); uiSfx('glitch', 0.3);
  await tween(260, (k) => { dim.style.opacity = String(k); });
  name.style.opacity = '0';
  await tween(520, (k) => { place(cx, cy - (1 - k) * 240, 0.6 + k * 0.4); }, ease.outBack);
  view.press(1.6); view.poke(10);
  uiSfx('bong', 0.8); uiSfx('confirm', 0.9);
  burst(cx, cy, { n: 50, ramp: P.glowAmber, speed: 380, life: 0.9, gravity: 260 });
  void tween(300, (k) => { name.style.opacity = String(k); name.style.transform = `translateY(${Math.round((1 - k) * 18)}px)`; }, ease.outCubic);
  // a 1.8 s hold on the wall clock (counting timer ticks stretched it to minutes on a slow machine)
  { const t0 = performance.now(); while (!skip && performance.now() - t0 < 1800) await wait(60); }
  // out: the model flies into its slot, the dock takes it
  const [dx, dy] = dockSlotAt(id);
  uiSfx('swishOut', 0.7);
  void tween(220, (k) => { name.style.opacity = String(1 - k); });
  await tween(560, (k) => { raysOn = 1 - k; place(cx + (dx - cx) * k, cy + (dy - cy) * k - Math.sin(k * Math.PI) * 90, 1 - k * 0.72); dim.style.opacity = String(1 - k); }, ease.inOutCubic);
  burst(dx, dy, { n: 34, ramp: P.glowAmber, speed: 260, life: 0.7, gravity: 400 });
  uiSfx('clunk', 0.9); uiSfx('thudLight', 0.6);
  onLanded?.();
  cancelAnimationFrame(raf);
  view.dispose(); root.remove();
  void THREE;
}
