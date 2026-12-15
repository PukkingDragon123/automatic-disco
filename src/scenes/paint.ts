// THE LAB'S SCREENS (src/scenes): what each holo-monitor draws, from the live game data (beasts/*: genome, forecast,
// needs, stress, age, lineage; the bank; the rig's booking). Pictures first (live portraits, the 32 x 32 pixel icons,
// the studio icons, dials, pips, sparklines, wireframe scans); text only for names and numbers, in the pixel fonts at
// their native sizes (NUM 11, TXT 9). The canvases are about one texel per screen pixel at 1280 x 720 from the rig.
import { SLOTS, type Slot, type Vial, type Genome, type Allele } from '../beasts/genome';
import type { Forecast } from '../beasts/forecast';
import type { Beast } from '../beasts/beast';
import { body, scores } from '../beasts/beast';
import { SPECIES_GENES, speciesName } from '../beasts/species';
import { JOBS, type JobId, type JobScores } from '../beasts/jobs';
import { AGE } from '../beasts/age';
import { archetypeOf } from '../beasts/archetypes';
import { chrome, scan, txt, tw, cells, ring, graph, icon, C, NUM, type G2, type Scan } from './holo';
import { ico, JOB_ICON } from '../ui/lab7/cards';
import { pxCanvas, pxKey } from '../ui/icons8/px';
import { SRC_CSS, type Src } from './hologram';

export const SLOT_COL: Record<Slot, string> = { head: '#ff8a6a', jaw: '#ffc860', torso: '#9cf070', forelimbs: '#5ef0d0', hindlimbs: '#8fe8ff', back: '#c8a0ff', rump: '#ffa0d0', tail: '#e8d890', cover: '#a0c8ff', organ: '#ff6a50', extra: '#f0f0a0' };
export const TXT9 = "9px 'OW Text', monospace";
const pc = (p: number) => `${Math.round(p * 100)}%`;
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '.' : s);
const icons = new Map<string, HTMLElement>();
export const icoC = (name: string, px = 16) => { const k = name + px; let e = icons.get(k); if (!e) { e = ico(name, px); icons.set(k, e); } return e; };
const pxs = new Map<string, HTMLCanvasElement | null>();
/** a 32 x 32 pixel icon (px.ts) by name, at s px (32 keeps every pixel square); the studio icon if it has none */
export function pxI(name: string, s = 32): HTMLElement | null {
  const k = `${name}|${s}`; if (pxs.has(k)) return pxs.get(k) ?? icoC(name, s);
  const key = pxKey(name), cv = key ? pxCanvas(key, s) : null; pxs.set(k, cv);
  return cv ?? icoC(name, s);
}
/** what each body tag looks like (a pixel icon) */
export const TAG_PX: Record<string, string> = {
  hands: 'item:cy_gripper', extraArms: 'item:cy_hydfore', gut: 'hud:meal', extraRump: 'item:cy_cargo', longLegs: 'item:cy_hydhind', runner: 'hud:compass',
  broadBack: 'hud:crate', horn: 'item:bone', claws: 'item:cy_digclaw', shell: 'item:reinforced_plate', plates: 'item:cy_plating', crushJaw: 'item:rock_granite',
  fangs: 'item:venom_gland', keenEyes: 'item:lumen_lens', bigEars: 'item:cy_sensor', ears: 'item:cy_sensor', pillar: 'item:steel_beam', wings: 'item:leaves',
  leap: 'item:grav_coil', grinder: 'item:gear', beak: 'item:seed_cone', tongue: 'item:sap', sail: 'item:cloth', tailFan: 'item:fibre', balance: 'item:grav_plate',
  shaggy: 'item:hide', wool: 'item:wool', slime: 'item:resin', scales: 'item:iron_plate', silk: 'item:silk', oil: 'item:oil', gizzard: 'item:gravel', fleece: 'item:wool',
};
/** a part's trait icons: its body tags, its organ, its ability gene */
export function traitIcons(s: Slot, a: Allele | null): string[] {
  if (!a) return [];
  const out = (SPECIES_GENES[a.sp]?.tags[s] ?? []).map((t) => TAG_PX[t]).filter(Boolean);
  if (s === 'organ' && a.v && TAG_PX[a.v]) out.push(TAG_PX[a.v]);
  if (s === 'extra' && a.v === 'arms') out.push('item:cy_hydfore'); if (s === 'extra' && a.v === 'rump') out.push('item:cy_cargo');
  if (a.ab) out.push('hud:bolt');
  if (a.sp1) out.push('item:gene_vial'); if (a.mut) out.push('hud:helix');
  return out;
}
/** pips: n cells, k of them lit */
export function pips(g: G2, x: number, y: number, n: number, k: number, col: string, s = 5, gap = 2) {
  for (let i = 0; i < n; i++) { g.fillStyle = i < k ? col : '#14262a'; g.fillRect(Math.round(x + i * (s + gap)), y, s, s); if (i < k) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(Math.round(x + i * (s + gap)), y, s, 1); } }
}
/** a radial dial with an icon in its hub and its number under it */
function dial(g: G2, cx: number, cy: number, r: number, k: number, col: string, ic: HTMLElement | null, num: string, isz = 16) {
  ring(g, cx, cy, r, 3, [{ p: Math.max(0, Math.min(1, k)), col }]);
  icon(g, ic, cx - isz / 2, cy - isz / 2, isz);
  if (num) txt(g, num, cx - tw(g, num) / 2, cy + r + 11, col);
}
function emptySlot(g: G2, W: number, H: number, t: number, ic: string) {
  g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 4); icon(g, pxI(ic, 32), W / 2 - 16, H / 2 - 12, 32); g.globalAlpha = 1;
  g.strokeStyle = C.amber; g.setLineDash([4, 3]); g.strokeRect(W / 2 - 24.5, H / 2 - 20.5, 48, 48); g.setLineDash([]);
}

