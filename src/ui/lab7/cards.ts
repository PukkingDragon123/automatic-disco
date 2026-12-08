// BEASTS UI parts shared by the BEASTS screen (ui/lab7/beasts.ts), the Splice Rig (ui/lab7/rig.ts) and the card over
// a selected beast in the world: the beast's portrait (its own sculpt, rendered in the kit look and cached by genome and
// parts; it waits for the realistic model to arrive instead of keeping an empty render), and the BEAST CARD: a kit
// housing with the portrait in a sunk well under a species stamp, the name plate, lineage and generation, the life bar
// (juvenile / adult / elder), icon chips for the job, the neural tier, each implant (with its wear), the temper and what
// it is doing; the four needs as segmented kit meters with their icons; the ROGUE METER, a lit LED well in green, amber
// and red zones with its three ticks at the beast's thresholds (50 / 80 / 100, shifted 15 by a Docile or Volatile head)
// and the phase lamp; kit keys for SAMPLE and FIND. Every chip, meter and tick has a tooltip with the real numbers.
import { thumb } from '../thumbs';
import { Species } from '../../game/species';
import type { Design } from '../../life/design';
import { meter, frame, panelSpec, pkey, bindTip, type TipContent } from '../kit/panel';
import { installKitStyle } from '../kit/style';
import { mxRes } from '../kit/machine';
import { hudIcon } from '../hud7/icons3d';
import { itemIcon, ITEMS, type ItemId } from '../../factory/items';
import { hasItemArt } from '../icons';
import type { Beast } from '../../beasts/beast';
import { body, tier, expect, capacity, workMul, stage } from '../../beasts/beast';
import { thresholds, STRESS } from '../../beasts/stress';
import { stageOf, AGE } from '../../beasts/age';
import { JOB, type JobId } from '../../beasts/jobs';
import { NEURAL, CAPACITY, implantLoad } from '../../beasts/implants';
import { NEEDS } from '../../beasts/needs';
import { archetypeOf } from '../../beasts/archetypes';
import { speciesName } from '../../beasts/species';
import { shown } from '../../beasts/genome';
import type { Ranch } from '../../beasts/ranch';
import { partName, fmt } from '../../beasts/ranch';

// ------------------------------------------------------------------------------------------------ icons
/** a job's icon: the studio's 3D icons for the working jobs, the product's own item sprite for the producers */
export const JOB_ICON: Record<JobId, string> = { hauler: 'crate', miner: 'drill', assembler: 'gear', fertilizer: 'i:dung', wool: 'i:wool', silk: 'i:silk', oil: 'i:oil', crusher: 'i:iron_pellet', guard: 'shield', scout: 'lens' };
/** an icon element: 'i:<item>' an item sprite (pixel art, whole-pixel scale), else a 3D studio icon (ui/hud7/icons3d) */
const ITEM_STANDIN: Record<string, string> = { gene_vial: 'flask', tissue_sample: 'helix', egg: 'beast', fodder: 'wheat', dung: 'sprout', wool: 'fibre', silk: 'fibre', oil: 'flask', iron_pellet: 'ore' };
export function ico(name: string, px = 18, cls = ''): HTMLElement {
  // an item without its own pixel drawing would come out as the catalogue's crate: its studio icon stands in
  if (name.startsWith('i:') && !hasItemArt(name.slice(2)) && ITEM_STANDIN[name.slice(2)]) name = ITEM_STANDIN[name.slice(2)];
  if (name.startsWith('i:')) {
    const id = name.slice(2) as ItemId;
    const im = new Image(); im.className = 'bz-ico ' + cls; im.width = im.height = px; im.alt = ''; im.draggable = false;
    if (ITEMS[id]) im.src = itemIcon(id, px * 2);
    return im;
  }
  const c = hudIcon(name, px, '', 'bz-ico ' + cls);
  return c;
}

// ------------------------------------------------------------------------------------------------ portraits
const cache = new Map<string, string>();
let nextId = -1;
type Live = { live?: Set<unknown> };
/** a beast's sculpt in its idle pose, lit like the species tree's portraits (ui/thumbs.ts renders it with the game's
 *  renderer, three-quarter view so the flank shows, a dark outline), scaled up in whole pixels; cached by `key`. A
 *  realistic model (life/anatomy/real) still on its way is waited for (its instances are swapped in place when it
 *  lands): the canvas fills in then, and only a finished render is cached. */
