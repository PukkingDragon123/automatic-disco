// THE SUBTITLE BAR (HUD v8; no speech bubbles, Limbophobia's rule). A wide cinematic band above the bottom console, in
// the HUD's frame language (frame8.ts: a dark housing): the speaker's PORTRAIT large in a glass well (their own rig,
// whole pixels at 3x; UNIT 07's own lines show the pod), their name on a plate in their colour, the line in Alagard
// 16 typed out with a soft tick (readable, never huge), and a skip hint. Choices are real push keys in the band (the
// 3D icon, the word, the number key on a cream cap), keys 1-4 or click; Esc picks the last. Click the band (or Space
// while talking) to skip. Frostpunk 2's and Against the Storm's dialogue bands, Disco Elysium's portrait framing.
//   subs.say(who, text, o?)       queue a line (who: a social id, or null for UNIT 07's own readout)
//   subs.lines(who, [..])         queue several
//   subs.choose(opts): Promise<i> show choices and wait (Esc picks the last)
//   subs.clear()                  stop everything
import { bitReady } from '../ui/kit/bitfont';
import { uiSfx } from '../ui/kit/sound';
import { iconCanvas } from '../research/ui/icons';
import { portrait, portraitHi } from './portrait';
import { hudIconBitmap, hudIcon, ICON3D_ALIAS } from '../ui/hud7/icons3d';
import { PEOPLE } from './social';
import { pkey, type PKey } from '../ui/kit/panel';
import { installFrame8CSS } from '../ui/hud7/frame8';
import { skinSub, keepBezel } from '../ui/hud7/sub9';
import { installKitStyle } from '../ui/kit/style';

export interface Choice { icon: string | HTMLCanvasElement; label: string; key?: string; dim?: boolean }
interface Line { who: string | null; text: string; t: number; dur: number; shown: number }
const FACE = 96;