/** a live body scan: the wireframe of the real mesh, the needs as dials (or the job radar), the life bar */
export function paintScan(g: G2, W: number, H: number, t: number, b: Beast | null, sc: Scan | null, col: string, now: number) {
  chrome(g, W, H, b ? short(b.name.toUpperCase(), 12) : 'SCAN', b ? `G${b.gen}` : '', col, t);
  if (!b || !sc) { emptySlot(g, W, H, t, 'machine:breeder'); scan(g, W, H, t); return; }
  sc.draw(g, 2, 18, W * 0.56, H - 34, t * 0.6, t, col, Math.min(1, t * 0.8));
  const N = b.needs, rx = W * 0.56;
  if (Math.floor(t / 5) % 2 === 0) {
    const rows: [string, number, string][] = [['hud:meal', N.food / 100, C.green], ['item:wool', Math.min(1, N.comfort / 60), C.amber], ['item:cloth', N.rest / 100, C.cyan], ['hud:bolt', b.stress.v / 100, b.stress.v > 50 ? C.red : C.violet]];
    rows.forEach(([ic, v, c], i) => dial(g, rx + 16 + (i % 2) * 30, 34 + Math.floor(i / 2) * 36, 11, v, c, pxI(ic, 16), String(Math.round(v * 100))));
  } else radar(g, rx + (W - rx) / 2, 20 + (H - 36) / 2, Math.min((W - rx) / 2 - 4, (H - 40) / 2), scores(b), col, (t % 5) / 5);
  // the life bar: born, grown, prime, the -30% after 3/4
  const life = b.lifespan || AGE.life, k = Math.min(1, b.age / life);
  cells(g, 4, H - 12, W - 40, 6, k, C.teal, 24);
  g.fillStyle = C.amber; g.fillRect(4 + Math.round((W - 40) * (AGE.grow / life)), H - 14, 1, 10); g.fillStyle = C.red; g.fillRect(4 + Math.round((W - 40) * 0.75), H - 14, 1, 10);
  txt(g, `${Math.round((life - b.age) / 60)}m`, W - 32, H - 5, C.cream);
  void now; scan(g, W, H, t);
}

