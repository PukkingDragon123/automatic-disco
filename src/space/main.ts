// MERIDIAN (space.html): the space game split out of ODDWORLD (src/game/V9.md section 3). Boots the asteroid-base game
// (flow.ts: title -> crew pick -> the base, src/space/{rock,ui,data}) saved under 'meridian.save1'.
// QA params for the base: ?crew=a,b,c (skip the title and pick: land these three), &seed=<n>, &auto=1 (the autopilot
// plays), &ff=<sec> (the autopilot plays that long before the screen opens), &ov=o2|power|water (a layer), &speed=0..3,
// &follow=crew|drone (the camera rides the first crew member / drone), &cam=x,z,dist,yaw; ?screen=pick (&pick=a,b,c);
// &end=lose (the crew dies: the lose screen), &fleet=win (the campaign auto-resolved: the win screen), &set=1 (SETTINGS);
// ?screen=continue (&ff, &go=1: a saved mission, then the title's CONTINUE); ?eval=save (save -> reload -> compare,
// src/space/evalSave.ts).
// Older QA routes: ?test=ship (the ship-hub front end, shipFlow.ts), ?test=crew (&sheet=<id>|all, &room),
// ?test=unit07, ?test=intro (&from=<beat>, &auto, &stub), ?test=shipext (&hub=over).
// Nothing outside src/space imports this tree; ODDWORLD modules come through src/space/compat.ts only.
import '../art/fonts.css';
import './ui/base.css';
import { Engine } from '../app/engine';
import { Input } from '../app/input';
import { setupUI } from '../ui/kit';
import type { CrewId } from './crew/roster';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const engine = new Engine(canvas);
const input = new Input(canvas);
const P = new URLSearchParams(location.search);
const W = window as unknown as Record<string, unknown>;
W.__engine = engine;
document.title = 'MERIDIAN';
setupUI();

const test = P.get('test');
if (test === 'crew' || test === 'unit07') void import('./crew/test').then((m) => { m.testCrew(engine, input, P); engine.start(); });
else if (test === 'intro') void import('./intro/test').then((m) => { void m.testIntro(engine, input, P); engine.start(); });
else if (test === 'shipext') void import('./base/extTest').then((m) => m.testShipExt(engine, P));
else if (test === 'ship') void import('./shipFlow').then(({ SpaceFlow }) => { const f = new SpaceFlow(engine, input); W.__flow = f; f.title(); engine.start(); });
else void import('./flow').then(({ SpaceFlow }) => {
  const f = new SpaceFlow(engine, input);
  W.__meridian = f;
  const list = (k: string) => (P.get(k) ?? '').split(',').filter(Boolean) as CrewId[];
  if (P.get('eval') === 'save') void import('./evalSave').then((m) => m.evalSave(f, P));
  else if (P.get('screen') === 'continue') {
    // QA: a mission played `ff` seconds and saved, then the title with CONTINUE (&go=1 presses it)
    f.seedSave(list('crew').length ? list('crew') : ['solano', 'quintero', 'mamani'], { seed: P.has('seed') ? Number(P.get('seed')) : 2031, ff: Number(P.get('ff') ?? 240) });
    if (P.get('go') === '1') f.continue(); else f.title();
  } else if (P.get('crew')) {
    f.start(list('crew').slice(0, 3), { seed: P.has('seed') ? Number(P.get('seed')) : undefined, auto: P.get('auto') === '1', ff: Number(P.get('ff') ?? 0) });
    const s = f.screen!;
    W.__base = s.base;
    if (P.has('speed')) s.setSpeed(Number(P.get('speed')));
    const ov = P.get('ov'), fo = P.get('follow');
    const ready = setInterval(() => {
      if (!s.hud) return;
      clearInterval(ready);
      if (ov === 'o2' || ov === 'power' || ov === 'water') s.setOverlay(ov);
      if (fo === 'crew' && s.base.crew[0]) s.select({ kind: 'c', id: s.base.crew[0].id }, true);
      if (fo === 'drone' && s.base.drones[0]) s.select({ kind: 'd', id: s.base.drones[0].id }, true);
    }, 100);
    // QA: &end=lose (the whole crew suffocates after a few seconds: the lose screen); &end=win is &fleet=win
    if (P.get('end') === 'lose') setTimeout(() => { for (const c of s.base.crew) if (c.alive) s.base.kill(c, 'SUFFOCATED'); }, Number(P.get('endT') ?? 3000));
    const cam = (P.get('cam') ?? '').split(',').map(Number);
    if (cam.length >= 2 && cam.every(Number.isFinite)) { s.cam.lookAt(cam[0], cam[1], true); if (cam[2]) s.cam.dist = s.cam.distGoal = cam[2]; if (cam.length > 3) s.cam.yaw = s.cam.yawGoal = cam[3]; }
  } else if (P.get('screen') === 'pick') f.pick(list('pick'));
  else f.title();
  if (P.get('set') === '1') setTimeout(() => f.settings(), Number(P.get('setT') ?? 1500));
  engine.start();
});