export function portrait(d: Design, key: string, size = 96): HTMLCanvasElement {
  const out = document.createElement('canvas'); out.width = out.height = size; out.className = 'bz-pic';
  const draw = (url: string) => {
    const img = new Image();
    img.onload = () => { const c = out.getContext('2d')!; c.imageSmoothingEnabled = false; c.clearRect(0, 0, size, size); c.drawImage(img, 0, 0, size, size); };
    img.src = url;
  };
  const hit = cache.get(key);
  if (hit) { draw(hit); return out; }
  let sp: Species;
  try { sp = new Species(nextId--, d, 'veyr', null, 'portrait'); } catch (e) { console.warn('portrait', e); return out; }
  out.classList.add('wait');
  const render = () => {
    let url = '';
    try { url = thumb(sp); } catch (e) { console.warn('portrait', e); }
    if (!url) return;
    cache.set(key, url); out.classList.remove('wait'); draw(url);
  };
  let m: Live | null = null;
  try { m = sp.model as unknown as Live; } catch (e) { console.warn('portrait model', e); return out; }
  if (!m.live) { render(); return out; }
  // the model is still loading: poll until it has arrived (a minute at most)
  let n = 0;
  const id = setInterval(() => { if (!m!.live) { clearInterval(id); render(); } else if (++n > 200) clearInterval(id); }, 300);
  return out;
}
export const portraitOf = (R: Ranch, b: Beast, size = 96) => portrait(R.designOf(b), `${b.lineage}|${b.genome.seed}|${b.implants.map((i) => i.id).join(',')}|${Math.min(1, b.age / AGE.grow) < 1 ? 'j' : 'a'}`, size);

