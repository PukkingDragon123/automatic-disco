// ?test=juice: the V9 juice in the real game (seed 11 meadow, no story), for frame-exact screenshots.
//   (default) &kind=smelter   a machine is set down beside the pod and the juice clock is frozen: __jq.at(ms) shows
//                             the drop at that many ms after release (0 / 80 / 160 / 250 for the squash curve). The
//                             readout in the corner prints the curve's lift, height and width at that frame.
//   &room                     a plank shed at 92% goes up to done: the completion burst (dust round the walls, the
//                             roof settling, hammer and bell, the NAME pop); __jq.finish(ms) completes it and holds the
//                             frame ms later on the frozen juice clock, __jq.step(ms) moves on, __jq.run() lets it go
//   &beast                    __jq.implant(ms) / birth(ms) / rogue(ms) play the beast juice on a creature near the pod
//                             and hold the frame ms later (eye glow, sparks, weld; puff and squash; vignette and alarm)
//   &dist &yaw (deg)          the camera; &hud keeps the HUD, the story's lines and the key pops on screen
// Logs "JUICE ready" once the scene stands.
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { Game } from '../game/game';
import type { FBuilding } from '../factory/factory';
import type { FKind } from '../factory/defs';
import type { Room } from '../rooms/rooms';
import { freezeJuice, stepJuice, clearJuiceFx, juiceNow } from '../ui/kit/juice';
import { dropIn, placeCurve, massOf, LAND_MS } from './place';

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  const { Game } = await import('../game/game');
  const g = new Game(engine, input, { seed: Number(P.get('seed') ?? 11), biome: 'meadow', story: false });
  engine.setScreen(g);
  const W = window as unknown as { __jq: Record<string, unknown>; __jqErr: string[] };
  W.__jqErr = []; addEventListener('error', (e) => W.__jqErr.push(String(e.message)));
  const ce = console.error.bind(console); console.error = (...a: unknown[]) => { W.__jqErr.push(a.map((x) => String((x as Error)?.stack ?? x)).join(' ').slice(0, 400)); ce(...a); };
  const readout = document.createElement('div');
  readout.className = 'k7-t16 jq-keep';
  Object.assign(readout.style, { position: 'fixed', left: '12px', bottom: '12px', zIndex: '60', color: '#e8e2c8', background: '#14171bcc', padding: '6px 10px', outline: '2px solid #08090c', whiteSpace: 'pre', pointerEvents: 'none' });
  const pod = () => { const p = g.colony?.pod as unknown as { x: number; z: number } | undefined; return { x: Math.floor(p?.x ?? 64), z: Math.floor(p?.z ?? 64) }; };
  const aim = (x: number, z: number, dist: number) => {
    g.cam.lookAt(x, z, true); g.cam.distGoal = g.cam.dist = Number(P.get('dist') ?? dist);
    if (P.has('yaw')) g.cam.yaw = g.cam.yawGoal = (Number(P.get('yaw')) * Math.PI) / 180;
  };
  await new Promise((r) => setTimeout(r, 2500));
  // frames held exactly: the juice clock frozen (kit tweens and pixel dust, the drop, room build-up, creature squash) and
  // the world's puffs held with it, moved on only by what hold() is told
  // (only the juice's own pools: the rest of the world's particles go on as they would)
  const pools = [g.fx.puffs, g.fx.glowPuffs], owed = new Map<object, number>();
  let held = false;
  for (const pl of pools) { const u = pl.update.bind(pl); pl.update = (dt: number) => { if (held) { u(owed.get(pl) ?? 0); owed.set(pl, 0); } else u(dt); }; }
  const owe = (ms: number) => { for (const pl of pools) owed.set(pl, (owed.get(pl) ?? 0) + Math.max(0, ms) / 1000); };
  const hold = (fire: () => void, ms: number, fxMs = ms) => { freezeJuice(false); clearJuiceFx(); g.fx.clearPuffs(); freezeJuice(true); held = true; for (const pl of pools) owed.set(pl, 0); fire(); stepJuice(ms); owe(fxMs); };
  const step = (ms: number) => { stepJuice(ms); owe(ms); };
  const let_go = () => { held = false; freezeJuice(false); };
  // a clean frame: only the 3D view, the world-layer pixel dust, the vignette, the room pops and this readout (&hud keeps all)
  if (!P.has('hud')) {
    const st = document.createElement('style');
    st.textContent = 'body > :not(canvas#view):not(.k7-fx-world):not(.jz-vignette):not(.rj-pop):not(.k7-float):not(.jq-keep) { visibility: hidden !important; }';
    document.head.append(st);
  }
  if (P.has('room')) return room(g, P, W, aim, pod, hold, step, let_go);
  if (P.has('beast')) return beast(g, W, aim, pod, hold, step, let_go);
  // ---- a machine set down
  const kind = (P.get('kind') ?? 'smelter') as FKind, f = g.factory, p = pod();
  let b: FBuilding | null = null;
  for (let k = 0; k < 120 && !b; k++) {
    const cx = p.x + 4 + ((k % 8) - 3) * 3, cz = p.z + 6 + Math.floor(k / 8) * 3;
    if (!f.why(kind, cx, cz, 0, true)) b = f.place(kind, cx, cz, 0, true);
  }
  if (!b) { console.error('JUICE: no spot for', kind); return; }
  b.rise = 1;
  aim(b.x, b.z, 11);
  document.body.append(readout);
  let t0 = 0;
  const show = (ms: number) => { const c = placeCurve(ms); readout.textContent = `PLACEMENT ${kind.toUpperCase()} · ${massOf(kind).toFixed(1)} T\nT ${String(Math.round(ms)).padStart(3)} MS   LIFT ${c.y.toFixed(2)} M\nHEIGHT ${c.sy.toFixed(2)}   WIDTH ${c.sxz.toFixed(2)}`; };
  W.__jq = {
    b, massT: massOf(kind),
    /** release it again and hold the frame `ms` after release (frozen juice clock) */
    at(ms: number) {
      hold(() => void dropIn(g, { b: b! }), ms, ms - LAND_MS);
      t0 = ms; show(ms);
      return { ms, ...placeCurve(ms), jz: (b as unknown as { jz?: number[] }).jz };
    },
    /** move the frozen clock on (from the last at()) */
    step(ms: number) { step(ms); t0 += ms; show(t0); return placeCurve(t0); },
    run() { let_go(); void dropIn(g, { b: b! }); },
  };
  show(0);
  console.log(`JUICE ready: ${kind} (${massOf(kind).toFixed(2)} t) at ${b.x},${b.z}`);
}

