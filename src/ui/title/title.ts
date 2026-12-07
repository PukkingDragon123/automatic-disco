// THE TITLE (MENU v8). The cinematic backdrop (backdrop.ts: the MERIDIAN over the run's world, full resolution, through
// the game's post pipeline) behind a 2D kit UI, as V7 asks (a 2D menu with 3D elements, never a 3D room as the menu).
// Little text, by the user's direction: the ODDWORLD wordmark built from machined parts in 3D (mechLogo.ts: it
// assembles itself on the first reveal) over the programme line; the NAV: CONTINUE, NEW EXPEDITION, LOAD, SETTINGS,
// CODEX & CREDITS, QUIT (desktop only), each its name and a live PBR 3D icon (icons.ts) that spins up and lights when
// focused; CONTINUE shows the last save's card (picture and numbers); SUB-PANELS (kit panels) slide in beside the nav:
// NEW EXPEDITION (newgame.ts), LOAD (load.ts), SETTINGS (settings.ts), CODEX & CREDITS (codex.ts); a kit confirm box.
// Intro: from black the camera pushes in, the wordmark assembles, the nav slides in; any key or click skips it.
// Mouse, keyboard (arrows / WASD, Enter, Esc, hotkeys) and a controller (d-pad / stick, A, B, X, LB / RB) all work.
// Leaving: the UI slides away, the camera runs in at the hangar door, black, then the flow takes over.
import * as THREE from 'three';
import type { Screen } from '../../app/engine';
import type { Post } from '../../gfx/post';
import type { Flow } from '../../flow';
import { TitleBackdrop } from './backdrop';
import { MenuAmbience } from './audio';
import { ruleCanvas } from './logo';
import { type NavId, NavIcon } from './icons';
import { MechLogo } from './mechLogo';
import { panel, para, kv, status, keyHint, bindTip, type Panel, hideTip } from '../kit/panel';
import { mkey } from './mkit';
import { tpanel } from './housing';
import { uiSfx } from '../kit/sound';
import { installKitStyle } from '../kit/style';
import { ui } from '../kit';
import { settings, onSettings } from '../../settings';
import { desktop, quitGame } from '../../desktop';
import { installServices, renderScale } from './services';
import { ensureLegacy, latestSlot, hasLive, thumbOf, playedText, agoText, type SlotMeta } from './saves';
import { makePlanet } from '../../world/planet';
import { makeHub } from '../../space/base/flowHub';
import { shipLander } from '../../space/base/index';
import { settledLanding } from '../../empire/host';
import { TITLE_CSS } from './style';
import { DPR, setUiZoom, uiFont, planetStill } from './pview';
import { setMxRes } from '../kit/machine';
import { newGamePanel } from './newgame';
import { loadPanel } from './load';
import { settingsPanel } from './settings';
import { codexPanel } from './codex';
import pkg from '../../../package.json';

export interface TitlePanel { el: HTMLElement; key?(e: KeyboardEvent): boolean; pad?(b: PadBtn): boolean; dispose(): void; side?: number }
export type PadBtn = 'up' | 'down' | 'left' | 'right' | 'a' | 'b' | 'x' | 'lb' | 'rb';
export interface PanelCtx { title: TitleScreen; flow: Flow; close(): void }
export const VERSION = (pkg as { version?: string }).version ?? '0.0.0';
/** the difficulty presets (x100 multipliers on events, Earth's quotas and the rival programmes) */
export const DIFF_NAME: Record<number, string> = { 70: 'SURVEY', 100: 'STANDARD', 125: 'FRONTIER', 150: 'LAST LIGHT' };

interface Item { id: NavId; label: string; key: string; desc: () => string; on: () => boolean; el: HTMLElement; view: NavIcon | null; why?: () => string }
import { NavConsole } from './navConsole';

let styled = false, qaDone = false;
function style() { if (styled) return; styled = true; installKitStyle(); const s = document.createElement('style'); s.id = 'tt-css'; s.textContent = TITLE_CSS; document.head.append(s); }
const div = (cls: string, parent?: HTMLElement | null, text?: string) => { const e = document.createElement('div'); e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };
const ease = (t: number) => { t = Math.max(0, Math.min(1, t)); return 1 - Math.pow(1 - t, 3); };

