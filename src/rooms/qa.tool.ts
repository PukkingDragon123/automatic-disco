// ?test=rooms&tool[&unlockall]: the ROOM tools in the real game, driven through the game's own pointer (pointer events
// on the canvas, as a player's mouse makes them). window.__rq for {eval} steps:
//   setup()            stock the stores, find flat ground by the pod, open BUILD mode over it
//   dragStart() / dragEnd()   the ROOM tool's drag (held: the live readout), released: the material keys
//   pick('plank')      press the material key: the room is staked out with a door facing the pod
//   stage(k)           haulers deliver k of the bill (supply.drop) and a builder lays it (supply.lay)
//   look(dist, turn)   leave BUILD mode and look at the room's door side
//   ghost()            a smelter in hand outside any room: the red ghost, NEEDS A ROOM
//   pen()              a trough in the finished room, nothing in hand, the pointer over its floor: the checklist tooltip
//   cut()              the cutaway on the finished room
//   doorGhost()        the DOOR tool over another wall metre: the door's ghost on it
//   evalDelivery()     nothing completes without delivered units; a belt run places 0 tiles at once
//   evalDemolish()     a finished room taken down leaves 75% of what was laid on the ground
//   runShot()          a belt run dragged and left standing: its ghost tiles, for a screenshot
import * as THREE from 'three';
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import { outline, boundsOf, type Outline } from './grid';
import { SHELL_MATS } from './materials';
import type { Room } from './rooms';

