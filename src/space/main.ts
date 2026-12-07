// MERIDIAN (space.html): the space game split out of ODDWORLD (src/game/V9.md section 3). Boots the ship hub and its
// management (src/space/{base,sim,crew,screen,intro,render}) as its own game, saved under 'meridian.save1'.
// QA routes: ?test=crew (&sheet=<id>|all, &room), ?test=unit07, ?test=intro (&from=<beat>, &auto, &stub), ?test=shipext
// (&hub=over). Nothing outside src/space imports this tree; ODDWORLD modules come through src/space/compat.ts only.
import { Engine } from '../app/engine';
import { Input } from '../app/input';
import { setupUI } from '../ui/kit';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const engine = new Engine(canvas);
const input = new Input(canvas);
const P = new URLSearchParams(location.search);
(window as unknown as { __engine: Engine }).__engine = engine;
document.title = 'MERIDIAN';
setupUI();

const test = P.get('test');
if (test === 'crew' || test === 'unit07') void import('./crew/test').then((m) => { m.testCrew(engine, input, P); engine.start(); });
else if (test === 'intro') void import('./intro/test').then((m) => { void m.testIntro(engine, input, P); engine.start(); });
else if (test === 'shipext') void import('./base/extTest').then((m) => m.testShipExt(engine, P));
else void import('./flow').then(({ SpaceFlow }) => {
  const f = new SpaceFlow(engine, input);
  (window as unknown as { __flow: unknown }).__flow = f;
  f.title();
  engine.start();
});
