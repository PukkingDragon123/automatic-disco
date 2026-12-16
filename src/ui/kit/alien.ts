// polish 5: the ALIEN accent palette, taken from the planet's flora (deep violet, bio-teal, acid lime, ember orange) plus
// amber. Each colour is a 4-shade pixel ramp (0 shadow .. 3 light), hue-shifted: shadows lean cool, lights lean warm.
// They are used with meaning, never as decoration:
//   lime   = ok, power, go, confirm        amber  = warning, attention, the keys you press
//   ember  = critical, danger, heat        teal   = info, selection, water
//   violet = new, rare, research (unseen unlocks pulse violet)
// installAlien() puts the ramps on :root as --al-<hue>-0..3, turns the old cream chips (key hints, tier tags, stamps,
// help labels) into V1 steel chips, and adds the lit hover rim, the confirm flash, the indicator lamps and the category
// colours. Everything is hard pixel edges: outlines, inset bevels and stepped animations, no blur and no glow blobs.
export const ALIEN = {
  violet: ['#24163a', '#46295f', '#73468f', '#a77fc0'],
  teal: ['#0e2b30', '#1b5256', '#2f8580', '#6cbca5'],
  lime: ['#26330f', '#4e6a1c', '#89a42c', '#c6d65e'],
  ember: ['#3a160c', '#77301a', '#b65c28', '#e69a56'],
  amber: ['#3a280e', '#77561a', '#bd8a2c', '#ecc266'],
} as const;
export type AlienHue = keyof typeof ALIEN;
/** the hue that means each alert level */
export const LEVEL_HUE: Record<string, AlienHue> = { ok: 'lime', info: 'teal', warn: 'amber', crit: 'ember', bad: 'ember', new: 'violet' };

const tokens = Object.entries(ALIEN).map(([k, r]) => r.map((c, i) => `--al-${k}-${i}: ${c};`).join(' ')).join('\n  ');
const lampCls = (Object.keys(ALIEN) as AlienHue[]).map((k) => `.al-l.${k} { --c0: var(--al-${k}-0); --c1: var(--al-${k}-2); --c3: var(--al-${k}-3); }`).join('\n');
// the old cream chips, now V1 steel: dark worn metal, a 1 px bevel, a black outline and amber Alagard
const CHIPS = ['.k7-fi.k7-keyed .k7-hint', '.kp-kh b.k7-t16', '.h7-dock .h7-dkey', '.bk-tier.k7-t16', '.bz-ll .tm', '.bz-stamp', '.lf8-esc', '.cx-al .n', '.cn-help span'];
const HOT = ['.k7-fi.k7-keyed.hot .k7-hint', '.h7-dock .k7-fi.hot .h7-dkey'];
// category colours for the build tabs (the order of the catalogue: one hue per category, the same everywhere)
const CAT: AlienHue[] = ['lime', 'amber', 'teal', 'ember', 'violet'];
const cats = CAT.map((h, i) => `.bm-tab:nth-child(5n+${i + 1}), .bk-tabs > :nth-child(5n+${i + 1}) { --cat: var(--al-${h}-2); --cat-l: var(--al-${h}-3); }`).join('\n');

