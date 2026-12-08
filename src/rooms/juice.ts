// ROOM JUICE (V9.md 4, "Room build-up"): a room is felt going up, and nothing shakes the camera for it.
//   a member laid   every board, stud, course or sheet sliding into place knocks once in its material: a tok per
//                   delivered unit as the builders lay it (at most one every 90 ms, quieter with distance)
//   completion      a ring of dust rolls out along every wall metre (3D grit and the kit's pixel dust), the roof
//                   settles (RoomsView.settle), three recorded hammer blows (src/juice/sounds.ts) and a bell, and
//                   "PLANK ROOM ✓" (or its type, "WORKSHOP ✓") pops over the roof
//   a new type      a finished room furnished into a Workshop, a Pen ...: the bell and "WORKSHOP ✓"
//   the stake-out   the batter boards drop in (the view); ui/build/roomtool.ts adds the dust ring and the thunk
//
//   installJuice(game, R)      rooms/system.ts; listens to 'room-piece' and 'room-stage', polls the types twice a second
//   popOver(game, room, text)  the rising, fading label over a room (also used by the ROOM tool)
import type { Game } from '../game/game';
import type { RoomsSystem } from './system';
import type { Room } from './rooms';
import { boundsOf } from './grid';
import { ROOM_TYPE } from './classify';
import { SHELL_MATS, type ShellMatId } from './materials';
import { landSfx } from '../world/resources3d/sound';
import type { Sound } from '../world/resources3d/forms';
import { uiSfx } from '../ui/kit/sound';
import { placeDust, juiceNow } from '../ui/kit/juice';
import { sfx } from '../audio/audio';
import '../juice/sounds';
import { groundDust, dustRamp } from '../juice/dust';
import { csfx } from '../ui/cineAudio';
import { pixelTicks } from '../ui/build/ticks';

/** the knock of each shell material, and of the fittings' own items */
const KNOCK: Record<ShellMatId, Sound> = { plank: 'wood', brick: 'stone', sheet_iron: 'metal', concrete: 'stone', steel: 'metal' };
const DUST: Record<ShellMatId, number> = { plank: 0xb89a6c, brick: 0xa8705a, sheet_iron: 0x9a958c, concrete: 0xb4ae9e, steel: 0x9a958c };
const POP_OK = '#c7e6ce', POP_ROOM = '#eecc8e';

/** how well the camera hears a room: 1 close up, 0 past ~45 m from the view's focus or zoomed far out */
function audible(g: Game, r: Room) {
  const b = boundsOf(r.outline), c = g.cam as unknown as { target: { x: number; z: number }; dist: number };
  const d = Math.hypot(b.cx - c.target.x, b.cz - c.target.z) + Math.max(0, c.dist - 14) * 0.6;
  return Math.max(0, Math.min(1, 1.15 - d / 40));
}