type Hold = (fire: () => void, ms: number, fxMs?: number) => void;
function room(g: Game, P: URLSearchParams, W: { __jq: Record<string, unknown> }, aim: (x: number, z: number, d: number) => void, pod: () => { x: number; z: number }, hold: Hold, step: (ms: number) => void, let_go: () => void) {
  void P;
  void import('../rooms/system').then(({ roomsOf }) => {
    const sys = roomsOf(g); if (!sys) { console.error('JUICE: no rooms system'); return; }
    const p = pod();
    let r: Room | null = null;
    void import('../rooms/grid').then(({ outline, boundsOf }) => {
      for (let k = 0; k < 96 && !r; k++) {
        const o = outline({ x: p.x + 3 + Math.round(((k % 6) - 2.5) * 2.5), z: p.z + 5 + Math.floor(k / 6) * 2, w: 3, d: 4 });
        if (!sys.siteWhy(o)) r = sys.place(o, 'plank');
      }
      if (!r) { console.error('JUICE: no spot for a room'); return; }
      const rr: Room = r, b = rr.outline.rects[0];
      rr.addOpening('door', b.x + 1.5, b.z + 4);
      const fill = (f: number) => {
        const need = rr.shell.need;
        for (const id of Object.keys(need)) { const k = Math.ceil(need[id] * f - 1e-6) - (rr.shell.got[id] ?? 0); if (k > 0) rr.shell.deliver(id, k); }
        rr.shell.laid = Math.min(rr.shell.cap(), rr.shell.plan.work * f + 1e-9);
      };
      fill(0.92);
      aim(b.x + 1.5, b.z + 2, 15);
      // the name pop's life, for the probe: when it was added and removed (wall ms, juice ms)
      const popLog: string[] = [];
      new MutationObserver((ms) => { for (const m of ms) { for (const n of m.addedNodes) if ((n as HTMLElement).classList?.contains('rj-pop')) popLog.push(`+${(n as HTMLElement).textContent} ${Math.round(performance.now())}/${Math.round(juiceNow())}`); for (const n of m.removedNodes) if ((n as HTMLElement).classList?.contains('rj-pop')) popLog.push(`-${Math.round(performance.now())}/${Math.round(juiceNow())}`); } }).observe(document.body, { childList: true });
      // each stage as it fires, and whether the name pop stood right after the completion's handlers ran
      g.on('room-stage', (e: { room: Room; stage: string }) => { if (e.room === rr) popLog.push(`stage ${e.stage} pop=${!!document.querySelector('.rj-pop')}`); });
      const anchor = () => { const bb = boundsOf(rr.outline), [x, y, ok] = g.screenOf(bb.cx, rr.y + 4.2, bb.cz); return `${Math.round(x)},${Math.round(y)} ${ok} y=${rr.y.toFixed(2)}`; };
      W.__jq = {
        room: rr, popLog, anchor,
        /** the name pop on its own (rooms/juice.ts popOver) */
        pop() { void import('../rooms/juice').then(({ popOver }) => popOver(g, rr, 'PLANK ROOM ✓')); return anchor(); },
        /** complete it with the juice clock frozen and hold the frame ms later (the dust, the roof, the pop) */
        finish(ms = 0) { hold(() => { fill(1); sys.set.tick(); }, ms); return rr.shell.stageName(); },
        step(ms: number) { step(ms); return ms; },
        run() { let_go(); },
        /** what the completion put on screen (the name pop) and any error since load */
        state() { const p = document.querySelector('.rj-pop') as HTMLElement | null; return { stage: rr.shell.stageName(), done: rr.done, pop: p ? `${p.textContent} ${p.style.left},${p.style.top} ${p.style.opacity} ${p.style.transform}` : null, anchor: anchor(), popLog, errs: (window as unknown as { __jqErr: string[] }).__jqErr }; },
      };
      console.log(`JUICE ready: room ${rr.label()} at ${b.x},${b.z} (${rr.shell.stageName()})`);
    });
  });
}

function beast(g: Game, W: { __jq: Record<string, unknown> }, aim: (x: number, z: number, d: number) => void, pod: () => { x: number; z: number }, hold: Hold, step: (ms: number) => void, let_go: () => void) {
  void import('./beasts').then(({ birthFx, implantFx, rogueFx }) => {
    const p = pod();
    const near = () => { let best = null as null | (typeof g.world.creatures)[number], bd = 1e9; for (const c of g.world.creatures) { if (c.dead || c.titan) continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = c; } } return best; };
    const c = near(); if (!c) { console.error('JUICE: no creature'); return; }
    aim(c.x, c.z, 7);
    // each holds the frame ms after it fires (frozen juice clock, the puffs held with it)
    W.__jq = {
      c,
      implant(ms = 120) { aim(c.x, c.z, 7); hold(() => implantFx(g, c), ms); },
      birth(ms = 150) { aim(c.x, c.z, 7); hold(() => birthFx(g, c), ms); },
      rogue(ms = 130) { hold(() => rogueFx(g, c), ms); },
      step, run: let_go,
    };
    console.log(`JUICE ready: beast ${c.sp.design.beast ?? c.sp.name} at ${c.x.toFixed(1)},${c.z.toFixed(1)}`);
  });
}
