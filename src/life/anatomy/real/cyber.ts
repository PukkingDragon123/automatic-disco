// CYBORG WORKERS ON STANDARD MODELS: a fitted creature (Design.fit) built from the creature standard wears the same
// machinery as the procedural bodies (cyber/mount.ts growCyber builds it). The fitting context is read off the
// creature's own re-posed geometry:
//   at(t, a)  the trunk's surface between the hips (t 0) and the shoulders (t 1), angle a round from the top (+pi/2 the
//             +x flank): a polar table of the trunk's outermost vertices (rump, torso and back parts) in slices
//   head      the skull's centre, facing and size from the head region's vertices (ears and horns trimmed off)
//   neck      the ring the collar closes on, part way up the neck
//   legs      each leg's joints and bones, its thickness (the forearm or shin) and where it leaves the body
// The parts are built on a page of their own and appended to the model's geometry, rigidly skinned to the standard
// skeleton's bones; the texture becomes the creature's map with the machinery's page beside it (one draw, one map).
import * as THREE from 'three';
import type { Design } from '../../design';
import type { Rig, V3 } from '../../morph';
import { Body, chainSkin } from '../core';
import { growCyber, type CyLeg } from '../../cyber/mount';
import { CYBER } from '../../cyber/catalog';
import { REGION, type SocketName } from './types';
import { creatureTexture } from './paint';

type Baked = { geo: THREE.BufferGeometry; tex: THREE.DataTexture };
const BACK = 12;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const pct = (xs: number[], q: number) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))]; };

