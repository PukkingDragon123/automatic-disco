// The title over the living valley: pick a species and how to begin (founders or alone), carry on a lineage, open the
// evolution tree. The valley behind it is an attract-mode run (no player).
import { SPECIES, PLAYABLE } from '../sim/species';
import type { Meta } from '../sim/progress';

const el = (tag: string, cls = '', parent?: HTMLElement, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; parent?.appendChild(e); return e; };
export interface TitleHooks { start(sp: string, mode: 'pack' | 'solo', lineage: boolean): void; skills(sp: string): void }
const DIET = (d: { meat: number; plant: number; carrion: number }) => (d.meat > 0.7 && d.plant > 0.3 ? 'omnivore' : d.meat > 0.6 ? 'carnivore' : d.plant > 0.7 ? 'herbivore' : 'omnivore');

export class Title {
  readonly root: HTMLElement;
  sp: string; mode: 'pack' | 'solo' = 'pack';
  constructor(parent: HTMLElement, readonly meta: Meta, readonly hooks: TitleHooks) {
    this.sp = meta.lineage?.sp ?? 'rhakka';
    const r = (this.root = el('div', 'ex-title', parent));
    el('div', 'brand', r, '<h1>EXTANT</h1><p>One life is not enough. Found a species in Hollow River and make it last a hundred years.</p>');
    const cards = el('div', 'cards', r);
    for (const id of PLAYABLE) {
      const s = SPECIES[id], c = el('div', 'ex-panel ex-card', cards);
      c.dataset.sp = id;
      const lin = meta.lineage && meta.lineage.sp === id ? `<div class="lin">Your lineage lives: generation ${meta.lineage.gen}, year ${meta.lineage.year}</div>` : '';
      c.innerHTML = `<h3>${s.name}<em>${s.latin}</em></h3><p>${s.blurb}</p>
        <div class="stats"><span class="ex-cap">Mass<b>${s.mass >= 1000 ? (s.mass / 1000).toFixed(1) + ' t' : s.mass + ' kg'}</b></span><span class="ex-cap">Length<b>${s.length} m</b></span>
        <span class="ex-cap">Life<b>${s.lifeMin} min</b></span><span class="ex-cap">Diet<b>${DIET(s.diet)}</b></span><span class="ex-cap">Lives in<b>${({ pack: 'packs', herd: 'herds', colony: 'colonies', solo: 'alone' } as Record<string, string>)[s.social] ?? s.social}</b></span></div>${lin}`;
      c.onclick = () => { this.sp = id; this.sync(); };
    }
    const go = el('div', 'go', r);
    const seg = el('div', 'ex-seg', go);
    const bp = el('button', '', seg, 'Founders') as HTMLButtonElement, bs = el('button', '', seg, 'Alone') as HTMLButtonElement;
    bp.title = 'Start with 3-5 founders you lead (pack orders 1-4)'; bs.title = 'Start alone: find a mate in the wild';
    bp.onclick = () => { this.mode = 'pack'; this.sync(); }; bs.onclick = () => { this.mode = 'solo'; this.sync(); };
    const begin = el('button', 'primary', go, 'Begin') as HTMLButtonElement;
    begin.onclick = () => this.hooks.start(this.sp, this.mode, false);
    const cont = el('button', '', go, 'Continue lineage') as HTMLButtonElement;
    cont.onclick = () => this.hooks.start(this.sp, this.mode, true);
    const tree = el('button', '', go, 'Evolution') as HTMLButtonElement;
    tree.onclick = () => this.hooks.skills(this.sp);
    const m = el('div', 'meta', r);
    const hist = meta.history.slice(-3).reverse().map((h) => `${SPECIES[h.sp]?.name ?? h.sp} gen ${h.gen}: <b>${h.verdict}</b> (${Math.round(h.p * 100)}%)`).join('<br>');
    m.innerHTML = `<span class="ex-cap">Evolution points</span> <span class="ex-num" style="color:var(--ex-ochre)">${meta.ep} EP</span><br>${meta.runs} lives lived${hist ? '<br>' + hist : ''}`;
    this.sync = () => {
      r.querySelectorAll('.ex-card').forEach((c) => c.classList.toggle('on', (c as HTMLElement).dataset.sp === this.sp));
      bp.classList.toggle('on', this.mode === 'pack'); bs.classList.toggle('on', this.mode === 'solo');
      const has = !!meta.lineage && meta.lineage.sp === this.sp;
      cont.style.display = has ? '' : 'none';
      begin.textContent = has ? 'New lineage' : 'Begin';
      if (has) { cont.className = 'primary'; begin.className = ''; } else { begin.className = 'primary'; }
    };
    this.sync();
  }
  sync: () => void;
  dispose() { this.root.remove(); }
}
