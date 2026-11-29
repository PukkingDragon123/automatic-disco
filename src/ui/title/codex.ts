// CODEX & CREDITS (MENU v8). CODEX: the programme, the ship, Unit 07, the people and the rival blocs, each with its
// picture rendered from its own model (the crew from their rigs, the MERIDIAN from her hull, the blocs' landers as
// they stand on the planet) and what the game knows of it. CREDITS: CREDITS.md itself, read at build time, set as
// sections and rows (every asset, its author and licence).
import * as THREE from 'three';
import type { PanelCtx, TitlePanel, PadBtn } from './title';
import { VERSION } from './title';
import { panel, pkey, section, para, kv, keyHint } from '../kit/panel';
import { uiSfx } from '../kit/sound';
import { toon } from '../kit/model3d';
import { portraitHD, stillHD, PlanetView } from './pview';
import { ROSTER, CREW_IDS, type CrewId } from '../../ship/crew/roster';
import { GUIDE_ID, GUIDE_DEF, registerGuide } from '../../social/guide';
import { Unit07 } from '../../ship/crew/unit07';
import { Bin, Mats } from '../../ship/hub/kit';
import { buildExterior } from '../../ship/hub/exterior';
import { desktop } from '../../desktop';
import CREDITS from '../../../CREDITS.md?raw';

const div = (cls: string, parent?: HTMLElement | null, text?: string) => { const e = document.createElement('div'); e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };
const CSS = `
.cx-cols { grid-template-columns: 230px minmax(0, 1fr); }
.cx-list { display: flex; flex-direction: column; gap: 2px; }
.cx-e { padding: 5px 10px; cursor: pointer; box-shadow: inset 0 0 0 1px rgba(0,0,0,.55); background: rgba(255,255,255,.02); }
.cx-e .k7-t16 { color: #d8d2bc; }
.cx-e .s.k7-t16 { color: #8a9490; display: block; white-space: normal; line-height: 16px; }
.cx-e:hover { background: rgba(255,200,110,.06); }
.cx-e.on { background: linear-gradient(90deg, rgba(255,176,72,.22), rgba(255,176,72,.03)); box-shadow: inset 3px 0 0 #ffb040, inset 0 0 0 1px rgba(0,0,0,.55); }
.cx-e.on .k7-t16:first-child { color: #fff0c8; }
.cx-page { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 16px; align-items: start; }
.cx-fig { position: relative; width: 220px; height: 220px; display: grid; place-items: center; overflow: hidden; background: radial-gradient(circle at 50% 42%, #1c2a36, #05070a 72%) !important; }
.cx-fig canvas { display: block; position: relative; }
.cx-fig .cap.k7-t16 { position: absolute; left: 8px; bottom: 6px; color: #ffd890; }
.cx-crew { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 6px; margin-top: 6px; }
.cx-cm { display: grid; grid-template-columns: 48px 1fr; gap: 8px; align-items: center; }
.cx-cm .ph { width: 48px; height: 48px; background: radial-gradient(circle at 40% 35%, #2a3440, #0c1014); box-shadow: inset 0 0 0 2px #07080b; }
.cx-cm .k7-t16 { white-space: normal; line-height: 16px; }
.cx-cm .r.k7-t16 { color: #9aa294; }
.cr-sec { margin-top: 4px; }
.cr-row { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) 90px; gap: 10px; padding: 2px 0; box-shadow: 0 1px 0 rgba(255,255,255,.03); }
.cr-row .k7-t16 { white-space: normal; line-height: 17px; color: #ddd8c2; overflow-wrap: anywhere; }
.cr-row .a.k7-t16 { color: #9fd0d8; } .cr-row .l.k7-t16 { color: #b8e0a0; text-align: right; }
`;
let styled = false;