export class TitleScreen implements Screen {
  readonly isTitle = true;
  readonly bd: TitleBackdrop;
  readonly amb = new MenuAmbience();
  readonly root: HTMLDivElement;
  private logo: HTMLDivElement; private nav: HTMLDivElement; private card: HTMLDivElement; private foot: HTMLDivElement; private host: HTMLDivElement;
  private items: Item[] = [];
  private focus = 0;
  phase: 'intro' | 'menu' | 'panel' | 'leave' = 'intro';
  private panel: TitlePanel | null = null; private panelId = '';
  private t = 0; private introT = 0; private introDur: number; private stage = 0;
  private fade = 1; private dim = 0;
  private off: (() => void)[] = [];
  private closed = false;
  private prevScale: number;
  private cardP: Panel | null = null;
  private last: SlotMeta | null;
  private padPrev: Record<string, boolean> = {}; private padRep = 0;
  private confirmEl: HTMLDivElement | null = null;

  constructor(readonly flow: Flow, readonly o: { quick?: boolean } = {}) {
    style();
    installServices(flow);
    ensureLegacy();
    this.last = hasLive() ? latestSlot() : null;
    const e = flow.engine;
    // the title draws a little sharper than the game on dense screens (it is cheap: one ship, one planet)
    this.prevScale = e.scale;
    const dpr = Math.max(1, devicePixelRatio || 1);
    e.scale = Math.max(renderScale(), settings.quality === 'low' ? 1 : Math.min(dpr, settings.quality === 'high' ? 2 : 1.5));
    e.resize();
    // the world under the ship: the last expedition's, else a fixed one
    this.bd = new TitleBackdrop(e.renderer, this.last?.planet ?? 31337);
    this.root = div('tt', ui()) as HTMLDivElement;
    this.zoom();
    div('tt-scrim', this.root);
    div('tt-grain', this.root);
    // ---- the logo
    this.logo = div('tt-logo', this.root) as HTMLDivElement;
    this.buildLogo();
    // ---- the nav
    this.nav = div('tt-nav', this.root) as HTMLDivElement;
    this.buildNav();
    // ---- the continue card, the news, the footer, the panel host
    this.card = div('tt-card', this.root) as HTMLDivElement;
    this.foot = div('tt-foot', this.root) as HTMLDivElement;
    this.host = div('tt-host', this.root) as HTMLDivElement;
    this.buildCard(); this.buildFoot();
    // ---- the intro
    let seen = false; try { seen = sessionStorage.getItem('tt.seen') === '1'; sessionStorage.setItem('tt.seen', '1'); } catch { /* private mode */ }
    const P = new URLSearchParams(location.search);
    this.introDur = o.quick || seen || P.has('tquick') ? 1.6 : 5.2;
    if (this.introDur < 2) { this.introT = 0.6; }
    this.bd.intro = 0;
    this.bindInput();
    this.off.push(onSettings((_s, ch) => { if (ch.includes('uiScale')) this.zoom(); if (ch.includes('quality') || ch.includes('renderScale')) this.rescale(); }));
    (window as unknown as { __title: TitleScreen }).__title = this;
    // QA: &tk=1 (skip the intro) &panel=new|load|settings|codex &focus=n
    if (!qaDone) {
      qaDone = true;
      if (P.has('tk')) this.skip();
      const pq = P.get('panel'); if (pq) { this.skip(); setTimeout(() => this.open(pq), 50); }
      if (P.has('focus')) setTimeout(() => this.setFocus(Number(P.get('focus')), false), 60);
    }
  }

