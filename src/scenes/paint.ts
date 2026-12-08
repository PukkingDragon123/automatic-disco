// THE LAB'S SCREENS (src/scenes): what each holo-monitor draws, from the live game data (beasts/*: genome, forecast,
// needs, stress, age, lineage; the bank; the rig's booking). Pixel fonts, pixel cells, no bare text: every screen
// pairs its numbers with a bar, a ring, a graph, an icon row or a scan.
import { SLOTS, SLOT_NAME, shown, hidden, type Slot, type Vial, type Genome } from '../beasts/genome';
import type { Forecast } from '../beasts/forecast';
import type { Beast } from '../beasts/beast';
import { stage, body, scores } from '../beasts/beast';
import { alleleLabel } from '../beasts/pheno';
import { speciesName } from '../beasts/species';
import { JOB, JOBS, type JobId, type JobScores } from '../beasts/jobs';
import { AGE } from '../beasts/age';
import { archetypeOf } from '../beasts/archetypes';
import { chrome, scan, txt, tw, cells, stack, ring, graph, icon, C, NUM, SUB, type G2, type Scan } from './holo';
import { ico, JOB_ICON } from '../ui/lab7/cards';
import { swatch } from '../ui/lab7/rig';

export const SLOT_COL: Record<Slot, string> = { head: '#ff8a6a', jaw: '#ffc860', torso: '#9cf070', forelimbs: '#5ef0d0', hindlimbs: '#8fe8ff', back: '#c8a0ff', rump: '#ffa0d0', tail: '#e8d890', cover: '#a0c8ff', organ: '#ff6a50', extra: '#f0f0a0' };
const pc = (p: number) => `${Math.round(p * 100)}%`;
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '.' : s);
const icons = new Map<string, HTMLElement>();
export const icoC = (name: string, px = 16) => { const k = name + px; let e = icons.get(k); if (!e) { e = ico(name, px); icons.set(k, e); } return e; };

/** a parent's genome: eleven rows, the shown allele as a swatch bar with its label, the hidden one as a stub, a vial mark */
export function paintGenome(g: G2, W: number, H: number, t: number, b: Beast | null, role: string, vials: Vial[], col: string) {
  chrome(g, W, H, role, b ? short(b.name.toUpperCase(), 14) : 'EMPTY', col, t);
  if (!b) { emptySlot(g, W, H, t, 'CLICK THE CRADLE'); scan(g, W, H, t); return; }
  const y0 = 22, rh = Math.floor((H - y0 - 4) / 11);
  SLOTS.forEach((s, i) => {
    const y = y0 + i * rh, p = b.genome.slots[s], a = shown(p), h = hidden(p), v = vials.find((x) => x.slot === s);
    g.fillStyle = SLOT_COL[s]; g.fillRect(3, y + 2, 3, rh - 3);
    txt(g, SLOT_NAME[s].slice(0, 5), 9, y + rh - 3, C.dim);
    const bx = 58, bw = W - bx - 50, k = 0.35 + 0.65 * a.dom;
    // the sweep reveals the rows one by one as the screen powers
    const rev = Math.min(1, Math.max(0, t * 3 - i * 0.12));
    g.fillStyle = '#0c1e22'; g.fillRect(bx, y + 1, bw, rh - 2);
    g.fillStyle = swatch(a.sp); g.fillRect(bx, y + 1, Math.round(bw * k * rev), rh - 2);
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(bx, y + 1, Math.round(bw * k * rev), 1);
    txt(g, short(alleleLabel(s, a).toUpperCase(), 16), bx + 3, y + rh - 3, C.ink);
    g.fillStyle = swatch(h.sp); g.fillRect(W - 46, y + 3, 14, rh - 6);
    if (a.sp1) { g.fillStyle = C.violet; g.fillRect(W - 30, y + 3, 4, rh - 6); }
    if (v && role === 'MOTHER') { g.fillStyle = Math.sin(t * 8) > 0 ? C.teal : C.cream; g.fillRect(W - 24, y + 2, 20, rh - 4); txt(g, 'VL', W - 22, y + rh - 3, C.ink); }
  });
  scan(g, W, H, t);
}
function emptySlot(g: G2, W: number, H: number, t: number, msg: string) {
  const a = 0.5 + 0.5 * Math.sin(t * 4);
  g.globalAlpha = a; txt(g, msg, (W - tw(g, msg)) / 2, H / 2 + 4, C.amber); g.globalAlpha = 1;
  g.strokeStyle = C.amber; g.setLineDash([4, 3]); g.strokeRect(W / 2 - 40.5, H / 2 - 30.5, 80, 60); g.setLineDash([]);
}