// ------------------------------------------------------------------ the blocs' landers, as on the planet
const lit = (c: number) => new THREE.MeshLambertMaterial({ color: c });
function concordLander(): THREE.Group {
  const g = new THREE.Group(), grey = lit(0x8a8e8a), dark = lit(0x3a3e3e), red = lit(0xa8322a), tan = lit(0xc8bc9a);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.2, 8), grey); drum.position.y = 1.4; g.add(drum);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; const r = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.24, 0.08), dark); r.position.set(Math.cos(a) * 1.04, 1.4, Math.sin(a) * 1.04); g.add(r); }
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.13, 1.13, 0.22, 8), red); band.position.y = 1.75; g.add(band);
  const sph = new THREE.Mesh(new THREE.SphereGeometry(0.8, 20, 14), tan); sph.position.y = 2.55; g.add(sph);
  const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 14), dark); hatch.rotation.x = Math.PI / 2; hatch.position.set(0, 2.6, 0.78); g.add(hatch);
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), lit(0xd8d4c4)); f.position.set(s * 1.35, 1.2, 0.3); g.add(f); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; const l = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 6), dark); l.position.set(Math.cos(a) * 1.2, 0.6, Math.sin(a) * 1.2); l.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45); g.add(l); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 10), dark); p.position.set(Math.cos(a) * 1.55, 0.04, Math.sin(a) * 1.55); g.add(p); }
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 4), dark); ant.position.set(0.3, 3.6, 0); g.add(ant);
  return g;
}
function consortiumLander(): THREE.Group {
  const g = new THREE.Group(), white = lit(0xe4e2da), red = lit(0xc0302a), dark = lit(0x2e3236);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 3.4, 20), white); body.position.y = 2.2; g.add(body);
  const nose = new THREE.Mesh(new THREE.LatheGeometry([0, 0.15, 0.3, 0.45, 0.55].map((r, i) => new THREE.Vector2(r === 0 ? 0.001 : r, (4 - i) * 0.32)).reverse(), 20), white); nose.position.y = 3.9; g.add(nose);
  for (const y of [1.2, 2.6, 3.7]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.18, 20), red); b.position.y = y; g.add(b); }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const f = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 0.8), red); f.position.set(Math.cos(a) * 0.75, 0.9, Math.sin(a) * 0.75); f.rotation.y = -a; g.add(f); const l = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), dark); l.position.set(Math.cos(a) * 0.95, 0.4, Math.sin(a) * 0.95); l.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); g.add(l); }
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 0.4, 16, 1, true), dark); bell.position.y = 0.3; g.add(bell);
  return g;
}

/** the UNAA's medallion: an enamelled disc in a brass rim, the white globe with its meridians, the programme's band */
function unaaMedal(): THREE.Group {
  const g = new THREE.Group();
  const brass = new THREE.MeshPhongMaterial({ color: 0xd8a848, specular: 0xfff0c0, shininess: 70 }), blue = new THREE.MeshPhongMaterial({ color: 0x1c3a6a, specular: 0x6080c0, shininess: 90 });
  const white = new THREE.MeshPhongMaterial({ color: 0xe8ecef, specular: 0xffffff, shininess: 50 }), orange = new THREE.MeshPhongMaterial({ color: 0xd8662a, specular: 0xffc090, shininess: 60 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.16, 64), blue); disc.rotation.x = Math.PI / 2; g.add(disc);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.1, 16, 72), brass); g.add(rim);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.56, 48, 32, 0, Math.PI * 2, 0, Math.PI), white); globe.scale.z = 0.45; globe.position.z = 0.06; g.add(globe);
  for (const a of [-0.6, 0, 0.6]) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.565, 0.018, 8, 64), brass); m.rotation.y = a; m.scale.z = 0.45; m.position.z = 0.06; g.add(m); }
  for (const y of [-0.28, 0, 0.28]) { const r = Math.sqrt(0.56 * 0.56 - y * y); const l = new THREE.Mesh(new THREE.TorusGeometry(r, 0.016, 8, 64), brass); l.position.set(0, y, 0.06); l.rotation.x = Math.PI / 2; l.scale.y = 0.45; g.add(l); }
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.045, 10, 72, Math.PI * 1.25), orange); band.rotation.z = -Math.PI * 0.12; band.position.z = 0.1; g.add(band);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const st = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), brass); st.position.set(Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.09); g.add(st); }
  g.rotation.set(-0.15, 0.35, 0);
  return g;
}

interface Entry { id: string; name: string; sub: string; fig: (host: HTMLElement) => void; text: string[]; facts?: [string, string][]; extra?: (host: HTMLElement) => void }

