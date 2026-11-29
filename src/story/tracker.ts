// THE QUEST TRACKER (HUD v8): an OBJECTIVES card under the top-left cluster, in the HUD's frame language (frame8.ts):
// a nameplate and a lamp in the hood, then up to three running quests, newest on top: the quest's icon (the giver's
// face for a talk), its name in amber and who gave it; each step as a line with its icon, what to do in words and its
// count (a lit tick when done); the reward as icons with amounts. A new quest slides in with a swish; a step counts
// with a pop; a finished quest turns green and slides away. When the column runs short of room (small screens) the
// older quests fold to their title line. It hides while a menu, a cinematic or a conversation has the screen.
// (Anno 1800's quest tracker, Frostpunk 2's objective list; Limbophobia's questTracker for the step icons.)
import type { Quests } from './quests';
import type { QuestDef, Step } from './questData';
import { QUEST } from './questData';
import { uiSfx } from '../ui/kit/sound';
import { stepIcon, DATA_ICON } from './icons';
import { itemIcon, ITEMS } from '../factory/items';
import { PEOPLE } from '../social/social';
import { NODE } from '../research/unlocks';
import { frame8, installFrame8CSS, type Frame8 } from '../ui/hud7/frame8';
import { installKitStyle } from '../ui/kit/style';

