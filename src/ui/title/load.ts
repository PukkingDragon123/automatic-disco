// LOAD EXPEDITION (MENU v8): every filed expedition (saves.ts) as a save card in a kit housing: its picture (the
// game's own frame when it was saved, else the world rendered), the settlement and the world, time played, when it
// was saved, settlements, population, buildings, the odds. The picked card fills the detail plate on the right with
// everything known about it; LOAD puts it back as the live save and goes; DELETE asks first.
import type { PanelCtx, TitlePanel, PadBtn } from './title';
import { DIFF_NAME } from './title';
import { panel, pkey, section, para, kv, status, keyHint, type Panel } from '../kit/panel';
import { uiSfx } from '../kit/sound';
import { pop } from '../kit/juice';
import { ModelView } from '../kit/model3d';
import { listSlots, loadSlot, deleteSlot, thumbOf, playedText, agoText, dateText, liveId, type SlotMeta } from './saves';
import { makePlanet } from '../../world/planet';
import { worldModel } from './models';

const div = (cls: string, parent?: HTMLElement | null, text?: string) => { const e = document.createElement('div'); e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };
const CSS = `
.ld-cols { grid-template-columns: minmax(0, 1fr) 380px; }
.ld-list { display: flex; flex-direction: column; gap: 8px; padding: 4px 2px 8px; }
.ld-card { cursor: pointer; transition: transform .18s cubic-bezier(.3,1.5,.5,1); }
.ld-card:hover { transform: translateX(4px); }
.ld-card.on { transform: translateX(8px); }
.ld-card .kp-body { display: grid; grid-template-columns: 176px 1fr; gap: 12px; align-items: center; }
.ld-pic { position: relative; width: 176px; height: 99px; overflow: hidden; display: grid; place-items: center; }
.ld-pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ld-pic.globe { background: radial-gradient(circle at 50% 60%, #14222e, #05070a 72%); }
.ld-pic::after { content: ''; position: absolute; inset: 0; box-shadow: inset 0 0 0 2px #07080b; background: linear-gradient(160deg, rgba(200,230,255,.10), rgba(255,255,255,0) 40%); pointer-events: none; }
.ld-live.k7-t16 { position: absolute; left: 6px; top: 4px; z-index: 1; color: #4cff78; }
.ld-t .p.k7-t16 { color: #fff0c8; font-size: 32px; line-height: 34px; }
.ld-t .w.k7-t16 { color: #9fd0d8; }
.ld-t .m { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 4px; }
.ld-t .m span.k7-t16 { color: #c8c2aa; }
.ld-t .m span b { color: #f0b860; font-weight: normal; }
.ld-card.on .kp-cv { filter: brightness(1.18) drop-shadow(0 0 8px rgba(255,180,70,.35)); }
.ld-big { position: relative; height: 200px; margin-bottom: 8px; display: grid; place-items: center; overflow: hidden; }
.ld-big img { width: 100%; height: 100%; object-fit: cover; }
.ld-keys { display: flex; gap: 8px; margin-top: 10px; }
.ld-empty { display: grid; place-items: center; align-content: center; gap: 12px; flex: 1; text-align: center; }
`;
let styled = false;

