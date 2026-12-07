// The MERIDIAN from outside (SHIP EXTERIOR v8): UNAA RV-07, a colonisation research vessel about 50 m from the nose
// docking adapter to the engine bells, built around the deck plan (layout.ts) so the cutaway and the hero shot are the
// same ship. Engineered like real hardware, front to back:
//  - the PRESSURE HULL (the deck): a lofted section with rounded shoulders in painted white plating (library
//    panel_hull_white, bump-mapped seams), raised doubler plates in off-white and light grey, beta-cloth MLI blankets
//    on the roof, keel frames, a rub strake with the programme's orange band, dark thermal tiles on the keel; the
//    glazed flight deck at the bow (anti-glare surround, visor, framed panes lit from inside), a nose docking adapter,
//    a chin radome; framed windows where the rooms are, lit in each room's own light; the hangar door to port, cargo
//    docking port A to starboard with its target, equipment sponsons, RCS quads on all eight shoulders (scorched),
//    EVA handrails, hatches, a dorsal spine fairing with conduit trays, a phased array, star trackers, whips;
//  - the KEEL: POD BAY 2 open (clamshell doors hanging, the capsule pod on its cradle arms), the drop hatch under the
//    workshop, a strapped rack of six cargo containers, a radome, utility trays, antennas;
//  - the SPINE aft of the stern bulkhead: the pressurised tunnel with its conduits, the high-gain dish on a mast, the
//    rotating HAB RING (twelve modules with lit windows, bellows joints, four spokes, a bearing hub), the reactor's
//    shadow shield, the service truss with the gold-wrapped reactor, four strapped propellant tanks, four RADIATOR wings
//    (tube-ribbed panels, hot coolant headers glowing faintly), the thrust frame and three gimballed main bells with
//    regenerative-tube fluting, manifolds, actuators and an idling glow;
//  - LIGHTS: red to port, green to starboard (hull shoulders and radiator tips), white strobes, amber beacons, docking
//    lights, all one instanced draw per group.
// Every material is physically based through gbuf (kit Mats.pbr: library textures at their painted metres, an orbit
// environment for reflections); static parts merge per material (a few dozen draw calls in all). The roof comes off in
// plates (setCut) for the dollhouse view; detail 'lo' (the ship screen's mini model) leaves out the fine greebles.
import * as THREE from 'three';
import { Mats, Bin, Batch, Inst, box, cyl, lathe, tube, quad, foldInto, boxUV, V3, type Place } from './kit';
import { WALL_H, CUT_H, SHIP_NAME } from './layout';
import { canvas, toTex, cached, labelTex } from './tex';
import { buildPod } from './pod';
import { Rand } from '../../core/rand';
import { gbuf, F_EMIT } from '../../gfx/gbuf';
import { matTex } from '../../gfx/mat';
import type { CamPreset } from './layout';

export interface Exterior {
  root: THREE.Group;
  setCut(k: number): void;
  heroCam(): CamPreset;
  update(dt: number, t: number, cam: THREE.Camera): void;
  dispose(): void;
}
export interface ExteriorOpts {
  /** 'hi' (default with a renderer): everything; 'lo' (default without one, the ship screen's mini model): no fine greebles */
  detail?: 'hi' | 'lo';
}

const PI = Math.PI, H = PI / 2;
/** the spine's axis height (the hull's middle) */
const AY = 0.7;
/** the hab ring: centre z, radius to the module centre line, module radial height, axial width, module count */
const RING = { z: -18.9, R: 9.2, H: 1.5, W: 2.0, n: 24 };
/** outline strength of the hull's materials (post: silhouettes and creases, 0..1) */
const OL = 0.5;

// ------------------------------------------------------------------ the orbit environment (reflections)
const envCache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
/** a dark sky over the blue day side of a world, a bright limb at the horizon: what bare metal and foil reflect */
function orbitEnv(r: THREE.WebGLRenderer) {
  let t = envCache.get(r);
  if (t) return t;
  const scene = new THREE.Scene(), geo = new THREE.SphereGeometry(10, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; void main() {
      float y = vD.y;
      vec3 sky = vec3(0.006, 0.008, 0.016), planet = vec3(0.07, 0.15, 0.26), limb = vec3(0.45, 0.62, 0.85);
      vec3 c = mix(sky, planet, smoothstep(0.02, -0.3, y));
      c += limb * exp(-pow((y + 0.08) / 0.05, 2.0)) * 0.7;
      c += vec3(1.0, 0.92, 0.8) * pow(max(dot(vD, normalize(vec3(0.5, 0.35, -0.6))), 0.0), 220.0) * 18.0;
      gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(geo, mat));
  const pm = new THREE.PMREMGenerator(r);
  t = pm.fromScene(scene, 0.015).texture; pm.dispose(); geo.dispose(); mat.dispose();
  envCache.set(r, t);
  return t;
}

// ------------------------------------------------------------------ materials
function shipMats(M: Mats, env: THREE.Texture | null) {
  const P = (key: string, o: Parameters<Mats['pbr']>[1]) => M.pbr('x8.' + key, { env, flag: OL, ...o });
  return {
    hull: P('hull', { bumpLib: 'panel_hull_white', hd: 4, bumpTile: 4, bump: 0.6, color: 0xeceae4, rough: 0.42, metal: 0.08, roughMap: true }),
    plate: P('plate', { lib: 'panel_hull_white', hd: 2, scale: 4, color: 0xe8e6e0, rough: 0.55, metal: 0.05, bump: 0.15 }),
    dgrey: P('dgrey', { lib: 'panel_anodised_grey', hd: 2, scale: 2, color: 0x8e9498, rough: 0.5, metal: 0.3, bump: 0.3 }),
    hull2: P('hull2', { lib: 'enamel_white', hd: 2, scale: 1.5, color: 0xe2ded2, rough: 0.5, metal: 0.05, bump: 0.3 }),
    grey: P('grey', { lib: 'panel_anodised_grey', hd: 2, scale: 1.5, color: 0xc6cacd, rough: 0.5, metal: 0.25, bump: 0.4 }),
    keel: P('keel', { lib: 'panel_anodised_grey', hd: 2, scale: 1.2, color: 0x6a7076, rough: 0.62, metal: 0.2, bump: 0.5 }),
    mli: P('mli', { lib: 'quilt_insulation', hd: 2, scale: 1.4, color: 0xf2f6ff, rough: 0.92, metal: 0, bump: 0.35 }),
    mliG: P('mliG', { lib: 'quilt_insulation_grey', hd: 2, scale: 1.2, color: 0xb8bab4, rough: 0.9, metal: 0, bump: 0.6 }),
    gold: P('gold', { lib: 'foil_gold', hd: 2, scale: 0.8, color: 0xffe2a0, rough: 0.28, metal: 0.95, envK: 1.6, bump: 0.4 }),
    gun: P('gun', { lib: 'metal_dark', hd: 2, color: 0x8a9096, rough: 0.42, metal: 0.7 }),
    steel: P('steel', { lib: 'metal_brushed', hd: 2, color: 0xd8dcdc, rough: 0.3, metal: 0.9, envK: 1.3 }),
    mach: P('mach', { lib: 'metal_machined', hd: 2, color: 0xc8ccd0, rough: 0.32, metal: 0.9, envK: 1.3 }),
    carbon: P('carbon', { lib: 'carbon_composite', hd: 2, color: 0x9aa0a8, rough: 0.5, metal: 0.3 }),
    rad: P('rad', { lib: 'enamel_white', hd: 2, scale: 1.5, color: 0xd4d8da, rough: 0.42, metal: 0.25, bump: 0.1 }),
    bell: P('bell', { lib: 'metal_brushed', hd: 2, color: 0xb08a68, rough: 0.26, metal: 0.95, envK: 1.4 }),
    bellIn: P('bellIn', { lib: 'hd_soot', hd: 2, color: 0x8a8078, rough: 0.7, metal: 0.4, emissive: 0x160603, emissiveK: 1 }),
    seal: P('seal', { lib: 'rubber_seal', hd: 2, color: 0x6a6c70, rough: 0.85, metal: 0 }),
    haz: P('haz', { lib: 'hv_haz', hd: 2, scale: 0.5, color: 0xffffff, rough: 0.55, metal: 0.05 }),
    orange: P('orange', { lib: 'enamel_white', hd: 2, color: 0xe0702c, rough: 0.5, metal: 0.05 }),
    blue: P('blue', { lib: 'enamel_white', hd: 2, color: 0x2e4f80, rough: 0.5, metal: 0.05 }),
    black: P('black', { lib: 'rubber_seal', hd: 2, color: 0x3a3c40, rough: 0.8, metal: 0.1 }),
    canopy: P('canopy', { color: 0x0e1a22, rough: 0.05, metal: 0.3, envK: 2.2, emissive: 0x2a4658, emissiveK: 1 }),
    lens: P('lens', { color: 0x10181e, rough: 0.04, metal: 0.5, envK: 2 }),
    vent: P('vent', { lib: 'grate', hd: 2, scale: 0.5, color: 0x9aa0a4, rough: 0.5, metal: 0.6 }),
    box: P('box', { lib: 'metal_sheet', hd: 2, scale: 0.45, color: 0xffffff, rough: 0.55, metal: 0.25, vertexColors: true }),
    // shared vertex-coloured stand-ins (full detail): every paint, every bare metal, every grey panel in one draw each
    paintVC: P('paintVC', { bumpLib: 'enamel_white', hd: 4, bumpTile: 1.5, bump: 0.08, color: 0xffffff, rough: 0.42, metal: 0.06, roughMap: true, vertexColors: true }),
    metalVC: P('metalVC', { lib: 'metal_brushed', hd: 4, color: 0xffffff, rough: 0.34, metal: 0.85, envK: 1.3, roughMap: true, vertexColors: true }),
    panelVC: P('panelVC', { lib: 'metal_grey', hd: 4, scale: 2, bumpLib: 'panel_anodised_grey', bumpTile: 1.5, bump: 0.5, color: 0xffffff, rough: 0.44, metal: 0.3, roughMap: true, vertexColors: true }),
    soot: P('soot', { lib: 'p_soot', hd: 2, scale: 2, color: 0xb0a898, rough: 0.85, metal: 0.15 }),
  };
}
type XM = ReturnType<typeof shipMats>;

// ------------------------------------------------------------------ the pressure hull's sections
type Sec = { z: number; hw: number; top: number; bot: number; ct: number; cb: number };
const SECS: Sec[] = [
  { z: -15.0, hw: 6.6, top: 3.4, bot: -2.0, ct: 1.4, cb: 1.8 },
  { z: -14.4, hw: 7.3, top: 4.1, bot: -2.7, ct: 1.0, cb: 2.0 },
  { z: -13.8, hw: 7.55, top: 4.3, bot: -2.9, ct: 0.9, cb: 2.1 },
  { z: 11.6, hw: 7.55, top: 4.3, bot: -2.9, ct: 0.9, cb: 2.1 },
  { z: 14.6, hw: 7.0, top: 4.25, bot: -2.75, ct: 0.9, cb: 2.0 },
  { z: 17.5, hw: 5.7, top: 4.15, bot: -2.35, ct: 0.9, cb: 1.8 },
  { z: 19.6, hw: 4.2, top: 3.85, bot: -1.75, ct: 0.8, cb: 1.4 },
  { z: 21.6, hw: 2.5, top: 3.0, bot: -0.7, ct: 0.6, cb: 0.9 },
  { z: 23.0, hw: 1.15, top: 2.0, bot: 0.05, ct: 0.4, cb: 0.45 },
];
/** the full section's numbers (z -13.8 .. 11.6) */
const HW = 7.55, TOP = 4.3, BOT = -2.9, CT = 0.9, CB = 2.1, ZF0 = -13.8, ZF1 = 11.6, ZN = 23.0;
const ROOF_CUTS = [-15.0, -10, -5, 0, 5, 11.6, ZN];

/** the section outline at z (interpolated) */
export function hullAt(z: number): Sec {
  for (let i = 0; i < SECS.length - 1; i++) { const a = SECS[i], b = SECS[i + 1]; if (z >= a.z && z <= b.z) { const t = (z - a.z) / (b.z - a.z); const L = (p: number, q: number) => p + (q - p) * t; return { z, hw: L(a.hw, b.hw), top: L(a.top, b.top), bot: L(a.bot, b.bot), ct: L(a.ct, b.ct), cb: L(a.cb, b.cb) }; } }
  return z < SECS[0].z ? SECS[0] : SECS[SECS.length - 1];
}
type PP = { x: number; y: number; nx: number; ny: number };
type ArcK = 'lowP' | 'keel' | 'lowS' | 'stbd' | 'roof';
/** segments per rounded shoulder */
const CN = 3;
/** a section's outline split the cutaway's way, as points with outward normals: rounded shoulders, flat sides */
function arcs(s: Sec): Record<ArcK, PP[]> {
  const cut = Math.min(CUT_H, s.top - s.ct - 0.05), sup = Math.min(WALL_H, s.top - s.ct);
  const corner = (cx: number, cy: number, r: number, a0: number, a1: number): PP[] => {
    const o: PP[] = [];
    for (let i = 0; i <= CN; i++) { const a = a0 + (a1 - a0) * i / CN; o.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) }); }
    return o;
  };
  const p = (x: number, y: number, nx: number, ny: number): PP => ({ x, y, nx, ny });
  return {
    stbd: [p(s.hw, cut, 1, 0), p(s.hw, sup, 1, 0)],
    roof: [p(s.hw, sup, 1, 0), ...corner(s.hw - s.ct, s.top - s.ct, s.ct, 0, H), ...corner(-s.hw + s.ct, s.top - s.ct, s.ct, H, PI), p(-s.hw, cut, -1, 0)],
    lowP: [p(-s.hw, cut, -1, 0), ...corner(-s.hw + s.cb, s.bot + s.cb, s.cb, PI, PI + H)],
    keel: [p(-s.hw + s.cb, s.bot, 0, -1), p(s.hw - s.cb, s.bot, 0, -1)],
    lowS: [...corner(s.hw - s.cb, s.bot + s.cb, s.cb, PI + H, 2 * PI), p(s.hw, cut, 1, 0)],
  };
}
function secsIn(z0: number, z1: number): Sec[] {
  const out: Sec[] = [hullAt(z0)];
  for (const s of SECS) if (s.z > z0 + 1e-4 && s.z < z1 - 1e-4) out.push(s);
  out.push(hullAt(z1));
  return out;
}
/** loft one arc between z0 and z1: smooth round the shoulders, a crease where the hull changes taper; uv in metres (u along) */
function loftArc(k: ArcK, z0: number, z1: number) {
  const secs = secsIn(z0, z1), P: number[] = [], N: number[] = [], U: number[] = [];
  const d = new V3(), n = new V3(), e1 = new V3(), e2 = new V3(), f = new V3();
  const nrm = (a: PP, b: PP, za: number, zb: number) => { d.set(b.x - a.x, b.y - a.y, zb - za).normalize(); n.set(a.nx, a.ny, 0); n.addScaledVector(d, -n.dot(d)).normalize(); return n.clone(); };
  for (let i = 0; i < secs.length - 1; i++) {
    const za = secs[i].z, zb = secs[i + 1].z, A = arcs(secs[i])[k], B = arcs(secs[i + 1])[k];
    let va = 0, vb = 0;
    for (let j = 0; j < A.length - 1; j++) {
      const a0 = A[j], a1 = A[j + 1], b0 = B[j], b1 = B[j + 1];
      const la = Math.hypot(a1.x - a0.x, a1.y - a0.y), lb = Math.hypot(b1.x - b0.x, b1.y - b0.y);
      if (la < 1e-4 && lb < 1e-4) continue;
      // flat facets: the segment's own normal at both edges
      const sn = { nx: a1.y - a0.y || b1.y - b0.y, ny: -(a1.x - a0.x || b1.x - b0.x) } as PP;
      if (sn.nx * (a0.nx + a1.nx) + sn.ny * (a0.ny + a1.ny) < 0) { sn.nx = -sn.nx; sn.ny = -sn.ny; }
      const sl = Math.hypot(sn.nx, sn.ny) || 1; sn.nx /= sl; sn.ny /= sl;
      const n0 = nrm({ ...a0, nx: sn.nx, ny: sn.ny }, b0, za, zb), n1 = n0;
      const V: [number, number, number, THREE.Vector3, number, number][] = [
        [a0.x, a0.y, za, n0, za, va], [a1.x, a1.y, za, n1, za, va + la], [b1.x, b1.y, zb, n1, zb, vb + lb], [b0.x, b0.y, zb, n0, zb, vb]];
      const tri = (q: number[]) => {
        e1.set(V[q[1]][0] - V[q[0]][0], V[q[1]][1] - V[q[0]][1], V[q[1]][2] - V[q[0]][2]);
        e2.set(V[q[2]][0] - V[q[0]][0], V[q[2]][1] - V[q[0]][1], V[q[2]][2] - V[q[0]][2]);
        f.crossVectors(e1, e2);
        if (f.lengthSq() < 1e-10) return;
        if (f.dot(V[q[0]][3].clone().add(V[q[2]][3])) < 0) q = [q[0], q[2], q[1]];
        for (const j2 of q) { const v = V[j2]; P.push(v[0], v[1], v[2]); N.push(v[3].x, v[3].y, v[3].z); U.push(v[4], v[5]); }
      };
      tri([0, 1, 2]); tri([0, 2, 3]);
      va += la; vb += lb;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return g;
}
/** a flat outline (x, y points) as a cap facing +z (or -z) at z */
function capGeo(pts: PP[], z: number, facing: 1 | -1) {
  const q: PP[] = [];
  for (const p of pts) if (!q.length || Math.hypot(p.x - q[q.length - 1].x, p.y - q[q.length - 1].y) > 1e-3) q.push(p);
  const sh = new THREE.Shape(); q.forEach((p, i) => (i ? sh.lineTo(p.x, p.y) : sh.moveTo(p.x, p.y)));
  const g = new THREE.ShapeGeometry(sh);
  if (facing < 0) g.rotateY(PI);
  g.translate(0, 0, z);
  return g;
}
/** a raised band following the section (a frame or a seam cover): outer face + two side walls, on the given arcs */
function bandGeo(ks: ArcK[], z: number, w: number, o: number, minY = -99, maxY = 99) {
  const s = hullAt(z), parts: THREE.BufferGeometry[] = [];
  for (const k of ks) {
    const A = arcs(s)[k], P: number[] = [], N: number[] = [];
    const push = (x: number, y: number, zz: number, nx: number, ny: number, nz: number) => { P.push(x, y, zz); N.push(nx, ny, nz); };
    for (let j = 0; j < A.length - 1; j++) {
      const a = A[j], b = A[j + 1];
      if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-4 || Math.max(a.y, b.y) > maxY || Math.min(a.y, b.y) < minY) continue;
      const ao = [a.x + a.nx * o, a.y + a.ny * o], bo = [b.x + b.nx * o, b.y + b.ny * o];
      // outer face (wound to face out)
      const quadF = (p0: number[], p1: number[], z0: number, z1: number, n0: PP, n1: PP) => {
        const c = new V3().crossVectors(new V3(p1[0] - p0[0], p1[1] - p0[1], 0), new V3(0, 0, z1 - z0));
        const flip = c.x * (n0.nx + n1.nx) + c.y * (n0.ny + n1.ny) < 0;
        const v: [number[], number, PP][] = [[p0, z0, n0], [p1, z0, n1], [p1, z1, n1], [p0, z1, n0]];
        const ord = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
        for (const i of ord) push(v[i][0][0], v[i][0][1], v[i][1], v[i][2].nx, v[i][2].ny, 0);
      };
      quadF(ao, bo, z - w / 2, z + w / 2, a, b);
      // side walls (facing -z and +z)
      for (const [zz, nz] of [[z - w / 2, -1], [z + w / 2, 1]] as [number, number][]) {
        const v = [[a.x, a.y], [b.x, b.y], bo, ao];
        const c = new V3().crossVectors(new V3(v[1][0] - v[0][0], v[1][1] - v[0][1], 0), new V3(v[3][0] - v[0][0], v[3][1] - v[0][1], 0));
        const ord = c.z * nz < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
        for (const i of ord) push(v[i][0], v[i][1], zz, 0, 0, nz);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    parts.push(g);
  }
  return parts;
}

// ------------------------------------------------------------------ small shapes
/** a rounded rectangle outline (centred) */
function rrect(w: number, h: number, r: number, path: THREE.Shape | THREE.Path = new THREE.Shape()) {
  const x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2);
  path.moveTo(x + r, y); path.lineTo(x + w - r, y); path.quadraticCurveTo(x + w, y, x + w, y + r); path.lineTo(x + w, y + h - r);
  path.quadraticCurveTo(x + w, y + h, x + w - r, y + h); path.lineTo(x + r, y + h); path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r); path.quadraticCurveTo(x, y, x + r, y);
  return path;
}
/** a window frame: a rounded ring, depth d, facing +z */
function frameGeo(w: number, h: number, r: number, t: number, d: number) {
  const sh = rrect(w + t * 2, h + t * 2, r + t) as THREE.Shape;
  sh.holes.push(rrect(w, h, r, new THREE.Path()) as THREE.Path);
  const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: t * 0.25, bevelThickness: t * 0.25, bevelSegments: 1, curveSegments: 3 });
  g.translate(0, 0, -d / 2); g.computeVertexNormals();
  return g;
}
/** a pane (rounded) facing +z, vertex-coloured: lighter at the top (the room's ceiling lights) */
function paneGeo(w: number, h: number, r: number, col: THREE.Color) {
  const g = new THREE.ShapeGeometry(rrect(w, h, r) as THREE.Shape, 3);
  const p = g.attributes.position as THREE.BufferAttribute, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = 0.72 + 0.5 * ((p.getY(i) / h) + 0.5); c[i * 3] = col.r * k; c[i * 3 + 1] = col.g * k; c[i * 3 + 2] = col.b * k; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
/** a surface of revolution about y, its radius fluted by `ripple` (regenerative cooling tubes on a bell) */
function fluted(prof: [number, number][], seg: number, flutes: number, ripple: number) {
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + ripple * Math.cos(a * flutes); p.setX(i, x * k); p.setZ(i, z * k); }
  g.computeVertexNormals();
  return g;
}
/** a quad from four corners (a flat panel on a sloped face), uv in metres */
function quad4(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, want?: THREE.Vector3) {
  let n = new V3().crossVectors(new V3().subVectors(b, a), new V3().subVectors(d, a)).normalize();
  // wound to face `want` (outward)
  if (want && n.dot(want) < 0) { [b, d] = [d, b]; n = n.negate(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill(0).flatMap(() => [n.x, n.y, n.z]), 3));
  const w = a.distanceTo(b), h = a.distanceTo(d);
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, w, 0, w, h, 0, 0, w, h, 0, h], 2));
  return g;
}
/** a bilinear point on a four-cornered face, pushed out along n */
const bil = (A: THREE.Vector3, B: THREE.Vector3, C: THREE.Vector3, D: THREE.Vector3, u: number, v: number, n?: THREE.Vector3, o = 0) => {
  const p = A.clone().lerp(B, u).lerp(D.clone().lerp(C, u), v);
  return n ? p.addScaledVector(n, o) : p;
};

