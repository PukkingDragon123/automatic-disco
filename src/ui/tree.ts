// The Tree of Descent: every species met, made or watched branch off, laid out as a pannable, zoomable family
// tree. Founders sit on top grouped by lineage, descendants hang below; lines are coloured by who owns the child
// (wild, yours, a rival's); extinct lines go grey. Click a species for its genome and numbers, and evolve your own.
// RANCH LINEAGES (V9 2.5): the beasts you caught and bred, one card per lineage (the body its shown alleles make).
// Caught founders sit on top; a bred lineage hangs under the lineages of its mother (solid line) and father (dashed),
// a generation lower than the younger of them. Click one for its parents, its alleles and who carries it.
import * as THREE from 'three';
import type { Screen } from '../app/engine';
import type { Post } from '../gfx/post';
import type { Registry, Species } from '../game/species';
import { el, panel, ui, Btn, Tip } from './kit';
import { thumb } from './thumbs';
import { sfx } from '../audio/audio';
import { GENE, CAT_NAMES, LINEAGE_NAMES } from '../life/genes';
import { CAT_COL } from '../game/dnaHarvest';
import { clamp } from '../core/rand';
import { gbuf } from '../gfx/gbuf';
import { liveRanch, type Ranch } from '../beasts/ranch';
import type { Beast } from '../beasts/beast';
import { lineageKey, alleleLabel } from '../beasts/pheno';
import { SLOTS, SLOT_NAME, shown } from '../beasts/genome';
import { stage } from '../beasts/beast';
import { portrait } from './lab7/cards';

/** the next tree opens on its RANCH LINEAGES page (the BEASTS screen's LINEAGES button sets it) */
export const TREE_WANT = { ranch: false };

const NX = 104, NY = 150, CW = 76, CH = 104;
const OWN = { wild: '#d8c890', veyr: '#7affe0', rival: '#ff8ab0' } as const;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const mmss = (t: number) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;

/** one ranch lineage: the beasts whose shown alleles make the same body */
interface Lin { key: string; name: string; first: number; members: Beast[]; rep: Beast; alive: number; gen: number; mothers: Set<string>; fathers: Set<string>; depth: number }
/** the ranch's lineages and which lineages each was bred from (only from lineages seen before it: no loops) */
function lineages(R: Ranch): Lin[] {
  const by = new Map<string, Lin>(), keyOf = new Map<number, string>();
  const book = new Map(R.book.list().map((e) => [e.key, e] as const));
  for (const b of R.beasts) {
    const k = lineageKey(b.genome); keyOf.set(b.id, k);
    let l = by.get(k);
    if (!l) { const e = book.get(k); l = { key: k, name: e?.name ?? b.lineageName, first: e?.first ?? R.now - b.age, members: [], rep: b, alive: 0, gen: b.gen, mothers: new Set(), fathers: new Set(), depth: 0 }; by.set(k, l); }
    l.members.push(b); if (!b.dead && b.stress.phase !== 'escaped') l.alive++;
    if (b.gen < l.gen) { l.gen = b.gen; l.rep = b; }
  }
  const older = (a: Lin, b: Lin) => a.first < b.first || (a.first === b.first && a.key < b.key);
  for (const l of by.values()) for (const b of l.members) {
    const m = b.mother !== null ? by.get(keyOf.get(b.mother) ?? '') : undefined, f = b.father !== null ? by.get(keyOf.get(b.father) ?? '') : undefined;
    if (m && m !== l && older(m, l)) l.mothers.add(m.key);
    if (f && f !== l && older(f, l)) l.fathers.add(f.key);
  }
  const list = [...by.values()].sort((a, b) => (older(a, b) ? -1 : 1));
  for (const l of list) for (const k of [...l.mothers, ...l.fathers]) l.depth = Math.max(l.depth, by.get(k)!.depth + 1);
  return list;
}