const CSS = `
.sub7 { position: fixed; left: 50%; bottom: var(--sub7-y, calc(var(--b8-h, 128px) + 14px)); width: min(820px, calc(100vw / var(--h8z, 1) - 40px)); transform: translate(-50%, 14px); z-index: 640; pointer-events: none;
  opacity: 0; transition: opacity .22s ease-out, transform .28s cubic-bezier(.2,.9,.3,1.2); }
.sub7.on { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
.sub7 .s8-box { position: relative; display: grid; grid-template-columns: ${FACE}px 1fr; column-gap: 16px; padding: 14px 18px 14px 16px; min-height: ${FACE + 28}px; box-sizing: border-box; cursor: pointer; }
.sub7 .s8-face { position: relative; width: ${FACE}px; height: ${FACE}px; overflow: hidden; align-self: start; background: radial-gradient(ellipse 70% 70% at 40% 35%, #2a3440, #0a0d12 75%); }
.sub7 .s8-face canvas { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); image-rendering: pixelated; display: block; }
.sub7 .s8-face canvas.s8-hi { image-rendering: auto; }
.sub7 .s8-col { min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.sub7 .s8-head { display: flex; align-items: baseline; gap: 10px; }
.sub7 .s8-name { font-size: 16px; }
.sub7 .s8-role { flex: 1; }
.sub7 .s8-skip { opacity: .8; }
.sub7 .s8-text { white-space: normal; font-size: 16px; line-height: 22px; min-height: 44px; color: #f4ecd6; text-shadow: 1px 1px 0 #08090c; }
.sub7 .s8-text i { font-style: normal; opacity: 0; }
.sub7 .s7-opts { display: flex; flex-wrap: wrap; gap: 8px 10px; margin-top: 4px; }
.sub7 .s7-opts:empty { display: none; }
.sub7 .s7-opt { opacity: 0; transform: translateY(8px); animation: s7in .28s cubic-bezier(.3,1.5,.5,1) forwards; }
.sub7 .s7-opt.dim { filter: saturate(.3) brightness(.7); }
.sub7 .s7-opt .s8-num { display: inline-block; margin-right: 2px; padding: 0 4px; color: #1a1408; text-shadow: none; background: #f2e6c0; line-height: 16px; box-shadow: inset -1px -2px 0 #8a8068, 0 0 0 1px #0a0b0c; }
.sub7 .s7-opt .s8-oic { width: 26px; height: 26px; image-rendering: auto; }
.sub7 .s7-hint { flex-basis: 100%; color: #b8b09a; margin-top: 2px; }
@keyframes s7in { to { opacity: 1; transform: none; } }
`;
export class Subs {
  private el: HTMLDivElement; private box: HTMLDivElement; private faceW: HTMLDivElement; private nameEl: HTMLSpanElement; private roleEl: HTMLSpanElement; private textEl: HTMLDivElement; private skipEl: HTMLSpanElement;
  private opts: HTMLDivElement; private fr: { repaint(): void; dispose?(): void } | null = null;
  private q: Line[] = []; private cur: Line | null = null;
  private raf = 0; private last = performance.now(); private shownChars = -1;
  private pick: ((i: number) => void) | null = null;
  /** a voice for a line (Web Speech, the crew's cspeak) */
  voice: ((who: string, text: string) => void) | null = null;
  /** an actor's mouth and hands while their line plays */
  onLine: ((who: string, sec: number) => void) | null = null;
  constructor() {
    installKitStyle(); installFrame8CSS();
    if (!document.getElementById('sub7-css')) { const s = document.createElement('style'); s.id = 'sub7-css'; s.textContent = CSS; document.head.append(s); }
    this.el = document.createElement('div'); this.el.className = 'sub7';
    this.box = document.createElement('div'); this.box.className = 's8-box';
    this.faceW = document.createElement('div'); this.faceW.className = 's8-face';
    const col = document.createElement('div'); col.className = 's8-col';
    const head = document.createElement('div'); head.className = 's8-head';
    this.nameEl = document.createElement('span'); this.nameEl.className = 'k8-label s8-name';
    this.roleEl = document.createElement('span'); this.roleEl.className = 'k8-cap s8-role';
    this.skipEl = document.createElement('span'); this.skipEl.className = 'k8-cap s8-skip'; this.skipEl.textContent = 'CLICK: NEXT';
    head.append(this.nameEl, this.roleEl, this.skipEl);
    this.textEl = document.createElement('div'); this.textEl.className = 'k8-val s8-text';
    this.opts = document.createElement('div'); this.opts.className = 's7-opts';
    col.append(head, this.textEl, this.opts);
    this.box.append(this.faceW, col);
    this.el.append(this.box);
    document.body.append(this.el);
    this.box.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (!this.pick && this.cur) { this.skip(); uiSfx('tick', 0.4); } });
    addEventListener('keydown', this.onKey, true);
    void bitReady().then(() => { this.shownChars = -1; });
  }
  get busy() { return !!this.cur || this.q.length > 0; }
  get choosing() { return !!this.pick; }
  say(who: string | null, text: string, o: { dur?: number } = {}) {
    const dur = o.dur ?? Math.max(2.4, Math.min(7, 1.2 + text.length * 0.055));
    this.q.push({ who, text, t: 0, dur, shown: 0 });
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  }
  lines(who: string | null, ls: string[]) { for (const l of ls) this.say(who, l); }
  /** skip the line that is playing (a click on the band, Space while talking) */
  skip() { if (this.cur) { if (this.cur.shown < this.cur.text.length) this.cur.shown = this.cur.text.length; else this.cur.t = this.cur.dur; } }
  clear() { this.q = []; this.cur = null; this.paint(); this.hide(); this.endChoice(-1); }
  /** drop one speaker's lines, waiting and playing (someone who can no longer speak) */
  drop(who: string) { this.q = this.q.filter((l) => l.who !== who); if (this.cur?.who === who) this.cur.t = this.cur.dur; }
  private show() { if (!this.el.classList.contains('on')) { this.el.classList.add('on'); uiSfx('swishIn', 0.3); } if (!this.fr) requestAnimationFrame(() => { if (!this.fr && this.el.isConnected) this.fr = skinSub(this.box, this.faceW); }); }
  private hide() { this.el.classList.remove('on'); }
  /** offer choices and wait for one */
  choose(list: Choice[]): Promise<number> {
    this.endChoice(-1);
    this.opts.replaceChildren();
    list.forEach((c, i) => {
      const ic = choiceIcon(c);
      const b: PKey = pkey(c.label.toUpperCase(), () => this.endChoice(i), { h: 36, tone: 'cream', lamp: false, sound: 'click', icon: ic ?? undefined });
      b.classList.add('s7-opt'); if (c.dim) b.classList.add('dim'); b.style.animationDelay = i * 0.06 + 's';
      const num = document.createElement('b'); num.className = 's8-num k7-t16'; num.textContent = String(i + 1);
      b.querySelector('.kkey-t')?.prepend(num);
      b.style.width = (parseInt(b.style.width, 10) + 22) + 'px';
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.opts.append(b);
    });
    // what the player can do while the choices wait (the dock, the map and the rest still answer: a dock mode or Esc
    // ends the conversation)
    const hint = document.createElement('div'); hint.className = 's7-hint k8-cap';
    hint.textContent = `1-${list.length} OR CLICK TO ANSWER  ·  ESC: ${list[list.length - 1]?.label ?? 'LEAVE'}`;
    this.opts.append(hint);
    this.skipEl.textContent = 'CHOOSE';
    this.show(); requestAnimationFrame(() => this.fr?.repaint());
    return new Promise((res) => { this.pick = res; });
  }
  private endChoice(i: number) { const p = this.pick; this.pick = null; this.opts.replaceChildren(); this.skipEl.textContent = 'CLICK: NEXT'; requestAnimationFrame(() => this.fr?.repaint()); if (p) p(i); if (!this.cur && !this.q.length) this.hide(); }
  private onKey = (e: KeyboardEvent) => {
    if (!this.pick) return;
    const n = Number(e.key);
    const count = this.opts.querySelectorAll('.s7-opt').length;
    if (n >= 1 && n <= count) { e.preventDefault(); e.stopPropagation(); uiSfx('click'); this.endChoice(n - 1); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); uiSfx('back'); this.endChoice(count - 1); }
  };
  private tick = (now: number) => {
    this.raf = 0;
    const dt = Math.max(0, Math.min(0.3, (now - this.last) / 1000)); this.last = now;
    if (!this.cur && this.q.length) {
      this.cur = this.q.shift()!; this.shownChars = -1;
      if (this.cur.who) { this.voice?.(this.cur.who, this.cur.text); this.onLine?.(this.cur.who, this.cur.dur); }
      this.paintWho(); this.show();
    }
    const c = this.cur;
    if (c) {
      c.t += dt;
      const before = Math.floor(c.shown);
      c.shown = Math.min(c.text.length, c.shown + dt * 42);
      if (Math.floor(c.shown) !== before && Math.floor(c.shown) % 3 === 0 && c.shown < c.text.length) uiSfx('tick', 0.25, 1.5 + Math.random() * 0.3);
      if (Math.floor(c.shown) !== this.shownChars) this.paint();
      this.el.classList.toggle('talk', c.shown < c.text.length);
      if (c.t >= c.dur) { this.cur = null; if (!this.q.length && !this.pick) this.hide(); }
    }
    if (this.cur || this.q.length) this.raf = requestAnimationFrame(this.tick);
  };
  private paintWho() {
    const id = this.cur?.who ?? null;
    const p = id ? PEOPLE[id] : null;
    const hi = id ? portraitHi(id, FACE) : null, face = !hi && id ? portrait(id) : null;
    this.faceW.replaceChildren(...keepBezel(this.faceW));
    if (hi) { hi.classList.add('s8-hi'); this.faceW.append(hi); }
    else if (face) {
      const cv = document.createElement('canvas'); cv.width = face.width; cv.height = face.height; cv.getContext('2d')!.drawImage(face, 0, 0);
      cv.style.width = face.width * 3 + 'px'; cv.style.height = face.height * 3 + 'px'; this.faceW.append(cv);
    } else this.faceW.append(hudIcon(id ? 'worker' : 'pod', 72));
    this.nameEl.textContent = p ? p.name.toUpperCase() : id ? id.toUpperCase() : 'UNIT 07';
    this.nameEl.style.color = p?.col ?? '#9fe0ff';
    this.roleEl.textContent = !id ? 'POD AI · READOUT' : id === 'guide' ? 'UNAA PATHFINDER · SURVEY LEAD' : p ? 'UNAA' : '';
  }
  private paint() {
    const c = this.cur;
    this.shownChars = c ? Math.floor(c.shown) : -1;
    if (!c) { this.textEl.textContent = ''; return; }
    // the whole line is laid out from the start (the rest invisible), so the band never grows while it types
    const n = Math.floor(c.shown), shown = document.createTextNode(c.text.slice(0, n)), rest = document.createElement('i'); rest.textContent = c.text.slice(n);
    this.textEl.replaceChildren(shown, rest);
  }
  dispose() { removeEventListener('keydown', this.onKey, true); if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; this.q = []; this.cur = null; const p = this.pick; this.pick = null; p?.(-1); this.fr?.dispose?.(); this.el.remove(); }
}
/** the TALK verbs as objects: TALK a scroll of what he knows, LEAVE the close disc */
const CHOICE3D: Record<string, string> = { brain: 'scroll', telescope: 'close' };
function choiceIcon(c: Choice): HTMLCanvasElement | null {
  const m3 = typeof c.icon === 'string' ? (CHOICE3D[c.icon] ?? ICON3D_ALIAS[c.icon]) : null;
  const d = Math.max(1, Math.min(3, devicePixelRatio || 1));
  const src = m3 ? hudIconBitmap(m3, Math.round(26 * d)) : typeof c.icon === 'string' ? iconCanvas(c.icon, 'phos') : c.icon;
  if (!src) return null;
  const cv = document.createElement('canvas'); cv.className = 's8-oic'; cv.width = cv.height = Math.round(26 * d);
  const g = cv.getContext('2d')!; g.imageSmoothingEnabled = !!m3 || src.width > cv.width; g.drawImage(src, 0, 0, cv.width, cv.height);
  cv.style.width = cv.style.height = '26px';
  return cv;
}
