// Cinematic and launch-control sound (AUDIO v8: recorded samples only, nothing synthesised): the heavy machinery of
// the UNAA control room and the cutscenes. A submarine dive klaxon, lever and contactor clunks, relays, servo motors,
// walkie-talkie beeps and squelch, the pad microphone of a real launch (NASA, public domain), fireworks booms, a Geiger
// counter, a heartbeat, orchestral hits and a cello sting, typewriter keys, a dot-matrix feed, steam, and looped beds
// (dread drone, jet idle, fire, radio hiss, lab room tone, night insects). Files in public/sfx/cine and public/sfx/amb,
// credited in CREDITS.md; each id picks one of its variants with a little pitch and gain randomisation.
import { settings, onSettings } from '../settings';
import { Bank, pick, vars, jit, type LoopHandle } from '../audio/samples';
let ctx: AudioContext | null = null;
let out: GainNode;
const bank = new Bank(() => ctx);
export const cineVol = { k: 0.9 };

export type CineSfx =
  | 'klaxon' | 'lever' | 'leverLock' | 'relay' | 'switch' | 'cover' | 'button' | 'servo' | 'hover' | 'tick' | 'beep' | 'beepHi' | 'ignite' | 'launch'
  | 'thrust' | 'boom' | 'whoosh' | 'squelch' | 'static' | 'geiger' | 'geigerHot' | 'heart' | 'sting' | 'stingDark' | 'impact' | 'card' | 'cardFeed'
  | 'steam' | 'clamp' | 'hum' | 'crunch' | 'roar' | 'scream' | 'splat' | 'thud' | 'type' | 'page' | 'wind' | 'glass' | 'chime' | 'deny' | 'swell' | 'step'
  | 'meow' | 'strum';

