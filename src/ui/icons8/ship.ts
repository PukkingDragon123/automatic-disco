// ICONS v8 · SHIP + EMPIRE MODELS: the ship's rooms and functions (meal tray, standing badge, lab flask, orders tube,
// medkit, film reel, cargo crate, medbay cross, AI core, engine gears) and the scanner, as detailed studio models.
import * as THREE from 'three';
import { M, mat } from './mats';
import { PI, TAU, put, mesh, grp, rbox, bcyl, cyl, sph, tor, lathe, extrude, roundPoly, roundRect, tube, gear, screw, bolt, rivet, rivetRow, seam, led, knurl, cable, canvasTex, decal, wrapDecal, textDecal, hazardTex, fbm3, rockGeo, type V3 } from './kit';

const pose = (g: THREE.Group, yaw: number, pitch: number, extra: Record<string, number> = {}) => { g.userData.iconPose = { yaw, pitch, fill: 0.86, ...extra }; return g; };

export function mMeal(): THREE.Group {
  const g = new THREE.Group();
  put(g, mesh(rbox(1.1, 0.12, 0.78, 0.05, 4), M.steel(1)), [0, 0.06, 0]);
  // three wells, each with its food
  const well = (x: number, z: number, w: number, d: number) => put(g, mesh(rbox(w, 0.06, d, 0.03, 3), M.dark()), [x, 0.1, z]);
  well(-0.27, -0.14, 0.46, 0.36); well(0.27, -0.14, 0.46, 0.36); well(0, 0.2, 0.98, 0.26);
  for (let i = 0; i < 14; i++) put(g, mesh(sph(0.045, 10, 8), M.flesh(0x6ab040)), [-0.42 + (i % 5) * 0.075, 0.15, -0.24 + Math.floor(i / 5) * 0.08]);
  put(g, mesh(sph(0.17, 24, 14), M.flesh(0xf0d8a0)), [0.27, 0.12, -0.14], [0, 0, 0], [1.2, 0.45, 0.9]);
  put(g, mesh(sph(0.03, 10, 8), M.flesh(0xe8c040)), [0.3, 0.2, -0.12]);
  put(g, mesh(rbox(0.9, 0.05, 0.18, 0.025), M.flesh(0xa8381c)), [0, 0.14, 0.2]);
  for (let i = 0; i < 5; i++) put(g, mesh(rbox(0.08, 0.05, 0.06, 0.02), M.flesh(0xc86030)), [-0.32 + i * 0.16, 0.17, 0.2], [0, i, 0]);
  // a spork and a foil-lidded cup
  put(g, mesh(rbox(0.6, 0.02, 0.06, 0.01), M.chrome()), [0.1, 0.2, 0.4], [0, 0.25, 0]);
  put(g, mesh(sph(0.06, 16, 10), M.chrome()), [-0.2, 0.2, 0.48], [0, 0, 0], [1.3, 0.25, 1]);
  put(g, mesh(bcyl(0.15, 0.13, 0.3, 0.02, 32), M.plastic(0xf2eee6)), [0.66, 0.15, 0.1]);
  put(g, mesh(cyl(0.155, 0.155, 0.02, 32), M.foil()), [0.66, 0.31, 0.1]);
  wrapDecal(g, textDecal('meal', 'RATION', { w: 256, h: 64, bg: '#e06a24', fg: '#fff4e0', size: 0.6 }), 0.152, 0.08, PI * 1.1, [0.66, 0.16, 0.1]);
  return pose(g, 0.5, 0.62);
}
export function mBadge(): THREE.Group {
  const g = new THREE.Group();
  // the ribbon (UNAA blue with an orange stripe), the brass bar, the shield medal with a star
  const rib = canvasTex('rib8', 128, 128, (c, w, h) => { c.fillStyle = '#1d3f7a'; c.fillRect(0, 0, w, h); c.fillStyle = '#e06a24'; c.fillRect(w * 0.4, 0, w * 0.2, h); c.fillStyle = '#f2ead8'; c.fillRect(w * 0.36, 0, w * 0.04, h); c.fillRect(w * 0.6, 0, w * 0.04, h); });
  const rs = roundPoly([[-0.3, 0.0], [0.3, 0.0], [0.3, 0.5], [-0.3, 0.5]], 0.02);
  const rm = new THREE.MeshPhysicalMaterial({ map: rib, roughness: 0.55, sheen: 0.25, sheenColor: new THREE.Color(0xffffff) });
  const rgeo = extrude(rs, 0.04, 0.01, 1); const uv = rgeo.getAttribute('uv') as THREE.BufferAttribute, pp = rgeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pp.getX(i) + 0.3) / 0.6, pp.getY(i) / 0.5);
  put(g, mesh(rgeo, rm), [0, 0.62, 0]);
  put(g, mesh(rbox(0.7, 0.1, 0.08, 0.03), M.brass()), [0, 1.14, 0]);
  for (const x of [-0.28, 0.28]) rivet(g, [x, 1.14, 0.04], 0.025, [0, 0, 0], M.brassD());
  put(g, mesh(tor(0.06, 0.02, 8, 20), M.brass()), [0, 0.6, 0.0]);
  const sh = roundPoly([[-0.4, 0.34], [0.4, 0.34], [0.4, -0.05], [0, -0.42], [-0.4, -0.05]], 0.06);
  put(g, mesh(extrude(sh, 0.08, 0.04, 4), M.brass()), [0, 0.12, 0]);
  const inner = roundPoly([[-0.32, 0.27], [0.32, 0.27], [0.32, -0.03], [0, -0.33], [-0.32, -0.03]], 0.05);
  put(g, mesh(extrude(inner, 0.04, 0.01, 2), M.enamel(0x2a5ab0)), [0, 0.12, 0.075]);
  const st: [number, number][] = []; for (let i = 0; i < 10; i++) { const t = (i / 10) * TAU + PI / 2, r = i % 2 ? 0.08 : 0.2; st.push([Math.cos(t) * r, Math.sin(t) * r]); }
  put(g, mesh(extrude(roundPoly(st, 0.01), 0.05, 0.02, 3), M.gold()), [0, 0.12, 0.12]);
  return pose(g, 0.32, 0.12);
}
export function mFlask(): THREE.Group {
  const g = new THREE.Group();
  const prof: [number, number][] = [[0, 0], [0.4, 0], [0.44, 0.04], [0.42, 0.1], [0.16, 0.66], [0.13, 0.72], [0.13, 0.98], [0.16, 1.02], [0.16, 1.04]];
  put(g, mesh(lathe(prof, 48), M.glass(0xd8f0ff, 0.28)));
  put(g, mesh(lathe([[0, 0.02], [0.39, 0.02], [0.41, 0.06], [0.39, 0.1], [0.27, 0.38], [0, 0.38]], 48), mat({ color: 0x40e070, rough: 0.1, metal: 0, emissive: 0x18a040, emissiveK: 1.2, opacity: 0.92, clear: 1 })));
  put(g, mesh(cyl(0.27, 0.27, 0.005, 48), mat({ color: 0xa0ffb0, emissive: 0x60ff90, emissiveK: 1.4, rough: 0.2 })), [0, 0.38, 0]);
  for (const [x, y, z, r] of [[0.1, 0.24, 0.15, 0.03], [-0.12, 0.18, 0.12, 0.025], [0.02, 0.32, 0.2, 0.02], [0.05, 0.48, 0.06, 0.018], [-0.03, 0.62, 0.04, 0.015]]) put(g, mesh(sph(r, 10, 8), mat({ color: 0xe0ffe8, rough: 0.1, opacity: 0.6 })), [x, y, z]);
  put(g, mesh(bcyl(0.14, 0.12, 0.16, 0.02, 24), M.rubberB()), [0, 1.06, 0]);
  for (let i = 0; i < 4; i++) put(g, mesh(rbox(0.06, 0.008, 0.01, 0.003, 1), M.matte(0xf8f8f8, 0.5)), [-0.18 + 0.02, 0.15 + i * 0.1, 0.36 - i * 0.065], [-0.5, 0.2, 0]);
  decal(g, textDecal('flask', 'Bio-3', { w: 192, h: 80, bg: '#f2ead8', fg: '#2a2420', size: 0.55, border: '#b0a890' }), 0.24, 0.1, [0.0, 0.5, 0.25], [-0.42, 0, 0]);
  return pose(g, 0.4, 0.26);
}
export function mScroll(): THREE.Group {
  const g = new THREE.Group();
  // an orders slip half unrolled from a brass-capped tube, a wax seal
  const sheet = new THREE.PlaneGeometry(0.8, 0.9, 1, 20), pos = sheet.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setZ(i, Math.sin((y + 0.45) * 2.4) * 0.05); } sheet.computeVertexNormals();
  const lines = canvasTex('orders8', 256, 288, (c, w, h) => { c.fillStyle = '#efe4c8'; c.fillRect(0, 0, w, h); c.fillStyle = '#1d3f7a'; c.fillRect(20, 20, w - 40, 26); c.fillStyle = '#3a3024'; for (let i = 0; i < 9; i++) c.fillRect(24, 70 + i * 22, (w - 48) * (0.6 + ((i * 37) % 40) / 100), 6); });
  put(g, mesh(sheet, new THREE.MeshStandardMaterial({ map: lines, roughness: 0.85, side: THREE.DoubleSide })), [0, 0.5, 0], [-0.25, 0, 0]);
  put(g, mesh(bcyl(0.1, 0.1, 0.94, 0.02, 32), M.paper()), [0, 0.06, 0.12], [0, 0, PI / 2]);
  for (const s of [-1, 1]) { put(g, mesh(bcyl(0.12, 0.12, 0.08, 0.02, 32), M.brass()), [s * 0.5, 0.06, 0.12], [0, 0, PI / 2]); put(g, mesh(sph(0.05, 12, 10), M.brass()), [s * 0.56, 0.06, 0.12]); }
  const seal = put(g, mesh(bcyl(0.12, 0.12, 0.04, 0.02, 24), M.enamel(0xa01e18)), [0.2, 0.32, 0.12], [PI / 2 - 0.25, 0, 0]);
  void seal;
  put(g, mesh(tube([[0.2, 0.28, 0.13], [0.24, 0.1, 0.2], [0.3, -0.04, 0.22]], 0.012, 12, 6), M.enamel(0xa01e18)));
  return pose(g, 0.35, 0.3);
}
export function mMedkit(): THREE.Group {
  const g = new THREE.Group(), red = M.enamel(0xd42a1a);
  put(g, mesh(rbox(1.0, 0.64, 0.46, 0.08, 4), M.plastic(0xf0ece2)), [0, 0.32, 0]);
  put(g, mesh(rbox(1.03, 0.05, 0.49, 0.02), M.gun()), [0, 0.42, 0]);
  for (const [x, z] of [[-0.5, -0.22], [0.5, -0.22], [-0.5, 0.22], [0.5, 0.22]]) for (const y of [0.04, 0.6]) put(g, mesh(rbox(0.1, 0.1, 0.1, 0.03), M.rubber()), [x * 0.96, y, z * 0.92]);
  put(g, mesh(extrude(roundRect(0.36, 0.11, 0.02), 0.03, 0.01), red), [0, 0.24, 0.24]);
  put(g, mesh(extrude(roundRect(0.11, 0.36, 0.02), 0.03, 0.01), red), [0, 0.24, 0.24]);
  for (const x of [-0.3, 0.3]) { put(g, mesh(rbox(0.1, 0.12, 0.05, 0.02), M.chrome()), [x, 0.44, 0.24]); put(g, mesh(rbox(0.05, 0.03, 0.03, 0.01), M.gun()), [x, 0.4, 0.27]); }
  const h = grp(g, [0, 0.64, 0]);
  for (const x of [-0.18, 0.18]) put(h, mesh(rbox(0.06, 0.08, 0.08, 0.02), M.gun()), [x, 0.03, 0]);
  put(h, mesh(tube([[-0.18, 0.06, 0], [-0.14, 0.16, 0], [0.14, 0.16, 0], [0.18, 0.06, 0]], 0.03, 24, 8), M.rubberB()));
  decal(g, textDecal('med', 'MED', { w: 128, h: 48, fg: '#d42a1a', size: 0.7 }), 0.16, 0.06, [0.33, 0.1, 0.232]);
  return pose(g, 0.5, 0.32);
}
export function mFilm(): THREE.Group {
  const g = new THREE.Group(), face = grp(g, [0, 0.55, 0], [0, 0, 0]);
  put(face, mesh(bcyl(0.55, 0.55, 0.04, 0.01, 64), M.anod('red')), [0, 0, -0.08], [PI / 2, 0, 0]);
  put(face, mesh(cyl(0.42, 0.42, 0.14, 64), M.matte(0x2a1c14, 0.4, 0.1)), [0, 0, 0], [PI / 2, 0, 0]);
  const holes = new THREE.Shape(); holes.absarc(0, 0, 0.53, 0, TAU, false);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, h = new THREE.Path(); h.absarc(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.1, 0, TAU, true); holes.holes.push(h); }
  const hub = new THREE.Path(); hub.absarc(0, 0, 0.05, 0, TAU, true); holes.holes.push(hub);
  put(face, mesh(extrude(holes, 0.02, 0.008, 2), M.anod('red')), [0, 0, 0.1]);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + PI / 6; rivet(face, [Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0.115], 0.018, [0, 0, 0], M.chrome()); }
  put(face, mesh(bcyl(0.09, 0.09, 0.26, 0.02, 24), M.machined()), [0, 0, 0], [PI / 2, 0, 0]);
  // the strip running off the reel
  const strip = canvasTex('strip8', 64, 256, (c, w, h) => { c.fillStyle = '#3a2418'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8c8a0'; for (let y = 6; y < h; y += 20) { c.fillRect(4, y, 7, 10); c.fillRect(w - 11, y, 7, 10); } c.fillStyle = '#8a6040'; for (let y = 4; y < h; y += 60) c.fillRect(16, y, w - 32, 50); });
  const sg = new THREE.PlaneGeometry(0.14, 0.9, 1, 16), sp = sg.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < sp.count; i++) { const y = sp.getY(i), t = (0.45 - y) / 0.9; sp.setZ(i, Math.sin(t * PI) * 0.12); sp.setX(i, sp.getX(i) + t * 0.3); } sg.computeVertexNormals();
  put(g, mesh(sg, new THREE.MeshStandardMaterial({ map: strip, roughness: 0.3, metalness: 0.2, side: THREE.DoubleSide })), [0.5, 0.2, 0.1], [0, 0, 0.5]);
  return pose(g, 0.5, 0.2);
}
export function mCrate(): THREE.Group {
  const g = new THREE.Group(), body = M.paint(0x5a6a3a, 1.2);
  put(g, mesh(rbox(1.0, 0.7, 0.7, 0.04), body), [0, 0.35, 0]);
  for (const y of [0.18, 0.52]) put(g, mesh(rbox(1.02, 0.05, 0.72, 0.015), M.paint(0x4a5830)), [0, y, 0]);
  for (const [x, z] of [[-0.5, -0.35], [0.5, -0.35], [-0.5, 0.35], [0.5, 0.35]]) put(g, mesh(rbox(0.1, 0.72, 0.1, 0.02), M.steel()), [x * 0.98, 0.35, z * 0.98]);
  for (const x of [-0.5, 0.5]) for (const z of [-0.35, 0.35]) for (const y of [0.06, 0.64]) put(g, mesh(rbox(0.14, 0.12, 0.14, 0.03), M.dark()), [x * 0.97, y, z * 0.97]);
  decal(g, textDecal('crate8', 'UNAA', { w: 256, h: 80, fg: '#e8e0c8', size: 0.7 }), 0.42, 0.13, [-0.1, 0.36, 0.352]);
  decal(g, hazardTex(), 0.26, 0.06, [0.3, 0.6, 0.352]);
  decal(g, textDecal('crate8b', 'CARGO 07-A', { w: 256, h: 48, fg: '#d8d0b8', size: 0.6 }), 0.3, 0.06, [-0.1, 0.27, 0.352]);
  for (const z of [-0.36, 0.36]) { const h = grp(g, [0.0, 0.62, z]); put(h, mesh(rbox(0.22, 0.04, 0.05, 0.015), M.dark()), [0, 0, z > 0 ? 0.02 : -0.02]); }
  for (const s of [-1, 1]) { put(g, mesh(rbox(0.04, 0.14, 0.2, 0.01), M.gun()), [s * 0.52, 0.42, 0]); put(g, mesh(tube([[s * 0.53, 0.46, -0.08], [s * 0.6, 0.44, 0], [s * 0.53, 0.46, 0.08]], 0.018, 12, 6), M.dark())); }
  rivetRow(g, [-0.4, 0.66, 0.352], [0.4, 0.66, 0.352], 6, 0.014);
  return pose(g, 0.55, 0.36);
}
export function mMedCross(): THREE.Group {
  const g = new THREE.Group();
  put(g, mesh(bcyl(0.62, 0.64, 0.14, 0.04, 64), M.plastic(0xf2eee6)), [0, 0, 0], [PI / 2, 0, 0]);
  put(g, mesh(tor(0.62, 0.035, 10, 64), M.chrome()), [0, 0, 0.05]);
  const a = 0.13, b = 0.4;
  put(g, mesh(extrude(roundPoly([[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a]], 0.03), 0.1, 0.035, 4), M.enamel(0xd42a1a)), [0, 0, 0.1]);
  for (let i = 0; i < 4; i++) { const t = PI / 4 + i * PI / 2; screw(g, [Math.cos(t) * 0.5, Math.sin(t) * 0.5, 0.07], 0.03, [0, 0, 0], true); }
  return pose(g, 0.28, 0.2);
}
export function mCore(): THREE.Group {
  const g = new THREE.Group();
  put(g, mesh(lathe([[0, 0], [0.5, 0], [0.54, 0.04], [0.5, 0.14], [0.34, 0.2], [0, 0.2]], 48), M.gun()));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; led(g, [Math.cos(a) * 0.45, 0.12, Math.sin(a) * 0.45], i % 3 ? 0x50e0ff : 0xffb040, 0.022, [-0.6, PI / 2 - a, 0]); }
  put(g, mesh(bcyl(0.1, 0.14, 0.22, 0.02, 24), M.machined()), [0, 0.3, 0]);
  const core = grp(g, [0, 0.78, 0]);
  put(core, mesh(sph(0.26, 48, 32), mat({ color: 0x60e8ff, rough: 0.15, emissive: 0x30c8ff, emissiveK: 2.2, clear: 1 })));
  put(core, mesh(sph(0.31, 48, 32), M.glass(0xbfefff, 0.2)));
  for (const [rx, ry] of [[PI / 2, 0], [0.5, 0.8], [-0.5, -0.8]]) { const r = grp(core, [0, 0, 0], [rx, ry, 0]); put(r, mesh(tor(0.42, 0.03, 12, 64), M.brass())); for (let i = 0; i < 4; i++) { const t = (i / 4) * TAU; put(r, mesh(sph(0.035, 10, 8), M.machined()), [Math.cos(t) * 0.42, Math.sin(t) * 0.42, 0]); } }
  for (const s of [-1, 1]) cable(g, [[s * 0.1, 0.22, 0.1], [s * 0.4, 0.2, 0.3], [s * 0.6, 0.06, 0.2]], 0.025, M.rubber(), M.brass());
  return pose(g, 0.45, 0.3);
}
export function mGears(): THREE.Group {
  const g = new THREE.Group();
  put(g, mesh(rbox(1.3, 0.1, 0.9, 0.03), M.gun()), [0.1, -0.05, 0], [0, 0, 0]);
  const a = grp(g, [-0.12, 0.08, 0], [-PI / 2, 0, 0]);
  put(a, mesh(gear(0.5, 18, 0.12, { spokes: 5 }), M.steel()));
  put(a, mesh(bcyl(0.12, 0.12, 0.2, 0.02, 24), M.machined()), [0, 0, 0.02], [PI / 2, 0, 0]);
  bolt(a, [0, 0, 0.12], 0.05, [0, 0, 0]);
  const b = grp(g, [0.58, 0.08, 0.08], [-PI / 2, 0, 0.17]);
  put(b, mesh(gear(0.3, 11, 0.12, { spokes: 0 }), M.brass()));
  put(b, mesh(bcyl(0.08, 0.08, 0.2, 0.02, 24), M.machined()), [0, 0, 0.02], [PI / 2, 0, 0]);
  bolt(b, [0, 0, 0.12], 0.035, [0, 0, 0]);
  for (const [x, z] of [[-0.5, -0.4], [0.7, -0.4], [-0.5, 0.4], [0.7, 0.4]]) screw(g, [x, 0.0, z], 0.03, [-PI / 2, 0, 0]);
  return pose(g, 0.4, 0.75);
}
void sph; void seam; void knurl; void fbm3; void cable; void bolt; void rivet; void wrapDecal; type _V = V3;
/** the settlement's stores: an open timber crate with steel corners, heaped with goods (logs, an ore chunk, a can, a
 *  plate, a bottle), a stencil and a tag */
