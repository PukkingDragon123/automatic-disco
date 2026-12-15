// THE SPLICE LAB (src/scenes; V9 2.3 + 4.1): the breeding screen as a full 3D scene. The two parents stand in clamp
// cradles under a double gantry, the gene vials wait in a rack beside the Splice Rig, a lever console in front, the
// incubation tank and the nest to the right, the Implant Table to the left; holo-monitors hang over every station
// with the live data (each parent's genome and a wireframe scan with its needs, the litter odds, the predicted body,
// the run sheet, the lineage, the sequencer, the incubation). The camera orbits (drag), dollies (wheel) and flies
// between stations (SELECT > SEQUENCE > SPLICE > INCUBATE > BIRTH, and IMPLANT).
//   click a cradle (or its plate)    pick that parent from the ranch's adults
//   drag a vial onto the rail        load it into a rig slot (click loads too; click a loaded one to take it out)
//   pull the lever / SPLICE          books the pairing through Ranch.pair (the real game logic) and runs the sequence:
//                                    clamps, sampling needles, vials down the rail, the drum, the injector, the
//                                    embryo growing in the tank (the forecast's likeliest litter), the birth reveal
//   CONSOLE                          the full Splice Rig table (ui/lab7/rig.ts): samples, the sequencer queue, field
//                                    netting, the fitting bench, every tooltip; its picks come back to the scene
//   IMPLANT                          the implant install (scenes/implant.ts) on the mother at the Implant Table
// openLab(game, o) opens it; `SpliceLab.current` is the open one.
import * as THREE from 'three';
import type { Game } from '../game/game';
import type { Engine } from '../app/engine';
import type { Ranch } from '../beasts/ranch';
import type { Beast } from '../beasts/beast';
import { stage, design } from '../beasts/beast';
import { SLOT_NAME, spliceOdds, type Vial, type Genome } from '../beasts/genome';
import { forecast, type Forecast } from '../beasts/forecast';
import { designOf } from '../beasts/pheno';
import { AGE } from '../beasts/age';
import { archetypeOf } from '../beasts/archetypes';
import { gbuf, F_EMIT } from '../gfx/gbuf';
import { pkey, panel, type PKey, type Panel } from '../ui/kit/panel';
import { uiSfx } from '../ui/kit/sound';
import { installKitStyle } from '../ui/kit/style';
import { ico, t16, portraitOf, portrait, cardCSS } from '../ui/lab7/cards';
import { likely, vialLabel, SpliceRig, type RigOpts } from '../ui/lab7/rig';
import { Stage, type Shot } from './stage';
import { LabRoom, AT } from './room';
import { Beast3D } from './beast3d';
import { Monitor, Scan, loadFonts, C } from './holo';
import { paintScan, paintOdds, paintKid, paintCost, paintLineage, paintGrow, paintSeq, SLOT_COL } from './paint';
import { scSfx } from './sounds';
import { GeneHolo } from './geneholo';
import { pxCanvas, pxKey } from '../ui/icons8/px';
import { SRC_CSS } from './hologram';
import { runSplice } from './splice';
import { openImplant } from './implant';

export type Station = 'overview' | 'select' | 'sequence' | 'splice' | 'incubate' | 'birth' | 'implant';
const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const SHOTS: Record<Station, Shot> = {
  overview: { at: V3(0, 1.3, -0.6), yaw: 0.18, pitch: 0.4, dist: 15.5, fov: 40 },
  select: { at: V3(0, 1.75, 0.1), yaw: 0, pitch: 0.17, dist: 9.6, fov: 38 },
  sequence: { at: V3(-0.3, 2.35, 0.2), yaw: 0, pitch: 0.2, dist: 7.4, fov: 38 },
  splice: { at: V3(0, 1.9, -0.2), yaw: 0.12, pitch: 0.24, dist: 8.2, fov: 38 },
  incubate: { at: V3(6.3, 1.75, -0.5), yaw: -0.38, pitch: 0.12, dist: 5.6, fov: 38 },
  birth: { at: V3(6.4, 0.8, 2.3), yaw: -0.55, pitch: 0.42, dist: 4.2, fov: 36 },
  implant: { at: V3(-7.4, 1.3, 0.5), yaw: 0.35, pitch: 0.3, dist: 6.4, fov: 38 },
};
/** the screens that would stand between a station's camera and its subject */
const HIDE: Partial<Record<Station, string[]>> = { incubate: ['bs'], birth: ['bs', 'kid'], implant: ['as'] };
const STEP_ICO: Record<string, string> = { select: 'machine:pen', sequence: 'machine:sequencer', splice: 'item:gene_vial', incubate: 'machine:breeder', birth: 'item:egg' };
/** a floating icon: a 32 x 32 pixel icon with its short name under it (no key, no frame) */
function fico(icon: string, label: string, fn: () => void) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'sl-fi';
  const key = pxKey(icon), cv = key ? pxCanvas(key, 32) : null;
  b.append(cv ?? ico(icon, 32), Object.assign(document.createElement('span'), { textContent: label }));
  b.onclick = () => { uiSfx('tab', 0.5); fn(); };
  return Object.assign(b, { setOn: (on: boolean) => b.classList.toggle('on', on) });
}
const STEPS: [Station, string][] = [['select', 'SELECT'], ['sequence', 'SEQUENCE'], ['splice', 'SPLICE'], ['incubate', 'INCUBATE'], ['birth', 'BIRTH']];

