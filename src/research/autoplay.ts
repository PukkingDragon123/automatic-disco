// THE AUTOPLAY BOT (?test=autoplay&speed=8 &seed=11 &to=120): plays the first two hours of ODDWORLD through the real
// systems, the calls the player's own clicks make, and logs when each row of V9's unlock pacing table opens against the
// table's time (the pacing check: within +-20%). Nothing is stocked or skipped: the pod's claw strips the wreck and
// mines, its carrier drones fly the loads, the fabricator works by hand, rooms are staked out and rise from delivered
// planks, machines are sites the drones supply, beasts are caught in a baited Cage Trap, tamed, implanted, bred and
// spliced at the real benches.
//
// The sim runs headless (engine.step without drawing) at 1x game rules: each step advances min(speed, 3) / 30 s of real
// and game time alike (the game's own 3x at 30 fps), as fast as the machine allows. Frames are drawn only for the milestone screenshots.
//   window.__ap.until(min)   a Promise: runs the sim to that play minute, frames the colony and draws (then a {shot})
//   window.__ap.state()      the clock, rows, steps, CI, herd, stores, the build menu
//   window.__ap.menu()       the build menu now: open entries, the teaser, the cap
//   window.__ap.table()      every table row: trigger met / row open (play m:ss) against the table, and the verdict
//   window.__ap.log          the bot's own lines
import type { Engine } from '../app/engine';
import type { Input } from '../app/input';
import type { Game } from '../game/game';
import { ROWS, menuCap, type Path } from './path';
import { menuEntries } from './menu';
import { ranchOf } from '../beasts/ranch';
import { Bot } from './autobot';
import { boundsOf } from '../rooms/grid';
import { fmtTime } from './util';
import { settings } from '../settings';

type Any = Record<string, any>;
const now = () => performance.now();

