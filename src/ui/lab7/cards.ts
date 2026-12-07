// BEASTS UI parts shared by the BEASTS screen (ui/lab7/beasts.ts), the Splice Rig (ui/lab7/rig.ts) and the card over
// a selected beast in the world: the beast's portrait (its own sculpt, rendered in the kit look and cached by genome and
// parts), and the beast card: name and lineage, age stage, the four needs as segmented meters, the ROGUE METER with
// its ticks at the beast's thresholds (50 / 80 / 100, shifted 15 by a Docile or Volatile head), its job and implants.
import { thumb } from '../thumbs';
import { Species } from '../../game/species';
import type { Design } from '../../life/design';
import { meter } from '../kit/panel';
import { installKitStyle } from '../kit/style';
import type { Beast } from '../../beasts/beast';
import { body, tier, expect, capacity, workMul } from '../../beasts/beast';
import { thresholds } from '../../beasts/stress';
import { stageOf, AGE } from '../../beasts/age';
import { JOB } from '../../beasts/jobs';
import { NEURAL } from '../../beasts/implants';
import { archetypeOf } from '../../beasts/archetypes';
import type { Ranch } from '../../beasts/ranch';
import { partName, fmt } from '../../beasts/ranch';

const cache = new Map<string, string>();
let nextId = -1;
/** a beast's sculpt in its idle pose, lit like the species tree's portraits (ui/thumbs.ts renders it with the game's
 *  renderer, three-quarter view so the flank shows, a dark outline), scaled up in whole pixels; cached by `key` */
export function portrait(d: Design, key: string, size = 96): HTMLCanvasElement {
  let url = cache.get(key);
  if (url === undefined) {
    try { url = thumb(new Species(nextId--, d, 'veyr', null, 'portrait')); } catch (e) { console.warn('portrait', e); url = ''; }
    if (url) cache.set(key, url);
  }
  const out = document.createElement('canvas'); out.width = out.height = size; out.className = 'bz-pic';
  if (url) {
    const img = new Image();
    img.onload = () => { const c = out.getContext('2d')!; c.imageSmoothingEnabled = false; c.drawImage(img, 0, 0, size, size); };
    img.src = url;
  }
  return out;
}
export const portraitOf = (R: Ranch, b: Beast, size = 96) => portrait(R.designOf(b), `${b.lineage}|${b.genome.seed}|${b.implants.map((i) => i.id).join(',')}|${Math.min(1, b.age / AGE.grow) < 1 ? 'j' : 'a'}`, size);

