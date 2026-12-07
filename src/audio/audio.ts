// The game's sound (AUDIO v8: recorded samples only, nothing synthesised). Each event id plays one of a few recorded
// variants (public/sfx/game, the UI kit's public/sfx/ui, voices in public/sfx/voice; CC0, credited in CREDITS.md)
// with a little pitch and gain randomisation, through sfx / music / ambience buses that follow the player's volume
// settings, some with a send into a reverb on a recorded impulse response (a long stone hall). While the planet game runs (it calls setNight every frame) a recorded wind bed and a night-insect bed
// crossfade with the daylight, and CC0 ambient tracks (public/music) play now and then with silence between them.
import { settings, onSettings } from '../settings';
import { Bank, pick, vars, jit } from './samples';
let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, ambBus: GainNode, verbIn: GainNode;
const bank = new Bank(() => ctx);
export const vol = { master: 0.8, sfx: 0.9, music: 0.55, amb: 0.6 };
// the player's volume settings (src/settings.ts) drive the buses
const fromSettings = () => { vol.master = settings.master; vol.sfx = settings.sfx; vol.music = settings.music; vol.amb = 0.6 * Math.max(settings.music, settings.sfx); };
fromSettings();
onSettings((_s, ch) => { if (ch.some((k) => k === 'master' || k === 'music' || k === 'sfx')) { fromSettings(); setVolumes(); } });
let started = false;
let muffleF: BiquadFilterNode | null = null, muffleK = 0;
/** muffle everything (0 open .. 1 deep under water): a lowpass sweeping down from the full band */
export function setMuffle(k: number) {
  k = Math.max(0, Math.min(1, k));
  if (Math.abs(k - muffleK) < 0.01 || !ctx || !muffleF) { muffleK = k; return; }
  muffleK = k;
  muffleF.frequency.setTargetAtTime(22000 * Math.pow(420 / 22000, k), ctx.currentTime, 0.08);
}

// ------------------------------------------------------------------ the sounds: event id -> recorded variants
const G = 'sfx/game/', U = 'sfx/ui/', V = 'sfx/voice/';
interface Def {
  f: string[]; g: number;
  /** base playback rate */ r?: number;
  /** k (size) scales the rate as k^-e: bigger = lower */ e?: number;
  /** pitch jitter (fraction) */ j?: number;
  /** a second layer played with it */ l?: string[]; lg?: number; lr?: number;
  /** reverb send */ w?: number;
}
const D: Record<string, Def> = {
  hover: { f: [U + 'ui_tick_1', U + 'ui_tick_2'], g: 0.3, r: 1.1 },
  click: { f: vars(U + 'ui_click_', 3), g: 0.7 },
  deny: { f: vars(U + 'ui_error_', 4), g: 0.5 },
  open: { f: [U + 'ui_open_1', U + 'ui_max_1', U + 'ui_max_2'], g: 0.5 },
  close: { f: [U + 'ui_close_1', U + 'ui_min_1', U + 'ui_min_2'], g: 0.5 },
  done: { f: vars(U + 'ui_confirm_', 4), g: 0.3 },
  'qte-good': { f: [U + 'ui_confirm_2', U + 'ui_select_2'], g: 0.48 },
  'qte-bad': { f: [U + 'ui_error_2', U + 'ui_error_4'], g: 0.48 },
  'qte-tick': { f: [U + 'ui_tick_3'], g: 0.28, r: 1.2 },
  'spawn-alarm': { f: [G + 'alarm_1'], g: 0.2, j: 0.02, w: 0.2 },
  squelch: { f: vars(G + 'squelch_', 4), g: 0.85, e: 0.7, w: 0.12 },
  grow: { f: vars(G + 'grow_', 3), g: 0.36, w: 0.2 },
  crack: { f: vars(G + 'crack_', 4), g: 0.9, e: 0.6, w: 0.1 },
  hit: { f: vars(G + 'hit_', 4), g: 0.8, e: 0.6 },
  // physics felling (src/world/fell.ts): the hinge wood creaking as a cut tree leans, the crash of it coming down
  'tree-creak': { f: vars(G + 'tree_creak_', 2), g: 0.8, e: 0.3, j: 0.06, w: 0.2 },
  'tree-crash': { f: vars(G + 'tree_crash_', 4), g: 1, e: 0.35, j: 0.08, w: 0.3 },
  /** a charge going off (the cinematics' recorded booms) */
  blast: { f: vars('sfx/cine/boom_', 3), g: 1, e: 0.4, j: 0.06, w: 0.45 },
  zap: { f: vars(G + 'zap_', 3), g: 0.48, w: 0.2 },
  pulse: { f: vars(G + 'pulse_', 2), g: 0.5, j: 0.06, w: 0.35 },
  tendril: { f: vars(G + 'tendril_', 2), g: 0.38, w: 0.15 },
  absorb: { f: vars(G + 'absorb_', 2), g: 0.34, w: 0.3 },
  build: { f: vars(G + 'build_', 3), g: 0.4, w: 0.2 },
  birth: { f: vars(G + 'birth_', 2), g: 0.65, l: vars(G + 'call_s_', 5), lg: 0.2, lr: 1.3, w: 0.15 },
  death: { f: vars(G + 'die_', 4), g: 0.42, e: 0.55, w: 0.2 },
  roar: { f: vars(G + 'roar_', 4), g: 0.5, r: 0.88, j: 0.08, w: 0.4 },
  callS: { f: vars(G + 'call_s_', 5), g: 0.36, e: 0.5, w: 0.15 },
  callL: { f: vars(G + 'call_l_', 5), g: 0.36, e: 0.45, w: 0.2 },
};
const ALL = Object.values(D).flatMap((d) => [...d.f, ...(d.l ?? [])]).concat(vars(V + 'm_', 8), vars(V + 'f_', 8));
/** a sound definition (recorded variants under public/, without '.mp3'; gain, rate, size exponent, jitter, layer, reverb) */
export type SfxDef = Def;
/** more recorded sounds from another module (fauna: src/life/abilities/sounds.ts); an id already defined is kept */
export function defineSfx(defs: Record<string, Def>) {
  for (const k in defs) {
    if (D[k]) continue;
    D[k] = defs[k];
    const f = [...defs[k].f, ...(defs[k].l ?? [])];
    if (started) bank.preload(f); else ALL.push(...f);
  }
}

