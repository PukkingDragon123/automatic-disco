// Splices on the creature standard (types.ts): a bred beast's body regions come from its donor species
// (Design.splice). Every species shares the template topology, so each region's triangles are taken from its donor,
// re-posed bone by bone onto the host's skeleton (the host is the base species, d.beast), and the donor's hide is
// pulled onto the host's over the seam rings (the shared template vertices, falling off over a few rings): grown, not
// glued. A healed graft scar runs along each seam (vertex attribute `scar`, creatureMesh). An extra limb pair grows from
// the host's collapsed mid sockets (a second shoulder girdle: the arms donor's mid legs, new bones under the chest);
// extra rumps are the rump donor's spare hindquarters (region 'spare' in every .glb) grafted beside the host's own on
// the hips. The texture is an atlas of the donors' paint maps, each colourised with the design's (shared) colours.
import type { Design } from '../../design';
import { CREATURES } from './creatures.gen';
import { REGION, type CreatureRec, type CreatureLeg, type V3 } from './types';
import { creatureReady, type CreatureSrc } from './load';
import { colourise, creatureTexture, zoneTable } from './paint';
import type * as THREE from 'three';

const BACK = 12, SPARE = 13, NONE = 65535;
const built = (s?: string | null): s is string => !!s && !!CREATURES[s];

/** the host species of a splice: the base species when it is built (else the first built body donor) */
export function spliceSpecies(d: Design): string | null {
  const s = d.splice;
  if (!s) return null;
  for (const c of [d.beast, s.torso, s.rump, s.hind, s.fore]) if (built(c)) return c;
  return null;
}

type Role = 'fore' | 'mid' | 'hind';
const sixOf = (rec: CreatureRec) => rec.legs.some((l) => l.pair === 2);
const roleOf = (rec: CreatureRec, pair: number): Role => (sixOf(rec) ? (['fore', 'mid', 'hind'] as Role[])[pair] ?? 'hind' : pair === 0 ? 'fore' : 'hind');
const LEG = /^(leg|foot)(\d)(-?1)(b|c)?$/;
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);

export interface SplicePlan {
  host: string;
  /** the composite rec: the host's skeleton (plus a grown mid pair, ears a donor head brings) */
  rec: CreatureRec;
  /** region id -> donor species */
  donor: Record<number, string>;
  arms: string | null; rumps: number; rumpFrom: string;
  /** every species whose model is needed (host first) */
  sources: string[];
  /** donor species -> per donor bone: the composite bone and the 3x3 map (column-major) from the donor's rest */
  maps: Record<string, { to: Int16Array; M: Float32Array; Jd: Float32Array; Jc: Float32Array }>;
}