export class TreeScreen implements Screen {
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(30, 1, 0.1, 10);
  private root: HTMLDivElement; private view: HTMLDivElement; private info: HTMLDivElement;
  private pan = { x: 0, y: 0 }; private zoom = 1;
  private drag: { x: number; y: number; moved: boolean } | null = null;
  private pos = new Map<number, { x: number; y: number }>();
  private nodes = new Map<number, HTMLDivElement>();
  private sel: Species | null = null;
  private stars: THREE.Points;
  private toggle: Btn | null = null;
  /** 'species': the run's species; 'ranch': the ranch's lineages */
  private mode: 'species' | 'ranch' = 'species';
  private lins: Lin[] = [];
  private linPos = new Map<string, { x: number; y: number }>();
  private linNodes = new Map<string, HTMLDivElement>();

  constructor(readonly reg: Registry, readonly opts: { close: () => void; evolve?: (sp: Species) => void; time: number; ranch?: boolean }) {
    this.scene.background = new THREE.Color(0x060a0c);
    const n = 600, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 6; p[i * 3 + 1] = (Math.random() - 0.5) * 4; p[i * 3 + 2] = -2 - Math.random() * 4; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.stars = new THREE.Points(g, gbuf(new THREE.PointsMaterial({ color: 0x3a6a62, size: 2, sizeAttenuation: false }), 0));
    this.scene.add(this.stars);
    this.root = el('div', 'tree', ui());
    const top = panel('tr-top', this.root, 'dark');
    el('div', 'hdr tr-title', top, 'TREE OF DESCENT');
    const list = this.list();
    const mine = list.filter((s) => s.owner === 'veyr').length, riv = list.filter((s) => s.owner === 'rival').length, ext = list.filter((s) => s.extinct || (s.alive <= 0 && s.total > 0)).length;
    el('div', 'small tr-legend', top, `<span style="color:${OWN.wild}">■ WILD</span> <span style="color:${OWN.veyr}">■ YOURS ${mine}</span> <span style="color:${OWN.rival}">■ RIVAL ${riv}</span> <span style="color:#6a6a70">■ EXTINCT ${ext}</span> · ${list.length} SPECIES`);
    const R = liveRanch();
    if (R && R.beasts.length) {
      const n = lineages(R).length;
      const tb = new Btn(top, { icon: 'dna', label: `RANCH LINEAGES ${n}`, size: 'wide', tip: () => 'The beasts you caught and bred, by lineage: who was bred from whom. [L]' }, () => {
        this.setMode(this.mode === 'species' ? 'ranch' : 'species');
        tb.e.querySelector('.lbl')!.textContent = this.mode === 'ranch' ? 'SPECIES' : `RANCH LINEAGES ${n}`;
      });
      this.toggle = tb;
    }
    new Btn(top, { icon: 'stop', label: 'CLOSE', size: 'wide', tip: () => '[Esc] / [T]' }, () => this.close());
    this.view = el('div', 'tr-view', this.root);
    this.info = panel('tr-info', this.root);
    this.info.style.display = 'none';
    this.layout();
    this.build();
    // start on your newest species, else the oldest founder
    const focus = [...list].reverse().find((s) => s.owner === 'veyr') ?? list[0];
    if (focus) { const q = this.pos.get(focus.id)!; this.pan.x = innerWidth * 0.4 - q.x * NX - CW / 2; this.pan.y = Math.max(190, innerHeight * 0.45 - q.y * NY); this.select(focus); }
    this.apply();
    if ((opts.ranch || TREE_WANT.ranch) && this.toggle) this.toggle.onClick();
    TREE_WANT.ranch = false;
    this.root.addEventListener('pointerdown', this.onDown);
    addEventListener('pointermove', this.onMove); addEventListener('pointerup', this.onUp);
    this.root.addEventListener('wheel', this.onWheel, { passive: false });
    addEventListener('keydown', this.onKey);
    sfx('open');
  }

