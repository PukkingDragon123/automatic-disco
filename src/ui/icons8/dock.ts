// ICONS v8 · THE DOCK'S FIVE MODELS (the biggest icons on screen), each a little hero prop with dozens of parts:
//   BUILD     a yellow hard hat on a blueprint sheet (library paper_blueprint) curling into a roll, a steel set square,
//             a pencil, brass dividers
//   RESEARCH  a brass and green-enamel microscope: horseshoe foot, pillar, arm, knurled focus knobs, a three-objective
//             turret, a stage with clips and a slide, a lamp; a flask of green culture beside it
//   TROOPS    a combat helmet in olive drab: brim flare, NVG shroud, side rails with a lamp, goggles on their strap, a
//             chin strap and dog tags
//   LAB       the gene tank: a drum base with gauges and lamps, a glass column of lit fluid with a curled embryo,
//             rising bubbles, steel struts, a domed cap with a valve wheel, copper pipes
//   SHIP      the MERIDIAN: hull panels, a canopy, swept wings with nav lights, three engines aglow, a turning hab ring
// DOCK8_ANIM drives their living parts while hovered (IconLive).
import * as THREE from 'three';
import { M, mat } from './mats';
import { PI, TAU, put, mesh, grp, rbox, bcyl, cyl, sph, tor, cone, lathe, extrude, roundPoly, tube, gear, screw, bolt, rivet, rivetRow, seam, led, knurl, cable, canvasTex, decal, textDecal, hazardTex, type V3 } from './kit';

const pose = (g: THREE.Group, yaw: number, pitch: number, extra: Record<string, number> = {}) => { g.userData.iconPose = { yaw, pitch, fill: 0.9, ...extra }; return g; };