const C = 'sfx/cine/', U = 'sfx/ui/', G = 'sfx/game/';
interface Def {
  f: string[]; g: number;
  /** what k does: 'p' pitch (rate x k), 's' stretch (rate / k), 'd' length (cut at d x k s) */ k?: 'p' | 's' | 'd'; d?: number;
  /** base rate, pitch jitter, a fixed cut (s) */ r?: number; j?: number; dur?: number; attack?: number; release?: number;
  /** a second sound after `la` s */ l?: string[]; lg?: number; la?: number;
}
const D: Record<CineSfx, Def> = {
  klaxon: { f: [C + 'klaxon_1'], g: 0.5, k: 'p', j: 0.02, dur: 1.55, release: 0.25 },
  lever: { f: vars(C + 'lever_', 2), g: 0.63, k: 'p', l: vars(C + 'leverlock_', 2), lg: 0.76, la: 0.24 },
  leverLock: { f: vars(C + 'leverlock_', 2), g: 0.76 },
  relay: { f: vars(C + 'relay_', 4), g: 0.8, k: 'p' },
  switch: { f: vars(U + 'switch_', 3), g: 0.8, k: 'p' },
  cover: { f: [C + 'cover_1'], g: 0.85, j: 0.12 },
  button: { f: vars(C + 'button_', 2), g: 1.0, k: 'p' },
  servo: { f: vars(C + 'servo_', 3), g: 0.9, k: 'p' },
  hover: { f: [U + 'ui_tick_1', U + 'ui_tick_2'], g: 0.22, k: 'p', r: 1.2 },
  tick: { f: vars(U + 'ui_tick_', 3), g: 0.32 },
  beep: { f: vars(C + 'beep_', 3), g: 0.64, k: 'p', j: 0.02 },
  beepHi: { f: vars(C + 'beephi_', 2), g: 0.67, k: 'p', j: 0.02 },
  ignite: { f: [C + 'ignite_1'], g: 0.8, j: 0.04 },
  launch: { f: [C + 'launch_1'], g: 0.75, j: 0.03 },
  thrust: { f: vars(C + 'thrust_', 2), g: 0.66, k: 'd', d: 1.0, release: 0.4 },
  boom: { f: vars(C + 'boom_', 4), g: 1.2, j: 0.1 },
  whoosh: { f: [C + 'whoosh_1', C + 'whoosh_4'], g: 0.45, k: 's' },
  squelch: { f: vars(C + 'rsquelch_', 3), g: 0.4 },
  static: { f: vars(C + 'static_', 2), g: 0.64, k: 'd', d: 0.9, release: 0.25, j: 0.04 },
  geiger: { f: vars(C + 'geiger_', 4), g: 0.9, j: 0.06 },
  geigerHot: { f: vars(C + 'geigerhot_', 2), g: 0.45, j: 0.06 },
  heart: { f: vars(C + 'heart_', 2), g: 0.7, j: 0.04 },
  sting: { f: vars(C + 'sting_', 2), g: 0.55, k: 'p', j: 0.01 },
  stingDark: { f: vars(C + 'stingdark_', 2), g: 0.55, k: 'p', j: 0.01 },
  impact: { f: vars(C + 'impact_', 2), g: 0.7, k: 'p' },
  card: { f: vars(C + 'card_', 2), g: 0.68 },
  cardFeed: { f: vars(C + 'cardfeed_', 2), g: 0.68 },
  steam: { f: vars(C + 'steam_', 3), g: 0.45, k: 'd', d: 0.95, release: 0.3 },
  clamp: { f: vars(C + 'clamp_', 2), g: 0.9 },
  hum: { f: ['sfx/menu/bed_hum'], g: 0.4, dur: 1.4, attack: 0.2, release: 0.5, j: 0.02 },
  crunch: { f: vars(C + 'crunch_', 2), g: 1.1 },
  roar: { f: vars(G + 'roar_', 4), g: 0.6, k: 'p', r: 0.85 },
  scream: { f: vars(C + 'scream_', 2), g: 0.45 },
  splat: { f: vars(C + 'splat_', 2), g: 0.68 },
  thud: { f: [U + 'hit_3', U + 'fall_1', U + 'fall_2'], g: 1.0, k: 'p' },
  type: { f: vars(C + 'type_', 4), g: 0.57, k: 'p', dur: 0.28, release: 0.08 },
  page: { f: [C + 'page_1', C + 'card_2'], g: 0.68 },
  wind: { f: [C + 'gust_1'], g: 0.72, k: 'd', d: 3, release: 0.9 },
  glass: { f: vars(C + 'glass_', 2), g: 0.77 },
  chime: { f: [C + 'chime_1'], g: 0.4, k: 'p', j: 0.02 },
  deny: { f: vars(U + 'ui_error_', 4), g: 0.45 },
  swell: { f: vars(C + 'swell_', 2), g: 0.5, k: 's' },
  step: { f: vars(C + 'step_', 4), g: 0.4, k: 'p' },
  meow: { f: vars(C + 'meow_', 3), g: 0.5 },
  strum: { f: [C + 'strum_1'], g: 0.5, j: 0.02 },
};
const LOOPS = {
  drone: [['sfx/amb/drone', 0.7]], engine: [['sfx/amb/engine', 0.65]], fire: [['sfx/amb/fire', 0.6]], radio: [['sfx/amb/radio', 0.45]],
  room: [['sfx/amb/room', 0.55], ['sfx/menu/bed_hum', 0.3]], night: [['sfx/amb/night', 0.55], ['sfx/amb/wind_day', 0.22]],
} as const satisfies Record<string, readonly (readonly [string, number])[]>;
const VOICE = [...vars('sfx/voice/m_', 8), ...vars('sfx/voice/f_', 8)];

