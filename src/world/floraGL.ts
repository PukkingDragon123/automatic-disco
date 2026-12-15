// Flora shaders. The 3D material patches MeshLambertMaterial (sun, sky light, shadows): instances are placed by
// position + yaw + scale, bend in the shared wind field plus the physics field (floraField) with the bend angle
// growing toward the tip, leaves flutter, petals open and close, pods breathe; eaten, moss-withered, grafted,
// dissolving and tinted plants come from a per-plant state texture. Leaves are lit with crown-blended normals and a
// little light through them, cut out of a mip-safe alpha. Crown foliage masses (MASS) wear the painted spray with the
// crown's deep shade between the leaves, and the leaves are cut out along the masses' silhouettes (where the surface
// turns away from the eye), so a solid low-poly crown keeps a leafy edge; the crowns' fringe cards show on high
// quality only (uFringe). The card material is the farthest LOD (the painted sprites, past ~120 m, leaning back toward
// the camera) and the ground-cover decals. LODs switch per plant at its own distance (a screen-door band).
// Both write the G-buffer: bark, caps and other solids are outlined with their creases, foliage by its silhouette
// (post.ts reads the flag as a level); the cards are not outlined; glowing parts flag bloom.
import * as THREE from 'three';
import { GN_DECL } from '../gfx/gbuf';
import { SHADER_NOISE, FOW_FN, WIND_FN } from './glsl';
import { FLORA_ATLAS, FLORA_ATLAS_H } from './floraTex';

/**
 * Per-plant state texture (3 texels per plant, 512 wide):
 *   A = (bio, graft 0..1, dissolve 0..1, grow 0..1)
 *   B = (tint r, tint g, tint b, faction * 64 + tint amount * 63)
 *   C = (trap closure 0..1 (snap traps, sundews), -, -, -)
 */
export const STATE_W = 512;
const STATE_FN = /* glsl */`
uniform sampler2D uState;
vec4 stateA(float id) { if (id < -0.5) return vec4(1.0, 0.0, 0.0, 1.0); int i = int(id + 0.5) * 3; return texelFetch(uState, ivec2(i % ${STATE_W}, i / ${STATE_W}), 0); }
vec4 stateB(float id) { if (id < -0.5) return vec4(0.0); int i = int(id + 0.5) * 3 + 1; return texelFetch(uState, ivec2(i % ${STATE_W}, i / ${STATE_W}), 0); }
vec4 stateC(float id) { if (id < -0.5) return vec4(0.0); int i = int(id + 0.5) * 3 + 2; return texelFetch(uState, ivec2(i % ${STATE_W}, i / ${STATE_W}), 0); }
bool isK(float k, float v) { return abs(k - v) < 0.5; }
`;

/** grafted plants (game/hive.ts): steel sheathes the plant from the root up, riveted bands, crystal facets, veins
 *  pulsing in the owner's colour; an absorbed plant dissolves away in sparks. q: a texel-ish lattice, up: 0 root..1 top */
const GRAFT_3D = /* glsl */`
vec3 graftE = vec3(0.0);
if (vGraft.x > 0.0 || vGraft.z > 0.0) {
  vec3 q = floor(vLocal * 46.0);
  float up = vUp;
  vec3 gc = uGraftCol[int(clamp(vGraft.y + 0.5, 0.0, 3.0))];
  if (vGraft.x > 0.0 && up < vGraft.x * 1.3 - 0.15) {
    float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.46, 0.50) * (0.5 + l * 1.7), 0.6) * mix(vec3(1.0), gc, 0.1);
    float bm = mod(q.y + floor(vBase.x * 7.0), 9.0);
    if (bm < 1.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.84, 0.88), 0.7);
    else if (bm < 2.0) { diffuseColor.rgb *= 0.45; if (h2(q.xz) > 0.72) { diffuseColor.rgb = vec3(0.92, 0.95, 0.97); graftE += gc * 0.25; } }
    float hv = h2(floor(vLocal.xz * 11.0) + 3.0);
    if (hv > 0.8 && h2(floor(vLocal.yy * 9.0) + 9.0) > 0.3) {
      float pulse = fract(up * 1.6 - uTime * 0.45 + hv * 7.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, gc, 0.6); graftE += gc * (0.3 + 1.6 * smoothstep(0.82, 1.0, pulse));
    }
    if (h2(q.xy + q.z * 7.0 + 21.0) > 0.95) { diffuseColor.rgb = mix(gc, vec3(1.0), 0.45); graftE += gc * 0.5; }
    if (vGraft.x < 1.0 && up > vGraft.x * 1.3 - 0.3) graftE += gc * 1.2;
  }
  if (vGraft.z > 0.0) {
    float dn = h2(q.xy + q.z * 3.1 + 13.0) * 0.65 + up * 0.35;
    if (dn < vGraft.z * 1.05) discard;
    if (dn < vGraft.z * 1.05 + 0.08) graftE += gc * 2.2;
  }
}
`;

// ------------------------------------------------------------------------------------------------ 3D
/**
 * The canopy cutaway: growth between the camera and the focus (the golem) is cut away inside a cone that widens
 * toward the camera, and tall growth standing right over the focus is cut above its head, so the player always sees
 * the golem and the ground round it. The cut drops leaf-sized cells of the growth (anchored in the world, never a
 * screen pattern), more of them deeper in the cut; trunks and stems stay (the plant reads as cut back to its frame). Nothing renders inside 1.5 m of the
 * camera. uCut = (on, focus radius, near radius, 0); uFocus = the focus point (world).
 */