// ------------------------------------------------------------------------------------------------ css
let CSS = false;
export function cardCSS() {
  installKitStyle();
  if (CSS) return; CSS = true;
  const st = document.createElement('style'); st.id = 'bz-css';
  st.textContent = `
.bz-card { position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 5px 10px; align-items: start; padding: 12px 14px 12px; min-width: 0; color: var(--k7-cream); }
.bz-card.flat { background: linear-gradient(#2a2c26, #1c1d1a); box-shadow: inset 0 0 0 2px #4a4a3e, 0 0 0 2px #08090c; }
.bz-card.sel::after { content: ''; position: absolute; inset: 3px; border: 2px solid #ffc560; box-shadow: 0 0 8px rgba(255,197,96,.45); pointer-events: none; }
.bz-sel { position: fixed; right: 12px; top: 284px; z-index: 30; width: 330px; pointer-events: auto; }
.bz-well { position: relative; padding: 5px; }
.bz-pic { display: block; image-rendering: pixelated; background: radial-gradient(#3e4a3a, #12160f 75%); }
.bz-pic.wait { background: radial-gradient(#3e4a3a, #12160f 75%), repeating-linear-gradient(90deg, rgba(255,255,255,.04) 0 2px, transparent 2px 4px); animation: bz-scan 1s steps(4) infinite; }
@keyframes bz-scan { 50% { filter: brightness(1.25); } }
/* the name plate under the portrait: centred and as wide as its name (BURROWSNOUT, CROSSBRED run past a 64 px
   portrait's edge onto the well's rim rather than being cut off) */
.bz-stamp { position: absolute; left: 50%; bottom: 3px; transform: translateX(-50%); min-width: calc(100% - 8px); box-sizing: border-box; text-align: center; font: 11px 'OW Num', monospace; color: #1a1408; background: #d8ceb0; box-shadow: inset 0 -2px 0 #8a8068, 0 0 0 1px #08090c; padding: 0 3px; white-space: nowrap; }
.bz-hd { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.bz-name { display: flex; align-items: center; gap: 6px; }
.bz-name .k7-t16 { overflow: hidden; text-overflow: ellipsis; }
.bz-lamp { width: 10px; height: 10px; flex: none; border-radius: 50%; border: 2px solid #08090c; background: var(--c, #9fe08a); box-shadow: 0 0 6px var(--c, #9fe08a), inset 1px 1px 0 rgba(255,255,255,.6); margin-left: auto; }
.bz-sub { color: var(--k7-dim) !important; white-space: normal; overflow-wrap: anywhere; }
.bz-life { position: relative; height: 8px; background: #08090c; box-shadow: inset 0 0 0 1px #3a3a30; margin: 2px 0 1px; }
.bz-life i { position: absolute; top: 1px; bottom: 1px; }
.bz-life b { position: absolute; top: -3px; bottom: -3px; width: 3px; background: #f2ead2; box-shadow: 0 0 0 1px #08090c; }
.bz-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.bz-chip { display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 6px 0 3px; background: linear-gradient(#4a4232, #2e281c); border: 1px solid #08090c; box-shadow: inset 0 1px 0 rgba(255,236,180,.25), inset 0 -2px 0 rgba(0,0,0,.35), 1px 1px 0 #08090c; cursor: help; }
.bz-chip .k7-t16 { font-size: 16px; line-height: 16px; }
.bz-chip.n { background: linear-gradient(#2e4a60, #1a2c3c); }
.bz-chip.cy { background: linear-gradient(#50545c, #30333a); }
.bz-chip.job { background: linear-gradient(#4a6028, #2a3a16); }
.bz-chip.warn { background: linear-gradient(#7a2c18, #4a160c); }
.bz-chip.ok { background: linear-gradient(#2c5a3a, #163020); }
.bz-ico { flex: none; image-rendering: pixelated; }
.bz-needs { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1fr; gap: 3px 10px; }
.bz-need { display: flex; align-items: center; gap: 4px; cursor: help; min-width: 0; }
.bz-need .kmeter { flex: 1; min-width: 0; grid-template-columns: minmax(0, auto) auto; gap: 4px; }
.bz-need .kmeter-cv { max-width: 100%; min-width: 0; }
.bz-need .kmeter-v { min-width: 0; white-space: nowrap; }
.bz-need .kmeter-l { display: none; }
.bz-rogue { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 1px; cursor: help; }
.bz-rlab { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; overflow: hidden; }
.bz-rlab .l { display: flex; align-items: center; gap: 5px; flex: none; }
.bz-rlab > .k7-t16 { min-width: 0; overflow: hidden; white-space: nowrap; }
.bz-rcv { display: block; image-rendering: pixelated; }
.bz-pulse { animation: bz-pulse .6s steps(3) infinite; }
@keyframes bz-pulse { 50% { filter: brightness(1.6); } }
.bz-acts { grid-column: 1 / -1; display: flex; gap: 6px; flex-wrap: wrap; align-items: center; margin-top: 2px; }
.bz-btn { font: 18px 'OW Text', monospace; color: var(--k7-cream); text-shadow: 1px 1px 0 #08090c; background: linear-gradient(#5a5a4a, #3a3a2e); border: 2px solid #08090c; box-shadow: inset 0 1px 0 #8a8a6a, inset 0 -2px 0 #22221a; padding: 2px 10px; cursor: pointer; }
.bz-btn:hover { filter: brightness(1.2); } .bz-btn:active { transform: translateY(1px); } .bz-btn[disabled] { opacity: .45; cursor: default; }
.bz-btn.y { background: linear-gradient(#c8a030, #8a6a18); color: #1a1408; text-shadow: none; box-shadow: inset 0 1px 0 #f0d070, inset 0 -2px 0 #5a4410; }
.bz-btn.on { background: linear-gradient(#5a8a3a, #3a5a22); box-shadow: inset 0 1px 0 #9ad070, inset 0 -2px 0 #22381a; }
`;
  document.head.append(st);
}
/** the first of `words` (longest first) that fits: the row (the element's parent unless given) must not overflow, and the
 *  element itself not spill past its own box; measured once laid out (a card built off the page waits until it is on) */
export function fitWords(el: HTMLElement, words: string[], row?: HTMLElement) {
  el.textContent = words[0] ?? '';
  if (words.length < 2) return;
  let n = 0;
  const fit = () => {
    const box = row ?? el.parentElement;
    if (!el.isConnected || !box || !box.clientWidth) { if (++n < 120) requestAnimationFrame(fit); return; }
    for (const w of words) { el.textContent = w; if (box.scrollWidth <= box.clientWidth + 0.5 && el.scrollWidth <= el.clientWidth + 0.5) return; }
  };
  requestAnimationFrame(fit);
}
export const t16 = (text: string, cls = '') => { const e = document.createElement('span'); e.className = 'k7-t16 ' + cls; e.textContent = text; return e; };
/** a chip: an icon, a pixel-font word, its tooltip */
export function chip(text: string, o: { cls?: string; icon?: string; tip?: () => TipContent | null } = {}): HTMLSpanElement {
  const e = document.createElement('span'); e.className = 'bz-chip ' + (o.cls ?? '');
  if (o.icon) e.append(ico(o.icon, 16));
  e.append(t16(text));
  if (o.tip) bindTip(e, o.tip);
  return e;
}
/** a small kit housing behind an element (the card, a well): cached per size, so repeated cards cost one render */
export function house(el: HTMLElement, o: { tone?: 'olive' | 'gun' | 'steel' | 'dark' | 'brass' | 'cream'; seed?: number; well?: boolean; pad?: number } = {}) {
  if (mxRes() <= 0) { el.classList.add('flat'); return null; }
  try {
    return frame(el, (w, h) => {
      const s = panelSpec(w, h, { tone: (o.tone ?? 'olive') as never, seed: o.seed ?? 17, well: o.well ? 'back' : 'none', head: o.well ? 5 : 6, foot: o.well ? 5 : 6, side: o.well ? 5 : 6, lamps: [], hazard: false, glands: 0, vents: false, guards: false });
      s.seamsY = []; s.rivets = !o.well;
      return s;
    }, { pad: o.pad ?? 8 });
  } catch { el.classList.add('flat'); return null; }
}

