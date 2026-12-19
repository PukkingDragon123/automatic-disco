// HUD V1 · THE DOCK'S MACHINE. Over the dock's bays, along the console's top edge, runs a guide: a steel channel with
// two chrome rods and a lead screw. A yellow carriage rides it and points down into the bay you aim at (the one under
// the pointer, else the mode that is open, else it parks by the left drum). The left drum is the drive (a brass gear
// and its pinion behind a window), the right one the encoder (a slotted disc and its optical fork). While the carriage
// runs, the screw, the gears and the disc turn (four frames a loop, backwards when it runs the other way); when it
// stops, they stop. All of it is Blender-made pixel art at one pixel per CSS pixel, like the V1 parts
// (tools/blender/ui_v1/mach.py -> public/ui/v1/mach.png + mach.json).
//   const m = dockMachine(dockEl, bays, current)   bays(): the bay elements; current(): the open mode's bay or null
//   m.aim(now?)    move to whatever it should point at now (now: jump there without running)
type Meta = { parts: Record<string, number[]>; tile: number; axis: number; drum_dy: number };
const BASE = () => (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
let strips: Promise<Record<string, string> | null> | null = null;
/** the sheet cut into one strip per part (its frames under each other), as image URLs */
export function machStrips() {
  return (strips ??= (async () => {
    try {
      const j = await (await fetch(BASE() + 'ui/v1/mach.json')).json() as Meta;
      const im = new Image(); im.src = BASE() + 'ui/v1/mach.png'; await im.decode();
      const out: Record<string, string> = {};
      for (const [n, [x, y, w, h, f]] of Object.entries(j.parts)) {
        const c = document.createElement('canvas'); c.width = w; c.height = h * f;
        c.getContext('2d')!.drawImage(im, x, y, w, h * f, 0, 0, w, h * f);
        out[n] = c.toDataURL();
      }
      return out;
    } catch (e) { console.warn('dock machine', e); return null; }
  })());
}

const CAR = 32, DRUM_X = -12, PARK = DRUM_X + 30; // the drums' centres sit 12 px out from the dock's ends
export interface DockMachine { aim(now?: boolean): void }
export function dockMachine(dock: HTMLElement, bays: () => HTMLElement[], current: () => HTMLElement | null): DockMachine {
  injectCSS();
  const mk = (c: string) => { const e = document.createElement('i'); e.className = 'm1 ' + c; return e; };
  const rail = mk('m1-rail'), dl = mk('m1-drum m1-l'), dr = mk('m1-drum m1-r'), car = mk('m1-car');
  dock.append(rail, car, dl, dr);
  let x = NaN, hover: HTMLElement | null = null, stopT = 0, leaveT = 0;
  const go = (to: number, now: boolean) => {
    if (to === x) return;
    const d = isNaN(x) ? 0 : Math.abs(to - x);
    const dur = now || !d ? 0 : Math.min(0.75, 0.2 + d / 800);
    // the screw's thread runs with the carriage: frames forward carry it left
    if (dur) dock.classList.toggle('m1-rev', to > x);
    car.style.transitionDuration = dur + 's';
    car.style.transform = `translateX(${to}px)`;
    x = to;
    clearTimeout(stopT);
    if (dur) { dock.classList.add('m1-run'); stopT = window.setTimeout(() => dock.classList.remove('m1-run'), dur * 1000); }
    else dock.classList.remove('m1-run');
  };
  const at = (b: HTMLElement | null) => (b && b.offsetWidth ? Math.round(b.offsetLeft + b.offsetWidth / 2) : PARK) - CAR / 2;
  const aim = (now = false) => go(at(hover ?? current()), now || !dock.classList.contains('m1-on'));
  for (const b of bays()) {
    b.addEventListener('pointerenter', () => { clearTimeout(leaveT); hover = b; aim(); });
    b.addEventListener('pointerleave', () => { if (hover !== b) return; hover = null; clearTimeout(leaveT); leaveT = window.setTimeout(() => aim(), 260); });
  }
  void machStrips().then((s) => {
    if (!s) { for (const e of [rail, dl, dr, car]) e.remove(); return; }
    rail.style.backgroundImage = `url(${s.rail})`; dl.style.backgroundImage = `url(${s['drum.l']})`;
    dr.style.backgroundImage = `url(${s['drum.r']})`; car.style.backgroundImage = `url(${s.car})`;
    aim(true); dock.classList.add('m1-on');
  });
  return { aim };
}

let css = false;
function injectCSS() {
  if (css) return; css = true;
  const s = document.createElement('style');
  // the guide's lower lip sits on the console's top rim (the dock's top is 12 px under the console's); the drums'
  // centres are on the screw's axis (12 px down the guide)
  s.textContent = `
.h7-dock { --m1-t: -30px; }
.m1 { position: absolute; display: block; pointer-events: none; image-rendering: pixelated; background-repeat: no-repeat; background-position: 0 0; opacity: 0; transition: opacity .3s; }
.b8 .m1-on > .m1 { opacity: 1; }
.m1-rail { left: ${DRUM_X}px; right: ${DRUM_X}px; top: var(--m1-t); height: 26px; background-repeat: repeat-x; z-index: 2; }
.m1-drum { top: calc(var(--m1-t) - 6px); width: 36px; height: 44px; z-index: 4; }
.m1-l { left: ${DRUM_X - 18}px; } .m1-r { right: ${DRUM_X - 18}px; }
.m1-car { left: 0; top: var(--m1-t); width: ${CAR}px; height: ${CAR}px; z-index: 3; transition: transform .3s cubic-bezier(.45,0,.3,1), opacity .3s; }
.m1-run > .m1-rail { animation: m1-rail .24s steps(4) infinite; }
.m1-run > .m1-drum { animation: m1-drum .24s steps(4) infinite; }
.m1-run.m1-rev > .m1-rail, .m1-run.m1-rev > .m1-drum { animation-direction: reverse; }
@keyframes m1-rail { from { background-position-y: 0; } to { background-position-y: -104px; } }
@keyframes m1-drum { from { background-position-y: 0; } to { background-position-y: -176px; } }
@media (prefers-reduced-motion: reduce) { .m1-car { transition: opacity .3s; } .m1-run > .m1 { animation: none !important; } }
`;
  document.head.append(s);
}
