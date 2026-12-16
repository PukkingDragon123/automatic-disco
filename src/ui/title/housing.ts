// The title's panels in the same make as its wordmark and console (MENU v8): a machined housing drawn from the Blender
// V1 parts (polish 5, kit/v1parts.ts) behind the DOM content: an anodised slab in a brushed-steel bevel,
// a recessed well behind a bright lip where the content sits, a brass nameplate on the hood (the title in Alagard
// over it), hex bolts in the corners, rivet rows, an amber edge light under the hood, two status lamps, a hazard plate
// on the foot. Drawn once per size at device resolution (it repaints when the element resizes).
//   tpanel({ title, serial, head, foot, side, tone }) -> a kit-compatible Panel ({ el, body, section, text, kv, status })
import { onUiZoom, uiFont, DPR } from './pview';
import { v1Ok, v1Ready, v1Nine, v1At, v1Lamp } from '../kit/v1parts';
import { section, para, kv, status, type Panel, type TextOpts, type KvOpts, type StatusKind } from '../kit/panel';

export interface TOpts { title?: string; serial?: string; head?: number; foot?: number; side?: number; tone?: 'gun' | 'dark' | 'steel'; cls?: string; lamps?: boolean; hazard?: boolean }

/** the brass nameplate's width for a title (Alagard caps run about 12 css px a letter at 16 px; more when the title's
 *  text draws bigger to stay crisp, uiFont) */
const plateW = (w: number, t: string) => Math.round(Math.min(w * 0.6, t.length * 12 * uiFont().k + 36));
/** draw a title housing of w x h css px (pad round it) into a canvas at the device ratio, from the Blender V1 parts
 *  (polish 5): the rounded anodised slab in its bright bevel, the well behind its machined lip with a chrome screw at
 *  each corner, the hood's amber edge light, two lamps, vent slots and the brass nameplate, hex bolts in the corners,
 *  rivet rows along the hood and the foot, a hazard plate on the foot */
function shootHousing(w: number, h: number, o: TOpts, pad: number): HTMLCanvasElement | null {
  if (!v1Ok()) return null;
  const k = DPR(), cv = document.createElement('canvas');
  cv.width = Math.round((w + pad * 2) * k); cv.height = Math.round((h + pad * 2) * k);
  const g = cv.getContext('2d')!; g.imageSmoothingEnabled = false; g.setTransform(k, 0, 0, k, 0, 0); g.translate(pad, pad);
  const head = o.head ?? (o.title ? 40 : 14), foot = o.foot ?? 16, side = o.side ?? 12;
  const r = Math.min(14, Math.min(w, h) * 0.08);
  v1Nine(g, 'tframe.' + (o.tone ?? 'gun'), -12, -12, w + 24, h + 24);
  const ww = w - side * 2, wh = h - head - foot;
  if (ww > 10 && wh > 10) {
    v1Nine(g, 'twell', side - 8, head - 8, ww + 16, wh + 16);
    for (const [x, y] of [[side - 1, head - 1], [side + ww + 1, head - 1], [side - 1, head + wh + 1], [side + ww + 1, head + wh + 1]]) v1At(g, 'screw.l', x, y);
  }
  if (head >= 24) {
    // the edge light under the hood: a lit amber tube behind a slot
    const x0 = Math.round(r + 10), x1 = Math.round(w - r - 10), ey = Math.round(head - 7);
    g.fillStyle = '#08090b'; g.fillRect(x0 - 1, ey - 1, x1 - x0 + 2, 4);
    g.fillStyle = '#c8862e'; g.fillRect(x0, ey, x1 - x0, 2); g.fillStyle = '#f0c070'; g.fillRect(x0 + 1, ey, x1 - x0 - 2, 1);
    if (o.lamps !== false && w > 200) { v1Lamp(g, w - r - 18, head / 2 - 2, 4.2, 'green', true); v1Lamp(g, w - r - 32, head / 2 - 2, 4.2, 'amber', false); }
    if (w > 360) {
      const n = Math.min(10, Math.floor(w / 90)), vh = Math.max(8, head - 22), vy = Math.round(head / 2 - 3 - vh / 2);
      for (let i = 0; i < n; i++) { const x = Math.round(w * 0.58 + i * 8 - 1.6); g.fillStyle = '#050607'; g.fillRect(x, vy, 3, vh); g.fillStyle = 'rgba(255,240,210,.18)'; g.fillRect(x, vy + vh, 3, 1); g.fillRect(x + 3, vy, 1, vh); }
    }
    if (o.title) { const pw = plateW(w, o.title); v1Nine(g, 'nameplate.brass', r + 14 - 2, head / 2 - 2 - 12 - 2, pw + 4, 28); }
  }
  for (const [x, y] of [[r * 0.6 + 6, r * 0.6 + 6], [w - r * 0.6 - 6, r * 0.6 + 6], [r * 0.6 + 6, h - r * 0.6 - 6], [w - r * 0.6 - 6, h - r * 0.6 - 6]]) v1At(g, 'bolt.l', x, y);
  for (let x = r + 30; x < w - r - 30; x += 34) for (const y of [4.5, h - 4.5]) v1At(g, 'rivet.steel', x, y);
  if (o.hazard !== false && foot >= 12 && w > 220) { const hw = Math.round(Math.min(140, w * 0.25)); v1Nine(g, 'hazard', r + 16 - 2, h - foot / 2 - (foot - 7) / 2 - 2, hw + 4, foot - 7 + 4); }
  return cv;
}

