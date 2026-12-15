// THE BUILDING DATA CARD (V7 "EMPIRE BUILDING": rich context on every building, like Dragon City's and Planet Zoo's
// building cards). A tall kit housing down the right of build mode that shows the building under the pointer in the
// catalogue, else the one carried or in hand, else the one selected on the map, else the last card picked:
//   its NAME, category and tier, the outlined model turning on a turntable in a sunk well, size, height, hull, how many
//   stand in the settlement and how much construction work it takes;
//   its full DESCRIPTION;
//   COST item by item with what the stores hold (red where short);
//   UPKEEP: power, workers, what it consumes per minute;
//   PRODUCTION & EFFECTS: its recipes with rates, extraction, storage, throughput, power made, reach;
//   REQUIREMENTS & UNLOCK: the ground it needs, whether it is unlocked and the skill-tree node / research that opens it;
//   a STATUS line saying what happens if you place it now, and the keys.
// With nothing to show it explains build mode and sums up the settlement.
// The ROOM tool and its fittings (DOOR, WINDOW, WALL PORT) are not buildings: their card says how to use them in four
// short steps, prices a 3 x 4 plank shed as the example, and lists the wall materials (unlocked, or what opens them).
import type { Factory } from '../../factory/factory';
import { FDEFS, footW, footD, type FKind } from '../../factory/defs';
import { ITEMS, itemIcon } from '../../factory/items';
import { catOf, workOf, toolOf, OPENING_OF, type BuildTool } from '../../logistics/catalog';
import { roomsOf } from '../../rooms/system';
import { quote, OPENINGS } from '../../rooms/shell';
import { outline, segments, maxSideFor, ROOM_RULES } from '../../rooms/grid';
import { SHELL_MATS, SHELL_MAT_IDS, BUILDERS } from '../../rooms/materials';
import { panel, section, para, kv, status, keyHint, meter, slot, bindTip, type Panel } from '../kit/panel';
import { recipesAt, perMin, type Recipe } from '../../factory/recipes';
import { costSlot, itemTip } from './catalog';
import { buildingStill as spinFrame, PIC_RES } from '../icons8/building'; // ICONS v8: pictures from the icon studio
import { bpIcon } from './bpicons';
import { bill, tierOf, ROMAN, catName, say, esc, fmt, builtOf, upkeep, effects, unlockPath, siteRule, itemName, recipeWords } from './info';

/** the turntable picture renders at its full 192 x 144 screen size (POLISH v8; it was 96 x 72 art px blown up 2x) */
const FRAMES = 36, PW = 192, PH = 144;
const TIER_WORD = ['', 'basic materials', 'refined materials', 'machine parts', 'assemblies', 'advanced parts'];
/** a recipe as kit slots: what goes in, an arrow, what comes out, then its time and rate; a tooltip in words */
function recipeRow(r: Recipe): HTMLDivElement {
  const row = document.createElement('div'); row.className = 'bd-rrow';
  const put = (id: string, n: number) => {
    const sl = slot(36, { tone: 'dark', hover: '', title: `${n} ${itemName(id)}` });
    const im = new Image(); im.src = itemIcon(id, 32); im.alt = ''; im.draggable = false;
    sl.set({ icon: im, count: n, state: 1 }); sl.el.tabIndex = -1; sl.el.classList.add('bd-rs');
    return sl.el;
  };
  for (const [id, n] of Object.entries(r.in)) if (ITEMS[id]) row.append(put(id, n ?? 0));
  const ar = document.createElement('img'); ar.className = 'bd-arrow'; ar.src = bpIcon('up'); ar.alt = 'makes'; row.append(ar);
  if (r.robot) { const rb = document.createElement('span'); rb.className = 'k7-t16 bd-rate'; rb.textContent = r.robot; row.append(rb); }
  else for (const [id, n] of Object.entries(r.out)) if (ITEMS[id]) row.append(put(id, n ?? 0));
  const out = Object.entries(r.out)[0];
  const rate = document.createElement('span'); rate.className = 'k7-t16 bd-rate';
  rate.textContent = `${r.t} s${out && !r.robot ? `  ·  ${fmt(perMin(r, out[1] ?? 0))}/min` : ''}`;
  row.append(rate);
  bindTip(row, () => ({ title: r.name.toUpperCase(), desc: say(recipeWords(r)) + '.', rows: [['Batch', r.t, 's'], ...(out && !r.robot ? [['Output', fmt(perMin(r, out[1] ?? 0)), 'per min'] as [string, string, string]] : [])], hint: [['INFO', 'switch recipes on its sheet']] }));
  return row;
}
const reels = new Map<FKind, (HTMLCanvasElement | null)[]>();

