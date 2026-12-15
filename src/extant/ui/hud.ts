// The run's HUD (DESIGN.md 16): who you are and how long you have, the body's needs, the stomach and bowel, the
// establishment checklist, the group, what the space in front offers, toasts, the tug and grapple meters, the call
// radial, the drag box, the pause menu and the fade at death. It only reads the Game; the menu's actions are hooks.
import type { Game, Hud as HudI } from '../game/play';
import { FOOD } from '../sim/stomach';
import { CALLS } from '../game/calls';

const el = (tag: string, cls = '', parent?: HTMLElement, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; parent?.appendChild(e); return e; };
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
export interface HudHooks { skills(open: boolean): void; endLife(): void; title(): void }

export class Hud implements HudI {
  readonly root: HTMLElement;
  private who: HTMLElement; private name: HTMLElement; private sub: HTMLElement; private life: HTMLElement; private time: HTMLElement;
  private bars: Record<string, { row: HTMLElement; fill: HTMLElement; val: HTMLElement }> = {};
  private chips: HTMLElement; private stom: HTMLElement; private gutRow: HTMLElement; private bowel: HTMLElement;
  private estab: HTMLElement; private pack: HTMLElement; private prompt: HTMLElement; private toasts: HTMLElement;
  private meter: HTMLElement; private radial: HTMLElement; private box: HTMLElement; private hurt: HTMLElement; private fade: HTMLElement;
  private pause: HTMLElement | null = null;
  private n = 0; private lastToasts = ''; private skillsOn = false;
  constructor(readonly G: Game, parent: HTMLElement, readonly hooks: HudHooks) {
    const r = (this.root = el('div', 'ex-hud', parent));
    this.hurt = el('div', 'ex-hurt', r);
    // who: species, individual, life, the clock
    this.who = el('div', 'ex-panel ex-who', r);
    this.name = el('h2', '', this.who); this.sub = el('div', 'sub', this.who);
    this.life = el('div', 'ex-life', this.who, '<i></i><b style="left:8%"></b><b style="left:25%"></b><b style="left:40%"></b><b style="left:85%"></b>');
    this.time = el('div', 'ex-time', this.who);
    // the body
    const v = el('div', 'ex-panel ex-vitals', r);
    el('div', 'ex-cap', v, 'Body');
    for (const [k, label, col] of [['energy', 'Food', 'var(--ex-food)'], ['hydration', 'Water', 'var(--ex-water)'], ['stamina', 'Stamina', 'var(--ex-bone)'], ['rest', 'Rest', 'var(--ex-rest)'], ['health', 'Health', 'var(--ex-life)'], ['blood', 'Blood', 'var(--ex-blood)']] as const) {
      const row = el('div', 'ex-bar', v); el('span', 'ex-cap', row, label);
      const t = el('div', 't', row), fill = el('i', '', t); fill.style.background = col;
      this.bars[k] = { row, fill, val: el('span', 'v', row) };
    }
    this.chips = el('div', 'ex-chips', v);
    // the gut
    const g = el('div', 'ex-panel ex-gut', r);
    el('div', 'ex-cap', g, 'Stomach');
    this.stom = el('div', 'stom', g);
    this.gutRow = el('div', 'row', g);
    el('div', 'ex-cap', g, 'Bowel').style.marginTop = '8px';
    const bw = el('div', 'ex-bar', g); bw.style.gridTemplateColumns = '1fr 34px';
    const bt = el('div', 't', bw); this.bowel = el('i', '', bt); this.bowel.style.background = '#7a6a48';
    this.bars.bowel = { row: bw, fill: this.bowel, val: el('span', 'v', bw) };
    // establishment, the group
    this.estab = el('div', 'ex-panel ex-estab', r);
    this.pack = el('div', 'ex-panel ex-pack', r);
    this.prompt = el('div', 'ex-panel ex-prompt', r);
    this.toasts = el('div', 'ex-toasts', r);
    this.meter = el('div', 'ex-panel ex-meter', r); this.meter.style.display = 'none';
    this.radial = el('div', 'ex-radial', r); this.radial.style.display = 'none';
    el('div', 'hub', this.radial);
    CALLS.forEach((c, i) => { const a = (i / 6) * Math.PI * 2, s = el('div', 'ex-panel s', this.radial, `${c.name}<small>${c.text}</small>`); s.style.left = Math.sin(a) * 96 + 'px'; s.style.top = -Math.cos(a) * 82 + 'px'; });
    this.box = el('div', 'ex-box', r); this.box.style.display = 'none';
    el('div', 'ex-keys', r, '<kbd>WASD</kbd> move <kbd>Shift</kbd> run <kbd>Ctrl</kbd>/<kbd>Z</kbd> sneak <kbd>Space</kbd> dodge<br><kbd>LMB</kbd> bite <kbd>E</kbd> eat <kbd>F</kbd> drink <kbd>P</kbd> scat <kbd>L</kbd> lie / den <kbd>G</kbd> groom<br><kbd>C</kbd> calls <kbd>V</kbd> senses <kbd>1-4</kbd> orders <kbd>Wheel</kbd> zoom <kbd>Tab</kbd> evolution <kbd>Esc</kbd> pause');
    this.fade = el('div', 'ex-fade', r);
  }
  update(dt: number) {
    void dt;
    const G = this.G, P = G.player;
    this.n++;
    if (G.skills !== this.skillsOn) { this.skillsOn = G.skills; this.hooks.skills(G.skills); }
    if (!P) return;
    // every frame: what follows the hand
    this.drawRadial(); this.drawBox(); this.drawMeter();
    if (this.n % 4) return;
    const v = P.vit, sp = P.sp;
    this.name.textContent = `${sp.name} ${P.id.split('-')[1]}`;
    this.sub.textContent = `${P.sex === 'f' ? 'Female' : 'Male'} · ${P.stage} · generation ${P.g.gen ?? 1} · ${Math.round(P.mass)} kg`;
    (this.life.firstChild as HTMLElement).style.width = `${Math.min(100, P.age * 100).toFixed(1)}%`;
    const left = Math.max(0, (1 - P.age) * sp.lifeMin);
    this.time.innerHTML = `<span>${G.clock.clock()} · ${G.clock.night ? 'night' : 'day'}</span><span>${G.clock.season} season</span><span>${left.toFixed(0)} min of life</span>`;
    const set = (k: string, x: number, txt?: string, warn = false) => { const b = this.bars[k]; b.fill.style.width = `${Math.max(0, Math.min(100, x)).toFixed(1)}%`; b.val.textContent = txt ?? String(Math.round(x)); b.row.classList.toggle('warn', warn); };
    set('energy', v.energy, v.fat > 1 ? `${Math.round(v.energy)}+` : undefined, v.warn.hunger);
    set('hydration', v.hydration, undefined, v.warn.thirst);
    set('stamina', v.stamina);
    set('rest', 100 - v.fatigue, undefined, v.warn.tired);
    set('health', v.health, undefined, v.health < 35);
    set('blood', v.blood, undefined, v.warn.bleed);
    set('bowel', P.st.bowelFill * 100, `${Math.round(P.st.bowelFill * 100)}%`, P.st.bowelFill > 0.85);
    // status chips
    const chips: [string, boolean][] = [];
    if (v.bleeding > 0.02) chips.push([`bleeding ${v.wounds.filter((w) => w.bleed > 0.01).map((w) => w.region).join(', ')}`, true]);
    for (const b of v.broken) chips.push([`broken ${b}`, true]);
    if (v.warn.cold) chips.push(['cold', true]); if (v.warn.hot) chips.push(['overheating', true]);
    if (v.warn.sick || v.illness > 20) chips.push(['sick', true]); if (v.toxin > 30) chips.push(['poisoned', true]);
    if (v.warn.drown) chips.push(['drowning', true]);
    if (P.sleeping) chips.push(['asleep', false]); else if (G.lying) chips.push(['lying down', false]);
    if (P.gait === 'sneak') chips.push(['sneaking', false]); if (P.gait === 'swim') chips.push(['swimming', false]);
    if (v.fat > 5) chips.push([`fat ${Math.round(v.fat)}`, false]);
    const ch = chips.map(([t, bad]) => `<span class="ex-chip${bad ? ' bad' : ''}">${t}</span>`).join('');
    if (this.chips.innerHTML !== ch) this.chips.innerHTML = ch;
    // the stomach: what is in it, how far digested, against its capacity
    const st = P.st, cap = st.cap, scale = Math.max(cap * 1.15, st.load);
    let sh = '';
    const by: Record<string, number> = {};
    for (const p of st.pieces) { const m = p.mass * (1 - p.digested); if (m <= 0.001) continue; by[p.kind] = (by[p.kind] ?? 0) + m; sh += `<i style="width:${(m / scale * 100).toFixed(2)}%;background:${hex(FOOD[p.kind].col)}" title="${p.kind}"></i>`; }
    sh += `<span class="cap" style="left:${(cap / scale * 100).toFixed(1)}%"></span>`;
    this.stom.innerHTML = sh;
    const kinds = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, m]) => `${k} ${m < 1 ? m.toFixed(2) : m.toFixed(1)} kg`).join(' · ');
    this.gutRow.innerHTML = `<span>${kinds || 'empty'}</span><span class="ex-num">${Math.round(st.fill * 100)}%</span>`;
    // establishment
    const E = G.estab, ep = G.meta.ep;
    this.estab.innerHTML = `<div class="ex-cap">Establish the species</div>
      <div class="li${E.alive >= 12 ? ' ok' : ''}"><span>Alive</span><span>${E.alive} / 12</span></div>
      <div class="li${E.gens >= 2 ? ' ok' : ''}"><span>Generations</span><span>${E.gens} / 2</span></div>
      <div class="li${E.den ? ' ok' : ''}"><span>Den or nest</span><span>${E.den ? 'claimed' : '—'}</span></div>
      <div class="li${E.food >= 0.45 ? ' ok' : ''}"><span>Food security</span><span>${Math.round(E.food * 100)}%</span></div>
      ${E.ok ? '<div class="stamp">ESTABLISHED</div>' : ''}
      <div class="li" style="margin-top:8px"><span>Evolution points</span><span>${ep} EP</span></div>`;
    // the group
    const grp = G.creatures.filter((c) => c.group === 1 && !c.dead && !c.isPlayer);
    const eggs = G.brood.nests.reduce((s, n) => s + n.eggs.length, 0);
    if (!grp.length && !eggs) this.pack.style.display = 'none';
    else {
      this.pack.style.display = '';
      let h = `<div class="ex-cap">Group · ${grp.length}${eggs ? ` · ${eggs} eggs` : ''}</div>`;
      for (const c of grp.slice(0, 12)) h += `<div class="m${G.selected.has(c) ? ' sel' : ''}"><span>${c.sp.id !== sp.id ? c.sp.name : ''}${c.id.split('-')[1]} <span style="color:var(--ex-faint)">${c.sex} ${c.stage}${c.order ? ' · ' + c.order.kind : ''}</span></span><span class="t"><i style="width:${Math.max(0, c.vit.health)}%"></i></span><span class="b" title="bond">${Math.round(c.bond)}</span></div>`;
      if (grp.length > 12) h += `<div class="keys">+${grp.length - 12} more</div>`;
      h += `<div class="keys">1 follow · 2 hold · 3 hunt · 4 scatter${G.tactical ? ' · drag to select, right-click to order' : ' · zoom out for tactics'}</div>`;
      this.pack.innerHTML = h;
    }
    this.prompt.textContent = G.over ? '' : G.prompt;
    const tt = G.toasts.map((t) => t.msg).join('|');
    if (tt !== this.lastToasts) { this.lastToasts = tt; this.toasts.innerHTML = G.toasts.map((t) => `<div class="ex-panel ex-toast">${t.msg}</div>`).join(''); }
    this.hurt.style.opacity = String(Math.max(v.bleeding > 0.05 ? 0.5 : 0, v.health < 40 ? (40 - v.health) / 40 : 0, v.blood < 70 ? (70 - v.blood) / 50 : 0));
    // the end
    if (G.over) { this.fade.style.opacity = '1'; this.fade.innerHTML = `<h1>${sp.name} ${P.id.split('-')[1]} is dead</h1><p>${G.over.cause}. A hundred years go by…</p>`; }
    this.drawPause();
  }
  private drawRadial() {
    const R = this.G.radial;
    if (!R) { this.radial.style.display = 'none'; return; }
    this.radial.style.display = ''; this.radial.style.left = R.x + 'px'; this.radial.style.top = R.y + 'px';
    const s = this.radial.querySelectorAll('.s');
    s.forEach((e, i) => e.classList.toggle('on', i === R.sel || (R.sel < 0 && i === 0)));
  }
  private drawBox() {
    const b = this.G.box;
    if (!b || (Math.abs(b.x1 - b.x0) < 4 && Math.abs(b.y1 - b.y0) < 4)) { this.box.style.display = 'none'; return; }
    Object.assign(this.box.style, { display: '', left: Math.min(b.x0, b.x1) + 'px', top: Math.min(b.y0, b.y1) + 'px', width: Math.abs(b.x1 - b.x0) + 'px', height: Math.abs(b.y1 - b.y0) + 'px' });
  }
  private drawMeter() {
    const G = this.G, P = G.player, t = G.feed.tug, g = G.combat.grapple;
    if (g && P && (g.a === P || g.b === P)) {
      const mine = g.a === P;
      this.meter.style.display = '';
      this.meter.innerHTML = `<div class="ex-cap">${mine ? 'Holding — it struggles free at the mark' : 'Held — break free at the mark'}</div><div class="t"><i style="width:${(g.s * 100).toFixed(1)}%;background:${mine ? 'var(--ex-blood)' : 'var(--ex-life)'}"></i><b style="left:100%"></b></div>`;
    } else if (t && t.grip) {
      this.meter.style.display = '';
      this.meter.innerHTML = `<div class="ex-cap">Tug — pull back to tear</div><div class="t"><i style="width:${Math.min(100, t.tension * 100).toFixed(1)}%"></i><b style="left:calc(100% - 2px)"></b></div>`;
    } else this.meter.style.display = 'none';
  }
  private drawPause() {
    const G = this.G;
    if (G.paused && !this.pause) {
      this.pause = el('div', 'ex-pause', this.root);
      const b = el('div', 'ex-panel box', this.pause, '<h2>Paused</h2>');
      const btn = (t: string, f: () => void, cls = '') => { const x = el('button', cls, b, t) as HTMLButtonElement; x.onclick = f; };
      btn('Resume', () => { G.paused = false; }, 'primary');
      btn('Evolution (skills, quests)', () => { G.paused = false; G.skills = true; });
      btn('End this life (go to CENTURY)', () => { G.paused = false; this.hooks.endLife(); });
      btn('Leave to the title', () => this.hooks.title());
    } else if (!G.paused && this.pause) { this.pause.remove(); this.pause = null; }
  }
  dispose() { this.root.remove(); }
}
