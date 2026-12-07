// BEAST JUICE (V9.md 4 "Beasts"): a birth is a puff and a squash; an implant gives sparks, a welder's zap and a 1 s
// glow in its eyes; a rogue episode one red vignette pulse and an alarm bell. All on the game's events (beasts/ranch.ts
// emits beast-born, beast-installed, beast-rogue), drawn with the game's fx particles, the kit's pixel dust and a
// dithered pixel vignette; recorded sounds only (src/juice/sounds.ts).
//   squashCreature(g, c, curve?)   squash-and-spring a creature's mesh (after its own sync each frame)
//   eyeGlow(g, c, ms?, col?)       its eyes glow (glow pixels at the eye bones) for ms, fading over the last third
//   vignette(color?, ms?)          one pulse of a dithered pixel vignette over the whole view
//   installBeastJuice(g)           the event hooks (src/juice/system.ts)
import * as THREE from 'three';
import type { Game } from '../game/game';
import type { Creature } from '../game/creature';
import { juiceNow, placeDust } from '../ui/kit/juice';
import { bayer, P } from '../ui/kit/px';
import { sfx } from '../audio/audio';
import { ranchOf } from '../beasts/ranch';
import { creatureCall } from './sounds';

// ------------------------------------------------------------------ squash (birth: flat to tall to settled in 0.45 s)
const BIRTH: [number, number, number][] = [[0, 0.62, 1.3], [90, 0.8, 1.14], [190, 1.14, 0.93], [300, 0.96, 1.02], [450, 1, 1]];
const sm = (u: number) => u * u * (3 - 2 * u);
function curveAt(K: [number, number, number][], ms: number): [number, number] {
  if (ms <= K[0][0]) return [K[0][1], K[0][2]];
  for (let i = 0; i < K.length - 1; i++) if (ms <= K[i + 1][0]) { const u = sm((ms - K[i][0]) / (K[i + 1][0] - K[i][0])); return [K[i][1] + (K[i + 1][1] - K[i][1]) * u, K[i][2] + (K[i + 1][2] - K[i][2]) * u]; }
  return [1, 1];
}
interface Squash { c: Creature; t0: number; K: [number, number, number][] }
interface Glow { c: Creature; t0: number; ms: number; col: number }
const squashes = new Map<Game, Squash[]>(), glows = new Map<Game, Glow[]>();
const _v = new THREE.Vector3();
/** run every frame after the creatures' own sync (it multiplies the scale their sync just set) */
function tick(g: Game) {
  const now = juiceNow();
  const sq = squashes.get(g);
  if (sq?.length) for (let i = sq.length - 1; i >= 0; i--) {
    const s = sq[i], ms = now - s.t0, end = s.K[s.K.length - 1][0];
    if (ms >= end || s.c.dead || !s.c.mesh.parent) { sq.splice(i, 1); continue; }
    const [y, xz] = curveAt(s.K, ms);
    s.c.mesh.scale.multiply(_v.set(xz, y, xz));
  }
  const gl = glows.get(g);
  if (gl?.length) for (let i = gl.length - 1; i >= 0; i--) {
    const e = gl[i], ms = now - e.t0;
    if (ms >= e.ms || e.c.dead || !e.c.mesh.visible) { gl.splice(i, 1); continue; }
    const k = ms < e.ms * 0.66 ? 1 : 1 - (ms - e.ms * 0.66) / (e.ms * 0.34);
    const rig = e.c.sp.model.rig, bones = e.c.mesh.skeleton?.bones;
    if (!bones || !rig.eyes.length) continue;
    e.c.mesh.updateMatrixWorld();
    for (const eye of rig.eyes) {
      const b = bones[eye.pupil] ?? bones[eye.bone]; if (!b) continue;
      b.getWorldPosition(_v);
      g.fx.burst(_v.x, _v.y, _v.z, 1, e.col, { glow: true, speed: 0.02, up: 0, size: (1.6 + e.c.size * 0.9) * (0.5 + 0.5 * k), life: 0.06, grav: 0 });
    }
  }
}
function hook(g: Game) { if (!squashes.has(g)) { squashes.set(g, []); glows.set(g, []); g.update$.push(() => tick(g)); } }
export function squashCreature(g: Game, c: Creature, K = BIRTH) { hook(g); squashes.get(g)!.push({ c, t0: juiceNow(), K }); }
export function eyeGlow(g: Game, c: Creature, ms = 1000, col = 0x8ff4ff) { hook(g); glows.get(g)!.push({ c, t0: juiceNow(), ms, col }); }

