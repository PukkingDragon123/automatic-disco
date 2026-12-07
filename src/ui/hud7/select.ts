// HUD v7 · THE SELECTION PANEL (left, under the quest tracker): what the settlement's own selection is, in a kit machine
// panel. It replaces the old enamel selection plate. The pod: its numbers and the POD WORKS (arms, drones, area
// structures, limbs) as push keys with their bill in words; an arm: its numbers, TAKE CONTROL and one key per tool it
// can work; a structure: its numbers and its modes; a scanned creature: what it is. Crew and drones are the TROOPS
// cards' (src/troops/cards.ts). Esc or a click on empty ground clears the selection (the game's own handling).
import type { Game } from '../../game/game';
import type { Sel } from '../../colony/colony';
import { panel, pkey, kv, section, para, status, bindTip, type Panel, type Status } from '../kit/panel';
import { uiSfx } from '../kit/sound';
import { pop, shake } from '../kit/juice';
import { TOOLS, TOOL_ORDER } from '../../colony/tools';
import { CATALOG, CAT_ORDER, type CatKind } from '../../colony/catalog';
import { ITEMS } from '../../factory/items';

type G = Game & Record<string, any>;
const pct = (v: number) => `${Math.round(Math.max(0, Math.min(1, v)) * 100)}`;
const TABS: [CatKind, string][] = [['arm', 'ARMS'], ['drone', 'DRONES'], ['structure', 'AREA'], ['limb', 'LIMBS']];

