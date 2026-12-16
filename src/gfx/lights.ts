// Sun + sky light: a near-neutral daylight key (about 5600 K) against a cool, low-chroma sky fill and a neutral ground
// bounce, soft PCF shadows (look3: photographic daylight; the light carries no saturated tint of its own, so shade is
// shade, not blue or green). The shadow frustum follows the camera focus and snaps to whole shadow texels (no shimmer).
// SHADOWS: every built-in material's sun shadow is a contact-hardening PCF (the shadow chunk is patched below): a few
// wide taps compared against a depth pulled toward the light tell a far caster (a canopy: a wide, soft penumbra) from
// a near one (a post on the ground: crisp at the foot), then three's 5-tap rotated Vogel disk filters at that width.
// SKY LIGHT: the hemisphere fill (sky over ground bounce, set by the climate) gains a light probe (spherical
// harmonics) with the sky's directional detail: the bright aureole and warm horizon on the sun's side, the cooler,
// dimmer sky opposite, so shaded faces turned toward the sun read warmer than those turned away.
//
// The Sun also carries the scene's atmosphere (`env`): aerial haze, low mist, light shafts, wet ground, dew, heat
// shimmer and rain. Post reads it for any scene the sun lights (scene.userData.sun); details.ts drives it in play.
import * as THREE from 'three';
import type { Palette } from '../world/palette';
import { settings, qualityProfile } from '../settings';
import { RAMPS } from '../art/palette';

export interface Env {
  /** aerial perspective: extinction per metre (blue distance) */
  haze: number;
  /** low mist: density at the mist base, base height, falloff height (m); patchiness 0..1 */
  mist: number; mistY: number; mistH: number; patch: number;
  /** light shafts through the canopy (volumetric shadow march), 0..1 */
  rays: number;
  /** wet ground (rain): darkening, puddles reflecting the sky, 0..1 */
  wet: number;
  /** falling rain 0..1 (rings in puddles) */
  rain: number;
  /** morning dew glints on leaves and grass 0..1 */
  dew: number;
  /** heat shimmer over hot ground 0..1 */
  heat: number;
  /** wind (m/s) drifting the mist */
  wind: THREE.Vector2;
  /** sky colour (reflections, haze base) */
  sky: THREE.Color;
  // ---- climate (game/climate.ts): all 0..1
  /** snow lying on up-facing ground and plant tops; hoar frost; ice on still water */
  snow: number; frost: number; ice: number;
  /** dry grass (high sun), autumn colour on foliage (ember) */
  dry: number; autumn: number;
  /** dust storm, ash fall, the bloodtide's red, the eclipse */
  dust: number; ash: number; red: number; eclipse: number;
  /** lightning flash, cloud cover (sweeping cloud shadows), aurora */
  flash: number; cloudK: number; aurora: number;
  /** where the sun and the moon really are in the sky (the shadow light may be either), and the daylight 0..1 */
  sunSky: THREE.Vector3; moonSky: THREE.Vector3; day: number;
  /** golden hour 0..1: the low sun's long warm light (pink-orange haze) */
  golden: number;
}

// contact-hardening PCF for the directional (sun) shadow, in place of three's 5-tap disk (a canopy's penumbra is kept
// narrow enough that the gaps between its leaf clumps still come through as dappled sun on the ground)
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \)[\s\S]*?\) \* 0\.2;/,
  `float far = 0.0;
				for ( int i = 0; i < 2; i ++ ) far += 1.0 - texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 2, phi + 1.7 ) * radius * 2.6, shadowCoord.z - 0.006 ) );
				float rr = radius * mix( 0.45, 1.05, far * 0.5 );
				shadow = 0.0;
				for ( int i = 0; i < 5; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 5, phi ) * rr, shadowCoord.z ) );
				shadow *= 0.2;`);

// (linear) daylight at about 4800 K (a warm sun on the lit side), a clear sky's fill at about 8000 K, the ground's bounce a warm-neutral grey
const WARM_KEY = new THREE.Color().setRGB(1, 0.84, 0.7), COOL_SKY = new THREE.Color().setRGB(0.86, 0.92, 1), WARM_BOUNCE = new THREE.Color().setRGB(1, 0.95, 0.88);

