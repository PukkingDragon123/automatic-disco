// HUD v7 · ICONS RENDERED FROM 3D MODELS (POLISH v8: no hand-pixeled glyphs in the HUD). Each icon is a small model
// built in the kit's toon materials and drawn through the tool models' icon method (src/tools/models/icon.ts
// renderIcon: a 3/4 view at 4x supersampling, ink contours where parts overlap, a warm lip and a cool rim light, the
// master palette, a bold black outline), at the screen's real resolution. Cached per key and size.
//   hudIcon(name, css, state?) -> a canvas sized css x css CSS px (a fresh element; the bitmap is cached)
//   paintHudIcon(cv, name, css, state?)       repaint an existing canvas (time keys lit, battery level, oxygen level)
//   names: pause x1 x2 x3 (state 'on'), battery (state `${cells}|${level}|${blink}`), o2 (state `${q}|${level}`),
//   compass, globe, lock, wrench, and every map mark (peak fall spring geyser cave pass vent ore crystal pod wreck
//   rival danger tree conifer bush lake building drone worker struct pin beast)
import * as THREE from 'three';
import { toon } from '../kit/model3d';
import { renderIcon, type IconOpts } from '../../tools/models/icon';
import { mPadlock, mPod, mMeal, mBadge, mFlask, mScroll, mMedkit, mFilm } from '../kit3d/icons3d';
import { mCrate, TOOL_MODELS } from '../kit/models';
import { moreModel } from './icons3dMore';
import { iconBitmap, setLegacyIconBuilder } from '../icons8';
import { setUiZoom } from '../icons8/studio';
import { hudZoom } from './frame8';
import { blKey, blDraw } from '../icons8/bl';

type M = THREE.Material;
const PI = Math.PI;
const box = (w: number, h: number, d: number, m: M, p: THREE.Object3D, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); p.add(o); return o; };
const cyl = (r0: number, r1: number, h: number, m: M, p: THREE.Object3D, x = 0, y = 0, z = 0, seg = 16) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y, z); p.add(o); return o; };
const sph = (r: number, m: M, p: THREE.Object3D, x = 0, y = 0, z = 0, seg = 14) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 4)), m); o.position.set(x, y, z); p.add(o); return o; };
const cone = (r: number, h: number, m: M, p: THREE.Object3D, x = 0, y = 0, z = 0, seg = 12) => { const o = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), m); o.position.set(x, y, z); p.add(o); return o; };
const tor = (r: number, t: number, m: M, p: THREE.Object3D, arc = PI * 2) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 24, arc), m); p.add(o); return o; };
/** an extruded flat shape with a bevel (keys, signs) */
function slab(pts: [number, number][], depth: number, m: M, p: THREE.Object3D, bevel = 0.04) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
  g.translate(0, 0, -depth / 2);
  const o = new THREE.Mesh(g, m); p.add(o); return o;
}
const C = {
  brass: () => toon({ color: 0xd8a848, metal: 0.8, gloss: 0.6 }), brassD: () => toon({ color: 0x9a6a28, metal: 0.7, gloss: 0.4 }),
  steel: () => toon({ color: 0xb8c0c4, metal: 0.85, gloss: 0.6 }), gun: () => toon({ color: 0x4a5256, metal: 0.6, gloss: 0.4 }), dark: () => toon({ color: 0x1c1a18 }),
  bone: () => toon({ color: 0xe8dcb8, gloss: 0.5 }), stone: () => toon({ color: 0x8a8478 }), stoneD: () => toon({ color: 0x5e5850 }), snow: () => toon({ color: 0xf2f4f0, gloss: 0.4 }),
  water: () => toon({ color: 0x58a8d8, gloss: 0.8 }), foam: () => toon({ color: 0xe8f4f8, gloss: 0.4 }), teal: () => toon({ color: 0x48c8b8, gloss: 0.7, emissive: 0x104840 }),
  moss: () => toon({ color: 0x5a9a3a }), sage: () => toon({ color: 0x3f7a4a }), bark: () => toon({ color: 0x6a4428 }), rust: () => toon({ color: 0xb05a2a }), red: () => toon({ color: 0xd03a2a, gloss: 0.5 }),
  ochre: () => toon({ color: 0xd8a040 }), copper: () => toon({ color: 0xe08850, metal: 0.8, gloss: 0.7 }), basalt: () => toon({ color: 0x3a3634 }), glow: (c: number) => toon({ color: c, emissive: c, emissiveK: 0.55, light: 0.4 }),
  enamel: (c: number) => toon({ color: c, gloss: 0.55 }), slate: () => toon({ color: 0x4a5466 }), blue: () => toon({ color: 0x3a6ab0, gloss: 0.4 }), coral: () => toon({ color: 0xd8705a }),
};
const LEVEL: Record<string, number> = { ok: 0x6ad84a, warn: 0xffb030, crit: 0xff4a32 };

