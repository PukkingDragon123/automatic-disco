// The trade screen (V9 section 3), a panel over the star map while the clock waits. Three kinds of partner:
//   a STATION       its master's portrait and faction badge, your standing with them, the manifest (every good it
//                   deals in: its stock, what it asks, the trend against its recent prices, what it pays, what is in
//                   your hold, BUY / SELL in ones and tens), its yard (new hulls for credits) and repair dock
//   a TRADER        a merchant ship docked at the node: its captain, the cargo it carries as the manifest, its purse
//   the ROCK        the base's quartermaster (a crew member): load and unload ore, ice and carbon with the base's
//                   stores, refine fuel from ice, print parts and missiles, repair with parts, lay a hull on the slip
// Prices move as you trade (selling a hold of ore into one station drives its price down); bad standing marks them up.
import { panel, pkey, bindTip, hideTip, type Panel, type PKey } from '../../ui/kit/panel';
import { uiSfx } from '../../ui/kit/sound';
import { floatUp, pop } from '../../ui/kit/juice';
import { portrait } from '../../limbo/human/portrait';
import { hooks } from '../hooks';
import { ROSTER } from '../crew/roster';
import { CLASSES, FACTIONS, GOODS, GOOD_IDS, PLAYER_CLASSES, MAX_FLEET, type ClassId, type Faction, type GoodId } from '../fleet/data';
import { CAPTAINS, STATION_MASTER } from '../fleet/captains';
import { installFleetCSS, goodIcon, shipIcon, elx, faceEl, classTip } from '../fleet/theme';
import { px, trendArrow, ledBar } from '../ui/theme';
import { fsfx } from '../fleet/audio';
import type { FleetSystem, TradeWith } from '../fleet/system';
import { newMarket, buyPrice, sellPrice, trend, trades, reprice, STANDING_CLOSED, type Market } from './market';

type Mat = 'ore' | 'ice' | 'carbon';
const MATS: Mat[] = ['ore', 'ice', 'carbon'];
/** the rock's works: what each recipe takes from the base's stores and gives into the hold */
const WORKS: { id: string; name: string; take: Partial<Record<Mat, number>>; parts?: number; give: GoodId; n: number; desc: string }[] = [
  { id: 'fuel', name: 'REFINE FUEL', take: { ice: 12 }, give: 'fuel', n: 10, desc: 'Crack ice into hydrogen fuel cells: 12 t of ice from the base, 10 cells into the hold.' },
  { id: 'parts', name: 'PRINT PARTS', take: { ore: 30, carbon: 8 }, give: 'parts', n: 1, desc: 'The fabricator prints a crate of machine parts from 30 t of ore and 8 t of carbon.' },
  { id: 'msl', name: 'PRINT MISSILES', take: { ore: 18, carbon: 6 }, give: 'missiles', n: 2, desc: 'Two seeker missiles from 18 t of ore and 6 t of carbon.' },
];

interface Row { g: GoodId; el: HTMLDivElement; cells: HTMLElement[]; keys: PKey[]; tr?: HTMLCanvasElement }

export class TradePanel {
  readonly el: HTMLDivElement;
  private p: Panel;
  private rows: Row[] = [];
  private market: Market | null = null;
  private faction: Faction;
  private msg!: HTMLSpanElement;
  private purse!: { cr: HTMLSpanElement; hold: HTMLSpanElement; them?: HTMLSpanElement };
  private standEl: { cv: HTMLCanvasElement; v: HTMLSpanElement } | null = null;
  private extra: (() => void)[] = [];

