// The title (v8, MENU): src/ui/title/*. openTitle(flow) puts the cinematic title screen up (TitleScreen in title.ts).
import type { Flow } from '../../flow';
import { TitleScreen } from './title';

export function openTitle(flow: Flow, o: { quick?: boolean } = {}) {
  flow.engine.setScreen(new TitleScreen(flow, o));
}
export { TitleScreen };
