// SHIP TYCOON v8 · the MERIDIAN as a management game (the user: "make it feel like an RTS / tycoon game, and you start
// with a small room in the ship, you only have access to that"). Installed on every ShipHub (hub.ts):
//   STORY   a new expedition plays UNIT 07's first day in the lab (the intro, boot to repair); the breach trips the
//           LOCKDOWN: every bulkhead slams shut, the reactor scrams, and only the lab is left, with Dr. Solano and
//           Patch Kowalczyk. Deck by deck the ship is repaired open; the BRIDGE frees the captain and the pilot and plays
//           the monitor beat, the HANGAR frees Mamani and Kristiansen and plays the pod build, then the drop.
//   STATE   state.ts (the economy, kept in run.flags['ship.v8']), LOOKS looks.ts (sealed decks, levels, modules,
//           alarms in 3D), UI ui.ts (the bar, roster, card, deck bar, objective, alerts, pins).
//   CREW    the crew life follows it through a gate (life.ts CrewGate): sealed decks are out of bounds, the trapped wait
//           in the dark, posted crew work at their posts, jobs walk someone to the work.
// QA: ?ship8=fresh (the lockdown, no story) | open (every deck open) | pre (before the lockdown); __ty (the Tycoon).
import * as THREE from 'three';
import type { ShipHub } from '../hub';
import { ROOMS, type RoomId } from '../layout';
import { Tycoon, runStore, type Store } from './state';
import { Looks, workSpot } from './looks';
import { TycoonUI } from './ui';
import { SEC, SEC_IDS, type SecId } from './data';
import { crew } from '../../crew/index';
import { crewState } from '../../crew/state';
import { CREW_IDS, type CrewId, type Act } from '../../crew/roster';
import { CREW_SKILLS, TRAPPED_IN } from '../../crew/skills';
import type { CrewGate } from '../../crew/life';
import { uiSfx } from '../../../ui/kit/sound';
import { csfx } from '../../../ui/cineAudio';
import { shipLander } from '../index';