/** append a fitted design's machinery to its baked standard model (returned as is when nothing is fitted) */
export function fitCyber(d: Design, rig: Rig, rest: V3[], sockets: Partial<Record<SocketName, { bone: number; at: V3 }>>, b: Baked, REG: Uint8Array): Baked {
  if (!(d.fit ?? []).some((id) => CYBER[id])) return b;
  const g = b.geo, P = g.attributes.position.array as Float32Array, N = g.attributes.normal.array as Float32Array;
  const SI = g.attributes.skinIndex.array as Uint16Array, SW = g.attributes.skinWeight.array as Float32Array;
  const nv = P.length / 3, pv = (v: number): V3 => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
  const top = (v: number) => { let bj = SI[v * 4], bw = SW[v * 4]; for (let j = 1; j < 4; j++) if (SW[v * 4 + j] > bw) { bw = SW[v * 4 + j]; bj = SI[v * 4 + j]; } return bj; };
  const names = rig.bones.map((x) => x.name), bi = (n: string) => names.indexOf(n);
  const hips = 0, chest = Math.max(0, bi('chest')), neck0 = bi('neck0'), neck1 = bi('neck1');
  const H = rig.height, L = rig.length;

  // ------------------------------------------------ the trunk's surface: outermost vertices in slices and sectors
  const avgZ = (ls: number[][]) => (ls.length ? ls.reduce((s, l) => s + rest[l[0]][2], 0) / ls.length : NaN);
  let z0 = avgZ(rig.legs.filter((l) => l.kind === 'hind').map((l) => l.bones)), z1 = avgZ(rig.legs.filter((l) => l.kind === 'fore' && l.pair === 0).map((l) => l.bones));
  if (!Number.isFinite(z0)) z0 = rest[hips][2];
  if (!Number.isFinite(z1)) z1 = rest[chest][2] + L * 0.2;
  if (z1 - z0 < L * 0.1) z1 = z0 + L * 0.1;
  const NT = 15, NA = 24, T0 = -0.2, T1 = 1.2;
  const fs = (t: number) => ((t - T0) / (T1 - T0)) * (NT - 1);
  const trunk: number[] = [];
  for (let v = 0; v < nv; v++) if (REG[v] === REGION.rump || REG[v] === REGION.torso || REG[v] === BACK) trunk.push(v);
  const lo = new Float32Array(NT).fill(Infinity), hi = new Float32Array(NT).fill(-Infinity);
  const sl = (v: number) => Math.round(Math.max(0, Math.min(NT - 1, fs((P[v * 3 + 2] - z0) / (z1 - z0)))));
  for (const v of trunk) { const s = sl(v); lo[s] = Math.min(lo[s], P[v * 3 + 1]); hi[s] = Math.max(hi[s], P[v * 3 + 1]); }
  const cy = new Float32Array(NT);
  for (let s = 0; s < NT; s++) {
    let k = 0; while (k < NT && !(Number.isFinite(lo[Math.max(0, s - k)]) || Number.isFinite(lo[Math.min(NT - 1, s + k)]))) k++;
    const q = Number.isFinite(lo[Math.max(0, s - k)]) ? Math.max(0, s - k) : Math.min(NT - 1, s + k);
    cy[s] = Number.isFinite(lo[q]) ? (lo[q] + hi[q]) / 2 : rest[hips][1];
  }
  // the machinery's scale: the trunk's own breadth (a standard record's width spans the spread feet too)
  const W = trunk.length ? Math.max(L * 0.12, 2 * pct(trunk.map((v) => Math.abs(P[v * 3])), 0.95)) : rig.width;
  const cell = new Int32Array(NT * NA).fill(-1), cr = new Float32Array(NT * NA);
  for (const v of trunk) {
    const s = sl(v), x = P[v * 3], y = P[v * 3 + 1] - cy[s], a = Math.atan2(x, y);
    const k = ((Math.round((a / (Math.PI * 2)) * NA) % NA) + NA) % NA, r = Math.hypot(x, y);
    if (r > cr[s * NA + k]) { cr[s * NA + k] = r; cell[s * NA + k] = v; }
  }
  const at = (t: number, a: number): { p: V3; n: V3 } => {
    const f = Math.max(0, Math.min(NT - 1, fs(t))), gk = (a / (Math.PI * 2)) * NA;
    for (let reach = 0; reach < 6; reach++) {
      let w = 0; const p: V3 = [0, 0, 0], n: V3 = [0, 0, 0];
      const s0 = Math.floor(f), k0 = Math.floor(gk);
      for (let ds = -reach; ds <= 1 + reach; ds++) for (let dk = -reach; dk <= 1 + reach; dk++) {
        const s = s0 + ds, k = (((k0 + dk) % NA) + NA) % NA; if (s < 0 || s >= NT) continue;
        const v = cell[s * NA + k]; if (v < 0) continue;
        const ww = 1 / (0.05 + Math.abs(s - f) + Math.abs(k0 + dk - gk));
        w += ww; for (let j = 0; j < 3; j++) { p[j] += P[v * 3 + j] * ww; n[j] += N[v * 3 + j] * ww; }
      }
      if (w > 0) return { p: [p[0] / w, p[1] / w, p[2] / w], n: nrm(n) };
    }
    const c: V3 = [0, rest[hips][1], z0 + (z1 - z0) * t];
    return { p: [c[0] + Math.sin(a) * W * 0.5, c[1] + Math.cos(a) * H * 0.2, c[2]], n: [Math.sin(a), Math.cos(a), 0] };
  };

  // ------------------------------------------------ the head
  const iH = rig.head, hb = rest[iH];
  const hv: number[] = [];
  for (let v = 0; v < nv; v++) if ((REG[v] === REGION.head || REG[v] === REGION.eye) && top(v) === iH) hv.push(v);
  const col = (j: number) => hv.map((v) => P[v * 3 + j]);
  const hx = col(0), hy = col(1), hz = col(2);
  const hc: V3 = hv.length ? [0, (pct(hy, 0.05) + pct(hy, 0.95)) / 2, (pct(hz, 0.05) + pct(hz, 0.95)) / 2] : hb;
  const mouth = sockets.mouth?.at ?? [hc[0], hc[1], hc[2] + L * 0.1];
  const f0 = nrm(sub(mouth, hb)), fwd = nrm([0, f0[1] * 0.5, f0[2]]);
  const up = nrm(sub([0, 1, 0], [fwd[0] * fwd[1], fwd[1] * fwd[1], fwd[2] * fwd[1]]));
  const hl = hv.length ? Math.max(W * 0.3, pct(hz, 0.97) - pct(hz, 0.03)) : L * 0.2;
  const hw = hv.length ? Math.max(W * 0.15, (pct(hx, 0.97) - pct(hx, 0.03)) * 0.62) : W * 0.35;
  const hh = hv.length ? Math.max(W * 0.12, (pct(hy, 0.97) - pct(hy, 0.03)) * 0.7) : W * 0.3;

  // ------------------------------------------------ the neck ring, part way up from the shoulders
  let neck: { bone: number; c: V3; dir: V3; r: number } | null = null;
  if (neck0 >= 0) {
    const a = rest[neck0], dir = nrm(sub(hb, a)), nl = Math.hypot(...sub(hb, a));
    const st: V3 = [a[0] + dir[0] * nl * 0.45, a[1] + dir[1] * nl * 0.45, a[2] + dir[2] * nl * 0.45];
    let n = 0; const c: V3 = [0, 0, 0]; const ring: number[] = [];
    for (let v = 0; v < nv; v++) if (REG[v] === REGION.neck && Math.abs(dot(sub(pv(v), st), dir)) < nl * 0.08) { ring.push(v); n++; for (let j = 0; j < 3; j++) c[j] += P[v * 3 + j]; }
    if (n >= 6) {
      const cc: V3 = [c[0] / n, c[1] / n, c[2] / n];
      let r = 0; for (const v of ring) { const q = sub(pv(v), cc); r += Math.sqrt(Math.max(0, dot(q, q) - dot(q, dir) ** 2)); }
      neck = { bone: neck1 >= 0 && dot(sub(st, rest[neck1]), dir) > 0 ? neck1 : neck0, c: cc, dir, r: r / n };
    }
  }

  // ------------------------------------------------ the legs: joints, thickness, where each leaves the body
  const legs: CyLeg[] = rig.legs.filter((l) => l.kind === 'fore' || l.kind === 'hind').map((l) => {
    const B = l.bones, J = B.map((x) => rest[x]);
    let r = 0, n = 0;
    if (B.length > 2) {
      const a = J[1], ab = sub(J[2], J[1]), L2 = dot(ab, ab) || 1e-9;
      for (let v = 0; v < nv; v++) {
        if (top(v) !== B[1]) continue;
        const q = sub(pv(v), a), t = Math.max(0, Math.min(1, dot(q, ab) / L2));
        r += Math.hypot(q[0] - ab[0] * t, q[1] - ab[1] * t, q[2] - ab[2] * t); n++;
      }
    }
    const lr = n ? (r / n) * 0.9 : W * 0.08;
    let tot = 0; for (let k = 0; k + 1 < J.length; k++) tot += Math.hypot(...sub(J[k + 1], J[k]));
    const belly = at((J[0][2] - z0) / (z1 - z0), Math.PI).p[1];
    const rootT = Math.max(0.06, Math.min(0.55, (J[0][1] - belly) / Math.max(1e-3, tot)));
    return { fore: l.kind === 'fore', side: l.side, pair: l.pair, bones: B, J, r: lr, rootT };
  });

  // ------------------------------------------------ build the machinery
  const body = new Body(512);
  body.seed = d.seed; body.levelCap = 1; body.quickLevels = 0;
  const neckJ: V3 = neck0 >= 0 ? rest[neck0] : [rest[chest][0], rest[chest][1], rest[chest][2] + L * 0.2];
  growCyber({
    d, body, rig, rest, W, H, L, seed: d.seed, spine: chainSkin([rest[hips], rest[chest], neckJ], [hips, chest, chest], 0.3), at,
    chest, hips, legs, arms: [],
    head: { bone: iH, c: hc, fwd, up, hw, hh, hl, eyes: (rig.eyes ?? []).map((e) => rest[e.bone]) },
    neck,
  });
  if (!body.pieces.length) return b;
  return append(b, body.build({ den: 64, maxScale: 6, budget: 6000 }));
}

