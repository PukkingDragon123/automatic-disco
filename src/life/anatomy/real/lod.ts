// THE FAR LEVEL OF DETAIL of a standard model: the very same skinned vertices (and texture, morph and skin) drawn
// through a coarser index. Every body vertex clusters onto its even (ring, step) neighbour on the shared template
// (template.gen.ts COARSE, written by make.py), so the hide's quads coarsen 2x2 to a quarter of the faces with no new
// vertices. The UV seams stay where they are (a seam vertex keeps its place, so the islands still meet), a vertex
// whose partner lies only on another island keeps its own, and where a region has copies (a splice's extra rumps)
// each takes its nearest partner. Parts (eyes, ears, feet, crests, fans, machinery) are kept whole.
import * as THREE from 'three';
import { COARSE } from './template.gen';

const NONE = 65535;

/** the coarse geometry sharing `geo`'s attributes; TV: each vertex's template vertex (NONE for parts; vertices past
 *  its end, a fitted worker's machinery, count as parts) */
export function farGeometry(geo: THREE.BufferGeometry, TV: Uint16Array): THREE.BufferGeometry {
  const idx = geo.index!.array, P = geo.attributes.position.array as Float32Array;
  const n = geo.attributes.position.count, m = Math.min(n, TV.length);
  const byTV = new Map<number, number[]>();
  for (let v = 0; v < m; v++) { const t = TV[v]; if (t === NONE) continue; const l = byTV.get(t); if (l) l.push(v); else byTV.set(t, [v]); }
  // the UV islands: a seam splits its vertices, so the islands are the index's connected pieces
  const up = new Int32Array(n).map((_, i) => i);
  const find = (x: number) => { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; };
  for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]), b = find(idx[t + 1]), c = find(idx[t + 2]); up[b] = a; up[find(c)] = a; }
  const to = new Int32Array(n);
  for (let v = 0; v < n; v++) {
    to[v] = v;
    const t = v < m ? TV[v] : NONE;
    if (t === NONE || t >= COARSE.length || COARSE[t] === t) continue;
    const l = byTV.get(COARSE[t]); if (!l) continue;
    // a seam vertex (its twin on the neighbouring island sits on the same spot) stays, so the islands still meet
    const iv = find(v);
    if (byTV.get(t)!.some((w) => find(w) !== iv && (P[w * 3] - P[v * 3]) ** 2 + (P[w * 3 + 1] - P[v * 3 + 1]) ** 2 + (P[w * 3 + 2] - P[v * 3 + 2]) ** 2 < 1e-8)) continue;
    // the partner on the same island, in the same copy (the nearest)
    let best = -1, bd = Infinity;
    for (const w of l) {
      if (find(w) !== iv) continue;
      const dx = P[w * 3] - P[v * 3], dy = P[w * 3 + 1] - P[v * 3 + 1], dz = P[w * 3 + 2] - P[v * 3 + 2], d = dx * dx + dy * dy + dz * dz;
      if (d < bd) { bd = d; best = w; }
    }
    if (best >= 0) to[v] = best;
  }
  const out: number[] = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = to[idx[t]], b = to[idx[t + 1]], c = to[idx[t + 2]];
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
  g.morphAttributes = geo.morphAttributes; g.morphTargetsRelative = geo.morphTargetsRelative;
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1));
  g.boundingSphere = geo.boundingSphere?.clone() ?? null;
  return g;
}
