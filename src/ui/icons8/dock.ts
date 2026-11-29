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

export function mHelmet(): THREE.Group {
  const g = new THREE.Group(), od = M.paint(0x5a6a3a, 1.4), odD = M.paint(0x46542c, 1);
  // the shell (a slightly squashed dome with a flared brim, cut higher at the front)
  const shell = new THREE.LatheGeometry([[0, 0.7], [0.16, 0.69], [0.3, 0.62], [0.4, 0.5], [0.46, 0.34], [0.48, 0.2], [0.5, 0.12], [0.53, 0.09], [0.53, 0.07], [0.48, 0.08], [0, 0.08]].map(([x, y]) => new THREE.Vector2(x, y)), 64);
  const sp = shell.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i); const front = Math.max(0, z / 0.53); sp.setY(i, y < 0.2 ? y + front * front * 0.1 * (0.2 - y) / 0.13 : y); sp.setX(i, x * 0.94); sp.setZ(i, z * 1.08); }
  shell.computeVertexNormals();
  put(g, mesh(shell, od));
  // the cover's seams and a band round the shell
  put(g, mesh(tor(0.47, 0.022, 8, 64), mat({ tex: 'fabric_green', color: 0x8a9a6a, rough: 0.9, sheen: 0.5 })), [0, 0.27, 0], [PI / 2, 0, 0], [0.97, 1.11, 1]);
  // NVG shroud on the front, rails on the sides with a lamp
  const nv = grp(g, [0, 0.42, 0.5], [-0.35, 0, 0]);
  put(nv, mesh(rbox(0.22, 0.16, 0.06, 0.03), M.dark()), [0, 0, 0]);
  put(nv, mesh(rbox(0.12, 0.08, 0.05, 0.015), M.gun()), [0, -0.02, 0.05]);
  for (const x of [-0.06, 0.06]) screw(nv, [x, 0.05, 0.03], 0.015);
  for (const s of [-1, 1]) {
    const r = grp(g, [s * 0.45, 0.3, 0.06], [0, s * PI / 2, 0]);
    put(r, mesh(rbox(0.3, 0.06, 0.04, 0.015), M.dark()), [0, 0, 0], [0, 0, -0.1]);
    for (let i = 0; i < 5; i++) put(r, mesh(rbox(0.02, 0.07, 0.05, 0.005, 1), M.dark()), [-0.12 + i * 0.06, 0, 0.005], [0, 0, -0.1]);
    if (s > 0) { put(r, mesh(bcyl(0.04, 0.045, 0.14, 0.01, 20), M.gun()), [0.02, 0.06, 0.05], [0, 0, PI / 2]); put(r, mesh(cyl(0.034, 0.034, 0.01, 20), M.lamp(0xfff0c8, 2.6)), [-0.06, 0.06, 0.05], [0, 0, PI / 2]); }
  }
  // goggles riding on their strap over the brim
  const gg = grp(g, [0, 0.48, 0.3], [-0.95, 0, 0]);
  for (const s of [-1, 1]) {
    put(gg, mesh(bcyl(0.1, 0.11, 0.08, 0.02, 32), M.rubberB()), [s * 0.12, 0, 0.04], [PI / 2, 0, 0]);
    put(gg, mesh(cyl(0.085, 0.085, 0.01, 32), mat({ color: 0xe08a20, metal: 0.6, rough: 0.08, clear: 1, emissive: 0x401800, emissiveK: 0.4 })), [s * 0.12, 0, 0.085], [PI / 2, 0, 0]);
    put(gg, mesh(tor(0.09, 0.014, 8, 32), M.chrome()), [s * 0.12, 0, 0.085]);
  }
  put(gg, mesh(rbox(0.08, 0.04, 0.05, 0.015), M.rubberB()), [0, 0, 0.04]);
  put(g, mesh(tor(0.49, 0.03, 8, 64), M.fabric(0x2a2a24)), [0, 0.48, -0.06], [PI / 2 - 0.45, 0, 0], [0.96, 1.12, 1]);
  // chin strap and dog tags
  for (const s of [-1, 1]) put(g, mesh(tube([[s * 0.44, 0.12, 0.08], [s * 0.36, -0.06, 0.18], [s * 0.12, -0.16, 0.3], [0, -0.17, 0.32]], 0.018, 24, 6), M.fabric(0x3a3a30)));
  put(g, mesh(rbox(0.07, 0.05, 0.03, 0.01), M.gun()), [0, -0.17, 0.32]);
  for (const [x, r] of [[0.3, 0.2], [0.38, -0.25]]) { const t = put(g, mesh(rbox(0.1, 0.16, 0.012, 0.03, 3), M.chrome()), [x, -0.06, 0.44], [0.2, -0.3, r]); void t; }
  put(g, mesh(tube([[0.2, 0.08, 0.4], [0.3, 0.02, 0.45], [0.36, 0.04, 0.44]], 0.006, 12, 4), M.chrome()));
  for (const [x, z] of [[-0.3, 0.32], [0.3, 0.32]]) bolt(g, [x, 0.17, z], 0.02, [0.3, x > 0 ? 0.7 : -0.7, 0], M.dark());
  return pose(g, 0.75, 0.2);
}

