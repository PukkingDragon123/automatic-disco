#!/usr/bin/env node
// V9 spawn guard (src/game/V9.md 2.6: nothing is made from nothing). Every call in ODDWORLD that puts items into the
// stores (the pod's hold, containers, a machine's buffers, the factory's central stores) must be one of the ways an
// item legitimately comes to exist or moves:
//   machine output      a recipe finished in a machine (its inputs were consumed at the cycle start)
//   salvage             stripped off the wreck or a dead machine
//   mining/harvest      dug, drilled, pumped, cut, picked, caught or sampled out of the world (the world loses it)
//   beast product       what a ranch beast gives (wool, dung, oil, milk, a gene sample, a butchered carcass)
//   deconstruct refund  the bill of something taken down or called off, back to the stores
// plus the plumbing that moves items that already exist (transfer), a save coming back (save load), QA-only stocking
// (qa) and preview containers that are not the stores (display). Anything else fails, as do the cut V9 free spawns (run.res, the hive's print/produce).
// Usage: node scripts/check-spawns.mjs [--list]   (exit 1 on any violation; --list prints every whitelisted site)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const LIST = process.argv.includes('--list');

/** not scanned: MERIDIAN (src/space, its own economy), the LIMBOPHOBIA library (src/limbo, its own survival kit),
 *  and QA routes and test harnesses (they stock their scenes on purpose and never run in the player's game) */
const SKIP_DIR = ['space', 'limbo'];
const isTest = (rel) => /(^|\/)(test[^/]*|[^/]*[Tt]est|qa\.[^/]*|[^/]*\.qa)\.ts$/.test(rel);

const CATS = ['machine output', 'salvage', 'mining/harvest', 'beast product', 'deconstruct refund', 'transfer', 'save load', 'qa', 'display', 'not inventory'];

/** every call site that adds items, by file and a piece of its line. `n` is how many sites the piece covers in that
 *  file (default 1). Keep `why` short and true: it is the review of the site. */