export class BuildDetail {
  readonly pan: Panel;
  readonly root: HTMLDivElement;
  private cv: HTMLCanvasElement; private g: CanvasRenderingContext2D;
  private top: HTMLDivElement; private bodyEl: HTMLDivElement;
  kind: FKind | null = null;
  private key = ''; private ang = 0; private cur = -1; private t = 0; private shotT = -1; private shown: FKind | null = null;
  isOpen = false;

  constructor(readonly f: Factory, readonly host: { inHand(): FKind | null; moving(): boolean; view(): 'normal' | 'blueprint' }) {
    const p = (this.pan = panel({ title: 'BUILDING DATA', tone: 'teal', seed: 29, serial: 'SPEC SHEET', lamps: ['green', 'amber', 'red'], glands: 1, knobs: 2, stencil: 'SETTLEMENT WORKS', cls: 'bd' }));
    this.root = p.el;
    p.body.innerHTML = `<div class="bd-top"></div><div class="bd-pic"><canvas width="${PW * PIC_RES}" height="${PH * PIC_RES}"></canvas></div><div class="bd-body"></div>`;
    this.top = p.body.querySelector('.bd-top')!; this.bodyEl = p.body.querySelector('.bd-body')!;
    this.cv = p.body.querySelector('canvas')!; this.g = this.cv.getContext('2d')!; this.g.imageSmoothingEnabled = false;
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    document.body.appendChild(this.root);
  }
  dispose() { this.pan.dispose(); }
  open() { this.isOpen = true; this.root.classList.remove('out'); void this.root.offsetWidth; this.root.classList.add('on'); this.key = ''; }
  close() { if (!this.isOpen) return; this.isOpen = false; this.root.classList.add('out'); this.root.classList.remove('on'); }

  /** show this building (null: the guide) */
  show(kind: FKind | null) { this.kind = kind && FDEFS[kind] ? kind : null; }

  update(dt: number) {
    if (!this.isOpen) return;
    this.t += dt;
    const k = this.kind;
    if (k !== this.shown) { this.shown = k; this.key = ''; this.cur = -1; this.root.classList.remove('flip'); void this.root.offsetWidth; this.root.classList.add('flip'); }
    // the content follows the stores and the counts (cheap key, rebuilt only on change)
    if (Math.floor(this.t * 3) !== Math.floor((this.t - dt) * 3) || !this.key) {
      const key = k ? this.keyOf(k) : `guide|${this.f.buildings.length}|${this.f.sites?.list.length ?? 0}|${this.host.view()}`;
      if (key !== this.key) { this.key = key; if (k) this.render(k); else this.guide(); }
    }
    // the turntable
    this.root.classList.toggle('nopic', !k);
    if (!k) return;
    this.ang += dt * 0.9;
    const i = ((Math.round((this.ang / (Math.PI * 2)) * FRAMES) % FRAMES) + FRAMES) % FRAMES;
    if (i === this.cur) return;
    let r = reels.get(k); if (!r) reels.set(k, (r = new Array(FRAMES).fill(null)));
    // a new frame of the turn is shot at most every 0.12 s (each is a small render and read-back); cached ones replay
    if (!r[i]) { if (this.t - this.shotT < 0.12) return; this.shotT = this.t; r[i] = spinFrame(k, PW, PH, (i / FRAMES) * Math.PI * 2); }
    const fr = r[i]; if (!fr) return;
    this.cur = i; this.g.clearRect(0, 0, this.cv.width, this.cv.height); this.g.drawImage(fr, 0, 0);
  }
  private keyOf(k: FKind) {
    const ls = bill(this.f, k), [n, s] = builtOf(this.f, k);
    const R = toolOf(k) ? roomsOf(this.f.g) : null, rm = R ? `${R.set.list.length},${R.set.list.filter((r) => r.done).length},${R.set.list.reduce((a, r) => a + r.openings.length, 0)},${R.matOk('brick')}` : '';
    return `${k}|${ls.map((l) => l.have).join(',')}|${n}|${s}|${unlockPath(this.f, k).ok}|${this.host.inHand() === k}|${this.host.moving()}|${rm}`;
  }