  private z = 0;
  private zoom() {
    // the UI scales with the window in quarter steps (1280 x 720 = 1, 1600 x 900 = 1.25, 1920 x 1080 = 1.5,
    // 2560 x 1440 = 2); everything is drawn at that scale, not stretched: the 3D canvases at device ratio x zoom
    // (setUiZoom), the kit's boxes too (setMxRes), the text by the browser at its size
    const auto = Math.max(1, Math.min(2, Math.floor(Math.min(innerWidth / 1280, innerHeight / 720) * 4) / 4));
    const z = settings.uiScale ? Math.max(1, settings.uiScale / 2) : auto;
    this.root.style.zoom = String(z);
    // Alagard is crisp only at whole multiples of its 16 px grid on the device: the text sizes snap (uiFont), with
    // the ink outline in whole device px; --fk widens the columns that hold text when it draws bigger
    const F = uiFont(z), st = this.root.style;
    const ink = (p: number) => { const o: string[] = []; for (const y of [-p, 0, p]) for (const x of [-p, 0, p]) if (x || y) o.push(`${x}px ${y}px 0 var(--k7-ink)`); return o.join(', ') + `, ${p}px ${p * 2}px 0 var(--k7-ink)`; };
    st.setProperty('--f16', F.f16 + 'px'); st.setProperty('--l16', F.l16 + 'px'); st.setProperty('--ts16', ink(F.p16));
    st.setProperty('--f32', F.f32 + 'px'); st.setProperty('--l32', F.l32 + 'px'); st.setProperty('--ts32', ink(F.p32));
    st.setProperty('--fk', String(F.k));
    // the 3D views and housings repaint themselves at the new resolution (onUiZoom); the logo's rules here
    setUiZoom(z);
    setMxRes(Math.max(1, (devicePixelRatio || 1) * z));
    const key = z * (devicePixelRatio || 1);
    if (this.z && key !== this.z) this.repaintRules?.();
    this.z = key;
  }
  private repaintRules: (() => void) | null = null;
  private rescale() {
    const e = this.flow.engine, dpr = Math.max(1, devicePixelRatio || 1);
    e.scale = Math.max(renderScale(), settings.quality === 'low' ? 1 : Math.min(dpr, settings.quality === 'high' ? 2 : 1.5)); e.resize();
  }

  // ================================================================== building
  private mech: MechLogo | null = null;
  private console: NavConsole | null = null;
  private buildLogo() {
    const wrap = div('tt-wm', this.logo);
    try { this.mech = new MechLogo(620, 132); wrap.append(this.mech.view.cv); } catch (e) { console.error('mech logo', e); }
    const sub = div('tt-subl', this.logo);
    let l = ruleCanvas(64, true, DPR()), r = ruleCanvas(64, false, DPR());
    sub.append(l); div('k7-t16 tt-prog', sub, 'UNAA COLONISATION PROGRAMME'); sub.append(r);
    this.repaintRules = () => { const l2 = ruleCanvas(64, true, DPR()), r2 = ruleCanvas(64, false, DPR()); l.replaceWith(l2); r.replaceWith(r2); l = l2; r = r2; };
  }

  private buildNav() {
    const last = this.last;
    const defs: Omit<Item, 'el' | 'view'>[] = [
      { id: 'continue', label: 'CONTINUE', key: 'C', on: () => !!this.last,
        desc: () => (last ? `${last.place}, ${last.world}. Saved ${agoText(last.saved)}.` : 'No expedition in progress. Start a new one.'),
        why: () => 'No saved expedition yet.' },
      { id: 'new', label: 'NEW EXPEDITION', key: 'N', on: () => true, desc: () => 'Choose a world, a landing site and the odds, then drop.' },
      { id: 'load', label: 'LOAD EXPEDITION', key: 'L', on: () => true, desc: () => 'Every filed expedition: its world, settlements, time played.' },
      { id: 'settings', label: 'SETTINGS', key: 'O', on: () => true, desc: () => 'Display, audio, controls and gameplay.' },
      { id: 'codex', label: 'CODEX & CREDITS', key: 'X', on: () => true, desc: () => 'The programme, the ship, her crew, the rival blocs. Credits.' },
      ...(desktop ? [{ id: 'quit' as NavId, label: 'QUIT TO DESKTOP', key: 'Q', on: () => true, desc: () => 'Close ODDWORLD. Your expedition is saved on the ship.' }] : []),
    ];
    const primary = this.last ? 0 : 1;
    try { this.console = new NavConsole(defs.map((d) => d.id), primary, 440); this.nav.append(this.console.view.cv); } catch (e) { console.error('nav console', e); }
    defs.forEach((d, i) => {
      const el = div('tt-item' + (d.on() ? '' : ' dis') + (i === primary ? ' prim' : ''), this.nav);
      el.setAttribute('role', 'button'); el.setAttribute('aria-label', `${d.label}. ${d.desc()}`);
      el.style.setProperty('--i', String(i));
      el.dataset.id = d.id;
      const tx = div('tt-tx', el);
      div('k7-t32 tt-nm', tx, d.label);
      // the primary entry says where it leads (one short line)
      if (i === primary) div('k7-t16 tt-sub', tx, d.id === 'continue' && last ? `${last.place} · ${last.world} · ${agoText(last.saved)}` : 'Pick a world and drop');
      this.console?.setOff(i, !d.on());
      const it: Item = { ...d, el, view: null };
      this.items.push(it);
      el.addEventListener('pointerenter', () => { if (this.phase === 'leave' || this.phase === 'intro') return; this.setFocus(i, true); });
      el.addEventListener('click', () => { if (this.phase === 'intro') { this.skip(); return; } this.setFocus(i, false); this.activate(); });
      // folded to the socket rail (a panel is open), a socket names itself
      bindTip(el, () => (this.root.classList.contains('tt-open') ? { title: d.label } : null));
    });
    this.nav.style.height = (this.console?.height ?? 400) + 'px';
    this.focus = this.items.findIndex((x) => x.on());
    if (this.focus < 0) this.focus = 1;
  }

