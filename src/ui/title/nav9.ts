// TITLE v9 · THE CONTROL CONSOLE (V9 4.2: industrial design). The main menu is a bolted olive steel console with hazard
// trim along its top: each entry is a row of heavy hardware rendered in Blender (tools/blender/ui/kit.py), a toggle
// switch, the entry's name spray-stencilled on the plate, its hotkey stamped on a steel tag and an indicator lamp.
// The focused row throws its switch up and lights its lamp green; a row that cannot run (CONTINUE with no colony)
// shows a red lamp and a dimmed name. With a panel open the console folds to its switches (the name stays as a
// tooltip). The rows drop in one by one.
import { pop } from '../kit/juice';
import { toggle, lamp, installIndCSS } from '../hud7/ind';

/** dress a .tt-item: toggle switch, hotkey tag, lamp; returns the switch for the press pop */
export function navIcon(el: HTMLElement, _id: string, key: string): HTMLElement {
  css();
  el.classList.add('n9');
  const nav = el.parentElement;
  if (nav && !nav.classList.contains('ind-p')) { nav.classList.add('ind-p', 'olive'); const hz = document.createElement('i'); hz.className = 'n9-hz ind-hz'; nav.prepend(hz); }
  const sw = toggle('n9-sw');
  const kb = document.createElement('b'); kb.className = 'n9-k'; kb.textContent = key;
  const lp = lamp(el.classList.contains('dis') ? 'red' : 'green', 'n9-lamp');
  // the lamp follows the row: lit green when focused, red when the row cannot run
  const sync = () => { const dis = el.classList.contains('dis'); lp.set(dis || el.classList.contains('on'), dis ? 'red' : 'green'); };
  new MutationObserver(sync).observe(el, { attributes: true, attributeFilter: ['class'] }); sync();
  el.prepend(sw);
  el.append(kb, lp);
  return sw;
}
export const navPress = (ic: HTMLElement | undefined) => { if (ic) pop(ic, 0.6); };

let done = false;
function css() {
  if (done) return; done = true;
  installIndCSS();
  const s = document.createElement('style'); s.id = 'n9-css';
  s.textContent = `
.tt-nav.n9-nav { display: flex; flex-direction: column; gap: 0; height: auto !important; width: 400px; padding: 26px 22px 18px 22px; box-sizing: border-box; --ind-b: 20px; }
.n9-hz { position: absolute; left: 22px; right: 22px; top: 6px; height: 10px; }
.tt-nav.n9-nav .tt-item.n9 { position: relative; left: auto !important; top: auto !important; width: auto !important; height: 52px !important; padding: 0 4px 0 2px; gap: 14px; border-bottom: 1px solid rgba(0,0,0,.35); box-shadow: 0 1px 0 rgba(255,255,255,.07); }
.tt-nav.n9-nav .tt-item.n9:last-child { border-bottom: 0; box-shadow: none; }
.tt.s-nav .tt-item.n9 { animation: n9-in .36s cubic-bezier(.2,.9,.3,1.2) both; animation-delay: calc(var(--i) * 55ms + 80ms); }
@keyframes n9-in { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: none; } }
.n9-sw { width: 27px; height: 38px; transition: transform .2s; }
.tt-item.n9 .tt-tx { flex: 1; min-width: 0; }
.tt-item.n9 .tt-nm { font-family: 'IND Stencil', monospace !important; font-size: 21px !important; line-height: 24px !important; letter-spacing: .12em; color: #d9d1b6 !important; text-shadow: 0 0 1px rgba(217,209,182,.45), 0 1px 0 rgba(0,0,0,.6) !important; -webkit-font-smoothing: antialiased; }
.tt-item.n9.prim .tt-nm { color: #ece4c9 !important; }
.tt-item.n9:hover .tt-nm, .tt-item.n9.on .tt-nm { color: #fffaf0 !important; }
.tt-item.n9.on { background: linear-gradient(90deg, rgba(0,0,0,.22), rgba(0,0,0,0)); }
.tt-item.n9.dis .tt-nm { color: #8b8a72 !important; text-shadow: 0 1px 0 rgba(0,0,0,.45) !important; }
.tt-item.n9 .tt-sub.k7-t16 { font-family: 'IND Stencil', monospace; font-size: 11px; line-height: 13px; letter-spacing: .12em; text-transform: uppercase; color: var(--ind-yel); opacity: .9; -webkit-font-smoothing: antialiased; text-shadow: 0 1px 0 rgba(0,0,0,.6); }
.tt-item.n9.on .tt-tx { transform: none; }
.n9-k { flex: none; font-family: 'IND Stencil', monospace; font-size: 13px; line-height: 20px; width: 22px; text-align: center; color: var(--ind-paint); background: #1c1e1f; box-shadow: inset 0 0 0 1px #47494b, 0 1px 0 #000, 0 -1px 0 rgba(255,255,255,.08); pointer-events: none; }
.n9-lamp { width: 20px; height: 20px; }
.tt.tt-open .tt-nav.n9-nav { width: auto; padding: 22px 14px 14px; }
.tt.tt-open .tt-item.n9 { height: 48px !important; gap: 8px; }
.tt.tt-open .tt-item.n9 .tt-tx, .tt.tt-open .n9-k { display: none; }
.tt.tt-open .n9-hz { left: 12px; right: 12px; }
`;
  document.head.append(s);
}
