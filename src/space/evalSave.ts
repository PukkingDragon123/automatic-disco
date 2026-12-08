// MERIDIAN's save -> reload eval (space.html?eval=save): proves CONTINUE brings the mission back as it was.
//   phase 1  a fresh mission on a fixed seed and crew, the autopilot plays `ff` seconds (default 300) and a few live
//            seconds more; the fleet is sent down a lane (mid-flight state); the game is paused, saved (flags.base and
//            flags.sector), fingerprinted into sessionStorage, and the page RELOADS (location.replace, phase=2)
//   phase 2  the title's CONTINUE path (SpaceFlow.continue), paused until the fleet has bound its sector; the same
//            fingerprint is taken from the live objects and compared field by field
// The result: a panel over the restored base (each field BEFORE / AFTER and a lamp), window.__evalSave
// { pass, rows } and one console line `[evalSave] PASS n/n` (or FAIL with the fields that differ).
import type { SpaceFlow } from './flow';
import type { Base } from './rock/sim';
import type { Sector } from './starmap/sector';
import { clearSave } from './save';
import { panel } from '../ui/kit/panel';
import { installMeridianCSS } from './ui/theme';
import type { CrewId } from './crew/roster';

const KEY = 'meridian.evalsave';
type FP = Record<string, string>;
const r = (v: number, d = 2) => (Math.round(v * 10 ** d) / 10 ** d).toFixed(d);
function hash(a: ArrayLike<number>) { let h = 2166136261; for (let i = 0; i < a.length; i++) h = Math.imul(h ^ a[i], 16777619); return (h >>> 0).toString(16).toUpperCase().padStart(8, '0'); }

/** the state a reload has to bring back, as strings */
function fingerprint(b: Base, s: Sector | null): FP {
  const f = s?.fleet;
  return {
    'SEED': String(b.seed),
    'MISSION TIME': r(b.t, 2) + ' s',
    'CREW': b.crew.map((c) => `${c.id.toUpperCase()} ${c.alive ? 'ALIVE' : 'DEAD'} HP${r(c.health, 1)} @${r(c.x, 1)},${r(c.y, 1)}`).join(' / '),
    'NEEDS': b.crew.map((c) => `${r(c.hunger, 2)}/${r(c.energy, 2)}/${r(c.mood, 2)}`).join(' '),
    'MACHINES': `${b.buildings.length} PLACED · ${b.buildings.filter((q) => q.done).length} BUILT`,
    'STOCK': Object.entries(b.res).map(([k, v]) => `${k.toUpperCase()} ${r(v as number, 1)}`).join(' · '),
    'ROCK GRID': `${hash(b.grid.kind)}-${hash(b.grid.mark)}`,
    'TUNNELS DUG': String(b.dugTotal),
    'ROOMS · DRONES': `${b.rooms.length} · ${b.drones.length}`,
    'GOAL': `${b.goal} (${[...b.unlocked].length} UNLOCKED)`,
    'SECTOR TIME': s ? r(s.t, 2) + ' s' : '-',
    'FLEET': f ? `${f.ships.map((x) => x.name).join(', ')} · NODE ${f.at}${f.to >= 0 ? ` > ${f.to} AT ${r(f.prog * 100, 1)}%` : ''}` : '-',
    'CREDITS · HOLD': f ? `${Math.round(f.credits)} CR · ${Object.entries(f.hold).filter(([, v]) => v).map(([k, v]) => `${k.toUpperCase()} ${v}`).join(' ')}` : '-',
    'NODES HELD': s ? `${s.held()} · ${s.nodes.map((n) => n.owner[0].toUpperCase()).join('')}` : '-',
    'MERCHANTS': s ? s.merchants.map((m) => `${m.at}${m.to >= 0 ? '>' + m.to : ''}`).join(' ') : '-',
  };
}

