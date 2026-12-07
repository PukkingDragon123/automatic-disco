// Geometry accumulation for the room shell kits: boxes and extruded outlines with UVs in metres (so a library texture
// lands at its painted 32 px/m, the grain along the member), a brightness tint per member in vertex colours, and
// sub-piece ranges so the view can slide each member up on its own.
import * as THREE from 'three';

export type V3 = [number, number, number];
export interface FaceOpts {
  /** metres per texture repeat (u, v): matInfo(name).mw / mh */
  rep: [number, number];
  /** which local axis the texture's u (the grain) runs along */
  grain?: 'x' | 'y' | 'z';
  /** shift in metres (vary boards cut from the same plank) */
  off?: [number, number];
  /** brightness (1 = as painted) or an [r, g, b] multiplier */
  tint?: number | V3;
  /** faces to emit: any of 'xXyYzZ' (lower case = the negative side); default all */
  faces?: string;
  /** added to the local coordinates for the uvs: the box's centre in its frame, so courses line up across boxes */
  abs?: V3;
}

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();

/** one material's triangles (non-indexed) */
export class GeoBuf {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = [];
  get count() { return this.pos.length / 3; }

  private vert(p: V3, n: V3, u: number, v: number, c: V3, m: THREE.Matrix4) {
    _v.set(p[0], p[1], p[2]).applyMatrix4(m);
    _n.set(n[0], n[1], n[2]).applyMatrix3(_m3).normalize();
    this.pos.push(_v.x, _v.y, _v.z); this.nor.push(_n.x, _n.y, _n.z); this.uv.push(u, v); this.col.push(c[0], c[1], c[2]);
  }
  /** a planar polygon fan (convex, counter-clockwise seen from the normal side), uv from a projection */
  poly(pts: V3[], n: V3, uvOf: (p: V3) => [number, number], c: V3, m: THREE.Matrix4) {
    _m3.getNormalMatrix(m);
    for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) { const [u, v] = uvOf(p); this.vert(p, n, u, v, c, m); }
  }

  /** a box of w x h x d centred on the local origin (after `m`) */
  box(w: number, h: number, d: number, m: THREE.Matrix4, o: FaceOpts) {
    const x = w / 2, y = h / 2, z = d / 2;
    const c = tintOf(o.tint), faces = o.faces ?? 'xXyYzZ';
    const [ru, rv] = o.rep, [ou, ov] = o.off ?? [0, 0], g = o.grain ?? 'x';
    // per face: corners (ccw from outside), normal, the two in-plane axes (indices) for uv
    const F: [string, V3[], V3, number, number][] = [
      ['X', [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]], [1, 0, 0], 2, 1],
      ['x', [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]], [-1, 0, 0], 2, 1],
      ['Y', [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]], [0, 1, 0], 0, 2],
      ['y', [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]], [0, -1, 0], 0, 2],
      ['Z', [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]], [0, 0, 1], 0, 1],
      ['z', [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]], [0, 0, -1], 0, 1],
    ];
    const gi = g === 'x' ? 0 : g === 'y' ? 1 : 2, A = o.abs ?? [0, 0, 0];
    for (const [k, pts, n, a, b] of F) {
      if (!faces.includes(k)) continue;
      // the grain runs along u when it lies in this face
      const [ua, va] = a === gi || b !== gi ? [a, b] : [b, a];
      this.poly(pts, n, (p) => [(p[ua] + A[ua] + ou) / ru, (p[va] + A[va] + ov) / rv], c, m);
    }
  }

  /**
   * An outline in the local XY plane (counter-clockwise, convex or not: fanned, so keep it convex) extruded from
   * z = -d/2 to +d/2: caps and side walls. UVs: caps from x, y; sides from the run along the edge and z.
   */
  prism(pts: [number, number][], d: number, m: THREE.Matrix4, o: FaceOpts, caps = true) {
    const c = tintOf(o.tint), [ru, rv] = o.rep, [ou, ov] = o.off ?? [0, 0], z = d / 2, g = o.grain ?? 'x';
    const capUV = (p: V3): [number, number] => (g === 'y' ? [(p[1] + ou) / ru, (p[0] + ov) / rv] : [(p[0] + ou) / ru, (p[1] + ov) / rv]);
    if (caps) {
      this.poly(pts.map(([x, y]) => [x, y, z] as V3), [0, 0, 1], capUV, c, m);
      this.poly([...pts].reverse().map(([x, y]) => [x, y, -z] as V3), [0, 0, -1], capUV, c, m);
    }
    let run = 0;
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      const L = Math.hypot(bx - ax, by - ay);
      if (L < 1e-6) continue;
      const n: V3 = [(by - ay) / L, -(bx - ax) / L, 0];
      const r0 = run, r1 = run + L; run = r1;
      const q: V3[] = [[ax, ay, -z], [bx, by, -z], [bx, by, z], [ax, ay, z]];
      const uvs: [number, number][] = g === 'z' ? [[-z, r0], [-z, r1], [z, r1], [z, r0]] : [[r0, -z], [r1, -z], [r1, z], [r0, z]];
      _m3.getNormalMatrix(m);
      const k = [0, 1, 2, 0, 2, 3];
      for (const j of k) this.vert(q[j], n, (uvs[j][0] + ou) / ru, (uvs[j][1] + ov) / rv, c, m);
    }
  }

  /** a cylinder along local y (n sides), height h, radius r */
  cyl(r: number, h: number, n: number, m: THREE.Matrix4, o: FaceOpts, r2 = r) {
    const pts: [number, number][] = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push([Math.cos(a), Math.sin(a)]); }
    const c = tintOf(o.tint), [ru, rv] = o.rep;
    _m3.getNormalMatrix(m);
    const y = h / 2;
    for (let i = 0; i < n; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n];
      const q: V3[] = [[ax * r, -y, az * r], [ax * r2, y, az * r2], [bx * r2, y, bz * r2], [bx * r, -y, bz * r]];
      const nm: V3 = [(ax + bx) / 2, 0, (az + bz) / 2];
      const u0 = (i / n) * Math.PI * 2 * r / ru, u1 = ((i + 1) / n) * Math.PI * 2 * r / ru;
      const uvs: [number, number][] = [[u0, -y / rv], [u0, y / rv], [u1, y / rv], [u1, -y / rv]];
      for (const j of [0, 1, 2, 0, 2, 3]) this.vert(q[j], nm, uvs[j][0], uvs[j][1], c, m);
    }
    this.poly(pts.map(([x, z]) => [x * r2, y, z * r2] as V3).reverse(), [0, 1, 0], (p) => [p[0] / ru, p[2] / rv], c, m);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

function tintOf(t: number | V3 | undefined): V3 { return t === undefined ? [1, 1, 1] : typeof t === 'number' ? [t, t, t] : t; }

/** a transform from a position, a yaw about y, and an optional roll about the local x and z axes */
export function mat4(x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), new THREE.Vector3(1, 1, 1));
}
