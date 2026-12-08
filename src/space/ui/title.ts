// MERIDIAN's front end (V9 section 3 flow): the TITLE (the asteroid from space, turning slowly under the starfield, the
// lander parked in its cave; the name in the project's pixel font; CONTINUE / NEW MISSION keys in a kit housing) and the
// CREW PICK (choose three of the eight for the landing party: a card each with the portrait rendered from their own rig,
// name, role and home, the six work stats as pips, two traits with what they do, a pitch line; the chosen three line up
// at the foot with the team's combined strengths and the LAUNCH key). Both draw over one shared Backdrop so the rock
// keeps turning from the title into the pick.
import * as THREE from 'three';
import type { Engine, Screen } from '../../app/engine';
import { type Post, resetGrade } from '../../gfx/post';
import { panel, pkey, bindTip, showTip, hideTip, type Panel, type PKey, type TipContent } from '../../ui/kit/panel';
import { uiSfx } from '../../ui/kit/sound';
import { pop, shake } from '../../ui/kit/juice';
import { portrait, portraitRenderer } from '../../limbo/human/portrait';
import { Base } from '../rock/sim';
import { BaseView } from '../rock/view';
import { N, TILE } from '../rock/grid';
import { ROSTER, CREW_IDS, SHIP_NAME, PROGRAM, type CrewId } from '../crew/roster';
import { CREW_SHEET, TRAIT, STATS, STAT_NAME, STAT_SHORT, STAT_DESC } from '../data/crew';
import { installMeridianCSS, pips, px, ledBar } from './theme';
import { sfx, preloadSfx } from '../rock/audio';
import { openSettings } from './settings';

// ------------------------------------------------------------------ the rock under the stars
export class Backdrop {
  readonly base: Base; readonly view: BaseView;
  readonly cam = new THREE.PerspectiveCamera(30, 16 / 9, 1, 1600);
  readonly ready: Promise<void>;
  private t = 0;
  /** 0 = the title's wide orbit, 1 = the pick's closer, lower pass */
  pose = 0; private k = 0;
  constructor(seed = 2031) {
    this.base = new Base(seed, []);
    this.view = new BaseView(this.base, { crew: false });
    this.ready = this.view.load();
  }
  update(dt: number) {
    this.t += dt; this.k += (this.pose - this.k) * Math.min(1, dt * 1.5);
    const c = new THREE.Vector3(N * TILE / 2, 0, N * TILE * 0.46), a = this.t * 0.035 + 0.6, k = this.k;
    // the title's orbit skims the crust (the dug top a thin horizon of machines, the rock's lumpy, cratered belly
    // filling the frame under it); the pick's pass is closer and higher
    const r = 215 - k * 120, h = 30 + k * 36;
    this.cam.position.set(c.x + Math.sin(a) * r, h, c.z + Math.cos(a) * r);
    this.cam.lookAt(c.x, -24 + k * 20, c.z);
    this.base.t += dt * 6; // the star wheels round a little faster than in play (the light moves)
    this.view.sync(dt);
    this.view.focus(c.x, c.z);
  }
  render(post: Post, t: number, fade: number) {
    resetGrade(post.grade); post.grade.bloom = 0.55; post.grade.vig = 0.42; post.grade.sat = 1.05;
    post.U.uFade.value = fade; (post.U.uFadeCol.value as THREE.Color).setRGB(0, 0, 0);
    post.render(this.view.scene, this.cam, undefined, t);
  }
  resize(w: number, h: number) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  dispose() { this.view.dispose(); }
}
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', parent?: HTMLElement, text?: string) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };

// ------------------------------------------------------------------ the title
/** the saved mission at a glance (the title's CONTINUE): the crew's faces (the dead struck through), the sol, the
 *  objective as a bar and the nodes held as beacon pips */
