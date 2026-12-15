// The body's instruments (DESIGN.md 4): a rose of the five needs (health, food, water, rest, stamina; each petal's
// reach is how much is left, a dotted frame the whole, a tick the line where it starts to hurt, the fat reserve as a
// band outside the food petal), the states as glyphs, and the wound chart: the animal drawn in ink with every wound
// marked at its region (bleeding drips, infection rings in ochre, a break as a zigzag) beside the vial of blood with
// its harm and bleed-out marks.
import type { Creature } from '../game/creature';
import { svg, ico, damp, clamp } from './ink';
import { drawing, type Drawing } from './specimen';

const CX = 80, CY = 80, RI = 9, RM = 56;
const PET: { k: string; icon: string; col: string; warn: number }[] = [
  { k: 'health', icon: 'health', col: '#9aa86c', warn: 0.35 },
  { k: 'food', icon: 'food', col: '#c39552', warn: 0.22 },
  { k: 'water', icon: 'water', col: '#86a3b3', warn: 0.25 },
  { k: 'rest', icon: 'rest', col: '#9b95bb', warn: 0.2 },
  { k: 'stamina', icon: 'stamina', col: '#ddd3ba', warn: 0.12 },
];
const SPAN = (Math.PI * 2) / PET.length;
const pol = (a: number, r: number) => [CX + Math.sin(a) * r, CY - Math.cos(a) * r];
/** a petal pointing up from the hub, len long: its width holds while it shortens (no area trick), so the eye reads length */
function petal(len: number, hw = 17) {
  const w = Math.min(hw, len * 0.62 + 2.5), a = -RI, b = -(RI + len), f = (n: number) => n.toFixed(2);
  return `M0 ${f(a)}C${f(w)} ${f(a - len * 0.2)} ${f(w * 1.04)} ${f(a - len * 0.72)} 0 ${f(b)}C${f(-w * 1.04)} ${f(a - len * 0.72)} ${f(-w)} ${f(a - len * 0.2)} 0 ${f(a)}Z`;
}
const arc = (a0: number, a1: number, r: number) => { const [x0, y0] = pol(a0, r), [x1, y1] = pol(a1, r); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };

