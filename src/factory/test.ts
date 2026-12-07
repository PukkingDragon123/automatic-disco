// ?test=factory is the QA route (src/factory/qa.route.ts): the V9 electronics chain beside the core, drawn or headless.
// Kept for main.ts's built-in dispatch, which the route wins over.
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';

export async function testFactory(engine: Engine, input: Input, P: URLSearchParams) {
  const { setupUI } = await import('../ui/kit');
  setupUI();
  const { run } = await import('./qa.route');
  await run(engine, input, P);
  engine.start();
}