export function loadPanel(ctx: PanelCtx): TitlePanel {
  if (!styled) { styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }
  const P = panel({ title: 'LOAD EXPEDITION', tone: 'gun', serial: 'MISSION LOGS', lamps: ['green', 'amber'], glands: 2, toggles: 1, knobs: 2, stencil: 'CORE ARCHIVE UNIT 07' });
  P.el.style.flex = '1';
  let slots = listSlots(), pick = 0;
  const views: ModelView[] = [], cards: Panel[] = [];
  const live = liveId();
  const pic = (m: SlotMeta, w: number, h: number, host: HTMLElement) => {
    const th = thumbOf(m.id);
    if (th) { const im = document.createElement('img'); im.src = th; im.alt = ''; host.append(im); return; }
    host.classList.add('globe');
    const v = new ModelView(() => worldModel(makePlanet(m.planet)), { w: Math.round(h * 1.6), h: Math.round(h * 1.0), scale: 0.5, spin: 0.2, ink: 2, pitch: 0.3, zoom: 1.35, liveFps: 0 });
    v.cv.style.width = Math.round(h * 0.8) * 2 / 2 + 'px'; v.cv.style.imageRendering = 'auto';
    views.push(v); host.append(v.cv);
  };
  const body = P.body;
  if (!slots.length) {
    const e = div('ld-empty', body);
    e.append(para('No expeditions filed yet.'), para('Every expedition files itself here when it is saved: on the ship (the AI core), from the pause panel, and by the autosave.', { dim: true }));
    const k = pkey('NEW EXPEDITION', () => ctx.title.open('new'), { tone: 'yellow', lamp: 'green', w: 200, h: 40 }); e.append(k);
    return { el: P.el, dispose() { P.dispose(); } };
  }
  const cols = div('tt-cols ld-cols', body);
  const left = div('tt-col', cols), right = div('tt-col tt-scroll', cols);
  left.append(section('FILED EXPEDITIONS', `${slots.length} ON THE CORE`));
  const list = div('ld-list tt-scroll', left); list.style.flex = '1';
  // ---- the detail plate
  const big = div('ld-big tt-well', right);
  const dt = div('', right);
  const keys = div('ld-keys', right);
  const bLoad = pkey('LOAD', () => load(), { tone: 'yellow', lamp: 'green', w: 170, h: 42, sound: 'confirm' });
  const bDel = pkey('DELETE', () => del(), { tone: 'red', lamp: false, w: 130, h: 42 });
  keys.append(bLoad, bDel);
  const st = status('', 'info'); right.append(st.el);
  const paintDetail = () => {
    const m = slots[pick]; if (!m) return;
    cards.forEach((c, i) => c.el.classList.toggle('on', i === pick));
    big.textContent = ''; big.classList.remove('globe'); pic(m, 340, 200, big);
    dt.textContent = '';
    dt.append(section(m.place.toUpperCase(), m.tier === 'ship' ? 'ABOARD' : m.tier.toUpperCase()));
    dt.append(kv('World', m.world).el, kv('Landings', m.landings || 'none yet').el, kv('Played', playedText(m.played)).el);
    dt.append(kv('Settlements', m.settlements || '—').el, kv('Population', m.population || '—').el, kv('Buildings', m.buildings || '—').el);
    dt.append(kv('Difficulty', DIFF_NAME[m.difficulty] ?? `x${(m.difficulty / 100).toFixed(2)}`).el, kv('Started', dateText(m.created)).el, kv('Last saved', dateText(m.saved)).el, kv('System seed', m.run.toString(36).toUpperCase()).el);
    st.set(m.id === live ? 'This is the expedition CONTINUE resumes.' : `Loading makes this the live expedition; ${live ? 'the current one stays filed here.' : 'nothing else is lost.'}`, m.id === live ? 'ok' : 'info');
  };
  const build = () => {
    list.textContent = ''; cards.forEach((c) => c.dispose()); cards.length = 0;
    slots.forEach((m, i) => {
      const c = panel({ tone: i === pick ? 'steel' : 'gun', head: 10, foot: 10, side: 8, lamps: [], hazard: false, glands: 0, vents: false, guards: false, cls: 'ld-card' });
      cards.push(c); list.append(c.el); c.el.dataset.nav = '1';
      const pc = div('ld-pic', c.body); pic(m, 176, 99, pc);
      if (m.id === live) div('ld-live k7-t16', pc, 'LIVE');
      const t = div('ld-t', c.body);
      div('k7-t16 p', t, m.place);
      div('k7-t16 w', t, `${m.world} · ${DIFF_NAME[m.difficulty] ?? 'CUSTOM'} · saved ${agoText(m.saved)}`);
      const mm = div('m', t);
      const stat = (k: string, v: string | number) => { const s = document.createElement('span'); s.className = 'k7-t16'; s.innerHTML = `<b>${k}</b> ${v}`; mm.append(s); };
      stat('PLAYED', playedText(m.played)); stat('SETTLEMENTS', m.settlements || '—'); stat('POP', m.population || '—'); stat('BUILT', m.buildings || '—');
      c.el.addEventListener('click', () => { if (pick === i) return; pick = i; uiSfx('select', 0.6); paintDetail(); pop(big, 0.4); });
      c.el.addEventListener('dblclick', () => load());
      c.el.addEventListener('pointerenter', () => uiSfx('hover', 0.3));
    });
    paintDetail();
  };
  const load = () => {
    const m = slots[pick]; if (!m) return;
    if (!loadSlot(m.id)) { uiSfx('error', 0.5); st.set('That log could not be read back (storage is full or blocked).', 'bad'); return; }
    ctx.title.loaded();
  };
  const del = () => {
    const m = slots[pick]; if (!m) return;
    ctx.title.confirm({ title: 'DELETE EXPEDITION', text: `Delete ${m.place} on ${m.world} (${playedText(m.played)} played)? Its log and picture are wiped from the core. This cannot be undone.`, yes: 'DELETE', no: 'KEEP', then: () => {
      deleteSlot(m.id); uiSfx('slam', 0.4);
      slots = listSlots(); pick = Math.min(pick, slots.length - 1);
      if (!slots.length) { ctx.close(); return; }
      build();
    } });
  };
  build();
  const hints = div('tt-row', P.body); hints.style.marginTop = '6px';
  hints.append(keyHint('↑ ↓', 'pick'), keyHint('ENTER', 'load'), keyHint('DEL', 'delete'), keyHint('ESC', 'back'));
  return {
    el: P.el, side: 1,
    key(e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { pick = Math.max(0, Math.min(slots.length - 1, pick + (e.key === 'ArrowDown' ? 1 : -1))); uiSfx('hover', 0.4); paintDetail(); cards[pick]?.el.scrollIntoView({ block: 'nearest' }); return true; }
      if (e.key === 'Enter') { load(); return true; }
      if (e.key === 'Delete') { del(); return true; }
      return false;
    },
    pad(b: PadBtn) {
      if (b === 'up' || b === 'down') { pick = Math.max(0, Math.min(slots.length - 1, pick + (b === 'down' ? 1 : -1))); uiSfx('hover', 0.4); paintDetail(); cards[pick]?.el.scrollIntoView({ block: 'nearest' }); return true; }
      if (b === 'a') { load(); return true; }
      if (b === 'x') { del(); return true; }
      return false;
    },
    dispose() { views.forEach((v) => v.dispose()); cards.forEach((c) => c.dispose()); P.dispose(); },
  };
}