let CSS = false;
export function cardCSS() {
  installKitStyle();
  if (CSS) return; CSS = true;
  const st = document.createElement('style'); st.id = 'bz-css';
  st.textContent = `
.bz-card { display: grid; grid-template-columns: auto 1fr; gap: 4px 10px; align-items: start; padding: 6px 8px; background: linear-gradient(#2a2c26, #1c1d1a); border: 2px solid #08090c; box-shadow: inset 0 0 0 2px #4a4a3e, inset 0 -6px 0 rgba(0,0,0,.25); min-width: 0; }
.bz-sel { position: fixed; left: 12px; bottom: 128px; z-index: 30; width: 330px; pointer-events: auto; }
.bz-card.sel { box-shadow: inset 0 0 0 2px #ffc560, 0 0 0 2px #08090c; }
.bz-pic { image-rendering: pixelated; background: radial-gradient(#3e4a3a, #1a1e18); border: 2px solid #08090c; box-shadow: inset 0 0 0 2px #5a5a48; }
.bz-hd { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.bz-sub { color: var(--k7-dim) !important; }
.bz-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.bz-chip { padding: 1px 6px; background: #3a3326; border: 1px solid #08090c; box-shadow: inset 0 0 0 1px #6a5a3a; }
.bz-chip.n { background: #24384a; box-shadow: inset 0 0 0 1px #4a7a9a; }
.bz-chip.cy { background: #3e4046; box-shadow: inset 0 0 0 1px #9aa0a8; }
.bz-chip.job { background: #3a4a22; box-shadow: inset 0 0 0 1px #8ab04a; }
.bz-chip.warn { background: #5a2416; box-shadow: inset 0 0 0 1px #e36a4c; }
.bz-needs { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1fr; gap: 2px 8px; }
.bz-rogue { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 2px; }
.bz-rbar { position: relative; height: 16px; background: #101210; border: 2px solid #08090c; box-shadow: inset 0 0 0 1px #3a3a30; }
.bz-rfill { position: absolute; left: 0; top: 0; bottom: 0; background: repeating-linear-gradient(90deg, var(--c) 0 6px, color-mix(in srgb, var(--c) 70%, #000) 6px 8px); }
.bz-tick { position: absolute; top: -5px; bottom: -5px; width: 2px; background: #f2ead2; box-shadow: 0 0 0 1px #08090c; }
.bz-tick b { position: absolute; top: -18px; left: 50%; transform: translateX(-50%); font: 12px 'Alagard', monospace; color: var(--k7-cream); text-shadow: 1px 1px 0 #08090c; }
.bz-tick.end b { left: auto; right: 0; transform: none; }
.bz-rlab { display: flex; justify-content: space-between; gap: 8px; margin: 6px 0 15px; }
.bz-pulse { animation: bz-pulse .6s steps(3) infinite; }
@keyframes bz-pulse { 50% { filter: brightness(1.6); } }
.bz-acts { grid-column: 1 / -1; display: flex; gap: 6px; flex-wrap: wrap; }
.bz-btn { font: 16px 'Alagard', monospace; color: var(--k7-cream); text-shadow: 1px 1px 0 #08090c; background: linear-gradient(#5a5a4a, #3a3a2e); border: 2px solid #08090c; box-shadow: inset 0 1px 0 #8a8a6a, inset 0 -2px 0 #22221a; padding: 2px 10px; cursor: pointer; }
.bz-btn:hover { filter: brightness(1.2); } .bz-btn:active { transform: translateY(1px); } .bz-btn[disabled] { opacity: .45; cursor: default; }
.bz-btn.y { background: linear-gradient(#c8a030, #8a6a18); color: #1a1408; text-shadow: none; box-shadow: inset 0 1px 0 #f0d070, inset 0 -2px 0 #5a4410; }
.bz-btn.on { background: linear-gradient(#5a8a3a, #3a5a22); box-shadow: inset 0 1px 0 #9ad070, inset 0 -2px 0 #22381a; }
`;
  document.head.append(st);
}
const t16 = (text: string, cls = '') => { const e = document.createElement('span'); e.className = 'k7-t16 ' + cls; e.textContent = text; return e; };
const chip = (text: string, cls = '') => { const e = t16(text, 'bz-chip ' + cls); return e; };

/** the rogue meter: the bar, its three ticks at the beast's thresholds, the phase */
export function rogueMeter(b: Beast, now: number): HTMLDivElement {
  const th = thresholds(body(b).temper), v = Math.max(0, Math.min(100, b.stress.v)), max = Math.max(100, th.rogue);
  const w = document.createElement('div'); w.className = 'bz-rogue';
  const bar = document.createElement('div'); bar.className = 'bz-rbar';
  const col = b.stress.phase === 'rogue' ? '#e04030' : v >= th.brk ? '#e36a4c' : v >= th.uneasy ? '#ffc560' : '#9fe08a';
  const fill = document.createElement('div'); fill.className = 'bz-rfill' + (b.stress.phase === 'rogue' || v >= th.brk ? ' bz-pulse' : ''); fill.style.setProperty('--c', col); fill.style.width = `${(v / max) * 100}%`;
  bar.append(fill);
  for (const [at, lab] of [[th.uneasy, String(th.uneasy)], [th.brk, String(th.brk)], [th.rogue, String(th.rogue)]] as [number, string][]) {
    const t = document.createElement('i'); t.className = 'bz-tick' + (at / max > 0.93 ? ' end' : ''); t.style.left = `calc(${(at / max) * 100}% - 1px)`; const n = document.createElement('b'); n.textContent = lab; t.append(n); bar.append(t);
  }
  const phase = b.stress.phase === 'rogue' ? `ROGUE ${Math.max(0, Math.ceil(b.stress.until - now))} S` : b.stress.phase === 'sulk' ? 'SULKING' : b.stress.phase.toUpperCase();
  const lab = document.createElement('div'); lab.className = 'bz-rlab';
  lab.append(t16(`ROGUE METER ${Math.round(v)}`), t16(phase + (now < b.stress.immuneUntil ? ' · IMMUNE' : '') + (b.stress.joyUntil > now ? ' · OVERJOYED' : ''), v >= th.brk ? '' : 'bz-sub'));
  w.append(lab, bar);
  return w;
}