/** a live body scan: the wireframe of the real mesh, needs dials, the stress meter, the life bar */
export function paintScan(g: G2, W: number, H: number, t: number, b: Beast | null, sc: Scan | null, col: string, now: number) {
  chrome(g, W, H, 'BODY SCAN', b ? `GEN ${b.gen}` : '', col, t);
  if (!b || !sc) { emptySlot(g, W, H, t, 'NO SUBJECT'); scan(g, W, H, t); return; }
  sc.draw(g, 4, 20, W * 0.62, H - 56, t * 0.6, t, col, Math.min(1, t * 0.8));
  // the right column pages every 5 s: the needs as rings, then the job scores as a radar
  const N = b.needs, rx = W * 0.62 + 10;
  if (Math.floor(t / 5) % 2 === 0) {
    const rows: [string, number, string][] = [['FOOD', N.food / 100, C.green], ['REST', N.rest / 100, C.cyan], ['COMF', Math.min(1, N.comfort / 60), C.amber], ['STRS', b.stress.v / 100, b.stress.v > 50 ? C.red : C.violet]];
    rows.forEach(([l, v, c], i) => { const cx = rx + 13, cy = 32 + i * 30; ring(g, cx, cy, 10, 4, [{ p: Math.max(0, Math.min(1, v)), col: c }]); txt(g, l, cx + 16, cy - 1, C.dim); txt(g, String(Math.round(v * 100)), cx + 16, cy + 9, c); });
  } else radar(g, rx + (W - rx) / 2 - 4, 22 + (H - 56) / 2, Math.min((W - rx) / 2 - 6, (H - 60) / 2), scores(b), col, (t % 5) / 5);
  // the life bar: born, grown, prime, the -30% after 3/4, the end
  const y = H - 30, x = 6, w = W - 12, life = b.lifespan || AGE.life, k = Math.min(1, b.age / life);
  txt(g, `LIFESPAN ${Math.round(life / 60)} MIN · ${stage(b).toUpperCase()}`, x, y - 3, C.dim);
  cells(g, x, y + 2, w, 7, k, C.teal, 40);
  g.fillStyle = C.amber; g.fillRect(x + Math.round(w * (AGE.grow / life)), y, 1, 11); g.fillStyle = C.red; g.fillRect(x + Math.round(w * 0.75), y, 1, 11);
  const bd = body(b);
  txt(g, `${speciesName(bd.base).toUpperCase()} BASE · ${b.implants.length} IMPLANT${b.implants.length === 1 ? '' : 'S'}`, x, H - 6, C.cream);
  void now;
  scan(g, W, H, t);
}