export function mBuild(): THREE.Group {
  const g = new THREE.Group();
  // the sheet, flat, its back edge curling over into a loose roll
  const geo = new THREE.PlaneGeometry(1.4, 1.0, 1, 40); geo.rotateX(-PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute, zc = -0.2, rc = 0.12;
  for (let i = 0; i < pos.count; i++) { const z = pos.getZ(i); if (z < zc) { const s = zc - z, a = Math.min(s / rc, PI * 1.7); pos.setZ(i, zc - rc * Math.sin(a)); pos.setY(i, rc * (1 - Math.cos(a))); } }
  geo.computeVertexNormals();
  put(g, mesh(geo, mat({ tex: 'paper_blueprint', metal: 0, rough: 0.7, scale: [1.4, 1.0], side: THREE.DoubleSide })), [0, 0.005, 0.05]);
  // a second sheet rolled up with a rubber band
  put(g, mesh(bcyl(0.07, 0.07, 1.1, 0.01, 32), M.blueprint(1)), [0.1, 0.07, 0.52], [0, 0, PI / 2]);
  put(g, mesh(tor(0.071, 0.01, 6, 24), M.matte(0xc83020, 0.6)), [0.35, 0.07, 0.52], [0, PI / 2, 0]);
  // the hard hat (the slot's hero: big, yellow, its ridge over the crown, a lamp at the front)
  const hat = grp(g, [-0.1, 0.02, 0.1], [0, 0.35, 0]); hat.scale.setScalar(1.25); hat.name = 'hat';
  const yel = mat({ tex: 'enamel_white', color: 0xf0b010, metal: 0.05, rough: 0.5, scale: 1 });
  const dome = lathe([[0, 0.46], [0.12, 0.455], [0.24, 0.41], [0.32, 0.32], [0.36, 0.2], [0.37, 0.08], [0.37, 0.05], [0, 0.05]], 48);
  put(hat, mesh(dome, yel), [0, 0, 0], [0, 0, 0], [1, 1, 1.18]);
  // the brim: a peak out in front, narrow at the sides and back
  put(hat, mesh(lathe([[0.34, 0.03], [0.44, 0.0], [0.47, 0.02], [0.47, 0.05], [0.37, 0.07], [0.34, 0.07]], 48), yel), [0, 0, 0.07], [0, 0, 0], [0.96, 1, 1.32]);
  // the crown rib front to back and two side ribs (thin slices of the dome, proud of it)
  put(hat, mesh(dome, yel), [0, 0.012, 0], [0, 0, 0], [0.13, 1.04, 1.22]);
  for (const s of [-1, 1]) put(hat, mesh(dome, yel), [s * 0.12, 0.0, 0], [0, 0, s * 0.3], [0.08, 1.0, 1.2]);
  put(hat, mesh(rbox(0.2, 0.1, 0.06, 0.02), M.gun()), [0, 0.22, 0.42], [-0.35, 0, 0]);
  led(hat, [0, 0.23, 0.46], 0xfff0c0, 0.04, [-0.35, 0, 0]);
  decal(hat, textDecal('hh', 'UNAA', { w: 128, h: 48, fg: '#2a2420', size: 0.7 }), 0.16, 0.06, [0.25, 0.24, 0.3], [0, 0.75, 0]);
  // a steel set square, a pencil, brass dividers
  const sq = new THREE.Shape(); sq.moveTo(0, 0); sq.lineTo(0.55, 0); sq.lineTo(0, 0.42); sq.closePath();
  const ho = new THREE.Path(); ho.moveTo(0.08, 0.07); ho.lineTo(0.32, 0.07); ho.lineTo(0.08, 0.25); ho.closePath(); sq.holes.push(ho);
  put(g, mesh(extrude(sq, 0.012, 0.004, 1), M.steel()), [0.18, 0.012, -0.05], [-PI / 2, 0, 0.3]);
  for (let i = 0; i < 10; i++) put(g, mesh(rbox(0.004, 0.002, i % 5 ? 0.03 : 0.05, 0.001, 1), M.ink()), [0.25 + i * 0.045 * Math.cos(0.3), 0.02, -0.05 - i * 0.045 * Math.sin(0.3)], [0, 0.3, 0]);
  const pen = grp(g, [0.32, 0.03, 0.22], [0, -0.6, PI / 2]);
  put(pen, mesh(cyl(0.025, 0.025, 0.6, 6), M.paint(0xe8a020)), [0, 0, 0]);
  put(pen, mesh(cone(0.025, 0.07, 6), M.wood()), [0, -0.335, 0], [PI, 0, 0]);
  put(pen, mesh(cone(0.008, 0.02, 8), M.ink()), [0, -0.37, 0], [PI, 0, 0]);
  put(pen, mesh(cyl(0.026, 0.026, 0.05, 12), M.brass()), [0, 0.3, 0]);
  put(pen, mesh(cyl(0.024, 0.024, 0.05, 12), M.matte(0xd86a7a, 0.6)), [0, 0.35, 0]);
  const dv = grp(g, [-0.45, 0.03, -0.12], [0, 0.4, 0]);
  for (const s of [-1, 1]) put(dv, mesh(rbox(0.025, 0.012, 0.42, 0.005, 1), M.brass()), [s * 0.06, 0, 0.18], [0, s * 0.15, 0]);
  put(dv, mesh(bcyl(0.04, 0.04, 0.03, 0.008, 16), M.brass()), [0, 0.01, 0]);
  return pose(g, 0.5, 0.32, { key: 1.15 });
}

export function mMicroscope(): THREE.Group {
  const g = new THREE.Group(), en = M.paint(0x2f6a4a, 1), br = M.brass();
  // horseshoe foot
  const foot = new THREE.Shape(); foot.absarc(0, 0, 0.36, -PI * 0.25, PI * 1.25, false); foot.lineTo(Math.cos(PI * 1.25) * 0.18, Math.sin(PI * 1.25) * 0.18); foot.absarc(0, 0, 0.18, PI * 1.25, -PI * 0.25, true); foot.closePath();
  put(g, mesh(extrude(foot, 0.1, 0.03, 3), en), [0, 0.05, 0], [-PI / 2, 0, 0]);
  for (const a of [PI * 0.9, PI * 0.1, PI * 0.5]) put(g, mesh(cyl(0.04, 0.045, 0.02, 16), M.rubberB()), [Math.cos(a) * 0.3, 0.0, -Math.sin(a) * 0.3]);
  // pillar, the arm's pivot with knobs
  put(g, mesh(rbox(0.14, 0.4, 0.14, 0.03), en), [0, 0.3, -0.18]);
  put(g, mesh(bcyl(0.09, 0.09, 0.28, 0.015, 24), br), [0, 0.5, -0.18], [0, 0, PI / 2]);
  // the arm curving up and forward
  const arm = new THREE.Shape(); arm.moveTo(-0.06, 0); arm.quadraticCurveTo(-0.08, 0.36, 0.14, 0.52); arm.lineTo(0.2, 0.42); arm.quadraticCurveTo(0.06, 0.3, 0.07, 0); arm.closePath();
  put(g, mesh(extrude(arm, 0.12, 0.03, 3), en), [0, 0.46, -0.18], [0, -PI / 2, 0]);
  for (const s of [-1, 1]) { knurl(g, [s * 0.17, 0.62, -0.12], 0.075, 0.05, 28, M.machined(), [0, 0, PI / 2]); put(g, mesh(bcyl(0.045, 0.045, 0.06, 0.01, 20), M.machined()), [s * 0.22, 0.62, -0.12], [0, 0, PI / 2]); }
  // the stage with clips, a slide, a lamp under it
  put(g, mesh(rbox(0.42, 0.04, 0.36, 0.015), M.dark()), [0, 0.42, 0.06]);
  for (const s of [-1, 1]) put(g, mesh(rbox(0.04, 0.015, 0.16, 0.005), M.chrome()), [s * 0.12, 0.45, 0.06], [0, s * 0.3, 0]);
  put(g, mesh(rbox(0.3, 0.008, 0.1, 0.002, 1), M.glass(0xd8f0ff, 0.5)), [0, 0.448, 0.06]);
  put(g, mesh(cyl(0.035, 0.035, 0.01, 16), mat({ color: 0xd84a8a, rough: 0.3, opacity: 0.85 })), [0, 0.455, 0.06]);
  put(g, mesh(bcyl(0.06, 0.07, 0.12, 0.01, 20), br), [0, 0.34, 0.06]);
  put(g, mesh(cyl(0.05, 0.05, 0.01, 20), M.lamp(0xfff0c0, 2.5)), [0, 0.405, 0.06]);
  // the tube, the turret of three objectives, the eyepiece
  const tb = grp(g, [0.0, 0.88, 0.04], [0.42, 0, 0]);
  put(tb, mesh(bcyl(0.07, 0.07, 0.42, 0.01, 32), M.chrome()), [0, 0.06, 0]);
  put(tb, mesh(tor(0.071, 0.01, 6, 32), br), [0, 0.18, 0], [PI / 2, 0, 0]);
  put(tb, mesh(bcyl(0.055, 0.06, 0.18, 0.01, 24), M.ink()), [0, 0.34, 0]);
  put(tb, mesh(bcyl(0.07, 0.07, 0.04, 0.01, 24), M.rubberB()), [0, 0.44, 0]);
  const tur = grp(tb, [0, -0.17, 0]);
  put(tur, mesh(bcyl(0.1, 0.12, 0.06, 0.015, 32), br), [0, 0, 0]);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; const o = grp(tur, [Math.cos(a) * 0.06, -0.06, Math.sin(a) * 0.06], [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3]); put(o, mesh(bcyl(0.025, 0.032, 0.12 + i * 0.03, 0.006, 16), M.chrome()), [0, -0.03, 0]); put(o, mesh(tor(0.032, 0.006, 6, 16), i === 0 ? M.enamel(0xd42a1a) : i === 1 ? M.enamel(0xf2b81e) : M.enamel(0x2a6ab0)), [0, -0.0, 0], [PI / 2, 0, 0]); }
  // a flask of culture beside it
  const fl = grp(g, [0.42, 0, 0.2]);
  put(fl, mesh(lathe([[0, 0], [0.14, 0], [0.15, 0.02], [0.06, 0.24], [0.05, 0.36], [0.055, 0.37]], 32), M.glass(0xd8f0ff, 0.3)));
  put(fl, mesh(lathe([[0, 0.01], [0.135, 0.01], [0.1, 0.1], [0, 0.1]], 32), mat({ color: 0x40e070, emissive: 0x20b050, emissiveK: 1.2, rough: 0.1, opacity: 0.92 })));
  put(fl, mesh(bcyl(0.05, 0.045, 0.06, 0.01, 16), M.rubberB()), [0, 0.39, 0]);
  return pose(g, 0.7, 0.36);
}


