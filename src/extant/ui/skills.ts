// Evolution (DESIGN.md 12): the lineage's tree, drawn as a radial cladogram that grows from the species at its root
// out through six branches of five nodes (sim/progress.ts). Owned nodes are inked solid, the ones open to buy glow,
// the rest wait dotted behind the node before them or a quest. A node's card, on a vellum plate, turns the animal on a
// stand with the change applied and lists what moves (traits as before-and-after marks, parts that grow); evolving
// stamps it in. Quests are the field assignments that pay the EP, with their progress in the run under way.
import { BRANCHES, SKILLS, QUESTS, canBuy, applySkills, saveMeta, type Meta, type SkillNode, type RunFacts } from '../sim/progress';
import { SPECIES } from '../sim/species';
import { baseGenome, TRAIT_NAME, TRAITS, tr, type Genome, type Trait } from '../sim/genome';
import { el, svg, ico, roman, clamp, countUp } from './ink';
import { Stage, live } from './prefs';
import { Turntable, drawing, PART_NAME } from './specimen';

const C = { x: 432, y: 402 }, R0 = 42, RT = (t: number) => 68 + (t - 1) * 42;
const ICON: Record<string, string> = { fat: 'fatres', heat: 'heatt' };
const FLAG: Record<string, string> = { nightsight: 'sees in the dark', tactics: 'the group flanks', voice: 'calls carry far', ally: 'other kinds tolerate you', fastgrow: 'young grow faster', crossbreed: 'wider cross-breeding' };
const ang = (b: number, t: number) => ((b * 60 - 60 + (t > 0 ? ((RT(t) - RT(1)) / (RT(5) - RT(1))) * 13 : 0)) * Math.PI) / 180;
const pos = (b: number, t: number) => { const a = ang(b, t), r = t > 0 ? RT(t) : R0; return { x: C.x + Math.cos(a) * r, y: C.y + Math.sin(a) * r }; };
/** a quest's progress in the run under way, 0..1 (null when no run is live) */
function progress(id: string, f: RunFacts | null): { k: number; txt: string } | null {
  if (!f) return null;
  const n = (v: number, of: number) => ({ k: clamp(v / of), txt: `${Math.min(v, of)}/${of}` }), b = (v: boolean) => ({ k: v ? 1 : 0, txt: '' });
  const G = live.game;
  switch (id) {
    case 'meal': return n(f.chunks, 5);
    case 'biggame': return b(f.kills.some((k) => k.mass > k.self));
    case 'clutch': return n(f.juveniles, 1);
    case 'river': return n(f.crossings, 1);
    case 'cross': return n(f.hybrids, 1);
    case 'dry': return n(f.dryDone, 1);
    case 'dominance': return n(f.dominance, 1);
    case 'scavenge': return n(f.scavenged, 1);
    case 'den': return b(f.den);
    case 'eight': return n(f.group, 8);
    case 'established': { const E = G?.estab; if (!E) return b(f.established); const c = (E.alive >= 12 ? 1 : 0) + (E.gens >= 2 ? 1 : 0) + (E.den ? 1 : 0) + (E.food >= 0.45 ? 1 : 0); return { k: f.established ? 1 : c / 4, txt: `${c}/4` }; }
    case 'apex': return b(f.apexEscape);
    case 'marks': { let c = 0; f.marks.forEach((m, i) => { if (f.marks.slice(0, i).every((p) => Math.hypot(p[0] - m[0], p[1] - m[1]) > 60)) c++; }); return n(c, 3); }
    case 'call': return n(f.answered, 3);
    case 'elder': return b(f.elder);
    case 'night': return b(f.kills.some((k) => k.night));
  }
  return null;
}