// ------------------------------------------------------------------ the corner
/** a time key: pause bars or one to three play wedges, in cream enamel (lit amber when it is the live speed) */
function mTimeKey(kind: string, on: boolean): THREE.Group {
  const g = new THREE.Group(), m = on ? toon({ color: 0xffb848, emissive: 0x804010, emissiveK: 0.5, gloss: 0.7 }) : C.bone();
  if (kind === 'pause') { for (const x of [-0.22, 0.22]) slab([[-0.11, -0.4], [0.11, -0.4], [0.11, 0.4], [-0.11, 0.4]], 0.24, m, g).position.x = x; }
  else { const n = Number(kind.slice(1)) || 1; for (let i = 0; i < n; i++) slab([[-0.26, -0.4], [0.32, 0], [-0.26, 0.4]], 0.24, m, g).position.x = (i - (n - 1) / 2) * 0.5; }
  g.userData.iconPose = { yaw: 0.35, pitch: 0.3 };
  return g;
}
/** a battery cell: steel casing, brass bands, a window of five level cells (lit in the level's colour) */
function mBattery(cells: number, level: string, blink: boolean): THREE.Group {
  const g = new THREE.Group();
  cyl(0.36, 0.36, 1.2, toon({ color: 0x8a9498, metal: 0.7, gloss: 0.5 }), g, 0, 0.6, 0, 18);
  for (const y of [0.08, 1.12]) cyl(0.375, 0.375, 0.08, C.brass(), g, 0, y, 0, 18);
  cyl(0.14, 0.14, 0.12, C.steel(), g, 0, 1.26, 0, 12);
  box(0.36, 0.92, 0.1, C.dark(), g, 0, 0.6, 0.33);
  const lit = C.glow(LEVEL[level] ?? LEVEL.ok), off = toon({ color: 0x2a2e30 });
  for (let i = 0; i < 5; i++) { const on = i < cells && !(blink && i === cells - 1); box(0.28, 0.13, 0.06, on ? lit : off, g, 0, 0.22 + i * 0.175, 0.38); }
  g.userData.iconPose = { yaw: 0.45, pitch: 0.28 };
  return g;
}
/** an oxygen bottle: an enamel cylinder with a domed shoulder, a brass valve and hand wheel, a sight glass at the level */
function mO2(q: number, level: string): THREE.Group {
  const g = new THREE.Group(), body = level === 'crit' ? C.red() : C.enamel(0x5aa8d8);
  const pts: THREE.Vector2[] = [[0, 0], [0.34, 0], [0.36, 0.04], [0.36, 0.92], [0.3, 1.06], [0.16, 1.14], [0.1, 1.16], [0, 1.16]].map(([x, y]) => new THREE.Vector2(x, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 20), body));
  cyl(0.09, 0.11, 0.18, C.brass(), g, 0, 1.24, 0, 10);
  const wh = tor(0.12, 0.025, C.brassD(), g); wh.position.set(0, 1.36, 0); wh.rotation.x = PI / 2;
  box(0.16, 0.06, 0.06, C.brass(), g, 0.16, 1.24, 0);
  box(0.16, 0.74, 0.08, C.dark(), g, 0, 0.5, 0.33);
  const h = Math.max(0.02, (q / 12) * 0.68);
  box(0.11, h, 0.06, C.glow(level === 'ok' ? 0x60e0f0 : LEVEL[level]), g, 0, 0.16 + h / 2, 0.37);
  g.userData.iconPose = { yaw: 0.4, pitch: 0.3 };
  return g;
}

/** the sol dial: a brass bezel round a sky disc turned by the time of day (day half, dusk bands, night half with
 *  stars), the sun and the moon riding it opposite each other, a brass horizon plate over the lower half, a needle */