  constructor(readonly sys: FleetSystem, readonly t: TradeWith, readonly onClose: () => void) {
    installFleetCSS();
    const s = sys.sector!;
    let title = 'TRADE', who = '', whoTitle = '', line = '', face: HTMLCanvasElement | null = null;
    if (t.k === 'station') {
      const n = s.nodes[t.node]; this.market = n.market; this.faction = n.faction ?? 'guild';
      const id = STATION_MASTER[this.faction] ?? ''; const c = CAPTAINS[id];
      title = n.name; who = c?.name ?? ''; whoTitle = c?.title ?? ''; line = c?.line ?? ''; face = portrait(id);
    } else if (t.k === 'merchant') {
      const m = s.merchants.find((q) => q.id === t.id)!; this.faction = m.faction;
      let seed = m.id * 7919 + 13; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      this.market = newMarket('m' + m.id, m.faction, rnd, m.cargo);
      const c = CAPTAINS[m.captain]; title = m.name; who = c?.name ?? ''; whoTitle = c?.title ?? ''; line = c?.line ?? ''; face = portrait(m.captain);
    } else {
      this.faction = 'unaa';
      const crew = hooks.base?.crew().find((q) => q.alive);
      title = 'MERIDIAN ROCK'; who = crew ? ROSTER[crew.id]?.name ?? crew.id : 'THE ROCK'; whoTitle = 'QUARTERMASTER, UNAA MERIDIAN'; line = 'The slip is clear and the fabricator is warm. What are we loading?'; face = crew ? portrait(crew.id) : null;
    }
    this.p = panel({ title, tone: 'gun', lamps: ['green', 'amber'], cls: 'fl-trade', serial: t.k === 'home' ? 'DOCK-0' : t.k === 'merchant' ? 'HAIL' : 'EXCHANGE', stencil: FACTIONS[this.faction].name });
    const B = this.p.body;
    // the partner
    const w = elx('div', 'who', B);
    w.append(faceEl(face, this.faction, 6));
    elx('span', 'k7-t16 nm', w, who);
    elx('span', 'mr-st', w, whoTitle);
    elx('span', 'k7-t16 say fl-well', w, `"${line}"`);
    if (t.k !== 'home') {
      const st = elx('div', 'stand', w); elx('span', 'mr-st', st, 'STANDING'); const cv = elx('canvas', '', st); const v = elx('span', 'mr-st b', st, '');
      bindTip(st, () => ({ title: `STANDING WITH ${FACTIONS[this.faction].name}`, desc: `Below zero their prices climb; below ${STANDING_CLOSED} their docks close. Raiding their ships costs a lot of it; it mends slowly with time.`, rows: [['NOW', Math.round(s.standing[this.faction])]] }));
      this.standEl = { cv, v };
    }
    const purse = elx('div', 'purse', w);
    const pc = (k: string) => { const c = elx('div', 'c fl-well', purse); elx('span', 'mr-st', c, k); return elx('span', 'k7-t16', c, ''); };
    this.purse = { cr: pc('YOUR CREDITS'), hold: pc('HOLD') };
    if (t.k === 'merchant') this.purse.them = pc('THEIR PURSE');
    // the goods
    const right = elx('div', 'side2', B);
    if (t.k === 'home') this.homeRows(right); else this.marketRows(right);
    if (t.k === 'station' && s.nodes[t.node].yard) this.yard(right);
    if (t.k === 'home') this.works(right);
    const ft = elx('div', 'ft', B);
    this.msg = elx('span', 'msg k7-t16', ft, t.k === 'merchant' ? 'Prices are the trader\'s own; they only buy what their purse covers.' : t.k === 'home' ? 'Loading moves stores between the base and the hold; nothing is bought.' : 'Prices move as you trade. Arrows show the price against its recent run.');
    ft.append(pkey(t.k === 'home' ? 'CAST OFF' : 'UNDOCK', () => { fsfx('clamp', { vol: 0.4 }); this.onClose(); }, { h: 36, w: 130, lamp: 'amber', sound: 'back' }));
    this.el = elx('div', 'fl-modal', document.body);
    this.el.append(this.p.el);
    pop(this.p.el, 0.5);
    this.update();
  }

