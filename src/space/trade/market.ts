// Markets (pure): what a station or a merchant ship holds and asks for each good, with a short price history for the
// trade screen's trend arrows. A faction's profile sets which goods it wants (it pays more, stocks less) and which it
// makes (cheap, plentiful); the price moves with the stock against its target, so selling a hold full of ore into one
// station drives its price down and the next sale pays less. Stations drift back toward their targets over time and
// merchants passing through move goods between them. Bad standing with a faction marks its prices up; below -50 its
// docks are closed to you.
import { GOODS, GOOD_IDS, type Faction, type GoodId } from '../fleet/data';

export interface GoodMarket { stock: number; target: number; price: number; hist: number[] }
export interface Market { id: string; faction: Faction; goods: Record<GoodId, GoodMarket>; acc: number }
/** per faction: price multiplier and target stock for each good (a good missing here is not traded there) */
const PROFILE: Record<Faction, Partial<Record<GoodId, [number, number]>>> = {
  kessler: { ore: [1.45, 120], carbon: [1.3, 60], ice: [0.9, 80], fuel: [1.1, 120], parts: [0.75, 70], salvage: [1.0, 40], missiles: [1.2, 12] },
  halcyon: { ice: [1.55, 140], ore: [0.85, 60], carbon: [1.0, 40], fuel: [0.65, 300], parts: [1.1, 25], salvage: [0.9, 30], missiles: [1.1, 16] },
  guild: { salvage: [1.5, 40], missiles: [0.78, 60], parts: [0.95, 45], fuel: [1.05, 160], carbon: [1.15, 40], ore: [0.9, 40], ice: [0.95, 50] },
  unaa: {}, pirate: {},
};
export const STANDING_CLOSED = -50;

function priceOf(m: Market, g: GoodId) {
  const q = m.goods[g], p = PROFILE[m.faction][g];
  if (!p) return 0;
  const k = Math.max(0.55, Math.min(1.9, 1 + 0.7 * (q.target - q.stock) / Math.max(1, q.target)));
  return GOODS[g].price * p[0] * k;
}
export function trades(m: Market, g: GoodId) { return !!PROFILE[m.faction][g]; }
export function newMarket(id: string, faction: Faction, rnd: () => number, cargo?: Partial<Record<GoodId, number>>): Market {
  const goods = {} as Record<GoodId, GoodMarket>;
  for (const g of GOOD_IDS) {
    const p = PROFILE[faction][g], target = p ? p[1] : 0;
    const stock = cargo ? (cargo[g] ?? 0) : Math.round(target * (0.6 + rnd() * 0.8));
    goods[g] = { stock, target: cargo ? Math.max(20, stock) : target, price: 0, hist: [] };
  }
  const m: Market = { id, faction, goods, acc: 0 };
  for (const g of GOOD_IDS) {
    const base = priceOf(m, g);
    // a made-up past so the arrows mean something from the first visit: a drift of up to +-22% that ends at today's price
    // (eight draws per good, as before, so the rest of the sector rolls out the same)
    const d = (rnd() - 0.5) * 0.44;
    for (let i = 0; i < 8; i++) m.goods[g].hist.push(+(base * (1 - d * (8 - i) / 8 + (i ? (rnd() - 0.5) * 0.06 : 0))).toFixed(1));
    m.goods[g].price = base;
  }
  return m;
}
/** what the player pays for one unit (0: not sold here) */
export function buyPrice(m: Market, g: GoodId, standing = 0) { const p = priceOf(m, g); return p ? Math.max(1, Math.round(p * 1.08 * (1 + Math.max(0, -standing) / 150))) : 0; }
/** what the player gets for one unit (0: not bought here) */
export function sellPrice(m: Market, g: GoodId, standing = 0) { const p = priceOf(m, g); return p ? Math.max(1, Math.round(p * 0.92 / (1 + Math.max(0, -standing) / 150))) : 0; }
/** the price against its recent history: dir -1 / 0 / 1, strong when it moved more than 12% */
export function trend(m: Market, g: GoodId): { dir: -1 | 0 | 1; strong: boolean; pct: number } {
  const q = m.goods[g], h = q.hist; if (!h.length) return { dir: 0, strong: false, pct: 0 };
  const avg = h.reduce((a, b) => a + b, 0) / h.length, p = priceOf(m, g), pct = avg > 0 ? (p - avg) / avg : 0;
  return { dir: pct > 0.04 ? 1 : pct < -0.04 ? -1 : 0, strong: Math.abs(pct) > 0.12, pct };
}
/** a station's day: stocks drift toward their targets (it makes what it makes, uses what it wants); every 30 s the
 *  price is written into the history */
export function tickMarket(m: Market, dt: number, rnd: () => number) {
  for (const g of GOOD_IDS) {
    const q = m.goods[g]; if (!PROFILE[m.faction][g]) continue;
    q.stock += (q.target - q.stock) * Math.min(1, dt / 240) + (rnd() - 0.5) * dt * 0.06 * Math.sqrt(q.target);
    q.stock = Math.max(0, q.stock);
  }
  m.acc += dt;
  if (m.acc >= 30) {
    m.acc = 0;
    for (const g of GOOD_IDS) { const q = m.goods[g]; q.price = priceOf(m, g); q.hist.push(+q.price.toFixed(1)); if (q.hist.length > 10) q.hist.shift(); }
  }
}
/** refresh the live price after a trade */
export function reprice(m: Market) { for (const g of GOOD_IDS) m.goods[g].price = priceOf(m, g); }
/** a merchant passing through: it sells some of what it carries and buys what is cheap here */
export function merchantVisit(m: Market, cargo: Partial<Record<GoodId, number>>, rnd: () => number) {
  for (const g of GOOD_IDS) {
    if (!PROFILE[m.faction][g]) continue;
    const have = cargo[g] ?? 0, q = m.goods[g];
    if (have > 0 && q.stock < q.target) { const n = Math.min(have, Math.round((q.target - q.stock) * (0.3 + rnd() * 0.4))); cargo[g] = have - n; q.stock += n; }
    else if (q.stock > q.target * 1.1 && rnd() < 0.5) { const n = Math.round((q.stock - q.target) * 0.4); cargo[g] = have + n; q.stock -= n; }
  }
  reprice(m);
}