/** the litter forecast: per slot, how sure the litter is (a column, the parent's colour); the jobs as dials */
export function paintOdds(g: G2, W: number, H: number, t: number, fc: Forecast | null, prog: number, src: Partial<Record<Slot, Src>>, col: string) {
  chrome(g, W, H, 'FORECAST', fc ? pc(fc.slots.reduce((a, s) => a * (s.out[0]?.p ?? 1), 1)) : '', col, t);
  if (!fc) { emptySlot(g, W, H, t, 'machine:breeder'); scan(g, W, H, t); return; }
  // eleven columns: the top outcome's odds, lit in its source's colour; a vial pip on top
  const x0 = 6, cw = Math.floor((W * 0.5 - 8) / 11), ch = H - 44;
  fc.slots.forEach((s, i) => {
    const p = s.out[0]?.p ?? 0, h = Math.round(ch * p * Math.min(1, t * 2 - i * 0.08)), x = x0 + i * cw, c = SRC_CSS[src[s.slot] ?? 'm'];
    g.fillStyle = '#0c1e22'; g.fillRect(x, 22, cw - 2, ch);
    g.fillStyle = c; g.fillRect(x, 22 + ch - Math.max(0, h), cw - 2, Math.max(0, h));
    if (s.spliceP > 0) { g.fillStyle = Math.sin(t * 6 + i) > 0 ? C.violet : C.cream; g.fillRect(x, 22, cw - 2, 3); }
    if (prog > 0 && prog * 11 > i) { g.fillStyle = C.cream; g.fillRect(x, 22 + ch + 2, cw - 2, 2); }
    g.fillStyle = SLOT_COL[s.slot]; g.fillRect(x, 22 + ch + 6, cw - 2, 3);
  });
  // the three likeliest jobs as dials with their icons
  const JC = [C.teal, C.amber, C.violet];
  fc.jobs.slice(0, 3).forEach((j, i) => dial(g, W * 0.5 + 22 + i * ((W * 0.5 - 20) / 3), 22 + (H - 34) / 2, 15, j.p, JC[i], j.job ? icoC(JOB_ICON[j.job as JobId], 16) : pxI('hud:badge', 16), pc(j.p)));
  scan(g, W, H, t);
}

/** the likeliest offspring: its live portrait, its archetype's name, its trait icons with their numbers */
export function paintKid(g: G2, W: number, H: number, t: number, kid: Genome | null, sc: Scan | null, fc: Forecast | null, pic: HTMLCanvasElement | null, col: string) {
  const a = kid ? archetypeOf(kid) : null;
  chrome(g, W, H, short((a?.name ?? 'NEW LINE').toUpperCase(), 13), '', col, t);
  if (!kid || !fc) { emptySlot(g, W, H, t, 'item:embryo'); scan(g, W, H, t); return; }
  if (pic) icon(g, pic, 2, 18, 64); else if (sc) sc.draw(g, 2, 18, 64, 64, -t * 0.5, t, C.violet, 1);
  const bd = body({ genome: kid } as Beast), tr: [string, string][] = [];
  if (fc.jobs[0]?.job) tr.push([JOB_ICON[fc.jobs[0].job as JobId], pc(fc.jobs[0].p)]);
  tr.push(['item:fodder', bd.fodder.toFixed(1)]);
  if (bd.arms) tr.push(['item:cy_hydfore', `+${bd.arms * 2}`]);
  if (bd.rumps) tr.push(['item:cy_cargo', `x${bd.rumps + 1}`]);
  if (bd.organ) tr.push([TAG_PX[String(bd.organ)] ?? 'hud:flask', '']);
  if (bd.temper) tr.push(['hud:bolt', bd.temper === 'docile' ? '+15' : '-15']);
  tr.slice(0, 6).forEach(([ic, n], i) => { const x = 70 + (i % 2) * 44, y = 20 + Math.floor(i / 2) * 28; icon(g, ic.includes(':') ? pxI(ic, 16) : icoC(ic, 16), x, y + 2, 16); if (n) txt(g, n, x + 18, y + 14, C.cream); });
  txt(g, speciesName(bd.base).toUpperCase(), 4, H - 6, C.dim, TXT9);
  scan(g, W, H, t);
}