export class Sun {
  readonly light: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  /** the sky's directional detail over the hemisphere fill (zero mean: the climate's fill level stays as set) */
  readonly sky = new THREE.LightProbe();
  readonly dir = new THREE.Vector3(-0.5, 0.82, -0.32).normalize();
  /** cloud cover 0..1 (rain): dims and softens the key, lifts the fill */
  overcast = 0;
  radius = 46;
  readonly env: Env;
  private size = 2048;
  constructor(readonly pal: Palette, scene: THREE.Scene) {
    this.light = new THREE.DirectionalLight(pal.sun, 2.7);
    this.light.castShadow = true;
    const s = this.light.shadow;
    this.size = qualityProfile().shadowMap;
    s.mapSize.set(this.size, this.size);
    s.bias = -0.0004; s.normalBias = 0.03;
    // soft PCF: three r186 spreads 5 hardware-filtered taps over this radius (in texels)
    s.radius = this.softness();
    s.camera.near = 1; s.camera.far = 260;
    this.hemi = new THREE.HemisphereLight(pal.ambient, pal.groundLight, 1.7);
    scene.add(this.light, this.light.target, this.hemi, this.sky);
    scene.userData.sun = this;
    this.env = { haze: 0.0045, mist: 0, mistY: 0, mistH: 1.4, patch: 0.6, rays: 0.5, wet: 0, rain: 0, dew: 0, heat: 0, wind: new THREE.Vector2(0.35, 0.12), sky: new THREE.Color().setHex(RAMPS.sky[4]),
      snow: 0, frost: 0, ice: 0, dry: 0, autumn: 0, dust: 0, ash: 0, red: 0, eclipse: 0, flash: 0, cloudK: 0, aurora: 0,
      sunSky: this.dir.clone(), moonSky: new THREE.Vector3(0.4, 0.6, 0.5).normalize(), day: 1, golden: 0 };
    this.setColors(pal, 1);
  }
  /** PCF radius in shadow texels: wider on the bigger map, wider still under cloud */
  private softness() {
    // a low sun throws long, softer shadows; cloud diffuses them further
    const low = 1 - Math.min(1, Math.max(0, this.dir.y));
    return (settings.quality === 'low' ? 1 : this.size > 1024 ? 3 : 2.2) * (1 + low * 0.9) + this.overcast * 4;
  }
  /** a new shadow map size takes a fresh map */
  applyQuality() {
    const n = qualityProfile().shadowMap, s = this.light.shadow;
    if (n === this.size) return;
    this.size = n; s.mapSize.set(n, n);
    s.map?.dispose(); (s as unknown as { map: THREE.WebGLRenderTarget | null }).map = null;
  }
  /** nothing to release: the sun holds no listeners (follow() picks up quality changes itself) */
  dispose() { /* no-op */ }
  /** k: daylight 0 (night) .. 1 (full day) */
  setColors(pal: Palette, k = 1) {
    const oc = this.overcast;
    // warm key, a touch warmer than the palette's sun; cloud greys and dims it
    this.light.color.set(pal.sun).lerp(WARM_KEY, 0.22);
    if (oc > 0) this.light.color.lerp(_g.setRGB(0.78, 0.8, 0.86), oc * 0.5);
    this.light.intensity = 3.3 * k * (1 - oc * 0.55);
    // cool sky fill from above, warm bounce from the ground
    this.hemi.color.set(pal.ambient).lerp(COOL_SKY, 0.22);
    this.hemi.groundColor.set(pal.groundLight).lerp(WARM_BOUNCE, 0.18);
    this.hemi.intensity = 1.3 * (0.55 + 0.45 * k) * (1 + oc * 0.2);
    this.env.sky.setHex(RAMPS.sky[Math.max(0, Math.round(4 * k - oc * 1.2))]);
    // cloud softens the shadows too
    this.light.shadow.radius = this.softness();
  }
  follow(target: THREE.Vector3, viewDist: number) {
    if (qualityProfile().shadowMap !== this.size) this.applyQuality();
    this.look();
    this.skyLight();
    this.light.shadow.radius = this.softness();
    const R = (this.radius = Math.max(26, Math.min(120, viewDist * 1.15)));
    const cam = this.light.shadow.camera;
    cam.left = -R; cam.right = R; cam.top = R; cam.bottom = -R;
    cam.updateProjectionMatrix();
    // snap the focus to shadow texels in light space
    const texel = (2 * R) / this.size;
    const q = _q.setFromUnitVectors(_z.set(0, 0, 1), this.dir);
    const inv = _qi.copy(q).invert();
    const p = _p.copy(target).applyQuaternion(inv);
    p.x = Math.round(p.x / texel) * texel; p.y = Math.round(p.y / texel) * texel;
    p.applyQuaternion(q);
    this.light.target.position.copy(p);
    this.light.position.copy(p).addScaledVector(this.dir, 120);
    this.light.target.updateMatrixWorld();
    this.light.updateMatrixWorld();
  }
  private fillSet = -1; private keySet = -1;
  private readonly bounceSet = new THREE.Color(-1, -1, -1); private readonly goldSet = new THREE.Color(-1, -1, -1); private readonly skySet = new THREE.Color(-1, -1, -1);
  /** the modelling light over what the climate set: the key never climbs past ~52 degrees (a noon sun straight down
   *  flattens every form; this one still throws a shadow a form can sit in). Then the light is made photographic
   *  (look3, polish 2): by day the key is a warm daylight at about 4800 K, warming further as the sun nears the horizon; the sky fill keeps
   *  its level but only a little of its blue (about 8000 K, a clear sky's light, never a saturated blue that turns
   *  green leaves cyan); the ground's bounce is a warm-neutral grey at the land's own brightness (a grass world would
   *  otherwise paint every shade green); by night the moon is a blue-grey, a touch stronger, enough to model the land
   *  round the lamps' warm pools. (Each is applied once to what the climate set: a value it has not set again this
   *  frame is left alone.) */
  private look() {
    const d = this.dir;
    if (d.y > 0.79) {
      let hx = d.x, hz = d.z;
      const hl = Math.hypot(hx, hz);
      if (hl < 0.05) { hx = -0.55; hz = -0.3; } else { hx /= hl; hz /= hl; }
      const k = Math.sqrt(1 - 0.79 * 0.79) / Math.hypot(hx, hz);
      d.set(hx * k, 0.79, hz * k).normalize();
    }
    const h = this.hemi, day = Math.min(1, Math.max(0, this.env.day));
    // (a high sun: the key and sky are neutral; near the horizon the climate's warmth comes through, tamed)
    const high = Math.min(1, Math.max(0, (this.env.sunSky.y - 0.08) / 0.3));
    if (h.intensity !== this.fillSet) { h.intensity *= 1 - 0.16 * day; this.fillSet = h.intensity; }
    if (!h.color.equals(this.skySet)) { const l = lum(h.color); h.color.lerp(_w.copy(day > 0.15 ? COOL_SKY : MOON_SKY).multiplyScalar(l / lum(day > 0.15 ? COOL_SKY : MOON_SKY)), 0.85); this.skySet.copy(h.color); }
    const gc = h.groundColor;
    if (!gc.equals(this.bounceSet)) { const l = lum(gc); gc.lerp(_w.copy(WARM_BOUNCE).multiplyScalar(l / lum(WARM_BOUNCE)), 0.9); this.bounceSet.copy(gc); }
    const L = this.light, night = 1 - Math.min(1, this.env.day / 0.15);
    if (L.intensity !== this.keySet) { L.intensity *= 1 + 0.6 * night; this.keySet = L.intensity; }
    if (!L.color.equals(this.goldSet)) {
      const l = lum(L.color), tgt = night > 0.5 ? MOON : WARM_KEY;
      L.color.lerp(_w.copy(tgt).multiplyScalar(l / lum(tgt)), night > 0.5 ? 0.8 : 0.55 + 0.4 * high);
      this.goldSet.copy(L.color);
    }
  }
  /** the sky probe from the fill's colours and the sun: S(w) - H(w), with H the hemisphere light's own radiance
   *  (a + b y), projected on 64 directions; its mean is dropped so only the direction of the light changes */
  private skyLight() {
    const h = this.hemi, I = h.intensity, s = _s.copy(h.color).multiplyScalar(I), g = _gc.copy(h.groundColor).multiplyScalar(I);
    const sun = _sc.copy(this.light.color).multiplyScalar(this.light.intensity), sd = this.env.sunSky, day = this.env.day;
    const low = Math.max(0, 1 - Math.abs(sd.y) * 2.5);
    const sh = this.sky.sh, c = sh.coefficients;
    for (const v of c) v.set(0, 0, 0);
    const N = SKY_DIRS.length, w = (4 * Math.PI) / N;
    for (const d of SKY_DIRS) {
      // the hemisphere light as radiance: (mean + slope * y) / pi
      _r.set(0, 0, 0);
      const hr = (0.5 * (s.r + g.r) + 0.75 * (s.r - g.r) * d.y), hg = (0.5 * (s.g + g.g) + 0.75 * (s.g - g.g) * d.y), hb = (0.5 * (s.b + g.b) + 0.75 * (s.b - g.b) * d.y);
      let r: number, gg: number, b: number;
      if (d.y >= 0) {
        // the dome: a brighter horizon (warmed by a low sun), the zenith deeper; the sun's aureole
        const t = Math.pow(d.y, 0.6), hz = 1.3 + low * 0.3;
        r = s.r * (hz + (1 - hz) * t); gg = s.g * (hz + (1 - hz) * t); b = s.b * (hz * 0.92 + (1 - hz * 0.92) * t);
        const cs = Math.max(0, d.x * sd.x + d.y * sd.y + d.z * sd.z), au = (Math.pow(cs, 3) * 0.16 + Math.pow(cs, 12) * 0.2) * day;
        r += sun.r * au; gg += sun.g * au; b += sun.b * au;
      } else {
        // the ground: its bounce, brighter on the sunlit side of the view
        const cs = Math.max(0, d.x * sd.x + d.z * sd.z), k = 0.85 + 0.35 * cs * day;
        r = g.r * k; gg = g.g * k; b = g.b * k;
      }
      _r.set((r - hr) / Math.PI, (gg - hg) / Math.PI, (b - hb) / Math.PI);
      THREE.SphericalHarmonics3.getBasisAt(d, _basis);
      for (let i = 0; i < 9; i++) c[i].addScaledVector(_r, _basis[i] * w);
    }
    c[0].set(0, 0, 0);
  }
}
const SKY_DIRS: THREE.Vector3[] = (() => {
  const n = 64, out: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963; out.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
  return out;
})();
const _s = new THREE.Color(), _gc = new THREE.Color(), _sc = new THREE.Color(), _r = new THREE.Vector3(), _basis: number[] = new Array(9).fill(0);
/** moonlight: a blue-grey key, and the night sky's fill (both linear, low chroma) */
const MOON = new THREE.Color().setRGB(0.78, 0.85, 1), MOON_SKY = new THREE.Color().setRGB(0.72, 0.8, 1);
const lum = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
const _w = new THREE.Color();
const _g = new THREE.Color(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _z = new THREE.Vector3(), _p = new THREE.Vector3();

// ================================================================ interiors
/** a soft rectangular emitter (a ceiling panel, a troffer, a lit screen): centre, half-extent axes (it emits along
 *  cross(u, v); a ceiling panel uses u = +x, v = +z and faces down), radiance = colour x intensity, range (m) */
export interface AreaLight {
  pos: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; color: THREE.Color; intensity: number; range: number;
  /** specular weight (0 = diffuse only) */
  spec: number;
  /** haze glow under it (volumetric cone toward the floor) 0..1 */
  beam: number;
  /** off when false */
  on: boolean;
}
/** a light the air glows around (practicals: lamps, screens, the reactor): point-like, round halo */
export interface Glow { pos: THREE.Vector3; color: THREE.Color; intensity: number; range: number; on: boolean }

/**
 * The light of an interior (`scene.userData.interior`; post.ts reads it): soft area panels on the ceiling, haze that
 * glows in cones under them and round the practicals (subtle volumetric beams), strong close contact shadows (SSAO
 * with coloured multi-bounce), and a film look of its own: eye adaptation that ignores the void outside, a soft
 * shoulder that keeps colour in the lamps, a gentle S-curve with cool shadows and warm light.
 * Materials join the panels through gbuf.areaLit(root).
 */
export class InteriorLight {
  readonly areas: AreaLight[] = [];
  readonly glows: Glow[] = [];
  /** contact shadow strength and radius (m) */
  ao = 1.15; aoRadius = 0.55;
  /** haze density for the beams and halos; the air volume's ceiling and floor heights (m) */
  haze = 1; ceilY = 3.4; floorY = 0;
  /** the light level the eye adapts toward, and the overall exposure */
  key = 0.16; exposure = 1;
  /** film grade: S-curve amount and the split tone (shadows, highlights); film 0..1 fades the whole film look
   *  (exposure, shoulder, curve) in, e.g. as a camera moves from outside the hull to inside */
  contrast = 0.22; film = 1;
  readonly splitLo = new THREE.Color(0.93, 0.98, 1.07);
  readonly splitHi = new THREE.Color(1.05, 1.0, 0.92);
  constructor(readonly scene: THREE.Scene) { scene.userData.interior = this; }
  /** a ceiling panel facing down at height y: w along x, d along z (m) */
  panel(x: number, y: number, z: number, w: number, d: number, color: THREE.ColorRepresentation, intensity: number, range = 9, o: { spec?: number; beam?: number } = {}): AreaLight {
    const a: AreaLight = { pos: new THREE.Vector3(x, y, z), u: new THREE.Vector3(w / 2, 0, 0), v: new THREE.Vector3(0, 0, d / 2), color: new THREE.Color(color), intensity, range, spec: o.spec ?? 1, beam: o.beam ?? 1, on: true };
    this.areas.push(a); return a;
  }
  /** a wall or screen emitter facing direction n (horizontal), w wide, h tall */
  wall(pos: THREE.Vector3, n: THREE.Vector3, w: number, h: number, color: THREE.ColorRepresentation, intensity: number, range = 5, o: { spec?: number; beam?: number } = {}): AreaLight {
    const nn = n.clone().setY(0).normalize(), side = new THREE.Vector3(0, 1, 0).cross(nn).normalize();
    // cross(u, v) = n: u = up x n (sideways), v = up
    const u = side.multiplyScalar(w / 2), v = new THREE.Vector3(0, h / 2, 0);
    if (u.clone().cross(v).dot(nn) < 0) u.negate();
    const a: AreaLight = { pos: pos.clone(), u, v, color: new THREE.Color(color), intensity, range, spec: o.spec ?? 0.6, beam: o.beam ?? 0, on: true };
    this.areas.push(a); return a;
  }
  glow(pos: THREE.Vector3, color: THREE.ColorRepresentation, intensity: number, range = 4): Glow {
    const g: Glow = { pos: pos.clone(), color: new THREE.Color(color), intensity, range, on: true };
    this.glows.push(g); return g;
  }
  dispose() { if (this.scene.userData.interior === this) delete this.scene.userData.interior; }

  private sel: { a: AreaLight; k: number }[] = [];
  /** the area lights worth shading this frame (on, lit, nearest the view first), at most `max` */
  pick(cam: THREE.Camera, max: number): AreaLight[] {
    const cp = _p.setFromMatrixPosition(cam.matrixWorld), fw = _fw.set(0, 0, -1).transformDirection(cam.matrixWorld);
    this.sel.length = 0;
    for (const a of this.areas) {
      if (!a.on || a.intensity <= 0) continue;
      _g2.subVectors(a.pos, cp);
      const d = _g2.length(), ahead = _g2.dot(fw) / Math.max(d, 1e-3);
      // what the camera looks at (and what is close) first; behind the eye last
      this.sel.push({ a, k: d * (ahead > 0.2 ? 1 : 3) - a.intensity * 0.5 });
    }
    this.sel.sort((x, y) => x.k - y.k);
    return this.sel.slice(0, max).map((s) => s.a);
  }
}
const _fw = new THREE.Vector3(), _g2 = new THREE.Vector3();
