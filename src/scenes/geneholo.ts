// THE SPLICE LAB'S GENE HOLOGRAMS (src/scenes; V9 2.3): over the rig floats the offspring as an exploded assembly of
// hologram parts, each part cut from the beast that supplies it (mother cyan, father amber, a vial or mutation
// magenta) and seated where it grows on the likeliest offspring; over each cradle floats that parent whole, the parts
// it passes on lit, the rest dim; dashed light lines run from each parent's part to the offspring's. Hover a part:
// it swells and the part screen shows its donor, its trait icons and its odds as pips. Click a part: the next vial
// for that slot goes on the rail (the rig's own rule: one per slot); drop a vial on a part of its slot: it loads.
//   const H = new GeneHolo(lab); H.invalidate(); H.update(dt); H.dropVial(v, ray); H.dispose()
import * as THREE from 'three';
import type { SpliceLab } from './lab';
import { Beast3D } from './beast3d';
import { Hologram, Leaders, slotParts, SRC_COL, type PartGeo, type PartSpec, type Src, type HoloPart } from './hologram';
import { Monitor, C } from './holo';
import { paintPart, type PartInfo } from './paint';
import { SLOTS, alleleKey, expressed, type Slot, type Vial, type Genome } from '../beasts/genome';
import { designOf } from '../beasts/pheno';
import { gbuf } from '../gfx/gbuf';
import { uiSfx } from '../ui/kit/sound';
import { scSfx } from './sounds';
import { AT } from './room';

type Cuts = Partial<Record<Slot, PartGeo>>;