export interface SaveCard { sol: number; crew: { id: CrewId; alive: boolean }[]; goal: number; goals: number; title: string; held: number; need: number; when: string }
function saveCard(c: SaveCard): HTMLElement {
  const e = el('div', 'mr-save fl-well');
  const faces = el('div', 'faces', e);
  for (const m of c.crew) { const f = el('div', 'f' + (m.alive ? '' : ' dead'), faces); setTimeout(() => { const p = portrait(m.id); if (p) f.append(px(p, 1)); }, 60); bindTip(f, () => ({ title: ROSTER[m.id].name.toUpperCase(), sub: m.alive ? 'ALIVE' : 'LOST' })); }
  const r = el('div', 'rows', e);
  const row1 = el('div', 'row', r); el('span', 'k7-t16', row1, `SOL ${c.sol}`); el('span', 'mr-st', row1, c.when);
  const row2 = el('div', 'row', r); el('span', 'mr-st', row2, `OBJ ${c.goal}/${c.goals}`); const bar = el('canvas', '', row2); ledBar(bar, 96, 6, c.goal / c.goals, '#f2c862', '#2a2210', { segs: c.goals });
  const row3 = el('div', 'row', r); el('span', 'mr-st', row3, `NODES ${c.held}/${c.need}`); const pp = el('canvas', 'pp', row3); pips(pp, c.held, '#62e8d8');
  bindTip(e, () => ({ title: 'SAVED MISSION', desc: `Objective: ${c.title}.`, rows: [['SOL', c.sol], ['CREW ALIVE', c.crew.filter((m) => m.alive).length, `/ ${c.crew.length}`], ['NODES HELD', c.held, `/ ${c.need}`]] }));
  return e;
}

export class TitleScreen implements Screen {
  private root: HTMLDivElement;
  private fade = 1;
  constructor(readonly engine: Engine, readonly bd: Backdrop, o: { hasSave: boolean; saveInfo?: SaveCard | null; onNew: () => void; onContinue: () => void }) {
    installMeridianCSS(); preloadSfx();
    bd.pose = 0;
    this.root = el('div', 'mr-screen', document.body);
    const logo = el('div', 'mr-logo', this.root);
    el('div', 'k7-t48', logo, 'MERIDIAN');
    el('div', 'k7-t16 sub', logo, PROGRAM);
    el('div', 'mr-st x2', logo, 'ASTEROID 2031-RQ · FIRST LANDING');
    const m = panel({ title: SHIP_NAME, tone: 'gun', lamps: ['green', 'amber'], cls: 'mr-menu', serial: 'MISSION 01', stencil: 'LANDER BAY 2', knobs: 2 });
    this.root.append(m.el);
    if (o.hasSave) {
      const k = pkey('CONTINUE', () => { this.out(); o.onContinue(); }, { w: 284, h: 40, lamp: 'green', sound: 'confirm' }); m.body.append(k);
      bindTip(k, () => ({ title: 'CONTINUE', desc: 'Back to the base where you left it (saved as you play, every 20 s and at each objective).' }));
      if (o.saveInfo) m.body.append(saveCard(o.saveInfo));
    }
    const n = pkey('NEW MISSION', () => { this.out(); o.onNew(); }, { w: 284, h: 40, lamp: o.hasSave ? 'amber' : 'green', sound: 'confirm', hazard: o.hasSave });
    m.body.append(n);
    bindTip(n, () => ({ title: 'NEW MISSION', desc: o.hasSave ? 'A fresh rock and a fresh landing party. The saved base is replaced when you launch.' : 'Pick a landing party of three and dig in.' }));
    const st = pkey('SETTINGS', () => openSettings(), { w: 284, h: 34, lamp: false, sound: 'switch' });
    m.body.append(st); bindTip(st, () => ({ title: 'SETTINGS', desc: 'Sound, UI scale, fullscreen, screen shake and gore.', hint: [['F10', 'anywhere']] }));
    const f = el('div', 'mr-foot', this.root); el('span', 'mr-st x2', f, 'WASD PAN · Q E TURN · WHEEL ZOOM · G DIG · 1-9 BUILD · O P H LAYERS');
    requestAnimationFrame(() => pop(logo, 0.6));
  }
  private out() { this.root.style.transition = 'opacity .35s'; this.root.style.opacity = '0'; sfx('whoosh', { vol: 0.4 }); }
  update(dt: number) { this.fade = Math.max(0, this.fade - dt * 0.8); this.bd.update(dt); }
  render(post: Post, t: number) { this.bd.render(post, t, this.fade); }
  resize(w: number, h: number) { this.bd.resize(w, h); }
  dispose() { this.root.remove(); }
}