/** the litter forecast: the slots that may differ as stacked odds bars, the job odds as a ring with icons */
export function paintOdds(g: G2, W: number, H: number, t: number, fc: Forecast | null, prog: number, col: string) {
  chrome(g, W, H, 'LITTER FORECAST', fc ? (fc.exact ? 'EXACT ODDS' : 'SAMPLED') : '', col, t);
  if (!fc) { emptySlot(g, W, H, t, 'LOAD TWO PARENTS'); scan(g, W, H, t); return; }
  const rows = fc.slots.filter((s) => s.out.length > 1 || s.spliceP > 0).slice(0, 7);
  const lx = 6, bw = W * 0.6 - 60, y0 = 24;
  if (!rows.length) txt(g, 'EVERY SLOT BREEDS TRUE', lx, y0 + 12, C.green);
  rows.forEach((s, i) => {
    const y = y0 + i * 19;
    g.fillStyle = SLOT_COL[s.slot]; g.fillRect(lx, y, 3, 14);
    txt(g, SLOT_NAME[s.slot].slice(0, 6), lx + 6, y + 11, C.cream);
    const grow = Math.min(1, Math.max(0, t * 2 - i * 0.15));
    stack(g, lx + 58, y + 1, Math.round(bw * grow), 12, s.out.map((o, k) => ({ p: o.p, col: k === 0 ? swatch(o.allele.sp) : k === 1 ? '#6a7a80' : '#3a4a50', label: k === 0 ? pc(o.p) : undefined })));
    if (s.spliceP > 0) { g.fillStyle = Math.sin(t * 6 + i) > 0 ? C.violet : C.cream; g.fillRect(lx + 58 + bw + 4, y + 2, 10, 10); txt(g, 'V', lx + 58 + bw + 6, y + 11, C.ink); }
    if (prog > 0 && prog * rows.length > i) { g.fillStyle = C.teal; g.fillRect(lx + 58, y + 13, Math.round(bw * Math.min(1, prog * rows.length - i)), 1); }
  });
  // the job ring
  const cx = W * 0.8, cy = 30 + (H - 40) / 2, r = Math.min(W * 0.14, (H - 50) / 2);
  const JC = [C.teal, C.amber, C.violet, C.green, C.red, C.cyan];
  ring(g, cx, cy, r, 8, fc.jobs.slice(0, 6).map((j, i) => ({ p: j.p, col: JC[i] })), t * 0.2);
  const top = fc.jobs[0];
  if (top?.job) { icon(g, icoC(JOB_ICON[top.job as JobId], 24), cx - 12, cy - 20, 24); txt(g, pc(top.p), cx - tw(g, pc(top.p)) / 2, cy + 16, C.cream); }
  fc.jobs.slice(0, 4).forEach((j, i) => { const y = H - 8 - (3 - i) * 0; void y; });
  const leg = fc.jobs.slice(0, 3);
  leg.forEach((j, i) => { const y = H - 8 - (leg.length - 1 - i) * 12; g.fillStyle = JC[i]; g.fillRect(W * 0.62, y - 7, 6, 6); txt(g, `${j.job ? JOB[j.job].name.toUpperCase() : 'NO JOB'} ${pc(j.p)}`, W * 0.62 + 9, y, C.cream); });
  if (prog > 0) { txt(g, `SPLICING ${Math.min(11, Math.ceil(prog * 11))}/11`, lx, H - 6, Math.sin(t * 10) > 0 ? C.teal : C.cream); cells(g, lx + 96, H - 13, W * 0.6 - 110, 7, prog, C.teal); }
  scan(g, W, H, t);
}

/** the predicted body: the likeliest offspring's archetype, its scan, the trait icons */
export function paintKid(g: G2, W: number, H: number, t: number, kid: Genome | null, sc: Scan | null, fc: Forecast | null, col: string) {
  chrome(g, W, H, 'PREDICTED BODY', '', col, t);
  if (!kid || !fc) { emptySlot(g, W, H, t, 'NO PAIR'); scan(g, W, H, t); return; }
  if (sc) sc.draw(g, 2, 18, W * 0.55, H - 40, -t * 0.5, t, C.violet, 1);
  const a = archetypeOf(kid), bd = body({ genome: kid } as Beast);
  txt(g, short((a?.name ?? 'NEW LINEAGE').toUpperCase(), 13), W * 0.56, 32, a ? C.amber : C.violet, SUB);
  const traits: [string, string][] = [];
  if (fc.jobs[0]?.job) traits.push([JOB_ICON[fc.jobs[0].job as JobId], JOB[fc.jobs[0].job as JobId].name.toUpperCase()]);
  if (bd.arms) traits.push(['gear', `${bd.arms * 2} EXTRA ARMS`]);
  if (bd.rumps) traits.push(['i:dung', `${bd.rumps + 1} RUMPS`]);
  if (bd.organ) traits.push(['flask', `${String(bd.organ).toUpperCase()} GLAND`]);
  if (bd.temper) traits.push(['danger', String(bd.temper).toUpperCase()]);
  traits.push(['beast', `${bd.fodder.toFixed(1)} FODDER/MIN`]);
  traits.slice(0, 4).forEach(([ic, l], i) => { const y = 42 + i * 19; icon(g, icoC(ic, 16), W * 0.56, y, 16); txt(g, short(l, 15), W * 0.56 + 20, y + 12, C.cream); });
  txt(g, `${speciesName(bd.base).toUpperCase()} BODY`, 6, H - 6, C.dim);
  scan(g, W, H, t);
}

