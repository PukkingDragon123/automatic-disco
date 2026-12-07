// JUICE in the game (V9.md 4; game.ts installs every src/<dir>/system.ts). What it hooks:
//   a construction site finished   the machine drops in on the V9 curve with dust, a thunk and (2 t and up) a shake
//                                  (build mode's own drops go through dropIn from ui/build/bpmode.ts)
//   beasts                         birth puff + squash, implant sparks + weld + eye glow, rogue vignette + alarm bell
//                                  (beasts.ts), and each species' own recorded call (sounds.ts, via the ranch)
//   rooms                          a door's hinge creaks as it swings; a plank shed being built gets the odd saw
//                                  stroke, a sheet-iron or steel one the odd clank (the toks are rooms/juice.ts)
//   Teo                            his cough is heard ('teo-cough'); his storm starts with a jolt ('teo-storm')
// Other juice lives where it is drawn: the camera's trauma shake (shake.ts, read by RtsCam and the cinema rig), the
// persistent ground marks and the rain bed (game/details.ts), the button press and panel slides (ui/kit).
import type { Game } from '../game/game';
import { sfx } from '../audio/audio';
import { ranchOf } from '../beasts/ranch';
import { archetypeOf } from '../beasts/archetypes';
import { roomsOf } from '../rooms/system';
import type { Room } from '../rooms/rooms';
import type { FBuilding } from '../factory/factory';
import { dropIn, massOf } from './place';
import { installBeastJuice } from './beasts';
import { setCallArchetype } from './sounds';
import { shakeStorm } from './shake';

const RUN = /^(belt|pipe|found|splitter|merger|wall)/;

export function install(g: Game) {
  installBeastJuice(g);
  // a spliced body calls with its archetype's voice (a Dungbull bellows like a bull, a Fourhand chatters)
  setCallArchetype((c) => {
    const R = ranchOf(g); if (!R) return null;
    for (const rt of R.rt.values()) if (rt.c === c) return archetypeOf(rt.b.genome)?.id ?? null;
    return null;
  });
  // a finished construction site: the machine lands (sites.ts sets rise 0.6 right after place(); a loaded one is 1)
  g.on('built', (e: { kind: string; x: number; z: number }) => {
    if (RUN.test(e.kind)) return;
    queueMicrotask(() => {
      const b = findBuilding(g, e.kind, e.x, e.z);
      if (b && b.rise >= 0.55 && b.rise < 1 && (b as unknown as { jz?: unknown }).jz === undefined) void dropIn(g, { b }, { massT: massOf(e.kind) });
    });
  });
  // Teo: the cough (recorded) where he stands; the storm's first jolt
  g.on('teo-cough', () => {
    const gd = (g as unknown as { guide?: { dead?: boolean; head(v?: unknown): { x: number; z: number } } }).guide;
    let v = 0.7;
    try { if (gd && !gd.dead) { const h = gd.head(); v = Math.max(0.3, g.audible(h.x, h.z)); } } catch { /* no guide */ }
    sfx('cough', 1, v);
  });
  g.on('teo-storm', () => shakeStorm(0.3));
  // rooms: hooked on the first frame (the rooms system installs after this one)
  let roomsHooked = false, lastSaw = 0, lastClank = 0, n = 0;
  g.update$.push(() => {
    if (roomsHooked) return;
    const R = roomsOf(g); if (!R) return;
    roomsHooked = true;
    R.view.onDoor = (_r: Room, x: number, z: number, open: boolean) => { const v = g.audible(x, z); if (v > 0.03) sfx('door-creak', open ? 1 : 1.12, (open ? 0.5 : 0.35) * v); };
  });
  g.on('room-piece', (e: { room: Room }) => {
    const r = e.room, now = performance.now(); n++;
    const b = r.outline.rects[0], v = b ? g.audible(b.x + b.w / 2, b.z + b.d / 2) : 0;
    if (v < 0.05) return;
    if (r.mat === 'plank' && n % 6 === 0 && now - lastSaw > 1800) { lastSaw = now; sfx('saw', 1, 0.45 * v); }
    else if ((r.mat === 'sheet_iron' || r.mat === 'steel') && n % 4 === 0 && now - lastClank > 900) { lastClank = now; sfx('clank', 1, 0.4 * v); }
  });
}

function findBuilding(g: Game, kind: string, x: number, z: number): FBuilding | null {
  const f = (g as unknown as { factory?: { buildings: FBuilding[] } }).factory;
  if (!f) return null;
  for (let i = f.buildings.length - 1; i >= 0; i--) { const b = f.buildings[i]; if (b.kind === kind && b.x === x && b.z === z) return b; }
  return null;
}