const skyTex: THREE.Texture[] = [];
function dialSky(): THREE.Texture {
  if (skyTex[0]) return skyTex[0];
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d')!, img = c.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dy = (y + 0.5) / S - 0.5, i = (y * S + x) * 4;
    // texture v runs down the disc's face: the top half is day, the bottom half night, dusk between
    const k = -dy * 2;
    let col = k > 0.12 ? [Math.round(96 + k * 60), Math.round(170 + k * 40), 232] : k > -0.12 ? [232, 132, 92] : [24, 34, Math.round(78 + k * 30)];
    if (k < -0.2 && ((x * 7 + y * 13) % 29 === 0)) col = [240, 244, 255];
    img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace;
  skyTex[0] = t; return t;
}
function mDial(day: number): THREE.Group {
  const g = new THREE.Group(), face = new THREE.Group(); g.add(face);
  const a = (day % 1) * PI * 2;
  const back = cyl(1.0, 1.0, 0.12, C.gun(), face, 0, 0, -0.08, 32); back.rotation.x = PI / 2;
  tor(0.95, 0.09, C.brass(), face);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.86, 32), toon({ map: dialSky(), light: 0.6, bright: 1.15 })); disc.rotation.z = -a; disc.position.z = 0.0; face.add(disc);
  const ride = (ang: number, r: number, m: M) => { const y = Math.cos(ang) * 0.56; if (y < -0.02) return; sph(r, m, face, Math.sin(ang) * 0.56, y, 0.08, 12); };
  ride(PI - a, 0.15, C.glow(0xffc040)); ride(-a, 0.12, toon({ color: 0xe8ecf2, emissive: 0x404858, emissiveK: 0.5 }));
  const hz: [number, number][] = [[-0.9, 0]]; for (let i = 0; i <= 16; i++) { const t = PI + (i / 16) * PI; hz.push([Math.cos(t) * 0.9, Math.sin(t) * 0.9]); } hz.push([0.9, 0]);
  slab(hz, 0.08, C.brass(), face, 0.02).position.set(0, -0.06, 0.12);
  box(1.7, 0.03, 0.03, C.brassD(), face, 0, -0.045, 0.17);
  const n = cone(0.07, 0.18, C.red(), face, 0, 0.8, 0.14, 4); n.rotation.z = PI;
  g.userData.iconPose = { yaw: 0.12, pitch: 0.12 };
  return g;
}

// ------------------------------------------------------------------ the map and the empire
function mCompass(): THREE.Group {
  const g = new THREE.Group();
  cyl(0.6, 0.62, 0.22, C.brass(), g, 0, 0.11, 0, 24);
  cyl(0.52, 0.52, 0.02, C.enamel(0xefe6c8), g, 0, 0.225, 0, 24);
  const n = new THREE.Group(); n.position.y = 0.26; g.add(n);
  const a = cone(0.09, 0.44, C.red(), n, 0, 0, -0.22, 4); a.rotation.x = -PI / 2;
  const b = cone(0.09, 0.44, C.steel(), n, 0, 0, 0.22, 4); b.rotation.x = PI / 2;
  n.rotation.y = 0.5;
  cyl(0.05, 0.05, 0.06, C.brassD(), g, 0, 0.28, 0, 8);
  const ring = tor(0.1, 0.03, C.brass(), g); ring.position.set(0, 0.16, -0.66);
  for (let i = 0; i < 4; i++) { const t = box(0.04, 0.02, 0.1, C.dark(), g, Math.sin(i * PI / 2) * 0.44, 0.24, Math.cos(i * PI / 2) * 0.44); t.rotation.y = i * PI / 2; }
  g.userData.iconPose = { yaw: 0.3, pitch: 0.75 };
  return g;
}
let planetTex: THREE.Texture | null = null;
function globeTex() {
  if (planetTex) return planetTex;
  const W = 64, H = 32, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!, img = c.createImageData(W, H);
  const n = (x: number, y: number) => Math.sin(x * 0.31 + Math.sin(y * 0.4) * 2) + Math.sin(y * 0.53 + x * 0.12) + Math.sin((x + y) * 0.21);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = n(x, y), lat = Math.abs(y - H / 2) / (H / 2), i = (y * W + x) * 4;
    const col = lat > 0.82 ? [236, 240, 238] : v > 0.9 ? [150, 122, 74] : v > 0.35 ? [86, 142, 64] : v > 0.15 ? [214, 196, 136] : [52, 104, 170];
    img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace;
  return (planetTex = t);
}
function mGlobe(): THREE.Group {
  const g = new THREE.Group();
  cyl(0.34, 0.42, 0.12, C.brassD(), g, 0, 0.06, 0, 18);
  cyl(0.05, 0.07, 0.22, C.brass(), g, 0, 0.22, 0, 8);
  const ball = sph(0.5, toon({ map: globeTex(), gloss: 0.5 }), g, 0, 0.84, 0, 24); ball.rotation.set(0.2, 0.6, 0.41);
  const ring = tor(0.58, 0.035, C.brass(), g, PI * 1.25); ring.position.set(0, 0.84, 0); ring.rotation.set(0, PI / 2, -PI * 0.4);
  g.userData.iconPose = { yaw: 0.2, pitch: 0.25 };
  return g;
}
function mWrench(): THREE.Group {
  const g = new THREE.Group(), m = C.steel();
  box(0.14, 0.9, 0.07, m, g, 0, 0.45, 0);
  // the open jaw: a C of steel round the nut's gap
  const jaw = tor(0.2, 0.08, m, g, PI * 1.45); jaw.position.y = 1.05; jaw.rotation.z = -PI * 0.22;
  const ring = tor(0.12, 0.05, m, g); ring.position.y = -0.04;
  g.rotation.z = -0.6; g.userData.iconPose = { yaw: 0.2, pitch: 0.35 };
  return g;
}

