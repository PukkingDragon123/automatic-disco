// ?test=scenes: the Splice Lab and the implant install in the real game (beasts/qa.game.ts's ranch: a Pen, a Breeding
// Pen and a lab room with tame beasts, an Implant Table, a Sampler, a Sequencer). The lab opens by itself once the
// ranch is up (&open=0 leaves it closed). window.__sc drives the shots from {eval} steps:
//   __sc.lab()            open the lab on Mossback x Gapejaw with three vials in the bank and two on the rail
//   __sc.go(station)      fly to 'overview' | 'select' | 'sequence' | 'splice' | 'incubate' | 'birth' | 'implant'
//   __sc.splice()         pull the lever                __sc.ff(s)   run the scene s seconds ahead (1/30 s steps)
//   __sc.implant(part?)   the implant install on the Fourhand (a Neural Tab from the stores); __sc.install() INSTALL
//   __sc.state()          what is open: the station, the booking, the run
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { SpliceLab, Station } from './lab';
import { SHOTS } from './lab';

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  const { runGame } = await import('../beasts/qa.game');
  const q = new URLSearchParams(P); q.set('scene', 'ranch');
  await runGame(engine, input, q);
  const W = window as unknown as Record<string, unknown>;
  const bq = W.__bq as { g: import('../game/game').Game; R: import('../beasts/ranch').Ranch; beasts: Record<string, import('../beasts/ranch').Rt | null>; clean: () => boolean };
  let L: SpliceLab | null = null;
  const steps = (s: number) => { for (let i = 0; i < Math.round(s * 30); i++) L?.st.update(1 / 30, performance.now() / 1000); };
  const sc = {
    lab: async () => {
      const R = bq.R, { mother, father } = bq.beasts;
      if (!R.bank.vials.length) R.bank.vials.push({ slot: 'torso', sp: 'gapejaw' }, { slot: 'extra', sp: 'mossback', v: 'rump', n: 1 }, { slot: 'back', sp: 'lancehorn' }, { slot: 'head', sp: 'lancehorn' }, { slot: 'cover', sp: 'woolpuff' });
      if (!R.bank.samples.length && father) R.bank.samples.push(R.sampleOf(father.b), { sp: 'scaleback', name: 'Scaleback', from: null });
      bq.clean();
      const { openLab } = await import('./lab');
      L = openLab(bq.g, { mother: mother?.b.id, father: father?.b.id });
      if (!L) return false;
      L.load(R.bank.vials[0]); L.load(R.bank.vials[1]);
      return true;
    },
    go: (s: Station) => { if (!L) return false; L.go(s); steps(1.3); return L.station; },
    shot: (s: Station) => { if (!L) return false; void L.st.fly(SHOTS[s], 0); L.station = s; return s; },
    splice: () => { if (!L) return false; L.splice(); return !!L.run; },
    ff: (s: number) => { steps(s); return L?.station; },
    implant: async (part?: string) => {
      if (!L) return false;
      const four = bq.beasts.four; if (!four) return 'no fourhand';
      const f = (bq.g as unknown as { factory?: { put(id: string, n: number): void } }).factory;
      try { f?.put('neural_tab', 2); f?.put('cortex_chip', 1); } catch { /* no stores */ }
      if (L.run) steps(16);
      L.implant(four.b.id, part ?? 'neural_tab');
      steps(1.4);
      return !!L.run;
    },
    install: () => { const k = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim().includes('INSTALL') && !b.disabled) as HTMLButtonElement | undefined; k?.click(); return !!k; },
    L: () => L,
    hover: (s: string | null) => { const ok = L?.holo?.hoverSlot(s as never) ?? false; steps(0.8); return ok; },
    parts: () => L?.holo ? L.holo.kid.parts.map((p) => `${p.slot}:${p.src}`).join(' ') : null,
    ready: () => !!L && L.room.cradle.every((c) => c.jaws.length > 0) && !!L.room.lever && !!L.room.glass,
    state: () => ({ station: L?.station, booked: L?.booked, err: L?.err, run: !!L?.run, mother: L?.mother, father: L?.father, vials: L?.vials.length, kid: L?.kid ? L.kid.bounds().max.toArray().concat(L.kid.bounds().min.toArray()).map((v) => +v.toFixed(2)) : null }),
  };
  W.__sc = sc;
  // the ranch's rooms classify while the game runs (the lab pauses it): wait for the Breeding Pen to
  // be a classified room before opening, so a splice books for real
  const penUp = () => bq.R.penRooms().some((r) => bq.R.typeOf(r) === 'breeding_pen');
  // detached: the game loop only starts ticking once run() returns
  if (P.get('open') !== '0') void (async () => { const t0 = performance.now(); while (!penUp() && performance.now() - t0 < 40000) await new Promise((r) => setTimeout(r, 250)); await new Promise((r) => setTimeout(r, Number(P.get('delay') ?? 300))); await sc.lab(); })();
}