/** the composite skeleton and region donors of a splice (synchronous: from the manifests alone) */
export function splicePlan(d: Design): SplicePlan | null {
  const s = d.splice;
  const host = spliceSpecies(d);
  if (!s || !host) return null;
  const H = CREATURES[host];
  const pick = (x?: string) => (built(x) ? x : host);
  // a bat's forelimbs are wing-arms on their own bones (types.ts wingFold): a walking host keeps its own forelegs
  const walker = (x?: string) => (built(x) && !CREATURES[x].wingFold ? x : host);
  const donor: Record<number, string> = {
    [REGION.tail]: pick(s.tail), [REGION.rump]: pick(s.rump), [REGION.torso]: pick(s.torso), [REGION.neck]: pick(s.head),
    [REGION.head]: pick(s.head), [REGION.eye]: pick(s.head), [REGION.mouth]: pick(s.head), [REGION.jaw]: pick(s.jaw ?? s.head),
    [REGION.fore]: walker(s.fore), [REGION.hind]: pick(s.hind), [REGION.mid]: host, [BACK]: pick(s.back), 0: host,
  };
  // the extra pair: only a six-limbed donor has a middle pair to give (its own mid limbs, socket for socket)
  const arms = built(s.arms) && sixOf(CREATURES[s.arms]) ? s.arms : null;
  if (arms) donor[REGION.mid] = arms;
  const rumps = Math.max(0, Math.min(2, Math.round(s.rumps ?? 0)));
  const rumpFrom = pick(s.rumpFrom ?? s.rump);
  // ------------------------------------------------ the composite skeleton
  const bones = H.bones.map((b) => ({ name: b.name, parent: b.parent, pos: [...b.pos] as V3 }));
  let legs: CreatureLeg[] = H.legs.map((l) => ({ ...l }));
  const growMid = !!arms && !sixOf(H);
  if (growMid) {
    // the host's hind pair becomes pair 2 (the standard's numbering with a mid pair)
    for (const b of bones) { const m = LEG.exec(b.name); if (m && m[2] === '1') b.name = `${m[1]}2${m[3]}${m[4] ?? ''}`; }
    legs = legs.map((l) => (l.pair === 1 ? { ...l, pair: 2 } : l));
    const A = CREATURES[arms!];
    const chest = bones.findIndex((b) => b.name === 'chest');
    const fore = H.legs.filter((l) => l.pair === 0), hind = H.legs.filter((l) => l.pair === 1);
    for (const dl of A.legs.filter((l) => l.pair === 1)) {
      const f = fore.find((l) => l.side === dl.side) ?? fore[0], h = hind.find((l) => l.side === dl.side) ?? hind[0];
      if (!f || !h) continue;
      const F0 = H.bones[f.bones[0]].pos, H0 = H.bones[h.bones[0]].pos, ms = H.sockets?.mid?.pos;
      // the second shoulder girdle: in the flank where the host's mid socket lies collapsed (behind the first girdle)
      const J0: V3 = ms ? [Math.abs(ms[0]) * 0.8 * dl.side, ms[1], ms[2]] : [F0[0] * 0.97, F0[1] * 0.95, H0[2] + (F0[2] - H0[2]) * 0.55];
      const D = dl.bones.map((b) => A.bones[b].pos);
      const k = (J0[1] - f.footY) / Math.max(1e-3, D[0][1] - dl.footY);
      const J: V3[] = [J0];
      for (let i = 1; i < 4; i++) { const v = sub(D[i], D[i - 1]); J.push([J[i - 1][0] + v[0] * k, J[i - 1][1] + v[1] * k, J[i - 1][2] + v[2] * k]); }
      const sd = dl.side === 1 ? '1' : '-1';
      const names = [`leg1${sd}`, `leg1${sd}b`, `leg1${sd}c`, `foot1${sd}`];
      const idx: number[] = [];
      names.forEach((nm, i) => { idx.push(bones.length); bones.push({ name: nm, parent: i === 0 ? chest : idx[i - 1], pos: J[i] }); });
      legs.push({ ...dl, pair: 1, bones: idx, lens: [0, 1, 2].map((i) => len(sub(J[i + 1], J[i]))), foot: [J[3][0], J[3][2]], footY: J[3][1] });
    }
    legs.sort((a, b) => a.pair - b.pair || a.side - b.side);
  }
  // a donor head brings its ears
  const hd = donor[REGION.head];
  if (hd !== host) {
    const D = CREATURES[hd], hi = bones.findIndex((b) => b.name === 'head');
    const dH = D.bones.find((b) => b.name === 'head')!.pos;
    const sH = headScale(H, D);
    for (const nm of ['ear-1', 'ear1']) {
      const e = D.bones.find((b) => b.name === nm);
      if (!e || bones.some((b) => b.name === nm)) continue;
      const v = sub(e.pos, dH), c = bones[hi].pos;
      bones.push({ name: nm, parent: hi, pos: [c[0] + v[0] * sH, c[1] + v[1] * sH, c[2] + v[2] * sH] });
    }
  }
  const rec: CreatureRec = { ...H, bones, legs };
  const sources = [...new Set([host, ...Object.values(donor), ...(rumps ? [rumpFrom] : []), ...(arms ? [arms] : [])])];
  const maps: SplicePlan['maps'] = {};
  for (const sp of sources) maps[sp] = boneMaps(CREATURES[sp], rec, sp === host);
  return { host, rec, donor, arms, rumps, rumpFrom, sources, maps };
}

