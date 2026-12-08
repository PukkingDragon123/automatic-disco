// A QA autopilot for the asteroid base (?auto=1 on space.html, the 10-minute eval, the screenshot runs). It plays like a
// careful player through the public commands only (markRect, place, drawRoom, orderDrone): tunnels to the ice, ore and
// carbon pockets and a gallery under the crust, then the machines in goal order, a quarters chamber with a bulkhead,
// solar wings along the crust, a drone bay and a miner then a hauler, a cargo hold, a lab. Spots are searched, never
// hard-coded: a machine goes where it can be reached and does not cut the tunnels in two.
import { N, K, DIGGABLE } from './grid';
import { BUILD, type BuildId, type RoomType } from '../data/build';
import type { Base } from './sim';

interface Chamber { x: number; y: number; w: number; h: number; door: number; type: RoomType; stage: number }
export class Bot {
  private next = 0;
  private plan: string[] = [];
  private chambers: Chamber[] = [];
  private reserved = new Set<number>();
  log: string[] = [];
  constructor(private b: Base) {}

  update(dt: number) {
    this.next -= dt; if (this.next > 0) return;
    this.next = 1.5;
    const b = this.b;
    if (b.lost) return;
    if (b.t < 2 && !this.plan.length) this.opening();
    this.build();
    for (const c of this.chambers) this.chamber(c);
  }

  // -------------------------------------------------------------- the opening digs
  private opening() {
    const b = this.b, g = b.grid, cx = b.cx, cy = b.cy;
    this.plan = ['ice_melter', 'electrolyzer', 'solar', 'battery', 'hydroponics', 'solar', 'hydroponics', 'room:quarters', 'solar', 'electrolyzer', 'solar', 'drone_bay',
      'drone:miner', 'solar', 'water_tank', 'battery', 'room:cargo', 'drone:hauler', 'room:lab', 'mess_table'];
    // west to the ice, east into the ore, south to the carbon
    b.markRect(cx - 4, cy, cx - 8, cy); b.markRect(cx - 4, cy - 1, cx - 6, cy - 1);
    b.markRect(cx + 4, cy - 1, cx + 7, cy - 1); b.markRect(cx + 4, cy, cx + 6, cy);
    b.markRect(cx, cy + 3, cx + 1, cy + 4);
    // a shaft north to the crust and a gallery under it (solar wings mount on the crust above)
    let top = cy; while (top > 0 && g.kind[g.idx(cx, top - 1)] !== K.CRUST && g.kind[g.idx(cx, top - 1)] !== K.VOID) top--;
    b.markRect(cx - 1, cy - 3, cx, top);
    for (let x = cx - 5; x <= cx + 5; x++) for (let y = top - 1; y <= top + 2; y++) {
      if (!g.inb(x, y) || !DIGGABLE(g.k(x, y))) continue;
      const nearCrust = [[1, 0], [-1, 0], [0, -1], [0, 1]].some(([dx, dy]) => g.k(x + dx, y + dy) === K.CRUST);
      if (nearCrust || (y === top && Math.abs(x - cx) <= 5)) b.markDig(g.idx(x, y), true);
    }
    this.say('opening digs marked');
  }

