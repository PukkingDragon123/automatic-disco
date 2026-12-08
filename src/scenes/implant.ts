// THE IMPLANT INSTALL (src/scenes; V9 2.5 + 4 "Beasts"): the Splice Lab's left end. The beast stands on the Implant
// Table, the chosen part floats on a holo pedestal beside it; INSTALL books the operation through Ranch.operate (the
// real rules: a table, the bill paid from the stores or the spares, tame, not already booked) and plays it: the
// gantry arm takes the part, lowers it onto its socket on the body (head, collar, back, flank, legs), the welder
// zaps and sparks fly, then the beast is the sculpt with the part fitted (life/anatomy/real fitCyber through the
// design's fit list) and its eyes glow for a second. Monitors: the part card with the neural load it adds against the
// capacity, the body scan, the bill against the stores.
import * as THREE from 'three';
import type { SpliceLab } from './lab';
import { SHOTS } from './lab';
import { AT } from './room';
import { Beast3D } from './beast3d';
import { Monitor, Scan, chrome, scan, txt, tw, cells, icon, C, SUB, type G2 } from './holo';
import { icoC } from './paint';
import { scSfx } from './sounds';
import { designOf } from '../beasts/pheno';
import { design, tier, capacity, type Beast } from '../beasts/beast';
import { fitOf, NEURAL, implantLoad, neuralLoad, capacityOf, type Implant } from '../beasts/implants';
import { CYBER } from '../life/cyber/catalog';
import { ITEMS, type ItemId } from '../factory/items';
import { loadGlb, cloneGlb } from '../models/glb';
import { gbuf, F_EMIT } from '../gfx/gbuf';
import { panel, pkey, type Panel, type PKey } from '../ui/kit/panel';
import { uiSfx } from '../ui/kit/sound';
import { ico, t16 } from '../ui/lab7/cards';

const NEURAL_GLB: Record<string, string> = { neural_tab: 'implant_tab', cortex_chip: 'implant_chip', cortex_lattice: 'implant_lattice', mind_crown: 'implant_crown' };
const SLOT_ICON: Record<string, string> = { head: 'lens', collar: 'brain', tool: 'drill', back: 'crate', power: 'battery', armour: 'shield', fore: 'claw', hind: 'muscle', neural: 'brain' };
const sm = (u: number) => u * u * (3 - 2 * u);
const seg = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const partName = (id: string) => NEURAL[id]?.name ?? CYBER[id]?.name ?? id;
const slotOf = (id: string) => (NEURAL[id] ? 'neural' : CYBER[id]?.slot ?? 'back');