/** credits: a stack of milled brass coins and one lying flat */
function mCoins(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) { const c = cyl(0.36, 0.36, 0.1, i % 2 ? C.brass() : C.brassD(), g, (i % 2) * 0.03, 0.05 + i * 0.105, 0, 20); c.rotation.y = i; }
  const f = cyl(0.36, 0.36, 0.1, C.brass(), g, 0.62, 0.05, 0.2, 20); f.rotation.y = 0.4;
  cyl(0.2, 0.2, 0.02, C.brassD(), g, 0.62, 0.11, 0.2, 14);
  g.userData.iconPose = { yaw: 0.4, pitch: 0.42 };
  return g;
}
/** a gift: a box in rust paper, a ribbon both ways and a bow */
function mGift(): THREE.Group {
  const g = new THREE.Group();
  box(0.8, 0.56, 0.8, C.enamel(0xc8a040), g, 0, 0.28, 0); box(0.86, 0.12, 0.86, C.enamel(0xd8b050), g, 0, 0.6, 0);
  const rib = C.red(); box(0.14, 0.7, 0.88, rib, g, 0, 0.33, 0); box(0.88, 0.7, 0.14, rib, g, 0, 0.33, 0);
  for (const a of [0.7, -0.7]) { const l = tor(0.12, 0.04, rib, g); l.position.set(Math.sin(a) * 0.12, 0.74, 0); l.rotation.set(0, PI / 2, a); }
  g.userData.iconPose = { yaw: 0.6, pitch: 0.4 };
  return g;
}
/** a bunk: a steel frame, a mattress and a folded blanket, a pillow */
function mBunk(): THREE.Group {
  const g = new THREE.Group(), st = C.steel();
  for (const [x, z] of [[-0.55, -0.25], [0.55, -0.25], [-0.55, 0.25], [0.55, 0.25]]) cyl(0.03, 0.03, 0.4, st, g, x, 0.2, z, 6);
  box(1.2, 0.06, 0.56, st, g, 0, 0.36, 0); box(1.14, 0.12, 0.5, C.enamel(0x6a7a48), g, 0, 0.45, 0);
  box(0.5, 0.06, 0.52, C.enamel(0xb05a3a), g, 0.28, 0.53, 0); box(0.26, 0.1, 0.4, C.bone(), g, -0.42, 0.55, 0);
  g.userData.iconPose = { yaw: 0.6, pitch: 0.45 };
  return g;
}
/** knowledge kinds: a double helix (bio), a pick (geo), a bolt (energy), an antenna dish (xeno) */
function mHelix(): THREE.Group {
  const g = new THREE.Group(), a = C.enamel(0x5ad0a0), b = C.enamel(0xd86a9a), rung = C.bone();
  for (let i = 0; i < 9; i++) { const t = i * 0.7, y = 0.1 + i * 0.12, x = Math.cos(t) * 0.26, z = Math.sin(t) * 0.26; sph(0.07, a, g, x, y, z, 8); sph(0.07, b, g, -x, y, -z, 8); const r = box(0.5, 0.025, 0.025, rung, g, 0, y, 0); r.rotation.y = -t; }
  g.userData.iconPose = { yaw: 0.3, pitch: 0.2 };
  return g;
}
function mPick(): THREE.Group {
  const g = new THREE.Group();
  box(0.07, 1.0, 0.07, C.bark(), g, 0, 0.5, 0);
  const head = slab([[-0.5, 0], [-0.1, 0.06], [0.1, 0.06], [0.5, 0], [0.1, 0.14], [-0.1, 0.14]], 0.08, C.steel(), g, 0.01); head.position.y = 0.9;
  g.rotation.z = 0.5; g.userData.iconPose = { yaw: 0.2, pitch: 0.3 };
  return g;
}
function mBolt(): THREE.Group {
  const g = new THREE.Group();
  slab([[0.1, 1], [-0.3, 0.42], [0.02, 0.42], [-0.12, 0], [0.34, 0.6], [0.02, 0.6], [0.24, 1]], 0.14, C.glow(0xffc040), g, 0.03);
  g.userData.iconPose = { yaw: 0.3, pitch: 0.25 };
  return g;
}
function mDish(): THREE.Group {
  const g = new THREE.Group();
  box(0.5, 0.1, 0.5, C.gun(), g, 0, 0.05, 0); cyl(0.05, 0.06, 0.4, C.steel(), g, 0, 0.3, 0, 8);
  const d = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 8, 0, PI * 2, 0, PI * 0.32), C.bone()); d.position.y = 0.95; d.rotation.x = PI * 0.7; g.add(d);
  cyl(0.02, 0.02, 0.3, C.steel(), g, 0, 0.72, 0.12, 5).rotation.x = -0.6; sph(0.05, C.glow(0x60e0f0), g, 0, 0.78, 0.25, 8);
  g.userData.iconPose = { yaw: 0.5, pitch: 0.35 };
  return g;
}
/** CLOSE: a red enamel cross on a riveted steel disc */
function mClose(): THREE.Group {
  const g = new THREE.Group(), face = new THREE.Group(); g.add(face);
  const d = cyl(0.6, 0.6, 0.12, C.gun(), face, 0, 0, 0, 24); d.rotation.x = PI / 2;
  tor(0.6, 0.05, C.steel(), face);
  for (const a of [PI / 4, -PI / 4]) { const b = box(0.84, 0.2, 0.14, C.red(), face, 0, 0, 0.1); b.rotation.z = a; }
  for (let i = 0; i < 4; i++) { const a = i * PI / 2; sph(0.05, C.steel(), face, Math.cos(a) * 0.48, Math.sin(a) * 0.48, 0.07, 6); }
  g.userData.iconPose = { yaw: 0.25, pitch: 0.2 };
  return g;
}

