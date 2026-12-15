// Creature assets: a species' GLB (its parts at two levels of detail, skinned to the shared skeleton) and its baked
// maps (tools/blender/creatures/build.py), loaded once and shared by every body of the species. A hybrid takes each
// part from a donor of the same family: the donor's geometry is carried onto the hybrid skeleton bone by bone (each
// bone moves its vertices by the joint's new place and the girth ratio, blended by the skin weights), the parts are
// scaled to meet at their sockets, and the whole stands on its legs again.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROSTER, PARENT, REGIONS, type SpeciesRec, type PartName } from './roster.gen';
import { smoothTex } from '../game/look';
import { pixelTexture } from '../../life/kit';
import { NB, BI, clamp } from './rig';

const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
export const MODEL_DIR = BASE + 'models/creatures/';
/** meat and hit regions (DESIGN.md 15) */
export const REG = ['head', 'neck', 'torso', 'legFL', 'legFR', 'legHL', 'legHR', 'tail'] as const;
export type Region = (typeof REG)[number];
const PARTS_ALL: PartName[] = ['torso', 'neck', 'head', 'crown', 'back', 'fore', 'hind', 'tail'];

export interface Tex { c: THREE.Texture; n: THREE.Texture; m: THREE.Texture; z: THREE.Texture }
export interface Asset { rec: SpeciesRec; parts: Partial<Record<PartName, [THREE.BufferGeometry, THREE.BufferGeometry | null]>>; tex: Tex }

const cache = new Map<string, Promise<Asset>>();
let loader: GLTFLoader | null = null;
const tl = new THREE.TextureLoader();
const tex = (url: string, srgb: boolean) => tl.loadAsync(url).then((t) => {
  t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; smoothTex(t); t.anisotropy = 8; t.needsUpdate = true; return t;
});
/** the hand-painted pixel skin (CREATURE-BIBLE, ODDWORLD look): colour and recolour masks drawn texel-crisp, their
 *  smaller mips taking each 2x2 block's most frequent colour so a far creature keeps its palette (life/kit.ts) */
const pixTex = (url: string, srgb: boolean) => tl.loadAsync(url).then((t) => {
  const im = t.image as HTMLImageElement, W = im.width, H = im.height;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, W, H).data;
  const p = pixelTexture(new Uint8Array(d.buffer, d.byteOffset, d.byteLength), W, H);
  p.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; p.userData.pixel = true; p.needsUpdate = true;
  t.dispose(); return p as THREE.Texture;
});

export const hasModel = (id: string) => !!ROSTER[id];

export function loadAsset(id: string): Promise<Asset> {
  let p = cache.get(id);
  if (p) return p;
  const rec = ROSTER[id];
  if (!rec) return Promise.reject(new Error('[creatures] no model for ' + id));
  p = (async () => {
    loader ??= new GLTFLoader();
    const D = MODEL_DIR;
    const [gl, c, n, m, z] = await Promise.all([loader.loadAsync(D + rec.glb), pixTex(D + rec.tex.c, true), tex(D + rec.tex.n, false), tex(D + rec.tex.m, false), pixTex(D + rec.tex.z, false)]);
    const parts: Asset['parts'] = {};
    gl.scene.traverse((o) => {
      const me = o as THREE.Mesh;
      if (!me.isMesh) return;
      // the loader makes node names unique (the mesh 'head' would become 'head_1' beside the bone 'head'): use the original
      const raw = typeof me.userData.name === 'string' ? (me.userData.name as string) : me.name;
      const lod = raw.endsWith('_lod1') ? 1 : 0, name = raw.replace(/_lod1$/, '') as PartName;
      const g = me.geometry;
      for (const [a, b] of [['_anchor', 'aAnchor'], ['_gene', 'aGene']]) { const at = g.getAttribute(a); if (at) { g.setAttribute(b, at); g.deleteAttribute(a); } }
      if (!g.getAttribute('aAnchor')) g.setAttribute('aAnchor', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
      if (!g.getAttribute('aGene')) g.setAttribute('aGene', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1));
      (parts[name] ??= [null as unknown as THREE.BufferGeometry, null])[lod] = g;
    });
    return { rec, parts, tex: { c, n, m, z } };
  })();
  cache.set(id, p);
  p.catch(() => cache.delete(id));
  return p;
}