  // ------------------------------------------------------------------ layout: tidy tree, founders grouped by lineage
  /** the run's species, less the ranch's own beasts (each tame beast is a species of one: they are drawn as lineages) */
  private list() { return this.reg.list.filter((s) => s.role !== 'beast'); }
  private layout() {
    const list = this.list(), kids = new Map<number, Species[]>(), roots: Species[] = [];
    for (const s of list) { if (s.parent === null || !this.reg.get(s.parent) || this.reg.get(s.parent).role === 'beast') roots.push(s); else { const k = kids.get(s.parent) ?? []; k.push(s); kids.set(s.parent, k); } }
    roots.sort((a, b) => (a.design.lineage < b.design.lineage ? -1 : a.design.lineage > b.design.lineage ? 1 : a.born - b.born));
    let cursor = 0, lastLin = '';
    const place = (s: Species, depth: number): number => {
      const ch = (kids.get(s.id) ?? []).sort((a, b) => a.born - b.born);
      let x: number;
      if (!ch.length) { x = cursor; cursor += 1; } else { const xs = ch.map((c) => place(c, depth + 1)); x = (Math.min(...xs) + Math.max(...xs)) / 2; }
      this.pos.set(s.id, { x, y: depth });
      return x;
    };
    for (const r of roots) {
      if (r.design.lineage !== lastLin) { if (lastLin) cursor += 0.8; lastLin = r.design.lineage; const lab = el('div', 'tr-lin hdr', this.view, LINEAGE_NAMES[r.design.lineage].toUpperCase()); lab.style.left = `${cursor * NX}px`; lab.style.top = `-46px`; }
      place(r, 0); cursor += 0.25;
    }
  }
  private build() {
    const list = this.list();
    let w = 0, h = 0;
    for (const p of this.pos.values()) { w = Math.max(w, p.x * NX + CW); h = Math.max(h, p.y * NY + CH); }
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', String(w + 40)); svg.setAttribute('height', String(h + 40)); svg.setAttribute('class', 'tr-svg'); svg.setAttribute('shape-rendering', 'crispEdges');
    this.view.appendChild(svg);
    for (const s of list) {
      if (s.parent === null) continue;
      const a = this.pos.get(s.parent), b = this.pos.get(s.id); if (!a || !b) continue;
      const x0 = a.x * NX + CW / 2, y0 = a.y * NY + CH, x1 = b.x * NX + CW / 2, y1 = b.y * NY, ym = Math.round((y0 + y1) / 2);
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', `M${Math.round(x0)} ${y0} V${ym} H${Math.round(x1)} V${y1}`);
      const dead = s.extinct || (s.alive <= 0 && s.total > 0);
      path.setAttribute('stroke', dead ? '#3a3a42' : OWN[s.owner]); path.setAttribute('stroke-width', '3'); path.setAttribute('fill', 'none');
      if (s.role === 'drift') path.setAttribute('stroke-dasharray', '6 4');
      svg.appendChild(path);
    }
    for (const s of list) {
      const p = this.pos.get(s.id)!;
      const dead = s.extinct || (s.alive <= 0 && s.total > 0);
      const n = el('div', `tr-node own-${s.owner}${dead ? ' dead' : ''}`, this.view);
      n.style.left = `${p.x * NX}px`; n.style.top = `${p.y * NY}px`;
      const img = el('img', 'tr-img', n) as HTMLImageElement; img.src = thumb(s); img.draggable = false;
      el('div', 'tr-name', n, s.name);
      el('div', 'tiny tr-pop', n, dead ? '✝ EXTINCT' : `◉ ${s.alive} · ${s.design.plan.toUpperCase()}`);
      n.addEventListener('pointerup', (e) => { if (this.drag && this.drag.moved) return; e.stopPropagation(); this.select(s); sfx('click'); });
      n.addEventListener('pointerenter', () => { sfx('hover'); });
      this.nodes.set(s.id, n);
    }
  }
  private select(s: Species) {
    this.sel = s;
    for (const [id, n] of this.nodes) n.classList.toggle('sel', id === s.id);
    const I = this.info; I.innerHTML = ''; I.style.display = 'flex';
    const d = s.design, st = s.pheno.stats;
    const img = el('img', 'tr-big', I) as HTMLImageElement; img.src = thumb(s);
    el('div', 'hdr tr-iname', I, s.name);
    el('div', 'small tr-latin', I, `<i>${d.latin}</i>`);
    el('div', 'tiny', I, `${LINEAGE_NAMES[d.lineage].toUpperCase()} · ${d.plan.toUpperCase()} · <span style="color:${OWN[s.owner]}">${s.owner === 'veyr' ? 'YOURS' : s.owner.toUpperCase()}</span>`);
    const par = s.parent !== null ? this.reg.get(s.parent) : null;
    if (par) { const pl = el('div', 'small tr-par', I, `DESCENDS FROM <u>${par.name}</u>`); pl.addEventListener('click', () => { this.select(par); this.focus(par); }); }
    const born = Math.max(0, s.born), mm = Math.floor(born / 60);
    el('div', 'small', I, `ALIVE ${s.alive} · EVER ${s.total} · KILLS ${s.kills}${born > 0 ? ` · AROSE ${mm}m ${Math.floor(born % 60)}s` : ' · NATIVE'}`);
    const bars = el('div', 'tr-stats', I);
    const stat = (k: string, v: number, max: number) => { const r = el('div', 'tr-stat', bars); el('span', 'tiny', r, k); const b = el('div', 'fg-sbar', r); (el('div', '', b) as HTMLDivElement).style.width = `${clamp(v / max, 0.03, 1) * 100}%`; el('span', 'tiny', r, String(Math.round(v * 10) / 10)); };
    stat('HP', st.hp, 400); stat('BITE', st.attack, 60); stat('SPEED', st.speed, 8); stat('MASS', st.mass, 2000); stat('ARMOR', st.armor, 1);
    const gl = el('div', 'tr-genes', I);
    for (const id of d.genes) { const g = GENE[id]; if (!g) continue; const c = el('span', 'tr-gene', gl, g.name); c.style.borderColor = hex(CAT_COL[g.cat]); c.addEventListener('pointerenter', () => Tip.show(`<h4>${g.name}</h4><div class="sub">${CAT_NAMES[g.cat]}</div>${g.desc}`, c)); c.addEventListener('pointerleave', () => Tip.hide()); }
    if (this.opts.evolve && s.owner === 'veyr') new Btn(I, { icon: 'builder', label: 'EVOLVE FROM THIS', size: 'wide', tip: () => 'Open the Gene Forge with this species as the starting point.' }, () => { const e = this.opts.evolve!; this.close(); e(s); });
  }
  private focus(s: Species) { const q = this.pos.get(s.id); if (!q) return; this.pan.x = innerWidth * 0.4 - (q.x * NX + CW / 2) * this.zoom; this.pan.y = Math.max(190, innerHeight * 0.45 - q.y * NY * this.zoom); this.apply(); }
  private apply() { this.view.style.transform = `translate(${Math.round(this.pan.x)}px, ${Math.round(this.pan.y)}px) scale(${this.zoom})`; }
  private onDown = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('.tr-info, .tr-top')) return; this.drag = { x: e.clientX, y: e.clientY, moved: false }; };
  private onMove = (e: PointerEvent) => { if (!this.drag) return; const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) this.drag.moved = true; this.pan.x += dx; this.pan.y += dy; this.drag.x = e.clientX; this.drag.y = e.clientY; this.apply(); };
  private onUp = () => { setTimeout(() => { this.drag = null; }, 0); };
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const steps = [0.5, 0.75, 1, 1.5, 2];
    const i = steps.indexOf(this.zoom), j = clamp(i + (e.deltaY > 0 ? -1 : 1), 0, steps.length - 1), z = steps[j];
    if (z === this.zoom) return;
    this.pan.x = e.clientX - ((e.clientX - this.pan.x) * z) / this.zoom; this.pan.y = e.clientY - ((e.clientY - this.pan.y) * z) / this.zoom;
    this.zoom = z; this.apply();
  };
  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 't' || e.key === 'T') this.close();
    else if ((e.key === 'l' || e.key === 'L') && this.toggle) this.toggle.onClick();
  };

  // ------------------------------------------------------------------ RANCH LINEAGES
  private setMode(m: 'species' | 'ranch') {
    if (m === this.mode) return;
    this.mode = m;
    this.view.innerHTML = ''; this.nodes.clear(); this.pos.clear(); this.linNodes.clear(); this.linPos.clear();
    this.info.style.display = 'none'; this.zoom = 1;
    if (m === 'species') {
      this.layout(); this.build();
      const list = this.list(), focus = [...list].reverse().find((s) => s.owner === 'veyr') ?? list[0];
      if (focus) { this.select(focus); this.focus(focus); } else this.apply();
      return;
    }
    const R = liveRanch(); if (!R) return;
    this.lins = lineages(R);
    // generations down, each row ordered under its parents (founders by first sight)
    const rows = new Map<number, Lin[]>();
    for (const l of this.lins) { const r = rows.get(l.depth) ?? []; r.push(l); rows.set(l.depth, r); }
    const depths = [...rows.keys()].sort((a, b) => a - b);
    for (const d of depths) {
      const row = rows.get(d)!;
      const at = (l: Lin) => { const ps = [...l.mothers, ...l.fathers].map((k) => this.linPos.get(k)?.x ?? 0); return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0; };
      if (d > 0) row.sort((a, b) => at(a) - at(b) || a.first - b.first);
      let x = d === 0 ? 0 : -Infinity;
      for (const l of row) { if (d > 0) x = Math.max(x, at(l)); this.linPos.set(l.key, { x, y: d }); x += 1.15; }
    }
    this.buildRanch(R);
    const sel = this.lins[this.lins.length - 1];
    if (sel) { this.selectLin(sel, R); const q = this.linPos.get(sel.key)!; this.pan.x = innerWidth * 0.4 - (q.x * NX + CW / 2); this.pan.y = Math.max(190, innerHeight * 0.45 - q.y * NY); }
    this.apply();
  }
  private buildRanch(R: Ranch) {
    let w = 0, h = 0;
    for (const p of this.linPos.values()) { w = Math.max(w, p.x * NX + CW); h = Math.max(h, p.y * NY + CH); }
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', String(w + 40)); svg.setAttribute('height', String(h + 40)); svg.setAttribute('class', 'tr-svg'); svg.setAttribute('shape-rendering', 'crispEdges');
    this.view.appendChild(svg);
    el('div', 'tr-lin hdr', this.view, 'CAUGHT').style.cssText = 'left:0;top:-26px';
    const line = (from: string, to: Lin, dashed: boolean, slot: number) => {
      const a = this.linPos.get(from), b = this.linPos.get(to.key); if (!a || !b) return;
      const x0 = a.x * NX + CW / 2 + (dashed ? 6 : -6), y0 = a.y * NY + CH, x1 = b.x * NX + CW / 2 + (dashed ? 8 : -8), y1 = b.y * NY;
      const ym = Math.round(y0 + 14 + slot * 6);
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', `M${Math.round(x0)} ${y0} V${ym} H${Math.round(x1)} V${y1}`);
      path.setAttribute('stroke', to.alive ? (dashed ? '#e8c070' : OWN.veyr) : '#3a3a42'); path.setAttribute('stroke-width', '3'); path.setAttribute('fill', 'none');
      if (dashed) path.setAttribute('stroke-dasharray', '6 4');
      svg.appendChild(path);
    };
    let slot = 0;
    for (const l of this.lins) { for (const k of l.mothers) line(k, l, false, slot); for (const k of l.fathers) line(k, l, true, slot); if (l.mothers.size || l.fathers.size) slot = (slot + 1) % 4; }
    for (const l of this.lins) {
      const p = this.linPos.get(l.key)!;
      const n = el('div', `tr-node own-${l.depth ? 'veyr' : 'wild'}${l.alive ? '' : ' dead'}`, this.view);
      n.style.left = `${p.x * NX}px`; n.style.top = `${p.y * NY}px`;
      const cv = portrait(R.designOf(l.rep), `tree:${l.key}:${l.rep.id}`, 72);
      const img = el('img', 'tr-img', n) as HTMLImageElement; img.src = cv.toDataURL(); img.draggable = false;
      el('div', 'tr-name', n, l.name);
      el('div', 'tiny tr-pop', n, l.alive ? `◉ ${l.alive} · GEN ${l.gen}` : '✝ NONE LEFT');
      n.addEventListener('pointerup', (e) => { if (this.drag && this.drag.moved) return; e.stopPropagation(); this.selectLin(l, R); sfx('click'); });
      n.addEventListener('pointerenter', () => { sfx('hover'); });
      this.linNodes.set(l.key, n);
    }
  }
  private selectLin(l: Lin, R: Ranch) {
    for (const [k, n] of this.linNodes) n.classList.toggle('sel', k === l.key);
    const I = this.info; I.innerHTML = ''; I.style.display = 'flex';
    const img = el('img', 'tr-big', I) as HTMLImageElement; img.src = portrait(R.designOf(l.rep), `tree:${l.key}:${l.rep.id}:big`, 160).toDataURL();
    el('div', 'hdr tr-iname', I, l.name);
    el('div', 'tiny', I, `${l.depth ? `BRED · GENERATION ${l.gen}` : 'CAUGHT WILD'} · FIRST SEEN ${mmss(l.first)}`);
    const byKey = new Map(this.lins.map((x) => [x.key, x] as const));
    const link = (k: string, lab: string) => {
      const p = byKey.get(k); if (!p) return;
      const a = el('div', 'small tr-par', I, `${lab} <u>${p.name}</u>`);
      a.addEventListener('click', () => { this.selectLin(p, R); const q = this.linPos.get(p.key)!; this.pan.x = innerWidth * 0.4 - (q.x * NX + CW / 2) * this.zoom; this.pan.y = Math.max(190, innerHeight * 0.45 - q.y * NY * this.zoom); this.apply(); });
    };
    for (const k of l.mothers) link(k, 'MOTHER LINE');
    for (const k of l.fathers) link(k, 'FATHER LINE');
    el('div', 'small', I, `ALIVE ${l.alive} · EVER ${l.members.length}`);
    // what the lineage shows, slot by slot
    const t = el('div', 'tr-stats', I);
    for (const sl of SLOTS) {
      const r = el('div', 'tr-stat', t); r.style.gridTemplateColumns = '40% 60%';
      el('span', 'tiny', r, SLOT_NAME[sl].toUpperCase());
      el('span', 'tiny', r, alleleLabel(sl, shown(l.rep.genome.slots[sl]))).style.color = 'var(--hot)';
    }
    // who carries it
    const who = el('div', 'tr-genes', I);
    for (const b of l.members.slice(0, 10)) {
      const gone = b.dead || b.stress.phase === 'escaped';
      const c = el('span', 'tr-gene', who, `${b.name}${gone ? ' ✝' : ''}`);
      c.style.borderColor = gone ? '#3a3a42' : OWN.veyr;
      c.addEventListener('pointerenter', () => Tip.show(`<h4>${b.name}</h4>${gone ? (b.dead ? 'died' : 'escaped') : `${stage(b)} · ${b.jobs.map((j) => j.toUpperCase()).join(', ') || 'no job'}`}<br>gen ${b.gen}`, c));
      c.addEventListener('pointerleave', () => Tip.hide());
    }
    if (l.members.length > 10) el('span', 'tiny', who, `+${l.members.length - 10}`);
  }

  update(dt: number) { this.stars.rotation.z += dt * 0.01; }
  render(post: Post, t: number) { post.render(this.scene, this.cam, undefined, t); }
  resize(w: number, h: number) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  private close() {
    removeEventListener('pointermove', this.onMove); removeEventListener('pointerup', this.onUp); removeEventListener('keydown', this.onKey);
    this.root.remove(); Tip.hide(); sfx('close');
    this.opts.close();
  }
}
