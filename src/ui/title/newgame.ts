// NEW EXPEDITION (MENU v8): the mission plan, in one kit panel beside the nav.
//   SEED        the star system (the same seed always charts the same five worlds), typed or rolled
//   DIFFICULTY  four presets with their rules spelled out (random events, Earth's directives, the rival blocs):
//               stored on the run as flags.difficulty (x100), read by src/research/index.ts and src/game/factions
//   CREW        the eight aboard the MERIDIAN, portraits rendered from their own rigs; the two who go down marked
//   WORLD       the system's five worlds (systemWorlds, the bridge monitor's own list) as rendered globes; the picked
//               one turns in a live preview (planetHD) and goes under the ship in the backdrop; its survey facts
//   SITE        its regions, safest first; the picked one lights up on the preview and turns to face you
//   START       BOARD THE MERIDIAN (the story aboard, then the bridge monitor) or DROP NOW (the pod falls on the site)
import type { PanelCtx, TitlePanel, PadBtn } from './title';
import { DIFF_NAME } from './title';
import { panel, pkey, section, para, kv, status, keyHint, slot, bindTip, type PKey } from '../kit/panel';
import { uiSfx } from '../kit/sound';
import { pop } from '../kit/juice';
import { renderModel, fitRoot } from '../kit/model3d';
import { systemWorlds, type World } from '../../ship/hub/monitor';
import { ROSTER, CREW_IDS, TEAMMATES, type CrewId } from '../../ship/crew/roster';
import { crewState } from '../../ship/crew/state';
import { BIOMES } from '../../world/region';
import { PlanetView, portraitHD } from './pview';
import { worldModel } from './models';