// ------------------------------------------------------------------------------------------------ hybrid plan
/** which species gives each part */
export type Donors = Record<PartName, string>;
export interface Plan {
  donors: Donors; key: string;
  /** rest joints, tips, girths of the body (model space) */
  pos: number[][]; tip: number[][]; rad: number[];
  /** per bone: the joint's place in its own donor and the girth ratio (hybrid / donor), and the lift that stands it */
  scale: Record<PartName, number>; lift: number;
}
const PART_OF_BONE = REGIONS as PartName[];

export function plan(A: Record<string, Asset>, donors: Donors): Plan {
  const key = PARTS_ALL.map((p) => donors[p]).join('|');
  const recOf = (b: number) => A[donors[PART_OF_BONE[b]]].rec;
  const s: Record<string, number> = { torso: 1 };
  const order: PartName[] = ['neck', 'head', 'tail', 'hind', 'fore'];
  const root: Record<string, number> = { neck: BI.neck[0], head: BI.head, tail: BI.tail[0], hind: BI.thigh[0], fore: BI.uarm[0] };
  for (const X of order) {
    const b0 = root[X], Y = PART_OF_BONE[PARENT[b0]];
    const rY = A[donors[Y]].rec.bones.rad[b0], rX = A[donors[X]].rec.bones.rad[b0];
    s[X] = clamp(s[Y] * (rY > 1e-4 && rX > 1e-4 ? rY / rX : 1), 0.4, 2.5);
  }
  s.crown = s.head; s.back = s.torso;
  const pos: number[][] = [], tip: number[][] = [], rad: number[] = [];
  for (let b = 0; b < NB; b++) {
    const X = PART_OF_BONE[b], D = recOf(b).bones, p = PARENT[b];
    if (p < 0) { pos.push(D.pos[b].slice()); }
    else {
      const Y = PART_OF_BONE[p], chainRoot = X !== Y;
      const src = chainRoot ? A[donors[Y]].rec.bones : D, k = chainRoot ? s[Y] : s[X];
      pos.push([0, 1, 2].map((i) => pos[p][i] + k * (src.pos[b][i] - src.pos[p][i])));
    }
    tip.push([0, 1, 2].map((i) => pos[b][i] + s[X] * (D.tip[b][i] - D.pos[b][i])));
    rad.push(s[X] * D.rad[b]);
  }
  // stand it on its legs: the shorter pair of legs reaches the ground, a longer pair bends
  let lift = -Infinity;
  for (const [X, toes] of [['hind', BI.toe], ['fore', BI.finger]] as const) {
    if (X === 'fore' && A[donors.fore].rec.family === 'theropod') continue;
    const D = A[donors[X]].rec.bones;
    for (const t of toes) lift = Math.max(lift, pos[t][1] - s[X] * D.pos[t][1]);
  }
  if (!isFinite(lift)) lift = 0;
  for (const q of [...pos, ...tip]) q[1] -= lift;
  return { donors, key, pos, tip, rad, scale: s as Record<PartName, number>, lift };
}

