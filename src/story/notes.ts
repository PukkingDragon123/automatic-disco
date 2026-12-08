// TEO'S NOTES (V9 2.2): once Teo is gone, every node the PATH opens arrives as one of his notebook cards: a picture and
// at most twelve words in his voice (PathNode.card). While he lives he says the words himself on the subtitle strip.
// The same card carries the rogue meter's reveal after the storm.
//   const notes = new Notes()     notes.show({ kicker, title, pic, words, sub? })     notes.dispose()
// The card is a torn-out notebook page painted by the kit (ui/kit/mat.ts paper plate, 2x art pixels): a strip of tape
// over its top edge, a sunk well for the picture, a faded red rule under the kicker; the text is printed ink on it
// (the kit's pixel fonts at their own sizes, no outline). The picture is the node's own: an item's icon ('i:'), the
// building's illustration ('b:', ui/build/art) or the PATH icon in sepia ink.
import { iconCanvas, type Pal } from '../research/ui/icons';
import { itemIcon, ITEMS } from '../factory/items';
import { FDEFS, type FKind } from '../factory/defs';
import { art } from '../ui/build/art';
import { plate, skin } from '../ui/kit/mat';
import { uiSfx } from '../ui/kit/sound';

export interface NoteCard { kicker: string; title: string; pic: string; icon?: string; words: string; sub?: string; big?: boolean }
/** sepia ink for the PATH icons on the paper: outline, shadow, base, lit, glint, accent, accent lit */
const SEPIA: Pal = [0x1c140c, 0x4a3826, 0x6e5638, 0x947a52, 0xefe4c8, 0xa04a2a, 0xc8784a];
/** the picture well, art px (the card is painted at 2x): small and big cards */
const WELL = { s: { x: 6, y: 7, w: 38, h: 38 }, b: { x: 7, y: 8, w: 58, h: 58 } };
const CSS = `
.tn9 { position: fixed; right: 24px; bottom: max(33vh, calc(var(--b8-h, 128px) + 166px)); z-index: 37; width: 320px; box-sizing: border-box; min-height: 104px;
  padding: 14px 16px 14px 100px; display: flex; flex-direction: column; gap: 4px; color: #2a2118;
  filter: drop-shadow(0 4px 0 rgba(10,8,6,.55)) drop-shadow(0 10px 14px rgba(0,0,0,.35)); transform: translateX(calc(100% + 40px)); transition: transform .42s cubic-bezier(.2,.85,.3,1.05); pointer-events: none; }
.tn9.on { transform: translateX(0); }
.tn9.big { left: max(50%, 700px); right: auto; top: 22%; bottom: auto; width: 456px; min-height: 148px; padding: 16px 20px 16px 148px; transform: translate(-50%, -32px); opacity: 0; transition: transform .5s cubic-bezier(.2,.85,.3,1.05), opacity .35s; }
.tn9.big.on { transform: translate(-50%, 0); opacity: 1; }
.tn9 > * { position: relative; z-index: 1; }
.tn9 .pic { position: absolute; left: ${WELL.s.x * 2 + 4}px; top: ${WELL.s.y * 2 + 4}px; width: ${WELL.s.w * 2 - 8}px; height: ${WELL.s.h * 2 - 8}px; display: grid; place-items: center; }
.tn9.big .pic { left: ${WELL.b.x * 2 + 4}px; top: ${WELL.b.y * 2 + 4}px; width: ${WELL.b.w * 2 - 8}px; height: ${WELL.b.h * 2 - 8}px; }
.tn9 .pic canvas, .tn9 .pic img { width: 64px; height: 64px; image-rendering: pixelated; object-fit: contain; }
.tn9 .pic img.art { width: 64px; height: 48px; }
.tn9.big .pic canvas, .tn9.big .pic img { width: 96px; height: 96px; }
.tn9.big .pic img.art { width: 96px; height: 72px; }
.tn9 .k7-t16, .tn9 .k7-t32, .tn9 .k7-t48 { text-shadow: 0 1px 0 rgba(255,250,232,.45); white-space: normal; }
.tn9 .kick { color: #8e3f24; height: 18px; margin-bottom: 4px; }
.tn9 .ttl { color: #1f170e; overflow-wrap: anywhere; }
.tn9 .ttl.k7-t32 { line-height: 28px; }
.tn9 .ttl.k7-t48 { line-height: 42px; }
.tn9 .wds { color: #4a3a26; line-height: 20px; }
.tn9 .wds::before { content: '\\201C'; } .tn9 .wds::after { content: '\\201D'; }
.tn9 .sub { align-self: flex-start; margin-top: 4px; padding: 3px 6px 1px; color: #a3301c; box-shadow: inset 0 0 0 2px #a3301c; line-height: 18px; }
body.cine-on .tn9, body.menu7 .tn9 { opacity: 0; }`;

