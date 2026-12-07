// The POD FABRICATOR panel (fabricator.ts): the hand recipes by bench, what each takes and makes, have/need from the
// stores, MAKE 1 and MAKE 5 keys, the queue with the craft in hand on an LED meter, and why it is waiting. C opens and
// closes it (colony.key), as does the pod's FABRICATOR key; Escape closes it.
import type { Colony } from './colony';
import { HAND_RECIPES, BENCH_NAME, HAND_X, type Bench, type HandRecipe } from './fabricator';
import { ITEMS, itemIcon, type ItemId } from '../factory/items';
import { panel, pkey, meter, status, section, bindTip, type Panel, type Meter, type Status, type PKey } from '../ui/kit/panel';
import { ui } from '../ui/kit';
import { sfx } from '../audio/audio';

const nm = (id: string) => ITEMS[id]?.name ?? id;
interface Row { r: HandRecipe; el: HTMLDivElement; io: HTMLDivElement; k1: PKey; k5: PKey; key: string }

export class FabPanel {
  private p: Panel | null = null;
  private rows: Row[] = [];
  private qList!: HTMLDivElement; private qMeter!: Meter; private st!: Status; private qHead!: HTMLDivElement;
  private t = 0; private qKey = '';
  constructor(readonly c: Colony) {}
  get open() { return !!this.p; }
  toggle() { if (this.p) this.close(); else this.show(); }
  show() {
    if (this.p) return;
    css();
    const p = this.p = panel({ title: 'POD FABRICATOR', tone: 'gun', serial: `BY HAND · x${HAND_X} TIME`, lamps: ['green', 'amber'], stencil: 'C · CLOSE', glands: 1, cls: 'cfab' });
    p.text('Unit 07 works by hand inside the pod, three times slower than a machine. A craft takes its inputs out of the stores when it starts and puts what it makes into the hold.', { dim: true });
    const scroll = document.createElement('div'); scroll.className = 'cfab-scroll'; p.body.append(scroll);
    this.rows = [];
    for (const b of ['forge', 'bench'] as Bench[]) {
      const rs = HAND_RECIPES.filter((r) => r.bench === b); if (!rs.length) continue;
      scroll.append(section(BENCH_NAME[b], `${rs.length} RECIPES`));
      for (const r of rs) this.rows.push(this.row(r, scroll));
    }
    this.qHead = section('QUEUE', ''); p.body.append(this.qHead);
    this.qMeter = meter('NOW', 0, { w: 190, segs: 16, col: 'amber', value: '' }); p.body.append(this.qMeter.el);
    this.qList = document.createElement('div'); this.qList.className = 'cfab-q'; p.body.append(this.qList);
    this.st = status('', 'info'); p.body.append(this.st.el);
    const foot = document.createElement('div'); foot.className = 'cfab-foot';
    foot.append(pkey('CLOSE', () => this.close(), { tone: 'cream', lamp: false, h: 28 }));
    p.body.append(foot);
    // the panel keeps its pointer and wheel (the world under it must not get them)
    for (const ev of ['pointerdown', 'wheel', 'contextmenu'] as const) p.el.addEventListener(ev, (e) => e.stopPropagation());
    (ui() ?? document.body).append(p.el);
    sfx('open', 1.1, 0.4);
    this.qKey = ''; this.refresh(true);
    this.c.g.emit('fab-panel', { open: true });
  }
  close() {
    if (!this.p) return;
    this.p.dispose(); this.p = null; this.rows = [];
    sfx('close', 1.1, 0.35);
    this.c.g.emit('fab-panel', { open: false });
  }
  private row(r: HandRecipe, parent: HTMLElement): Row {
    const el = document.createElement('div'); el.className = 'cfab-row';
    const ic = document.createElement('img'); ic.className = 'cfab-ic'; const out0 = Object.keys(r.out)[0];
    try { ic.src = itemIcon(out0 as ItemId, 32); } catch { /* no icon */ }
    const mid = document.createElement('div'); mid.className = 'cfab-mid';
    const name = document.createElement('div'); name.className = 'k7-t16 cfab-name'; name.textContent = `${r.name}${Object.values(r.out)[0] > 1 ? ` x${Object.values(r.out)[0]}` : ''}`;
    const io = document.createElement('div'); io.className = 'k7-t16 cfab-io';
    mid.append(name, io);
    const k1 = pkey('MAKE', () => this.make(r, 1), { tone: 'yellow', lamp: false, h: 26, w: 64 });
    const k5 = pkey('x5', () => this.make(r, 5), { tone: 'cream', lamp: false, h: 26, w: 44 });
    el.append(ic, mid, k1, k5);
    bindTip(el, () => ({
      title: r.name.toUpperCase(), sub: `${BENCH_NAME[r.bench].toUpperCase()} · BY HAND`,
      desc: ITEMS[out0]?.desc,
      rows: [
        ...Object.entries(r.in).map(([k, n]) => [`IN ${nm(k)}`, `${n} (HAVE ${Math.floor(this.c.stock.count(k))})`] as [string, string]),
        ...Object.entries(r.out).map(([k, n]) => [`OUT ${nm(k)}`, String(n)] as [string, string]),
        ['TIME', r.machine !== null ? `${r.t} S (MACHINE ${r.machine} S)` : `${r.t} S`],
      ],
    }));
    parent.append(el);
    return { r, el, io, k1, k5, key: '' };
  }
  private make(r: HandRecipe, n: number) {
    const why = this.c.fab.order(r.id, n);
    if (why) { this.st.set(why, 'bad'); return; }
    const lack = this.c.stock.lack(r.in as Record<string, number>);
    this.st.set(lack ? `QUEUED ${r.name.toUpperCase()} x${n}: WAITING · ${lack.toUpperCase()}` : `QUEUED ${r.name.toUpperCase()} x${n}`, lack ? 'warn' : 'ok');
    this.qKey = ''; this.refresh(true);
  }
  update(dt: number) { if (!this.p) return; this.t -= dt; if (this.t <= 0) { this.t = 0.25; this.refresh(false); } }
  private refresh(force: boolean) {
    const c = this.c, f = c.fab, S = c.stock;
    for (const w of this.rows) {
      const ins = Object.entries(w.r.in), lock = f.locked(w.r.id);
      const key = (lock ?? '') + ins.map(([k]) => Math.floor(S.count(k))).join(',');
      if (!force && key === w.key) continue; w.key = key;
      w.io.innerHTML = ins.map(([k, n]) => { const have = Math.floor(S.count(k)); return `<span class="${have >= n ? 'ok' : 'no'}">${n} ${nm(k).toUpperCase()}</span>`; }).join(' + ')
        + ` <span class="ar">&gt;</span> ` + Object.entries(w.r.out).map(([k, n]) => `${n} ${nm(k).toUpperCase()}`).join(' + ') + ` <span class="t">${w.r.t} S</span>`;
      const can = !lock && !S.lack(w.r.in as Record<string, number>);
      w.el.classList.toggle('can', can); w.el.classList.toggle('lock', !!lock);
      w.k1.setDisabled(!!lock); w.k5.setDisabled(!!lock);
    }
    // the queue
    const qk = f.queue.map((o) => o.r.id + o.n).join('|') + (f.cur ? '*' : '');
    if (force || qk !== this.qKey) {
      this.qKey = qk; this.qList.replaceChildren();
      f.queue.forEach((o, i) => {
        const e = document.createElement('div'); e.className = 'cfab-qi';
        const t = document.createElement('span'); t.className = 'k7-t16'; t.textContent = `${i === 0 && f.cur ? '>' : ' '} ${o.r.name.toUpperCase()} x${o.n}`;
        e.append(t, pkey('X', () => { f.cancel(i); this.qKey = ''; this.refresh(true); }, { tone: 'cream', lamp: false, h: 22, w: 30 }));
        this.qList.append(e);
      });
      if (!f.queue.length) { const e = document.createElement('div'); e.className = 'k7-t16 cfab-empty'; e.textContent = 'NOTHING QUEUED'; this.qList.append(e); }
    }
    const span = this.qHead.querySelector('.kp-sec-r'); if (span) span.textContent = `${f.made} MADE`;
    this.qMeter.set(f.progress, f.cur ? `${Math.max(0, Math.ceil(f.cur.r.t - f.cur.t))} S` : '');
    if (f.stuck) this.st.set(`WAITING · ${f.stuck.toUpperCase()}`, 'warn');
    else if (f.cur) this.st.set(`WORKING · ${f.cur.r.name.toUpperCase()} AT THE ${BENCH_NAME[f.cur.r.bench].toUpperCase()}`, 'busy');
    else if (!f.queue.length && force) this.st.set('IDLE · PICK A RECIPE', 'info');
  }
  dispose() { this.close(); }
}

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  const s = document.createElement('style');
  s.textContent = `.kp.cfab{position:fixed;right:max(16px,min(300px,calc(100vw - 500px)));top:112px;width:min(468px,calc(100vw - 32px));max-height:calc(100vh - 250px);z-index:26;display:flex;flex-direction:column}
.cfab .kp-body{display:flex;flex-direction:column;min-height:0;flex:1}
.cfab-scroll{overflow-y:auto;min-height:80px;flex:1;padding-right:4px}
.cfab-row{display:grid;grid-template-columns:36px 1fr auto auto;align-items:center;gap:6px;padding:3px 2px;margin:1px 0;opacity:.72}
.cfab-row.can{opacity:1}.cfab-row.lock{opacity:.4}
.cfab-row:hover{background:rgba(255,220,140,.06)}
.cfab-ic{width:32px;height:32px;image-rendering:pixelated}
.cfab-mid{min-width:0}
.cfab-name{color:#f2ecd4}
.cfab-io{color:#9aa294;white-space:normal;line-height:16px}
.cfab-io .ok{color:#a8d880}.cfab-io .no{color:#e07a5a}.cfab-io .ar{color:#d8a848}.cfab-io .t{color:#d8c890}
.cfab-q{display:flex;flex-direction:column;gap:2px;margin:4px 0 6px}
.cfab-qi{display:flex;align-items:center;justify-content:space-between;gap:6px;color:#f2ecd4;white-space:pre}
.cfab-empty{color:#7c8478}
.cfab-foot{display:flex;justify-content:flex-end;margin-top:6px}`;
  document.head.appendChild(s);
}