  // ------------------------------------------------------------------ a building
  private render(k: FKind) {
    const tool = toolOf(k);
    if (tool) { this.renderTool(k, tool); return; }
    const f = this.f, d = FDEFS[k], c = catOf(k), t = tierOf(k), [n, s] = builtOf(f, k), lines = bill(f, k), up = unlockPath(f, k);
    const short = lines.filter((l) => l.short), work = Math.round(workOf(d));
    this.pan.lamp(0, up.ok && !short.length); this.pan.lamp(1, up.ok && short.length > 0); this.pan.lamp(2, !up.ok);
    this.top.innerHTML = `<div class="bd-name k7-t32">${esc(d.name)}</div><div class="bd-sub k7-t16">${esc(catName(c))}  ·  TIER ${ROMAN[t]}  ·  ${TIER_WORD[t] ?? 'advanced parts'}</div>`;
    const B = this.bodyEl; B.innerHTML = '';
    const tipKv = (r: { el: HTMLElement }, title: string, desc: string) => { bindTip(r.el, () => ({ title, desc })); return r.el; };
    // the facts beside the picture
    const side = document.createElement('div'); side.className = 'bd-facts';
    side.append(
      tipKv(kv('Footprint', `${footW(d, 0)} x ${footD(d, 0)} m`), 'FOOTPRINT', `The ground it covers: ${footW(d, 0) * footD(d, 0)} cells of the 1 m grid. Turning it swaps width and depth.`),
      tipKv(kv('Height', `${fmt(d.h)} m`), 'HEIGHT', 'How tall it stands; tall buildings hide what is behind them in the normal view.'),
      tipKv(kv('Hull', `${d.hp} HP`), 'HULL', 'How much damage it takes before it is wrecked: storms, fire, raids and the wild.'),
      tipKv(kv('Built', n || s ? `${n}${s ? ` (+${s} site${s > 1 ? 's' : ''})` : ''}` : 'none yet', { color: n ? '#9fe08a' : undefined }), 'IN THE SETTLEMENT', `${n} standing, ${s} staked as construction sites.`),
      tipKv(kv('Build time', `${work} s`), 'BUILD TIME', `${work} seconds of work for one worker once every material is on site; two workers take half as long.`),
    );
    const pic = this.root.querySelector('.bd-pic') as HTMLElement;
    if (!pic.dataset.tip) { pic.dataset.tip = '1'; bindTip(pic, () => (this.kind ? { title: FDEFS[this.kind].name.toUpperCase(), sub: 'The model as it will stand, turning', desc: 'Every building is the real 3D model the settlement will raise; R turns it a quarter when you place it.' } : null)); }
    // what happens if it is placed now (kept high on the card, always in view)
    const st = !up.ok ? status(`${up.why}.`, 'bad')
      : this.host.inHand() === k ? status('In hand: click the map to stake the site; R or the wheel turns it; right-click puts it back.', 'busy')
        : short.length ? status(`Short of ${short.map((l) => `${l.need - l.have} ${l.name}`).join(', ')}: the site can still be staked; haulers wait for the rest.`, 'warn')
          : status('Ready: everything is in the stores. Click the card, or drag it onto the map.', 'ok');
    st.el.classList.add('bd-st');
    B.append(side, st.el, para(say(d.desc), { cls: 'bd-desc' }));
    // COST: each item in a kit slot, what the stores hold, a readout of how much of it is covered
    B.append(section('COST', `${lines.length} material${lines.length === 1 ? '' : 's'}  ·  in stores / needed`));
    if (!lines.length) B.append(para('Free: nothing to deliver; workers raise it straight away.', { dim: true }));
    for (const l of lines) {
      const row = document.createElement('div'); row.className = 'bd-crow';
      const txt = document.createElement('div'); txt.className = 'bd-ct';
      txt.innerHTML = `<span class="k7-t16 bd-cn">${esc(l.name)}</span><span class="k7-t16 bd-cv${l.short ? ' short' : ''}">${Math.min(99999, l.have)} / ${l.need}</span>`;
      const m = meter(l.short ? 'SHORT' : 'STOCK', Math.min(1, l.have / Math.max(1, l.need)), { w: 160, segs: 14, col: l.short ? 'red' : 'green', value: l.short ? `-${l.need - l.have}` : 'OK' });
      txt.append(m.el);
      row.append(costSlot(l, 42).el, txt);
      bindTip(txt, () => itemTip(l));
      B.append(row);
    }
    // UPKEEP: the power readout, the crew, what it eats
    B.append(section('UPKEEP', 'while it runs'));
    const pwr = meter('POWER', Math.min(1, Math.abs(d.power) / 60), { w: 160, segs: 14, col: d.power > 0 ? 'amber' : d.power < 0 ? 'green' : 'white', value: d.power ? `${d.power > 0 ? '' : '+'}${fmt(Math.abs(d.power))} MW` : '0 MW' });
    pwr.el.classList.add('bd-m'); bindTip(pwr.el, () => ({ title: 'POWER', desc: d.power > 0 ? `It draws ${fmt(d.power)} MW from its grid while it works; without it, it stops. Put a power pole within 7 m.` : d.power < 0 ? `It feeds ${fmt(-d.power)} MW into its grid.` : 'It needs no power.', rows: [['Scale', '0 .. 60 MW']] }));
    B.append(pwr.el);
    for (const [a, b] of upkeep(k)) if (a !== 'Hull' && a !== 'Power') B.append(tipKv(kv(a, b), a.toUpperCase(), a === 'Workers' ? 'An operator is a worker posted at the machine: it works faster with one. Assign workers on its blueprint sheet (INFO).' : 'What it takes in while it works, per minute, at full speed.'));
    // PRODUCTION & EFFECTS: recipes as slots (in -> out) with their rates, then the other effects in words
    const rs = d.station ? recipesAt(d.station) : [];
    B.append(section('PRODUCTION & EFFECTS', rs.length ? `${rs.length} recipe${rs.length === 1 ? '' : 's'}` : ''));
    for (const r of rs.slice(0, 3)) B.append(recipeRow(r));
    if (rs.length > 3) B.append(para(`+ ${rs.length - 3} more on its blueprint sheet (INFO).`, { dim: true, cls: 'bd-eff' }));
    for (const e of effects(k)) if (!d.station || !/ into /.test(e) && !/more recipe/.test(e)) B.append(para(e, { cls: 'bd-eff' }));
    // REQUIREMENTS & UNLOCK
    B.append(section('REQUIREMENTS & UNLOCK', up.ok ? 'unlocked' : 'locked'));
    B.append(para(`Ground: ${siteRule(k)}`, { cls: 'bd-eff' }));
    for (const l of up.lines) B.append(para(l, { dim: true, cls: 'bd-eff' }));
  }