const level = () => 0.7 * cineVol.k * settings.master * settings.sfx * 1.2;
function init() {
  if (ctx) return;
  try { ctx = new AudioContext(); } catch { return; }
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(ctx.destination);
  out = ctx.createGain(); out.gain.value = level(); out.connect(comp);
}
onSettings(() => { if (ctx && out) out.gain.setTargetAtTime(level(), ctx.currentTime, 0.05); });
let preloaded = false;
function unlock() {
  init(); if (ctx && ctx.state === 'suspended') ctx.resume();
  if (ctx && !preloaded) { preloaded = true; bank.preload([...Object.values(D).flatMap((d) => [...d.f, ...(d.l ?? [])]), ...VOICE]); }
}
addEventListener('pointerdown', unlock, { capture: true });
addEventListener('keydown', unlock, { capture: true });
addEventListener('touchstart', unlock, { passive: true, capture: true });

const ok = () => !!ctx && ctx.state === 'running';
const clampR = (r: number) => Math.max(0.35, Math.min(3, r));

const last: Record<string, number> = {};
/** play a cinematic sound. v: volume, k: pitch scale (or length, for the held ones) */
export function csfx(name: CineSfx, v = 1, k = 1) {
  if (!ok() || !(v > 0.002)) return;
  const t = ctx!.currentTime;
  if ((last[name] ?? -1) > t - 0.03) return;
  last[name] = t;
  const d = D[name]; if (!d) return;
  const f = pick(d.f, name);
  let rate = (d.r ?? 1) * jit(d.j ?? 0.08), dur = d.dur;
  if (d.k === 'p') rate *= k;
  else if (d.k === 's') rate /= k;
  else if (d.k === 'd') {
    dur = (d.d ?? 1) * k;
    const len = bank.get(f)?.duration;
    if (len && dur > len) rate *= Math.max(0.6, len / dur);
  }
  bank.play(f, out, { vol: d.g * v * jit(0.12), rate: clampR(rate), dur, attack: d.attack, release: d.release });
  if (d.l) bank.play(pick(d.l, name + '+'), out, { vol: (d.lg ?? 0.5) * v, rate: clampR(k * jit(0.08)), at: t + (d.la ?? 0) });
}

// ------------------------------------------------------------------ loops: held sounds a scene turns on and off
export interface Loop { set(v: number): void; stop(fade?: number): void }
const silent: Loop = { set() {}, stop() {} };
/** a sustained bed. kind: 'drone' dread, 'engine' jet / rocket rumble, 'fire' crackle, 'radio' static hiss, 'room' control-room
 *  tone, 'night' insects and wind */
export function cloop(kind: 'drone' | 'engine' | 'fire' | 'radio' | 'room' | 'night', v = 1): Loop {
  if (!ok()) return silent;
  const c = ctx!, g = c.createGain();
  g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.linearRampToValueAtTime(Math.max(0.0001, v * 0.8), c.currentTime + 0.8);
  g.connect(out);
  const parts: LoopHandle[] = LOOPS[kind].map(([f, gv]) => bank.loop(f, g, { vol: gv, xf: 1.2, fadeIn: 0.05 }));
  let done = false;
  return {
    set(nv: number) { if (!done) g.gain.setTargetAtTime(Math.max(0.0001, nv * 0.8), c.currentTime, 0.15); },
    stop(fade = 0.6) {
      if (done) return; done = true;
      const n = c.currentTime;
      g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), n); g.gain.linearRampToValueAtTime(0, n + fade);
      for (const p of parts) p.stop(fade + 0.05);
      setTimeout(() => g.disconnect(), fade * 1000 + 300);
    },
  };
}

