// TEO'S NOTES (V9 2.2): once Teo is gone, every node the PATH opens arrives as one of his notebook cards: a picture and
// at most twelve words in his voice (PathNode.card). While he lives he says the words himself on the subtitle strip.
// The same card carries the rogue meter's reveal after the storm.
//   const notes = new Notes()     notes.show({ kicker, title, pic, words, sub? })     notes.dispose()
import { iconCanvas } from '../research/ui/icons';
import { itemIcon, ITEMS } from '../factory/items';
import { uiSfx } from '../ui/kit/sound';

export interface NoteCard { kicker: string; title: string; pic: string; icon?: string; words: string; sub?: string; big?: boolean }
const CSS = `
.tn9 { position: fixed; right: 24px; bottom: max(33vh, calc(var(--b8-h, 128px) + 166px)); z-index: 640; width: 300px; padding: 12px 14px 12px 12px; display: grid; grid-template-columns: 72px 1fr; gap: 4px 12px;
  background: #e9dcc0; color: #2a2118; border: 2px solid #5a4630; box-shadow: 0 3px 0 #2a2118, 0 10px 24px rgba(0,0,0,.45); transform: translateX(120%) rotate(1.5deg); transition: transform .45s cubic-bezier(.2,.8,.3,1); pointer-events: none; }
.tn9.on { transform: translateX(0) rotate(1.5deg); }
.tn9.big { left: 50%; right: auto; top: 24%; bottom: auto; width: 420px; grid-template-columns: 112px 1fr; transform: translate(-50%, -40px) scale(.94); opacity: 0; transition: transform .5s cubic-bezier(.2,.8,.3,1), opacity .4s; }
.tn9.big.on { transform: translate(-50%, 0) scale(1); opacity: 1; }
.tn9 .pic { grid-row: span 3; width: 72px; height: 72px; background: #d8c8a4; border: 2px solid #8a7656; display: grid; place-items: center; }
.tn9.big .pic { width: 112px; height: 112px; }
.tn9 .pic canvas, .tn9 .pic img { width: 64px; height: 64px; image-rendering: pixelated; }
.tn9.big .pic canvas, .tn9.big .pic img { width: 96px; height: 96px; }
.tn9 .kick { color: #8a4a2a; letter-spacing: 1px; }
.tn9 .ttl { color: #2a2118; }
.tn9 .wds { color: #3a3024; font-style: italic; }
.tn9 .sub { grid-column: 1 / -1; color: #a03020; margin-top: 4px; }
.tn9 .ttl, .tn9 .wds, .tn9 .sub { white-space: normal; }
body.cine-on .tn9, body.menu7 .tn9 { opacity: 0; }`;

export class Notes {
  private q: NoteCard[] = [];
  private el: HTMLDivElement | null = null;
  private busy = false;
  private timer = 0;
  /** how long a card stays, x its usual 5.2 s (7 s big): tests that shoot at a few frames a second raise it */
  linger = 1;
  constructor() {
    if (!document.getElementById('tn9-css')) { const s = document.createElement('style'); s.id = 'tn9-css'; s.textContent = CSS; document.head.append(s); }
  }
  /** a big card (a reveal: the rogue meter) goes before the small ones waiting */
  show(c: NoteCard) { if (c.big) this.q.unshift(c); else this.q.push(c); if (!this.busy) this.next(); }
  /** the picture: an item's icon ('i:<item>') or the PATH's pixel icon */
  private pic(c: NoteCard): HTMLElement {
    if (c.pic.startsWith('i:') && ITEMS[c.pic.slice(2)]) { const im = new Image(); im.src = itemIcon(c.pic.slice(2), 64); return im; }
    const src = iconCanvas(c.icon ?? 'nodes', 'phos'), cv = document.createElement('canvas');
    cv.width = src.width; cv.height = src.height; cv.getContext('2d')!.drawImage(src, 0, 0);
    return cv;
  }
  private next() {
    // a card waits out a playing scene (it would sit hidden under the film and time out unseen)
    if (this.q.length && document.body.classList.contains('cine-on')) { this.busy = true; this.timer = window.setTimeout(() => this.next(), 300); return; }
    const c = this.q.shift(); if (!c) { this.busy = false; return; }
    this.busy = true;
    const el = document.createElement('div'); el.className = 'tn9' + (c.big ? ' big' : '');
    const pic = document.createElement('div'); pic.className = 'pic'; pic.append(this.pic(c));
    const t = (cls: string, text: string, font = 'k7-t16') => { const e = document.createElement('div'); e.className = cls + ' ' + font; e.textContent = text; return e; };
    el.append(pic, t('kick', c.kicker), t('ttl', c.title.toUpperCase(), c.big ? 'k7-t32' : 'k7-t16'), t('wds', c.words));
    if (c.sub) el.append(t('sub', c.sub));
    document.body.append(el); this.el = el;
    requestAnimationFrame(() => el.classList.add('on'));
    uiSfx('scratch', 0.6);
    this.timer = window.setTimeout(() => {
      el.classList.remove('on');
      window.setTimeout(() => { el.remove(); if (this.el === el) this.el = null; this.next(); }, 500);
    }, (c.big ? 7000 : 5200) * this.linger);
  }
  dispose() { clearTimeout(this.timer); this.q = []; this.el?.remove(); this.el = null; this.busy = false; }
}
