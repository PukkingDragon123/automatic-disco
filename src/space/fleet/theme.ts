// The fleet's interface pieces (V9: handmade, readable, the base HUD's look): the CSS for the star map, the trade
// screen and the battle HUD (the same kit housings, pixel faces, stencils and LED wells as src/space/ui), the icons
// (every ship and every good is its own Blender model rendered through the kit's ink pass), the faction badges (a
// pixel shield with the faction's mark, drawn in code like the trend arrows) and the ship card the star map and the
// battle HUD share: the hull's picture, its name and class, hull and shield in LED wells, its guns and missiles.
import { preloadGlb } from '../../models/glb';
import { bindTip, type TipContent } from '../../ui/kit/panel';
import { installMeridianCSS, glbIcon, px, ledBar } from '../ui/theme';
import { pixIcon } from '../ui/pixicons';
import { CLASSES, FACTIONS, GOODS, WEAPONS, type ClassId, type Faction, type GoodId, type WeaponId } from './data';

// ------------------------------------------------------------------ models and icons
export const SHIP_MODELS = Object.values(CLASSES).map((c) => c.model);
export const PROP_MODELS = ['space/station', 'space/pirate_base', 'space/asteroid', 'space/debris', 'space/missile', 'space/cargo_fuel', 'space/cargo_parts', 'space/cargo_salvage', 'space/pile_ore', 'space/pile_ice', 'space/pile_carbon', 'space/rock_a', 'space/rock_b', 'space/pod'];
let pre: Promise<void> | null = null;
export function preloadFleet() { return (pre ??= preloadGlb([...SHIP_MODELS, ...PROP_MODELS])); }
/** a hull seen from above and behind (3/4), outlined pixel art */
export function shipIcon(c: ClassId, s = 30, top = false) { return glbIcon(CLASSES[c].model, s, s, top ? { yaw: Math.PI, pitch: 1.35, zoom: 1.12 } : { yaw: 2.45, pitch: 0.5, zoom: 1.12 }); }
/** a good's 32 x 32 pixel sprite (src/space/ui/pixicons.ts); `_s` is the old studio size: show it at px(cv, 1 | 2) */
export function goodIcon(g: GoodId, _s = 32) { return pixIcon(g); }
export function nodeIcon(model: string, s = 30) { return glbIcon(model, s, s, { yaw: 0.6, pitch: 0.6, zoom: 1.05 }); }