/** the creature's geometry and map with the machinery's beside them (the atlas: creature left, machinery right) */
function append(b: Baked, c: Baked): Baked {
  const g0 = b.geo, g1 = c.geo, i0 = b.tex.image as { data: Uint8Array; width: number; height: number }, i1 = c.tex.image as { data: Uint8Array; width: number; height: number };
  const w0 = i0.width, h0 = i0.height, w1 = i1.width, h1 = i1.height, aw = w0 + w1, ah = Math.max(h0, h1);
  const data = new Uint8Array(aw * ah * 4);
  for (let y = 0; y < h0; y++) data.set(i0.data.subarray(y * w0 * 4, (y + 1) * w0 * 4), y * aw * 4);
  for (let y = 0; y < h1; y++) data.set(i1.data.subarray(y * w1 * 4, (y + 1) * w1 * 4), (y * aw + w0) * 4);
  const n0 = g0.attributes.position.count, n1 = g1.attributes.position.count, n = n0 + n1;
  const cat = (k: string, size: number, T: Float32ArrayConstructor | Uint16ArrayConstructor) => {
    const o = new T(n * size), a = g0.attributes[k]?.array as ArrayLike<number> | undefined, c2 = g1.attributes[k]?.array as ArrayLike<number> | undefined;
    if (a) o.set(a); if (c2) o.set(c2, n0 * size);
    return o;
  };
  const UV = cat('uv', 2, Float32Array) as Float32Array;
  for (let v = 0; v < n0; v++) { UV[v * 2] *= w0 / aw; UV[v * 2 + 1] *= h0 / ah; }
  for (let v = n0; v < n; v++) { UV[v * 2] = (w0 + UV[v * 2] * w1) / aw; UV[v * 2 + 1] *= h1 / ah; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(cat('position', 3, Float32Array), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(cat('normal', 3, Float32Array), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(cat('skinIndex', 4, Uint16Array), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(cat('skinWeight', 4, Float32Array), 4));
  if (g0.attributes.scar) g.setAttribute('scar', new THREE.BufferAttribute(cat('scar', 1, Float32Array), 1));
  const m0 = g0.morphAttributes.position?.[0];
  if (m0) { const F = new Float32Array(n * 3); F.set(m0.array as Float32Array); g.morphAttributes.position = [new THREE.BufferAttribute(F, 3)]; g.morphTargetsRelative = true; }
  const I0 = g0.index!.array, I1 = g1.index!.array, I = new Uint32Array(I0.length + I1.length);
  I.set(I0); for (let k = 0; k < I1.length; k++) I[I0.length + k] = I1[k] + n0;
  g.setIndex(new THREE.BufferAttribute(I, 1));
  g.computeBoundingSphere();
  if (g.boundingSphere) g.boundingSphere.radius *= 1.6;
  b.tex.dispose(); c.tex.dispose(); g0.dispose(); g1.dispose();
  return { geo: g, tex: creatureTexture(data, aw, ah) };
}
