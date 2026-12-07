// MERIDIAN's SHIP screen: the ship as a miniature in a frame, its rooms as hotspots, their functions as compact
// panels (2D painted UI framing one 3D element), and the same panels unfolded over the hub's rooms.
//   openShipScreen(host, o)    the ship screen anywhere (o.close plays the way out; ?test=ship7 in space.html)
//   openHubPanel(hub, id)      a room's functions over the ship hub itself (the hub's rooms use this)
// V9: ODDWORLD's dock no longer has a SHIP slot (its LAB slot lives in src/ui/lab7/fit.ts installLabSlot).
import { ShipScreen, type ShipScreenOpts } from './screen';
import { portraitRenderer } from '../../limbo/human/portrait';
export { ShipScreen } from './screen';
export { openHubPanel, HubPanel } from './hubPanel';

export async function openShipScreen(game: any, o: Partial<ShipScreenOpts> = {}): Promise<ShipScreen | null> {
  if (ShipScreen.current) return ShipScreen.current;
  const eng = game?.engine ?? (window as unknown as { __engine?: { renderer: unknown } }).__engine;
  if (eng?.renderer) portraitRenderer(eng.renderer as never);
  const s = new ShipScreen({ game, ...o });
  await s.ready();
  s.enter();
  return s;
}
