// ?test=mastery (alias ?test=skills): the PATH board over a stand-in host (no world): a fresh PATH, or one advanced
// with &row=<n> (every table row through n reached) and &rp=<n> Research Points. ?test=event&id=<event>: a director
// event in the real game (story off), with a few machines for its consequences to touch.
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import { Path, ROWS } from './path';
import { openTree } from './ui/tree';

export function testProgression(engine: Engine, P: URLSearchParams) {
  const host: Record<string, unknown> = { world: { time: 0 }, emit: () => undefined, run: { flags: {} }, engine };
  const path = new Path(null); path.gap = 0;
  const row = Math.min(ROWS.length - 1, Number(P.get('row') ?? 6));
  for (let i = 0; i <= row; i++) { const g = ROWS[i].gate; if ('step' in g) path.step(g.step, 99); else while (path.tier < g.ci) path.addCI(5, 'test'); }
  path.tick();
  if (P.has('rp')) path.addRP(Number(P.get('rp')) || 0, 'test');
  host.path = path; host.unlocks = path;
  (window as unknown as { __path?: Path }).__path = path;
  openTree(host, engine);
}

export async function testEvent(engine: Engine, input: Input, P: URLSearchParams) {
  const { Game } = await import('../game/game');
  (await import('../ui/kit')).setupUI();
  const g = new Game(engine, input, { seed: Number(P.get('seed') ?? 11), biome: (P.get('biome') ?? 'meadow') as never, pal: P.get('pal') ?? undefined, story: false });
  engine.setScreen(g);
  if (P.has('scale')) { engine.scale = Number(P.get('scale')) || 1; engine.resize(); }
  engine.start();
  const G = g as any;
  G.director.auto = false;
  const id = P.get('id') ?? 'storm';
  setTimeout(() => {
    try { const L = G.colony?.pod ?? G.veyr?.core; const f = G.factory; for (const [k, dx, dz] of [['research_desk', 5, -6], ['smelter', -7, -5], ['crate', -5, 6]] as [string, number, number][]) f.place?.(k, Math.floor(L.x + dx), Math.floor(L.z + dz), 0, true); } catch (e) { console.warn('test place', e); }
    setTimeout(() => G.director.trigger(id), Number(P.get('at') ?? 3) * 1000);
  }, 2500);
}
