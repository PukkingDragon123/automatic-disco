// The title's ambience: a slow ambient pad (music volume) over the ship's hull hum and air handlers (effects volume),
// recorded CC0 loops (public/sfx/menu, credited in CREDITS.md), crossfaded at their seams, faded in after the first
// gesture and out when the title leaves. Follows the master / music / effects settings live.
import { settings, onSettings } from '../../settings';

const BASE = (import.meta.env.BASE_URL ?? '/') + 'sfx/menu/';
let ctx: AudioContext | null = null;
const bufs = new Map<string, Promise<AudioBuffer | null>>();
function context(): AudioContext | null {
  if (ctx) return ctx;
  try { ctx = new AudioContext({ latencyHint: 'playback' }); } catch { ctx = null; }
  return ctx;
}
function load(name: string): Promise<AudioBuffer | null> {
  let p = bufs.get(name); if (p) return p;
  const c = context();
  p = !c ? Promise.resolve(null) : fetch(BASE + name + '.mp3').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((ab) => c.decodeAudioData(ab)).catch(() => null);
  bufs.set(name, p); return p;
}

export class MenuAmbience {
  private music: GainNode | null = null; private fx: GainNode | null = null; private master: GainNode | null = null;
  private srcs: AudioBufferSourceNode[] = [];
  private off: (() => void)[] = [];
  private started = false; private stopped = false;
  constructor() {
    const go = () => { void this.start(); };
    // browsers start audio only after a gesture: try now, and on the first key or click
    go();
    for (const ev of ['pointerdown', 'keydown']) { addEventListener(ev, go, { capture: true }); this.off.push(() => removeEventListener(ev, go, { capture: true })); }
    this.off.push(onSettings(() => this.levels(0.3)));
  }
  private levels(tc = 0.05) {
    const c = ctx; if (!c || !this.music || !this.fx || !this.master) return;
    this.music.gain.setTargetAtTime(0.55 * settings.music, c.currentTime, tc);
    this.fx.gain.setTargetAtTime(0.32 * settings.sfx, c.currentTime, tc);
    this.master.gain.setTargetAtTime(this.stopped ? 0 : settings.master, c.currentTime, tc);
  }
  private async start() {
    const c = context(); if (!c || this.started || this.stopped) return;
    if (c.state !== 'running') { try { await c.resume(); } catch { return; } if ((c.state as string) !== 'running') return; }
    if (this.started) return;
    this.started = true;
    this.master = c.createGain(); this.master.gain.value = 0; this.master.connect(c.destination);
    this.music = c.createGain(); this.fx = c.createGain(); this.music.connect(this.master); this.fx.connect(this.master);
    this.music.gain.value = 0.55 * settings.music; this.fx.gain.value = 0.32 * settings.sfx;
    // fade in over 4 s
    this.master.gain.setValueAtTime(0, c.currentTime); this.master.gain.linearRampToValueAtTime(settings.master, c.currentTime + 4);
    const [pad, hum, air] = await Promise.all([load('mus_pads'), load('bed_hum'), load('bed_air')]);
    if (this.stopped) return;
    if (pad) this.loop(pad, this.music, 1, 1.5);
    if (hum) this.loop(hum, this.fx, 0.5, 0.4);
    if (air) this.loop(air, this.fx, 0.35, 0.8);
  }
  /** a seamless loop: two overlapping voices crossfading at the buffer's seam */
  private loop(b: AudioBuffer, out: AudioNode, vol: number, xf: number) {
    const c = ctx!; const g = c.createGain(); g.gain.value = vol; g.connect(out);
    const len = b.duration, step = Math.max(0.5, len - xf);
    let t0 = c.currentTime + 0.05;
    const voice = (at: number) => {
      if (this.stopped) return;
      const s = c.createBufferSource(), e = c.createGain(); s.buffer = b; s.connect(e); e.connect(g);
      e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(1, at + xf); e.gain.setValueAtTime(1, at + len - xf); e.gain.linearRampToValueAtTime(0, at + len);
      s.start(at); s.stop(at + len + 0.05); this.srcs.push(s);
      s.onended = () => { this.srcs = this.srcs.filter((x) => x !== s); };
      const next = at + step;
      setTimeout(() => voice(next), Math.max(10, (next - c.currentTime - 0.5) * 1000));
    };
    voice(t0); t0 += step;
  }
  /** a short swell (the launch): the pad up, the hum down */
  swell() { const c = ctx; if (!c || !this.music) return; this.music.gain.setTargetAtTime(0.9 * settings.music, c.currentTime, 0.4); }
  /** fade everything out (s) and stop */
  stop(s = 1.2) {
    if (this.stopped) return; this.stopped = true;
    this.off.forEach((f) => f()); this.off = [];
    const c = ctx; if (!c || !this.master) return;
    this.master.gain.cancelScheduledValues(c.currentTime); this.master.gain.setTargetAtTime(0, c.currentTime, s / 4);
    const srcs = this.srcs.slice(), m = this.master;
    setTimeout(() => { for (const x of srcs) { try { x.stop(); } catch { /* done */ } } m.disconnect(); }, s * 1000 + 200);
  }
}
