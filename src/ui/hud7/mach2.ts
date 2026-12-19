// HUD V1 · THE OTHER PANELS' MACHINES, the same Blender-made pixel parts as the dock's (tools/blender/ui_v1/mach.py ->
// public/ui/v1/mach.png), at one pixel per CSS pixel:
//   storesBelt(cells)   a cleated conveyor over the stores' cells. When a stock rises, a crate comes out from under the
//                       intake hood at the left end, rides the belt to that cell and drops in; the belt and its pulleys
//                       run while any crate rides. deliver(i) resolves when the crate is in (at once with no belt).
//   clockTrain(host)    the corner clock's gear train behind its slot window; step(n) shows frame n (the corner turns
//                       it at the game's speed and holds it while paused).
//   surveyRail(host)    a guide rod under the survey window, a sled on it at the surveyed share, the pulleys at its
//                       ends turning while the sled moves. set(pct).
import { machStrips } from './mach1';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const mk = (c: string, parent: HTMLElement) => { const e = document.createElement('i'); e.className = 'm2 ' + c; parent.append(e); return e; };

// the belt (px, as mach.py draws it): the cleat pitch, the belt's speed, the intake end's pulley centre and size
const PITCH = 8, SPEED = 120, L_CX = 12, L_W = 26, R_CX = 10;
export interface StoresBelt { deliver(i: number): Promise<void>; dispose(): void }
export function storesBelt(cells: HTMLElement, slots: () => HTMLElement[]): StoresBelt {
  injectCSS();
  const box = mk('m2-belt-box', cells);
  const strip = mk('m2-belt', box), clip = mk('m2-pclip', box), bl = mk('m2-bl', box), br = mk('m2-br', box);
  let ok = false, parcel = '', flying = 0, lastStart = 0, alive = true;
  const xl = -2;
  // the right pulley sits a whole number of pitches from the left one, so the cleats run on unbroken round both ends
  const layout = () => {
    const w = cells.offsetWidth; if (!w) return;
    const xr = xl + Math.floor((w - 10 - xl) / PITCH) * PITCH;
    bl.style.left = xl - L_CX + 'px';
    strip.style.left = xl + (L_W - L_CX) + 'px'; strip.style.width = Math.max(0, xr - R_CX - (xl + L_W - L_CX)) + 'px';
    strip.style.backgroundPositionX = -(L_W - L_CX) + 'px';
    br.style.left = xr - R_CX + 'px';
    clip.style.left = xl - L_CX + 'px'; clip.style.width = xr - xl + L_CX + 'px';
  };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(layout) : null; ro?.observe(cells);
  void machStrips().then((s) => {
    if (!s || !s.belt || !alive) { box.remove(); return; }
    strip.style.backgroundImage = `url(${s.belt})`; bl.style.backgroundImage = `url(${s['belt.l']})`; br.style.backgroundImage = `url(${s['belt.r']})`;
    parcel = s.parcel; layout(); ok = true; cells.classList.add('m2-on');
  });
  const deliver = async (i: number) => {
    const cell = slots()[i];
    if (!ok || !cell || reduced() || flying >= 5 || !cells.isConnected || !cells.offsetWidth) return;
    // crates leave the hood at least a crate and a gap apart (they ride at the belt's speed, so they stay apart)
    const now = performance.now(), wait = Math.max(0, lastStart + 380 - now); lastStart = now + wait;
    flying++; cells.classList.add('m2-run');
    try {
      if (wait) await new Promise((r) => setTimeout(r, wait));
      const p = mk('m2-parcel', clip); p.style.backgroundImage = `url(${parcel})`;
      const x0 = L_CX - 7, dx = Math.round(cell.offsetLeft + cell.offsetWidth / 2 - xl);
      p.style.left = x0 + 'px';
      await p.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dx}px)` }], { duration: (dx / SPEED) * 1000, easing: 'linear', fill: 'forwards' }).finished;
      await p.animate([{ transform: `translate(${dx}px, 0)`, opacity: 1 }, { transform: `translate(${dx}px, 12px)`, opacity: 0.4 }], { duration: 170, easing: 'cubic-bezier(.5,0,1,1)', fill: 'forwards' }).finished;
      p.remove();
    } catch { /* the HUD went away mid-ride */ } finally {
      if (--flying <= 0) { flying = 0; cells.classList.remove('m2-run'); }
    }
  };
  return { deliver, dispose() { alive = false; ro?.disconnect(); box.remove(); } };
}

const CLK_H = 30;
export interface ClockTrain { el: HTMLElement; step(n: number): void; ready: Promise<boolean> }
export function clockTrain(host: HTMLElement): ClockTrain {
  injectCSS();
  const el = mk('m2-clock', host);
  let n = 0;
  const ready = machStrips().then((s) => {
    if (!s || !s.clock) { el.remove(); return false; }
    el.style.backgroundImage = `url(${s.clock})`; host.classList.add('m2-on'); return true;
  });
  return { el, ready, step(k: number) { const f = ((k % 4) + 4) % 4; if (f === n) return; n = f; el.style.backgroundPositionY = -f * CLK_H + 'px'; } };
}

const SP = 16, SLED = 14, STOP = 22; // the end blocks' size, the sled's width, its centre's nearest approach to an end
export interface SurveyRail { el: HTMLElement; set(pct: number): void }
export function surveyRail(): SurveyRail {
  injectCSS();
  const el = document.createElement('div'); el.className = 'm2-survey';
  const strip = mk('m2-sr', el), sled = mk('m2-sd', el), l = mk('m2-spl', el), r = mk('m2-spr', el);
  let pct = -1, ok = false, stopT = 0;
  const place = (p: number, now: boolean) => {
    const w = el.offsetWidth; if (!w) return;
    const x = Math.round(STOP + (p / 100) * (w - 2 * STOP)) - SLED / 2;
    const prev = parseFloat(sled.dataset.x ?? 'NaN'), d = isNaN(prev) ? 0 : Math.abs(x - prev);
    const dur = now || !d || reduced() ? 0 : Math.min(1.4, 0.35 + d / 90);
    sled.style.transitionDuration = dur + 's'; sled.style.transform = `translateX(${x}px)`; sled.dataset.x = String(x);
    el.classList.toggle('m2-rev', x < prev);
    clearTimeout(stopT);
    if (dur) { el.classList.add('m2-srun'); stopT = window.setTimeout(() => el.classList.remove('m2-srun'), dur * 1000); }
  };
  void machStrips().then((s) => {
    if (!s || !s.srail) { el.remove(); return; }
    strip.style.backgroundImage = `url(${s.srail})`; sled.style.backgroundImage = `url(${s.sled})`;
    l.style.backgroundImage = `url(${s['spul.l']})`; r.style.backgroundImage = `url(${s['spul.r']})`;
    ok = true; el.classList.add('m2-on'); if (pct >= 0) place(pct, true);
  });
  return { el, set(p: number) { const q = Math.max(0, Math.min(100, p)); if (q === pct) return; const first = pct < 0; pct = q; if (ok) place(q, first); } };
}

let css = false;
function injectCSS() {
  if (css) return; css = true;
  const s = document.createElement('style');
  // the belt's return run rests on the console's top rim (the cells' top is 12 px under it); one loop of four frames is
  // one cleat pitch, run at the crates' speed. The crates ride in a clip whose floor is the cleats' tops, so a crate
  // that drops in sinks out of sight behind the belt; they come out from under the intake hood (above them).
  s.textContent = `
.m2 { position: absolute; display: block; pointer-events: none; image-rendering: pixelated; background-repeat: no-repeat; background-position: 0 0; }
.s8-cells { position: relative; }
.m2-belt-box { position: absolute; left: 0; top: -32px; width: 0; height: 0; opacity: 0; transition: opacity .3s; }
.m2-on > .m2-belt-box { opacity: 1; }
.m2-belt { top: 0; height: 24px; background-repeat: repeat-x; z-index: 2; }
.m2-bl { top: -15px; width: ${L_W}px; height: 38px; z-index: 5; }
.m2-br { top: 0; width: 22px; height: 24px; z-index: 3; }
.m2-pclip { top: -16px; height: 18px; overflow: hidden; z-index: 4; }
.m2-parcel { top: 6px; width: 14px; height: 12px; }
.m2-run .m2-belt { animation: m2-belt ${(PITCH / SPEED).toFixed(4)}s steps(4) infinite; }
.m2-run .m2-br { animation: m2-br ${(PITCH / SPEED).toFixed(4)}s steps(4) infinite; }
.m2-run .m2-bl { animation: m2-bl ${(PITCH / SPEED).toFixed(4)}s steps(4) infinite; }
@keyframes m2-belt { from { background-position-y: 0; } to { background-position-y: -96px; } }
@keyframes m2-br { from { background-position-y: 0; } to { background-position-y: -96px; } }
@keyframes m2-bl { from { background-position-y: 0; } to { background-position-y: -152px; } }
.m2-clock { position: relative; flex: none; align-self: center; width: 44px; height: ${CLK_H}px; opacity: 0; transition: opacity .3s; }
.m2-on > .m2-clock { opacity: 1; }
.m2-on > .c8-gear { display: none; }
.m2-survey { position: relative; height: 18px; margin-top: 8px; opacity: 0; transition: opacity .3s; }
.m2-survey.m2-on { opacity: 1; }
.m2-sr { left: ${SP - 2}px; right: ${SP - 2}px; top: 2px; height: 12px; background-repeat: repeat-x; }
.m2-spl, .m2-spr { top: 0; width: ${SP}px; height: ${SP}px; z-index: 3; }
.m2-spl { left: 0; } .m2-spr { right: 0; }
.m2-sd { left: 0; top: 2px; width: ${SLED}px; height: 16px; z-index: 2; transition: transform .6s cubic-bezier(.45,0,.3,1); }
.m2-srun > .m2-spl, .m2-srun > .m2-spr { animation: m2-sp .2s steps(4) infinite; }
.m2-srun.m2-rev > .m2-spl, .m2-srun.m2-rev > .m2-spr { animation-direction: reverse; }
@keyframes m2-sp { from { background-position-y: 0; } to { background-position-y: -${SP * 4}px; } }
@media (prefers-reduced-motion: reduce) { .m2-run .m2, .m2-srun > .m2 { animation: none !important; } .m2-sd { transition: none; } }
`;
  document.head.append(s);
}