// ------------------------------------------------------------------ the decal atlas
/** pack the decal pictures (pixel signs, the roundel) into one texture: rects [u0, v0, u1, v1] per picture */
function decalAtlas(bin: Bin, list: THREE.Texture[]) {
  const pix = list.map((t) => {
    const im = t.image as { data?: Uint8Array | Uint8ClampedArray; width: number; height: number };
    if ((t as THREE.DataTexture).isDataTexture && im.data) return { w: im.width, h: im.height, data: im.data, up: true };
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d')!; g.drawImage(t.image as CanvasImageSource, 0, 0);
    return { w: im.width, h: im.height, data: g.getImageData(0, 0, im.width, im.height).data, up: false };
  });
  const W = 1024, pad = 4, pos: [number, number][] = [];
  let x = pad, y = pad, rowH = 0;
  for (const p of pix) { if (x + p.w + pad > W) { x = pad; y += rowH + pad; rowH = 0; } pos.push([x, y]); x += p.w + pad; rowH = Math.max(rowH, p.h); }
  let Hh = 16; while (Hh < y + rowH + pad) Hh *= 2;
  const data = new Uint8Array(W * Hh * 4), rect = new Map<THREE.Texture, [number, number, number, number]>();
  pix.forEach((p, i) => {
    const [px, py] = pos[i];
    // rows bottom-up (v = 0 at the bottom), like the pixel signs' own data
    for (let r = 0; r < p.h; r++) { const src = p.up ? r : p.h - 1 - r; data.set(p.data.subarray(src * p.w * 4, (src + 1) * p.w * 4), ((py + r) * W + px) * 4); }
    rect.set(list[i], [px / W, py / Hh, (px + p.w) / W, (py + p.h) / Hh]);
  });
  const tex = new THREE.DataTexture(data, W, Hh, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8;
  tex.needsUpdate = true; bin.t(tex);
  return { tex, rect };
}

// ------------------------------------------------------------------ the ship
type Lamp = { grp: number; pos: THREE.Vector3; col: number; mode: number; ph: number; s?: number };
interface Ctx {
  bin: Bin; M: Mats; X: XM; hi: boolean; rnd: () => number;
  root: THREE.Group; plates: THREE.Group[]; B: Batch; PB: Batch[];
  /** the batch a point belongs to: a roof plate (lifts away) or the hull */
  at(x: number, y: number, z: number): Batch;
  plateOf(z: number): number;
  lamps: Lamp[]; decals: { tex: THREE.Texture; w: number; p: Place; plate: number; h?: number; m?: THREE.Matrix4 }[];
  wins: Batch[]; winM: THREE.MeshBasicMaterial;
  bolts: Inst; posts: Inst;
  /** a Batch with the full-detail material folding */
  mk(): Batch;
}

export function buildExterior(bin: Bin, M: Mats, renderer: THREE.WebGLRenderer, o: ExteriorOpts = {}): Exterior {
  const hi = o.detail ? o.detail === 'hi' : !!renderer;
  const root = new THREE.Group(); root.name = 'exterior';
  const env = renderer ? orbitEnv(renderer) : null;
  const X = shipMats(M, env);
  const r = new Rand(0x5eed07), rnd = () => r.next();
  const plates = ROOF_CUTS.slice(0, -1).map((_, i) => { const g = new THREE.Group(); g.name = 'roof' + i; root.add(g); return g; });
  // full detail folds every tint of paint, metal and grey panel into one vertex-coloured material each
  const remap = new Map<THREE.Material, { mat: THREE.Material; col: THREE.Color }>();
  if (hi) {
    for (const k of ['hull2', 'orange', 'blue', 'black', 'seal', 'mliG', 'plate'] as const) remap.set(X[k], { mat: X.paintVC, col: X[k].color.clone() });
    for (const k of ['gun', 'steel', 'mach', 'carbon'] as const) remap.set(X[k], { mat: X.metalVC, col: X[k].color.clone() });
    for (const k of ['grey', 'dgrey', 'keel', 'vent'] as const) remap.set(X[k], { mat: X.panelVC, col: X[k].color.clone().multiplyScalar(k === 'vent' ? 0.55 : 1) });
    remap.set(X.lens, { mat: X.canopy, col: new THREE.Color(1, 1, 1) });
  }
  const mk = () => { const b = new Batch(bin); if (remap.size) b.remap = remap; return b; };
  const B = mk(), PB = plates.map(() => mk());
  const plateOf = (z: number) => { const i = ROOF_CUTS.findIndex((c, k) => z >= c && z < ROOF_CUTS[k + 1]); return i < 0 ? -1 : i; };
  const at = (x: number, y: number, z: number) => {
    const i = plateOf(z); if (i < 0) return B;
    const s = hullAt(z);
    if (y > Math.min(WALL_H, s.top - s.ct) - 0.02 || (x < 0 && y > CUT_H) || (z >= ZF1 && y > CUT_H)) return PB[i];
    return B;
  };
  const winM = new THREE.MeshBasicMaterial({ vertexColors: true }); gbuf(winM, F_EMIT); bin.m(winM);
  const C: Ctx = {
    bin, M, X, hi, rnd, root, plates, B, PB, at, plateOf, mk, lamps: [], decals: [],
    wins: [B, ...PB].map(() => new Batch(bin)), winM,
    bolts: new Inst(bin.g(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 6)), X.mach),
    posts: new Inst(bin.g(box(0.05, 0.16, 0.05)), X.steel),
  };
  hull(C);
  plating(C);
  windows(C);
  bridge(C);
  sides(C);
  if (hi) dorsal(C);
  if (hi) detail(C);
  keel(C, hi);
  const sp = spine(C, hi);
  const ring = hab(C, hi);
  decals(C);
  // flush: the hull, each roof plate, the window glass (one vertex-coloured emitter per group)
  B.flush(root, 'hull');
  PB.forEach((b, i) => b.flush(plates[i], 'plate' + i));
  C.wins.forEach((b, i) => b.flush(i === 0 ? root : plates[i - 1], 'windows'));
  // decals: every picture packed in one atlas, one draw per group
  {
    const at2 = decalAtlas(bin, [...new Set(C.decals.map((d) => d.tex))]);
    const m = M.pbr('x8.decals', { map: at2.tex, transparent: true, alphaTest: 0.35, polyOffset: 2, flag: 0, rough: 0.55, env, depthWrite: false });
    const DB = [root, ...plates].map(() => new Batch(bin)), mt = new THREE.Matrix4(), eu = new THREE.Euler();
    for (const d of C.decals) {
      const rc = at2.rect.get(d.tex)!, img = d.tex.image as { width: number; height: number }, h = d.h ?? d.w * img.height / img.width;
      const g = quad(d.w, h), uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, rc[0] + uv.getX(i) * (rc[2] - rc[0]), rc[1] + uv.getY(i) * (rc[3] - rc[1]));
      if (d.m) mt.copy(d.m); else mt.makeRotationFromEuler(eu.set(d.p.rx ?? 0, d.p.ry ?? 0, d.p.rz ?? 0, 'YXZ')).setPosition(d.p.x ?? 0, d.p.y ?? 0, d.p.z ?? 0);
      const b = DB[d.plate + 1]; b.push(mt); b.add(g, m); b.pop();
    }
    DB.forEach((b, i) => { b.shadows = false; b.flush(i ? plates[i - 1] : root, 'decals'); });
  }
  // fine hardware: bolts and handrail posts, instanced (left out of the mini model and far away)
  const fine: THREE.Object3D[] = [];
  if (hi) { const a = C.bolts.build(bin, root, 'bolts', false), b = C.posts.build(bin, root, 'posts', false); if (a) fine.push(a); if (b) fine.push(b); }
  // ---- lights: one instanced emitter per group (hull, each plate, the ring)
  const lampG = bin.g(new THREE.SphereGeometry(0.13, 10, 8));
  const lampM = new THREE.MeshBasicMaterial({ color: 0xffffff }); gbuf(lampM, F_EMIT); bin.m(lampM);
  const groups: THREE.Object3D[] = [root, ...plates, ring.g];
  const lampSets: { im: THREE.InstancedMesh; L: Lamp[] }[] = [];
  if (hi) groups.forEach((g, gi) => {
    const L = C.lamps.filter((l) => l.grp === gi - 1); if (!L.length) return;
    const ins = new Inst(lampG, lampM);
    for (const l of L) ins.add({ x: l.pos.x, y: l.pos.y, z: l.pos.z, s: l.s ?? 1 }, l.col);
    const im = ins.build(bin, g, 'lamps', false); if (im) lampSets.push({ im, L });
  });
  // ---- the cut: roof plates lift and swing away in sequence (bow first)
  const setCut = (k: number) => {
    for (let i = 0; i < plates.length; i++) {
      const p = plates[i], n = plates.length, dd = (n - 1 - i) / n;
      const u = Math.max(0, Math.min(1, (k - dd * 0.45) / 0.55));
      const e = u * u * (3 - 2 * u);
      p.position.set(-e * 6, e * 22, 0); p.rotation.set(0, 0, e * 0.5);
      p.visible = u < 0.999;
    }
  };
  setCut(0);
  const tc = new THREE.Color(), camP = new V3(), shipP = new V3();
  return {
    root, setCut,
    heroCam() { return { pos: new V3(40, 13, 44), look: new V3(-3.5, -1.2, -4), fov: 36 }; },
    update(dt, t, cam) {
      ring.g.rotation.z = t * 0.075;
      sp.dish.rotation.y = Math.sin(t * 0.05) * 0.7 + 0.4; sp.dishTilt.rotation.x = -0.5 + Math.sin(t * 0.037) * 0.12;
      const fl = 1 + Math.sin(t * 23) * 0.06 + Math.sin(t * 7.3) * 0.05;
      sp.throat.color.setHex(0xffa860).multiplyScalar(2.4 * fl);
      sp.plume.color.setScalar(0.85 + (fl - 1) * 2.5);
      for (const s of lampSets) {
        s.L.forEach((l, i) => {
          let k = 1;
          if (l.mode === 0) k = 2.6;
          else if (l.mode === 1) { const f = (t * 0.75 + l.ph) % 1; k = f < 0.04 ? 9 : f > 0.1 && f < 0.13 ? 6 : 0.06; }
          else if (l.mode === 2) k = Math.sin(t * 2.2 + l.ph * 6.28) > 0.3 ? 3.2 : 0.12;
          else if (l.mode === 3) { const f = (t * 0.55 - l.ph + 10) % 1; k = f < 0.07 ? 4.5 : 0.15; }
          else k = 1.5;
          s.im.setColorAt(i, tc.setHex(l.col).multiplyScalar(k));
        });
        if (s.im.instanceColor) s.im.instanceColor.needsUpdate = true;
      }
      // far away the bolts and posts are below a pixel: skip them
      if (fine.length) { cam.getWorldPosition(camP); root.getWorldPosition(shipP); const far = camP.distanceTo(shipP) > 150 * Math.max(root.scale.x, 1e-3); for (const f of fine) f.visible = !far; }
      void dt;
    },
    dispose() { /* everything is in the caller's bin */ },
  };
}