// ------------------------------------------------------------------ the vignette: a dithered pixel edge, one pulse
let vcv: HTMLCanvasElement | null = null, vKey = '';
/** one pulse of a dithered pixel vignette (2 px blocks, the blood ramp), in fast and out slow */
export function vignette(ramp: readonly number[] = P.blood, ms = 1100) {
  if (typeof document === 'undefined') return;
  const S = 4, W = Math.ceil(innerWidth / S), H = Math.ceil(innerHeight / S), key = `${W}x${H}|${ramp[0]}`;
  if (!vcv || !vcv.isConnected) {
    vcv = document.createElement('canvas'); vcv.className = 'jz-vignette';
    vcv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;image-rendering:pixelated;z-index:35;opacity:0';
    document.body.append(vcv); vKey = '';
  }
  if (vKey !== key) {
    vKey = key; vcv.width = W; vcv.height = H;
    const c = vcv.getContext('2d')!, img = c.createImageData(W, H), d = img.data, n = ramp.length;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      // the distance in from the nearest edge, squared off at the corners: a thick band that thins into the view
      const ex = Math.min(x, W - 1 - x) / (W * 0.5), ey = Math.min(y, H - 1 - y) / (H * 0.5), e = Math.min(ex * 1.35, ey * 1.8);
      const a = Math.max(0, 1 - e / 0.42);
      if (a <= 0 || bayer(x, y) >= a * 1.1) continue;
      const col = ramp[Math.max(0, Math.min(n - 1, Math.round((1 - a) * (n - 3)) + 1))], o = (y * W + x) * 4;
      d[o] = (col >> 16) & 255; d[o + 1] = (col >> 8) & 255; d[o + 2] = col & 255; d[o + 3] = Math.round(140 + a * 100);
    }
    c.putImageData(img, 0, 0);
  }
  vcv.getAnimations().forEach((a) => a.cancel());
  vcv.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0.85, offset: 0.35 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
}

// ------------------------------------------------------------------ the hooks
export function installBeastJuice(g: Game) {
  const cOf = (id: number) => ranchOf(g)?.rtOf(id)?.c ?? null;
  g.on('beast-born', (e: { id: number }) => {
    const c = cOf(e.id); if (!c) return;
    squashCreature(g, c);
    // the puff: fur-pale dust round the newborn and a soft pixel ring on screen
    g.fx.burst(c.x, c.y + c.size * 0.3, c.z, 12, 0xe8dcc4, { speed: 1.1, up: 1.1, size: 3, life: 0.9, grav: 0.6, spread: 0.4 });
    const [sx, sy, ok] = g.screenOf(c.x, c.y + 0.05, c.z);
    if (ok) placeDust(sx, sy, 0.22, { ground: 'sand', sound: false, scale: 0.8 });
    const v = g.audible(c.x, c.z);
    if (v > 0.02) { sfx('birth', Math.max(0.6, c.size), 0.8 * v); setTimeout(() => creatureCall(c, 0.5 * v), 380); }
  });
  g.on('beast-installed', (e: { id: number; part: string }) => {
    const c = cOf(e.id); if (!c) return;
    // the last weld: a shower of sparks off the seat, the zap, and the eyes light up for a second
    const y = c.y + c.size * 0.55;
    for (let i = 0; i < 3; i++) g.fx.spray(c.x, y, c.z, Math.cos(i * 2.1), 1.3, Math.sin(i * 2.1), 10, 0xffc860, { glow: true, speed: 4, size: 1.8, life: 0.55, grav: 9, cone: 0.8 });
    g.fx.burst(c.x, y, c.z, 6, 0x9ef0ff, { glow: true, speed: 1.6, up: 0.6, size: 2.4, life: 0.35, grav: 0 });
    eyeGlow(g, c, 1000);
    squashCreature(g, c, [[0, 1, 1], [70, 0.9, 1.06], [170, 1.05, 0.98], [300, 1, 1]]);
    const v = g.audible(c.x, c.z);
    if (v > 0.02) { sfx('weld', 1, 0.8 * v); sfx('zap', 0.8, 0.6 * v); }
  });
  g.on('beast-rogue', (e: { id: number }) => {
    const c = cOf(e.id);
    vignette(P.blood, 1100);
    sfx('alarm-bell', 1, 0.75);
    if (c) { creatureCall(c, 0.9 * Math.max(0.4, g.audible(c.x, c.z))); g.fx.burst(c.x, c.y + c.size * 0.8, c.z, 8, 0xd8553c, { speed: 1.4, up: 1.4, size: 2.4, life: 0.6, grav: 3 }); }
  });
}