const CSS = `.qt7 { position: fixed; left: var(--qt7-x, 12px); top: var(--qt7-y, 120px); z-index: 600; width: 400px; pointer-events: none; transition: opacity .3s; }
.qt7.empty { display: none; }
.qt7 .q8-box { position: relative; padding: 34px 16px 12px; display: flex; flex-direction: column; gap: 8px; pointer-events: auto; }
.qt7 .qr { position: relative; display: flex; flex-direction: column; gap: 3px; transition: transform .35s cubic-bezier(.25,1.4,.5,1), opacity .35s; }
.qt7 .qr + .qr { padding-top: 8px; box-shadow: inset 0 2px 0 #060708, inset 0 3px 0 rgba(150,160,150,.18); }
.qt7 .qr.in { transform: translateX(-40px); opacity: 0; }
.qt7 .qr.out { transform: translateX(-60px); opacity: 0; }
.qt7 .qr.pop { animation: qt7pop .4s steps(6); }
@keyframes qt7pop { 0% { transform: scale(1.04) translateY(-2px); } 100% { transform: none; } }
.qt7 .q8-h { display: grid; grid-template-columns: 28px 1fr auto; column-gap: 8px; align-items: center; }
.qt7 .q8-ic { width: 28px; height: 28px; image-rendering: pixelated; display: block; }
.qt7 .q8-t { white-space: normal; }
.qt7 .qr.done .q8-t { color: var(--k8-good); }
.qt7 .q8-s { display: grid; grid-template-columns: 20px 1fr auto; column-gap: 8px; align-items: center; padding-left: 36px; }
.qt7 .q8-s canvas, .qt7 .q8-s img { width: 20px; height: 20px; image-rendering: pixelated; display: block; }
.qt7 .q8-s .k8-val { white-space: normal; }
.qt7 .q8-s.ok .k8-val { color: #9aa294; text-decoration: line-through; text-decoration-color: rgba(154,162,148,.6); }
.qt7 .q8-n { color: #ffe7a8; }
.qt7 .q8-s.ok .q8-n { color: var(--k8-good); }
.qt7 .q8-r { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; padding-left: 36px; }
.qt7 .q8-r span { display: inline-flex; align-items: center; gap: 3px; }
.qt7 .q8-r canvas, .qt7 .q8-r img { width: 18px; height: 18px; image-rendering: pixelated; }
.qt7 .qr.fold .q8-s, .qt7 .qr.fold .q8-r { display: none; }
body.cine-on .qt7, body.talk7 .qt7, body.menu7 .qt7, body.ev-on .qt7 { opacity: 0; }
body:has(.sub7.on) .qt7 { opacity: 0; transition: opacity .2s; }
body:has(.sub7.on) .qt7 .q8-box, body.cine-on .qt7 .q8-box, body.talk7 .qt7 .q8-box, body.menu7 .qt7 .q8-box { pointer-events: none; }`;
const imgs = new Map<string, HTMLImageElement>();
const itemImg = (id: string) => { let im = imgs.get(id); if (!im) { im = new Image(); im.src = itemIcon(id, 32); imgs.set(id, im); } return im.cloneNode() as HTMLImageElement; };
const cvOf = (src: HTMLCanvasElement) => { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d')!.drawImage(src, 0, 0); return c; };
const who = (id: string) => PEOPLE[id]?.short ?? id.toUpperCase();
/** a step in words: what to do */
export function stepWords(s: Step): string {
  const [k, arg] = s.k.split(':');
  switch (k) {
    case 'talk': return `Talk to ${arg ? who(arg) : s.text}`;
    case 'gift': return `Give ${arg ? who(arg) : s.text} a gift`;
    case 'scan': return 'Scan new things';
    case 'sample': return arg ? `Sample a ${arg}` : 'Take samples';
    case 'open': return `Open ${s.text.toUpperCase()}`;
    case 'unlock': return `Learn ${(NODE[arg]?.name ?? s.text).toUpperCase()}`;
    case 'unlocks': return 'Learn a new skill';
    case 'enter': return 'Go inside the pod';
    case 'decor': return arg ? `Place the ${s.text.toLowerCase()}` : s.text === 'Build' ? 'Build a piece in the pod' : 'Place decor in the pod';
    case 'build': return arg ? `Build a ${arg}` : 'Raise a building';
    case 'order': return 'Give the crew orders';
    case 'place': return `Raise a ${arg ?? s.text.toLowerCase()}`;
    case 'fit': return 'Fit an arm or a drone';
    case 'know': return `Gather ${s.text} knowledge`;
    case 'close': return `Grow closer to ${arg ? who(arg) : s.text}`;
    default: return s.text;
  }
}

interface Row { id: string; el: HTMLDivElement; sig: string; done: boolean }
export class Tracker {
  private root: HTMLDivElement; private box: HTMLDivElement; private fr: Frame8 | null = null;
  private rows = new Map<string, Row>();
  private timer = 0; private lastH = 0;
  constructor(readonly quests: Quests) {
    installKitStyle(); installFrame8CSS();
    if (!document.getElementById('qt7-css')) { const s = document.createElement('style'); s.id = 'qt7-css'; s.textContent = CSS; document.head.append(s); }
    this.root = document.createElement('div'); this.root.className = 'qt7 empty';
    this.box = document.createElement('div'); this.box.className = 'q8-box';
    this.root.append(this.box); document.body.append(this.root);
    quests.on('start', (d: { id: string }) => { this.add(d.id); uiSfx('swishIn', 0.6); });
    quests.on('step', (d: { id: string }) => { const r = this.rows.get(d.id); if (r) { r.el.classList.remove('pop'); void r.el.offsetWidth; r.el.classList.add('pop'); uiSfx('tick', 0.8, 1.3); } this.paintAll(); });
    quests.on('done', (d: { id: string }) => { const r = this.rows.get(d.id); if (r) { r.done = true; this.paint(r); uiSfx('confirm', 0.8); setTimeout(() => { r.el.classList.add('out'); setTimeout(() => { r.el.remove(); this.rows.delete(d.id); this.layout(); }, 400); }, 2600); } });
    for (const a of quests.active().reverse()) this.add(a.q.id);
    this.timer = window.setInterval(() => { this.paintAll(); this.layout(); }, 500);
  }
  private add(id: string) {
    if (this.rows.has(id)) return;
    const el = document.createElement('div'); el.className = 'qr in';
    this.box.prepend(el);
    const r: Row = { id, el, sig: '', done: false };
    this.rows.set(id, r);
    this.paint(r);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('in')));
    // three at most: the oldest folds away
    const live = [...this.rows.values()].filter((x) => !x.done);
    if (live.length > 3) { const old = live[0] === r ? live[1] : live.find((x) => x !== r)!; old.el.classList.add('out'); setTimeout(() => { old.el.remove(); this.rows.delete(old.id); this.layout(); }, 400); }
    this.layout();
  }
  /** fold the older quests to their title line while the card would run into the bottom console */
  private layout() {
    const rows = [...this.box.children] as HTMLElement[];
    this.root.classList.toggle('empty', rows.length === 0);
    if (!rows.length) return;
    // in the HUD's own (zoomed) px: the card scales with the HUD on big screens
    const z = (this.root as unknown as { currentCSSZoom?: number }).currentCSSZoom || 1;
    const top = this.root.getBoundingClientRect().top / z, barH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--b8-h')) || 140;
    const room = innerHeight / z - barH - 16 - top;
    for (const e of rows) e.classList.remove('fold');
    for (let i = rows.length - 1; i >= 1 && this.box.offsetHeight > room; i--) rows[i].classList.add('fold');
    if (this.box.offsetHeight > room && rows[0]) rows[0].querySelectorAll<HTMLElement>('.q8-r').forEach((e) => (e.style.display = 'none'));
    else rows[0]?.querySelectorAll<HTMLElement>('.q8-r').forEach((e) => (e.style.display = ''));
    this.root.style.visibility = this.box.offsetHeight > room + 4 && room < 60 ? 'hidden' : '';
    if (!this.fr) this.fr = frame8(this.box, { tone: 'gun', plate: 'OBJECTIVES', lamps: ['amber'], seed: 47, guards: false });
    const h = this.box.offsetHeight; if (h !== this.lastH) { this.lastH = h; requestAnimationFrame(() => this.fr?.repaint()); }
  }
  private paintAll() { for (const r of this.rows.values()) this.paint(r); }
  private paint(r: Row) {
    const q = QUEST[r.id]; if (!q) return;
    const live = this.quests.active().find((a) => a.q.id === r.id);
    const n = live?.n ?? q.steps.map((s) => s.n ?? 1);
    const sig = [n.join(','), r.done].join('|');
    if (sig === r.sig) return;
    r.sig = sig;
    paintRow(r.el, q, n, r.done);
    requestAnimationFrame(() => this.layout());
  }
  dispose() { clearInterval(this.timer); this.fr?.dispose(); this.root.remove(); }
}