/** the run sheet: vials and their odds, the time line (gestation, growth), the fodder, the pen, the booking */
export function paintCost(g: G2, W: number, H: number, t: number, o: { vials: Vial[]; slots: number; odds: number; pen: boolean; booked: string | null; err: string | null; gest: number; feed: number }, col: string) {
  chrome(g, W, H, 'RUN SHEET', `${o.vials.length}/${o.slots} VIALS`, col, t);
  // the vial sockets
  for (let i = 0; i < o.slots; i++) {
    const x = 6 + i * 22, v = o.vials[i];
    g.fillStyle = '#0c1e22'; g.fillRect(x, 22, 18, 28);
    if (v) { g.fillStyle = SLOT_COL[v.slot]; g.fillRect(x + 4, 28, 10, 20); g.fillStyle = C.cream; g.fillRect(x + 4, 25, 10, 3); txt(g, SLOT_NAME[v.slot][0], x + 6, 44, C.ink); }
    else { g.fillStyle = C.grid; g.fillRect(x + 8, 30, 2, 14); }
  }
  txt(g, `SPLICE ${pc(o.odds)} PER VIAL`, 8 + o.slots * 22, 34, C.violet); cells(g, 8 + o.slots * 22, 40, W - 14 - o.slots * 22, 6, o.odds, C.violet);
  // the time line: gestation then growth (bar lengths in proportion)
  const y = 70, x = 6, w = W - 12, tot = o.gest + AGE.grow;
  txt(g, 'GESTATION', x, y, C.dim); txt(g, 'GROWING UP', x + w * (o.gest / tot) + 3, y, C.dim);
  g.fillStyle = C.amber; g.fillRect(x, y + 3, Math.round(w * (o.gest / tot)) - 1, 8); g.fillStyle = C.green; g.fillRect(x + Math.round(w * (o.gest / tot)), y + 3, Math.round(w * (AGE.grow / tot)), 8);
  txt(g, `${Math.round(o.gest / 60)}:${String(Math.round(o.gest % 60)).padStart(2, '0')}`, x, y + 22, C.amber); txt(g, '6:00 AT 1.5X FOOD', x + w * (o.gest / tot) + 3, y + 22, C.green);
  // fodder and the pen
  const y2 = y + 34;
  icon(g, icoC('wheat', 16), x, y2, 16); txt(g, `${o.feed} FODDER IN THE TROUGH`, x + 20, y2 + 12, C.cream);
  icon(g, icoC(o.pen ? 'check' : 'danger', 16), x, y2 + 18, 16); txt(g, o.pen ? 'BREEDING PEN READY' : 'NEEDS A BREEDING PEN', x + 20, y2 + 30, o.pen ? C.green : C.red);
  const st = o.err ? ['NOT BOOKED', C.red] : o.booked ? ['BOOKED', C.green] : ['PULL THE LEVER', C.amber];
  g.fillStyle = st[1]; g.fillRect(x, H - 18, w, 13); txt(g, st[0], x + 4, H - 8, C.ink);
  if (o.err) txt(g, short(o.err.toUpperCase(), 30), x + tw(g, st[0]) + 12, H - 8, C.ink);
  scan(g, W, H, t);
}

