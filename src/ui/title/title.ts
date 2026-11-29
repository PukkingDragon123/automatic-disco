// The title screen (MENU v8). Skeleton: the backdrop only (being built up).
import type { Screen } from '../../app/engine';
import type { Post } from '../../gfx/post';
import type { Flow } from '../../flow';
import { TitleBackdrop } from './backdrop';

export class TitleScreen implements Screen {
  readonly bd: TitleBackdrop;
  private t = 0;
  constructor(readonly flow: Flow, readonly o: { quick?: boolean } = {}) {
    this.bd = new TitleBackdrop(flow.engine.renderer);
    const P = new URLSearchParams(location.search);
    if (P.has('tk')) this.bd.intro = Number(P.get('tk'));
    (window as unknown as { __title: TitleScreen }).__title = this;
  }
  update(dt: number) { this.t += dt; this.bd.update(dt, this.flow.engine.w, this.flow.engine.h); }
  render(post: Post, t: number) { this.bd.render(post, t); }
  resize(w: number, h: number) { this.bd.layout(w / Math.max(1, h)); }
  dispose() { this.bd.dispose(); }
}