const CSS = `
:root {
  ${tokens}
}
${CHIPS.join(',\n')} { background: #2a2e32 !important; color: var(--al-amber-3) !important; text-shadow: 1px 1px 0 #050607 !important;
  box-shadow: inset 1px 1px 0 #4d555c, inset -1px -1px 0 #15181b, 0 0 0 1px #050607, 1px 2px 0 #050607 !important; }
${HOT.join(',\n')} { background: #343a3f !important; color: var(--al-lime-3) !important;
  box-shadow: inset 0 0 0 1px var(--al-lime-1), 0 0 0 1px #050607, 0 0 0 2px var(--al-lime-2), 1px 3px 0 #050607 !important; }
.bz-life b { background: var(--al-teal-3) !important; }
.c8-tile .c8-bar::before { background: var(--al-lime-2) !important; opacity: .9 !important; }
.c8-tile.warn .c8-bar::before { background: var(--al-amber-2) !important; }
.c8-tile.crit .c8-bar::before { background: var(--al-ember-2) !important; }
body .fc-ui .fc-meter { background: #1d2124 !important; }
/* buttons and keys: a coloured lit rim on hover (teal), amber while held, a lime flash on confirm */
.fx-hot { outline: 2px solid var(--rim, var(--al-teal-3)); outline-offset: 2px; }
.fx-hot.fx-dn { outline-color: var(--al-amber-3); }
.fx-ok { animation: al-ok .42s steps(3, jump-none) 1; }
@keyframes al-ok { 0% { outline: 3px solid var(--al-lime-3); outline-offset: 1px; filter: brightness(1.55) saturate(1.2); }
  60% { outline: 2px solid var(--al-lime-2); outline-offset: 2px; filter: brightness(1.2); } 100% { outline: 2px solid transparent; filter: none; } }
/* category colours: a lit strip under each build tab, a full rim on the open one */
${cats}
.bm-tab, .bk-tabs > * { box-shadow: inset 0 -3px 0 var(--cat, transparent); }
.bm-tab.on, .bk-tabs > .on { outline: 2px solid var(--cat-l, var(--al-amber-3)); outline-offset: -2px; }
/* the alien indicator lamps: a 6 px pixel lamp (outline, lit bevel), blinking in patterns read from real state */
.c8-ind { display: flex; gap: 3px; align-self: center; flex: none; margin: 0 2px; }
.al-l { display: block; width: 6px; height: 6px; box-sizing: border-box; --c0: #15181b; --c1: #2a2f33; --c3: #3c4349;
  background: var(--c1); box-shadow: 0 0 0 1px #050607, inset 1px 1px 0 var(--c3), inset -1px -1px 0 var(--c0); }
${lampCls}
.al-l.off { --c0: #111316; --c1: #22262a; --c3: #31373c; }
.al-l.b-slow { animation: al-bk 1.6s steps(1, end) infinite; }
.al-l.b-fast { animation: al-bk .5s steps(1, end) infinite; }
.al-l.b-n1 { animation: al-n1 2.2s steps(1, end) infinite; }
.al-l.b-n2 { animation: al-n2 2.2s steps(1, end) infinite; }
.al-l.b-n3 { animation: al-n3 2.2s steps(1, end) infinite; }
.al-l.b-pulse, .h7-dock .d8-bay.al-new .d8-led { animation: al-pulse 1.2s steps(1, end) infinite; }
.h7-dock .d8-bay.al-new .d8-led { background: var(--al-violet-3) !important; box-shadow: 0 0 0 1px #050607, inset -1px -1px 0 var(--al-violet-1) !important; }
@keyframes al-bk { 0% { filter: none; } 50% { filter: brightness(.3); } }
@keyframes al-n1 { 0% { filter: none; } 12% { filter: brightness(.3); } }
@keyframes al-n2 { 0% { filter: none; } 10% { filter: brightness(.3); } 20% { filter: none; } 30% { filter: brightness(.3); } }
@keyframes al-n3 { 0% { filter: none; } 8% { filter: brightness(.3); } 16% { filter: none; } 24% { filter: brightness(.3); } 32% { filter: none; } 40% { filter: brightness(.3); } }
@keyframes al-pulse { 0% { filter: none; } 25% { filter: brightness(.72); } 50% { filter: brightness(.45); } 75% { filter: brightness(.72); } }
@media (prefers-reduced-motion: reduce) { .al-l, .fx-ok, .h7-dock .d8-bay.al-new .d8-led { animation: none !important; } }
`;
let done = false;
export function installAlien() {
  if (done || typeof document === 'undefined') return; done = true;
  const st = document.createElement('style'); st.id = 'al-pal'; st.textContent = CSS; document.head.append(st);
}
