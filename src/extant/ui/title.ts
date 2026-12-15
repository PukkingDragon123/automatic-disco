// The title over the living valley (DESIGN.md 15): the wordmark, the three playable species as an index of ink
// drawings, and the chosen one on a vellum specimen plate, turning on the stand with its parts called out in ink and
// its life drawn as diagrams (size beside a person, the length of a life, what it eats, how it lives); then how to
// begin (founders you lead, or alone), a lineage to carry on, the evolution tree and the settings. The valley behind is
// an attract-mode run.
import { SPECIES, PLAYABLE } from '../sim/species';
import { baseGenome, type Genome } from '../sim/genome';
import { applySkills, type Meta } from '../sim/progress';
import { el, svg, ico, roman, kg, countUp, clamp, damp } from './ink';
import { Stage } from './prefs';
import { Turntable, drawing, partsOf, PART_NAME, type Drawing } from './specimen';
import { SettingsPanel } from './settings';

export interface TitleHooks { start(sp: string, mode: 'pack' | 'solo', lineage: boolean): void; skills(sp: string): void }
const DIET = (d: { meat: number; plant: number; carrion: number }) => (d.carrion >= 0.9 ? 'scavenger' : d.meat > 0.7 && d.plant > 0.3 ? 'omnivore' : d.meat > 0.6 ? 'carnivore' : d.plant > 0.7 ? 'herbivore' : 'omnivore');
const LIVES: Record<string, string> = { pack: 'packs', herd: 'herds', colony: 'colonies', solo: 'alone' };
const UMBER = [58, 46, 32] as [number, number, number];
// a person, 1.75 m, for scale (16 × 42 units)
const PERSON = 'M5 8.4h6c1.6 0 2.6.8 2.8 2.4l1 10.8c.1.8-1.2 1-1.4.2l-1.2-8.4-.4 9-.2 18.6c0 1-2.2 1-2.2 0l-.8-16.4H7.4l-.8 16.4c0 1-2.2 1-2.2 0L4.2 22.4l-.4-9-1.2 8.4c-.2.8-1.5.6-1.4-.2l1-10.8C2.4 9.2 3.4 8.4 5 8.4zM8 .2a3.4 3.4 0 1 0 0 6.8A3.4 3.4 0 0 0 8 .2z';
const VERDICT_COL: Record<string, string> = { THRIVING: '#b5c784', ESTABLISHED: '#9fae72', ENDANGERED: '#d6a35a', EXTINCT: '#dd5a37' };