/** the run sheet: the vials (pixel vials in their sockets), the splice odds dial, the time line, fodder, the pen, the booking lamp */
export function paintCost(g: G2, W: number, H: number, t: number, o: { vials: Vial[]; slots: number; odds: number; pen: boolean; booked: string | null; err: string | null; gest: number; feed: number }, col: string) {
  chrome(g, W, H, 'RUN', `${o.vials.length}/${o.slots}`, col, t);
  for (let i = 0; i < o.slots; i++) {
    const x = 4 + i * 26, v = o.vials[i];
    g.fillStyle = '#0c1e22'; g.fillRect(x, 20, 24, 30);
    if (v) { icon(g, pxI('item:gene_vial', 32), x - 4, 19, 32); g.fillStyle = SLOT_COL[v.slot]; g.fillRect(x, 47, 24, 3); } else { g.globalAlpha = 0.25; icon(g, pxI('item:gene_vial', 32), x - 4, 19, 32); g.globalAlpha = 1; }
  }
  dial(g, W - 20, 34, 12, o.odds, C.violet, pxI('hud:helix', 16), pc(o.odds));
  // the time line: gestation then growth
  const y = 66, x = 4, w = W - 8, tot = o.gest + AGE.grow, gw = Math.round(w * (o.gest / tot));
  g.fillStyle = C.amber; g.fillRect(x, y, gw - 1, 6); g.fillStyle = C.green; g.fillRect(x + gw, y, w - gw, 6);
  icon(g, pxI('item:egg', 16), x, y + 8, 16); txt(g, `${Math.round(o.gest / 60)}m`, x + 18, y + 20, C.amber);
  icon(g, pxI('item:embryo', 16), x + gw + 2, y + 8, 16); txt(g, `${Math.round(AGE.grow / 60)}m`, x + gw + 20, y + 20, C.green);
  // fodder, the pen, the booking lamp
  const y2 = H - 22;
  icon(g, pxI('item:fodder', 16), x, y2, 16); txt(g, `x${o.feed}`, x + 18, y2 + 12, C.cream);
  icon(g, pxI('machine:breeder', 16), x + 50, y2, 16); g.fillStyle = o.pen ? C.green : C.red; g.fillRect(x + 68, y2 + 5, 6, 6);
  const lamp = o.err ? C.red : o.booked ? C.green : C.amber, on = o.booked || o.err ? 1 : 0.5 + 0.5 * Math.sin(t * 6);
  g.globalAlpha = on; g.fillStyle = lamp; g.fillRect(W - 26, y2, 20, 16); g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(W - 26, y2, 20, 2);
  icon(g, pxI(o.err ? 'hud:lock' : o.booked ? 'hud:badge' : 'hud:wrench', 16), W - 24, y2, 16);
  scan(g, W, H, t);
}

