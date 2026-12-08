// MERIDIAN's item icons (V9 4.1): 32 x 32 pixel sprites in the Minecraft item style, drawn here in code, not rendered:
// each icon is a few shapes painted into a material map, then every part is shaded on its own (light from the top
// left, a bevel from its distance to its edge), stepped down a five-tone hue-shifted ramp with 4x4 ordered dithering,
// given its texture (speckle, cracks, rivets, glints) and a 1 px near-black outline round the whole silhouette.
//   pixIcon(name) -> a cached 32 x 32 canvas (show it with px(cv, k) at a whole multiple, smoothing off)
//   PIX_NAMES: o2 water power food ore ice carbon fuel missiles parts salvage credits
const N = 32;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function rgb2hsl([r, g, b]: RGB): RGB {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hsl2rgb([h, s, l]: RGB): RGB {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
/** five tones from shadow to highlight: the shadows lean to blue-violet and gain saturation, the lights lean to warm */
function ramp(base: string): RGB[] {
  const [h, s, l] = rgb2hsl(hex(base));
  const toward = (from: number, to: number, k: number) => { let d = ((to - from + 540) % 360) - 180; return (from + d * k + 360) % 360; };
  return [-0.3, -0.15, 0, 0.13, 0.26].map((dl, i) => {
    const k = (i - 2) / 2;
    const hh = k < 0 ? toward(h, 250, -k * 0.16) : toward(h, 55, k * 0.12);
    const ss = Math.max(0, Math.min(1, s + (k < 0 ? -k * 0.12 : -k * 0.1)));
    return hsl2rgb([hh, ss, Math.max(0.03, Math.min(0.96, l + dl))]);
  });
}

interface Mat { ramp: RGB[]; bevel?: number; tex?: 'speck' | 'grain' | 'crack' | 'smooth'; lift?: number }
/** a painter: shapes write a material id per pixel; paint() shades, textures and outlines them */
class P {
  m = new Uint8Array(N * N);
  mats: Mat[] = [{ ramp: [] }];
  extra: [number, number, string][] = [];
  constructor(readonly seed: number) {}
  mat(base: string, o: Omit<Mat, 'ramp'> = {}) { this.mats.push({ ramp: ramp(base), ...o }); return this.mats.length - 1; }
  set(x: number, y: number, id: number) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < N && y < N) this.m[y * N + x] = id; }
  fill(test: (x: number, y: number) => boolean, id: number) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (test(x + 0.5, y + 0.5)) this.m[y * N + x] = id; }
  rect(x0: number, y0: number, x1: number, y1: number, id: number) { this.fill((x, y) => x >= x0 && x < x1 && y >= y0 && y < y1, id); }
  rrect(x0: number, y0: number, x1: number, y1: number, r: number, id: number) {
    this.fill((x, y) => { const cx = Math.max(x0 + r, Math.min(x1 - r, x)), cy = Math.max(y0 + r, Math.min(y1 - r, y)); return x >= x0 && x < x1 && y >= y0 && y < y1 && (x - cx) ** 2 + (y - cy) ** 2 <= r * r; }, id);
  }
  ell(cx: number, cy: number, rx: number, ry: number, id: number) { this.fill((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, id); }
  poly(pts: [number, number][], id: number) {
    this.fill((x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }, id);
  }
  line(x0: number, y0: number, x1: number, y1: number, w: number, id: number) {
    const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy;
    this.fill((x, y) => { const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L)); return (x - x0 - t * dx) ** 2 + (y - y0 - t * dy) ** 2 <= (w / 2) ** 2; }, id);
  }
  /** a final pixel over the shading (glints, rivet heads, marks) */
  dot(x: number, y: number, col: string) { this.extra.push([x, y, col]); }
  private rnd(x: number, y: number) { let h = (x * 374761393 + y * 668265263 + this.seed * 2654435761) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  paint(): HTMLCanvasElement {
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d')!, img = g.createImageData(N, N), d = img.data;
    const id = (x: number, y: number) => (x < 0 || y < 0 || x >= N || y >= N ? 0 : this.m[y * N + x]);
    // each part's distance to its own edge (chamfer, capped): its bevel and roundness
    const dist = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) dist[i] = this.m[i] ? 9 : 0;
    for (let pass = 0; pass < 2; pass++) for (let k = 0; k < N * N; k++) {
      const i = pass ? N * N - 1 - k : k, x = i % N, y = (i / N) | 0, me = this.m[i]; if (!me) continue;
      for (const [ox, oy] of pass ? [[1, 0], [0, 1], [1, 1], [-1, 1]] : [[-1, 0], [0, -1], [-1, -1], [1, -1]]) {
        const nx = x + ox, ny = y + oy, nd = id(nx, ny) !== me ? 0 : dist[ny * N + nx];
        dist[i] = Math.min(dist[i], nd + (ox && oy ? 1.4 : 1));
      }
    }
    const D = (x: number, y: number, me: number) => (id(x, y) !== me ? 0 : dist[y * N + x]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, me = this.m[i], o = i * 4;
      if (!me) {
        // the outline: any empty pixel touching the silhouette (8-neighbourhood) goes near-black, tinted by its part
        let near = 0;
        for (let oy = -1; oy <= 1 && !near; oy++) for (let ox = -1; ox <= 1; ox++) { const q = id(x + ox, y + oy); if (q) { near = q; break; } }
        if (near) { const c = this.mats[near].ramp[0]; d[o] = c[0] * 0.25; d[o + 1] = c[1] * 0.22; d[o + 2] = c[2] * 0.3 + 6; d[o + 3] = 255; }
        continue;
      }
      const mt = this.mats[me], bev = mt.bevel ?? 1, dc = dist[i];
      // light from the top left: brighter where the part's top-left edge is near, darker toward its bottom right
      const gx = D(x + 1, y + 1, me) - D(x - 1, y - 1, me);
      let s = 0.5 + (mt.lift ?? 0) + bev * (0.16 * Math.max(-2, Math.min(2, gx)) + 0.05 * Math.min(dc, 3) - 0.06);
      // a part's own seam: the pixel right below / right of another part sits in its shadow
      if (id(x - 1, y) && id(x - 1, y) !== me && id(x - 1, y) !== 0) s -= 0.05;
      if (id(x, y - 1) && id(x, y - 1) !== me) s -= 0.12;
      const r = this.rnd(x, y);
      if (mt.tex === 'speck') s += r < 0.12 ? -0.22 : r > 0.92 ? 0.18 : 0;
      else if (mt.tex === 'grain') s += (r - 0.5) * 0.18;
      else if (mt.tex === 'crack') s += ((x * 3 + y * 5 + Math.floor(this.seed)) % 11 === 0 ? 0.28 : 0) + (r - 0.5) * 0.08;
      const t = Math.max(0, Math.min(4, s * 4 + BAYER[(y & 3) * 4 + (x & 3)] - 0.5));
      const c = mt.ramp[Math.max(0, Math.min(4, Math.round(t)))];
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    for (const [x, y, col] of this.extra) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    return cv;
  }
}