export class Title {
  readonly root: HTMLElement;
  sp: string; mode: 'pack' | 'solo' = 'pack';
  private stage: Stage; private tt: Turntable; private alive = true; private shown = '';
  private rows: Record<string, HTMLElement> = {}; private plate: HTMLElement; private head: HTMLElement; private stats: HTMLElement;
  private calls: SVGSVGElement; private labels: HTMLElement; private callState: { name: string; el: HTMLElement; line: SVGPathElement; dot: SVGGElement; ly: number; side: number }[] = [];
  private modes: Record<string, HTMLElement> = {}; private begin: HTMLButtonElement; private cont: HTMLButtonElement; private metaEl: HTMLElement;
  private settings: SettingsPanel | null = null; private modal: HTMLElement | null = null;
  constructor(parent: HTMLElement, readonly meta: Meta, readonly hooks: TitleHooks) {
    this.sp = meta.lineage?.sp ?? 'rhakka';
    const st = (this.stage = new Stage(parent, 'x-title'));
    this.root = st.root;
    const S = st.box;
    el('div', 'shade', S);
    // ---- the wordmark
    const wm = el('div', 'wm', S);
    el('h1', 'x-sc', wm, [...'Extant'].map((c, i) => `<span style="animation-delay:${(0.15 + i * 0.07).toFixed(2)}s">${c}</span>`).join(''));
    el('div', 'orn', wm, `<i class="rule l"></i>${ico('ep')}<i class="rule"></i>`);
    el('p', 'tag', wm, 'Found a species in Hollow River.<br>Make it last a hundred years.');
    // ---- the index of species
    const idx = el('div', 'idx', S);
    PLAYABLE.forEach((id, i) => {
      const s = SPECIES[id];
      const row = (this.rows[id] = el('button', 'sp', idx, `<span class="n x-sc">${roman(i + 1)}</span><span class="nm"><b class="x-sc">${s.name}</b><i>${s.latin}</i><em class="lin"></em></span><span class="fig"></span><i class="mark"></i>`));
      row.style.animationDelay = `${0.55 + i * 0.1}s`;
      row.onclick = () => { this.sp = id; this.sync(); };
      void drawing(id, baseGenome(id, 1)).then((d) => { if (d && this.alive) row.querySelector('.fig')!.innerHTML = `<img src="${d.url}" alt="">`; });
    });
    // ---- how to begin
    const how = el('div', 'how', S);
    for (const [m, icon, label, sub] of [['pack', 'founders', 'Founders', 'three to five you lead'], ['solo', 'solo', 'Alone', 'find a mate in the wild']] as const) {
      const b = (this.modes[m] = el('button', 'md', how, `${ico(icon)}<span><b>${label}</b><i>${sub}</i></span>`));
      b.onclick = () => { this.mode = m; this.sync(); };
    }
    const go = el('div', 'go', S);
    this.cont = el('button', 'x-btn primary cont', go);
    this.cont.onclick = () => this.hooks.start(this.sp, this.mode, true);
    this.begin = el('button', 'x-btn', go);
    this.begin.onclick = () => this.hooks.start(this.sp, this.mode, false);
    const more = el('div', 'more', S);
    const ev = el('button', 'x-btn quiet', more, `${ico('ep')}<span>Evolution</span><b class="x-num ep"></b>`);
    ev.onclick = () => this.hooks.skills(this.sp);
    const se = el('button', 'x-btn quiet', more, '<span>Settings</span>');
    se.onclick = () => this.openSettings();
    this.metaEl = el('div', 'meta', S);
    // ---- the plate
    const pl = (this.plate = el('div', 'plate spec', S));
    this.head = el('div', 'ph', pl);
    const view = el('div', 'view', pl);
    this.tt = new Turntable(view, 'x-turn'); this.tt.zoom = st.z; this.tt.pitch = 0.16; this.tt.room = 1.24;
    this.calls = svg('svg', { class: 'calls' }, view);
    this.labels = el('div', 'labels', view);
    this.tt.onFrame = () => this.drawCalls();
    el('div', 'drag x-sc', view, `${ico('turn')}turn`);
    this.stats = el('div', 'stats', pl);
    st.onFit = () => { this.tt.zoom = st.z; };
    this.sync();
  }
  /** after the tree or a run: the lineage, the EP and the chosen species again */
  sync() {
    const m = this.meta, sp = SPECIES[this.sp];
    for (const [id, r] of Object.entries(this.rows)) {
      r.classList.toggle('on', id === this.sp);
      const L = m.lineage && m.lineage.sp === id ? m.lineage : null;
      r.querySelector('.lin')!.innerHTML = L ? `${ico('lineage')}generation ${roman(L.gen)}` : '';
    }
    for (const [k, b] of Object.entries(this.modes)) b.classList.toggle('on', k === this.mode);
    const L = m.lineage && m.lineage.sp === this.sp ? m.lineage : null;
    this.cont.style.display = L ? '' : 'none';
    if (L) this.cont.innerHTML = `${ico('lineage')}<span>Continue the lineage<small>generation ${roman(L.gen)} · year ${L.year}</small></span>`;
    this.begin.innerHTML = `<span>${L ? 'Begin a new line' : 'Begin'}</span>`;
    this.begin.className = `x-btn ${L ? '' : 'primary'} begin`;
    (this.root.querySelector('.more .ep') as HTMLElement).textContent = String(m.ep);
    const hist = m.history.slice(-4).reverse();
    this.metaEl.innerHTML = `<span><b class="x-num">${m.runs}</b> <i>${m.runs === 1 ? 'life' : 'lives'} lived</i></span>` + hist.map((h) => {
      const v = h.verdict === 'EXTANT' ? 'ESTABLISHED' : h.verdict;
      return `<span class="h" style="--c:${VERDICT_COL[v] ?? '#b5ac97'}"><i class="x-sc">${SPECIES[h.sp]?.name ?? h.sp}</i> <span class="x-num">${roman(h.gen)}</span> <b class="x-sc">${v.toLowerCase()}</b></span>`;
    }).join('');
    if (this.shown !== this.sp) { this.shown = this.sp; this.showPlate(); }
    void sp;
  }
  private genome(id: string): Genome {
    const L = this.meta.lineage;
    if (L && L.sp === id) return L.genome;
    return applySkills(baseGenome(id, 7), this.meta.nodes[id] ?? []);
  }
  private showPlate() {
    const id = this.sp, s = SPECIES[id], g = this.genome(id), i = PLAYABLE.indexOf(id);
    const pl = this.plate;
    pl.classList.remove('in'); void pl.offsetWidth; pl.classList.add('in');
    this.head.innerHTML = `<div class="pn"><span class="x-sc">Plate ${roman(i + 1)}</span><i class="rule"></i><span class="x-sc fam">${s.family}</span></div>
      <h2><b class="x-sc">${s.name}</b><i>${s.latin}</i></h2><p>${s.blurb}</p>`;
    // the specimen, and its parts called out
    this.calls.innerHTML = ''; this.labels.innerHTML = ''; this.callState = [];
    for (const name of partsOf(id)) {
      const [nm, note] = PART_NAME[name];
      const line = svg('path', { class: 'ld', pathLength: 1 }, this.calls);
      const dot = svg('g', { class: 'pt' }, this.calls); svg('circle', { r: 5.5, class: 'ring' }, dot); svg('circle', { r: 2, class: 'core' }, dot);
      const lab = el('div', 'lab', this.labels, `<b class="x-sc">${nm}</b>${note ? `<i>${note}</i>` : ''}`);
      this.callState.push({ name, el: lab, line, dot, ly: -1, side: 0 });
    }
    this.calls.classList.remove('on'); this.labels.classList.remove('on');
    void this.tt.show(id, g, 0.62).then((ok) => { if (ok && this.alive && this.sp === id) { this.calls.classList.add('on'); this.labels.classList.add('on'); } });
    // the diagrams
    this.stats.innerHTML = '';
    const size = el('div', 'st size', this.stats), life = el('div', 'st life', this.stats), diet = el('div', 'st diet', this.stats), soc = el('div', 'st soc', this.stats);
    void drawing(id, g, UMBER, 300).then((d) => { if (this.alive && this.sp === id) this.sizeDiagram(size, s.length, d); });
    this.sizeDiagram(size, s.length, null);
    el('div', 'cap', size, `<b class="x-num mass">0</b><span class="x-sc">mass</span><b class="x-num">${s.length}</b><span class="x-sc">m long</span>`);
    countUp(size.querySelector('.mass')!, s.mass, 1100, (v) => kg(v), 0);
    this.lifeDiagram(life, s.lifeMin);
    this.dietDiagram(diet, s.diet);
    this.socialDiagram(soc, s.social, s.group);
  }
  /** the species beside a person, at one scale, on a ground line ruled in metres */
  private sizeDiagram(box: HTMLElement, len: number, d: Drawing | null) {
    const old = box.querySelector('svg'); if (old && !d) return;
    const W = 236, G = 84, k = Math.min(150 / len, 70 / 1.75), ph = 1.75 * k, pw = (16 / 42) * ph;
    const s = svg('svg', { viewBox: `0 0 ${W} 100`, class: 'dg' });
    svg('path', { d: PERSON, transform: `translate(8 ${G - ph}) scale(${(ph / 42).toFixed(4)})`, class: 'person' }, s);
    const x0 = 8 + pw + 14, cw = len * k;
    if (d) { const ch = cw / d.aspect; svg('image', { href: d.url, x: x0, y: G - ch, width: cw, height: ch, class: 'cr' }, s); }
    svg('line', { x1: 2, x2: x0 + cw + 6, y1: G + 0.5, y2: G + 0.5, class: 'gl' }, s);
    for (let m = 0; m <= Math.floor(len + 0.001); m++) svg('line', { x1: x0 + m * k, x2: x0 + m * k, y1: G + 1, y2: G + (m % 5 ? 4 : 6), class: 'tk' }, s);
    const t = svg('text', { x: x0 + Math.floor(len) * k + 4, y: G + 12, class: 'm' }, s); t.textContent = `${Math.floor(len)} m`;
    const t0 = svg('text', { x: x0, y: G + 12, class: 'm', 'text-anchor': 'middle' }, s); t0.textContent = '0';
    if (old) old.replaceWith(s); else box.prepend(s);
  }
  /** a life as a ring: its minutes, the stages in turn */
  private lifeDiagram(box: HTMLElement, min: number) {
    const s = svg('svg', { viewBox: '-50 -46 100 92', class: 'dg' }, box), r = 32;
    const segs = [[0, 0.08], [0.08, 0.25], [0.25, 0.4], [0.4, 0.85], [0.85, 1]];
    segs.forEach(([a, b], i) => {
      const a0 = a * Math.PI * 2 + 0.05, a1 = b * Math.PI * 2 - 0.05;
      svg('path', { d: `M${(Math.sin(a0) * r).toFixed(2)} ${(-Math.cos(a0) * r).toFixed(2)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${(Math.sin(a1) * r).toFixed(2)} ${(-Math.cos(a1) * r).toFixed(2)}`, class: `seg s${i}`, pathLength: 1, style: `animation-delay:${(0.3 + i * 0.12).toFixed(2)}s` }, s);
    });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; svg('line', { x1: Math.sin(a) * 37, y1: -Math.cos(a) * 37, x2: Math.sin(a) * 39.5, y2: -Math.cos(a) * 39.5, class: 'tk' }, s); }
    const t = svg('text', { y: 5, class: 'big', 'text-anchor': 'middle' }, s); t.textContent = `${min}′`;
    el('div', 'cap', box, '<span class="x-sc">a life</span>');
  }
  /** what it eats: three bars, meat, plants, carrion */
  private dietDiagram(box: HTMLElement, d: { meat: number; plant: number; carrion: number }) {
    const rows = el('div', 'bars', box);
    for (const [icon, k, v] of [['food', 'meat', d.meat], ['graze', 'plants', d.plant], ['bones', 'carrion', d.carrion]] as const)
      el('div', 'br', rows, `${ico(icon, 'x-ico', k)}<span class="trk"><i style="--w:${(clamp(v) * 100).toFixed(0)}%"></i></span>`);
    el('div', 'cap', box, `<i>${DIET(d)}</i>`);
  }
  /** how it lives: the usual group as dots, the founders filled */
  private socialDiagram(box: HTMLElement, social: string, group: [number, number]) {
    const s = svg('svg', { viewBox: '-40 -30 80 60', class: 'dg' }, box);
    const P = [[0, -12], [-14, -2], [14, -2], [-7, 12], [7, 12], [0, 2], [-21, 11], [21, 11]];
    for (let i = 0; i < group[1]; i++) svg('circle', { cx: P[i][0], cy: P[i][1], r: 4.2, class: i < group[0] ? 'on' : 'off', style: `animation-delay:${(0.3 + i * 0.08).toFixed(2)}s` }, s);
    el('div', 'cap', box, `<i>${LIVES[social] ?? social} of</i> <b class="x-num">${group[0]}–${group[1]}</b>`);
  }
  /** the leader lines: from each part to its label in the plate's margin, following the turn; the labels keep their
   *  side and stack without touching */
  private drawCalls() {
    if (!this.callState.length) return;
    const W = this.tt.canvas.clientWidth, H = this.tt.canvas.clientHeight;
    if (!W) return;
    const pts = new Map(this.tt.callouts(this.callState.map((c) => c.name)).map((p) => [p.name, p]));
    this.calls.setAttribute('viewBox', `0 0 ${W} ${H}`);
    for (const c of this.callState) { const p = pts.get(c.name); if (p && !c.side) c.side = p.x < W / 2 ? -1 : 1; }
    for (const side of [-1, 1]) {
      let prev = -99;
      for (const c of this.callState.filter((x) => x.side === side && pts.has(x.name)).sort((a, b) => pts.get(a.name)!.y - pts.get(b.name)!.y)) {
        const p = pts.get(c.name)!;
        const want = Math.max(clamp(p.y - 30, 28, H - 70), prev + 50);
        prev = want;
        c.ly = c.ly < 0 ? want : damp(c.ly, want, 5, 1 / 60);
        // the leader runs into the label's own rule
        const lx = side < 0 ? 160 : W - 160, ex = side < 0 ? 178 : W - 178;
        c.line.setAttribute('d', `M${p.x.toFixed(1)} ${p.y.toFixed(1)}L${ex} ${c.ly.toFixed(1)}L${lx} ${c.ly.toFixed(1)}`);
        c.dot.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
        const o = (0.35 + 0.65 * p.front).toFixed(2);
        c.dot.style.opacity = o; c.line.style.opacity = o;
        c.el.style.top = `${(c.ly - 20.5).toFixed(1)}px`;
        c.el.classList.toggle('r', side > 0);
      }
    }
  }
  private openSettings() {
    if (this.settings) return;
    const m = (this.modal = el('div', 'modal', this.stage.box));
    this.settings = new SettingsPanel(m, () => { this.settings?.dispose(); this.settings = null; this.modal?.remove(); this.modal = null; });
  }
  dispose() { this.alive = false; this.settings?.dispose(); this.tt.dispose(); this.stage.dispose(); }
}
