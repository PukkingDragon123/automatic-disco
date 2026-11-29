// The app icon, rendered from the game's own planet (src/ui/globe.ts, the world seen from orbit on the title screen):
// its pixel-texel surface, clouds and limb, finished like the game's frame (ACES, sRGB). Rendered big over black, cut out (the disc opaque, the limb glow as alpha), ringed with the game's dark ink outline, then
// stepped down by halves to every icon size. electron/icon/make-icon.cjs drives it and writes electron/build/.
import * as THREE from 'three';
import { makeGlobe } from '../../src/ui/globe';
import { makePlanet } from '../../src/world/planet';

const P = new URLSearchParams(location.search);
const SEED = Number(P.get('seed') ?? 31337);
const M = 1024; // master size
const SIZES = [512, 256, 128, 64, 48, 32, 24, 16];

/** exposure into the game's own finish (src/gfx/post.ts): ACES fit, then sRGB */
const FINISH_F = /* glsl */`
uniform sampler2D tSrc; uniform float uE; varying vec2 vUv;
vec3 srgb(vec3 c) { c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec3 x = max(texture2D(tSrc, vUv).rgb, 0.0) * uE * 0.8;
  gl_FragColor = vec4(srgb((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)), 1.0);
}`;

function render(E: number, cloudK: number, seed: number, cirrus: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = M;
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(M, M, false); r.setClearColor(0x000000, 1);
  const rt = new THREE.WebGLRenderTarget(M, M, { type: THREE.HalfFloatType, samples: 4 });
  const scene = new THREE.Scene();
  const planet = makePlanet(seed);
  const g = makeGlobe(planet, 1, {});
  g.refresh();
  g.group.rotation.set(0.42, -0.6, 0.16);
  (g.mat.uniforms.uSun.value as THREE.Vector3).set(-0.46, 0.42, 0.78).normalize();
  if (g.mat.uniforms.uT) g.mat.uniforms.uT.value = 37;
  // the cloud decks a little under the ground's light (the title screen dims them the same way)
  g.group.traverse((o) => {
    const me = o as THREE.Mesh;
    if (!me.isMesh || !/cloud|cirrus/.test(me.name) || !(me.material instanceof THREE.ShaderMaterial)) return;
    const m = me.material;
    m.onBeforeCompile = (sh) => { const i = sh.fragmentShader.lastIndexOf('}'); sh.fragmentShader = sh.fragmentShader.slice(0, i) + `  gl_FragColor.rgb *= ${cloudK.toFixed(3)};\n` + sh.fragmentShader.slice(i); };
    m.customProgramCacheKey = () => 'icon-cloud-' + cloudK;
    m.needsUpdate = true;
  });
  g.group.traverse((o) => { if (o.name === 'globe-cirrus') o.visible = cirrus; });
  scene.add(g.group);
  const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  cam.position.set(0, 0, 5.75); cam.lookAt(0, 0, 0);
  r.setRenderTarget(rt); r.render(scene, cam);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { tSrc: { value: rt.texture }, uE: { value: E } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FINISH_F,
    depthTest: false, depthWrite: false,
  }));
  const post = new THREE.Scene(); post.add(quad);
  r.setRenderTarget(null); r.render(post, cam);
  const lit = document.createElement('canvas'); lit.width = lit.height = M;
  lit.getContext('2d')!.drawImage(canvas, 0, 0);
  // the solid silhouette (ground and cloud decks), for the alpha
  g.atmo.visible = false;
  scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  r.render(scene, cam);
  const mask = document.createElement('canvas'); mask.width = mask.height = M;
  mask.getContext('2d')!.drawImage(canvas, 0, 0);
  rt.dispose(); r.dispose();
  return cut(lit, mask);
}

/** colour over black -> straight alpha: the disc opaque, the additive limb as glow (alpha = its brightest channel) */
function cut(lit: HTMLCanvasElement, mask: HTMLCanvasElement) {
  const L = lit.getContext('2d')!.getImageData(0, 0, M, M), K = mask.getContext('2d')!.getImageData(0, 0, M, M).data;
  const d = L.data;
  // the ink ring: the silhouette dilated by a few px, dark, under the glow
  const ink = new Uint8Array(M * M), R = 7;
  const solid = (i: number) => K[i * 4] > 127;
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    if (solid(y * M + x)) continue;
    let near = false;
    for (let dy = -R; dy <= R && !near; dy += 1) for (let dx = -R; dx <= R; dx += 1) {
      if (dx * dx + dy * dy > R * R) continue;
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < M && yy < M && solid(yy * M + xx)) { near = true; break; }
    }
    if (near) ink[y * M + x] = 1;
  }
  for (let i = 0; i < M * M; i++) {
    const o = i * 4;
    if (solid(i)) { d[o + 3] = 255; continue; }
    const rr = d[o], gg = d[o + 1], bb = d[o + 2];
    const a = Math.max(rr, gg, bb);
    if (ink[i]) {
      // dark ink with a touch of the glow showing through its outer edge
      const t = Math.min(1, a / 255) * 0.35;
      d[o] = 13 + rr * t; d[o + 1] = 10 + gg * t; d[o + 2] = 7 + bb * t; d[o + 3] = 255;
      continue;
    }
    if (a < 2) { d[o + 3] = 0; continue; }
    const k = 255 / a;
    d[o] = Math.min(255, rr * k); d[o + 1] = Math.min(255, gg * k); d[o + 2] = Math.min(255, bb * k);
    d[o + 3] = Math.min(255, a * 1.15);
  }
  const out = document.createElement('canvas'); out.width = out.height = M;
  out.getContext('2d')!.putImageData(L, 0, 0);
  return out;
}

/** step down by halves (high-quality smoothing) to a target size */
function down(src: HTMLCanvasElement, size: number) {
  let cur = src;
  while (cur.width / 2 >= size) {
    const n = document.createElement('canvas'); n.width = n.height = cur.width / 2;
    const c = n.getContext('2d')!; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(cur, 0, 0, n.width, n.height); cur = n;
  }
  if (cur.width !== size) {
    const n = document.createElement('canvas'); n.width = n.height = size;
    const c = n.getContext('2d')!; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(cur, 0, 0, size, size); cur = n;
  }
  return cur;
}

try {
  // ?v=E,cloud,seed,cirrus;... renders several looks (make-icon.cjs writes each set); the first is the icon
  const looks = (P.get('v') ?? `0.85,0.55,${SEED},0`).split(';').map((x) => x.split(',').map(Number));
  (window as any).__icon = looks.map(([E, ck, sd, ci]) => {
    const master = render(E, ck, sd || SEED, !!ci);
    const out: Record<string, string> = { [M]: master.toDataURL('image/png'), look: `${E},${ck},${sd || SEED},${ci ? 1 : 0}` };
    for (const s of SIZES) out[s] = down(master, s).toDataURL('image/png');
    return out;
  });
} catch (e) {
  console.error(e);
  (window as any).__iconErr = String((e as Error)?.stack ?? e);
}