function init() {
  if (ctx) return;
  try { ctx = new AudioContext(); } catch { return; }
  master = ctx.createGain(); master.gain.value = vol.master;
  // a lowpass on the way out: open, or muffled under water (setMuffle, src/ocean)
  muffleF = ctx.createBiquadFilter(); muffleF.type = 'lowpass'; muffleF.frequency.value = 22000; muffleF.Q.value = 0.7;
  master.connect(muffleF); muffleF.connect(ctx.destination);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(comp);
  musicBus = ctx.createGain(); musicBus.gain.value = vol.music; musicBus.connect(comp);
  ambBus = ctx.createGain(); ambBus.gain.value = vol.amb; ambBus.connect(comp);
  // reverb: The Knights Hall, Valletta (johnnyguitar01, CC0), a recorded impulse response
  const verb = bank.reverb('sfx/amb/ir_hall', ctx); verbIn = ctx.createGain(); verbIn.gain.value = 0.5; verbIn.connect(verb); verb.connect(comp);
}
export function unlockAudio() {
  init();
  if (ctx && ctx.state === 'suspended') ctx.resume();
  if (ctx && !started) { started = true; bank.preload(ALL); }
}
// (capture: a screen that stops a click's propagation must not keep the game silent)
addEventListener('pointerdown', unlockAudio, { capture: true });
addEventListener('keydown', unlockAudio, { capture: true });
export function setVolumes() { if (!ctx) return; master.gain.value = vol.master; sfxBus.gain.value = vol.sfx; musicBus.gain.value = vol.music; ambBus.gain.value = vol.amb; }

const now = () => ctx!.currentTime;
const clampR = (r: number) => Math.max(0.4, Math.min(2.5, r));
function fire(d: Def, key: string, k: number, v: number, rate = 1) {
  const r = clampR((d.r ?? 1) * rate * (d.e ? Math.pow(k, -d.e) : 1) * jit(d.j ?? 0.1));
  const send = d.w ? { node: verbIn, gain: d.w } : undefined;
  bank.play(pick(d.f, key), sfxBus, { vol: d.g * v * jit(0.15), rate: r, send });
  if (d.l) bank.play(pick(d.l, key + '+'), sfxBus, { vol: (d.lg ?? 0.3) * v, rate: clampR((d.lr ?? 1) * jit(0.12)), at: now() + 0.06, send });
}

const lastSfx: Record<string, number> = {};
/** play a named sound; k scales pitch/size (bigger creature = lower), v volume */
export function sfx(name: string, k = 1, v = 1) {
  if (!ctx || ctx.state !== 'running' || !(v > 0.002) || !(k > 0)) return;
  const t = now();
  if ((lastSfx[name] ?? 0) > t - 0.035) return;
  lastSfx[name] = t;
  if (name === 'call') { fire(k < 0.8 ? D.callS : D.callL, 'call', k, v); return; }
  const d = D[name]; if (d) fire(d, name, k, v);
}

/** the researcher's voice: a murmur of recorded gibberish syllables that follows the syllables of the line */
export function voice(text: string, pitch = 1) {
  if (!ctx || ctx.state !== 'running') return 0;
  const fem = pitch >= 1.15, set = vars(V + (fem ? 'f_' : 'm_'), 8), base = clampR(pitch / (fem ? 1.3 : 0.92));
  const t0 = now();
  let t = t0;
  const words = text.split(/\s+/).slice(0, 40);
  for (const w of words) {
    const syl = Math.max(1, Math.round(w.replace(/[^aeiouy]/gi, '').length * 0.8));
    for (let s = 0; s < syl; s++) {
      const q = w.endsWith('?') && s === syl - 1 ? 1.12 : 1;
      bank.play(pick(set, 'voice'), sfxBus, { vol: fem ? 0.5 : 0.65, rate: base * q * jit(0.1), at: t, dur: 0.16, attack: 0.006, release: 0.05 });
      t += 0.085 + Math.random() * 0.03;
    }
    t += /[.,!?]$/.test(w) ? 0.16 : 0.05;
  }
  return t - t0;
}