  // ---------------------------------------------------------------- the manifest
  private marketRows(R: HTMLElement) {
    const m = this.market!, s = this.sys.sector!;
    elx('div', 'kp-sec', R).append(elx('span', 'k7-t16 kp-sec-t', undefined, 'MANIFEST'), elx('span', 'k7-t16 kp-sec-r', undefined, this.t.k === 'merchant' ? 'CARGO ABOARD' : 'STATION BOARD'));
    const man = elx('div', 'fl-man', R);
    const hd = elx('div', 'hd', man);
    for (const h of ['', 'GOOD', 'STOCK', 'THEY ASK', '', 'THEY PAY', 'HOLD', 'BUY · SELL']) elx('span', 'mr-st', hd, h).style.textAlign = h === 'BUY · SELL' ? 'right' : h === 'GOOD' || !h ? 'left' : 'right';
    for (const g of GOOD_IDS) {
      if (!trades(m, g) && !(this.t.k === 'merchant' && (m.goods[g].stock > 0))) continue;
      const el = elx('div', 'row', man);
      el.append(px(goodIcon(g, 18), 2, 'ic'));
      const nm = elx('div', 'gn', el); elx('span', 'k7-t16', nm, GOODS[g].name); elx('span', 'mr-st', nm, `PER ${GOODS[g].unit.toUpperCase()}`);
      const stock = elx('span', 'k7-t16 n', el), ask = elx('span', 'k7-t16 buy', el), tr = elx('canvas', 'tr', el), pay = elx('span', 'k7-t16 sell', el), hold = elx('span', 'k7-t16 n', el);
      const ks = elx('div', 'ks', el);
      const k1 = pkey('+1', () => this.buy(g, 1, k1), { w: 40, h: 28, lamp: false, sound: 'click' });
      const k2 = pkey('+10', () => this.buy(g, 10, k2), { w: 44, h: 28, lamp: false, sound: 'click' });
      const k3 = pkey('-1', () => this.sell(g, 1, k3), { w: 40, h: 28, lamp: false, sound: 'click', tone: 'olive' });
      const k4 = pkey('-10', () => this.sell(g, 10, k4), { w: 44, h: 28, lamp: false, sound: 'click', tone: 'olive' });
      ks.append(k1, k2, k3, k4);
      bindTip(k1, () => ({ title: `BUY ${GOODS[g].name}`, rows: [['PRICE', buyPrice(m, g, s.standing[this.faction]), 'CR']] }));
      bindTip(k3, () => ({ title: `SELL ${GOODS[g].name}`, rows: [['PRICE', sellPrice(m, g, s.standing[this.faction]), 'CR']] }));
      bindTip(nm, () => ({ title: GOODS[g].name, desc: GOODS[g].desc, rows: [['BASE PRICE', GOODS[g].price, 'CR'], ['HOLD SPACE', GOODS[g].bulk, 'per unit']] }));
      bindTip(tr, () => { const q = trend(m, g); return { title: q.dir > 0 ? 'RISING' : q.dir < 0 ? 'FALLING' : 'STEADY', desc: 'The price now against its recent run on this board.', rows: [['CHANGE', `${q.pct >= 0 ? '+' : ''}${Math.round(q.pct * 100)}%`], ['RECENT', m.goods[g].hist.slice(-5).map((v) => Math.round(v)).join(' · ')]] }; });
      this.rows.push({ g, el, cells: [stock, ask, pay, hold], keys: [k1, k2, k3, k4], tr });
    }
  }
  private homeRows(R: HTMLElement) {
    elx('div', 'kp-sec', R).append(elx('span', 'k7-t16 kp-sec-t', undefined, 'STORES'), elx('span', 'k7-t16 kp-sec-r', undefined, 'BASE ⇄ HOLD'));
    const man = elx('div', 'fl-man', R);
    const hd = elx('div', 'hd home', man);
    for (const h of ['', 'GOOD', 'BASE', 'HOLD', '', 'LOAD · UNLOAD']) elx('span', 'mr-st', hd, h).style.textAlign = h === 'GOOD' || !h ? 'left' : 'right';
    for (const g of MATS) {
      const el = elx('div', 'row home', man);
      el.append(px(goodIcon(g, 18), 2, 'ic'));
      const nm = elx('div', 'gn', el); elx('span', 'k7-t16', nm, GOODS[g].name); elx('span', 'mr-st', nm, 'TONNES');
      const base = elx('span', 'k7-t16 n', el), hold = elx('span', 'k7-t16 n', el); elx('span', '', el);
      const ks = elx('div', 'ks', el);
      const k1 = pkey('+10', () => this.load(g, 10, k1), { w: 50, h: 28, lamp: false });
      const k2 = pkey('+50', () => this.load(g, 50, k2), { w: 50, h: 28, lamp: false });
      const k3 = pkey('-10', () => this.unload(g, 10, k3), { w: 50, h: 28, lamp: false, tone: 'olive' });
      const k4 = pkey('ALL', () => this.unload(g, 9999, k4), { w: 50, h: 28, lamp: false, tone: 'olive' });
      ks.append(k1, k2, k3, k4);
      bindTip(nm, () => ({ title: GOODS[g].name, desc: GOODS[g].desc }));
      this.rows.push({ g, el, cells: [base, hold], keys: [k1, k2, k3, k4] });
    }
    // salvage goes straight into the base's stores as ore and carbon
    const el = elx('div', 'row home', man);
    el.append(px(goodIcon('salvage', 18), 2, 'ic'));
    const nm = elx('div', 'gn', el); elx('span', 'k7-t16', nm, 'SALVAGE'); elx('span', 'mr-st', nm, 'STRIP FOR ORE + CARBON');
    elx('span', 'k7-t16 n', el, '-'); const hold = elx('span', 'k7-t16 n', el); elx('span', '', el);
    const ks = elx('div', 'ks', el);
    const k = pkey('STRIP ALL', () => this.strip(k), { w: 110, h: 28, lamp: 'amber', tone: 'olive' }); ks.append(k);
    bindTip(k, () => ({ title: 'STRIP SALVAGE', desc: 'The base\'s drones cut wreckage down: each tonne gives 3 t of ore and 1 t of carbon to the stores.' }));
    this.extra.push(() => { hold.textContent = String(this.sys.sector!.fleet.hold.salvage); });
  }
  private yard(R: HTMLElement) {
    const s = this.sys.sector!, n = s.nodes[(this.t as { node: number }).node];
    elx('div', 'kp-sec', R).append(elx('span', 'k7-t16 kp-sec-t', undefined, 'YARD'), elx('span', 'k7-t16 kp-sec-r', undefined, `FLEET ${s.fleet.ships.length}/${MAX_FLEET}`));
    const y = elx('div', 'yard', R);
    for (const c of PLAYER_CLASSES) {
      const d = CLASSES[c], e = elx('div', 'y fl-well', y);
      e.append(px(shipIcon(c, 30), 2));
      const t = elx('div', '', e); elx('span', 'k7-t16', t, d.name); elx('span', 'mr-st', t, `${d.role} · HULL ${d.hull} · SHLD ${d.shield}`); elx('span', 'mr-st', t, `${d.guns.length} TURRET${d.guns.length > 1 ? 'S' : ''} · ${d.magazine} MSL · HOLD ${d.cargo}`);
      const k = pkey(`BUY ${d.price} CR`, () => { const why = s.buyShip(c); if (why) this.err(why, k); else { this.ok(`${s.fleet.ships[s.fleet.ships.length - 1].name} joins the fleet.`, k, `-${d.price} CR`); fsfx('built', { vol: 0.5 }); fsfx('clamp', { vol: 0.4 }); } }, { h: 30, w: 132, lamp: 'green', sound: 'confirm' });
      t.append(k); bindTip(e, () => classTip(c));
      this.extra.push(() => k.setDisabled(s.fleet.credits < d.price || s.fleet.ships.length + (s.fleet.building ? 1 : 0) >= MAX_FLEET));
    }
    const rc = () => s.repairCost(false);
    const k = pkey('REPAIR', () => { const why = s.repair(false); if (why) this.err(why, k); else { this.ok('Every hull patched.', k, `-${rc().cr} CR`); fsfx('servo', { vol: 0.5 }); } }, { h: 30, w: 120, lamp: 'amber', sound: 'confirm' });
    bindTip(k, () => ({ title: 'REPAIR DOCK', desc: `${n.name} patches every hull back to full for credits.`, rows: [['DAMAGE', Math.round(rc().dmg)], ['COST', rc().cr, 'CR']] }));
    y.append(k);
    this.extra.push(() => k.setDisabled(rc().dmg <= 0));
  }
  private works(R: HTMLElement) {
    const s = this.sys.sector!, b = hooks.base;
    elx('div', 'kp-sec', R).append(elx('span', 'k7-t16 kp-sec-t', undefined, 'WORKS'), elx('span', 'k7-t16 kp-sec-r', undefined, 'BASE STORES → HOLD'));
    const y = elx('div', 'yard', R);
    for (const w of WORKS) {
      const e = elx('div', 'y fl-well', y); e.append(px(goodIcon(w.give, 30), 2));
      const t = elx('div', '', e); elx('span', 'k7-t16', t, w.name); elx('span', 'mr-st', t, `${Object.entries(w.take).map(([m, n]) => `${n} ${m.toUpperCase()}`).join(' + ')} → ${w.n} ${GOODS[w.give].name}`);
      const k = pkey('RUN', () => {
        if (!b?.canPay(w.take)) { this.err('THE BASE IS SHORT', k); return; }
        if (s.room() < GOODS[w.give].bulk * w.n) { this.err('THE HOLD IS FULL', k); return; }
        b.pay(w.take); s.fleet.hold[w.give] += w.n; this.ok(`${w.n} ${GOODS[w.give].name} into the hold.`, k, `+${w.n}`); fsfx('servo', { vol: 0.45 });
      }, { h: 28, w: 70, lamp: 'green', sound: 'confirm' });
      t.append(k); bindTip(e, () => ({ title: w.name, desc: w.desc }));
      this.extra.push(() => k.setDisabled(!b?.canPay(w.take)));
    }
    // the slip and the repair bay
    elx('div', 'kp-sec', R).append(elx('span', 'k7-t16 kp-sec-t', undefined, 'SLIP'), elx('span', 'k7-t16 kp-sec-r', undefined, s.fleet.building ? `BUILDING ${CLASSES[s.fleet.building.cls].name}` : 'CLEAR'));
    const sl = elx('div', 'yard', R);
    for (const c of PLAYER_CLASSES) {
      const d = CLASSES[c], bd = d.build!, e = elx('div', 'y fl-well', sl);
      e.append(px(shipIcon(c, 30), 2));
      const t = elx('div', '', e); elx('span', 'k7-t16', t, d.name); elx('span', 'mr-st', t, `${Object.entries(bd.cost).map(([m, n]) => `${n} ${m.toUpperCase()}`).join(' + ')} + ${bd.parts} PARTS`); elx('span', 'mr-st', t, `${Math.round(bd.time / 60 * 10) / 10} MIN ON THE SLIP`);
      const k = pkey('LAY DOWN', () => this.layDown(c, k), { h: 28, w: 104, lamp: 'amber', sound: 'confirm' });
      t.append(k); bindTip(e, () => classTip(c));
      this.extra.push(() => k.setDisabled(!!s.canLayDown(c) || !b?.canPay(bd.cost)));
    }
    const rc = () => s.repairCost(true);
    const k = pkey('REPAIR', () => { const why = s.repair(true); if (why) this.err(why, k); else { this.ok('The drones patch every hull.', k, `-${rc().parts} PARTS`); fsfx('servo', { vol: 0.5 }); } }, { h: 30, w: 120, lamp: 'amber', sound: 'confirm' });
    bindTip(k, () => ({ title: 'REPAIR BAY', desc: 'Patch every hull back to full with machine parts from the hold (one crate per 120 points).', rows: [['DAMAGE', Math.round(rc().dmg)], ['COST', rc().parts, 'PARTS']] }));
    sl.append(k);
    this.extra.push(() => k.setDisabled(rc().dmg <= 0));
  }

