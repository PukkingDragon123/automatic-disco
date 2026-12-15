// Evolution (DESIGN.md 12): the skill tree of a lineage, bought with EP from quests, and a turntable of the body the
// next generation will be born with. Changes are inherited: they apply from the next run's founders.
import * as THREE from 'three';
import { BRANCHES, SKILLS, QUESTS, canBuy, applySkills, saveMeta, type Meta } from '../sim/progress';
import { SPECIES } from '../sim/species';
import { baseGenome, type Genome } from '../sim/genome';
import { placeholderBody } from '../game/placeholder';
import type { CreatureBody } from '../body';

const el = (tag: string, cls = '', parent?: HTMLElement, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; parent?.appendChild(e); return e; };

export class Skills {
  readonly root: HTMLElement;
  private tree: HTMLElement; private ep: HTMLElement; private quests: HTMLElement;
  private renderer: THREE.WebGLRenderer | null = null; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  private body: CreatureBody | null = null; private raf = 0; private gen = 0;
  constructor(parent: HTMLElement, readonly meta: Meta, readonly sp: string, readonly base: Genome | null, readonly close: () => void) {
    const r = (this.root = el('div', 'ex-skills', parent));
    const s = SPECIES[sp];
    const head = el('header', '', r, `<h1>EVOLUTION</h1><span class="ex-serif" style="color:var(--ex-dim);font-style:italic">${s.name} lineage · bought traits are born into the next generation</span>`);
    this.ep = el('span', 'ep', head);
    const b = el('button', '', head, 'Close (Tab)') as HTMLButtonElement; b.style.marginLeft = '18px'; b.onclick = () => this.close();
    this.tree = el('div', 'tree', r);
    const side = el('div', 'side', r);
    const turn = el('div', 'turn', side);
    const cv = el('canvas', '', turn) as HTMLCanvasElement;
    el('div', 'ex-cap', side, 'Quests · each pays its EP once per lineage');
    this.quests = el('div', 'quests', side);
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      const key = new THREE.DirectionalLight(0xfff0dc, 2.6); key.position.set(3, 5, 4);
      const rim = new THREE.DirectionalLight(0x9fb8d8, 1.4); rim.position.set(-4, 3, -5);
      this.scene.add(key, rim, new THREE.HemisphereLight(0xb8c8d8, 0x4a3e2c, 1.1));
    } catch { this.renderer = null; }
    this.draw();
    const spin = () => {
      this.raf = requestAnimationFrame(spin);
      if (!this.renderer) return;
      const w = cv.clientWidth, h = cv.clientHeight;
      if (w && (cv.width !== Math.round(w * this.renderer.getPixelRatio()))) { this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
      if (this.body) this.body.root.rotation.y += 0.008;
      this.renderer.render(this.scene, this.cam);
    };
    spin();
  }
  private genome() { return applySkills(this.base ?? baseGenome(this.sp, 7), this.meta.nodes[this.sp] ?? []); }
  private draw() {
    const m = this.meta, sp = this.sp, have = m.nodes[sp] ?? [], done = m.quests[sp] ?? [];
    this.ep.textContent = `${m.ep} EP`;
    this.tree.innerHTML = '';
    for (const br of BRANCHES) {
      const col = el('div', 'col', this.tree); el('h3', '', col, br);
      for (const n of SKILLS.filter((x) => x.branch === br).sort((a, b) => a.tier - b.tier)) {
        const why = canBuy(n, m, sp), own = have.includes(n.id);
        const d = el('div', `ex-node ${own ? 'own' : why === null ? 'buy' : 'lock'}`, col, `<b>${n.name}</b><span>${n.text}</span><i>${own ? 'inherited' : why === null ? `buy · ${n.cost} EP` : why}</i>`);
        if (why === null) d.onclick = () => { m.ep -= n.cost; (m.nodes[sp] ??= []).push(n.id); saveMeta(m); this.draw(); };
      }
    }
    this.quests.innerHTML = QUESTS.map((q) => `<div class="q${done.includes(q.id) ? ' done' : ''}"><span><b style="font-weight:600">${q.name}</b> — ${q.text}</span><em>${q.ep} EP</em></div>`).join('');
    void this.preview();
  }
  /** the turntable: the body with the bought parts and proportions */
  private async preview() {
    if (!this.renderer) return;
    const gen = ++this.gen;
    const b = await placeholderBody(this.sp, this.genome()).catch(() => null);
    if (!b || gen !== this.gen || !this.renderer) { b?.dispose(); return; }
    if (this.body) { this.scene.remove(this.body.root); this.body.dispose(); }
    this.body = b; b.setAge(0.5); this.scene.add(b.root);
    const box = new THREE.Box3().setFromObject(b.root), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const r = Math.max(size.x, size.y, size.z);
    this.cam.position.set(c.x + r * 1.1, c.y + r * 0.5, c.z + r * 1.6); this.cam.lookAt(c);
    b.drive(0.016, { vel: new THREE.Vector3(), face: 0, gait: 'walk', ground: () => 0 });
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    this.body?.dispose(); this.body = null;
    this.renderer?.dispose(); this.renderer = null;
    this.root.remove();
  }
}