/** a word over a room: it pops (0.6 to 1.15 to 1), rises 46 px and fades (the kit's pixel type, outlined) */
export function popOver(g: Game, r: Room, text: string, color = POP_OK) {
  // over the room when the room is in view; zoomed in close, the word comes down to the top of the view, not off it
  const b = boundsOf(r.outline), [gx, gy, gok] = g.screenOf(b.cx, r.y, b.cz);
  if (!gok || gx < -100 || gy < -60 || gx > innerWidth + 100 || gy > innerHeight + 60) return;
  const [ax, ay, ok] = g.screenOf(b.cx, r.y + 4.2, b.cz), sx = ok ? ax : gx, sy = Math.max(64, ok ? ay : gy);
  const e = document.createElement('div');
  e.className = 'k7-t32 rj-pop';
  e.textContent = text;
  pixelTicks(e, 2, false);
  Object.assign(e.style, { position: 'fixed', left: Math.round(sx) + 'px', top: Math.round(sy) + 'px', zIndex: '40', pointerEvents: 'none', color, transform: 'translate(-50%, 0) scale(0.6)', opacity: '0' });
  document.body.append(e);
  const t0 = juiceNow(), T = 1900;
  const step = () => {
    const t = (juiceNow() - t0) / T;
    if (t >= 1 || !e.isConnected) { e.remove(); return; }
    // the pop (ease-out-back over the first 0.25 s), a hold, then a rise and a fade
    const u = Math.min(1, t * T / 250), s = u < 1 ? 0.6 + 0.55 * Math.sin(u * Math.PI * 0.5) - 0.15 * Math.sin(u * Math.PI) : 1;
    const rise = t < 0.45 ? 0 : (t - 0.45) / 0.55;
    e.style.transform = `translate(-50%, ${Math.round(-rise * 46)}px) scale(${(Math.round(s * 20) / 20).toFixed(2)})`;
    e.style.opacity = String(t < 0.04 ? t / 0.04 : t > 0.75 ? Math.max(0, 1 - (t - 0.75) / 0.25) : 1);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** the completion: dust round the walls, the roof settles, hammer, hammer, hammer, bell, and the name */
export function finishJuice(g: Game, R: RoomsSystem, r: Room) {
  const plan = r.shell.plan, bb = boundsOf(r.outline), col = groundDust(g, bb.cx, bb.cz);
  // soft puffs of the ground's dust out from under every wall metre (and a little of the shell's own sawdust or grit)
  for (const s of plan.segs) g.fx.dust(s.mx + s.nx * 0.3, r.y + 0.06, s.mz + s.nz * 0.3, 3, s.i % 3 ? col : DUST[r.mat] ?? col, { rx: 0.25, speed: 0.9, up: 0.35, size: 3, life: 0.9 });
  // the perimeter dust ring in the kit's pixel dust: it rolls out from under the walls round the near side and the
  // ends (the outline's corners on screen are its footprint; the far wall's dust is the 3D puffs above)
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, on = true;
  for (const [x, z] of [[bb.x0, bb.z0], [bb.x1, bb.z0], [bb.x1, bb.z1], [bb.x0, bb.z1]]) { const [sx, sy, ok] = g.screenOf(x, r.y + 0.05, z); on &&= ok; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
  if (on) placeDust((x0 + x1) / 2, (y0 + y1) / 2, Math.min(0.85, 0.4 + (bb.w * bb.d) / 60), { ground: dustRamp(col), sound: false, scale: Math.max(0.8, Math.min(1.6, 0.6 + (x1 - x0) / 400)), foot: [Math.max(8, (x1 - x0) / 2), Math.max(4, (y1 - y0) / 2)] });
  R.view.settle(r.id);
  const v = audible(g, r);
  if (v > 0.02) {
    const knock = KNOCK[r.mat] ?? 'wood';
    // three recorded hammer blows on the last nail, then the bell
    [0, 170, 340].forEach((ms, i) => setTimeout(() => { sfx('hammer', 1 + i * 0.03, 0.85 * v); landSfx(knock, 0.3, v * 0.45); }, ms));
    setTimeout(() => csfx('chime', 0.9 * v, 1), 560);
  }
  const t = r.type;
  popOver(g, r, `${(t ? ROOM_TYPE[t].name : `${SHELL_MATS[r.mat].name} room`).toUpperCase()} ✓`, t ? POP_OK : POP_ROOM);
}

export function installJuice(g: Game, R: RoomsSystem) {
  let lastTok = 0;
  g.on('room-piece', (e: { room: Room }) => {
    const now = performance.now(), r = e.room;
    if (now - lastTok < 90) return;
    const v = audible(g, r); if (v < 0.03) return;
    lastTok = now;
    landSfx(KNOCK[r.mat] ?? 'wood', 0.12 + Math.random() * 0.1, v * 0.55);
  });
  // a finished room that becomes a type (furnished): its name pops with the bell
  const types = new Map<number, string | null>();
  g.on('room-stage', (e: { room: Room; stage: string }) => { if (e.stage === 'done') { finishJuice(g, R, e.room); types.set(e.room.id, e.room.type); } });
  let t = 0;
  g.update$.push((dt) => {
    if ((t -= dt) > 0) return;
    t = 0.5;
    for (const r of R.set.list) {
      const ty = r.done ? r.type : null, was = types.get(r.id);
      types.set(r.id, ty);
      if (was === undefined || !ty || ty === was) continue;
      const v = audible(g, r);
      if (v > 0.02) { csfx('chime', 0.8 * v, 1.06); uiSfx('confirm', 0.5 * v); }
      popOver(g, r, `${ROOM_TYPE[ty].name.toUpperCase()} ✓`, POP_OK);
    }
    for (const id of [...types.keys()]) if (!R.set.byId(id)) types.delete(id);
  });
}
