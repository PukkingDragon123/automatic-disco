// MERIDIAN's two endings (V9 section 3: win = hold 5 nodes; lose = the crew dead or the air gone), each a composed
// screen over the running game: a Blender render from the game's own models fills the window at a whole multiple
// (public/space/art/win.png | lose.png, tools/blender/space_art.py: the fleet outbound over the rock / the landing
// cave gone cold), a headline in the heading face with the reason under it, and the MISSION REPORT plate in the kit's
// riveted housing: sols, time, objectives, the crew (their portraits, alive or how they died), the rock (tunnels,
// machines, drones), the sector (nodes held as beacon pips, battles, kills, hulls lost, credits) and the keys.
//   openEnding('win' | 'lose', report, { onNew, onTitle, onFlyOn? })   -> the overlay (dispose() closes it)
// Counters roll up, the plate slides in, a stamp lands with a thunk; the sounds are the recorded stings.
import { panel, pkey, bindTip, type Panel } from '../../ui/kit/panel';
import { pop } from '../../ui/kit/juice';
import { uiSfx } from '../../ui/kit/sound';
import { portrait } from '../../limbo/human/portrait';
import { ROSTER, type CrewId } from '../crew/roster';
import { sfx } from '../rock/audio';
import { installMeridianCSS, px } from './theme';

export interface EndReport {
  /** why the mission ended: the loss's cause, or the win line */
  why: string;
  time: number; sol: number;
  goals: [number, number];
  crew: { id: CrewId; alive: boolean; cause?: string | null }[];
  dug: number; machines: number; drones: number;
  held: number; need: number;
  ships: number; credits: number;
  battles: number; won: number; kills: number; hullsLost: number; claims: number;
}
export interface EndHandle { el: HTMLDivElement; dispose(): void }

const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', parent?: HTMLElement, text?: string) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };
const mmss = (t: number) => `${Math.floor(t / 3600) ? Math.floor(t / 3600) + ':' : ''}${String(Math.floor(t / 60) % 60).padStart(Math.floor(t / 3600) ? 2 : 1, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  installMeridianCSS();
  const s = document.createElement('style'); s.id = 'meridian-end-css';
  s.textContent = `