const pos = (r: CreatureRec, n: string): V3 | null => r.bones.find((b) => b.name === n)?.pos ?? null;
function headScale(H: CreatureRec, D: CreatureRec): number {
  const hm = H.sockets?.mouth?.pos, dm = D.sockets?.mouth?.pos, hh = pos(H, 'head'), dh = pos(D, 'head');
  if (!hm || !dm || !hh || !dh) return 1;
  return len(sub(hm, hh)) / Math.max(1e-4, len(sub(dm, dh)));
}

/** each donor bone onto its composite bone: a rotation taking the donor bone's direction onto the composite's, a
 *  stretch along it to the composite's length, and the region's scale across it */
function boneMaps(D: CreatureRec, C: CreatureRec, same: boolean) {
  const n = D.bones.length;
  const to = new Int16Array(n), M = new Float32Array(n * 9), Jd = new Float32Array(n * 3), Jc = new Float32Array(n * 3);
  const cn = C.bones.map((b) => b.name), ci = (nm: string) => cn.indexOf(nm);
  const six = C.legs.some((l) => l.pair === 2);
  const cPair = (r: Role) => (r === 'fore' ? 0 : r === 'mid' ? (six ? 1 : -1) : six ? 2 : 1);
  const map = (nm: string): string | null => {
    const m = LEG.exec(nm);
    if (!m) return cn.includes(nm) ? nm : /^ear/.test(nm) ? 'head' : null;
    const p = cPair(roleOf(D, +m[2]));
    return p < 0 ? null : `${m[1]}${p}${m[3]}${m[4] ?? ''}`;
  };
  const kid = (nm: string): string | null => {
    const m = LEG.exec(nm);
    if (m) { if (m[1] === 'foot') return null; const b = `${m[2]}${m[3]}`; return m[4] === undefined ? `leg${b}b` : m[4] === 'b' ? `leg${b}c` : `foot${b}`; }
    const t = /^tail(\d)$/.exec(nm);
    if (t) return +t[1] < 3 ? `tail${+t[1] + 1}` : null;
    if (nm === 'neck0') return 'neck1';
    if (nm === 'neck1') return 'head';
    if (nm === 'hips') return 'chest';
    return null;
  };
  const sT = (() => {
    const a = pos(C, 'hips'), b = pos(C, 'chest'), c = pos(D, 'hips'), e = pos(D, 'chest');
    return a && b && c && e ? len(sub(b, a)) / Math.max(1e-4, len(sub(e, c))) : 1;
  })();
  const sH = headScale(C, D);
  const head = new Set(['head', 'jaw', 'lid-1', 'lid1', 'eye-1', 'eye1', 'pupil-1', 'pupil1', 'ear-1', 'ear1']);
  for (let i = 0; i < n; i++) {
    const nm = D.bones[i].name, cm = map(nm);
    const fallback = LEG.exec(nm) ? (LEG.exec(nm)![2] === '0' ? 'chest' : 'hips') : 'hips';
    const c = Math.max(0, ci(cm ?? fallback));
    to[i] = c;
    const pd = D.bones[i].pos, pc = C.bones[c].pos;
    Jd.set(pd, i * 3);
    let off: V3 = [0, 0, 0];
    // a donor bone the composite lacks (an ear on an earless head) rides its stand-in at the same offset, scaled
    if (cm === 'head' && nm !== 'head') { const dh = pos(D, 'head')!; off = sub(pd, dh); off = [off[0] * sH, off[1] * sH, off[2] * sH]; }
    Jc.set([pc[0] + off[0], pc[1] + off[1], pc[2] + off[2]], i * 3);
    if (same) { M.set([1, 0, 0, 0, 1, 0, 0, 0, 1], i * 9); continue; }
    // the stretch: along the bone to the composite's length, across it by the region's scale
    const kd = kid(nm), kc = cm ? kid(cm) : null;
    const qd = kd ? pos(D, kd) : null, qc = kc ? pos(C, kc) : null;
    const iso = head.has(nm) ? sH : /^tail/.test(nm) ? Math.sqrt(sT) : sT;
    if (qd && qc && cm) {
      const ud = sub(qd, pd), uc = sub(qc, C.bones[c].pos), ld = len(ud) || 1, lc = len(uc) || 1;
      const a: V3 = [ud[0] / ld, ud[1] / ld, ud[2] / ld], b: V3 = [uc[0] / lc, uc[1] / lc, uc[2] / lc];
      const fAx = lc / ld, fCr = LEG.test(nm) ? Math.sqrt(fAx * sT) : iso;
      // R: the shortest rotation taking a onto b (Rodrigues)
      const v: V3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], cs = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const R = new Float32Array(9);
      const kk = 1 / Math.max(1e-6, 1 + cs);
      const vx = [[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]];
      for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) {
        let vv = 0; for (let t = 0; t < 3; t++) vv += vx[r][t] * vx[t][q];
        R[q * 3 + r] = (r === q ? 1 : 0) + vx[r][q] + vv * kk;
      }
      // A = fCr I + (fAx - fCr) a a^T, then M = R A
      for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) {
        let s = 0;
        for (let t = 0; t < 3; t++) s += R[t * 3 + r] * ((t === q ? fCr : 0) + (fAx - fCr) * a[t] * a[q]);
        M[i * 9 + q * 3 + r] = s;
      }
    } else M.set([iso, 0, 0, 0, iso, 0, 0, 0, iso], i * 9);
  }
  return { to, M, Jd, Jc };
}

