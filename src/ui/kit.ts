// DOM widgets over the pixel art: panels, buttons, bars, tooltips, toasts. Everything scales by an integer --s.
// The skin is the golem's own machinery (see machine.ts): riveted housings, Bakelite keys, phosphor CRTs.
import { icon } from './pixelart';
import { installTheme, cursorURL, segBarURL } from './machine';
import { sfx } from '../audio/audio';
import { uiScale, onSettings } from '../settings';
import { installKitStyle } from './kit/style';
import { frame8 } from './hud7/frame8';
import { uiSfx } from './kit/sound';
import { indKitURL } from './kit/ind2d';

export let S = 2;
export function setupUI() {
  S = uiScale();
  const r = document.documentElement.style;
  r.setProperty('--s', String(S));
  installTheme(r);
  r.setProperty('--cur-point', `url(${cursorURL('point')}) 2 2, auto`);
  r.setProperty('--cur-attack', `url(${cursorURL('attack')}) 16 14, crosshair`);
  r.setProperty('--cur-target', `url(${cursorURL('target')}) 16 16, crosshair`);
  r.setProperty('--cur-build', `url(${cursorURL('build')}) 14 14, crosshair`);
  const rescale = () => { const n = uiScale(); if (n !== S) { S = n; r.setProperty('--s', String(S)); } };
  addEventListener('resize', rescale);
  onSettings((_s, ch) => { if (ch.includes('uiScale')) rescale(); });
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', parent?: HTMLElement | null, html?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  parent?.appendChild(e);
  return e;
}
export const ui = () => document.getElementById('ui') as HTMLElement;

export function panel(cls = '', parent: HTMLElement | null = ui(), kind: 'panel' | 'inset' | 'dark' = 'panel') {
  return el('div', `px-${kind} ${cls}`, parent);
}

export interface BtnOpts { icon?: string; label?: string; hotkey?: string; cost?: string; tip?: () => string; disabled?: () => boolean | string; active?: () => boolean; size?: 'sq' | 'wide' | 'big'; cls?: string; sound?: boolean }
export class Btn {
  readonly e: HTMLButtonElement;
  private img: HTMLImageElement | null = null;
  private iconName = ''; private dimmed = false;
  constructor(parent: HTMLElement, public o: BtnOpts, public onClick: () => void) {
    const e = (this.e = el('button', `px-btn ${o.size ?? 'sq'} ${o.cls ?? ''}`, parent));
    if (o.icon) { this.img = el('img', 'ico', e); this.setIcon(o.icon); }
    if (o.label) el('span', 'lbl', e, o.label);
    if (o.hotkey) el('span', 'hk', e, o.hotkey);
    if (o.cost) el('span', 'cost', e, o.cost);
    e.addEventListener('click', (ev) => { ev.stopPropagation(); if (this.isDisabled()) { sfx('deny'); return; } if (o.sound !== false) sfx('click'); this.onClick(); });
    e.addEventListener('pointerenter', () => { if (!this.isDisabled()) sfx('hover'); if (o.tip) Tip.show(this.tipHTML(), e); });
    e.addEventListener('pointerleave', () => Tip.hide());
    e.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  }
  setIcon(name: string) { this.iconName = name; if (this.img) this.img.src = icon(name, { dim: this.dimmed, shadow: true }); }
  isDisabled() { const d = this.o.disabled?.(); return !!d; }
  tipHTML() {
    let h = this.o.tip ? this.o.tip() : '';
    const d = this.o.disabled?.();
    if (typeof d === 'string' && d) h += `<div class="tip-warn">${d}</div>`;
    return h;
  }
  refresh() {
    const d = this.isDisabled();
    this.e.classList.toggle('dis', d);
    this.e.classList.toggle('act', !!this.o.active?.());
    if (this.img && d !== this.dimmed) { this.dimmed = d; this.setIcon(this.iconName); }
  }
}

export class Bar {
  readonly e: HTMLDivElement; private fill: HTMLDivElement; private txt: HTMLSpanElement | null;
  constructor(parent: HTMLElement, col: number, label = true) {
    this.e = el('div', 'px-bar', parent);
    this.fill = el('div', 'fill', this.e);
    this.fill.style.backgroundImage = `url(${segBarURL(col)})`;
    this.txt = label ? el('span', 'txt', this.e) : null;
  }
  set(v: number, text?: string) { this.fill.style.width = `${Math.max(0, Math.min(1, v)) * 100}%`; if (this.txt && text !== undefined) this.txt.textContent = text; }
}

export const Tip = {
  e: null as HTMLDivElement | null,
  show(html: string, anchor?: HTMLElement, x?: number, y?: number) {
    if (!html) return;
    if (!this.e) this.e = el('div', 'px-dark tip', document.body);
    const was = this.e.style.display === 'block';
    this.e.innerHTML = html;
    this.e.style.display = 'block';
    if (!was) { this.e.classList.remove('on'); void this.e.offsetWidth; this.e.classList.add('on'); }
    const r = anchor?.getBoundingClientRect();
    const tw = this.e.offsetWidth, th = this.e.offsetHeight;
    let left = r ? r.left + r.width / 2 - tw / 2 : (x ?? 0) + 18;
    let top = r ? r.top - th - 6 : (y ?? 0) + 18;
    left = Math.max(4, Math.min(innerWidth - tw - 4, left)); if (top < 4) top = r ? r.bottom + 6 : 4;
    top = Math.min(innerHeight - th - 4, top);
    this.e.style.left = left + 'px'; this.e.style.top = top + 'px';
  },
  hide() { if (this.e) this.e.style.display = 'none'; },
};