/** a held ambient bed (src/juice: the rain) on the ambience bus, its level eased: bed.set(v) (0 = silent; it starts at
 *  the first v > 0 once audio runs and stops itself after a while at 0) */
export function ambBed(path: string) {
  let h: ReturnType<Bank['loop']> | null = null, v = 0, idle = 0;
  return {
    set(nv: number) {
      nv = Math.max(0, Math.min(1.5, nv));
      if (!ctx || ctx.state !== 'running') return;
      if (nv > 0.01 && !h) { h = bank.loop(path, ambBus, { vol: 0, xf: 2, fadeIn: 0.05 }); v = -1; }
      if (!h) return;
      if (Math.abs(nv - v) > 0.01) { v = nv; h.gain.gain.cancelScheduledValues(ctx.currentTime); h.gain.gain.setTargetAtTime(nv, ctx.currentTime, 0.6); }
      if (nv <= 0.01) { if (++idle > 600) { h.stop(1); h = null; idle = 0; } } else idle = 0;
    },
    stop() { h?.stop(1.5); h = null; },
  };
}

// ------------------------------------------------------------------ ambience + music (while the planet game runs)
let nightK = 0, applied = -1, lastNight = -1e9, live = false, watch = 0;
let wind: ReturnType<Bank['loop']> | null = null, night: ReturnType<Bank['loop']> | null = null;
function bedLevels() {
  if (!ctx) return;
  wind?.gain.gain.setTargetAtTime(0.55 - nightK * 0.25, ctx.currentTime, 0.8);
  night?.gain.gain.setTargetAtTime(0.08 + nightK * 0.55, ctx.currentTime, 0.8);
}
function startAmbience() {
  if (!ctx || live) return;
  live = true;
  wind = bank.loop('sfx/amb/wind_day', ambBus, { vol: 0.55 - nightK * 0.25, xf: 3, fadeIn: 3 });
  night = bank.loop('sfx/amb/night', ambBus, { vol: 0.08 + nightK * 0.55, xf: 3, fadeIn: 3 });
  music.arm(22 + Math.random() * 20);
  // the planet bed fades out once the game stops calling setNight (left for the title, the ship)
  watch = window.setInterval(() => { if (performance.now() - lastNight > 2500) stopAmbience(); }, 500);
}
function stopAmbience() {
  if (!live) return;
  live = false; clearInterval(watch);
  wind?.stop(2); night?.stop(2); wind = night = null;
  music.stop(2.5);
}
/** daylight (0 day .. 1 night); called every frame by the planet game, which keeps its ambience alive */
export function setNight(k: number) {
  lastNight = performance.now();
  nightK = k;
  if (!ctx || ctx.state !== 'running') return;
  if (!live) { applied = k; startAmbience(); } else if (Math.abs(k - applied) > 0.02) { applied = k; bedLevels(); }
}

// CC0 ambient tracks, streamed (not decoded whole) through the music bus, with long silences between them
const TRACKS = ['music/explore_1', 'music/explore_2', 'music/explore_3'];
let mood = 0;
/** 0 calm (the tracks in turn) .. 1+ darker (the last track more often) */
export function setMood(m: number) { mood = m; }
const music = {
  el: null as HTMLAudioElement | null, node: null as MediaElementAudioSourceNode | null, g: null as GainNode | null,
  timer: 0, next: Math.floor(Math.random() * TRACKS.length),
  arm(sec: number) { clearTimeout(this.timer); this.timer = window.setTimeout(() => this.play(), sec * 1000); },
  play() {
    if (!ctx || !live) return;
    this.stop(0);
    const i = mood > 0 && Math.random() < 0.6 ? TRACKS.length - 1 : this.next; this.next = (i + 1) % TRACKS.length;
    const el = new Audio(); el.preload = 'auto';
    el.src = (import.meta.env.BASE_URL ?? '/') + TRACKS[i] + '.mp3';
    try {
      const node = ctx.createMediaElementSource(el), g = ctx.createGain();
      g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(0.7, ctx.currentTime + 4);
      node.connect(g); g.connect(musicBus);
      this.el = el; this.node = node; this.g = g;
      el.onended = () => { this.stop(0); if (live) this.arm(70 + Math.random() * 90); };
      el.onerror = () => { this.stop(0); };
      void el.play().catch(() => { this.stop(0); if (live) this.arm(30); });
    } catch { /* no media element audio */ }
  },
  stop(fade: number) {
    clearTimeout(this.timer);
    const el = this.el, node = this.node, g = this.g; this.el = null; this.node = null; this.g = null;
    if (!el) return;
    const end = () => { try { el.pause(); el.removeAttribute('src'); el.load(); } catch { /* gone */ } node?.disconnect(); g?.disconnect(); };
    if (fade > 0 && ctx && g) { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setValueAtTime(g.gain.value, ctx.currentTime); g.gain.linearRampToValueAtTime(0, ctx.currentTime + fade); setTimeout(end, fade * 1000 + 50); }
    else end();
  },
};