/** the lineage: live portraits of the grandparents, the parents and the litter, linked */
export function paintLineage(g: G2, W: number, H: number, t: number, A: Beast | null, B: Beast | null, byId: (id: number | null) => Beast | null, pic: (b: Beast) => HTMLCanvasElement, kidPic: HTMLCanvasElement | null, col: string) {
  chrome(g, W, H, 'LINEAGE', A && B ? `G${Math.max(A.gen, B.gen) + 1}` : '', col, t);
  const node = (x: number, y: number, s: number, cv: HTMLCanvasElement | null, c: string, on = true) => {
    g.fillStyle = on ? '#10262c' : '#0a1418'; g.fillRect(x - s / 2 - 1, y - s / 2 - 1, s + 2, s + 2); g.fillStyle = c; g.fillRect(x - s / 2 - 1, y + s / 2 - 1, s + 2, 2);
    if (cv && on) icon(g, cv, x - s / 2, y - s / 2, s); else { g.globalAlpha = 0.4; icon(g, pxI('item:egg', 16), x - 8, y - 8, 16); g.globalAlpha = 1; }
  };
  const link = (x0: number, y0: number, x1: number, y1: number, c: string) => { g.fillStyle = c; const my = Math.round((y0 + y1) / 2); g.fillRect(Math.round(x0), y0, 1, my - y0); g.fillRect(Math.round(Math.min(x0, x1)), my, Math.round(Math.abs(x1 - x0)) + 1, 1); g.fillRect(Math.round(x1), my, 1, y1 - my); };
  [A, B].forEach((p, i) => {
    const px = W * (i ? 0.75 : 0.25), py = H * 0.5 + 2, c = i ? SRC_CSS.b : SRC_CSS.a;
    for (const k of [0, 1]) { const gp = p ? byId(k ? p.father : p.mother) : null, gx = px + (k ? 1 : -1) * W * 0.11, gy = 32; link(gx, gy + 10, px, py - 15, C.grid); node(gx, gy, 20, gp ? pic(gp) : null, C.dim, !!gp); }
    node(px, py, 30, p ? pic(p) : null, c, !!p);
    if (p) txt(g, short(p.name.toUpperCase(), 9), px - tw(g, short(p.name.toUpperCase(), 9), TXT9) / 2, py + 25, c, TXT9);
    link(px, py + 16, W / 2, H - 30, c);
  });
  g.globalAlpha = 0.65 + 0.35 * Math.sin(t * 5); node(W / 2, H - 16, 24, kidPic, C.violet, true); g.globalAlpha = 1;
  scan(g, W, H, t);
}

/** the incubation: the growth curve so far, a heartbeat trace, the needs it will have as dials */
export function paintGrow(g: G2, W: number, H: number, t: number, k: number, kid: Genome | null, col: string) {
  chrome(g, W, H, 'INCUBATOR', `${Math.round(k * 100)}%`, col, t);
  const curve: number[] = []; for (let i = 0; i <= 24; i++) { const u = i / 24; if (u <= k) curve.push(1 - Math.exp(-u * 3.2)); }
  graph(g, 4, 20, W * 0.56, H - 28, curve.length > 1 ? curve : [0, 0], col);
  g.fillStyle = C.red; const by = H - 16;
  for (let i = 0; i < W * 0.56; i += 2) { const u = ((i / 40 + t * 1.5) % 1); const v = u < 0.1 ? Math.sin(u * 31) * 6 : 0; g.fillRect(4 + i, by - Math.round(v * (0.3 + k)), 2, 1); }
  const bd = kid ? body({ genome: kid } as Beast) : null, x = W * 0.56 + 20;
  if (bd) { dial(g, x, 34, 11, Math.min(1, bd.fodder / 3), C.green, pxI('item:fodder', 16), bd.fodder.toFixed(1)); dial(g, x + 30, 34, 11, Math.min(1, bd.comfort / 40), C.amber, pxI('item:wool', 16), String(Math.round(bd.comfort))); }
  dial(g, x + 15, 74, 11, 0.5 + 0.5 * Math.sin(t * 9), C.red, pxI('item:blood_sample', 16), String(Math.round(120 + 40 * k)));
  scan(g, W, H, t);
}

/** the sequencer: the queue as vials filling, the bank by slot (pixel vials, a count each), the samples */
export function paintSeq(g: G2, W: number, H: number, t: number, q: { label: string; k: number }[], samples: number, vials: Vial[], col: string) {
  chrome(g, W, H, 'SEQUENCER', '', col, t);
  icon(g, pxI('item:blood_sample', 32), 2, 18, 32); txt(g, `x${samples}`, 34, 38, C.cream);
  q.slice(0, 3).forEach((e, i) => dial(g, 78 + i * 30, 32, 11, e.k, C.teal, pxI('item:gene_vial', 16), ''));
  const y0 = H - 40, bw = (W - 8) / 11;
  SLOTS.forEach((s, i) => { const n = vials.filter((v) => v.slot === s).length, h = Math.min(24, n * 8), x = 4 + i * bw; g.fillStyle = '#0c1e22'; g.fillRect(x, y0, bw - 2, 24); g.fillStyle = SLOT_COL[s]; g.fillRect(x, y0 + 24 - h, bw - 2, h); if (n) txt(g, String(n), x + 2, y0 + 36, C.cream); });
  scan(g, W, H, t);
}