const ALLOW = [
  // ---- the stores themselves (src/inv/storage.ts): the mechanisms every other path goes through
  { file: 'inv/storage.ts', at: 'this.c.insert(k, d)', cat: 'transfer', why: 'GridStore view: a write through the Map wrapper into its own container' },
  { file: 'inv/storage.ts', at: 'const got = c.insert(item, n, fresh)', cat: 'transfer', why: 'Storage.insert: the one container write the API below uses' },
  { file: 'inv/storage.ts', at: 'const got = to.insert(item, r.n, r.fresh)', cat: 'transfer', why: 'move between containers' },
  { file: 'inv/storage.ts', at: 'from.insert(item, r.n - got, r.fresh)', cat: 'transfer', why: 'move: what did not fit goes back' },
  { file: 'inv/storage.ts', at: 'const got = this.insert(c, item, left)', cat: 'transfer', why: 'put: into the nearest container with room' },
  { file: 'inv/storage.ts', at: 'left -= this.insert(this.hold, item, left)', cat: 'transfer', why: 'put: the rest into the hold' },
  { file: 'inv/storage.ts', at: 'const got = this.insert(this.hold, item, n)', cat: 'mining/harvest', why: 'gather: the one entry point for things taken out of the world' },
  { file: 'inv/storage.ts', at: 'if (s.into) c.insert(s.into, s.n, 1)', cat: 'transfer', why: 'spoilage: a spoiled stack becomes what it rots into, one for one' },
  { file: 'inv/storage.ts', at: 'const g = this.gather(id, n, x, c.y + 0.5, z)', cat: 'beast product', why: 'butcher: a carcass cut into meat, bone, hide, tissue by its mass' },
  { file: 'inv/container.ts', at: 'left -= this.insert(item, left, fresh)', cat: 'transfer', why: 'container add: the rest of a stack after topping up' },
  { file: 'inv/container.ts', at: 'if (this.insert(e.item, e.n, e.fresh) < e.n) return false', cat: 'transfer', why: 'container repack (same stacks, new layout)' },
  { file: 'inv/container.ts', at: 'else this.insert(item, n, f ?? 1)', cat: 'transfer', why: 'container load from a save' },

  // ---- the factory (src/factory)
  { file: 'factory/factory.ts', at: 'return this.give(t, id, 1) > 0', cat: 'transfer', why: 'a belt or arm hands an item into a machine' },
  { file: 'factory/factory.ts', at: 'if (t.def.store) add(t.store, id, k); else add(t.inBuf, id, k)', n: 2, cat: 'transfer', why: 'give(): into a store or a machine\'s input buffer' },
  { file: 'factory/factory.ts', at: 'const got = st.put(id, n, x, z); if (got) this.onChange?.()', cat: 'transfer', why: 'Factory.put: the stores API (the items exist)' },
  { file: 'factory/factory.ts', at: 'this.inventory[id] += t; left -= t', cat: 'transfer', why: 'Factory.put without game.storage (the rig\'s own stores)' },
  { file: 'factory/factory.ts', at: 'const got = st.put(id, n, x, z, 40)', cat: 'transfer', why: 'Factory.add: where a producer\'s output lands (counted as produced)' },
  { file: 'factory/factory.ts', at: 'if (t > 0) { add(b.store, id, t); left -= t; }', cat: 'transfer', why: 'Factory.add without game.storage: the nearest store' },
  { file: 'factory/factory.ts', at: 'b.prog -= 1; add(b.outBuf, id, 1)', cat: 'mining/harvest', why: 'an extractor (drill, pump, harvester) takes a unit out of its seam' },
  { file: 'factory/factory.ts', at: 'add(b.outBuf, k as ItemId, n ?? 0)', cat: 'machine output', why: 'a recipe cycle ends (its inputs were taken when it started)' },
  { file: 'factory/factory.ts', at: 'this.inventory[k] = (this.inventory[k] ?? 0) + n', cat: 'save load', why: 'a saved rig\'s stores come back' },
  { file: 'factory/workers.ts', at: 'f.put(w.carry.id, w.carry.n)', n: 8, cat: 'transfer', why: 'a worker drops the load it carries back into the stores' },
  { file: 'factory/workers.ts', at: 'f.put(R.id, R.n - took)', cat: 'transfer', why: 'a hauler: what a room\'s stockpile did not take' },
  { file: 'factory/workers.ts', at: 'f.put(b.id, b.carry)', cat: 'transfer', why: 'a bot drops the load it carries back into the stores' },
  { file: 'factory/workers.ts', at: 'f.put(b.id!, b.carry - got)', cat: 'transfer', why: 'a bot: what did not fit at the destination' },
  { file: 'factory/workers.ts', at: 'const got = f.give(b.dst, b.id!, b.carry)', cat: 'transfer', why: 'a bot delivers its load to a machine' },
  { file: 'factory/workers.ts', at: 'const got = f.give(dst, w.carry.id, w.carry.n)', n: 2, cat: 'transfer', why: 'a worker delivers its load to a machine' },
  { file: 'factory/workers.ts', at: 'f.put(w.carry.id, w.carry.n - got)', n: 2, cat: 'transfer', why: 'a worker: what did not fit at the destination' },
  { file: 'factory/workers.ts', at: 'const got = load ? L.give(j.dst, load.id, load.n) : 0', cat: 'transfer', why: 'a hauler delivers its load to a node' },
  { file: 'factory/workers.ts', at: 'const got = f.give(home, w.carry.id, w.carry.n)', cat: 'transfer', why: 'a forager/miner brings its load home' },

  // ---- logistics (src/logistics)
  { file: 'logistics/network.ts', at: 'return h ? h.give(id, k) : this.f.put(id, k)', n: 2, cat: 'transfer', why: 'a load arrives at the pod' },
  { file: 'logistics/network.ts', at: 'if (box) return box.give(id, k)', cat: 'transfer', why: 'a load arrives at a container' },
  { file: 'logistics/network.ts', at: 'return this.f.give(b, id, k)', cat: 'transfer', why: 'a load arrives at a machine' },
  { file: 'logistics/sites.ts', at: 'for (const [id, n] of Object.entries(got)) if (n) this.f.put(id, n)', cat: 'deconstruct refund', why: 'a saved site that no longer fits: its delivered materials back' },
  { file: 'logistics/sites.ts', at: 'for (const [id, n] of Object.entries(s.got)) if (n) f.put(id, n)', cat: 'deconstruct refund', why: 'a site that cannot be finished: materials back' },
  { file: 'logistics/sites.ts', at: 'for (const [id, n] of Object.entries(s.got)) if (n) this.f.put(id, n)', cat: 'deconstruct refund', why: 'a site cancelled: what was delivered back' },
  { file: 'logistics/sites.ts', at: 'if (refund) for (const [id, n] of Object.entries(o.got)) if (n) this.f.put(id, n, o.x, o.z)', cat: 'deconstruct refund', why: 'an order called off: what arrived back' },

  // ---- the colony (src/colony)
  { file: 'colony/colony.ts', at: 'return this.g.factory.add(id, n, x, z)', cat: 'transfer', why: 'Stock.put: the adapter every colony line below calls' },
  { file: 'colony/colony.ts', at: 'if (it) this.gather(it, 1, c.x, c.y + c.size * 0.5, c.z)', cat: 'mining/harvest', why: 'sampler: a tissue sample off a creature' },
  { file: 'colony/colony.ts', at: 'if (ITEMS[it]) this.gather(it, 1, fl.x[pi], p.y, fl.z[pi])', cat: 'mining/harvest', why: 'sampler: a seed off the nearest plant' },
  { file: 'colony/colony.ts', at: "this.gather(d.item ?? 'ore', 1, p.x, p.y, p.z)", cat: 'mining/harvest', why: 'sampler: a lump off a deposit (the deposit loses it)' },
  { file: 'colony/colony.ts', at: "this.gather('soil', 1, p.x, p.y, p.z)", cat: 'mining/harvest', why: 'sampler: a scoop of soil' },
  { file: 'colony/colony.ts', at: 'this.stock.put(pick.seed, 1, p.x, p.z)', cat: 'deconstruct refund', why: 'seeder: a seed that could not be sown goes back' },
  { file: 'colony/colony.ts', at: 'return st ? st.gather(item, n, x, y, z) : this.stock.put(item, n, x, z)', n: 2, cat: 'mining/harvest', why: 'the colony gather helper (sampler, seeder)' },
  { file: 'colony/colony.ts', at: 'this.stock.put(item, 1, p.x, p.z)', cat: 'mining/harvest', why: 'drill arm: a lump off a deposit (the deposit loses it)' },
  { file: 'colony/colony.ts', at: 'this.stock.put(it, 1, p.x, p.z)', cat: 'mining/harvest', why: 'drill arm: rubble from bare rock' },
  { file: 'colony/colony.ts', at: 'f.inventory[k] = n', cat: 'save load', why: 'a saved colony\'s stores come back (zeroed first)' },
  { file: 'colony/colony.ts', at: 'this.stock.put(L.item, L.n, this.pod.x, this.pod.z)', cat: 'transfer', why: 'a saved carrier\'s load tipped into the hold' },
  { file: 'colony/salvage.ts', at: 'let got = ct && st ? st.insert(ct, id as never, n) : 0', cat: 'salvage', why: 'a wreck piece stripped into its crate' },
  { file: 'colony/salvage.ts', at: 'if (got < n) got += c.stock.put(id, n - got, pod.x, pod.z)', cat: 'salvage', why: 'a wreck piece: the rest into the hold' },
  { file: 'colony/salvage.ts', at: 'const got = c.stock.put(id, n, pod.x, pod.z)', cat: 'salvage', why: 'a wreck piece cut up at the pod' },
  { file: 'colony/salvage.ts', at: 'const got = c.stock.put(id, n, c.pod', cat: 'salvage', why: 'salvage the hold had no room for, retried' },
  { file: 'colony/fabricator.ts', at: 'this.c.stock.put(k, n, this.c.pod.x, this.c.pod.z)', cat: 'deconstruct refund', why: 'a fabricator job cancelled: its inputs back' },
  { file: 'colony/fabricator.ts', at: 'const got = c.stock.put(k, n, c.pod.x, c.pod.z)', n: 2, cat: 'machine output', why: 'the pod fabricator finished a recipe (inputs paid at the start)' },

  // ---- the hive (src/game/hive.ts): V9 has no print/produce; gather is the harvest entry point
  { file: 'game/hive.ts', at: 'return st.gather(st.itemAt(r, x, z), n, x, y, z)', cat: 'mining/harvest', why: 'a material class harvested: the concrete local item' },
  { file: 'game/hive.ts', at: 'return st.gather(res as ItemId, Math.floor(amt), x, y, z)', cat: 'mining/harvest', why: 'an item harvested' },
  { file: 'game/pickups.ts', at: 'h.gather(K.res, K.amt, p.x, p.y, p.z, true)', cat: 'mining/harvest', why: 'a dropped chunk picked up (dead code: nothing constructs Pickups)' },

  // ---- other teams' paths (reviewed here, not owned)
  { file: 'beasts/ranch.ts', at: 'f.add(out as ItemId, 2, c.x, c.z)', cat: 'beast product', why: 'a beast\'s product (wool, dung, oil...)' },
  { file: 'beasts/ranch.ts', at: 'f.add(cu as ItemId, 1, c.x, c.z)', cat: 'beast product', why: 'an overjoyed ore-eater\'s copper pellet' },
  { file: 'beasts/ranch.ts', at: 'const got = f.add(p[0] as ItemId, p[1] * (dbl ? 2 : 1), c.x, c.z)', cat: 'beast product', why: 'a beast\'s timed product (a double coat when overjoyed)' },
  { file: 'beasts/ranch.ts', at: 'f.add(id as ItemId, n, x, z)', cat: 'beast product', why: 'a fleece sheared at the post' },
  { file: 'beasts/rogue.ts', at: 'f.add(out as ItemId, n, c.x, c.z)', cat: 'transfer', why: 'a rogue Gravelmaw\'s pellets: the crate plates it ate (plateIn takes them)' },
  { file: 'beasts/rogue.ts', at: 'f.add(out as ItemId, Math.round(run.work), c.x, c.z)', cat: 'transfer', why: 'the plates still in its gizzard when the episode ends' },
  { file: 'beasts/ranch.ts', at: "this.f?.add('crystal' as ItemId, 1, c.x, c.z)", cat: 'beast product', why: 'a miner beast digs a crystal' },
  { file: 'beasts/ranch.ts', at: 'const got = this.f?.add(SAMPLE() as ItemId, n, x, z) ?? 0', cat: 'beast product', why: 'a gene sample taken off a beast' },
  { file: 'beasts/ranch.ts', at: 'this.f.add(V as ItemId, 1, seq.x, seq.z)', cat: 'machine output', why: 'the sequencer fills a gene vial' },
  { file: 'beasts/ranch.ts', at: 'this.f?.add(r.removed.id as ItemId, 1, t.x, t.z)', cat: 'deconstruct refund', why: 'an implant taken out of a beast' },
  { file: 'beasts/ranch.ts', at: 'this.f?.add(imp.id as ItemId, 1, t.x, t.z)', cat: 'deconstruct refund', why: 'a neural implant taken back out' },
  { file: 'rooms/supply.ts', at: 'if (fl.item && left > 0) this.f.put(fl.item, left, d.x, d.z)', cat: 'transfer', why: 'a delivery a room could not take goes back to the stores' },
  { file: 'rooms/supply.ts', at: 'if (n > 0) this.f.put(id, n, d.x, d.z)', cat: 'mining/harvest', why: 'a room\'s crop harvested' },
  { file: 'rooms/supply.ts', at: 'this.f.put(id, n, col.pod.x, col.pod.z)', cat: 'mining/harvest', why: 'a room\'s crop harvested, to the pod' },
  { file: 'rooms/supply.ts', at: 'if (k < n) this.f.put(id, n - k, s.x, s.z)', n: 2, cat: 'transfer', why: 'a delivery that did not fit goes back' },
  { file: 'ocean/pontoon.ts', at: "f.add('protein', 1, b.x, b.z)", cat: 'mining/harvest', why: 'a pontoon\'s fishing line lands a catch' },
  { file: 'ocean/dive.ts', at: 'f?.put(kind, k)', cat: 'mining/harvest', why: 'what a dive brought up from the sea floor' },
  { file: 'biotech/runtime.ts', at: 'if (f?.put) f.put(item, n, x, z)', cat: 'machine output', why: 'a biotech producer\'s output (its feed paid in the runtime)' },
  { file: 'biotech/runtime.ts', at: 'else if (raw) this.hive.gather(item as any, n, x, y, z, true)', cat: 'machine output', why: 'the same output without the factory' },
  { file: 'research/util.ts', at: 'for (const [id, n] of done) f.put?.(id, n)', cat: 'deconstruct refund', why: 'pay(): a part-paid bill rolled back' },
  { file: 'research/util.ts', at: 'if (f.add && x !== undefined) f.add(k, n, x, z); else f.put?.(k, n)', n: 2, cat: 'transfer', why: 'give(): the helper the two pod-interior lines below call' },
  { file: 'pod/interior/screen.ts', at: 'give(this.g, resolve(c.def.cost))', cat: 'deconstruct refund', why: 'a built pod-interior piece put back: its cost refunded' },
  { file: 'pod/interior/home.ts', at: "give(this.g, { water: this.count('filter') })", cat: 'mining/harvest', why: 'the water filter condenses water out of the air (an extractor, like the pump)' },
  { file: 'empire/empire.ts', at: 'const got = st.insert(c, id, left)', cat: 'transfer', why: 'a caravan unloads goods another settlement sent' },
  { file: 'empire/empire.ts', at: 'g.factory.inventory[id] = (g.factory.inventory[id] ?? 0) + left', cat: 'transfer', why: 'a caravan: the rest into the works\' stores' },
  { file: 'ui/build/vignette.ts', at: 'try { c.insert(id, n); }', cat: 'display', why: 'a planner preview container, never the stores' },
  { file: 'ui/hud7/standin.ts', at: 'st.hold.insert(id', cat: 'qa', why: 'the HUD QA stand-in (imported only by ui/hud7/test.ts)' },
  { file: 'ui/hud7/standin.ts', at: 'store: new Ma', cat: 'qa', why: 'the HUD QA stand-in\'s crates' },
  { file: 'troops/orders.ts', at: 'if (tg && !t.gather(tg))', cat: 'not inventory', why: 'a troop order to gather around a target' },
];