export async function inTool(engine: Engine, input: Input, P: URLSearchParams) {
  const { Game } = await import('../game/game');
  const { roomsOf } = await import('./system');
  const g = new Game(engine, input, { seed: Number(P.get('seed') ?? 11), biome: (P.get('biome') ?? 'meadow') as import('../world/region').BiomeKey, story: false });
  engine.setScreen(g);
  const R = roomsOf(g)!, f = g.factory, b = f.build;
  const canvas = engine.canvas as HTMLCanvasElement;
  let spot: Outline | null = null, room: Room | null = null;
  const run: { a: [number, number]; b: [number, number] } = { a: [0, 0], b: [0, 0] };
  const yAt = (x: number, z: number) => g.region.heightAt(x, z);
  const scr0 = (x: number, z: number, y = yAt(x, z)) => { const [sx, sy] = g.screenOf(x, y, z); return [Math.round(sx), Math.round(sy)] as const; };
  /** the screen point whose ground pick (the build tool's own, g.groundAt) lands on x, z; with y given, that height */
  const scr = (x: number, z: number, y?: number) => {
    if (y !== undefined) return scr0(x, z, y);
    let tx = x, tz = z;
    for (let i = 0; i < 5; i++) {
      const [sx, sy] = scr0(tx, tz), p = g.groundAt(sx, sy);
      if (!p) break;
      const ex = x - p.x, ez = z - p.z;
      if (Math.hypot(ex, ez) < 0.04) break;
      tx += ex; tz += ez;
    }
    return scr0(tx, tz);
  };
  const ptr = (type: string, x: number, z: number, y?: number) => {
    const [cx, cy] = scr(x, z, y);
    const e = new PointerEvent(type, { clientX: cx, clientY: cy, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerType: 'mouse', bubbles: true, cancelable: true, isPrimary: true, pointerId: 1 });
    canvas.dispatchEvent(e);
    return [cx, cy];
  };
  /** put a ground point at a fraction of the screen's height (the build catalogue covers the lower half) */
  const frame = (x: number, z: number, fy = 0.3) => {
    // the zoom and the focus height snap too (eased, they moved the ground under a held pointer between the frames:
    // a snapped lookAt leaves the focus at y 0 and lets it climb to the ground)
    const snap = (sx: number, sz: number) => { g.cam.lookAt(sx, sz, true); g.cam.target.y = g.cam.ground(sx, sz); g.cam.update(0, input); };
    g.cam.dist = g.cam.distGoal; g.cam.yaw = g.cam.yawGoal;
    snap(x, z);
    const p0 = g.groundAt(innerWidth / 2, innerHeight / 2), p1 = g.groundAt(innerWidth / 2, innerHeight * fy);
    if (p0 && p1) snap(x + (p0.x - p1.x), z + (p0.z - p1.z));
  };
  /** Teo's lines for the unlocks the QA steps through stay off the shots */
  const quiet = () => (g as unknown as { subs?: { clear?(): void } }).subs?.clear?.();
  /** n frames of the game loop (build mode's close restores the camera on its next update) */
  const frames = (n: number) => new Promise<void>((res) => { const k = () => (n-- <= 0 ? res() : requestAnimationFrame(k)); k(); });
  /** the catalogue folded (the player's FOLD key) or shown */
  const foldCat = (on: boolean) => { const bk = document.querySelector('.bk'); if (bk && bk.classList.contains('fold') !== on) (document.querySelector('.bk-fold') as HTMLElement | null)?.click(); };
  const stock = () => {
    for (const [id, n] of [['plank', 400], ['iron_rod', 20], ['glass', 20], ['iron_plate', 60], ['gravel', 60], ['brick', 80]] as const) f.put(id, n);
  };
  const api = {
    quiet,
    setup() {
      stock();
      // where a player stands at 0:04: landed, ten plates made by hand (the ROOM tool and the door are open)
      // (the PATH opens its rows one at a time, a banked one 120 s after the row above: the QA takes them at once)
      const P = (g as unknown as { path?: { step(k: string, n?: number): boolean; has(f: string): boolean; gap: number } }).path;
      if (P) P.gap = 0;
      P?.step('landing'); P?.step('plates', 10);
      // the stage shots set the deliveries themselves; the drones are let loose later (room2)
      R.supply.paused = true;
      // build mode's swoop in and out complete at once (a frame takes ~1 s under software GL)
      (window as unknown as { __bpHold?: number }).__bpHold = 5;
      const p = g.colony?.pod ?? { x: g.player.x, z: g.player.z };
      const px = Math.floor(p.x), pz = Math.floor(p.z);
      // a spiral out from the pod: the first flat, clear 4 x 3 m with a clear strip for a belt run below it
      const why: Record<string, number> = {};
      const runOk = (x: number, z: number) => { for (let i = 0; i < 6; i++) if (f.why('belt1', x + i, z, 3)) return false; return true; };
      for (let rr = 6; rr < 40 && !spot; rr += 2) for (let a = 0; a < 24 && !spot; a++) {
        const x = Math.round(px + Math.cos((a / 24) * Math.PI * 2) * rr) - 2, z = Math.round(pz + Math.sin((a / 24) * Math.PI * 2) * rr) - 1;
        const o = outline({ x, z, w: 4, d: 3 }), w = R.siteWhy(o);
        if (w) { why[w] = (why[w] ?? 0) + 1; continue; }
        spot = o;
      }
      if (!spot) return { none: why };
      const bb = boundsOf(spot);
      // a strip for the belt run near it (rows below, then above)
      let rz: number | null = null, rx = bb.x0;
      for (let dz = 3; dz < 14 && rz === null; dz++) for (const sgn of [1, -1]) for (let dx = -6; dx <= 6 && rz === null; dx += 2) {
        const z = sgn > 0 ? bb.z1 + dz : bb.z0 - dz - 1;
        if (runOk(bb.x0 + dx, z)) { rz = z; rx = bb.x0 + dx; }
      }
      if (rz === null) { why.run = 1; rz = bb.z1 + 3; }
      run.a = [rx, rz]; run.b = [rx + 5, rz];
      console.log('rooms tool QA: spot ' + JSON.stringify(spot.rects[0]) + ' turned down ' + JSON.stringify(why));
      g.cam.lookAt(bb.cx + 1.5, bb.cz + 1, true);
      b.open(null, 'select');
      g.cam.distGoal = 24; g.cam.dist = 24;
      return { spot: spot.rects[0], pod: [px, pz], path: !!P, room: P?.has('room'), door: P?.has('opening:door') };
    },
    dragStart() {
      quiet();
      const o = spot!.rects[0];
      frame(o.x + o.w / 2, o.z + o.d / 2, 0.3);
      b.choose('room');
      ptr('pointermove', o.x + 0.5, o.z + 0.5);
      ptr('pointerdown', o.x + 0.5, o.z + 0.5);
      ptr('pointermove', o.x + 2.2, o.z + 1.4);
      ptr('pointermove', o.x + o.w - 0.5, o.z + o.d - 0.5);
      b.hoverAt(...scr(o.x + o.w - 0.5, o.z + o.d - 0.5), true);
      const gh = f.render.group.getObjectByName('room-ghost');
      return { info: b.room.info?.text, why: b.room.why, live: b.room.live?.rects, ghost: !!gh?.visible, ghostMeshes: gh ? gh.children.length : 0, panel: !!document.querySelector('.bp-room.on') };
    },
    dragEnd() {
      const o = spot!.rects[0];
      ptr('pointerup', o.x + o.w - 0.5, o.z + o.d - 0.5);
      return { pending: !!b.room.pending, mats: b.room.mats() };
    },
    pick(mat = 'plank') {
      const k = document.querySelector(`.bp-rmats [data-mat="${mat}"]`) as HTMLButtonElement | null;
      const n0 = R.set.list.length;
      if (k) k.click();
      if (R.set.list.length === n0) b.room.pick(mat as never);
      room = R.set.list[R.set.list.length - 1] ?? null;
      b.open(null, 'select');
      return room ? { id: room.id, mat: room.mat, openings: room.openings, missing: room.shell.missing(), stage: room.shell.stageName() } : 'no room';
    },
    /** haulers deliver k of the bill (material first), a builder lays what was delivered */
    stage(k: number) {
      const r = room!; const need = r.shell.need;
      const total = Object.values(need).reduce((a, n) => a + Math.ceil(n - 1e-6), 0);
      let left = Math.round(total * k) - Object.values(r.shell.got).reduce((a, n) => a + n, 0);
      for (const id of Object.keys(need).sort((a, c) => (a === SHELL_MATS[r.mat].item ? -1 : c === SHELL_MATS[r.mat].item ? 1 : 0))) {
        const n = Math.min(left, Math.ceil(need[id] - 1e-6) - (r.shell.got[id] ?? 0));
        if (n > 0 && f.take(id, n)) { R.supply.drop(r, id, n); left -= n; }
      }
      R.supply.lay(r, 1e4, 'beast');
      return { stage: r.shell.stageName(), delivered: r.shell.deliveredFrac(), built: r.shell.builtFrac() };
    },
    async look(dist = 17, turn = 0.55) {
      quiet();
      if (b.active) { b.close(); await frames(3); }
      const r = room!, bb = boundsOf(r.outline), door = r.shell.plan.segs.find((s) => r.openings.some((o) => o.kind === 'door' && o.seg === s.key));
      g.cam.lookAt(bb.cx, bb.cz, true); g.cam.target.y = g.cam.ground(bb.cx, bb.cz);
      g.cam.yawGoal = (door ? Math.atan2(door.nx, door.nz) : 0) + turn; g.cam.yaw = g.cam.yawGoal;
      g.cam.distGoal = dist; g.cam.dist = dist;
      return { door: door?.key, yaw: g.cam.yawGoal };
    },
    async ghost() {
      quiet();
      if (!b.active) { b.open(null, 'select'); await frames(3); }
      const r = room!, bb = boundsOf(r.outline);
      b.choose('smelter');
      foldCat(true);
      g.cam.distGoal = 22;
      // beside the room across the screen
      frame(bb.cx, bb.cz, 0.5);
      const [rx, ry] = scr(bb.cx, bb.cz);
      const tries = [[bb.x1 + 2.5, bb.cz], [bb.x0 - 2.5, bb.cz], [bb.cx, bb.z1 + 2.5], [bb.cx, bb.z0 - 2.5]]
        .map(([x, z]) => { const [sx, sy] = scr(x, z); return { x, z, k: Math.abs(sx - rx) - Math.abs(sy - ry) }; }).sort((a, c) => c.k - a.k);
      let out: unknown = null;
      for (const t of tries) {
        frame((bb.cx + t.x) / 2, (bb.cz + t.z) / 2, 0.5);
        ptr('pointermove', t.x, t.z);
        b.hoverAt(...scr(t.x, t.z), true);
        out = { at: [t.x, t.z], why: b.why, ghosts: b.ghosts.map((q) => [q.kind, q.ok, q.why]) };
        if (b.why === 'Needs a room') break;
      }
      return out;
    },
    async pen() {
      quiet();
      const r = room!, bb = boundsOf(r.outline);
      // a trough set in the middle (as its site finishes), then nothing in hand and the pointer on the floor
      const t = f.place('trough', Math.floor(bb.cx) - 1, Math.floor(bb.cz) - 1, 0, true);
      R.syncContents();
      if (!b.active) { b.open(null, 'select'); await frames(3); }
      b.open(null, 'select');
      foldCat(true);
      g.cam.distGoal = 18;
      frame(bb.cx, bb.cz, 0.48);
      R.cutaway(r.id, true);
      const x = bb.x0 + 0.6, z = bb.z1 - 0.6;
      ptr('pointermove', x, z, r.y);
      b.hoverAt(...scr(x, z, r.y), true);
      return { trough: !!t, contents: r.contents.length, text: r.classify().text };
    },
    /** why the checklist tooltip does or does not show (roomui.tooltip's conditions) */
    tipState() {
      const tip = document.querySelector('.kp-tip'), gp = b.ground, bp = (b as unknown as { bp?: { phase?: string } }).bp;
      return { phase: bp?.phase, kind: b.kind, tool: b.tool, moving: !!b.moving, over: g.input.overCanvas, m: [g.input.mx, g.input.my], ground: gp ? [+gp.x.toFixed(2), +gp.z.toFixed(2)] : null, at: gp ? R.set.at(gp.x, gp.z)?.id ?? null : null, renderHover: (f.render.hover as { kind?: string } | null)?.kind ?? null, sel: b.room.sel?.id ?? null, hover: b.room.hover?.id ?? null, tipOn: tip?.classList.contains('on') ?? null, tipText: tip?.textContent?.slice(0, 120) ?? null };
    },
    cut(on = true) { quiet(); R.cutaway(room!.id, on); return R.cutK(room!.id); },
    /** the DOOR tool over the wall metre across from the door: the door's ghost on it */
    async doorGhost() {
      quiet();
      const r = room!, door = r.openings.find((q) => q.kind === 'door');
      const segs = r.shell.plan.segs, d = segs.find((q) => q.key === door?.seg);
      const s = segs.filter((q) => !q.corner0 && !q.corner1 && (!d || q.nx * d.nx + q.nz * d.nz < 0.5)).sort((a, c) => Math.abs(a.along - a.sideLen / 2) - Math.abs(c.along - c.sideLen / 2))[0] ?? segs[1];
      if (!b.active) { b.open(null, 'select'); await frames(3); }
      const bb = boundsOf(r.outline);
      b.choose('door');
      R.cutaway(r.id, false);
      g.cam.distGoal = 14;
      frame(s.mx, s.mz, 0.5);
      const x = s.mx + s.nx * 0.3, z = s.mz + s.nz * 0.3;
      ptr('pointermove', x, z, r.y);
      b.hoverAt(...scr(x, z, r.y), true);
      const gh = f.render.group.getObjectByName('room-ghost');
      return { seg: s.key, why: b.room.why, opening: b.room.opening ? { kind: b.room.opening.kind, has: b.room.opening.has } : null, ghost: !!gh?.visible };
    },
    /** a finished room taken down: 75% of what was laid lies on the ground as item piles */
    evalDemolish() {
      const bb = boundsOf(spot!);
      let test: Room | null = null;
      for (let k = 0; k < 40 && !test; k++) test = R.place(outline({ x: bb.x0 - 8 - (k % 5) * 4, z: bb.z0 + 6 + Math.floor(k / 5) * 4, w: 3, d: 3 }), 'plank', { openings: [] });
      if (!test) return 'no test room';
      for (const [id, n] of Object.entries(test.shell.need)) test.shell.deliver(id, Math.ceil(n - 1e-6));
      test.shell.layAll();
      const laid = test.shell.consumed(), lit0 = R.supply.litter.length;
      const back = R.demolish(test);
      const piles = R.supply.litter.slice(lit0).map((l) => [l.id, l.n]);
      return { laid, refund: back, piles, gone: !R.set.byId(test.id) };
    },
    /** nothing completes without delivered units; a belt run places 0 tiles at once */
    async evalDelivery() {
      const out: Record<string, unknown> = {};
      // a room nobody delivers to: a builder works it for 1000 s, nothing is laid
      const bb = boundsOf(spot!);
      let test: Room | null = null;
      for (let k = 0; k < 40 && !test; k++) test = R.place(outline({ x: bb.x0 - 8 - (k % 5) * 4, z: bb.z0 + Math.floor(k / 5) * 4, w: 3, d: 3 }), 'plank', { openings: [] });
      if (test) {
        const laid = R.supply.lay(test, 1000, 'beast') + test.shell.work(1000, 'robot');
        out.roomUndelivered = { laid, stage: test.shell.stageName(), done: test.shell.done };
        test.shell.deliver('plank', 3);
        R.supply.lay(test, 1000, 'beast');
        out.roomThreeDelivered = { laidWorkS: +test.shell.laid.toFixed(2), cap: +test.shell.cap().toFixed(2), planWork: +test.shell.plan.work.toFixed(1), stage: test.shell.stageName(), done: test.shell.done };
        R.set.remove(test.id);
      }
      // a belt run dragged with the BUILD tool: ghost tiles (sites), no belts. A clear strip of 6 m near the room, on screen
      if (!b.active) { b.open(null, 'select'); await frames(3); }
      const belts0 = f.buildings.filter((q) => q.kind === 'belt1').length, sites0 = f.sites.list.length;
      b.choose('belt1');
      const runWhy: Record<string, number> = {};
      let strip: [number, number] | null = null;
      for (let rr = 4; rr < 32 && !strip; rr += 2) for (let k = 0; k < 20 && !strip; k++) {
        const x = Math.round(bb.cx + Math.cos((k / 20) * Math.PI * 2) * rr) - 3, z = Math.round(bb.cz + Math.sin((k / 20) * Math.PI * 2) * rr);
        let ok = true;
        for (let i = 0; i < 6 && ok; i++) {
          const w = f.why('belt1', x + i, z, 0) ?? (R.set.at(x + i + 0.5, z + 0.5) ? 'a room' : null);
          if (w) { runWhy[w] = (runWhy[w] ?? 0) + 1; ok = false; }
        }
        if (ok) strip = [x, z];
      }
      out.runWhy = runWhy; out.kind = b.kind;
      if (strip) { run.a = strip; run.b = [strip[0] + 5, strip[1]]; frame(strip[0] + 3, strip[1] + 0.5, 0.35); }
      const [ax, az] = run.a, [cx, cz] = run.b;
      ptr('pointermove', ax + 0.5, az + 0.5); b.hoverAt(...scr(ax + 0.5, az + 0.5), true);
      ptr('pointerdown', ax + 0.5, az + 0.5);
      ptr('pointermove', ax + 2.5, az + 0.5);
      ptr('pointermove', cx + 0.5, cz + 0.5); b.hoverAt(...scr(cx + 0.5, cz + 0.5), true);
      ptr('pointerup', cx + 0.5, cz + 0.5);
      const tiles = f.sites.list.filter((s) => s.kind === 'belt1');
      out.beltRun = { beltsPlacedAtOnce: f.buildings.filter((q) => q.kind === 'belt1').length - belts0, ghostTiles: f.sites.list.length - sites0, stages: [...new Set(tiles.map((s) => s.stage))] };
      // undelivered tiles do not finish however long they are worked
      const before = f.buildings.filter((q) => q.kind === 'belt1').length;
      for (const s of tiles) if (s.stage !== 'build') f.sites.work(s, 100, 1);
      out.undeliveredWorked = { finished: f.buildings.filter((q) => q.kind === 'belt1').length - before, stillSites: tiles.filter((s) => f.sites.list.includes(s)).length };
      // one tile delivered: 0.25 s of work is not enough, 0.5 s lays it
      const s0 = tiles.find((s) => s.stage !== 'build') ?? tiles[0];
      if (s0) {
        for (const [id, n] of f.sites.outstanding(s0)) { f.take(id, n); f.sites.deliver(s0, id, n); }
        const a = f.sites.work(s0, 0.25, 1), mid = f.buildings.filter((q) => q.kind === 'belt1').length - before;
        const c = f.sites.work(s0, 0.26, 1), end = f.buildings.filter((q) => q.kind === 'belt1').length - before;
        out.deliveredTile = { workNeed: s0.workNeed, after025: { done: a, belts: mid }, after051: { done: c, belts: end } };
      }
      b.open(null, 'select');
      return out;
    },
    /** a belt run dragged with the BUILD tool and left standing: 7 ghost tiles on screen, no belt */
    async runShot() {
      quiet();
      if (!b.active) { b.open(null, 'select'); await frames(3); }
      b.choose('belt1'); foldCat(true);
      const bb = boundsOf(room!.outline);
      let strip: [number, number] | null = null;
      for (let rr = 5; rr < 28 && !strip; rr++) for (let k = 0; k < 24 && !strip; k++) {
        const x = Math.round(bb.cx + Math.cos((k / 24) * Math.PI * 2) * rr) - 3, z = Math.round(bb.cz + Math.sin((k / 24) * Math.PI * 2) * rr);
        let ok = true;
        for (let i = -1; i < 8 && ok; i++) if (f.why('belt1', x + i, z, 0, true) || R.set.at(x + i + 0.5, z + 0.5)) ok = false;
        if (ok) strip = [x, z];
      }
      if (!strip) return 'no strip';
      const [ax, az] = strip, cx = ax + 6;
      g.cam.distGoal = 15;
      frame(ax + 3.5, az + 0.5, 0.5);
      ptr('pointermove', ax + 0.5, az + 0.5); b.hoverAt(...scr(ax + 0.5, az + 0.5), true);
      ptr('pointerdown', ax + 0.5, az + 0.5);
      ptr('pointermove', ax + 2.5, az + 0.5);
      ptr('pointermove', cx + 0.5, az + 0.5); b.hoverAt(...scr(cx + 0.5, az + 0.5), true);
      ptr('pointerup', cx + 0.5, az + 0.5);
      await frames(3);
      const on = (q: { kind: string; cx: number; cz: number }) => q.kind === 'belt1' && q.cz === az && q.cx >= ax && q.cx <= cx;
      const tiles = f.sites.list.filter(on);
      return { strip, ghostTiles: tiles.length, stages: [...new Set(tiles.map((s) => s.stage))], beltsAtOnce: f.buildings.filter(on).length };
    },
    /** a second room staked near the first, the drones let loose on it */
    room2() {
      const bb = boundsOf(spot!);
      let r2: Room | null = null;
      for (let rr = 6; rr < 30 && !r2; rr += 2) for (let a = 0; a < 16 && !r2; a++) {
        const o = outline({ x: Math.round(bb.cx + Math.cos(a / 16 * 6.283) * rr) - 1, z: Math.round(bb.cz + Math.sin(a / 16 * 6.283) * rr) - 1, w: 3, d: 3 });
        if (!R.siteWhy(o)) r2 = R.place(o, 'plank', { openings: [] });
      }
      R.supply.paused = false;
      (window as unknown as { __r2: Room | null }).__r2 = r2;
      if (r2) { const c = boundsOf(r2.outline); g.cam.lookAt(c.cx, c.cz, true); g.cam.distGoal = 20; g.cam.dist = 20; }
      return r2 ? { id: r2.id, need: r2.shell.need } : 'no room';
    },
    state2() {
      const r2 = (window as unknown as { __r2: Room | null }).__r2;
      return r2 ? { stage: r2.shell.stageName(), delivered: +r2.shell.deliveredFrac().toFixed(2), built: +r2.shell.builtFrac().toFixed(3), got: r2.shell.got, flights: R.supply.flights.map((q) => ({ phase: q.phase, item: q.item, n: q.n, stops: q.stops.length })) } : null;
    },
    state() { const r = room; return r ? { stage: r.shell.stageName(), built: r.shell.builtFrac(), text: r.classify().text, flights: R.supply.flights.length, cut: R.cutK(r.id), drones: (g.colony as unknown as { drones?: unknown[] })?.drones?.length } : null; },
    screen: scr,
  };
  (window as unknown as { __rq: typeof api; __rooms: unknown }).__rq = api;
  (window as unknown as { __rooms: unknown }).__rooms = { sys: R, game: g };
  void THREE;
}
