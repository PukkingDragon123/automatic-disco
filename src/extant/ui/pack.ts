// The group as portrait medallions (DESIGN.md 8): each member's ink head in a ring, its health as the outer arc, its
// mood toward you (the bond) as the inner arc, what it is doing as a seal (the order you gave, else what it chose),
// eggs in the nest beside them. The order keys sit underneath as engraved numerals until they are learned.
import type { Game } from '../game/play';
import type { Creature } from '../game/creature';
import { baseGenome } from '../sim/genome';
import { ico, el } from './ink';
import { drawing, type Drawing } from './specimen';
import { learned } from './prefs';

const ORDERS: [string, string, string][] = [['1', 'follow', 'follow'], ['2', 'hold', 'hold'], ['3', 'hunt', 'hunt'], ['4', 'scatter', 'scatter']];
const DOING: Record<string, string> = { graze: 'graze', browse: 'graze', eat: 'eat', scavenge: 'eat', drink: 'drink', sleep: 'sleep', flee: 'flee', chase: 'hunt', stalk: 'hunt', court: 'court', guard: 'guard', hold: 'hold', follow: 'follow', challenge: 'threat', posture: 'threat', leave: 'flee' };
const R1 = 20.5, R2 = 23.5, C = 2 * Math.PI;
const art = new Map<string, Drawing | null>();

interface Med { c: Creature; root: HTMLElement; hp: SVGCircleElement; bond: SVGCircleElement; img: SVGImageElement; seal: HTMLElement; doing: string; sp: string }
export class Pack {
  readonly root: HTMLElement;
  private list: HTMLElement; private more: HTMLElement; private eggs: HTMLElement; private keys: HTMLElement;
  private meds = new Map<Creature, Med>();
  constructor(parent: HTMLElement) {
    const r = (this.root = el('div', 'x-pack', parent));
    this.list = el('div', 'meds', r);
    this.more = el('div', 'more x-num', r);
    this.eggs = el('div', 'eggs', r);
    this.keys = el('div', 'x-orders', r);
    for (const [k, icon, t] of ORDERS) el('span', '', this.keys, `<b class="x-key">${k}</b>${ico(icon)}<em>${t}</em>`).dataset.k = k;
  }
  update(G: Game) {
    const grp = G.creatures.filter((c) => c.group === 1 && !c.dead && !c.isPlayer);
    const eggs = G.brood.nests.reduce((s, n) => s + n.eggs.length, 0);
    this.root.classList.toggle('none', !grp.length && !eggs);
    const shown = grp.slice(0, 10);
    for (const [c, m] of this.meds) if (!shown.includes(c)) { m.root.remove(); this.meds.delete(c); }
    shown.forEach((c, i) => {
      let m = this.meds.get(c);
      if (!m) m = this.add(c);
      if (this.list.children[i] !== m.root) this.list.insertBefore(m.root, this.list.children[i] ?? null);
      const hp = Math.max(0, c.vit.health) / 100, bond = Math.max(0, c.bond) / 100;
      m.hp.style.strokeDasharray = `${(hp * C * R2).toFixed(1)} ${(C * R2).toFixed(1)}`;
      m.bond.style.strokeDasharray = `${(bond * C * R1).toFixed(1)} ${(C * R1).toFixed(1)}`;
      m.root.classList.toggle('hurt', hp < 0.35); m.root.classList.toggle('sour', c.bond < 35);
      m.root.classList.toggle('sel', G.selected.has(c)); m.root.classList.toggle('young', !c.adult);
      const doing = c.order ? c.order.kind : DOING[c.mode] ?? '';
      if (doing !== m.doing) { m.doing = doing; m.seal.innerHTML = doing ? ico(doing === 'move' ? 'move' : doing) : ''; m.seal.classList.toggle('order', !!c.order); m.seal.title = doing; }
    });
    this.more.textContent = grp.length > shown.length ? `+${grp.length - shown.length}` : '';
    this.eggs.innerHTML = eggs ? `${ico('clutch')}<span class="x-num">${eggs}</span>` : '';
    for (const s of this.keys.children) (s as HTMLElement).classList.toggle('learned', learned((s as HTMLElement).dataset.k!));
    this.keys.classList.toggle('none', !grp.length);
  }
  private add(c: Creature): Med {
    const root = el('div', 'x-med');
    root.innerHTML = `<svg viewBox="0 0 54 54"><defs><clipPath id="mc-${c.id}"><circle cx="27" cy="27" r="17"/></clipPath></defs>
      <circle cx="27" cy="27" r="17.6" class="disc"/><image class="por" clip-path="url(#mc-${c.id})" preserveAspectRatio="none"/>
      <text x="27" y="32" class="ini">${c.sp.name[0]}</text><circle cx="27" cy="27" r="17.6" class="rim"/>
      <circle cx="27" cy="27" r="${R1}" class="bond" transform="rotate(-90 27 27)"/><circle cx="27" cy="27" r="${R2}" class="hp" transform="rotate(-90 27 27)"/>
      <circle cx="27" cy="27" r="26" class="selr"/></svg><div class="seal"></div><div class="no x-num">${c.id.split('-')[1]}</div><i class="sex">${ico(c.sex === 'f' ? 'female' : 'male')}</i>`;
    const m: Med = { c, root, hp: root.querySelector('.hp')!, bond: root.querySelector('.bond')!, img: root.querySelector('.por')!, seal: root.querySelector('.seal')!, doing: '?', sp: c.sp.id };
    this.meds.set(c, m);
    const sp = c.sp.id, put = (d: Drawing | null) => {
      if (!d) return;
      // the head and neck fill the disc
      const head = d.anchors.head ?? [0.12, 0.3], W = 34 / 0.36, H = W / d.aspect;
      m.img.setAttribute('href', d.url); m.img.setAttribute('width', W.toFixed(1)); m.img.setAttribute('height', H.toFixed(1));
      m.img.setAttribute('x', (27 - head[0] * W - 4).toFixed(1)); m.img.setAttribute('y', (27 - head[1] * H + 3).toFixed(1));
      root.classList.add('drawn');
    };
    if (art.has(sp)) put(art.get(sp)!);
    else void drawing(sp, baseGenome(sp, 1)).then((d) => { art.set(sp, d); for (const x of this.meds.values()) if (x.sp === sp) put(d); });
    return m;
  }
  dispose() { this.root.remove(); }
}