/** the map's marks, as small dioramas */
const MARKS: Record<string, () => THREE.Group> = {
  peak: () => { const g = new THREE.Group(); cone(0.62, 1.0, C.stone(), g, 0, 0.5, 0, 7).rotation.y = 0.3; cone(0.42, 0.7, C.stoneD(), g, 0.5, 0.35, 0.2, 6); cone(0.24, 0.36, C.snow(), g, 0, 0.84, 0, 7).rotation.y = 0.3; return g; },
  fall: () => { const g = new THREE.Group(); box(1.0, 0.9, 0.3, C.stone(), g, 0, 0.45, -0.2); box(0.42, 0.86, 0.06, C.water(), g, 0, 0.47, -0.02); box(1.1, 0.12, 0.7, C.stoneD(), g, 0, 0.06, 0.2); for (const x of [-0.18, 0, 0.18]) sph(0.11, C.foam(), g, x, 0.14, 0.1, 8); return g; },
  spring: () => { const g = new THREE.Group(); cyl(0.42, 0.42, 0.06, C.teal(), g, 0, 0.05, 0, 20); for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; sph(0.1, C.ochre(), g, Math.cos(a) * 0.48, 0.07, Math.sin(a) * 0.48, 6); } for (const [x, y] of [[-0.1, 0.35], [0.12, 0.55], [-0.04, 0.75]]) sph(0.09, C.foam(), g, x, y, 0, 8); return g; },
  geyser: () => { const g = new THREE.Group(); cone(0.5, 0.3, C.ochre(), g, 0, 0.15, 0, 10); cyl(0.08, 0.12, 0.7, C.foam(), g, 0, 0.6, 0, 8); sph(0.22, C.foam(), g, 0, 1.0, 0, 10); sph(0.15, C.foam(), g, 0.16, 0.9, 0.05, 8); return g; },
  cave: () => { const g = new THREE.Group(); const d = sph(0.62, C.stone(), g, 0, 0, 0, 10); d.scale.set(1, 0.9, 0.8); box(1.4, 0.02, 1.2, C.stoneD(), g, 0, -0.01, 0); const m = slab([[-0.22, 0], [0.22, 0], [0.22, 0.24], [0, 0.38], [-0.22, 0.24]], 0.1, C.dark(), g, 0.01); m.position.set(0, 0.01, 0.48); return g; },
  pass: () => { const g = new THREE.Group(); cone(0.42, 0.8, C.stone(), g, -0.42, 0.4, 0, 6); cone(0.42, 0.8, C.stoneD(), g, 0.42, 0.4, 0, 6); box(0.22, 0.04, 1.0, C.ochre(), g, 0, 0.02, 0.1); return g; },
  vent: () => { const g = new THREE.Group(); cyl(0.42, 0.52, 0.3, C.basalt(), g, 0, 0.15, 0, 9); cyl(0.18, 0.18, 0.04, C.glow(0xff7a2a), g, 0, 0.31, 0, 10); for (const [x, y] of [[0, 0.5], [0.12, 0.7], [-0.08, 0.88]]) sph(0.11, toon({ color: 0xc8c4c0 }), g, x, y, 0, 8); return g; },
  ore: () => { const g = new THREE.Group(); const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46), C.stoneD()); r.position.y = 0.4; r.scale.set(1.1, 0.8, 1); g.add(r); for (const [x, y, z] of [[0.2, 0.62, 0.3], [-0.25, 0.5, 0.32], [0.05, 0.78, 0.1]]) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), C.copper()); c.position.set(x, y, z); g.add(c); } return g; },
  crystal: () => { const g = new THREE.Group(); for (const [x, h, a] of [[0, 0.9, 0], [0.24, 0.6, 0.35], [-0.22, 0.55, -0.4], [0.06, 0.45, 0.6]]) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), C.teal()); c.scale.set(1, h / 0.32, 1); c.position.set(x, h * 0.5, 0); c.rotation.z = a * 0.5; g.add(c); } box(0.8, 0.08, 0.5, C.stoneD(), g, 0, 0.04, 0); return g; },
  pod: () => { const g = new THREE.Group(); g.add(mPod()); return g; },
  wreck: () => { const g = new THREE.Group(); box(0.8, 0.3, 0.5, C.gun(), g, 0, 0.2, 0).rotation.z = 0.35; box(0.5, 0.2, 0.4, C.rust(), g, 0.35, 0.12, 0.25).rotation.y = 0.8; box(0.06, 0.6, 0.06, C.steel(), g, -0.3, 0.35, 0.1).rotation.z = -0.6; box(1.2, 0.04, 0.9, toon({ color: 0x6a4a30 }), g, 0, 0.02, 0); return g; },
  rival: () => { const g = new THREE.Group(); cyl(0.18, 0.26, 1.1, C.slate(), g, 0, 0.55, 0, 8); box(0.5, 0.12, 0.5, C.gun(), g, 0, 1.08, 0); sph(0.1, C.glow(0xff3a2a), g, 0, 1.24, 0, 8); box(0.7, 0.1, 0.7, C.gun(), g, 0, 0.05, 0); return g; },
  danger: () => { const g = new THREE.Group(); box(0.06, 0.6, 0.06, C.steel(), g, 0, 0.3, -0.04); const t = slab([[-0.42, 0], [0.42, 0], [0, 0.72]], 0.06, toon({ color: 0xf0c030, gloss: 0.5 }), g, 0.02); t.position.y = 0.45; box(0.07, 0.26, 0.02, C.dark(), g, 0, 0.72, 0.06); box(0.07, 0.07, 0.02, C.dark(), g, 0, 0.55, 0.06); return g; },
  tree: () => { const g = new THREE.Group(); cyl(0.07, 0.1, 0.5, C.bark(), g, 0, 0.25, 0, 7); sph(0.36, C.moss(), g, 0, 0.72, 0, 10); sph(0.24, C.moss(), g, 0.22, 0.6, 0.12, 8); return g; },
  conifer: () => { const g = new THREE.Group(); cyl(0.06, 0.08, 0.3, C.bark(), g, 0, 0.15, 0, 6); cone(0.42, 0.55, C.sage(), g, 0, 0.5, 0, 8); cone(0.32, 0.45, C.sage(), g, 0, 0.78, 0, 8); cone(0.2, 0.35, C.sage(), g, 0, 1.02, 0, 8); return g; },
  bush: () => { const g = new THREE.Group(); for (const [x, z, r] of [[0, 0, 0.3], [0.28, 0.1, 0.22], [-0.26, 0.08, 0.22]]) sph(r, C.moss(), g, x, r * 0.8, z, 9); return g; },
  lake: () => { const g = new THREE.Group(); const w = cyl(0.6, 0.6, 0.05, C.water(), g, 0, 0.03, 0, 20); w.scale.z = 0.7; for (const x of [-0.5, -0.42, 0.52]) cyl(0.02, 0.02, 0.3, C.sage(), g, x, 0.15, 0.2, 5); return g; },
  building: () => { const g = new THREE.Group(); box(0.8, 0.5, 0.6, C.bone(), g, 0, 0.25, 0); const r = slab([[-0.48, 0], [0.48, 0], [0, 0.34]], 0.7, C.rust(), g, 0.02); r.position.y = 0.5; box(0.16, 0.28, 0.02, C.dark(), g, -0.15, 0.14, 0.31); box(0.18, 0.14, 0.02, C.water(), g, 0.18, 0.3, 0.31); return g; },
  drone: () => { const g = new THREE.Group(); const b = sph(0.22, C.ochre(), g, 0, 0.3, 0, 12); b.scale.y = 0.6; for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, x = Math.cos(a) * 0.4, z = Math.sin(a) * 0.4; box(0.36, 0.04, 0.06, C.gun(), g, x / 2, 0.3, z / 2).rotation.y = -a; cyl(0.15, 0.15, 0.02, C.steel(), g, x, 0.34, z, 12); } return g; },
  worker: () => { const g = new THREE.Group(); cyl(0.2, 0.24, 0.55, C.blue(), g, 0, 0.42, 0, 10); sph(0.16, toon({ color: 0xe0b890 }), g, 0, 0.84, 0, 10); sph(0.17, C.ochre(), g, 0, 0.9, 0, 10).scale.y = 0.55; for (const x of [-0.1, 0.1]) cyl(0.07, 0.07, 0.24, C.gun(), g, x, 0.1, 0, 6); return g; },
  struct: () => { const g = new THREE.Group(); box(0.6, 0.12, 0.6, C.gun(), g, 0, 0.06, 0); cyl(0.05, 0.07, 0.9, C.steel(), g, 0, 0.55, 0, 8); sph(0.12, C.glow(0xffb040), g, 0, 1.05, 0, 10); box(0.4, 0.04, 0.04, C.steel(), g, 0, 0.8, 0); return g; },
  pin: () => { const g = new THREE.Group(); const c = cone(0.16, 0.5, C.red(), g, 0, 0.25, 0, 10); c.rotation.x = PI; sph(0.24, C.red(), g, 0, 0.62, 0, 12); sph(0.08, C.snow(), g, 0, 0.66, 0.2, 8); return g; },
  beast: () => { const g = new THREE.Group(); const b = sph(0.3, C.coral(), g, 0, 0.42, 0, 12); b.scale.set(1.4, 0.9, 0.9); sph(0.18, C.coral(), g, 0.46, 0.56, 0, 10); for (const [x, z] of [[-0.24, 0.14], [0.24, 0.14], [-0.24, -0.14], [0.24, -0.14]]) cyl(0.06, 0.05, 0.3, C.rust(), g, x, 0.15, z, 6); sph(0.04, C.dark(), g, 0.6, 0.6, 0.08, 6); return g; },
};
export const MARK_NAMES = Object.keys(MARKS);
/** the research / quest icon names that have a 3D model here (story/icons.ts, the talk choices) */
export const ICON3D_ALIAS: Record<string, string> = {
  flask: 'flask', vial: 'flask', crate: 'crate', hammer: 'wrench', wrench: 'wrench', plant: 'bush', sapling: 'tree', bunk: 'bunk', hatch: 'pod', gift: 'gift',
  lens: 'scanner', telescope: 'telescope', arms: 'arm', boot: 'worker', dna: 'helix', pick: 'pick', arcs: 'bolt', bolt: 'bolt', sensor: 'dish', brain: 'brain',
  lock: 'lock', meal: 'meal', badge: 'badge', scroll: 'scroll', medkit: 'medkit',
  // every name in the research atlas (src/research/art/icons.json)
  arm: 'arm', armsocket: 'armsocket', auto: 'auto', battery: 'battery', belt: 'belt', blast: 'blast', bubbles: 'bubbles', capacitor: 'capacitor', chip: 'chip',
  claw: 'claw', core: 'core', cross: 'cross', drill: 'drill', drone: 'drone', drop: 'drop', factory: 'factory', fibre: 'fibre', flame: 'flame', furnace: 'furnace',
  gauge: 'gauge', gear: 'gear', globe: 'globe', harvester: 'harvester', heart: 'heart', hive: 'hive', ingot: 'ingot', log: 'log', moon: 'moon', muscle: 'muscle',
  nodes: 'nodes', piston: 'piston', pole: 'pole', pond: 'lake', regrow: 'regrow', resin: 'resin', rods: 'rods', roots: 'roots', shaft: 'shaft', shield: 'shield',
  slag: 'slag', socket: 'socket', spore: 'spore', sprout: 'sprout', steam: 'steam', swarm: 'swarm', switch: 'switch', template: 'template', tree: 'tree', wheat: 'wheat',
};
/** the state a model needs when it is shown as a plain icon */
export const ICON3D_STATE: Record<string, string> = { battery: '4|ok|false' };