  /** the last save's card beside CONTINUE: its picture, the world and the settlement, the numbers */
  private buildCard() {
    const m = this.last; if (!m) return;
    const p = tpanel({ title: 'LAST EXPEDITION', tone: 'dark', serial: 'LOG ' + String(m.run % 100000).padStart(5, '0'), hazard: false, cls: 'tt-cardp' });
    this.cardP = p; this.card.append(p.el);
    const shot = div('tt-shot', p.body);
    const th = thumbOf(m.id);
    if (th) { const im = document.createElement('img'); im.src = th; im.alt = ''; shot.append(im); }
    else {
      // no picture yet (never saved on the planet): the world itself, rendered at full resolution
      const st = planetStill(makePlanet(m.planet), 306, 168); if (st) shot.append(st);
    }
    div('tt-shot-tag k7-t16', shot, m.tier === 'ship' ? 'ABOARD' : m.tier.toUpperCase());
    const name = para(m.place); name.classList.add('tt-cname'); p.body.append(name);
    p.body.append(para(`${m.world} · ${DIFF_NAME[m.difficulty] ?? 'CUSTOM'}`, { dim: true }));
    p.body.append(kv('Played', playedText(m.played)).el);
    p.body.append(kv('Settlements', m.settlements || '—').el);
    p.body.append(kv('Population', m.population || '—').el);
    p.body.append(kv('Saved', agoText(m.saved)).el);
  }

  private buildFoot() {
    const fp = tpanel({ tone: 'dark', head: 8, foot: 8, side: 10, lamps: false, hazard: false, cls: 'tt-footp' });
    this.foot.append(fp.el);
    const f = fp.body;
    const ver = div('k7-t16 tt-ver', f);
    ver.textContent = `ODDWORLD ${VERSION} · ${desktop ? 'DESKTOP' : 'BROWSER'}`;
    div('tt-lnk', ver);
    const keys = div('tt-keys', f);
    keys.append(keyHint('↑ ↓', 'choose'), keyHint('ENTER', 'open'), keyHint('ESC', 'back'));
  }

  // ================================================================== focus and activation
  private setFocus(i: number, sound: boolean) {
    if (i < 0 || i >= this.items.length) return;
    const was = this.focus;
    this.focus = i;
    this.items.forEach((it, k) => { it.el.classList.toggle('on', k === i); it.view?.hot(k === i); });
    const el = this.items[i].el;
    this.console?.setFocus(i);
    this.card.classList.toggle('on', this.items[i].id === 'continue' && !!this.last && this.phase === 'menu');
    if (this.items[i].id === 'continue' && this.last) this.card.style.top = Math.round(this.nav.offsetTop + el.offsetTop - 10) + 'px';
    if (sound && was !== i) { uiSfx('hover', 0.5); uiSfx('tick', 0.25, 1.3); }
  }
  private activate() {
    const it = this.items[this.focus]; if (!it || this.phase === 'leave') return;
    if (!it.on()) { uiSfx('error', 0.5); it.el.classList.remove('deny'); void it.el.offsetWidth; it.el.classList.add('deny'); return; }
    this.console?.press(this.focus);
    uiSfx('confirm', 0.6);
    if (it.id === 'continue') this.resume();
    else if (it.id === 'quit') this.confirmQuit();
    else this.open(it.id);
  }

