// UI KIT · FEEL (polish 4). One interaction layer for every screen, so the V1 HUD, the build sheet, the beasts, lab,
// path, troops, codex, inventory, arsenal, menus, settings and dialogs all answer the hand the same way:
//   - anything the pointer can click (its cursor is a pointer: keys, slots, dock bays, cards, tabs, rows, pins) lifts
//     1-2 px on a hard pixel shadow and brightens on hover, and sinks 1 px and darkens while it is held
//   - the press answers on pointerdown, inside the frame, with a recorded push-button thock (heavy keys a clank), and a
//     relay click on release (kit/sound.ts: CC0 recordings through src/audio/samples.ts, credited in CREDITS.md)
//   - framed panels (kit/panel.ts frame()) slide in from their side of the screen when they come into view (not when
//     they are rebuilt in place, and not while an ancestor runs its own entrance)
//   - keyboard focus gets a stepped amber pixel ring
//   installFeel()                 once (installKitStyle() calls it)
//   watchSlide(el)                slide this element in whenever it comes into view (frame() calls it)
//   data-nofx                     on an element: it and its children are left alone
//   data-fx="heavy"               a heavy key: the clank instead of the thock
import { uiSfx } from './sound';
import { installAlien } from './alien';

const reduce = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let done = false;
const CSS = `
.fx-hot { translate: 0 var(--fx-l, -1px); filter: brightness(1.13) saturate(1.08) drop-shadow(0 calc(-1 * var(--fx-l, -1px)) 0 rgba(6,7,9,.6)); }
.fx-hot.fx-nt { translate: none; filter: brightness(1.13) saturate(1.08); }
.fx-dn, .fx-hot.fx-dn { translate: 0 1px; filter: brightness(.86) saturate(.95); }
.fx-dn.fx-nt { translate: none; }
:focus-visible { outline: 2px solid #e0b052 !important; outline-offset: 2px; box-shadow: 0 0 0 4px #08090c; }
`;
/** the clickable element a pointer event is over (its cursor is a pointer), or null */
function target(t: EventTarget | null): HTMLElement | null {
  const t0 = t instanceof Element ? t : null; if (!t0 || t0.closest('[data-nofx]')) return null;
  // the cursor is inherited: the control is the top of the run of ancestors that show the pointer
  let e: Element | null = t0, top: HTMLElement | null = null;
  for (let i = 0; e && e !== document.body && i < 10; i++, e = e.parentElement) {
    if (getComputedStyle(e).cursor === 'pointer') { if (e instanceof HTMLElement) top = e; } else if (top) break;
  }
  const fits = (x: HTMLElement | null) => { if (!x) return false; const r = x.getBoundingClientRect(); return r.width >= 6 && r.width <= innerWidth * 0.62 && r.height <= innerHeight * 0.55; };
  if (!fits(top)) top = t0.closest<HTMLElement>('button, [role=button], a[href]');
  if (!top || !fits(top) || (top as HTMLButtonElement).disabled || top.getAttribute('aria-disabled') === 'true') return null;
  if (!top.classList.contains('fx-hot') && !top.classList.contains('fx-dn')) top.classList.toggle('fx-nt', getComputedStyle(top).translate !== 'none');
  if (!top.style.getPropertyValue('--fx-l')) top.style.setProperty('--fx-l', top.offsetHeight >= 44 ? '-2px' : '-1px');
  return top;
}
let hot: HTMLElement | null = null, down: HTMLElement | null = null;
function setHot(e: HTMLElement | null) {
  if (e === hot) return;
  hot?.classList.remove('fx-hot'); hot = e;
  if (e && !reduce()) { e.classList.add('fx-hot'); uiSfx('hover', 0.22); }
}
function release() {
  if (!down) return;
  const d = down; down = null; d.classList.remove('fx-dn');
  if (d.isConnected) uiSfx('release', 0.6);
}
let lastDn: HTMLElement | null = null, lastDnAt = 0;
export function installFeel() {
  if (done || typeof document === 'undefined') return; done = true;
  const st = document.createElement('style'); st.id = 'k7-feel'; st.textContent = CSS; document.head.append(st); installAlien();
  addEventListener('pointerover', (ev) => { if (ev.pointerType === 'touch') return; setHot(target(ev.target)); }, { capture: true, passive: true });
  addEventListener('pointerout', (ev) => { if (hot && !(ev.relatedTarget instanceof Node && hot.contains(ev.relatedTarget))) setHot(null); }, { capture: true, passive: true });
  addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    const e = target(ev.target); if (!e) return;
    release(); down = e; e.classList.add('fx-dn'); lastDn = e; lastDnAt = performance.now();
    uiSfx(e.dataset.fx === 'heavy' || e.offsetHeight >= 64 ? 'clank' : 'press', e.dataset.fx === 'heavy' ? 0.8 : 0.6);
  }, { capture: true, passive: true });
  for (const k of ['pointerup', 'pointercancel', 'blur'] as const) addEventListener(k, release, { capture: true, passive: true });
  // polish 5: a confirm (uiSfx 'confirm') flashes the control that was just pressed lime, in three hard steps
  addEventListener('ui-confirm', () => {
    const e = lastDn; if (!e || !e.isConnected || performance.now() - lastDnAt > 1500) return;
    e.classList.remove('fx-ok'); void e.offsetWidth; e.classList.add('fx-ok'); setTimeout(() => e.classList.remove('fx-ok'), 440);
  });
}

