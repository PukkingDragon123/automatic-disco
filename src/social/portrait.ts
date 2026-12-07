// Portraits for the subtitle strip and the bond meter (ODDWORLD): the shared human portraits (src/limbo/human/portrait.ts)
// with Teo's 'guide' alias. V9: Teo is the only human on the planet.
import { portrait as humanPortrait, portraitRenderer, portraitRendererOf } from '../limbo/human/portrait';
import { registerGuide, GUIDE_ID } from './guide';
import { portraitHD } from '../ui/title/pview';

export { portraitRenderer };
/** the person's head-and-shoulders portrait (36 x 36 art px; show it at 2x or 3x); 'guide' is Teo */
export function portrait(id: string): HTMLCanvasElement | null {
  if (id === 'guide') { registerGuide(); return humanPortrait(GUIDE_ID); }
  return humanPortrait(id);
}
/** HUD v8: the person's portrait at full resolution (css px square, at the device ratio), from the same rig, for the
 *  subtitle band's large frame (null until the game's renderer is known) */
export function portraitHi(id: string, css: number): HTMLCanvasElement | null {
  const R = portraitRendererOf(); if (!R) return null;
  const who = id === 'guide' ? GUIDE_ID : id;
  if (id === 'guide') registerGuide();
  try { return portraitHD(R, who, css); } catch (e) { console.warn('portrait', id, e); return null; }
}