/** a donor part's geometry carried onto the hybrid skeleton */
function retarget(g: THREE.BufferGeometry, donor: SpeciesRec, P: Plan): THREE.BufferGeometry {
  const out = g.clone();
  const pos = out.getAttribute('position') as THREE.BufferAttribute, anc = out.getAttribute('aAnchor') as THREE.BufferAttribute;
  const si = out.getAttribute('skinIndex') as THREE.BufferAttribute, sw = out.getAttribute('skinWeight') as THREE.BufferAttribute;
  const D = donor.bones;
  const k = new Float32Array(NB);
  for (let b = 0; b < NB; b++) k[b] = clamp(D.rad[b] > 1e-4 ? P.rad[b] / D.rad[b] : 1, 0.3, 3);
  const move = (attr: THREE.BufferAttribute, i: number) => {
    let x = 0, y = 0, z = 0, W = 0;
    const px = attr.getX(i), py = attr.getY(i), pz = attr.getZ(i);
    for (let c = 0; c < 4; c++) {
      const w = sw.getComponent(i, c); if (w <= 0) continue;
      const b = si.getComponent(i, c), d = D.pos[b], h = P.pos[b];
      x += w * (h[0] + k[b] * (px - d[0])); y += w * (h[1] + k[b] * (py - d[1])); z += w * (h[2] + k[b] * (pz - d[2])); W += w;
    }
    if (W > 0) attr.setXYZ(i, x / W, y / W, z / W);
  };
  for (let i = 0; i < pos.count; i++) { move(pos, i); move(anc, i); }
  const mo = out.morphAttributes.position;
  if (mo) for (const m of mo) for (let i = 0; i < m.count; i++) {
    let kk = 0; for (let c = 0; c < 4; c++) kk += sw.getComponent(i, c) * k[si.getComponent(i, c)];
    m.setXYZ(i, m.getX(i) * kk, m.getY(i) * kk, m.getZ(i) * kk);
  }
  return out;
}

/** region of every vertex (head, neck, torso, legs by side, tail) as the attribute aReg */
function regions(g: THREE.BufferGeometry, part: PartName, quad: boolean, sideL: number) {
  const n = g.attributes.position.count, a = new Float32Array(n), P = g.attributes.position as THREE.BufferAttribute;
  const fixed = part === 'head' || part === 'crown' ? 0 : part === 'neck' ? 1 : part === 'torso' || part === 'back' ? 2 : part === 'tail' ? 7 : -1;
  for (let i = 0; i < n; i++) {
    if (fixed >= 0) { a[i] = fixed; continue; }
    const left = P.getX(i) * sideL >= 0;
    a[i] = part === 'hind' ? (left ? 5 : 6) : quad ? (left ? 3 : 4) : 2;
  }
  g.setAttribute('aReg', new THREE.Float32BufferAttribute(a, 1));
}

export interface Built { species: string; tex: Tex; rec: SpeciesRec; lod: [THREE.BufferGeometry, THREE.BufferGeometry | null] }
const built = new Map<string, Built[]>();
/** the body's geometry: one merged mesh per donor species and level of detail (cached per hybrid recipe) */
export function assemble(A: Record<string, Asset>, P: Plan, quad: boolean, sideL: number): Built[] {
  const hit = built.get(P.key);
  if (hit) return hit;
  const pure = PARTS_ALL.every((p) => P.donors[p] === P.donors.torso);
  const by = new Map<string, PartName[]>();
  for (const p of PARTS_ALL) { const d = P.donors[p]; if (!A[d].parts[p]) continue; if (!by.has(d)) by.set(d, []); by.get(d)!.push(p); }
  const out: Built[] = [];
  for (const [sp, parts] of by) {
    const a = A[sp];
    const lods: (THREE.BufferGeometry | null)[] = [0, 1].map((lod) => {
      const gs: THREE.BufferGeometry[] = [];
      for (const p of parts) {
        const src = a.parts[p]![lod];
        if (!src) continue;
        const g = pure ? src.clone() : retarget(src, a.rec, P);
        regions(g, p, quad, sideL);
        if (!g.morphAttributes.position) g.morphAttributes.position = [new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)];
        g.morphTargetsRelative = true;
        gs.push(g);
      }
      if (!gs.length) return null;
      const m = mergeGeometries(gs, false);
      m.morphTargetsRelative = true;   // (mergeGeometries leaves it false: the display morph would scale the body to nothing)
      for (const g of gs) g.dispose();
      return m;
    });
    if (lods[0]) out.push({ species: sp, tex: a.tex, rec: a.rec, lod: [lods[0], lods[1]] });
  }
  built.set(P.key, out);
  return out;
}
