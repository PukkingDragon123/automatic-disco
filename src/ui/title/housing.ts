// The title's panels in the make of its console (V9 4.2): a plate of the industrial kit behind the DOM content, painted
// by the kit's painter (kit/ind2d.ts) from the Blender plate kit: worn olive steel (charcoal for 'dark'), the content
// sunk in a well behind a machined lip with screws, a safety-yellow title plate and an aluminium serial plate in the
// stencil face, two lamps, hood vents and a hazard plate on the foot. It repaints when the element resizes.
//   tpanel({ title, serial, head, foot, side, tone }) -> a kit-compatible Panel ({ el, body, section, text, kv, status })
import { onUiZoom } from './pview';
import { section, para, kv, status, frame, type Panel, type TextOpts, type KvOpts, type StatusKind } from '../kit/panel';
import type { HousingSpec } from '../kit/machine';

export interface TOpts { title?: string; serial?: string; head?: number; foot?: number; side?: number; tone?: 'gun' | 'dark' | 'steel'; cls?: string; lamps?: boolean; hazard?: boolean }
let css = false;
function installCss() {
  if (css) return; css = true;
  const s = document.createElement('style'); s.textContent = `
.tp { position: relative; box-sizing: border-box; isolation: isolate; color: #e8e2c8; font-family: 'OW Text', monospace; }
.tp-body { position: relative; min-width: 0; min-height: 0; }
`; document.head.append(s);
}
/** V9 4.2: the title panels are the industrial console's plates (the kit's painter, kit/ind2d.ts): olive painted steel
 *  (charcoal for 'dark', grey for 'steel'), the content well behind a machined lip with screws, a safety-yellow title
 *  plate and an aluminium serial plate in the stencil face, two lamps, hood vents and a hazard plate on the foot */
function tspec(w: number, h: number, o: TOpts, title: string): HousingSpec {
  const head = o.head ?? (o.title ? 40 : 14), foot = o.foot ?? 16, side = o.side ?? 12;
  const s: HousingSpec = { w, h, seed: 13, tone: o.tone === 'dark' ? 'dark' : o.tone === 'steel' ? 'steel' : 'olive', plates: [], lamps: [], vents: [], hazards: [], wins: [], seamsY: [] };
  const ww = w - side * 2, wh = h - head - foot;
  if (ww > 10 && wh > 10) s.wins!.push({ x: side, y: head, w: ww, h: wh, back: true, cut: 5, lip: 4, screws: ww > 120 && wh > 60 });
  if (head >= 24) {
    s.seamsY!.push(head - 6);
    const ph = 24, py = Math.round((head - 6 - ph) / 2);
    const pw = Math.round(Math.min(w * 0.6, title.length * 10.5 + 34));
    if (title) s.plates!.push({ x: 18, y: py, w: pw, h: ph, text: title, ground: 'yellow' });
    if (o.serial && w > pw + 180) s.plates!.push({ x: 18 + pw + 12, y: py + 5, w: Math.round(o.serial.length * 6.6 + 18), h: 15, text: o.serial, ground: 'cream', tiny: true });
    if (o.lamps !== false && w > 200) [0, 1].forEach((i) => s.lamps!.push({ x: w - 26 - i * 17, y: Math.round((head - 6) / 2), r: 4, col: i ? 'amber' : 'green', on: i === 0 }));
    if (w > 360) s.vents!.push({ x: Math.round(w * 0.6), y: 9, w: Math.round(Math.min(84, w * 0.16)), h: Math.max(8, head - 24) });
  }
  if (o.hazard !== false && foot >= 12 && w > 220) s.hazards!.push({ x: 22, y: h - foot + 3, w: Math.round(Math.min(140, w * 0.25)), h: foot - 7 });
  return s;
}
/** a title panel: kit-compatible API over the console plate */
export function tpanel(o: TOpts = {}): Panel {
  installCss();
  const head = o.head ?? (o.title ? 40 : 14), foot = o.foot ?? 16, side = o.side ?? 12;
  const el = document.createElement('div'); el.className = 'tp' + (o.cls ? ' ' + o.cls : '');
  el.style.padding = `${head + 8}px ${side + 8}px ${foot + 8}px`;
  const body = document.createElement('div'); body.className = 'tp-body'; el.append(body);
  let title = o.title ?? '';
  const fr = frame(el, (w, h) => tspec(w, h, o, title), { pad: 14 });
  const paint = (_force = true) => fr.repaint();
  // another UI step: the same css size at a new resolution
  const unzoom = onUiZoom(() => requestAnimationFrame(() => paint(true)));
  const api: Panel = {
    el: el as HTMLDivElement, body, frame: fr,
    lamp: (i, on) => fr.lamp(i, on), setTitle: (t) => { if (t !== title) { title = t; paint(true); } }, repaint: () => paint(true),
    dispose: () => { fr.dispose(); unzoom(); el.remove(); },
    section: (t: string, r?: string) => { const e = section(t, r); body.append(e); return e; },
    text: (t: string, oo?: TextOpts) => { const e = para(t, oo); body.append(e); return e; },
    kv: (k: string, v: string | number, oo?: KvOpts) => { const e = kv(k, v, oo); body.append(e.el); return e; },
    status: (t: string, kind?: StatusKind) => { const e = status(t, kind); body.append(e.el); return e; },
  };
  return api;
}
