// SHIP TYCOON v8 · the management UI over the cutaway, in the HUD's frame language (frame8 housings: machined plates,
// bolts, wells, lamps; Alagard 16 / 32; 3D-rendered icons; recorded CC0 sounds). References: Fallout Shelter's room
// cards and drag-to-assign, Two Point's room panels, Space Haven's power bars, ONI's resource strip with rates,
// FTL's ship view.
//   TOP BAR      the ship's name and clock, every stock with its rate per minute (air, food, data, parts, power bars,
//                morale, crew), the time keys (pause 1x 2x 3x: SPACE 1 2 3), BACK DOWN when over the planet
//   OBJECTIVE    the next deck to open (the tutorial curve) with what it needs, have / need
//   ALERTS       fires, breaches, faults (ANSWER sends someone) and the warnings from the numbers
//   CREW ROSTER  the eight with faces rendered from their rigs, where they are and what they do; drag a face onto a
//                room (in the cutaway or the card's posts) to post them there; click for their card
//   CARD         the selected deck (a live camera shot, output with units, power, condition, crew posts, module bays,
//                upgrade, the room's functions) or, sealed, what opening it needs; or the selected crew member
//   DECK BAR     every section with its lamp (open, sealed, working, alarm)
//   PINS         plates over the cutaway for sealed decks, jobs and alarms
import type { ShipHub } from '../hub';
import type { RoomId } from '../layout';
import { ROOMS } from '../layout';
import { SEC, SEC_IDS, RES, MOD, BAY_MODS, ALERT, LEVEL_K, type SecId, type ResK, type ModId, type Cost } from './data';
import { Tycoon, costOk, costText } from './state';
import { Looks, secTop } from './looks';
import { roomShot, crewFace, setFaceZoom } from './shots';
import { CREW_IDS, type CrewId } from '../../crew/roster';
import { crew } from '../../crew/index';
import { crewState } from '../../crew/state';
import { CREW_SKILLS, TRAIT, SKILL_NAME, SKILL_SHORT, TRAPPED_IN, type Skill } from '../../crew/skills';
import { frame8, deltaArrow, setArrow, installFrame8CSS, type Frame8 } from '../../../ui/hud7/frame8';
import { hudIcon } from '../../../ui/hud7/icons3d';
/** the UI's zoom: icons are rendered at their size x zoom so they stay sharp at 1920 and 2560 */
let UZ = 1;
const ic = (name: string, css: number, state = '', cls = '') => { const c = hudIcon(name, Math.round(css * UZ), state, cls); c.style.width = c.style.height = css + 'px'; return c; };
import { pkey, section, para, status, bindTip, hideTip, showTip, type PKey, type Status, type TipContent } from '../../../ui/kit/panel';
import { installKitStyle } from '../../../ui/kit/style';
import { setMxRes, mxRes } from '../../../ui/kit/machine';
import { uiSfx } from '../../../ui/kit/sound';
import { Counter, pop, shake, squash, floatUp, burst, tween, ease } from '../../../ui/kit/juice';
import { P } from '../../../ui/kit/px';
import * as THREE from 'three';

type Sel = { k: 'sec'; id: SecId } | { k: 'crew'; id: CrewId } | null;
const ICON_SEC: Record<SecId, string> = { bridge: 'globe', lab: 'flask', medbay: 'cross', core: 'core', quarters: 'bunk', workshop: 'wrench', mess: 'meal', cargo: 'crate', engineering: 'gear', corridor: 'switch' };
const RES_ICON: Record<ResK, [string, string]> = { o2: ['o2', '9|ok'], food: ['meal', ''], data: ['flask', ''], parts: ['gear', ''] };
const fmt = (n: number, d = 1) => (Math.abs(n) >= 10 || d === 0 ? Math.round(n).toString() : n.toFixed(d));
const sgn = (n: number, d = 1) => (n > 0.04 ? '+' : n < -0.04 ? '-' : '') + fmt(Math.abs(n), d);
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement | null, text?: string) => { const e = document.createElement(tag); e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };
const BAR_H = 60, ROSTER_W = 236, CARD_W = 364, M = 8;

export class TycoonUI {
  readonly root: HTMLDivElement;
  z = 1;
  private bar: HTMLDivElement; private barF: Frame8 | null = null;
  private tiles = new Map<string, { el: HTMLDivElement; c: Counter | null; v: HTMLSpanElement; r: HTMLSpanElement; a: HTMLImageElement; ic: HTMLCanvasElement }>();
  private clock: HTMLSpanElement; private sub: HTMLSpanElement;
  private keys: { k: number; b: PKey }[] = [];
  private roster: HTMLDivElement; private rosterF: Frame8 | null = null; private rows = new Map<CrewId, { el: HTMLDivElement; face: HTMLCanvasElement; st: HTMLSpanElement; lamp: HTMLElement; key: string }>();
  private card: HTMLDivElement; private cardF: Frame8 | null = null; private cardO = { tone: 'gun' as const, plate: 'DECK', lamps: ['green', 'amber', 'red'] as ('green' | 'amber' | 'red')[], seed: 59, glands: 1 }; private cardBody: HTMLDivElement; private cardKey = ''; private cardLive: (() => void)[] = [];
  private shot: HTMLCanvasElement | null = null; private shotT = 0;
  private deck: HTMLDivElement; private deckF: Frame8 | null = null; private dk = new Map<SecId, { el: HTMLDivElement; lamp: HTMLElement }>();
  private obj: HTMLDivElement; private objIn: HTMLDivElement; private objF: Frame8 | null = null; private objKey = '';
  private notes: HTMLDivElement;
  private alerts: HTMLDivElement; private alertKey = ''; private alertF: Frame8[] = [];
  private pins = new Map<string, { el: HTMLElement; at: THREE.Vector3; bar: HTMLElement | null; f: Frame8 | null; key: string }>();
  private pinLayer: HTMLDivElement;
  sel: Sel = null;
  private prevRes = 1;
  private buildOpen = false;
  private shown = false;
  private acc = 0; private t = 0;
  private drag: { id: CrewId; ghost: HTMLCanvasElement; x: number; y: number; on: boolean; over: SecId | null; from: HTMLElement } | null = null;
  private off: (() => void)[] = [];
  private v = new THREE.Vector3();
  constructor(readonly hub: ShipHub, readonly ty: Tycoon, readonly looks: Looks) {
    installKitStyle(); installFrame8CSS(); css();
    UZ = Math.max(1, Math.min(2, Math.floor(Math.min(innerWidth / 1280, innerHeight / 720) * 4) / 4)); setFaceZoom(UZ);
    // the kit draws keys and housings at the resolution set when they are made: set it before any are (and give the
    // previous one back on the way out, like the other zoomed screens)
    this.prevRes = mxRes();
    setMxRes(Math.max(1, (devicePixelRatio || 1) * UZ));
    this.root = el('div', 'ty8', hub.chrome.root);
    this.pinLayer = el('div', 'ty8-pins', this.root);
    // ---- the top bar
    this.bar = el('div', 'ty8-bar pe', this.root);
    const nm = el('div', 'ty8-name', this.bar);
    el('span', 'k7-t32 ty8-ship', nm, 'MERIDIAN');
    const sl = el('div', 'ty8-subl', nm);
    this.clock = el('span', 'k8-val', sl, 'DAY 1 09:00'); this.sub = el('span', 'k8-cap', sl, '');
    const tl = el('div', 'ty8-tiles', this.bar);
    const tile = (k: string, label: string, icon: string, state: string, unit: string, counter: boolean) => {
      const t = el('div', 'ty8-tile', tl); t.dataset.w8 = 'well';
      const tic = ic(icon, 26, state, 'ty8-tic');
      const lab = el('span', 'k8-label ty8-tl', null, label);
      const a = deltaArrow(0); a.classList.add('ty8-ta');
      const vw = el('span', 'ty8-tv');
      const c = counter ? new Counter(vw, { size: 16, sound: false }) : null;
      const v = el('span', 'k8-val', counter ? null : vw);
      el('span', 'k8-unit', vw, unit);
      const r = el('span', 'k8-cap ty8-tr', null, '');
      t.append(tic, lab, a, vw, r);
      this.tiles.set(k, { el: t, c, v, r, a, ic: tic });
      bindTip(t, () => this.tileTip(k));
    };
    tile('o2', 'AIR', 'o2', '9|ok', '%', true); tile('food', 'FOOD', 'meal', '', '', true); tile('data', 'DATA', 'flask', '', '', true); tile('parts', 'PARTS', 'gear', '', '', true);
    tile('power', 'POWER', 'battery', '4|ok|false', '', false); tile('morale', 'MORALE', 'heart', '', '%', true); tile('crew', 'CREW', 'worker', '', '', false);
    const kk = el('div', 'ty8-keys', this.bar);
    const KD: [string, string][] = [['PAUSE', 'SPACE'], ['NORMAL SPEED', '1'], ['FAST', '2'], ['FASTEST', '3']];
    (['pause', 'x1', 'x2', 'x3'] as const).forEach((n, i) => {
      const b = pkey('', () => this.speed(i), { w: 40, h: 30, tone: 'cream', lamp: 'amber', sound: 'switch', icon: ic(n, 22, '', 'ty8-kic') });
      bindTip(b, () => ({ title: KD[i][0], desc: i === 0 ? 'Stop the ship\'s clock. Orders still go through.' : `Run the ship at ${i}x. The settlement below shares the speed.`, hint: [[KD[i][1], i === 0 ? 'pause / resume' : 'this speed']] }));
      kk.append(b); this.keys.push({ k: i, b });
    });
    if (hub.fromPlanet) {
      const dn = pkey('BACK DOWN', () => { uiSfx('confirm', 0.5); hub.engine.pop(); }, { h: 30, tone: 'yellow', lamp: 'green', sound: 'confirm' });
      bindTip(dn, () => ({ title: 'BACK DOWN', desc: 'Back to the settlement. The ship keeps running while you are away.', hint: [['ESC', 'from the whole ship']] }));
      kk.append(dn);
    }
    // ---- the roster
    this.roster = el('div', 'ty8-roster pe', this.root);
    const rl = el('div', 'ty8-rows', this.roster);
    for (const id of CREW_IDS) this.makeRow(id, rl);
    // ---- the card, the deck bar, the objective, the alerts
    this.card = el('div', 'ty8-card pe', this.root);
    this.cardBody = el('div', 'ty8-cb', this.card);
    const x = pkey('', () => { uiSfx('back', 0.5); this.select(null); if (hub.mode === 'room') void hub.overview(); }, { w: 30, h: 26, tone: 'red', lamp: false, sound: 'back', icon: ic('close', 18) });
    x.classList.add('ty8-x'); this.card.append(x); bindTip(x, () => ({ title: 'CLOSE', hint: [['ESC', 'close'], ['RIGHT CLICK', 'back']] }));
    this.deck = el('div', 'ty8-deck pe', this.root);
    for (const id of SEC_IDS.slice().sort((a, b) => SEC[a].order - SEC[b].order)) {
      const k = el('div', 'ty8-dk', this.deck); k.dataset.w8 = 'well';
      k.append(ic(ICON_SEC[id], 28, '', 'ty8-dki'));
      el('span', 'k8-cap ty8-dkn', k, SEC[id].short);
      const lamp = el('i', 'ty8-lamp', k);
      k.addEventListener('pointerenter', () => { uiSfx('hover', 0.3); if (id !== 'corridor') hub.hoverRoom(id as RoomId); });
      k.addEventListener('pointerleave', () => hub.hoverRoom(null));
      k.addEventListener('click', () => { uiSfx('click', 0.5); squash(k, 0.5); this.focusSec(id); });
      bindTip(k, () => this.secTip(id));
      this.dk.set(id, { el: k, lamp });
    }
    this.obj = el('div', 'ty8-obj pe', this.root);
    this.objIn = el('div', 'ty8-oin', this.obj);
    this.obj.addEventListener('click', () => { const o = this.ty.objective(); if (o.sec) { uiSfx('click', 0.5); this.focusSec(o.sec); } });
    this.alerts = el('div', 'ty8-alerts', this.root);
    this.notes = el('div', 'ty8-notes', this.root);
    // ---- wiring
    this.off.push(ty.on('change', () => { this.cardKey = ''; this.objKey = ''; }));
    this.off.push(ty.on('open', (id) => this.opened(id as SecId)));
    this.off.push(ty.on('jobdone', (j) => this.jobDone(j as { kind: string; sec: SecId; mod?: ModId; crew: CrewId | null })));
    this.off.push(ty.on('refuse', (why) => { uiSfx('error', 0.5); if (this.card.style.display !== 'none') shake(this.card, 3); this.note(String(why), 'warn', 2400); }));
    this.off.push(ty.on('alert', (d) => this.alertEv(d as { add?: { k: string; sec: SecId }; gone?: { k: string; sec: SecId }; burned?: boolean })));
    this.off.push(hub.onRoomOpen((id) => this.select({ k: 'sec', id })));
    const rs = () => this.layout(); addEventListener('resize', rs); this.off.push(() => removeEventListener('resize', rs));
    this.layout();
    requestAnimationFrame(() => {
      this.barF = frame8(this.bar, { tone: 'gun', seed: 41, glands: 2, stencil: 'UNAA RV-07 SHIP SYSTEMS', rivets: true });
      this.rosterF = frame8(this.roster, { tone: 'gun', plate: 'CREW', lamps: ['green', 'amber'], seed: 43 });
      this.deckF = frame8(this.deck, { tone: 'gun', seed: 47, stencil: 'WHEEL ZOOM  DRAG PAN  RMB BACK' });
      this.objF = frame8(this.obj, { tone: 'steel', seed: 53, plate: 'NEXT', plateGround: 'yellow' });
      this.cardF = frame8(this.card, this.cardO);
      this.visible(this.shown);
    });
    this.visible(false);
  }