export async function run(engine: Engine, input: Input, P: URLSearchParams) {
  const lines: string[] = [];
  // (the harness prints only its first 120 console lines: the bot's lines stay here and come back through drain())
  let drained = 0;
  const log = (s: string) => { const t = `[ap ${fmtTime(path()?.played?.() ?? 0)}] ${s}`; lines.push(t); if (P.has('verbose')) console.log(t); };
  // (the warn toasts go in the log too: a site that could not be finished, a machine unbolted)
  const toastWatch = setInterval(() => {
    const box = document.querySelector('.toasts7'); if (!box) return; clearInterval(toastWatch);
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n instanceof HTMLElement && n.classList.contains('warn')) log(`TOAST ${(n.textContent ?? '').trim().slice(0, 140)}`); }).observe(box, { childList: true });
  }, 2000);
  // the harness keeps the first 120 console lines: the bot's own and the errors (each text at most twice)
  const seen = new Map<string, number>();
  for (const k of ['log', 'info', 'debug', 'warn'] as const) { const f = console[k].bind(console); console[k] = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('[ap')) f(...a); }; }
  { const f = console.error.bind(console); console.error = (...a: unknown[]) => { const key = String(a[0]).slice(0, 80), n = (seen.get(key) ?? 0) + 1; seen.set(key, n); if (n <= 2) f(...a); }; }
  const { Game } = await import('../game/game');
  const seed = Number(P.get('seed') ?? 11);
  try { for (const k of Object.keys(localStorage)) if (k.includes(`.${seed}`)) localStorage.removeItem(k); } catch { /* storage off */ }
  const g: Game = new Game(engine, input, { seed, biome: (P.get('biome') ?? 'meadow') as never });
  engine.setScreen(g);
  const G = g as unknown as Any;
  g.speed = 1;
  // the milestone shots jump the camera across the map: no motion blur smears the first frames (this page only, unsaved)
  settings.motionBlur = 0;
  // the page's own frame loop stays off (main.ts starts it after the route): the bot steps the sim itself
  (engine as unknown as { ticking: boolean }).ticking = true;
  if (!G.colony?.ready) g.beginStory();
  const path = (): Path => G.path;
  // a step is never longer than the game's own 3x at 30 fps (0.1 s): the felling physics, the drones' flight and the
  // creatures' steering are tuned for frame-sized steps; `speed` only says how hard the headless clock may run
  const STEP = Math.min(3, Math.max(1, Number(P.get('speed') ?? 8))) / 30;
  const bot = new Bot(g, log);

  // ---------------------------------------------------------------- the table as it is met
  const met = new Map<number, number>(), opened = new Map<number, number>();
  const rowOfStep = (k: string) => ROWS.findIndex((r) => 'step' in r.gate && r.gate.step === k);
  g.on('path-step', (d: { key: string }) => { const i = rowOfStep(d?.key); if (i >= 0 && !met.has(i)) { met.set(i, path().played()); log(`trigger met: row ${i} ${ROWS[i].trigger}`); } });
  g.on('ci-tier', (d: { tier: number }) => { const i = ROWS.findIndex((r) => 'ci' in r.gate && r.gate.ci === d?.tier); if (i >= 0 && !met.has(i)) { met.set(i, path().played()); log(`trigger met: row ${i} ${ROWS[i].trigger} (CI ${path().ci})`); } });
  g.on('path-row', (d: { row: number }) => {
    const t = path().played(); opened.set(d.row, t);
    const r = ROWS[d.row], m = menuEntries(g);
    log(`ROW ${d.row} OPEN ${fmtTime(t)} (table ${r.t}, ${pct(t, r.min)}) ${r.trigger} · menu ${m.open.length}/${menuCap(t / 60)}${m.teaser ? ' +teaser ' + m.teaser : ''}`);
  });
  const pct = (t: number, min: number) => (min > 0 ? `${t / 60 >= min ? '+' : ''}${Math.round(((t / 60 - min) / min) * 100)}%` : 'start');
  const table = () => ROWS.map((r, i) => {
    const o = opened.get(i), m = met.get(i);
    const ok = o !== undefined && (r.min === 0 || Math.abs(o / 60 - r.min) <= r.min * 0.2);
    return { row: i, t: r.t, trigger: r.trigger, met: m !== undefined ? fmtTime(m) : '-', open: o !== undefined ? fmtTime(o) : '-', off: o !== undefined ? pct(o, r.min) : '-', ok };
  });

  // ---------------------------------------------------------------- the headless clock
  let running = false, target = 0, steps = 0, wall = 0;
  const caps: { min: number; open: number; teaser: string | null; cap: number }[] = [];
  // the clock stands still while something waits on the player (a decision card, a paused game, a scene): the
  // player acts as a player would (the first open option, CONTINUE, unpause) and the log says what it was
  const blocker = () => {
    const evc = document.querySelector('.evc'), body = document.body.className;
    return evc ? `decision: ${(evc.querySelector('.evc-title')?.textContent ?? '?')}` : document.querySelector('.p7-panel .p7-keys') ? 'a choice panel' : G.paused ? `paused (${body})` : /cine-on/.test(body) ? 'a scene' : `clock still (${body})`;
  };
  const unblock = () => {
    const evc = document.querySelector('.evc');
    if (evc) {
      const go = evc.querySelector('.evc-go') as HTMLElement | null; if (go) { go.click(); return 'continue'; }
      // (an option card itself, not its row: `[class*="evc-o"]` took the .evc-opts row first, the click fell on no card,
      // and STRANGE SIGNAL stood over a still clock from 1:45 to the end of the run)
      const cards = [...evc.querySelectorAll('.evc-opt:not(.off), .evc-card')].filter((c) => !c.querySelector('.evc-lock')) as HTMLElement[];
      const c = cards[0]; if (c) { c.click(); (evc.querySelector('.evc-go') as HTMLElement | null)?.click(); return 'picked ' + (c.querySelector('.evc-label')?.textContent ?? '?') + ` (${document.querySelectorAll('.evc').length} consoles, ${evc.querySelector('.evc-go') ? 'go' : 'no go'})`; }
      return 'no option';
    }
    // a choice panel (hud7/pause openChoice: the expedition's parley) holds the story clock (storyBlock) with no
    // .evc card: the player presses its first open key
    const pk = [...document.querySelectorAll('.p7-panel .p7-keys button')].find((b) => !(b as HTMLButtonElement).disabled) as HTMLButtonElement | undefined;
    if (pk) { pk.click(); return 'pressed ' + (pk.textContent ?? '?').trim(); }
    if (G.paused) { G.paused = false; return 'unpaused'; }
    return 'waited';
  };
  let stillP = -1, stillN = 0;
  const pump = () => new Promise<void>((done) => {
    const t0 = now();
    const go = () => {
      const s0 = now();
      while (path().played() < target && now() - s0 < 120) {
        engine.step(STEP, false); steps++;
        try { bot.tick(STEP); } catch (e) { console.error('bot', e); }
        const p = path().played();
        if (p === stillP) { if (++stillN % 200 === 0) { const why = blocker(); log(`CLOCK STILL ${stillN} steps: ${why} -> ${unblock()}`); } }
        else { stillP = p; stillN = 0; }
      }
      if (path().played() < target) { setTimeout(go, stillN > 0 ? 16 : 0); return; }
      wall += now() - t0; done();
    };
    go();
  });
  // the milestone views: where the camera looks at each screenshot minute
  const frame = (min: number) => {
    const c = G.colony?.pod ?? { x: 64, z: 64 };
    const focus = bot.focus(min) ?? [c.x, c.z, 24];
    g.cam.lookAt(focus[0], focus[1], true); g.cam.dist = g.cam.distGoal = focus[2];
    for (let i = 0; i < 24; i++) engine.step(1 / 60, true);
  };
  const AP = {
    g, log: lines, table, caps,
    /** (quiet: no camera framing or drawing, for a diagnostic that samples often) */
    until: async (min: number, quiet = false) => {
      if (running) return { busy: true };
      running = true; target = Math.max(target, min * 60);
      const w0 = wall; await pump(); running = false;
      if (quiet) return fmtTime(path().played());
      const m = menuEntries(g);
      caps.push({ min, open: m.open.length, teaser: m.teaser, cap: menuCap(min) });
      log(`at ${min} min: menu ${m.open.length}/${menuCap(min)} [${m.open.join(', ')}]${m.teaser ? ' teaser ' + m.teaser : ''} · CI ${path().ci} (tier ${path().tier}) · rows ${[...path().rows].sort((a, b) => a - b).join(',')} · ${Math.round((wall - w0) / 1000)} s wall, ${steps} steps`);
      frame(min);
      return `${fmtTime(path().played())} ${Math.round((wall - w0) / 1000)} s wall · rows ${[...path().rows].sort((a, b) => a - b).join(',')} · CI ${path().ci} t${path().tier} · herd ${bot.herd().length} · menu ${m.open.length}/${menuCap(min)}`;
    },
    menu: () => menuEntries(g),
    /** draw n frames of dt (a screen's own animation: the build mode's swoop, a card sliding in) */
    frames: async (n = 10, dt = 1 / 30) => { for (let i = 0; i < n; i++) { engine.step(dt, true); await new Promise((r) => setTimeout(r, 0)); } return n; },
    /** the pointer over one of the bot's rooms ('shed', 'pen', 'bpen', 'store', 'mess', 'memorial'): its screen point */
    hover: (tag: string) => {
      const r = (bot as unknown as Record<string, { outline: never } | null>)[tag]; if (!r) return null;
      const b = boundsOf(r.outline) as { cx: number; cz: number }, y = g.world.surfaceY(b.cx, b.cz) + 1;
      const [sx, sy, ok] = g.screenOf(b.cx, y, b.cz); if (!ok) return null;
      const cv = document.querySelector('canvas'); cv?.dispatchEvent(new PointerEvent('pointermove', { clientX: sx, clientY: sy, bubbles: true }));
      return [Math.round(sx), Math.round(sy)];
    },
    /** the bot's lines since the last drain */
    drain: () => { const out = lines.slice(drained); drained = lines.length; return out.join('\n'); },
    state: () => ({
      t: fmtTime(path().played()), rows: [...path().rows].sort((a, b) => a - b), steps: path().steps, ci: path().ci, tier: path().tier, rp: path().rp,
      herd: (ranchOf(g)?.all() ?? []).map((b) => `${b.name}:${b.lineageName}:${b.jobs.join('+')}:${b.implants.map((i) => i.id).join('+')}`),
      pod: Math.round((g as unknown as { colony?: { pod?: { hp?: number } } }).colony?.pod?.hp ?? -1),
      stores: bot.stores(), menu: menuEntries(g), table: table().filter((r) => r.open !== '-' || r.met !== '-'),
    }),
    bot,
  };
  (window as unknown as { __ap: unknown }).__ap = AP;
  // without screenshots (a plain eval run), &to=<min> plays straight through and prints the table
  const to = Number(P.get('to') ?? 0);
  log(`ready: seed ${seed}, ${STEP.toFixed(3)} s a step`);
  if (to > 0) {
    for (const m of [5, 15, 24, 30, 60, 90, 120].filter((x) => x <= to)) await AP.until(m);
    await AP.until(to);
    for (const r of table()) log(`table row ${r.row} ${r.t} ${r.trigger}: met ${r.met} open ${r.open} ${r.off} ${r.ok ? 'OK' : 'MISS'}`);
  }
}