export class Rose {
  readonly root: HTMLElement;
  private pet: { p: SVGPathElement; h: SVGPathElement; rib: SVGLineElement; ic: HTMLElement; v: number }[] = [];
  private fat: SVGPathElement; private states: HTMLElement; private stTxt = '';
  constructor(parent: HTMLElement) {
    const r = (this.root = document.createElement('div')); r.className = 'x-rose'; parent.appendChild(r);
    this.states = document.createElement('div'); this.states.className = 'x-states'; r.appendChild(this.states);
    const s = svg('svg', { viewBox: '0 0 160 160', class: 'x-rose-svg' }, r);
    const defs = svg('defs', {}, s), pat = svg('pattern', { id: 'x-rose-hatch', width: 2.6, height: 2.6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(38)' }, defs);
    svg('line', { x1: 0, y1: 0, x2: 0, y2: 2.6, class: 'hl' }, pat);
    svg('circle', { cx: CX, cy: CY, r: RM + 10, class: 'halo' }, s);
    // the bezel: a ring of fine ticks, every fifth longer
    let ticks = '';
    for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, r0 = RM + (i % 6 ? 7.5 : 5.5); const [x0, y0] = pol(a, r0), [x1, y1] = pol(a, RM + 9.5); ticks += `M${x0.toFixed(2)} ${y0.toFixed(2)}L${x1.toFixed(2)} ${y1.toFixed(2)}`; }
    svg('path', { d: ticks, class: 'bezel' }, s);
    PET.forEach((P, i) => {
      const a = i * SPAN, deg = (a * 180) / Math.PI;
      const g = svg('g', { transform: `translate(${CX} ${CY}) rotate(${deg.toFixed(2)})` }, s);
      svg('path', { d: petal(RM - RI), class: 'frame' }, g);
      const wr = RI + (RM - RI) * P.warn, ww = Math.min(17, (RM - RI) * P.warn * 0.62 + 2.5) * 0.9;
      svg('line', { x1: -ww, x2: ww, y1: -wr, y2: -wr, class: 'warn' }, g);
      const p = svg('path', { d: petal(RM - RI), class: 'petal', fill: P.col, stroke: P.col }, g);
      const h = svg('path', { d: petal(RM - RI), class: 'hatch' }, g);
      const rib = svg('line', { x1: 0, x2: 0, y1: -RI, y2: -RM, class: 'rib', stroke: P.col }, g);
      const [ix, iy] = pol(a, RM + 17);
      const ic = document.createElement('div'); ic.className = 'x-rose-ic'; ic.innerHTML = ico(P.icon);
      ic.style.left = `${(ix / 160) * 100}%`; ic.style.top = `${(iy / 160) * 100}%`; ic.style.color = P.col;
      r.appendChild(ic);
      this.pet.push({ p, h, rib, ic, v: 1 });
    });
    this.fat = svg('path', { class: 'fatband' }, s);
    svg('circle', { cx: CX, cy: CY, r: RI - 2.5, class: 'hub' }, s);
    svg('circle', { cx: CX, cy: CY, r: 1.5, class: 'hubdot' }, s);
  }
  update(P: Creature, G: { lying: boolean }, dt: number) {
    const v = P.vit;
    const want = [v.health / 100, v.energy / 100, v.hydration / 100, 1 - v.fatigue / 100, v.stamina / 100];
    this.pet.forEach((x, i) => {
      const nv = damp(x.v, clamp(want[i]), 6, dt);
      if (Math.abs(nv - x.v) > 0.0004 || !x.p.dataset.on) {
        x.v = nv; x.p.dataset.on = '1';
        const d = petal((RM - RI) * Math.max(0.03, x.v));
        x.p.setAttribute('d', d); x.h.setAttribute('d', d); x.rib.setAttribute('y2', (-(RI + (RM - RI) * Math.max(0.03, x.v)) + 2).toFixed(2));
      }
      const low = want[i] < PET[i].warn;
      x.p.classList.toggle('low', low); x.ic.classList.toggle('low', low);
    });
    // the fat reserve: a dotted arc beyond the food petal, its sweep the share of the 60-point store
    const f = clamp(v.fat / 60), a0 = SPAN - SPAN * 0.36, a1 = SPAN + SPAN * 0.36;
    this.fat.setAttribute('d', f > 0.01 ? arc(a0, a0 + (a1 - a0) * f, RM + 3) : '');
    // the states
    const st: [string, string, boolean][] = [];
    if (v.bleeding > 0.02) st.push(['bleed', 'bleeding', true]);
    if (v.broken.size) st.push(['broken', 'broken leg', true]);
    if (v.warn.cold) st.push(['cold', 'cold', true]); if (v.warn.hot) st.push(['hot', 'overheating', true]);
    if (v.warn.sick || v.illness > 20) st.push(['sick', 'sick', true]); if (v.toxin > 30) st.push(['toxin', 'poisoned', true]);
    if (v.warn.drown) st.push(['drown', 'drowning', true]);
    if (P.sleeping) st.push(['sleep', 'asleep', false]); else if (G.lying) st.push(['lie', 'lying down', false]);
    if (P.gait === 'sneak') st.push(['sneak', 'sneaking', false]); if (P.gait === 'swim') st.push(['swim', 'swimming', false]);
    const key = st.map((x) => x[0]).join();
    if (key !== this.stTxt) { this.stTxt = key; this.states.innerHTML = st.map(([ic, t, bad]) => `<span class="${bad ? 'bad' : ''}">${ico(ic)}<em>${t}</em></span>`).join(''); }
  }
  dispose() { this.root.remove(); }
}

// ------------------------------------------------------------------------------------------------ the wound chart
const REG_FALLBACK: Record<string, [number, number]> = { head: [0.12, 0.3], jaw: [0.06, 0.36], neck: [0.25, 0.38], torso: [0.48, 0.45], legFL: [0.36, 0.78], legFR: [0.38, 0.8], legHL: [0.56, 0.78], legHR: [0.58, 0.8], tail: [0.85, 0.42] };
export class Wounds {
  readonly root: HTMLElement;
  private s: SVGSVGElement; private img: SVGImageElement; private marks: SVGGElement; private vial: SVGRectElement; private dr: Drawing | null = null;
  private box = { x: 6, y: 6, w: 150, h: 72 }; private key = ''; private bloodK = 1; private sp = '';
  constructor(parent: HTMLElement) {
    const r = (this.root = document.createElement('div')); r.className = 'x-wounds'; parent.appendChild(r);
    const s = (this.s = svg('svg', { viewBox: '0 0 196 92', class: 'x-wounds-svg' }, r));
    this.img = svg('image', { x: 6, y: 6, width: 150, height: 72, preserveAspectRatio: 'xMidYMid meet', class: 'fig' }, s);
    this.marks = svg('g', { class: 'marks' }, s);
    // the vial
    const v = svg('g', { class: 'vial' }, s);
    svg('path', { d: 'M174 10v66a5 5 0 0 0 10 0V10', class: 'glass' }, v);
    svg('line', { x1: 172, x2: 186, y1: 10, y2: 10, class: 'lip' }, v);
    const clipId = 'x-vial-c';
    const cp = svg('clipPath', { id: clipId }, s); svg('path', { d: 'M175 10v66a4 4 0 0 0 8 0V10z' }, cp);
    this.vial = svg('rect', { x: 170, y: 12, width: 18, height: 70, class: 'blood', 'clip-path': `url(#${clipId})` }, v);
    for (const [f, cls] of [[0.6, 'harm'], [0.35, 'death']] as const) { const y = 81 - 70 * f; svg('line', { x1: 168, x2: 174, y1: y, y2: y, class: cls }, v); }
    const dg = document.createElement('div'); dg.className = 'x-vial-ic'; dg.innerHTML = ico('blood'); r.appendChild(dg);
  }
  private place(name: string): [number, number] {
    const a = this.dr?.anchors[name] ?? REG_FALLBACK[name] ?? REG_FALLBACK.torso, b = this.box;
    // the image keeps its aspect inside the box: the drawn area
    const asp = this.dr ? this.dr.aspect : 2.1, w = Math.min(b.w, b.h * asp), h = w / asp, x0 = b.x + (b.w - w) / 2, y0 = b.y + (b.h - h) / 2;
    return [x0 + a[0] * w, y0 + a[1] * h];
  }
  update(P: Creature, dt: number) {
    if (P.sp.id !== this.sp) {
      this.sp = P.sp.id;
      void drawing(P.sp.id, P.g).then((d) => { if (!d || this.sp !== P.sp.id) return; this.dr = d; this.img.setAttribute('href', d.url); this.root.classList.add('drawn'); this.key = ''; });
    }
    const v = P.vit;
    this.bloodK = damp(this.bloodK, clamp(v.blood / 100), 4, dt);
    const h = 70 * this.bloodK;
    this.vial.setAttribute('y', (81 - h).toFixed(1)); this.vial.setAttribute('height', h.toFixed(1));
    this.root.classList.toggle('low', v.blood < 60);
    // the marks: rebuilt when the wounds change
    const key = v.wounds.map((w) => `${w.region}${w.bleed > 0.01 ? 'b' : ''}${w.infect > 0.3 ? 'i' : ''}${Math.round(w.size * 10)}`).join() + '|' + [...v.broken].join();
    if (key === this.key) return;
    this.key = key;
    let html = '';
    const n: Record<string, number> = {};
    for (const w of v.wounds) {
      const k = (n[w.region] = (n[w.region] ?? 0) + 1), [x, y] = this.place(w.region === 'body' ? 'torso' : w.region);
      const ox = x + (k - 1) * 5, s = Math.min(1.8, 0.7 + w.size * 2.2);
      html += `<g class="wound${w.bleed > 0.01 ? ' bleeding' : ''}${w.infect > 0.3 ? ' infected' : ''}" transform="translate(${ox.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})">`
        + `${w.infect > 0.3 ? '<circle r="6.5" class="inf"/>' : ''}<path d="M-3.5 -2.5 2 3M-1.5 -3.8 3.8 1.5M-4.6 -.4 -.2 4" class="cut"/>`
        + `${w.bleed > 0.01 ? `<circle class="drip" cx="0.5" cy="4" r="1.1" style="animation-duration:${(1.6 / Math.min(3, 0.5 + w.bleed * 6)).toFixed(2)}s"/><circle class="drip d2" cx="-1.5" cy="4" r=".8"/>` : ''}</g>`;
    }
    for (const b of v.broken) { const [x, y] = this.place(b); html += `<path class="break" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" d="M-5 -4l3 2-2 2 3 2-2 2 3 2"/>`; }
    this.marks.innerHTML = html;
  }
  dispose() { this.root.remove(); }
}