let css = false;
function installCss() {
  if (css) return; css = true;
  const s = document.createElement('style'); s.textContent = `
.tp { position: relative; box-sizing: border-box; isolation: isolate; color: #e8e2c8; font-family: 'OW Text', monospace; }
.tp-cv { position: absolute; z-index: -1; pointer-events: none; filter: drop-shadow(0 8px 12px rgba(0,0,0,.55)); }
.tp-body { position: relative; min-width: 0; min-height: 0; }
.tp-title.k7-t16 { position: absolute; top: 0; color: #2a1c08; text-shadow: 0 1px 0 rgba(255,236,190,.45); letter-spacing: 1px; pointer-events: none; }
.tp-serial.k7-t16 { position: absolute; top: 0; color: #8a9aa4; pointer-events: none; }
`; document.head.append(s);
}
/** a title panel: kit-compatible API over the 3D housing */
export function tpanel(o: TOpts = {}): Panel {
  installCss();
  const head = o.head ?? (o.title ? 40 : 14), foot = o.foot ?? 16, side = o.side ?? 12, pad = 14;
  const el = document.createElement('div'); el.className = 'tp' + (o.cls ? ' ' + o.cls : '');
  el.style.padding = `${head + 8}px ${side + 8}px ${foot + 8}px`;
  const body = document.createElement('div'); body.className = 'tp-body'; el.append(body);
  const cv = document.createElement('canvas'); cv.className = 'tp-cv'; el.prepend(cv);
  let title = o.title ?? '';
  const tl = document.createElement('div'); tl.className = 'k7-t16 tp-title'; el.append(tl);
  const sr = document.createElement('div'); sr.className = 'k7-t16 tp-serial'; el.append(sr);
  let lastW = 0, lastH = 0;
  const paint = (force = false) => {
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (w < 20 || h < 20 || !el.isConnected) return;
    if (!force && w === lastW && h === lastH) return;
    lastW = w; lastH = h;
    const img = shootHousing(w, h, { ...o, title }, pad); if (!img) return;
    cv.width = img.width; cv.height = img.height; cv.getContext('2d')!.drawImage(img, 0, 0);
    cv.style.left = -pad + 'px'; cv.style.top = -pad + 'px'; cv.style.width = w + pad * 2 + 'px'; cv.style.height = h + pad * 2 + 'px';
    const r = Math.min(14, Math.min(w, h) * 0.08);
    // the title centred on the plate, whatever size the text draws at
    const pw = plateW(w, title), mid = head / 2 - 2;
    tl.textContent = title; tl.style.left = r + 14 + 'px'; tl.style.width = pw + 'px'; tl.style.textAlign = 'center'; tl.style.top = `calc(${mid}px - var(--l16, 18px) / 2)`;
    sr.textContent = o.serial ?? ''; sr.style.left = r + 14 + pw + 14 + 'px'; sr.style.top = `calc(${mid}px - var(--l16, 18px) / 2)`;
  };
  let raf = 0;
  const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => paint()); }); ro.observe(el);
  // another UI step: the same css size at a new resolution (and the nameplate fits the new text size)
  const unzoom = onUiZoom(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => paint(true)); });
  requestAnimationFrame(() => paint());
  void v1Ready().then(() => paint(true));
  const api: Panel = {
    el: el as HTMLDivElement, body, frame: null,
    lamp: () => {}, setTitle: (t) => { if (t !== title) { title = t; paint(true); } }, repaint: () => paint(true),
    dispose: () => { ro.disconnect(); unzoom(); el.remove(); },
    section: (t: string, r?: string) => { const e = section(t, r); body.append(e); return e; },
    text: (t: string, oo?: TextOpts) => { const e = para(t, oo); body.append(e); return e; },
    kv: (k: string, v: string | number, oo?: KvOpts) => { const e = kv(k, v, oo); body.append(e.el); return e; },
    status: (t: string, kind?: StatusKind) => { const e = status(t, kind); body.append(e.el); return e; },
  };
  return api;
}