export function mStoreCrate(): THREE.Group {
  const g = new THREE.Group(), wd = M.crate(1);
  // floor, slatted sides with gaps, posts, steel corner brackets
  put(g, mesh(rbox(1.0, 0.06, 0.7, 0.02), M.woodD()), [0, 0.03, 0]);
  for (const [z, ry] of [[0.35, 0], [-0.35, 0]] as [number, number][]) for (let i = 0; i < 3; i++) put(g, mesh(rbox(1.0, 0.13, 0.045, 0.015), wd), [0, 0.12 + i * 0.16, z], [0, ry, 0]);
  for (const x of [-0.5, 0.5]) for (let i = 0; i < 3; i++) put(g, mesh(rbox(0.045, 0.13, 0.7, 0.015), wd), [x, 0.12 + i * 0.16, 0]);
  for (const x of [-0.5, 0.5]) for (const z of [-0.35, 0.35]) {
    put(g, mesh(rbox(0.08, 0.5, 0.08, 0.015), M.woodD()), [x, 0.27, z]);
    for (const y of [0.08, 0.46]) put(g, mesh(rbox(0.1, 0.07, 0.1, 0.012), M.galv()), [x, y, z]);
  }
  for (const z of [0.375, -0.375]) for (const x of [-0.3, 0.3]) for (const y of [0.12, 0.44]) rivet(g, [x, y, z], 0.014, [0, z > 0 ? 0 : PI, 0], M.galv());
  decal(g, textDecal('store', 'STORES', { w: 256, h: 64, fg: '#2a2016', size: 0.62 }), 0.36, 0.09, [-0.1, 0.28, 0.3755]);
  // the goods heaped inside
  for (const [x, z, ry] of [[-0.15, -0.1, 0.1], [-0.12, 0.05, -0.05]]) put(g, mesh(bcyl(0.075, 0.08, 0.86, 0.01, 16), M.bark(0.5)), [x, 0.52, z], [0, ry, PI / 2]);
  put(g, mesh(rockGeo(0.16, 7, { rough: 0.3 }), M.rockD()), [0.26, 0.58, -0.08]);
  for (const [x, y, z] of [[0.3, 0.68, 0.0], [0.2, 0.66, 0.06]]) put(g, mesh(rockGeo(0.05, x * 9, { detail: 0 }), mat({ color: 0xe08a4a, metal: 1, rough: 0.3 })), [x, y, z]);
  put(g, mesh(bcyl(0.1, 0.1, 0.22, 0.015, 24), M.paint(0x2a6ab0)), [0.24, 0.56, 0.18]);
  put(g, mesh(cyl(0.098, 0.098, 0.012, 24), M.galv()), [0.24, 0.675, 0.18]);
  put(g, mesh(rbox(0.36, 0.03, 0.24, 0.01), M.galv()), [0.02, 0.6, 0.18], [0.3, 0.3, 0.1]);
  put(g, mesh(lathe([[0, 0], [0.06, 0], [0.065, 0.02], [0.065, 0.16], [0.03, 0.22], [0.025, 0.28], [0, 0.28]], 24), M.glass(0x6ad89a, 0.6)), [-0.34, 0.46, 0.14], [0.3, 0, -0.5]);
  // a paper tag on string
  put(g, mesh(rbox(0.12, 0.08, 0.008, 0.01), M.paper()), [0.52, 0.32, 0.3], [0, 0.6, 0.2]);
  return pose(g, 0.6, 0.5);
}