  // -------------------------------------------------------------- building in order
  private build() {
    const b = this.b;
    // keep a few spare marks so the diggers never run dry (more ore and carbon as the base grows)
    // (heaps of a full store wait on the floor for good: they do not count, or a full ore store stopped all digging
    // and the carbon the lab needed was never cut)
    const cap = b.caps(), waiting = [...b.piles.values()].filter((p) => b.res[p.mat] < cap[p.mat] - 1).length;
    if (b.t > 60 && this.marks() < 4 && waiting < 10) { this.moreDigs(); this.moreDigs(); }
    const step = this.plan[0]; if (!step) return;
    if (step.startsWith('room:')) {
      const type = step.slice(5) as RoomType;
      if (!b.unlocked.has(step)) return;
      if (this.chambers.some((c) => c.type === type)) { this.plan.shift(); return; }
      const c = this.findChamber(type);
      if (c) { this.chambers.push(c); this.say(`chamber for ${type} at ${c.x},${c.y}`); this.plan.shift(); }
      return;
    }
    if (step.startsWith('drone:')) {
      const kind = step.slice(6) as 'miner' | 'hauler';
      if (!b.unlocked.has(step)) return;
      const bay = b.buildings.find((q) => q.def === 'drone_bay' && q.done && !q.order);
      if (!bay) return;
      if (!b.orderDrone(bay.id, kind)) { this.say(`ordered a ${kind}`); this.plan.shift(); }
      return;
    }
    const id = step as BuildId;
    if (!b.unlocked.has(id)) return;
    // wait for the last site to be raised before paying for the next (one thing at a time, like a player)
    if (b.buildings.some((q) => !q.done && q.def !== 'pod') && id !== 'solar') return;
    const at = this.spot(id);
    if (at && b.place(id, at[0], at[1], at[2]) >= 0) { this.say(`placed ${id} at ${at[0]},${at[1]}`); this.plan.shift(); }
  }
  /** marks a digger can reach now */
  private marks() { let n = 0; const b = this.b, g = b.grid; for (let i = 0; i < N * N; i++) if (g.mark[i] && g.nb4(i).some((j) => b.walkable(j))) n++; return n; }
  /** mark the nearest unmarked ore / carbon / ice face (whichever stock is lowest) */
  private moreDigs() {
    const b = this.b, g = b.grid;
    const cap = b.caps(), full = (m: 'ore' | 'carbon' | 'ice') => b.res[m] >= cap[m] - 1;
    const want = (b.res.carbon < b.res.ore * 0.4 || full('ore')) && !full('carbon') ? K.CARBON : b.res.ice < 20 && !full('ice') ? K.ICE : full('ore') ? K.ICE : K.ORE;
    let best = -1, bd = 1e9;
    for (let i = 0; i < N * N; i++) {
      if (g.mark[i] || this.reserved.has(i) || !DIGGABLE(g.kind[i])) continue;
      if (!g.nb4(i).some((j) => b.walkable(j))) continue;
      const x = i % N, y = (i / N) | 0, d = Math.hypot(x - b.cx, y - b.cy) + (g.kind[i] === want ? 0 : g.kind[i] === K.ROCK ? 12 : 6);
      if (d < bd) { bd = d; best = i; }
    }
    if (best >= 0) { b.markDig(best, true); this.say(`marked ${best % N},${(best / N) | 0}`); }
  }

