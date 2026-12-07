// The ROOM tools on screen (V9 2.7), for the blueprint build mode (bpmode.ts):
//   the READOUT   a kit panel by the outline while it is dragged: size, bill (in stores / needed), build time by
//                 drone and by a builder beast, the predicted score, why it cannot go; once released, the SHELL
//                 MATERIAL keys (only the unlocked ones; each with its own bill) and a line for the next one locked
//   the PLATE     a selected room: its type checklist, stage and progress, and DOOR / WINDOW / PORT / CUTAWAY / TAKE DOWN
//   the TOOLTIP   hovering a room with nothing in hand: its type checklist (Pen: trough ✓ straw bed ✗ space ✓ 2/3)
//   the OVERLAY   every room's label (its type or what it is short of), its stage strip while it goes up; the dragged
//                 outline with its dimensions; the waiting outline dashed; the wall metre a door or window would take;
//                 with an indoor machine in hand, every finished room's walls lit green (where it can go) and the rising
//                 ones dashed amber
import type { Factory } from '../../factory/factory';
import type { Build } from '../../factory/build';
import type { RoomTool } from './roomtool';
import { roomsOf } from '../../rooms/system';
import { boundsOf, segments, type Outline } from '../../rooms/grid';
import { STAGE_LABEL, OPENINGS, type OpeningKind } from '../../rooms/shell';
import { SHELL_MATS, SHELL_MAT_IDS } from '../../rooms/materials';
import { ROOM_TYPE } from '../../rooms/classify';
import { placeClass, type Room } from '../../rooms/rooms';
import { itemIcon } from '../../factory/items';
import { panel, pkey, bindTip, para, section, kv, status, keyHint, meter, showTip, hideTip, type Panel, type Meter, type TipContent, type StatusKind } from '../kit/panel';
import { floatBtn, type FloatBtn } from './bpicons';
import { costSlot } from './catalog';
import { itemName, fmt } from './info';
import { bitMeasure } from '../kit/bitfont';
import { RAMPS as P } from '../../art/palette';
import { pixelTicks } from './ticks';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const BLUE = P.sapphire.map(hex), WHITE = hex(P.quartz[5]), OKL = '#c7e6ce', BADL = '#da876a', AMB = '#eecc8e', INKC = '#08090c';
type TextFn = (g: CanvasRenderingContext2D, s: string, x: number, y: number, col: string, size?: number) => number;
type ClearFn = (x: number, y: number, w: number, h: number) => [number, number];

/** the lines of a room's checklist for a tooltip: the type's checks, else the shell's */
export function checklistTip(r: Room): TipContent {
  const c = r.classify(), enc = r.enclosure(), st = r.shell.stageName();
  // (a row's third field is the kit's unit, not a colour: the ticks colour themselves, ticks.ts)
  const rows: [string, string][] = [];
  if (c.best) for (const k of c.checks) rows.push([k.label, k.ok ? '✓' : k.need && k.need > 1 ? `✗ ${k.have}/${k.need}` : '✗']);
  for (const k of [['walls', enc.walls], ['roof', enc.roof], ['door', enc.door]] as const) rows.push([k[0], k[1] ? '✓' : '✗']);
  const t = c.best ? ROOM_TYPE[c.best] : null;
  const done = !!c.type;
  return {
    title: (t ? t.name : `${SHELL_MATS[r.mat].name} room`).toUpperCase(),
    sub: t ? `${c.met}/${c.total}${done ? '' : ' (not yet)'}  ·  ${t.bonus}` : st === 'done' ? 'Empty: furnish it' : STAGE_LABEL[st],
    rows,
    status: done ? [`${t!.name}: ${t!.bonus}`, 'ok'] : enc.enclosed ? [c.text, 'warn'] : [`Not a room yet: ${STAGE_LABEL[st]} (${Math.round(r.shell.builtFrac() * 100)}%)`, 'busy'],
    hint: [['Click', 'select'], ['X', 'take down']],
  };
}