function build(name: string, state: string): THREE.Object3D | null {
  if (name === 'pause' || name === 'x1' || name === 'x2' || name === 'x3') return mTimeKey(name, state === 'on');
  if (name === 'battery') { const [c, l, b] = state.split('|'); return mBattery(Number(c) || 0, l || 'ok', b === 'true'); }
  if (name === 'o2') { const [q, l] = state.split('|'); return mO2(Number(q) || 0, l || 'ok'); }
  if (name === 'dial') return mDial(Number(state) || 0);
  if (name === 'compass') return mCompass();
  if (name === 'globe') return mGlobe();
  if (name === 'wrench') return mWrench();
  if (name === 'close') return mClose();
  if (name === 'coins') return mCoins();
  if (name === 'gift') return mGift();
  if (name === 'bunk') return mBunk();
  if (name === 'helix') return mHelix();
  if (name === 'pick') return mPick();
  if (name === 'bolt') return mBolt();
  if (name === 'dish') return mDish();
  if (name === 'scanner') { const t = TOOL_MODELS.scanner?.(); if (t) { const g = new THREE.Group(); g.add(t); g.userData.iconPose = { yaw: 0.6, pitch: 0.35 }; return g; } }
  const ship: Record<string, () => THREE.Group> = { meal: mMeal, badge: mBadge, flask: mFlask, scroll: mScroll, medkit: mMedkit, film: mFilm, crate: mCrate };
  if (ship[name]) { const g = new THREE.Group(); g.add(ship[name]()); g.userData.iconPose = { yaw: 0.5, pitch: 0.45 }; return g; }
  if (name === 'lock') { const g = new THREE.Group(); g.add(mPadlock()); g.userData.iconPose = { yaw: 0.35, pitch: 0.25 }; return g; }
  const mm = moreModel(name); if (mm) return mm;
  const m = MARKS[name]; if (!m) return null;
  const g = m(); if (!g.userData.iconPose) g.userData.iconPose = { yaw: 0.55, pitch: 0.5 };
  return g;
}
// the HUD is drawn zoomed on big screens (frame8 hudZoom): icons render at device ratio x that zoom
setUiZoom(hudZoom);
const dpr = () => Math.max(1, Math.min(4, (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1) * hudZoom()));
// ICONS v8: the studio (src/ui/icons8) renders every icon now: detailed PBR models, a lighting rig, AO, a thin outline;
// the models above stay as the fallback for names not rebuilt there (converted to physically based materials)
setLegacyIconBuilder((name, state) => build(name, state));
const cache = new Map<string, HTMLCanvasElement>();
/** the older look (toon models through the pixel-art renderIcon), kept for before / after comparisons */
export function legacyHudIconBitmap(name: string, px: number, state = '', o: IconOpts = {}): HTMLCanvasElement | null {
  px = Math.max(8, Math.round(px));
  const key = `${name}|${state}|${px}|${o.yaw ?? ''}|${o.pitch ?? ''}`;
  const hit = cache.get(key); if (hit) return hit;
  const root = build(name, state); if (!root) return null;
  const cv = renderIcon(root, px, { outline: Math.max(1, Math.round(px / 30)), margin: Math.max(1, Math.round(px / 32)), ...o });
  root.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
  cache.set(key, cv);
  return cv;
}
/** the cached bitmap of an icon at px pixels (the ICONS v8 studio) */
const blBm = new Map<string, HTMLCanvasElement>();
export function hudIconBitmap(name: string, px: number, state = '', o: IconOpts = {}): HTMLCanvasElement | null {
  // polish 5: a Blender-made pixel icon where there is one (map markers, crates, faces), a whole multiple of its sprite
  const bk = blKey(name);
  if (bk) { const k = bk + '|' + Math.round(px); let c = blBm.get(k); if (!c) { c = blDraw(document.createElement('canvas'), bk, Math.round(px), 1); blBm.set(k, c); } return c; }
  return iconBitmap(name, px, state, { ...(o.yaw !== undefined ? { yaw: o.yaw } : {}), ...(o.pitch !== undefined ? { pitch: o.pitch } : {}) });
}
/** repaint a canvas with an icon (css px square; rendered at the screen's resolution) */
export function paintHudIcon(cv: HTMLCanvasElement, name: string, css: number, state = '', o: IconOpts = {}) {
  // polish 4: the Blender-made pixel icon where there is one (crisp, a whole multiple of its 32 or 64 px sprite)
  const bk = blKey(name); if (bk) return blDraw(cv, bk, css, dpr());
  const px = Math.round(css * dpr()), bm = hudIconBitmap(name, px, state, o);
  if (cv.width !== px || cv.height !== px) { cv.width = px; cv.height = px; }
  cv.style.width = css + 'px'; cv.style.height = css + 'px'; cv.style.imageRendering = 'auto';
  const c = cv.getContext('2d')!; c.clearRect(0, 0, px, px);
  if (bm) c.drawImage(bm, 0, 0);
  return cv;
}
/** a fresh canvas holding an icon, css px square */
export function hudIcon(name: string, css: number, state = '', cls = '', o: IconOpts = {}): HTMLCanvasElement {
  const cv = document.createElement('canvas'); if (cls) cv.className = cls;
  return paintHudIcon(cv, name, css, state, o);
}