  // -------------------------------------------------------------- spots
  /** a place for a building: reachable, against a wall if it can be, not cutting the floor in two */
  private spot(id: BuildId, inside?: Chamber): [number, number, number] | null {
    const b = this.b, g = b.grid, d = BUILD[id];
    let best: [number, number, number] | null = null, bs = 1e9;
    const before = this.reach();
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) for (let rot = 0; rot < (d.w !== d.h ? 2 : 1); rot++) {
      if (inside && (x < inside.x || y < inside.y || x + (rot ? d.h : d.w) > inside.x + inside.w || y + (rot ? d.w : d.h) > inside.y + inside.h)) continue;
      const dist = Math.hypot(x - b.cx, y - b.cy);
      if (dist > 24) continue;
      if (b.canPlace(id, x, y, rot)) continue;
      const fp = { x, y, ...b.size(id, rot) };
      const tiles = b.tiles(fp);
      if (!inside && tiles.some((i) => g.room[i] >= 0 || this.reserved.has(i))) continue;
      // keep tunnel mouths and dig faces clear
      if (!d.onCrust && tiles.some((i) => g.nb4(i).some((j) => g.mark[j] === 1))) continue;
      let open = 0; for (const i of tiles) for (const j of g.nb4(i)) if (b.walkable(j) && !tiles.includes(j)) open++;
      const s = dist * (d.onCrust ? 0.5 : 0.3) + open * 1.2 + (inside ? 0 : 0);
      if (s >= bs) continue;
      if (!d.onCrust && !this.keepsConnected(tiles, before)) continue;
      bs = s; best = [x, y, rot];
    }
    return best;
  }
  /** how many floor tiles the lander can reach */
  private reach(block?: Set<number>): number {
    const b = this.b, pod = b.podB(); if (!pod) return 0;
    const seen = new Uint8Array(N * N), q: number[] = [];
    for (const a of b.access(pod)) if (!block?.has(a)) { seen[a] = 1; q.push(a); }
    let n = 0;
    while (q.length) {
      const i = q.pop()!; n++;
      for (const j of b.grid.nb4(i)) if (!seen[j] && b.walkable(j) && !block?.has(j)) { seen[j] = 1; q.push(j); }
    }
    return n;
  }
  private keepsConnected(tiles: number[], before: number) {
    const block = new Set(tiles);
    const lost = tiles.filter((i) => this.b.walkable(i)).length;
    return this.reach(block) >= before - lost;
  }

  // -------------------------------------------------------------- rooms: a chamber dug into the rock, one bulkhead
  private findChamber(type: RoomType): Chamber | null {
    const b = this.b, g = b.grid, w = 3, h = 3;
    let best: Chamber | null = null, bd = 1e9;
    const busy = (i: number) => g.mark[i] === 1 || this.reserved.has(i) || g.kind[i] === K.FLOOR;
    for (let y = 2; y < N - 2 - h; y++) for (let x = 2; x < N - 2 - w; x++) {
      const dist = Math.hypot(x + 1 - b.cx, y + 1 - b.cy); if (dist > 14 || dist >= bd) continue;
      let ok = true;
      for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w && ok; xx++) { const i = g.idx(xx, yy); if (!DIGGABLE(g.kind[i]) || busy(i)) ok = false; }
      if (!ok) continue;
      // the ring: rock everywhere except one door tile that touches a walkable tunnel
      const ring: number[] = [];
      for (let xx = x; xx < x + w; xx++) ring.push(g.idx(xx, y - 1), g.idx(xx, y + h));
      for (let yy = y; yy < y + h; yy++) ring.push(g.idx(x - 1, yy), g.idx(x + w, yy));
      if (ring.some((i) => g.kind[i] === K.FLOOR || g.kind[i] === K.VOID || g.mark[i] === 1 || this.reserved.has(i))) continue;
      // the door tile is a ring tile (dug) next to a walkable tunnel tile outside
      let door = -1;
      for (const i of ring) {
        if (!DIGGABLE(g.kind[i])) continue;
        const outside = g.nb4(i).filter((j) => b.walkable(j));
        if (outside.length === 1 && g.nb4(i).filter((j) => g.kind[j] === K.FLOOR).length === 1) { door = i; break; }
      }
      if (door < 0) continue;
      bd = dist; best = { x, y, w, h, door, type, stage: 0 };
    }
    if (best) {
      const c = best;
      b.markRect(c.x, c.y, c.x + c.w - 1, c.y + c.h - 1); b.markDig(c.door, true);
      for (let yy = c.y - 1; yy <= c.y + c.h; yy++) for (let xx = c.x - 1; xx <= c.x + c.w; xx++) this.reserved.add(g.idx(xx, yy));
    }
    return best;
  }
  private chamber(c: Chamber) {
    const b = this.b, g = b.grid;
    const furniture: Record<RoomType, BuildId[]> = { quarters: ['bunk', 'bunk'], mess: ['mess_table'], lab: ['lab_bench'], medbay: ['med_bed'], workshop: ['fabricator'], cargo: ['storage_rack', 'storage_rack'] };
    let dug = g.kind[c.door] === K.FLOOR;
    for (let yy = c.y; yy < c.y + c.h; yy++) for (let xx = c.x; xx < c.x + c.w; xx++) if (g.k(xx, yy) !== K.FLOOR) dug = false;
    if (!dug) return;
    if (c.stage === 0) {
      if (b.drawRoom(c.type, c.x, c.y, c.x + c.w - 1, c.y + c.h - 1) >= 0) { c.stage = 1; this.say(`room ${c.type}`); }
      return;
    }
    if (c.stage === 1) {
      const have = b.buildings.filter((q) => q.def === furniture[c.type][0] && q.x >= c.x && q.y >= c.y && q.x < c.x + c.w && q.y < c.y + c.h).length;
      const need = furniture[c.type].length;
      if (have < need) {
        if (!b.unlocked.has(furniture[c.type][0])) return;
        // furniture along the back wall (away from the door)
        const id = furniture[c.type][have];
        const dx = c.door % N, dy = (c.door / N) | 0;
        let best: [number, number] | null = null, bs = -1;
        for (let yy = c.y; yy < c.y + c.h; yy++) for (let xx = c.x; xx < c.x + c.w; xx++) {
          if (b.canPlace(id, xx, yy, 0)) continue;
          const s = Math.hypot(xx - dx, yy - dy) + (xx === c.x + 1 && yy === c.y + 1 ? -10 : 0);
          if (s > bs && this.keepsConnected([g.idx(xx, yy)], this.reach())) { bs = s; best = [xx, yy]; }
        }
        if (best && b.place(id, best[0], best[1], 0) >= 0) this.say(`${id} in ${c.type}`);
        return;
      }
      if (b.unlocked.has('door') && !b.canPlace('door', c.door % N, (c.door / N) | 0, 0)) { b.place('door', c.door % N, (c.door / N) | 0, 0); this.say(`bulkhead for ${c.type}`); c.stage = 2; }
    }
  }
  private say(s: string) { this.log.push(`${this.b.t.toFixed(0).padStart(4)}s ${s}`); }
}
