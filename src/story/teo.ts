// TEO'S LAST HALF HOUR (V9 2.2). The death is telegraphed and scripted around the colony's own pace:
//   0:15  he coughs (a subtitle and a hunched gesture; again every minute or two)
//   0:16  his O2 gauge appears over his head and falls
//   0:20  the storm builds: it starts once THE BEAST HAULS (PATH step 'hauls'); 45 s later the scene plays
//         (story/fallen.ts: the pen roof, the forced carry, his three last lines, black, rain, the grave)
//   0:40  the HARD CAP: if no beast hauls by then, Teo installs the tab himself (when a beast exists) and the storm
//         comes anyway
// After the death: PATH step 'teo_dies' (opens the rogue meter, the Memorial, the Colony Index), the ROGUE METER
// reveal with a HUNGER CRISIS (the storm spoiled the fodder; the herd's food drops), the Memorial room hook (his
// grave counts as a room's 'teo_grave' content) and Teo's notes (story/notes.ts) for every later PATH node.
//   installTeo(game, { path, director, quests, notes }) -> { state, tick(dt), toJSON(), load(d), dispose() }
// Game events: 'teo-cough', 'teo-o2' { o2 }, 'teo-storm', 'teo-dead' { grave }, 'rogue-meter-reveal', 'hunger-crisis'.
import * as THREE from 'three';
import type { Game } from '../game/game';
import { anyG, have, pay } from '../research/util';
import { herdOf, NODE, type Path } from '../research/path';
import type { Director } from './director';
import type { Quests } from './quests';
import type { Notes } from './notes';
import { placeGrave } from './fallen';
import { roomsOf } from '../rooms/system';

export const COUGH_AT = 15 * 60, O2_AT = 16 * 60, STORM_MIN = 20 * 60, HARD_CAP = 40 * 60, STORM_TO_SCENE = 45;
const COUGHS = ['(coughs) ...Dust. It is only the dust.', '(coughs) Six years of this air.', '(coughs, longer) Give me a minute.', "(coughs) Don't look at me like that."];
export interface TeoState { cough: number; nextCough: number; o2: number; o2On: boolean; storm: number; capped: boolean; dead: boolean; grave: { x: number; z: number } | null; crisis: boolean }