  // ================================================================== panels
  open(id: string) {
    if (this.phase === 'leave') return;
    if (this.panelId === id) { this.close(); return; }
    const make: Record<string, (c: PanelCtx) => TitlePanel> = { new: newGamePanel, load: loadPanel, settings: settingsPanel, codex: codexPanel };
    const f = make[id]; if (!f) return;
    this.closePanel(true);
    const ctx: PanelCtx = { title: this, flow: this.flow, close: () => this.close() };
    let p: TitlePanel;
    try { p = f(ctx); } catch (e) { console.error('title panel', id, e); return; }
    this.panel = p; this.panelId = id; this.phase = 'panel';
    p.el.classList.add('tt-pane');
    this.host.append(p.el);
    requestAnimationFrame(() => p.el.classList.add('in'));
    this.root.classList.add('tt-open'); this.console?.setCompact(true);
    const fi = this.items.findIndex((it) => it.id === id); if (fi >= 0) this.setFocus(fi, false);
    this.items.forEach((it) => it.el.classList.toggle('latched', it.id === id));
    this.card.classList.remove('on');
    this.bd.side = p.side ?? 1;
    uiSfx('swishIn', 0.55); uiSfx('metalClose', 0.18, 1.4);
  }
  close() {
    if (!this.panel) return;
    this.closePanel(false);
    this.phase = 'menu';
    this.root.classList.remove('tt-open'); this.console?.setCompact(false);
    this.items.forEach((it) => it.el.classList.remove('latched'));
    this.bd.side = 0;
    uiSfx('swishOut', 0.5);
    this.setFocus(this.focus, false);
  }
  private closePanel(instant: boolean) {
    const p = this.panel; if (!p) return;
    this.panel = null; this.panelId = ''; hideTip();
    p.el.classList.remove('in'); p.el.classList.add('out');
    setTimeout(() => { try { p.dispose(); } catch (e) { console.error(e); } p.el.remove(); }, instant ? 0 : 260);
  }
  /** the world the NEW EXPEDITION panel is looking at goes under the ship */
  showWorld(seed: number) { try { this.bd.setWorld(makePlanet(seed)); } catch (e) { console.error(e); } }

  // ================================================================== confirm (quit)
  confirm(o: { title: string; text: string; yes: string; no?: string; tone?: 'red' | 'yellow'; then: () => void }) {
    this.confirmEl?.remove();
    const veil = div('tt-veil', this.root) as HTMLDivElement; this.confirmEl = veil;
    const p = tpanel({ title: o.title, tone: 'gun', cls: 'tt-confirm' });
    veil.append(p.el);
    p.body.append(para(o.text));
    const row = div('tt-crow', p.body);
    const no = mkey(o.no ?? 'STAY', () => done(false), { tone: 'cream', lamp: false, w: 150, h: 38 });
    const yes = mkey(o.yes, () => done(true), { tone: o.tone ?? 'red', lamp: 'red', w: 190, h: 38, hazard: true });
    row.append(no, yes);
    const done = (ok: boolean) => { veil.remove(); this.confirmEl = null; uiSfx(ok ? 'confirm' : 'back', 0.5); if (ok) o.then(); };
    veil.addEventListener('pointerdown', (e) => { if (e.target === veil) done(false); });
    (veil as unknown as { _done: (ok: boolean) => void })._done = done;
    uiSfx('open', 0.5);
  }
  private confirmQuit() {
    this.confirm({ title: 'QUIT TO DESKTOP', text: hasLive() ? 'Close ODDWORLD? Your expedition was filed on the ship when you last saved; anything since then stays behind.' : 'Close ODDWORLD and return to the desktop?', yes: 'QUIT', then: () => { this.amb.stop(0.4); this.fadeTo(1, 0.5); setTimeout(() => { if (!quitGame()) this.fadeTo(0, 0.4); }, 520); } });
  }