/** a murmur of recorded gibberish syllables for a speaker (pitch per character; radio voices are band-limited, over hiss) */
export function cvoice(text: string, pitch = 1, radio = false) {
  if (!ok()) return 0;
  const c = ctx!, t0 = c.currentTime;
  let t = t0;
  let dest: AudioNode = out;
  if (radio) { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.9; f.connect(out); dest = f; }
  const fem = pitch >= 1.15, set = vars('sfx/voice/' + (fem ? 'f_' : 'm_'), 8), base = clampR(pitch / (fem ? 1.3 : 0.92));
  for (const w of text.split(/\s+/).slice(0, 40)) {
    const syl = Math.max(1, Math.round(w.replace(/[^aeiouy]/gi, '').length * 0.8));
    for (let s = 0; s < syl; s++) {
      const q = w.endsWith('?') && s === syl - 1 ? 1.12 : 1;
      bank.play(pick(set, 'cvoice'), dest, { vol: fem ? 0.5 : 0.65, rate: clampR(base * q * jit(0.1)), at: t, dur: 0.16, attack: 0.006, release: 0.05 });
      t += 0.085 + Math.random() * 0.03;
    }
    t += /[.,!?]$/.test(w) ? 0.16 : 0.05;
  }
  if (radio) bank.play('sfx/amb/radio', out, { vol: 0.1, at: t0, dur: t - t0, attack: 0.05, release: 0.15, offset: Math.random() * 4 });
  return t - t0;
}

// ------------------------------------------------------------------ voices: the browser's speech (Web Speech), the murmur as fallback
export interface VoiceSpec { pitch: number; rate?: number; /** voice name fragments to prefer, in order */ hint?: string[]; female?: boolean }
let synthVoices: SpeechSynthesisVoice[] = [];
const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
function loadVoices() { try { synthVoices = synth?.getVoices().filter((v) => /^en/i.test(v.lang) || /español|português|portugu|spanish/i.test(v.name)) ?? []; } catch { synthVoices = []; } }
if (synth) { loadVoices(); try { synth.addEventListener('voiceschanged', loadVoices); } catch { /* old browsers */ } }
/** spoken voices on (Web Speech); off falls back to the 8-bit murmur */
export const speech = { on: true };
const FEM = /female|woman|samantha|victoria|karen|moira|tessa|fiona|zira|aria|jenny|hazel|libby|susan|serena|allison|ava|nora|sara|luciana|joana|google uk english female/i;
const MAL = /male|man|daniel|alex|fred|david|mark|guy|ryan|george|oliver|thomas|juan|diego|jorge|google uk english male/i;
function pickVoice(v: VoiceSpec): SpeechSynthesisVoice | null {
  if (!synthVoices.length) return null;
  for (const h of v.hint ?? []) { if (h === 'female' || h === 'male') continue; const f = synthVoices.find((x) => x.name.toLowerCase().includes(h.toLowerCase())); if (f) return f; }
  const en = synthVoices.filter((x) => /^en/i.test(x.lang));
  const pool = en.length ? en : synthVoices;
  return pool.find((x) => (v.female ? FEM.test(x.name) && !/\bmale\b/i.test(x.name) : MAL.test(x.name) && !FEM.test(x.name))) ?? pool[0] ?? null;
}
/** say a line in a character's voice: Web Speech when the browser has voices (the line before is cut off), else the
 *  murmur. Returns the expected length in seconds (0 when silent). */
export function cspeak(text: string, v: VoiceSpec, murmur = true, radio = false): number {
  const vol = settings.master * settings.sfx * (settings.voice ?? 1);
  if (!(vol > 0.01)) return 0;
  const clean = text.replace(/["“”]/g, '').replace(/\.\.\./g, ', ');
  if (speech.on && synth && synthVoices.length) {
    try {
      const u = new SpeechSynthesisUtterance(clean);
      const vo = pickVoice(v); if (vo) u.voice = vo;
      u.pitch = Math.max(0.1, Math.min(2, v.pitch)); u.rate = Math.max(0.5, Math.min(1.6, v.rate ?? 1)); u.volume = Math.min(1, vol * 1.1);
      synth.cancel(); synth.speak(u);
      if (radio) csfx('squelch', 0.5);
      return clean.split(/\s+/).length / (2.7 * u.rate) + 0.3;
    } catch { /* fall through to the murmur */ }
  }
  return murmur ? cvoice(text, v.pitch, radio) : 0;
}
/** stop any speech now (skips, scene ends) */
export function hush() { try { synth?.cancel(); } catch { /* none */ } }
