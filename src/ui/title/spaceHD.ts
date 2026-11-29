// The title screen's sky at full resolution: the galaxy's band with its warm core and dark dust lanes, two faint
// nebulae, a few thousand stars as soft points (colour by temperature, the brightest with diffraction spikes and a
// slow twinkle), and the system's sun as a hot disc with its corona, spikes and an anamorphic streak, eclipsed by
// the planet when it slips behind the limb. Everything is G-buffer safe (writes gNormal 0) and blooms through post.ts.
import * as THREE from 'three';
import { GN_DECL } from '../../gfx/gbuf';
import { SNOISE } from './noise';

const SKY_F = /* glsl */`
${GN_DECL}
uniform vec3 uGal, uCore, uNebA, uNebB;
uniform float uK;
varying vec3 vD;
${SNOISE}
void main() {
  vec3 d = normalize(vD);
  float b = dot(d, uGal);
  float band = exp(-b * b / 0.018);
  float wide = exp(-b * b / 0.09);
  float core = exp(-(1.0 - dot(d, uCore)) * 5.0);
  vec3 w = vec3(fbm(d * 3.0, 4), fbm(d * 3.0 + 9.1, 4), fbm(d * 3.0 + 17.7, 4));
  float cl = fbm(d * 6.0 + w * 0.8, 6) * 0.5 + 0.5;
  float lane = smoothstep(0.52, 0.8, fbm(d * 9.0 + w * 1.6 + 3.3, 6) * 0.5 + 0.5) * band;
  float grain = fbm(d * 60.0, 3) * 0.5 + 0.5;
  vec3 bandCol = mix(vec3(0.3, 0.4, 0.78), vec3(1.0, 0.74, 0.5), core * core);
  vec3 col = bandCol * (band * (0.3 + 0.7 * cl) * (0.75 + grain * 0.5) * (0.035 + core * 0.16) + wide * 0.008);
  col *= 1.0 - lane * 0.6;
  // nebulae: two veils, teal and rose
  float n1 = smoothstep(0.15, 0.75, fbm(d * 2.2 + w * 0.9 + 21.0, 6) * 0.5 + 0.5) * exp(-pow(1.0 - dot(d, normalize(uGal + uCore * 0.4)), 2.0) * 2.0);
  float n2 = smoothstep(0.25, 0.8, fbm(d * 2.8 - w * 0.7 + 5.0, 6) * 0.5 + 0.5) * smoothstep(0.2, 0.9, dot(d, normalize(cross(uGal, uCore) + uGal * 0.3)) * 0.5 + 0.5);
  col += uNebA * n1 * 0.018 + uNebB * n2 * n2 * 0.014;
  col += vec3(0.006, 0.008, 0.014);
  gl_FragColor = vec4(col * uK, 1.0);
  gNormal = vec4(0.0);
}`;
const SKY_V = /* glsl */`varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;

const STAR_V = /* glsl */`
attribute vec3 aCol; attribute vec2 aK;
uniform float uScale, uT, uK;
varying vec3 vC; varying float vSpike;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float tw = aK.y > 0.5 ? 0.8 + 0.2 * sin(uT * (1.5 + aK.y * 3.0) + aK.y * 40.0) : 1.0;
  vC = aCol * tw * uK;
  vSpike = aK.y > 0.5 ? 1.0 : 0.0;
  gl_PointSize = aK.x * uScale * (vSpike > 0.5 ? 9.0 : 1.0);
  vec4 p = projectionMatrix * mv;
  gl_Position = p.xyww;
}`;
const STAR_F = /* glsl */`
${GN_DECL}
varying vec3 vC; varying float vSpike;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float r2 = dot(q, q);
  float a;
  if (vSpike > 0.5) {
    float core = exp(-r2 * 900.0) * 3.0 + exp(-r2 * 120.0) * 0.35;
    float sx = exp(-abs(q.x) * 9.0) * exp(-q.y * q.y * 9000.0), sy = exp(-abs(q.y) * 9.0) * exp(-q.x * q.x * 9000.0);
    a = core + (sx + sy) * 0.55;
  } else a = exp(-r2 * 22.0);
  if (a < 0.003) discard;
  gl_FragColor = vec4(vC * a, 1.0);
  gNormal = vec4(0.0);
}`;
const SUN_V = /* glsl */`
uniform float uSize; varying vec2 vQ;
void main() { vQ = position.xy; vec4 c = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * uSize; vec4 p = projectionMatrix * c; gl_Position = p.xyww; }`;
const SUN_F = /* glsl */`
${GN_DECL}
uniform float uK, uT, uAsp;
varying vec2 vQ;
void main() {
  vec2 q = vQ; float r = length(q);
  float a = atan(q.y, q.x);
  float disc = smoothstep(0.035, 0.03, r) * 9.0;
  float corona = exp(-r * 18.0) * 2.4 + exp(-r * 5.0) * 0.35 + 0.02 / (r * r * 60.0 + 0.4);
  float spikes = pow(abs(cos(a * 3.0 + 0.3)), 80.0) * exp(-r * 6.0) * 0.45;
  float streak = exp(-abs(q.y) * 260.0) * exp(-abs(q.x) * 3.2) * 0.9;
  float edge = smoothstep(1.0, 0.55, max(abs(q.x), abs(q.y)));
  corona *= smoothstep(1.0, 0.3, r);
  vec3 c = (vec3(1.0, 0.97, 0.9) * disc + vec3(1.0, 0.86, 0.66) * corona + vec3(1.0, 0.9, 0.75) * spikes + vec3(0.62, 0.78, 1.0) * streak) * edge;
  c *= 1.0 + 0.04 * sin(uT * 1.3 + a * 5.0);
  c *= uK;
  if (dot(c, c) < 1e-6) discard;
  gl_FragColor = vec4(c, 1.0);
  gNormal = vec4(0.0);
}`;
const GHOST_F = /* glsl */`
${GN_DECL}
uniform float uK; uniform vec3 uCol;
varying vec2 vQ;
void main() {
  float r = length(vQ);
  float hex = max(abs(vQ.x) * 0.866 + abs(vQ.y) * 0.5, abs(vQ.y));
  float ring = smoothstep(0.05, 0.0, abs(hex - 0.42)) * 0.5 + smoothstep(0.45, 0.0, hex) * 0.12;
  vec3 c = uCol * ring * uK;
  if (dot(c, c) < 1e-6) discard;
  gl_FragColor = vec4(c, 1.0);
  gNormal = vec4(0.0);
}`;

export interface SpaceHD {
  group: THREE.Group;
  sun: THREE.Vector3;
  /** call every frame: the camera, the screen height in render px, the time, an occluder (the planet) */
  update(cam: THREE.PerspectiveCamera, h: number, t: number, occ?: { c: THREE.Vector3; r: number }): void;
  /** turn the galaxy: its plane's normal and the direction of its core (both re-projected into the plane) */
  orient(gal: THREE.Vector3, core: THREE.Vector3): void;
  /** overall brightness 0..1 (the intro fades the sky up) */
  setK(k: number): void;
  dispose(): void;
}
export function spaceHD(o: { seed?: number; sun: THREE.Vector3; gal?: THREE.Vector3; core?: THREE.Vector3; stars?: number }): SpaceHD {
  let rs = ((o.seed ?? 7) * 2654435761) >>> 0;
  const rnd = () => ((rs = (Math.imul(rs ^ (rs >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
  const group = new THREE.Group(); group.name = 'spaceHD';
  const gal = (o.gal ?? new THREE.Vector3(0.35, 0.82, -0.45)).clone().normalize();
  const core = (o.core ?? new THREE.Vector3(-0.8, 0.1, -0.6)).clone(); core.addScaledVector(gal, -core.dot(gal)).normalize();
  const R = 9000;
  const skyG = new THREE.SphereGeometry(R, 64, 32);
  const skyM = new THREE.ShaderMaterial({
    vertexShader: SKY_V, fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false,
    uniforms: { uGal: { value: gal }, uCore: { value: core }, uNebA: { value: new THREE.Color(0x2aa8b8) }, uNebB: { value: new THREE.Color(0xc0507a) }, uK: { value: 1 } },
  });
  (skyM as unknown as { __gb: boolean }).__gb = true;
  const sky = new THREE.Mesh(skyG, skyM); sky.renderOrder = -20; sky.frustumCulled = false; group.add(sky);
  // stars
  const n = o.stars ?? 7000, P = new Float32Array(n * 3), C = new Float32Array(n * 3), K = new Float32Array(n * 2), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
    if (rnd() < 0.5) v.addScaledVector(gal, -v.dot(gal) * (0.75 + rnd() * 0.2)).normalize();
    v.multiplyScalar(R * 0.9); P.set([v.x, v.y, v.z], i * 3);
    const t = rnd(), m = Math.pow(rnd(), 3.2);
    const col = t < 0.12 ? [0.62, 0.76, 1.0] : t < 0.3 ? [0.82, 0.88, 1.0] : t < 0.55 ? [1.0, 0.97, 0.92] : t < 0.8 ? [1.0, 0.86, 0.66] : [1.0, 0.7, 0.5];
    const b = 0.25 + m * 2.2;
    C.set([col[0] * b, col[1] * b, col[2] * b], i * 3);
    const spike = m > 0.82 && rnd() < 0.35;
    K.set([1.6 + m * 2.6, spike ? 0.5 + rnd() * 0.5 : 0], i * 2);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(P, 3)); sg.setAttribute('aCol', new THREE.BufferAttribute(C, 3)); sg.setAttribute('aK', new THREE.BufferAttribute(K, 2));
  const uT = { value: 0 }, uScale = { value: 1 }, uK = { value: 1 };
  const sm = new THREE.ShaderMaterial({ vertexShader: STAR_V, fragmentShader: STAR_F, uniforms: { uT, uScale, uK }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  (sm as unknown as { __gb: boolean }).__gb = true;
  const stars = new THREE.Points(sg, sm); stars.frustumCulled = false; stars.renderOrder = -19; group.add(stars);
  // the sun
  const sunDir = o.sun.clone().normalize();
  const quad = new THREE.PlaneGeometry(2, 2);
  const sunM = new THREE.ShaderMaterial({ vertexShader: SUN_V, fragmentShader: SUN_F, uniforms: { uSize: { value: 900 }, uK: { value: 1 }, uT, uAsp: { value: 1 } }, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending });
  (sunM as unknown as { __gb: boolean }).__gb = true;
  const sun = new THREE.Mesh(quad, sunM); sun.frustumCulled = false; sun.renderOrder = 4; group.add(sun);
  // lens ghosts along the line from the sun through the middle of the frame
  const ghosts: { m: THREE.Mesh; f: number; s: number }[] = [];
  const gcols = [0x6ad8ff, 0xffb070, 0xa080ff, 0x70ffc0];
  [0.45, 0.85, 1.3, 1.7].forEach((f, i) => {
    const gm = new THREE.ShaderMaterial({ vertexShader: SUN_V, fragmentShader: GHOST_F, uniforms: { uSize: { value: 40 + i * 22 }, uK: { value: 0.3 }, uCol: { value: new THREE.Color(gcols[i]) } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    (gm as unknown as { __gb: boolean }).__gb = true;
    const g = new THREE.Mesh(quad, gm); g.frustumCulled = false; g.renderOrder = 6; group.add(g);
    ghosts.push({ m: g, f, s: 40 + i * 22 });
  });
  const cp = new THREE.Vector3(), ndc = new THREE.Vector3(), q = new THREE.Vector3(), oc = new THREE.Vector3();
  let K0 = 1;
  return {
    group, sun: sunDir,
    update(cam, h, t, occ) {
      uT.value = t; uScale.value = Math.max(0.75, h / 900);
      cam.getWorldPosition(cp);
      group.position.copy(cp);
      sun.position.copy(sunDir).multiplyScalar(R * 0.8);
      // eclipse: how much of the disc the planet covers (soft at the limb)
      let vis = 1;
      if (occ) {
        oc.copy(occ.c).sub(cp);
        const b = oc.dot(sunDir);
        if (b > 0) { const d = Math.sqrt(Math.max(0, oc.lengthSq() - b * b)); vis = THREE.MathUtils.smoothstep(d, occ.r * 0.985, occ.r * 1.03); }
      }
      sunM.uniforms.uK.value = K0 * vis;
      sunM.uniforms.uSize.value = R * 0.8 * 0.11;
      ndc.copy(sunDir).multiplyScalar(R * 0.8).add(cp).project(cam);
      const on = ndc.z < 1 && Math.abs(ndc.x) < 1.4 && Math.abs(ndc.y) < 1.4;
      for (const g of ghosts) {
        g.m.visible = on && vis > 0.05;
        if (!g.m.visible) continue;
        q.set(ndc.x * (1 - g.f * 2), ndc.y * (1 - g.f * 2), 0.5).unproject(cam).sub(cp).normalize().multiplyScalar(R * 0.5);
        g.m.position.copy(q);
        const gm = g.m.material as THREE.ShaderMaterial;
        gm.uniforms.uK.value = 0.045 * vis * K0 * (1 - Math.min(1, Math.hypot(ndc.x, ndc.y) * 0.4));
        gm.uniforms.uSize.value = R * 0.5 * g.s / 1200 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * 2;
      }
    },
    orient(g, c) { gal.copy(g).normalize(); core.copy(c).addScaledVector(gal, -c.dot(gal)).normalize(); },
    setK(k) { K0 = k; skyM.uniforms.uK.value = k; uK.value = k; },
    dispose() { skyG.dispose(); skyM.dispose(); sg.dispose(); sm.dispose(); quad.dispose(); sunM.dispose(); for (const g of ghosts) (g.m.material as THREE.Material).dispose(); },
  };
}