export class SelPanel {
  readonly el: HTMLDivElement;
  private p: Panel; private rows: HTMLDivElement; private acts: HTMLDivElement; private works: HTMLDivElement; private st: Status;
  private key = ''; private worksKey = ''; private tab: CatKind = 'arm'; private acc = 0;
  constructor(readonly g: G) {
    const el = this.el = document.createElement('div'); el.className = 'h7-sel';
    this.p = panel({ title: 'SELECTION', tone: 'gun', lamps: ['green'], glands: 1, vents: false, cls: 'h7-selp' });
    this.rows = document.createElement('div'); this.acts = document.createElement('div'); this.acts.className = 'h7-sel-acts';
    this.works = document.createElement('div');
    this.st = status('', 'info');
    this.p.body.append(this.rows, this.st.el, this.acts, this.works); this.p.body.classList.add('h7-sel-body');
    el.append(this.p.el);
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    css();
  }
  private name(s: Sel): [string, string] {
    switch (s.kind) {
      case 'pod': return ['SETTLER POD CP-07', 'Home base: UNIT 07, the hold and the hardpoints'];
      case 'arm': return [s.ref.name, `${s.ref.def.name}: a boom on the pod's hardpoints`];
      case 'struct': return [s.ref.name, s.ref.done ? 'Area structure' : 'Area structure, under construction'];
      case 'creature': return [s.ref.sp.name.toUpperCase(), `${s.ref.sp.role} · ${s.ref.faction === 'wild' ? 'wild' : s.ref.faction}`];
      default: return ['', ''];
    }
  }
  update(dt: number) {
    const c = this.g.colony; const s: Sel | null = c?.sel ?? null;
    const show = !!s && (s.kind === 'pod' || s.kind === 'arm' || s.kind === 'struct' || s.kind === 'creature') && c?.ctl?.k === 'rts';
    this.el.classList.toggle('on', show);
    if (!show || !c || !s) { this.key = ''; return; }
    const ref = (s as { ref?: { id?: unknown } }).ref;
    const key = s.kind + ':' + (ref?.id ?? '') + (s.kind === 'struct' ? String(s.ref.done) + s.ref.mode : '');
    if (key !== this.key) { this.key = key; this.worksKey = ''; this.build(s); pop(this.p.el, 0.3); }
    this.acc -= dt; if (this.acc > 0) return; this.acc = 0.25;
    this.paintRows(s);
    if (s.kind === 'pod') this.paintWorks(); else if (this.works.childElementCount) this.works.replaceChildren();
  }
  private build(s: Sel) {
    const c = this.g.colony, [nm, ty] = this.name(s);
    this.p.setTitle(nm.slice(0, 30));
    this.acts.replaceChildren();
    const key = (label: string, fn: () => string | void, tip: string, tone: 'yellow' | 'cream' | 'blue' = 'cream') => {
      const k = pkey(label, () => { const why = fn(); if (why) { uiSfx('error', 0.5); shake(k, 3, 220); this.st.set(why, 'bad'); } }, { tone, lamp: false, sound: 'click', h: 28 });
      k.title = tip; this.acts.append(k); return k;
    };
    this.rows.replaceChildren(para(ty, { dim: true }));
    if (s.kind === 'pod') {
      key('FABRICATOR', () => { c.fabPanel.toggle(); }, 'Make by hand in the pod (C): ingots, plate, wire, planks, the Neural Tab, at three times a machine\'s time.', 'blue');
      key('SALVAGE WRECK', () => c.salvageAll(), 'Strip every piece of the wreck: the claw takes what it reaches, the carrier drone the rest.', 'yellow');
      key('CENTRE VIEW', () => this.g.cam?.lookAt(c.pod.x, c.pod.z), 'Swing the camera back onto the pod.');
    } else if (s.kind === 'arm') {
      const a = s.ref;
      key(a.kind === 'cannon' ? "GUNNER'S SEAT" : 'TAKE CONTROL', () => c.control('arm:' + a.id), 'Drive the arm: its tip follows the pointer inside its reach; the left button works the tool.', 'yellow');
      for (const t of TOOL_ORDER) if (TOOLS[t].arms.includes(a.kind) && a.kind !== 'cannon') key(TOOLS[t].name.toUpperCase(), () => c.control('arm:' + a.id, t), TOOLS[t].desc);
    } else if (s.kind === 'struct') {
      const st = s.ref;
      if (st.kind === 'gravpole') for (const m of ['lift', 'push', 'pull', 'off'] as const) key(m.toUpperCase(), () => { st.mode = m; }, m === 'lift' ? 'Float everything inside the field.' : m === 'push' ? 'Throw everything out of the field.' : m === 'pull' ? 'Drag everything in toward the pole.' : 'Field off.');
      if (st.kind === 'sensor') key('AREA SCAN', () => c.scanArea(st.x, st.z, 18, st), 'Scan everything within eighteen metres of the sensor.');
      key('CENTRE VIEW', () => this.g.cam?.lookAt(st.x, st.z), 'Swing the camera onto it.');
    }
  }
  private paintRows(s: Sel) {
    const c = this.g.colony, v = c.vitals;
    const out: HTMLElement[] = [this.rows.firstElementChild as HTMLElement];
    const row = (k: string, val: string | number, unit = '', bar?: number) => out.push(kv(k, val, { unit, bar }).el);
    let line: [string, 'ok' | 'warn' | 'bad' | 'info' | 'busy'] = ['', 'info'];
    if (s.kind === 'pod') {
      row('Hull', pct(c.pod.hp / c.pod.maxHp), '%', c.pod.hp / c.pod.maxHp); row('Battery', `${Math.round(v.battery)} / ${v.batteryCap}`, 'kWh', v.battery / v.batteryCap);
      row('Power', `${v.gen.toFixed(1)} in, ${v.draw.toFixed(1)} out`, 'kW'); row('Oxygen tank', pct(v.o2 / 100), '%', v.o2 / 100);
      row('Hardpoints', `${c.arms.length} / 6`); row('Drone pad', `${c.drones.length} / 6`);
      line = c.pod.hp / c.pod.maxHp < 0.4 ? ['Hull damaged: weld it with an arm or the repair drone.', 'warn'] : ['Holding. Click the pod again to go inside the cabin.', 'ok'];
    } else if (s.kind === 'arm') {
      const a = s.ref, fit = c.fitOf(a);
      row('Condition', pct(a.hp / a.maxHp), '%', a.hp / a.maxHp); row('Reach', a.reach.toFixed(1), 'm'); row('Power', `${a.def.idleKW} idle, ${a.def.workKW} working`, 'kW'); row('Slot level', a.level);
      line = fit < 1 ? [`Being fitted: ${Math.round(fit * 100)} %`, 'busy'] : a.hp <= 0 ? ['Knocked out: weld it back up.', 'bad'] : a.controlled ? ['Under your direct control.', 'ok'] : ['Parked: TAKE CONTROL to drive it.', 'info'];
    } else if (s.kind === 'struct') {
      const st = s.ref;
      row('Condition', pct(st.hp / st.maxHp), '%', st.hp / st.maxHp); if (!st.done) row('Built', pct(st.progress), '%', st.progress); row('Power', st.kw.toFixed(1), 'kW');
      line = !st.done ? ['Under construction: the pod crane and the crew build it.', 'busy'] : st.kind === 'gravpole' ? [`Field: ${st.mode}.`, 'info'] : ['Working.', 'ok'];
    } else if (s.kind === 'creature') {
      const cr = s.ref;
      row('Condition', pct(cr.hp / cr.maxHp), '%', cr.hp / cr.maxHp); row('Mass', Math.round(cr.mass), 'kg');
      line = cr.dead ? ['Dead: a SAMPLER can take tissue from it.', 'info'] : [`Now: ${String(cr.mind).toLowerCase()}.`, 'info'];
    }
    this.rows.replaceChildren(...out);
    if (!this.st.el.dataset.k || this.st.el.dataset.k !== 'bad' || Math.random() < 0.1) this.st.set(line[0], line[1]);
  }
  /** the pod's works: arms, drones, area structures, limbs (costly; parts from the stores) as keys with their bills */
  private paintWorks() {
    const c = this.g.colony;
    const key = this.tab + '|' + CAT_ORDER.map((id) => c.canBuild(id)).join('|');
    if (key === this.worksKey) return; this.worksKey = key;
    const W = this.works; W.replaceChildren(section('POD WORKS', 'BUILT FROM THE STORES'));
    const tabs = document.createElement('div'); tabs.className = 'h7-sel-acts';
    for (const [k, n] of TABS) { const b = pkey(n, () => { this.tab = k; this.worksKey = ''; }, { tone: this.tab === k ? 'yellow' : 'cream', lamp: false, sound: 'tab', h: 26 }); b.setOn(this.tab === k); tabs.append(b); }
    W.append(tabs);
    for (const id of CAT_ORDER) {
      const e = CATALOG[id]; if (e.kind !== this.tab) continue;
      const why = c.canBuild(id);
      const bill = Object.entries(e.cost).map(([it, n]) => `${n} ${(ITEMS as Record<string, { name?: string }>)[it]?.name ?? it} (${c.stock.count(it)})`).join(', ');
      const rowEl = document.createElement('div'); rowEl.className = 'h7-sel-work';
      const k = pkey(e.name.toUpperCase(), () => { const err = c.build(id); if (err) { uiSfx('error', 0.5); shake(k, 3, 220); this.st.set(err, 'bad'); } else { uiSfx('confirm', 0.6); this.st.set(`${e.name}: building (${e.time} s).`, 'busy'); this.worksKey = ''; } }, { tone: why ? 'cream' : 'yellow', lamp: why ? 'red' : 'green', sound: 'click', h: 26 });
      rowEl.append(k, para(`${bill} · ${e.time} s${e.kw ? ` · ${e.kw} kW` : ''}`, { dim: true }));
      bindTip(k, () => ({ title: e.name.toUpperCase(), sub: e.kind === 'structure' ? 'AREA STRUCTURE' : e.kind.toUpperCase(), desc: e.desc, rows: [...Object.entries(e.cost).map(([it, n]) => [(ITEMS as Record<string, { name?: string }>)[it]?.name ?? it, `${c.stock.count(it)} / ${n}`] as [string, string]), ['Build time', e.time, 's'], ...(e.kw ? [['Power', e.kw, 'kW'] as [string, number, string]] : [])], status: why ? [why, 'bad'] : ['Ready: click to build', 'ok'] }));
      W.append(rowEl);
    }
  }
  dispose() { this.p.dispose(); this.el.remove(); }
}

let done = false;
function css() {
  if (done) return; done = true;
  const s = document.createElement('style');
  s.textContent = `
.h7-sel { position: fixed; left: 456px; top: 12px; z-index: 34; display: none; pointer-events: auto; }
.h7-sel.on { display: block; }
.h7-selp { width: 330px; }
.h7-sel-body { max-height: calc(100vh / var(--h8z, 1) - 300px); overflow: hidden auto; scrollbar-width: thin; }
.h7-sel-acts { display: flex; flex-wrap: wrap; gap: 4px; margin: 6px 0 4px; }
.h7-sel-work { display: flex; flex-direction: column; gap: 2px; margin: 4px 0; }
`;
  document.head.append(s);
}