export class Skills {
  readonly root: HTMLElement;
  private stage: Stage; private alive = true; private tt: Turntable;
  private nodes = new Map<string, SVGGElement>(); private segs = new Map<string, SVGPathElement>();
  private sel: SkillNode | null = null; private hover: SkillNode | null = null; private shownKey = '';
  private card: HTMLElement; private info: HTMLElement; private epNum: HTMLElement; private qList: HTMLElement; private ring: HTMLElement;
  private offs: (() => void)[] = [];
  constructor(parent: HTMLElement, readonly meta: Meta, readonly sp: string, readonly base: Genome | null, readonly close: () => void) {
    const st = (this.stage = new Stage(parent, 'x-skills'));
    this.root = st.root;
    const S = st.box, s = SPECIES[sp];
    // ---- the head
    el('div', 'hd', S, `<div class="ttl x-sc">Evolution</div><div class="sub"><span class="x-sc">${s.name}</span> lineage · what evolves is born into the next generation</div>`);
    const ep = el('div', 'epc', S, `${ico('ep')}<b class="x-num">${meta.ep}</b><span class="x-sc">evolution</span>`);
    this.epNum = ep.querySelector('b')!;
    const x = el('button', 'shut', S, `${ico('close')}<b class="x-key w">tab</b>`); x.onclick = () => this.close();
    // ---- the tree
    const T = svg('svg', { viewBox: '0 0 820 720', class: 'tree' }, S);
    for (let t = 1; t <= 5; t++) {
      svg('circle', { cx: C.x, cy: C.y, r: RT(t), class: 'tier', style: `animation-delay:${(0.1 + t * 0.06).toFixed(2)}s` }, T);
      const tx = svg('text', { x: C.x, y: C.y - RT(t) + 4, class: 'tn' }, T); tx.textContent = roman(t);
    }
    const root = svg('g', { class: 'root' }, T);
    svg('circle', { cx: C.x, cy: C.y, r: R0 - 4, class: 'rc' }, root);
    const img = svg('image', { x: C.x - 32, y: C.y - 22, width: 64, height: 40, preserveAspectRatio: 'xMidYMid meet' }, root);
    void drawing(sp, this.genome()).then((d) => { if (d && this.alive) img.setAttribute('href', d.url); });
    BRANCHES.forEach((br, b) => {
      // the branch's name and glyph past the rim
      const a = ang(b, 5) + 0.17, lr = RT(5) + 36, lx = C.x + Math.cos(a) * lr, ly = C.y + Math.sin(a) * lr;
      const lab = svg('g', { class: 'bl', transform: `translate(${lx.toFixed(1)} ${ly.toFixed(1)})`, style: `animation-delay:${(0.9 + b * 0.06).toFixed(2)}s` }, T);
      this.glyph(lab, br, 18);
      const tx = svg('text', { y: 22, class: 'bn' }, lab); tx.textContent = br;
      const nodes = SKILLS.filter((n) => n.branch === br).sort((p, q) => p.tier - q.tier);
      nodes.forEach((n) => {
        const p0 = pos(b, n.tier - 1), p1 = pos(b, n.tier), am = (ang(b, n.tier - 1) + ang(b, n.tier)) / 2 - 0.05, rm = ((n.tier > 1 ? RT(n.tier - 1) : R0) + RT(n.tier)) / 2;
        const cx = C.x + Math.cos(am) * rm, cy = C.y + Math.sin(am) * rm;
        const d = `M${p0.x.toFixed(1)} ${p0.y.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
        const seg = svg('path', { d, class: 'seg', pathLength: 1, style: `animation-delay:${(0.25 + n.tier * 0.13 + b * 0.04).toFixed(2)}s` }, T);
        this.segs.set(n.id, seg);
      });
      nodes.forEach((n) => {
        const p = pos(b, n.tier);
        const g = svg('g', { class: 'nd', transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})` }, T);
        const inner = svg('g', { class: 'in', style: `animation-delay:${(0.38 + n.tier * 0.13 + b * 0.04).toFixed(2)}s` }, g);
        svg('circle', { r: 26, class: 'halo' }, inner); svg('circle', { r: 17, class: 'disc' }, inner);
        this.glyph(inner, ICON[n.id] ?? n.id, 19);
        svg('circle', { r: 5, cx: 13, cy: -13, class: 'badge' }, inner);
        g.addEventListener('mouseenter', () => { this.hover = n; this.showCard(); });
        g.addEventListener('mouseleave', () => { this.hover = null; this.showCard(); });
        g.addEventListener('click', () => { this.sel = n; this.hover = null; this.showCard(); this.paint(); });
        this.nodes.set(n.id, g);
      });
    });
    // ---- the card
    const card = (this.card = el('div', 'plate card', S));
    const view = el('div', 'view', card);
    this.tt = new Turntable(view, 'x-turn'); this.tt.zoom = st.z; this.tt.pitch = 0.18; this.tt.room = 0.98;
    this.ring = el('div', 'pring', view, '<i></i><span class="x-sc"></span>');
    this.tt.onFrame = () => this.partRing();
    this.info = el('div', 'info', card);
    // ---- the field assignments
    const q = el('div', 'quests', S);
    el('div', 'h', q, '<span class="x-sc">Field assignments</span><i class="rule"></i>');
    this.qList = el('div', 'ql', q);
    st.onFit = () => { this.tt.zoom = st.z; };
    // Esc and Tab close it from the title (in a run the game's own keys do)
    const kd = (e: KeyboardEvent) => { if ((e.key === 'Escape' || e.key === 'Tab') && !live.game) { e.preventDefault(); this.close(); } };
    addEventListener('keydown', kd); this.offs.push(() => removeEventListener('keydown', kd));
    this.sel = this.firstOpen();
    this.paint(); this.showCard(); this.drawQuests();
  }
  private glyph(parent: SVGElement, name: string, s: number) {
    const t = document.createElement('template'); t.innerHTML = `<svg>${ico(name, 'g')}</svg>`;
    const g = t.content.firstElementChild!.firstElementChild as SVGSVGElement;
    g.setAttribute('x', String(-s / 2)); g.setAttribute('y', String(-s / 2)); g.setAttribute('width', String(s)); g.setAttribute('height', String(s));
    parent.appendChild(g);
  }
  private owned() { return this.meta.nodes[this.sp] ?? []; }
  private genome(extra: string[] = []) { return applySkills(this.base ?? baseGenome(this.sp, 7), [...this.owned(), ...extra]); }
  private firstOpen(): SkillNode {
    return SKILLS.find((n) => canBuy(n, this.meta, this.sp) === null) ?? SKILLS.find((n) => !this.owned().includes(n.id)) ?? SKILLS[0];
  }
  /** every node and branch in its state */
  private paint() {
    const have = this.owned();
    for (const n of SKILLS) {
      const g = this.nodes.get(n.id)!, why = canBuy(n, this.meta, this.sp), own = have.includes(n.id);
      const prevOwn = n.tier === 1 || have.includes(SKILLS.find((s) => s.branch === n.branch && s.tier === n.tier - 1)!.id);
      g.setAttribute('class', `nd ${own ? 'own' : why === null ? 'open' : !prevOwn ? 'lock' : why.startsWith('quest') ? 'quest' : 'poor'}${this.sel === n ? ' sel' : ''}`);
      this.segs.get(n.id)!.classList.toggle('own', own);
    }
  }
  /** the card: the node under the pointer, else the one chosen */
  private showCard() {
    const n = this.hover ?? this.sel; if (!n) return;
    const have = this.owned(), own = have.includes(n.id), why = canBuy(n, this.meta, this.sp);
    const key = `${n.id}|${own}|${why}|${this.meta.ep}`;
    if (key === this.shownKey) return;
    const changed = !this.shownKey.startsWith(n.id + '|');
    this.shownKey = key;
    const before = this.genome(), after = own ? before : this.genome([n.id]);
    const was = own ? applySkills(this.base ?? baseGenome(this.sp, 7), have.filter((x) => x !== n.id)) : before;
    if (changed) void this.tt.show(this.sp, after, 0.62);
    // what moves
    const rows: string[] = [];
    for (const [k, v] of Object.entries(n.fx)) {
      if (k.startsWith('part_')) {
        const nmPart = PART_NAME[k]?.[0] ?? k.slice(5), a = Number(was[k] ?? 0), b = Number(after[k] ?? 0);
        rows.push(`<div class="fx part">${ico(k, 'x-ico', nmPart)}<span class="x-sc">${nmPart}</span><span class="trk"><i class="a" style="width:${(clamp(a) * 100).toFixed(0)}%"></i><i class="b" style="left:${(clamp(a) * 100).toFixed(0)}%;width:${(clamp(b - a) * 100).toFixed(0)}%"></i></span><em>grows</em></div>`);
      } else if ((TRAITS as readonly string[]).includes(k)) {
        const a = tr(was, k as Trait), b = tr(after, k as Trait), d = Math.round((b - a) * 100);
        rows.push(`<div class="fx${v < 0 ? ' neg' : ''}"><span class="x-sc">${TRAIT_NAME[k as Trait]}</span><span class="trk"><b class="m0" style="left:${(a * 100).toFixed(1)}%"></b><i class="dl" style="left:${(Math.min(a, b) * 100).toFixed(1)}%;width:${(Math.abs(b - a) * 100).toFixed(1)}%"></i><b class="m1" style="left:${(b * 100).toFixed(1)}%"></b></span><em class="x-num">${d >= 0 ? '+' : '−'}${Math.abs(d)}</em></div>`);
      } else if (FLAG[k]) rows.push(`<div class="fx flag">${ico('seal')}<i>${FLAG[k]}</i></div>`);
    }
    const q = n.quest ? QUESTS.find((x) => x.id === n.quest) : null, qDone = q && (this.meta.quests[this.sp] ?? []).includes(q.id);
    const prev = SKILLS.find((s) => s.branch === n.branch && s.tier === n.tier - 1);
    const needs = [
      prev ? `<span class="${have.includes(prev.id) ? 'ok' : ''}">${ico(ICON[prev.id] ?? prev.id)}<i>${prev.name}</i></span>` : '',
      q ? `<span class="${qDone ? 'ok' : 'q'}">${ico('seal')}<i>${q.name}</i></span>` : '',
    ].filter(Boolean).join('');
    this.info.innerHTML = `<div class="pn"><span class="x-sc">${n.branch}</span><span class="x-num">${roman(n.tier)}</span><i class="rule"></i><span class="cost">${ico('ep')}<b class="x-num">${n.cost}</b></span></div>
      <h3 class="x-sc">${n.name}</h3><p>${n.text}</p><div class="fxs">${rows.join('')}</div>
      <div class="ft">${needs ? `<div class="needs">${needs}</div>` : '<div class="needs"></div>'}</div>`;
    const ft = this.info.querySelector('.ft')!;
    if (own) el('div', 'stamp x-sc', ft, 'Inherited');
    else {
      const b = el('button', 'x-btn primary evolve', ft, `<span>Evolve</span>`) as HTMLButtonElement;
      b.disabled = why !== null;
      if (why !== null) el('div', 'why', ft, why.startsWith('quest') ? 'complete the assignment' : why.startsWith('needs') ? 'evolve the one before' : 'not enough evolution');
      b.onclick = () => this.buy(n);
    }
    const part = Object.keys(n.fx).find((k) => k.startsWith('part_'));
    this.ring.dataset.part = part ?? '';
    this.ring.querySelector('span')!.textContent = part ? (PART_NAME[part]?.[0] ?? '') : '';
    this.card.classList.toggle('owned', own);
    if (changed) { this.card.classList.remove('swap'); void this.card.offsetWidth; this.card.classList.add('swap'); }
  }
  /** evolving: the EP spent, the node inked in, its branch redrawn, the card stamped, the turntable grown */
  private buy(n: SkillNode) {
    if (canBuy(n, this.meta, this.sp) !== null) return;
    const m = this.meta, from = m.ep;
    m.ep -= n.cost; (m.nodes[this.sp] ??= []).push(n.id); saveMeta(m);
    countUp(this.epNum, m.ep, 700, undefined, from);
    const g = this.nodes.get(n.id)!, seg = this.segs.get(n.id)!;
    g.classList.remove('unlock'); void (g as unknown as HTMLElement).getBoundingClientRect(); g.classList.add('unlock');
    seg.classList.remove('redraw'); void seg.getBoundingClientRect(); seg.classList.add('redraw');
    this.sel = n; this.shownKey = '';
    this.paint(); g.classList.add('unlock'); this.showCard();
    this.card.querySelector('.stamp')?.classList.add('slam');
    this.drawQuests();
  }
  /** a ring on the part the node grows, following the turn */
  private partRing() {
    const part = this.ring.dataset.part;
    if (!part) { this.ring.style.opacity = '0'; return; }
    const c = this.tt.callouts([part])[0];
    if (!c) { this.ring.style.opacity = '0'; return; }
    this.ring.style.opacity = (0.3 + 0.7 * c.front).toFixed(2);
    this.ring.style.transform = `translate(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px)`;
  }
  private drawQuests() {
    const done = this.meta.quests[this.sp] ?? [], f = live.game?.facts ?? null;
    const gate = new Set(SKILLS.filter((s) => s.quest && !this.owned().includes(s.id)).map((s) => s.quest!));
    this.qList.innerHTML = [...QUESTS].sort((a, b) => Number(done.includes(a.id)) - Number(done.includes(b.id)) || Number(gate.has(b.id)) - Number(gate.has(a.id))).map((q) => {
      const ok = done.includes(q.id), pr = ok ? null : progress(q.id, f);
      return `<div class="q${ok ? ' done' : ''}${gate.has(q.id) && !ok ? ' gate' : ''}" title="${q.text}">${ico('seal')}<i>${q.name}</i>`
        + `<span class="pr">${pr ? `<span class="bar"><b style="width:${(pr.k * 100).toFixed(0)}%"></b></span>${pr.txt ? `<span class="x-num">${pr.txt}</span>` : ''}` : ''}</span>`
        + `<span class="ep">${ico('ep')}<b class="x-num">${q.ep}</b></span></div>`;
    }).join('');
  }
  dispose() { this.alive = false; for (const f of this.offs) f(); this.tt.dispose(); this.stage.dispose(); }
}