export interface TycoonHub {
  ty: Tycoon; looks: Looks; ui: TycoonUI;
  /** the management UI is up (inside, the ship running, no cinematic) */
  uiOn(): boolean;
  /** a key while the UI is up (true: used) */
  key(e: KeyboardEvent): boolean;
  /** Esc / right click: true when the UI stepped back itself */
  back(): boolean;
  /** a click on nothing in the cutaway (the corridor, else clear the selection) */
  clickEmpty(): void;
  /** the lockdown sequence (after the intro, or at once when it was seen) */
  lockdown(): Promise<void>;
}
const JOB_ACT: Record<RoomId, Act> = { lab: 'work', core: 'work', bridge: 'pilot', engineering: 'repair', workshop: 'repair', medbay: 'treat', mess: 'cook', cargo: 'inventory', quarters: 'read' };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function installTycoon(hub: ShipHub, store?: Store): TycoonHub {
  const qa = new URLSearchParams(location.search).get('ship8');
  if (qa) { try { localStorage.removeItem('oddworld.ship8'); } catch { /* */ } }
  const st = store ?? runStore(null);
  const ty = new Tycoon(st, { newGame: hub.isNewGame || qa === 'fresh' || qa === 'pre' });
  if (qa === 'fresh' || qa === 'open') { if (qa === 'fresh') ty.lockdown(); }
  const looks = new Looks(hub, ty);
  const ui = new TycoonUI(hub, ty, looks);
  (window as unknown as { __ty: Tycoon; __tyCrew: () => unknown }).__ty = ty;
  (window as unknown as { __tyCrew: () => unknown }).__tyCrew = () => { const l = crew.life(hub as never) as unknown as { agents: Map<string, { room: string; wantKey: string; actor: { x: number; z: number } }> } | null; return l ? [...l.agents.entries()].map(([k, a]) => `${k}:${a.room}:${a.wantKey}:${a.actor.x.toFixed(1)},${a.actor.z.toFixed(1)}`) : null; };
  // the room lights follow the decks: sealed dark, switched off dim, power short dimmer, each level brighter
  hub.lightK = (id: RoomId) => {
    const s = ty.sec(id), o = ty.running ? ty.secOut(id) : null;
    const lvl = 1 + 0.1 * (s.lvl - 1), pk = o ? (s.on ? 0.65 + 0.35 * o.pk : 0.3) : 1;
    return (looks.lightK.get(id) ?? 1) * (s.open || !ty.running ? lvl * pk : 1);
  };
  // a run from before v8 (every deck open): the crew take the posts they are best at
  if (ty.legacy && !Object.keys(ty.s.assign).length) {
    for (const c of CREW_IDS) { const sk = CREW_SKILLS[c].skills; const best = SEC_IDS.filter((id) => SEC[id].skill && ty.posted(id).length < ty.posts(id)).sort((a, b) => sk[SEC[b].skill!] - sk[SEC[a].skill!])[0]; if (best) ty.assign(c, best); }
  }
  let cine = false, inLock = false;
  const uiOn = () => ty.running && !cine && !inLock && (hub.mode === 'overview' || hub.mode === 'room');
  // ---- the crew follow the ship
  const jobSpot = (c: CrewId) => {
    const j = ty.jobOf(c); if (!j) return null;
    if ((j.kind === 'repair' || j.kind === 'salvage') && !ty.sec(j.sec).open) { const w = workSpot(j.sec); return { key: String(j.id), room: w.room, p: w.p, facing: w.facing, act: 'repair' as Act }; }
    if (j.sec === 'corridor') return null;
    const r = ROOMS[j.sec as RoomId], cs = r.spots.center?.p ?? [(r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2];
    const k = CREW_IDS.indexOf(c);
    return { key: String(j.id), room: j.sec as RoomId, p: V(cs[0] + Math.cos(k) * 0.9, 0, cs[2] + Math.sin(k) * 0.9), facing: k, act: (j.kind === 'alert' ? 'repair' : 'repair') as Act };
  };
  const gate: CrewGate = {
    canEnter: (room) => !ty.sealed(room),
    corridor: () => !ty.sealed('corridor'),
    post: (c) => { const p = ty.post(c); return p && p !== 'corridor' ? (p as RoomId) : null; },
    trapped: (c) => (ty.running && ty.crewState(c) === 'trapped' ? TRAPPED_IN[c] : null),
    task: (c) => jobSpot(c),
    jobAct: (room) => JOB_ACT[room] ?? 'work',
    arrived: (c) => { const j = ty.jobOf(c); if (j) { j.arrived = true; csfx('clamp', 0.25); } },
    click: (c) => { if (!uiOn()) return false; uiSfx('select', 0.5); ui.select({ k: 'crew', id: c }); return true; },
  };
  let gated: unknown = null;
  // ---- story: the deck that opens may hold a beat (the bridge's monitor, the hangar's pod)
  // the beats play one at a time (a deck opening while another's beat plays waits for it)
  let beatQ: Promise<void> = Promise.resolve();
  const beat = (b: 'monitor' | 'pod') => (beatQ = beatQ.then(() => playBeat(b)).catch((e) => console.error('ship beat', e)));
  const playBeat = async (b: 'monitor' | 'pod') => {
    if (ty.s.beats[b]) return;
    ty.s.beats[b] = true;
    const seen = crewState().beats[b];
    const life = crew.life(hub as never);
    if (b === 'pod' && seen) { podTween(); return; }
    if (seen || !life) { if (b === 'pod') podTween(); return; }
    const sp = ty.s.speed; ty.setSpeed(0); cine = true;
    try {
      const m = await import('../../intro/intro');
      await m.playIntro(hub as never, { life, from: b, to: b, onDone: () => {} });
    } catch (e) { console.error('ship beat', e); }
    cine = false; ty.setSpeed(sp || 1);
    const cs = crewState(); cs.beats[b] = true; cs.save();
    hub.podBuild(b === 'pod' || ty.s.beats.pod ? 1 : 0);
    if (b === 'monitor') { void hub.open('bridge'); ui.note('The bridge is yours. The MONITOR picks the world; the pod waits sealed in the HANGAR.', 'story', 5200); }
    if (b === 'pod') { void hub.open('workshop'); ui.note('The pod is built. DEPLOY from the bridge\'s MONITOR.', 'story', 5200); }
  };
  const podTween = () => { let k = 0; const off = hub.onUpdate((dt) => { k = Math.min(1, k + dt / 3); hub.podBuild(k); if (k >= 1) off(); }); csfx('servo', 0.5); };
  ty.on('open', (id) => {
    looks.sync(); looks.open(id as SecId);
    if (id === 'bridge') setTimeout(() => void beat('monitor'), 1800);
    if (id === 'workshop') setTimeout(() => void beat('pod'), 1800);
  });
  ty.on('change', () => looks.sync());
  ty.on('phase', () => looks.sync());
  // the pod: built once the hangar's beat has played (old runs: built)
  hub.podBuild(ty.running ? (ty.s.beats.pod ? 1 : 0) : ty.legacy ? 1 : hub.isNewGame ? 0 : 1);
  // ---- the lockdown
  const lockdown = async () => {
    if (ty.running || inLock) return;
    inLock = true;
    const sp = ty.s.speed;
    ty.lockdown(); ty.setSpeed(0);
    hub.podBuild(0);
    // the two in the lab stay with UNIT 07; everyone else is caught where the bulkheads came down
    const life = crew.life(hub as never);
    if (life) { for (const c of ['solano', 'kowalczyk'] as CrewId[]) { const a = life.actor(c); if (a && !(Math.abs(a.x - 4) < 3.2 && a.z > 6 && a.z < 12)) life.put(c, 'lab', c === 'solano' ? 3.2 : 4.6, c === 'solano' ? 8.4 : 9.6); } life.resume(); }
    hub.alarm(true); csfx('klaxon', 0.6);
    // the bulkheads coming down is a scripted beat: Esc (often still held from skipping the intro) must not leave the ship
    hub.lockInput(true);
    try { await hub.overview(); await looks.lockdown(); } finally { hub.lockInput(false); }
    setTimeout(() => hub.alarm(false), 1200);
    // close on the lab: the one deck you have (the view opens up as the ship does)
    hub.frameOn(V(2.5, 0, 6.5), 1.9);
    ui.note('LOCKDOWN. The breach tripped every bulkhead and scrammed the reactor. Only the lab has power.', 'story', 6400);
    setTimeout(() => ui.note('Restore the ship deck by deck: parts and data open them, crew do the work.', 'info', 5200), 2600);
    ty.setSpeed(sp || 1);
    inLock = false;
    ty.persist();
    setTimeout(() => { if (uiOn()) ui.select({ k: 'sec', id: 'corridor' }); }, 600);
  };
  // the intro ends in the lockdown; when the intro was seen before, the lockdown follows the boarding at once
  let waitBoard = ty.s.phase === 'pre';
  hub.on('board', () => { if (waitBoard && crewState().intro) { waitBoard = false; setTimeout(() => void lockdown(), 600); } });
  // ---- what the ship made while you were away
  const got = ty.catchUp();
  if (got) {
    const parts = Object.entries(got).filter(([, v]) => Math.abs(v) >= 1).map(([k, v]) => `${v > 0 ? '+' : ''}${Math.round(v)} ${k === 'o2' ? 'AIR' : k.toUpperCase()}`);
    if (parts.length) setTimeout(() => ui.note(`While you were away: ${parts.join(', ')}.`, 'info', 5200), 1400);
  }
  // ---- every frame
  hub.chrome.root.classList.add('ty8-on');
  let shownUI = false, gameSeen = false;
  const off = hub.onUpdate((dt, t) => {
    const g = (hub as unknown as { game?: Record<string, any> | null }).game ?? null;
    if (g !== ty.game) {
      ty.game = g;
      if (g && !gameSeen) {
        gameSeen = true; if (typeof g.speed === 'number' && g.speed > 0) ty.s.speed = g.speed;
        // the ship's data feeds the settlement's research: the lab sends it down as knowledge
        const R = g.research as { addData?(k: string, n: number, why?: string): void } | undefined;
        if (R?.addData) {
          let kind = 0;
          hub.setActions('lab', [...hub.getActions('lab').filter((x) => x.id !== 'uplink'), {
            id: 'uplink', label: 'UPLINK 40 DATA', key: 'D',
            disabled: () => (ty.sealed('lab') ? 'THE LAB IS SEALED' : ty.s.res.data < 40 ? 'NEEDS 40 DATA' : false),
            run: () => { if (ty.s.res.data < 40) return; ty.s.res.data -= 40; const k = (['bio', 'geo', 'energy', 'xeno'] as const)[kind++ % 4]; R.addData!(k, 4, 'ship lab'); uiSfx('confirm', 0.6); ui.note(`Sent 40 DATA down: +4 ${k.toUpperCase()} knowledge for the settlement.`, 'good', 3600); ty.emit('change'); },
          }]);
        }
      }
    }
    ty.tick(dt);
    looks.update(dt, t);
    const on = uiOn();
    if (on !== shownUI) { shownUI = on; ui.visible(on); }
    ui.update(dt);
    if (on) ui.hoverTick(dt, hub.mode === 'overview' || hub.mode === 'room' ? hub.hovered : null, lastPtr.mx, lastPtr.my);
    // the crew life appears once inside: give it the gate (and catch the pre-lockdown hub inside with no intro)
    const life = crew.life(hub as never) as unknown as { setGate?(g: CrewGate | null): void } | null;
    if (life && gated !== life && ty.running) {
      gated = life; life.setGate?.(gate);
      const L = life as unknown as { onLine: ((id: CrewId, t: string) => void) | null; actor(id: CrewId): { x: number; z: number } | null; put(id: CrewId, r: RoomId, x: number, z: number): unknown };
      L.onLine = (id, t) => ui.note(`${crew.member(id).short}: "${t}"`, 'info', 3600);
      // the two who were in the lab when it came down start there (a lockdown that ran before the crew came aboard)
      if (!ty.s.beats.placed) { ty.s.beats.placed = true; for (const c of ['solano', 'kowalczyk'] as CrewId[]) { const a = L.actor(c); if (a && !(a.x > 1.2 && a.x < 7.2 && a.z > 6 && a.z < 12)) L.put(c, 'lab', c === 'solano' ? 3.2 : 4.6, c === 'solano' ? 8.4 : 9.6); } (life as unknown as { resume(): void }).resume(); }
    }
    if (life && gated !== life && !ty.running && ty.s.phase === 'pre') { /* the intro drives them */ }
    if (ty.s.phase === 'pre' && waitBoard && (crewState().intro || !hub.isNewGame) && (hub.mode === 'overview' || hub.mode === 'room') && !cine) { waitBoard = false; void lockdown().then(() => { const l = crew.life(hub as never) as unknown as { setGate?(g: CrewGate | null): void } | null; if (l) { gated = l; l.setGate?.(gate); } }); }
    if (ty.running && gated && !inLock) { /* gate live */ }
  });
  hub.onDispose(() => { off(); ty.persist(); looks.dispose(); ui.dispose(); });
  // the first drop: once the pod is built, the objective points at the bridge's monitor
  ty.dropPending = () => !hub.fromPlanet && !!ty.s.beats.pod && !(shipLander()?.homes?.().length);
  return {
    ty, looks, ui, uiOn,
    key: (e) => {
      const k = e.key;
      if (k === ' ') { ty.setSpeed(ty.speed === 0 ? 1 : 0); uiSfx('toggle', 0.5); return true; }
      if (k === '1' || k === '2' || k === '3') { ty.setSpeed(Number(k)); uiSfx('switch', 0.4); return true; }
      const pan = 1.6 / Math.max(1, (hub as unknown as { rts: { zg: number } }).rts.zg);
      const d = k === 'w' || k === 'ArrowUp' ? V(-0.5, 0, 1) : k === 's' || k === 'ArrowDown' ? V(0.5, 0, -1) : k === 'a' || k === 'ArrowLeft' ? V(-1, 0, -0.5) : k === 'd' || k === 'ArrowRight' ? V(1, 0, 0.5) : null;
      if (d && hub.mode === 'overview') { hub.panBy(d.normalize().multiplyScalar(pan * 2)); return true; }
      if (k === '+' || k === '=') { hub.zoomAt(innerWidth / 2, innerHeight / 2, 1.2); return true; }
      if (k === '-') { hub.zoomAt(innerWidth / 2, innerHeight / 2, 1 / 1.2); return true; }
      return false;
    },
    back: () => ui.back(),
    clickEmpty: () => {
      // the corridor has no room pick of its own
      const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(), hub.camera);
      void ray;
      if (looks.corridorPick && pickCorridor(hub, looks)) { uiSfx('click', 0.5); ui.select({ k: 'sec', id: 'corridor' }); return; }
      if (hub.mode === 'overview' && ui.sel) ui.select(null);
    },
    lockdown,
  };
}
const ptr = new THREE.Vector2(), rc = new THREE.Raycaster();
const lastPtr = { x: 0, y: 0, mx: 0, my: 0 };
addEventListener('pointerdown', (e) => { lastPtr.x = e.clientX; lastPtr.y = e.clientY; }, true);
addEventListener('pointermove', (e) => { lastPtr.mx = e.clientX; lastPtr.my = e.clientY; }, true);
function pickCorridor(hub: ShipHub, looks: Looks) {
  ptr.set((lastPtr.x / innerWidth) * 2 - 1, -(lastPtr.y / innerHeight) * 2 + 1);
  rc.setFromCamera(ptr, hub.camera);
  return rc.intersectObject(looks.corridorPick, false).length > 0;
}