/** one quest: icon, title, giver; steps in words with counts; the reward as icons */
function paintRow(el: HTMLDivElement, q: QuestDef, n: number[], done: boolean) {
  el.classList.toggle('done', done);
  const fold = el.classList.contains('fold');
  el.replaceChildren();
  if (fold) el.classList.add('fold');
  const h = document.createElement('div'); h.className = 'q8-h';
  const ic = cvOf(stepIcon(q.icon, q.giver)); ic.className = 'q8-ic';
  const t = document.createElement('span'); t.className = 'k8-label q8-t'; t.textContent = q.title;
  const g = document.createElement('span'); g.className = 'k8-cap'; g.textContent = done ? 'DONE' : who(q.giver);
  h.append(ic, t, g); el.append(h);
  q.steps.forEach((s, i) => {
    const need = s.n ?? 1, have = Math.min(need, n[i] ?? 0), ok = have >= need;
    const row = document.createElement('div'); row.className = 'q8-s' + (ok ? ' ok' : '');
    const si = cvOf(s.k.startsWith('talk:') ? stepIcon('talk', s.k.slice(5)) : s.k.startsWith('gift:') ? stepIcon('gift') : stepIcon(s.icon, q.giver));
    const w = document.createElement('span'); w.className = 'k8-val'; w.textContent = stepWords(s);
    const c = document.createElement('span'); c.className = 'k8-val q8-n'; c.textContent = ok ? 'DONE' : need > 1 ? `${have} / ${need}` : '';
    row.append(si, w, c); el.append(row);
  });
  const r = q.reward, rw = document.createElement('div'); rw.className = 'q8-r';
  const lab = document.createElement('span'); lab.className = 'k8-cap'; lab.textContent = 'REWARD'; rw.append(lab);
  for (const k in r.know ?? {}) { const s = document.createElement('span'); const i = cvOf(stepIcon(DATA_ICON[k])); const v = document.createElement('b'); v.className = 'k8-val'; v.style.color = '#9fe0ff'; v.textContent = `+${r.know![k as keyof typeof r.know]} ${k.toUpperCase()}`; s.append(i, v); rw.append(s); }
  for (const id in r.items ?? {}) { if (!ITEMS[id]) continue; const s = document.createElement('span'); const v = document.createElement('b'); v.className = 'k8-val'; v.textContent = `${r.items![id]} ${ITEMS[id].name}`; s.append(itemImg(id), v); rw.append(s); }
  for (const id in r.close ?? {}) { const s = document.createElement('span'); const v = document.createElement('b'); v.className = 'k8-val'; v.style.color = '#ff9a8a'; v.textContent = `+${r.close![id]} BOND ${who(id)}`; s.append(cvOf(stepIcon('talk', id)), v); rw.append(s); }
  if (rw.children.length > 1) el.append(rw);
}