  // ------------------------------------------------------------------ the ROOM tool and its fittings
  private renderTool(k: FKind, tool: BuildTool) {
    const f = this.f, d = FDEFS[k], up = unlockPath(f, k), R = roomsOf(f.g), inHand = this.host.inHand() === k;
    const tipKv = (r: { el: HTMLElement }, title: string, desc: string) => { bindTip(r.el, () => ({ title, desc })); return r.el; };
    const rooms = R?.set.list ?? [], done = rooms.filter((r) => r.done).length, rising = rooms.length - done;
    const side = document.createElement('div'); side.className = 'bd-facts';
    const B = this.bodyEl; B.innerHTML = '';
    this.pan.lamp(0, up.ok); this.pan.lamp(1, false); this.pan.lamp(2, !up.ok);
    if (tool === 'room') {
      const tier = (f.g as unknown as { path?: { tier?: number } }).path?.tier ?? 0, max = maxSideFor(/[?&]unlockall\b/.test(location.search) ? 5 : tier);
      this.top.innerHTML = `<div class="bd-name k7-t32">ROOM</div><div class="bd-sub k7-t16">${esc(catName(catOf(k)))}  ·  DRAW IT, WATCH IT RISE</div>`;
      side.append(
        tipKv(kv('Size', `${ROOM_RULES.minSide} x ${ROOM_RULES.minSide} to ${max} x ${max} m`), 'SIZE', 'Rooms are drawn on the 1 m grid. Bigger rooms open with the Colony Index (8 x 8 at CI 1, 12 x 12 at CI 3).'),
        tipKv(kv('Walls', `${ROOM_RULES.wallHeight} m high`), 'WALLS', 'Every wall metre is a footing, a frame and its cladding; the roof goes on last.'),
        tipKv(kv('Bill', '1 a wall metre'), 'BILL', 'One unit of the wall material per metre of wall, half a unit per square metre of roof. A door adds 2 units and an iron rod.'),
        tipKv(kv('Rooms', rooms.length ? `${done}${rising ? ` (+${rising} rising)` : ''}` : 'none yet', { color: done ? '#9fe08a' : undefined }), 'ROOMS', `${done} finished, ${rising} going up.`),
        tipKv(kv('Laying', `${fmt(BUILDERS.robot * SHELL_MATS.plank.sPerUnit)} s a unit`), 'LAYING', 'The pod\'s drones lay a plank in 1.5 s; a builder beast in 1 s. Brick, iron and concrete take longer.'),
      );
      const st = !up.ok ? status(`${up.why}.`, 'bad')
        : inHand ? status('In hand: drag an outline on the ground, then pick the walls. Right-click puts it back.', 'busy')
          : status('Click the card, then drag the walls out on the map.', 'ok');
      st.el.classList.add('bd-st');
      B.append(side, st.el);
      B.append(section('HOW IT GOES UP'));
      for (const l of ['1. Drag the outline on the grid.', '2. Pick the walls (what you have unlocked).', '3. The drones fly the material in. It rises stage by stage.', '4. Fit doors and windows. Machines go inside.']) B.append(para(l, { cls: 'bd-eff' }));
      // the worked example: a 3 x 4 plank shed with its door
      const o = outline({ x: 0, z: 0, w: 3, d: 4 }), door = segments(o).find((q) => q.nz > 0.5 && !q.corner0 && !q.corner1);
      const q = quote(o, 'plank', { openings: door ? [{ kind: 'door', seg: door.key }] : [] });
      const lines = Object.entries(q.cost).map(([id, v]) => { const need = Math.ceil(v - 1e-6), have = Math.floor(f.sites ? f.sites.avail(id) : f.count(id)); return { id, name: itemName(id), have, need, short: have < need }; });
      B.append(section('COST', 'a 3 x 4 plank shed  ·  in stores / needed'));
      for (const l of lines) {
        const row = document.createElement('div'); row.className = 'bd-crow';
        const txt = document.createElement('div'); txt.className = 'bd-ct';
        txt.innerHTML = `<span class="k7-t16 bd-cn">${esc(l.name)}</span><span class="k7-t16 bd-cv${l.short ? ' short' : ''}">${Math.min(99999, l.have)} / ${l.need}</span>`;
        txt.append(meter(l.short ? 'SHORT' : 'STOCK', Math.min(1, l.have / Math.max(1, l.need)), { w: 160, segs: 14, col: l.short ? 'red' : 'green', value: l.short ? `-${l.need - l.have}` : 'OK' }).el);
        row.append(costSlot(l, 42).el, txt);
        bindTip(txt, () => itemTip(l));
        B.append(row);
      }
      B.append(para(`About ${fmt(q.seconds.robot)} s of laying by the drones once it is all delivered.`, { dim: true, cls: 'bd-eff' }));
      // the wall materials
      B.append(section('WALLS', `${SHELL_MAT_IDS.filter((m) => !R || R.matOk(m)).length} of ${SHELL_MAT_IDS.length} unlocked`));
      for (const m of SHELL_MAT_IDS) {
        const M = SHELL_MATS[m], why = R?.matWhy(m) ?? null;
        B.append(tipKv(kv(M.name, why ? why.replace(/^Unlocks /, '') : `${M.hpPerM} HP/m · beauty +${M.beauty}`, { color: why ? '#8a8a7a' : '#c7e6ce' }), `${M.name.toUpperCase()} WALLS`, `From ${M.from}. ${M.hpPerM} HP per wall metre, insulation ${M.insulation}, beauty +${M.beauty}.${why ? ' ' + why + '.' : ''}`));
      }
      return;
    }
    // a fitting: a door, a window or a wall port
    const kind = OPENING_OF[tool], O = OPENINGS[kind];
    this.top.innerHTML = `<div class="bd-name k7-t32">${esc(d.name)}</div><div class="bd-sub k7-t16">${esc(catName(catOf(k)))}  ·  FITS A WALL METRE</div>`;
    const fitted = rooms.reduce((a, r) => a + r.openings.filter((o) => o.kind === kind).length, 0);
    const extra = Object.entries(O.extra).map(([id, n]) => ` + ${n} ${itemName(id)}`).join('');
    side.append(
      tipKv(kv('Fits', 'one wall metre'), 'FITS', 'It snaps to the wall metre under the pointer; not on a corner.'),
      tipKv(kv('Opening', `${fmt(O.h)} m high`), 'OPENING', O.y > 0 ? `Its sill is ${fmt(O.y)} m up the wall.` : 'It starts at the floor.'),
      tipKv(kv('Bill', `${O.units} of the wall${extra}`), 'BILL', `${O.units} unit${O.units > 1 ? 's' : ''} of the room's own wall material${extra ? ` and${extra.slice(2)}` : ''}.`),
      tipKv(kv('Fitted', fitted || 'none yet', { color: fitted ? '#9fe08a' : undefined }), 'FITTED', `${fitted} in the colony's rooms.`),
    );
    const st = !up.ok ? status(`${up.why}.`, 'bad')
      : !rooms.length ? status('Draw a room first: it fits on a room\'s wall.', 'warn')
        : inHand ? status('In hand: point at a room\'s wall and click to fit it. Click a fitted one to take it out.', 'busy')
          : status('Click the card, then click a room\'s wall.', 'ok');
    st.el.classList.add('bd-st');
    B.append(side, st.el, para(say(d.desc), { cls: 'bd-desc' }));
    B.append(section('WHY', ''));
    B.append(para(kind === 'door' ? 'No door, no room: walls, a roof and a door make it one. Beasts and builders go in by it.' : kind === 'window' ? 'Light raises the room score. A Barn needs a window.' : 'Belts and pipes cross a wall only through a port.', { cls: 'bd-eff' }));
  }