// ------------------------------------------------------------------ hull skin
function hull(C: Ctx) {
  const { B, PB, X, bin, root, plates } = C;
  B.add(loftArc('lowP', -15, ZN), X.hull); B.add(loftArc('lowS', -15, ZN), X.hull);
  B.add(loftArc('stbd', -15, ZF1), X.hull);
  B.add(loftArc('keel', -15, ZF0), X.keel); B.add(loftArc('keel', ZF1, ZN), X.keel);
  // the keel's flat between the full sections, with POD BAY 2's opening cut out
  {
    const x0 = -HW + CB, x1 = HW - CB;
    const sh = new THREE.Shape(); sh.moveTo(x0, ZF0); sh.lineTo(x1, ZF0); sh.lineTo(x1, ZF1); sh.lineTo(x0, ZF1); sh.lineTo(x0, ZF0);
    const b = BAY; const hole = new THREE.Path(); hole.moveTo(b.x0, b.z0); hole.lineTo(b.x0, b.z1); hole.lineTo(b.x1, b.z1); hole.lineTo(b.x1, b.z0); hole.lineTo(b.x0, b.z0); sh.holes.push(hole);
    const g = new THREE.ShapeGeometry(sh); g.rotateX(H); g.translate(0, BOT, 0);
    // (rotateX maps shape y to z and turns the face down)
    const p = g.attributes.position as THREE.BufferAttribute, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getZ(i); uv[i * 2 + 1] = p.getX(i); }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    B.add(g, X.keel);
  }
  for (let i = 0; i < plates.length; i++) {
    PB[i].add(loftArc('roof', ROOF_CUTS[i], ROOF_CUTS[i + 1]), X.hull);
    if (ROOF_CUTS[i + 1] > ZF1) PB[i].add(loftArc('stbd', Math.max(ZF1, ROOF_CUTS[i]), ROOF_CUTS[i + 1]), X.hull);
  }
  // end caps: the stern bulkhead (deck plate, the upper half lifts with plate 0) and the nose
  const st = arcs(hullAt(-15)), no = arcs(hullAt(ZN));
  B.add(capGeo([...st.lowP, ...st.keel, ...st.lowS], -15, -1), X.grey);
  PB[0].add(capGeo([...st.stbd, ...st.roof], -15, -1), X.grey);
  B.add(capGeo([...no.lowP, ...no.keel, ...no.lowS], ZN, 1), X.hull);
  PB[plates.length - 1].add(capGeo([...no.stbd, ...no.roof], ZN, 1), X.hull);
  // the deck caps where the cut runs (between the skin and the interior walls) and the lit lip along the cut
  const capM = X.dgrey;
  B.add(box(0.4, 0.06, 25.6), capM, { x: -7.38, y: CUT_H + 0.03, z: -1.2 });
  B.add(box(0.4, 0.06, 25.6), capM, { x: 7.38, y: WALL_H + 0.03, z: -1.2 });
  B.add(box(13.0, 0.06, 1.2), capM, { x: 0, y: CUT_H + 0.03, z: -14.5 });
  C.wins[0].add(box(0.04, 0.07, 25.6), C.winM, { x: -7.56, y: CUT_H + 0.035, z: -1.2 }, new THREE.Color(0xd9a43a).multiplyScalar(1.1));
  void bin; void root;
}

/** POD BAY 2: the opening in the keel (starboard, under the cargo hold) */
const BAY = { x0: 2.0, x1: 5.2, z0: -4.4, z1: -0.6 };

// ------------------------------------------------------------------ plating: doublers, frames, strake, blankets
function plating(C: Ctx) {
  const { B, PB, X, rnd, hi } = C;
  // keel frames: raised bands round the lower hull every 4.4 m, the roof seams at every plate cut
  for (let z = -12.9; z < ZF1; z += 4.4) for (const g of bandGeo(['lowP', 'lowS'], z, 0.14, 0.03, -99, -0.75)) B.add(g, X.hull2);
  for (let i = 1; i < ROOF_CUTS.length - 1; i++) { const z = ROOF_CUTS[i]; for (const g of bandGeo(['roof'], z + 0.14, 0.2, 0.04, z < -7 ? 3.3 : -99)) PB[i].add(g, X.hull2); }
  // the rub strake at the deck line and the programme's orange band above it (both flanks, broken by the hangar door)
  for (const sx of [-1, 1]) {
    const runs = sx < 0 ? [[-13.6, -13.5], [-7.0, ZF1 - 0.2]] : [[-13.6, ZF1 - 0.2]];
    for (const [z0, z1] of runs) {
      if (z1 - z0 < 0.5) continue;
      const zc = (z0 + z1) / 2, L = z1 - z0;
      B.add(box(0.34, 0.16, L, 0.04), X.grey, { x: sx * (HW + 0.17), y: 0.55, z: zc });
      B.add(box(0.05, 0.08, L), X.black, { x: sx * (HW + 0.33), y: 0.55, z: zc });
      B.add(box(0.03, 0.26, L), X.orange, { x: sx * (HW + 0.015), y: 0.84, z: zc });
      B.add(box(0.03, 0.06, L), X.blue, { x: sx * (HW + 0.015), y: 1.0, z: zc });
    }
  }
  // doubler plates on the flat flanks: off-white and light grey courses, slightly proud, never over a window row
  const flank = (sx: number, z0: number, z1: number, y0: number, y1: number, mat: THREE.Material, t = 0.035) => {
    const b = C.at(sx, (y0 + y1) / 2, (z0 + z1) / 2);
    b.add(box(t, y1 - y0, z1 - z0, 0.012), mat, { x: sx * (HW + t / 2), y: (y0 + y1) / 2, z: (z0 + z1) / 2 });
  };
  for (const sx of [-1, 1]) {
    for (const [y0, y1] of [[-0.72, 0.4], [1.1, 1.52], [2.62, 3.34]] as [number, number][]) {
      let z = -13.5;
      while (z < ZF1 - 0.6) {
        let z1 = Math.min(ZF1 - 0.3, z + 1.6 + Math.floor(rnd() * 5) * 0.6);
        if (sx < 0 && y0 > CUT_H) { const nc = ROOF_CUTS.find((c) => c > z + 0.2) ?? ZF1; z1 = Math.min(z1, nc); }
        const over = (a: number, b: number) => z1 > a && z < b;
        const skip = (sx < 0 && over(-13.7, -7.0)) || (sx > 0 && y0 > 1 && over(-4.4, -1.6)) || (sx > 0 && y0 > 1 && over(-11.1, -8.9)) ||
          (y0 < 0 && sx > 0 && (over(-13.5, -6.3) || over(-2.3, 6.9))) || (y0 < 0 && sx < 0 && (over(-6.1, 1.7) || over(2.6, 10.6)));
        const t = rnd(), m = t < 0.34 ? X.plate : t < 0.6 ? X.hull2 : t < 0.86 ? X.grey : X.dgrey;
        if (!skip && rnd() < 0.78) flank(sx, z + 0.03, z1 - 0.03, y0, y1, m, 0.035 + Math.floor(rnd() * 3) * 0.02);
        z = z1;
      }
    }
  }
  // the bow's tapered flanks: doublers laid along each facet (they turn with the taper)
  for (const sx of [-1, 1]) for (const [za, zb] of [[11.75, 14.5], [14.7, 17.4]] as [number, number][]) {
    const ha = hullAt(za).hw, hb = hullAt(zb).hw, th = Math.atan2(sx * (hb - ha), zb - za), L = Math.hypot(hb - ha, zb - za), zc = (za + zb) / 2;
    for (const [y0, y1, m] of [[-0.62, 0.42, X.hull2], [2.72, 3.22, X.grey], [1.05, 1.65, X.plate]] as [number, number, THREE.Material][]) {
      if (y1 > CUT_H && zb > 16.2 && y0 > 2) continue;
      const t = 0.045, b = C.at(sx, (y0 + y1) / 2, zc);
      b.add(box(t, y1 - y0, L - 0.12, 0.012), m, { x: sx * ((ha + hb) / 2 + t / 2), y: (y0 + y1) / 2, z: zc, ry: th });
    }
  }
  // the roof: beta-cloth blankets (MLI) laced over the equipment bays, grey service panels, all on their plates
  const roofPanel = (x0: number, x1: number, z0: number, z1: number, mat: THREE.Material, t = 0.05) => {
    for (let i = 0; i < ROOF_CUTS.length - 1; i++) {
      const a = Math.max(z0, ROOF_CUTS[i] + 0.3), b = Math.min(z1, ROOF_CUTS[i + 1] - 0.05);
      if (b - a < 0.4) continue;
      const s = Math.min(hullAt(a).top, hullAt(b).top);
      if (s < TOP - 0.01 && !(a >= ZF0 && b <= ZF1)) continue;
      PB[i].add(box(x1 - x0, t, b - a, 0.02), mat, { x: (x0 + x1) / 2, y: TOP + t / 2, z: (a + b) / 2 });
    }
  };
  roofPanel(1.4, 6.2, -12.8, -6.4, X.mli, 0.08); roofPanel(-6.2, -1.4, -4.6, 4.2, X.mli, 0.08); roofPanel(1.4, 6.2, 5.4, 10.8, X.mli, 0.08);
  roofPanel(-6.2, -1.4, -12.8, -8.2, X.grey); roofPanel(1.4, 6.2, -5.6, -1.2, X.plate); roofPanel(-6.2, -1.4, 5.4, 10.8, X.plate);
  roofPanel(-6.2, -1.4, -7.6, -5.4, X.dgrey, 0.06); roofPanel(1.4, 6.2, 3.4, 4.9, X.dgrey, 0.06);
  // lacing and velcro seams across the blankets
  if (hi) for (const [x0, x1, z0, z1] of [[1.4, 6.2, -12.8, -6.4], [-6.2, -1.4, -4.6, 4.2], [1.4, 6.2, 5.4, 10.8]]) {
    for (let z = z0 + 1.1; z < z1 - 0.4; z += 1.6) { const b = C.at(0, TOP + 0.1, z); b.add(box(x1 - x0 - 0.1, 0.012, 0.05), X.mliG, { x: (x0 + x1) / 2, y: TOP + 0.087, z }); }
  }
  // keel tiles: raised thermal panels in courses, darker every other
  for (let z = -13.4; z < ZF1 - 0.8; z += 2.2) for (let x = -5.0; x < 5.0; x += 2.5) {
    if (z + 2.2 > BAY.z0 - 0.4 && z < BAY.z1 + 0.4 && x + 2.5 > BAY.x0 - 0.3 && x < BAY.x1 + 0.3) continue;
    if (rnd() < 0.35) B.add(box(2.4, 0.04, 2.1, 0.01), rnd() < 0.5 ? X.grey : X.keel, { x: x + 1.25, y: BOT - 0.02, z: z + 1.1 });
  }
}

// ------------------------------------------------------------------ windows (lit in each room's own light)
const ROOM_WIN: { sx: number; zs: number[]; col: number; w?: number }[] = [
  { sx: 1, zs: [-12.4, -7.6], col: 0xffb070, w: 0.7 },
  { sx: 1, zs: [0.9, 2.0, 3.1, 4.2, 5.3], col: 0xffd49a },
  { sx: 1, zs: [6.8, 8.05, 9.3, 10.55], col: 0xc8f0d8 },
  { sx: -1, zs: [-4.1, -2.95, -1.8, -0.65, 0.9], col: 0xf2cf98 },
  { sx: -1, zs: [2.9, 3.9], col: 0x8fe0a8, w: 0.6 },
  { sx: -1, zs: [7.6, 8.9, 10.2], col: 0xe8f2f4 },
];
function windows(C: Ctx) {
  const { X, rnd } = C, c = new THREE.Color();
  const winBatch = (b: Batch) => C.wins[b === C.B ? 0 : C.PB.indexOf(b) + 1];
  for (const row of ROOM_WIN) for (const z of row.zs) {
    const w = row.w ?? 0.86, h = 0.5, y = 2.12, sx = row.sx, x = sx * HW, b = C.at(x, y, z), ry = sx * H;
    const lit = rnd() < 0.92;
    if (lit) c.setHex(row.col).multiplyScalar(1.1 + rnd() * 0.5); else c.setHex(0x0a1218);
    winBatch(b).add(paneGeo(w, h, 0.08, c), C.winM, { x: x + sx * 0.012, y, z, ry });
    b.add(frameGeo(w, h, 0.08, 0.045, 0.09), X.grey, { x: x + sx * 0.035, y, z, ry });
    // a sun hood over each pane
    b.add(box(0.16, 0.04, w + 0.22, 0.01), X.grey, { x: x + sx * 0.08, y: y + h / 2 + 0.12, z });
  }
}