const CUT_PARS = /* glsl */`
uniform vec3 uFocus; uniform vec4 uCut;
float stip(vec3 P, float k) {
  // leaf-sized world cells (about 14 cm) drop out at random as the cut deepens
  if (k > 0.9) return 1.0;
  if (k < 0.1) return 0.0;
  vec3 q = floor(P * 7.0);
  return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453) < k ? 1.0 : 0.0;
}
float cutAt(vec3 P, vec3 C) {
  if (uCut.x < 0.5) return 0.0;
  vec3 F = uFocus + vec3(0.0, 0.9, 0.0), D = F - C;
  float t = dot(P - C, D) / max(1e-4, dot(D, D));
  float k = 0.0;
  if (t > 0.0 && t < 1.04) {
    float R = mix(uCut.z, uCut.y, clamp(t, 0.0, 1.0)), d = length(P - (C + D * t));
    k = 1.0 - clamp((d - R * 0.85) / (R * 0.3), 0.0, 1.0);
  }
  // tall growth over the focus: cut above head height
  vec2 hz = P.xz - uFocus.xz;
  float near = 1.0 - clamp((length(hz) - uCut.y * 0.7) / (uCut.y * 0.3), 0.0, 1.0);
  k = max(k, near * clamp((P.y - uFocus.y - 1.3) / 0.8, 0.0, 1.0));
  return floor(k * 4.0 + 0.5) / 4.0;
}
`;