  // ================================================================ layout
  /** the UI scales with the window like the title (1280 x 720 = 1, 1920 x 1080 = 1.5, 2560 x 1440 = 2) */
  layout() {
    const z = Math.max(1, Math.min(2, Math.floor(Math.min(innerWidth / 1280, innerHeight / 720) * 4) / 4));
    if (z !== this.z) { this.z = z; this.root.style.zoom = String(z); }
    setFaceZoom(z); UZ = z;
    setMxRes(Math.max(1, (devicePixelRatio || 1) * z));
    const W = innerWidth / z, H = innerHeight / z;
    const cardOn = !!this.sel;
    Object.assign(this.bar.style, { left: M + 'px', right: M + 'px', top: M + 'px', height: BAR_H + 'px' });
    const top = M + BAR_H + 10;
    Object.assign(this.roster.style, { left: M + 'px', top: top + 'px', width: ROSTER_W + 'px' });
    Object.assign(this.card.style, { right: M + 'px', top: top + 'px', width: CARD_W + 'px', height: Math.round(H - top - M) + 'px', display: cardOn ? '' : 'none' });
    const l = M + ROSTER_W + 12, r = cardOn ? W - M - CARD_W - 12 : W - M;
    const mid = (l + r) / 2;
    this.deck.style.left = Math.round(mid - this.deck.offsetWidth / 2) + 'px'; this.deck.style.bottom = M + 'px';
    const ow = Math.min(460, r - l - 8); this.obj.style.width = ow + 'px'; this.obj.style.left = Math.round(mid - ow / 2) + 'px'; this.obj.style.top = top + 'px';
    const ar = cardOn ? M + CARD_W + 12 : M, aw = Math.min(300, Math.max(220, (r - l) * 0.34));
    this.alerts.style.right = ar + 'px'; this.alerts.style.width = aw + 'px'; this.alerts.style.top = top + 'px';
    this.notes.style.left = Math.round(mid - ow / 2) + 'px'; this.notes.style.width = ow + 'px'; this.notes.style.top = top + this.obj.offsetHeight + 8 + 'px';
    if (ow < 330 + aw) { this.obj.style.left = l + 4 + 'px'; this.obj.style.width = Math.max(240, r - l - aw - 20) + 'px'; this.notes.style.left = this.obj.style.left; this.notes.style.width = this.obj.style.width; }
    const on = this.shown;
    this.hub.insets = on ? { l: l * z, r: (W - r) * z, t: (top + (this.obj.style.display === 'none' ? 0 : this.obj.offsetHeight * 0.6)) * z, b: (this.deck.offsetHeight + M + 4) * z } : { l: 0, r: 0, t: 0, b: 0 };
  }
  visible(on: boolean) {
    this.shown = on; this.hub.chrome.root.classList.toggle('ty8-vis', on);
    this.root.style.display = on ? '' : 'none';
    if (!on) { hideTip(); this.hub.insets = { l: 0, r: 0, t: 0, b: 0 }; setMxRes(this.prevRes); }
    else { this.layout(); for (const f of [this.barF, this.rosterF, this.deckF, this.objF, this.cardF]) f?.repaint(); }
  }