const CSS = `
.sl-hud { position: fixed; inset: 0; z-index: 60; pointer-events: none; font-family: 'OW Text', monospace; }
.sl-hud > * { pointer-events: auto; }
.sl-top { position: absolute; left: 12px; right: 12px; top: 10px; display: flex; align-items: center; gap: 8px; pointer-events: none; }
.sl-top > * { pointer-events: auto; }
.sl-top .sp { flex: 1; pointer-events: none; }
.sl-ttl { flex: none; white-space: nowrap; display: flex; align-items: center; gap: 10px; padding: 4px 12px 4px 8px; background: linear-gradient(#1c2426, #0c1012); box-shadow: inset 0 0 0 1px #3a4a48, 0 0 0 2px #05070a, 0 4px 0 rgba(0,0,0,.4); }
.sl-ttl .bz-sub { color: #7ab8b0; }
.sl-steps { position: absolute; left: 50%; bottom: 80px; transform: translateX(-50%); display: flex; gap: 2px; align-items: center; padding: 4px 6px; background: rgba(6,10,12,.72); box-shadow: inset 0 0 0 1px #2a3a3a, 0 0 0 2px #05070a; }
.sl-steps .ar { color: #5ac8b0; font: 11px 'OW Num', monospace; padding: 0 3px; }
.sl-bot { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; padding: 8px 12px; background: linear-gradient(#1a2022, #0a0d0e); box-shadow: inset 0 0 0 1px #3a4a48, 0 0 0 2px #05070a, 0 4px 0 rgba(0,0,0,.4); }
.sl-say { min-width: 300px; max-width: 520px; color: #cfe8e0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sl-say.err { color: #ff8a6a; } .sl-say.ok { color: #9cf070; }
.sl-plate { position: absolute; transform: translate(-50%, -100%); padding: 3px 8px 4px; background: linear-gradient(#24302e, #101614); box-shadow: inset 0 0 0 1px #5ac8b0, 0 0 0 2px #05070a, 0 0 10px rgba(90,200,176,.35); cursor: pointer; white-space: nowrap; text-align: center; }
.sl-plate { background: none !important; box-shadow: none !important; display: flex; align-items: center; gap: 6px; padding: 0 !important; transition: transform .12s; }
.sl-plate canvas { width: 48px; height: 48px; image-rendering: pixelated; filter: drop-shadow(0 0 4px var(--c)) drop-shadow(0 2px 0 rgba(0,0,0,.7)); }
.sl-plate .n { font: 18px 'OW Text', monospace; color: var(--c); text-shadow: 1px 1px 0 #05090a, 2px 2px 0 rgba(0,0,0,.55); }
.sl-plate:hover { transform: translate(-50%, -100%) scale(1.08) !important; }
.sl-plate .r { color: #ffc860; font: 11px 'OW Num', monospace; letter-spacing: 1px; }
.sl-plate:hover { box-shadow: inset 0 0 0 1px #ffc860, 0 0 0 2px #05070a, 0 0 14px rgba(255,200,96,.5); }
.sl-pick { position: absolute; left: 12px; top: 62px; bottom: 80px; width: 300px; display: flex; flex-direction: column; }
.sl-pick .kp-body { overflow-y: auto; }
.sl-row { display: flex; align-items: center; gap: 8px; padding: 4px; cursor: pointer; box-shadow: inset 0 0 0 1px #2e3028; margin-bottom: 4px; background: rgba(0,0,0,.25); }
.sl-row:hover { box-shadow: inset 0 0 0 1px #ffc860; background: rgba(255,200,96,.08); }
.sl-row.on { box-shadow: inset 0 0 0 1px #5ef0d0; }
.sl-row .bz-pic { width: 48px; height: 48px; image-rendering: pixelated; background: #0a0c0c; }
.sl-row .t { display: flex; flex-direction: column; min-width: 0; }
.sl-row .t .bz-sub { font: 11px 'OW Num', monospace; color: #9a9480; }
.sl-tip { position: fixed; pointer-events: none; z-index: 70; padding: 4px 8px; background: #0c1214; box-shadow: inset 0 0 0 1px #5ef0d0, 0 0 0 2px #05070a; color: #e8f4e8; display: none; }
.sl-tip .s { font: 11px 'OW Num', monospace; color: #8fe8ff; display: block; }
.sl-banner { position: absolute; left: 50%; top: 18%; transform: translateX(-50%) translateY(-10px); opacity: 0; transition: transform .25s cubic-bezier(.3,1.6,.5,1), opacity .2s, letter-spacing .4s; text-align: center; white-space: nowrap; pointer-events: none; letter-spacing: 6px; --gl: rgba(94,240,208,.55); }
.sl-banner.on { transform: translateX(-50%); opacity: 1; letter-spacing: 2px; }
.sl-banner > * { display: block; text-shadow: 2px 0 0 #05070a, -2px 0 0 #05070a, 0 2px 0 #05070a, 0 -2px 0 #05070a, 2px 2px 0 #05070a, 3px 4px 0 rgba(5,7,10,.5), 0 0 18px var(--gl); }
.sl-banner .k7-t48 { color: #e8fff4; }
.sl-banner .bz-sub { color: #9cf070; margin-top: 4px; }
.sl-banner.bad { --gl: rgba(255,106,80,.55); }
.sl-banner.bad .bz-sub { color: #ff8a6a; }
body.sl-open .h7, body.sl-open .hud7, body.sl-open #hud { visibility: hidden; }
/* floating icons (V7's LIMBOPHOBIA rules: menu buttons are floating icons with their short name under them) */
.sl-fi { background: none; border: 0; padding: 0 6px; display: flex; flex-direction: column; align-items: center; gap: 1px; cursor: pointer; transition: transform .12s cubic-bezier(.3,1.6,.5,1); }
.sl-fi canvas { width: 32px; height: 32px; image-rendering: pixelated; filter: drop-shadow(0 2px 0 rgba(0,0,0,.7)); }
.sl-fi span { font: 18px 'OW Text', monospace; color: #e8dcc0; text-shadow: 1px 1px 0 #20160c, 2px 2px 0 rgba(0,0,0,.55); white-space: nowrap; }
.sl-fi:hover { transform: translateY(-2px) scale(1.07); } .sl-fi.on span { color: #7ff8e8; } .sl-fi.on canvas { filter: drop-shadow(0 0 5px #7ff8e8) drop-shadow(0 2px 0 rgba(0,0,0,.7)); }
.sl-steps { background: none !important; box-shadow: none !important; gap: 0 !important; } .sl-steps .ar { color: #7ff8e8; text-shadow: 1px 1px 0 #000; }
.sl-ttl { background: none !important; box-shadow: none !important; }
`;
let css = false;
function installCSS() { cardCSS(); installKitStyle(); if (css) return; css = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }

interface VialObj { v: Vial; m: THREE.Group; home: THREE.Vector3; pos: THREE.Vector3; goal: THREE.Vector3 }
export interface LabOpts extends RigOpts { station?: Station; implant?: { beast: number; part?: string } }

export class SpliceLab {
  static current: SpliceLab | null = null;
  readonly st: Stage; readonly room: LabRoom; readonly hud: HTMLDivElement;
  mother: number | null = null; father: number | null = null; vials: Vial[] = [];
  station: Station = 'overview';
  parents: [Beast3D | null, Beast3D | null] = [null, null]; scans: [Scan | null, Scan | null] = [null, null];
  kid: Beast3D | null = null; kidGenome: Genome | null = null; kidScan: Scan | null = null; fc: Forecast | null = null;
  readonly mon: Record<string, Monitor> = {};
  holo: GeneHolo | null = null; kidPic: HTMLCanvasElement | null = null; private pics = new Map<string, HTMLCanvasElement>();
  private hid = new Set<string>();
  private stepsEl = document.createElement('div'); private lastSt = '';
  private vobj: VialObj[] = []; private vmat = new Map<string, THREE.Material>();
  private glassM: THREE.Material; private capM: THREE.Material; private vg: THREE.BufferGeometry; private fg: THREE.BufferGeometry; private cg: THREE.BufferGeometry;
  private keys = new Map<Station, { setOn(on: boolean): void }>(); private say: HTMLSpanElement; private tip: HTMLDivElement; private banner: HTMLDivElement;
  private plates: HTMLDivElement[] = []; private pick: Panel | null = null; private lever: PKey;
  private sig = ''; private sigT = 0; private paused: boolean;
  /** the running splice (scenes/splice.ts) or implant (scenes/implant.ts) sequence, ticked each frame */
  run: { update(dt: number): boolean; dispose?(): void } | null = null;
  booked: string | null = null; err: string | null = null; growK = 0; spliceProg = 0;
  constructor(readonly g: Game, readonly R: Ranch, readonly engine: Engine, readonly o: LabOpts = {}) {
    installCSS();
    SpliceLab.current = this;
    this.paused = g.paused; g.paused = true;
    const st = this.st = new Stage(engine);
    st.resize(engine.w, engine.h);
    this.room = new LabRoom(st);
    engine.push(st); engine.start();
    st.onUpdate((dt) => this.frame(dt));
    st.onDispose(() => { g.paused = this.paused; });
    // vial parts
    this.vg = st.own(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 8, 1, true)); this.fg = st.own(new THREE.CylinderGeometry(0.024, 0.024, 0.11, 8)); this.cg = st.own(new THREE.CylinderGeometry(0.034, 0.034, 0.03, 8));
    this.glassM = st.own(gbuf(new THREE.MeshLambertMaterial({ color: 0xb8d8e0, transparent: true, opacity: 0.35, depthWrite: false }), 0));
    this.capM = st.own(gbuf(new THREE.MeshLambertMaterial({ color: 0x8a6a30 }), 1));
    // the HUD
    const hud = this.hud = document.createElement('div'); hud.className = 'sl-hud';
    const top = document.createElement('div'); top.className = 'sl-top';
    const ttl = document.createElement('div'); ttl.className = 'sl-ttl';
    ttl.append(ico('helix', 30), t16('SPLICE LAB', 'k7-t32'));
    const steps = this.stepsEl; steps.className = 'sl-steps';
    STEPS.forEach(([s, l], i) => { const k = fico(STEP_ICO[s], l, () => this.go(s)); this.keys.set(s, k); if (i) steps.append(Object.assign(document.createElement('span'), { className: 'ar', textContent: '>>' })); steps.append(k); });
    top.append(ttl, Object.assign(document.createElement('span'), { className: 'sp' }),
      fico('machine:lab', 'CONSOLE', () => this.console()),
      fico('machine:implant_fab', 'IMPLANT', () => void this.implant()),
      fico('machine:pen', 'BEASTS', () => { this.close(); void import('../ui/lab7/beasts').then(({ openBeasts }) => openBeasts(g)); }),
      fico('hud:lock', 'ESC', () => this.close()));
    const bot = document.createElement('div'); bot.className = 'sl-bot';
    this.say = t16('', 'sl-say');
    this.lever = pkey('SPLICE', () => this.splice(), { h: 40, tone: 'red', lamp: 'amber', hazard: true, sound: 'confirm' });
    bot.append(ico('helix', 22), this.say, this.lever);
    this.tip = document.createElement('div'); this.tip.className = 'sl-tip';
    this.banner = document.createElement('div'); this.banner.className = 'sl-banner';
    hud.append(top, steps, bot, this.banner);
    for (let i = 0; i < 2; i++) { const p = document.createElement('div'); p.className = 'sl-plate'; p.onclick = () => this.openPick(i as 0 | 1); hud.append(p); this.plates.push(p); }
    document.body.append(hud, this.tip); document.body.classList.add('menu7', 'sl-open');
    addEventListener('keydown', this.onKey, true);
    // the parents: the asked-for pair, else the first two that may breed
    const ad = this.adults();
    this.mother = o.mother ?? ad[0]?.id ?? null;
    this.father = o.father ?? ad.find((b) => b.id !== this.mother)?.id ?? null;
    this.setParent(0, this.mother, true); this.setParent(1, this.father, true);
    this.monitors();
    this.holo = new GeneHolo(this); st.onDispose(() => { this.holo?.dispose(); this.holo = null; });
    this.vialRack();
    this.levers();
    this.refresh(true);
    void loadFonts().then(() => { for (const m of Object.values(this.mon)) m.redraw(); });
    void st.fly(SHOTS.overview, 0);
    uiSfx('swishIn', 0.6);
    g.emit('screen-open', { id: 'lab' });
    if (o.implant) void this.implant(o.implant.beast, o.implant.part);
    else void st.fly(SHOTS[o.station ?? 'select'], 1.6).then(() => { if (this.station === 'overview') this.station = o.station ?? 'select'; this.lightKeys(); });
  }
  private onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.rg-scr')) { e.preventDefault(); e.stopPropagation(); if (this.pick) this.closePick(); else this.close(); } };
  adults(): Beast[] { return this.R.all().filter((b) => b.tamed && stage(b) !== 'juvenile'); }
  beast(i: 0 | 1) { const id = i ? this.father : this.mother; return id === null ? null : this.R.byId(id); }
  note(s: string, kind: '' | 'err' | 'ok' = '') { this.say.textContent = s; this.say.className = 'k7-t16 sl-say ' + kind; }
  go(s: Station) { if (this.run && s !== this.station) return; this.station = s; this.lightKeys(); void this.st.fly(SHOTS[s], 1.1); }
  private lightKeys() { for (const [s, k] of this.keys) k.setOn(s === this.station); }

  // ------------------------------------------------------------------------------------------------ the parents
  setParent(i: 0 | 1, id: number | null, quiet = false) {
    if (i === 0) this.mother = id; else this.father = id;
    if (!quiet) this.vials = i === 0 ? [] : this.vials;
    const old = this.parents[i]; if (old) { old.root.removeFromParent(); old.dispose(); }
    this.parents[i] = null; this.scans[i] = null;
    const b = this.beast(i);
    if (b) {
      const B = new Beast3D(design(b), { fit: 1.75 });
      const c = this.room.cradle[i];
      B.pos.copy(AT.cradle[i]); B.floor = c.bedY; B.yaw = i ? -Math.PI / 2 : Math.PI / 2;
      this.st.scene.add(B.root); this.parents[i] = B;
      const geo = B.geometry(); if (geo) this.scans[i] = new Scan(geo);
      if (!quiet) { c.set(false); this.room.shake(AT.cradle[i], 1.2); this.st.fx.burst(AT.cradle[i].x, 0.45, AT.cradle[i].z, 12, 0x8a8a80, { speed: 0.6, up: 0.4, size: 1.3, life: 0.5, spread: 1 }); scSfx('thunk', 0.7); }
    }
    this.refresh(true);
    this.mon[i ? 'b' : 'a']?.show(0);
  }
  private openPick(i: 0 | 1) {
    if (this.run) return;
    this.closePick();
    const P = this.pick = panel({ title: i ? 'FATHER · DONOR' : 'MOTHER · VIAL TARGET', tone: 'olive', cls: 'sl-pick' });
    const cur = i ? this.father : this.mother, other = i ? this.mother : this.father;
    const list = this.adults().filter((b) => b.id !== other);
    if (!list.length) P.body.append(t16('No other tame adult in the ranch: catch and tame more beasts.', 'bz-empty'));
    for (const b of list) {
      const row = document.createElement('div'); row.className = 'sl-row' + (b.id === cur ? ' on' : '');
      const tt = document.createElement('div'); tt.className = 't';
      const arch = archetypeOf(b.genome);
      tt.append(t16(b.name.toUpperCase()), t16(`${b.lineageName.toUpperCase()} · G${b.gen}`, 'bz-sub'), t16(arch ? arch.name.toUpperCase() : stage(b).toUpperCase(), 'bz-sub'));
      row.append(portraitOf(this.R, b, 48), tt);
      row.onclick = () => { uiSfx('select', 0.6); this.closePick(); this.setParent(i, b.id); this.note(`${i ? 'Father' : 'Mother'}: ${b.name} clamped in the ${i ? 'right' : 'left'} cradle`); };
      P.body.append(row);
    }
    const k = pkey('CANCEL', () => this.closePick(), { h: 26, tone: 'steel' }); P.body.append(k);
    this.hud.append(P.el);
    uiSfx('open', 0.5);
    void this.st.fly(SHOTS.select, 0.9); this.station = 'select'; this.lightKeys();
  }
  private closePick() { if (this.pick) { this.pick.el.remove(); this.pick = null; } }

  // ------------------------------------------------------------------------------------------------ the vials
  vialMat(v: Vial) { const k = v.slot; let m = this.vmat.get(k); if (!m) { m = this.st.own(gbuf(new THREE.MeshBasicMaterial({ color: new THREE.Color(SLOT_COL[v.slot]).multiplyScalar(1.3), toneMapped: false }), F_EMIT)); this.vmat.set(k, m); } return m; }
  makeVial(v: Vial) {
    const g = new THREE.Group();
    const gl = new THREE.Mesh(this.vg, this.glassM), fl = new THREE.Mesh(this.fg, this.vialMat(v)), cap = new THREE.Mesh(this.cg, this.capM);
    fl.position.y = -0.02; cap.position.y = 0.095; g.add(fl, gl, cap);
    this.st.scene.add(g);
    return g;
  }
  /** rail socket i: the carrier on the rail, the vial hangs under it */
  railAt(i: number) { const n = this.R.rigSlots(), w = 1.9, x = AT.rig.x - w / 2 + (w * (i + 0.5)) / n; return V3(x, LabRoom.RAIL.y - 0.22, LabRoom.RAIL.z); }
  private vialRack() {
    for (const o of this.vobj) o.m.removeFromParent();
    this.vobj = [];
    const r = AT.rack, bank = this.R.bank.vials.slice(0, 15);
    bank.forEach((v, i) => {
      const home = V3(r.x - 0.32 + (i % 5) * 0.16, 0.985, r.z - 0.14 + Math.floor(i / 5) * 0.14);
      const m = this.makeVial(v), o: VialObj = { v, m, home, pos: home.clone(), goal: home.clone() };
      m.position.copy(home); this.vobj.push(o);
      let ok = false;
      this.st.pickable(m, {
        click: () => this.load(v),
        hover: (on) => this.hoverTip(on ? o : null),
        drag: {
          start: () => { ok = false; this.hoverTip(null); },
          move: (ray) => { this.holo?.dragOver(v, ray); const t = (1.25 - ray.origin.y) / (ray.direction.y || -1e-3); if (t > 0) { o.goal.copy(ray.origin).addScaledVector(ray.direction, t); o.goal.y = 1.25; ok = Math.abs(o.goal.z - LabRoom.RAIL.z) < 0.45 && o.goal.x > LabRoom.RAIL.x0 - 0.2 && o.goal.x < LabRoom.RAIL.x1 + 0.2; } },
          end: (ray) => { if (this.holo?.dropVial(v, ray)) return; if (ok) { this.load(v, true); } else o.goal.copy(this.loadedIndex(v) >= 0 ? this.railAt(this.loadedIndex(v)) : o.home); },
        },
      });
    });
    this.place();
  }
  vialObj(v: Vial) { return this.vobj.find((o) => o.v === v) ?? null; }
  private loadedIndex(v: Vial) { return this.vials.findIndex((x) => x === v); }
  /** every vial to its spot: the rail if loaded, else the rack */
  place() { for (const o of this.vobj) { const i = this.loadedIndex(o.v); o.goal.copy(i >= 0 ? this.railAt(i) : o.home); } }
  private hoverTip(o: VialObj | null) {
    const T = this.tip;
    if (!o) { T.style.display = 'none'; return; }
    const odds = spliceOdds(this.R.spliceOpts([o.v]));
    T.replaceChildren(t16(`${SLOT_NAME[o.v.slot]} VIAL`), Object.assign(document.createElement('span'), { className: 's', textContent: `${vialLabel(o.v).toUpperCase()} · ${Math.round(odds * 100)}% · ${this.loadedIndex(o.v) >= 0 ? 'CLICK: TAKE OUT' : 'DRAG TO THE RAIL'}` }));
    const p = this.st.toScreen(o.m.position); if (!p) return;
    T.style.display = 'block'; T.style.left = `${p[0] + 14}px`; T.style.top = `${p[1] - 40}px`;
  }
  /** load or unload a vial (one per slot, the rig's slot count): the rig's rules */
  load(v: Vial, drop = false) {
    if (this.run) return;
    const i = this.vials.findIndex((x) => x.slot === v.slot);
    if (i >= 0 && this.vials[i] === v && !drop) { this.vials.splice(i, 1); uiSfx('click', 0.4); this.note(`${SLOT_NAME[v.slot]} vial back in the rack`); this.after(); return; }
    if (i >= 0 && this.vials[i] === v) { this.after(); return; }
    if (i >= 0) this.vials.splice(i, 1);
    if (this.vials.length >= this.R.rigSlots()) { uiSfx('error', 0.5); this.note(`The rig holds ${this.R.rigSlots()} vials (more slots on the PATH)`, 'err'); this.after(); return; }
    this.vials.push(v); scSfx('clink', 0.7); this.note(`${SLOT_NAME[v.slot]} vial on the rail: ${vialLabel(v)}`, 'ok');
    this.after();
    const o = this.vobj.find((x) => x.v === v); if (o) this.st.fx.burst(o.goal.x, o.goal.y, o.goal.z, 6, 0x8ff4d8, { glow: true, speed: 0.5, size: 1.5, life: 0.4 });
  }
  private after() { this.place(); this.refresh(true); }

  // ------------------------------------------------------------------------------------------------ the console lever
  private levers() {
    this.st.pickable(this.room.console, { click: () => this.splice(), cursor: 'pointer' });
    for (let i = 0; i < 2; i++) this.st.pickable(this.room.cradle[i].holder, { click: () => this.openPick(i as 0 | 1) });
    this.st.pickable(this.room.table, { click: () => void this.implant() });
  }
  splice() {
    if (this.run) return;
    this.run = runSplice(this);
  }
  implant(beast?: number, part?: string) {
    if (this.run) return;
    this.run = openImplant(this, beast ?? this.mother ?? this.adults()[0]?.id ?? null, part);
  }
  /** a live 3D portrait of a beast (the lab7 cards' renderer), kept per beast */
  portrait(b: Beast) { const k = `${b.id}|${b.genome.seed}`; let c = this.pics.get(k); if (!c) { c = portraitOf(this.R, b, 64); this.pics.set(k, c); } return c; }
  showBanner(title: string, sub: string, bad = false, ms = 4200) {
    const B = this.banner; B.className = 'sl-banner' + (bad ? ' bad' : ''); B.replaceChildren(t16(title, 'k7-t48'), t16(sub, 'bz-sub'));
    requestAnimationFrame(() => B.classList.add('on'));
    clearTimeout((B as unknown as { _t?: number })._t); (B as unknown as { _t?: number })._t = window.setTimeout(() => B.classList.remove('on'), ms);
  }
  hideBanner() { this.banner.classList.remove('on'); }

  // ------------------------------------------------------------------------------------------------ the full table
  private console() {
    if (this.run || document.querySelector('.rg-scr')) return;
    let rg: SpliceRig | null = null;
    rg = new SpliceRig(this.g, this.R, {
      mother: this.mother ?? undefined, father: this.father ?? undefined,
      close: (after) => {
        after();
        document.body.classList.add('menu7');
        if (!rg) return;
        const m = rg.mother, f = rg.father;
        this.vials = rg.vials.map((v) => this.R.bank.vials.find((x) => x.slot === v.slot && x.sp === v.sp && (x.v ?? '') === (v.v ?? '') && (x.n ?? 0) === (v.n ?? 0) && (x.ab ?? '') === (v.ab ?? '')) ?? v);
        if (m !== this.mother) this.setParent(0, m, true);
        if (f !== this.father) this.setParent(1, f, true);
        this.vialRack(); this.refresh(true);
      },
    });
    for (const v of this.vials) rg.load(v);
  }

  // ------------------------------------------------------------------------------------------------ the screens
  private monitors() {
    const st = this.st, M = (k: string, o: ConstructorParameters<typeof Monitor>[1], x: number, y: number, z: number, yaw = 0) => (this.mon[k] = new Monitor(st, o).at(x, y, z, yaw));
    const ca = AT.cradle;
    M('as', { w: 1.35, h: 1.05, px: 150, title: 'SCAN', col: SRC_CSS.a }, ca[0].x - 2.0, 2.15, ca[0].z + 1.3, 0.35).paint = (g, W, H, t) => paintScan(g, W, H, t, this.beast(0), this.scans[0], SRC_CSS.a, this.R.now);
    M('bs', { w: 1.35, h: 1.05, px: 150, title: 'SCAN', col: SRC_CSS.b }, ca[1].x + 1.75, 2.15, ca[1].z + 1.35, -0.35).paint = (g, W, H, t) => paintScan(g, W, H, t, this.beast(1), this.scans[1], SRC_CSS.b, this.R.now);
    M('odds', { w: 2.0, h: 0.9, px: 220, title: 'ODDS', col: C.teal }, AT.rig.x, 4.38, AT.rig.z - 1.4).paint = (g, W, H, t) => paintOdds(g, W, H, t, this.fc, this.spliceProg, this.holo?.src ?? {}, C.teal);
    M('kid', { w: 1.45, h: 0.95, px: 160, title: 'KID', col: C.violet }, AT.rig.x + 2.45, 3.6, AT.rig.z - 1.1, -0.2).paint = (g, W, H, t) => paintKid(g, W, H, t, this.kidGenome, this.kidScan, this.fc, this.kidPic, C.violet);
    M('cost', { w: 1.4, h: 1.05, px: 154, title: 'RUN', col: C.green }, AT.rig.x - 2.45, 3.6, AT.rig.z - 1.1, 0.2).paint = (g, W, H, t) => paintCost(g, W, H, t, this.costData(), C.green);
    M('lin', { w: 1.7, h: 1.05, px: 187, title: 'LINEAGE', col: C.violet }, AT.nest.x + 1.6, 2.6, AT.nest.z - 1.2, -0.7).paint = (g, W, H, t) => paintLineage(g, W, H, t, this.beast(0), this.beast(1), (id) => (id === null ? null : this.R.byId(id)), (b) => this.portrait(b), this.kidPic, C.violet);
    M('grow', { w: 1.5, h: 0.95, px: 165, title: 'GROW', col: C.teal }, AT.incubator.x - 1.75, 2.35, AT.incubator.z + 0.9, -0.45).paint = (g, W, H, t) => paintGrow(g, W, H, t, this.growK, this.kidGenome, C.teal);
    M('seq', { w: 1.5, h: 1.0, px: 165, title: 'SEQ', col: C.teal }, AT.sequencer.x, 3.0, AT.sequencer.z + 0.9).paint = (g, W, H, t) => paintSeq(g, W, H, t, this.R.bank.queue.map((q) => ({ label: SLOT_NAME[q.slot], k: Math.min(1, q.t / 40) })), this.R.bank.samples.length, this.R.bank.vials, C.teal);
    let d = 0.3;
    for (const m of Object.values(this.mon)) { m.show(d); d += 0.12; }
  }
  costData() {
    const R = this.R, bp = R.penRooms().find((r) => R.typeOf(r) === 'breeding_pen') ?? null;
    return { vials: this.vials, slots: R.rigSlots(), odds: spliceOdds(R.spliceOpts(this.vials)), pen: !!bp, booked: this.booked, err: this.err, gest: AGE.gestation * (1 + (bp ? R.effect(bp, 'gestation') : 0)), feed: 2 };
  }
  /** recompute the forecast and the likeliest litter when the pair or the vials change */
  refresh(force = false) {
    const A = this.beast(0), B = this.beast(1);
    const sig = JSON.stringify([this.mother, this.father, this.vials.map((v) => [v.slot, v.sp, v.v, v.n, v.ab])]);
    if (!force && sig === this.sig) return;
    const changed = sig !== this.sig; this.sig = sig;
    if (changed) { this.booked = null; this.err = null; }
    this.fc = A && B ? forecast(A.genome, B.genome, { ...this.R.spliceOpts(this.vials), vials: this.vials }) : null;
    const kg = this.fc && A && B ? likely(this.fc.slots, A.genome.seed ^ B.genome.seed) : null;
    if (changed || !this.kidScan) {
      this.kidGenome = kg; this.kidScan = null; this.kidPic = kg ? portrait(designOf(kg), `kid|${kg.seed}|${sig}`, 64) : null; this.holo?.invalidate();
      if (kg) { try { const kb = new Beast3D(designOf(kg), { fit: 1.4 }); const geo = kb.geometry(); if (geo) this.kidScan = new Scan(geo); kb.dispose(); } catch { /* no sculpt */ } }
    }
    for (const m of Object.values(this.mon)) m.redraw();
    const n = this.vials.length;
    if (!A || !B) this.note('Click a cradle to clamp a parent in it', 'err');
    else if (!this.say.textContent || changed) this.note(`${A.name} x ${B.name}${n ? ` · ${n} vial${n > 1 ? 's' : ''} on the rail` : ' · drag vials onto the rail'} · pull the lever`);
  }

  // ------------------------------------------------------------------------------------------------ the frame
  private frame(dt: number) {
    this.room.update(dt);
    for (const b of this.parents) b?.update(dt);
    this.kid?.update(dt);
    if (this.station !== this.lastSt) { this.lastSt = this.station; this.lightKeys(); this.stepsEl.style.display = this.station === 'implant' ? 'none' : ''; }
    this.holo?.update(dt);
    for (const [k, m] of Object.entries(this.mon)) {
      const h = !!HIDE[this.station]?.includes(k);
      if (h !== this.hid.has(k)) { if (h) { m.hide(); this.hid.add(k); } else { m.show(0); this.hid.delete(k); } }
      m.update(dt);
    }
    // vials ease to their spots (a little swing on the rail)
    for (const o of this.vobj) { o.pos.lerp(o.goal, Math.min(1, dt * 10)); o.m.position.copy(o.pos); o.m.rotation.z = (o.goal.x - o.pos.x) * 3; o.m.scale.setScalar(THREE.MathUtils.lerp(o.m.scale.x, this.loadedIndex(o.v) >= 0 ? 1.8 : 1.2, Math.min(1, dt * 8))); }
    // the plates over the cradles
    for (let i = 0; i < 2; i++) {
      const P = this.plates[i], b = this.beast(i as 0 | 1), p = this.st.toScreen(V3(AT.cradle[i].x, 2.15, AT.cradle[i].z));
      P.style.display = p && this.station !== 'incubate' && this.station !== 'birth' && this.station !== 'implant' ? 'block' : 'none';
      if (p) { P.style.left = `${p[0]}px`; P.style.top = `${p[1]}px`; }
      const want = `${i}|${b?.id}|${b?.name}`;
      if (P.dataset.k !== want) {
        P.dataset.k = want; P.style.setProperty('--c', i ? SRC_CSS.b : SRC_CSS.a);
        const pic = b ? this.portrait(b) : pxCanvas(pxKey('machine:breeder')!, 32);
        P.replaceChildren(...(pic ? [pic] : []), Object.assign(document.createElement('span'), { className: 'n', textContent: b ? b.name.toUpperCase() : '?' }));
      }
    }
    this.sigT += dt;
    if (this.sigT > 0.5) { this.sigT = 0; this.refresh(false); }
    if (this.run && !this.run.update(dt)) { const r = this.run; this.run = null; r.dispose?.(); this.lever.setDisabled(false); }
  }
  close() {
    if (this.st.closed) return;
    removeEventListener('keydown', this.onKey, true);
    SpliceLab.current = null;
    this.run?.dispose?.(); this.run = null;
    for (const b of this.parents) b?.dispose(); this.kid?.dispose();
    for (const r of this.room.ropes) r.dispose();
    this.hud.remove(); this.tip.remove(); document.body.classList.remove('menu7', 'sl-open');
    uiSfx('swishOut', 0.5);
    if (this.engine.screen === this.st) this.engine.pop(); else this.st.dispose();
    this.g.emit('screen-close', { id: 'lab' });
    this.o.close?.(() => undefined);
  }
}

/** open the Splice Lab over the running game (null without a ranch or an engine) */
export function openLab(game: Game, o: LabOpts = {}): SpliceLab | null {
  if (SpliceLab.current) return SpliceLab.current;
  const R = (game as unknown as { beasts?: Ranch }).beasts ?? null;
  const engine = ((game as unknown as { engine?: Engine }).engine ?? (window as unknown as { __engine?: Engine }).__engine) as Engine | undefined;
  if (!R || !engine) return null;
  return new SpliceLab(game, R, engine, o);
}