// ------------------------------------------------------------------ the crew pick
export class PickScreen implements Screen {
  private root: HTMLDivElement;
  private picked: CrewId[] = [];
  private cards = new Map<CrewId, Panel>();
  private team!: HTMLDivElement; private sum!: HTMLDivElement; private launch!: PKey; private count!: HTMLSpanElement;
  constructor(readonly engine: Engine, readonly bd: Backdrop, readonly o: { onBack: () => void; onLaunch: (crew: CrewId[]) => void; preset?: CrewId[] }) {
    installMeridianCSS(); preloadSfx();
    portraitRenderer(engine.renderer);
    bd.pose = 1;
    this.root = el('div', 'mr-screen', document.body);
    const wrap = el('div', 'mr-pick', this.root);
    const head = panel({ title: 'LANDING PARTY', tone: 'gun', lamps: ['amber', 'green'], cls: 'head', serial: 'MANIFEST', foot: 12 });
    wrap.append(head.el);
    el('span', 'k7-t16', head.body, 'The lander seats three. Air, rations and a cell for a few minutes: then you dig in. Pick who goes down.').style.flex = '1';
    this.count = el('span', 'k7-t32', head.body, '0 / 3');
    const grid = el('div', 'grid', wrap);
    CREW_IDS.forEach((id, i) => grid.append(this.card(id, i)));
    const foot = panel({ tone: 'gun', head: 12, foot: 16, side: 10, lamps: [], cls: 'foot', hazard: true });
    wrap.append(foot.el);
    foot.body.append(pkey('BACK', () => { this.root.style.opacity = '0'; o.onBack(); }, { h: 36, lamp: false, sound: 'back' }));
    this.team = el('div', 'team', foot.body);
    this.sum = el('div', 'k7-t16 sum', foot.body);
    this.launch = pkey('LAUNCH', () => this.go(), { h: 40, w: 150, lamp: 'green', sound: 'confirm', hazard: true });
    foot.body.append(this.launch);
    for (const id of o.preset ?? []) this.toggle(id, true);
    this.refresh();
  }
  private card(id: CrewId, i: number) {
    // a card's tooltips stand beside the card (anchored to the chip they covered the card's own stats)
    const cardTip = (e: Element, card: Element, f: () => TipContent) => { e.addEventListener('pointerenter', () => showTip(f(), card)); e.addEventListener('pointerleave', () => hideTip()); };
    const d = ROSTER[id], s = CREW_SHEET[id];
    const p = panel({ tone: 'gun', head: 10, foot: 12, side: 8, lamps: ['green'], hazard: false, glands: 1, vents: false, guards: false, cls: 'mr-pc', seed: i * 7 + 3 });
    this.cards.set(id, p);
    const face = el('div', 'face', p.body);
    const dept = el('div', 'dept', face); dept.style.background = `rgb(${d.dept_col.map((v) => Math.round(v * 255)).join(',')})`;
    el('span', 'mr-st b no', face, `0${i + 1}`);
    // the portrait renders from the rig; spread over a few frames so the page opens at once
    setTimeout(() => { const f = portrait(id); if (f) face.prepend(px(f, 3)); }, 30 + i * 70);
    const who = el('div', 'who', p.body);
    el('span', 'k7-t16 nm', who, d.name.toUpperCase());
    el('span', 'k7-t16 role', who, d.role);
    // where they are from and their age ride on the portrait's foot (in the name column they pushed the traits over it)
    const org = el('div', 'org', face); el('span', 'mr-st', org, d.origin.split(/[,(]/)[0].trim()); el('span', 'mr-st', org, `AGE ${d.age}`);
    cardTip(face, p.el, () => ({ title: d.name.toUpperCase(), sub: d.role, rows: [['FROM', d.origin], ['AGE', d.age]] }));
    const tr = el('div', 'traits', p.body);
    for (const t of s.traits) { const c = el('span', 'mr-chip ' + (TRAIT[t].good ? 'good' : 'bad'), tr); el('i', '', c); el('span', 'k7-t16', c, TRAIT[t].name); cardTip(c, p.el, () => ({ title: TRAIT[t].name, desc: TRAIT[t].desc, status: [TRAIT[t].good ? 'A STRENGTH' : 'A FLAW', TRAIT[t].good ? 'ok' : 'warn'] })); }
    const st = el('div', 'stats', p.body);
    for (const k of STATS) {
      const l = el('span', 'mr-st b', st, STAT_SHORT[k]); const cv = el('canvas', '', st); pips(cv, s.stats[k], s.stats[k] >= 4 ? '#5cff7a' : '#f2c862');
      cardTip(l, p.el, () => ({ title: STAT_NAME[k], desc: STAT_DESC[k], rows: [['LEVEL', s.stats[k], '/ 5']] })); cardTip(cv, p.el, () => ({ title: STAT_NAME[k], desc: STAT_DESC[k], rows: [['LEVEL', s.stats[k], '/ 5']] }));
    }
    el('div', 'k7-t16 pitch', p.body, s.pitch);
    p.el.addEventListener('click', () => this.toggle(id));
    p.el.addEventListener('pointerenter', () => uiSfx('hover', 0.25));
    return p.el;
  }
  private toggle(id: CrewId, quiet = false) {
    const i = this.picked.indexOf(id), p = this.cards.get(id)!;
    if (i >= 0) { this.picked.splice(i, 1); if (!quiet) uiSfx('back', 0.5); }
    else if (this.picked.length >= 3) { if (!quiet) { uiSfx('error', 0.5); shake(p.el, 4, 260); } return; }
    else { this.picked.push(id); if (!quiet) { uiSfx('select', 0.6); sfx('servo', { vol: 0.25 }); pop(p.el, 0.5); } }
    this.refresh();
  }
  private refresh() {
    for (const [id, p] of this.cards) { const on = this.picked.includes(id); p.el.classList.toggle('on', on); p.lamp(0, on); }
    this.count.textContent = `${this.picked.length} / 3`;
    this.team.textContent = '';
    for (let k = 0; k < 3; k++) {
      const s = el('div', 'sl', this.team), id = this.picked[k];
      if (id) { const f = portrait(id); if (f) s.append(px(f, 1.5)); bindTip(s, () => ({ title: ROSTER[id].name.toUpperCase(), sub: ROSTER[id].role })); }
      else el('span', 'mr-st x2', s, '?');
    }
    if (this.picked.length) {
      const best = STATS.map((k) => [k, Math.max(...this.picked.map((id) => CREW_SHEET[id].stats[k]))] as const);
      const weak = best.filter(([, v]) => v <= 2).map(([k]) => STAT_NAME[k]);
      const strong = best.filter(([, v]) => v >= 4).map(([k]) => STAT_NAME[k]);
      this.sum.textContent = `${strong.length ? 'STRONG: ' + strong.join(', ') + '. ' : ''}${weak.length ? 'WEAK: ' + weak.join(', ') + '.' : 'NO WEAK SPOTS.'}`;
    } else this.sum.textContent = 'A good party digs, builds and grows. Watch the air.';
    this.launch.setDisabled(this.picked.length !== 3);
  }
  private go() {
    if (this.picked.length !== 3) return;
    sfx('launch', { vol: 0.6 });
    this.root.style.transition = 'opacity .5s'; this.root.style.opacity = '0';
    const crew = [...this.picked];
    setTimeout(() => this.o.onLaunch(crew), 380);
  }
  /** QA: pick these */
  preset(ids: CrewId[]) { for (const id of ids) if (!this.picked.includes(id)) this.toggle(id, true); }
  update(dt: number) { this.bd.update(dt); }
  render(post: Post, t: number) { this.bd.render(post, t, 0.35); }
  resize(w: number, h: number) { this.bd.resize(w, h); }
  dispose() { this.root.remove(); }
}
