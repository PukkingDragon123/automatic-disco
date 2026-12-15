// EXTANT's drawing kit (DESIGN.md 1): the field guide's ink. One family of engraved line glyphs (24-unit grid, drawn
// as strokes in currentColor; a '*' subpath is filled), DOM and SVG builders, easing and the small animations every
// screen shares: lines that draw themselves on, numbers that count up, tweens on the frame clock. No images: every
// glyph is a path, so it stays crisp at any UI scale and can be drawn into a canvas as a Path2D.

// ------------------------------------------------------------------------------------------------ builders
export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', parent?: Element | null, html = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; parent?.appendChild(e); return e;
};
const NS = 'http://www.w3.org/2000/svg';
export const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element | null): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  parent?.appendChild(e);
  return e;
};
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** frame-rate independent approach */
export const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);

// ------------------------------------------------------------------------------------------------ easing
export const ease = {
  out: (t: number) => 1 - (1 - t) ** 3,
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  outExpo: (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  outBack: (t: number) => { const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
  inQuad: (t: number) => t * t,
  /** slow start, a long glide and a soft landing: the CENTURY's years */
  glide: (t: number) => (t < 0.12 ? (t / 0.12) ** 2 * 0.06 : t > 0.86 ? 1 - ((1 - t) / 0.14) ** 2 * 0.1 : 0.06 + ((t - 0.12) / 0.74) * 0.84),
};
/** a tween on the animation frame; returns a cancel */
export function tween(ms: number, f: (k: number) => void, e: (t: number) => number = ease.out, done?: () => void): () => void {
  const t0 = performance.now(); let raf = 0, dead = false;
  const step = () => {
    if (dead) return;
    const t = Math.min(1, (performance.now() - t0) / Math.max(1, ms));
    f(e(t));
    if (t < 1) raf = requestAnimationFrame(step); else done?.();
  };
  step();
  return () => { dead = true; cancelAnimationFrame(raf); };
}
/** a number counting from its shown value to `to` */
export function countUp(node: HTMLElement | SVGElement, to: number, ms = 900, fmt: (v: number) => string = (v) => String(Math.round(v)), from?: number) {
  const a = from ?? Number((node as HTMLElement).dataset.v ?? to);
  (node as HTMLElement).dataset.v = String(to);
  return tween(ms, (k) => { node.textContent = fmt(lerp(a, to, k)); }, ease.out);
}
const DIE: Record<string, string> = { starvation: 'starved', thirst: 'died of thirst', predation: 'killed', bleeding: 'bled out', drowning: 'drowned', disease: 'taken by sickness', 'old age': 'died of old age', exposure: 'died of exposure', 'ended by choice': 'ended by choice' };
/** how a life ended, as the epitaph says it: 'a Sawjaw' reads 'killed by a Sawjaw' */
export const howDied = (cause: string) => DIE[cause] ?? (/^(a|an|the) /i.test(cause) ? `killed by ${cause}` : cause);
export const roman = (n: number) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][n] ?? String(n);
export const kg = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} t` : m >= 10 ? `${Math.round(m)} kg` : `${m.toFixed(1)} kg`);

// ------------------------------------------------------------------------------------------------ the glyphs
const C = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
/** an Archimedean-to-log spiral (ammonites, coiled guts) as a polyline */
function spiral(cx: number, cy: number, r0: number, r1: number, turns: number, a0 = 0, n = 46) {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + t * turns * Math.PI * 2, r = r0 * Math.pow(r1 / r0, t);
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}`;
  }
  return d;
}
/** an ammonite: the whorl and its ribs */
function ammonite() {
  let d = spiral(12, 12, 1.2, 9, 2.15, 0.4);
  for (let i = 0; i < 11; i++) {
    const t = 0.42 + (i / 11) * 0.58, a = 0.4 + t * 2.15 * Math.PI * 2, r = 1.2 * Math.pow(9 / 1.2, t), r2 = r * 0.62;
    d += `|M${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}L${(12 + Math.cos(a - 0.3) * r2).toFixed(2)} ${(12 + Math.sin(a - 0.3) * r2).toFixed(2)}`;
  }
  return d;
}
const rays = (cx: number, cy: number, r0: number, r1: number, n: number, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * Math.PI * 2; return `M${(cx + Math.cos(a) * r0).toFixed(2)} ${(cy + Math.sin(a) * r0).toFixed(2)}L${(cx + Math.cos(a) * r1).toFixed(2)} ${(cy + Math.sin(a) * r1).toFixed(2)}`; }).join('|');
const TRACK = 'M12 21v-6.6|M12 14.4 7.2 7.6|M12 14.4l4.8-6.8|M12 14.4V5.2|M7.2 7.6l-.9-1.8|M16.8 7.6l.9-1.8|M12 5.2V3.4';
const SNOW = 'M12 3v18|M4.2 7.5l15.6 9|M4.2 16.5l15.6-9|M9.8 4.6 12 6.2l2.2-1.6|M9.8 19.4 12 17.8l2.2 1.6|M4.6 10.4l2.4-.8-.4-2.6|M19.4 13.6l-2.4.8.4 2.6|M4.6 13.6l2.4.8-.4 2.6|M19.4 10.4l-2.4-.8.4-2.6';
const SUN = `${C(12, 12, 3.6)}|${rays(12, 12, 6, 8.6, 8)}`;
const MICROBE = `${C(12, 12, 5)}|${rays(12, 12, 5, 7.6, 7, 0.3)}|*${C(10.4, 11, 1)}|*${C(13.6, 13.4, 0.8)}|*${C(13.2, 10, 0.55)}`;
const EYE = `M2.5 12s3.6-6.2 9.5-6.2 9.5 6.2 9.5 6.2-3.6 6.2-9.5 6.2S2.5 12 2.5 12z|${C(12, 12, 3)}|*${C(12, 12, 1.2)}`;
const TEETH = 'M3 7.5h18|M3 16.5h18|M4.5 7.5l1.6 3.3 1.6-3.3 1.6 3.3 1.6-3.3 1.6 3.3 1.6-3.3 1.6 3.3 1.6-3.3 1.6 3.3|M4.5 16.5l1.6-3.3 1.6 3.3 1.6-3.3 1.6 3.3 1.6-3.3 1.6 3.3 1.6-3.3 1.6 3.3 1.6-3.3';
const SICKLE = 'M5 19.6c7.6-.6 12.6-6.2 13.8-14.8-2.4 5.6-7.2 9-13.8 10.6|M5 15.4c1 1.4 1 2.8 0 4.2';
const PLATES = 'M3 17.5c5-3.2 13-3.2 18 0|M5.2 16.2 7 10.6l2.2 4.8|M9.9 14.9 12 8.6l2.1 6.3|M14.8 15l2.2-4.8 1.8 5.6';
const HORNS = 'M8.4 18c-4-1-5.6-6.2-3.2-11.4.6 4.2 2 6.8 5.2 7.8|M15.6 18c4-1 5.6-6.2 3.2-11.4-.6 4.2-2 6.8-5.2 7.8|M8.4 18h7.2';
const CLUB = `M2.6 9.2c4.8 0 8.6 1.9 11.2 4.6|${C(17, 15.6, 3.6)}|M15.6 12.2l-.6-1.6|M20.3 14.1l1.5-.7|M18.4 19.1l.5 1.5`;
const CREST = 'M4.6 18.6c2-6.2 7-10.2 14.4-11.2|M7.8 14.6 5.6 8.2|M10.4 12.2 9.4 5.6|M13 10.6l.4-6|M15.6 9.4l1.8-4.6|M18 8.6l2.6-3';
const FRILL = `M6 18.6a7.6 7.6 0 0 1 12.6-8.4|${rays(9.2, 17.2, 2.4, 9, 5, -2.6).split('|').slice(0, 5).join('|')}`;
const MEMBRANE = 'M3 8.2c5.6.2 11 2.6 18 8.4-6.2-1.6-10.4-1-15.6 1.8-.6-3.4-1.4-6.6-2.4-10.2z|M6.2 10.4l1.6 5|M10 11.8l.8 4.2|M14 13.4v2.8';
const FEATHER = 'M18.6 5.2C14 4.8 8.6 8 6.6 14l-1.2 4.8 4.8-1.2C16.2 15.6 19 10 18.6 5.2z|M5.4 18.8 15.2 9|M9.6 13.8l-.6-2.8|M12.4 11l-.4-3|M11.4 15.4l2.8.6|M14.2 12.6l2.8.4';
const JAWS = 'M3 10.4 13.2 6l7.8 3-8.6 2.4z|M4.6 13.6l9 4.2 7.2-3-8-1.2z|M7.4 9.2l.6 1.6|M10.4 8l.5 1.6|M9 15.4l.5-1.5|M12.4 16.8l.4-1.6';
const DEN = 'M3.4 13.4c1.3 4.3 4.8 6.6 8.6 6.6s7.3-2.3 8.6-6.6|M2.6 13.4h18.8|M5.4 16.4l4.2-1.2|M10.6 17.6l5-1.6|M9.2 13.3c-1.7 0-2.8-1.6-2.8-3.6S7.6 5.8 9.2 5.8s2.8 2 2.8 3.9-1.1 3.6-2.8 3.6|M15 13.3c-1.5 0-2.5-1.4-2.5-3.2s1.1-3.4 2.5-3.4 2.5 1.7 2.5 3.4-1 3.2-2.5 3.2';
const HAUNCH = 'M10.2 15.2C7.6 12.4 8 7.2 11.8 5.1c3.5-2 8-.1 8.5 4 .5 4.1-3.3 7.4-7.4 6.8|M10.2 15.2l-3.8 3.6|M6.4 18.8c-.9-.7-2.3-.3-2.5.8-.2.9.5 1.6 1.3 1.6 0 .8.7 1.5 1.6 1.3 1.1-.2 1.5-1.6.8-2.5|M13 9.6c1.2-1 2.9-1 4 .2';
const LEAF = 'M5 19.2C5 11 10 5 19.2 5 19.2 14 13.2 19.2 5 19.2z|M5 19.2l9.4-9.4|M9.2 15l-.4-3.2|M12 12.2l-.2-3.4|M9.2 15l3.2.4|M12 12.2l3.2.2';
const DROP = 'M12 3.5c3.2 4.3 5.6 7.6 5.6 10.6a5.6 5.6 0 0 1-11.2 0c0-3 2.4-6.3 5.6-10.6z|M9.4 14.6c.2 1.4 1.1 2.3 2.5 2.6';
const HELIX = 'M7 3c0 4.6 10 4.4 10 9s-10 4.4-10 9|M17 3c0 4.6-10 4.4-10 9s10 4.4 10 9|M8.6 6.4h6.8|M8.6 17.6h6.8|M10.2 12h3.6';
const RINGS = `${C(9.4, 12, 5.2)}|${C(14.6, 12, 5.2)}`;
const SOCIAL = `*${C(12, 6, 2.1)}|*${C(5.8, 17.2, 2.1)}|*${C(18.2, 17.2, 2.1)}|M10.9 7.9 6.9 15.3|M13.1 7.9l4 7.4|M8.1 17.2h7.8`;
const EGG = `M12 3.4c3.6 0 6.2 5.2 6.2 9.8a6.2 6.2 0 0 1-12.4 0c0-4.6 2.6-9.8 6.2-9.8z|*${C(10.2, 11, 0.75)}|*${C(13.8, 14.6, 0.6)}|*${C(13.4, 9, 0.45)}|*${C(10.6, 16, 0.5)}`;
const BONE = `M8 16l8-8|M8 16c-.4 1.6-2.6 2.4-3.6 1.2-.9-1 .1-2.3 1.2-2.4-.2-1.1.9-2.2 2-1.4 1 .7.9 2 .4 2.6|M16 8c.4-1.6 2.6-2.4 3.6-1.2.9 1-.1 2.3-1.2 2.4.2 1.1-.9 2.2-2 1.4-1-.7-.9-2-.4-2.6`;
const GUT = `${spiral(12, 12.4, 1.4, 7.8, 2.2, 2.4)}|M12 2.6c0 1.2.4 2 1.4 2.4`;