  // ------------------------------------------------------------------ nothing picked: how build mode works, the settlement in numbers
  private guide() {
    const f = this.f, built = f.buildings.filter((b) => !b.def.hidden && !b.dead).length, sites = f.sites?.list.length ?? 0;
    this.pan.lamp(0, true); this.pan.lamp(1, sites > 0); this.pan.lamp(2, false);
    this.top.innerHTML = `<div class="bd-name k7-t32">BUILD MODE</div><div class="bd-sub k7-t16">Plan and grow the settlement</div>`;
    const B = this.bodyEl; B.innerHTML = '';
    B.append(para('Pick a building from the catalogue: hover a card to read everything about it here, click it to take it in hand, or drag it straight onto the map. Haulers carry the materials to the site and workers raise it.', { cls: 'bd-desc' }));
    B.append(section('THE SETTLEMENT'));
    B.append(kv('Buildings', built).el, kv('Sites under way', sites).el);
    B.append(section('VIEWS', this.host.view() === 'normal' ? 'normal' : 'blueprint'));
    B.append(para('NORMAL: the lit world from above, with a placement grid round the cursor.', { cls: 'bd-eff' }));
    B.append(para('BLUEPRINT: a site plan: every building a white drawing, ground, water and ore seams marked.', { cls: 'bd-eff' }));
    B.append(section('ON THE MAP'));
    for (const l of ['Click a building: select it (MOVE, TURN, INFO, PAUSE, TAKE DOWN).', 'Drag a building: pick it up and set it down elsewhere; its stock and crew go with it.', 'Dashed rings: ore seams. Amber dashes: construction sites.']) B.append(para(l, { cls: 'bd-eff' }));
    B.append(section('CATEGORIES'));
    B.append(para('Extraction, storage, logistics, processing, power, bio-engineering, research, defence, habitat and decoration: hover a tab for what it holds and how much of it is open.', { dim: true, cls: 'bd-eff' }));
    const st = status('Nothing in hand.', 'info'); st.el.classList.add('bd-st');
    const keys = document.createElement('div'); keys.className = 'bd-keys';
    keys.append(keyHint('V', 'switch view'), keyHint('B', 'leave'), keyHint('Esc', 'step back'));
    B.append(st.el, keys);
  }
}