// ------------------------------------------------------------------ the flight deck at the bow
function bridge(C: Ctx) {
  const pi = C.plates.length - 1, b = C.PB[pi], { X } = C;
  const s0 = hullAt(19.6), s1 = hullAt(21.6), sA = hullAt(17.5);
  // the windscreen: the sloped top between z 19.6 and 21.6, an anti-glare surround, six framed panes, a visor brow
  const A = new V3(-(s0.hw - s0.ct), s0.top, s0.z), Bq = new V3(s0.hw - s0.ct, s0.top, s0.z), Cq = new V3(s1.hw - s1.ct, s1.top, s1.z), D = new V3(-(s1.hw - s1.ct), s1.top, s1.z);
  const n = new V3().crossVectors(new V3().subVectors(Bq, A), new V3().subVectors(D, A)).normalize(); if (n.y < 0) n.negate();
  const Q = (a: THREE.Vector3, bb: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, nn: THREE.Vector3, u0: number, u1: number, v0: number, v1: number, o: number) =>
    quad4(bil(a, bb, c, d, u0, v0, nn, o), bil(a, bb, c, d, u1, v0, nn, o), bil(a, bb, c, d, u1, v1, nn, o), bil(a, bb, c, d, u0, v1, nn, o), nn);
  b.add(Q(A, Bq, Cq, D, n, 0.0, 1.0, 0.02, 0.9, 0.02), X.black);
  const cols = 6, v0 = 0.1, v1 = 0.8;
  for (let i = 0; i < cols; i++) b.add(Q(A, Bq, Cq, D, n, 0.04 + i * (0.92 / cols) + 0.012, 0.04 + (i + 1) * (0.92 / cols) - 0.012, v0, v1, 0.045), X.canopy);
  for (let i = 0; i <= cols; i++) { const u = 0.04 + i * (0.92 / cols); b.add(tube([bil(A, Bq, Cq, D, u, v0 - 0.02, n, 0.07), bil(A, Bq, Cq, D, u, v1 + 0.02, n, 0.07)], 0.04, 5, false), X.grey); }
  for (const v of [v0 - 0.02, v1 + 0.02]) b.add(tube([bil(A, Bq, Cq, D, 0.03, v, n, 0.07), bil(A, Bq, Cq, D, 0.97, v, n, 0.07)], 0.045, 5, false), X.grey);
  b.add(box(Bq.x - A.x + 0.3, 0.07, 0.55, 0.02), X.grey, { x: 0, y: s0.top + 0.07, z: s0.z + 0.1, rx: 0.2 });
  // wraparound panes on the shoulder facets either side of the screen
  const R0 = arcs(s0).roof, R1 = arcs(s1).roof;
  for (const [j, sx] of [[2, 1], [6, -1]] as [number, number][]) {
    const a = new V3(R0[j].x, R0[j].y, s0.z), bb = new V3(R0[j + 1].x, R0[j + 1].y, s0.z), c = new V3(R1[j + 1].x, R1[j + 1].y, s1.z), d = new V3(R1[j].x, R1[j].y, s1.z);
    const nn = new V3().crossVectors(new V3().subVectors(bb, a), new V3().subVectors(d, a)).normalize(); if (nn.x * sx < 0) nn.negate();
    b.add(Q(a, bb, c, d, nn, -0.05, 1.05, 0.02, 0.9, 0.02), X.black);
    b.add(Q(a, bb, c, d, nn, 0.1, 0.9, v0, v1, 0.045), X.canopy);
  }
  // side windows on the cheeks (z 17.5 .. 19.6)
  for (const sx of [-1, 1]) {
    const P0 = new V3(sx * sA.hw, 2.15, sA.z), P1 = new V3(sx * s0.hw, 2.15, s0.z), Q1 = new V3(sx * s0.hw, 2.85, s0.z), Q0 = new V3(sx * sA.hw, 2.85, sA.z);
    const nn = new V3().crossVectors(new V3().subVectors(P1, P0), new V3(0, 1, 0)).normalize(); if (nn.x * sx < 0) nn.negate();
    b.add(Q(P0, P1, Q1, Q0, nn, 0.02, 0.98, -0.12, 1.12, 0.02), X.black);
    for (const [u0, u1] of [[0.06, 0.32], [0.37, 0.63], [0.68, 0.94]]) b.add(Q(P0, P1, Q1, Q0, nn, u0, u1, 0.06, 0.94, 0.045), X.canopy);
  }
  // the nose: docking adapter (collar, soft-capture ring, guide petals), lights; the chin radome below
  const B = C.B, nose = hullAt(ZN), ny = (nose.top + nose.bot) / 2;
  B.add(cyl(0.98, 1.02, 0.06, 28), X.haz, { x: 0, y: ny, z: ZN + 0.03, rx: H });
  B.add(cyl(0.72, 0.76, 0.55, 24), X.gun, { x: 0, y: ny, z: ZN + 0.28, rx: H });
  B.add(cyl(0.9, 0.9, 0.16, 28), X.mach, { x: 0, y: ny, z: ZN + 0.6, rx: H });
  B.add(new THREE.TorusGeometry(0.8, 0.05, 6, 28), X.seal, { x: 0, y: ny, z: ZN + 0.69 });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2 + H; B.add(box(0.34, 0.06, 0.4, 0.01), X.steel, { x: Math.cos(a) * 0.72, y: ny + Math.sin(a) * 0.72, z: ZN + 0.82, rz: a - H, rx: 0.35 }); }
  C.lamps.push({ grp: -1, pos: new V3(0.85, ny + 0.62, ZN + 0.12), col: 0xf4f8ff, mode: 4, ph: 0 }, { grp: -1, pos: new V3(-0.85, ny + 0.62, ZN + 0.12), col: 0xf4f8ff, mode: 4, ph: 0 });
  const cz = 16.0, cbot = hullAt(cz).bot;
  B.add(lathe([[0, -0.74], [0.4, -0.7], [0.8, -0.55], [1.05, -0.3], [1.1, 0], [0, 0]], 24), X.hull2, { x: 0, y: cbot, z: cz });
  B.add(cyl(1.14, 1.14, 0.08, 24), X.gun, { x: 0, y: cbot - 0.01, z: cz });
}

// ------------------------------------------------------------------ flanks: hangar, docking port, sponsons, RCS, rails
function sides(C: Ctx) {
  const { B, X, hi } = C;
  // ---- the hangar door to port (z -13.4 .. -7.4): a heavy frame, two leaves with ribs, hazard border, lamps
  {
    const z0 = -13.4, z1 = -7.4, zc = (z0 + z1) / 2, L = z1 - z0, y0 = -0.6, y1 = 3.3, x = -HW;
    const split = (ya: number, yb: number, f: (b: Batch, ya: number, yb: number) => void) => {
      if (ya < CUT_H) f(B, ya, Math.min(yb, CUT_H));
      if (yb > CUT_H) f(C.PB[C.plateOf(zc)], Math.max(ya, CUT_H), yb);
    };
    split(y0 - 0.25, y1 + 0.25, (b, ya, yb) => b.add(box(0.12, yb - ya, L + 0.5), X.haz, { x: x - 0.04, y: (ya + yb) / 2, z: zc }));
    split(y0, y1, (b, ya, yb) => {
      for (const s of [-1, 1]) b.add(box(0.18, yb - ya, L / 2 - 0.06, 0.02), X.grey, { x: x - 0.1, y: (ya + yb) / 2, z: zc + s * (L / 4) });
      for (let y = Math.ceil((ya + 0.05) / 0.55) * 0.55; y < yb - 0.1; y += 0.55) b.add(box(0.05, 0.08, L - 0.2), X.gun, { x: x - 0.21, y, z: zc });
    });
    split(y1 + 0.25, y1 + 0.45, (b, ya, yb) => b.add(box(0.4, yb - ya, L + 0.9, 0.04), X.gun, { x: x - 0.18, y: (ya + yb) / 2, z: zc }));
    for (const s of [-1, 1]) split(y0 - 0.25, y1 + 0.45, (b, ya, yb) => b.add(box(0.36, yb - ya, 0.24, 0.03), X.gun, { x: x - 0.16, y: (ya + yb) / 2, z: zc + s * (L / 2 + 0.3) }));
    for (const s of [-1, 1]) C.lamps.push({ grp: C.plateOf(zc), pos: new V3(x - 0.38, y1 + 0.55, zc + s * (L / 2 + 0.3)), col: 0xffa030, mode: 3, ph: s * 0.25 });
    C.decals.push({ tex: labelTex('HANGAR 1', { size: 64, fg: 0x1c1b18 }), w: 2.6, p: { x: x - 0.22, y: 2.7, z: zc, ry: -H }, plate: C.plateOf(zc) });
  }
  // ---- cargo docking port A to starboard (z -3): collar, soft-capture ring, petals, hazard rim, target, lights
  {
    const z = -3.0, y = 2.25, x = HW;
    B.add(cyl(1.12, 1.15, 0.06, 32), X.haz, { x: x + 0.03, y, z, rz: -H });
    B.add(cyl(0.9, 0.98, 0.55, 32), X.gun, { x: x + 0.3, y, z, rz: -H });
    B.add(cyl(1.02, 1.02, 0.18, 32), X.mach, { x: x + 0.62, y, z, rz: -H });
    B.add(new THREE.TorusGeometry(0.88, 0.06, 6, 32), X.seal, { x: x + 0.72, y, z, ry: H });
    B.add(cyl(0.78, 0.78, 0.04, 32), X.grey, { x: x + 0.6, y, z, rz: -H });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2 + H; B.add(box(0.06, 0.34, 0.4, 0.01), X.steel, { x: x + 0.86, y: y + Math.sin(a) * 0.86, z: z + Math.cos(a) * 0.86, rx: -a + H }); }
    for (const a of [0.4, 2.3, 4.2]) B.add(cyl(0.05, 0.05, 0.36, 8), X.steel, { x: x + 0.82, y: y + Math.sin(a) * 0.55, z: z + Math.cos(a) * 0.55, rz: -H });
    // the docking target beside the port: a stand-off cross on a white plate
    const tz = z - 1.75, ty = y + 0.55;
    B.add(cyl(0.04, 0.04, 0.5, 6), X.steel, { x: x + 0.25, y: ty, z: tz, rz: -H });
    B.add(box(0.04, 0.5, 0.08), X.black, { x: x + 0.5, y: ty, z: tz }); B.add(box(0.04, 0.08, 0.5), X.black, { x: x + 0.5, y: ty, z: tz });
    B.add(box(0.03, 0.62, 0.62), X.hull2, { x: x + 0.47, y: ty, z: tz });
    C.lamps.push({ grp: -1, pos: new V3(x + 0.12, y - 0.95, z - 1.25), col: 0x40ff70, mode: 2, ph: 0.1 }, { grp: -1, pos: new V3(x + 0.12, y - 0.95, z + 1.25), col: 0x40ff70, mode: 2, ph: 0.6 });
    C.decals.push({ tex: labelTex('DOCK A', { size: 48, fg: 0x23262a }), w: 1.1, p: { x: x + 0.045, y: y + 0.85, z: z + 1.75, ry: H }, plate: -1 });
  }
  // ---- equipment sponsons below the strake (starboard aft, port amidships): vents, hatches, exhausts
  for (const [sx, z0, z1] of [[1, -13.3, -6.5], [-1, -6.0, 1.6]] as [number, number, number][]) {
    const zc = (z0 + z1) / 2, L = z1 - z0, x = sx * (HW + 0.45);
    B.add(box(0.9, 1.1, L, 0.14), X.hull2, { x, y: -0.2, z: zc });
    B.add(box(0.06, 0.2, L - 0.3), X.orange, { x: x + sx * 0.46, y: 0.18, z: zc });
    for (let k = 0; k < 3; k++) { const z = z0 + 1.0 + k * (L - 2) / 2; B.add(box(0.06, 0.5, 1.0, 0.01), X.vent, { x: x + sx * 0.46, y: -0.3, z }); B.add(box(0.07, 0.56, 0.06), X.gun, { x: x + sx * 0.46, y: -0.3, z: z - 0.53 }); B.add(box(0.07, 0.56, 0.06), X.gun, { x: x + sx * 0.46, y: -0.3, z: z + 0.53 }); }
    B.add(cyl(0.16, 0.2, 0.3, 12), X.gun, { x: x + sx * 0.25, y: -0.85, z: z0 + 0.6 });
    if (C.hi) for (let z = z0 + 0.3; z < z1; z += 0.6) C.bolts.add({ x: x + sx * 0.455, y: 0.25, z, rz: sx * H });
  }
  // ---- RCS quads on the eight shoulders (top ones ride the roof plates); soot round the nozzles
  const rcs = (x: number, y: number, z: number, nx: number, ny: number) => {
    const b = C.at(x, y, z), a = -Math.atan2(nx, ny);
    b.push({ x, y, z, rz: a });
    b.add(box(0.75, 0.42, 0.75, 0.08), X.grey, { y: 0.15 });
    b.add(box(0.8, 0.06, 0.8, 0.02), X.gun, { y: -0.02 });
    for (const [px, py, pz, rx, rz] of [[0, 0.45, 0, 0, 0], [0, 0.18, 0.44, H, 0], [0, 0.18, -0.44, -H, 0], [0.44, 0.18, 0, 0, -H]] as [number, number, number, number, number][]) {
      b.add(cyl(0.15, 0.07, 0.2, 12, true), X.bell, { x: px, y: py, z: pz, rx, rz });
      b.add(cyl(0.06, 0.06, 0.04, 10), X.black, { x: px * 0.97, y: py * 0.97, z: pz * 0.97, rx, rz });
    }
    b.pop();
  };
  for (const z of [10.4, -13.1]) for (const sx of [-1, 1]) {
    const s = hullAt(z), a1 = PI / 4, a2 = -PI / 4;
    rcs(sx * (s.hw - s.ct + Math.cos(a1) * s.ct), s.top - s.ct + Math.sin(a1) * s.ct, z, sx * Math.cos(a1), Math.sin(a1));
    rcs(sx * (s.hw - s.cb + Math.cos(a2) * s.cb), s.bot + s.cb + Math.sin(a2) * s.cb, z, sx * Math.cos(a2), Math.sin(a2));
  }
  // ---- EVA handrails along both flanks above the strake (yellow), on posts
  if (hi) for (const sx of [-1, 1]) {
    const runs = sx < 0 ? [[-6.8, 1.6], [2.2, 11.0]] : [[-8.6, -4.5], [-1.5, 11.0]];
    const y = 1.5, x = sx * (HW + 0.14);
    for (const [r0, r1] of runs) {
      // (to port the rail rides the roof plates: one length per plate)
      const cuts = sx < 0 ? [r0, ...ROOF_CUTS.filter((c) => c > r0 + 0.3 && c < r1 - 0.3), r1] : [r0, r1];
      for (let k = 0; k < cuts.length - 1; k++) {
        const z0 = cuts[k] + (k ? 0.1 : 0), z1 = cuts[k + 1] - 0.1, b = C.at(sx * HW, y, (z0 + z1) / 2);
        b.add(cyl(0.022, 0.022, z1 - z0, 6), C.X.haz, { x, y, z: (z0 + z1) / 2, rx: H });
        for (let z = z0; z <= z1 + 1e-3; z += 0.9) { if (b === B) C.posts.add({ x: sx * (HW + 0.07), y, z, rz: H }); else b.add(box(0.14, 0.04, 0.04), X.steel, { x: sx * (HW + 0.07), y, z }); }
      }
    }
  }
  // ---- nav lights at the hull's shoulders: red to port, green to starboard; strobes; flank floods
  C.lamps.push(
    { grp: -1, pos: new V3(-HW - 0.25, 0.55, 11.0), col: 0xff2a1a, mode: 0, ph: 0 }, { grp: -1, pos: new V3(HW + 0.25, 0.55, 11.0), col: 0x2aff5a, mode: 0, ph: 0 },
    { grp: -1, pos: new V3(-HW - 0.25, 0.55, -13.4), col: 0xff2a1a, mode: 0, ph: 0 }, { grp: -1, pos: new V3(HW + 0.25, 0.55, -13.4), col: 0x2aff5a, mode: 0, ph: 0 },
    { grp: -1, pos: new V3(HW + 0.2, -0.2, 11.0), col: 0xfff4e0, mode: 1, ph: 0.0 }, { grp: -1, pos: new V3(-HW - 0.2, -0.2, 11.0), col: 0xfff4e0, mode: 1, ph: 0.0 },
  );
}

