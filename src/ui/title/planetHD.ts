// The title screen's planet, at full resolution (no pixel grid): one of the run's real worlds (src/world/planet.ts:
// its regions, their biomes, the world's palette) baked once on the GPU into equirect maps (albedo, data, clouds),
// then shaded per pixel: relief from the elevation, sun and a soft terminator warmed by the air, ocean glints,
// cloud shadows, the night side's bioluminescent forests and lava seams, the limb hazed by the atmosphere, and a
// Rayleigh-ish halo shell round it. The same planet draws in the main scene (through the G-buffer) and in the
// small preview renderers of the menu panels (`gbuf: false`). Region picking for the landing-site preview: setSel(i).
import * as THREE from 'three';
import { GN_DECL } from '../../gfx/gbuf';
import { PALETTES } from '../../world/palette';
import { BIOME_COL, type Planet } from '../../world/planet';
import type { BiomeKey } from '../../world/region';
import { SNOISE } from './noise';

const BK: BiomeKey[] = ['meadow', 'jungle', 'savanna', 'marsh', 'highland', 'tundra', 'desert', 'crystal', 'ashland', 'coast', 'archipelago', 'reef', 'ocean'];
// land bias, mountains, vegetation, lava / crystal glow
const BP: [number, number, number, number][] = [
  [0.16, 0.45, 0.55, 0], [0.18, 0.4, 0.95, 0], [0.14, 0.3, 0.25, 0], [0.04, 0.1, 0.6, 0], [0.24, 1.0, 0.3, 0], [0.16, 0.6, 0.05, 0],
  [0.16, 0.35, 0.0, 0], [0.18, 0.8, 0.05, 0.6], [0.16, 0.9, 0.0, 1.0], [0.06, 0.3, 0.4, 0], [-0.1, 0.4, 0.4, 0], [-0.2, 0.2, 0.2, 0], [-0.34, 0.5, 0.1, 0],
];
const lin = (hex: number) => new THREE.Color(hex);
const mixc = (a: number, b: number, t: number) => lin(a).lerp(lin(b), t);