/** banned outright: the V9 free spawns that were cut */
const BANNED = [
  { re: /\brun\.res\b/, why: 'run.res (the old resource pool) is gone: items live in the stores' },
  { re: /\bhive\.(print|produce|convert|digest)\s*\(/, why: 'the hive no longer prints, produces, converts or digests' },
  { re: /\bres\.(ore|carbon|soil|water|crystal|power|biomass)\s*(\+=|-=|=(?!=))/, why: 'a Res pool write: items live in the stores' },
];

/** the calls that put items somewhere. `args` is the least argument count that makes it an item call (three.js
 *  Object3D.add(child) and Set.add(x) take one) */
const CALLS = [
  { k: 'gather', re: /\.gather\s*\(/g, args: 1 },
  { k: 'add', re: /(?<![\w$])(?:f|F|fac|factory|stock|storage|st|hold|inv|box|h)\??\.add\s*\(/g, args: 2 },
  { k: 'put', re: /(?<![\w$])(?:f|F|fac|factory|stock|storage|st|hold|inv|box|h)\??\.put\??\.?\s*\(/g, args: 2 },
  { k: 'give', re: /(?<![\w$])(?:f|F|fac|factory|L|h|box|hold|this)\??\.give\s*\(/g, args: 2 },
  { k: 'give()', re: /(?<![\w$.])give\s*\(/g, args: 2, notDef: true },
  { k: 'insert', re: /\.insert\s*\(/g, args: 2 },
  { k: 'butcher', re: /\.butcher\s*\(/g, args: 1 },
  { k: 'inventory[]=', re: /\binventory\s*\[[^\]]+\]\s*(?:\+=|=(?!=))/g, args: 0 },
  { k: 'buffer', re: /(?<![\w$.])add\s*\(\s*[\w.]+\.(?:outBuf|inBuf|store)\b/g, args: 0 },
];

const walk = (d, out = []) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n), s = statSync(p);
    if (s.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(n) && !n.endsWith('.d.ts')) out.push(p);
  }
  return out;
};
const posix = (p) => p.split(sep).join('/');
/** comments blanked (line and block), strings kept, so line numbers stay */
function code(src) {
  let inBlock = false;
  return src.split('\n').map((line) => {
    let out = '', q = '';
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (inBlock) { if (c === '*' && line[i + 1] === '/') { inBlock = false; i++; } continue; }
      if (q) { out += c; if (c === '\\') { out += line[i + 1] ?? ''; i++; } else if (c === q) q = ''; continue; }
      if (c === "'" || c === '"' || c === '`') { q = c; out += c; continue; }
      if (c === '/' && line[i + 1] === '/' && line[i - 1] !== ':') break;
      if (c === '/' && line[i + 1] === '*') { inBlock = true; i++; continue; }
      out += c;
    }
    // a template literal spanning lines is rare in these calls; the quote state resets per line
    return out;
  });
}
/** a declaration, not a call: `function give(`, a method `give(a: T) {` or an interface member `give(a: T): number;` */
function isDef(text, at, open) {
  if (/function\s+$/.test(text.slice(Math.max(0, at - 12), at))) return true;
  const ls = text.lastIndexOf('\n', at) + 1;
  if (text.slice(ls, at).trim() !== '' && !/^\s*(?:private |public |protected |static |async )*$/.test(text.slice(ls, at))) return false;
  let depth = 0, k = open;
  for (; k < text.length; k++) { const c = text[k]; if (c === '(') depth++; else if (c === ')') { depth--; if (depth === 0) break; } }
  return /^\s*[:{]/.test(text.slice(k + 1, k + 4));
}
/** top-level argument count of the call whose '(' is at i (0 for an empty call) */
function argc(text, i) {
  let depth = 0, n = 0, any = false, q = '';
  for (let k = i; k < text.length; k++) {
    const c = text[k];
    if (q) { if (c === '\\') k++; else if (c === q) q = ''; continue; }
    if (c === "'" || c === '"' || c === '`') { q = c; any = true; continue; }
    if (c === '(' || c === '[' || c === '{') { depth++; if (depth > 1) any = true; continue; }
    if (c === ')' || c === ']' || c === '}') { depth--; if (depth === 0) return any ? n + 1 : 0; continue; }
    if (depth === 1 && c === ',') n++;
    else if (depth === 1 && !/\s/.test(c)) any = true;
  }
  return any ? n + 1 : 0;
}

const files = walk(SRC).filter((p) => {
  const rel = posix(relative(SRC, p));
  return !SKIP_DIR.some((d) => rel === d || rel.startsWith(d + '/')) && !isTest(rel);
});
const bad = [], found = new Map();
for (const e of ALLOW) if (!CATS.includes(e.cat)) bad.push(`whitelist: ${e.file} '${e.at}' has an unknown category '${e.cat}'`);
for (const p of files) {
  const rel = posix(relative(SRC, p));
  const lines = code(readFileSync(p, 'utf8'));
  const text = lines.join('\n');
  const lineAt = (idx) => text.slice(0, idx).split('\n').length;
  for (const b of BANNED) lines.forEach((l, i) => { if (b.re.test(l)) bad.push(`src/${rel}:${i + 1}: ${b.why}\n    ${l.trim().slice(0, 160)}`); });
  for (const c of CALLS) {
    c.re.lastIndex = 0;
    let m;
    while ((m = c.re.exec(text))) {
      const open = c.k === 'inventory[]=' || c.k === 'buffer' ? -1 : text.indexOf('(', m.index + m[0].length - 1);
      if (open >= 0 && argc(text, open) < c.args) continue;
      if (open >= 0 && isDef(text, m.index, open)) continue;
      const ln = lineAt(m.index), src = lines[ln - 1];
      const hit = ALLOW.filter((e) => e.file === rel && src.includes(e.at));
      if (!hit.length) { bad.push(`src/${rel}:${ln}: an unlisted ${c.k} call adds items (whitelist it with its category, or remove the spawn)\n    ${src.trim().slice(0, 200)}`); continue; }
      for (const e of hit) { const k = ALLOW.indexOf(e); found.set(k, [...(found.get(k) ?? []), `src/${rel}:${ln}`]); }
    }
  }
}
// a whitelist entry must match what it says (a stale one is a warning: another team may have moved the line)
const warn = [];
ALLOW.forEach((e, k) => {
  const at = [...new Set(found.get(k) ?? [])];
  if (!at.length) warn.push(`stale whitelist entry: src/${e.file} '${e.at}' (${e.cat}) matches nothing`);
  else if (at.length > (e.n ?? 1)) bad.push(`src/${e.file}: '${e.at}' is whitelisted for ${e.n ?? 1} site(s) but matches ${at.length}: ${at.join(', ')}`);
});
if (LIST) {
  for (const cat of CATS) {
    const es = ALLOW.map((e, k) => [e, k]).filter(([e]) => e.cat === cat);
    if (!es.length) continue;
    console.log(`\n${cat.toUpperCase()}`);
    for (const [e, k] of es) console.log(`  ${[...new Set(found.get(k) ?? ['(none)'])].join(', ')}  ${e.why}`);
  }
}
for (const w of warn) console.warn('check-spawns: ' + w);
if (bad.length) {
  console.error(`check-spawns: ${bad.length} problem(s)\n` + bad.map((b) => '  ' + b).join('\n'));
  process.exit(1);
}
console.log(`check-spawns: ok (${files.length} files, ${[...found.values()].reduce((s, a) => s + new Set(a).size, 0)} whitelisted sites in ${CATS.length} categories; no run.res, no hive print/produce)`);
