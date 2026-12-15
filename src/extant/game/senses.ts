// The senses view (hold V, DESIGN.md 7): what the animal smells, hears and sees, laid over a greyed world. Scent
// trails (the last minute of every animal's path within smell range, coloured by species), scat markers and the smell
// plume over carcasses (taller as they rot), sound ripples from calls and fights, and the vision cone.
import * as THREE from 'three';
import type { Game } from './play';
import { inkless } from './look';

export const SP_COL: Record<string, number> = { rhakka: 0xe0903a, ommuk: 0xd8c060, skirl: 0xb080e0, lofthorn: 0x7ad07a, wallowmaw: 0xc08a6a, sawjaw: 0x50c0b0, vireth: 0xe05050, kharvos: 0xff3020 };
const MAXP = 900;

export class Senses {
  readonly group = new THREE.Group();
  on = 0;
  private puffs: THREE.InstancedMesh; private rings: THREE.InstancedMesh; private plumes: THREE.InstancedMesh; private cone: THREE.Mesh;
  private coneR = 0; private coneFov = 0;
  constructor(readonly G: Game) {
    const add = (o: THREE.Object3D) => { this.group.add(o); return o; };
    const mat = (o: THREE.MeshBasicMaterialParameters) => inkless(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...o }));
    this.puffs = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 8, 6), mat({ color: 0xffffff, opacity: 0.55 }), MAXP)) as THREE.InstancedMesh;
    this.rings = add(new THREE.InstancedMesh(new THREE.RingGeometry(0.94, 1, 64).rotateX(-Math.PI / 2), mat({ color: 0xffffff, opacity: 0.6, side: THREE.DoubleSide }), 64)) as THREE.InstancedMesh;
    this.plumes = add(new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 0.6, 1, 16, 1, true).translate(0, 0.5, 0), mat({ color: 0x9aa070, opacity: 0.16, side: THREE.DoubleSide }), 48)) as THREE.InstancedMesh;
    this.cone = add(new THREE.Mesh(new THREE.CircleGeometry(1, 40, 0, 1), mat({ color: 0xbfe0ff, opacity: 0.1, side: THREE.DoubleSide }))) as THREE.Mesh;
    for (const m of [this.puffs, this.rings, this.plumes]) { m.frustumCulled = false; m.count = 0; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3); }
    this.group.visible = false; this.group.renderOrder = 5;
  }
  update(dt: number, held: boolean) {
    this.on = Math.max(0, Math.min(1, this.on + (held ? dt : -dt) * 5));
    this.group.visible = this.on > 0.02;
    if (!this.group.visible) return;
    const G = this.G, P = G.player; if (!P) return;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), v = new THREE.Vector3(), s = new THREE.Vector3();
    const now = performance.now() / 1000, smell = P.sp.senses.smell * (1 + (Number(P.g.senses ?? 0.5) - 0.5)) * 1.5;
    let n = 0;
    for (const o of G.creatures) {
      if (o === P || o.dead || P.dist(o) > smell + 40) continue;
      const tr = o.trail;
      for (let i = 0; i < tr.length && n < MAXP; i += 3) {
        const age = now - tr[i + 2]; if (age > 60) continue;
        const k = (1 - age / 60) * Math.min(1.6, Math.cbrt(o.mass / 60));
        m4.compose(v.set(tr[i], G.W.height(tr[i], tr[i + 1]) + 0.25, tr[i + 1]), q, s.setScalar(0.3 + k * 0.7));
        this.puffs.setMatrixAt(n, m4); this.puffs.setColorAt(n, c.setHex(SP_COL[o.sp.id] ?? 0xffffff).multiplyScalar(0.25 + k * 0.5)); n++;
      }
    }
    // scat markers as small bright puffs
    for (const sc of G.feed.scats) { if (n >= MAXP) break; m4.compose(v.set(sc.x, G.W.height(sc.x, sc.z) + 0.4, sc.z), q, s.setScalar(1.6)); this.puffs.setMatrixAt(n, m4); this.puffs.setColorAt(n, c.setHex(SP_COL[sc.sp] ?? 0xffffff)); n++; }
    this.puffs.count = n; this.puffs.instanceMatrix.needsUpdate = true; if (this.puffs.instanceColor) this.puffs.instanceColor.needsUpdate = true;
    let r = 0;
    for (const rp of G.calls.ripples) {
      if (r >= 64) break;
      for (let w = 0; w < 3 && r < 64; w++) {
        const t = rp.t - w * 0.35; if (t < 0) continue;
        const rad = Math.max(0.5, (t / 2.5) * rp.r);
        m4.compose(v.set(rp.x, G.W.height(rp.x, rp.z) + 0.6, rp.z), q, s.set(rad, 1, rad));
        this.rings.setMatrixAt(r, m4); this.rings.setColorAt(r, c.setHex(SP_COL[rp.sp] ?? 0xffffff).multiplyScalar(Math.max(0, 1 - t / 3))); r++;
      }
    }
    this.rings.count = r; this.rings.instanceMatrix.needsUpdate = true; if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    let p = 0;
    for (const k of G.feed.carcasses) {
      if (p >= 48 || k.meat <= 0.05) continue;
      const h = 3 + k.rot * 30, rad = 1 + k.rot * 6;
      m4.compose(v.set(k.c.pos.x, k.c.pos.y, k.c.pos.z), q, s.set(rad, h, rad));
      this.plumes.setMatrixAt(p, m4); this.plumes.setColorAt(p, c.setRGB(0.5 + k.rot * 0.4, 0.55, 0.3 - k.rot * 0.2)); p++;
    }
    this.plumes.count = p; this.plumes.instanceMatrix.needsUpdate = true; if (this.plumes.instanceColor) this.plumes.instanceColor.needsUpdate = true;
    // the vision cone (rebuilt when the range or field changes)
    const see = P.sp.senses.see * (G.clock.night && !P.g.nightsight ? 0.5 : 1), fov = P.sp.senses.fov * Math.PI / 180;
    if (Math.abs(see - this.coneR) > 0.5 || fov !== this.coneFov) {
      this.coneR = see; this.coneFov = fov;
      this.cone.geometry.dispose();
      this.cone.geometry = new THREE.CircleGeometry(see, 48, -fov / 2, fov).rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
    }
    this.cone.position.set(P.pos.x, P.pos.y + 0.5, P.pos.z); this.cone.rotation.y = P.face;
  }
}
