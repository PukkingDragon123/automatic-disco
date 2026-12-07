// SCREEN SHAKE (V9.md 4): one trauma value for the whole view. Events add trauma (0..1); it drains at 1.5 per second;
// the view moves by trauma² (so small knocks barely register and big ones hit hard), at most 6 px of offset and 1.5° of
// roll at full trauma, scaled by the player's slider (settings.shakeK, 60% by default; off with settings.shake or the
// OS reduced-motion preference). Smooth noise, not white noise: the view sways a few times, it does not buzz.
// Only four things shake: machines of 2 t or more set down, explosions, titan stomps and Teo's storm. Never routine
// placement, building or UI.
//   shakeMachine(massT, d?)       a machine landing (nothing under 2 t; d = metres from the view's focus)
//   shakeExplosion(power, d?)     power 0..1 (a charge ~0.6, the crash ~1)
//   shakeStomp(k, d?)             a titan's foot (k 0..1 by its size)
//   shakeStorm(k)                 Teo's storm: thunder and the lightning strike (k 0..1)
//   addTrauma(t)                  the raw add (clamped to 1)
//   legacyTrauma(a)               the old cam.shake(a) amplitude in metres as trauma (below ~0.08 m: none)
//   applyShake(cam, dist)         offset and roll a camera that has just been aimed (RtsCam, the cinema rig)
//   trauma()                      the current trauma (decayed to now)
import type * as THREE from 'three';
import { shakeK } from '../settings';

const DECAY = 1.5, MAX_PX = 6, MAX_ROLL = (1.5 * Math.PI) / 180;
let tr = 0, last = performance.now();
/** the trauma now (decays by wall-clock time, so two cameras reading it in one frame do not drain it twice) */
export function trauma() {
  const now = performance.now();
  tr = Math.max(0, tr - ((now - last) / 1000) * DECAY);
  last = now;
  return tr;
}
export function addTrauma(t: number) { if (!(t > 0)) return; tr = Math.min(1, trauma() + t); }
/** distance falloff: full within 8 m of the view's focus, gone past 60 m */
const fall = (d = 0) => Math.max(0, Math.min(1, 1 - (d - 8) / 52));

/** a machine set down: only 2 t or more; a 2 t drill a light jolt, a 10 t foundry most of a full one */
export function shakeMachine(massT: number, d = 0) { if (massT >= 2) addTrauma(Math.min(0.75, 0.32 + (massT - 2) * 0.05) * fall(d)); }
export function shakeExplosion(power: number, d = 0) { addTrauma(Math.min(1, 0.3 + power * 0.7) * fall(d * 0.6)); }
export function shakeStomp(k: number, d = 0) { addTrauma(Math.min(0.7, 0.25 + k * 0.45) * fall(d * 0.8)); }
export function shakeStorm(k: number) { addTrauma(Math.min(1, 0.2 + k * 0.8)); }
/** the old camera API's amplitude (metres of jitter) as trauma: the small routine knocks (< 0.08) give none */
export const legacyTrauma = (a: number) => Math.max(0, Math.min(1, (a - 0.08) / 0.45));

// smooth noise: three incommensurate sines per axis with per-axis phases (no allocation, no randomness per frame)
const PH = [0.3, 1.7, 4.1, 2.2, 5.3, 0.9, 3.6, 1.1, 4.8];
const nz = (t: number, i: number) => (Math.sin(t * 13.7 + PH[i * 3]) * 0.5 + Math.sin(t * 23.1 + PH[i * 3 + 1]) * 0.32 + Math.sin(t * 37.9 + PH[i * 3 + 2]) * 0.18);

/** the shake as screen pixels and roll radians right now (0 when there is none) */
export function shakeNow(): { px: number; py: number; roll: number; k: number } {
  const k = trauma() ** 2 * shakeK();
  if (k < 1e-4) return { px: 0, py: 0, roll: 0, k: 0 };
  const t = performance.now() / 1000;
  return { px: MAX_PX * k * nz(t, 0), py: MAX_PX * k * nz(t, 1), roll: MAX_ROLL * k * nz(t, 2), k };
}
/** move an aimed camera by the shake: px offsets at `dist` (its focus distance) and a roll about its view axis */
export function applyShake(cam: THREE.PerspectiveCamera, dist: number) {
  const s = shakeNow(); if (!s.k) return;
  const wpp = (2 * dist * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(1, innerHeight);
  const e = cam.matrixWorld.elements; // the camera's right (0..2) and up (4..6) axes after lookAt
  cam.updateMatrixWorld();
  cam.position.x += (e[0] * s.px - e[4] * s.py) * wpp;
  cam.position.y += (e[1] * s.px - e[5] * s.py) * wpp;
  cam.position.z += (e[2] * s.px - e[6] * s.py) * wpp;
  cam.rotateZ(s.roll);
  cam.updateMatrixWorld();
}