  // ================================================================== leaving for the game
  /** CONTINUE: load the live save and go back where it was (the settlement, else aboard) */
  resume() {
    const f = this.flow;
    if (!f.loadSave()) { uiSfx('error', 0.5); return; }
    const run = f.run!, planet = f.planet!;
    const emp = (run as unknown as { empire?: { live?: number; seat?: number; settlements?: { id: number; region: number }[] } }).empire;
    const s = emp?.settlements?.find((x) => x.id === emp.live) ?? emp?.settlements?.find((x) => x.id === emp?.seat) ?? emp?.settlements?.[0];
    const r = s ? planet?.regions[s.region] : null;
    this.leave('fade', () => {
      if (r && settledLanding(run, r)) shipLander()?.land(planet.seed, r);
      else boardShip(f, { inside: true });
    });
  }
  /** NEW EXPEDITION's launch (newgame.ts): the run, the odds, the world, then the ship (story) or the pod (drop) */
  launch(cfg: { seed: number; difficulty: number; world: number; region: number | null; mode: 'board' | 'drop' }) {
    const f = this.flow;
    f.startRun(cfg.seed);
    f.run!.flags['difficulty'] = cfg.difficulty;
    f.run!.flags['meta.created'] = Math.round(Date.now() / 1000);
    // the landing site goes with the run: DROP NOW uses it at once, BOARD hands it to the bridge monitor (prefSite)
    if (cfg.region !== null) { f.run!.flags['site.world'] = cfg.world; f.run!.flags['site.region'] = cfg.region + 1; }
    f.choosePlanet(cfg.world);
    const region = cfg.region !== null ? f.planet!.regions.find((r) => r.id === cfg.region) ?? null : null;
    this.leave('launch', () => {
      if (cfg.mode === 'drop' && region) shipLander()?.land(cfg.world, region);
      else boardShip(f, { newGame: true });
    });
  }
  /** LOAD's slot was put back as the live save: go */
  loaded() { this.resume(); }

  private leave(kind: 'launch' | 'fade', then: () => void) {
    if (this.phase === 'leave') return;
    this.phase = 'leave';
    this.closePanel(false); this.confirmEl?.remove();
    this.root.classList.add('tt-leave');
    this.amb.swell(); this.amb.stop(kind === 'launch' ? 2.6 : 1.2);
    uiSfx('swishOut', 0.6);
    const T = kind === 'launch' ? 2.4 : 1.0;
    const t0 = performance.now();
    const step = () => {
      if (this.closed) return;
      const k = (performance.now() - t0) / 1000 / T;
      if (kind === 'launch') { this.bd.launch = k; this.fade = Math.max(0, Math.min(1, (k - 0.55) / 0.45)); }
      else this.fade = Math.min(1, k);
      if (k < 1) requestAnimationFrame(step);
      else {
        // a black veil carries over the switch, then lifts off the next screen
        const veil = document.createElement('div'); veil.className = 'tt-black'; document.body.append(veil);
        try { then(); } catch (e) { console.error('title leave', e); }
        setTimeout(() => { veil.classList.add('off'); setTimeout(() => veil.remove(), 900); }, 120);
      }
    };
    requestAnimationFrame(step);
  }
  private fading = false;
  private fadeTo(v: number, s: number) { this.fading = v > 0; const a = this.fade, t0 = performance.now(); const st = () => { const k = Math.min(1, (performance.now() - t0) / 1000 / s); this.fade = a + (v - a) * k; if (k < 1 && !this.closed) requestAnimationFrame(st); }; requestAnimationFrame(st); }