export const DIFFS = [
  { k: 70, name: 'SURVEY', line: 'A gentle first landing: room to learn the planet and to make mistakes.', ev: 'every 7 to 13 min', quota: 'asks x0.7, deadlines +20%', rival: '75% output and raid size' },
  { k: 100, name: 'STANDARD', line: 'The programme as planned. Earth expects results; the rival blocs want the same ground.', ev: 'every 5 to 9 min', quota: 'as planned', rival: 'full strength' },
  { k: 125, name: 'FRONTIER', line: 'Thin margins. Trouble comes sooner, Earth asks for more, the blocs push harder.', ev: 'every 4 to 7 min', quota: 'asks x1.25, deadlines -11%', rival: '125% output and raid size' },
  { k: 150, name: 'LAST LIGHT', line: 'For veterans: every system strained, the blocs on a war footing from the first sol.', ev: 'every 3 to 6 min', quota: 'asks x1.5, deadlines -18%', rival: '150% output and raid size' },
];
const div = (cls: string, parent?: HTMLElement | null, text?: string) => { const e = document.createElement('div'); e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };
const CSS = `
.ng-cols { grid-template-columns: minmax(0, 1fr) 430px; }
.ng-seed { display: flex; gap: 10px; align-items: center; }
.ng-seed .tt-input { width: 230px; }
.ng-diffs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }
.ng-crew { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
.ng-cc { position: relative; display: grid; grid-template-columns: 52px 1fr; gap: 8px; align-items: center; padding: 6px; background: linear-gradient(180deg, rgba(255,255,255,.035), rgba(0,0,0,.12)); box-shadow: inset 0 0 0 1px #07080b, inset 0 1px 0 1px rgba(255,255,255,.05); cursor: default; }
.ng-cc .ph { width: 52px; height: 52px; background: radial-gradient(circle at 40% 35%, #2a3440, #0c1014); box-shadow: inset 0 0 0 2px #07080b; display: grid; place-items: center; overflow: hidden; }
.ng-cc .ph canvas { display: block; }
.ng-cc .n.k7-t16 { color: #f2e6c4; white-space: normal; line-height: 16px; }
.ng-cc .r.k7-t16 { color: #9aa294; white-space: normal; line-height: 16px; }
.ng-cc.down::after { content: 'SURFACE TEAM'; position: absolute; right: 4px; top: 3px; font-family: 'Alagard'; font-size: 16px; line-height: 16px; color: #8fd8e8; text-shadow: 0 0 0 #000, 1px 1px 0 #000; transform: scale(.75); transform-origin: 100% 0; }
.ng-world { display: grid; grid-template-columns: 210px 1fr; gap: 12px; align-items: start; }
.ng-prev { position: relative; width: 210px; height: 210px; }
.ng-prev .tt-well { position: absolute; inset: 0; }
.ng-prev canvas { position: absolute; inset: 4px; }
.ng-prev .tag.k7-t16 { position: absolute; left: 10px; top: 8px; color: #ffd890; z-index: 1; }
.ng-worlds { display: flex; gap: 6px; margin: 8px 0 4px; }
.ng-sites { display: flex; flex-direction: column; gap: 3px; }
.ng-site { display: grid; grid-template-columns: 1fr auto 70px; gap: 8px; align-items: center; padding: 3px 8px; cursor: pointer; box-shadow: inset 0 0 0 1px rgba(0,0,0,.6); background: rgba(255,255,255,.02); }
.ng-site:hover { background: rgba(255,200,110,.06); }
.ng-site.on { background: linear-gradient(90deg, rgba(255,176,72,.22), rgba(255,176,72,.04)); box-shadow: inset 2px 0 0 #ffb040, inset 0 0 0 1px rgba(0,0,0,.6); }
.ng-site .n.k7-t16 { color: #efe6c8; overflow: hidden; text-overflow: ellipsis; }
.ng-site .b.k7-t16 { color: #9aa294; }
.ng-site.held { opacity: .45; }
.ng-pips { display: flex; gap: 2px; justify-content: flex-end; }
.ng-pips i { width: 9px; height: 10px; background: #2a1a10; box-shadow: inset 0 0 0 1px #07080b; }
.ng-pips i.on { background: linear-gradient(180deg, #ffc080, #e05a28); box-shadow: inset 0 0 0 1px #07080b, 0 0 6px rgba(255,120,40,.5); }
.ng-mode { display: flex; gap: 6px; }
.ng-launch { margin-left: auto; }
`;
let styled = false;
const pips = (n: number, of = 5) => { const e = div('ng-pips'); for (let i = 0; i < of; i++) { const p = document.createElement('i'); if (i < n) p.className = 'on'; e.append(p); } return e; };
const seedText = (n: number) => n.toString(36).toUpperCase();
const seedOf = (s: string) => { const v = parseInt(s.replace(/[^0-9A-Z]/gi, '') || '0', 36); return Math.abs(v || 1) % 1e9; };
const BIOME_NAME = (b: string) => (BIOMES as unknown as Record<string, { name?: string }>)[b]?.name ?? b;
const DIFF_WORD = ['', 'GENTLE', 'MILD', 'HARSH', 'SEVERE', 'HOSTILE'];