/** the beast card */
export function beastCard(R: Ranch, b: Beast, o: { pic?: number; acts?: boolean; sel?: boolean } = {}): HTMLDivElement {
  cardCSS();
  const now = R.now, rt = R.rtOf(b), bd = body(b), arch = archetypeOf(b.genome);
  const el = document.createElement('div'); el.className = 'bz-card' + (o.sel ? ' sel' : ''); el.dataset.beast = String(b.id);
  el.append(portraitOf(R, b, o.pic ?? 88));
  const hd = document.createElement('div'); hd.className = 'bz-hd';
  const st = stageOf(b.age, b.lifespan);
  hd.append(t16(b.name.toUpperCase()), t16(`${b.lineageName}${arch ? '' : ''} · GEN ${b.gen}`, 'bz-sub'), t16(`${st.toUpperCase()} · ${fmt(b.age)} OF ${fmt(b.lifespan)} · ${b.tamed ? 'TAME' : `TAMING ${Math.floor(b.tameT)}/120 S`}`, 'bz-sub'));
  const chips = document.createElement('div'); chips.className = 'bz-chips';
  const j = b.jobs[0];
  if (j) chips.append(chip(JOB[j].name + (b.jobs.length > 1 ? ` +${b.jobs.length - 1}` : ''), 'job'));
  else chips.append(chip(b.tamed ? (st === 'juvenile' ? 'GROWING' : 'NO JOB') : 'UNTAMED', 'warn'));
  chips.append(chip(`N${tier(b)}`, 'n'));
  for (const i of b.implants) chips.append(chip(`${partName(i.id).toUpperCase()}${NEURAL[i.id] ? '' : ` ${Math.round(i.wear * 100)}%`}`, NEURAL[i.id] ? 'n' : 'cy'));
  if (bd.temper) chips.append(chip(bd.temper.toUpperCase(), bd.temper === 'volatile' ? 'warn' : ''));
  if (b.pregnancy) chips.append(chip(`DUE ${fmt(b.pregnancy.due - now)}`, 'job'));
  if (rt) chips.append(chip(rt.act.toUpperCase(), rt.act === 'rogue' ? 'warn' : ''));
  hd.append(chips);
  el.append(hd);
  // needs
  const nd = document.createElement('div'); nd.className = 'bz-needs';
  const ex = expect(b), cap = capacity(b);
  nd.append(
    meter('FOOD', b.needs.food / 100, { w: 84, segs: 8, col: b.needs.food < 20 ? 'red' : 'green', value: Math.round(b.needs.food) }).el,
    meter('REST', b.needs.rest / 100, { w: 84, segs: 8, col: b.needs.rest < 20 ? 'red' : 'teal', value: Math.round(b.needs.rest) }).el,
    meter('COMFORT', Math.min(1, b.needs.comfort / 100), { w: 84, segs: 8, col: b.needs.comfort < ex ? 'red' : 'amber', value: `${Math.round(b.needs.comfort)}/${Math.round(ex)}` }).el,
    meter('LOAD', Math.min(1, b.needs.load / Math.max(1, cap)), { w: 84, segs: 8, col: b.needs.load > cap ? 'red' : 'white', value: `${b.needs.load}/${cap}` }).el,
  );
  el.append(nd, rogueMeter(b, now));
  if (o.acts) {
    const acts = document.createElement('div'); acts.className = 'bz-acts';
    const btn = (label: string, fn: () => string | null, cls = '') => { const e = document.createElement('button'); e.className = 'bz-btn ' + cls; e.textContent = label; e.onclick = (ev) => { ev.stopPropagation(); const why = fn(); if (why) { e.title = why; e.textContent = why.toUpperCase().slice(0, 34); setTimeout(() => { e.textContent = label; }, 1800); } }; return e; };
    acts.append(btn('SAMPLE', () => R.sample(b.id)));
    acts.append(btn('FIND', () => { const c = rt?.c; if (!c) return 'Not in the world'; R.g.cam.lookAt(c.x, c.z, false); return null; }));
    if (workMul(b, now) <= 0 && b.tamed && st !== 'juvenile' && !b.jobs.length) acts.append(t16('NEEDS A NEURAL IMPLANT', 'bz-sub'));
    el.append(acts);
  }
  return el;
}