// ------------------------------------------------------------------ glyphs drawn in code
/** a 3 x 5 pixel face for the badge marks (only the letters the marks use) */
const GLYPH: Record<string, string[]> = {
  U: ['101', '101', '101', '101', '111'], N: ['1001', '1101', '1011', '1001', '1001'], K: ['101', '101', '110', '101', '101'],
  C: ['011', '100', '100', '100', '011'], H: ['101', '101', '111', '101', '101'], W: ['10001', '10001', '10101', '10101', '01010'],
  F: ['111', '100', '110', '100', '100'], T: ['111', '010', '010', '010', '010'], X: ['101', '101', '010', '101', '101'], I: ['1', '1', '1', '1', '1'],
};
const badgeCache = new Map<string, HTMLCanvasElement>();
/** a faction's badge: a riveted pixel shield in its colours with its mark, 18 x 20 art px */
export function factionBadge(f: Faction): HTMLCanvasElement {
  const hit = badgeCache.get(f); if (hit) return hit;
  const d = FACTIONS[f], W = 18, H = 20;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  // the outline: straight sides, a pointed foot
  const half = (y: number) => (y < 12 ? 8 : Math.max(0, 8 - Math.round((y - 11) * 1.05)));
  for (let y = 0; y < H; y++) {
    const h = half(y); if (h <= 0) continue;
    c.fillStyle = '#08090c'; c.fillRect(9 - h - 1, y, (h + 1) * 2, 1);
  }
  for (let y = 1; y < H - 1; y++) {
    const h = half(y) - 1; if (h <= 0) continue;
    c.fillStyle = d.dark; c.fillRect(9 - h - 1, y, (h + 1) * 2, 1);
    const hi = h - 1; if (hi <= 0 || y < 2 || y > H - 3) continue;
    c.fillStyle = d.col; c.fillRect(9 - hi - 1, y, (hi + 1) * 2, 1);
  }
  // a lit top edge and a shade down the right
  c.fillStyle = 'rgba(255,255,240,0.45)'; c.fillRect(2, 2, 14, 1);
  c.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 3; y < 15; y++) c.fillRect(14, y, 1, 1);
  // rivets in the rim
  c.fillStyle = '#c8c0a0'; c.fillRect(1, 1, 1, 1); c.fillRect(16, 1, 1, 1);
  // the mark, centred
  const chars = d.mark.split(''), w = chars.reduce((t, ch) => t + (GLYPH[ch]?.[0].length ?? 3), 0) + chars.length - 1;
  let x = Math.round((W - w) / 2);
  const y0 = 6;
  for (const ch of chars) {
    const g = GLYPH[ch]; if (!g) { x += 4; continue; }
    g.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '1') { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x + i + 1, y0 + j + 1, 1, 1); } });
    g.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '1') { c.fillStyle = d.ink; c.fillRect(x + i, y0 + j, 1, 1); } });
    x += g[0].length + 1;
  }
  badgeCache.set(f, cv);
  return cv;
}
/** a badge shown at k x with its faction's tooltip */
export function badgeEl(f: Faction, k = 2): HTMLCanvasElement {
  const e = px(factionBadge(f), k, 'fl-badge');
  bindTip(e, () => ({ title: FACTIONS[f].name, desc: FACTIONS[f].desc }));
  return e;
}
/** a tiny weapon glyph, 11 x 7: barrels for guns, a rocket for missiles */
export function weaponGlyph(w: WeaponId): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = 11; cv.height = 7;
  const c = cv.getContext('2d')!, ink = '#08090c', m = '#c8c4ae', hi = '#fff4d0', hot = '#ffb02a';
  const r = (x: number, y: number, w2: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, w2, h); };
  if (w === 'missile') { r(1, 2, 8, 3, ink); r(2, 3, 6, 1, m); r(8, 3, 2, 1, hi); r(0, 3, 2, 1, hot); r(2, 1, 2, 1, ink); r(2, 5, 2, 1, ink); }
  else if (w === 'heavy_cannon') { r(0, 1, 5, 5, ink); r(1, 2, 3, 3, m); r(4, 2, 7, 3, ink); r(5, 3, 6, 1, hi); }
  else if (w === 'pd_gun') { r(1, 2, 4, 4, ink); r(2, 3, 2, 2, m); r(4, 3, 6, 1, ink); r(5, 3, 4, 1, hi); }
  else { r(0, 1, 5, 5, ink); r(1, 2, 3, 3, m); r(4, 1, 7, 2, ink); r(4, 4, 7, 2, ink); r(5, 1, 5, 1, hi); r(5, 4, 5, 1, hi); }
  return px(cv, 2);
}

// ------------------------------------------------------------------ colours
export const HULL_COL = (f: number) => (f > 0.6 ? ['#7ee08a', '#16301c'] : f > 0.3 ? ['#f2c862', '#3a2c10'] : ['#ff6a4a', '#3a120c']);
export const SHIELD_COL = ['#62e8d8', '#0f2e30'];
export const fmtN = (v: number) => (Math.abs(v) >= 10000 ? (v / 1000).toFixed(0) + 'k' : Math.round(v).toString());
export const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export const elx = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', parent?: HTMLElement, text?: string) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };

/** a tooltip for a hull class: its role, numbers and guns */
export function classTip(c: ClassId, extra: Partial<TipContent> = {}): TipContent {
  const d = CLASSES[c];
  const guns = d.guns.map((g) => WEAPONS[g.w].name);
  return {
    title: `${d.name} · ${d.role}`, sub: FACTIONS[d.faction].name, desc: d.desc,
    rows: [['HULL', d.hull], ['SHIELD', d.shield, `+${d.regen}/s`], ['ARMOUR', Math.round(d.armor * 100), '%'], ['TOP SPEED', d.speed, 'm/s'], ['GUNS', guns.join(', ') || '-'], ['MISSILES', d.magazine ? `${d.launchers.length} POD · ${d.magazine} RD` : '-'], ['HOLD', d.cargo, 'u']],
    ...extra,
  };
}

