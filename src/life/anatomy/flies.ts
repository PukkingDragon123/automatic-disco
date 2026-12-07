// A swarm of flies over something foul (dung, carrion): tiny dark bodies on a blur of wing, each looping its own
// erratic orbit round one of the heaps and now and then darting to another. Drawn as point sprites a few pixels across
// (never the big squares of the effects pool): a dark body with two pale wings that flicker with the wingbeat, never
// smaller than two pixels, so at the strategy camera a swarm reads as a cloud of specks.
import * as THREE from 'three';

const VERT = /* glsl */`
attribute float aPhase;
uniform float uScale, uTime;
varying float vBeat;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(0.05 * uScale / -mv.z, 2.0, 14.0);
  vBeat = step(0.5, fract(uTime * 31.0 + aPhase));
}`;
const FRAG = /* glsl */`
uniform vec3 uBody, uWing;
varying float vBeat;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  // the body: a dark grain, longer than wide
  float body = step(length(q * vec2(1.7, 1.15)), 0.55);
  // the wings: two pale lobes either side, up on one beat, swept back on the other
  vec2 w = vec2(abs(q.x) - 0.48, q.y + (vBeat > 0.5 ? 0.28 : -0.12));
  float wing = step(length(w * vec2(1.2, 1.6)), 0.42) * (1.0 - body);
  if (body + wing < 0.5) discard;
  gl_FragColor = vec4(body > 0.5 ? uBody : uWing, 1.0);
}`;

export class FlySwarm {
  readonly points: THREE.Points;
  private pos: Float32Array; private home: Int16Array; private r: Float32Array; private h: Float32Array; private w: Float32Array; private ph: Float32Array;
  private t = Math.random() * 10; private n: number;
  private U = { uScale: { value: 600 }, uTime: { value: 0 }, uBody: { value: new THREE.Color(0x14110c) }, uWing: { value: new THREE.Color(0x9aa6a4) } };
  constructor(n = 32) {
    this.n = n;
    this.pos = new Float32Array(n * 3); this.home = new Int16Array(n); this.r = new Float32Array(n); this.h = new Float32Array(n); this.w = new Float32Array(n); this.ph = new Float32Array(n);
    const phase = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.home[i] = i; this.r[i] = 0.12 + Math.random() * 0.45; this.h[i] = 0.12 + Math.random() * 0.75;
      this.w[i] = (2 + Math.random() * 4) * (Math.random() < 0.5 ? -1 : 1); this.ph[i] = Math.random() * 6.28; phase[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.U, depthWrite: true, depthTest: true });
    this.points = new THREE.Points(g, m);
    this.points.name = 'flies';
    this.points.frustumCulled = false;
    // the sprites' pixel size follows the camera (perspective: the viewport height over the view's tangent)
    this.points.onBeforeRender = (r, _s, cam) => {
      const c = cam as THREE.PerspectiveCamera;
      const hpx = r.getDrawingBufferSize(_v2).y;
      this.U.uScale.value = c.isPerspectiveCamera ? hpx / (2 * Math.tan((c.fov * Math.PI) / 360)) : hpx * 0.5 * (c as unknown as THREE.OrthographicCamera).zoom;
    };
  }
  /** fly about these heaps (world positions of their objects) */
  update(dt: number, heaps: THREE.Object3D[]) {
    if (!heaps.length) { this.points.visible = false; return; }
    this.points.visible = true;
    this.t += dt; this.U.uTime.value = this.t;
    const t = this.t;
    for (let i = 0; i < this.n; i++) {
      // now and then a fly darts off to another heap
      if (Math.random() < dt * 0.08) this.home[i] = Math.floor(Math.random() * heaps.length);
      const c = heaps[this.home[i] % heaps.length].getWorldPosition(_c);
      const a = this.w[i] * t + this.ph[i], wob = Math.sin(t * 7.3 + this.ph[i] * 3) * 0.06;
      const x = c.x + Math.cos(a) * this.r[i] + Math.sin(t * 5.1 + i) * 0.05;
      const z = c.z + Math.sin(a * 1.13) * this.r[i] * 0.8 + wob;
      const y = c.y + this.h[i] + Math.sin(t * 2.3 + this.ph[i]) * 0.12 + Math.sin(t * 11 + i) * 0.03;
      // ease toward the orbit (a dart across is a quick straight flight, not a jump)
      const k = Math.min(1, dt * 6), o = i * 3;
      if (this.pos[o] === 0 && this.pos[o + 1] === 0) { this.pos[o] = x; this.pos[o + 1] = y; this.pos[o + 2] = z; }
      this.pos[o] += (x - this.pos[o]) * k; this.pos[o + 1] += (y - this.pos[o + 1]) * k; this.pos[o + 2] += (z - this.pos[o + 2]) * k;
    }
    (this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
  dispose() { this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose(); }
}
const _c = new THREE.Vector3(), _v2 = new THREE.Vector2();
