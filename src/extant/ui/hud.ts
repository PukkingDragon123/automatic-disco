// The run's HUD (DESIGN.md 16), drawn as a naturalist's instruments in the corners of the view: who you are and the
// line of your life (top left), the field notes of what establishing the species still needs and the group as
// medallions (top right), the body's rose and wound chart (bottom left), the stomach cutaway (bottom right), the
// journal of what just happened (top), what the space in front offers and the tug and grapple gauges (bottom), the
// keys not yet learned, the call radial at the hand, the senses key, the pause and the death. It reads the Game only.
import type { Game, Hud as HudI } from '../game/play';
import { CALLS } from '../game/calls';
import { SP_COL } from '../game/senses';
import { SPECIES, stageOf } from '../sim/species';
import { el, svg, ico, keyCap, roman, kg, clamp, lerp, howDied, countUp } from './ink';
import { prefs, learn, learned, onPrefs, uiZoom, live } from './prefs';
import { Rose, Wounds } from './vitals';
import { Gut } from './gut';
import { Pack } from './pack';
import { SettingsPanel } from './settings';
import { drawing } from './specimen';

export interface HudHooks { skills(open: boolean): void; endLife(): void; title(): void }
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
/** a prompt with its keys engraved: 'E / LMB: feed on the carcass' */
function engrave(s: string): string {
  let h = esc(s).replace(/\b(LMB|RMB|Shift|Space|Tab|Esc|Ctrl|[A-Z])\b(?![a-z'’])/g, (k) => keyCap(k));
  h = h.replace(/(<\/b>)(?:\s*\/\s*(<b))/g, '$1<i class="sl">/</i>$2').replace(/^((?:<b[^]*?<\/b>(?:<i class="sl">\/<\/i>)?)+)(\s*\(hold\))?:\s*/, (_m, k, hold) => `${k}${hold ? '<i class="hold">hold</i>' : ''}<span class="sep"></span>`);
  return h;
}
const KEYMAP: Record<string, string> = { w: 'move', a: 'move', s: 'move', d: 'move', Shift: 'run', Control: 'sneak', z: 'sneak', ' ': 'dodge', e: 'eat', f: 'drink', p: 'p', l: 'lie', g: 'groom', c: 'calls', v: 'senses', '1': '1', '2': '2', '3': '3', '4': '4', Tab: 'tab', Escape: 'esc' };
const HINTS: [string, string, string][] = [['move', 'W A S D', 'move'], ['bite', 'LMB', 'bite'], ['run', 'Shift', 'run'], ['eat', 'E', 'eat'], ['drink', 'F', 'drink'], ['zoom', 'Wheel', 'zoom'],
  ['calls', 'C', 'calls'], ['senses', 'V', 'senses'], ['lie', 'L', 'rest'], ['sneak', 'Ctrl', 'sneak'], ['dodge', 'Space', 'dodge'], ['groom', 'G', 'groom'], ['tab', 'Tab', 'evolve'], ['esc', 'Esc', 'pause']];

export class Hud implements HudI {
  readonly root: HTMLElement;
  private ident: HTMLElement; private nm: HTMLElement; private sub: HTMLElement; private lifeFill: SVGLineElement; private lifeRest: SVGLineElement; private lifeMk: SVGGElement;
  private clock: HTMLElement; private sunDot: SVGCircleElement;
  private journal: HTMLElement; private notes: HTMLElement; private noteRows: Record<string, HTMLElement> = {}; private epNum: HTMLElement;
  private rose: Rose; private wounds: Wounds; private gut: Gut; private pack: Pack;
  private prompt: HTMLElement; private tug: HTMLElement; private tugArc: SVGPathElement; private grap: HTMLElement; private grapMk: HTMLElement;
  private hints: HTMLElement; private radial: HTMLElement; private radSecs: SVGGElement[] = []; private radName: HTMLElement; private radArc: SVGPathElement;
  private senses: HTMLElement; private box: HTMLElement; private hurt: HTMLElement; private death: HTMLElement | null = null;
  private pause: HTMLElement | null = null; private settings: SettingsPanel | null = null;
  private n = 0; private skillsOn = false; private lastPrompt = '#'; private notesKey = ''; private sensKey = ''; private zoom = 1; private t0 = performance.now();
  private toastSeen = new Map<string, string>(); private journalKey = ''; private deathT = 0; private lastNow = 0;
  private offs: (() => void)[] = [];
  constructor(readonly G: Game, parent: HTMLElement, readonly hooks: HudHooks) {
    live.game = G; live.epitaph = null;
    const r = (this.root = el('div', 'x-hud', parent));
    el('div', 'x-shade', r);
    this.hurt = el('div', 'x-hurt', r);
    // ---- who, and the line of a life
    const id = (this.ident = el('div', 'x-ident', r));
    this.nm = el('div', 'nm', id); this.sub = el('div', 'sub', id);
    const ls = svg('svg', { viewBox: '0 0 230 22', class: 'life' }, id);
    this.lifeRest = svg('line', { x1: 4, x2: 226, y1: 9, y2: 9, class: 'rest' }, ls);
    this.lifeFill = svg('line', { x1: 4, x2: 4, y1: 9, y2: 9, class: 'lived' }, ls);
    // the stages: a tick where each begins, its name under the middle of its stretch (the hatchling's is too short)
    for (const f of [0, 0.08, 0.25, 0.4, 0.85, 1]) { const x = 4 + f * 222; svg('line', { x1: x, x2: x, y1: f % 1 ? 6 : 5, y2: f % 1 ? 12 : 13, class: 'tick' }, ls); }
    for (const [a, b, t, st] of [[0.08, 0.25, 'juv', 'juvenile'], [0.25, 0.4, 'sub', 'subadult'], [0.4, 0.85, 'adult', 'adult'], [0.85, 1, 'elder', 'elder']] as const) {
      const tx = svg('text', { x: 4 + ((a + b) / 2) * 222, y: 21, class: 'tl', 'text-anchor': 'middle' }, ls); tx.textContent = t; tx.dataset.st = st;
    }
    this.lifeMk = svg('g', { class: 'mk' }, ls); svg('path', { d: 'M0 3.4 3 -1 -3 -1z' }, this.lifeMk);
    this.clock = el('div', 'clock', id);
    const dial = svg('svg', { viewBox: '0 0 20 20', class: 'dial' }, this.clock);
    svg('path', { d: 'M2.5 10a7.5 7.5 0 0 0 15 0z', class: 'night' }, dial); svg('circle', { cx: 10, cy: 10, r: 7.5, class: 'ring' }, dial);
    svg('line', { x1: 1, x2: 19, y1: 10, y2: 10, class: 'hz' }, dial);
    this.sunDot = svg('circle', { r: 2.1, class: 'sun' }, dial);
    el('span', 'txt', this.clock);
    // ---- the journal (top), the field notes and the group (right)
    this.journal = el('div', 'x-journal', r);
    const notes = (this.notes = el('div', 'x-notes', r));
    el('div', 'h', notes, '<span class="x-sc">Establish</span><i class="rule"></i>');
    for (const [k, icon, label] of [['alive', 'track', 'alive'], ['gens', 'gens', 'generations'], ['den', 'den', 'den'], ['food', 'food', 'food secure']] as const)
      this.noteRows[k] = el('div', `li ${k}`, notes, `${ico(icon)}<span class="x-sc lab">${label}</span><span class="viz"></span><svg class="tick" viewBox="0 0 16 16"><path d="M3 8.6 6.6 12 13 4" pathLength="1"/></svg>`);
    const ep = el('div', 'ep', notes, `${ico('ep')}<span class="x-num n">0</span><span class="x-sc">evolution</span>${keyCap('Tab')}`);
    this.epNum = ep.querySelector('.n')!;
    el('div', 'stamp x-sc', notes, 'Established');
    this.pack = new Pack(r);
    // ---- the body (bottom left), the gut (bottom right)
    const body = el('div', 'x-body', r);
    this.rose = new Rose(body); this.wounds = new Wounds(body);
    this.gut = new Gut(r);
    // ---- what is in front, the gauges, the keys
    this.prompt = el('div', 'x-prompt', r);
    this.tug = el('div', 'x-tug', r);
    const ts = svg('svg', { viewBox: '0 0 160 70' }, this.tug);
    svg('path', { d: 'M14 62a66 66 0 0 1 132 0', class: 'base', pathLength: 1 }, ts);
    this.tugArc = svg('path', { d: 'M14 62a66 66 0 0 1 132 0', class: 'fill', pathLength: 1 }, ts);
    svg('line', { x1: 146, x2: 154, y1: 62, y2: 62, class: 'notch' }, ts);
    el('div', 'pull', this.tug, ico('pull'));
    this.grap = el('div', 'x-grap', r, '<div class="beam"><i></i><b class="brk"></b></div><div class="mash"></div>');
    this.grapMk = this.grap.querySelector('.beam i')!;
    this.hints = el('div', 'x-hints', r);
    // ---- the call radial
    this.radial = el('div', 'x-radial', r);
    const rs = svg('svg', { viewBox: '-120 -120 240 240' }, this.radial);
    svg('circle', { r: 96, class: 'ring' }, rs); svg('circle', { r: 24, class: 'hub' }, rs);
    this.radArc = svg('path', { class: 'arc' }, rs);
    CALLS.forEach((c, i) => {
      const a = (i / 6) * Math.PI * 2, b = a + Math.PI / 6;
      svg('line', { x1: Math.sin(b) * 28, y1: -Math.cos(b) * 28, x2: Math.sin(b) * 104, y2: -Math.cos(b) * 104, class: 'spoke', pathLength: 1 }, rs);
      const g = svg('g', { class: 'sec', transform: `translate(${(Math.sin(a) * 66).toFixed(1)} ${(-Math.cos(a) * 66).toFixed(1)})` }, rs);
      const t = document.createElement('template'); t.innerHTML = `<svg>${ico(c.id, 'g')}</svg>`;
      const gl = t.content.firstElementChild!.firstElementChild as SVGSVGElement;
      gl.setAttribute('x', '-13'); gl.setAttribute('y', '-13'); gl.setAttribute('width', '26'); gl.setAttribute('height', '26');
      g.appendChild(gl);
      const tx = svg('text', { y: 24, class: 'nm' }, g); tx.textContent = c.name;
      this.radSecs.push(g);
    });
    this.radName = el('div', 'say', this.radial);
    // ---- the senses key, the drag box
    this.senses = el('div', 'x-senses', r);
    this.box = el('div', 'x-box', r);
    // learning the controls: every press of a key the hints name counts
    const kd = (e: KeyboardEvent) => { if (e.repeat) return; const k = KEYMAP[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (k) learn(k); };
    const wh = () => learn('zoom'), md = (e: MouseEvent) => { if (e.button === 0) learn('bite'); };
    addEventListener('keydown', kd, true); addEventListener('wheel', wh, { passive: true }); addEventListener('mousedown', md, true);
    const rz = () => this.rescale();
    addEventListener('resize', rz);
    this.offs.push(() => { removeEventListener('keydown', kd, true); removeEventListener('wheel', wh); removeEventListener('mousedown', md, true); removeEventListener('resize', rz); }, onPrefs(() => { this.rescale(); this.n = 0; }));
    this.rescale();
    // the last moments run slow: the run's clock is wound down through its own update while the end plays out
    const run = Object.getPrototypeOf(G).update as Game['update'];
    G.update = (dt: number, t: number) => run.call(G, dt * this.slow(), t);
    this.offs.push(() => { delete (G as unknown as Record<string, unknown>).update; });
  }
  private rescale() { this.zoom = uiZoom(); this.root.style.setProperty('zoom', String(this.zoom)); document.getElementById('ui')?.classList.toggle('x-calm', prefs.calm); }
  /** the time scale while the player dies: a held breath, then quickly on to the fade */
  private slow() {
    const o = this.G.over; if (!o) return 1;
    const t = o.t;
    return t < 0.25 ? lerp(1, 0.2, t / 0.25) : t < 0.6 ? 0.2 : t < 1.2 ? lerp(0.2, 1, (t - 0.6) / 0.6) : 2.4;
  }
  update(dt: number) {
    void dt;
    const G = this.G, P = G.player, now = performance.now();
    const rdt = Math.min(0.1, this.lastNow ? (now - this.lastNow) / 1000 : 0.016); this.lastNow = now;
    this.n++;
    if (G.skills !== this.skillsOn) { this.skillsOn = G.skills; this.hooks.skills(G.skills); }
    this.root.classList.toggle('away', G.skills);
    if (!P) return;
    // every frame: what follows the hand, the gauges, the stomach's physics
    this.drawRadial(); this.drawBox(); this.drawMeters(); this.gut.update(P, now);
    this.rose.update(P, G, rdt);
    if (G.over) this.drawDeath(now);
    this.drawPause();
    if (this.n % 3) return;
    this.wounds.update(P, rdt * 3);
    this.drawIdent(); this.drawJournal(); this.drawPrompt(); this.drawSenses();
    if (this.n % 6) return;
    this.drawNotes(); this.pack.update(G); this.drawHints();
    const v = P.vit, sev = Math.max(v.bleeding > 0.05 ? 0.45 : 0, v.health < 40 ? (40 - v.health) / 40 : 0, v.blood < 70 ? (70 - v.blood) / 50 : 0);
    this.hurt.style.opacity = G.over ? '0' : String(Math.min(1, sev).toFixed(2)); this.hurt.classList.toggle('beat', sev > 0.6);
    this.root.classList.toggle('sensing', G.senses.on > 0.3); this.root.classList.toggle('tactical', G.tactical);
  }
  private drawIdent() {
    const G = this.G, P = G.player!, sp = P.sp, C = G.clock;
    const nm = `<span class="sp">${sp.name}</span><span class="no x-num">№ ${P.id.split('-')[1]}</span>`;
    if (this.nm.innerHTML !== nm) this.nm.innerHTML = nm;
    const sub = `${ico(P.sex === 'f' ? 'female' : 'male')}<i>${P.stage}</i><span class="dot">·</span><i>generation ${roman(Number(P.g.gen ?? 1))}</i><span class="dot">·</span><span class="x-num">${kg(P.mass)}</span>`;
    if (this.sub.innerHTML !== sub) this.sub.innerHTML = sub;
    const x = 4 + clamp(P.age) * 222;
    this.lifeFill.setAttribute('x2', x.toFixed(1)); this.lifeMk.setAttribute('transform', `translate(${x.toFixed(1)} 5)`);
    this.lifeRest.setAttribute('x1', x.toFixed(1));
    const a = (C.dayT - 0.5) * Math.PI * 2;
    this.sunDot.setAttribute('cx', (10 + Math.sin(a) * 7.5).toFixed(2)); this.sunDot.setAttribute('cy', (10 - Math.cos(a) * 7.5).toFixed(2));
    this.sunDot.classList.toggle('moon', C.night);
    const left = Math.max(0, (1 - P.age) * sp.lifeMin);
    const t = `<span class="x-num">${C.clock()}</span>${ico(C.season === 'wet' ? 'water' : 'drought', 'x-ico s')}<i>${C.season} season</i><span class="dot">·</span><span class="x-num">${left >= 1 ? Math.floor(left) + '′' : Math.floor(left * 60) + '″'}</span><i>to live</i>`;
    const tx = this.clock.lastElementChild as HTMLElement;
    if (tx.innerHTML !== t) tx.innerHTML = t;
    const stg = stageOf(P.age);
    this.ident.classList.toggle('elder', stg === 'elder');
    for (const tl of this.ident.querySelectorAll<SVGTextElement>('.tl')) tl.classList.toggle('cur', tl.dataset.st === stg);
  }
  private drawJournal() {
    const G = this.G, list = G.toasts.slice(-3);
    for (const t of list) if (!this.toastSeen.has(t.msg)) this.toastSeen.set(t.msg, G.clock.clock());
    if (this.toastSeen.size > 40) { const k = [...this.toastSeen.keys()].slice(0, 20); for (const x of k) this.toastSeen.delete(x); }
    const key = list.map((t) => t.msg).join('|');
    if (key !== this.journalKey) {
      this.journalKey = key;
      const have = new Map<string, HTMLElement>();
      for (const c of [...this.journal.children] as HTMLElement[]) { if (!list.some((t) => t.msg === c.dataset.m)) c.remove(); else have.set(c.dataset.m!, c); }
      for (const t of list) if (!have.has(t.msg)) { const e = el('div', 'x-entry', this.journal, `<span class="x-num t">${this.toastSeen.get(t.msg)}</span><span class="m">${esc(t.msg)}</span>`); e.dataset.m = t.msg; }
    }
    for (const c of this.journal.children as unknown as HTMLElement[]) { const t = G.toasts.find((x) => x.msg === c.dataset.m); c.classList.toggle('old', !t || t.t > 4.6); }
  }
  private drawPrompt() {
    const p = this.G.over ? '' : this.G.prompt;
    if (p === this.lastPrompt) return;
    this.lastPrompt = p;
    this.prompt.innerHTML = p ? `<span>${engrave(p)}</span>` : '';
    this.prompt.classList.toggle('on', !!p);
    for (const b of this.prompt.querySelectorAll('.x-key')) { const k = b.textContent?.toLowerCase() ?? ''; if (k.length === 1 && learned(KEYMAP[k] ?? k)) b.classList.add('learned'); }
  }
  private drawNotes() {
    const G = this.G, E = G.estab;
    const key = `${E.alive}|${E.gens}|${E.den}|${Math.round(E.food * 100)}|${E.ok}|${G.meta.ep}`;
    if (key === this.notesKey) return;
    this.notesKey = key;
    const R = this.noteRows, put = (k: string, ok: boolean, viz: string) => { R[k].classList.toggle('ok', ok); const v = R[k].querySelector('.viz')!; if (v.innerHTML !== viz) v.innerHTML = viz; };
    let dots = ''; for (let i = 0; i < 12; i++) dots += `<i class="${i < E.alive ? 'on' : ''}"></i>`;
    put('alive', E.alive >= 12, `<span class="dots">${dots}</span><span class="x-num">${E.alive}</span>`);
    put('gens', E.gens >= 2, `<span class="gens"><b class="${E.gens >= 1 ? 'on' : ''}">I</b><b class="${E.gens >= 2 ? 'on' : ''}">II</b></span>`);
    put('den', E.den, E.den ? '<i class="it">claimed</i>' : '<i class="it dim">none yet</i>');
    put('food', E.food >= 0.45, `<span class="meter"><i style="width:${Math.round(clamp(E.food) * 100)}%"></i><b></b></span><span class="x-num">${Math.round(E.food * 100)}%</span>`);
    this.notes.classList.toggle('done', E.ok);
    if (this.epNum.dataset.v !== String(G.meta.ep)) { const was = this.epNum.dataset.v; countUp(this.epNum, G.meta.ep, was === undefined ? 1 : 1200, undefined, was === undefined ? G.meta.ep : Number(was)); }
  }
  private drawHints() {
    const want = HINTS.filter(([k]) => !learned(k)).slice(0, 7).map(([k]) => k);
    for (const c of [...this.hints.children] as HTMLElement[]) if (!want.includes(c.dataset.k!)) { if (!c.classList.contains('gone')) { c.classList.add('gone'); setTimeout(() => c.remove(), 1400); } }
    for (const k of want) {
      if (this.hints.querySelector(`[data-k="${k}"]:not(.gone)`)) continue;
      const h = HINTS.find((x) => x[0] === k)!;
      const e = el('span', 'h', this.hints, `${h[1].split(' ').map((x) => keyCap(x)).join('')}<em>${h[2]}</em>`); e.dataset.k = k;
    }
  }
  private drawSenses() {
    const G = this.G, P = G.player!, on = G.senses.on;
    this.senses.style.opacity = on.toFixed(2);
    if (on < 0.05) return;
    const smell = P.sp.senses.smell * (1 + (Number(P.g.senses ?? 0.5) - 0.5)) * 1.5;
    const near = new Map<string, number>();
    for (const c of G.creatures) if (c !== P && !c.dead && P.dist(c) < smell + 40) near.set(c.sp.id, (near.get(c.sp.id) ?? 0) + 1);
    const see = P.sp.senses.see * (G.clock.night && !P.g.nightsight ? 0.5 : 1);
    const key = [...near.entries()].map(([a, b]) => a + b).join() + '|' + Math.round(see);
    if (key === this.sensKey) return;
    this.sensKey = key;
    const col = (id: string) => '#' + (SP_COL[id] ?? 0xffffff).toString(16).padStart(6, '0');
    this.senses.innerHTML = `<div class="h x-sc">Senses</div>
      <div class="li">${ico('scent')}<span><span class="x-sc">scent</span><i>trails, scat, carcass plumes · ${Math.round(smell)} m</i></span></div>
      <div class="sp">${[...near.entries()].slice(0, 7).map(([id, n]) => `<span><b style="background:${col(id)}"></b>${SPECIES[id]?.name ?? id}<em class="x-num">${n}</em></span>`).join('') || '<i>no scent near</i>'}</div>
      <div class="li">${ico('sound')}<span><span class="x-sc">sound</span><i>calls and fights, as rings</i></span></div>
      <div class="li">${ico('cone')}<span><span class="x-sc">sight</span><i class="x-num">${Math.round(see)} m · ${P.sp.senses.fov}°</i></span></div>`;
  }
  private drawRadial() {
    const R = this.G.radial;
    this.radial.classList.toggle('on', !!R);
    if (!R) return;
    const z = this.zoom;
    this.radial.style.left = `${R.x / z}px`; this.radial.style.top = `${R.y / z}px`;
    const sel = R.sel < 0 ? 0 : R.sel;
    this.radSecs.forEach((g, i) => g.classList.toggle('sel', i === sel));
    this.radial.classList.toggle('tap', R.sel < 0);
    const a0 = (sel / 6) * Math.PI * 2 - Math.PI / 6 + 0.04, a1 = a0 + Math.PI / 3 - 0.08;
    this.radArc.setAttribute('d', `M${(Math.sin(a0) * 96).toFixed(1)} ${(-Math.cos(a0) * 96).toFixed(1)}A96 96 0 0 1 ${(Math.sin(a1) * 96).toFixed(1)} ${(-Math.cos(a1) * 96).toFixed(1)}`);
    const c = CALLS[sel], t = `<span class="x-sc">${c.name}</span><i>${c.text}</i>`;
    if (this.radName.innerHTML !== t) this.radName.innerHTML = t;
  }
  private drawBox() {
    const b = this.G.box, z = this.zoom;
    if (!b || (Math.abs(b.x1 - b.x0) < 4 && Math.abs(b.y1 - b.y0) < 4)) { this.box.style.display = 'none'; return; }
    Object.assign(this.box.style, { display: '', left: Math.min(b.x0, b.x1) / z + 'px', top: Math.min(b.y0, b.y1) / z + 'px', width: Math.abs(b.x1 - b.x0) / z + 'px', height: Math.abs(b.y1 - b.y0) / z + 'px' });
  }
  private drawMeters() {
    const G = this.G, P = G.player, t = G.feed.tug, g = G.combat.grapple;
    const tugOn = !!(t && t.grip) && !G.over;
    this.tug.classList.toggle('on', tugOn);
    if (tugOn) { const k = clamp(t!.tension); this.tugArc.style.strokeDasharray = `${k.toFixed(3)} 1`; this.tug.classList.toggle('near', k > 0.8); }
    const gOn = !!(g && P && (g.a === P || g.b === P)) && !G.over;
    this.grap.classList.toggle('on', gOn);
    if (gOn) {
      const mine = g!.a === P;
      this.grapMk.style.left = `${clamp(g!.s) * 100}%`;
      this.grap.classList.toggle('mine', mine);
      const m = this.grap.querySelector('.mash')!, want = mine ? `${keyCap('LMB')}<em>pin</em>${keyCap('Space')}<em>throw</em>${keyCap('A')}${keyCap('D')}<em>hold on</em>` : `${keyCap('A')}${keyCap('D')}<em>in turn, break free</em>`;
      if (m.innerHTML !== want) m.innerHTML = want;
      const alt = Math.floor(performance.now() / 180) % 2;
      m.querySelectorAll('.x-key').forEach((k) => { const tx = k.textContent; k.classList.toggle('hot', (tx === 'A' && alt === 0) || (tx === 'D' && alt === 1)); });
    }
  }
  private drawPause() {
    const G = this.G;
    if (G.paused && !this.pause && !G.over) {
      const p = (this.pause = el('div', 'x-pause', this.root));
      const col = el('div', 'col', p);
      el('div', 'h', col, '<span class="x-sc">Paused</span><i class="rule"></i>');
      const menu = el('div', 'menu', col);
      const btn = (t: string, k: string, f: () => void, cls = '') => { const b = el('button', 'x-btn ' + cls, menu, `<span>${t}</span>${k ? keyCap(k) : ''}`); b.onclick = f; return b; };
      btn('Resume', 'Esc', () => { G.paused = false; }, 'primary');
      btn('Evolution', 'Tab', () => { G.paused = false; G.skills = true; });
      btn('Settings', '', () => this.openSettings(col));
      btn('End this life', '', () => { G.paused = false; this.hooks.endLife(); });
      btn('Leave to the title', '', () => this.hooks.title(), 'quiet');
      // the life so far, as a page of notes
      const f = G.facts, P = G.player!, m = Math.floor(G.elapsed / 60), s = Math.floor(G.elapsed % 60);
      const row = (icon: string, k: string, v: string) => `<div class="r">${ico(icon)}<span class="x-sc">${k}</span><b></b>${v}</div>`;
      const log = el('div', 'log', p, `<div class="fig"></div><div class="h"><span class="x-sc">Field log</span><i class="rule"></i></div>
        ${row('track', 'lived', `<span class="x-num">${m}′${String(s).padStart(2, '0')}″</span>`)}${row('eat', 'mouthfuls', `<span class="x-num">${f.chunks}</span>`)}
        ${row('hunt', 'kills', `<span class="x-num">${f.kills.length}</span>`)}${row('founders', 'largest group', `<span class="x-num">${f.group}</span>`)}
        ${row('seal', 'quests met', `<span class="x-num">${G.questsDone.size}</span>`)}${row('gens', 'stage', `<i>${P.stage}</i>`)}`);
      void drawing(P.sp.id, P.g).then((d) => { if (d && this.pause === p) log.querySelector('.fig')!.innerHTML = `<img src="${d.url}" alt="">`; });
    } else if ((!G.paused || G.over) && this.pause) { this.settings?.dispose(); this.settings = null; this.pause.remove(); this.pause = null; }
  }
  private openSettings(col: HTMLElement) {
    if (this.settings) return;
    col.style.display = 'none';
    this.settings = new SettingsPanel(this.pause!, () => { this.settings?.dispose(); this.settings = null; col.style.display = ''; });
  }
  private drawDeath(now: number) {
    const G = this.G, P = G.player!, o = G.over!;
    if (!this.death) {
      this.deathT = now;
      this.root.classList.add('dying');
      const d = (this.death = el('div', 'x-death', this.root));
      el('div', 'veil', d); el('div', 'ink', d);
      const k = P.killer, how = k && k !== P ? `killed by ${/^[aeiou]/i.test(k.sp.name) ? 'an' : 'a'} ${k.sp.name}` : howDied(o.cause);
      live.epitaph = how;
      const epi = el('div', 'ep', d, `<div class="fig"></div><div class="dag">${ico('dagger')}</div><h1><span class="x-sc">${P.sp.name}</span> <span class="x-num">№ ${P.id.split('-')[1]}</span></h1>
        <p class="how">${esc(how)}</p><p class="when"><span class="x-num">${G.clock.clock()}</span> · ${G.clock.season} season · generation ${roman(Number(P.g.gen ?? 1))} · ${P.stage}</p>
        <p class="next">A hundred years go by…</p>`);
      void drawing(P.sp.id, P.g).then((dr) => { if (dr && this.death === d) epi.querySelector('.fig')!.innerHTML = `<img src="${dr.url}" alt="">`; });
    }
    const t = (now - this.deathT) / 1000;
    this.death.classList.toggle('s1', t > 0.05); this.death.classList.toggle('s2', t > 1.1); this.death.classList.toggle('s3', t > 2.4); this.death.classList.toggle('s4', t > 3.1);
  }
  dispose() {
    for (const f of this.offs) f();
    if (live.game === this.G) live.game = null;
    this.settings?.dispose();
    this.rose.dispose(); this.wounds.dispose(); this.gut.dispose(); this.pack.dispose();
    this.root.remove();
    void this.t0;
  }
}
