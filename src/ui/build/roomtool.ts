// THE ROOM TOOLS of the blueprint build mode (V9 2.7). The ROOM card puts the outline tool in hand: drag a rectangle
// on the 1 m grid and a live readout follows the cursor (size, bill, build time, predicted score, why it cannot go);
// on release the outline waits, dashed, for its SHELL MATERIAL (only the ones the colony has unlocked are offered).
// Picking one stakes it out (rooms/system.ts place): a door goes on the wall nearest the pod, and the pod's drones
// (rooms/supply.ts) or haulers bring the material and lay it stage by stage (rooms/render). A second drag that
// touches the waiting outline makes it an L or a T (once the PATH has room:merge).
// The GHOST (rooms/render/ghost.ts): while the outline is dragged and while it waits, the finished shell stands on it as
// a hologram in the material the readout prices, its door on the wall that faces the pod; red where it cannot go. Every
// metre the outline snaps to ticks. Staking it out drops the site's stakes in with a dust ring sized by the room.
// The DOOR, WINDOW and WALL PORT cards snap to a wall metre of a room under the cursor (its ghost shows the fitting on
// that metre): click to fit it there (click a fitted one to take it out). With nothing in hand, a click on a room's floor selects it (the plate: its type
// checklist, stage, cutaway and the opening tools); hovering a room shows its checklist as a tooltip. The dismantle
// tool takes a room down (75% of what was laid comes back as items on the ground).
//
//   const T = new RoomTool(build)      factory/build.ts holds one; bpmode.ts draws it (RoomUI)
//   T.refresh() T.click(dragged) T.pick(mat) T.cancel() T.selectAt(x, y) T.demolishAt(x, y)
import type { Build } from '../../factory/build';
import { roomsOf, type RoomsSystem } from '../../rooms/system';
import { readout } from '../../rooms/index';
import { rectFromDrag, outline as outlineOf, mergeOutlines, nearestSeg, boundsOf, segments, type Outline, type Seg } from '../../rooms/grid';
import { openingWhy, OPENINGS, type OpeningKind } from '../../rooms/shell';
import { SHELL_MAT_IDS, SHELL_MATS, type ShellMatId } from '../../rooms/materials';
import type { Room } from '../../rooms/rooms';
import { RoomGhost } from '../../rooms/render/ghost';
import { toolOf, OPENING_OF, type BuildTool } from '../../logistics/catalog';
import { MK } from './bpworld';
import { toast } from '../kit';
import { play, placeDust } from './juice';
import { sfx } from '../../audio/audio';
import { kickDust, groundDust, dustRamp } from '../../juice/dust';

export type Readout = ReturnType<typeof readout> & { site: string | null };
export interface OpeningGhost { kind: OpeningKind; room: Room; seg: Seg; why: string | null; has: boolean }

export class RoomTool {
  /** the outline under the drag, and the one waiting for its material */
  live: Outline | null = null;
  pending: Outline | null = null;
  /** the readout of the live (else the pending) outline for `mat` */
  info: Readout | null = null;
  /** the material the readout prices (the last one picked) */
  mat: ShellMatId = 'plank';
  why: string | null = null;
  /** a door / window / port in hand over a wall */
  opening: OpeningGhost | null = null;
  /** the selected room and the room under the cursor */
  sel: Room | null = null;
  hover: Room | null = null;
  /** a room marked for taking down (the second click does it) */
  private doomed: { room: Room; t: number } | null = null;
  /** the hologram of the shell (or the fitting) in hand */
  private ghostV: RoomGhost | null = null;
  /** the dragged outline's last size (a tick for every metre it snaps to) */
  private snapKey = '';
  constructor(readonly b: Build) {}
  private get ghost() { return (this.ghostV ??= new RoomGhost(this.b.f.render.group, { ok: this.b.holoOk, bad: this.b.holoBad, bpOk: MK.ghostOk, bpBad: MK.ghostBad })); }
  get R(): RoomsSystem | null { return roomsOf(this.b.g); }
  get tool(): BuildTool | null { return this.b.tool === 'place' ? toolOf(this.b.kind) : null; }
  private ciTier() {
    if (/[?&]unlockall\b/.test(location.search)) return 5;
    return (this.b.g as unknown as { path?: { tier?: number } }).path?.tier ?? 0;
  }
  mergeOk() {
    if (/[?&]unlockall\b/.test(location.search)) return true;
    const p = (this.b.g as unknown as { path?: { has(f: string): boolean } }).path;
    return p ? p.has('room:merge') : this.ciTier() >= 2;
  }
  /** the readout of an outline in a material, with the door that pick() fits (its bill counted) */
  quote(o: Outline, mat: ShellMatId) {
    const R = this.R, seg = R?.openingOk('door') ? this.doorSeg(o) : null;
    return readout(o, mat, { ciTier: this.ciTier(), rooms: R?.set, openings: seg ? [{ kind: 'door', seg: seg.key }] : [] });
  }
  /** the shell materials on offer (unlocked), in table order */
  mats(): ShellMatId[] { const R = this.R; return SHELL_MAT_IDS.filter((m) => !R || R.matOk(m)); }