/** the lineage: grandparents, parents, the litter node */
export function paintLineage(g: G2, W: number, H: number, t: number, A: Beast | null, B: Beast | null, byId: (id: number | null) => Beast | null, kid: Genome | null, col: string) {
  chrome(g, W, H, 'LINEAGE', kid && !archetypeOf(kid) ? 'NEW LINE?' : '', col, t);
  const node = (x: number, y: number, label: string, sub: string, c: string, on = true) => {
    const w = Math.max(tw(g, label), tw(g, sub)) + 8;
    g.fillStyle = on ? '#10262c' : '#0a1418'; g.fillRect(x - w / 2, y - 10, w, 22); g.fillStyle = c; g.fillRect(x - w / 2, y - 10, w, 2);
    txt(g, label, x - w / 2 + 4, y + 1, on ? C.cream : C.dim); txt(g, sub, x - w / 2 + 4, y + 10, on ? c : C.dim);
  };
  const link = (x0: number, y0: number, x1: number, y1: number, c: string) => { g.fillStyle = c; const my = Math.round((y0 + y1) / 2); g.fillRect(Math.round(x0), y0, 1, my - y0); g.fillRect(Math.min(x0, x1), my, Math.abs(x1 - x0) + 1, 1); g.fillRect(Math.round(x1), my, 1, y1 - my); };
  const par = [A, B];
  par.forEach((p, i) => {
    const px = W * (i ? 0.74 : 0.26), py = H * 0.55;
    for (const [k, gp] of [[0, p ? byId(p.mother) : null], [1, p ? byId(p.father) : null]] as [number, Beast | null][]) {
      const gx = px + (k ? 1 : -1) * W * 0.12, gy = 34;
      link(gx, gy + 12, px, py - 10, C.grid);
      node(gx, gy, gp ? short(gp.name.toUpperCase(), 8) : 'WILD', gp ? `G${gp.gen}` : 'CAUGHT', gp ? C.dim : '#2a4a50', !!gp);
    }
    node(px, py, p ? short(p.name.toUpperCase(), 10) : '---', p ? short(p.lineageName.toUpperCase(), 12) : '', i ? C.cyan : C.amber, !!p);
    link(px, py + 12, W / 2, H - 30, col);
  });
  const pulse = 0.5 + 0.5 * Math.sin(t * 5);
  g.globalAlpha = 0.6 + 0.4 * pulse;
  node(W / 2, H - 18, kid ? 'LITTER' : '?', kid ? short((archetypeOf(kid)?.name ?? 'SPLICE').toUpperCase(), 12) : '', C.violet);
  g.globalAlpha = 1;
  scan(g, W, H, t);
}

/** the incubation: the growth curve so far, the needs it will have, the lifespan ahead */
export function paintGrow(g: G2, W: number, H: number, t: number, k: number, kid: Genome | null, col: string) {
  chrome(g, W, H, 'INCUBATION', `${Math.round(k * 100)}%`, col, t);
  const curve: number[] = []; for (let i = 0; i <= 24; i++) { const u = i / 24; curve.push(u <= k ? 1 - Math.exp(-u * 3.2) : NaN); }
  graph(g, 6, 22, W * 0.58, H - 46, curve.filter((v) => !Number.isNaN(v)).concat(curve.length && k < 1 ? [] : []), col);
  txt(g, 'MASS', 8, 32, C.dim);
  const bd = kid ? body({ genome: kid } as Beast) : null;
  const x = W * 0.62 + 6;
  const rows: [string, number, string, string][] = bd ? [['FODDER', Math.min(1, bd.fodder / 3), C.green, `${bd.fodder.toFixed(1)}/M`], ['COMFORT', Math.min(1, bd.comfort / 40), C.amber, String(Math.round(bd.comfort))], ['HEART', 0.5 + 0.5 * Math.sin(t * 9), C.red, `${Math.round(120 + 40 * k)}`]] : [];
  rows.forEach(([l, v, c, s], i) => { const y = 30 + i * 22; txt(g, l, x, y, C.dim); txt(g, s, W - 6 - tw(g, s), y, c); cells(g, x, y + 3, W - x - 6, 6, v, c, 12); });
  txt(g, `LIFESPAN ${Math.round(AGE.life / 60)} MIN · -30% AFTER 3/4`, 6, H - 8, C.cream);
  // the heartbeat trace along the bottom of the graph
  g.fillStyle = C.red; const by = H - 28;
  for (let i = 0; i < W * 0.58; i += 2) { const u = ((i / 40 + t * 1.5) % 1); const v = u < 0.1 ? Math.sin(u * 31) * 6 : 0; g.fillRect(6 + i, by - Math.round(v * (0.3 + k)), 2, 1); }
  scan(g, W, H, t);
}