export class RoomUI {
  private rp: Panel; private rpKey = '';
  private plate: HTMLDivElement; private plateP: Panel | null = null; private plateFor: Room | null = null; private plateKey = ''; private plateM: Meter | null = null;
  private tipOn = false;
  private imgs = new Map<string, HTMLImageElement>();
  constructor(readonly f: Factory, readonly b: Build, readonly clear: ClearFn, readonly text: TextFn) {
    this.rp = panel({ title: 'ROOM', tone: 'gun', seed: 53, serial: 'OUTLINE', lamps: ['green', 'red'], glands: 0, vents: false, hazard: false, foot: 10, cls: 'bp-cost bp-gcard bp-room' });
    this.rp.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.appendChild(this.rp.el);
    this.plate = document.createElement('div'); this.plate.className = 'bp-acts bp-rplate';
    this.plate.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.appendChild(this.plate);
  }
  get T(): RoomTool { return this.b.room; }
  get els() { return [this.rp.el, this.plate]; }
  dispose() { this.rp.dispose(); this.plate.remove(); }

  // ------------------------------------------------------------------ per frame
  update(on: boolean) {
    this.readoutPanel(on);
    this.roomPlate(on);
    this.tooltip(on);
  }
  /** the readout and the material keys */
  private readoutPanel(on: boolean) {
    const T = this.T, R = roomsOf(this.f.g), el = this.rp.el;
    const o = T.live ?? T.pending, info = T.info;
    const show = on && !!R && T.tool === 'room' && !!o && !!info;
    el.classList.toggle('on', show);
    el.classList.toggle('bad', !!T.why);
    if (!show) { this.rpKey = ''; return; }
    const waiting = !T.live && !!T.pending;
    const mats = T.mats();
    const lines = Object.entries(info!.cost).map(([id, n]) => { const need = Math.ceil(n - 1e-6), have = Math.floor(this.f.sites ? this.f.sites.avail(id) : this.f.count(id)); return { id, name: itemName(id), have, need, short: have < need }; });
    const key = `${info!.text}|${T.why}|${waiting}|${T.mat}|${mats.join()}|${lines.map((l) => l.have).join()}`;
    if (key !== this.rpKey) {
      this.rpKey = key;
      const B = this.rp.body;
      this.rp.setTitle(`ROOM ${info!.size}`.toUpperCase());
      this.rp.lamp(0, !T.why); this.rp.lamp(1, !!T.why);
      B.textContent = '';
      B.append(para(waiting ? 'Pick the walls. The pod\'s drones fly the material over and build it stage by stage.' : 'Drag the corners on the grid. Release to pick the walls.', { dim: true }));
      B.append(section('COST', `${SHELL_MATS[T.mat].name}  ·  in stores / needed`));
      const row = document.createElement('div'); row.className = 'bp-gslots';
      for (const l of lines) row.append(costSlot(l, 42).el);
      B.append(row);
      for (const l of lines) B.append(kv(l.name, `${Math.min(99999, l.have)} / ${l.need}`, { color: l.short ? '#ff9a7a' : '#c7e6ce' }).el);
      B.append(kv('Size', `${info!.size}, ${info!.area} m²`).el,
        kv('Time', `${fmt(info!.seconds.robot)} s by drone, ${fmt(info!.seconds.beast)} s by a builder beast`).el,
        kv('Score', `~${info!.score} / 100 (empty)`).el);
      const short = lines.some((l) => l.short);
      B.append(status(T.why ? T.why : waiting ? (short ? 'Short of material: it goes up as the stores fill' : 'Pick a shell material') : 'Fits here', T.why ? 'bad' : short && waiting ? 'warn' : 'ok').el);
      if (waiting) {
        B.append(section('WALLS', `${mats.length} unlocked`));
        const keys = document.createElement('div'); keys.className = 'bp-rmats';
        for (const m of mats) {
          const q = T.quote(o!, m), item = SHELL_MATS[m].item, need = Math.ceil(q.cost[item] ?? 0);
          const k = pkey(`${SHELL_MATS[m].name.toUpperCase()} ${need}`, () => { if (T.pick(m)) this.rpKey = ''; }, { w: 150, h: 36, tone: m === T.mat ? 'cream' : 'gun', lamp: 'green', sound: 'switch' });
          k.dataset.mat = m;
          k.addEventListener('pointerenter', () => { if (T.mat !== m) { T.mat = m; T.refresh(); this.rpKey = ''; } });
          bindTip(k, () => ({ title: SHELL_MATS[m].name.toUpperCase() + ' WALLS', sub: `from ${SHELL_MATS[m].from}`, rows: [['Bill', q.costText], ['Wall HP', `${SHELL_MATS[m].hpPerM} per metre`], ['Insulation', String(SHELL_MATS[m].insulation)], ['Beauty', String(SHELL_MATS[m].beauty)], ['Time', `${fmt(q.seconds.robot)} s by drone`]], hint: [['Click', 'stake it out']] }));
          keys.append(k);
        }
        B.append(keys);
        const next = SHELL_MAT_IDS.find((m) => !mats.includes(m));
        if (next) B.append(para(`${SHELL_MATS[next].name}: ${R!.matWhy(next) ?? 'locked'}`, { dim: true }));
      }
      const hk = document.createElement('div'); hk.className = 'bp-gkeys';
      hk.append(keyHint('LMB', waiting ? (T.mergeOk() ? 'drag again: an L or T wing' : 'drag again: a new outline') : 'drag the walls'), keyHint('RMB', waiting ? 'redraw' : 'drop the tool'));
      B.append(hk);
      el.style.minHeight = ''; el.style.minHeight = Math.ceil(el.offsetHeight / 24) * 24 + 'px';
    }
    // beside the outline (right, else left, below, above), kept clear of the panels and never over the walls being drawn
    const bb = boundsOf(o!), y = R!.groundY(o!);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [px, pz] of [[bb.x0, bb.z0], [bb.x1, bb.z0], [bb.x0, bb.z1], [bb.x1, bb.z1]]) for (const h of [0, 3]) {
      const [sx, sy] = this.f.g.screenOf(px, y + h, pz);
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    const r = el.getBoundingClientRect(), w = r.width, h = r.height, my = (y0 + y1) / 2, mx = (x0 + x1) / 2;
    let at: [number, number] | null = null;
    for (const [tx, ty] of [[x1 + 28, my - h / 2], [x0 - 28 - w, my - h / 2], [mx - w / 2, y1 + 24], [mx - w / 2, y0 - 24 - h]]) {
      const c = this.clear(Math.max(8, Math.min(innerWidth - w - 8, tx)), Math.max(8, Math.min(innerHeight - h - 8, ty)), w, h);
      at ??= c;
      if (!(c[0] < x1 && c[0] + w > x0 && c[1] < y1 && c[1] + h > y0) && c[1] + h <= innerHeight - 4) { at = c; break; }
    }
    el.style.left = Math.round(at![0] / 2) * 2 + 'px'; el.style.top = Math.round(at![1] / 2) * 2 + 'px';
  }
  /** the selected room's plate */
  private roomPlate(on: boolean) {
    const T = this.T, r = on && !this.b.kind && !this.b.moving && !this.b.selected ? T.sel : null;
    if (r !== this.plateFor) this.buildPlate(r);
    if (!r) return;
    this.renderPlate();
    const bb = boundsOf(r.outline);
    const [sx, sy, ok] = this.f.g.screenOf(bb.cx, r.y + 3.6, bb.z0);
    if (!ok) return;
    const rc = this.plate.getBoundingClientRect();
    const [ax, ay] = this.clear(Math.min(innerWidth - rc.width - 8, sx - rc.width / 2), Math.max(8, sy - rc.height - 16), rc.width, rc.height);
    this.plate.style.left = Math.round(ax / 2) * 2 + 'px'; this.plate.style.top = Math.round(ay / 2) * 2 + 'px';
  }
  private buildPlate(r: Room | null) {
    this.plateFor = r; this.plateKey = ''; this.plateM = null;
    this.plateP?.dispose(); this.plateP = null;
    this.plate.innerHTML = '';
    this.plate.classList.toggle('on', !!r);
    if (!r) return;
    const P = (this.plateP = panel({ title: r.label().toUpperCase(), tone: r.done ? 'gun' : 'olive', seed: 59, serial: 'ROOM ' + r.id, lamps: ['green', 'amber', 'red'], glands: 0, vents: false, hazard: false, foot: 10, cls: 'bp-splate' }));
    this.plate.appendChild(P.el);
    const row = document.createElement('div'); row.className = 'bp-acts-row'; this.plate.appendChild(row);
    const R = roomsOf(this.f.g)!;
    const btns: FloatBtn[] = [];
    const add = (icon: string, name: string, tip: string, fn: () => void, sound?: string) => {
      const e = floatBtn(icon, name, fn, { size: 48, sound }); e.style.setProperty('--i', String(btns.length)); row.appendChild(e); btns.push(e);
      bindTip(e, () => ({ title: name, sub: r.label(), desc: tip }));
    };
    const tool = (kind: string) => () => this.b.choose(kind);
    for (const [k, kind, icon] of [['door', 'door', 'hand'], ['window', 'window', 'star'], ['port', 'wall_port', 'cog']] as [OpeningKind, string, string][]) {
      if (!R.openingOk(k)) continue;
      const c = OPENINGS[k];
      add(icon, c.name.toUpperCase(), `Fit a ${c.name.toLowerCase()} on a wall metre (${c.units} ${SHELL_MATS[r.mat].item}${Object.keys(c.extra).length ? ' + ' + Object.entries(c.extra).map(([id, n]) => `${n} ${itemName(id)}`).join(' + ') : ''}). Click a fitted one to take it out.`, tool(kind), 'pick');
    }
    add('info', 'CUTAWAY', 'Look inside: the roof fades to 15% and the near walls drop to 1 m.', () => { const k = R.cutK(r.id) > 0.5; R.cutaway(r.id, !k); }, 'paper');
    add('dismantle', 'TAKE DOWN', 'Demolish it: 75% of what was laid (and all unlaid stock) is left on the ground as items; the drones fly it home.', () => this.T.demolish(r), 'clink');
  }
  private renderPlate() {
    const r = this.plateFor, P = this.plateP; if (!r || !P) return;
    const c = r.classify(), sh = r.shell, st = sh.stageName(), built = sh.builtFrac(), del = sh.deliveredFrac();
    const miss = sh.missing();
    const key = `${c.text}|${st}|${Object.entries(miss).join()}|${r.openings.length}`;
    if (key === this.plateKey) { this.plateM?.set(built, `${Math.round(built * 100)}%`); return; }
    this.plateKey = key;
    P.setTitle(r.label().toUpperCase());
    const B = P.body; B.textContent = '';
    const kind: StatusKind = c.type ? 'ok' : r.enclosed ? 'warn' : 'busy';
    B.append(para(`${SHELL_MATS[r.mat].name} walls, ${segments(r.outline).length} m of wall, ${boundsOf(r.outline).w} x ${boundsOf(r.outline).d} m.`, { dim: true }));
    B.append(status(c.type ? `${ROOM_TYPE[c.type].name}: ${ROOM_TYPE[c.type].bonus}` : r.enclosed ? c.text : `${STAGE_LABEL[st]}: ${Object.keys(miss).length ? 'waiting for ' + Object.entries(miss).map(([id, n]) => `${n} ${itemName(id)}`).join(', ') : 'the drones are laying it'}`, kind).el);
    this.plateM = meter('BUILT', built, { w: 200, segs: 16, col: 'amber', value: `${Math.round(built * 100)}%` });
    this.plateM.el.classList.add('bp-smeter');
    B.append(this.plateM.el, kv('Delivered', `${Math.round(del * 100)}%`).el, kv('Score', `${r.score().total} / 100`).el);
    if (c.best) for (const k of c.checks) B.append(kv(k.label, k.ok ? '✓' : k.need && k.need > 1 ? `✗ ${k.have}/${k.need}` : '✗', { color: k.ok ? OKL : '#ff9a7a' }).el);
    pixelTicks(B);
    P.lamp(0, kind === 'ok'); P.lamp(1, kind !== 'ok'); P.lamp(2, false);
  }
  /** the checklist tooltip over a room (nothing in hand, nothing else under the pointer) */
  private tooltip(on: boolean) {
    const g = this.f.g, R = roomsOf(g), b = this.b;
    let room: Room | null = null;
    if (on && R && !b.kind && !b.moving && b.tool === 'select' && g.input.overCanvas) {
      const gp = b.ground;
      room = gp ? R.set.at(gp.x, gp.z) : null;
      if (room && (this.f.render.hover || room === this.plateFor)) room = null;
    }
    this.T.hover = room;
    if (room) { showTip(checklistTip(room), { x: g.input.mx + 22, y: g.input.my + 18 }); pixelTicks(document.querySelector('.kp-tip')); this.tipOn = true; }
    else if (this.tipOn) { hideTip(); this.tipOn = false; }
  }