export function codexPanel(ctx: PanelCtx): TitlePanel {
  if (!styled) { styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }
  const R = ctx.flow.engine.renderer;
  const P = panel({ title: 'CODEX & CREDITS', tone: 'gun', serial: 'ARCHIVE', lamps: ['green', 'amber'], glands: 2, knobs: 2, stencil: 'UNAA COLONISATION PROGRAMME' });
  P.el.style.flex = '1';
  const tabs = div('tt-tabs', P.body);
  const tCodex = pkey('CODEX', () => show('codex'), { tone: 'cream', lamp: 'green', w: 120, h: 34, sound: 'tab' });
  const tCred = pkey('CREDITS', () => show('credits'), { tone: 'cream', lamp: 'green', w: 120, h: 34, sound: 'tab' });
  tabs.append(tCodex, tCred); const th = div('tt-tabhint', tabs); th.append(keyHint('LB / RB', 'tab'));
  const body = div('tt-col', P.body); body.style.flex = '1'; body.style.minHeight = '0';
  const views: { dispose(): void }[] = [];
  const crewFace = (id: CrewId, css: number) => { if (id === GUIDE_ID) registerGuide(); return portraitHD(R, id, css); };
  const figStill = (key: string, build: () => THREE.Object3D, o: Parameters<typeof stillHD>[4] = {}) => (h: HTMLElement) => { const c = stillHD(R, key, build, 200, o); if (c) h.append(c); };
  const C = (id: CrewId) => ROSTER[id];
  const ENTRIES: Entry[] = [
    { id: 'unaa', name: 'THE UNAA', sub: 'United Nations of Antarctica and the Americas', fig: figStill('unaa-medal', unaaMedal, { yaw: 0, pitch: 0.05, zoom: 1.05 }),
      text: ['The treaty bloc of the southern continent and the two Americas. Where the other blocs send machines to new worlds, the UNAA sends people, and the machines to keep them alive.', 'Its Colonisation Research Programme charts a world, lands a team, and proves that people can live there. Earth keeps score through its directives: the quotas of data and goods you transmit from the settlement.'],
      facts: [['Programme', 'Colonisation Research'], ['Vessels', 'Pathfinder RV-03, Meridian RV-07'], ['Rivals', 'Eurasian Concord, Pacific Consortium']] },
    { id: 'meridian', name: 'MERIDIAN RV-07', sub: 'The research vessel in orbit', fig: figStill('meridian', () => { const bin = new Bin(), M = new Mats(bin); return buildExterior(bin, M, R).root; }, { yaw: 0.95, pitch: 0.18, zoom: 1.9 }),
      text: ['A UNAA research vessel about 70 metres long: the glazed bridge forward, nine rooms along her spine, the engine block aft with its three main bells. Her white hull carries the programme\'s orange band and the UNAA roundel.', 'She holds orbit while the surface team works. Every function you unlock aboard is a room on her deck plan: the bridge monitor that picks the landing, the gene lab, the medbay, the hangar and its workshop, the stores, the galley, engineering and Unit 07\'s own core.'],
      facts: [['Registry', 'UNAA RV-07'], ['Length', 'about 70 m'], ['Crew', '8'], ['Rooms', '9 decks of rooms, cut away from above']] },
    { id: 'unit07', name: 'UNIT 07', sub: 'The programme\'s AI. You.', fig: figStill('unit07', () => { const u = new Unit07(); u.root.scale.setScalar(5); return u.root; }, { yaw: 0.35, pitch: 0.12, zoom: 1.2 }),
      text: ['The programme\'s artificial intelligence, in a floating ball 40 centimetres across: a glossy ceramic shell, one big sensor eye with an iris of aperture blades, two sensor pods with whip antennas, four vectoring thrusters and a gravity ring that lifts and carries what it points at.', 'Dr. Mira Solano built it. On the surface it is the settlement\'s mind: it builds, researches, commands the crew and the machines, trades and argues with the blocs, and answers to Earth.'],
      facts: [['Builder', 'Dr. Mira Solano'], ['Diameter', '40 cm'], ['Reach', 'the gravity ring, the tool turret']] },
    { id: 'solano', name: 'DR. MIRA SOLANO', sub: `${C('solano').role} · ${C('solano').dept}`, fig: (h) => { const f = crewFace('solano', 200); if (f) h.append(f); },
      text: [C('solano').look, C('solano').personality, 'She made Unit 07 and talks to it like a proud parent and a strict teacher at once.'],
      facts: [['Rank', C('solano').rank], ['Age', String(C('solano').age)], ['From', C('solano').origin]] },
    { id: 'crew', name: 'THE CREW', sub: 'Eight aboard, two go down', fig: (h) => { const f = crewFace('quintero', 200); if (f) h.append(f); },
      text: ['Eight people of the programme live aboard the MERIDIAN; two of them (the xenobiologist and the security chief) go down with the pod and work beside Unit 07 on the surface. Their morale, health and stores are yours to keep up from the ship.'],
      extra: (host) => { const g = div('cx-crew', host); for (const id of CREW_IDS) { const c = C(id), r = div('cx-cm', g), ph = div('ph', r), t = div('', r); div('k7-t16', t, c.name); div('k7-t16 r', t, `${c.job}, ${c.age} · ${c.origin}`); setTimeout(() => { const f = crewFace(id, 48); if (f) ph.append(f); }, 60); } } },
    { id: 'teo', name: 'TEO BARRERA', sub: 'Survey lead of the PATHFINDER, stranded', fig: (h) => { const f = crewFace(GUIDE_ID as CrewId, 200); if (f) h.append(f); },
      text: ['Survey lead of the UNAA PATHFINDER (RV-03), the programme\'s earlier mission. Stranded six years when the Pathfinder\'s lander broke up, he has lived beside its cargo pod ever since, and he is already at the crash site when Unit 07 comes down.', GUIDE_DEF.personality, 'He teaches through quests. The closer you are to him, the more he shows you: closeness unlocks functions on the skill tree.'],
      facts: [['Age', String(GUIDE_DEF.age)], ['From', GUIDE_DEF.origin], ['Years down', '6']] },
    { id: 'concord', name: 'EURASIAN CONCORD', sub: 'Rival bloc: works to a directive', fig: figStill('concord', concordLander, { yaw: 0.7, pitch: 0.22, zoom: 1.1 }),
      text: ['A disciplined bloc that works to a directive and says so on the radio. Its landers are riveted octagonal service drums on four splayed legs under a spherical descent module; its columns move slowly and hold the ground they take.', 'Relations run from a war footing to an alliance. From the EMPIRE overview: gifts, trade deals and pacts while it lasts; raids on your settlements if it comes to war.'],
      facts: [['Callsigns', 'Granite, Bastion, Anvil'], ['Style', 'armour, artillery, bunkers']] },
    { id: 'consortium', name: 'PACIFIC CONSORTIUM', sub: 'Rival bloc: counts everything', fig: figStill('consortium', consortiumLander, { yaw: 0.6, pitch: 0.18, zoom: 1.05 }),
      text: ['A corporate bloc that counts everything: it will trade stock for your survey data, and its compliance officers are on every channel. Its rockets stand slim on three legs with red bands; its scouts and raid groups strike fast at mining rigs.', 'Like the Concord it can be bought, bargained with or fought: its relations, deals and treaties live in the EMPIRE overview.'],
      facts: [['Callsigns', 'Tidewater, Reef, Lantern'], ['Style', 'scouts, raids, bucket-wheel miners']] },
    { id: 'worlds', name: 'THE WORLDS', sub: 'Five worlds to a system', fig: (h) => { const v = new PlanetView(200, 200); v.setWorld(ctx.title.bd.world); h.append(v.cv); views.push(v); },
      text: ['Each expedition charts a star system of five worlds, fixed by its seed. A world is twelve regions, each with its own biome, danger and landing field; the rival blocs hold some of them.', 'You land in one region and grow from the pod into a settlement, then outposts and cities joined by road and rail. Hold enough regions and the world becomes yours.'],
      facts: [['Regions per world', '12'], ['Biomes', 'meadow to ash barrens, reefs and open ocean']] },
  ];
  let cur = 0;
  const showCodex = () => {
    body.textContent = '';
    const cols = div('tt-cols cx-cols', body);
    const list = div('cx-list tt-scroll', cols), page = div('tt-col tt-scroll', cols);
    const rows = ENTRIES.map((e, i) => { const r = div('cx-e', list); r.dataset.nav = '1'; div('k7-t16', r, e.name); const s = div('k7-t16 s', r, e.sub); void s; r.addEventListener('click', () => { cur = i; uiSfx('select', 0.6); paint(); }); r.addEventListener('pointerenter', () => uiSfx('hover', 0.3)); return r; });
    const paint = () => {
      rows.forEach((r, i) => r.classList.toggle('on', i === cur));
      views.forEach((v) => v.dispose()); views.length = 0;
      page.textContent = '';
      const e = ENTRIES[cur];
      page.append(section(e.name, e.sub.toUpperCase()));
      const pg = div('cx-page', page);
      const fig = div('cx-fig tt-well', pg); const txt = div('', pg);
      setTimeout(() => { try { e.fig(fig); } catch (err) { console.warn('codex figure', e.id, err); } }, 30);
      for (const t of e.text) txt.append(para(t));
      for (const [k, v] of e.facts ?? []) txt.append(kv(k, v).el);
      e.extra?.(page);
    };
    paint();
    (body as unknown as { _step: (d: number) => void })._step = (d: number) => { cur = (cur + d + ENTRIES.length) % ENTRIES.length; uiSfx('hover', 0.4); paint(); rows[cur].scrollIntoView({ block: 'nearest' }); };
  };
  const showCredits = () => {
    body.textContent = '';
    const sc = div('tt-scroll', body); sc.style.flex = '1';
    sc.append(section(`ODDWORLD ${VERSION}`, desktop ? 'DESKTOP BUILD' : 'BROWSER BUILD'));
    sc.append(para('Every asset below is credited with its author and licence. Code: three.js (MIT), Vite (MIT), Electron for the desktop build (MIT); the title\'s procedural noise after webgl-noise by Ashima Arts and Stefan Gustavson (MIT). Font: Alagard by Hewett Tsoi.', { dim: true }));
    const clean = (s: string) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[`*_]/g, '').replace(/<([^>]+)>/g, '$1').trim();
    let rows: HTMLElement | null = null;
    for (const raw of String(CREDITS).split('\n')) {
      const l = raw.trim();
      if (!l) continue;
      if (l.startsWith('# ')) continue;
      if (l.startsWith('## ')) { sc.append(section(clean(l.slice(3)).toUpperCase())); rows = null; continue; }
      if (l.startsWith('### ')) { const h = section(clean(l.slice(4))); h.classList.add('cr-sec'); sc.append(h); rows = null; continue; }
      if (l.startsWith('|')) {
        const cells = l.split('|').slice(1, -1).map((c) => clean(c));
        if (cells.every((c) => /^-+$/.test(c) || c === '')) continue;
        if (/^(file|files|source|asset)s?$/i.test(cells[0]) && cells.some((c) => /licen[cs]e/i.test(c))) continue;
        if (!rows) { rows = div('', sc); }
        const r = div('cr-row', rows);
        const lic = cells[cells.length - 1], who = cells.length >= 4 ? cells[cells.length - 2] : cells[1] ?? '';
        div('k7-t16', r, cells.length >= 4 ? `${cells[0]} · ${cells[1]}` : cells[0]); div('k7-t16 a', r, /^https?:/.test(who) ? cells[cells.length - 3] ?? '' : who); div('k7-t16 l', r, lic);
        continue;
      }
      rows = null;
      sc.append(para(clean(l), { dim: true }));
    }
  };
  let tab: 'codex' | 'credits' = 'codex';
  const show = (t: 'codex' | 'credits') => { tab = t; tCodex.setOn(t === 'codex'); tCred.setOn(t === 'credits'); views.forEach((v) => v.dispose()); views.length = 0; if (t === 'codex') showCodex(); else showCredits(); };
  show('codex');
  void toon;
  return {
    el: P.el, side: 1,
    key(e) {
      if (e.key === 'Tab') { show(tab === 'codex' ? 'credits' : 'codex'); uiSfx('tab', 0.5); return true; }
      if (tab === 'codex' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { (body as unknown as { _step: (d: number) => void })._step(e.key === 'ArrowDown' ? 1 : -1); return true; }
      return false;
    },
    pad(b: PadBtn) {
      if (b === 'lb' || b === 'rb') { show(tab === 'codex' ? 'credits' : 'codex'); uiSfx('tab', 0.5); return true; }
      if (tab === 'codex' && (b === 'up' || b === 'down')) { (body as unknown as { _step: (d: number) => void })._step(b === 'down' ? 1 : -1); return true; }
      return false;
    },
    dispose() { views.forEach((v) => v.dispose()); P.dispose(); },
  };
}