// ------------------------------------------------------------------ panels slide in when they come into view
const shownAt = new Map<string, number>(), leftAt = new Map<string, number>();
const vis = new WeakMap<Element, string>();
let io: IntersectionObserver | null = null;
const sig = (e: Element, r: DOMRect) => `${e.className}|${Math.round(r.left / 12)},${Math.round(r.top / 12)}`;
function busy(e: Element): boolean {
  for (let a: Element | null = e, i = 0; a && i < 9; a = a.parentElement, i++) if (a.getAnimations?.().some((x) => x.playState === 'running')) return true;
  return false;
}
function slide(e: HTMLElement, r: DOMRect) {
  const cx = (r.left + r.width / 2) / innerWidth, cy = (r.top + r.height / 2) / innerHeight;
  const d = Math.round(Math.max(4, Math.min(18, Math.sqrt(r.width * r.height) / 20)));
  const [dx, dy] = cx < 0.3 ? [-d, 0] : cx > 0.7 ? [d, 0] : cy < 0.3 ? [0, -d] : [0, d];
  e.animate([{ translate: `${dx}px ${dy}px`, opacity: 0 }, { translate: `${Math.round(-dx * 0.12)}px ${Math.round(-dy * 0.12)}px`, opacity: 1, offset: 0.7 }, { translate: '0 0', opacity: 1 }],
    { duration: r.width * r.height < 30000 ? 140 : 230, easing: 'steps(6, jump-end)' });
}
export function watchSlide(el: HTMLElement) {
  if (typeof IntersectionObserver === 'undefined') return;
  io ??= new IntersectionObserver((es) => {
    const now = performance.now();
    for (const en of es) if (!en.isIntersecting) { const k = vis.get(en.target); if (k) { leftAt.set(k, now); shownAt.delete(k); vis.delete(en.target); } }
    for (const en of es) {
      if (!en.isIntersecting || vis.has(en.target)) continue;
      const e = en.target as HTMLElement, r = en.boundingClientRect, k = sig(e, r);
      vis.set(e, k);
      // rebuilt in place (the same panel was on screen a moment ago) or already showing elsewhere: no slide
      const again = (leftAt.get(k) ?? -1e9) > now - 400 || shownAt.has(k);
      shownAt.set(k, now);
      if (again || reduce() || e.closest('[data-nofx]') || busy(e)) continue;
      slide(e, r);
    }
  }, { threshold: 0 });
  io.observe(el);
}
