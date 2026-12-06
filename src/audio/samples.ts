// AUDIO v8: recorded samples only. A small bank of decoded files from public/ (sfx/*, music/*: CC0 / public-domain
// recordings and produced tracks, credited in CREDITS.md) and the playback the game's sound modules share: one-shots
// with pitch / gain randomisation and an envelope, and seamless loops (two voices crossfading at the seam). WebAudio
// only plays, mixes and filters these files here; nothing synthesises sound.
//   const bank = new Bank(() => ctx)
//   bank.play('sfx/game/crack_1', dest, { vol, rate, at, dur, attack, release })
//   bank.loop('sfx/amb/wind_day', dest, { vol, xf })      -> { gain, stop(fade) }
//   bank.reverb('sfx/amb/ir_hall', ctx)                  a ConvolverNode on a recorded impulse response
//   pick(files, key)                                     a random variant, never the same one twice running
const BASE = (import.meta.env.BASE_URL ?? '/');

export interface PlayOpts {
  vol?: number; rate?: number; at?: number; /** cut after this many seconds (with the release) */ dur?: number; attack?: number; release?: number; offset?: number;
  /** also feed a reverb bus (a convolver on a recorded impulse response) at this level */ send?: { node: AudioNode; gain: number };
}
export interface LoopHandle { gain: GainNode; stop(fade?: number): void }

export class Bank {
  private bufs = new Map<string, AudioBuffer | null>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  constructor(private ctx: () => AudioContext | null) {}
  /** path relative to public/, without '.mp3' */
  load(path: string): Promise<AudioBuffer | null> {
    let p = this.loading.get(path); if (p) return p;
    const c = this.ctx();
    p = !c ? Promise.resolve(null) : fetch(BASE + path + '.mp3').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((ab) => c.decodeAudioData(ab)).then((b) => { this.bufs.set(path, b); return b; })
      .catch(() => { this.bufs.set(path, null); return null; });
    this.loading.set(path, p);
    return p;
  }
  preload(paths: Iterable<string>) { for (const p of paths) void this.load(p); }
  /** the decoded buffer (undefined while loading, null when it failed) */
  get(path: string) { return this.bufs.get(path); }
  /** play a one-shot now (or at `at`); a file still loading plays when it arrives if that is within 0.25 s */
  play(path: string, dest: AudioNode, o: PlayOpts = {}): void {
    const c = this.ctx(); if (!c) return;
    const b = this.bufs.get(path);
    if (b) { this.start(c, b, dest, o); return; }
    if (b === null) return;
    const t0 = c.currentTime;
    void this.load(path).then((lb) => { if (lb && c.currentTime - t0 < 0.25) this.start(c, lb, dest, o); });
  }
  private start(c: AudioContext, b: AudioBuffer, dest: AudioNode, o: PlayOpts) {
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = b; s.playbackRate.value = Math.max(0.25, Math.min(4, o.rate ?? 1));
    const at = Math.max(c.currentTime, o.at ?? 0), v = Math.max(0, o.vol ?? 1), a = o.attack ?? 0;
    if (a > 0) { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + a); } else g.gain.setValueAtTime(v, at);
    s.connect(g); g.connect(dest);
    let w: GainNode | null = null;
    if (o.send && o.send.gain > 0) { w = c.createGain(); w.gain.value = o.send.gain; g.connect(w); w.connect(o.send.node); }
    const off = Math.min(o.offset ?? 0, b.duration * 0.9);
    s.start(at, off);
    if (o.dur !== undefined) {
      const r = o.release ?? 0.08, end = at + Math.max(a + 0.01, o.dur);
      g.gain.setValueAtTime(v, Math.max(at + a, end - r)); g.gain.linearRampToValueAtTime(0, end);
      s.stop(end + 0.02);
    }
    s.onended = () => { s.disconnect(); g.disconnect(); w?.disconnect(); };
  }
  /** a recorded impulse response (public/sfx/amb/ir_*) into a convolver once it has loaded */
  reverb(path: string, c: AudioContext): ConvolverNode {
    const v = c.createConvolver();
    void this.load(path).then((b) => { if (b) try { v.buffer = b; } catch { /* sample-rate mismatch */ } });
    return v;
  }
  /** a seamless loop: two voices crossfading (equal power) at the buffer's seam; starts once the file is decoded */
  loop(path: string, dest: AudioNode, o: { vol?: number; xf?: number; fadeIn?: number } = {}): LoopHandle {
    const c = this.ctx()!;
    const gain = c.createGain(); gain.connect(dest);
    const v = o.vol ?? 1, fi = o.fadeIn ?? 0.8;
    gain.gain.setValueAtTime(0, c.currentTime); gain.gain.linearRampToValueAtTime(v, c.currentTime + fi);
    let stopped = false, timer = 0;
    const srcs = new Set<AudioBufferSourceNode>();
    const up = new Float32Array(16).map((_, i) => Math.sin((i / 15) * Math.PI / 2)), down = up.slice().reverse();
    void this.load(path).then((b) => {
      if (!b || stopped) return;
      const len = b.duration, xf = Math.min(o.xf ?? 1.2, len / 3), step = len - xf;
      const voice = (at: number) => {
        if (stopped) return;
        // a late timer (a throttled background tab, a long frame) puts the seam in the past: both fades would clamp to
        // now and overlap (a NotSupportedError that killed the loop), so start the next voice now instead
        at = Math.max(at, c.currentTime + 0.02);
        const s = c.createBufferSource(), e = c.createGain(); s.buffer = b; s.connect(e); e.connect(gain);
        e.gain.value = 0; e.gain.setValueCurveAtTime(up, at, xf); e.gain.setValueCurveAtTime(down, at + len - xf, xf);
        s.start(at); s.stop(at + len + 0.02); srcs.add(s);
        s.onended = () => { srcs.delete(s); s.disconnect(); e.disconnect(); };
        const next = at + step;
        timer = window.setTimeout(() => voice(next), Math.max(10, (next - c.currentTime - 2) * 1000));
      };
      voice(c.currentTime + 0.03);
    });
    return {
      gain,
      stop(fade = 0.6) {
        if (stopped) return; stopped = true; clearTimeout(timer);
        const n = c.currentTime;
        gain.gain.cancelScheduledValues(n); gain.gain.setValueAtTime(gain.gain.value, n); gain.gain.linearRampToValueAtTime(0, n + Math.max(0.02, fade));
        setTimeout(() => { for (const s of srcs) { try { s.stop(); } catch { /* ended */ } } gain.disconnect(); }, fade * 1000 + 100);
      },
    };
  }
}

const lastPick = new Map<string, number>();
/** a random variant of a sound, never the same file twice in a row */
export function pick(files: readonly string[], key: string): string {
  if (files.length < 2) return files[0];
  const l = lastPick.get(key) ?? -1;
  let i = Math.floor(Math.random() * files.length);
  if (i === l) i = (i + 1 + Math.floor(Math.random() * (files.length - 1))) % files.length;
  lastPick.set(key, i);
  return files[i];
}
/** 'sfx/game/crack_' x 4 -> ['sfx/game/crack_1', ...] */
export const vars = (stem: string, n: number) => Array.from({ length: n }, (_, i) => stem + (i + 1));
/** random factor 1 +- j/2 */
export const jit = (j: number) => 1 + (Math.random() - 0.5) * j;