// ------------------------------------------------------------------ the ship card
export interface CardState { hull: number; maxHull: number; shield: number; maxShield: number; missiles: number; magazine: number; status: string; tone?: 'ok' | 'warn' | 'bad' | 'dim'; sel?: boolean; dead?: boolean }
export interface ShipCard { el: HTMLDivElement; set(s: CardState): void }
/** one hull as a card: the picture (left), name and class, the faction badge, hull and shield LED wells with figures,
 *  a row per gun and the missile magazine as pips, a status line (its order, damage, docked...) */
export function shipCard(c: ClassId, name: string, o: { compact?: boolean; onClick?: (e: MouseEvent) => void } = {}): ShipCard {
  const d = CLASSES[c];
  const el = elx('div', 'fl-card' + (o.compact ? ' cmp' : ''));
  const pic = elx('div', 'pic', el); pic.append(px(shipIcon(c, o.compact ? 26 : 30), 2));
  const badge = badgeEl(d.faction, 1); badge.classList.add('bd'); pic.append(badge);
  const r = elx('div', 'r', el);
  const nm = elx('div', 'nm', r); elx('span', 'k7-t16', nm, name); elx('span', 'mr-st', nm, d.name);
  const row = (k: string) => { const e = elx('div', 'bar', r); elx('span', 'mr-st', e, k); const cv = elx('canvas', '', e); const v = elx('span', 'mr-st b v', e); return { cv, v }; };
  const hb = row('HULL'), sb = row('SHLD');
  const arm = elx('div', 'arm', r);
  const counts = new Map<WeaponId, number>(); for (const g of d.guns) counts.set(g.w, (counts.get(g.w) ?? 0) + 1);
  for (const [w, n] of counts) { const g = elx('span', 'w', arm); g.append(weaponGlyph(w)); elx('span', 'mr-st', g, `${n > 1 ? n + 'x ' : ''}${WEAPONS[w].name.split(' ')[0]}`); bindTip(g, () => ({ title: WEAPONS[w].name, desc: WEAPONS[w].desc, rows: [['DAMAGE', WEAPONS[w].dmg], ['RATE', WEAPONS[w].rof, '/s'], ['REACH', WEAPONS[w].range, 'm']] })); }
  let mis: HTMLSpanElement | null = null;
  if (d.magazine) { const g = elx('span', 'w', arm); g.append(weaponGlyph('missile')); mis = elx('span', 'mr-st', g, ''); bindTip(g, () => ({ title: WEAPONS.missile.name, desc: WEAPONS.missile.desc, rows: [['DAMAGE', WEAPONS.missile.dmg], ['REACH', WEAPONS.missile.range, 'm'], ['MAGAZINE', d.magazine]] })); }
  const st = elx('div', 'st mr-st', r);
  bindTip(pic, () => classTip(c));
  if (o.onClick) { el.classList.add('click'); el.addEventListener('click', o.onClick); }
  let last = '';
  return {
    el,
    set(s) {
      const key = `${Math.round(s.hull)}|${Math.round(s.shield)}|${s.missiles}|${s.status}|${s.tone}|${s.sel}|${s.dead}`;
      if (key === last) return; last = key;
      const hf = s.hull / s.maxHull, [hc, hd] = HULL_COL(hf);
      ledBar(hb.cv, o.compact ? 62 : 84, 7, hf, hc, hd, { segs: o.compact ? 10 : 14, blink: hf < 0.25 && !s.dead });
      hb.v.textContent = `${Math.max(0, Math.round(s.hull))}`;
      ledBar(sb.cv, o.compact ? 62 : 84, 7, s.maxShield ? s.shield / s.maxShield : 0, SHIELD_COL[0], SHIELD_COL[1], { segs: o.compact ? 10 : 14 });
      sb.v.textContent = `${Math.round(s.shield)}`;
      if (mis) mis.textContent = `MSL ${s.missiles}/${s.magazine}`;
      st.textContent = s.status; st.className = 'st mr-st ' + (s.tone ?? '');
      el.classList.toggle('sel', !!s.sel); el.classList.toggle('dead', !!s.dead);
    },
  };
}