// ------------------------------------------------------------------ the roof (on the plates)
function dorsal(C: Ctx) {
  const { X, rnd, PB } = C;
  // the dorsal spine fairing along the centre line, one length per plate, with conduit trays either side
  const fair = new THREE.Shape(); fair.moveTo(-0.95, 0); fair.lineTo(0.95, 0); fair.lineTo(0.62, 0.42); fair.lineTo(-0.62, 0.42); fair.lineTo(-0.95, 0);
  for (let i = 0; i < PB.length; i++) {
    const z0 = Math.max(ROOF_CUTS[i] + 0.45, -13.4), z1 = Math.min(ROOF_CUTS[i + 1] - 0.15, 10.9);
    if (z1 - z0 < 0.5) continue;
    const g = new THREE.ExtrudeGeometry(fair, { depth: z1 - z0, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 });
    g.computeVertexNormals();
    PB[i].add(g, X.hull2, { x: 0, y: TOP, z: z0 });
    PB[i].add(box(1.0, 0.03, z1 - z0 - 0.2), X.grey, { x: 0, y: TOP + 0.44, z: (z0 + z1) / 2 });
    for (const sx of [-1, 1]) {
      for (const [dx, rr, m] of [[1.2, 0.07, X.blue], [1.42, 0.055, X.steel], [1.62, 0.06, X.orange]] as [number, number, THREE.Material][]) PB[i].add(cyl(rr, rr, z1 - z0, 8), m, { x: sx * dx, y: TOP + 0.12, z: (z0 + z1) / 2, rx: H });
      for (let z = z0 + 0.3; z < z1; z += 1.2) PB[i].add(box(0.66, 0.1, 0.08), X.gun, { x: sx * 1.42, y: TOP + 0.05, z });
    }
    // access panels on the fairing
    for (let z = z0 + 0.6; z < z1 - 0.6; z += 2.1) PB[i].add(box(0.7, 0.02, 0.9, 0.005), X.grey, { x: 0, y: TOP + 0.43, z });
  }
  // EVA hatches with hazard rims and grab handles
  for (const [x, z] of [[-3.8, -6.0], [3.6, 7.4], [-4.2, 9.6]]) {
    const b = C.at(x, TOP + 0.1, z);
    b.add(cyl(0.72, 0.75, 0.05, 28), X.haz, { x, y: TOP + 0.025, z });
    b.add(cyl(0.58, 0.62, 0.14, 28), X.grey, { x, y: TOP + 0.07, z });
    b.add(cyl(0.12, 0.12, 0.08, 12), X.gun, { x, y: TOP + 0.17, z });
    b.add(tube([new V3(x - 0.3, TOP + 0.14, z + 0.2), new V3(x - 0.3, TOP + 0.3, z + 0.2), new V3(x + 0.3, TOP + 0.3, z + 0.2), new V3(x + 0.3, TOP + 0.14, z + 0.2)], 0.025, 5, false), X.haz);
  }
  // the phased-array panel (S-band) and two star trackers near the bow
  { const b = C.at(3.9, TOP + 0.2, 1.8); b.add(box(3.6, 0.14, 2.4, 0.03), X.gun, { x: 3.9, y: TOP + 0.13, z: 1.8 }); b.add(box(3.4, 0.03, 2.2), X.vent, { x: 3.9, y: TOP + 0.215, z: 1.8 }); }
  for (const sx of [-1, 1]) {
    const x = sx * 2.4, z = 12.6, b = C.at(x, TOP, z);
    b.add(box(0.5, 0.4, 0.5, 0.05), X.grey, { x, y: TOP + 0.2, z });
    b.add(cyl(0.16, 0.22, 0.4, 14), X.black, { x, y: TOP + 0.5, z: z + 0.1, rx: 0.5 });
    b.add(cyl(0.13, 0.13, 0.02, 14), X.lens, { x, y: TOP + 0.67, z: z + 0.19, rx: 0.5 });
  }
  // S-band dishes on short masts (bow shoulders) and whips
  for (const sx of [-1, 1]) {
    const x = sx * 5.2, z = 9.4, b = C.at(x, TOP, z);
    b.add(cyl(0.08, 0.1, 0.8, 8), X.steel, { x, y: TOP + 0.4, z });
    b.add(lathe([[0.02, 0], [0.3, 0.06], [0.42, 0.14], [0.44, 0.16], [0.02, 0.03]], 18), C.M.pbr('x8.dish', { lib: 'enamel_white', hd: 2, color: 0xeeeeea, rough: 0.45, side: THREE.DoubleSide, flag: OL }), { x, y: TOP + 0.85, z, rx: -0.6, rz: sx * 0.3 });
  }
  for (const [x, z, L] of [[5.6, -2.2, 2.4], [-5.6, 3.4, 2.0], [0.0, -11.0, 2.8], [5.8, -9.6, 1.6]]) { const b = C.at(x, TOP, z); b.add(cyl(0.03, 0.012, L, 5), X.steel, { x, y: TOP + L / 2, z }); b.add(cyl(0.08, 0.1, 0.1, 8), X.gun, { x, y: TOP + 0.05, z }); }
  // vents, junction boxes, conduit runs, louvres (scattered where nothing else stands)
  const free = (x: number, z: number) => !((Math.abs(x) < 1.9) || (x > 1.2 && x < 6.4 && ((z > -13 && z < -6.2) || (z > 5.2 && z < 11))) || (x < -1.2 && x > -6.4 && z > -4.8 && z < 4.4) || (x > 1.8 && x < 6 && z > 0.4 && z < 3.2) || Math.hypot(x + 3.8, z + 6) < 1.2 || Math.hypot(x - 3.6, z - 7.4) < 1.2 || Math.hypot(x + 4.2, z - 9.6) < 1.2 || z > 11.2 || z < -13.4);
  for (let k = 0; k < 90; k++) {
    const x = (rnd() - 0.5) * 12.2, z = -13.4 + rnd() * 24.6;
    if (!free(x, z)) continue;
    const b = C.at(x, TOP + 0.1, z), t = rnd(), y = TOP;
    if (t < 0.32) { const w = 0.3 + rnd() * 0.8, d = 0.3 + rnd() * 1.0, h = 0.1 + rnd() * 0.25; b.add(box(w, h, d, 0.03), rnd() < 0.5 ? X.grey : X.hull2, { x, y: y + h / 2, z }); }
    else if (t < 0.55) { b.add(box(0.8, 0.22, 0.8, 0.04), X.grey, { x, y: y + 0.11, z }); b.add(box(0.66, 0.03, 0.66), X.vent, { x, y: y + 0.23, z }); }
    else if (t < 0.7) { b.add(cyl(0.18, 0.2, 0.36, 10), X.gun, { x, y: y + 0.18, z }); b.add(cyl(0.22, 0.22, 0.05, 10), X.grey, { x, y: y + 0.38, z }); }
    else if (t < 0.85) { const L = 0.8 + rnd() * 2.2; b.add(cyl(0.05, 0.05, L, 6), rnd() < 0.5 ? X.blue : X.steel, { x, y: y + 0.09, z, rx: H }); for (const dz of [-L / 2 + 0.1, L / 2 - 0.1]) b.add(box(0.14, 0.12, 0.08), X.gun, { x, y: y + 0.06, z: z + dz }); }
    else { b.add(box(0.5, 0.06, 0.9, 0.01), X.black, { x, y: y + 0.03, z }); }
  }
  // handrails along both roof edges (yellow, on posts)
  for (const sx of [-1, 1]) for (let i = 0; i < PB.length - 1; i++) {
    const z0 = Math.max(ROOF_CUTS[i] + 0.5, -13.3), z1 = ROOF_CUTS[i + 1] - 0.4;
    if (z1 - z0 < 0.6) continue;
    PB[i].add(cyl(0.022, 0.022, z1 - z0, 6), X.haz, { x: sx * 6.35, y: TOP + 0.17, z: (z0 + z1) / 2, rx: H });
    for (let z = z0; z <= z1 + 1e-3; z += 1.1) PB[i].add(box(0.04, 0.17, 0.04), X.steel, { x: sx * 6.35, y: TOP + 0.085, z });
  }
  // strobes and beacons on the roof
  C.lamps.push({ grp: 3, pos: new V3(0, TOP + 0.55, 2.0), col: 0xfff4e0, mode: 1, ph: 0.5 }, { grp: 0, pos: new V3(0, TOP + 0.55, -12.6), col: 0xffa030, mode: 3, ph: 0.3 }, { grp: 5, pos: new V3(0, hullAt(18.6).top + 0.12, 18.6), col: 0xff2a1a, mode: 2, ph: 0.2 });
}

// ------------------------------------------------------------------ hull detail (full detail only)
/**
 * What makes the long flanks read as built hardware at the title's distance: raised stringers and dark recessed seams,
 * a conduit run (three pipes on brackets) and a cable tray with equipment boxes along each lower shoulder, blade and
 * whip antenna clusters near the keel, junction boxes along the upper flank, conduits and boxes on the upper shoulders,
 * hazard chevrons and CAUTION plates by the thrusters, soot blown along the hull from every RCS quad, panel numbers
 * and service stencils everywhere a technician would look.
 */
