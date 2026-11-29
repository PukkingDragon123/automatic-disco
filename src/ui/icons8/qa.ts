// ICONS v8 QA: /src/ui/icons8/qa.html?set=hud|ship|marks|research|all [&names=a,b] [&old=0] [&sizes=24,32,48,96] [&cols=n]
// [&oldsz=48] each cell: the name, the OLD render (toon pixel-art, 48 css px) and the NEW studio render at each size (device px)
import { iconBitmap, ICONS8_NAMES, IconLive, iconModel } from './index';
import { legacyHudIconBitmap, MARK_NAMES, ICON3D_STATE } from '../hud7/icons3d';
import { MORE_NAMES } from '../hud7/icons3dMore';
import { ITEM_IDS } from './items';
import { itemIcon, setItemPicture } from '../../factory/items';

const P = new URLSearchParams(location.search);
const SETS: Record<string, string[]> = {
  hud: ['dial', 'pause', 'x1', 'x2', 'x3', 'battery', 'o2', 'close', 'lock', 'compass', 'globe', 'coins', 'gift', 'bunk', 'helix', 'pick', 'bolt', 'dish', 'wrench', 'worker', 'building', 'drone'],
  ship: ['meal', 'badge', 'flask', 'scroll', 'medkit', 'film', 'crate', 'cross', 'core', 'gear', 'scanner'],
  marks: MARK_NAMES,
  research: MORE_NAMES,
  items: ITEM_IDS.map((i) => 'item:' + i),
  dock: ['dock_build', 'dock_research', 'dock_troops', 'dock_lab', 'dock_ship'],
};
SETS.all = [...new Set([...SETS.dock, ...SETS.hud, ...SETS.ship, ...SETS.marks, ...SETS.research])];
const names = P.get('names')?.split(',') ?? SETS[P.get('set') ?? 'hud'] ?? SETS.hud;
const sizes = (P.get('sizes') ?? '24,32,48,96').split(',').map(Number);
const showOld = P.get('old') !== '0', oldSz = Number(P.get('oldsz') ?? 48);
const dpr = Math.min(3, devicePixelRatio || 1);
const app = document.getElementById('app')!;
app.style.cssText = `display:grid;grid-template-columns:repeat(${P.get('cols') ?? 4},auto);gap:6px 18px;padding:10px;align-items:end`;
const put = (bm: HTMLCanvasElement | null, css: number, into: HTMLElement) => { const c = document.createElement('canvas'); c.width = Math.round(css * dpr); c.height = Math.round(css * dpr); c.style.cssText = `width:${css}px;height:${css}px`; if (bm) c.getContext('2d')!.drawImage(bm, 0, 0, c.width, c.height); into.append(c); };
const cells = names.map((n) => {
  const el = document.createElement('div'); el.style.cssText = 'display:flex;align-items:flex-end;gap:6px';
  const lab = document.createElement('div'); lab.textContent = n; lab.style.cssText = 'width:62px;text-align:right;align-self:center;color:#b8b090';
  el.append(lab); app.append(el); return { n, el };
});
let i = 0;
const t0 = performance.now();
function step() {
  const c = cells[i++]; if (!c) { (window as unknown as { __done: number }).__done = performance.now() - t0; document.title = 'done'; return; }
  const st = ICON3D_STATE[c.n] ?? '';
  if (showOld && c.n.startsWith('item:')) { setItemPicture(null); const im = new Image(); im.src = itemIcon(c.n.slice(5) as never, Math.round(oldSz * dpr)); im.style.cssText = `width:${oldSz}px;height:${oldSz}px;image-rendering:pixelated`; c.el.append(im); const sep = document.createElement('div'); sep.style.cssText = `width:1px;height:${oldSz}px;background:#3a4440`; c.el.append(sep); }
  else if (showOld) { put(legacyHudIconBitmap(c.n, Math.round(oldSz * dpr), st), oldSz, c.el); const sep = document.createElement('div'); sep.style.cssText = `width:1px;height:${oldSz}px;background:#3a4440`; c.el.append(sep); }
  for (const s of sizes) put(iconBitmap(c.n, Math.round(s * dpr), st), s, c.el);
  requestAnimationFrame(step);
}
requestAnimationFrame(step);
void ICONS8_NAMES;
// &live=name: a hovered IconLive turning (checks the live path), beside its still
const live = P.get('live');
if (live) {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;right:10px;bottom:10px;display:flex;gap:10px;background:#141a18;padding:8px';
  const a = new IconLive(() => iconModel(live)!, { w: 128, h: 116 }), b = new IconLive(() => iconModel(live)!, { w: 128, h: 116 });
  box.append(a.cv, b.cv); document.body.append(box); setTimeout(() => b.hot(true), 500);
}