/** what bakeGeometry and geometryOf take: the composite's vertices at the composite skeleton's rest */
export interface Composite {
  P: Float32Array; N: Float32Array; UV: Float32Array; J: Uint16Array; W: Float32Array; FLARE: Float32Array; SCAR: Float32Array;
  /** each vertex's template region (the spare rumps 13) and template vertex (65535 for parts) */
  REG: Uint8Array; TV: Uint16Array;
  idx: Uint32Array; tex: THREE.DataTexture;
}

/** grow the splice once every donor's model has arrived (null until then) */
export function composeSplice(d: Design, plan: SplicePlan): Composite | null {
  const S: Record<string, CreatureSrc> = {};
  for (const sp of plan.sources) { const s = creatureReady(sp); if (!s) return null; S[sp] = s; }
  const host = S[plan.host];
  const slots = plan.sources, nS = slots.length;
  // body triangles are labelled by the host's own labels (the same template faces in every species)
  const key = (a: number, b: number, c: number) => { const x = [a, b, c].sort((p, q) => p - q); return x[0] * 4294967296 + x[1] * 65536 + x[2]; };
  const label = new Map<number, number>();
  const triReg = (s: CreatureSrc, a: number, b: number, c: number) => {
    const ra = s.REG[a], rb = s.REG[b], rc = s.REG[c];
    return ra === rb || ra === rc ? ra : rb === rc ? rb : Math.min(ra, rb, rc);
  };
  {
    const ix = host.idx;
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t], b = ix[t + 1], c = ix[t + 2];
      if (host.TV[a] === NONE || host.TV[b] === NONE || host.TV[c] === NONE) continue;
      label.set(key(host.TV[a], host.TV[b], host.TV[c]), triReg(host, a, b, c));
    }
  }
  const oP: number[] = [], oN: number[] = [], oUV: number[] = [], oJ: number[] = [], oW: number[] = [], oF: number[] = [], oTV: number[] = [], oSrc: number[] = [], oReg: number[] = [];
  const idx: number[] = [];
  const emit = (sp: string, si: number, s: CreatureSrc, v: number, reg: number, xf?: (p: V3, n: V3) => void, rigid?: number[]) => {
    const mp = plan.maps[sp], o = oP.length / 3;
    let x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0, fx = 0, fy = 0, fz = 0;
    for (let j = 0; j < 4; j++) {
      const w = s.W[v * 4 + j]; if (w <= 0) continue;
      const b = s.J[v * 4 + j], M = mp.M, m = b * 9;
      const dx = s.P[v * 3] - mp.Jd[b * 3], dy = s.P[v * 3 + 1] - mp.Jd[b * 3 + 1], dz = s.P[v * 3 + 2] - mp.Jd[b * 3 + 2];
      x += w * (mp.Jc[b * 3] + M[m] * dx + M[m + 3] * dy + M[m + 6] * dz);
      y += w * (mp.Jc[b * 3 + 1] + M[m + 1] * dx + M[m + 4] * dy + M[m + 7] * dz);
      z += w * (mp.Jc[b * 3 + 2] + M[m + 2] * dx + M[m + 5] * dy + M[m + 8] * dz);
      const ax = s.N[v * 3], ay = s.N[v * 3 + 1], az = s.N[v * 3 + 2];
      nx += w * (M[m] * ax + M[m + 3] * ay + M[m + 6] * az); ny += w * (M[m + 1] * ax + M[m + 4] * ay + M[m + 7] * az); nz += w * (M[m + 2] * ax + M[m + 5] * ay + M[m + 8] * az);
      if (s.FLARE) { const ex = s.FLARE[v * 3], ey = s.FLARE[v * 3 + 1], ez = s.FLARE[v * 3 + 2]; fx += w * (M[m] * ex + M[m + 3] * ey + M[m + 6] * ez); fy += w * (M[m + 1] * ex + M[m + 4] * ey + M[m + 7] * ez); fz += w * (M[m + 2] * ex + M[m + 5] * ey + M[m + 8] * ez); }
    }
    const p: V3 = [x, y, z], nn: V3 = [nx, ny, nz];
    if (xf) xf(p, nn);
    const l = Math.hypot(nn[0], nn[1], nn[2]) || 1;
    oP.push(p[0], p[1], p[2]); oN.push(nn[0] / l, nn[1] / l, nn[2] / l); oF.push(fx, fy, fz);
    oUV.push((s.UV[v * 2] + si) / nS, s.UV[v * 2 + 1]);
    if (rigid) { oJ.push(...rigid.slice(0, 4)); oW.push(...rigid.slice(4, 8)); } else {
      for (let j = 0; j < 4; j++) { oJ.push(mp.to[s.J[v * 4 + j]]); oW.push(s.W[v * 4 + j]); }
    }
    oTV.push(s.TV[v]); oSrc.push(si); oReg.push(reg);
    return o;
  };
  // ------------------------------------------------ each region from its donor
  slots.forEach((sp, si) => {
    const s = S[sp], ix = s.idx, seen = new Map<number, number>();
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t], b = ix[t + 1], c = ix[t + 2];
      const body = s.TV[a] !== NONE && s.TV[b] !== NONE && s.TV[c] !== NONE;
      const r = body ? label.get(key(s.TV[a], s.TV[b], s.TV[c])) ?? triReg(s, a, b, c) : s.REG[a];
      if (r === SPARE || (plan.donor[r] ?? plan.host) !== sp) continue;
      for (const v of [a, b, c]) { let o = seen.get(v); if (o === undefined) { o = emit(sp, si, s, v, r); seen.set(v, o); } idx.push(o); }
    }
  });
  // ------------------------------------------------ the seams: each donor's hide pulled onto its neighbour's
  const scar = seams(oP, oN, oTV, oSrc, idx, slots.indexOf(plan.host), plan, slots);
  // the grafted rumps' own seams (where each meets the body): scar, swelling and staples (cyber/parts.ts) like the rest
  const spareScar = new Map<number, number>();
  // ------------------------------------------------ extra rumps beside the host's own, on a widened pelvis
  if (plan.rumps > 0) {
    const sp = plan.rumpFrom, si = slots.indexOf(sp), s = S[sp], hips = plan.rec.bones.findIndex((b) => b.name === 'hips');
    const hp = plan.rec.bones[hips].pos, W = plan.rec.width;
    const sides = plan.rumps === 1 ? [1] : [-1, 1], graftRanges: number[] = [];
    const tailSet = new Set(plan.rec.bones.map((b, i) => (/^tail/.test(b.name) ? i : -1)).filter((i) => i >= 0));
    for (const sg of sides) {
      graftRanges.push(idx.length);
      const th = sg * 0.38, cs = Math.cos(th), sn = Math.sin(th), dx = sg * W * 0.36;
      // turned out from the hips (the rear swings wide), set beside the host's own
      const xf = (p: V3, n: V3) => {
        const qx = p[0] - hp[0], qz = p[2] - hp[2];
        p[0] = hp[0] + cs * qx - sn * qz + dx; p[2] = hp[2] + sn * qx + cs * qz - W * 0.08; p[1] -= W * 0.03;
        const nx = n[0], nz = n[2]; n[0] = cs * nx - sn * nz; n[2] = sn * nx + cs * nz;
      };
      const seen = new Map<number, number>();
      for (let t = 0; t < s.spare.length; t++) {
        const v = s.spare[t];
        let o = seen.get(v);
        if (o === undefined) {
          // rigid on the hips (the stub of tail keeps its sway)
          const rj: number[] = [], rw: number[] = [];
          let tw = 0;
          for (let j = 0; j < 4; j++) { const b = plan.maps[sp].to[s.J[v * 4 + j]], w = s.W[v * 4 + j]; if (w > 0 && tailSet.has(b)) { rj.push(b); rw.push(w); tw += w; } }
          rj.push(hips); rw.push(Math.max(0, 1 - tw));
          while (rj.length < 4) { rj.push(0); rw.push(0); }
          o = emit(sp, si, s, v, SPARE, xf, [...rj.slice(0, 4), ...rw.slice(0, 4)]);
          seen.set(v, o);
        }
        idx.push(o);
      }
    }
    graftRanges.push(idx.length);
    for (let g = 0; g + 1 < graftRanges.length; g++) graftSeam(oP, oN, idx.slice(graftRanges[g], graftRanges[g + 1]), spareScar, bulgeOf(plan));
    // the shared pelvis: the host's own rump swells out toward the grafts
    const sw = 1 + 0.12 * plan.rumps;
    for (let v = 0; v < oReg.length; v++) if (oReg[v] === REGION.rump || oReg[v] === REGION.tail) oP[v * 3] = hp[0] + (oP[v * 3] - hp[0]) * sw;
  }
  // ------------------------------------------------ the atlas: every donor's paint map, coloured with the design's colours
  const w0 = host.img.w, h0 = host.img.h, aw = w0 * nS;
  const data = new Uint8Array(aw * h0 * 4);
  slots.forEach((sp, si) => {
    const s = S[sp], rec = CREATURES[sp];
    const tmp = new Uint8Array(s.img.data.length);
    colourise(d, rec, s.img.data, tmp, zoneTable(d, rec));
    for (let y = 0; y < h0; y++) for (let x = 0; x < w0; x++) {
      const sx = Math.min(s.img.w - 1, Math.floor((x * s.img.w) / w0)), sy = Math.min(s.img.h - 1, Math.floor((y * s.img.h) / h0));
      const a = (sy * s.img.w + sx) * 4, b = (y * aw + si * w0 + x) * 4;
      data[b] = tmp[a]; data[b + 1] = tmp[a + 1]; data[b + 2] = tmp[a + 2]; data[b + 3] = tmp[a + 3];
    }
  });
  const SCAR = new Float32Array(oP.length / 3);
  SCAR.set(scar.subarray(0, Math.min(scar.length, SCAR.length)));
  for (const [v, x] of spareScar) SCAR[v] = Math.max(SCAR[v], x);
  return {
    P: new Float32Array(oP), N: new Float32Array(oN), UV: new Float32Array(oUV), J: new Uint16Array(oJ), W: new Float32Array(oW),
    FLARE: new Float32Array(oF), SCAR, REG: new Uint8Array(oReg), TV: new Uint16Array(oTV), idx: new Uint32Array(idx), tex: creatureTexture(data, aw, h0),
  };
}