  // ================================================================== input
  private bindInput() {
    const cv = this.flow.engine.canvas;
    const move = (e: PointerEvent) => { this.bd.point((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1)); };
    const down = (e: PointerEvent) => { if (this.phase === 'intro') { this.skip(); e.stopPropagation(); } };
    const key = (e: KeyboardEvent) => {
      if (this.closed) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (this.phase === 'intro') { this.skip(); e.preventDefault(); return; }
      if (this.phase === 'leave') return;
      if (this.confirmEl) { if (e.key === 'Escape') (this.confirmEl as unknown as { _done: (ok: boolean) => void })._done(false); if (e.key === 'Enter') (this.confirmEl as unknown as { _done: (ok: boolean) => void })._done(true); e.preventDefault(); return; }
      if (this.panel) {
        if (this.panel.key?.(e)) { e.preventDefault(); return; }
        if (e.key === 'Escape') { e.preventDefault(); this.close(); return; }
        if (tag === 'INPUT') return;
        const dir = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as Record<string, PadBtn>)[e.key];
        if (dir) { e.preventDefault(); this.panelNav(dir); return; }
        if (e.key === 'Enter' && this.pfocus) { e.preventDefault(); this.pfocus.click(); return; }
        return;
      }
      if (tag === 'INPUT') return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === 'ArrowUp' || k === 'w') { e.preventDefault(); this.step(-1); return; }
      if (k === 'ArrowDown' || k === 's') { e.preventDefault(); this.step(1); return; }
      if (k === 'Enter' || k === ' ') { e.preventDefault(); this.activate(); return; }
      const i = this.items.findIndex((it) => it.key.toLowerCase() === k);
      if (i >= 0) { this.setFocus(i, true); this.activate(); }
    };
    cv.addEventListener('pointermove', move); addEventListener('pointermove', move);
    addEventListener('pointerdown', down, { capture: true }); addEventListener('keydown', key);
    const rs = () => { this.zoom(); this.setFocus(this.focus, false); };
    addEventListener('resize', rs);
    this.off.push(() => { cv.removeEventListener('pointermove', move); removeEventListener('pointermove', move); removeEventListener('pointerdown', down, { capture: true }); removeEventListener('keydown', key); removeEventListener('resize', rs); });
  }
  private step(d: number) {
    let i = this.focus;
    for (let n = 0; n < this.items.length; n++) { i = (i + d + this.items.length) % this.items.length; break; }
    this.setFocus(i, true);
  }
  /** controller / arrow navigation inside a panel: the nearest control in that direction */
  private pfocus: HTMLElement | null = null;
  private panelNav(dir: PadBtn) {
    const p = this.panel; if (!p) return;
    const els = [...p.el.querySelectorAll<HTMLElement>('button, input, [data-nav]')].filter((x) => x.offsetParent && !(x as HTMLButtonElement).disabled);
    if (!els.length) return;
    const cur = this.pfocus && els.includes(this.pfocus) ? this.pfocus : null;
    let next: HTMLElement | null = null;
    if (!cur) next = els[0];
    else {
      const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let best = 1e9;
      for (const x of els) {
        if (x === cur) continue;
        const q = x.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
        const along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy, across = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
        if (along <= 4) continue;
        const score = along + across * 2.2;
        if (score < best) { best = score; next = x; }
      }
    }
    if (!next) return;
    this.pfocus?.classList.remove('tt-pf');
    this.pfocus = next; next.classList.add('tt-pf');
    next.scrollIntoView({ block: 'nearest' });
    if (next.tagName === 'INPUT') next.focus();
    uiSfx('hover', 0.4);
  }
  /** the controller, polled each frame */
  private pollPad(dt: number) {
    const pads = navigator.getGamepads?.() ?? []; const gp = [...pads].find((p) => p && p.connected); if (!gp) return;
    const b = (i: number) => !!gp.buttons[i]?.pressed;
    const ay = gp.axes[1] ?? 0, ax = gp.axes[0] ?? 0;
    const st: Record<string, boolean> = { up: b(12) || ay < -0.6, down: b(13) || ay > 0.6, left: b(14) || ax < -0.6, right: b(15) || ax > 0.6, a: b(0), b: b(1), x: b(2), lb: b(4), rb: b(5) };
    this.padRep -= dt;
    for (const [k, on] of Object.entries(st)) {
      const was = this.padPrev[k];
      const fire = on && (!was || (['up', 'down', 'left', 'right'].includes(k) && this.padRep <= 0));
      if (fire) { this.padRep = was ? 0.12 : 0.38; this.pad(k as PadBtn); }
      this.padPrev[k] = on;
    }
  }
  private pad(k: PadBtn) {
    if (this.phase === 'intro') { this.skip(); return; }
    if (this.phase === 'leave') return;
    if (this.confirmEl) { const d = (this.confirmEl as unknown as { _done: (ok: boolean) => void })._done; if (k === 'a') d(true); if (k === 'b') d(false); return; }
    if (this.panel) {
      if (this.panel.pad?.(k)) return;
      if (k === 'b') { this.close(); return; }
      if (k === 'a') { this.pfocus?.click(); return; }
      if (k === 'up' || k === 'down' || k === 'left' || k === 'right') this.panelNav(k);
      return;
    }
    if (k === 'up') this.step(-1); else if (k === 'down') this.step(1); else if (k === 'a') this.activate();
  }

  // ================================================================== the intro
  /** jump the intro to its end */
  skip() { if (this.phase !== 'intro') return; this.introT = this.introDur; this.applyStage(9); this.mech?.done(); }
  private applyStage(n: number) {
    while (this.stage < n) {
      this.stage++;
      if (this.stage === 1) { this.root.classList.add('s-logo'); if (n < 9 && this.introDur > 2) this.mech?.assemble(); }
      if (this.stage === 2) this.root.classList.add('s-sub');
      if (this.stage === 3) { this.root.classList.add('s-nav'); }
      if (this.stage === 4) { this.root.classList.add('s-foot'); this.phase = this.panel ? 'panel' : 'menu'; this.setFocus(this.focus, false); }
    }
  }

  // ================================================================== the frame
  update(dt: number) {
    if (this.closed) return;
    this.t += dt;
    const D = this.introDur;
    if (this.introT < D) this.introT = Math.min(D, this.introT + dt);
    if (this.phase !== 'leave' && !this.fading) this.fade = Math.max(0, 1 - Math.max(0, this.introT - (D > 2 ? 0.4 : 0)) / (D > 2 ? 2.6 : 0.9));
    if (this.phase === 'intro' || this.stage < 4) {
      const k = this.introT / D;
      if (k > 0.36) this.applyStage(1);
      if (k > 0.5) this.applyStage(2);
      if (k > 0.6) this.applyStage(3);
      if (k >= 1) this.applyStage(4);
    }
    this.bd.intro = ease(Math.min(1, this.introT / this.introDur));
    this.dim += ((this.panel ? 0.38 : 0) - this.dim) * (1 - Math.exp(-dt * 5));
    this.pollPad(dt);
    if (this.console) this.items.forEach((it, i) => {
      const open = this.root.classList.contains('tt-open');
      const r = open ? this.console!.socketRect(i) : this.console!.labelRect(i);
      const st = it.el.style; st.left = Math.round(r.x) + 'px'; st.top = Math.round(r.y) + 'px'; st.width = Math.round(r.w) + 'px'; st.height = Math.round(r.h) + 'px';
    });
    const e = this.flow.engine;
    this.bd.update(dt, e.w, e.h);
  }
  render(post: Post, t: number) { this.bd.render(post, t, Math.min(1, this.fade + this.dim * (1 - this.fade))); }
  resize(w: number, h: number) { if (!this.closed) this.bd.layout(w / Math.max(1, h)); }
  dispose() {
    if (this.closed) return;
    this.closed = true;
    this.off.forEach((f) => f()); this.off = [];
    this.amb.stop(0.6);
    hideTip();
    try { this.panel?.dispose(); } catch { /* */ }
    for (const it of this.items) it.view?.dispose();
    this.console?.dispose();
    this.cardP?.dispose(); this.mech?.dispose();
    this.root.remove();
    this.bd.dispose();
    setMxRes(1); setUiZoom(1);
    const e = this.flow.engine;
    e.post.U.uFade.value = 0;
    e.scale = renderScale(); void this.prevScale;
    setTimeout(() => e.resize(), 0);
  }
}

/** board the MERIDIAN (the ship hub): a new game boards from outside (the roof lifts, the intro plays); a continue
 *  starts inside. Backing out of the ship to its exterior brings the title back. */
export function boardShip(flow: Flow, o: { newGame?: boolean; inside?: boolean } = {}) {
  const hub = makeHub(flow, { isNewGame: !!o.newGame, inside: !!o.inside });
  flow.engine.setScreen(hub);
  hubToTitle(flow, hub);
  if (!o.inside) void hub.board();
}
/** the hub's exterior is the title's: when the player backs out of the ship, the title comes back */
export function hubToTitle(flow: Flow, hub: { mode: string; onUpdate(fn: (dt: number, t: number) => void): () => void }) {
  let inside = false, outT = 0;
  hub.onUpdate((dt) => {
    if (hub.mode === 'overview' || hub.mode === 'room') inside = true;
    if (inside && hub.mode === 'exterior') { outT += dt; if (outT > 1.2 && flow.engine.screen === (hub as unknown)) { inside = false; flow.title({ quick: true }); } }
  });
}
void THREE;