/** the page: paper, the tape strip over the top edge, the picture's sunk well, the kicker's faded red rule */
function page(big: boolean, seed: number) {
  const W = big ? WELL.b : WELL.s;
  return (w: number, h: number) => {
    const P = plate(w, h, { mat: 'paper', seed, chamfer: 2, wear: 0.7, lip: 1, grime: 0.25 });
    // the well: a shade darker, its top-left edge in shadow and its bottom-right catching the light
    for (let y = W.y; y < W.y + W.h; y++) for (let x = W.x; x < W.x + W.w; x++) P.shade(x, y, 0.86);
    P.hl(W.x, W.x + W.w - 1, W.y, 0x6a5436); P.vl(W.x, W.y, W.y + W.h - 1, 0x6a5436);
    P.hl(W.x + 1, W.x + W.w - 2, W.y + 1, 0x9a8258, 140); P.vl(W.x + 1, W.y + 1, W.y + W.h - 2, 0x9a8258, 140);
    P.hl(W.x, W.x + W.w - 1, W.y + W.h, 0xfbf1d6, 200); P.vl(W.x + W.w, W.y, W.y + W.h, 0xfbf1d6, 200);
    // the kicker's rule: faded red ink under the first line
    const ry = big ? 18 : 17, rx = W.x + W.w + 6;
    P.hl(rx, w - 8, ry, 0xc0806a, 190); P.hl(rx, w - 10, ry + 1, 0xd8a890, 90);
    // tape across the top edge, a little off centre, its ends torn
    const tw = big ? 30 : 24, tx = Math.round(w * 0.56 - tw / 2);
    for (let y = 0; y < 7; y++) for (let x = 0; x < tw; x++) {
      const torn = (x === 0 || x === tw - 1) && (y + seed) % 2 === 0;
      if (!torn) P.set(tx + x, y, y === 6 ? 0xb8ae88 : (x + y * 3 + seed) % 7 === 0 ? 0xe9e2c0 : 0xdcd4ae, y === 6 ? 150 : 175);
    }
    return P;
  };
}

export class Notes {
  private q: NoteCard[] = [];
  private el: HTMLDivElement | null = null;
  private busy = false;
  private timer = 0;
  private seed = 1;
  /** how long a card stays, x its usual 5.2 s (7 s big): tests that shoot at a few frames a second raise it */
  linger = 1;
  constructor() {
    if (!document.getElementById('tn9-css')) { const s = document.createElement('style'); s.id = 'tn9-css'; s.textContent = CSS; document.head.append(s); }
  }
  /** a big card (a reveal: the rogue meter) goes before the small ones waiting */
  show(c: NoteCard) { if (c.big) this.q.unshift(c); else this.q.push(c); if (!this.busy) this.next(); }
  /** the picture: an item's icon ('i:<item>'), a building's illustration ('b:<kind>') or the PATH's icon in sepia */
  private pic(c: NoteCard): HTMLElement {
    const id = c.pic.slice(2);
    if (c.pic.startsWith('i:') && ITEMS[id]) { const im = new Image(); im.src = itemIcon(id, 64); return im; }
    if (c.pic.startsWith('b:') && FDEFS[id as FKind]) {
      const im = new Image(); im.className = 'art'; im.alt = '';
      im.src = art(id as FKind, c.big ? 'big' : 'small');
      // no illustration painted yet: the PATH icon instead
      im.onerror = () => { im.replaceWith(this.ink(c)); };
      return im;
    }
    return this.ink(c);
  }
  private ink(c: NoteCard) {
    const src = iconCanvas(c.icon ?? 'nodes', SEPIA), cv = document.createElement('canvas');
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
    el.append(pic, t('kick', c.kicker.toUpperCase()), t('ttl', c.title.toUpperCase(), c.big ? 'k7-t48' : 'k7-t32'), t('wds', c.words));
    if (c.sub) el.append(t('sub', c.sub.toUpperCase()));
    document.body.append(el); this.el = el;
    skin(el, page(!!c.big, this.seed++), 2);
    requestAnimationFrame(() => el.classList.add('on'));
    uiSfx('scratch', 0.6);
    this.timer = window.setTimeout(() => {
      el.classList.remove('on');
      window.setTimeout(() => { el.remove(); if (this.el === el) this.el = null; this.next(); }, 500);
    }, (c.big ? 7000 : 5200) * this.linger);
  }
  dispose() { clearTimeout(this.timer); this.q = []; this.el?.remove(); this.el = null; this.busy = false; }
}