export function openImplant(L: SpliceLab, beastId: number | null, part0?: string) {
  const R = L.R, st = L.st, room = L.room;
  const b0 = beastId === null ? null : R.byId(beastId);
  if (!b0) { uiSfx('error', 0.5); L.note('No tame beast to fit', 'err'); return null; }
  let b: Beast = b0;
  L.go('implant'); void st.fly(SHOTS.implant, 1.2);
  // the beast on the table (the table's 'beast' anchor; head toward +x)
  const tableTop = new THREE.Vector3(AT.table.x + 0.05, 0.78, AT.table.z);
  let B3 = new Beast3D(design(b), { fit: 1.55 });
  const put = (x: Beast3D) => { x.pos.copy(tableTop); x.floor = tableTop.y; x.yaw = Math.PI / 2; st.scene.add(x.root); };
  put(B3);
  const hideCradle = L.parents.map((p, i) => (i === 0 ? L.mother : L.father) === b.id ? p : null);
  for (const p of hideCradle) if (p) p.root.visible = false;
  let scanB: Scan | null = B3.geometry() ? new Scan(B3.geometry()!) : null;
  // the part on its holo pedestal
  const ped = new THREE.Group(); ped.position.set(AT.table.x + 1.25, 1.12, AT.table.z + 1.0); st.scene.add(ped);
  const ringM = st.own(gbuf(new THREE.MeshBasicMaterial({ color: 0x5ef0d0, toneMapped: false }), F_EMIT));
  const ring = new THREE.Mesh(st.own(new THREE.TorusGeometry(0.2, 0.012, 4, 24)), ringM); ring.rotation.x = Math.PI / 2; ring.position.y = -0.18; ped.add(ring);
  const post = new THREE.Mesh(st.own(new THREE.CylinderGeometry(0.05, 0.09, 1.0, 8)), st.own(gbuf(new THREE.MeshLambertMaterial({ color: 0x2a3034 }), 1))); post.position.y = -0.7; ped.add(post);
  const holder = new THREE.Group(); ped.add(holder);
  let part = part0 ?? (Object.keys(NEURAL).find((id) => !b.implants.some((i) => i.id === id) && R.canPay(R.partBill(id))) ?? 'neural_tab');
  let model: THREE.Object3D | null = null;
  const showPart = (id: string) => {
    holder.clear(); model = null;
    const name = NEURAL_GLB[id] ?? id;
    void loadGlb(name).then(() => {
      if (part !== id) return;
      const c = cloneGlb(name); if (!c) return;
      const box = new THREE.Box3().setFromObject(c), s = box.getSize(new THREE.Vector3()), k = 0.34 / Math.max(0.05, s.x, s.y, s.z);
      c.scale.setScalar(k); c.position.sub(box.getCenter(new THREE.Vector3()).multiplyScalar(k));
      const g = new THREE.Group(); g.add(c); holder.add(g); model = g;
    });
  };
  showPart(part);
  // monitors
  const mons: Monitor[] = [];
  const M = (o: ConstructorParameters<typeof Monitor>[1], x: number, y: number, z: number, yaw: number, paint: (g: G2, W: number, H: number, t: number) => void) => { const m = new Monitor(st, o).at(x, y, z, yaw); m.paint = paint; mons.push(m); m.show(0.3 + mons.length * 0.15); return m; };
  const capNow = () => capacity(b), loadNow = () => neuralLoad(b.jobs.length, b.implants);
  const after = (): Implant[] => { const imp = b.implants.filter((i) => !(NEURAL[part] && NEURAL[i.id])).map((i) => ({ ...i })); imp.push({ id: part, wear: 0 }); return imp; };
  M({ w: 1.5, h: 1.05, px: 240, title: 'IMPLANT', col: C.amber }, AT.table.x + 1.9, 2.45, AT.table.z + 1.3, -0.4, (g, W, H, t) => {
    chrome(g, W, H, 'IMPLANT', slotOf(part).toUpperCase(), C.amber, t);
    icon(g, icoC(NEURAL[part] ? 'i:' + part : SLOT_ICON[slotOf(part)], 32), 6, 22, 32);
    txt(g, partName(part).toUpperCase().slice(0, 18), 44, 36, C.cream, SUB);
    const cap0 = capNow(), l0 = loadNow(), ti = Math.max(tier(b), NEURAL[part]?.tier ?? 0), cap1 = capacityOf(ti), l1 = neuralLoad(b.jobs.length, after());
    const row = (y: number, label: string, l: number, cap: number, col: string) => { txt(g, label, 6, y, C.dim); txt(g, `${l}/${cap}`, W - 6 - tw(g, `${l}/${cap}`), y, l > cap ? C.red : col); cells(g, 6, y + 3, W - 12, 8, Math.min(1, l / Math.max(1, cap)), l > cap ? C.red : col, 20); };
    row(66, 'NEURAL LOAD NOW', l0, cap0, C.teal); row(92, 'AFTER THE INSTALL', l1, cap1, C.amber);
    txt(g, NEURAL[part] ? `TIER N${NEURAL[part].tier} · ${NEURAL[part].jobs} JOB${NEURAL[part].jobs > 1 ? 'S' : ''}` : `+${implantLoad(part)} LOAD · ${CYBER[part]?.slot.toUpperCase() ?? ''}`, 6, H - 22, C.cream);
    txt(g, '30 S ON THE TABLE · 60 S REST', 6, H - 8, C.dim);
    scan(g, W, H, t);
  });
  M({ w: 1.3, h: 1.0, px: 208, title: 'SCAN', col: C.teal }, AT.table.x - 1.2, 2.55, AT.table.z + 1.0, 0.45, (g, W, H, t) => {
    chrome(g, W, H, 'BODY SCAN', b.name.toUpperCase().slice(0, 10), C.teal, t);
    scanB?.draw(g, 4, 20, W - 8, H - 40, t * 0.6, t, C.teal, 1);
    const fit = b.implants.length; txt(g, `${fit} FITTED · N${tier(b)}`, 6, H - 6, C.cream);
    scan(g, W, H, t);
  });
  M({ w: 1.25, h: 0.95, px: 200, title: 'BILL', col: C.green }, AT.table.x + 0.4, 3.05, AT.table.z - 0.2, 0, (g, W, H, t) => {
    const bill = R.partBill(part), ok = R.canPay(bill);
    chrome(g, W, H, 'BILL', ok ? 'IN STOCK' : 'SHORT', ok ? C.green : C.red, t);
    const ents = Object.entries(bill);
    if (!ents.length) txt(g, R.spares.some((s) => s.id === part) ? 'FROM THE SPARES SHELF' : 'NO COST', 6, 36, C.green);
    ents.slice(0, 5).forEach(([id, n], i) => {
      const y = 22 + i * 18, have = (R as unknown as { f?: { count(id: ItemId): number } }).f?.count(id as ItemId) ?? 0;
      icon(g, icoC('i:' + id, 16), 6, y, 16); txt(g, (ITEMS[id as ItemId]?.name ?? id).toUpperCase().slice(0, 12), 26, y + 12, C.cream);
      const s = `${have}/${n}`; txt(g, s, W - 6 - tw(g, s), y + 12, have >= n ? C.green : C.red);
    });
    scan(g, W, H, t);
  });
  // the HUD: the parts list, INSTALL, BACK
  const P: Panel = panel({ title: 'IMPLANT TABLE', tone: 'olive', cls: 'sl-pick' });
  let inst: PKey | null = null;
  const list = () => {
    P.body.replaceChildren(t16(`${b.name.toUpperCase()} ON THE TABLE`, 'bz-sub'));
    const ids = [...Object.keys(NEURAL), ...Object.keys(CYBER).filter((id) => { const c = CYBER[id]; return !c.plans || c.plans.includes(design(b).plan); })];
    for (const id of ids) {
      const row = document.createElement('div'); row.className = 'sl-row' + (id === part ? ' on' : '');
      const fitted = b.implants.some((i) => i.id === id), pay = R.canPay(R.partBill(id));
      const tt = document.createElement('div'); tt.className = 't';
      tt.append(t16(partName(id).toUpperCase()), t16(fitted ? 'FITTED' : pay ? `${slotOf(id).toUpperCase()} · READY` : `${slotOf(id).toUpperCase()} · PARTS SHORT`, 'bz-sub'));
      row.append(ico(NEURAL[id] ? 'i:' + id : SLOT_ICON[slotOf(id)], 32), tt);
      row.onclick = () => { if (busy) return; part = id; uiSfx('select', 0.5); showPart(id); list(); for (const m of mons) m.redraw(); };
      P.body.append(row);
    }
    inst = pkey('INSTALL', () => go(), { h: 36, tone: 'red', lamp: 'amber', hazard: true, sound: 'confirm' });
    P.body.append(inst, pkey('BACK TO THE RIG', () => { if (!busy) done = true; }, { h: 28, tone: 'steel' }));
  };
  list();
  L.hud.append(P.el);
  // the run
  let busy = false, done = false, t = -1, why: string | null = null;
  const fired = new Set<string>();
  const at = (k: string, when: number, fn: () => void) => { if (t >= when && !fired.has(k)) { fired.add(k); fn(); } };
  const socket = () => {
    const bx = B3.bounds(), c = bx.getCenter(new THREE.Vector3()), s = slotOf(part);
    if (s === 'neural' || s === 'head') return new THREE.Vector3(bx.max.x - 0.12, bx.max.y - 0.02, c.z);
    if (s === 'collar') return new THREE.Vector3(bx.max.x - 0.3, bx.max.y - 0.08, c.z);
    if (s === 'fore') return new THREE.Vector3(c.x + (bx.max.x - c.x) * 0.5, c.y, bx.max.z);
    if (s === 'hind') return new THREE.Vector3(c.x - (c.x - bx.min.x) * 0.5, c.y, bx.max.z);
    if (s === 'tool') return new THREE.Vector3(c.x + 0.2, bx.max.y, bx.max.z - 0.1);
    return new THREE.Vector3(c.x, bx.max.y, c.z);
  };
  const go = () => {
    if (busy) return;
    const e = R.operate(b.id, part, 'install');
    if (e) { uiSfx('error', 0.6); L.note(`Not booked: ${e}`, 'err'); L.showBanner('NOT BOOKED', e.toUpperCase(), true, 3200); return; }
    busy = true; why = null; t = 0; fired.clear(); inst?.setDisabled(true);
    L.note(`Booked: ${b.name} goes to the Implant Table for the ${partName(part)} (30 s, then 60 s of rest)`, 'ok');
  };
  const arm = room.arm[0], grab = new THREE.Vector3();
  let sock = new THREE.Vector3();
  return {
    update(dt: number): boolean {
      ring.rotation.z += dt * 1.5; if (model && !busy) { model.rotation.y += dt * 0.8; model.position.y = Math.sin(performance.now() / 600) * 0.03; }
      B3.update(dt);
      for (const m of mons) m.update(dt);
      if (done) return false;
      if (!busy) { arm.reach(new THREE.Vector3(AT.table.x + 0.6, 1.9, AT.table.z + 0.4)); return true; }
      t += dt;
      ped.getWorldPosition(grab);
      if (t < 1.2) arm.reach(grab.clone().add(new THREE.Vector3(0, 0.25 - sm(seg(t, 0.6, 1.1)) * 0.15, 0)));
      at('grab', 1.15, () => { scSfx('clank', 0.8); sock = socket(); if (model) { model.rotation.set(0, 0, 0); model.position.set(0, 0, 0); } });
      if (t >= 1.15 && t < 5.0) {
        const up = sock.clone().add(new THREE.Vector3(0, 0.55, 0));
        const k = sm(seg(t, 1.3, 2.6)), p = grab.clone().lerp(up, k).add(new THREE.Vector3(0, Math.sin(k * Math.PI) * 0.4, 0));
        if (t > 2.6) p.copy(up).lerp(sock.clone().add(new THREE.Vector3(0, 0.1, 0)), sm(seg(t, 2.6, 3.2)));
        arm.reach(p.clone().add(new THREE.Vector3(0, 0.12, 0)));
        // the part rides the claw
        if (model) { const w = arm.tip.clone().add(new THREE.Vector3(0, -0.05, 0)); holder.worldToLocal(w); model.position.copy(w); }
      }
      at('weld', 3.2, () => { scSfx('weld', 0.9); st.kick(0.2); B3.squash = [0.95, 1.03]; });
      if (t > 3.2 && t < 4.8) {
        const p = arm.tip.clone();
        if (Math.floor(t * 20) !== Math.floor((t - dt) * 20)) st.fx.spray(p.x, p.y, p.z, (Math.random() - 0.5) * 0.6, 0.8, (Math.random() - 0.5) * 0.6, 8, 0xffd27a, { speed: 3.2, cone: 0.9, size: 1.4, life: 0.5, grav: 9, glow: true });
        if (Math.floor(t * 6) !== Math.floor((t - dt) * 6)) { st.fx.arc(p, p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, -0.12, (Math.random() - 0.5) * 0.3)), 0.12, 0xbfe4ff, 0.35); scSfx('zap', 0.5); }
        room.weld.position.copy(p); room.weld.intensity = 12 + Math.random() * 18;
        if (B3.fx) B3.fx.flash.value = Math.random() * 0.25;
      }
      at('fitted', 4.8, () => {
        room.weld.intensity = 0; holder.clear(); model = null;
        // the sculpt with the part fitted (the design's fit list)
        const nb = new Beast3D(designOf(b.genome, { fit: fitOf(after()), grown: 1 }), { fit: 1.55 }); put(nb);
        B3.root.removeFromParent(); B3.dispose(); B3 = nb; const geo = nb.geometry(); scanB = geo ? new Scan(geo) : scanB;
        nb.squash = [1.06, 0.96]; scSfx('pulse', 0.7); scSfx('hiss', 0.5);
        const p = sock; st.fx.burst(p.x, p.y, p.z, 20, 0x8ff4ff, { glow: true, speed: 1.4, size: 1.8, life: 0.7 });
        L.showBanner(`${partName(part).toUpperCase()} FITTED`, `${b.name.toUpperCase()} · BOOKED AT THE IMPLANT TABLE`, false, 4200);
      });
      if (t > 4.8 && t < 5.2) B3.squash = [1.06 - 0.06 * seg(t, 4.8, 5.2), 0.96 + 0.04 * seg(t, 4.8, 5.2)];
      if (t > 4.9 && t < 5.9) for (const e of B3.eyes()) st.fx.glowPuff(e.x, e.y, e.z, 0x8ff4ff, 1.8 * (1 - seg(t, 5.5, 5.9)), 0.07, 1);
      if (t > 5.0) arm.reach(new THREE.Vector3(AT.table.x + 0.6, 1.9, AT.table.z + 0.4));
      if (t > 6.2) { busy = false; inst?.setDisabled(false); b = R.byId(b.id) ?? b; list(); showPart(part); for (const m of mons) m.redraw(); void why; }
      return true;
    },
    dispose() {
      P.el.remove(); for (const m of mons) { m.root.removeFromParent(); } ped.removeFromParent(); B3.root.removeFromParent(); B3.dispose();
      for (const p of hideCradle) if (p) p.root.visible = true;
      room.weld.intensity = 0; arm.rest(); L.go('select');
    },
  };
}