export class GeneHolo {
  readonly kid: Hologram; readonly par: [Hologram, Hologram]; readonly lines: Leaders; readonly card: Monitor;
  src: Partial<Record<Slot, Src>> = {};
  private kidB: Beast3D | null = null; private kidG: Genome | null = null;
  private cuts = new Map<Beast3D, Cuts>(); private dirty = true; private hover: HoloPart | null = null; private info: PartInfo | null = null;
  private pucks: THREE.Object3D[] = []; private off: (() => void)[] = [];
  constructor(readonly L: SpliceLab) {
    const st = L.st;
    this.kid = new Hologram(st); this.kid.root.position.set(AT.rig.x, 3.05, AT.rig.z + 0.35); this.kid.root.rotation.y = Math.PI / 2 - 0.42; this.kid.swing = 0.55; this.kid.spinRate = 0.35; this.kid.gain = 1.35;
    this.par = [0, 1].map((i) => { const H = new Hologram(st); H.root.position.set(AT.cradle[i].x + (i ? 0.15 : -0.15), 2.95, AT.cradle[i].z + 0.45); H.spinRate = 0.3; return H; }) as [Hologram, Hologram];
    this.lines = new Leaders(st, 14);
    this.card = new Monitor(st, { w: 1.3, h: 0.98, px: 208, title: 'PART', col: C.teal }).at(AT.rig.x + 2.05, 2.45, AT.rig.z + 1.5, -0.28);
    this.card.paint = (g, W, H, t) => { if (this.info) paintPart(g, W, H, t, this.info); };
    // the offspring's backplate: a dark glass field in a steel frame, a faint pixel grid (the hologram reads against it)
    const cv = document.createElement('canvas'); cv.width = 180; cv.height = 110; const g = cv.getContext('2d')!;
    g.fillStyle = '#060b0e'; g.fillRect(0, 0, 180, 110); g.fillStyle = '#0f2a2c'; for (let x = 0; x < 180; x += 10) g.fillRect(x, 0, 1, 110); for (let y = 0; y < 110; y += 10) g.fillRect(0, y, 180, 1);
    g.fillStyle = '#173c3a'; for (let x = 0; x < 180; x += 50) g.fillRect(x, 0, 1, 110); g.fillRect(0, 54, 180, 1);
    const tx = st.own(new THREE.CanvasTexture(cv)); tx.magFilter = THREE.NearestFilter; tx.minFilter = THREE.NearestFilter; tx.colorSpace = THREE.SRGBColorSpace;
    const bp = new THREE.Group(), BW = 3.7, BH = 2.0, steel = st.own(gbuf(new THREE.MeshLambertMaterial({ color: 0x4a5458 }), 1));
    bp.add(new THREE.Mesh(st.own(new THREE.PlaneGeometry(BW, BH)), st.own(gbuf(new THREE.MeshBasicMaterial({ map: tx }), 1))));
    for (const [x, y, w, h] of [[0, BH / 2, BW + 0.1, 0.07], [0, -BH / 2, BW + 0.1, 0.07], [BW / 2, 0, 0.07, BH], [-BW / 2, 0, 0.07, BH]]) { const m = new THREE.Mesh(st.own(new THREE.BoxGeometry(w, h, 0.06)), steel); m.position.set(x, y, 0.02); bp.add(m); }
    bp.position.set(AT.rig.x, 3.0, AT.rig.z - 0.55); st.scene.add(bp); this.pucks.push(bp);
    // projector pucks under the three holograms
    const pm = st.own(gbuf(new THREE.MeshLambertMaterial({ color: 0x3a4246 }), 1)), rm = st.own(gbuf(new THREE.MeshBasicMaterial({ color: 0x7ff8e8, toneMapped: false }), 32));
    const pg = st.own(new THREE.CylinderGeometry(0.2, 0.26, 0.09, 10)), rg = st.own(new THREE.TorusGeometry(0.17, 0.022, 4, 16));
    for (const H of [this.kid, ...this.par]) {
      const p = new THREE.Group(), puck = new THREE.Mesh(pg, pm), ring = new THREE.Mesh(rg, rm); ring.rotation.x = Math.PI / 2; ring.position.y = 0.05;
      p.add(puck, ring); p.position.copy(H.root.position); p.position.y -= H === this.kid ? 1.0 : 0.95; st.scene.add(p); this.pucks.push(p);
    }
  }
  /** the pair, the vials or the forecast changed: re-cut and re-lay on the next frame the models are ready */
  invalidate() { this.dirty = true; }
  private cutsOf(b: Beast3D | null, g: Genome | null): Cuts | null {
    if (!b || !g) return null;
    let c = this.cuts.get(b); if (c) return c;
    const m = b.model(); if (!m) return null;
    const ex = expressed(g);
    try { c = slotParts(m, { organ: ex.organ.v, extra: ex.extra.v }); } catch (e) { console.warn('gene holo cut', e); c = {}; }
    this.cuts.set(b, c); return c;
  }
  private rebuild(): boolean {
    const L = this.L, A = L.beast(0), B = L.beast(1), kg = L.kidGenome;
    if (kg !== this.kidG) { this.kidB?.dispose(); this.kidB = null; this.kidG = kg; if (kg) { try { this.kidB = new Beast3D(designOf(kg), { fit: 1.4 }); } catch { /* no sculpt */ } } }
    const ca = this.cutsOf(L.parents[0], A?.genome ?? null), cb = this.cutsOf(L.parents[1], B?.genome ?? null), ck = this.cutsOf(this.kidB, kg);
    if ((L.parents[0] && A && !ca) || (L.parents[1] && B && !cb) || (this.kidB && kg && !ck)) return false; // a model still loading
    for (const k of [...this.cuts.keys()]) if (k !== L.parents[0] && k !== L.parents[1] && k !== this.kidB) this.cuts.delete(k);
    // where each slot comes from: the likeliest outcome's allele, matched against the parents' pairs
    this.src = {};
    if (L.fc && A && B) for (const so of L.fc.slots) {
      const top = so.out[0]; if (!top) continue;
      const kA = A.genome.slots[so.slot].map((a) => alleleKey(so.slot, a)), kB = B.genome.slots[so.slot].map((a) => alleleKey(so.slot, a));
      this.src[so.slot] = top.allele.sp1 || top.allele.mut ? 'm' : kA.includes(top.key) ? 'a' : kB.includes(top.key) ? 'b' : 'm';
    }
    // the offspring: each part from its supplier, seated and sized as it grows on the offspring
    const centre = (c: Cuts | null) => { const t = c?.torso ?? c?.rump; return t ? t.c.clone() : new THREE.Vector3(); };
    const span = (c: Cuts | null) => { if (!c) return 1; const b = new THREE.Box3(); for (const p of Object.values(c)) if (p) b.expandByPoint(p.c.clone().addScalar(p.r)).expandByPoint(p.c.clone().addScalar(-p.r)); return Math.max(0.3, b.max.z - b.min.z); };
    const kl: PartSpec[] = [];
    if (ck) for (const s of SLOTS) {
      const k = ck[s]; if (!k) continue;
      const src = this.src[s] ?? 'm', sup = (src === 'a' ? ca : src === 'b' ? cb : ck)?.[s] ?? k;
      kl.push({ slot: s, src, geo: { ...sup, geo: sup.geo.clone() }, at: k.c, r: k.r });
    }
    this.kid.build(kl, centre(ck)); this.kid.root.scale.setScalar(2.7 / span(ck));
    [ca, cb].forEach((c, i) => {
      const H = this.par[i], me: Src = i ? 'b' : 'a', pl: PartSpec[] = [];
      if (c) for (const s of SLOTS) { const p = c[s]; if (p && s !== 'cover') pl.push({ slot: s, src: me, geo: { ...p, geo: p.geo.clone() }, at: p.c, r: p.r, dim: this.src[s] !== me }); }
      H.build(pl, centre(c)); H.explode = H.explodeGoal = 0.12; H.root.scale.setScalar(1.75 / span(c));
    });
    // the leader lines: parent part -> offspring part; a vial on the rail -> its part
    this.lines.pairs = [];
    for (const p of this.kid.parts) {
      const s = p.slot, col = SRC_COL[p.src];
      if (p.src === 'a' || p.src === 'b') { const H = this.par[p.src === 'a' ? 0 : 1]; this.lines.pairs.push({ a: () => H.worldOf(s) ?? H.root.getWorldPosition(new THREE.Vector3()), b: () => this.kid.worldOf(s), col }); }
      else { const v = L.vials.find((x) => x.slot === s); if (v) this.lines.pairs.push({ a: () => { const o = L.vialObj(v); return o ? o.m.getWorldPosition(new THREE.Vector3()) : null; }, b: () => this.kid.worldOf(s), col }); }
    }
    // hover and click on the offspring's parts
    for (const f of this.off) f(); this.off = [];
    for (const p of this.kid.parts) this.off.push(L.st.pickable(p.mesh, { hover: (on) => this.hoverPart(on ? p : null), click: () => this.cycle(p.slot), cursor: 'pointer' }));
    if (this.hover) this.hoverPart(null);
    return true;
  }
  /** QA: hover a part by slot (null: none) */
  hoverSlot(s: Slot | null) { this.hoverPart(s ? this.kid.part(s) : null); return !!(s && this.kid.part(s)); }
  private hoverPart(p: HoloPart | null) {
    if (this.hover && this.hover !== p) this.hover.hiGoal = 0;
    this.hover = p;
    if (!p) { this.card.hide(); return; }
    p.hiGoal = 1; uiSfx('hover', 0.25);
    this.info = this.infoOf(p.slot, p.src); this.card.show(0); this.card.redraw();
  }
  infoOf(s: Slot, src: Src): PartInfo {
    const L = this.L, so = L.fc?.slots.find((q) => q.slot === s), top = so?.out[0];
    const from = src === 'a' ? L.beast(0) : src === 'b' ? L.beast(1) : null;
    return { slot: s, src, sp: top?.allele.sp ?? '', p: top?.p ?? 0, alt: so?.out.slice(1, 4).map((o) => ({ sp: o.allele.sp, p: o.p })) ?? [], mut: so?.mutation ?? 0, splice: so?.spliceP ?? 0,
      vial: L.vials.find((v) => v.slot === s) ?? null, vials: L.R.bank.vials.filter((v) => v.slot === s).length, from: from ? { name: from.name, pic: L.portrait(from) } : null, allele: top?.allele ?? null };
  }
  /** click: the next vial for this slot on the rail (or off, past the last) */
  private cycle(s: Slot) {
    const L = this.L; if (L.run) return;
    const bank = L.R.bank.vials.filter((v) => v.slot === s);
    if (!bank.length) { uiSfx('error', 0.5); L.note('No vial for that part in the stores: the Sampler and the Sequencer make them', 'err'); const q = this.kid.part(s); if (q) { q.k = 0; q.delay = 0; } return; }
    const cur = L.vials.find((v) => v.slot === s), i = cur ? bank.indexOf(cur) : -1;
    if (i >= 0 && i === bank.length - 1) L.load(cur!); else L.load(bank[i + 1], true);
    scSfx('clink', 0.6);
  }
  /** a vial dragged under the pointer: light the part it would land on */
  dragOver(v: Vial, ray: THREE.Ray | null) {
    const hit = ray ? this.partAt(ray) : null;
    for (const p of this.kid.parts) if (p !== this.hover) p.hiGoal = hit === p ? (p.slot === v.slot ? 0.7 : 0.15) : 0;
  }
  /** a vial dropped on the offspring: loads if it hits a part of its own slot */
  dropVial(v: Vial, ray: THREE.Ray): boolean {
    const p = this.partAt(ray); this.dragOver(v, null);
    if (!p) return false;
    if (p.slot !== v.slot) { uiSfx('error', 0.5); this.L.note('That vial carries another part', 'err'); return false; }
    this.L.load(v, true); return true;
  }
  private rc = new THREE.Raycaster();
  private partAt(ray: THREE.Ray): HoloPart | null {
    this.rc.ray.copy(ray);
    const hits = this.rc.intersectObjects(this.kid.parts.map((p) => p.mesh), false);
    return hits.length ? this.kid.parts.find((p) => p.mesh === hits[0].object) ?? null : null;
  }
  update(dt: number) {
    if (this.dirty && this.rebuild()) { this.dirty = false; this.kid.flash(); }
    const away = this.L.station === 'implant' || this.L.station === 'incubate' || this.L.station === 'birth';
    for (const H of [this.kid, ...this.par]) { H.on = !away; H.update(dt); }
    for (const p of this.pucks) p.visible = !away;
    this.lines.lines.visible = !away && !this.L.run;
    this.lines.update(dt); this.card.update(dt);
  }
  dispose() { for (const f of this.off) f(); this.kid.dispose(); for (const H of this.par) H.dispose(); this.lines.dispose(); this.kidB?.dispose(); for (const p of this.pucks) p.removeFromParent(); }
}