export const ICONS: Record<string, string> = {
  // the body
  food: HAUNCH, water: DROP, stamina: 'M3.5 8.6h10.6a2.6 2.6 0 1 0-2.6-2.6|M3.5 12.6h14.6a2.6 2.6 0 1 1-2.6 2.6|M3.5 16.8h6.2',
  rest: 'M15.4 4.2a8 8 0 1 0 4.4 12.4 6.6 6.6 0 0 1-4.4-12.4z', health: 'M2.6 12.6h4.2l1.9-4.8 3 9.6 2.5-7 1.7 2.2h5.5',
  blood: `M10 4c2.8 3.8 5 6.7 5 9.4a5 5 0 0 1-10 0C5 10.7 7.2 7.8 10 4z|*M17.6 13.4c1 1.4 1.9 2.6 1.9 3.6a1.9 1.9 0 0 1-3.8 0c0-1 .9-2.2 1.9-3.6z`,
  temp: 'M10 14.4V5a2 2 0 0 1 4 0v9.4a3.7 3.7 0 1 1-4 0z|M12 8.2v8.4', fat: `${C(9, 10.6, 3.6)}|${C(16.4, 14.6, 2.5)}|${C(14.2, 6.4, 1.7)}|${C(8.6, 17.4, 1.5)}`,
  // states
  cold: SNOW, hot: `${SUN}`, sick: MICROBE, toxin: `M9.4 3.4h5.2|M10.4 3.4v5.2L5.6 17.2A2.1 2.1 0 0 0 7.4 20.4h9.2a2.1 2.1 0 0 0 1.8-3.2l-4.8-8.6V3.4|M7.4 15.2h9.2|*${C(10.6, 17.6, 0.8)}|*${C(13.6, 16.8, 0.6)}`,
  drown: `${C(8, 15.5, 3.2)}|${C(15, 9.6, 2.3)}|${C(10.6, 5.2, 1.4)}|${C(17.6, 17.4, 1.2)}`,
  sleep: 'M13.4 6.2a7 7 0 1 0 4.6 10.8 5.8 5.8 0 0 1-4.6-10.8z|M15.4 3.4h4l-4 4.4h4', lie: 'M2.6 17.6h18.8|M5 17.6c0-2.8 2.6-4.8 6.4-4.8 3.8 0 7.2 2 7.2 4.8|M16.2 13.4c.6-1.4 1.8-2.2 3.2-2.2',
  sneak: TRACK, swim: 'M3 9.6c2 0 2.2-1.6 4.5-1.6s2.5 1.6 4.5 1.6 2.2-1.6 4.5-1.6 2.5 1.6 4.5 1.6|M3 14.6c2 0 2.2-1.6 4.5-1.6s2.5 1.6 4.5 1.6 2.2-1.6 4.5-1.6 2.5 1.6 4.5 1.6|M6 19.4c1.4 0 1.6-1.2 3.2-1.2s1.8 1.2 3.2 1.2',
  broken: `M3.4 12h5.4l1.3-2.6 2.2 5.2 1.4-2.6h6.9|${C(3.6, 10.4, 1.3)}|${C(3.6, 13.6, 1.3)}|${C(20.4, 10.4, 1.3)}|${C(20.4, 13.6, 1.3)}`,
  bleed: 'M8 3.6c2.4 3.4 4.2 5.8 4.2 8.2a4.2 4.2 0 0 1-8.4 0c0-2.4 1.8-4.8 4.2-8.2z|M16 11c1.8 2.5 3.1 4.3 3.1 6a3.1 3.1 0 0 1-6.2 0c0-1.7 1.3-3.5 3.1-6z',
  fullness: 'M4 6h16|M4 6l1.6 13.2a1.6 1.6 0 0 0 1.6 1.4h9.6a1.6 1.6 0 0 0 1.6-1.4L20 6|M5.8 12h12.4',
  // calls
  contact: `*${C(12, 12, 1.7)}|M8.4 8.4a5.1 5.1 0 0 0 0 7.2|M15.6 8.4a5.1 5.1 0 0 1 0 7.2|M5.4 5.8a8.8 8.8 0 0 0 0 12.4|M18.6 5.8a8.8 8.8 0 0 1 0 12.4`,
  alarm: 'M2.6 15.6l2.4-7 2.4 7 2.4-7 2.4 7 2.4-7 2.4 7 2.4-7 2.4 7|M12 3.2v1.6|M12 19.2v1.6',
  threat: TEETH, mating: RINGS,
  distress: 'M2.8 6.4c1.6 0 2 2.2 3.6 2.2s1.8-1.6 3.2-.8 1.4 3.8 2.9 4.4 2-1 3.4.2 1.4 4.6 2.8 5.4 2.5.4 2.5.4|M17.6 19.8l2.6-1.8-.4 3.1',
  roar: 'M3.4 12l6.2-4.4v8.8z|M13 7.6a6.2 6.2 0 0 1 0 8.8|M16 5a9.8 9.8 0 0 1 0 14|M19 2.6a13.2 13.2 0 0 1 0 18.8',
  // orders and doings
  follow: 'M3.4 12h1|M7 12h1|M10.6 12h8|M15.2 8.6l3.4 3.4-3.4 3.4', hold: 'M7.4 21V3.6|M7.4 4.2c3-1.6 6.2 1.6 10.6 0v7.4c-4.4 1.6-7.6-1.6-10.6 0',
  hunt: `${C(12, 12, 6.4)}|M12 2.6v5|M12 16.4v5|M2.6 12h5|M16.4 12h5|*${C(12, 12, 1)}`,
  scatter: 'M10 10 4.4 4.4|M4.4 8V4.4H8|M14 10l5.6-5.6|M16 4.4h3.6V8|M10 14l-5.6 5.6|M4.4 16v3.6H8|M14 14l5.6 5.6|M16 19.6h3.6V16',
  move: `M12 21s-6.2-6.2-6.2-10.6a6.2 6.2 0 0 1 12.4 0C18.2 14.8 12 21 12 21z|${C(12, 10.4, 2.1)}`,
  graze: LEAF, eat: HAUNCH, drink: DROP, flee: 'M3.4 12h15|M14.2 7.2 19 12l-4.8 4.8|M3.4 8h4|M3.4 16h4', court: RINGS, guard: DEN,
  // the senses view
  scent: 'M7.6 20.4c-2.2-3 2.2-5.2 0-8.2s2.2-5.2 0-8.2|M12.2 20.4c-2.2-3 2.2-5.2 0-8.2s2.2-5.2 0-8.2|M16.8 20.4c-2.2-3 2.2-5.2 0-8.2s2.2-5.2 0-8.2',
  sound: `*${C(4.6, 12, 1.7)}|M8.4 8.4a5.1 5.1 0 0 1 0 7.2|M11.4 5.8a8.8 8.8 0 0 1 0 12.4|M14.6 3.2a12.4 12.4 0 0 1 0 17.6`,
  sight: EYE, cone: 'M12 20.4 4.2 5.2|M12 20.4l7.8-15.2|M4.2 5.2c2.2-1.4 5-2.2 7.8-2.2s5.6.8 7.8 2.2|M7.2 11c1.4-.7 3-1.1 4.8-1.1s3.4.4 4.8 1.1',
  // establishment, meta
  track: TRACK, gens: `M12 20.6v-6.4|M12 14.2 6.4 8.4|M12 14.2l5.6-5.8|*${C(6.4, 7.2, 1.7)}|*${C(17.6, 7.2, 1.7)}|*${C(12, 20.6, 1.7)}|M6.4 5.5V3.2|M17.6 5.5V3.2`,
  den: DEN, ep: ammonite(), seal: `${C(12, 10, 6.2)}|${C(12, 10, 4.2)}|M8.6 15.4 7.2 21l4.8-2.4 4.8 2.4-1.4-5.6`,
  diversity: HELIX, range: 'M3.6 6.2 9 4l6 2.2L20.4 4v14l-5.4 2.2L9 18l-5.4 2.2z|M9 4v14|M15 6.2v14', survivors: TRACK, adults: `${C(12, 7.4, 3.4)}|M5.4 20.4c.6-4.4 3.2-7 6.6-7s6 2.6 6.6 7`,
  // CENTURY's events
  drought: `${C(12, 7.4, 3)}|${rays(12, 7.4, 4.8, 6.6, 8)}|M2.8 15.4h18.4|M5.2 15.4l2 2.8 2.8-.8 1.6 3.4|M14.2 15.4l1.2 2.4 2.8.6.8 2.4`,
  flood: 'M3 13.6c2 0 2.2-1.6 4.5-1.6s2.5 1.6 4.5 1.6 2.2-1.6 4.5-1.6 2.5 1.6 4.5 1.6|M3 18.4c2 0 2.2-1.6 4.5-1.6s2.5 1.6 4.5 1.6 2.2-1.6 4.5-1.6 2.5 1.6 4.5 1.6|M12 9V2.6|M9.4 5.2 12 2.6l2.6 2.6',
  heat: `${C(12, 8, 3.2)}|${rays(12, 8, 5, 6.8, 8)}|M5.4 17c1.4-1.2 2.6 1.2 4 0s2.6 1.2 4 0 2.6 1.2 4 0|M7.4 20.6c1.2-1 2.2 1 3.4 0s2.2 1 3.4 0`,
  plague: MICROBE, apex: 'M6.6 3.6c1.8 5.2 1.8 11.6 0 16.8|M12 3c1.8 5.6 1.8 12.4 0 18|M17.4 3.6c1.8 5.2 1.8 11.6 0 16.8',
  famine: 'M3.4 11.6h17.2a8.6 8.6 0 0 1-17.2 0z|M9.2 20.2h5.6|M12 8.6V6.2', bloom: 'M12 21v-8.2|M12 12.8c-4 0-6.2-3-6.2-6.2 3 0 6.2 2.2 6.2 6.2z|M12 12.8c4 0 6.2-3 6.2-6.2-3 0-6.2 2.2-6.2 6.2z|M8.2 21h7.6',
  // skill branches and their nodes
  Body: BONE, Weapons: SICKLE, Senses: EYE, Metabolism: GUT, Social: SOCIAL, Brood: EGG,
  bones: BONE, stride: TRACK, frame: 'M3.4 12h17.2|M6.6 8.8 3.4 12l3.2 3.2|M17.4 8.8l3.2 3.2-3.2 3.2|M12 4.6v14.8', plates: PLATES,
  giant: 'M12 20.8V3.4|M8.6 6.8 12 3.4l3.4 3.4|M4.4 20.8h15.2|M7 16.6h10', teeth: TEETH, sickle: SICKLE, horns: HORNS, club: CLUB, crush: JAWS,
  nose: 'M7.6 20.4c-2.2-3 2.2-5.2 0-8.2s2.2-5.2 0-8.2|M12.2 20.4c-2.2-3 2.2-5.2 0-8.2s2.2-5.2 0-8.2|M16.8 20.4c-2.2-3 2.2-5.2 0-8.2s2.2-5.2 0-8.2',
  nighteye: `${EYE}|M18.2 2.8a3 3 0 1 0 2.8 4 2.4 2.4 0 0 1-2.8-4z`, ears: `*${C(4.6, 12, 1.7)}|M8.4 8.4a5.1 5.1 0 0 1 0 7.2|M11.4 5.8a8.8 8.8 0 0 1 0 12.4|M14.6 3.2a12.4 12.4 0 0 1 0 17.6`,
  crest: CREST, sentinel: `M12 21V9.6|${C(12, 7, 2.6)}|M7.2 3.6a6.8 6.8 0 0 0 0 6.8|M16.8 3.6a6.8 6.8 0 0 1 0 6.8|M4.4 1.8a10 10 0 0 0 0 10.4|M19.6 1.8a10 10 0 0 1 0 10.4`,
  irongut: GUT, broad: `${LEAF.split('|')[0]}|M5 19.2l9.4-9.4|${C(17.6, 17.2, 2.6)}`, fatres: `${C(9, 10.6, 3.6)}|${C(16.4, 14.6, 2.5)}|${C(14.2, 6.4, 1.7)}|${C(8.6, 17.4, 1.5)}`,
  heatt: SUN, hide: `${SNOW.split('|').slice(0, 3).join('|')}|${C(12, 12, 8.6)}`,
  groom: SOCIAL, tactics: `${C(12, 12, 6.4)}|M12 2.6v5|M12 16.4v5|M2.6 12h5|M16.4 12h5`, voice: 'M3.4 12l6.2-4.4v8.8z|M13 7.6a6.2 6.2 0 0 1 0 8.8|M16 5a9.8 9.8 0 0 1 0 14|M19 2.6a13.2 13.2 0 0 1 0 18.8',
  alliance: RINGS, alpha: `M4 17.4 5.6 7l4 4.4L12 4.4l2.4 7L18.4 7 20 17.4z|M4 20.4h16`,
  clutch: `M8.6 4.6c2.6 0 4.4 3.8 4.4 7a4.4 4.4 0 0 1-8.8 0c0-3.2 1.8-7 4.4-7z|M16 8.6c2 0 3.4 2.8 3.4 5.4a3.4 3.4 0 0 1-6.8 0`, nest: DEN,
  growth: 'M12 21v-8.2|M12 12.8c-4 0-6.2-3-6.2-6.2 3 0 6.2 2.2 6.2 6.2z|M12 12.8c4 0 6.2-3 6.2-6.2-3 0-6.2 2.2-6.2 6.2z|M8.2 21h7.6', vigour: HELIX,
  dynasty: `M12 20.6v-6.4|M12 14.2 6.4 8.4|M12 14.2l5.6-5.8|*${C(6.4, 7.2, 1.7)}|*${C(17.6, 7.2, 1.7)}|*${C(12, 20.6, 1.7)}|M6.4 5.5V3.2|M17.6 5.5V3.2`,
  // body parts (the plates' call-outs)
  part_crest: CREST, part_sickle: SICKLE, part_horns: HORNS, part_plates: PLATES, part_club: CLUB, part_frill: FRILL, part_membranes: MEMBRANE,
  part_feathers: FEATHER, part_jaws: JAWS, part_sail: PLATES, part_tusks: HORNS,
  // the interface
  pull: 'M12 3.6v15.6|M6.8 14l5.2 5.2 5.2-5.2', lmb: 'M7.6 9a4.4 4.4 0 0 1 8.8 0v6.4a4.4 4.4 0 0 1-8.8 0z|M12 4.6V9|*M7.6 9A4.4 4.4 0 0 1 12 4.6V9z|M7.6 9h8.8',
  wheel: 'M7.6 9a4.4 4.4 0 0 1 8.8 0v6.4a4.4 4.4 0 0 1-8.8 0z|M12 6.8v3.4', dagger: 'M12 2.8v18.4|M7.4 8h9.2|M12 2.8l-.9 1.6h1.8z',
  lineage: `M12 21v-6|M12 15c0-3.6-5.6-3.6-5.6-8.4|M12 15c0-3.6 5.6-3.6 5.6-8.4|*${C(6.4, 5.4, 1.6)}|*${C(17.6, 5.4, 1.6)}|M17.6 3.8V2.4|M16.2 3h2.8`,
  specimen: `${C(12, 12, 8.6)}|M8.2 14.8c1-3.6 4.4-6 8.2-5.8|M9.6 12.2l-1.6-2.4|M12.2 10.6l-.4-2.6`,
  female: `${C(12, 9, 5.4)}|M12 14.4v7|M8.8 18.2h6.4`, male: `${C(10, 14, 5.4)}|M13.8 10.2l6-6|M15 4.2h4.8V9`,
  solo: `${C(12, 7.6, 2.6)}|M7.4 20.4c.4-4.4 2.2-7 4.6-7s4.2 2.6 4.6 7|M17.8 11.4h3.4|M19.5 9.7v3.4`,
  founders: `${C(12, 6.4, 2.2)}|${C(5.8, 9.6, 1.9)}|${C(18.2, 9.6, 1.9)}|M8.4 18.6c.3-3.8 1.6-6 3.6-6s3.3 2.2 3.6 6|M2.6 20.4c.2-3.2 1.3-5.2 3.2-5.2s2.6 1.3 3 3|M21.4 20.4c-.2-3.2-1.3-5.2-3.2-5.2s-2.6 1.3-3 3`,
  close: 'M5.6 5.6l12.8 12.8|M18.4 5.6 5.6 18.4',
  turn: 'M19.6 10.2A7.8 7.8 0 1 0 19 15.6|M20.2 4.8v5.4h-5.4',
};
/** the glyph as markup (for innerHTML templates) */
export function ico(name: string, cls = 'x-ico', title = ''): string {
  const d = ICONS[name]; if (!d) return '';
  const parts = d.split('|').map((p) => (p[0] === '*' ? `<path d="${p.slice(1)}" class="f"/>` : `<path d="${p}"/>`)).join('');
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${title ? `<title>${title}</title>` : ''}${parts}</svg>`;
}
/** the glyph as an element */
export function icon(name: string, cls = 'x-ico', parent?: Element | null): SVGSVGElement {
  const t = document.createElement('template'); t.innerHTML = ico(name, cls);
  const s = t.content.firstElementChild as SVGSVGElement; parent?.appendChild(s); return s;
}
/** the glyph as canvas paths ([path, filled]) */
const P2 = new Map<string, [Path2D, boolean][]>();
export function glyph2d(name: string): [Path2D, boolean][] {
  let g = P2.get(name);
  if (!g) { g = (ICONS[name] ?? '').split('|').filter(Boolean).map((p) => [new Path2D(p[0] === '*' ? p.slice(1) : p), p[0] === '*'] as [Path2D, boolean]); P2.set(name, g); }
  return g;
}
/** draw a glyph into a 2D context, centred at x,y, `s` px across */
export function drawGlyph(c: CanvasRenderingContext2D, name: string, x: number, y: number, s: number, col: string, lw = 1.3) {
  c.save(); c.translate(x - s / 2, y - s / 2); c.scale(s / 24, s / 24);
  c.strokeStyle = col; c.fillStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
  c.lineWidth = lw * (24 / s);
  for (const [p, f] of glyph2d(name)) { if (f) c.fill(p); else c.stroke(p); }
  c.restore();
}

// ------------------------------------------------------------------------------------------------ keys
/** a key as an engraved letter (no box): 'E', 'Shift' → ⇧, 'Space' → a bar, mouse buttons as glyphs */
export function keyCap(k: string): string {
  if (k === 'LMB' || k === 'RMB') return `<b class="x-key g">${ico('lmb', 'x-ico k' + (k === 'RMB' ? ' r' : ''))}</b>`;
  if (k === 'Wheel') return `<b class="x-key g">${ico('wheel', 'x-ico k')}</b>`;
  const word = ({ Shift: 'shift', Control: 'ctrl', Ctrl: 'ctrl', Space: 'space', ' ': 'space', Escape: 'esc', Esc: 'esc', Tab: 'tab' } as Record<string, string>)[k];
  return word ? `<b class="x-key w">${word}</b>` : `<b class="x-key">${k.toUpperCase()}</b>`;
}