function detail(C: Ctx) {
  const { X, rnd } = C;
  const low = arcs(hullAt(0)).lowS, roof = arcs(hullAt(0)).roof;
  const soot = matTex('hd_soot', { hd: 2 }), caution = matTex('q_caution_sign', { hd: 2 });
  const T = (s: string) => labelTex(s, { size: 40, fg: 0x23262a });
  const runs = (z0: number, z1: number, blocked: [number, number][]) => {
    const out: [number, number][] = []; let a = z0;
    for (const [b0, b1] of [...blocked].sort((p, q) => p[0] - q[0])) { if (b1 <= a || b0 >= z1) continue; if (b0 - a > 0.4) out.push([a, b0]); a = Math.max(a, b1); }
    if (z1 - a > 0.4) out.push([a, z1]);
    return out;
  };
  // a run on the roof plates is cut at every plate seam (each length lifts with its own plate)
  const split = (z0: number, z1: number, plates: boolean): [number, number][] => {
    if (!plates) return [[z0, z1]];
    const cs = [z0, ...ROOF_CUTS.filter((c) => c > z0 + 0.2 && c < z1 - 0.2), z1];
    return cs.slice(0, -1).map((c, i) => [c + (i ? 0.08 : 0), cs[i + 1] - 0.08]);
  };
  const facet = (pts: PP[], i: number, sx: number, t: number, off: number, cx: number, cy: number) => {
    const a = pts[i], b = pts[i + 1];
    let ux = b.y - a.y, uy = -(b.x - a.x); const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
    if ((a.x - cx) * ux + (a.y - cy) * uy < 0) { ux = -ux; uy = -uy; }
    return { x: sx * (a.x + (b.x - a.x) * t + ux * off), y: a.y + (b.y - a.y) * t + uy * off, rz: -Math.atan2(sx * ux, uy), nx: sx * ux, ny: uy, w: l };
  };
  const rcsZ: [number, number][] = [[-14.0, -12.2], [9.5, 11.3]];
  let pn = 100;
  for (const sx of [-1, 1]) {
    const flat = sx * HW, plates = sx < 0;
    // stringers on the flank, broken by the hangar, the docking port and its target, the roundel
    const blk: [number, number][] = sx > 0 ? [[-11.05, -8.95], [-5.2, -1.6]] : [[-13.8, -6.9]];
    for (const y of [1.6, 2.56]) for (const [a, b] of runs(-13.5, 11.3, blk)) for (const [p, q] of split(a, b, plates && y > CUT_H)) C.at(flat, y, (p + q) / 2).add(box(0.07, 0.05, q - p, 0.01), X.grey, { x: sx * (HW + 0.035), y, z: (p + q) / 2 });
    for (const y of [-0.79, 3.37]) for (const [p, q] of split(-13.6, 11.5, plates && y > CUT_H)) C.at(flat, y, (p + q) / 2).add(box(0.014, 0.05, q - p), X.black, { x: sx * (HW + 0.007), y, z: (p + q) / 2 });
    // the lower shoulder: three conduits on brackets (upper facet), a cable tray with equipment boxes (middle facet)
    const LC = [HW - CB, BOT + CB] as const;
    for (const [a, b] of runs(-13.6, 11.4, [])) {
      for (const [t, r, m] of [[0.25, 0.07, X.blue], [0.5, 0.055, X.steel], [0.75, 0.065, X.orange]] as [number, number, THREE.Material][]) {
        const f = facet(low, 2, sx, t, r + 0.06, LC[0], LC[1]);
        C.B.add(cyl(r, r, b - a, 8), m, { x: f.x, y: f.y, z: (a + b) / 2, rx: H });
      }
      for (let z = a + 0.4; z < b; z += 1.5) { const f = facet(low, 2, sx, 0.5, 0.04, LC[0], LC[1]); C.B.add(box(f.w * 0.9, 0.08, 0.1), X.gun, { x: f.x, y: f.y, z, rz: f.rz }); }
    }
    for (const [a, b] of runs(-13.6, 11.4, rcsZ)) {
      const f = facet(low, 1, sx, 0.42, 0.05, LC[0], LC[1]);
      C.B.add(box(0.38, 0.1, b - a, 0.01), X.gun, { x: f.x, y: f.y, z: (a + b) / 2, rz: f.rz });
      for (const t of [0.35, 0.42, 0.49]) { const g = facet(low, 1, sx, t, 0.12, LC[0], LC[1]); C.B.add(cyl(0.028, 0.028, b - a, 5), t === 0.42 ? X.orange : X.black, { x: g.x, y: g.y, z: (a + b) / 2, rx: H }); }
      for (let z = a + 0.8 + rnd() * 1.2; z < b - 0.6; z += 2.2 + rnd() * 2.2) {
        const e = facet(low, 1, sx, 0.8, 0.16, LC[0], LC[1]), w = 0.4 + rnd() * 0.35, d = 0.5 + rnd() * 0.7;
        C.B.add(box(w, 0.3, d, 0.03), rnd() < 0.5 ? X.hull2 : X.grey, { x: e.x, y: e.y, z, rz: e.rz });
        C.B.add(box(w - 0.1, 0.02, d - 0.12), X.black, { x: e.x + e.nx * 0.16, y: e.y + e.ny * 0.16, z, rz: e.rz });
      }
    }
    // antenna clusters near the keel: blades, a whip, a puck
    for (const z of [-9.2, -2.6, 4.8]) {
      const f = facet(low, 0, sx, 0.5, 0.0, LC[0], LC[1]);
      for (const dz of [-0.35, 0.35]) C.B.add(box(0.03, 0.42, 0.5, 0.01), X.dgrey, { x: f.x + f.nx * 0.2, y: f.y + f.ny * 0.2, z: z + dz, rz: f.rz });
      C.B.add(cyl(0.016, 0.01, 1.3, 5), X.steel, { x: f.x + f.nx * 0.65, y: f.y + f.ny * 0.65, z: z + 0.9, rz: f.rz });
      C.B.add(cyl(0.16, 0.18, 0.1, 14), X.hull2, { x: f.x + f.nx * 0.05, y: f.y + f.ny * 0.05, z: z - 0.9, rz: f.rz });
    }
    // junction boxes on the upper flank, conduits and boxes on the upper shoulder (these ride the plates to port)
    for (let z = -13.0 + rnd(); z < 10.8; z += 1.8 + rnd() * 1.6) {
      if ((sx > 0 && ((z > -11.4 && z < -8.6) || (z > -5.4 && z < -1.4))) || (sx < 0 && z > -13.9 && z < -6.8)) continue;
      const b = C.at(flat, 3.0, z), w = 0.3 + rnd() * 0.3;
      b.add(box(0.14, 0.3, w, 0.02), rnd() < 0.5 ? X.grey : X.hull2, { x: sx * (HW + 0.07), y: 3.02, z });
      if (rnd() < 0.5) b.add(cyl(0.025, 0.025, 0.5, 5), X.black, { x: sx * (HW + 0.06), y: 2.62, z: z + w / 2 - 0.05 });
    }
    const UC = [HW - CT, TOP - CT] as const, ri = sx > 0 ? 1 : 1;
    for (const [a, b] of runs(-13.4, 11.2, rcsZ)) for (const [p, q] of split(a, b, true)) {
      const f = facet(roof, ri + 1, sx, 0.5, 0.07, UC[0], UC[1]), pb = C.at(sx * 6, TOP, (p + q) / 2);
      pb.add(cyl(0.05, 0.05, q - p, 6), X.steel, { x: f.x, y: f.y, z: (p + q) / 2, rx: H });
      const g = facet(roof, ri + 1, sx, 0.25, 0.06, UC[0], UC[1]);
      pb.add(cyl(0.04, 0.04, q - p, 6), X.blue, { x: g.x, y: g.y, z: (p + q) / 2, rx: H });
      for (let z = p + 0.5 + rnd(); z < q - 0.4; z += 1.6 + rnd() * 2) { const e = facet(roof, ri + 1, sx, 0.78, 0.12, UC[0], UC[1]); pb.add(box(0.36, 0.22, 0.5 + rnd() * 0.5, 0.03), rnd() < 0.5 ? X.grey : X.hull2, { x: e.x, y: e.y, z, rz: e.rz }); }
    }
    // thrusters: chevrons and CAUTION plates beside each hull quad, soot blown fore and aft along the shoulder
    for (const [z, top] of [[10.4, true], [10.4, false], [-13.1, true], [-13.1, false]] as [number, boolean][]) {
      const f = top ? facet(roof, ri + 1, sx, 0.5, 0.012, UC[0], UC[1]) : facet(low, 1, sx, 0.5, 0.012, LC[0], LC[1]);
      const n = new V3(f.nx, f.ny, 0).normalize(), xa = new V3(0, 0, 1);
      const pl = top ? C.plateOf(z) : -1, b = top ? C.PB[pl] : C.B;
      for (const dz of [-0.75, 0.75]) b.add(box(0.7, 0.025, 0.12), X.haz, { x: f.x, y: f.y, z: z + dz, rz: f.rz });
      for (const dz of [-1, 1]) { const yv = new V3(0, 0, -dz), xv = new V3().crossVectors(yv, n); C.decals.push({ tex: soot, w: 0.7, h: 2.2, p: {}, plate: pl, m: new THREE.Matrix4().makeBasis(xv, yv, n).setPosition(f.x + n.x * 0.01, f.y + n.y * 0.01, z + dz * 1.55) }); }
      const c2 = top ? facet(roof, ri, sx, 0.5, 0.02, UC[0], UC[1]) : facet(low, 2, sx, 0.5, 0.17, LC[0], LC[1]);
      const n2 = new V3(c2.nx, c2.ny, 0).normalize(), ya2 = new V3().crossVectors(n2, xa);
      C.decals.push({ tex: caution, w: 0.8, h: 0.27, p: {}, plate: pl, m: new THREE.Matrix4().makeBasis(xa, ya2, n2).setPosition(c2.x + n2.x * 0.01, c2.y + n2.y * 0.01, z + 1.4) });
    }
    // panel numbers and service stencils on the doublers
    for (let z = -12.6; z < 11; z += 2.3) {
      if (!(sx > 0 && z > -5.4 && z < -1.4)) { const y = 3.24, pl = plates ? C.plateOf(z) : -1; C.decals.push({ tex: T('P-' + (pn++)), w: 0.42, p: { x: sx * (HW + 0.09), y, z: z + 0.3, ry: sx * H }, plate: pl }); }
    }
    for (const [s2, z, y] of [['N2 PURGE', -12.2, -0.62], ['LIFT POINT', 10.6, -0.62], ['DRAIN', -7.2, 1.25], ['EVA', 2.4, 1.25], ['HANDHOLD', 8.6, 1.85]] as [string, number, number][]) {
      if (sx < 0 && z < -6.8 && z > -13.9) continue;
      if (sx > 0 && z > -11.2 && z < -8.8) continue;
      C.decals.push({ tex: T(s2), w: 0.5 + s2.length * 0.07, p: { x: sx * (HW + 0.09), y, z, ry: sx * H }, plate: sx < 0 && y > CUT_H ? C.plateOf(z) : -1 });
    }
  }
}