export function newGamePanel(ctx: PanelCtx): TitlePanel {
  if (!styled) { styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }
  const P = panel({ title: 'NEW EXPEDITION', tone: 'gun', serial: 'MISSION PLAN', lamps: ['green', 'amber'], glands: 2, toggles: 2, knobs: 2, stencil: 'UNAA COLONISATION PROGRAMME' });
  const intro = !!crewState().intro;
  const S = { seed: Math.floor(Math.random() * 36 ** 6), diff: 100, wi: 0, site: null as number | null, mode: (intro ? 'drop' : 'board') as 'board' | 'drop' };
  let worlds: World[] = [];
  const cols = div('tt-cols ng-cols', P.body);
  const left = div('tt-col tt-scroll', cols), right = div('tt-col tt-scroll', cols);
  const cleanup: (() => void)[] = [];

  // ---------------------------------------------------------------- seed
  const seedSec = section('EXPEDITION SEED', ''); left.append(seedSec);
  const sr = div('ng-seed', left);
  const inp = document.createElement('input'); inp.className = 'tt-input'; inp.maxLength = 9; inp.spellcheck = false; inp.autocapitalize = 'characters'; inp.placeholder = 'SEED';
  sr.append(inp);
  const roll = pkey('ROLL', () => { S.seed = Math.floor(Math.random() * 36 ** 6); inp.value = seedText(S.seed); uiSfx('scroll', 0.6); recharted(); }, { tone: 'cream', lamp: false, w: 90, h: 38 });
  sr.append(roll);
  left.append(para('The seed charts the star system: the same seed always finds the same five worlds, their regions and their rival claims. Share it to race a friend on the same ground.', { dim: true }));
  inp.addEventListener('input', () => { inp.value = inp.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 9); uiSfx('tick', 0.35, 1.2); });
  inp.addEventListener('change', () => { S.seed = seedOf(inp.value); recharted(); });
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { S.seed = seedOf(inp.value); recharted(); inp.blur(); } if (e.key === 'Escape') inp.blur(); });

  // ---------------------------------------------------------------- difficulty
  left.append(section('DIFFICULTY', 'APPLIES TO THE WHOLE EXPEDITION'));
  const dRow = div('ng-diffs', left);
  const dKeys: PKey[] = DIFFS.map((d) => { const k = pkey(d.name, () => { S.diff = d.k; uiSfx('toggle', 0.6); paintDiff(); paintStatus(); }, { tone: d.k >= 150 ? 'red' : d.k >= 125 ? 'yellow' : 'cream', lamp: 'green', w: 128, h: 36 }); dRow.append(k); return k; });
  const dLine = para(''); left.append(dLine);
  const dEv = kv('Random events', ''), dQ = kv("Earth's directives", ''), dR = kv('Rival programmes', '');
  left.append(dEv.el, dQ.el, dR.el);
  left.append(para('Harder regions add their own danger on top: events come sooner there and the blocs dig in deeper.', { dim: true }));
  const paintDiff = () => {
    const d = DIFFS.find((x) => x.k === S.diff)!;
    dKeys.forEach((k, i) => k.setOn(DIFFS[i].k === S.diff));
    dLine.textContent = d.line; dEv.set(d.ev); dQ.set(d.quota); dR.set(d.rival);
  };
  paintDiff();

  // ---------------------------------------------------------------- crew
  left.append(section('CREW MANIFEST', `${CREW_IDS.length} ABOARD · ${TEAMMATES.length} GO DOWN WITH UNIT 07`));
  const grid = div('ng-crew', left);
  CREW_IDS.forEach((id: CrewId, i) => {
    const c = ROSTER[id];
    const card = div('ng-cc' + (TEAMMATES.includes(id) ? ' down' : ''), grid); card.dataset.nav = '1'; card.tabIndex = -1;
    const ph = div('ph', card); const tx = div('', card);
    div('k7-t16 n', tx, c.short === c.name ? c.name : c.name.replace(/^(Dr\.|Capt\.|Lt\.|Sgt\.) /, ''));
    div('k7-t16 r', tx, c.job);
    bindTip(card, () => ({ title: c.name, sub: `${c.role} · ${c.dept}`, desc: c.personality, rows: [['Rank', c.rank], ['Age', c.age], ['From', c.origin]], status: TEAMMATES.includes(id) ? ['Goes down with the pod as part of the surface team.', 'info'] : ['Stays aboard the MERIDIAN in orbit.', 'ok'] }));
    const t = setTimeout(() => { const f = portraitHD(ctx.flow.engine.renderer, id, 52); if (f) ph.append(f); }, 120 + i * 110);
    cleanup.push(() => clearTimeout(t));
  });

  // ---------------------------------------------------------------- world
  right.append(section('TARGET WORLD', ''));
  const wRow = div('ng-world', right);
  const prevBox = div('ng-prev', wRow); div('tt-well', prevBox);
  const view = new PlanetView(202, 202); prevBox.append(view.cv);
  const ptag = div('k7-t16 tag', prevBox, '');
  const facts = div('', wRow);
  const worldsRow = div('ng-worlds', right);
  right.append(section('LANDING SITE', 'SAFEST FIRST'));
  const sites = div('ng-sites', right);
  const siteNote = para('', { dim: true }); right.append(siteNote);

  const paintWorld = () => {
    const w = worlds[S.wi]; if (!w) return;
    view.setWorld(w.planet);
    ctx.title.showWorld(w.seed);
    ptag.textContent = w.planet.name.toUpperCase();
    facts.textContent = '';
    facts.append(kv('Difficulty', DIFF_WORD[w.diff] ?? '', { color: w.diff >= 4 ? '#ffb090' : w.diff >= 3 ? '#ffe09a' : '#b8f0a0' }).el);
    for (const [k, v] of w.facts) facts.append(kv(k[0] + k.slice(1).toLowerCase(), v).el);
    facts.append(para(w.tag, { dim: true }));
    // the sites
    sites.textContent = '';
    const list = w.planet.regions.slice().sort((a, b) => a.danger - b.danger);
    if (S.site === null || !list.some((r) => r.id === S.site)) S.site = list[0]?.id ?? null;
    list.forEach((r) => {
      const e = div('ng-site' + (r.id === S.site ? ' on' : ''), sites); e.dataset.nav = '1';
      div('k7-t16 n', e, r.name); div('k7-t16 b', e, BIOME_NAME(r.biome).toUpperCase()); e.append(pips(Math.round(r.danger), 5));
      e.addEventListener('click', () => { S.site = r.id; uiSfx('select', 0.6); paintSites(); paintStatus(); });
      e.addEventListener('pointerenter', () => uiSfx('hover', 0.3));
      bindTip(e, () => ({ title: r.name, sub: BIOME_NAME(r.biome), rows: [['Danger', `${r.danger} of 5`], ['Region', `${r.id + 1} of ${w.planet.regions.length}`]], status: [r.danger <= 1 ? 'A soft landing: few threats, slow rivals.' : r.danger >= 3 ? 'Dangerous ground: expect the blocs and the wildlife early.' : 'Manageable, with some trouble.', r.danger >= 3 ? 'warn' : 'ok'] }));
    });
    paintSites();
    slots.forEach((s, i) => s.set({ state: i === S.wi ? 3 : 1 }));
  };
  const paintSites = () => {
    const w = worlds[S.wi];
    [...sites.children].forEach((c, i) => { const list = w.planet.regions.slice().sort((a, b) => a.danger - b.danger); c.classList.toggle('on', list[i]?.id === S.site); });
    view.setSel(w.planet, S.site);
    const r = w.planet.regions.find((x) => x.id === S.site);
    siteNote.textContent = r ? `${r.name}: ${BIOME_NAME(r.biome).toLowerCase()}, danger ${r.danger}. The pod comes down on its landing field.` : '';
  };
  let slots: ReturnType<typeof slot>[] = [];
  const recharted = () => {
    worlds = systemWorlds(S.seed);
    S.wi = worlds.reduce((b, x, k) => (x.diff < worlds[b].diff ? k : b), 0);
    S.site = null;
    seedSec.querySelector('.kp-sec-r')!.textContent = `SYSTEM ${seedText(S.seed)}`;
    inp.value = seedText(S.seed);
    worldsRow.textContent = '';
    slots = worlds.map((w, i) => {
      const s = slot(58, { tone: 'gun', title: w.planet.name, onClick: () => { S.wi = i; S.site = null; uiSfx('select', 0.6); paintWorld(); paintStatus(); pop(prevBox, 0.5); } });
      const ic = document.createElement('canvas'); ic.width = ic.height = 88; ic.style.width = ic.style.height = '44px';
      try { renderModel(fitRoot(worldModel(w.planet, { beacon: false })), ic.getContext('2d')!, 88, 88, { yaw: 0.6 + i, pitch: 0.3, ink: 2, zoom: 1.1 }); } catch { /* no GL */ }
      s.set({ icon: ic, count: w.diff <= Math.min(...worlds.map((x) => x.diff)) ? '*' : '', state: i === S.wi ? 3 : 1 });
      bindTip(s.el, () => ({ title: w.planet.name, sub: `${DIFF_WORD[w.diff]} · ${w.tag}`, rows: w.facts.map(([k, v]) => [k[0] + k.slice(1).toLowerCase(), v] as [string, string]), status: [w.diff <= Math.min(...worlds.map((x) => x.diff)) ? 'Recommended for a first landing.' : 'Pick it to see its regions.', 'info'] }));
      worldsRow.append(s.el);
      return s;
    });
    paintWorld(); paintStatus();
  };

  // ---------------------------------------------------------------- start
  const foot = div('tt-foot2', P.body);
  const mode = div('ng-mode', foot);
  const mBoard = pkey('BOARD THE MERIDIAN', () => { S.mode = 'board'; uiSfx('toggle', 0.6); paintStatus(); }, { tone: 'cream', lamp: 'green', w: 196, h: 36 });
  const mDrop = pkey('DROP NOW', () => { S.mode = 'drop'; uiSfx('toggle', 0.6); paintStatus(); }, { tone: 'cream', lamp: 'green', w: 120, h: 36 });
  mode.append(mBoard, mDrop);
  bindTip(mBoard, () => ({ title: 'BOARD THE MERIDIAN', desc: 'Start aboard: Dr. Solano wakes Unit 07, you meet the crew, then choose the landing on the bridge monitor. This world is already set as the target.', status: [intro ? 'You have seen the opening; it plays again for a new crew.' : 'Recommended for your first expedition.', 'info'] }));
  bindTip(mDrop, () => ({ title: 'DROP NOW', desc: 'Skip the ship: the pod falls straight onto the landing site you picked. The ship stays a click away (SHIP AI LINK).', status: ['For players who know the opening.', 'info'] }));
  const st = status('', 'ok'); foot.append(st.el);
  const go = pkey('LAUNCH EXPEDITION', () => launch(), { tone: 'yellow', lamp: 'red', hazard: true, w: 230, h: 44, sound: 'confirm' });
  go.classList.add('ng-launch'); foot.append(go);
  const paintStatus = () => {
    mBoard.setOn(S.mode === 'board'); mDrop.setOn(S.mode === 'drop');
    const w = worlds[S.wi], r = w?.planet.regions.find((x) => x.id === S.site);
    if (!w) { st.set('Charting the system...', 'busy'); return; }
    st.set(S.mode === 'drop' ? `Unit 07 drops on ${r?.name ?? 'the safest site'}, ${w.planet.name}. ${DIFF_NAME[S.diff]}.` : `Board the MERIDIAN over ${w.planet.name}; land from the bridge. ${DIFF_NAME[S.diff]}.`, 'ok');
  };
  const launch = () => {
    const w = worlds[S.wi]; if (!w) { uiSfx('error', 0.5); return; }
    ctx.title.launch({ seed: S.seed, difficulty: S.diff, world: w.seed, region: S.site, mode: S.mode });
  };
  const hints = div('tt-row', P.body); hints.style.marginTop = '6px';
  hints.append(keyHint('LB / RB', 'world'), keyHint('R', 'roll a seed'), keyHint('ENTER', 'launch'), keyHint('ESC', 'back'));

  recharted();
  P.el.style.flex = '1';
  return {
    el: P.el, side: 1,
    key(e) {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return false;
      if (e.key === 'r' || e.key === 'R') { roll.click(); return true; }
      if (e.key === 'Enter' && !document.querySelector('.tt-pf')) { launch(); return true; }
      if (e.key === '[' || e.key === ']') { this.pad!(e.key === '[' ? 'lb' : 'rb'); return true; }
      return false;
    },
    pad(b: PadBtn) {
      if (b === 'lb' || b === 'rb') { S.wi = (S.wi + (b === 'rb' ? 1 : -1) + worlds.length) % worlds.length; S.site = null; uiSfx('select', 0.6); paintWorld(); paintStatus(); return true; }
      if (b === 'x') { roll.click(); return true; }
      return false;
    },
    dispose() { cleanup.forEach((f) => f()); view.dispose(); P.dispose(); },
  };
}