// ------------------------------------------------------------------ CSS
let css = false;
export function installFleetCSS() {
  installMeridianCSS();
  if (css) return; css = true;
  const s = document.createElement('style'); s.id = 'fleet-css';
  s.textContent = `
.fl-hud { position: fixed; inset: 0; pointer-events: none; z-index: 40; font-family: 'OW Text', monospace; user-select: none; }
.fl-hud > * { pointer-events: auto; position: absolute; }
.fl-hud canvas, .fl-modal canvas { image-rendering: pixelated; }
.fl-hud .kkey-t.k7-t16, .fl-modal .kkey-t.k7-t16 { font-family: 'OW Text', monospace !important; }
.fl-badge { vertical-align: middle; flex: none; }
.fl-well { background: #0a0c0e; box-shadow: inset 0 0 0 1px #050607, inset 2px 2px 0 #000, inset -1px -1px 0 #2c3238; }
.fl-y { color: #f2c862; } .fl-c { color: #e8e2c8; } .fl-d { color: #9aa294; } .fl-g { color: #5cff7a; } .fl-r { color: #ff7a5a; } .fl-t { color: #62e8d8; }
/* ship card */
.fl-card { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 0 8px; align-items: start; padding: 4px; background: linear-gradient(#14181c, #0c0f12); box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #2a3036, inset -1px -1px 0 #050607; position: relative; }
.fl-card.cmp { grid-template-columns: 56px minmax(0, 1fr); }
.fl-card.click { cursor: pointer; }
.fl-card.click:hover { background: linear-gradient(#1c2228, #11151a); }
.fl-card.sel { box-shadow: inset 0 0 0 1px #050607, 0 0 0 2px #62e8d8, 0 0 8px #62e8d888; }
.fl-card.dead { filter: grayscale(1) brightness(.55); }
.fl-card.dead::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(45deg, transparent 0 6px, rgba(255,90,58,.28) 6px 8px); pointer-events: none; }
.fl-card .pic { width: 60px; height: 60px; position: relative; display: grid; place-items: center; background: radial-gradient(circle at 45% 40%, #1c2430, #07090c 75%); box-shadow: inset 0 0 0 1px #050607, inset 2px 2px 0 #000, inset -1px -1px 0 #2c3238; }
.fl-card.cmp .pic { width: 52px; height: 52px; }
.fl-card .pic .bd { position: absolute; right: 2px; bottom: 2px; }
.fl-card .r { display: grid; gap: 2px; min-width: 0; }
.fl-card .nm { display: flex; align-items: baseline; gap: 6px; min-width: 0; overflow: hidden; white-space: nowrap; }
.fl-card .nm .k7-t16 { color: #f2c862; }
.fl-card .nm .mr-st { color: #8e9190; }
.fl-card .bar { display: grid; grid-template-columns: 28px auto 1fr; align-items: center; gap: 5px; }
.fl-card .bar canvas { width: 84px; height: 7px; display: block; }
.fl-card.cmp .bar canvas { width: 62px; }
.fl-card .bar .mr-st { color: #9aa294; }
.fl-card .bar .v { color: #e8e2c8; }
.fl-card .arm { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 1px; }
.fl-card .arm .w { display: inline-flex; align-items: center; gap: 3px; cursor: help; }
.fl-card .arm .w .mr-st { color: #c8c4ae; }
.fl-card .st { color: #b8b49e; margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fl-card .st.ok { color: #7ee08a; } .fl-card .st.warn { color: #f2c862; } .fl-card .st.bad { color: #ff7a5a; } .fl-card .st.dim { color: #6c6862; }
/* star map: sector status (top left) */
.fl-sec { left: 14px; top: 12px; width: 300px; }
.fl-sec .kp-body { display: grid; gap: 6px; }
.fl-held { display: flex; align-items: center; gap: 8px; }
.fl-held .k7-t32 { color: #f2c862; line-height: 30px; }
.fl-held .pp { display: flex; gap: 3px; }
.fl-held .pp i { width: 14px; height: 14px; background: #1a1e22; box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #000; }
.fl-held .pp i.on { background: #62e8d8; box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #c8fff4, 0 0 6px #62e8d8; }
.fl-held .pp i.won { background: #f2c862; box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #fff4d0, 0 0 6px #f2c862; }
.fl-stock { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
.fl-stock .g { display: grid; grid-template-columns: 22px 1fr; grid-template-rows: 10px 16px; column-gap: 3px; align-items: center; padding: 2px 3px; cursor: help; }
.fl-stock .g canvas.ic { grid-row: 1 / 3; width: 32px; height: 32px; }
.fl-stock .g .k7-t16 { color: #fff4d0; line-height: 16px; }
.fl-stock .g .mr-st { color: #8e9190; }
.fl-holdbar { display: grid; grid-template-columns: auto 1fr auto; gap: 6px; align-items: center; }
.fl-holdbar canvas { width: 100%; height: 8px; }
/* top strip (clock, speed, back to the rock) */
.fl-top { left: 50%; top: 12px; transform: translateX(-50%); }
.fl-top .kp-body { display: flex; align-items: center; gap: 10px; }
.fl-top .clk { display: grid; gap: 2px; min-width: 112px; }
.fl-top .clk .k7-t16 { color: #f2c862; }
/* node panel (right) */
.fl-node { right: 14px; top: 12px; width: 340px; }
.fl-node .kp-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
.fl-node .hd { display: grid; grid-template-columns: 64px 1fr; gap: 8px; align-items: center; }
.fl-node .hd .pic { width: 64px; height: 64px; display: grid; place-items: center; }
.fl-node .hd .k7-t16.nm { color: #f2c862; }
.fl-node .hd .own { display: flex; align-items: center; gap: 6px; margin-top: 3px; }
.fl-node .desc { color: #c8c4ae; white-space: normal; line-height: 16px; font-size: 16px; }
.fl-node .yl { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.fl-node .yl .y { display: inline-flex; gap: 3px; align-items: center; }
.fl-node .yl .y canvas { width: 32px; height: 32px; }
.fl-node .route { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 4px 6px; }
.fl-node .route .c { display: grid; gap: 2px; }
.fl-node .route .k7-t16 { color: #fff4d0; }
.fl-node .route .mr-st { color: #8e9190; }
.fl-node .keys { display: flex; flex-wrap: wrap; gap: 6px; }
.fl-node .gar { display: grid; gap: 3px; }
.fl-node .gar .s { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; gap: 6px; align-items: center; padding: 1px 4px; }
.fl-node .gar .s canvas.ic { width: 30px; height: 30px; }
.fl-node .gar .s .k7-t16 { color: #e8e2c8; }
.fl-node .tr { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; gap: 6px; align-items: center; padding: 2px 4px; }
.fl-node .tr canvas.ic { width: 30px; height: 30px; }
.fl-node .tr .k7-t16 { color: #e8e2c8; }
.fl-node .tr > div, .fl-node .gar .s > div { min-width: 0; }
.fl-node .tr .k7-t16, .fl-node .tr .mr-st, .fl-node .gar .s .k7-t16 { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; }
.fl-node .tr .ks { display: flex; gap: 4px; }
.fl-node .tr .ks > * { flex-shrink: 0; }
.fl-node .tr { grid-template-columns: 30px minmax(0, 1fr) !important; row-gap: 3px; }
.fl-node .tr .ks { grid-column: 2; justify-content: flex-start; }
.fl-node .siege { color: #ff7a5a; animation: fl-blink 1s steps(2) infinite; }
@keyframes fl-blink { 50% { opacity: .35; } }
/* fleet panel (left) */
.fl-fleet { left: 14px; top: 190px; width: 300px; }
.fl-fleet .kp-body { display: grid; gap: 5px; }
.fl-fleet .slip { display: grid; grid-template-columns: 1fr auto; gap: 6px; align-items: center; padding: 3px 6px; }
.fl-fleet .slip canvas { width: 120px; height: 7px; }
/* log (bottom left) */
.fl-log { left: 14px; bottom: 10px; width: 360px; }
.fl-log .kp-body { display: grid; gap: 1px; }
.fl-log .l { color: #b8b49e; white-space: normal; line-height: 16px; display: grid; grid-template-columns: 6px 1fr; gap: 5px; align-items: start; }
.fl-log .l .lamp { width: 6px; height: 6px; margin-top: 5px; box-shadow: 0 0 0 1px #050607, 0 0 4px currentColor; }
.fl-log .l:last-child { color: #fff4d0; }
.fl-log .pulse { width: 220px; height: 30px; image-rendering: pixelated; box-shadow: 0 0 0 1px #050607; margin-bottom: 3px; }
.fl-log .l b { color: #f2c862; font-weight: normal; }
/* keys strip (bottom right) */
.fl-help { right: 14px; bottom: 10px; }
.fl-help .kp-body { display: flex; gap: 10px; align-items: center; }
.fl-help .mr-st { color: #9aa294; }
/* map tags */
.fl-tags { position: fixed; inset: 0; pointer-events: none; z-index: 35; }
.fl-tag { position: absolute; transform: translate(-50%, 0); white-space: nowrap; display: flex; align-items: center; gap: 4px; padding: 1px 5px 2px 3px; background: rgba(8,9,12,.8); box-shadow: 0 0 0 1px #050607, inset 0 1px 0 rgba(255,255,255,.08); }
.fl-tag .k7-t16 { line-height: 16px; color: #e8e2c8; }
.fl-tag i.lamp { width: 6px; height: 6px; box-shadow: 0 0 0 1px #050607, 0 0 4px currentColor; }
.fl-tag.player .k7-t16 { color: #62e8d8; } .fl-tag.pirate .k7-t16 { color: #ff8a70; } .fl-tag.station .k7-t16 { color: #f2c862; }
.fl-tag.sel { box-shadow: 0 0 0 1px #050607, 0 0 0 2px #f2c862; }
.fl-tag .sg { color: #ff5a3a; animation: fl-blink 1s steps(2) infinite; }
.fl-tag.ship { transform: translate(-50%, -100%); padding: 0 4px 1px 2px; background: rgba(8,9,12,.6); }
.fl-tag.ship .mr-st { color: #c8c4ae; }
.fl-tag.ship.foe .mr-st { color: #ff8a70; }
.fl-tag.ship.me .mr-st { color: #62e8d8; }
.fl-tag.ship.mini .mr-st { display: none; }
.fl-tag.ship.mini { padding: 1px; }
.fl-tag .hb { display: grid; gap: 1px; }
.fl-tag.ship.bt { flex-direction: column; align-items: center; gap: 2px; padding: 1px 3px 2px; }
.fl-tag .hb canvas { width: 34px; height: 4px; }
/* modal panels (contact, trade, after action, the win) */
.fl-modal { position: fixed; inset: 0; z-index: 48; display: grid; place-items: center; background: radial-gradient(ellipse at center, rgba(2,3,8,.35), rgba(2,3,8,.72)); font-family: 'OW Text', monospace; }
.fl-modal > .kp { position: relative; }
.fl-contact { width: 640px; }
.fl-contact .kp-body { display: grid; grid-template-columns: 116px 1fr; gap: 8px 12px; }
.fl-face { width: 108px; height: 108px; position: relative; background: radial-gradient(circle at 40% 35%, #2a323e, #0c0f12 75%); box-shadow: inset 0 0 0 2px #050607, inset 3px 3px 0 #000, inset -1px -1px 0 #3a424a; overflow: hidden; }
.fl-face canvas.p { width: 108px; height: 108px; }
.fl-face .bd { position: absolute; right: 3px; bottom: 3px; }
.fl-face::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(0deg, rgba(0,0,0,.18) 0 1px, transparent 1px 3px); pointer-events: none; }
.fl-who .k7-t16.nm { color: #f2c862; display: block; }
.fl-who .mr-st { display: block; color: #8e9190; margin: 3px 0 5px; }
.fl-who .say { color: #e8e2c8; white-space: normal; line-height: 18px; display: block; padding: 5px 7px; }
.fl-vs { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 56px 1fr; gap: 8px; align-items: start; }
.fl-vs .side { display: grid; gap: 4px; }
.fl-vs .mid { display: grid; place-items: center; align-self: center; }
.fl-vs .mid .k7-t32 { color: #ff8a70; }
.fl-odds { grid-column: 1 / -1; display: grid; grid-template-columns: auto 1fr auto; gap: 8px; align-items: center; padding: 5px 8px; }
.fl-odds canvas { width: 100%; height: 10px; }
.fl-modal .keys { grid-column: 1 / -1; display: flex; gap: 10px; justify-content: center; margin-top: 4px; flex-wrap: wrap; }
/* trade */
.fl-trade { width: 980px; max-width: calc(100vw - 24px); }
.fl-trade .kp-body { display: grid; grid-template-columns: 224px minmax(0, 1fr); gap: 10px 14px; }
.fl-trade .who { display: grid; gap: 6px; align-content: start; }
.fl-trade .who .fl-face { width: 216px; height: 216px; }
.fl-trade .who .fl-face canvas.p { width: 216px; height: 216px; }
.fl-trade .who .k7-t16.nm { color: #f2c862; }
.fl-trade .who .say { color: #e8e2c8; white-space: normal; line-height: 18px; padding: 5px 7px; }
.fl-trade .stand { display: grid; grid-template-columns: auto 1fr auto; gap: 6px; align-items: center; }
.fl-trade .stand canvas { width: 100%; height: 8px; }
.fl-trade .purse { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.fl-trade .purse .c { padding: 3px 6px; display: grid; gap: 1px; }
.fl-trade .purse .k7-t16 { color: #fff4d0; }
.fl-trade .purse .mr-st { color: #8e9190; }
.fl-man { display: grid; gap: 3px; align-content: start; }
.fl-man .hd, .fl-man .row { display: grid; grid-template-columns: 40px minmax(84px, 1fr) 56px 64px 22px 64px 52px 186px; gap: 6px; align-items: center; }
.fl-man .hd { padding: 0 6px 3px; box-shadow: 0 2px 0 #060708, 0 3px 0 rgba(150,160,150,.22); margin-bottom: 3px; }
.fl-man .hd .mr-st { color: #8e9190; }
.fl-man .row { padding: 3px 6px; background: linear-gradient(#14181c, #0c0f12); box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #2a3036, inset -1px -1px 0 #050607; }
.fl-man .row:hover { background: linear-gradient(#1c2228, #11151a); }
.fl-man .row.off { opacity: .45; }
.fl-man .row canvas.ic { width: 32px; height: 32px; }
.fl-man .row .gn .k7-t16 { color: #fff4d0; display: block; }
.fl-man .row .gn .mr-st { color: #8e9190; }
.fl-man .row .n { color: #e8e2c8; text-align: right; }
.fl-man .row .buy { color: #ffb07a; text-align: right; }
.fl-man .row .sell { color: #7ee08a; text-align: right; }
.fl-man .row .tr { width: 18px; height: 18px; cursor: help; }
.fl-man .row .ks { display: flex; gap: 4px; justify-content: flex-end; }
.fl-man .row.home { grid-template-columns: 40px minmax(84px, 1fr) 64px 64px 1fr 230px; }
.fl-man .hd.home { grid-template-columns: 40px minmax(84px, 1fr) 64px 64px 1fr 230px; }
.fl-trade .side2 { display: grid; gap: 6px; align-content: start; }
.fl-trade .yard { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.fl-trade .yard .y { display: grid; grid-template-columns: 64px 1fr; gap: 6px; padding: 4px; align-items: center; }
.fl-trade .yard .y .k7-t16 { color: #f2c862; }
.fl-trade .yard .y .mr-st { color: #9aa294; display: block; }
.fl-trade .ft { grid-column: 1 / -1; display: flex; gap: 10px; align-items: center; justify-content: flex-end; }
.fl-trade .ft .msg { margin-right: auto; color: #c8c4ae; }
.fl-trade .ft .msg.bad { color: #ff7a5a; }
/* after action / loot */
.fl-loot { width: 600px; }
.fl-modal.fl-side { place-items: center end; padding-right: 16px; background: linear-gradient(90deg, transparent 50%, rgba(2,3,8,.6)); pointer-events: none; }
.fl-modal.fl-side > .kp { pointer-events: auto; }
.fl-loot.fl-aar { width: 400px; max-height: calc(100vh - 32px); }
.fl-loot.fl-aar .stats { grid-template-columns: 1fr 1fr; }
.fl-loot .kp-body { display: grid; gap: 8px; }
.fl-loot .big { text-align: center; }
.fl-loot .big .k7-t32 { color: #7ee08a; display: block; }
.fl-loot .big .k7-t32.bad { color: #ff8a70; }
.fl-loot .big .mr-st { color: #9aa294; }
.fl-loot .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.fl-loot .stats .c { padding: 4px 6px; display: grid; gap: 2px; text-align: center; }
.fl-loot .stats .k7-t16 { color: #fff4d0; }
.fl-loot .stats .mr-st { color: #8e9190; }
.fl-loot .goods { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; padding: 6px; min-height: 60px; }
.fl-loot .goods .it { display: grid; justify-items: center; gap: 2px; width: 70px; padding: 4px 2px; background: linear-gradient(#14181c, #0c0f12); box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #2a3036; cursor: help; }
.fl-loot .goods .it canvas { width: 32px; height: 32px; }
.fl-loot .goods .it .k7-t16 { color: #fff4d0; }
.fl-loot .goods .it .mr-st { color: #9aa294; }
.fl-loot .notes { display: grid; gap: 2px; }
.fl-loot .notes .k7-t16 { color: #c8c4ae; white-space: normal; line-height: 18px; }
.fl-loot .crew { display: flex; gap: 6px; justify-content: center; }
/* battle HUD */
.fl-eng { left: 50%; top: 10px; transform: translateX(-50%); width: 560px; }
.fl-eng .kp-body { display: grid; grid-template-columns: 1fr auto 1fr; gap: 4px 10px; align-items: center; }
.fl-eng .sd { display: grid; gap: 2px; }
.fl-eng .sd.b { text-align: right; }
.fl-eng .sd .k7-t16 { color: #62e8d8; }
.fl-eng .sd.b .k7-t16 { color: #ff8a70; }
.fl-eng .sd canvas { width: 100%; height: 10px; }
.fl-eng .mid { display: grid; justify-items: center; gap: 2px; }
.fl-eng .mid .k7-t16 { color: #f2c862; }
.fl-eng .spd { grid-column: 1 / -1; display: flex; justify-content: center; gap: 6px; align-items: center; }
.fl-own { left: 14px; top: 12px; width: 276px; }
.fl-own .kp-body { display: grid; gap: 5px; }
.fl-foe { right: 14px; top: 12px; width: 262px; }
.fl-foe .kp-body { display: grid; gap: 5px; }
.fl-ord { left: 50%; bottom: 10px; transform: translateX(-50%); }
.fl-ord .kp-body { display: flex; gap: 8px; align-items: center; }
.fl-ord .vsep { width: 2px; align-self: stretch; background: #060708; box-shadow: 1px 0 0 rgba(150,160,150,.2); margin: 0 4px; }
.fl-ord .hint { color: #9aa294; min-width: 210px; text-align: right; }
.fl-sal { right: 14px; bottom: 10px; width: 262px; }
.fl-sal .kp-body { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; min-height: 34px; }
.fl-sal .it { display: inline-flex; align-items: center; gap: 2px; }
.fl-sal .it canvas { width: 32px; height: 32px; }
.fl-sal .it .k7-t16 { color: #fff4d0; }
.fl-drag { position: fixed; border: 1px solid #62e8d8; background: rgba(98,232,216,.12); box-shadow: 0 0 0 1px #050607; pointer-events: none; z-index: 36; }
.fl-win .k7-t32 { color: #f2c862 !important; }
`;
  document.head.append(s);
}
/** a portrait in its frame (a person on the shared human rig), with the faction's badge in the corner */
export function faceEl(p: HTMLCanvasElement | null, f: Faction, k = 3): HTMLDivElement {
  const e = elx('div', 'fl-face');
  if (p) e.append(px(p, k, 'p'));
  const b = badgeEl(f, k > 3 ? 2 : 1); b.classList.add('bd'); e.append(b);
  return e;
}
/** an LED well as a standalone canvas */
export function led(w: number, h: number, frac: number, col: string, dark: string, segs?: number) { const cv = document.createElement('canvas'); ledBar(cv, w, h, frac, col, dark, { segs }); return cv; }