// ------------------------------------------------------------------ the keel: pod bay, drop hatch, cargo, radome
function keel(C: Ctx, hi: boolean) {
  const { B, X, M, bin } = C;
  // ---- POD BAY 2: a lined well (lit), clamshell doors hanging open, the capsule pod lowered on its cradle arms
  {
    const b = BAY, xc = (b.x0 + b.x1) / 2, zc = (b.z0 + b.z1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0, top = -0.45, depth = BOT - top;
    const wellM = M.pbr('x8.well', { lib: 'deck_plate', hd: 2, color: 0x9a9e9a, rough: 0.6, metal: 0.4, side: THREE.BackSide, env: null, flag: OL });
    B.add(boxUV(new THREE.BoxGeometry(w, -depth, d), 1), wellM, { x: xc, y: (BOT + top) / 2, z: zc });
    // the well's ribs and a ring of work lights round its ceiling
    for (let k = 0; k < 4; k++) B.add(box(w - 0.1, 0.12, 0.1), X.gun, { x: xc, y: top - 0.3 - k * 0.55, z: b.z0 + 0.06 });
    for (const dz of [-1.2, 0, 1.2]) C.wins[0].add(box(0.5, 0.04, 0.16), C.winM, { x: xc, y: top - 0.03, z: zc + dz }, new THREE.Color(0xfff0d0).multiplyScalar(1.6));
    // the opening's lip with hazard stripes
    for (const [x, z, sx, sz] of [[xc, b.z0, w + 0.3, 0.16], [xc, b.z1, w + 0.3, 0.16], [b.x0, zc, 0.16, d], [b.x1, zc, 0.16, d]] as [number, number, number, number][]) B.add(box(sx, 0.08, sz), X.haz, { x, y: BOT - 0.04, z });
    // doors: hinged along the long edges, swung down
    for (const [hx, side] of [[b.x0, -1], [b.x1, 1]] as [number, number][]) {
      B.push({ x: hx, y: BOT - 0.05, z: zc, rz: side * 1.62 });
      B.add(box(w / 2 - 0.04, 0.14, d - 0.1, 0.03), X.keel, { x: -side * (w / 4), y: -0.02 });
      B.add(box(w / 2 - 0.3, 0.05, d - 0.5, 0.01), X.grey, { x: -side * (w / 4), y: 0.08 });
      for (const dz of [-d / 2 + 0.3, d / 2 - 0.3]) B.add(cyl(0.08, 0.08, 0.3, 10), X.gun, { x: 0, y: 0, z: dz, rx: H });
      B.add(box(0.12, 0.06, d - 0.3), X.haz, { x: -side * (w / 2 - 0.08), y: -0.1 });
      B.pop();
    }
    // the cradle: two A-frame arms from rails in the ceiling down to the pod's shoulder clamps, a hoist cable
    const podY = BOT - 1.25, cy = podY + 1.7;
    for (const sz of [-1, 1]) {
      const z = zc + sz * 0.62;
      for (const sx of [-1, 1]) B.add(tube([new V3(xc + sx * 1.1, top - 0.05, z), new V3(xc + sx * 0.66, cy, z)], 0.07, 6, false), X.gun);
      B.add(box(2.5, 0.16, 0.16, 0.03), X.gun, { x: xc, y: top - 0.1, z });
      B.add(box(1.5, 0.12, 0.2, 0.02), X.orange, { x: xc, y: cy, z });
    }
    B.add(cyl(0.025, 0.025, top - cy, 5), X.steel, { x: xc, y: (top + cy) / 2, z: zc });
    const pod = buildPod(bin, M); pod.set(1);
    const pm = (k: string) => M.get(k, {});
    const podMap = new Map<THREE.Material, THREE.Material>([[pm('pod.white'), X.hull], [pm('pod.orange'), X.orange], [pm('pod.dark'), X.gun], [pm('pod.shield'), X.black], [pm('pod.frame'), X.steel], [pm('pod.glass'), X.canopy], [pod.lens, X.canopy]]);
    foldInto(B, pod.root, { x: xc, y: podY, z: zc, ry: -H * 0.6 }, (m) => podMap.get(m) ?? ((m as THREE.MeshBasicMaterial).isMeshBasicMaterial ? null : m));
    C.lamps.push({ grp: -1, pos: new V3(b.x1 + 0.25, BOT - 0.1, b.z0 - 0.2), col: 0xffa030, mode: 3, ph: 0.1 }, { grp: -1, pos: new V3(b.x0 - 0.25, BOT - 0.1, b.z1 + 0.2), col: 0xffa030, mode: 3, ph: 0.6 });
    C.decals.push({ tex: labelTex('POD BAY 2', { size: 48, fg: 0x1c1b18 }), w: 2.0, p: { x: xc, y: BOT - 0.03, z: b.z1 + 0.6, rx: H, ry: PI }, plate: -1 });
  }
  // ---- the drop hatch under the workshop (closed): a raised frame, two leaves, hazard border
  {
    const xc = -4.3, zc = -10.4, w = 2.2, d = 2.8;
    B.add(box(w + 0.4, 0.1, d + 0.4, 0.02), X.haz, { x: xc, y: BOT - 0.05, z: zc });
    for (const s of [-1, 1]) B.add(box(w / 2 - 0.04, 0.12, d, 0.03), X.grey, { x: xc + s * (w / 4), y: BOT - 0.1, z: zc });
    for (let k = -1; k <= 1; k++) B.add(box(w - 0.2, 0.04, 0.1), X.gun, { x: xc, y: BOT - 0.17, z: zc + k * 0.9 });
    C.decals.push({ tex: labelTex('DROP 1', { size: 48, fg: 0x1c1b18 }), w: 1.4, p: { x: xc, y: BOT - 0.17, z: zc + 1.85, rx: H, ry: PI }, plate: -1 });
  }
  // ---- the cargo rack (starboard keel, forward): six containers strapped to a frame
  {
    const xs = [1.6, 3.85], zs = [3.4, 6.0, 8.6], cw = 2.0, ch = 1.15, cd = 2.4, y0 = BOT - 0.32;
    const tints = [0xd8692a, 0x3a5f8e, 0xb8bcbc, 0xe8e4d8, 0x6e7a5a, 0xd8692a];
    for (const z of [2.0, 10.0]) B.add(box(5.2, 0.24, 0.24, 0.03), X.gun, { x: 2.7, y: BOT - 0.16, z });
    for (const x of xs) B.add(box(0.18, 0.28, 8.6, 0.03), X.gun, { x, y: BOT - 0.17, z: 6.0 });
    let i = 0;
    for (const x of xs) for (const z of zs) {
      const yc = y0 - ch / 2;
      B.add(box(cw, ch, cd, 0.05), X.box, { x, y: yc, z }, tints[i++ % tints.length]);
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add(box(0.16, ch + 0.04, 0.16, 0.02), X.gun, { x: x + dx * (cw / 2 - 0.06), y: yc, z: z + dz * (cd / 2 - 0.06) });
      for (const dz of [-0.55, 0.55]) B.add(box(cw + 0.06, 0.04, 0.12), X.black, { x, y: yc - ch / 2 - 0.02, z: z + dz });
      if (hi) for (const dz of [-0.55, 0.55]) for (const sx of [-1, 1]) B.add(box(0.03, ch, 0.12), X.black, { x: x + sx * (cw / 2 + 0.02), y: yc, z: z + dz });
    }
    if (hi) { const T = (s: string) => labelTex(s, { size: 40, fg: 0x1c1b18 }); for (const [s, x, z] of [['C-114', 1.6, 3.4], ['C-071', 3.85, 6.0], ['C-203', 1.6, 8.6]] as [string, number, number][]) C.decals.push({ tex: T(s), w: 0.9, p: { x: x + 1.01, y: y0 - ch / 2, z, ry: H }, plate: -1 }); }
  }
  // ---- radome, utility trays, keel conduits, antennas
  B.add(lathe([[0, -0.8], [0.35, -0.76], [0.7, -0.62], [0.95, -0.35], [1.0, 0], [0, 0]], 24), X.hull2, { x: -2.6, y: BOT, z: 7.2 });
  B.add(cyl(1.05, 1.05, 0.08, 24), X.gun, { x: -2.6, y: BOT - 0.02, z: 7.2 });
  for (const x of [-0.6, 0.6]) B.add(box(0.5, 0.16, 22.4, 0.03), X.gun, { x, y: BOT - 0.08, z: -1.4 });
  for (const [x, m] of [[-0.6, X.blue], [0.6, X.orange]] as [number, THREE.Material][]) B.add(cyl(0.08, 0.08, 22.4, 8), m, { x, y: BOT - 0.24, z: -1.4, rx: H });
  if (hi) for (let z = -12.4; z < 10; z += 1.4) for (const x of [-0.6, 0.6]) B.add(box(0.56, 0.06, 0.08), X.steel, { x, y: BOT - 0.3, z });
  for (const [x, z] of [[-4.6, -2.0], [-4.8, 3.0], [-1.6, 10.4]]) { B.add(cyl(0.03, 0.012, 1.8, 5), X.steel, { x, y: BOT - 0.9, z }); B.add(cyl(0.08, 0.1, 0.1, 8), X.gun, { x, y: BOT - 0.05, z }); }
  // equipment on the keel: junction boxes, valve panels, conduit runs, sensor pucks, gold-wrapped instrument boxes
  const busy = (x: number, z: number) => Math.abs(x) < 1.0 || (x > BAY.x0 - 0.6 && x < BAY.x1 + 0.4 && z > BAY.z0 - 0.6 && z < BAY.z1 + 1.2) ||
    (x < -2.9 && z > -12.4 && z < -8.3) || (x > 0.3 && z > 1.6 && z < 10.4) || Math.hypot(x + 2.6, z - 7.2) < 1.5 || Math.abs(x) > 5.0;
  for (let k = 0; k < (hi ? 70 : 24); k++) {
    const x = (C.rnd() - 0.5) * 10.4, z = -13.3 + C.rnd() * 24.4, t = C.rnd();
    if (busy(x, z)) continue;
    if (t < 0.45) { const w = 0.3 + C.rnd() * 1.1, d = 0.3 + C.rnd() * 1.6, h = 0.08 + C.rnd() * 0.3; B.add(box(w, h, d, 0.03), C.rnd() < 0.4 ? X.hull2 : C.rnd() < 0.6 ? X.grey : X.dgrey, { x, y: BOT - h / 2, z }); }
    else if (t < 0.6) { B.add(box(0.7, 0.3, 0.9, 0.04), X.gold, { x, y: BOT - 0.15, z }); }
    else if (t < 0.75) { const L = 1 + C.rnd() * 3; B.add(cyl(0.06, 0.06, L, 6), C.rnd() < 0.5 ? X.steel : X.orange, { x, y: BOT - 0.1, z, rx: H }); for (const dz of [-L / 2 + 0.15, L / 2 - 0.15]) B.add(box(0.16, 0.1, 0.08), X.gun, { x, y: BOT - 0.05, z: z + dz }); }
    else if (t < 0.88) { B.add(cyl(0.22, 0.26, 0.14, 14), X.grey, { x, y: BOT - 0.07, z }); B.add(cyl(0.12, 0.12, 0.04, 12), X.lens, { x, y: BOT - 0.15, z }); }
    else { B.add(box(0.9, 0.05, 0.6, 0.01), X.vent, { x, y: BOT - 0.025, z }); }
  }
  C.lamps.push({ grp: -1, pos: new V3(0, BOT - 0.4, -6.0), col: 0xfff4e0, mode: 1, ph: 0.25 }, { grp: -1, pos: new V3(0, BOT - 0.42, 1.2), col: 0xff2a1a, mode: 2, ph: 0.7 });
}

// ------------------------------------------------------------------ the spine aft: tunnel, shield, truss, tanks, radiators, drive
function spine(C: Ctx, hi: boolean) {
  const { B, X, M, root } = C;
  const zS = -15;
  // the stern bulkhead's structure: a frame, the tunnel's collar, equipment boxes, an access hatch
  for (const x of [-4.2, 4.2]) B.add(box(0.3, 4.6, 0.3, 0.04), X.gun, { x, y: 0.4, z: zS - 0.15 });
  B.add(box(10.4, 0.3, 0.3, 0.04), X.gun, { x: 0, y: -1.2, z: zS - 0.15 });
  for (const [x, y, w, h] of [[-5.2, -0.6, 1.4, 1.6], [5.1, -0.4, 1.6, 1.2], [-2.6, -1.7, 1.2, 0.6], [2.8, 2.2, 1.2, 0.9]]) { B.add(box(w, h, 0.5, 0.05), X.hull2, { x, y, z: zS - 0.27 }); B.add(box(w - 0.3, 0.05, 0.05), X.black, { x, y: y + h / 2 - 0.15, z: zS - 0.53 }); }
  // the pressurised tunnel through the ring's hub to the service module
  B.add(cyl(1.55, 1.55, 2.4, 28), X.mli, { x: 0, y: AY, z: zS - 1.2, rx: H });
  for (const z of [zS - 0.15, zS - 1.2, zS - 2.25]) B.add(cyl(1.62, 1.62, 0.16, 28), X.grey, { x: 0, y: AY, z, rx: H });
  // conduits from the hull into the spine (coolant red, water blue, power grey) on brackets
  const lines: [number, number, THREE.Material][] = [[0.55, 0.12, X.orange], [2.6, 0.12, X.blue], [3.7, 0.1, X.steel], [5.75, 0.1, X.steel]];
  for (const [a, rr, m] of lines) {
    const r0 = 1.82, x = Math.cos(a) * r0, y = AY + Math.sin(a) * r0;
    B.add(tube([new V3(x * 1.8, y + (y - AY) * 0.4, zS), new V3(x * 1.1, AY + (y - AY) * 1.1, zS - 0.6), new V3(x, y, zS - 1.4), new V3(x, y, -21.0)], rr, 8, true), m);
    for (let z = zS - 1.0; z > -20.8; z -= 1.2) B.add(box(0.26, 0.26, 0.1), X.gun, { x, y, z });
  }
  // the ring's bearing collars (static) and the shadow shield
  for (const z of [RING.z + RING.W / 2 + 0.75, RING.z - RING.W / 2 - 0.25]) { B.add(cyl(2.3, 2.3, 0.38, 32), X.gun, { x: 0, y: AY, z, rx: H }); if (hi) for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2; C.bolts.add({ x: Math.cos(a) * 2.12, y: AY + Math.sin(a) * 2.12, z: z + 0.2, rx: H }); } }
  const zSh = RING.z - RING.W / 2 - 0.5;
  B.add(lathe([[2.0, -0.95], [2.3, -0.95], [4.15, -0.75], [4.1, -0.45], [2.3, 0]], 40), X.grey, { x: 0, y: AY, z: zSh, rx: H });
  B.add(cyl(4.2, 4.2, 0.1, 40), X.orange, { x: 0, y: AY, z: zSh - 0.5, rx: H });
  // the service truss: four longerons, square battens, X-bracing on every face
  const z0 = zSh - 0.95, z1 = z0 - 3.9, s = 2.2;
  const corners = [[-s, -s], [s, -s], [s, s], [-s, s]].map(([x, y]) => [x, AY + y]);
  for (const [x, y] of corners) B.add(box(0.2, 0.2, z0 - z1, 0.03), X.carbon, { x, y, z: (z0 + z1) / 2 });
  const bays = 3, bz = (z0 - z1) / bays;
  for (let k = 0; k <= bays; k++) {
    const z = z0 - k * bz;
    for (let i = 0; i < 4; i++) { const [ax, ay] = corners[i], [bx, by] = corners[(i + 1) % 4]; B.add(tube([new V3(ax, ay, z), new V3(bx, by, z)], 0.07, 6, false), X.carbon); }
    if (k < bays) for (let i = 0; i < 4; i++) { const [ax, ay] = corners[i], [bx, by] = corners[(i + 1) % 4]; B.add(tube([new V3(ax, ay, z), new V3(bx, by, z - bz)], 0.045, 5, false), X.steel); B.add(tube([new V3(bx, by, z), new V3(ax, ay, z - bz)], 0.045, 5, false), X.steel); }
  }
  // the reactor in the truss: gold-wrapped, ribbed, its coolant loops out to the radiator headers
  B.add(cyl(1.3, 1.3, 3.2, 32), X.gold, { x: 0, y: AY, z: (z0 + z1) / 2, rx: H });
  for (let k = 0; k < 5; k++) B.add(cyl(1.36, 1.36, 0.1, 32), X.gun, { x: 0, y: AY, z: z0 - 0.35 - k * 0.8, rx: H });
  for (const e of [-1, 1]) B.add(new THREE.SphereGeometry(1.3, 24, 10, 0, PI * 2, 0, H), X.gold, { x: 0, y: AY, z: (z0 + z1) / 2 + e * 1.6, rx: e * H });
  // four propellant tanks in the + positions: white MLI, orange straps, saddles to the truss
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const R0 = 0.95, L = 1.7, rad = s + R0 + 0.15, x = dx * rad, y = AY + dy * rad, zc = (z0 + z1) / 2;
    B.add(cyl(R0, R0, L, 24), X.mli, { x, y, z: zc, rx: H });
    for (const e of [-1, 1]) B.add(new THREE.SphereGeometry(R0, 24, 10, 0, PI * 2, 0, H), X.hull2, { x, y, z: zc + e * L / 2, rx: e * H });
    for (const dz of [-0.55, 0.55]) {
      B.add(cyl(R0 + 0.03, R0 + 0.03, 0.14, 24), X.orange, { x, y, z: zc + dz, rx: H });
      B.add(box(dx ? 0.36 : 0.6, dy ? 0.36 : 0.6, 0.16, 0.02), X.gun, { x: x - dx * (R0 + 0.12), y: y - dy * (R0 + 0.12), z: zc + dz });
    }
    B.add(tube([new V3(x - dx * 0.5, y - dy * 0.5, zc - L / 2 - 0.8), new V3(x - dx * 0.9, y - dy * 0.9, zc - L / 2 - 1.3), new V3(dx * 1.0, AY + dy * 1.0, z1 - 0.4)], 0.07, 6, true), X.steel);
  }
  // ---- the radiator wings, X configuration: tube-ribbed panels, frames, coolant headers, the glow fading from the hot root
  const hot = C.winM, hotC = new THREE.Color(0xff5a24).multiplyScalar(0.6);
  const rz0 = z0 - 0.2, rz1 = rz0 - 5.4, rr0 = s * Math.SQRT2 + 0.05, rr1 = rr0 + 6.6;
  for (let w = 0; w < 4; w++) {
    const a = PI / 4 + w * H;
    B.push({ x: 0, y: AY, z: 0, rz: a - H });
    // (local +y = the wing's radial direction, local x = its face normal)
    const zc = (rz0 + rz1) / 2, Lz = rz0 - rz1;
    B.add(box(0.05, rr1 - rr0 - 0.1, Lz - 0.2, 0.01), X.rad, { x: 0, y: (rr0 + rr1) / 2, z: zc });
    for (let j = 0; j < 22; j++) for (const sx of [-1, 1]) B.add(box(0.025, rr1 - rr0 - 0.3, 0.035), X.mach, { x: sx * 0.035, y: (rr0 + rr1) / 2 + 0.05, z: rz1 + 0.25 + j * (Lz - 0.5) / 21 });
    B.add(cyl(0.06, 0.06, Lz - 0.1, 6), X.steel, { x: 0, y: rr1 - 0.02, z: zc, rx: H });
    for (const z of [rz0 - 0.05, rz1 + 0.05]) B.add(box(0.1, rr1 - rr0, 0.1, 0.02), X.grey, { x: 0, y: (rr0 + rr1) / 2, z });
    B.add(cyl(0.16, 0.16, Lz + 0.2, 10), X.steel, { x: 0, y: rr0 - 0.05, z: zc, rx: H });
    for (const sx of [-1, 1]) for (const [dy, k, hh] of [[0.25, 1, 0.35], [0.75, 0.45, 0.5], [1.4, 0.18, 0.7]] as [number, number, number][]) { C.wins[0].push(B.M); C.wins[0].add(box(0.02, hh, Lz - 0.4), hot, { x: sx * 0.045, y: rr0 + dy, z: zc }, hotC.clone().multiplyScalar(k)); C.wins[0].pop(); }
    B.add(box(0.2, 0.25, 0.25, 0.03), X.gun, { x: 0, y: rr1 + 0.05, z: rz0 - 0.1 });
    B.pop();
    const ca = Math.cos(a), sa = Math.sin(a);
    C.lamps.push({ grp: -1, pos: new V3(ca * (rr1 + 0.25), AY + sa * (rr1 + 0.25), rz0 - 0.1), col: ca > 0 ? 0x2aff5a : 0xff2a1a, mode: 0, ph: 0 });
  }
  // ---- the thrust frame and the three main bells (gimballed, fluted, with manifolds and actuators)
  const zT = z1 - 0.3;
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + PI / 8, b = a + PI / 4, R = 2.6; B.add(tube([new V3(Math.cos(a) * R, AY + Math.sin(a) * R, zT), new V3(Math.cos(b) * R, AY + Math.sin(b) * R, zT)], 0.14, 6, false), X.gun); }
  B.add(cyl(2.5, 2.5, 0.35, 8), X.soot, { x: 0, y: AY, z: zT + 0.1, rx: H, ry: PI / 8 });
  const bellProf: [number, number][] = [[1.25, -3.3], [1.2, -3.0], [1.06, -2.3], [0.88, -1.6], [0.66, -0.95], [0.48, -0.42], [0.38, -0.12], [0.36, 0]];
  const inProf: [number, number][] = bellProf.map(([r, y]) => [r - 0.05, y] as [number, number]).reverse();
  const throat = M.live(0xffa860, 2.4), throats = new Batch(C.bin);
  // the idle plume: a faint additive cone off each bell, fading out (visible from the side, so the drive reads as live)
  const plume = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  gbuf(plume, 0); C.bin.m(plume);
  const plumes = new Batch(C.bin);
  const plumeGeo = () => {
    const g = new THREE.CylinderGeometry(1.1, 1.9, 5, 32, 8, true), p = g.attributes.position as THREE.BufferAttribute, c = new Float32Array(p.count * 3), hot = new THREE.Color(0xffc890), cool = new THREE.Color(0x6a7aff);
    for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i) / 5, k = Math.pow(1 - t, 3) * 0.1, q = hot.clone().lerp(cool, t * 0.8).multiplyScalar(k); c[i * 3] = q.r; c[i * 3 + 1] = q.g; c[i * 3 + 2] = q.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  };
  const bells: [number, number][] = [[0, AY + 1.78], [-1.54, AY - 0.89], [1.54, AY - 0.89]];
  for (const [bx, by] of bells) {
    const zb = zT - 0.6;
    B.add(fluted(bellProf, 64, 48, 0.012), X.bell, { x: bx, y: by, z: zb, rx: H });
    B.add(new THREE.LatheGeometry(inProf.map(([r, y]) => new THREE.Vector2(r, y)), 40), X.bellIn, { x: bx, y: by, z: zb, rx: H });
    B.add(new THREE.TorusGeometry(1.24, 0.06, 6, 40), X.mach, { x: bx, y: by, z: zb - 3.22 });
    B.add(new THREE.TorusGeometry(0.98, 0.05, 6, 36), X.steel, { x: bx, y: by, z: zb - 2.0 });
    B.add(new THREE.TorusGeometry(0.52, 0.09, 8, 28), X.mach, { x: bx, y: by, z: zb - 0.35 });
    B.add(cyl(0.42, 0.5, 0.55, 20), X.gun, { x: bx, y: by, z: zb + 0.25, rx: H });
    // turbopump and feed lines, two gimbal actuators
    const ox = bx === 0 ? 0.7 : -Math.sign(bx) * 0.7;
    B.add(cyl(0.2, 0.2, 0.6, 12), X.mach, { x: bx + ox, y: by + 0.3, z: zb - 0.1, rx: H });
    B.add(tube([new V3(bx + ox, by + 0.3, zb + 0.2), new V3(bx + ox * 0.6, by + 0.5, zT), new V3(bx * 0.4, AY + (by - AY) * 0.4, z1 + 0.2)], 0.07, 6, true), X.steel);
    for (const s2 of [-1, 1]) { const ax = bx + s2 * 0.6, ay = by + (s2 > 0 ? 0.4 : -0.4); B.add(tube([new V3(ax * 1.3, AY + (ay - AY) * 1.3, zT), new V3(ax, ay, zb - 0.9)], 0.06, 6, false), X.steel); B.add(cyl(0.09, 0.09, 0.5, 8), X.gun, { x: ax * 1.15, y: AY + (ay - AY) * 1.15, z: zT - 0.4, rx: H }); }
    throats.add(new THREE.CircleGeometry(0.34, 24), throat, { x: bx, y: by, z: zb - 0.05, ry: PI });
    if (hi) plumes.add(plumeGeo(), plume, { x: bx, y: by, z: zb - 3.3 - 2.5, rx: H });
  }
  // RCS quads on the thrust frame's corners
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const x = dx * 2.0, y = AY + dy * 2.0, a = -Math.atan2(dx, dy);
    B.push({ x, y, z: zT + 0.4, rz: a });
    B.add(box(0.6, 0.36, 0.6, 0.06), X.grey, { y: 0.15 });
    for (const [px, py, pz, rx, rz] of [[0, 0.42, 0, 0, 0], [0, 0.18, 0.4, H, 0], [0.4, 0.18, 0, 0, -H], [-0.4, 0.18, 0, 0, H]] as [number, number, number, number, number][]) B.add(cyl(0.13, 0.06, 0.18, 10, true), X.bell, { x: px, y: py, z: pz, rx, rz });
    B.pop();
  }
  C.lamps.push({ grp: -1, pos: new V3(0, AY + 2.9, zT + 0.2), col: 0xfff4e0, mode: 1, ph: 0.75 }, { grp: -1, pos: new V3(0, AY - 2.9, zT + 0.2), col: 0xfff4e0, mode: 1, ph: 0.25 });
  // ---- the high-gain antenna on its mast over the tunnel (two-axis gimbal, quadripod feed)
  const mz = zS - 1.0, mTop = 6.4;
  B.add(cyl(0.16, 0.22, mTop - (AY + 1.5), 12), X.steel, { x: 0, y: (AY + 1.5 + mTop) / 2, z: mz });
  B.add(box(0.8, 0.12, 0.8, 0.03), X.gun, { x: 0, y: AY + 1.56, z: mz });
  for (const a of [0, 2.1, 4.2]) B.add(tube([new V3(Math.cos(a) * 0.7, AY + 1.55, mz + Math.sin(a) * 0.7), new V3(0, AY + 3.4, mz)], 0.035, 5, false), X.steel);
  const dish = new THREE.Group(); dish.position.set(0, mTop, mz); root.add(dish);
  const dishTilt = new THREE.Group(); dishTilt.position.y = 0.45; dish.add(dishTilt);
  {
    const db = C.mk();
    db.add(cyl(0.3, 0.34, 0.35, 16), X.gun, { y: 0.1 });
    for (const sx of [-1, 1]) db.add(box(0.1, 0.7, 0.3, 0.02), X.gun, { x: sx * 0.42, y: 0.4 });
    db.flush(dish, 'hga-base');
    const dt = C.mk();
    dt.add(lathe([[0.06, 0], [0.6, 0.06], [1.1, 0.2], [1.45, 0.36], [1.5, 0.39], [1.42, 0.36], [1.04, 0.18], [0.56, 0.04], [0.06, -0.02]], 40), M.pbr('x8.hga', { lib: 'enamel_white', hd: 2, color: 0xf0eee6, rough: 0.42, metal: 0.05, side: THREE.DoubleSide, env: C.X.hull.envMap, flag: OL }), { rx: H, z: 0.2 });
    dt.add(cyl(0.18, 0.18, 0.3, 12), X.gun, { rx: H, z: 0.05 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + PI / 4; dt.add(tube([new V3(Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0.42), new V3(0, 0, 1.45)], 0.02, 4, false), X.steel); }
    dt.add(cyl(0.1, 0.16, 0.3, 12), X.gold, { rx: H, z: 1.5 });
    dt.add(cyl(0.12, 0.12, 0.6, 10), X.gun, { rz: H, z: -0.1 });
    dt.flush(dishTilt, 'hga');
  }
  throats.shadows = false; throats.flush(root, 'throats');
  plumes.shadows = false; const pm = plumes.flush(root, 'plumes'); pm.forEach((m) => { m.renderOrder = 3; });
  return { dish, dishTilt, throat, plume };
}