.mr-end { position: fixed; inset: 0; z-index: 80; overflow: hidden; background: #020308; opacity: 0; transition: opacity .6s ease-out; font-family: 'OW Text', monospace; }
.mr-end.on { opacity: 1; }
.mr-end .art { position: absolute; inset: 0; background-repeat: no-repeat; background-position: left center; background-size: auto 100%; image-rendering: pixelated; }
.mr-end.lose .art { background-position: center center; }
/* a slow push in on the art, a vignette, scan lines and a film of grain: the screen is a still frame of the game */
.mr-end .art { animation: mr-end-push 30s linear both; transform-origin: 30% 50%; }
@keyframes mr-end-push { from { transform: scale(1); } to { transform: scale(1.04); } }
.mr-end .veil { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(ellipse 80% 90% at 34% 50%, transparent 40%, rgba(2,3,8,.55) 78%, rgba(2,3,8,.85)), repeating-linear-gradient(180deg, rgba(0,0,0,.16) 0 1px, transparent 1px 3px); }
.mr-end.lose .veil { background: radial-gradient(ellipse 70% 80% at 40% 46%, transparent 30%, rgba(4,2,6,.6) 72%, rgba(4,2,6,.9)), repeating-linear-gradient(180deg, rgba(0,0,0,.2) 0 1px, transparent 1px 3px); }
.mr-end .head { position: absolute; left: 34px; top: 26px; display: grid; gap: 4px; max-width: 54%; }
.mr-end .head .k7-t48 { color: #f2c862; font-size: 82px; line-height: 70px; font-family: 'OW Head', monospace; letter-spacing: 1px; }
.mr-end.lose .head .k7-t48 { color: #ff7a5a; }
.mr-end .head .sub { font-family: 'OW Sub', monospace; font-size: 27px; line-height: 27px; color: #e8e2c8; white-space: normal; text-shadow: 2px 2px 0 #08090c, 0 0 8px rgba(0,0,0,.8); }
.mr-end .head .mr-st { color: #9aa294; font-size: 11px; }
.mr-end .stamp { position: absolute; left: 40px; bottom: 30px; padding: 6px 12px 7px; border: 3px solid currentColor; color: #62e8d8; font-family: 'OW Sub', monospace; font-size: 27px; line-height: 27px; letter-spacing: 2px; transform: rotate(-6deg); opacity: .85; text-shadow: none; box-shadow: inset 0 0 0 2px rgba(0,0,0,.35); mix-blend-mode: screen; }
.mr-end.lose .stamp { color: #ff5a3a; }
.mr-end .rep { position: absolute; right: 22px; top: 18px; max-height: calc(100% - 36px); width: 392px; display: flex; flex-direction: column; transform: translateX(440px); transition: transform .42s cubic-bezier(.2,1.4,.4,1) .25s; }
.mr-end.on .rep { transform: none; }
.mr-end .rep > .kp { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.mr-end .rep .kp-body { display: flex; flex-direction: column; gap: 6px; min-height: 0; flex: 1; }
.mr-end .rows { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 6px; }
.mr-end .cell { display: grid; grid-template-columns: 1fr auto; align-items: baseline; gap: 4px; padding: 4px 7px 5px; background: linear-gradient(#14181c, #0c0f12); box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #2a3036, inset -1px -1px 0 #08090b; cursor: help; }
.mr-end .cell .mr-st { color: #9aa294; }
.mr-end .cell .k7-t16 { color: #fff4d0; text-align: right; }
.mr-end .cell.wide { grid-column: 1 / -1; }
.mr-end .crew { display: grid; gap: 4px; }
.mr-end .cm { display: grid; grid-template-columns: 40px 1fr; gap: 8px; align-items: center; padding: 3px 6px 3px 3px; background: linear-gradient(#14181c, #0c0f12); box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #2a3036; }
.mr-end .cm .face { width: 40px; height: 40px; position: relative; background: radial-gradient(circle at 40% 35%, #2a323e, #0c0f12 75%); box-shadow: inset 0 0 0 1px #050607; overflow: hidden; }
.mr-end .cm .face canvas { width: 40px; height: 40px; }
.mr-end .cm.dead .face canvas { filter: grayscale(1) brightness(.9) contrast(1.15); }
.mr-end .cm.dead .face::after { content: ''; position: absolute; inset: 0; background: linear-gradient(135deg, transparent 46%, rgba(255,90,58,.55) 46% 54%, transparent 54%); }
.mr-end .cm .nm { color: #f2c862; display: block; }
.mr-end .cm .st { display: block; margin-top: 3px; color: #5cff7a; }
.mr-end .cm.dead .nm { color: #b8b4a0; }
.mr-end .cm.dead .st { color: #ff7a5a; }
.mr-end .held { display: flex; align-items: center; gap: 8px; }
.mr-end .held .pp { display: flex; gap: 4px; }
.mr-end .held .pp i { width: 14px; height: 14px; background: #0a0c0e; box-shadow: inset 0 0 0 1px #050607, inset 2px 2px 0 #000, inset -1px -1px 0 #2c3238; }
.mr-end .held .pp i.on { background: #62e8d8; box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #c8fff6, 0 0 6px #62e8d8; }
.mr-end .held .k7-t16 { color: #62e8d8; }
.mr-end .keys { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; padding-top: 8px; }
@media (max-height: 760px) { .mr-end .rows { gap: 3px 5px; } .mr-end .cell { padding: 3px 6px 4px; } .mr-end .cm { padding: 2px 6px 2px 2px; } }
`;
  document.head.append(s);
}

/** count a number up into an element (the kit's rolling counters) */
function roll(e: HTMLElement, to: number, fmt: (v: number) => string, delay: number) {
  e.textContent = fmt(0);
  const t0 = performance.now() + delay, dur = 700;
  const step = (now: number) => {
    if (!e.isConnected) return;
    const k = Math.max(0, Math.min(1, (now - t0) / dur)), ease = 1 - (1 - k) ** 3;
    e.textContent = fmt(Math.round(to * ease));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function openEnding(kind: 'win' | 'lose', r: EndReport, o: { onNew: () => void; onTitle: () => void; onFlyOn?: () => void }): EndHandle {
  css();
  const win = kind === 'win';
  const root = el('div', 'mr-end ' + kind, document.body);
  const art = el('div', 'art', root); art.style.backgroundImage = `url('${BASE}space/art/${kind}.png')`;
  el('div', 'veil', root);
  // the headline
  const head = el('div', 'head', root);
  el('span', 'mr-st', head, win ? 'UNAA MERIDIAN · SECTOR 2031 · TRANSMISSION' : 'UNAA MERIDIAN · ASTEROID 2031-RQ · LAST LOG');
  el('div', 'k7-t48', head, win ? 'SECTOR HELD' : 'MISSION LOST');
  el('div', 'sub', head, r.why);
  el('div', 'stamp', root, win ? 'CLAIM CONFIRMED' : 'NO SIGNAL');
  // the report plate
  const rep = el('div', 'rep', root);
  const p: Panel = panel({ title: 'MISSION REPORT', tone: win ? 'gun' : 'red', lamps: win ? ['green', 'amber'] : ['red', 'red'], serial: win ? 'DEBRIEF' : 'CASUALTY', stencil: 'UNAA MERIDIAN · FORM 7-C', hazard: !win, knobs: 2, handles: true });
  rep.append(p.el);
  let d = 500;
  const rows = el('div', 'rows', p.body);
  const cell = (k: string, v: number, fmt: (v: number) => string, tip: string, wide = false) => {
    const c = el('div', 'cell' + (wide ? ' wide' : ''), rows); el('span', 'mr-st', c, k); const val = el('span', 'k7-t16', c);
    roll(val, v, fmt, (d += 90)); bindTip(c, () => ({ title: k, desc: tip }));
  };
  cell('SOLS', r.sol, String, 'Days on the rock (a sol is the star\'s turn: 150 s).');
  cell('MISSION TIME', Math.round(r.time), (v) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`, 'Minutes on the clock since the lander touched down.');
  cell('OBJECTIVES', r.goals[0], (v) => `${v}/${r.goals[1]}`, 'Mission objectives completed.');
  cell('TUNNELS DUG', r.dug, String, 'Rock cells cut out of the asteroid.');
  cell('MACHINES', r.machines, String, 'Machines standing in the tunnels at the end.');
  cell('DRONES', r.drones, String, 'Work drones in service.');
  cell('BATTLES', r.battles, (v) => `${Math.min(v, r.won)}/${v} WON`, 'Engagements fought and won.');
  cell('KILLS', r.kills, String, 'Pirate hulls destroyed.');
  cell('HULLS LOST', r.hullsLost, String, 'Meridian hulls lost in battle.');
  cell('CREDITS', r.credits, (v) => `${v} CR`, 'Credits in the fleet\'s account.');
  // the sector: nodes held as beacon pips
  const held = el('div', 'cell wide held', rows); el('span', 'mr-st', held, 'NODES HELD');
  const pp = el('span', 'pp', held);
  const pips: HTMLElement[] = [];
  for (let i = 0; i < r.need; i++) pips.push(el('i', '', pp));
  el('span', 'k7-t16', held, `${Math.min(r.held, r.need)}/${r.need}`);
  pips.forEach((e, i) => { if (i < r.held) setTimeout(() => { e.classList.add('on'); uiSfx('tick', 0.5, 1 + i * 0.08); }, (d += 120)); });
  bindTip(held, () => ({ title: 'NODES HELD', desc: `Claim beacons burning in the sector (${r.need} hold it).` }));
  // the crew: their portraits, alive or how they died
  el('span', 'mr-st', p.body, 'THE CREW');
  const crew = el('div', 'crew', p.body);
  for (const c of r.crew) {
    const m = el('div', 'cm' + (c.alive ? '' : ' dead'), crew), face = el('div', 'face', m), tx = el('div', '', m);
    el('span', 'mr-st nm', tx, ROSTER[c.id].name.toUpperCase());
    el('span', 'mr-st st', tx, c.alive ? 'ALIVE' : (c.cause || 'LOST').toUpperCase());
    const f = portrait(c.id); if (f) face.append(px(f, 1));
  }
  // the keys
  const keys = el('div', 'keys', p.body);
  const key = (label: string, fn: () => void, tone?: 'red') => { keys.append(pkey(label, () => { dispose(); fn(); }, { w: 104, tone, sound: 'confirm' })); };
  if (o.onFlyOn) key('FLY ON', o.onFlyOn);
  key('NEW MISSION', o.onNew);
  key('TITLE', o.onTitle, win ? undefined : 'red');
  // the entrance: fade, slide, stamp
  requestAnimationFrame(() => root.classList.add('on'));
  sfx(win ? 'chime' : 'dark', { vol: 0.8 });
  const stampT = setTimeout(() => { root.classList.add('stamped'); sfx('hammer', { vol: 0.7 }); pop(root.querySelector('.stamp') as HTMLElement, 1.4); }, d + 300);
  function dispose() { clearTimeout(stampT); root.remove(); }
  return { el: root, dispose };
}
