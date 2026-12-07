// FRACTURE: a solid box (a wall metre, a slab, a crate side) broken into convex chunks. Each chunk is a Voronoi cell
// of a few random seeds clipped to the box: the box's own faces where they survive (group 0: the outside, drawn in the
// thing's own material) and the fresh broken faces between neighbours (group 1: the inside material). Chunks keep the
// box's frame (they are not re-centred), so a texture mapped in object space runs on across them unbroken; the hull
// points are what Rapier needs for a convex collider.
//
//   fractureBox(sx, sy, sz, n, seed) -> { geo, hull, centre, vol }[]   box centred on the origin, n chunks (>= 2)
import * as THREE from 'three';

export interface Chunk { geo: THREE.BufferGeometry; hull: Float32Array; centre: THREE.Vector3; vol: number }
interface Face { p: THREE.Vector3[]; inner: boolean }

function rng(seed: number) { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function boxFaces(hx: number, hy: number, hz: number): Face[] {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x * hx, y * hy, z * hz);
  // counter-clockwise seen from outside
  return [
    { p: [V(1, -1, -1), V(1, 1, -1), V(1, 1, 1), V(1, -1, 1)], inner: false },
    { p: [V(-1, -1, -1), V(-1, -1, 1), V(-1, 1, 1), V(-1, 1, -1)], inner: false },
    { p: [V(-1, 1, -1), V(-1, 1, 1), V(1, 1, 1), V(1, 1, -1)], inner: false },
    { p: [V(-1, -1, -1), V(1, -1, -1), V(1, -1, 1), V(-1, -1, 1)], inner: false },
    { p: [V(-1, -1, 1), V(1, -1, 1), V(1, 1, 1), V(-1, 1, 1)], inner: false },
    { p: [V(-1, -1, -1), V(-1, 1, -1), V(1, 1, -1), V(1, -1, -1)], inner: false },
  ];
}
/** keep the part of a convex polyhedron where n.p <= d; the cut is closed with a new inner face */
function clip(faces: Face[], n: THREE.Vector3, d: number): Face[] {
  const out: Face[] = [], cut: THREE.Vector3[] = [];
  for (const f of faces) {
    const P = f.p, q: THREE.Vector3[] = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], da = n.dot(a) - d, db = n.dot(b) - d;
      if (da <= 0) q.push(a);
      if ((da <= 0) !== (db <= 0)) { const x = a.clone().lerp(b, da / (da - db)); q.push(x); cut.push(x); }
    }
    if (q.length >= 3) out.push({ p: q, inner: f.inner });
  }
  // the cut face: the crossing points in order round their middle, counter-clockwise about n (outward here)
  const u: THREE.Vector3[] = [];
  for (const p of cut) if (!u.some((o) => o.distanceToSquared(p) < 1e-10)) u.push(p);
  if (u.length >= 3) {
    const c = u.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / u.length);
    const e1 = (Math.abs(n.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).cross(n).normalize(), e2 = new THREE.Vector3().crossVectors(n, e1);
    u.sort((a, b) => Math.atan2(_t.subVectors(a, c).dot(e2), _t.dot(e1)) - Math.atan2(_t.subVectors(b, c).dot(e2), _t.dot(e1)));
    out.push({ p: u, inner: true });
  }
  return out;
}
const _t = new THREE.Vector3(), _n = new THREE.Vector3(), _e = new THREE.Vector3();

export function fractureBox(sx: number, sy: number, sz: number, n: number, seed: number): Chunk[] {
  const R = rng(seed), hx = sx / 2, hy = sy / 2, hz = sz / 2;
  // seeds spread over the face of the box (the thin axis matters little), not too close together
  const S: THREE.Vector3[] = [];
  for (let k = 0; k < 200 && S.length < Math.max(2, n); k++) {
    const p = new THREE.Vector3((R() * 2 - 1) * hx * 0.92, (R() * 2 - 1) * hy * 0.92, (R() * 2 - 1) * hz * 0.5);
    const minD = Math.sqrt((sx * sy) / Math.max(2, n)) * 0.45;
    if (S.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > minD)) S.push(p);
  }
  const out: Chunk[] = [];
  for (let i = 0; i < S.length; i++) {
    let faces = boxFaces(hx, hy, hz);
    for (let j = 0; j < S.length && faces.length; j++) {
      if (j === i) continue;
      const nn = _n.subVectors(S[j], S[i]).normalize().clone(), mid = _e.addVectors(S[i], S[j]).multiplyScalar(0.5);
      // a little warp on each bisector, so the cracks do not all run at the same neat angles
      nn.x += (R() - 0.5) * 0.25; nn.y += (R() - 0.5) * 0.25; nn.normalize();
      faces = clip(faces, nn, nn.dot(mid));
    }
    if (faces.length < 4) continue;
    // triangles, flat normals, outer faces then inner ones (two groups)
    const pos: number[] = [], nor: number[] = [], vert: THREE.Vector3[] = [];
    let outerN = 0, vol = 0;
    const emit = (inner: boolean) => {
      for (const f of faces) {
        if (f.inner !== inner) continue;
        const a = f.p[0];
        for (let k = 1; k + 1 < f.p.length; k++) {
          const b = f.p[k], c = f.p[k + 1];
          const nr = _t.subVectors(b, a).cross(_e.subVectors(c, a));
          if (nr.lengthSq() < 1e-12) continue;
          nr.normalize();
          pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
          for (let m = 0; m < 3; m++) nor.push(nr.x, nr.y, nr.z);
          vol += a.dot(_e.crossVectors(b, c)) / 6;
        }
        for (const p of f.p) if (!vert.some((o) => o.distanceToSquared(p) < 1e-10)) vert.push(p);
      }
    };
    emit(false); outerN = pos.length / 3; emit(true);
    if (vol <= 1e-6 || vert.length < 4) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.addGroup(0, outerN, 0); geo.addGroup(outerN, pos.length / 3 - outerN, 1);
    geo.computeBoundingSphere();
    const hull = new Float32Array(vert.length * 3);
    const centre = new THREE.Vector3();
    vert.forEach((p, k) => { hull[k * 3] = p.x; hull[k * 3 + 1] = p.y; hull[k * 3 + 2] = p.z; centre.add(p); });
    centre.multiplyScalar(1 / vert.length);
    out.push({ geo, hull, centre, vol });
  }
  return out;
}