/** the part under the pointer: its donor's portrait (or the vial, or the helix), its trait icons, its odds as pips */
export interface PartInfo { slot: Slot; src: Src; sp: string; p: number; alt: { sp: string; p: number }[]; mut: number; splice: number; vial: Vial | null; vials: number; from: { name: string; pic: HTMLCanvasElement } | null; allele: Allele | null }
export function paintPart(g: G2, W: number, H: number, t: number, o: PartInfo) {
  const c = SRC_CSS[o.src];
  chrome(g, W, H, speciesName(o.sp).toUpperCase(), o.from ? short(o.from.name.toUpperCase(), 8) : '', c, t);
  // the donor: its live portrait (or the vial / the helix for a mutation), 64 px
  g.fillStyle = '#10262c'; g.fillRect(3, 20, 68, 68); g.fillStyle = c; g.fillRect(3, 86, 68, 2);
  if (o.from) icon(g, o.from.pic, 5, 22, 64); else icon(g, pxI(o.vial ? 'item:gene_vial' : 'hud:helix', 32), 5, 22, 64);
  // the trait icons, 32 px (native), on the slot's colour
  const tr = traitIcons(o.slot, o.allele).slice(0, 4);
  tr.forEach((ic, i) => { g.fillStyle = '#0c1d22'; g.fillRect(76 + i * 33, 20, 32, 32); icon(g, pxI(ic, 32), 76 + i * 33, 20, 32); });
  g.fillStyle = SLOT_COL[o.slot]; g.fillRect(76, 54, W - 80, 3);
  // the vials on hand for this slot, the mutation chance
  icon(g, pxI('item:gene_vial', 32), 76, 58, 32); txt(g, `x${o.vials}`, 110, 80, o.vials ? C.cream : C.dim);
  icon(g, pxI('hud:helix', 32), 140, 58, 32); txt(g, pc(o.mut), 174, 80, C.violet);
  // the odds as pips: this outcome, then the others
  pips(g, 4, 96, 10, Math.round(o.p * 10), c, 10, 3); txt(g, pc(o.p), 136, 105, c);
  o.alt.slice(0, 3).forEach((a, i) => { pips(g, 4, 113 + i * 11, 10, Math.round(a.p * 10), '#6a7a80', 7, 3); txt(g, pc(a.p), 106, 120 + i * 11, C.dim); });
  scan(g, W, H, t);
}

/** the job scores as a radar: one spoke per job, the polygon of the scores (scaled to the best), the best job's icon */
export function radar(g: G2, cx: number, cy: number, r: number, sc: JobScores, col: string, k = 1) {
  const js = JOBS as readonly JobId[], n = js.length, top = Math.max(1, ...js.map((j) => sc[j] ?? 0));
  const P = (i: number, v: number): [number, number] => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return [cx + Math.cos(a) * r * v, cy + Math.sin(a) * r * v]; };
  g.strokeStyle = C.grid; g.lineWidth = 1;
  for (const v of [0.5, 1]) { g.beginPath(); js.forEach((_, i) => { const [x, y] = P(i, v); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.stroke(); }
  const grow = Math.min(1, k * 3);
  g.globalAlpha = 0.3; g.fillStyle = col; g.beginPath(); js.forEach((j, i) => { const [x, y] = P(i, ((sc[j] ?? 0) / top) * grow); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = col; g.stroke();
  const best = js.reduce((a, j) => ((sc[j] ?? 0) > (sc[a] ?? 0) ? j : a), js[0]);
  icon(g, icoC(JOB_ICON[best], 16), cx - 8, cy - 8, 16);
}
export { NUM };