const ART: Record<string, (p: P) => void> = {
  o2: (p) => {
    const body = p.mat('#3f86d6', { bevel: 1.2, tex: 'smooth' }), cap = p.mat('#a8adb4', { bevel: 1 }), band = p.mat('#e8e4d4', { bevel: 0.7 }), valve = p.mat('#d8b040');
    p.rrect(9, 9, 23, 30, 5, body); p.rect(13, 5, 19, 10, cap); p.rect(11, 3, 21, 6, valve); p.rect(9, 16, 23, 21, band);
    for (const [x, y] of [[13, 18], [14, 17], [14, 19], [15, 18], [17, 17], [18, 17], [18, 18], [17, 19], [18, 19]] as const) p.dot(x, y, '#203a68');
    p.dot(11, 12, '#d8f0ff'); p.dot(11, 13, '#a8d4ff'); p.dot(11, 24, '#a8d4ff');
  },
  water: (p) => {
    const w = p.mat('#2f9ae8', { bevel: 1.3, tex: 'smooth' });
    p.ell(16, 20, 9.5, 9, w); p.poly([[16, 2], [24.5, 18], [7.5, 18]], w);
    p.dot(11, 17, '#e8fbff'); p.dot(11, 18, '#e8fbff'); p.dot(12, 15, '#c8f0ff'); p.dot(11, 20, '#a8e0ff'); p.dot(13, 13, '#c8f0ff');
  },
  power: (p) => {
    const shell = p.mat('#4a5058', { bevel: 1, tex: 'grain' }), top = p.mat('#e8c040', { bevel: 0.8 }), term = p.mat('#b8bcc4'), bolt = p.mat('#ffd84a', { lift: 0.15, bevel: 0.5 });
    p.rrect(8, 8, 24, 30, 2, shell); p.rect(8, 8, 24, 12, top); p.rect(13, 4, 19, 8, term);
    p.poly([[18, 13], [12, 21], [16, 21], [14, 28], [21, 19], [17, 19], [19, 13]], bolt);
  },
  food: (p) => {
    const pot = p.mat('#8a6a4a', { bevel: 1, tex: 'grain' }), soil = p.mat('#4a3424', { tex: 'speck' }), leaf = p.mat('#5cc44a', { bevel: 1.1 }), leaf2 = p.mat('#3e9a3a', { bevel: 1 }), stem = p.mat('#3a7a2a');
    p.poly([[7, 20], [25, 20], [22, 30], [10, 30]], pot); p.rect(8, 19, 24, 22, soil);
    p.line(16, 20, 16, 11, 2, stem);
    p.ell(10.5, 11, 6.5, 4, leaf2); p.ell(21.5, 9, 6.5, 4.2, leaf); p.ell(16, 6, 3.4, 4.5, leaf);
    p.dot(8, 10, '#a8f088'); p.dot(19, 7, '#c8ff98'); p.dot(15, 4, '#c8ff98');
  },
  ore: (p) => {
    const rock = p.mat('#8a5c48', { bevel: 1.2, tex: 'speck' }), vein = p.mat('#c8784a', { bevel: 0.6, lift: 0.1 });
    p.poly([[6, 18], [10, 9], [18, 6], [26, 11], [28, 21], [22, 28], [11, 28]], rock);
    p.line(11, 15, 17, 12, 2, vein); p.line(17, 21, 23, 18, 2, vein);
    for (const [x, y] of [[12, 22], [20, 13], [24, 22], [14, 10]] as const) p.dot(x, y, '#e8e8f0');
    p.dot(16, 18, '#f0c088');
  },
  ice: (p) => {
    const a = p.mat('#9ad8f4', { bevel: 1, tex: 'crack', lift: 0.08 }), b = p.mat('#5aa8e0', { bevel: 1 }), c = p.mat('#c8f0ff', { bevel: 0.6, lift: 0.1 });
    p.poly([[5, 20], [11, 7], [20, 4], [27, 12], [27, 22], [18, 29], [9, 27]], b);
    p.poly([[11, 7], [20, 4], [27, 12], [17, 15]], c); p.poly([[5, 20], [11, 7], [17, 15], [14, 25], [9, 27]], a);
    p.dot(13, 8, '#ffffff'); p.dot(14, 8, '#ffffff'); p.dot(20, 6, '#ffffff'); p.dot(8, 18, '#e8fbff');
  },
  carbon: (p) => {
    const c = p.mat('#3a3a46', { bevel: 1.2, tex: 'speck' }), sheen = p.mat('#5a5e72', { bevel: 0.5, lift: 0.1 });
    p.poly([[5, 21], [8, 12], [15, 7], [23, 8], [28, 16], [25, 26], [14, 29]], c);
    p.poly([[10, 13], [15, 9], [19, 10], [13, 16]], sheen);
    for (const [x, y] of [[12, 11], [22, 12], [18, 22], [9, 20]] as const) p.dot(x, y, '#9aa4c8');
  },
  fuel: (p) => {
    const body = p.mat('#e07a28', { bevel: 1.2, tex: 'grain' }), stripe = p.mat('#2a2622'), cap = p.mat('#b0b4bc', { bevel: 1 });
    p.rrect(8, 8, 24, 30, 3, body); p.rect(12, 4, 20, 9, cap);
    p.fill((x, y) => x >= 8 && x < 24 && y >= 17 && y < 25 && (y < 18 || y >= 24 || ((Math.floor(x) - Math.floor(y) + 64) % 6) < 3), stripe);
    p.dot(10, 11, '#ffd8a8'); p.dot(10, 12, '#ffc888');
  },
  missiles: (p) => {
    const body = p.mat('#d8d8d0', { bevel: 1 }), nose = p.mat('#e04a3a', { bevel: 1 }), fin = p.mat('#5a6270', { bevel: 0.8 }), noz = p.mat('#3a3a40');
    p.poly([[8, 24], [13, 19], [4, 18]], fin); p.poly([[8, 24], [13, 19], [14, 28]], fin);
    p.line(8, 24, 22, 10, 6, body); p.poly([[20, 8], [28, 4], [24, 12]], nose); p.line(5, 27, 7, 25, 4, noz);
    p.dot(12, 18, '#ffffff'); p.dot(13, 17, '#ffffff'); p.dot(15, 16, '#e04a3a'); p.dot(16, 15, '#e04a3a');
  },
  parts: (p) => {
    const gear = p.mat('#9aa2ac', { bevel: 1.1, tex: 'grain' }), hub = p.mat('#c8a050', { bevel: 1 });
    p.ell(16, 16, 9.5, 9.5, gear);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; p.line(16 + Math.cos(a) * 9, 16 + Math.sin(a) * 9, 16 + Math.cos(a) * 13, 16 + Math.sin(a) * 13, 4, gear); }
    p.ell(16, 16, 4.5, 4.5, hub); p.ell(16, 16, 2, 2, 0);
    p.dot(10, 11, '#f0f4f8'); p.dot(11, 10, '#f0f4f8');
  },
  salvage: (p) => {
    const plate = p.mat('#6a7a6a', { bevel: 0.9, tex: 'grain' }), rust = p.mat('#a85a30', { tex: 'speck' }), torn = p.mat('#8a9488', { bevel: 0.6 });
    p.poly([[4, 10], [20, 5], [28, 9], [26, 18], [29, 25], [17, 29], [12, 25], [6, 27], [7, 19]], plate);
    p.poly([[19, 20], [26, 18], [28, 24], [20, 27]], rust); p.poly([[20, 5], [28, 9], [23, 11]], torn);
    for (const [x, y] of [[8, 13], [13, 11], [18, 9], [9, 22], [15, 20]] as const) { p.dot(x, y, '#d8e0d0'); p.dot(x + 1, y + 1, '#2a3028'); }
  },
  credits: (p) => {
    const coin = p.mat('#e8b840', { bevel: 1.3 }), face = p.mat('#c89020', { bevel: 0.7 });
    p.ell(16, 16, 11, 11, coin); p.ell(16, 16, 7.5, 7.5, face);
    p.poly([[16, 10], [21, 16], [16, 22], [11, 16]], coin);
    p.dot(9, 11, '#fff4c8'); p.dot(10, 10, '#fff4c8');
  },
};
export const PIX_NAMES = Object.keys(ART);
const cache = new Map<string, HTMLCanvasElement>();
/** the 32 x 32 sprite for a resource or good (null: none drawn) */
export function pixIcon(name: string): HTMLCanvasElement | null {
  const hit = cache.get(name); if (hit) return hit;
  const f = ART[name]; if (!f) return null;
  const p = new P(PIX_NAMES.indexOf(name) + 1); f(p);
  const cv = p.paint(); cache.set(name, cv);
  return cv;
}