export function mShip(): THREE.Group {
  const g = new THREE.Group(), hull = M.hull(1.2), orange = M.paint(0xe06a24);
  // the fuselage: a long capsule with panel seams and the UNAA band
  put(g, mesh(new THREE.CapsuleGeometry(0.2, 0.95, 12, 32), hull), [0, 0, 0], [0, 0, PI / 2], [1, 1, 0.92]);
  for (const x of [-0.3, 0.0, 0.28]) put(g, mesh(tor(0.2, 0.006, 6, 48), M.ink()), [x, 0, 0], [0, PI / 2, 0], [1, 1, 0.92]);
  put(g, mesh(cyl(0.203, 0.203, 0.08, 48, true), orange), [0.14, 0, 0], [0, 0, PI / 2], [1, 1, 0.92]);
  decal(g, textDecal('mer', 'MERIDIAN', { w: 256, h: 48, fg: '#1a2a4a', size: 0.62 }), 0.26, 0.05, [-0.15, 0.04, 0.186], [0, 0, 0]);
  // the canopy
  put(g, mesh(new THREE.SphereGeometry(0.15, 32, 16, 0, TAU, 0, PI / 2), mat({ color: 0x1a3a50, metal: 0.4, rough: 0.05, clear: 1, emissive: 0x2a8ab0, emissiveK: 0.5 })), [0.5, 0.1, 0], [0, 0, -0.35], [1.5, 0.75, 0.9]);
  put(g, mesh(tor(0.15, 0.01, 6, 32), M.gun()), [0.5, 0.1, 0], [PI / 2, 0.35, 0], [1.5, 0.9, 1]);
  // the engine block, three nozzles aglow
  put(g, mesh(bcyl(0.21, 0.24, 0.26, 0.02, 32), M.gun(1.4)), [-0.66, 0, 0], [0, 0, PI / 2]);
  rivetRow(g, [-0.6, 0.2, 0.08], [-0.72, 0.21, 0.08], 3, 0.01);
  for (const [y, z] of [[0.07, 0.1], [0.07, -0.1], [-0.1, 0]]) {
    put(g, mesh(lathe([[0.06, 0], [0.075, 0.02], [0.1, 0.14], [0.09, 0.14], [0.065, 0.03], [0.05, 0.03]], 24), M.machined()), [-0.8, y, z], [0, 0, PI / 2]);
    put(g, mesh(cyl(0.07, 0.07, 0.01, 24), M.lamp(0x60c8ff, 4)), [-0.93, y, z], [0, 0, PI / 2]);
  }
  // swept wings with orange tips and nav lights
  const wing = roundPoly([[0, 0], [0.42, 0], [0.12, 0.5], [-0.08, 0.5]], 0.02);
  for (const s of [-1, 1]) {
    put(g, mesh(extrude(wing, 0.03, 0.012, 2), hull), [-0.35, -0.05, s * 0.15], [s * PI / 2, 0, 0]);
    put(g, mesh(rbox(0.2, 0.04, 0.07, 0.015), orange), [-0.32, -0.045, s * 0.63]);
    put(g, mesh(sph(0.024, 12, 8), M.lamp(s > 0 ? 0x50ff60 : 0xff3a2a, 4)), [-0.22, -0.04, s * 0.67]);
    seam(g, [-0.3, -0.03, s * 0.4], 0.3, [0, s * 0.6, 0], 0.006);
  }
  const fin = roundPoly([[0, 0], [0.3, 0], [0.05, 0.3], [-0.06, 0.3]], 0.015);
  put(g, mesh(extrude(fin, 0.025, 0.01, 2), hull), [-0.7, 0.15, 0]);
  put(g, mesh(rbox(0.1, 0.035, 0.04, 0.01), orange), [-0.72, 0.44, 0]);
  // the hab ring on four spokes with its modules
  const ring = grp(g, [-0.08, 0, 0]); ring.name = 'ring';
  put(ring, mesh(tor(0.4, 0.04, 12, 64), M.machined()), [0, 0, 0], [0, PI / 2, 0]);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + PI / 4;
    put(ring, mesh(rbox(0.025, 0.38, 0.025, 0.008), M.dark()), [0, Math.cos(a) * 0.2, Math.sin(a) * 0.2], [a, 0, 0]);
    const b = a + PI / 4;
    put(ring, mesh(rbox(0.12, 0.09, 0.11, 0.025), hull), [0, Math.cos(b) * 0.4, Math.sin(b) * 0.4], [b, 0, 0]);
    put(ring, mesh(rbox(0.122, 0.014, 0.03, 0.005), M.lamp(0xffc060, 2)), [0, Math.cos(b) * 0.4, Math.sin(b) * 0.4], [b, 0, 0]);
  }
  // a dish on a mast, a beacon
  put(g, mesh(cyl(0.012, 0.012, 0.16, 8), M.steel()), [0.12, 0.26, 0]);
  put(g, mesh(new THREE.SphereGeometry(0.1, 24, 8, 0, TAU, 0, 0.7), mat({ color: 0xf0ece4, rough: 0.4, side: THREE.DoubleSide })), [0.12, 0.42, 0], [PI + 0.4, 0, 0.3]);
  put(g, mesh(sph(0.02, 8, 6), M.lamp(0xffffff, 4)), [0.2, 0.2, 0]);
  return pose(g, 0.55, 0.42);
}
export function animShip(root: THREE.Object3D, t: number) { const r = root.getObjectByName('ring'); if (r) r.rotation.x = t * 0.6; }

export const DOCK8: Record<'build' | 'research' | 'ship', () => THREE.Group> = { build: mBuild, research: mMicroscope, ship: mShip };
export const DOCK8_ANIM: Partial<Record<keyof typeof DOCK8, (r: THREE.Object3D, t: number, hot: number) => void>> = { ship: animShip };
void gear; void rivet; void canvasTex; void tube; void sph; type _V = V3;