  // ---------------------------------------------------------------- deals
  private standing() { return this.sys.sector!.standing[this.faction]; }
  private buy(g: GoodId, n: number, k: HTMLElement) {
    const s = this.sys.sector!, m = this.market!, f = s.fleet;
    let got = 0, paid = 0;
    for (let i = 0; i < n; i++) {
      const p = buyPrice(m, g, this.standing());
      if (!p || m.goods[g].stock < 1 || f.credits < p || s.room() < GOODS[g].bulk) break;
      f.credits -= p; paid += p; f.hold[g] += 1; m.goods[g].stock -= 1; got++; reprice(m);
      if (this.t.k === 'merchant') this.merchant()!.credits += p;
    }
    if (!got) { this.err(m.goods[g].stock < 1 ? 'NONE LEFT' : f.credits < buyPrice(m, g, this.standing()) ? 'NOT ENOUGH CREDITS' : 'THE HOLD IS FULL', k); return; }
    this.sync(g); s.stats.trades++;
    this.ok(`Bought ${got} ${GOODS[g].name} for ${paid} CR.`, k, `-${paid} CR`);
  }
  private sell(g: GoodId, n: number, k: HTMLElement) {
    const s = this.sys.sector!, m = this.market!, f = s.fleet, mc = this.merchant();
    let sold = 0, got = 0;
    for (let i = 0; i < n; i++) {
      const p = sellPrice(m, g, this.standing());
      if (!p || f.hold[g] < 1 || (mc && mc.credits < p)) break;
      f.credits += p; got += p; f.hold[g] -= 1; m.goods[g].stock += 1; sold++; reprice(m);
      if (mc) mc.credits -= p;
    }
    if (!sold) { this.err(f.hold[g] < 1 ? 'NOTHING TO SELL' : mc ? 'THEIR PURSE IS EMPTY' : 'THEY WILL NOT BUY', k); return; }
    this.sync(g); s.stats.trades++;
    this.ok(`Sold ${sold} ${GOODS[g].name} for ${got} CR.`, k, `+${got} CR`);
  }
  private merchant() { return this.t.k === 'merchant' ? this.sys.sector!.merchants.find((q) => q.id === (this.t as { id: number }).id) ?? null : null; }
  /** a trader's market is its cargo: write the stock back */
  private sync(g: GoodId) { const mc = this.merchant(); if (mc && this.market) mc.cargo[g] = Math.max(0, Math.round(this.market.goods[g].stock)); }
  private load(g: Mat, n: number, k: HTMLElement) {
    const s = this.sys.sector!, b = hooks.base; if (!b) return;
    const have = Math.floor(b.stock()[g]), q = Math.min(n, have, Math.floor(s.room()));
    if (q <= 0) { this.err(have <= 0 ? 'THE BASE HAS NONE' : 'THE HOLD IS FULL', k); return; }
    b.pay({ [g]: q }); s.fleet.hold[g] += q;
    this.ok(`${q} t of ${GOODS[g].name} loaded.`, k, `+${q}`); fsfx('winch', { vol: 0.3, gap: 0.3 });
  }
  private unload(g: Mat, n: number, k: HTMLElement) {
    const s = this.sys.sector!, b = hooks.base; if (!b) return;
    const q = Math.min(n, Math.floor(s.fleet.hold[g]));
    if (q <= 0) { this.err('NOTHING IN THE HOLD', k); return; }
    s.fleet.hold[g] -= q; b.give(g, q);
    this.ok(`${q} t of ${GOODS[g].name} into the base's stores.`, k, `-${q}`); fsfx('clank', { vol: 0.35, gap: 0.2 });
  }
  private strip(k: HTMLElement) {
    const s = this.sys.sector!, b = hooks.base; if (!b) return;
    const q = Math.floor(s.fleet.hold.salvage); if (q <= 0) { this.err('NO SALVAGE ABOARD', k); return; }
    s.fleet.hold.salvage -= q; b.give('ore', q * 3); b.give('carbon', q);
    this.ok(`${q} t of wreckage stripped: +${q * 3} ore, +${q} carbon.`, k, `+${q * 3} ORE`); fsfx('clank', { vol: 0.4 }); fsfx('tear', { vol: 0.3 });
  }
  private layDown(c: ClassId, k: HTMLElement) {
    const s = this.sys.sector!, b = hooks.base, d = CLASSES[c];
    const why = s.canLayDown(c) ?? (b?.canPay(d.build!.cost) ? null : 'THE BASE IS SHORT');
    if (why || !b) { this.err(why ?? 'NO BASE', k); return; }
    b.pay(d.build!.cost); s.layDown(c);
    this.ok(`A ${d.name} keel is laid on the slip.`, k, 'SLIP'); fsfx('built', { vol: 0.5 }); fsfx('servo', { vol: 0.4 });
  }
  private ok(t: string, k: HTMLElement, float: string) {
    this.msg.textContent = t; this.msg.className = 'msg k7-t16';
    fsfx('feed', { vol: 0.35, gap: 0.05 }); uiSfx('confirm', 0.25);
    const r = k.getBoundingClientRect(); floatUp(r.left + r.width / 2, r.top, float, { color: float.startsWith('-') ? '#ffb07a' : '#7ee08a' });
    this.sys.persist();
    this.update();
  }
  private err(t: string, k: HTMLElement) { this.msg.textContent = t; this.msg.className = 'msg k7-t16 bad'; uiSfx('error', 0.4); pop(k, 0.3); }