export function mGeneTank(): THREE.Group {
  const g = new THREE.Group();
  // the base drum: hazard band, brass collar, a gauge, lamps, vents
  put(g, mesh(bcyl(0.38, 0.42, 0.2, 0.02, 48), M.gun(1.4)), [0, 0.1, 0]);
  const hz = hazardTex(); hz.wrapS = THREE.RepeatWrapping; hz.repeat.set(4, 1);
  put(g, mesh(new THREE.CylinderGeometry(0.413, 0.42, 0.05, 48, 1, true), new THREE.MeshStandardMaterial({ map: hz, roughness: 0.5, metalness: 0.2 })), [0, 0.04, 0]);
  put(g, mesh(bcyl(0.35, 0.37, 0.06, 0.012, 48), M.brass()), [0, 0.22, 0]);
  const ga = grp(g, [0.15, 0.12, 0.37], [0, 0.4, 0]);
  put(ga, mesh(bcyl(0.06, 0.06, 0.03, 0.008, 24), M.chrome()), [0, 0, 0], [PI / 2, 0, 0]);
  put(ga, mesh(new THREE.CircleGeometry(0.05, 24), new THREE.MeshStandardMaterial({ color: 0xf4f0e4, roughness: 0.5 })), [0, 0, 0.016]);
  put(ga, mesh(rbox(0.008, 0.04, 0.004, 0.002, 1), M.enamel(0xd42a1a)), [0.01, 0.01, 0.02], [0, 0, -0.6]);
  led(g, [-0.1, 0.13, 0.4], 0x50ff60, 0.022, [0, -0.25, 0]); led(g, [-0.2, 0.13, 0.36], 0xff4030, 0.022, [0, -0.5, 0]);
  for (let i = 0; i < 4; i++) put(g, mesh(rbox(0.12, 0.012, 0.02, 0.004, 1), M.ink()), [Math.sin(PI + 0.6) * 0.4, 0.07 + i * 0.03, Math.cos(PI + 0.6) * 0.4], [0, 0.6 + PI, 0]);
  // the creature inside: a curled embryo with a big head, a coiled tail, a cord
  const cr = grp(g, [0, 0.6, 0]); cr.name = 'embryo';
  const fl = mat({ color: 0xf0a888, rough: 0.35, emissive: 0x803020, emissiveK: 0.5, clear: 0.6, sheen: 0.5 });
  put(cr, mesh(sph(0.1, 24, 16), fl), [0, 0, 0], [0, 0, 0.4], [1, 1.25, 0.95]);
  put(cr, mesh(sph(0.09, 24, 16), fl), [0.06, 0.15, 0.02]);
  put(cr, mesh(sph(0.018, 8, 6), M.ink()), [0.12, 0.17, 0.07]);
  put(cr, mesh(tor(0.075, 0.032, 10, 20, PI * 1.4), fl), [-0.03, -0.1, 0], [0, 0, 2.4]);
  put(cr, mesh(tube([[0.02, -0.06, 0.05], [0.05, -0.2, 0.06], [0.02, -0.32, 0.0]], 0.012, 12, 6), mat({ color: 0xa05a8a, rough: 0.4 })));
  const bub = grp(g); bub.name = 'bubbles';
  for (let i = 0; i < 12; i++) put(bub, mesh(sph(0.014 + (i % 3) * 0.006, 10, 8), mat({ color: 0xe0ffe0, emissive: 0x80ffa0, emissiveK: 0.8, rough: 0.1, opacity: 0.8 })), [Math.cos(i * 2.4) * 0.2, 0.3 + ((i * 0.083) % 0.6), Math.sin(i * 2.4) * 0.2]);
  // the fluid and the glass
  put(g, mesh(cyl(0.29, 0.29, 0.72, 48), mat({ color: 0x50e080, emissive: 0x18a050, emissiveK: 0.9, rough: 0.1, opacity: 0.5, depthWrite: false })), [0, 0.61, 0]);
  put(g, mesh(cyl(0.31, 0.31, 0.76, 48, true), M.glass(0xd8fff0, 0.18)), [0, 0.61, 0]);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; put(g, mesh(rbox(0.04, 0.78, 0.04, 0.012), M.machined()), [Math.cos(a) * 0.325, 0.61, Math.sin(a) * 0.325], [0, -a, 0]); }
  // the cap: a steel ring, a dome, a red valve wheel
  put(g, mesh(bcyl(0.35, 0.38, 0.1, 0.02, 48), M.gun(1.4)), [0, 1.03, 0]);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; put(g, mesh(sph(0.014, 8, 6), M.chrome()), [Math.cos(a) * 0.365, 1.03, Math.sin(a) * 0.365]); }
  put(g, mesh(new THREE.SphereGeometry(0.27, 40, 12, 0, TAU, 0, PI / 2), M.dark()), [0, 1.07, 0], [0, 0, 0], [1, 0.5, 1]);
  put(g, mesh(cyl(0.014, 0.014, 0.12, 8), M.steel()), [0, 1.22, 0]);
  put(g, mesh(tor(0.075, 0.016, 8, 24), M.enamel(0xd42a1a)), [0, 1.28, 0], [PI / 2, 0, 0]);
  for (let i = 0; i < 3; i++) put(g, mesh(rbox(0.15, 0.012, 0.012, 0.004, 1), M.enamel(0xb02018)), [0, 1.28, 0], [0, (i * PI) / 3, 0]);
  // copper pipes down the back with brass unions
  cable(g, [[0.12, 1.05, -0.3], [0.18, 1.0, -0.46], [0.2, 0.6, -0.5], [0.16, 0.2, -0.44]], 0.032, M.copper(), M.brass());
  cable(g, [[-0.14, 1.05, -0.3], [-0.24, 0.9, -0.44], [-0.36, 0.4, -0.4], [-0.38, 0.1, -0.3]], 0.024, M.rubber(), M.brass());
  return pose(g, 0.75, 0.3);
}
export function animGeneTank(root: THREE.Object3D, t: number) {
  const b = root.getObjectByName('bubbles'), e = root.getObjectByName('embryo');
  b?.children.forEach((m, i) => { m.position.y = 0.3 + ((t * (0.12 + (i % 3) * 0.04) + i * 0.083) % 0.66); });
  if (e) { e.rotation.y = Math.sin(t * 0.6) * 0.5; e.scale.setScalar(1 + Math.sin(t * 1.7) * 0.03); }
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

export const DOCK8: Record<'build' | 'research' | 'troops' | 'lab' | 'ship', () => THREE.Group> = { build: mBuild, research: mMicroscope, troops: mHelmet, lab: mGeneTank, ship: mShip };
export const DOCK8_ANIM: Partial<Record<keyof typeof DOCK8, (r: THREE.Object3D, t: number, hot: number) => void>> = { lab: animGeneTank, ship: animShip };
void gear; void rivet; void canvasTex; void tube; void sph; type _V = V3;