const VERT_PARS_3D = /* glsl */`
attribute vec4 aW; attribute vec4 aP;
attribute vec4 iA; attribute vec4 iB;
uniform float uTime, uN, uH, uFlex, uPushK, uGround, uBob, uDay, uFringe;
uniform vec3 uCamPos; uniform vec4 uLod3;
varying vec3 vFill;
// seasons: A = (bloom, highsun, ember, frost), B = (eclipse, bloodtide, monsoon, thaw); per batch: deciduous, fungus,
// small herb
uniform vec4 uSeasonA, uSeasonB; uniform float uDecid, uFungus, uSmall;
varying float vLeafR;
uniform sampler2D uMoss, uField;
uniform vec3 uBloom[8];
varying float vWither, vUp, vTr, vTintK, vPushG; varying vec2 vFade; varying vec3 vWorld;
varying vec4 vGraft; varying vec3 vBase, vLocal, vTint, vBloom;
flat varying float vKind;
${SHADER_NOISE}
${WIND_FN}
${STATE_FN}
vec3 rotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x - s * v.z, v.y, s * v.x + c * v.z); }
`;
/** the instance transform, growth state and motion (shared by colour and depth passes) */
const VERT_MAIN_3D = /* glsl */`
vec3 base = iA.xyz;
float yaw = iA.w, sc = iB.x, seed = fract(iB.z), flex = iB.w, ph = seed * 6.2831, t = uTime;
vec4 sA = stateA(iB.y), sB = stateB(iB.y);
float mc = texture2D(uMoss, base.xz / uN).r;
float bio = sA.r;
float wither = clamp(max(1.0 - bio, (mc - 0.4) * 1.8), 0.0, 1.0);
if (uGround > 0.5) wither = mc > 0.3 ? 1.0 : 0.0;
float bB = floor(sB.a * 255.0 + 0.5);
vGraft = vec4(sA.g, floor(bB / 64.0), sA.b, sA.a);
vTint = sB.rgb; vTintK = mod(bB, 64.0) / 63.0;
vBloom = uBloom[int(clamp(floor(iB.z), 0.0, 7.0))];
vWither = wither; vBase = base; vKind = aP.w; vLocal = position; vLeafR = fract(aW.w * 7.31 + seed * 3.7);
// a foliage mass carries its deep fill colour in the pivot
vFill = aP.xyz;
vUp = clamp(position.y / max(0.05, uH), 0.0, 1.0);
float grow = sA.a * (uGround > 0.5 ? (1.0 - wither) : (1.0 - wither * 0.45) * step(0.02, bio));
// frost: herbs die back toward their dormant crowns
grow *= 1.0 - uSmall * uSeasonA.w * 0.35;
vec3 p = position;
float kind = aP.w;
// the crowns' leaf-card fringe (pivot y FRINGE_Y) only on high quality: collapsed to a point otherwise
if (isK(kind, 1.0) && aP.y < -50.0) grow *= step(0.5, uFringe);
// petals open by day and close at night; pods, bulbs and caps breathe round their pivot; trap lobes snap shut on
// their hinge and tentacles curl in when prey comes near (closure from the per-plant state)
float closure = stateC(iB.y).r;
if (isK(kind, 2.0) || isK(kind, 7.0)) {
  vec3 d = p - aP.xyz; float o = max(clamp(uDay * 1.15 - 0.05, 0.0, 1.0), uSeasonA.x * 0.85) * (1.0 - uSeasonB.x) * (0.96 + 0.04 * sin(t * 0.45 + ph + aW.w * 1.5));
  float k = mix(0.32, 1.0, o);
  // how many flowers are out: a few between seasons, all in the bloom, none in the frost
  float hp = fract(sin(dot(aP.xyz, vec3(12.9898, 78.233, 37.719)) + seed * 13.1) * 43758.5453);
  float keep = step(hp, 0.62 + 0.38 * uSeasonA.x - 0.64 * uSeasonA.w);
  d.xz *= k; d.y += (1.0 - k) * length(d.xz) * 1.1; p = aP.xyz + d * keep;
} else if ((isK(kind, 3.0) || isK(kind, 4.0)) && dot(aP.xyz, aP.xyz) > 0.0) {
  p = aP.xyz + (p - aP.xyz) * (1.0 + sin(t * (1.4 + uFungus * uSeasonB.y * 2.0) + ph) * (kind < 3.5 ? 0.06 : 0.018 + uFungus * uSeasonB.y * 0.07));
} else if (isK(kind, 8.0) || isK(kind, 16.0)) {
  float az = aW.w * 6.2831; vec3 ax = vec3(cos(az), 0.0, sin(az));
  float c0 = cos(aW.z * closure * 0.95), s0 = sin(aW.z * closure * 0.95);
  vec3 d = p - aP.xyz; p = aP.xyz + d * c0 + cross(ax, d) * s0 + ax * dot(ax, d) * (1.0 - c0);
} else if (isK(kind, 9.0) || isK(kind, 12.0)) {
  float az = aW.w * 6.2831; vec3 ax = vec3(cos(az), 0.0, sin(az)); float a = (closure * 1.3 + 0.12 * sin(t * 0.8 + ph)) * aW.z;
  float c0 = cos(a), s0 = sin(a);
  vec3 d = p - aP.xyz; p = aP.xyz + d * c0 + cross(ax, d) * s0 + ax * dot(ax, d) * (1.0 - c0);
} else if (isK(kind, 11.0)) {
  p.y += sin(t * 1.7 + ph + p.x * 20.0) * 0.002;
}
// high sun: leaves wilt and curl down at their tips; eclipse: they fold down for the long night
if (isK(kind, 1.0) && uGround < 0.5) p.y -= aW.z * (uSeasonA.y * 0.035 + uSeasonB.x * 0.05) * min(1.0, uH);
p *= sc * grow;
float Hh = max(0.05, uH * sc * grow);
p = rotY(p, yaw);
vec3 nW = rotY(normal, yaw);
// bend: the wind field plus the physics field (springy push-aside, trampling), the angle growing toward the tip
vec3 wnd = windAt(base.xz, t);
vec4 fld = texture2D(uField, (base.xz + p.xz * uGround) / uN);
vec2 fb = (fld.xy - 0.5) * 4.0;
// floating growth (lily pads) drifts aside from whatever wades through
p.xz += fb * 0.1 * uBob;
vTr = fld.z;
// (look3) ground cover held fully flat (a room's floor stands on it) lies down to a hand's height, not through the boards
p.y *= 1.0 - 0.85 * step(0.5, uGround) * smoothstep(0.8, 1.0, fld.z);
// at night, growth that is being pushed (something walking through it) lights up in the biome's glow
vPushG = clamp(length(fb) * 0.7 - fld.z * 1.2 - 0.06, 0.0, 1.0);
vec2 bend = (wnd.xy * flex * uFlex + fb * uPushK) * (1.0 + uSeasonB.z * 0.8);
bend += uWindDir * sin(t * (0.6 + uFlex * 0.8) + ph) * 0.05 * uWind * (0.35 + wnd.z) * uFlex;
// limbs swing out of phase with each other (phase continuous along a limb so joints never tear)
float bp = dot(position, vec3(2.1, 1.3, 2.7)) + ph;
bend += vec2(sin(t * 1.7 + bp), cos(t * 1.43 + bp * 1.3)) * 0.06 * aW.y * uWind * (0.3 + wnd.z);
float bl = length(bend);
vec2 bd = bl > 1e-4 ? bend / bl : vec2(1.0, 0.0);
float th = min(bl, 1.45) * aW.x;
float a0 = dot(p.xz, bd), cth = cos(th), sth = sin(th);
float a1 = a0 * cth + p.y * sth, y1 = -a0 * sth + p.y * cth;
p.xz += bd * (a1 - a0); p.y = y1;
// leaves and petals flutter in the gusts
if ((kind > 0.5 && kind < 3.5) || isK(kind, 7.0) || isK(kind, 10.0) || isK(kind, 14.0) || isK(kind, 15.0)) p += nW * sin(t * (7.0 + seed * 4.0) + aW.w * 37.0 + base.x * 1.3) * aW.z * (isK(kind, 10.0) ? 0.035 : 0.022) * (0.3 + wnd.z) * uWind * min(1.0, Hh);
p.y += sin(t * 1.2 + ph) * 0.02 * uBob;
vec3 transformed = base + p;
vWorld = transformed;
// LOD band: faded in over uLod3.xy (from the finer LOD), out over uLod3.zw (to the coarser one)
float cd = distance(uCamPos, base);
vFade = vec2(smoothstep(uLod3.x, uLod3.y, cd), smoothstep(uLod3.z, uLod3.w, cd));
`;
const FRAG_PARS_3D = /* glsl */`
uniform sampler2D uBark, uVis; uniform float uN, uTime, uGround, uDay; uniform vec3 uDark; uniform vec3 uGraftCol[4];
uniform vec4 uSeasonA, uSeasonB; uniform float uDecid, uFungus, uSmall; uniform vec3 uAutumn[4];
varying float vLeafR;
varying vec3 vFill;
bool isK(float k, float v) { return abs(k - v) < 0.5; }
varying float vWither, vUp, vTr, vTintK, vPushG; varying vec2 vFade; varying vec3 vWorld;
varying vec4 vGraft; varying vec3 vBase, vLocal, vTint, vBloom;
flat varying float vKind;
uniform vec3 uCamPos, uNightGlow, uGlowHue; uniform sampler2D uGlowPool; uniform float uNightK;
${SHADER_NOISE}
${FOW_FN}
${CUT_PARS}
`;
/** texel lookup (bark slots tile vertically in their own texture), mip-safe alpha cut, LOD dither */
const FRAG_TEX_3D = /* glsl */`
float bay = ign(gl_FragCoord.xy);
if (bay >= vFade.x || bay < vFade.y) discard;
bool barkK = vKind < 0.5 || (vKind > 4.5 && vKind < 5.5), massK = isK(vKind, 13.0);
// Blender-built plants (floraGlb) carry u + 2: everything they wear, bark included, is on the flora atlas
bool glbT = vMapUv.x > 1.5;
vec2 uvA = glbT ? vMapUv - vec2(2.0, 0.0) : vMapUv;
// (foliage masses keep their painted leaves a mip sharper: far crowns stay leafy instead of averaging to a flat tone)
vec4 tB = texture2D(uBark, vMapUv), tA = texture2D(map, uvA, massK ? -1.0 : 0.0);
vec4 texel = (barkK && !glbT) ? tB : tA;
// mip-safe coverage: thin leaflets stay a solid silhouette far away
vec2 dd = fwidth(uvA) * vec2(${FLORA_ATLAS.toFixed(1)}, ${FLORA_ATLAS_H.toFixed(1)});
float alM = texel.a * (1.0 + max(0.0, log2(max(max(dd.x, dd.y), 1.0))) * 0.42);
if (!barkK && !massK && !isK(vKind, 4.0) && !isK(vKind, 6.0) && !isK(vKind, 11.0) && !isK(vKind, 12.0) && alM < 0.5) discard;
// ember drops the deciduous leaves, frost leaves the crowns bare
if (uGround < 0.5 && uDecid > 0.5 && (isK(vKind, 1.0) || massK) && vLeafR < uSeasonA.z * 0.55 + uSeasonA.w * 0.92) discard;
`;