// ------------------------------------------------------------------------------------------------ the rogue meter
const ZONE = { calm: '#3c7a34', uneasy: '#a87a20', brk: '#a8361e' };
const LIT = { calm: '#9fe08a', uneasy: '#ffc560', brk: '#ff6a4a', rogue: '#ff3a2a' };
/** the rogue meter: an LED well in three zones (calm, uneasy, about to break), lit to the stress, its three ticks at the
 *  beast's thresholds with their numbers, the phase and a lamp; the tooltip says what each tick does */
export function rogueMeter(b: Beast, now: number, W = 300): HTMLDivElement {
  const th = thresholds(body(b).temper), v = Math.max(0, Math.min(100, b.stress.v)), max = Math.max(100, th.rogue);
  const w = document.createElement('div'); w.className = 'bz-rogue';
  // the phase in the longest wording its row has room for (ABOUT TO BREAK · IMMUNE ... down to BREAKING)
  const secs = Math.max(0, Math.ceil(b.stress.until - now));
  // the word follows the lit zone (the model moves the phase on its next tick; a card built between reads the meter)
  const sp = b.stress.phase, P = sp === 'rogue' || sp === 'sulk' || sp === 'escaped' ? sp : v >= th.brk ? 'breaking' : v >= th.uneasy ? 'uneasy' : 'calm';
  const ph = P === 'rogue' ? [`ROGUE ${secs} S`, `${secs} S`] : P === 'sulk' ? ['SULKING', 'SULK'] : P === 'breaking' ? ['ABOUT TO BREAK', 'BREAKING'] : [P.toUpperCase()];
  const imm = now < b.stress.immuneUntil, joy = b.stress.joyUntil > now;
  const suf = (long: boolean) => (imm ? (long ? ' · IMMUNE' : ' · IMM') : '') + (joy ? (long ? ' · OVERJOYED' : ' · JOY') : '');
  const words = [...new Set([ph[0] + suf(true), ph[0] + suf(false), ph[ph.length - 1] + suf(false), ph[ph.length - 1]])];
  const lit = b.stress.phase === 'rogue' ? LIT.rogue : v >= th.brk ? LIT.brk : v >= th.uneasy ? LIT.uneasy : LIT.calm;
  const lab = document.createElement('div'); lab.className = 'bz-rlab';
  const l = document.createElement('span'); l.className = 'l'; l.append(ico('gauge', 18), t16(`ROGUE METER ${Math.round(v)}`));
  const r = t16('', v >= th.uneasy ? '' : 'bz-sub');
  fitWords(r, words, lab);
  if (v >= th.brk || b.stress.phase === 'rogue') r.classList.add('bz-pulse');
  r.style.color = v >= th.uneasy ? lit : '';
  lab.append(l, r);
  // the well, drawn in art pixels: a black recess, the zones as dim LEDs, the lit ones, ticks with numbers above
  const H = 34, k = Math.max(1, mxRes()), cv = document.createElement('canvas');
  cv.className = 'bz-rcv' + (b.stress.phase === 'rogue' || v >= th.brk ? ' bz-pulse' : '');
  cv.width = Math.round(W * k); cv.height = Math.round(H * k); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const c = cv.getContext('2d')!; c.setTransform(k, 0, 0, k, 0, 0);
  const y0 = 14, bh = 16, x0 = 2, bw = W - 4;
  c.fillStyle = '#060708'; c.fillRect(x0 - 2, y0 - 2, bw + 4, bh + 4);
  c.fillStyle = '#2c3238'; c.fillRect(x0 - 2, y0 + bh + 1, bw + 4, 1);
  const segs = 40, gw = (bw - 4 - (segs - 1) * 2) / segs;
  for (let i = 0; i < segs; i++) {
    const at = ((i + 0.5) / segs) * max, x = Math.round(x0 + 2 + i * (gw + 2));
    const zone = at >= th.brk ? 'brk' : at >= th.uneasy ? 'uneasy' : 'calm', on = at <= v;
    c.fillStyle = on ? (b.stress.phase === 'rogue' ? LIT.rogue : LIT[zone]) : ZONE[zone];
    c.globalAlpha = on ? 1 : 0.42; c.fillRect(x, y0 + 2, Math.max(1, Math.round(gw)), bh - 4); c.globalAlpha = 1;
    if (on) { c.fillStyle = 'rgba(255,255,235,.55)'; c.fillRect(x, y0 + 2, Math.max(1, Math.round(gw)), 2); }
  }
  c.fillStyle = 'rgba(190,220,255,0.09)'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + bw * 0.4, y0); c.lineTo(x0 + bw * 0.28, y0 + bh); c.lineTo(x0, y0 + bh); c.fill();
  c.font = "11px 'OW Num', monospace"; c.textBaseline = 'alphabetic';
  for (const at of [th.uneasy, th.brk, th.rogue]) {
    const x = Math.round(x0 + (at / max) * bw) - 1;
    c.fillStyle = '#08090c'; c.fillRect(x - 1, y0 - 5, 4, bh + 9);
    c.fillStyle = '#f2ead2'; c.fillRect(x, y0 - 4, 2, bh + 7);
    const s = String(at), tw = c.measureText(s).width, tx = Math.min(W - tw - 1, Math.max(1, x + 1 - tw / 2));
    c.fillStyle = '#08090c'; c.fillText(s, tx + 1, y0 - 5); c.fillStyle = '#f2ead2'; c.fillText(s, tx, y0 - 6);
  }
  w.append(lab, cv);
  bindTip(w, () => ({
    title: 'ROGUE METER', sub: `${b.name.toUpperCase()} · STRESS ${Math.round(b.stress.v)}`,
    desc: `+${STRESS.climb}/min for each need in the red; all green -${STRESS.fall}/min (-${STRESS.fallComfort} more with comfort above expectation).${body(b).temper ? ` Its ${body(b).temper} head shifts the ticks ${body(b).temper === 'docile' ? 'up' : 'down'} ${STRESS.shift}.` : ''}`,
    rows: [[`${th.uneasy}  uneasy`, '-20% work'], [`${th.brk}  about to break`, 'alert ~60 s ahead'], [`${th.rogue}  rogue episode`, `45-90 s, then ${STRESS.catharsis} and 4 min immune`], ['Episodes so far', b.stress.episodes]],
    status: b.stress.phase === 'rogue' ? ['Rogue now', 'bad'] : v >= th.brk ? ['About to break: feed, bed and settle it', 'bad'] : v >= th.uneasy ? ['Uneasy: working 20% slower', 'warn'] : ['Calm', 'ok'],
  }));
  return w;
}