export function iconImg(name: string, cls = 'ico', parent?: HTMLElement) { const i = el('img', cls, parent); i.src = icon(name, { shadow: true }); return i; }

let toastBox: HTMLDivElement | null = null;
/** a short notice at the top centre: a kit housing (the industrial painter's steel plate) with a glass lamp lit in its
 *  kind's safety colour (info blue, good green, story amber, warn red) and the line stencilled; it drops in, holds, and
 *  slides away */
export function toast(html: string, kind: 'info' | 'warn' | 'good' | 'story' = 'info', ms = 3600) {
  installKitStyle(); toastCSS();
  if (!toastBox) toastBox = el('div', 'toasts7', document.body);
  // HUD v8: the column clears an open selection panel (it shares the top of the screen)
  { const sel = document.querySelector('.h7-sel.on'), z = (toastBox as unknown as { currentCSSZoom?: number }).currentCSSZoom || 1; toastBox.style.top = sel ? Math.round(sel.getBoundingClientRect().bottom / z + 8) + 'px' : ''; }
  const t = el('div', `toast7 ${kind}`, toastBox);
  el('i', 'toast7-l', t);
  el('span', 'toast7-t', t, html);
  // HUD v8: the toast wears the HUD's housing (frame8: the same bevel, bolts and wear as every HUD element)
  requestAnimationFrame(() => { if (t.isConnected) frame8(t, { tone: kind === 'story' ? 'brass' : kind === 'warn' ? 'red' : 'gun', seed: 31, guards: false, rivets: false, pad: 8 }); });
  if (kind === 'warn') uiSfx('error', 0.45); else uiSfx(kind === 'good' ? 'confirm' : 'tick', 0.3);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 350); }, ms);
  while (toastBox.children.length > 4) toastBox.firstChild?.remove();
}
let toastCSSDone = false;
function toastCSS() {
  if (toastCSSDone) return; toastCSSDone = true;
  const st = document.createElement('style');
  st.textContent = `
.toasts7 { position: fixed; top: 14px; left: 50%; transform: translateX(-50%); z-index: 9500; display: flex; flex-direction: column; align-items: center; gap: 8px; pointer-events: none; zoom: var(--h8z, 1); }
.toast7 { position: relative; display: flex; align-items: flex-start; gap: 10px; max-width: min(620px, calc(100vw / var(--h8z, 1) - 880px)); min-width: 220px; padding: 10px 18px 11px 14px; animation: toast7-in .28s cubic-bezier(.2,.9,.3,1.4); transition: opacity .3s, transform .3s; }
.toast7.out { opacity: 0; transform: translateY(-14px); }
.toast7 > *:not(.kp-cv) { position: relative; z-index: 1; }
.toast7-l { flex: none; width: 18px; height: 18px; margin: 0 -2px 0 -3px; background: url("${indKitURL('lamp_blue_on')}") center / 100% 100% no-repeat; filter: drop-shadow(0 0 4px rgba(90,162,255,.8)); }
.toast7.warn .toast7-l { background-image: url("${indKitURL('lamp_red_on')}"); filter: drop-shadow(0 0 5px rgba(255,75,50,.9)); }
.toast7.good .toast7-l { background-image: url("${indKitURL('lamp_green_on')}"); filter: drop-shadow(0 0 4px rgba(102,214,94,.85)); }
.toast7.story .toast7-l { background-image: url("${indKitURL('lamp_amber_on')}"); filter: drop-shadow(0 0 4px rgba(255,174,26,.85)); }
.toast7-t { white-space: normal; font-family: 'IND Stencil', 'OW Text', monospace; font-weight: 800; font-size: 17px; line-height: 19px; letter-spacing: .06em; color: #ece4c8; text-shadow: 0 1px 0 rgba(0,0,0,.8); -webkit-font-smoothing: antialiased; }
.toast7.warn .toast7-t { color: #ffd2c4; }
.toast7.story .toast7-t { color: #fff0c8; }
.toast7-t b { color: #f2b518; font-weight: 800; }
.toast7.story .toast7-t b { color: #ffcf5a; }
@keyframes toast7-in { from { opacity: 0; transform: translateY(-18px); } to { opacity: 1; transform: none; } }
`;
  document.head.append(st);
}

export const fmt = (n: number) => (n >= 10000 ? (n / 1000).toFixed(0) + 'k' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : Math.floor(n).toString());
export function costHTML(bio: number, min: number, charge = 0) {
  const p: string[] = [];
  if (bio) p.push(`<span class="c-bio"><img src="${icon('bio')}">${bio}</span>`);
  if (min) p.push(`<span class="c-min"><img src="${icon('min')}">${min}</span>`);
  if (charge) p.push(`<span class="c-chg"><img src="${icon('charge')}">${charge}</span>`);
  return p.join(' ');
}