export interface FloraUniforms { [k: string]: THREE.IUniform }

/** the 3D flora material (one per batch: uH, uFlex, uPushK, uGround differ) */
/**
 * A posed, cut plant (physics felling, src/world/fell.ts): `clip` = (lowest y, highest y, bark only if > 0.5, still if
 * > 0.5), in the plant's own metres up its stem before the yaw (as grown: position * scale * growth). Fragments outside the slab are cut
 * away (a stump keeps what is under the cut, the felled tree what is over it; a limbed trunk keeps only its bark), a
 * still plant does not bend in the wind, and vWorld follows the object's pose (the canopy cutaway sees where the
 * leaves really are once the tree lies on the ground).
 */
const clipVert = (s: string) => s
  .replace('float bl = length(bend);', 'bend *= 1.0 - uClip.w;\nfloat bl = length(bend);')
  .replace('vec3 transformed = base + p;\nvWorld = transformed;', 'vec3 transformed = base + p;\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvClip = position * sc * grow;');
const CLIP_PARS = 'uniform vec4 uClip; varying vec3 vClip;\n';
const CLIP_FRAG = 'if (vClip.y < uClip.x || vClip.y > uClip.y || (uClip.z > 0.5 && vKind > 0.5)) discard;\n';
/** a still (felled: falling or down) plant is the thing being watched: the canopy cutaway leaves its crown alone */
const clipCut = (s: string) => s.replace('&& stip(vWorld, cutAt(vWorld, uCamPos)) > 0.5', '&& uClip.w < 0.5 && stip(vWorld, cutAt(vWorld, uCamPos)) > 0.5')
  .replace('float ck = cutAt(vWorld, uCamPos);', 'float ck = uClip.w < 0.5 ? cutAt(vWorld, uCamPos) : 0.0;');