/** where two sources share a template vertex, the lower-ranked one (further from the trunk) takes the other's
 *  position and the difference falls off over its next few rings; the seam itself carries the graft scar */
function seams(P: number[], N: number[], TV: number[], src: number[], idx: number[], hostSlot: number, plan: SplicePlan, slots: string[]): Float32Array {
  const n = P.length / 3;
  // rank: the host first, then the torso's donor, then the rest in the order they were taken
  const rank = (si: number) => (si === hostSlot ? 0 : slots[si] === plan.donor[REGION.torso] ? 1 : 2 + si);
  const byTV = new Map<number, number[]>();
  for (let v = 0; v < n; v++) if (TV[v] !== NONE) { const l = byTV.get(TV[v]); if (l) l.push(v); else byTV.set(TV[v], [v]); }
  const scar = new Float32Array(n);
  const delta = new Float32Array(n * 3), hops = new Int16Array(n).fill(-1);
  const queue: number[] = [];
  for (const vs of byTV.values()) {
    let best = -1;
    for (const v of vs) if (best < 0 || rank(src[v]) < rank(src[best])) best = v;
    if (vs.every((v) => src[v] === src[best])) continue;
    for (const v of vs) {
      scar[v] = 1;
      if (src[v] === src[best]) continue;
      delta[v * 3] = P[best * 3] - P[v * 3]; delta[v * 3 + 1] = P[best * 3 + 1] - P[v * 3 + 1]; delta[v * 3 + 2] = P[best * 3 + 2] - P[v * 3 + 2];
      hops[v] = 0; queue.push(v);
    }
  }
  // neighbours within one source (by template vertex, so uv splits stay together)
  const adj = new Map<number, Set<number>>();
  const link = (a: number, b: number) => { if (src[a] !== src[b]) return; let s = adj.get(a); if (!s) adj.set(a, (s = new Set())); s.add(b); };
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3]; link(a, b); link(b, a); }
  const H = 4;
  for (let q = 0; q < queue.length; q++) {
    const v = queue[q];
    if (hops[v] >= H) continue;
    const nb = new Set<number>(adj.get(v) ?? []);
    for (const u of [...nb]) if (TV[u] !== NONE) for (const w of byTV.get(TV[u]) ?? []) if (src[w] === src[v]) nb.add(w);
    for (const u of nb) {
      if (hops[u] >= 0 || TV[u] === NONE) continue;
      hops[u] = hops[v] + 1;
      delta[u * 3] = delta[v * 3]; delta[u * 3 + 1] = delta[v * 3 + 1]; delta[u * 3 + 2] = delta[v * 3 + 2];
      if (hops[u] === 1 && scar[u] === 0) scar[u] = 0.35;
      queue.push(u);
    }
  }
  for (let v = 0; v < n; v++) {
    if (hops[v] < 0) continue;
    const f = Math.pow(1 - hops[v] / (H + 1), 2);
    P[v * 3] += delta[v * 3] * f; P[v * 3 + 1] += delta[v * 3 + 1] * f; P[v * 3 + 2] += delta[v * 3 + 2] * f;
  }
  // the tissue either side of a graft swells: a raised scar ridge and a band of muscle bulging out over the next rings
  const ring = new Int16Array(n).fill(-1), q2: number[] = [];
  for (let v = 0; v < n; v++) if (scar[v] >= 1) { ring[v] = 0; q2.push(v); }
  for (let q = 0; q < q2.length; q++) {
    const v = q2[q]; if (ring[v] >= SWELL.length - 1) continue;
    const nb = new Set<number>(adj.get(v) ?? []);
    for (const u of [...nb]) if (TV[u] !== NONE) for (const w of byTV.get(TV[u]) ?? []) if (src[w] === src[u]) nb.add(w);
    for (const u of nb) if (ring[u] < 0) { ring[u] = ring[v] + 1; q2.push(u); }
  }
  // (along the mean normal of every copy of the template vertex, so the two sides of the seam move as one)
  const A = bulgeOf(plan), move: [number, number, number, number][] = [];
  for (let v = 0; v < n; v++) if (ring[v] >= 0) {
    let x = 0, y = 0, z = 0;
    for (const w of TV[v] !== NONE ? byTV.get(TV[v]) ?? [v] : [v]) { x += N[w * 3]; y += N[w * 3 + 1]; z += N[w * 3 + 2]; }
    const l = Math.hypot(x, y, z) || 1, k = (SWELL[ring[v]] * A) / l;
    move.push([v, x * k, y * k, z * k]);
  }
  for (const [v, x, y, z] of move) { P[v * 3] += x; P[v * 3 + 1] += y; P[v * 3 + 2] += z; }
  return scar;
}

