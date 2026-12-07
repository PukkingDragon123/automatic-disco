// The golem's assembly bay is gone (V9: Unit 07 is the crashed pod, fixed in place; it acts through its arms and
// drones, and there is no body to fit out). The bio loop's only editors are the Splice Rig (ui/lab7/rig.ts) and the
// Implant Table's fitting bench (ui/lab7/fit.ts). BabyEditor stays as a screen for main.ts's ?test=mirror route: a
// card saying so; ESC or BACK hands back the look unchanged.
import * as THREE from 'three';
import type { Screen } from '../app/engine';
import type { Post } from '../gfx/post';
import type { BabyLook } from '../game/babyLook';
import { installKitStyle } from './kit/style';

export class BabyEditor implements Screen {
  private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(40, 1, 0.1, 10);
  private el: HTMLDivElement;
  private onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); this.leave(); } };
  constructor(readonly look: BabyLook, readonly done: (l: BabyLook | null) => void) {
    installKitStyle();
    this.scene.background = new THREE.Color(0x0c0e0c);
    const el = this.el = document.createElement('div');
    Object.assign(el.style, { position: 'fixed', inset: '0', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '14px', zIndex: '40' });
    const t = (s: string, c: string) => { const e = document.createElement('div'); e.className = c; e.textContent = s; e.style.whiteSpace = 'normal'; e.style.maxWidth = '640px'; e.style.textAlign = 'center'; return e; };
    const b = document.createElement('button'); b.className = 'k7-t16'; b.textContent = 'BACK  ESC'; Object.assign(b.style, { background: '#3a3a2e', border: '2px solid #08090c', padding: '4px 14px', cursor: 'pointer' }); b.onclick = () => this.leave();
    el.append(t('UNIT 07 IS THE POD', 'k7-t32'), t('There is no body to fit out: the pod works through its arms and drones. Beasts are bred at the Splice Rig and fitted at the Implant Table.', 'k7-t16'), b);
    document.body.append(el);
    addEventListener('keydown', this.onKey, true);
  }
  private leave() { this.dispose(); this.done(null); }
  update() { /* static */ }
  render(post: Post, t: number) { post.render(this.scene, this.cam, undefined, t); }
  dispose() { removeEventListener('keydown', this.onKey, true); this.el.remove(); }
}