export function plant3dMaterial(U: FloraUniforms, atlas: THREE.Texture, local: { uH: number; uFlex: number; uPushK: number; uGround?: boolean; uBob?: number; lod: THREE.IUniform; decid?: boolean; fungus?: boolean; small?: boolean; clip?: THREE.IUniform<THREE.Vector4>; glow?: number }): { mat: THREE.MeshLambertMaterial; depth: THREE.MeshDepthMaterial } {
  const LU: FloraUniforms = { ...U, uH: { value: local.uH }, uFlex: { value: local.uFlex }, uPushK: { value: local.uPushK }, uGround: { value: local.uGround ? 1 : 0 }, uBob: { value: local.uBob ?? 0 }, uLod3: local.lod, uDecid: { value: local.decid ? 1 : 0 }, uFungus: { value: local.fungus ? 1 : 0 }, uSmall: { value: local.small ? 1 : 0 }, uGlowHue: { value: local.glow !== undefined ? new THREE.Color(local.glow).convertSRGBToLinear() : new THREE.Color(0) } };
  const clip = !!local.clip;
  if (local.clip) LU.uClip = local.clip;
  const VM = clip ? clipVert(VERT_MAIN_3D) : VERT_MAIN_3D, VP = clip ? VERT_PARS_3D + CLIP_PARS : VERT_PARS_3D, FP = clip ? FRAG_PARS_3D + CLIP_PARS : FRAG_PARS_3D, FC = clip ? CLIP_FRAG : '';
  const m = new THREE.MeshLambertMaterial({ map: atlas, side: THREE.DoubleSide, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, LU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VP)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = rotY(normal, iA.w);')
      .replace('#include <begin_vertex>', VM);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FP)
      .replace('void main() {', GN_DECL + 'void main() {')
      .replace('#include <map_fragment>', `${FC}${FRAG_TEX_3D}
if (distance(vWorld, uCamPos) < 1.5) discard;
// the near-camera cut stipples the soft parts away in 2x2 clusters: the clusters left standing carry no ink (else
// every one of them would be ringed in black, a dark checker over the view)
float inkCut = 0.0;
if (uGround < 0.5 && (isK(vKind, 1.0) || isK(vKind, 2.0) || isK(vKind, 7.0) || isK(vKind, 10.0) || vKind > 13.5 || massK)) {
  float ck = cutAt(vWorld, uCamPos);
  if (stip(vWorld, ck) > 0.5) discard;
  inkCut = step(0.1, ck);
}
if (massK) {
  // a foliage mass: between the painted leaves, the crown's deep shade; along the silhouette (the surface turning
  // away from the eye) the gaps are cut out, so the edge is leaves against the sky; inside faces are the deep shade
  float ndv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
  if (alM < 0.5) { if (ndv < 0.36) discard; texel.rgb = vFill; }
  // and leaf-sized cells drop out toward the rim at any range, so no outline is a straight polygon edge
  vec3 qc = floor(vLocal * 11.0);
  if (h2(qc.xy + qc.z * 7.13 + 3.0) < (1.0 - smoothstep(0.08, 0.5, ndv)) * 0.85) discard;
  if (!gl_FrontFacing) texel.rgb = vFill * 0.7;
}
diffuseColor.rgb *= texel.rgb;
if (isK(vKind, 7.0)) diffuseColor.rgb *= vBloom * 1.25;
{
  // the seasons on the growth: autumn colour, sun-cured grass and curled leaves, frost-browned herbs with rimed
  // tips, fresh thaw growth, the monsoon's wet sheen, fungi flushing blood red in the bloodtide
  float lumS = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  if (isK(vKind, 1.0) || massK) {
    vec3 aut = uAutumn[int(floor(vLeafR * 3.99))] * (0.45 + lumS * 1.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, aut, uSeasonA.z * (uGround > 0.5 ? 0.35 : uDecid > 0.5 ? 0.85 : 0.3));
    vec3 straw = vec3(0.6, 0.5, 0.28) * (0.45 + lumS * 1.3);
    diffuseColor.rgb = mix(diffuseColor.rgb, straw, uSeasonA.y * (uGround > 0.5 ? 0.6 : 0.22) + uSeasonA.w * (uGround > 0.5 ? 0.5 : 0.45 * uSmall));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.88, 0.93) * (0.6 + lumS), uSeasonA.w * vUp * 0.4);
    diffuseColor.rgb *= 1.0 + uSeasonB.w * 0.12;
  }
  diffuseColor.rgb *= 1.0 - uSeasonB.z * 0.12;
  if (uFungus > 0.5 && (isK(vKind, 3.0) || isK(vKind, 4.0))) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.04, 0.05) * (0.6 + lumS * 1.4), uSeasonB.y * 0.6);
}
float lumW = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lumW) * vec3(0.62, 0.5, 0.36), vWither * 0.85);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lumW) * vTint * 1.7, vTintK);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lumW) * vec3(0.95, 0.85, 0.55), vTr * 0.35);
${GRAFT_3D}`)
      .replace('#include <normal_fragment_begin>', `float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
vec3 normal = normalize(vNormal + vec3(0.0, 1e-5, 0.0));
if (vKind < 0.5 || (vKind > 3.5 && vKind < 6.5) || (vKind > 10.5 && vKind < 12.5)) normal *= faceDirection;
vec3 nonPerturbedNormal = normal;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float night = 1.0 - uDay;
// (a breath of light through thin leaves: enough to keep a shaded crown from going dead, not a glow in its own colour)
float sss = ((vKind > 0.5 && vKind < 3.5) || (vKind > 6.5 && vKind < 10.5) || vKind > 14.5) ? 0.06 : isK(vKind, 13.0) ? 0.04 : 0.02;
totalEmissiveRadiance += diffuseColor.rgb * sss * (1.0 - vWither * 0.6) + graftE;
// lures and glowing tissue: dim by day, bright at night
float ecl = 1.0 + uSeasonB.x * 2.5;
if (uFungus > 0.5 && uSeasonB.y > 0.0 && (isK(vKind, 3.0) || isK(vKind, 4.0))) { float sp = h2(floor(vLocal.xz * 55.0) + floor(vLocal.y * 55.0) * 7.0); if (sp > 0.8) totalEmissiveRadiance += vec3(1.0, 0.1, 0.08) * uSeasonB.y * (0.5 + 0.6 * sin(uTime * 3.0 + sp * 40.0)); }
if (isK(vKind, 3.0)) totalEmissiveRadiance += ecl * diffuseColor.rgb * (0.2 + 0.55 * night) * (0.85 + 0.3 * sin(uTime * 1.4 + vBase.x * 2.0)) * (1.0 - vWither);
if (isK(vKind, 6.0)) totalEmissiveRadiance += ecl * diffuseColor.rgb * (0.4 + 0.4 * night);
// vein tissue (Blender plants: trap throats, pitcher rims and lids, pad veins, flower hearts, sail veins): only the
// drawing's GLOW texels glow (alpha 255; the rest of a vein drawing is 200, every other drawing 255)
float veinM = smoothstep(0.84, 0.97, texel.a);
if (isK(vKind, 10.0)) totalEmissiveRadiance += ecl * diffuseColor.rgb * ((0.12 + 0.55 * night) * mix(0.3, 1.0, veinM) + (glbT ? veinM * 1.8 * night * night : 0.0));
if (vKind > 14.5) totalEmissiveRadiance += ecl * diffuseColor.rgb * veinM * (0.04 + 0.9 * night * night) * (0.85 + 0.15 * sin(uTime * 1.1 + vBase.z * 1.3 + vBase.x)) * (1.0 - vWither);
// touched at night: the biome's glow kindles softly in growth something walks through, a few pixel clusters brighter
if (vPushG > 0.0 && night > 0.05 && !(vKind < 0.5 || (vKind > 3.5 && vKind < 5.5))) totalEmissiveRadiance += uNightGlow * night * vPushG * (h2(floor(vLocal.xz * 40.0) + floor(vLocal.y * 40.0) * 3.0) < vPushG * 0.3 ? 0.5 : 0.1);
// the lantern kinds glow softly all over at night in their species' hue, following the drawing's light tones (veins,
// ribs, rims), and more strongly underneath (leaves, petals, lobes, caps)
if (night > 0.05 && uGlowHue.r + uGlowHue.g + uGlowHue.b > 0.0 && ((vKind > 0.5 && vKind < 2.5) || isK(vKind, 4.0) || isK(vKind, 8.0) || isK(vKind, 10.0) || vKind > 14.5)) {
  float tl = dot(texel.rgb, vec3(0.3, 0.59, 0.11));
  totalEmissiveRadiance += uGlowHue * night * (gl_FrontFacing ? 0.02 + tl * 0.25 : 0.12 + 0.18 * veinM) * (1.0 - vWither);
}
// the glow pools light the growth standing in them from below: stems, the undersides of leaves, the lower foliage
if (uNightK > 0.01) {
  vec4 gpl = texture2D(uGlowPool, vWorld.xz / uN);
  if (gpl.a > 0.01) {
    float hgt = clamp(1.0 - (vWorld.y - vBase.y) / 1.8, 0.0, 1.0), below = 0.4 + 0.6 * clamp(-inverseTransformDirection(normal, viewMatrix).y, 0.0, 1.0);
    totalEmissiveRadiance += diffuseColor.rgb * gpl.rgb * (hgt * hgt * below * uNightK * 1.8) * (1.0 - vWither * 0.7);
  }
}
if (isK(vKind, 11.0)) totalEmissiveRadiance += diffuseColor.rgb * 0.25;
if (isK(vKind, 12.0)) totalEmissiveRadiance += ecl * diffuseColor.rgb * (0.2 + 0.6 * night) * (0.85 + 0.3 * sin(uTime * 2.1 + vBase.z * 3.0));
// bioluminescent tissue (Blender plants: weeper strand tips, fiddlehead hearts, gills, lantern bulbs, polyps, eyes):
// pale by day, glowing at night with a slow breath
if (isK(vKind, 14.0)) totalEmissiveRadiance += ecl * diffuseColor.rgb * (0.03 + 1.2 * night * night) * (0.85 + 0.15 * sin(uTime * 1.3 + vBase.x * 1.7 + vBase.z)) * (1.0 - vWither);`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
gl_FragColor.rgb = applyFow(gl_FragColor.rgb, vBase);
// ink: solids (bark, caps, stems, crystals, lobes, tentacles, veins) outlined with their creases, the foliage and
// soft parts by their silhouette only (a crease line between every leaf would be noise)
// (a mushroom is solid throughout: its glowing gills are creased against the cap's rim too, a crisp ring under it)
float outl = (isK(vKind, 0.0) || isK(vKind, 4.0) || isK(vKind, 5.0) || isK(vKind, 6.0) || isK(vKind, 8.0) || isK(vKind, 9.0) || vKind > 14.5 || uFungus > 0.5) ? 1.0 : 0.5 * (1.0 - inkCut);
float emit = (isK(vKind, 3.0) || isK(vKind, 6.0) || ((isK(vKind, 10.0) || isK(vKind, 12.0) || isK(vKind, 14.0) || (vKind > 14.5 && veinM > 0.5) || vPushG > 0.3) && uDay < 0.5) || dot(graftE, graftE) > 0.04) ? 32.0 : 0.0;
gNormal = vec4(inverseTransformDirection(normal, viewMatrix) * 0.5 + 0.5, outl + emit);`);
    if (clip) sh.fragmentShader = clipCut(sh.fragmentShader);
  };
  m.customProgramCacheKey = () => clip ? 'oddworld-flora3d-clip' : 'oddworld-flora3d';
  (m as any).__gb = true; // writes gNormal itself

  const d = new THREE.MeshDepthMaterial({ map: atlas, depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  d.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, LU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VP)
      .replace('#include <begin_vertex>', VM);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FP)
      .replace('#include <map_fragment>', `${FC}${FRAG_TEX_3D}
// foliage masses cast dappled shade: the light passes between their painted leaves
if (massK && alM < 0.5) discard;
if (vGraft.z > 0.0) { vec3 q = floor(vLocal * 46.0); if (h2(q.xy + q.z * 3.1 + 13.0) * 0.65 + vUp * 0.35 < vGraft.z * 1.05) discard; }`)
      .replace('#include <alphatest_fragment>', '');
  };
  d.customProgramCacheKey = () => clip ? 'oddworld-flora3d-depth-clip' : 'oddworld-flora3d-depth';
  return { mat: m, depth: d };
}

// ------------------------------------------------------------------------------------------------ cards
/**
 * Card instance layout (stride 16): cA = (x, y, z, flip: ±1 upright, ±2 lying flat), cB = (w, h, phase, stiffness),
 * cR = atlas rect, cC = (plant id or -1, anim, anim speed, lod: 0 always shown, 1 big / 2 small plant / 3 grass /
 * 4 ground herb far LOD)
 */
const CARD_VERT_PARS = /* glsl */`
attribute vec4 cA; attribute vec4 cB; attribute vec4 cR; attribute vec4 cC;
uniform float uTime, uN, uLean, uHComp, uGround;
uniform vec3 uCamRight, uCamBack, uCamPos; uniform vec2 uLod, uLodS, uLodGr, uLodGr2;
uniform sampler2D uMoss, uField;
varying float vWither, vFlut, vFade; varying vec3 vBase, vWorld; varying vec4 vGraft; varying vec4 vGRect;
${SHADER_NOISE}
${WIND_FN}
${STATE_FN}
`;
const CARD_VERT_MAIN = /* glsl */`
vec4 sA = stateA(cC.x), sB = stateB(cC.x);
float mc = texture2D(uMoss, cA.xz / uN).r;
float bio = sA.r;
float wither = clamp(max(1.0 - bio, (mc - 0.4) * 1.8), 0.0, 1.0);
if (uGround > 0.5) wither = mc > 0.3 ? 1.0 : 0.0;
vWither = wither; vBase = cA.xyz; vFlut = 0.0;
float bB = floor(sB.a * 255.0 + 0.5);
vGraft = vec4(sA.g, floor(bB / 64.0), sA.b, sA.a); vGRect = cR;
float sc = uGround > 0.5 ? (1.0 - wither) : (1.0 - wither * 0.5) * step(0.02, bio);
vec2 sz = cB.xy * sc * sA.a;
vec3 transformed;
vec3 wnd = windAt(cA.xz, uTime);
vec2 fb = (texture2D(uField, cA.xz / uN).xy - 0.5) * 4.0;
// far LOD of: 1 a large plant, 2 a small plant, 3 3D grass, 4 a 3D ground herb (0: a decal, always shown)
vec2 lr = cC.w > 3.5 ? uLodGr2 : cC.w > 2.5 ? uLodGr : cC.w > 1.5 ? uLodS : uLod;
vFade = cC.w > 0.5 ? smoothstep(lr.x, lr.y, distance(uCamPos, cA.xyz)) : 1.0;
if (abs(cA.w) > 1.5) {
  // lying flat (lily pads, leaf litter): turned to its own angle, pads bob on the water
  float br = 1.0 + sin(uTime * 1.2 + cB.z) * 0.03 * step(0.5, cB.w);
  float a = cB.z;
  vec2 o = vec2(position.x * sz.x, (0.5 - position.y) * sz.y) * br;
  o = vec2(o.x * cos(a) - o.y * sin(a), o.x * sin(a) + o.y * cos(a));
  transformed = cA.xyz + vec3(o.x, 0.04, o.y);
  vWorld = transformed;
} else {
  vec3 up = normalize(vec3(0.0, cos(uLean), 0.0) - uCamBack * sin(uLean));
  float yy = position.y, t = uTime + cB.z, k = cB.w, typ = cC.y, spd = cC.z;
  bool tree = k < 0.5 && uGround < 0.5;
  float yy2 = yy * yy;
  float flex = tree ? 0.035 : 0.21 * k;
  vec2 bendW = wnd.xy * flex + fb * (tree ? 0.03 : 0.3 * k);
  float flutter = sin(t * (5.5 + k * 3.0) + cA.x * 1.7) * (0.015 + 0.04 * wnd.z) * k * (tree ? 0.2 : 1.0) * uWind;
  float bend = flutter + (tree ? sin(t * 0.7 + cA.z * 0.13) * 0.012 : 0.0);
  float sx = 1.0, sy = 1.0;
  if (typ > 0.5 && typ < 1.5) { float b = sin(t * 1.7 * spd); sx = 1.0 + b * 0.06 * yy; sy = 1.0 + b * 0.04; }
  else if (typ > 1.5 && typ < 2.5) { bend += sin(t * 2.6 * spd) * 0.07 * yy; sy = 1.0 + sin(t * 3.4 * spd) * 0.035 * yy; }
  else if (typ > 2.5 && typ < 3.5) { bend += sin(t * 19.0 + cB.z * 3.0) * 0.014 * smoothstep(0.5, 1.0, yy); }
  else if (typ > 3.5) { bend += sin(t * 1.3 * spd) * 0.09 * yy; sx += cos(t * 1.3 * spd) * 0.05 * yy; }
  vec2 off = bendW * sz.y * yy2;
  transformed = cA.xyz + uCamRight * (position.x * sz.x * sx + bend * sz.y * yy2) + up * (yy * sz.y * uHComp * sy - 0.06);
  transformed.xz += off;
  transformed.y -= dot(bendW, bendW) * 0.45 * yy2 * sz.y;
  vWorld = transformed;
  vFlut = uGround < 0.5 && (tree || typ < 0.5) ? smoothstep(0.35, 1.0, yy) * (0.25 + wnd.z * 0.75) * uWind : 0.0;
}
`;
const CARD_UV = /* glsl */`
#include <uv_vertex>
float fu = cA.w < 0.0 ? 1.0 - uv.x : uv.x;
vMapUv = vec2(cR.x + cR.z * fu, cR.y + cR.w * (1.0 - uv.y));
`;
/** leaves flutter: in the upper crown, small blocks of texels shift a pixel back and forth with the gusts */
const CARD_FLUTTER = /* glsl */`
vec2 fTex = floor(vMapUv * 2048.0);
float fBlk = h2(floor(fTex / 3.0) + floor(uTime * 6.0 + h2(floor(fTex / 7.0)) * 4.0) * 1.37);
vec2 fUv = vMapUv;
if (vFlut > 0.0 && fBlk > 1.0 - vFlut * 0.13) fUv.x += (fBlk > 1.0 - vFlut * 0.065 ? 1.0 : -1.0) / 2048.0;
vec4 sampledDiffuseColor = texture2D(map, fUv);
`;
const GRAFT_CARD = /* glsl */`
vec3 graftE = vec3(0.0);
if (vGraft.x > 0.0 || vGraft.z > 0.0) {
  vec2 lt = floor((vMapUv - vGRect.xy) * 2048.0);
  float up = 1.0 - (lt.y + 0.5) / max(1.0, vGRect.w * 2048.0);
  vec3 gc = uGraftCol[int(clamp(vGraft.y + 0.5, 0.0, 3.0))];
  if (vGraft.x > 0.0 && up < vGraft.x * 1.3 - 0.15) {
    float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.46, 0.50) * (0.5 + l * 1.7), 0.6) * mix(vec3(1.0), gc, 0.1);
    float bm = mod(lt.y + floor(vGRect.x * 977.0), 9.0);
    if (bm < 1.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.84, 0.88), 0.7);
    else if (bm < 2.0) { diffuseColor.rgb *= 0.45; if (mod(lt.x, 4.0) < 1.0) { diffuseColor.rgb = vec3(0.92, 0.95, 0.97); graftE += gc * 0.25; } }
    float hv = h2(vec2(lt.x, 3.0));
    if (hv > 0.82 && h2(floor(lt / vec2(1.0, 4.0)) + 9.0) > 0.35) {
      float pulse = fract(up * 1.6 - uTime * 0.45 + hv * 7.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, gc, 0.6); graftE += gc * (0.3 + 1.6 * smoothstep(0.82, 1.0, pulse));
    }
    if (h2(floor(lt / 2.0) + 21.0) > 0.94) { diffuseColor.rgb = mix(gc, vec3(1.0), 0.45); graftE += gc * 0.5; }
    if (vGraft.x < 1.0 && up > vGraft.x * 1.3 - 0.3) graftE += gc * 1.2;
  }
  if (vGraft.z > 0.0) {
    float dn = h2(lt + 13.0) * 0.65 + up * 0.35;
    if (dn < vGraft.z * 1.05) discard;
    if (dn < vGraft.z * 1.05 + 0.08) graftE += gc * 2.2;
  }
}
`;

export function cardMaterial(U: FloraUniforms, atlas: THREE.Texture, ground: boolean, castShadow: boolean): { mat: THREE.MeshLambertMaterial; depth: THREE.MeshDepthMaterial | null } {
  const LU = { ...U, uGround: { value: ground ? 1 : 0 } };
  const m = new THREE.MeshLambertMaterial({ map: atlas, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, LU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + CARD_VERT_PARS)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(0.0, 1.0, 0.0) + uCamBack * 0.15);')
      .replace('#include <begin_vertex>', CARD_VERT_MAIN)
      .replace('#include <uv_vertex>', CARD_UV);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uVis; uniform float uN, uTime; uniform vec3 uDark; uniform vec3 uGraftCol[4];
varying float vWither, vFlut, vFade; varying vec3 vBase, vWorld; varying vec4 vGraft; varying vec4 vGRect;
uniform vec3 uCamPos; uniform float uGround;
uniform vec4 uSeasonA, uSeasonB; uniform vec3 uAutumn[4];
${SHADER_NOISE}
${FOW_FN}
${CUT_PARS}`)
      .replace('void main() {', GN_DECL + 'void main() {\nif (ign(gl_FragCoord.xy) >= vFade) discard;\nif (distance(vWorld, uCamPos) < 1.5) discard;\nif (uGround < 0.5 && stip(vWorld, cutAt(vWorld, uCamPos)) > 0.5) discard;')
      .replace('#include <map_fragment>', `${CARD_FLUTTER}
diffuseColor *= sampledDiffuseColor;
float glowA = sampledDiffuseColor.a;
vec3 glowC = sampledDiffuseColor.rgb;
float lumW = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lumW) * vec3(0.62, 0.5, 0.36), vWither * 0.85);
{
  // the seasons on far growth: green turns to autumn colour in the ember, cures in the high sun, browns in the frost
  float leafy = clamp((diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) * 6.0 + 0.2, 0.0, 1.0), hs = fract(sin(dot(vBase.xz, vec2(12.9898, 78.233))) * 43758.5453);
  vec3 aut = uAutumn[int(floor(hs * 3.99))] * (0.45 + lumW * 1.6), straw = vec3(0.6, 0.5, 0.28) * (0.45 + lumW * 1.3);
  diffuseColor.rgb = mix(diffuseColor.rgb, aut, uSeasonA.z * leafy * (uGround > 0.5 ? 0.35 : 0.75));
  diffuseColor.rgb = mix(diffuseColor.rgb, straw, leafy * (uSeasonA.y * (uGround > 0.5 ? 0.6 : 0.2) + uSeasonA.w * 0.5));
  diffuseColor.rgb *= 1.0 - uSeasonB.z * 0.12;
}
${GRAFT_CARD}`)
      .replace('#include <alphatest_fragment>', 'if (diffuseColor.a < 0.5) discard;')
      // (cards: the light through a thin blade, a breath; the glowing texels of far growth, dimmer)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (glowA < 0.98) totalEmissiveRadiance += glowC * 0.7 * (1.0 - vWither);\ntotalEmissiveRadiance += diffuseColor.rgb * 0.06 + graftE;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
gl_FragColor.rgb = applyFow(gl_FragColor.rgb, vBase);
gNormal = vec4(inverseTransformDirection(normalize(normal), viewMatrix) * 0.5 + 0.5, dot(graftE, graftE) > 0.04 ? 32.0 : 0.0);`);
  };
  m.customProgramCacheKey = () => 'oddworld-flora-card';
  (m as any).__gb = true;
  let d: THREE.MeshDepthMaterial | null = null;
  if (castShadow) {
    d = new THREE.MeshDepthMaterial({ map: atlas, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    d.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, LU);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + CARD_VERT_PARS)
        .replace('#include <begin_vertex>', CARD_VERT_MAIN)
        .replace('#include <uv_vertex>', CARD_UV);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFade;\n' + SHADER_NOISE)
        .replace('void main() {', 'void main() {\nif (ign(gl_FragCoord.xy) >= vFade) discard;');
    };
    d.customProgramCacheKey = () => 'oddworld-flora-card-depth';
  }
  return { mat: m, depth: d };
}
