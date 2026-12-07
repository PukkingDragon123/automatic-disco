// The free-form creature editor is gone (V9 2.3): nothing is designed by hand any more. A new body is a crossover of
// two parents bred in a Breeding Pen, steered by the Splice Rig (ui/lab7/rig.ts: two parent cards, the slot grid, the
// vials, the live odds), and implants are installed on one beast at a time at the Implant Table (ui/lab7/fit.ts).
// These exports keep the old call sites (flow.ts, main.ts's ?test=lab, biotech/test.ts) working: openLab opens the
// Splice Rig over the running game; the Forge screen is a plain card that says where the lab went.
import * as THREE from 'three';
import type { Engine, Screen } from '../app/engine';
import type { Post } from '../gfx/post';
import type { Game } from '../game/game';
import type { Run } from '../game/run';
import type { Species } from '../game/species';
import type { Design } from '../life/design';
import { installKitStyle } from './kit/style';

export interface ForgeResult { design: Design; parent: number | null }
export interface LabOpts { emit?: (ev: string, data: unknown) => void; species?: Species[]; stock?: (item: string) => number; spend?: (cost: Record<string, number>) => boolean; fit?: boolean }

/** where the editor was: a card naming the Splice Rig and the Implant Table (ESC or the button leaves) */
export class Forge implements Screen {
  private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(40, 1, 0.1, 10);
  private el: HTMLDivElement;
  private onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); this.leave(); } };
  constructor(readonly run: Run, readonly vaults: number, readonly helix: () => number, readonly base: Species | null, readonly done: (r: ForgeResult | null) => void, readonly opts: LabOpts = {}) {
    installKitStyle();
    this.scene.background = new THREE.Color(0x0c0e0c);
    const el = this.el = document.createElement('div');
    Object.assign(el.style, { position: 'fixed', inset: '0', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '14px', zIndex: '40', pointerEvents: 'auto' });
    const t = (s: string, c: string) => { const e = document.createElement('div'); e.className = c; e.textContent = s; e.style.whiteSpace = 'normal'; e.style.maxWidth = '640px'; e.style.textAlign = 'center'; return e; };
    const b = document.createElement('button'); b.className = 'k7-t16'; b.textContent = 'BACK  ESC'; Object.assign(b.style, { background: '#3a3a2e', border: '2px solid #08090c', padding: '4px 14px', cursor: 'pointer' }); b.onclick = () => this.leave();
    el.append(t('THE SPLICE RIG', 'k7-t32'), t('No body is drawn by hand. Pair two beasts at the Splice Rig (the LAB), load gene vials, read the odds, and breed them in a Breeding Pen. Implants go on one beast at the Implant Table.', 'k7-t16'), b);
    document.body.append(el);
    addEventListener('keydown', this.onKey, true);
  }
  private leave() { this.dispose(); this.done(null); }
  update() { /* static */ }
  render(post: Post, t: number) { post.render(this.scene, this.cam, undefined, t); }
  dispose() { removeEventListener('keydown', this.onKey, true); this.el.remove(); }
}
export { Forge as Lab };

/** the openBuilder / openLab hooks: the Splice Rig over the running region */
export function openLab(_engine: Engine, game: Game, _base: Species | null = null) {
  void import('./lab7/rig').then(({ openRig }) => openRig(game));
}
/** the old lab-from-anywhere entry: the card (there is no editor to open) */
export function openLabScreen(engine: Engine, run: Run, o: { done?: (r: ForgeResult | null) => void } = {}) {
  const lab = new Forge(run, 0, () => 0, null, (res) => { engine.pop(); o.done?.(res); });
  engine.push(lab);
  return lab;
}
