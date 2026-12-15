// Hollow River's water (DESIGN.md 13): one flat sheet per body at its own level (the river's falls gently to the
// south; the lake's and each wallow's are flat), its shoreline drawn per pixel from the height field, so no grid
// shows and nothing spills out of a bowl. Per pixel: the depth below the surface sets how much of the bed shows
// (clear in the shallows, dark green in the pools, opaque brown in the wallows), ripples drift with the current
// (flow-mapped along the river's own direction, faster over the fords), the sky is mirrored by Fresnel (dimmed
// under overhanging crowns), the sun glints, foam gathers at the shore's lip, over the riffles and round stones.
import * as THREE from 'three';
import { clamp01 } from '../../core/rand';
import type { HollowRiver } from '../game/world';
import type { EnvAssets } from './assets';
import { canopy } from '../../gfx/canopy';

export interface WaterU {
  uDrop: { value: number }; uTime: { value: number }; uDay: { value: number };
  uSunC: { value: THREE.Color }; uSkyZ: { value: THREE.Color }; uSkyH: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 }; uWind: { value: THREE.Vector2 };
}

/** bodies: 0 river, 1 lake, 2 wallow */
export function waterMesh(W: HollowRiver, A: EnvAssets, U: WaterU, hTex: THREE.DataTexture): THREE.Mesh {
  const N = 600, S = 2, M = N / S, VV = M + 1;
  const pos: number[] = [], body: number[] = [], flow: number[] = [], foam: number[] = [], idx: number[] = [];
  const map = new Int32Array(VV * VV).fill(-1);
  const near = new Array<ReturnType<HollowRiver['waterNear']> | null>(VV * VV).fill(null);
  const nearAt = (i: number, j: number) => { const k = j * VV + i; return (near[k] ??= W.waterNear(i * S, j * S)); };
  // stones in the current: foam round them
  const wet = W.rocks.filter(([x, z]) => W.levelAt(x, z) > W.height(x, z));
  const vert = (i: number, j: number, lv: number, b: number) => {
    const k = j * VV + i;
    if (map[k] >= 0) return map[k];
    const x = i * S, z = j * S;
    map[k] = pos.length / 3;
    pos.push(x, lv, z); body.push(b);
    if (b === 0) {
      // the current: along the river's line (south), fastest mid-channel and over the shallow fords
      const e = 1, dx = (W.riverX(z + e) - W.riverX(z - e)) / (2 * e), l = Math.hypot(dx, 1), hw = W.halfW(z);
      const across = clamp01(1 - ((x - W.riverX(z)) / (hw + 3)) ** 2), sp = Math.min(2.2, 0.45 + 1.1 * Math.sqrt(1.35 / W.bedDepth(z)) * (10 / hw)) * (0.25 + 0.75 * across);
      flow.push((dx / l) * sp, (1 / l) * sp);
    } else flow.push(0, 0);
    let f = 0;
    for (const [rx, rz, s] of wet) { const d = Math.hypot(x - rx, z - rz); if (d < s + 2.5) f = Math.max(f, 1 - Math.max(0, d - s * 0.6) / 2.5); }
    foam.push(f);
    return map[k];
  };
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    // a cell is drawn when its body's wet-season surface stands over any corner (with a margin for the slope)
    const n = nearAt(i, j);
    let any = false;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (n.level > W.H[((j + b) * S) * 601 + (i + a) * S] - 0.05) any = true;
    if (!any || !n.real) continue;
    const b = n.lake ? 1 : n.wallow ? 2 : 0;
    // one level for the whole cell's body: the river's own at each vertex (it slopes), flat for lake and wallows
    const lv = (ii: number, jj: number) => (b === 0 ? W.riverLevel(jj * S) : n.level);
    const a0 = vert(i, j, lv(i, j), b), b0 = vert(i + 1, j, lv(i + 1, j), b), c0 = vert(i, j + 1, lv(i, j + 1), b), d0 = vert(i + 1, j + 1, lv(i + 1, j + 1), b);
    idx.push(a0, c0, b0, b0, c0, d0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aBody', new THREE.Float32BufferAttribute(body, 1));
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2));
  g.setAttribute('aFoam', new THREE.Float32BufferAttribute(foam, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const m = new THREE.MeshStandardMaterial({ color: 0x0a1a16, roughness: 0.07, metalness: 0, transparent: true, depthWrite: false });
  const can = { get value() { return canopy.tex; } }, canN = { get value() { return canopy.tex ? canopy.N : 0; } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { tWat: { value: A.water }, uHeight: { value: hTex }, tCan: can, uCanN: canN });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBody, aFoam; attribute vec2 aFlow; uniform float uDrop;\nvarying float vBody, vFoam; varying vec2 vFlow; varying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y -= uDrop * (aBody > 1.5 ? 1.6 : 1.0);\nvBody = aBody; vFoam = aFoam; vFlow = aFlow; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tWat, tCan;
uniform highp sampler2D uHeight;
uniform float uTime, uDay, uCanN;
uniform vec3 uSunC, uSkyZ, uSkyH, uSunDir;
uniform vec2 uWind;
varying float vBody, vFoam; varying vec2 vFlow; varying vec3 vWP;
float terrH(vec2 p) {
  vec2 q = clamp(p, vec2(0.0), vec2(599.999)); ivec2 i = ivec2(floor(q)); vec2 f = q - vec2(i);
  float a = texelFetch(uHeight, i, 0).r, b = texelFetch(uHeight, i + ivec2(1, 0), 0).r, c = texelFetch(uHeight, i + ivec2(0, 1), 0).r, d = texelFetch(uHeight, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec2 wXZ = vWP.xz;
float wD = max(0.0, vWP.y - terrH(wXZ)), wSp = length(vFlow);
float wRiver = step(vBody, 0.5), wMud = step(1.5, vBody);
// the current's ripples, two phases half a cycle apart (no phase is seen stretching), plus the wind's finer ones
float wPh = uTime * 0.42, wP0 = fract(wPh), wP1 = fract(wPh + 0.5), wB = abs(wP0 * 2.0 - 1.0);
vec2 wUV = wXZ * 0.19, wF = vFlow * (0.19 / 0.42);
vec2 wUV0 = wUV - wF * wP0, wUV1 = wUV - wF * wP1 + 0.5;
vec4 wS0 = texture(tWat, wUV0), wS1 = texture(tWat, wUV1);
vec2 wRn = (wS0.rg * (1.0 - wB) + wS1.rg * wB) * 2.0 - 1.0;
vec2 wRw = texture(tWat, wXZ * 0.47 + uWind * uTime * 0.05 + 0.21).rg * 2.0 - 1.0;
vec2 wT = (wRn * wRiver * (0.5 + wSp * 0.3) + wRw * 0.45) * mix(1.0, 0.3, wMud);
vec3 wN = normalize(vec3(wT.x * 0.55, 1.0, -wT.y * 0.55));
// foam: the shore's lip, the riffles over the fords, round stones in the current
float wFo = wS0.a * (1.0 - wB) + wS1.a * wB;
float wFoam = (smoothstep(0.09, 0.0, wD) * 0.6 + smoothstep(0.5, 0.1, wD) * smoothstep(0.8, 1.7, wSp) * 0.85 + vFoam * 0.9) * wFo;
wFoam = smoothstep(0.22, 0.6, wFoam) * (1.0 - wMud);
// what the water carries: olive silt over the shallows, dark green in the pools, the lake darker, the wallows mud
vec3 wCol = mix(vec3(0.045, 0.055, 0.03), vec3(0.012, 0.042, 0.036), smoothstep(0.1, 1.6, wD));
wCol = mix(wCol, vec3(0.01, 0.03, 0.034), step(0.5, vBody) * (1.0 - wMud));
wCol = mix(wCol, vec3(0.07, 0.05, 0.032), wMud);
diffuseColor.rgb = mix(wCol, vec3(0.78, 0.8, 0.77), wFoam);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
{
  vec3 V = normalize(cameraPosition - vWP);
  float mu = max(V.y, 0.25), sig = mix(mix(1.15, 1.6, step(0.5, vBody)), 9.0, wMud);
  float Tm = exp(-wD / mu * sig);
  float F = 0.02 + 0.98 * pow(1.0 - clamp(dot(wN, V), 0.0, 1.0), 5.0);
  F = mix(F, min(1.0, F * 2.4 + 0.04), wMud);
  // the sky mirrored: zenith to horizon and the sun's aureole; trees on the bank darken it
  vec3 R = reflect(-V, wN);
  vec3 sky = mix(uSkyH, uSkyZ, smoothstep(0.0, 0.75, R.y)) + uSunC * pow(max(dot(R, uSunDir), 0.0), 8.0) * 0.06 * uDay;
  if (uCanN > 1.5) sky *= 1.0 - texture(tCan, wXZ / uCanN).g * 0.65;
  vec3 dif = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, spc = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
  float A = 1.0 - Tm * (1.0 - F);
  vec3 C = (dif * (1.0 - Tm) * (1.0 - F) + spc + sky * F) / max(A, 1e-3);
  C = mix(C, dif + spc * 0.3, wFoam);
  A = mix(A, 1.0, wFoam * 0.92) * smoothstep(0.0, 0.02, wD);
  gl_FragColor = vec4(C, A);
}`);
  };
  m.customProgramCacheKey = () => 'extant-water-1';
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 2; mesh.name = 'water'; mesh.receiveShadow = true;
  mesh.userData.noBlur = true;
  return mesh;
}