// ------------------------------------------------------------------------------------------------ the card
const STAGE_TXT = { juvenile: 'JUVENILE', adult: 'ADULT', elder: 'ELDER' } as const;
/** the beast card (o.w: the rogue meter's width; o.house false: no housing, e.g. inside another panel's well) */
export function beastCard(R: Ranch, b: Beast, o: { pic?: number; acts?: boolean; sel?: boolean; w?: number; house?: boolean } = {}): HTMLDivElement {
  cardCSS();
  const now = R.now, rt = R.rtOf(b), bd = body(b), arch = archetypeOf(b.genome), st = stageOf(b.age, b.lifespan), t = tier(b);
  const el = document.createElement('div'); el.className = 'bz-card' + (o.sel ? ' sel' : ''); el.dataset.beast = String(b.id);
  // the portrait in its sunk well, the species (or archetype) stamped under it
  const well = document.createElement('div'); well.className = 'bz-well';
  well.append(portraitOf(R, b, o.pic ?? 88));
  const base = shown(b.genome.slots.torso).sp;
  const stamp = document.createElement('span'); stamp.className = 'bz-stamp'; stamp.textContent = (arch?.name ?? speciesName(base)).toUpperCase(); well.append(stamp);
  bindTip(well, () => ({ title: b.lineageName.toUpperCase(), sub: arch ? `ARCHETYPE · ${arch.name.toUpperCase()}` : `BASE · ${speciesName(base).toUpperCase()}`, desc: arch ? `${arch.name}: ${JOB[arch.job].does}. Rogue: ${arch.rogue}. Overjoyed: ${arch.joy}.` : 'A crossbred body: its job comes from what its genome shows (hands, rumps, legs, back, horns, claws, organ).', rows: [['Generation', b.gen], ['Mother', b.mother !== null ? R.byId(b.mother)?.name ?? `#${b.mother}` : 'wild'], ['Father', b.father !== null ? R.byId(b.father)?.name ?? `#${b.father}` : 'wild'], ['Butts', 1 + bd.rumps], ['Extra arms', bd.arms ? 'a pair' : 'none'], ['Organ', bd.organ ?? 'none']] }));
  el.append(well);
  const hd = document.createElement('div'); hd.className = 'bz-hd';
  const nm = document.createElement('div'); nm.className = 'bz-name';
  const phaseCol = b.stress.phase === 'rogue' ? '#ff3a2a' : b.stress.phase === 'breaking' ? '#ff6a4a' : b.stress.phase === 'uneasy' || b.stress.phase === 'sulk' ? '#ffc560' : '#9fe08a';
  const lamp = document.createElement('i'); lamp.className = 'bz-lamp'; lamp.style.setProperty('--c', phaseCol);
  nm.append(t16(b.name.toUpperCase()), lamp);
  hd.append(nm, t16(`${b.lineageName} · GEN ${b.gen}`, 'bz-sub'));
  // the life bar: juvenile (to 6:00), adult, elder (past 3/4 of its span), the marker at its age
  const life = document.createElement('div'); life.className = 'bz-life';
  const L = Math.max(1, b.lifespan), gx = (AGE.grow / L) * 100, ex = AGE.elderAt * 100;
  for (const [a, z, col] of [[0, gx, '#4a8a9a'], [gx, ex, '#5a8a3a'], [ex, 100, '#8a5a3a']] as [number, number, string][]) { const i = document.createElement('i'); i.style.left = a + '%'; i.style.width = (z - a) + '%'; i.style.background = col; life.append(i); }
  const mk = document.createElement('b'); mk.style.left = `calc(${Math.min(100, (b.age / L) * 100)}% - 1px)`; life.append(mk);
  bindTip(life, () => ({ title: 'LIFE', sub: `${STAGE_TXT[st]} · ${fmt(b.age)} OF ${fmt(b.lifespan)}`, desc: 'Juvenile until 6:00 (it eats 1.5x and does not work), adult, then elder past three quarters of its life (-30% work). Beasts live about three hours; death comes from fights, hunger, injuries or going rogue.', rows: [['Age', fmt(b.age)], ['Grown at', fmt(AGE.grow)], ['Elder at', fmt(b.lifespan * AGE.elderAt)], ['Lifespan', fmt(b.lifespan)]] }));
  hd.append(t16(`${STAGE_TXT[st]} · ${fmt(b.age)}${b.tamed ? '' : ` · TAMING ${Math.floor(b.tameT)}/120`}`, 'bz-sub'), life);
  // chips: job, tier, implants, temper, litter, act
  const chips = document.createElement('div'); chips.className = 'bz-chips';
  const j = b.jobs[0];
  if (j) chips.append(chip(JOB[j].name + (b.jobs.length > 1 ? ` +${b.jobs.length - 1}` : ''), { cls: 'job', icon: JOB_ICON[j], tip: () => ({ title: JOB[j].name, sub: `JOB · N${JOB[j].tier}`, desc: `${JOB[j].does}.`, rows: [...b.jobs.map((x, i) => [i ? `Also` : 'Works', JOB[x].name] as [string, string]), ['Work speed', `${Math.round(workMul(b, now) * 100)}%`], ['Rogue', JOB[j].rogue.text], ['Overjoyed', JOB[j].joy.text]] }) }));
  else chips.append(chip(b.tamed ? (st === 'juvenile' ? 'GROWING' : 'NO JOB') : 'UNTAMED', { cls: 'warn', icon: b.tamed ? 'gear' : 'lock', tip: () => ({ title: b.tamed ? (st === 'juvenile' ? 'GROWING' : 'NO JOB') : 'UNTAMED', desc: !b.tamed ? 'Fed and rested for 2 minutes after the catch it is tame (stress falls from 60).' : st === 'juvenile' ? 'A juvenile does not work; it is grown at 6:00.' : 'No job its body and neural tier allow: install a Neural Tab at the Implant Table, or splice a body for one.' }) }));
  chips.append(chip(`N${t}`, { cls: 'n', icon: 'brain', tip: () => ({ title: `NEURAL TIER N${t}`, sub: t ? partName(b.implants.find((i) => NEURAL[i.id])?.id ?? '').toUpperCase() : 'NO NEURAL IMPLANT', desc: 'N0 passive producers only; N1 one simple job (Neural Tab); N2 two jobs, machines and fighting (Cortex Chip); N3 three jobs, lines, squads (Cortex Lattice); N4 leads four beasts (Mind Crown).', rows: [['Load capacity', CAPACITY[t]], ['Comfort expected', Math.round(expect(b))]] }) }));
  for (const i of b.implants) {
    const nn = !!NEURAL[i.id];
    chips.append(chip(`${partName(i.id).toUpperCase()}${nn ? '' : ` ${Math.round(i.wear * 100)}%`}`, { cls: nn ? 'n' : 'cy', icon: nn ? 'chip' : 'socket', tip: () => ({ title: partName(i.id).toUpperCase(), sub: nn ? 'NEURAL IMPLANT' : 'CYBER PART', desc: nn ? 'Sets the beast\'s neural tier: the jobs it may run and the load it carries.' : 'A cyber part on one of its sockets; it adds neural load. Removed at the Implant Table it goes to the spares shelf at +10% wear.', rows: [['Wear', `${Math.round(i.wear * 100)}%`], ['Neural load', nn ? 0 : implantLoad(i.id)]] }) }));
  }
  if (bd.temper) chips.append(chip(bd.temper.toUpperCase(), { cls: bd.temper === 'volatile' ? 'warn' : 'ok', icon: 'heart', tip: () => ({ title: bd.temper!.toUpperCase(), sub: 'A GENE OF ITS HEAD', desc: bd.temper === 'docile' ? 'Docile: its rogue meter ticks sit 15 higher.' : 'Volatile: its rogue meter ticks sit 15 lower.' }) }));
  if (b.pregnancy) chips.append(chip(`DUE ${fmt(b.pregnancy.due - now)}`, { cls: 'job', icon: 'helix', tip: () => ({ title: 'CARRYING A LITTER', desc: `${b.pregnancy!.litter.length} in the litter, due in the Breeding Pen's nest.`, rows: [['Due in', fmt(b.pregnancy!.due - now)]] }) }));
  if (rt) chips.append(chip(rt.act.toUpperCase(), { cls: rt.act === 'rogue' ? 'warn' : '', icon: ACT_ICON[rt.act] ?? 'beast', tip: () => ({ title: rt.act.toUpperCase(), sub: 'WHAT IT IS DOING', desc: ACT_TXT[rt.act] ?? '', rows: rt.home !== null ? [['Lives in', R.roomOf(rt)?.label() ?? 'no room']] : [['Lives in', 'no room: out in the open']] }) }));
  hd.append(chips);
  el.append(hd);
  // needs: four segmented meters with their icons
  const nd = document.createElement('div'); nd.className = 'bz-needs';
  const exv = expect(b), cap = capacity(b), mw = Math.max(56, Math.round(((o.w ?? 300) - 10) / 2 - 70));
  const need = (icon: string, label: string, f: number, col: 'red' | 'green' | 'teal' | 'amber' | 'white', value: string | number, tip: () => TipContent) => {
    const e = document.createElement('div'); e.className = 'bz-need';
    e.append(ico(icon, 18), meter(label, f, { w: mw, segs: 8, col, value }).el);
    bindTip(e, tip); return e;
  };
  nd.append(
    need('i:fodder', 'FOOD', b.needs.food / 100, b.needs.food < NEEDS.red ? 'red' : 'green', Math.round(b.needs.food), () => ({ title: 'FOOD', desc: `Fodder from its room's trough; a full stomach lasts ${NEEDS.foodMin} minutes. Below ${NEEDS.red} it is in the red: stress climbs, then it starves.`, rows: [['Food', Math.round(b.needs.food)], ['Eats', `${arch?.fodder ?? 1} fodder/min`]], status: b.needs.food < NEEDS.red ? ['Starving', 'bad'] : b.needs.food < 55 ? ['Hungry', 'warn'] : ['Fed', 'ok'] })),
    need('bunk', 'REST', b.needs.rest / 100, b.needs.rest < NEEDS.red ? 'red' : 'teal', Math.round(b.needs.rest), () => ({ title: 'REST', desc: `${NEEDS.workMin} minutes of work empty it; ${NEEDS.bedMin} minutes in a straw bed fill it. Below ${NEEDS.red} it is in the red.`, rows: [['Rest', Math.round(b.needs.rest)]], status: b.needs.rest < NEEDS.red ? ['Exhausted', 'bad'] : ['Rested', 'ok'] })),
    need('lamp', 'COMFORT', Math.min(1, b.needs.comfort / 100), b.needs.comfort < exv ? 'red' : 'amber', `${Math.round(b.needs.comfort)}/${Math.round(exv)}`, () => ({ title: 'COMFORT', desc: `Its room's score (windows, lamps, beds, a clean floor) against what it expects: ${NEEDS.expectBase} + ${NEEDS.expectPerTier} per neural tier, + its traits. Out in the open it is ${NEEDS.outdoors}.`, rows: [['Comfort', Math.round(b.needs.comfort)], ['Expects', Math.round(exv)]], status: b.needs.comfort < exv ? ['Below expectation', 'warn'] : ['Content', 'ok'] })),
    need('brain', 'LOAD', Math.min(1, b.needs.load / Math.max(1, cap)), b.needs.load > cap ? 'red' : 'white', `${b.needs.load}/${cap}`, () => ({ title: 'NEURAL LOAD', desc: '5 per job, 4 per cyber limb, 3 per sensor, 2 for armour; the neural tier sets the capacity (N1 10, N2 20, N3 35, N4 50).', rows: [['Load', b.needs.load], ['Capacity', cap]], status: b.needs.load > cap ? ['Overloaded', 'bad'] : ['Within capacity', 'ok'] })),
  );
  el.append(nd, rogueMeter(b, now, Math.max(200, (o.w ?? 300) - 4)));
  if (o.acts) {
    const acts = document.createElement('div'); acts.className = 'bz-acts';
    const say = t16('', 'bz-sub');
    const key = (label: string, fn: () => string | null, tip: TipContent) => { const k = pkey(label, () => { const why = fn(); say.textContent = why ?? ''; }, { h: 26, tone: 'cream', lamp: false, sound: 'click' }); k.addEventListener('click', (e) => e.stopPropagation()); bindTip(k, () => tip); return k; };
    acts.append(key('SAMPLE', () => R.sample(b.id) ?? `${b.name} walks to the Sampler`, { title: 'SAMPLE', desc: 'It walks to the Sampler: 10 s and +10 stress for one tissue sample (the Sequencer reads one slot of it into a gene vial).' }));
    acts.append(key('FIND', () => { const c = rt?.c; if (!c) return 'Not in the world'; R.g.cam.lookAt(c.x, c.z, false); return null; }, { title: 'FIND', desc: 'The camera goes to it.' }));
    if (workMul(b, now) <= 0 && b.tamed && st !== 'juvenile' && !b.jobs.length) say.textContent = 'NEEDS A NEURAL IMPLANT';
    acts.append(say);
    el.append(acts);
  }
  if (o.house !== false) house(el, { tone: o.sel ? 'brass' : 'olive', seed: 7 + (b.id % 5) });
  void stage;
  return el;
}
const ACT_ICON: Partial<Record<string, string>> = { eat: 'i:fodder', sleep: 'bunk', work: 'gear', caged: 'lock', led: 'drone', surgery: 'wrench', recover: 'bunk', sample: 'flask', mate: 'heart', rogue: 'danger', sulk: 'danger', idle: 'beast' };
const ACT_TXT: Partial<Record<string, string>> = {
  idle: 'Wandering its yard.', eat: 'Eating at its room\'s trough.', sleep: 'Asleep in a straw bed.', work: 'At its job.', caged: 'Shut in the Cage Trap, waiting for the drone to lead it to a pen.',
  led: 'On the drone\'s line, walking to a pen.', surgery: 'On the Implant Table.', recover: 'Resting after surgery.', sample: 'At the Sampler.', mate: 'In the Breeding Pen with its mate.',
  rogue: 'A rogue episode: keep clear until it is over.', sulk: 'Sulking (the Inhibitor turned an episode into this).', gone: 'Gone.',
};