  // ------------------------------------------------------------------ the cursor
  refresh() {
    const b = this.b, R = this.R, t = this.tool;
    this.opening = null; this.live = null; this.why = null;
    if (!R || !t || !b.cell) { this.price(); if (t === 'room') this.showGhost(); else this.ghostV?.hide(); return; }
    const [x, z] = b.cell;
    if (t === 'room') {
      if (b.drag?.on) {
        const o = outlineOf(rectFromDrag(b.drag.x, b.drag.z, x, z));
        // touching the waiting outline: its L or T wing
        const m = this.pending && this.mergeOk() ? mergeOutlines(this.pending, o) : null;
        this.live = m?.ok ? m.outline : o;
        // a tick for every metre the corner snaps to (higher as the room grows)
        const bb = boundsOf(this.live), k = `${bb.x0},${bb.z0},${bb.w},${bb.d}`;
        if (k !== this.snapKey) { if (this.snapKey) play('tick', Math.min(1.6, 0.8 + (bb.w * bb.d) / 60), 0.32); this.snapKey = k; }
      } else this.snapKey = '';
      this.price();
      this.showGhost();
      return;
    }
    const kind = OPENING_OF[t];
    const gp = b.ground; if (!gp) return;
    let best: { r: Room; s: Seg; d: number } | null = null;
    for (const r of R.set.list) {
      const s = nearestSeg(r.outline, gp.x, gp.z, 1.3); if (!s) continue;
      const d = Math.hypot(s.mx - gp.x, s.mz - gp.z);
      if (!best || d < best.d) best = { r, s, d };
    }
    if (!best) { this.why = `Point at a room's wall to fit a ${OPENINGS[kind].name.toLowerCase()}`; this.ghost.hide(); return; }
    const has = best.r.openings.find((o) => o.seg === best!.s.key);
    const lock = R.openingOk(kind) ? null : `${OPENINGS[kind].name}s are not unlocked yet`;
    const why = has ? (has.kind === kind ? null : `A ${OPENINGS[has.kind].name.toLowerCase()} is fitted there`) : lock ?? openingWhy(best.r.outline, best.r.openings, kind, best.s.key);
    this.opening = { kind, room: best.r, seg: best.s, why, has: !!has && has.kind === kind };
    this.why = why;
    // the fitting's ghost on that metre (red: it cannot go, or it comes out)
    this.ghost.opening(best.r, kind, best.s.key, !why && !this.opening.has);
  }
  /** the shell's ghost on the live (else the waiting) outline, with the door that pick() would fit */
  private showGhost() {
    const R = this.R, o = this.live ?? this.pending;
    if (!R || !o) { this.ghostV?.hide(); return; }
    const seg = R.openingOk('door') ? this.doorSeg(o) : null;
    this.ghost.shell(o, this.mat, seg ? [{ kind: 'door', seg: seg.key }] : [], R.groundY(o), !this.why);
  }
  /** the readout for the live or waiting outline */
  private price() {
    const R = this.R, o = this.live ?? this.pending;
    if (!R || !o) { this.info = null; if (!this.live) this.why = this.why ?? null; return; }
    if (!R.matOk(this.mat)) this.mat = this.mats()[0] ?? 'plank';
    const r = this.quote(o, this.mat);
    const site = r.why ? null : R.siteWhy(o);
    this.info = { ...r, site };
    this.why = r.why ?? site;
  }