/** the swelling about a graft seam, ring by ring from the seam (times bulgeOf) */
const SWELL = [0.35, 1.0, 0.85, 0.4];
/** how far a graft's tissue swells (model metres): slight, by the composite's size */
const bulgeOf = (plan: SplicePlan) => 0.007 * plan.rec.width;

/** a grafted rump's seam: its open edge where it meets the body (edges of its triangles used once, by position) is
 *  scarred (1, the next ring 0.35) and the tissue swells behind it like any graft */
function graftSeam(P: number[], N: number[], tri: number[], scar: Map<number, number>, A: number) {
  const key = (v: number) => `${Math.round(P[v * 3] * 2000)},${Math.round(P[v * 3 + 1] * 2000)},${Math.round(P[v * 3 + 2] * 2000)}`;
  const edges = new Map<string, number>(), at = new Map<string, number[]>(), adj = new Map<number, Set<number>>();
  for (let t = 0; t < tri.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = tri[t + e], b = tri[t + ((e + 1) % 3)], ka = key(a), kb = key(b), k = ka < kb ? ka + '|' + kb : kb + '|' + ka;
    edges.set(k, (edges.get(k) ?? 0) + 1);
    for (const [v, kv] of [[a, ka], [b, kb]] as [number, string][]) { const l = at.get(kv); if (!l) at.set(kv, [v]); else if (!l.includes(v)) l.push(v); }
    let s = adj.get(a); if (!s) adj.set(a, (s = new Set())); s.add(b);
    let r = adj.get(b); if (!r) adj.set(b, (r = new Set())); r.add(a);
  }
  const ring = new Map<number, number>(), q: number[] = [];
  for (const [k, c] of edges) if (c === 1) for (const kv of k.split('|')) for (const v of at.get(kv) ?? []) if (!ring.has(v)) { ring.set(v, 0); q.push(v); }
  for (let i = 0; i < q.length; i++) {
    const v = q[i], r = ring.get(v)!; if (r >= SWELL.length - 1) continue;
    for (const u of adj.get(v) ?? []) if (!ring.has(u)) { ring.set(u, r + 1); q.push(u); }
  }
  const move: [number, number, number, number][] = [];
  for (const [v, r] of ring) {
    if (r <= 1) scar.set(v, Math.max(scar.get(v) ?? 0, r === 0 ? 1 : 0.35));
    // (the mean normal of the vertices on this spot: a uv split moves as one)
    let x = 0, y = 0, z = 0;
    for (const w of at.get(key(v)) ?? [v]) { x += N[w * 3]; y += N[w * 3 + 1]; z += N[w * 3 + 2]; }
    const l = Math.hypot(x, y, z) || 1, k = (SWELL[r] * A) / l;
    move.push([v, x * k, y * k, z * k]);
  }
  for (const [v, x, y, z] of move) { P[v * 3] += x; P[v * 3 + 1] += y; P[v * 3 + 2] += z; }
}