export function installTeo(g: Game, o: { path: Path; director: Director; quests: Quests; notes: Notes }) {
  const G = anyG(g), { path, director, quests, notes } = o;
  /** the play clock since the landing (the PATH's: saved with the colony; the world clock restarts each session) */
  const clock = () => path.played();
  const S: TeoState = { cough: 0, nextCough: COUGH_AT, o2: 41, o2On: false, storm: -1, capped: false, dead: false, grave: null, crisis: false };
  // (not under a playing scene: the strip would hold the line and play it after, too late)
  const say = (text: string) => { const gd = G.guide; if (!gd || gd.dead || document.body.classList.contains('cine-on')) return; G.subs?.say?.('guide', text); try { gd.actor.gesture('think'); } catch { /* actor */ } };
  // the O2 gauge: a small machined label over his head (pixel font), falling
  const gauge = document.createElement('div'); gauge.className = 'teo-o2 k7-t16'; gauge.style.display = 'none';
  if (!document.getElementById('teo-o2-css')) { const s = document.createElement('style'); s.id = 'teo-o2-css'; s.textContent = '.teo-o2{position:fixed;z-index:28;transform:translate(-50%,-100%);padding:3px 8px;background:#1a1612;border:2px solid #6a5a40;color:#ffb02a;box-shadow:0 2px 0 #000;pointer-events:none;white-space:nowrap}.teo-o2.low{color:#ff6a4a;border-color:#8a3a2a}body.cine-on .teo-o2,body.menu7 .teo-o2{display:none!important}'; document.head.append(s); }
  document.body.append(gauge);
  const head = new THREE.Vector3();
  let graveObj: { removeFromParent(): void } | null = null, roomT = 0;

  const startStorm = () => {
    if (S.storm >= 0 || S.dead) return;
    S.storm = clock();
    G.climate?.force?.(null, 'storm');
    director.calm(STORM_TO_SCENE + 360);
    say('That sky. Get the beasts under a roof.');
    G.emit?.('teo-storm', {});
  };
  // the scene finished: he is dead; the grave stays; the PATH and the story move on
  const onDead = (grave: { x: number; z: number } | null) => {
    if (S.dead) return;
    S.dead = true; S.grave = grave; gauge.remove();
    path.step('teo_dies');
    quests.beat('teo-dead');
    G.emit?.('teo-dead', { grave });
    // the rogue meter reveal, with the hunger crisis that makes it matter
    const n = NODE['rogue_meter'];
    notes.show({ big: true, kicker: "TEO'S NOTES", title: 'ROGUE METER', pic: n.card.pic, icon: n.icon, words: n.card.words, sub: 'THE STORM SPOILED THE FODDER. FEED THEM.' });
    hungerCrisis();
    G.emit?.('rogue-meter-reveal', {});
  };
  const hungerCrisis = () => {
    if (S.crisis) return; S.crisis = true;
    let lost = 0;
    for (const id of ['fodder', 'grass', 'hay', 'feed']) { const n = have(g, id); const k = Math.ceil(n * 0.7); if (k > 0 && pay(g, { [id]: k })) lost += k; }
    for (const b of herdOf(g)) if (b.needs) b.needs.food = Math.min(b.needs.food, 22);
    G.colony?.alert?.(lost ? `STORM DAMAGE: ${lost} FODDER SPOILED · HERD HUNGRY` : 'STORM DAMAGE: THE FORAGE IS SPOILED · HERD HUNGRY', 'warn');
    G.emit?.('hunger-crisis', { lost });
  };
  const offs: (() => void)[] = [];
  const on = (ev: string, fn: (d: any) => void) => { g.on(ev, fn); offs.push(() => (g as unknown as { off?(e: string, f: (d: any) => void): void }).off?.(ev, fn)); };
  on('story-event', (d: { id: string; phase: string; data?: { grave?: { x: number; z: number }; graveObj?: { removeFromParent(): void } } }) => {
    if (d?.id !== 'fallen' || d.phase !== 'end') return;
    graveObj = d.data?.graveObj ?? null;
    onDead(d.data?.grave ?? null);
  });
  // Teo's words for every PATH node; his notebook once he is gone
  path.on('unlock', (d: { id: string }) => {
    const n = NODE[d.id]; if (!n) return;
    if (!S.dead && G.guide && !G.guide.dead) say(n.card.words);
    else if (S.dead && d.id !== 'rogue_meter') notes.show({ kicker: "TEO'S NOTES", title: n.name, pic: n.card.pic, icon: n.icon, words: n.card.words });
  });

  const tick = (dt: number) => {
    if (dt <= 0) return;
    const t = clock();
    if (S.dead) {
      // a saved run: he stays gone; his grave counts as a Memorial room's content when a room stands round it
      if (G.guide && !G.guide.dead) { G.guide.dead = true; try { G.guide.model.rig.root.visible = false; } catch { /* model */ } }
      if (S.grave && !graveObj) graveObj = placeGrave(g, S.grave);
      roomT += dt;
      if (roomT > 2 && S.grave) { roomT = 0; graveInRoom(g, S.grave); }
      return;
    }
    const hauled = path.done('hauls');
    // the telegraph: never skipped, only pulled earlier when the beast hauls early
    if (t >= S.nextCough || (hauled && S.cough === 0)) { say(COUGHS[S.cough % COUGHS.length]); S.cough++; S.nextCough = t + 75 + Math.random() * 45; G.emit?.('teo-cough', { n: S.cough }); }
    if (!S.o2On && (t >= O2_AT || (hauled && S.cough > 0))) { S.o2On = true; say("My filter's tired. It has been tired a long time."); }
    if (S.o2On) {
      S.o2 = Math.max(9, S.o2 - dt * (S.storm >= 0 ? 0.25 : 0.012));
      const gd = G.guide;
      if (gd && !gd.dead) {
        gd.head(head); const [sx, sy, ok] = G.screenOf(head.x, head.y + 0.55, head.z);
        gauge.style.display = ok ? '' : 'none'; gauge.style.left = Math.round(sx) + 'px'; gauge.style.top = Math.round(sy) + 'px';
        gauge.textContent = `TEO · O2 ${Math.round(S.o2)}%`; gauge.classList.toggle('low', S.o2 < 25);
      }
    }
    // the hard cap: Teo puts the tab in himself if there is a beast to put it in
    if (!hauled && t >= HARD_CAP && !S.capped) {
      S.capped = true;
      if (herdOf(g).length) { say('Watch. Like this. Gently.'); path.step('hauls'); }
      startStorm();
    }
    if (path.done('hauls') && S.storm < 0 && S.o2On) startStorm();
    if (S.storm >= 0 && t - S.storm >= STORM_TO_SCENE && !director.busy && !director.done.has('fallen')) director.trigger('fallen');
  };
  return {
    state: S, tick,
    /** QA and tests: jump the telegraph to now */
    hurry() { S.nextCough = 0; if (!S.o2On) S.o2On = true; },
    toJSON: () => ({ ...S }),
    load(d: Partial<TeoState> | null | undefined) { if (d && typeof d === 'object') Object.assign(S, d); if (S.dead) gauge.remove(); },
    dispose() { gauge.remove(); for (const f of offs) f(); },
  };
}

/** a room standing round the grave holds it as content 'teo_grave' (rooms/classify: the Memorial's key); the board with
 *  his portrait (research/world.ts, CI 1) is the Memorial's poster when it stands in the same room. Both are a content
 *  source of the rooms system: it rebuilds every room's contents twice a second, and contents pushed in by hand were
 *  gone half a second later (no Memorial was ever typed) */
const graveSources = new WeakSet<object>();
function graveInRoom(g: Game, at: { x: number; z: number }) {
  const R = roomsOf(g); if (!R || graveSources.has(R)) return;
  graveSources.add(R);
  let board: { position: { x: number; z: number } } | null = null;
  R.contentSources.push(() => {
    board ??= g.world.scene.getObjectByName('path:memorial-poster') ?? null;
    return [{ defId: 'teo_grave', x: at.x, z: at.z }, ...(board ? [{ defId: 'poster_teo_board', x: board.position.x, z: board.position.z }] : [])];
  });
  R.syncContents();
}