  // ------------------------------------------------------------------ the overlay
  private icon(id: string) { let i = this.imgs.get(id); if (!i) { i = new Image(); i.src = itemIcon(id, 32); this.imgs.set(id, i); } return i; }
  draw(g: CanvasRenderingContext2D) {
    const R = roomsOf(this.f.g); if (!R) return;
    for (const r of R.set.list) this.label(g, r);
    const T = this.T, k = this.b.kind;
    // an indoor machine in hand: where it can go
    if (k && this.b.tool === 'place' && placeClass(k) === 'indoor') for (const r of R.set.list) this.outline(g, r.outline, r.enclosed ? OKL : AMB, !r.enclosed, r.y, false, r.enclosed ? 0.75 + 0.25 * Math.sin(performance.now() / 220) : 0.7);
    // the tool in hand, nothing drawn yet: what to do, by the cursor
    if (T.tool === 'room' && !T.live && !T.pending && this.b.ground && !this.b.drag?.on) {
      const gp = this.b.ground, [sx, sy, ok] = this.f.g.screenOf(gp.x, gp.y, gp.z), s = 'DRAG THE WALLS', tw = bitMeasure(s);
      if (ok) { g.fillStyle = INKC; g.fillRect(Math.round(sx + 18), Math.round(sy + 10), Math.ceil(tw + 12), 22); this.text(g, s, Math.round(sx + 24), Math.round(sy + 27), AMB, 16); }
    }
    if (T.pending) this.outline(g, T.pending, AMB, true, R.groundY(T.pending));
    if (T.live) this.outline(g, T.live, T.why ? BADL : OKL, false, R.groundY(T.live), true);
    if (T.opening) this.openingMark(g, T.opening.room, T.opening.seg, T.opening.why ? BADL : T.opening.has ? AMB : OKL, T.opening.has ? `TAKE OUT ${OPENINGS[T.opening.kind].name.toUpperCase()}` : OPENINGS[T.opening.kind].name.toUpperCase());
    if (T.sel) this.outline(g, T.sel.outline, WHITE, false, T.sel.y, false, 0.6 + 0.4 * Math.sin(performance.now() / 160));
  }
  /** a room's label: its type (or what it is short of); a stage strip while it goes up */
  private label(g: CanvasRenderingContext2D, r: Room) {
    const game = this.f.g, bb = boundsOf(r.outline), sh = r.shell, st = sh.stageName();
    const [sx, sy, ok] = game.screenOf(bb.cx, r.y + (st === 'done' ? 3.4 : 1.2), bb.cz); if (!ok || sx < -80 || sy < -40 || sx > innerWidth + 80 || sy > innerHeight + 40) return;
    const c = r.classify();
    let l1: string, l2: string, col: string;
    if (st !== 'done') {
      const miss = Object.entries(sh.missing());
      l1 = `${SHELL_MATS[r.mat].name} room: ${STAGE_LABEL[st]}`;
      l2 = miss.length ? `Needs ${miss.slice(0, 2).map(([id, n]) => `${n} ${itemName(id)}`).join(', ')}` : 'Drones laying it';
      col = miss.length ? OKL : AMB;
      // the strip: delivered (green) under laid (amber)
      const w = 64, x = Math.round((sx - w / 2) / 2) * 2, y = Math.round((sy - 2) / 2) * 2, bf = sh.builtFrac(), df = sh.deliveredFrac();
      g.fillStyle = INKC; g.fillRect(x - 2, y - 2, w + 4, 10);
      for (let i = 0; i < 16; i++) { g.fillStyle = i / 16 < bf ? AMB : i / 16 < df ? OKL : BLUE[1]; g.fillRect(x + i * 4, y, 2, 6); }
    } else {
      l1 = c.type ? ROOM_TYPE[c.type].name : c.best ? `${ROOM_TYPE[c.best].name}?` : r.enclosed ? 'Empty room' : `${SHELL_MATS[r.mat].name} shell`;
      l2 = c.best ? `${c.met}/${c.total}${c.type ? '  ' + ROOM_TYPE[c.type].bonus : ''}` : r.enclosed ? 'furnish it' : c.text;
      col = c.type ? OKL : AMB;
    }
    this.text(g, l1, Math.round(sx - bitMeasure(l1) / 2), Math.round(sy) - 24, WHITE, 16);
    this.text(g, l2, Math.round(sx - bitMeasure(l2) / 2), Math.round(sy) - 6, col, 16);
    // the stockpile's items, as icons by its pile
    if (st !== 'done') {
      const stock = Object.entries(sh.stock()).slice(0, 3);
      const [px, py, pk] = game.screenOf(bb.x0 + 1, r.y + 0.6, bb.z0 - 1.1);
      if (pk) stock.forEach(([id, n], i) => { const im = this.icon(id); if (im.complete && im.naturalWidth) g.drawImage(im, Math.round(px - 16 + i * 34), Math.round(py - 34), 32, 32); this.text(g, String(n), Math.round(px - 10 + i * 34), Math.round(py + 10), WHITE, 16); });
    }
  }
  /** an outline on the ground: its edges (dashed while it waits), corner ticks and the metres along two sides */
  private outline(g: CanvasRenderingContext2D, o: Outline, col: string, dashed: boolean, y: number, dims = false, alpha = 1) {
    const game = this.f.g;
    const ga = g.globalAlpha; g.globalAlpha *= alpha;
    g.lineCap = 'square';
    for (const s of segments(o)) {
      const ax = s.mx - s.dx * 0.5, az = s.mz - s.dz * 0.5, bx = s.mx + s.dx * 0.5, bz = s.mz + s.dz * 0.5;
      const A = game.screenOf(ax, y + 0.05, az), B = game.screenOf(bx, y + 0.05, bz);
      if (!A[2] || !B[2]) continue;
      for (const [c, w] of [[INKC, 6], [col, 2]] as const) {
        g.strokeStyle = c; g.lineWidth = w;
        if (dashed && s.i % 2) continue;
        g.beginPath(); g.moveTo(Math.round(A[0]), Math.round(A[1])); g.lineTo(Math.round(B[0]), Math.round(B[1])); g.stroke();
      }
    }
    if (dims) {
      const bb = boundsOf(o);
      for (const [x0, z0, x1, z1, n] of [[bb.x0, bb.z1, bb.x1, bb.z1, bb.w], [bb.x1, bb.z0, bb.x1, bb.z1, bb.d]] as const) {
        const [mx, my, ok] = game.screenOf((x0 + x1) / 2 + (x0 === x1 ? 0.9 : 0), y, (z0 + z1) / 2 + (z0 === z1 ? 0.9 : 0)); if (!ok) continue;
        const s = `${n} m`, tw = bitMeasure(s);
        g.fillStyle = BLUE[2]; g.fillRect(Math.round(mx - tw / 2 - 4), Math.round(my - 9), Math.ceil(tw + 8), 18);
        this.text(g, s, Math.round(mx - tw / 2), Math.round(my + 6), WHITE, 16);
      }
    }
    g.globalAlpha = ga;
  }
  /** the wall metre a door, window or port would take: the metre lit at its height, and its name */
  private openingMark(g: CanvasRenderingContext2D, r: Room, s: ReturnType<typeof segments>[number], col: string, name: string) {
    const game = this.f.g, kind = this.T.opening!.kind, c = OPENINGS[kind];
    const ax = s.mx - s.dx * 0.5, az = s.mz - s.dz * 0.5, bx = s.mx + s.dx * 0.5, bz = s.mz + s.dz * 0.5;
    const pts = [[ax, r.y + c.y, az], [bx, r.y + c.y, bz], [bx, r.y + c.y + c.h, bz], [ax, r.y + c.y + c.h, az]].map(([x, y, z]) => game.screenOf(x, y, z));
    if (pts.some((p) => !p[2])) return;
    for (const [cc, w] of [[INKC, 6], [col, 3]] as const) {
      g.strokeStyle = cc; g.lineWidth = w; g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(Math.round(p[0]), Math.round(p[1])) : g.moveTo(Math.round(p[0]), Math.round(p[1]))));
      g.closePath(); g.stroke();
    }
    const top = game.screenOf(s.mx, r.y + c.y + c.h + 0.3, s.mz);
    const why = this.T.opening!.why;
    this.text(g, name, Math.round(top[0] - bitMeasure(name) / 2), Math.round(top[1]) - 18, col, 16);
    if (why) this.text(g, why, Math.round(top[0] - bitMeasure(why) / 2), Math.round(top[1]), BADL, 16);
  }
}