  // ================================================================ selection and the card
  select(s: Sel) {
    const same = JSON.stringify(s) === JSON.stringify(this.sel);
    this.sel = s; this.buildOpen = false; this.cardKey = ''; this.shotT = 99;
    for (const [id, r] of this.rows) r.el.classList.toggle('on', s?.k === 'crew' && s.id === id);
    for (const [id, d] of this.dk) d.el.classList.toggle('on', s?.k === 'sec' && s.id === id);
    this.layout();
    if (s && !same) {
      uiSfx('swishIn', 0.4);
      void tween(260, (k) => { this.card.style.transform = `translateX(${Math.round((1 - k) * 60)}px)`; this.card.style.opacity = String(k); }, ease.outBack).then(() => { this.card.style.transform = ''; this.card.style.opacity = ''; });
    }
    this.paintCard();
  }
  /** select a section: a room flies the camera in; the corridor is shown from the whole ship */
  focusSec(id: SecId) {
    if (id === 'corridor') { if (this.hub.mode === 'room') void this.hub.overview(); this.select({ k: 'sec', id }); return; }
    void this.hub.open(id as RoomId);
  }
  private paintCard() {
    const s = this.sel; if (!s) return;
    const key = JSON.stringify(s) + '|' + this.buildOpen + '|' + this.cardState();
    if (key === this.cardKey) { for (const f of this.cardLive) f(); return; }
    this.cardKey = key; this.cardLive = [];
    const b = this.cardBody; b.replaceChildren(); this.shot = null;
    if (s.k === 'sec') this.secCard(s.id, b); else this.crewCard(s.id, b);
    this.cardF?.repaint();
  }
  /** what changes the card's layout (values that only change text are refreshed live) */
  private cardState() {
    const s = this.sel; if (!s) return '';
    if (s.k === 'crew') { const c = s.id; return [this.ty.crewState(c), this.ty.s.assign[c] ?? '', this.ty.jobOf(c)?.id ?? ''].join(','); }
    const st = this.ty.sec(s.id), j = this.ty.jobsAt(s.id).map((x) => x.kind + x.id).join(','), a = this.ty.alertsAt(s.id).map((x) => x.k + x.job).join(',');
    return [st.open, st.lvl, st.mods.join('.'), st.on, st.salvaged, this.ty.posted(s.id).join('.'), j, a, this.ty.sealed(s.id)].join('|');
  }
  /** the card's nameplate carries the title (the housing reprints it); a line under it says the rest */
  private head(b: HTMLElement, title: string, left: string, right: string) { this.cardO.plate = title; const h = el('div', 'ty8-ch', b); el('span', 'k8-label ty8-cht', h, left); el('span', 'k8-cap', h, right); }
  private secCard(id: SecId, b: HTMLElement) {
    const ty = this.ty, d = SEC[id], st = ty.sec(id), sealed = !st.open;
    this.head(b, d.name, sealed ? 'SEALED' : `LEVEL ${st.lvl} OF 3`, `DECK ${id === 'corridor' ? '00' : ROOMS[id as RoomId].code}`);
    // the live camera shot of the deck
    const well = el('div', 'ty8-shot', b);
    this.shot = el('canvas', 'ty8-shotc', well);
    const ov = el('div', 'ty8-shoto', well);
    el('span', 'k8-cap', ov, `CAM ${id === 'corridor' ? '00' : ROOMS[id as RoomId].code} ${sealed ? 'NO SIGNAL' : 'LIVE'}`);
    const lv = el('span', 'ty8-lv', ov); for (let i = 0; i < 3; i++) el('i', i < (sealed ? 0 : st.lvl) ? 'on' : '', lv);
    if (sealed) el('div', 'ty8-haz', well);
    this.shotT = 99;
    if (sealed) { this.sealedBody(id, b); return; }
    // status line
    const out = ty.secOut(id);
    const job = ty.jobsAt(id)[0], al = ty.alertsAt(id)[0];
    const s = status('', 'ok'); b.append(s.el);
    const paintS = () => {
      const o = ty.secOut(id), j = ty.jobsAt(id)[0], a = ty.alertsAt(id)[0];
      if (a) s.set(`${ALERT[a.k].name}! ${a.job ? 'Someone is on it.' : ALERT[a.k].desc}`, 'bad');
      else if (j) s.set(`${j.crew ? crew.member(j.crew).short : 'Crew'}: ${jobWord(j.kind, j.mod)} ${Math.round((j.t / j.dur) * 100)}%${j.arrived ? '' : ' (on the way)'}`, 'busy');
      else if (!st.on) s.set('Switched off: it draws nothing and makes nothing.', 'warn');
      else if (o?.why.length) s.set(o.why.join(', ') + '.', 'warn');
      else s.set(o && d.skill && !o.posts.length ? 'Online, nobody posted: automation alone (35%).' : 'Online.', 'ok');
    };
    paintS(); this.cardLive.push(paintS);
    void job; void al;
    if (this.buildOpen) { this.buildList(id, b); return; }
    // output with units
    if (d.out && Object.keys(d.out).length || st.mods.length) {
      b.append(section('OUTPUT', `x${LEVEL_K[st.lvl - 1].toFixed(1)} LEVEL`));
      const keys = (['data', 'parts', 'o2', 'food', 'morale', 'power'] as const).filter((k) => (d.out[k] ?? 0) > 0 || st.mods.some((m) => (MOD[m].add?.[k] ?? 0) > 0) || (id === 'engineering' && k === 'power'));
      for (const k of keys) {
        const row = el('div', 'ty8-out', b);
        row.append(ic(k === 'power' ? 'battery' : k === 'morale' ? 'heart' : RES_ICON[k][0], 22, k === 'power' ? '4|ok|false' : k === 'o2' ? '9|ok' : '', 'ty8-oi'));
        el('span', 'k8-label', row, RES[k].name);
        el('i', 'ty8-lead', row);
        const v = el('span', 'k8-val ty8-ov', row);
        const paint = () => { const o = ty.secOut(id)?.out[k] ?? 0; v.textContent = k === 'power' ? `+${Math.round(o)} BARS` : `${sgn(o)}${k === 'o2' || k === 'morale' ? '%' : ''} /MIN`; v.classList.toggle('k8-good', o > 0.05); };
        paint(); this.cardLive.push(paint);
      }
    }
    // power and condition
    const pw = el('div', 'ty8-sys', b);
    el('span', 'k8-label', pw, 'POWER');
    const bars = el('span', 'ty8-bars', pw);
    const pv = el('span', 'k8-cap', pw);
    const paintP = () => {
      const o = ty.secOut(id), dr = o?.draw ?? 0, k = o?.pk ?? 0;
      bars.replaceChildren(); for (let i = 0; i < Math.max(1, dr); i++) el('i', dr === 0 ? 'none' : i < Math.round(dr * k) ? 'on' : 'short', bars);
      pv.textContent = id === 'engineering' ? 'MAKES POWER' : !st.on ? 'OFF' : dr === 0 ? 'NO DRAW' : k < 1 ? `${Math.round(k * 100)}% SUPPLIED` : `${dr} BAR${dr > 1 ? 'S' : ''}`;
    };
    paintP(); this.cardLive.push(paintP);
    if (id !== 'engineering' && id !== 'lab') {
      const tg = pkey(st.on ? 'CUT' : 'POWER ON', () => { this.ty.toggle(id); uiSfx('switch', 0.6); }, { h: 24, tone: st.on ? 'cream' : 'yellow', lamp: st.on ? 'green' : 'red', sound: 'switch' });
      bindTip(tg, () => ({ title: st.on ? 'CUT ITS POWER' : 'POWER IT ON', desc: 'Route the reactor\'s bars: a room switched off draws nothing and makes nothing. Free bars for a deck you want to open.' }));
      pw.append(tg);
    }
    const cn = el('div', 'ty8-sys', b);
    el('span', 'k8-label', cn, 'CONDITION');
    const cb = el('span', 'ty8-cbar', cn); const cbi = el('i', '', cb);
    const cv = el('span', 'k8-val', cn);
    const fix = pkey('FIX', () => { if (!this.ty.maintain(id)) uiSfx('confirm', 0.5); }, { h: 24, tone: 'cream', lamp: 'amber', sound: 'click' });
    cn.append(fix);
    bindTip(fix, () => ({ title: 'FIX IT UP', desc: 'Send someone to service the room back to 100%. Worn rooms (under 50%) run slower; posted crew slow the wear.', rows: [['Cost', `${this.ty.maintainCost(id)}`, 'parts']] }));
    const paintC = () => { const c = st.cond; cbi.style.width = c + '%'; cb.dataset.k = c < 35 ? 'bad' : c < 60 ? 'warn' : 'ok'; cv.textContent = Math.round(c) + '%'; fix.setDisabled(c > 90 || this.ty.jobsAt(id).some((j) => j.kind === 'maintain')); };
    paintC(); this.cardLive.push(paintC);
    // crew posts
    const nPosts = ty.posts(id);
    if (nPosts > 0) {
      const posted = ty.posted(id);
      b.append(section('CREW', `${posted.length} / ${nPosts} POSTS`));
      const row = el('div', 'ty8-posts', b);
      for (let i = 0; i < nPosts; i++) {
        const c = posted[i];
        const p = el('div', 'ty8-post ty8-well' + (c ? ' full' : ''), row); p.dataset.post = id;
        if (c) {
          p.append(crewFace(this.hub.engine.renderer, c, 40));
          const sk = d.skill ? CREW_SKILLS[c].skills[d.skill] : 0;
          el('span', 'k8-cap ty8-pk', p, `${d.skill ? SKILL_SHORT[d.skill] : ''} ${sk}`);
          p.addEventListener('pointerdown', (e) => this.dragStart(c, e, p));
          bindTip(p, () => ({ title: crew.member(c).name, sub: crew.member(c).job, desc: `Posted here. ${d.skill ? SKILL_NAME[d.skill] + ' ' + sk + '/5.' : ''} Drag them off to take them off the post, or onto another room.`, hint: [['DRAG', 'move'], ['CLICK', 'their card']] }));
          p.addEventListener('click', () => { if (!this.drag?.on) this.select({ k: 'crew', id: c }); });
        } else {
          el('span', 'k8-cap ty8-pe', p, '+');
          bindTip(p, () => ({ title: 'EMPTY POST', desc: `Drag a crew member here from the roster. ${d.skill ? `They work in ${SKILL_NAME[d.skill]}: the higher their skill, the more the room makes.` : ''}` }));
        }
      }
      const auto = pkey('BEST CREW', () => this.autoPost(id), { h: 24, tone: 'cream', lamp: 'green', sound: 'click' });
      bindTip(auto, () => ({ title: 'POST THE BEST', desc: `Fill the empty posts with the free crew best at ${d.skill ? SKILL_NAME[d.skill] : 'this'}.` }));
      row.append(auto);
    }
    // module bays / the build list
    const nb = ty.bays(id);
    if (nb > 0 && BAY_MODS[id].length) {
      {
        b.append(section('MODULE BAYS', `${st.mods.length} / ${nb}`));
        const row = el('div', 'ty8-bays', b);
        const building = ty.jobsAt(id).filter((j) => j.kind === 'build');
        for (let i = 0; i < nb; i++) {
          const m = st.mods[i] ?? building[i - st.mods.length]?.mod;
          const bay = el('div', 'ty8-bay ty8-well' + (m ? ' full' : ''), row);
          if (m) {
            bay.append(ic(MOD[m].icon, 34, '', 'ty8-bi'));
            if (!st.mods.includes(m)) bay.classList.add('busy');
            bindTip(bay, () => ({ title: MOD[m].name, desc: MOD[m].desc, rows: modRows(m), status: st.mods.includes(m) ? ['Fitted and running', 'ok'] : ['Being fitted', 'busy'] }));
          } else {
            el('span', 'k8-cap ty8-pe', bay, '+');
            bay.addEventListener('click', () => { uiSfx('open', 0.5); this.buildOpen = true; this.cardKey = ''; this.paintCard(); });
            bindTip(bay, () => ({ title: 'EMPTY BAY', desc: 'Click to build a module into it.' }));
          }
        }
        if (st.mods.length + building.length < nb) { const bk = pkey('BUILD', () => { this.buildOpen = true; this.cardKey = ''; this.paintCard(); }, { h: 24, tone: 'yellow', lamp: 'amber', sound: 'open', icon: ic('wrench', 18) }); row.append(bk); }
      }
    }
    // upgrade and the room's own functions
    const foot = el('div', 'ty8-foot', b);
    if (id !== 'corridor') {
      const q = ty.upReqs(id);
      if (st.lvl < 3 && q.cost) {
        const up = pkey(`LEVEL ${st.lvl + 1}`, () => { if (!this.ty.upgrade(id)) { uiSfx('confirm', 0.6); pop(up, 0.8); } }, { h: 30, tone: 'yellow', lamp: q.ok ? 'green' : 'red', sound: 'confirm', icon: ic('wrench', 18) });
        up.setDisabled(ty.jobsAt(id).some((j) => j.kind === 'upgrade'));
        foot.append(up, costChips(q.cost, ty));
        bindTip(up, () => { const u = ty.upReqs(id); return { title: `UPGRADE TO LEVEL ${st.lvl + 1}`, desc: `x${LEVEL_K[st.lvl].toFixed(1)} output, ${SEC[id].posts[st.lvl]} crew posts, ${SEC[id].bays[st.lvl]} module bays, ${SEC[id].draw[st.lvl]} power bars. New hardware on the walls.`, rows: u.lines.map((l) => [l.ok ? 'HAVE' : 'NEED', l.text] as [string, string]), status: u.ok ? ['Ready', 'ok'] : ['Not yet', 'warn'] }; });
      } else if (st.lvl >= 3) el('span', 'k8-cap', foot, 'TOP LEVEL');
    }
    const acts = id === 'corridor' ? [] : this.hub.getActions(id as RoomId);
    if (acts.length) {
      const fr = foot;
      for (const a of acts) {
        const why = a.disabled?.();
        const k = pkey(a.label, () => { if (a.disabled?.()) { uiSfx('error', 0.4); return; } a.run(); }, { h: 28, tone: a.primary ? 'yellow' : 'cream', lamp: a.primary ? 'green' : 'amber', sound: 'confirm' });
        if (why) k.setDisabled(true);
        bindTip(k, () => ({ title: a.label, desc: why ? String(why) : a.primary ? 'This room\'s functions.' : '', hint: a.key ? [[a.key, a.label.toLowerCase()]] : undefined }));
        fr.append(k);
      }
    }
    void out;
  }
  private sealedBody(id: SecId, b: HTMLElement) {
    const ty = this.ty, d = SEC[id], st = ty.sec(id);
    const job = ty.jobsAt(id).find((j) => j.kind === 'repair'), salv = ty.jobsAt(id).find((j) => j.kind === 'salvage');
    const s = status('', 'warn'); b.append(s.el);
    const paintS = () => { const j = ty.jobsAt(id).find((x) => x.kind === 'repair' || x.kind === 'salvage'); if (j) s.set(`${j.crew ? crew.member(j.crew).short : 'Crew'}: ${jobWord(j.kind)} ${Math.round((j.t / j.dur) * 100)}%${j.arrived ? '' : ' (on the way)'}`, 'busy'); else s.set(`Sealed in the lockdown. Opening it: ${d.opens}`, 'warn'); };
    paintS(); this.cardLive.push(paintS);
    if (job || salv) { const pb = el('div', 'ty8-prog', b); const i = el('i', '', pb); const pj = () => { const j = ty.jobsAt(id).find((x) => x.kind === 'repair' || x.kind === 'salvage'); i.style.width = (j ? (j.t / j.dur) * 100 : 100) + '%'; }; pj(); this.cardLive.push(pj); }
    b.append(section('TO OPEN IT'));
    const lines = el('div', 'ty8-reqs', b);
    const paintR = () => {
      lines.replaceChildren();
      for (const l of ty.reqs(id).lines) {
        const r = el('div', 'ty8-req' + (l.ok ? ' ok' : ''), lines);
        const nm = l.k === 'parts' ? 'gear' : l.k === 'data' ? 'flask' : l.k === 'power' ? 'battery' : l.k === 'crew' ? 'worker' : 'lock';
        r.append(ic(nm, 20, l.k === 'power' ? '4|ok|false' : '', 'ty8-ri'));
        el('span', 'k8-val', r, l.text); el('i', 'ty8-tick', r);
      }
    };
    paintR(); this.cardLive.push(paintR);
    const trapped = CREW_IDS.filter((c) => TRAPPED_IN[c] === id && crew.alive(c));
    if (trapped.length) {
      b.append(section('TRAPPED INSIDE', String(trapped.length)));
      const row = el('div', 'ty8-posts', b);
      for (const c of trapped) { const p = el('div', 'ty8-post ty8-well full', row); p.append(crewFace(this.hub.engine.renderer, c, 40, { grey: true })); el('span', 'k8-cap ty8-pk', p, crew.member(c).short.slice(0, 6)); bindTip(p, () => ({ title: crew.member(c).name, sub: crew.member(c).job, desc: 'Waiting behind the bulkhead on emergency air. Open the deck to free them.' })); }
    }
    const foot = el('div', 'ty8-foot', b);
    const can = ty.reqs(id).ok;
    const rep = pkey(id === 'corridor' ? 'CLEAR IT' : id === 'engineering' ? 'RESTART' : 'REPAIR', () => { if (!this.ty.repair(id)) { uiSfx('confirm', 0.7); pop(rep, 1); } }, { h: 32, tone: 'yellow', lamp: can ? 'green' : 'red', hazard: true, sound: 'confirm', icon: ic('wrench', 20) });
    rep.setDisabled(!!job); foot.append(rep, costChips(d.repair.cost, ty));
    bindTip(rep, () => ({ title: `REPAIR ${d.name}`, desc: `The best free hand walks to its door and works it open (${d.repair.work} s of work; a mechanic halves it). ${d.opens}`, rows: ty.reqs(id).lines.map((l) => [l.ok ? 'HAVE' : 'NEED', l.text] as [string, string]) }));
    const paintRep = () => { rep.setDisabled(!!ty.jobsAt(id).find((j) => j.kind === 'repair')); };
    this.cardLive.push(paintRep);
    if (d.salvage && !st.salvaged) {
      const sv = pkey(`SALVAGE +${d.salvage}`, () => { if (!this.ty.salvage(id)) uiSfx('confirm', 0.5); }, { h: 28, tone: 'cream', lamp: 'amber', sound: 'click', icon: ic('gear', 18) });
      sv.setDisabled(!!salv);
      bindTip(sv, () => ({ title: 'SALVAGE THE WRECKAGE', desc: `Strip the debris piled at its door for ${d.salvage} parts. Once per deck; the corridor must be clear.`, rows: [['Parts', `+${d.salvage}`], ['Work', '16', 's']] }));
      el('div', 'ty8-foot', b).append(sv);
    }
  }
  private buildList(id: SecId, b: HTMLElement) {
    const ty = this.ty;
    const h = section('BUILD A MODULE', `${ty.sec(id).mods.length} / ${ty.bays(id)} BAYS`); b.append(h);
    for (const m of BAY_MODS[id]) {
      const d = MOD[m], why = ty.canBuild(id, m), fitted = ty.sec(id).mods.includes(m);
      const r = el('div', 'ty8-mod' + (why ? ' no' : ''), b);
      const mw = el('div', 'ty8-mic ty8-well', r); mw.append(ic(d.icon, 40, '', ''));
      const tx = el('div', 'ty8-mt', r);
      el('span', 'k8-label', tx, d.name);
      el('span', 'k8-cap ty8-me', tx, modLine(m));
      tx.append(costChips(d.cost, ty));
      const k = pkey(fitted ? 'FITTED' : 'BUILD', () => { if (!this.ty.build(id, m)) { uiSfx('confirm', 0.6); this.buildOpen = false; this.cardKey = ''; } }, { h: 26, tone: fitted ? 'cream' : 'yellow', lamp: why ? 'red' : 'green', sound: 'confirm' });
      k.setDisabled(!!why); r.append(k);
      bindTip(r, () => ({ title: d.name, desc: d.desc, rows: modRows(m), status: why ? [why, 'warn'] : ['Ready to build', 'ok'] }));
    }
    const back = pkey('BACK', () => { this.buildOpen = false; this.cardKey = ''; this.paintCard(); }, { h: 26, tone: 'cream', lamp: false, sound: 'back' });
    el('div', 'ty8-foot', b).append(back);
  }
  private crewCard(c: CrewId, b: HTMLElement) {
    const m = crew.member(c), sk = CREW_SKILLS[c], state = this.ty.crewState(c);
    this.head(b, m.name, m.rank.toUpperCase(), 'CREW FILE');
    const top = el('div', 'ty8-ctop', b);
    const fw = el('div', 'ty8-cface ty8-glass', top); fw.append(crewFace(this.hub.engine.renderer, c, 88, { grey: state === 'lost' }));
    const tx = el('div', 'ty8-ctx', top);
    el('span', 'k8-val', tx, m.job);
    el('span', 'k8-cap', tx, m.dept);
    el('span', 'k8-cap', tx, `${m.age} · ${m.origin.split(',')[0]}`);
    const st = status('', 'info'); b.append(st.el);
    const paintS = () => {
      const s = this.ty.crewState(c), j = this.ty.jobOf(c), p = this.ty.post(c);
      if (s === 'lost') st.set(`Lost on day ${m.death?.day ?? '?'}: ${m.death?.how ?? 'unknown'}.`, 'bad');
      else if (s === 'trapped') st.set(`Trapped behind the sealed ${SEC[TRAPPED_IN[c]!].name}. Open it to free them.`, 'warn');
      else if (s === 'away') st.set('On the surface with the pod.', 'info');
      else if (j) st.set(`${jobWord(j.kind, j.mod)}: ${SEC[j.sec].name} ${Math.round((j.t / j.dur) * 100)}%${j.arrived ? '' : ' (on the way)'}`, 'busy');
      else if (p) st.set(`Posted to the ${SEC[p].name}.`, 'ok');
      else st.set('Off duty: drag them onto a room to post them.', 'info');
    };
    paintS(); this.cardLive.push(paintS);
    b.append(section('SKILLS', `BEST: ${SKILL_NAME[sk.best]}`));
    for (const k of Object.keys(sk.skills) as Skill[]) {
      const r = el('div', 'ty8-sk', b);
      el('span', 'k8-label', r, SKILL_NAME[k]);
      const pips = el('span', 'ty8-pips', r); for (let i = 0; i < 5; i++) el('i', i < sk.skills[k] ? 'on' : '', pips);
    }
    b.append(section('TRAITS'));
    for (const t of sk.traits) { const r = el('div', 'ty8-trait', b); el('span', 'k8-label', r, TRAIT[t].name); b.append(para(TRAIT[t].desc, { dim: true })); void r; }
    b.append(section('MOOD', `${Math.round(crew.mood() * 100)}%`));
    const mood = el('div', 'ty8-cbar', b); el('i', '', mood).style.width = Math.round(crew.mood() * 100) + '%'; mood.dataset.k = crew.mood() < 0.35 ? 'bad' : crew.mood() < 0.6 ? 'warn' : 'ok';
    b.append(para(moodWord(crew.mood()), { dim: true }));
    const foot = el('div', 'ty8-foot', b);
    if (state === 'free') {
      const p = this.ty.post(c);
      if (p) { foot.append(pkey('OFF DUTY', () => { this.ty.assign(c, null); uiSfx('click', 0.5); }, { h: 28, tone: 'cream', lamp: 'amber' })); foot.append(pkey('SHOW POST', () => this.focusSec(p), { h: 28, tone: 'cream', lamp: 'green' })); }
      const best = this.bestPost(c);
      if (best && best !== p) foot.append(pkey(`POST: ${SEC[best].short}`, () => { if (!this.ty.assign(c, best)) uiSfx('confirm', 0.5); }, { h: 28, tone: 'yellow', lamp: 'green', sound: 'confirm' }));
    }
  }
  private bestPost(c: CrewId): SecId | null {
    const sk = CREW_SKILLS[c].skills;
    let best: SecId | null = null, bs = -1;
    for (const id of SEC_IDS) { const d = SEC[id]; if (!d.skill || !this.ty.sec(id).open) continue; if (this.ty.posted(id).length >= this.ty.posts(id) && this.ty.s.assign[c] !== id) continue; const v = sk[d.skill]; if (v > bs) { bs = v; best = id; } }
    return best;
  }
  private autoPost(id: SecId) {
    const d = SEC[id]; if (!d.skill) return;
    const free = CREW_IDS.filter((c) => this.ty.aboard(c) && !this.ty.post(c)).sort((a, b) => CREW_SKILLS[b].skills[d.skill!] - CREW_SKILLS[a].skills[d.skill!]);
    let n = 0;
    for (const c of free) { if (this.ty.posted(id).length >= this.ty.posts(id)) break; if (!this.ty.assign(c, id)) n++; }
    if (n) uiSfx('confirm', 0.5); else { uiSfx('error', 0.4); this.note('Nobody free to post: take someone off another room first.', 'warn', 2200); }
  }