/** the sequencer: the queue's progress, the samples and the vials in the bank, by slot */
export function paintSeq(g: G2, W: number, H: number, t: number, q: { label: string; k: number }[], samples: number, vials: Vial[], col: string) {
  chrome(g, W, H, 'SEQUENCER', `${samples} SAMPLES`, col, t);
  if (!q.length) txt(g, 'IDLE · QUEUE A SAMPLE', 6, 34, C.dim);
  q.slice(0, 3).forEach((e, i) => { const y = 24 + i * 16; txt(g, short(e.label, 12), 6, y + 10, C.cream); cells(g, W * 0.42, y + 3, W * 0.55, 8, e.k, C.teal, 14); });
  // the bank by slot: a bar per slot (how many vials)
  const y0 = H - 46, bw = (W - 12) / 11;
  SLOTS.forEach((s, i) => { const n = vials.filter((v) => v.slot === s).length, h = Math.min(30, n * 10); g.fillStyle = '#0c1e22'; g.fillRect(6 + i * bw, y0, bw - 2, 30); g.fillStyle = SLOT_COL[s]; g.fillRect(6 + i * bw, y0 + 30 - h, bw - 2, h); txt(g, SLOT_NAME[s][0], 6 + i * bw + 2, y0 + 40, C.dim); });
  txt(g, `${vials.length} VIALS IN THE BANK`, 6, y0 - 4, C.cream);
  scan(g, W, H, t);
}
export { NUM };

/** the job scores as a radar: one spoke per job, the polygon of the scores (scaled to the best), the best job's icon */
export function radar(g: G2, cx: number, cy: number, r: number, sc: JobScores, col: string, k = 1) {
  const js = JOBS as readonly JobId[], n = js.length, top = Math.max(1, ...js.map((j) => sc[j] ?? 0));
  const P = (i: number, v: number): [number, number] => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return [cx + Math.cos(a) * r * v, cy + Math.sin(a) * r * v]; };
  g.strokeStyle = C.grid; g.lineWidth = 1;
  for (const v of [0.33, 0.66, 1]) { g.beginPath(); js.forEach((_, i) => { const [x, y] = P(i, v); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.stroke(); }
  js.forEach((_, i) => { const [x, y] = P(i, 1); g.beginPath(); g.moveTo(cx, cy); g.lineTo(x, y); g.stroke(); });
  const grow = Math.min(1, k * 3);
  g.globalAlpha = 0.3; g.fillStyle = col; g.beginPath(); js.forEach((j, i) => { const [x, y] = P(i, ((sc[j] ?? 0) / top) * grow); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = col; g.stroke();
  js.forEach((j, i) => { const [x, y] = P(i, ((sc[j] ?? 0) / top) * grow); g.fillStyle = C.cream; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); });
  const best = js.reduce((a, j) => ((sc[j] ?? 0) > (sc[a] ?? 0) ? j : a), js[0]);
  icon(g, icoC(JOB_ICON[best], 16), cx - 8, cy - 8, 16);
  txt(g, 'JOB FIT', cx - r, cy - r - 3, C.dim);
}