  // ------------------------------------------------------------------ clicks
  /** a press released in the world with a room tool in hand (dragged: an outline) */
  click(dragged: boolean) {
    const t = this.tool, R = this.R;
    if (!t || !R) return;
    if (t === 'room') {
      if (!dragged) {
        if (!this.pending) { toast('Drag on the ground to draw the walls', 'info', 1600); sfx('click', 1.3, 0.3); }
        return;
      }
      if (!this.live) return;
      const rd = this.quote(this.live, this.mat);
      if (rd.why) { play('deny', 1, 0.45); toast(rd.why, 'warn', 1600); return; }
      this.pending = this.live; this.live = null;
      play('paper', 1.2, 0.35);
      this.price();
      return;
    }
    const g = this.opening;
    if (!g) { play('deny', 1, 0.4); if (this.why) toast(this.why, 'warn', 1400); return; }
    if (g.has) { g.room.removeOpening(g.seg.key); play('clink', 1.1, 0.45); toast(`${OPENINGS[g.kind].name} taken out`, 'info', 1200); }
    else {
      if (g.why) { play('deny', 1, 0.45); toast(g.why, 'warn', 1500); return; }
      const err = g.room.addOpeningOn(g.kind, g.seg.key);
      if (err) { play('deny', 1, 0.45); toast(err, 'warn', 1500); return; }
      play('drop', 1.2, 0.45);
      const c = OPENINGS[g.kind];
      toast(`${c.name} marked: the drones bring ${c.units} ${SHELL_MATS[g.room.mat].item}${Object.keys(c.extra).length ? ' + ' + Object.entries(c.extra).map(([id, n]) => `${n} ${id.replace('_', ' ')}`).join(' + ') : ''}`, 'good', 1800);
    }
    this.b.g.fx.burst(g.seg.mx, g.room.y + 1, g.seg.mz, 6, 0xd8c08a, { speed: 1, up: 1, size: 2.2, life: 0.4, grav: 4 });
    R.save();
    this.refresh();
  }
  /** stake out the waiting outline in a material: the room's site, a door on the wall that faces the pod */
  pick(mat: ShellMatId) {
    const R = this.R, o = this.pending; if (!R || !o) return null;
    if (!R.matOk(mat)) { play('deny', 1, 0.45); toast(R.matWhy(mat) ?? 'Locked', 'warn', 1500); return null; }
    const rd = this.quote(o, mat);
    const why = rd.why ?? R.siteWhy(o);
    if (why) { play('deny', 1, 0.45); toast(why, 'warn', 1800); return null; }
    const seg = R.openingOk('door') ? this.doorSeg(o) : null;
    const room = R.place(o, mat, { openings: seg ? [{ kind: 'door', seg: seg.key }] : [] });
    if (!room) { play('deny', 1, 0.45); toast('It cannot go there', 'warn', 1500); return null; }
    this.mat = mat; this.pending = null; this.live = null; this.ghostV?.hide();
    // the stake-out: the batter boards fall in (the view), a dust ring scaled by the room and a thunk (no shake: V9 4
    // keeps it for the heavy machines)
    const bb = boundsOf(o), [sx, sy, on] = this.b.g.screenOf(bb.cx, room.y, bb.cz);
    for (const s of room.shell.plan.segs) if (s.i % 2 === 0) kickDust(this.b.g, s.mx, room.y + 0.06, s.mz, 2, { rx: 0.2, speed: 0.8, up: 0.35, size: 2.6, life: 0.8 });
    if (on) placeDust(sx, sy, Math.min(1.8, 0.9 + (bb.w * bb.d) / 40), { ground: dustRamp(groundDust(this.b.g, bb.cx, bb.cz)), scale: Math.min(1.6, 0.8 + (bb.w + bb.d) / 16) });
    play('drop', 0.95 + Math.random() * 0.1, 0.5);
    toast(`<b>${SHELL_MATS[mat].name} room</b> staked out (${rd.size}): the pod's drones bring ${rd.costText}${seg ? '' : '. It needs a door before it is a room'}`, 'good', 2600);
    R.save();
    this.b.onChange?.();
    return room;
  }
  /** the wall metre nearest the pod (the door faces home), not at a corner */
  doorSeg(o: Outline): Seg | null {
    const c = this.b.g.colony, segs = segments(o).filter((s) => s.along > 0 && s.along < s.sideLen - 1);
    const px = c?.pod.x ?? boundsOf(o).cx, pz = c?.pod.z ?? boundsOf(o).cz - 10;
    let best: Seg | null = null, bd = 1e9;
    for (const s of segs.length ? segs : segments(o)) { const d = Math.hypot(s.mx + s.nx - px, s.mz + s.nz - pz); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  /** Escape / right-click: the waiting outline goes */
  cancel() { this.ghostV?.hide(); if (!this.pending && !this.live) return false; this.pending = null; this.live = null; this.info = null; play('clink', 0.8, 0.3); return true; }
  /** a click on a room's floor selects it (a second click, or a click elsewhere, lets go) */
  selectAt(mx: number, my: number): boolean {
    const R = this.R, gp = this.b.g.groundAt(mx, my);
    const r = R && gp ? R.set.at(gp.x, gp.z) : null;
    if (this.sel && r === this.sel) { this.setSel(null); return true; }
    this.setSel(r);
    if (r) { play('pick', 1.1, 0.35); return true; }
    return false;
  }
  setSel(r: Room | null) {
    const R = this.R;
    if (this.sel && R && this.sel !== r) R.cutaway(this.sel.id, null);
    this.sel = r;
    if (r && R) R.cutaway(r.id, r.shell.stageIndex() >= 4);
    this.b.onChange?.();
  }
  /** the dismantle tool on a room: the first click marks it, the second takes it down */
  demolishAt(mx: number, my: number): boolean {
    const R = this.R, gp = this.b.g.groundAt(mx, my);
    const r = R && gp ? R.set.at(gp.x, gp.z) : null;
    if (!r || !R) return false;
    const now = performance.now();
    if (!this.doomed || this.doomed.room !== r || now - this.doomed.t > 3000) {
      this.doomed = { room: r, t: now };
      play('pick', 0.8, 0.4);
      toast(`Click again to take down the <b>${r.label()}</b>: 75% of what was laid comes back`, 'warn', 2400);
      return true;
    }
    this.doomed = null;
    this.demolish(r);
    return true;
  }
  demolish(r: Room) {
    const R = this.R; if (!R) return;
    if (this.sel === r) this.setSel(null);
    const back = R.demolish(r);
    play('thud', 1, 0.55); sfx('crack', 1, 0.5);
    const words = back ? Object.entries(back).filter(([, n]) => n > 0).map(([id, n]) => `${n} ${id.replace('_', ' ')}`).join(', ') : '';
    toast(`<b>${r.label()}</b> taken down${words ? `: ${words} on the ground for the drones` : ''}`, 'info', 2400);
    this.b.onChange?.();
  }
  /** per frame: drop a selection whose room has gone */
  update() {
    const R = this.R;
    if (this.sel && (!R || !R.set.byId(this.sel.id))) this.setSel(null);
    if (this.tool !== 'room' && (this.pending || this.live)) { this.pending = null; this.live = null; this.info = null; }
    // the ghost goes with the tool (and with build mode)
    const t = this.tool;
    // a door put back (another card, Esc): its wall mark goes too (refresh only runs on a hover)
    if (!this.b.active || !t || t === 'room') this.opening = null;
    if (!this.b.active || !t || (t === 'room' && !this.live && !this.pending) || (t !== 'room' && !this.opening)) this.ghostV?.hide();
    else this.ghostV?.update();
  }
  /** what the hand's ghost is (for the overlay and the panels) */
  get active() { return !!this.tool; }
}