const QUAD_V = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
/** bakes one map: 0 albedo (sRGB-ish encoded), 1 data (elevation, region, border, glow), 2 clouds */
const BAKE_F = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform vec3 uC[12]; uniform float uBi[12]; uniform float uN; uniform vec3 uSeed;
uniform vec3 uA[13]; uniform vec3 uB[13]; uniform vec4 uP[13];
uniform vec3 uSand, uRock, uSnow, uShelf, uSea, uDeep;
uniform float uMode;
${SNOISE}
void main() {
  float phi = vUv.x * 6.28318530718, th = (1.0 - vUv.y) * 3.14159265359;
  vec3 n = vec3(-cos(phi) * sin(th), cos(th), sin(phi) * sin(th));
  if (uMode > 1.5) {
    // clouds: warped fbm decks, banded by latitude, a few curled storms
    vec3 q = n * 2.2 + uSeed * 0.31;
    vec3 w = vec3(fbm(q, 4), fbm(q + 7.3, 4), fbm(q + 13.1, 4));
    float c = fbm(n * 3.4 + w * 1.4 + uSeed, 7);
    float band = 0.55 + 0.45 * cos(n.y * 9.0 + fbm(n * 2.0, 3) * 2.0);
    float d = smoothstep(0.16, 0.56, c * 0.9 + band * 0.12 - 0.06);
    float fine = fbm(n * 22.0 + w * 3.0, 4) * 0.5 + 0.5;
    d *= 0.7 + 0.35 * fine;
    d *= 1.0 - smoothstep(0.92, 0.99, abs(n.y)) * 0.6;
    gl_FragColor = vec4(clamp(d, 0.0, 1.0), fine, 0.0, 1.0);
    return;
  }
  vec3 w = normalize(n + 0.17 * vec3(fbm(n * 2.6 + uSeed, 4), fbm(n * 2.6 + uSeed + 17.0, 4), fbm(n * 2.6 + uSeed + 31.0, 4)));
  float b1 = -2.0, b2 = -2.0; int k1 = 0, k2 = 0;
  for (int i = 0; i < 12; i++) { if (float(i) >= uN) break; float d = dot(w, uC[i]); if (d > b1) { b2 = b1; k2 = k1; b1 = d; k1 = i; } else if (d > b2) { b2 = d; k2 = i; } }
  int i1 = int(uBi[k1] + 0.5), i2 = int(uBi[k2] + 0.5);
  float edge = b1 - b2, t = smoothstep(0.0, 0.09, edge) * 0.5 + 0.5;
  vec4 P = mix(uP[i2], uP[i1], t);
  float cont = fbm(n * 1.35 + uSeed, 6) * 0.72 + fbm(n * 3.4 + uSeed * 1.3, 5) * 0.22 + fbm(n * 11.0, 3) * 0.05;
  float h = cont + P.x;
  float lat = abs(n.y) + fbm(n * 6.0 + 3.0, 3) * 0.07;
  float ice = smoothstep(0.88, 0.94, lat);
  float rid = ridged(n * 4.2 + uSeed * 0.7, 6);
  float mount = pow(rid, 3.2) * P.y * smoothstep(0.06, 0.4, h);
  float elev = h > 0.0 ? h + mount * 0.6 : h;
  if (uMode > 0.5) {
    // data: elevation (0.5 = sea level), region id, border, the night glow mask
    float veg = P.z * smoothstep(-0.15, 0.35, fbm(n * 7.0 + uSeed + 5.0, 5)) * step(0.0, h) * (1.0 - ice);
    float glow = h > 0.0 ? max(veg * 0.9, P.w * smoothstep(0.035, 0.0, abs(fbm(n * 9.0 + uSeed, 5)))) : 0.0;
    gl_FragColor = vec4(clamp(0.5 + elev * 0.5, 0.0, 1.0), (float(k1) + 0.5) / 16.0, smoothstep(0.012, 0.0, edge), clamp(glow, 0.0, 1.0));
    return;
  }
  vec3 col;
  if (h < 0.0) {
    float dep = -h;
    col = mix(uShelf, uSea, smoothstep(0.0, 0.12, dep));
    col = mix(col, uDeep, smoothstep(0.1, 0.55, dep));
    col *= 0.94 + fbm(n * 30.0, 3) * 0.08;
  } else {
    vec3 A = mix(uA[i2], uA[i1], t), B = mix(uB[i2], uB[i1], t);
    float m1 = fbm(n * 9.0 + uSeed, 5), m2 = fbm(n * 38.0 + uSeed * 2.0, 4);
    col = A * (0.9 + m1 * 0.16 + m2 * 0.05);
    float veg = P.z * smoothstep(-0.15, 0.35, fbm(n * 7.0 + uSeed + 5.0, 5));
    col = mix(col, B * (0.85 + m2 * 0.15), clamp(veg, 0.0, 1.0) * 0.85);
    // beaches, bare rock on the ridges, snow on the high peaks
    col = mix(col, uSand, smoothstep(0.03, 0.0, h) * 0.55);
    col = mix(col, uRock * (0.8 + m2 * 0.25), clamp(mount * 1.2, 0.0, 0.6));
    col = mix(col, uSnow, smoothstep(0.62, 0.8, elev + m2 * 0.04) * 0.9);
    // ashland lava seams and crystal glints get their colour here, their glow from the data map
    if (P.w > 0.8) col = mix(col, vec3(0.35, 0.1, 0.03), smoothstep(0.03, 0.0, abs(fbm(n * 9.0 + uSeed, 5))) * 0.8);
    // rivers from the uplands
    float rv = abs(fbm(n * 5.5 + uSeed * 2.0, 5));
    col = mix(col, uShelf * 0.8, smoothstep(0.012, 0.0, rv) * smoothstep(0.02, 0.06, h) * (1.0 - smoothstep(0.3, 0.5, elev)) * 0.85);
  }
  col = mix(col, uSnow * vec3(0.92, 0.97, 1.0), ice);
  // the region borders, faint (they read as old survey lines from orbit)
  col *= 1.0 - smoothstep(0.006, 0.0, edge) * 0.18;
  gl_FragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

interface Baked { alb: THREE.Texture; data: THREE.Texture; cloud: THREE.Texture; rts: THREE.WebGLRenderTarget[] }
const bakesBy = new WeakMap<THREE.WebGLRenderer, Map<string, Baked>>();

function uniformsOf(p: Planet) {
  const pal = PALETTES.find((x) => x.key === p.palKey) ?? PALETTES[0];
  const f = pal.foliage;
  const A = BK.map((b, i) => {
    const base = [pal.grass, f[1] ?? pal.grass, pal.grassDry, pal.mud, pal.rock, pal.snow, pal.sand, pal.crystal, pal.basalt, pal.grass, pal.grass, pal.sand, pal.basalt][i];
    return mixc(base, BIOME_COL[b], 0.45);
  });
  const B = BK.map((_b, i) => mixc(f[[0, 2, 3, 4, 5, 0, 0, 0, 0, 6, 6, 1, 1][i] % f.length] ?? pal.grass, 0x10241a, 0.38));
  const P = BP.map((v) => new THREE.Vector4(...v));
  const C = Array.from({ length: 12 }, (_, i) => new THREE.Vector3(...(p.regions[i]?.c ?? [0, 1, 0])).normalize());
  const Bi = Array.from({ length: 12 }, (_, i) => Math.max(0, BK.indexOf(p.regions[i]?.biome ?? 'meadow')));
  const s = p.seed;
  return {
    uC: { value: C }, uBi: { value: Bi }, uN: { value: Math.min(12, p.regions.length) },
    uSeed: { value: new THREE.Vector3(((s * 0.137) % 50) + 3, ((s * 0.311) % 50) + 7, ((s * 0.071) % 50) + 11) },
    uA: { value: A }, uB: { value: B }, uP: { value: P },
    uSand: { value: lin(pal.sand) }, uRock: { value: lin(pal.rock) }, uSnow: { value: lin(pal.snow) },
    uShelf: { value: mixc(pal.water, 0x7ad0c8, 0.3) }, uSea: { value: mixc(pal.water, 0x123a5a, 0.55) }, uDeep: { value: mixc(pal.waterDeep, 0x030a1c, 0.6) },
    uMode: { value: 0 },
  };
}

/** free every map baked on a renderer (the title leaves: the game gets its GPU memory back) */
export function freeBakes(renderer: THREE.WebGLRenderer) { const b = bakesBy.get(renderer); if (!b) return; for (const x of b.values()) x.rts.forEach((r) => r.dispose()); b.clear(); }
/** bake (once per world and size) the albedo, data and cloud maps on the given renderer */
export function bakePlanet(renderer: THREE.WebGLRenderer, p: Planet, W = 2048): Baked {
  let bakes = bakesBy.get(renderer); if (!bakes) { bakes = new Map(); bakesBy.set(renderer, bakes); }
  const key = p.seed + '|' + W;
  const hit = bakes.get(key); if (hit) return hit;
  const H = W / 2;
  const u = uniformsOf(p);
  const mat = new THREE.ShaderMaterial({ vertexShader: QUAD_V, fragmentShader: BAKE_F, uniforms: u, depthTest: false, depthWrite: false });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; scene.add(q);
  const make = (mode: number, w: number, h: number, mip: boolean) => {
    const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
    rt.texture.anisotropy = 8;
    u.uMode.value = mode;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(prev);
    return rt;
  };
  const a = make(0, W, H, true), d = make(1, W, H, true), c = make(2, W, H, true);
  q.geometry.dispose(); mat.dispose();
  const b: Baked = { alb: a.texture, data: d.texture, cloud: c.texture, rts: [a, d, c] };
  bakes.set(key, b);
  // big maps are heavy (a 4096 set is ~130 MB of GPU memory): keep two of those, six small ones
  while (bakes.size > (W >= 4096 ? 2 : 6)) { const k0 = bakes.keys().next().value as string; bakes.get(k0)?.rts.forEach((r) => r.dispose()); bakes.delete(k0); }
  return b;
}

const SURF_V = /* glsl */`
varying vec2 vUv; varying vec3 vNw; varying vec3 vWp; varying vec3 vUp;
void main() { vUv = uv; vNw = normalize(mat3(modelMatrix) * normal); vUp = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0)); vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const SURF_F = (gb: boolean) => /* glsl */`
${gb ? GN_DECL : ''}
uniform sampler2D tAlb, tData, tCloud;
uniform vec3 uSun, uSunCol, uAir, uBio;
uniform float uT, uCloudU, uSel, uExpo, uBump, uNight;
varying vec2 vUv; varying vec3 vNw; varying vec3 vWp; varying vec3 vUp;
${SNOISE}
void main() {
  vec3 Ns = normalize(vNw);
  vec3 V = normalize(cameraPosition - vWp);
  vec3 alb = pow(texture2D(tAlb, vUv).rgb, vec3(2.2));
  vec4 dat = texture2D(tData, vUv);
  // relief: central differences of the elevation along the sphere's east and north, the spacing following the screen
  // footprint (smooth at any size: no per-pixel-quad derivative blocks); the sea stays flat
  vec2 ts = vec2(1.0 / 1024.0, 1.0 / 512.0);
  vec2 e = max(ts, fwidth(vUv) * 0.75);
  float hE = max(texture2D(tData, vUv + vec2(e.x, 0.0)).r, 0.5), hW = max(texture2D(tData, vUv - vec2(e.x, 0.0)).r, 0.5);
  float hN = max(texture2D(tData, vUv + vec2(0.0, e.y)).r, 0.5), hS = max(texture2D(tData, vUv - vec2(0.0, e.y)).r, 0.5);
  vec3 Te = normalize(cross(vUp, Ns) + vec3(1e-5, 0.0, 0.0)), Bn = cross(Ns, Te);
  vec2 sl = vec2((hE - hW) * ts.x / e.x, (hN - hS) * ts.y / e.y) * uBump * 2.0;
  vec3 N = normalize(Ns - (sl.x * Te + sl.y * Bn));
  bool sea = dat.r < 0.5;
  float ndl = dot(N, uSun), ndlS = dot(Ns, uSun);
  // cloud shadows: the deck above, offset toward the sun
  vec2 cu = vUv + vec2(uCloudU, 0.0);
  float sh = texture2D(tCloud, cu + vec2(-uSun.x, uSun.y) * 0.002).r;
  float lit = max(0.0, ndl) * smoothstep(-0.12, 0.12, ndlS) * (1.0 - sh * 0.6);
  // the terminator burns warm through the air
  float term = smoothstep(-0.18, 0.05, ndlS) * (1.0 - smoothstep(0.05, 0.4, ndlS));
  vec3 sunC = mix(uSunCol, uSunCol * vec3(1.0, 0.55, 0.3), term);
  vec3 col = alb * (sunC * lit * 1.55 + uAir * 0.035 * (0.4 + 0.6 * smoothstep(-0.3, 0.3, ndlS)));
  // the sea: a glint on the water, broader toward the limb
  if (sea) {
    vec3 H = normalize(uSun + V);
    float fr = 0.04 + 0.96 * pow(1.0 - max(0.0, dot(Ns, V)), 5.0);
    float sp = pow(max(0.0, dot(normalize(mix(N, Ns, 0.6)), H)), 220.0) * 6.0 + pow(max(0.0, dot(Ns, H)), 24.0) * 0.18;
    col += sunC * sp * (0.3 + fr) * (1.0 - sh * 0.8) * smoothstep(-0.05, 0.1, ndlS);
  }
  // night: the forests glow (bioluminescence) in slow drifting patches; lava seams on the ash plains
  float night = smoothstep(0.02, -0.22, ndlS);
  if (night > 0.0 && dat.a > 0.02) {
    float sp = snoise(vec3(vUv * vec2(2400.0, 1200.0), 1.7)) * 0.5 + 0.5;
    float tw = 0.7 + 0.3 * sin(uT * 0.9 + sp * 30.0);
    col += uBio * dat.a * night * (smoothstep(0.62, 0.92, sp) * 1.6 * tw + 0.05) * uNight;
  }
  // the region picked for the landing: a warm border and a lift
  float rid = floor(dat.g * 16.0);
  if (uSel >= 0.0 && abs(rid - uSel) < 0.5) {
    col = col * 1.25 + vec3(0.06, 0.04, 0.0) * (0.3 + 0.7 * smoothstep(-0.2, 0.2, ndlS));
    col += vec3(1.0, 0.62, 0.18) * dat.b * (0.9 + 0.3 * sin(uT * 4.0));
  }
  // haze toward the limb, blue on the day side, amber at the terminator
  float fres = pow(1.0 - max(0.0, dot(Ns, V)), 2.6);
  vec3 haze = mix(uAir, vec3(1.0, 0.5, 0.25), term * 0.8) * smoothstep(-0.35, 0.3, ndlS);
  col = mix(col, haze * 0.9, fres * 0.75);
  gl_FragColor = vec4(col * uExpo, 1.0);
  ${gb ? 'gNormal = vec4(Ns * 0.5 + 0.5, 0.0);' : 'gl_FragColor = linearToOutputTexel(gl_FragColor);'}
}`;
const CLOUD_F = (gb: boolean) => /* glsl */`
${gb ? GN_DECL : ''}
uniform sampler2D tCloud;
uniform vec3 uSun, uSunCol, uAir;
uniform float uCloudU, uExpo;
varying vec2 vUv; varying vec3 vNw; varying vec3 vWp;
void main() {
  vec3 Ns = normalize(vNw);
  vec3 V = normalize(cameraPosition - vWp);
  vec4 c = texture2D(tCloud, vUv + vec2(uCloudU, 0.0));
  float a = c.r * smoothstep(0.0, 0.25, dot(Ns, V));
  if (a < 0.004) discard;
  float ndl = dot(Ns, uSun);
  float term = smoothstep(-0.2, 0.05, ndl) * (1.0 - smoothstep(0.05, 0.45, ndl));
  float lit = smoothstep(-0.12, 0.35, ndl);
  vec3 col = mix(vec3(0.92, 0.94, 1.0), vec3(1.0, 0.58, 0.36), term * 0.85) * uSunCol * lit * (0.75 + c.g * 0.4) * 1.25 + uAir * 0.02;
  gl_FragColor = vec4(col * uExpo, a * 0.92);
  ${gb ? 'gNormal = vec4(0.0);' : 'gl_FragColor = linearToOutputTexel(gl_FragColor);'}
}`;
const ATMO_V = /* glsl */`
varying vec3 vWp; varying vec3 vC; varying float vR;
void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; vC = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vR = length(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0)); gl_Position = projectionMatrix * viewMatrix * wp; }`;
const ATMO_F = (gb: boolean) => /* glsl */`
${gb ? GN_DECL : ''}
uniform vec3 uSun, uAir, uSunCol;
uniform float uExpo, uThick;
varying vec3 vWp; varying vec3 vC; varying float vR;
void main() {
  vec3 V = normalize(vWp - cameraPosition);
  vec3 toC = vC - cameraPosition;
  float b = dot(toC, V);
  vec3 P = cameraPosition + V * b;
  float d = length(P - vC) / vR;
  if (d < 1.0) discard;
  float h = (d - 1.0) / (uThick - 1.0);
  float dens = exp(-h * 4.2) * (1.0 - smoothstep(0.85, 1.0, h));
  vec3 up = normalize(P - vC);
  float sd = dot(up, uSun);
  float day = smoothstep(-0.32, 0.3, sd);
  float term = smoothstep(-0.4, -0.05, sd) * (1.0 - smoothstep(-0.05, 0.35, sd));
  // forward scattering when the sun stands behind the limb
  float fwd = pow(max(0.0, dot(V, uSun)), 8.0);
  vec3 col = uAir * (day * 1.4 + 0.04) + vec3(1.0, 0.48, 0.2) * term * 1.3 + uSunCol * fwd * dens * 3.0;
  gl_FragColor = vec4(col * dens * uExpo, 1.0);
  ${gb ? 'gNormal = vec4(0.0);' : 'gl_FragColor = linearToOutputTexel(gl_FragColor);'}
}`;

export interface PlanetHD {
  group: THREE.Group; surface: THREE.Mesh; clouds: THREE.Mesh; atmo: THREE.Mesh;
  /** world-space direction toward the sun */
  sun: THREE.Vector3;
  setSel(region: number): void;
  update(dt: number, t: number): void;
  dispose(): void;
}
/** the planet (radius 1; scale the group) for a renderer: gb = drawn into the game's G-buffer pipeline */
export function planetHD(renderer: THREE.WebGLRenderer, p: Planet, o: { gb?: boolean; size?: number; segs?: number; expo?: number; bump?: number } = {}): PlanetHD {
  const gb = o.gb !== false;
  const baked = bakePlanet(renderer, p, o.size ?? 2048);
  const pal = PALETTES.find((x) => x.key === p.palKey) ?? PALETTES[0];
  const sun = new THREE.Vector3(0.6, 0.35, 0.7).normalize();
  const shared = {
    uSun: { value: sun }, uSunCol: { value: lin(0xfff1dc) }, uAir: { value: mixc(pal.sky, 0x5a9ae8, 0.5) }, uExpo: { value: o.expo ?? 1 },
    uCloudU: { value: 0 }, uT: { value: 0 },
  };
  const bio = lin(pal.crystal).lerp(lin(0x30f0c0), 0.4).multiplyScalar(0.55);
  const segs = o.segs ?? 192;
  const geo = new THREE.SphereGeometry(1, segs, segs / 2);
  const surfM = new THREE.ShaderMaterial({
    vertexShader: SURF_V, fragmentShader: SURF_F(gb),
    uniforms: { ...shared, tAlb: { value: baked.alb }, tData: { value: baked.data }, tCloud: { value: baked.cloud }, uBio: { value: bio }, uSel: { value: -1 }, uBump: { value: o.bump ?? 9 }, uNight: { value: 0.6 } },
  });
  if (gb) (surfM as unknown as { __gb: boolean }).__gb = true;
  const surface = new THREE.Mesh(geo, surfM); surface.name = 'planet-surface';
  const cloudG = new THREE.SphereGeometry(1.008, segs, segs / 2);
  const cloudM = new THREE.ShaderMaterial({ vertexShader: SURF_V, fragmentShader: CLOUD_F(gb), uniforms: { ...shared, tCloud: { value: baked.cloud } }, transparent: true, depthWrite: false });
  if (gb) (cloudM as unknown as { __gb: boolean }).__gb = true;
  const clouds = new THREE.Mesh(cloudG, cloudM); clouds.name = 'planet-clouds'; clouds.renderOrder = 2;
  const thick = 1.045;
  const atmoG = new THREE.SphereGeometry(thick, 128, 64);
  const atmoM = new THREE.ShaderMaterial({ vertexShader: ATMO_V, fragmentShader: ATMO_F(gb), uniforms: { ...shared, uThick: { value: thick } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide });
  if (gb) (atmoM as unknown as { __gb: boolean }).__gb = true;
  const atmo = new THREE.Mesh(atmoG, atmoM); atmo.name = 'planet-atmo'; atmo.renderOrder = 3;
  const group = new THREE.Group(); group.name = 'planetHD'; group.add(surface, clouds, atmo);
  return {
    group, surface, clouds, atmo, sun,
    setSel(i) { surfM.uniforms.uSel.value = i; },
    update(dt, t) { shared.uT.value = t; shared.uCloudU.value = (shared.uCloudU.value + dt * 0.0016) % 1; },
    dispose() { geo.dispose(); cloudG.dispose(); atmoG.dispose(); surfM.dispose(); cloudM.dispose(); atmoM.dispose(); },
  };
}