  /** every figure from the state */
  update() {
    const s = this.sys.sector!, f = s.fleet, m = this.market, st = this.standing();
    this.purse.cr.textContent = `${Math.round(f.credits)} CR`;
    this.purse.hold.textContent = `${Math.round(s.holdUsed())}/${s.holdCap()}`;
    const mc = this.merchant(); if (this.purse.them && mc) this.purse.them.textContent = `${Math.round(mc.credits)} CR`;
    if (this.standEl) { const k = (st + 100) / 160; ledBar(this.standEl.cv, 120, 8, k, st < 0 ? '#ff6a4a' : '#7ee08a', '#1a1e22', { segs: 16, marks: [100 / 160] }); this.standEl.v.textContent = String(Math.round(st)); }
    for (const r of this.rows) {
      if (this.t.k === 'home') {
        const b = hooks.base?.stock();
        r.cells[0].textContent = String(Math.floor(b?.[r.g as Mat] ?? 0)); r.cells[1].textContent = String(Math.floor(f.hold[r.g]));
        continue;
      }
      const q = m!.goods[r.g], bp = buyPrice(m!, r.g, st), sp = sellPrice(m!, r.g, st), tr = trend(m!, r.g);
      r.cells[0].textContent = String(Math.floor(q.stock));
      r.cells[1].textContent = bp ? `${bp}` : '-';
      r.cells[2].textContent = sp ? `${sp}` : '-';
      r.cells[3].textContent = String(Math.floor(f.hold[r.g]));
      if (r.tr) { trendArrow(r.tr, tr.dir, tr.strong, false); r.tr.style.width = r.tr.style.height = '18px'; }
      r.keys[0].setDisabled(!bp || q.stock < 1); r.keys[1].setDisabled(!bp || q.stock < 1);
      r.keys[2].setDisabled(!sp || f.hold[r.g] < 1); r.keys[3].setDisabled(!sp || f.hold[r.g] < 1);
      r.el.classList.toggle('off', !bp && !sp);
    }
    for (const e of this.extra) e();
  }
  dispose() { hideTip(); this.p.dispose(); this.el.remove(); }
}