// ------------------------------------------------------------------ the hab ring (rotates)
/**
 * Twenty-four slim pressurised modules on bellows joints, a lattice keel truss round the inner face (two rails, cross
 * bracing), four thin elevator shafts and eight tension cables to the hub drum like a wheel's spokes; small framed
 * windows (two each side per module), an MLI blanket on the outer face, handrails, beacons.
 */
function hab(C: Ctx, hi: boolean) {
  const { X, bin } = C;
  const g = new THREE.Group(); g.name = 'ring'; g.position.set(0, AY, RING.z); C.root.add(g);
  const b = C.mk(), wb = new Batch(bin), col = new THREE.Color();
  const { R, H: RH, W, n } = RING, step = (PI * 2) / n, L = 2 * R * Math.sin(step / 2) - 0.42;
  const tints = [0xffd49a, 0xf2cf98, 0xe8f2f4, 0xc8f0d8, 0xffd49a, 0xffe0b0];
  const rIn = R - RH / 2, rail = rIn - 0.3;
  for (let i = 0; i < n; i++) {
    const th = i * step;
    b.push({ x: Math.cos(th) * R, y: Math.sin(th) * R, rz: th - H });
    // (local x = along the ring, local y = outward, local z = along the ship)
    const util = i % 6 === 3;
    b.add(box(L, RH, W, 0.3), util ? X.mli : X.hull, {});
    b.add(box(L - 0.5, 0.05, W - 0.6, 0.015), util ? X.mliG : X.mli, { y: RH / 2 + 0.01 });
    b.add(box(L - 0.4, 0.04, W - 0.5, 0.01), X.grey, { y: -RH / 2 - 0.01 });
    for (const sz of [-1, 1]) {
      b.add(box(L - 0.45, 0.4, 0.03, 0.008), util ? X.dgrey : X.grey, { y: -0.04, z: sz * (W / 2 + 0.01) });
      if (!util) for (const k of [-1, 1]) {
        const x = k * 0.42, lit = C.rnd() < 0.9;
        if (lit) col.setHex(tints[(i + k + 3) % tints.length]).multiplyScalar(1.15 + C.rnd() * 0.5); else col.setHex(0x0a1218);
        wb.push(b.M); wb.add(paneGeo(0.3, 0.2, 0.05, col), C.winM, { x, y: -0.04, z: sz * (W / 2 + 0.03), ry: sz > 0 ? 0 : PI }); wb.pop();
        b.add(frameGeo(0.3, 0.2, 0.05, 0.03, 0.05), X.gun, { x, y: -0.04, z: sz * (W / 2 + 0.04), ry: sz > 0 ? 0 : PI });
      }
      b.add(box(L - 0.3, 0.05, 0.04), X.orange, { y: RH / 2 - 0.2, z: sz * (W / 2 + 0.005) });
    }
    if (hi) { b.add(cyl(0.018, 0.018, L - 0.4, 5), X.haz, { y: RH / 2 + 0.12, z: 0.45, rz: H }); for (const k of [-1, 0, 1]) b.add(box(0.03, 0.12, 0.03), X.steel, { x: k * (L - 0.6) / 2, y: RH / 2 + 0.06, z: 0.45 }); }
    // struts from the keel rails to the module
    for (const sz of [-1, 1]) b.add(box(0.06, 0.32, 0.06), X.steel, { y: -RH / 2 - 0.15, z: sz * (W / 2 - 0.2) });
    b.pop();
    // the bellows joint to the next module
    const tj = th + step / 2;
    b.push({ x: Math.cos(tj) * (R - 0.05), y: Math.sin(tj) * (R - 0.05), rz: tj });
    b.add(cyl(0.48, 0.48, 0.5, 16), X.seal, {});
    for (const dy of [-0.2, 0.2]) b.add(cyl(0.56, 0.56, 0.07, 16), X.grey, { y: dy });
    b.pop();
    // keel truss cross bracing between the rails
    const p0 = new V3(Math.cos(th) * rail, Math.sin(th) * rail, -(W / 2 - 0.2)), p1 = new V3(Math.cos(th + step) * rail, Math.sin(th + step) * rail, W / 2 - 0.2);
    b.add(tube([p0, p1], 0.03, 4, false), X.steel);
    if (i % 4 === 0) C.lamps.push({ grp: C.plates.length, pos: new V3(Math.cos(th) * (R + RH / 2 + 0.12), Math.sin(th) * (R + RH / 2 + 0.12), 0), col: i % 8 === 0 ? 0xfff4e0 : 0xffa030, mode: i % 8 === 0 ? 1 : 3, ph: i / n });
  }
  // the keel rails and the cable trays round the inner face
  for (const sz of [-1, 1]) b.add(new THREE.TorusGeometry(rail, 0.05, 6, 160), X.steel, { z: sz * (W / 2 - 0.2) });
  b.add(new THREE.TorusGeometry(rIn - 0.08, 0.04, 5, 160), X.orange, { z: 0 });
  // the hub drum (rotates with the ring)
  const hubR = 1.95;
  b.add(cyl(hubR, hubR, W + 0.5, 36), X.mli, { rx: H });
  for (const dz of [-1, 0, 1]) b.add(cyl(hubR + 0.06, hubR + 0.06, 0.12, 36), X.gun, { z: dz * (W / 2 + 0.1), rx: H });
  // four elevator shafts with a service rail, eight tension cables crossing like a wheel's
  for (let k = 0; k < 4; k++) {
    const a = PI / 4 + k * H, ca = Math.cos(a), sa = Math.sin(a), r0 = hubR, r1 = rail - 0.05, rm = (r0 + r1) / 2;
    b.add(cyl(0.26, 0.26, r1 - r0, 14), X.hull2, { x: ca * rm, y: sa * rm, rz: a - H });
    for (const rr of [r0 + 0.25, rm, r1 - 0.25]) b.add(cyl(0.32, 0.32, 0.1, 14), X.gun, { x: ca * rr, y: sa * rr, rz: a - H });
    b.add(box(0.06, r1 - r0, 0.06), X.carbon, { x: ca * rm - sa * 0.45, y: sa * rm + ca * 0.45, rz: a - H });
    b.add(cyl(0.04, 0.04, r1 - r0, 5), X.orange, { x: ca * rm + sa * 0.4, y: sa * rm - ca * 0.4, rz: a - H });
  }
  for (let k = 0; k < 8; k++) {
    const a = k * (PI / 4), sz = k % 2 ? 1 : -1, ca = Math.cos(a), sa = Math.sin(a), a2 = a + 0.35 * sz;
    b.add(tube([new V3(ca * hubR, sa * hubR, sz * (W / 2 + 0.15)), new V3(Math.cos(a2) * rail, Math.sin(a2) * rail, -sz * (W / 2 - 0.2))], 0.022, 4, false), X.steel);
  }
  b.flush(g, 'ring'); wb.flush(g, 'ring-windows');
  return { g };
}

// ------------------------------------------------------------------ markings
function decals(C: Ctx) {
  const T = (s: string, size = 40, fg = 0x23262a) => labelTex(s, { size, fg });
  const D = C.decals;
  // the name and registry on both flanks, the hull number on the bow
  D.push({ tex: T(SHIP_NAME, 96, 0x22262c), w: 8.6, p: { x: HW + 0.045, y: -0.12, z: 2.4, ry: H }, plate: -1 });
  D.push({ tex: T(SHIP_NAME, 96, 0x22262c), w: 7.6, p: { x: -HW - 0.045, y: -0.12, z: 6.6, ry: -H }, plate: -1 });
  D.push({ tex: T('UNAA  RV-07', 64, 0x22262c), w: 4.0, p: { x: HW + 0.92, y: -0.3, z: -9.9, ry: H }, plate: -1 });
  D.push({ tex: T('UNAA  RV-07', 64, 0x22262c), w: 3.6, p: { x: -HW - 0.92, y: -0.3, z: -2.2, ry: -H }, plate: -1 });
  const tp = Math.atan2(hullAt(15.1).hw - hullAt(16.1).hw, 1.0);
  for (const sx of [-1, 1]) D.push({ tex: T('07', 96, 0x22262c), w: 1.5, p: { x: sx * (hullAt(15.6).hw + 0.03), y: 2.25, z: 15.6, ry: sx * (H - tp) }, plate: C.plates.length - 1 });
  // the UNAA roundel: starboard flank aft, on the roof amidships
  const roundel = cached('roundel', () => { const [c, g] = canvas(256, 256); g.fillStyle = '#e8e4d4'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.fillStyle = '#1d3b5a'; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.fill(); g.strokeStyle = '#e8e4d4'; g.lineWidth = 6; for (const k of [0.35, 0.7, 1]) { g.beginPath(); g.ellipse(128, 128, 112 * k, 112, 0, 0, 7); g.stroke(); } for (const y of [-56, 0, 56]) { const w = Math.sqrt(112 * 112 - y * y); g.beginPath(); g.moveTo(128 - w, 128 + y); g.lineTo(128 + w, 128 + y); g.stroke(); } g.fillStyle = '#d9a43a'; g.beginPath(); g.moveTo(128, 40); g.lineTo(150, 128); g.lineTo(128, 216); g.lineTo(106, 128); g.fill(); return toTex(c, { repeat: false }); });
  D.push({ tex: roundel, w: 1.9, p: { x: HW + 0.045, y: 2.35, z: -10.0, ry: H }, plate: -1 });
  D.push({ tex: roundel, w: 3.2, p: { x: -3.8, y: TOP + 0.1, z: 6.6, rx: -H }, plate: C.plateOf(6.6) });
  // stencils where a crew would need them
  for (const sx of [-1, 1]) {
    const ry = sx * H, x = sx * (HW + 0.045);
    for (const [s, z, y, w] of [['O2 FILL', -5.4, -0.45, 0.9], ['H2O', 4.6, -0.45, 0.6], ['GND', 9.6, 0.25, 0.5], ['NO STEP', 6.2, 3.0, 1.0]] as [string, number, number, number][]) {
      if (sx < 0 && z > -6 && z < 1.7 && y < 0.5) continue;
      D.push({ tex: T(s), w, p: { x, y, z, ry }, plate: sx < 0 && y > CUT_H ? C.plateOf(z) : -1 });
    }
  }
  for (const [s, x, z] of [['NO STEP', -3.0, -1.0], ['NO STEP', 3.4, -9.6], ['HATCH 3', 3.6, 8.5], ['RCS', 6.0, 10.0], ['RCS', -6.0, -12.6]] as [string, number, number][]) D.push({ tex: T(s), w: s === 'RCS' ? 0.6 : 1.1, p: { x, y: TOP + 0.1, z, rx: -H, ry: PI }, plate: C.plateOf(z) });
  D.push({ tex: T('CAUTION RADIATION', 48, 0x1c1b18), w: 3.4, p: { x: 0, y: AY + 4.17, z: RING.z - RING.W / 2 - 0.9, rx: -0.4 }, plate: -1 });
}