export function evalSave(flow: SpaceFlow, P: URLSearchParams) {
  const W = window as unknown as Record<string, unknown>;
  const crew = ((P.get('crew') ?? 'solano,quintero,mamani').split(',').filter(Boolean).slice(0, 3)) as CrewId[];
  const bound = (b: Base, fn: (s: Sector) => void) => { const iv = setInterval(() => { const s = flow.fleet.sector; if (s && flow.screen?.base === b && flow.screen.hud) { clearInterval(iv); fn(s); } }, 100); };
  if (P.get('phase') !== '2') {
    clearSave(); sessionStorage.removeItem(KEY);
    flow.start(crew, { seed: Number(P.get('seed') ?? 2031), auto: true, ff: Number(P.get('ff') ?? 300) });
    const scr = flow.screen!, b = scr.base;
    bound(b, (s) => {
      // a few live seconds, then the fleet down a lane (mid-flight on save) and the pause
      setTimeout(() => {
        const far = s.nodes.find((n) => n.kind === 'station') ?? s.nodes[1];
        s.travel(far.id);
        setTimeout(() => {
          scr.speed = 0;
          setTimeout(() => {
            scr.saveNow(); flow.fleet.persist();
            sessionStorage.setItem(KEY, JSON.stringify(fingerprint(b, s)));
            const q = new URLSearchParams(location.search); q.set('phase', '2');
            location.replace(location.pathname + '?' + q.toString());
          }, 300);
        }, 2500);
      }, 2000);
    });
    return;
  }
  // phase 2: the reload, through CONTINUE
  const before = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as FP | null;
  flow.continue();
  const scr = flow.screen; if (!scr) { console.log('[evalSave] FAIL no base restored'); W.__evalSave = { pass: false, rows: [] }; return; }
  scr.speed = 0;
  bound(scr.base, (s) => {
    const after = fingerprint(scr.base, s);
    const rows = Object.keys(after).map((k) => ({ k, before: before?.[k] ?? '(none)', after: after[k], ok: before?.[k] === after[k] }));
    const pass = !!before && rows.every((x) => x.ok), n = rows.filter((x) => x.ok).length;
    W.__evalSave = { pass, rows };
    console.log(`[evalSave] ${pass ? 'PASS' : 'FAIL'} ${n}/${rows.length}` + (pass ? '' : ' ' + rows.filter((x) => !x.ok).map((x) => `${x.k}: ${x.before} != ${x.after}`).join('; ')));
    show(pass, n, rows);
  });
}

function show(pass: boolean, n: number, rows: { k: string; before: string; after: string; ok: boolean }[]) {
  installMeridianCSS();
  const s = document.createElement('style');
  s.textContent = `
.mr-evs { position: fixed; left: 16px; top: 84px; z-index: 60; width: 560px; zoom: var(--mz, 1); }
.mr-evs .kp-body { display: grid; gap: 3px; }
.mr-evs .vd { display: flex; align-items: baseline; justify-content: space-between; padding: 2px 6px 6px; }
.mr-evs .vd .k7-t32 { color: ${pass ? '#8be07a' : '#ff6a5a'}; }
.mr-evs .rw { display: grid; grid-template-columns: 10px 112px 1fr; gap: 6px; align-items: start; padding: 3px 6px; background: linear-gradient(#14181c, #0c0f12); box-shadow: inset 0 0 0 1px #050607, inset 1px 1px 0 #2a3036; }
.mr-evs .rw .lp { width: 8px; height: 8px; margin-top: 2px; background: #8be07a; box-shadow: 0 0 6px #8be07a, inset -1px -1px 0 #3a7a30; }
.mr-evs .rw.bad .lp { background: #ff6a5a; box-shadow: 0 0 6px #ff6a5a, inset -1px -1px 0 #7a2a20; }
.mr-evs .rw .mr-st { color: #c8c2a8; }
.mr-evs .rw .v { color: #fff4d0; white-space: normal; overflow-wrap: anywhere; line-height: 12px; }
.mr-evs .rw.bad .v i { color: #ff9a8a; font-style: normal; }
`;
  document.head.append(s);
  const p = panel({ title: 'SAVE · RELOAD EVAL', tone: 'gun', lamps: [pass ? 'green' : 'red'], cls: 'mr-evs', serial: 'QA-SV1', stencil: 'MERIDIAN.SAVE1 · PAGE RELOADED · CONTINUE' });
  document.body.append(p.el);
  const vd = document.createElement('div'); vd.className = 'vd'; p.body.append(vd);
  const big = document.createElement('span'); big.className = 'k7-t32'; big.textContent = pass ? 'RESTORED' : 'MISMATCH'; vd.append(big);
  const cnt = document.createElement('span'); cnt.className = 'mr-st x2'; cnt.textContent = `${n} / ${rows.length} FIELDS MATCH`; vd.append(cnt);
  for (const x of rows) {
    const rw = document.createElement('div'); rw.className = 'rw' + (x.ok ? '' : ' bad'); p.body.append(rw);
    const lp = document.createElement('span'); lp.className = 'lp'; rw.append(lp);
    const k = document.createElement('span'); k.className = 'mr-st'; k.textContent = x.k; rw.append(k);
    const v = document.createElement('span'); v.className = 'mr-st v';
    if (x.ok) v.textContent = x.after; else { v.textContent = x.before + ' '; const i = document.createElement('i'); i.textContent = '> ' + x.after; v.append(i); }
    rw.append(v);
  }
}