  // ================================================================ the roster and dragging crew
  private makeRow(id: CrewId, parent: HTMLElement) {
    const r = el('div', 'ty8-crew', parent); r.dataset.id = id;
    const fw = el('div', 'ty8-rf', r); fw.dataset.w8 = 'well';
    const face = crewFace(this.hub.engine.renderer, id, 36);
    fw.append(face);
    const tx = el('div', 'ty8-rt', r);
    const nl = el('div', 'ty8-rl', tx);
    el('span', 'k8-val ty8-rn', nl, crew.member(id).short);
    const sk = CREW_SKILLS[id];
    el('span', 'k8-cap ty8-rk', nl, `${SKILL_SHORT[sk.best]} ${sk.skills[sk.best]}`);
    const st = el('span', 'k8-cap ty8-rs', tx, '');
    const lamp = el('i', 'ty8-lamp', r);
    r.addEventListener('pointerdown', (e) => this.dragStart(id, e, r));
    r.addEventListener('click', () => { if (this.drag?.on) return; uiSfx('click', 0.5); this.select({ k: 'crew', id }); });
    r.addEventListener('dblclick', () => { const p = this.ty.post(id) ?? (TRAPPED_IN[id] && !this.ty.s.freed.includes(id) ? TRAPPED_IN[id] : null); if (p) this.focusSec(p); });
    r.addEventListener('pointerenter', () => uiSfx('hover', 0.25));
    bindTip(r, () => this.crewTip(id));
    this.rows.set(id, { el: r, face, st, lamp, key: '' });
  }
  private paintRows() {
    for (const [id, r] of this.rows) {
      const s = this.ty.crewState(id), j = this.ty.jobOf(id), p = this.ty.post(id);
      const text = s === 'lost' ? 'Lost' : s === 'trapped' ? `Trapped: ${SEC[TRAPPED_IN[id]!].short}` : s === 'away' ? 'On the surface' : j ? `${jobShort(j.kind)} ${SEC[j.sec].short} ${Math.round((j.t / j.dur) * 100)}%` : p ? `${SEC[p].short} · at post` : 'Off duty';
      const k = s + text;
      if (k === r.key) continue; r.key = k;
      r.st.textContent = text;
      r.el.dataset.s = s; r.el.classList.toggle('job', !!j);
      r.lamp.dataset.k = s === 'lost' ? 'off' : s === 'trapped' ? 'bad' : s === 'away' ? 'info' : j ? 'busy' : p ? 'ok' : 'warn';
    }
  }
  private dragStart(id: CrewId, e: PointerEvent, from: HTMLElement) {
    if (e.button !== 0 || !this.ty.aboard(id)) return;
    try { from.setPointerCapture?.(e.pointerId); } catch { /* a synthetic pointer */ }
    const ghost = crewFace(this.hub.engine.renderer, id, 48); ghost.classList.add('ty8-ghost');
    this.drag = { id, ghost, x: e.clientX, y: e.clientY, on: false, over: null, from };
    const move = (ev: PointerEvent) => {
      const d = this.drag; if (!d) return;
      if (!d.on && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 6) { d.on = true; this.root.append(d.ghost); uiSfx('pluck', 0.5); hideTip(); document.body.style.cursor = 'grabbing'; }
      if (!d.on) return;
      d.ghost.style.left = ev.clientX / this.z - 24 + 'px'; d.ghost.style.top = ev.clientY / this.z - 24 + 'px';
      // over a post in the card, or a room in the cutaway
      // the first thing under the pointer that matters: one of this UI's panels (a post takes the drop) or the 3D view
      let hit: HTMLElement | null = null;
      for (const e of document.elementsFromPoint(ev.clientX, ev.clientY) as HTMLElement[]) { if (e === this.hub.engine.canvas || e.closest?.('.ty8 .pe')) { hit = e; break; } }
      const post = hit?.closest<HTMLElement>('[data-post]')?.dataset.post as SecId | undefined;
      const room = post ?? (hit === this.hub.engine.canvas ? this.hub.roomAtScreen(ev.clientX, ev.clientY) : null);
      if (room !== d.over) { d.over = room ?? null; this.hub.hoverRoom(room && room !== 'corridor' ? room as RoomId : null); if (room) uiSfx('tick', 0.3); }
      const ok = !!room && SEC[room].skill !== null && this.ty.sec(room).open;
      d.ghost.classList.toggle('ok', ok); d.ghost.classList.toggle('no', !!room && !ok);
    };
    const up = (ev: PointerEvent) => {
      removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true);
      const d = this.drag; this.drag = null; document.body.style.cursor = '';
      if (!d) return;
      setTimeout(() => { /* let the click see the drag first */ }, 0);
      if (!d.on) return;
      ev.stopPropagation();
      d.ghost.remove(); this.hub.hoverRoom(null);
      const fromPost = !!d.from.dataset.post;
      if (d.over) {
        const why = this.ty.assign(d.id, d.over);
        if (why) { uiSfx('error', 0.5); this.note(why, 'warn', 2000); }
        else { uiSfx('confirm', 0.6); burst(ev.clientX, ev.clientY, { n: 14, ramp: P.malachite, kind: 'spark', layer: 'ui', up: 1 }); floatUp(ev.clientX, ev.clientY - 20, `${crew.member(d.id).short.toUpperCase()} > ${SEC[d.over].short}`, { color: '#b8f0a0', size: 16 }); }
      } else if (fromPost) { this.ty.assign(d.id, null); uiSfx('back', 0.5); }
      // a click that follows a drag is not a click
      const kill = (ce: Event) => { ce.stopPropagation(); ce.preventDefault(); removeEventListener('click', kill, true); };
      addEventListener('click', kill, true); setTimeout(() => removeEventListener('click', kill, true), 50);
    };
    addEventListener('pointermove', move, true); addEventListener('pointerup', up, true);
  }

  // ================================================================ the frame
  update(dt: number) {
    if (!this.shown) return;
    this.t += dt; this.acc += dt;
    const ty = this.ty, r = ty.rates();
    // the bar (every frame for the counters, text a few times a second)
    for (const k of ['o2', 'food', 'data', 'parts'] as ResK[]) { const t = this.tiles.get(k)!; t.c?.set(Math.floor(ty.s.res[k])); }
    this.tiles.get('morale')!.c?.set(Math.round(crew.mood() * 100));
    if (this.acc > 0.25) {
      this.acc = 0;
      const warn = new Map(ty.warnings().map((w) => [w.k, w.level]));
      for (const k of ['o2', 'food', 'data', 'parts'] as ResK[]) {
        const t = this.tiles.get(k)!, n = r.net[k], full = ty.s.res[k] >= r.cap[k] - 0.5;
        t.r.textContent = full && n > 0 ? 'FULL' : sgn(n); setArrow(t.a, Math.abs(n) < 0.05 ? 0 : Math.sign(n));
        t.el.dataset.k = warn.get(k as 'o2' | 'food') ?? (full ? 'full' : '');
      }
      const pt = this.tiles.get('power')!; pt.v.textContent = `${r.power.draw}/${r.power.cap}`; const free = r.power.cap - r.power.draw;
      pt.r.textContent = free >= 0 ? `+${free}` : `${free}`; setArrow(pt.a, free > 0 ? 1 : free < 0 ? -1 : 0, free >= 0); pt.el.dataset.k = free < 0 ? 'warn' : '';
      const mt = this.tiles.get('morale')!; mt.r.textContent = sgn(r.net.morale); setArrow(mt.a, Math.abs(r.net.morale) < 0.05 ? 0 : Math.sign(r.net.morale)); mt.el.dataset.k = warn.get('morale') ?? '';
      const ct = this.tiles.get('crew')!; ct.v.textContent = `${r.aboard}/${crew.living().length}`; ct.r.textContent = ''; setArrow(ct.a, 0); ct.a.style.visibility = 'hidden';
      const life = crew.life(this.hub as never), h = life?.hour ?? 9;
      this.clock.textContent = `DAY ${crewState().day}`; this.sub.textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}${ty.speed === 0 ? ' PAUSED' : ''}`;
      this.keys.forEach(({ k, b }) => b.setOn(k === ty.speed));
      this.paintRows(); this.paintDeck(); this.paintObj(); this.paintAlerts();
      if (this.sel) this.paintCard();
    }
    // the live shot (a camera feed: a frame every second and a half)
    this.shotT += dt;
    if (this.shot && this.sel?.k === 'sec' && this.shotT > 2) {
      this.shotT = 0;
      try { roomShot(this.hub.engine.renderer, this.hub.scene, this.sel.id, this.shot, 336, 104, this.z); } catch (e) { console.warn('room shot', e); this.shot = null; }
    }
    this.paintPins();
  }
  private paintDeck() {
    for (const [id, d] of this.dk) {
      const st = this.ty.sec(id), al = this.ty.alertsAt(id).length, j = this.ty.jobsAt(id).length;
      d.lamp.dataset.k = al ? 'bad' : j ? 'busy' : !st.open ? 'off' : st.cond < 50 ? 'warn' : 'ok';
      d.el.classList.toggle('sealed', !st.open);
    }
  }
  private paintObj() {
    const o = this.ty.objective();
    const key = JSON.stringify(o);
    if (key === this.objKey) return; this.objKey = key;
    const b = this.objIn; b.replaceChildren();
    const h = el('div', 'ty8-oh', b);
    const sealedN = SEC_IDS.filter((id) => !this.ty.sec(id).open).length;
    el('span', 'k8-cap' + (sealedN ? ' ty8-lock' : ''), h, o.done ? 'SHIP RESTORED' : `${sealedN ? 'LOCKDOWN · ' : ''}STEP ${o.step} OF ${o.of}`);
    el('span', 'k8-label ty8-ot', h, o.title);
    const ln = el('div', 'ty8-ol', b);
    el('span', 'k8-cap ty8-od', ln, o.desc);
    for (const l of o.lines) { const c = el('span', 'ty8-oc' + (l.ok ? ' ok' : ''), ln); el('i', 'ty8-tick', c); el('span', 'k8-val', c, l.text); }
    this.objF?.repaint();
    this.layout();
  }
  private paintAlerts() {
    const ty = this.ty, live = ty.s.alerts, warns = ty.warnings();
    const key = live.map((a) => `${a.id}${a.job}`).join(',') + '|' + warns.map((w) => w.k + w.level).join(',');
    if (key === this.alertKey) { for (const a of live) { const e = this.alerts.querySelector<HTMLElement>(`[data-a="${a.id}"] .ty8-at`); if (e) e.textContent = `${Math.floor(a.t)}s`; } return; }
    this.alertKey = key;
    for (const f of this.alertF) f.dispose(); this.alertF = [];
    this.alerts.replaceChildren();
    for (const a of live.slice(-3)) {
      const d = ALERT[a.k], e = el('div', 'ty8-al pe bad', this.alerts); e.dataset.a = String(a.id);
      e.append(ic(d.icon, 24, '', 'ty8-ai'));
      const tx = el('div', 'ty8-atx', e); el('span', 'k8-label', tx, `${d.name}: ${SEC[a.sec].short}`); el('span', 'k8-cap ty8-at', tx, `${Math.floor(a.t)}s`);
      if (a.job) el('span', 'k8-cap', e, 'ON IT');
      else { const k = pkey(d.act, () => { if (!this.ty.respond(a.id)) uiSfx('confirm', 0.6); }, { h: 26, tone: 'red', lamp: 'amber', sound: 'confirm' }); e.append(k); bindTip(k, () => ({ title: d.act, desc: `${d.desc} Sends the nearest hand${d.fix ? ` (${costText(d.fix)})` : ''}.` })); }
      e.addEventListener('click', (ev) => { if ((ev.target as HTMLElement).closest('.kkey')) return; this.focusSec(a.sec); });
      tween(300, (k) => { e.style.transform = `translateY(${Math.round((1 - k) * -16)}px)`; e.style.opacity = String(k); }, ease.outBack);
      this.alertF.push(frame8(e, { tone: 'red', seed: a.id * 7 }));
    }
    for (const w of warns.slice(0, 2)) {
      const d = ALERT[w.k], e = el('div', 'ty8-al ' + w.level, this.alerts);
      e.append(ic(d.icon, 24, w.k === 'o2' ? '2|bad' : '', 'ty8-ai'));
      const tx = el('div', 'ty8-atx', e); el('span', 'k8-label', tx, d.name); el('span', 'k8-cap', tx, w.text);
      bindTip(e, () => ({ title: d.name, desc: d.desc }));
      this.alertF.push(frame8(e, { tone: w.level === 'bad' ? 'red' : 'yellow', seed: w.k.length * 11 }));
    }
  }
  // ---------------------------------------------------------------- plates over the cutaway
  private paintPins() {
    const ty = this.ty, want = new Map<string, { at: THREE.Vector3; html: () => HTMLElement; key: string; prog: number | null; sec: SecId }>();
    for (const id of SEC_IDS) {
      const st = ty.sec(id), j = ty.jobsAt(id)[0], a = ty.alertsAt(id)[0];
      if (!st.open && ty.running) {
        const q = ty.reqs(id), next = ty.nextSealed() === id;
        const full = next || !!j || this.hover === id || this.sel?.k === 'sec' && this.sel.id === id;
        const k = `s|${id}|${q.ok}|${next}|${!!j}|${st.salvaged}|${full}`;
        want.set('s' + id, { at: secTop(id), key: k, prog: j ? j.t / j.dur : null, sec: id, html: () => this.sealPin(id, q.ok, next, full) });
      } else if (j || a) {
        want.set('j' + id, { at: secTop(id), key: `j|${id}|${j?.kind}|${j?.mod}|${a?.k}|${a?.job}`, prog: j ? j.t / j.dur : null, sec: id, html: () => this.jobPin(id) });
      }
    }
    for (const [k, p] of this.pins) if (!want.has(k) || want.get(k)!.key !== p.key) { p.f?.dispose(); p.el.remove(); this.pins.delete(k); }
    const cam = this.hub.camera, zoom = this.z;
    for (const [k, w] of want) {
      let p = this.pins.get(k);
      if (!p) {
        const e = w.html(); this.pinLayer.append(e);
        e.addEventListener('click', () => { uiSfx('click', 0.5); this.focusSec(w.sec); });
        p = { el: e, at: w.at, bar: e.querySelector<HTMLElement>('.ty8-pb i'), f: null, key: w.key };
        this.pins.set(k, p);
        const pp = p; requestAnimationFrame(() => { if (pp.el.isConnected) pp.f = frame8(pp.el, { tone: k[0] === 's' ? 'dark' : 'gun', seed: k.length * 13 }); });
      }
      if (p.bar && w.prog !== null) p.bar.style.width = Math.round(w.prog * 100) + '%';
      this.v.copy(p.at).project(cam);
      const vis = this.v.z < 1 && Math.abs(this.v.x) < 1.02 && Math.abs(this.v.y) < 1.02 && (this.hub.mode === 'overview' || this.hub.mode === 'room');
      p.el.style.visibility = vis ? '' : 'hidden';
      if (!vis) continue;
      const x = ((this.v.x + 1) / 2) * innerWidth / zoom, y = ((1 - this.v.y) / 2) * innerHeight / zoom;
      // only over the part of the screen the panels leave to the ship
      const I = this.hub.insets;
      if (x < I.l / zoom + 30 || x > (innerWidth - I.r) / zoom - 30 || y < (M + BAR_H + 40) || y > (innerHeight - I.b) / zoom + 10) { p.el.style.visibility = 'hidden'; continue; }
      p.el.style.transform = `translate(${Math.round(x - p.el.offsetWidth / 2)}px, ${Math.round(y - p.el.offsetHeight)}px)`;
      const dim = this.sel?.k === 'sec' && this.sel.id !== w.sec && this.hub.mode === 'room';
      p.el.style.opacity = dim ? '0.35' : '';
    }
  }
  private hover: SecId | null = null;
  private sealPin(id: SecId, ok: boolean, next: boolean, full: boolean) {
    const e = el('div', 'ty8-pin pe seal' + (next ? ' next' : '') + (ok ? ' ok' : '') + (full ? '' : ' mini'));
    const h = el('div', 'ty8-ph', e);
    h.append(ic('lock', 18, '', 'ty8-pi'));
    el('span', 'k8-label', h, SEC[id].short);
    e.addEventListener('pointerenter', () => { this.hover = id; this.hub.hoverRoom(id === 'corridor' ? null : id as RoomId); });
    e.addEventListener('pointerleave', () => { if (this.hover === id) this.hover = null; this.hub.hoverRoom(null); });
    bindTip(e, () => this.secTip(id));
    if (!full) return e;
    const j = this.ty.jobsAt(id).find((x) => x.kind === 'repair' || x.kind === 'salvage');
    if (j) { el('span', 'k8-cap', e, j.kind === 'salvage' ? 'SALVAGING' : 'OPENING'); const pb = el('div', 'ty8-pb', e); el('i', '', pb); }
    else {
      const c = SEC[id].repair.cost, row = el('div', 'ty8-pc', e);
      if (c.parts) { row.append(ic('gear', 16, '', '')); el('span', 'k8-val', row, String(c.parts)); }
      if (c.data) { row.append(ic('flask', 16, '', '')); el('span', 'k8-val', row, String(c.data)); }
      if (!c.parts && !c.data) el('span', 'k8-cap', row, 'SEALED');
      if (ok) el('span', 'k8-cap ty8-go', e, 'READY');
    }
    return e;
  }
  private jobPin(id: SecId) {
    const e = el('div', 'ty8-pin pe');
    const j = this.ty.jobsAt(id)[0], a = this.ty.alertsAt(id)[0];
    const h = el('div', 'ty8-ph', e);
    h.append(ic(a ? ALERT[a.k].icon : 'wrench', 18, '', 'ty8-pi'));
    el('span', 'k8-label', h, a ? ALERT[a.k].name : jobWord(j!.kind, j!.mod).toUpperCase());
    if (a) e.classList.add('alarm');
    if (j) { const pb = el('div', 'ty8-pb', e); el('i', '', pb); }
    return e;
  }

  // ================================================================ events
  private opened(id: SecId) {
    const d = SEC[id];
    uiSfx('confirm', 0.7); uiSfx('bong', 0.4);
    this.note(`${d.name} OPEN. ${d.opens}`, 'good', 4200);
    const freed = CREW_IDS.filter((c) => TRAPPED_IN[c] === id);
    if (freed.length) setTimeout(() => this.note(`${freed.map((c) => crew.member(c).short).join(' and ')} ${freed.length > 1 ? 'are' : 'is'} free.`, 'story', 3600), 900);
    for (const c of freed) { const r = this.rows.get(c); if (r) { pop(r.el, 1.2); r.key = ''; } }
    const k = this.dk.get(id); if (k) pop(k.el, 1.3);
    this.cardKey = '';
  }
  private jobDone(j: { kind: string; sec: SecId; mod?: ModId; crew: CrewId | null }) {
    if (j.kind === 'salvage') { this.note(`Salvaged ${SEC[j.sec].salvage} parts from the ${SEC[j.sec].short} wreck.`, 'good', 2600); uiSfx('metal', 0.5); }
    if (j.kind === 'upgrade') { this.note(`${SEC[j.sec].name} is now level ${this.ty.sec(j.sec).lvl}.`, 'good', 3000); uiSfx('confirm', 0.7); }
    if (j.kind === 'build' && j.mod) { this.note(`${MOD[j.mod].name} fitted in the ${SEC[j.sec].short}.`, 'good', 2600); uiSfx('metalClose', 0.6); }
    if (j.kind === 'maintain') uiSfx('switch', 0.5);
    const t = this.tiles.get('parts'); if (t && j.kind === 'salvage') { pop(t.el, 0.8); const r = t.el.getBoundingClientRect(); floatUp(r.left + r.width / 2, r.bottom, `+${SEC[j.sec].salvage} PARTS`, { color: '#b8f0a0', size: 16 }); }
    if (j.kind === 'repair' || j.kind === 'upgrade' || j.kind === 'build') { const d = this.dk.get(j.sec); if (d) { pop(d.el, 1.1); const r = d.el.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, { n: 18, ramp: P.malachite, kind: 'spark', layer: 'ui', up: 1 }); } }
    this.cardKey = '';
  }
  private alertEv(d: { add?: { k: string; sec: SecId }; gone?: { k: string; sec: SecId }; burned?: boolean }) {
    if (d.add) { uiSfx('glitch', 0.6); this.note(`${ALERT[d.add.k as keyof typeof ALERT].name} in the ${SEC[d.add.sec].name}!`, 'warn', 3400); }
    if (d.gone) this.note(d.burned ? `The fire in the ${SEC[d.gone.sec].short} burned itself out. It is badly damaged.` : `${SEC[d.gone.sec].short}: dealt with.`, d.burned ? 'warn' : 'good', 2600);
    this.alertKey = '';
  }
  private speed(i: number) { this.ty.setSpeed(i); if (i === 0) uiSfx('toggle', 0.5); }
  /** the ship's log: short plates under the objective, newest on top, three at most, each fades after a while */
  note(text: string, kind: 'info' | 'good' | 'warn' | 'story' = 'info', ms = 4200) {
    const e = el('div', 'ty8-note ' + kind, null); el('i', 'ty8-nl', e); el('span', 'k8-val ty8-nt', e, text);
    this.notes.prepend(e);
    const f = frame8(e, { tone: kind === 'story' ? 'brass' : kind === 'warn' ? 'yellow' : 'gun', seed: text.length * 3 + 5 });
    void tween(260, (k) => { e.style.transform = `translateY(${Math.round((1 - k) * -14)}px)`; e.style.opacity = String(k); }, ease.outBack);
    while (this.notes.children.length > 3) { const last = this.notes.lastElementChild as HTMLElement; (last as unknown as { _f?: Frame8 })._f?.dispose(); last.remove(); }
    (e as unknown as { _f?: Frame8 })._f = f;
    setTimeout(() => { e.classList.add('out'); setTimeout(() => { f.dispose(); e.remove(); }, 400); }, ms);
  }

  // ================================================================ tooltips
  private tileTip(k: string): TipContent {
    const ty = this.ty, r = ty.rates();
    if (k === 'power') {
      const rows: [string, string | number, string?][] = [['Capacity', r.power.cap, 'bars'], ['Drawn', r.power.draw, 'bars']];
      for (const id of SEC_IDS) { const o = r.secs[id]; if (o && o.draw) rows.push([SEC[id].short, -o.draw, 'bars']); if (o?.out.power) rows.push([SEC[id].short, `+${Math.round(o.out.power)}`, 'bars']); }
      return { title: 'POWER', desc: RES.power.desc, rows, status: r.power.draw > r.power.cap ? ['Short: every room runs slower', 'warn'] : [`${r.power.cap - r.power.draw} bars free for the next deck`, 'ok'] };
    }
    if (k === 'crew') return { title: 'CREW', desc: RES.crew.desc, rows: CREW_IDS.map((c) => [crew.member(c).short, ty.crewState(c).toUpperCase()] as [string, string]) };
    if (k === 'morale') return { title: 'MORALE', desc: RES.morale.desc, rows: [['Now', Math.round(crew.mood() * 100), '%'], ['Change', sgn(r.net.morale), '% / min']] };
    const rk = k as ResK, rows: [string, string | number, string?][] = [['In store', Math.floor(ty.s.res[rk]), RES[rk].unit], ['Room', Math.round(r.cap[rk]), RES[rk].unit]];
    for (const id of SEC_IDS) { const v = r.secs[id]?.out[rk]; if (v) rows.push([SEC[id].short, sgn(v), '/ min']); }
    if (rk === 'o2' && r.use.o2) rows.push([`${r.aboard} crew breathe`, `-${fmt(r.use.o2)}`, '/ min']);
    if (rk === 'food' && r.use.food) rows.push([`${r.aboard} crew eat`, `-${fmt(r.use.food)}`, '/ min']);
    return { title: RES[rk].name, desc: RES[rk].desc, rows, status: [`Net ${sgn(r.net[rk])} a minute`, r.net[rk] < 0 ? 'warn' : 'ok'] };
  }
  /** hovering a deck in the cutaway: its card in brief by the cursor (after a short dwell) */
  private hovT = 0; private hovId: RoomId | null = null; private tipOn = false;
  hoverTick(dt: number, id: RoomId | null, x: number, y: number) {
    if (id !== this.hovId) { this.hovId = id; this.hovT = 0; if (this.tipOn) { hideTip(); this.tipOn = false; } }
    if (!id || this.drag?.on) return;
    this.hovT += dt;
    if (this.hovT > 0.35 && !this.tipOn) { showTip(this.secTip(id), { x, y }); this.tipOn = true; }
  }
  private secTip(id: SecId): TipContent {
    const st = this.ty.sec(id), d = SEC[id];
    if (!st.open) return { title: `${d.name}: SEALED`, sub: d.role, desc: d.opens, rows: this.ty.reqs(id).lines.map((l) => [l.ok ? 'HAVE' : 'NEED', l.text] as [string, string]) };
    const o = this.ty.secOut(id);
    return { title: d.name, sub: `LEVEL ${st.lvl} · ${Math.round(st.cond)}%`, desc: d.role, rows: Object.entries(o?.out ?? {}).map(([k, v]) => [RES[k as ResK].name, k === 'power' ? `+${Math.round(v as number)}` : sgn(v as number), k === 'power' ? 'bars' : '/ min'] as [string, string, string]), status: o?.why.length ? [o.why.join(', '), 'warn'] : ['Running', 'ok'], hint: [['CLICK', 'open its card']] };
  }
  private crewTip(c: CrewId): TipContent {
    const m = crew.member(c), sk = CREW_SKILLS[c];
    return { title: m.name, sub: m.job, rows: (Object.keys(sk.skills) as Skill[]).filter((k) => sk.skills[k] > 0).map((k) => [SKILL_NAME[k], `${sk.skills[k]} / 5`] as [string, string]), desc: sk.traits.map((t) => TRAIT[t].name).join(' · '), hint: [['DRAG', 'onto a room to post'], ['CLICK', 'their card']] };
  }
  dispose() { for (const f of this.off) f(); for (const p of this.pins.values()) p.f?.dispose(); for (const f of [this.barF, this.rosterF, this.deckF, this.objF, this.cardF]) f?.dispose(); this.root.remove(); hideTip(); setMxRes(this.prevRes); }
  back(): boolean {
    if (this.buildOpen) { this.buildOpen = false; this.cardKey = ''; this.paintCard(); uiSfx('back', 0.4); return true; }
    if (this.sel && this.hub.mode !== 'room') { this.select(null); uiSfx('back', 0.4); return true; }
    if (this.sel && this.hub.mode === 'room') { this.select(null); return false; }
    return false;
  }
}

// ------------------------------------------------------------------ small pieces
function jobWord(k: string, mod?: ModId) { return k === 'repair' ? 'Repairing' : k === 'salvage' ? 'Salvaging' : k === 'upgrade' ? 'Upgrading' : k === 'build' ? `Fitting ${mod ? MOD[mod].name.toLowerCase() : 'a module'}` : k === 'maintain' ? 'Servicing' : 'Answering an alarm'; }
function jobShort(k: string) { return k === 'repair' ? 'Opening' : k === 'salvage' ? 'Salvage' : k === 'upgrade' ? 'Upgrade' : k === 'build' ? 'Fitting' : k === 'maintain' ? 'Service' : 'Alarm'; }
function moodWord(m: number) { return m > 0.8 ? 'High spirits.' : m > 0.6 ? 'Steady.' : m > 0.4 ? 'Strained: the lockdown is wearing on everyone.' : m > 0.2 ? 'Low: every room runs slower.' : 'Breaking point.'; }
function modLine(m: ModId) {
  const d = MOD[m], p: string[] = [];
  for (const [k, v] of Object.entries(d.add ?? {})) p.push(`${k === 'power' ? '+' + v + ' BARS' : `+${v}${k === 'o2' || k === 'morale' ? '%' : ''} ${RES[k as ResK].short}`}`);
  if (d.mul) p.push(`x${d.mul} OUTPUT`); if (d.wear) p.push('HALF WEAR'); if (d.repair) p.push(`+${Math.round(d.repair * 100)}% REPAIRS`);
  if (d.cap) p.push('MORE STORAGE'); if (d.draw) p.push(`${d.draw} BAR`);
  return p.join(' · ');
}
function modRows(m: ModId): [string, string | number, string?][] {
  const d = MOD[m], r: [string, string | number, string?][] = [];
  for (const [k, v] of Object.entries(d.add ?? {})) r.push([RES[k as ResK].name, `+${v}`, k === 'power' ? 'bars' : '/ min']);
  if (d.mul) r.push(['Room output', `x${d.mul}`]); if (d.draw) r.push(['Draws', d.draw, 'bars']); if (d.wear) r.push(['Wear', `x${d.wear}`]); if (d.repair) r.push(['Repairs', `+${Math.round(d.repair * 100)}`, '%']);
  for (const [k, v] of Object.entries(d.cap ?? {})) r.push([`${RES[k as ResK].name} stored`, `+${v}`]);
  r.push(['Cost', costText(d.cost)]);
  return r;
}
/** a cost as icons and numbers, red where the stores are short */
function costChips(c: Cost, ty: Tycoon) {
  const e = el('span', 'ty8-cost');
  const one = (n: number | undefined, k: ResK, icon: string) => { if (!n) return; const s = el('span', 'ty8-cc' + (ty.s.res[k] >= n ? '' : ' short'), e); s.append(ic(icon, 18, '', '')); el('span', 'k8-val', s, String(n)); };
  one(c.parts, 'parts', 'gear'); one(c.data, 'data', 'flask'); one(c.food, 'food', 'meal');
  if (!c.parts && !c.data && !c.food) el('span', 'k8-cap', e, 'FREE');
  void costOk;
  return e;
}

let styled = false;
function css() {
  if (styled) return; styled = true;
  const s = document.createElement('style'); s.id = 'ty8-css';
  s.textContent = `
.ty8 { position: fixed; inset: 0; pointer-events: none; font-family: 'Alagard', monospace; color: #f4eed8; z-index: 3; }
.ty8 .pe { pointer-events: auto; }
.ty8 canvas { display: block; }
.ty8 .k8-cap, .ty8 .k8-val, .ty8 .k8-label { text-shadow: 1px 1px 0 #08090c; }
.ty8-pins { position: absolute; inset: 0; pointer-events: none; }
/* the bar */
.ty8-bar { position: absolute; display: flex; align-items: center; gap: 10px; padding: 6px 12px; box-sizing: border-box; }
.ty8-name { flex: none; width: 152px; display: flex; flex-direction: column; justify-content: center; gap: 0; }
.ty8-ship { color: #ffe7a8; line-height: 30px; }
.ty8-subl { display: flex; gap: 6px; white-space: nowrap; overflow: hidden; }
.ty8-subl .k8-cap { color: #e0a050; }
.ty8-tiles { flex: 1; min-width: 0; display: flex; gap: 6px; justify-content: center; }
.ty8-tile { position: relative; flex: 0 1 118px; min-width: 104px; display: grid; grid-template-columns: 28px 1fr auto; grid-template-rows: 18px 18px; column-gap: 4px; align-items: center; padding: 5px 7px 5px 4px; cursor: default; }
.ty8-tic { grid-row: 1 / 3; width: 26px; height: 26px; justify-self: center; }
.ty8-tl { grid-column: 2; grid-row: 1; }
.ty8-ta { grid-column: 3; grid-row: 1; justify-self: end; }
.ty8-tv { grid-column: 2; grid-row: 2; display: inline-flex; align-items: baseline; white-space: nowrap; color: #f4eed8; }
.ty8-tr { grid-column: 3; grid-row: 2; justify-self: end; white-space: nowrap; }
.ty8-tile[data-k=warn] { animation: k8-warnth 1.6s ease-in-out infinite; } .ty8-tile[data-k=warn] .ty8-tv { color: var(--k8-warn); }
.ty8-tile[data-k=bad] { animation: k8-throb .8s ease-in-out infinite; } .ty8-tile[data-k=bad] .ty8-tv, .ty8-tile[data-k=bad] .ty8-tl { color: var(--k8-bad); }
.ty8-tile[data-k=full] .ty8-tr { color: #e0c070; }
.ty8-keys { flex: none; display: flex; gap: 4px; align-items: center; }
.ty8-kic { width: 22px; height: 22px; }
/* the roster */
.ty8-roster { position: absolute; padding: 36px 10px 12px; box-sizing: border-box; }
.ty8-rows { display: flex; flex-direction: column; gap: 4px; }
.ty8-crew { position: relative; display: grid; grid-template-columns: 42px 1fr 10px; align-items: center; gap: 6px; padding: 3px 4px; cursor: grab; transition: transform .15s cubic-bezier(.2,.9,.3,1.4), background .12s; }
.ty8-crew:hover { background: rgba(255,210,120,.07); transform: translateX(2px); }
.ty8-crew.on { background: rgba(255,200,90,.13); box-shadow: inset 2px 0 0 #f2c862; }
.ty8-crew[data-s=trapped] .ty8-rf canvas, .ty8-crew[data-s=lost] .ty8-rf canvas { filter: grayscale(1) brightness(.55); }
.ty8-crew[data-s=trapped], .ty8-crew[data-s=lost], .ty8-crew[data-s=away] { cursor: pointer; }
.ty8-crew[data-s=trapped] .ty8-rn, .ty8-crew[data-s=lost] .ty8-rn { color: #a8a090; }
.ty8-rf { width: 40px; height: 40px; display: grid; place-items: center; }
.ty8-rt { display: flex; flex-direction: column; min-width: 0; }
.ty8-rl { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; min-width: 0; }
.ty8-rn, .ty8-rs { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ty8-rs { color: #a8ae9c; }
.ty8-crew.job .ty8-rs { color: #ffc860; }
.ty8-rk { color: #8fd8c8; }
.ty8-lamp { width: 8px; height: 8px; background: #3a3e40; box-shadow: 0 0 0 1px #050607; }
.ty8-lamp[data-k=ok] { background: #4cff78; box-shadow: 0 0 0 1px #050607, 0 0 6px #4cff78; }
.ty8-lamp[data-k=warn] { background: #ffb02a; box-shadow: 0 0 0 1px #050607, 0 0 6px #ffb02a; }
.ty8-lamp[data-k=bad] { background: #ff4a2a; box-shadow: 0 0 0 1px #050607, 0 0 6px #ff4a2a; animation: k8-led 1.1s steps(2) infinite; }
.ty8-lamp[data-k=busy] { background: #ffd040; box-shadow: 0 0 0 1px #050607, 0 0 6px #ffd040; animation: k8-led .5s steps(2) infinite; }
.ty8-lamp[data-k=info] { background: #40d8f0; box-shadow: 0 0 0 1px #050607, 0 0 6px #40d8f0; }
.ty8-face { image-rendering: auto; }
.ty8-ghost { position: absolute; z-index: 30; pointer-events: none; filter: drop-shadow(3px 4px 0 rgba(0,0,0,.5)); transform: rotate(-6deg) scale(1.1); transition: transform .1s; }
.ty8-ghost.ok { transform: rotate(0) scale(1.25); filter: drop-shadow(0 0 6px #6cff88) drop-shadow(3px 4px 0 rgba(0,0,0,.5)); }
.ty8-ghost.no { filter: grayscale(.8) drop-shadow(0 0 6px #ff5a3a); }
/* the card */
.ty8-card { position: absolute; padding: 36px 12px 14px; box-sizing: border-box; display: flex; flex-direction: column; }
.ty8-cb { flex: 1; min-height: 0; overflow: hidden auto; padding: 0 4px 0 2px; scrollbar-width: thin; scrollbar-color: #5a5444 #0a0c0e; }
.ty8-x { position: absolute !important; right: 50px; top: 6px; }
.ty8-ch { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; margin: 0 0 6px; }
.ty8-cht { color: #ffe7a8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ty8-shot { position: relative; width: 336px; height: 104px; margin: 4px 0 8px 2px; overflow: hidden; background: #05070c; box-shadow: 0 0 0 2px #000, 0 0 0 4px #4a5056, 0 0 0 5px #121518, 2px 3px 0 5px rgba(0,0,0,.45); }
.ty8-shot::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(115deg, rgba(200,230,255,.10) 0 22%, transparent 22% 100%); box-shadow: inset 0 0 18px rgba(0,0,0,.65); }
.ty8-well { background: #07090b; box-shadow: inset 2px 2px 0 #000, inset -1px -1px 0 #3c444a, 0 0 0 1px #15191c; }
.ty8-glass { background: #0e1216; box-shadow: 0 0 0 2px #000, 0 0 0 4px #4a5056, 0 0 0 5px #121518, inset 0 0 12px rgba(0,0,0,.7); }
.ty8-shotc { width: 336px; height: 104px; }
.ty8-shoto { position: absolute; left: 6px; right: 6px; top: 4px; display: flex; justify-content: space-between; align-items: center; }
.ty8-shoto .k8-cap { color: #9fe0b0; }
.ty8-lv { display: flex; gap: 3px; } .ty8-lv i { width: 10px; height: 6px; background: #2a2e30; box-shadow: 0 0 0 1px #050607; transform: skewX(-20deg); } .ty8-lv i.on { background: #ffc850; }
.ty8-haz { position: absolute; left: 0; right: 0; bottom: 0; height: 10px; background: repeating-linear-gradient(135deg, #d8a63a 0 8px, #1c1b18 8px 16px); opacity: .85; }
.ty8-out { display: grid; grid-template-columns: 24px auto 1fr auto; align-items: center; gap: 6px; margin: 1px 0; }
.ty8-oi { width: 22px; height: 22px; }
.ty8-lead { height: 1px; background-image: linear-gradient(90deg, rgba(190,180,140,.35) 1px, transparent 1px); background-size: 3px 1px; }
.ty8-ov { text-align: right; white-space: nowrap; }
.ty8-sys { display: grid; grid-template-columns: 92px 1fr auto auto; align-items: center; gap: 6px; margin: 3px 0; min-height: 26px; }
.ty8-bars { display: flex; gap: 3px; } .ty8-bars i { width: 9px; height: 16px; background: #1c2022; box-shadow: 0 0 0 1px #050607, inset 0 -2px 0 rgba(0,0,0,.35); }
.ty8-bars i.on { background: #ffd050; box-shadow: 0 0 0 1px #050607, 0 0 5px #ffb020, inset 0 -3px 0 #c08010; } .ty8-bars i.short { background: #7a2a1a; } .ty8-bars i.none { visibility: hidden; }
.ty8-cbar { position: relative; display: block; height: 10px; background: #0a0c0e; box-shadow: inset 0 0 0 1px #1c2024; margin: 2px 0; } .ty8-cbar i { position: absolute; left: 0; top: 1px; bottom: 1px; background: #5cff7a; box-shadow: inset 0 2px 0 rgba(255,255,255,.3); }
.ty8-cbar[data-k=warn] i { background: #ffb02a; } .ty8-cbar[data-k=bad] i { background: #ff5a3a; }
.ty8-posts, .ty8-bays { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 2px 0 4px; }
.ty8-post { position: relative; width: 48px; height: 58px; display: grid; justify-items: center; align-content: start; padding-top: 3px; box-sizing: border-box; }
.ty8-post.full { cursor: grab; } .ty8-post .ty8-pk { font-size: 16px; line-height: 14px; margin-top: 1px; }
.ty8-pe { color: #5a6058 !important; font-size: 16px; line-height: 48px; }
.ty8-bay { width: 46px; height: 46px; display: grid; place-items: center; cursor: pointer; }
.ty8-bay.full { cursor: default; } .ty8-bay.busy canvas { opacity: .55; animation: k8-led .8s steps(2) infinite; }
.ty8-bi { width: 34px; height: 34px; }
.ty8-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin: 8px 0 2px; }
.ty8-fns { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 2px; }
.ty8-cost { display: inline-flex; gap: 8px; align-items: center; }
.ty8-cc { display: inline-flex; gap: 2px; align-items: center; } .ty8-cc canvas { width: 18px; height: 18px; } .ty8-cc.short .k8-val { color: var(--k8-bad); }
.ty8-reqs { display: flex; flex-direction: column; gap: 2px; }
.ty8-req { display: grid; grid-template-columns: 22px 1fr 14px; align-items: center; gap: 6px; } .ty8-req .k8-val { color: #ffb0a0; white-space: normal; } .ty8-req.ok .k8-val { color: #b8f0a0; }
.ty8-ri { width: 20px; height: 20px; }
.ty8-tick { width: 10px; height: 10px; background: #ff4a2a; box-shadow: 0 0 0 1px #050607; }
.ok > .ty8-tick { background: #4cff78; box-shadow: 0 0 0 1px #050607, 0 0 5px #4cff78; }
.ty8-prog { position: relative; height: 12px; background: #0a0c0e; box-shadow: inset 0 0 0 1px #1c2024; margin: 2px 0 6px; overflow: hidden; }
.ty8-prog i { position: absolute; left: 0; top: 2px; bottom: 2px; background: repeating-linear-gradient(135deg, #ffd050 0 6px, #e0a030 6px 12px); }
.ty8-mod { display: grid; grid-template-columns: 48px 1fr auto; gap: 8px; align-items: center; margin: 4px 0; padding: 2px; }
.ty8-mod.no .ty8-mic canvas { filter: saturate(.4) brightness(.8); }
.ty8-mic { width: 46px; height: 46px; display: grid; place-items: center; }
.ty8-mt { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
.ty8-me { white-space: normal; color: #9fe0b0; }
.ty8-ctop { display: flex; gap: 10px; align-items: center; margin-bottom: 4px; }
.ty8-cface { width: 92px; height: 92px; display: grid; place-items: center; background: #0e1216; flex: none; }
.ty8-ctx { display: flex; flex-direction: column; gap: 2px; min-width: 0; } .ty8-ctx span { white-space: normal; }
.ty8-sk { display: grid; grid-template-columns: 1fr auto; align-items: center; margin: 1px 0; }
.ty8-pips { display: flex; gap: 3px; } .ty8-pips i { width: 14px; height: 8px; background: #1c2022; box-shadow: 0 0 0 1px #050607; } .ty8-pips i.on { background: #6ad8c8; box-shadow: 0 0 0 1px #050607, 0 0 4px #40c0b0; }
.ty8-trait { margin-top: 4px; }
/* the deck bar */
.ty8-deck { position: absolute; display: flex; gap: 4px; padding: 10px 12px 12px; }
.ty8-dk { position: relative; width: 52px; height: 52px; display: grid; justify-items: center; align-content: start; padding-top: 3px; box-sizing: border-box; cursor: pointer; transition: transform .14s cubic-bezier(.2,.9,.3,1.4); }
.ty8-dk:hover { transform: translateY(-3px); } .ty8-dk.on { transform: translateY(2px); } .ty8-dk.on .ty8-dkn { color: #ffe39a; }
.ty8-dki { width: 28px; height: 28px; } .ty8-dk.sealed .ty8-dki { filter: grayscale(.9) brightness(.55); }
.ty8-dkn { margin-top: 1px; }
.ty8-dk .ty8-lamp { position: absolute; right: 4px; top: 4px; width: 6px; height: 6px; }
.ty8-lamp[data-k=off] { background: #7a1a10; }
/* the objective */
.ty8-obj { position: absolute; padding: 32px 12px 10px; box-sizing: border-box; cursor: pointer; transition: transform .15s; }
.ty8-obj:hover { transform: translateY(1px); }
.ty8-oh { display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; }
.ty8-ot { color: #ffe39a; }
.ty8-ol { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; margin-top: 2px; }
.ty8-od { white-space: normal; color: #c8c4ae; flex-basis: 100%; }
.ty8-oc { display: inline-flex; gap: 5px; align-items: center; } .ty8-oc .k8-val { color: #ffb0a0; } .ty8-oc.ok .k8-val { color: #b8f0a0; }
/* alerts (top right, left of the card) and the ship's log (under the objective) */
.ty8-alerts { position: absolute; display: flex; flex-direction: column; gap: 6px; }
.ty8-al { position: relative; display: grid; grid-template-columns: 26px 1fr auto; gap: 8px; align-items: center; padding: 7px 10px; cursor: pointer; }
.ty8-notes { position: absolute; display: flex; flex-direction: column; gap: 6px; pointer-events: none; }
.ty8-note { position: relative; display: flex; gap: 8px; align-items: flex-start; padding: 7px 12px 8px 10px; transition: opacity .35s, transform .35s; }
.ty8-note.out { opacity: 0; transform: translateY(-8px); }
.ty8-nl { flex: none; width: 8px; height: 8px; margin-top: 5px; background: #40f0e0; box-shadow: 0 0 0 1px #050607, 0 0 6px #40f0e0; }
.ty8-note.good .ty8-nl { background: #4cff78; box-shadow: 0 0 0 1px #050607, 0 0 6px #4cff78; } .ty8-note.warn .ty8-nl { background: #ffb02a; box-shadow: 0 0 0 1px #050607, 0 0 6px #ffb02a; } .ty8-note.story .ty8-nl { background: #ffe08a; }
.ty8-nt { white-space: normal; line-height: 18px; }
.ty8-note.warn .ty8-nt { color: #2a1c08; text-shadow: 0 1px 0 rgba(255,230,160,.5); } .ty8-note.story .ty8-nt { color: #fff0c8; }
.ty8-lock { color: #ff9a80 !important; }
.ty8-pin.mini { padding: 4px 8px 5px; } .ty8-pin.mini .k8-label { color: #c88a78; }
.ty8-ai { width: 24px; height: 24px; }
.ty8-atx { display: flex; flex-direction: column; min-width: 0; } .ty8-atx span { white-space: normal; }
.ty8-al.bad .k8-label { color: #ffb0a0; }
/* pins over the cutaway */
.ty8-pin { position: absolute; left: 0; top: 0; padding: 6px 10px 7px; display: flex; flex-direction: column; align-items: center; gap: 2px; cursor: pointer; white-space: nowrap; transition: opacity .2s; }
.ty8-pin::after { content: ''; position: absolute; left: 50%; bottom: -10px; width: 2px; height: 10px; background: #b1b2aa; box-shadow: 1px 0 0 #2a2f32, -1px 0 0 #2a2f32; }
.ty8-ph { display: flex; gap: 5px; align-items: center; }
.ty8-pi { width: 18px; height: 18px; }
.ty8-pin.seal .k8-label { color: #ff9a80; } .ty8-pin.seal.next .k8-label { color: #ffe39a; }
.ty8-pin.seal.next { animation: ty8-bob 1.6s ease-in-out infinite; }
@keyframes ty8-bob { 50% { margin-top: -4px; } }
.ty8-pin.alarm .k8-label { color: #ffb0a0; }
.ty8-pc { display: flex; gap: 4px; align-items: center; } .ty8-pc canvas { width: 16px; height: 16px; }
.ty8-go { color: #6cff88 !important; }
.ty8-pb { width: 84px; height: 8px; background: #0a0c0e; box-shadow: inset 0 0 0 1px #1c2024; position: relative; overflow: hidden; }
.ty8-pb i { position: absolute; left: 0; top: 1px; bottom: 1px; background: repeating-linear-gradient(135deg, #ffd050 0 5px, #e0a030 5px 10px); }
/* the old hub chrome folds away while the tycoon UI is up */
.hd2.ty8-on .tabs, .hd2.ty8-on .ship, .hd2.ty8-on .stamps, .hd2.ty8-on .back { display: none !important; }
.hd2.ty8-on.ty8-vis > .tag:not(.khint), .hd2.ty8-on.ty8-vis > svg.ink { display: none !important; }
`;
  document.head.append(s);
}
