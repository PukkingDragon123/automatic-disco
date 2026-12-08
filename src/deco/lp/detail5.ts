// DECO (src/deco): ported from LIMBOPHOBIA items/detailModels5.ts (the user's own game, same author), imports rewritten for ODDWORLD.
// The art pass (wave 5, round 30): fifty supplies the zones give up, each a small real object with the parts a real
// one has. The Halcyon's minibar and room service (a foil pillow mint, petit fours in their paper cases, a gold-lidded
// cashew tin, a champagne split under its foil and cage, a fountain pen, cufflinks in velvet, opera glasses, a brass
// stair rod); the station's kiosk and its staff (a salted pretzel on wax paper, a hand pie in its bag, canned coffee, a
// railroad watch on its chain, a signal lantern with its red and green lenses); the office vending machines (twin
// snack cakes under cellophane, a silver letter opener, a radio valve); the pools' kiosk (a hot dog with mustard, a
// lemonade with a swing stopper, an electrolyte drink, glazed pool tiles); the parking levels (a sack of sunflower
// seed, a contour cola bottle, spark plugs, jumper cables); the mall's food court (fries in a striped carton, a
// milkshake under its dome); the bench and the hardware aisle (an eggbeater drill, tin snips, a pipe wrench, a glass
// cutter, a hacksaw, a spirit level, copper pipe, solder, hose, two-part epoxy, brass fittings); the medicine
// cabinet (burn gel, butterfly strips, a haemostatic pouch, an elastic wrap, smelling salts, cough syrup, a tonic, a
// cold pack, hush lozenges); and the grow room's coffee cherries with what the stove makes of the farm (a ramen bowl,
// a pepper omelette) and the mint tea. Icon-density pixel textures from the item atlas; textures are named for their
// surface so the close-up look (./itemLook.ts) reads metal as metal and glass as glass.
// Merged into DETAIL (./detailModels.ts) by ./itemMeshes.ts; the item definitions are src/content/items/zr_supply.ts.
import type { ModelBuilder } from '../../limbo/gfx/modelBuilder';
import type { Detail } from './detail1';
import { tex, decal, rp, ph, T, rodX, rodZ } from './kit';
import { blob, tube } from './shapes';

type MB = ModelBuilder;
type V3 = [number, number, number];

// ---------------------------------------------------------------- textures (icon density)
tex('i5_brass_gold', 8, 8, (pc) => { const R = rp(0xd8b048, 5, 0.5); pc.each((x, y) => pc.set(x, y, R[2 + (y < 2 ? 1 : 0) - (ph(x, y, 5011) < 0.18 ? 1 : 0)])); pc.set(2, 1, 0xfff4c8); }, true);
tex('i5_metal_silver', 8, 8, (pc) => { const R = rp(0xc8ccd2, 5, 0.45); pc.each((x, y) => pc.set(x, y, R[2 + ((x + y) % 5 === 0 ? 1 : 0) - (ph(x, y, 5012) < 0.15 ? 1 : 0)])); pc.set(1, 1, 0xffffff); }, true);
tex('i5_copper', 8, 8, (pc) => { const R = rp(0xc8784a, 5, 0.5); pc.each((x, y) => pc.set(x, y, R[2 + (y === 1 ? 2 : 0) - (ph(x, y, 5013) < 0.2 ? 1 : 0)])); }, true);
const S_CHOC = tex('i5_choc', 8, 8, (pc) => { const R = rp(0x5a3420, 5, 0.5); pc.each((x, y) => pc.set(x, y, R[2 + (ph(x >> 1, y, 5014) < 0.25 ? 1 : 0)])); }, true);
const S_BREAD = tex('i5_bread_crust', 8, 8, (pc) => { const R = rp(0xb8743a, 5, 0.55); pc.each((x, y) => pc.set(x, y, ph(x, y, 5015) < 0.1 ? 0xf8f4ec : R[2 + (ph(x >> 1, y >> 1, 5016) < 0.35 ? 1 : 0) - (ph(x, y, 5017) < 0.15 ? 1 : 0)])); }, true);
const S_PASTRY = tex('i5_bread_pastry', 8, 8, (pc) => { const R = rp(0xd89a4a, 5, 0.5); pc.each((x, y) => pc.set(x, y, R[2 + (ph(x >> 1, y, 5018) < 0.3 ? 1 : 0) - ((x + y) % 6 === 0 ? 1 : 0)])); }, true);
const S_SPONGE = tex('i5_cake_sponge', 8, 8, (pc) => { const R = rp(0x6a3a22, 5, 0.5); pc.each((x, y) => pc.set(x, y, R[2 + (ph(x, y, 5019) < 0.25 ? 1 : 0) - (ph(x, y, 5020) < 0.12 ? 1 : 0)])); }, true);
const S_SAUSAGE = tex('i5_meat_sausage', 8, 8, (pc) => { const R = rp(0xb0482e, 5, 0.5); pc.each((x, y) => pc.set(x, y, R[2 + (y < 2 ? 1 : 0) - (ph(x, y, 5021) < 0.15 ? 1 : 0)])); pc.set(3, 1, 0xf0a080); }, true);
const S_FRY = tex('i5_potato_fry', 4, 8, (pc) => { pc.each((x, y) => pc.set(x, y, x === 0 ? 0xf8e080 : x === 3 ? 0xc8902a : ph(x, y, 5022) < 0.15 ? 0xb8781e : 0xe8c050)); }, true);
const S_CHERRY = tex('i5_egg_cherry', 8, 8, (pc) => { pc.each((x, y) => { const d = Math.hypot(x - 2.5, y - 2.5); pc.set(x, y, d < 1.2 ? 0xff9a8a : d < 3 ? 0xc8222a : 0x8a1420); }); }, true);
const S_LEAF = tex('i5_leaf_glossy', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, x === 4 ? 0x9ad070 : Math.abs(x - 4) === (y >> 1) ? 0x3a7a2a : ph(x, y, 5023) < 0.2 ? 0x5a9a3a : 0x4a8a32)); }, true);
const S_TWIG = tex('i5_wood_twig', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, (x + y) % 3 === 0 ? 0x4a3420 : 0x6a4a2a)); }, true);
const S_YOLK = tex('i5_egg_yolk', 8, 8, (pc) => { pc.each((x, y) => { const d = Math.hypot(x - 3.5, y - 3.5); pc.set(x, y, d < 1.5 ? 0xffc030 : d < 3.2 ? 0xf0a018 : 0xf8f4ec); }); pc.set(2, 2, 0xfff0a0); }, true);
const S_OMELETTE = tex('i5_egg_omelette', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, ph(x, y, 5024) < 0.12 ? 0xb8782a : ph(x >> 1, y >> 1, 5025) < 0.3 ? 0xf0c850 : 0xf8dc6a)); }, true);
const S_BROTH = tex('i5_jelly_broth', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, ph(x, y, 5026) < 0.08 ? 0xf8d890 : (x * 3 + y) % 7 === 0 ? 0xc88a3a : 0xb87a2a)); }, true);
const S_NOODLE = tex('i5_bread_noodle', 4, 4, (pc) => { pc.each((x, y) => pc.set(x, y, y === 0 ? 0xfff0b0 : 0xf0d070)); }, true);
const S_PORC = tex('i5_porc_bowl', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, y === 0 ? 0x2a4a8a : y === 1 ? 0xf4f2ec : ph(x, y, 5027) < 0.08 ? 0xe0ded6 : 0xf0eee8)); }, true);
const S_ENAMEL = tex('i5_porc_enamel', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, ph(x, y, 5028) < 0.07 ? 0x3a3a40 : y === 7 ? 0xdcdad2 : 0xf2f0ea)); }, true);
const S_ENAMEL_RIM = tex('i5_porc_rim', 8, 2, (pc) => { pc.each((x, y) => pc.set(x, y, y === 0 ? 0x4a6aa8 : 0x2a4a88)); }, true);
const S_TEA = tex('i5_ink_tea', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, Math.hypot(x - 2, y - 2) < 1.4 ? 0xe8d8f0 : ph(x, y, 5029) < 0.12 ? 0x9a7a8a : 0x8a6a6a)); }, true);
const S_COLA = tex('i5_glass_cola', 8, 16, (pc) => { pc.each((x, y) => pc.set(x, y, x === 1 ? 0xb89a8a : x >= 6 ? 0x2a1a14 : 0x4a2a1e)); for (let y = 2; y < 14; y += 3) pc.set(2, y, 0xd8c0b0); }, true);
const S_GREEN_GLASS = tex('i5_glass_green', 8, 16, (pc) => { pc.each((x, y) => pc.set(x, y, x === 1 ? 0x7aa078 : x >= 6 ? 0x0e2a16 : 0x1a3a22)); }, true);
const S_AMBER = tex('i5_glass_amber', 8, 16, (pc) => { pc.each((x, y) => pc.set(x, y, x === 1 ? 0xe8b070 : x >= 6 ? 0x5a2a0a : 0x8a4a14)); }, true);
const S_RUBY = tex('i5_glass_ruby', 8, 16, (pc) => { pc.each((x, y) => pc.set(x, y, x === 1 ? 0xe0808a : x >= 6 ? 0x3a0a14 : 0x6a1424)); }, true);
const S_LEMON = tex('i5_glass_lemon', 8, 16, (pc) => { pc.each((x, y) => pc.set(x, y, x === 1 ? 0xfffad0 : x >= 6 ? 0xc8b040 : ph(x, y, 5030) < 0.15 ? 0xfff0a0 : 0xf0dc70)); }, true);
const S_SPORT = tex('i5_glass_sport', 8, 16, (pc) => { pc.each((x, y) => pc.set(x, y, x === 1 ? 0xc8f0ff : x >= 6 ? 0x1a6ab0 : 0x3a9ae0)); }, true);
const S_CRYSTAL = tex('i5_glass_crystal', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, ph(x, y, 5031) < 0.3 ? 0xffffff : (x + y) % 3 ? 0xe8ece8 : 0xc8d0cc)); }, true);
const S_LACQUER = tex('i5_lacquer_black', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, x === 1 ? 0x5a5a64 : x === 2 ? 0x3a3a44 : 0x16161c)); }, true);
const S_PEARL = tex('i5_pearl', 8, 8, (pc) => { pc.each((x, y) => { const v = Math.sin(x * 1.3 + y * 0.7) * 0.5 + 0.5; pc.set(x, y, v > 0.75 ? 0xfaf4ff : v > 0.4 ? 0xe8e0f0 : v > 0.2 ? 0xd8e8f0 : 0xf0e8d8); }); }, true);
const S_VELVET = tex('i5_velvet_red', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, ph(x >> 1, y, 5032) < 0.25 ? 0x8a1a24 : 0x6a1420)); }, true);
const S_ONYX = tex('i5_lacquer_onyx', 6, 6, (pc) => { pc.each((x, y) => pc.set(x, y, x + y < 3 ? 0x5a5a6a : 0x0e0e14)); }, true);
const S_BAKELITE = tex('i5_black_bakelite', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, ph(x, y, 5033) < 0.15 ? 0x3a2a22 : 0x1e1612)); }, true);
tex('i5_metal_red', 8, 8, (pc) => { const R = rp(0xb82a22, 5, 0.5); pc.each((x, y) => pc.set(x, y, ph(x, y, 5034) < 0.08 ? 0x9aa0a6 : R[2 + (y < 2 ? 1 : 0) - (ph(x, y, 5035) < 0.15 ? 1 : 0)])); }, true);
const S_DIP_RED = tex('i5_grip_red', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, y % 3 === 0 ? 0xa8201e : 0xd0302a)); }, true);
const S_DIP_BLACK = tex('i5_grip_black', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, y % 3 === 0 ? 0x1a1a1c : 0x2e2e32)); }, true);
tex('i5_metal_knurl', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, (x + y) % 2 ? 0x6a7078 : 0xb8c0c8)); }, true);
const S_ALU = tex('i5_alu_level', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, y === 0 ? 0xffe890 : y === 7 ? 0xa88a20 : 0xe8c838)); }, true);
const S_VIAL = tex('i5_glass_vial', 8, 4, (pc) => { pc.each((x, y) => pc.set(x, y, x === 3 || x === 4 ? (y === 1 ? 0xffffff : 0xd8ffc0) : 0x7ad84a)); pc.set(1, 0, 0x2a2a2a); pc.set(6, 0, 0x2a2a2a); }, true);
const S_TIN_BLACK = tex('i5_metal_lamp', 8, 8, (pc) => { const R = rp(0x2a2e30, 5, 0.5); pc.each((x, y) => pc.set(x, y, ph(x, y, 5036) < 0.1 ? 0x8a5a3a : R[2 + (y < 2 ? 1 : 0) - (ph(x, y, 5037) < 0.15 ? 1 : 0)])); }, true);
tex('i5_ceramic_plug', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, x === 1 ? 0xffffff : x >= 6 ? 0xc8c4bc : 0xece8e0)); pc.set(3, 3, 0x2a4a9a); }, true);
tex('i5_metal_thread', 8, 4, (pc) => { pc.each((x, y) => pc.set(x, y, y % 2 ? 0x6a7078 : 0xc8ccd0)); }, true);
const S_HOSE = tex('i5_rubber_hose', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, y === 1 ? 0x5a8a5a : y === 5 ? 0x1e3a22 : 0x2e5a34)); }, true);
const S_CABLE_R = tex('i5_rubber_cable_red', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, y === 1 ? 0xf06a5a : y >= 6 ? 0x8a1a14 : 0xc82a22)); }, true);
const S_CABLE_B = tex('i5_rubber_cable_black', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, y === 1 ? 0x6a6a70 : y >= 6 ? 0x0e0e10 : 0x222226)); }, true);
tex('i5_metal_solder', 8, 4, (pc) => { pc.each((x, y) => pc.set(x, y, y === 0 ? 0xf0f4f8 : y === 3 ? 0x7a8088 : 0xb8c0c8)); }, true);
const S_TILE = tex('i5_ceramic_pooltile', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, x === 0 || y === 0 ? 0xc8f0f0 : x === 7 || y === 7 ? 0x1a7a8a : (x + y) === 3 ? 0xf0ffff : ph(x, y, 5038) < 0.15 ? 0x2a9aa8 : 0x38aab8)); }, true);
const S_RESIN = tex('i5_jelly_resin', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, x === 1 ? 0xfff0c0 : 0xe8a83a)); }, true);
const S_FOIL_OLIVE = tex('i5_metal_foil_olive', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, (x * 3 + y * 5) % 7 === 0 ? 0x8a9a6a : ph(x, y, 5039) < 0.2 ? 0x4a5a32 : 0x5a6a3a)); }, true);
const S_ELASTIC = tex('i5_cloth_elastic', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, y % 2 ? 0xd8b088 : (x % 2 ? 0xe8c49a : 0xc8a078))); }, true);
const S_GEL = tex('i5_jelly_gel', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, Math.hypot(x - 2, y - 2) < 1.5 ? 0xe0fff8 : 0x6ad8c8)); }, true);
const S_SEED = tex('i5_seed_sunflower', 4, 8, (pc) => { pc.each((x, y) => pc.set(x, y, x === 0 || x === 3 ? 0x1e1e1e : x === 1 ? 0xd8d8d0 : 0x3a3a3a)); }, true);
const S_PEANUT = tex('i5_seed_cashew', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, ph(x, y, 5040) < 0.2 ? 0xd8b070 : y < 3 ? 0xf8e0a8 : 0xe8c888)); }, true);
tex('i5_foam_whip', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, (x + y * 2) % 5 === 0 ? 0xe8e0d8 : 0xfcf8f4)); }, true);
const S_LOZENGE = tex('i5_pill_lozenge', 8, 8, (pc) => { pc.each((x, y) => pc.set(x, y, Math.hypot(x - 2.5, y - 2.5) < 1.5 ? 0xf4e8ff : ph(x, y, 5041) < 0.15 ? 0xa888d0 : 0xc0a0e8)); }, true);

// decals (labels and faces)
const D_MINT = decal('i5_label_mint_top', 12, 12, (pc) => {
  pc.each((x, y) => pc.set(x, y, (x + y) % 5 === 0 ? 0x5aa06a : 0x2a7a4a));
  pc.strokeRect(1, 1, 10, 10, 0xd8b048);
  for (const [x, y] of [[4, 4], [4, 5], [4, 6], [4, 7], [7, 4], [7, 5], [7, 6], [7, 7], [5, 5], [6, 5]]) pc.set(x, y, 0xf0d070);
});
const D_NUTS = decal('i5_label_nuts', 24, 10, (pc) => {
  pc.fill(0x1a2a4a); pc.hline(0, 23, 0, 0xd8b048); pc.hline(0, 23, 9, 0xd8b048); pc.hline(0, 23, 1, 0x8a7a40);
  for (const cx of [5, 17]) for (const [x, y] of [[0, 2], [1, 1], [2, 1], [3, 2], [3, 3], [2, 4], [1, 4], [0, 5]]) pc.set(cx + x - 1, y + 2, 0xf0d8a0);
  pc.hline(9, 14, 4, 0xd8b048); pc.hline(10, 13, 6, 0x8a9aba);
});
const D_PETIT = decal('i5_label_petit_lid', 16, 12, (pc) => {
  pc.fill(0xf4eee4); pc.strokeRect(0, 0, 16, 12, 0xc8a050); pc.strokeRect(2, 2, 12, 8, 0xe8c8d0);
  pc.set(7, 5, 0xc8a050); pc.set(8, 5, 0xc8a050); pc.set(7, 6, 0xc8a050); pc.set(8, 6, 0xc8a050); pc.hline(5, 10, 8, 0x8a6a40);
});
const D_SNACK = decal('i5_label_snack_top', 16, 8, (pc) => {
  pc.each((x, y) => pc.set(x, y, 0x5a3420));
  for (let x = 1; x < 15; x++) pc.set(x, 3 + ((x >> 1) % 2), 0xf8f4ec);
});
const D_SEEDBAG = decal('i5_label_seedbag', 12, 16, (pc) => {
  pc.fill(0xf0c020); pc.hline(0, 11, 0, 0xc83a1e); pc.hline(0, 11, 1, 0xc83a1e);
  for (let a = 0; a < 6.28; a += 0.55) pc.set(Math.round(6 + Math.cos(a) * 3.6), Math.round(8 + Math.sin(a) * 3.6), 0xf8e070);
  for (let a = 0; a < 6.28; a += 0.8) pc.set(Math.round(6 + Math.cos(a) * 4.4), Math.round(8 + Math.sin(a) * 4.4), 0xe8a018);
  pc.rect(5, 7, 3, 3, 0x4a2a14); pc.hline(2, 9, 14, 0x3a2a10);
});
const D_FRIES = decal('i5_label_fries', 8, 12, (pc) => { pc.each((x, y) => pc.set(x, y, (x >> 1) % 2 ? 0xf4f0ea : 0xd8282a)); pc.rect(2, 5, 4, 3, 0xf0d040); });
const D_COFFEECAN = tex('i5_label_cancoffee', 24, 16, (pc) => {
  pc.each((x, y) => pc.set(x, y, y < 3 ? 0x2a1810 : y > 12 ? 0x2a1810 : 0xe8dcc0));
  for (const cx of [6, 18]) { pc.rect(cx - 2, 6, 5, 4, 0x6a3a1e); pc.vline(cx + 3, 7, 8, 0x6a3a1e); pc.set(cx - 1, 4, 0xb8a080); pc.set(cx + 1, 3, 0xb8a080); }
  pc.hline(0, 23, 11, 0xc89a40);
}, true);
const D_SPORT = tex('i5_label_sport', 24, 10, (pc) => {
  pc.fill(0xf4f8fa); pc.hline(0, 23, 0, 0x1a5ab0); pc.hline(0, 23, 9, 0x1a5ab0);
  for (let x = 0; x < 24; x++) pc.set(x, 4 + Math.round(Math.sin(x * 0.6) * 2), 0x2a8ae8);
  for (let x = 0; x < 24; x += 12) pc.rect(x + 4, 3, 3, 4, 0xf0c020);
}, true);
const D_CHAMP = decal('i5_label_champ', 12, 10, (pc) => {
  pc.fill(0xf0e8d0); pc.strokeRect(0, 0, 12, 10, 0xc8a048);
  for (const [x, y] of [[5, 2], [6, 2], [4, 3], [7, 3], [5, 4], [6, 4], [5, 5], [6, 5]]) pc.set(x, y, 0xc8a048);
  pc.hline(3, 8, 7, 0x3a3a30);
});
const D_COLA = tex('i5_label_cola', 16, 4, (pc) => { pc.fill(0xc8221e); for (let x = 1; x < 16; x += 3) pc.set(x, 1 + (x % 2), 0xf8f4ee); }, true);
const D_LEMON = decal('i5_label_lemon', 10, 10, (pc) => {
  pc.fill(0xf8f4e4); pc.strokeRect(0, 0, 10, 10, 0x4a8ac8);
  pc.ellipse(5, 5, 3, 2, 0xf0d020); pc.set(3, 4, 0xfff8a0); pc.set(8, 5, 0x6aa040);
});
const D_TUBE = tex('i5_label_burngel', 16, 8, (pc) => {
  pc.fill(0xf4f8f8); pc.rect(0, 0, 16, 2, 0x2aa898);
  for (const [x, y] of [[7, 3], [6, 4], [8, 4], [6, 5], [7, 5], [8, 5], [7, 6]]) pc.set(x, y, 0x3ac8e8);
  pc.hline(11, 14, 4, 0x6a7a7a); pc.hline(11, 13, 6, 0x6a7a7a);
}, true);
const D_STRIPS = decal('i5_label_strips', 12, 8, (pc) => { pc.fill(0xf4f0ea); pc.rect(0, 0, 12, 2, 0x2a6ac8); pc.rect(2, 4, 8, 2, 0xe8d8c0); pc.rect(5, 4, 2, 2, 0xfafafa); });
const D_HEMO = decal('i5_label_hemo', 12, 14, (pc) => {
  pc.each((x, y) => pc.set(x, y, (x * 3 + y * 5) % 7 === 0 ? 0x8a9a6a : 0x5a6a3a));
  pc.rect(2, 3, 8, 7, 0xe8e4d4); pc.rect(5, 4, 2, 5, 0xc8221e); pc.rect(3, 6, 6, 1, 0xc8221e); pc.hline(2, 9, 11, 0x2a3018);
});
const D_SALTS = decal('i5_label_salts', 8, 8, (pc) => { pc.fill(0xe8dcc0); pc.strokeRect(0, 0, 8, 8, 0x8a6a3a); pc.hline(2, 5, 3, 0x3a2a1a); pc.hline(2, 5, 5, 0x9a2a1e); });
const D_COUGH = tex('i5_label_cough', 20, 10, (pc) => {
  pc.fill(0xf4f0ea); pc.rect(0, 0, 20, 3, 0xc8281e);
  for (const [x, y] of [[4, 5], [5, 5], [3, 6], [6, 6], [4, 7], [5, 7]]) pc.set(x, y, 0xb88ae8);
  pc.hline(9, 17, 5, 0x3a3a3a); pc.hline(9, 15, 7, 0x8a8a8a);
}, true);
const D_TONIC = decal('i5_label_tonic', 10, 14, (pc) => {
  pc.fill(0xece0c4); pc.strokeRect(0, 0, 10, 14, 0x6a4a2a); pc.strokeRect(1, 1, 8, 12, 0xb89a68);
  pc.rect(4, 3, 2, 5, 0x7a1a20); pc.rect(3, 4, 4, 1, 0x7a1a20); pc.hline(2, 7, 10, 0x3a2a1a);
});
const D_COLD = decal('i5_label_coldpack', 16, 12, (pc) => {
  pc.fill(0xf4f8fc); pc.strokeRect(0, 0, 16, 12, 0xb8c8d8);
  const c = 0x2a7ad8;
  for (let i = -3; i <= 3; i++) { pc.set(8 + i, 6, c); pc.set(8, 6 + i, c); pc.set(8 + i, 6 + i, c); pc.set(8 + i, 6 - i, c); }
});
const D_LOZ = decal('i5_label_lozenge_lid', 12, 12, (pc) => {
  pc.each((x, y) => { const d = Math.hypot(x + 0.5 - 6, y + 0.5 - 6); pc.set(x, y, d > 5.2 ? 0x8a8e94 : d > 4.6 ? 0xd8dce0 : 0xd8c8f0); });
  for (const [x, y] of [[6, 3], [5, 4], [6, 4], [7, 4], [5, 5], [6, 5], [7, 5], [6, 6], [6, 7]]) pc.set(x, y, 0x4a9a62);
  pc.set(4, 3, 0xb88ae8); pc.set(8, 3, 0xb88ae8);
});
const D_DIAL = decal('i5_watch_dial', 16, 16, (pc) => {
  pc.clear();
  pc.each((x, y) => { const d = Math.hypot(x + 0.5 - 8, y + 0.5 - 8); if (d < 8) pc.set(x, y, d > 7 ? 0xb8bcc0 : 0xfaf6ea); });
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; pc.set(Math.round(8 + Math.sin(a) * 5.6 - 0.5), Math.round(8 - Math.cos(a) * 5.6 - 0.5), k % 3 === 0 ? 0x101010 : 0x5a5a5a); }
  pc.line(8, 8, 8, 3, 0x101010); pc.line(8, 8, 11, 9, 0x101010); pc.line(8, 8, 5, 12, 0xc8221e);
  pc.rect(7, 10, 2, 2, 0xd8d0c0);
});
const D_SIGNAL_R = decal('i5_glass_lens_red', 8, 8, (pc) => { pc.each((x, y) => { const d = Math.hypot(x + 0.5 - 4, y + 0.5 - 4); pc.set(x, y, d < 1.5 ? 0xffd0c0 : (Math.round(d * 1.6)) % 2 ? 0xe8281e : 0xb8140e); }); });
const D_SIGNAL_G = decal('i5_glass_lens_green', 8, 8, (pc) => { pc.each((x, y) => { const d = Math.hypot(x + 0.5 - 4, y + 0.5 - 4); pc.set(x, y, d < 1.5 ? 0xd0ffd8 : (Math.round(d * 1.6)) % 2 ? 0x2ad86a : 0x0e9a3a); }); });
const D_TUBEBASE = decal('i5_label_valve', 8, 8, (pc) => { pc.fill(0x1e1612); pc.hline(1, 6, 3, 0xd8c8a0); pc.hline(2, 5, 5, 0x8a7a60); });
const D_EPOXY = decal('i5_label_epoxy', 12, 8, (pc) => { pc.fill(0xf0f0e8); pc.rect(0, 0, 6, 8, 0x2a2a30); pc.rect(1, 2, 4, 4, 0xe8a83a); pc.rect(7, 2, 4, 4, 0xf4f0ea); pc.strokeRect(6, 1, 6, 6, 0x8a8a8a); });
const D_PLUGBOX = decal('i5_label_plug', 8, 6, (pc) => { pc.fill(0xc8221e); pc.hline(0, 7, 0, 0xf0c020); pc.hline(1, 6, 3, 0xf8f4ee); });

// ---------------------------------------------------------------- shared parts
/** a label band round a cylinder at height y (radius r, band height h) */
function band(mb: MB, r: number, y: number, h: number, label: string, segs = 14) {
  mb.cylinder(0, y, 0, r * 1.008, h, segs, label, { fit: true, caps: false });
}
/** a crown cap with its crimp skirt */
function crown(mb: MB, y: number, r: number, color: number) {
  mb.cylinder(0, y, 0, r, r * 0.55, 12, 'i5_metal_silver', { color });
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; mb.box(Math.cos(a) * r * 1.02, y, Math.sin(a) * r * 1.02, r * 0.28, r * 0.42, r * 0.28, 'i5_metal_silver', { color, bevel: false }); }
}
/** a small hex nut / hex body along Y */
function hex(mb: MB, y: number, r: number, h: number, t = 'i5_metal_silver', color = 0xffffff) { mb.cylinder(0, y, 0, r, h, 6, t, { color }); }
/** a flat leaf card seen from both sides, along +z from the origin */
function leaf(mb: MB, w: number, d: number, t: string, c = 0xffffff) {
  mb.flat(0, 0, d / 2, w, d, t, { color: c });
  mb.push().rotateX(Math.PI); mb.flat(0, -0.0006, -d / 2, w, d, t, { color: 0xb8d0b0 }); mb.pop();
}
/** a paper square lying on y = 0 (wax paper, a napkin) */
function paperSheet(mb: MB, w: number, d: number, color: number, rot = 0) { mb.push().rotateY(rot); mb.box(0, 0, 0, w, 0.0008, d, T.card, { color, bevel: false }); mb.pop(); }
/** an S-hook of coiled cable along a ring */
function coil(mb: MB, cx: number, cz: number, r: number, turns: number, rr: number, t: string, y0 = 0.006, lift = 0.0045) {
  const p: V3[] = [];
  const n = Math.round(turns * 22);
  for (let i = 0; i <= n; i++) { const a = (i / 22) * Math.PI * 2; const k = i / n; p.push([cx + Math.cos(a) * r * (1 - k * 0.12), y0 + k * turns * lift, cz + Math.sin(a) * r * (1 - k * 0.12)]); }
  tube(mb, p, rr, 6, t);
}

// ---------------------------------------------------------------- the models
export const DETAIL5: Record<string, Detail> = {
  // ================================================ food
  ht_pillow_mint: {
    build: (mb) => {
      // two foil squares, one turned, one with its corner peeled back on the chocolate
      for (const [x, z, r] of [[-0.012, 0.004, 0.2], [0.02, -0.01, -0.5]] as [number, number, number][]) {
        mb.push().translate(x, 0, z).rotateY(r);
        mb.box(0, 0, 0, 0.034, 0.0065, 0.034, { all: 'i5_metal_foil_olive', top: D_MINT }, { color: 0x8ad09a, fit: { top: true } });
        // the folded seam along the back, crimped
        mb.box(0, 0.0066, -0.012, 0.03, 0.0012, 0.006, 'i5_metal_foil_olive', { color: 0x7ab88a, bevel: false });
        mb.pop();
      }
      mb.push().translate(0.02, 0.0066, -0.01).rotateY(-0.5);
      mb.box(0.011, 0, 0.011, 0.011, 0.0012, 0.011, S_CHOC, { bevel: false });
      mb.push().translate(0.017, 0.001, 0.017).rotateZ(-0.9); mb.box(0, 0, 0, 0.012, 0.0008, 0.012, 'i5_metal_foil_olive', { color: 0xb8e8c0, bevel: false }); mb.pop();
      mb.pop();
    },
    poi: [{ at: [0, 0.007, 0], label: 'FOIL', note: 'A gold H pressed into green foil. Turn-down service, every night, whoever is in the room.' }],
  },
  ht_petit_fours: {
    build: (mb) => {
      // a white card box, its lid hinged back, six cakes in pleated paper cases
      mb.box(0, 0, 0, 0.12, 0.026, 0.082, T.card, { color: 0xf6f2ea });
      mb.box(0, 0.026, 0, 0.114, 0.0015, 0.076, T.card, { color: 0xe8e0d0, bevel: false });
      mb.push().translate(0, 0.026, -0.041).rotateX(-1.9);
      mb.box(0, 0, 0.041, 0.122, 0.002, 0.082, { all: T.card, bottom: D_PETIT }, { color: 0xf6f2ea, fit: { bottom: true } });
      mb.pop();
      const TOP = [0xf4c8d8, 0xfaf6f0, 0x6a3a22, 0xd8e8c8, 0xf4c8d8, 0xfaf6f0];
      for (let i = 0; i < 6; i++) {
        const x = -0.036 + (i % 3) * 0.036, z = i < 3 ? -0.018 : 0.018;
        mb.cylinder(x, 0.0015, z, 0.016, 0.012, 12, T.card, { color: 0xf8f4ee, rTop: 0.018 });
        for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; mb.box(x + Math.cos(a) * 0.0172, 0.004, z + Math.sin(a) * 0.0172, 0.002, 0.008, 0.002, T.card, { color: 0xe8e0d4, bevel: false }); }
        mb.box(x, 0.012, z, 0.024, 0.016, 0.024, S_SPONGE, { color: i === 2 ? 0xffffff : 0xf8e8c0 });
        mb.box(x, 0.0275, z, 0.025, 0.003, 0.025, 'i5_foam_whip', { color: TOP[i] });
        if (i % 2 === 0) mb.sphere(x, 0.0315, z, 0.0026, 6, 4, 'i5_metal_silver', { color: 0xf0f0f4 });
        else mb.box(x, 0.0305, z, 0.012, 0.001, 0.002, 'i5_foam_whip', { color: 0xf8a8c0, bevel: false });
      }
    },
    poi: [{ at: [0, 0.03, 0], label: 'CASES', note: 'Six little cakes, iced to match the wallpaper. The card is still cold from the kitchen.' }],
  },
  ht_minibar_nuts: {
    build: (mb) => {
      const r = 0.032, h = 0.046;
      mb.cylinder(0, 0, 0, r, h, 16, 'i5_brass_gold', { color: 0x9a8a5a });
      band(mb, r, 0.006, h - 0.012, D_NUTS, 16);
      // the gold screw lid, its knurled edge and a raised crest
      mb.cylinder(0, h, 0, r * 1.04, 0.01, 16, 'i5_brass_gold');
      for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; mb.box(Math.cos(a) * r * 1.05, h + 0.001, Math.sin(a) * r * 1.05, 0.0014, 0.008, 0.0014, 'i5_brass_gold', { color: 0xc8a040, bevel: false }); }
      mb.cylinder(0, h + 0.01, 0, r * 0.5, 0.0015, 12, 'i5_brass_gold', { color: 0xf0d880 });
      // two cashews dropped beside it
      for (const [x, z, a] of [[0.046, 0.01, 0.3], [0.04, 0.03, 2.1]] as [number, number, number][]) {
        const p: V3[] = []; for (let i = 0; i <= 6; i++) { const t = i / 6 * 2.3; p.push([x + Math.cos(t + a) * 0.008, 0.005, z + Math.sin(t + a) * 0.008]); }
        tube(mb, p, (t) => 0.0045 * (0.7 + Math.sin(t * Math.PI) * 0.4), 6, S_PEANUT);
      }
    },
  },
  su_pretzel: {
    build: (mb) => {
      paperSheet(mb, 0.15, 0.13, 0xf4ecd4, 0.15);
      // the knot: two loops and a twist, glossy and salted
      const p: V3[] = [];
      for (let i = 0; i <= 48; i++) {
        const t = (i / 48) * Math.PI * 2;
        const x = Math.sin(t) * 0.05, z = Math.sin(2 * t) * 0.03 - Math.cos(t) * 0.012;
        p.push([x, 0.012 + Math.sin(t * 3) * 0.003, z + 0.004]);
      }
      tube(mb, p, (t) => 0.0095 - Math.abs(Math.sin(t * Math.PI * 2)) * 0.002, 7, S_BREAD);
      for (let i = 0; i < 14; i++) { const t = ph(i, 1, 5101) * Math.PI * 2; mb.box(Math.sin(t) * 0.05, 0.021, Math.sin(2 * t) * 0.03 - Math.cos(t) * 0.012 + 0.004, 0.0025, 0.002, 0.0025, 'i5_glass_crystal', { bevel: false }); }
    },
    poi: [{ at: [0, 0.02, 0], label: 'SALT', note: 'Rock salt on a lye-dark crust. Still warm, somehow, from a cart nobody was standing at.' }],
  },
  su_meat_pie: {
    build: (mb) => {
      // a white paper bag folded down, the hand pie half out of it
      mb.box(-0.035, 0, 0, 0.09, 0.05, 0.11, T.card, { color: 0xf0ece0 });
      mb.box(-0.035, 0.05, 0, 0.092, 0.006, 0.112, T.card, { color: 0xe4dece });
      mb.box(-0.035, 0.03, 0.0565, 0.06, 0.012, 0.001, T.card, { color: 0xc83a2e, bevel: false });
      blob(mb, [0.03, 0.022, 0.005], [0.06, 0.022, 0.04], 12, 6, S_PASTRY, { v1: 0.55 });
      mb.box(0.03, 0, 0.005, 0.11, 0.004, 0.075, S_PASTRY, { color: 0xc88a3a });
      // the crimped edge round the front, three steam slits
      for (let i = 0; i <= 10; i++) { const a = -Math.PI * 0.95 + (i / 10) * Math.PI * 0.9; mb.sphere(0.03 + Math.cos(a) * 0.058, 0.006, 0.005 - Math.sin(a) * 0.038, 0.0055, 5, 3, S_PASTRY, { sy: 0.6, color: 0xe0a85a }); }
      for (const x of [0.012, 0.03, 0.048]) mb.box(x, 0.044, 0.005, 0.0012, 0.001, 0.012, S_CHOC, { bevel: false });
    },
  },
  lb_snack_cake: {
    build: (mb) => {
      // a gold card tray, two cream-filled cakes, the cellophane over the lot
      mb.box(0, 0, 0, 0.13, 0.002, 0.07, 'i5_brass_gold', { color: 0xe8c860, bevel: false });
      for (const x of [-0.031, 0.031]) {
        mb.box(x, 0.002, 0, 0.056, 0.012, 0.058, S_SPONGE);
        mb.box(x, 0.014, 0, 0.054, 0.006, 0.056, 'i5_foam_whip', { color: 0xfaf6f0 });
        mb.box(x, 0.02, 0, 0.056, 0.011, 0.058, { all: S_SPONGE, top: D_SNACK }, { fit: { top: true } });
      }
      mb.box(0, 0.002, 0, 0.134, 0.034, 0.074, T.glass, { color: 0xf4fbff, bevel: false, skip: ['bottom'] });
      for (const s of [-1, 1]) mb.box(s * 0.071, 0.012, 0, 0.012, 0.002, 0.06, T.glass, { color: 0xe8f4fa, bevel: false });
    },
  },
  pl_hot_dog: {
    build: (mb) => {
      // a foil sheet, the split bun, the frank and a zigzag of mustard
      mb.box(0, 0, 0, 0.18, 0.0008, 0.12, T.foil, { bevel: false });
      for (const s of [-1, 1]) blob(mb, [0, 0.018, s * 0.016], [0.075, 0.018, 0.018], 12, 6, S_BREAD, { v1: 0.6 });
      mb.box(0, 0.004, 0, 0.14, 0.008, 0.028, 'i5_bread_pastry', { color: 0xf8e8c8 });
      rodX(mb, -0.082, 0.082, 0.026, 0.011, 0.011, 10, S_SAUSAGE, { cz: 0 });
      for (const x of [-0.082, 0.082]) mb.sphere(x, 0.026, 0, 0.011, 8, 4, S_SAUSAGE);
      for (let i = 0; i < 11; i++) { const x = -0.06 + i * 0.012; mb.push().translate(x, 0.037, 0).rotateY(i % 2 ? 0.8 : -0.8); mb.box(0, 0, 0, 0.003, 0.003, 0.02, 'i5_foam_whip', { color: 0xf0c020, bevel: false }); mb.pop(); }
    },
  },
  pk_sunflower_seeds: {
    build: (mb) => {
      // a stand-up foil sack, crimped across the top, seed spilled at its foot
      mb.box(0, 0, 0, 0.09, 0.12, 0.034, { all: 'i5_metal_foil_olive', south: D_SEEDBAG }, { color: 0xf0c020, fit: { south: true } });
      mb.box(0, 0.12, 0, 0.09, 0.012, 0.01, 'i5_metal_foil_olive', { color: 0xd8a818 });
      for (let i = 0; i < 9; i++) mb.box(-0.04 + i * 0.01, 0.12, 0, 0.002, 0.013, 0.011, 'i5_metal_foil_olive', { color: 0xa87810, bevel: false });
      mb.box(0, 0, 0.005, 0.06, 0.004, 0.03, 'i5_metal_foil_olive', { color: 0xd8a818, bevel: false });
      for (let i = 0; i < 9; i++) {
        mb.push().translate(-0.03 + ph(i, 1, 5102) * 0.08, 0.002, 0.03 + ph(i, 2, 5102) * 0.03).rotateY(ph(i, 3, 5102) * 6);
        mb.sphere(0, 0, 0, 0.005, 6, 4, S_SEED, { sy: 0.4 });
        mb.pop();
      }
    },
  },
  ml_fries: {
    build: (mb) => {
      // a striped carton flared at the top, fries standing in it at every angle
      mb.cylinder(0, 0, 0, 0.034, 0.085, 4, { sides: D_FRIES, top: T.card, bottom: T.card }, { rTop: 0.046, fit: true });
      mb.box(0, 0.06, 0.035, 0.04, 0.012, 0.004, T.card, { color: 0xf0d040, bevel: false });
      for (let i = 0; i < 26; i++) {
        const x = (ph(i, 1, 5103) - 0.5) * 0.05, z = (ph(i, 2, 5103) - 0.5) * 0.05, L = 0.06 + ph(i, 3, 5103) * 0.04;
        mb.push().translate(x, 0.04, z).rotateZ((ph(i, 4, 5103) - 0.5) * 0.5).rotateX((ph(i, 5, 5103) - 0.5) * 0.5);
        mb.box(0, 0, 0, 0.007, L, 0.007, S_FRY, { bevel: false });
        mb.pop();
      }
    },
  },
  coffee_cherries: {
    build: (mb) => {
      // a cut twig with two glossy leaves and a cluster of ripe cherries, a green one among them
      tube(mb, [[-0.07, 0.006, 0.01], [-0.01, 0.009, 0], [0.06, 0.008, -0.012]], 0.0035, 5, S_TWIG);
      for (const [x, a, s] of [[-0.04, 0.6, 1], [0.035, -0.7, -1]] as [number, number, number][]) { mb.push().translate(x, 0.008, 0).rotateY(a).rotateX(-0.15 * s); leaf(mb, 0.028, 0.065, S_LEAF); mb.pop(); }
      const C: [number, number, number, number][] = [[0, 0.012, 0.004, 0xffffff], [0.012, 0.011, -0.006, 0xffffff], [-0.011, 0.011, -0.007, 0xd8c0a8], [0.006, 0.02, -0.002, 0xffffff], [-0.005, 0.02, 0.006, 0xffffff], [0.016, 0.012, 0.01, 0x8ab84a], [-0.016, 0.012, 0.009, 0xffffff]];
      for (const [x, y, z, c] of C) { mb.sphere(x, y, z, 0.0072, 8, 5, S_CHERRY, { color: c }); mb.cylinder(x, y + 0.0062, z, 0.0013, 0.0016, 5, S_TWIG); }
    },
    poi: [{ at: [0, 0.02, 0], label: 'CHERRIES', note: 'Coffee cherries off a shrub grown under a night-shift tube. Roast the stones; the flesh is sweet as it is.' }],
  },
  dish_ramen: {
    build: (mb) => {
      // a deep blue-rimmed bowl, broth to the brim, noodles, half an egg, cress and a slice of pepper, chopsticks across
      mb.cylinder(0, 0, 0, 0.034, 0.008, 14, S_PORC, { color: 0xf0eee8 });
      mb.cylinder(0, 0.008, 0, 0.05, 0.054, 18, S_PORC, { rTop: 0.076 });
      mb.cylinder(0, 0.058, 0, 0.077, 0.004, 18, 'i5_porc_rim', { caps: false });
      mb.cylinder(0, 0.0545, 0, 0.071, 0.001, 18, S_BROTH, { emissive: 0.05 });
      for (let k = 0; k < 4; k++) {
        const p: V3[] = []; for (let i = 0; i <= 18; i++) { const t = i / 18; p.push([-0.05 + t * 0.09, 0.057 + Math.sin(t * 9 + k) * 0.002, -0.025 + k * 0.012 + Math.sin(t * 7 + k * 2) * 0.008]); }
        tube(mb, p, 0.0022, 4, S_NOODLE);
      }
      mb.push().translate(0.026, 0.056, 0.018); blob(mb, [0, 0, 0], [0.016, 0.009, 0.012], 10, 5, 'i5_egg_yolk', { v1: 0.5 }); mb.pop();
      mb.cylinder(0.026, 0.0644, 0.018, 0.012, 0.0008, 10, S_YOLK);
      for (let i = 0; i < 7; i++) { mb.push().translate(-0.025 + ph(i, 1, 5104) * 0.02, 0.058, 0.02 + ph(i, 2, 5104) * 0.014).rotateY(i * 1.3); leaf(mb, 0.008, 0.01, S_LEAF, 0xc8ffb8); mb.pop(); }
      mb.cylinder(-0.03, 0.057, -0.022, 0.009, 0.002, 8, S_CHERRY, { color: 0xff6a4a });
      for (const z of [-0.006, 0.006]) { mb.push().translate(0, 0.066, z).rotateY(0.35); rodX(mb, -0.11, 0.11, 0, 0.0028, 0.0018, 6, T.wood, { color: 0xd8b070 }); mb.pop(); }
    },
  },
  dish_pepper_omelette: {
    build: (mb) => {
      // a plate, the omelette folded in a half-moon, pepper and cress spilling from the fold, a fork
      mb.cylinder(0, 0, 0, 0.085, 0.008, 18, S_PORC, { rTop: 0.11 });
      mb.cylinder(0, 0.008, 0, 0.11, 0.004, 18, 'i5_porc_rim', { caps: false });
      mb.cylinder(0, 0.0085, 0, 0.085, 0.0008, 18, 'i5_porc_enamel');
      blob(mb, [0, 0.009, -0.004], [0.07, 0.022, 0.042], 14, 6, S_OMELETTE, { v1: 0.5, disp: (d) => (d[2] > 0.0 ? 1 : 1 + 0.06 * Math.sin(d[0] * 40)) });
      for (let i = 0; i < 8; i++) { const x = -0.05 + i * 0.014; mb.push().translate(x, 0.011, 0.036 + ph(i, 1, 5105) * 0.006).rotateY(ph(i, 2, 5105) * 3); mb.box(0, 0, 0, 0.01, 0.004, 0.004, S_CHERRY, { color: 0xff5a3a, bevel: false }); mb.pop(); }
      for (let i = 0; i < 6; i++) { mb.push().translate(-0.035 + i * 0.016, 0.012, 0.045).rotateY(i).rotateX(-0.3); leaf(mb, 0.009, 0.012, S_LEAF, 0xc8ffb8); mb.pop(); }
      mb.push().translate(0.04, 0.0095, 0.058).rotateY(-0.5);
      mb.box(0, 0, 0, 0.11, 0.002, 0.008, 'i5_metal_silver', { bevel: false });
      for (const z of [-0.003, -0.001, 0.001, 0.003]) mb.box(-0.064, 0, z, 0.03, 0.0018, 0.0012, 'i5_metal_silver', { bevel: false });
      mb.pop();
    },
  },

  // ================================================ drinks
  su_canned_coffee: {
    build: (mb) => {
      const r = 0.026, h = 0.118;
      mb.cylinder(0, 0.006, 0, r, h - 0.016, 16, D_COFFEECAN, { fit: true, caps: false });
      mb.cylinder(0, 0, 0, r * 0.86, 0.006, 16, 'i5_metal_silver', { rTop: r });
      mb.cylinder(0, h - 0.01, 0, r, 0.008, 16, 'i5_metal_silver', { rTop: r * 0.84 });
      mb.cylinder(0, h - 0.002, 0, r * 0.86, 0.002, 16, { sides: 'i5_metal_silver', top: T.aluTop }, { fit: true });
      mb.box(0.004, h, 0.006, 0.01, 0.0012, 0.016, 'i5_metal_silver', { color: 0xe0e4e8, bevel: false });
    },
  },
  pl_sports_drink: {
    build: (mb) => {
      const r = 0.031;
      mb.cylinder(0, 0, 0, r, 0.14, 14, S_SPORT, { fit: true });
      band(mb, r, 0.04, 0.06, D_SPORT, 14);
      for (const y of [0.012, 0.024, 0.11, 0.12]) mb.cylinder(0, y, 0, r * 1.01, 0.004, 14, S_SPORT, { color: 0xd8f0ff, caps: false });
      mb.cylinder(0, 0.14, 0, r, 0.03, 14, S_SPORT, { rTop: 0.012 });
      // the push-pull sport cap and its tamper ring
      mb.cylinder(0, 0.168, 0, 0.0145, 0.004, 12, T.plastic, { color: 0xf4f4f0 });
      mb.cylinder(0, 0.172, 0, 0.014, 0.014, 12, T.cap, { color: 0x1a5ab0 });
      mb.cylinder(0, 0.186, 0, 0.007, 0.012, 10, T.plastic, { color: 0xf4f4f0, rTop: 0.005 });
    },
  },
  pl_lemonade: {
    build: (mb) => {
      // a swing-top bottle of cloudy lemonade: porcelain stopper on a wire bail, a paper label
      const r = 0.03;
      mb.cylinder(0, 0, 0, r, 0.12, 14, S_LEMON, { fit: true });
      mb.cylinder(0, 0.12, 0, r, 0.035, 14, S_LEMON, { rTop: 0.013 });
      mb.cylinder(0, 0.155, 0, 0.013, 0.022, 12, T.glass, { color: 0xf4f8e8 });
      mb.cylinder(0, 0.174, 0, 0.0145, 0.005, 12, T.glass, { color: 0xe8ecdc });
      mb.cylinder(0, 0.178, 0, 0.012, 0.01, 12, 'i5_porc_enamel', { rTop: 0.008 });
      mb.cylinder(0, 0.177, 0, 0.0125, 0.002, 12, T.rubber, { color: 0xc83a2a });
      for (const s of [-1, 1]) { tube(mb, [[s * 0.013, 0.16, 0], [s * 0.016, 0.172, 0], [s * 0.009, 0.188, 0]], 0.0011, 4, 'i5_metal_silver'); }
      mb.push().translate(0, 0.045, r + 0.0008); mb.box(0, 0, 0, 0.038, 0.04, 0.001, { all: T.white, south: D_LEMON }, { fit: { south: true }, bevel: false }); mb.pop();
    },
  },
  ht_champagne_split: {
    build: (mb) => {
      const r = 0.032;
      mb.cylinder(0, 0, 0, r, 0.11, 14, S_GREEN_GLASS, { fit: true });
      mb.cylinder(0, -0.0005, 0, r * 0.5, 0.008, 10, S_GREEN_GLASS, { color: 0x6a8a6a });
      mb.cylinder(0, 0.11, 0, r, 0.045, 14, S_GREEN_GLASS, { rTop: 0.013 });
      mb.cylinder(0, 0.155, 0, 0.013, 0.03, 12, S_GREEN_GLASS);
      // the gold foil capsule, the wire cage over the cork
      mb.cylinder(0, 0.14, 0, 0.0142, 0.05, 12, 'i5_brass_gold', { rTop: 0.0132 });
      mb.cylinder(0, 0.19, 0, 0.0132, 0.006, 12, 'i5_brass_gold', { rTop: 0.01 });
      mb.cylinder(0, 0.196, 0, 0.0085, 0.0015, 10, 'i5_metal_silver');
      for (const a of [0, 1, 2, 3]) { const c = Math.cos(a * Math.PI / 2), s = Math.sin(a * Math.PI / 2); tube(mb, [[c * 0.014, 0.172, s * 0.014], [c * 0.0145, 0.186, s * 0.0145], [c * 0.008, 0.197, s * 0.008]], 0.0009, 3, 'i5_metal_silver'); }
      mb.cylinder(0, 0.171, 0, 0.0148, 0.0018, 12, 'i5_metal_silver', { caps: false });
      mb.push().translate(0, 0.06, r + 0.0008); mb.box(0, 0, 0, 0.04, 0.034, 0.001, { all: T.white, south: D_CHAMP }, { fit: { south: true }, bevel: false }); mb.pop();
      mb.cylinder(0, 0.112, 0, r * 0.995, 0.012, 14, 'i5_brass_gold', { caps: false, color: 0xf0d880 });
    },
  },
  hush_tea: {
    build: (mb) => {
      // a white enamel camp mug with a blue rim, lilac tea, a sprig of hush mint in it
      mb.cylinder(0, 0, 0, 0.042, 0.082, 16, S_ENAMEL, { rTop: 0.044 });
      mb.cylinder(0, 0.082, 0, 0.0445, 0.004, 16, S_ENAMEL_RIM, { caps: false });
      mb.cylinder(0, -0.0005, 0, 0.043, 0.003, 16, S_ENAMEL_RIM, { caps: false });
      mb.cylinder(0, 0.074, 0, 0.041, 0.001, 16, S_TEA, { emissive: 0.05 });
      tube(mb, [[0.04, 0.068, 0], [0.066, 0.064, 0], [0.068, 0.03, 0], [0.04, 0.022, 0]], 0.005, 6, S_ENAMEL);
      for (let i = 0; i < 4; i++) { mb.push().translate(-0.01 + i * 0.006, 0.076 + i * 0.012, -0.01).rotateZ(0.3 - i * 0.2).rotateY(i * 1.7); leaf(mb, 0.012, 0.018, S_LEAF, 0xd0ffd0); mb.pop(); }
      tube(mb, [[-0.012, 0.07, -0.01], [0.0, 0.1, -0.012], [0.008, 0.12, -0.01]], 0.0012, 4, S_TWIG);
      mb.sphere(0.008, 0.122, -0.01, 0.004, 6, 4, S_LOZENGE);
    },
  },
  ml_milkshake: {
    build: (mb) => {
      // a waxed paper cup with pink stripes, a clear dome, whipped cream, a cherry, a striped straw
      mb.cylinder(0, 0, 0, 0.034, 0.13, 14, 'i5_label_fries', { rTop: 0.044, color: 0xf8b8d0, fit: true });
      mb.cylinder(0, 0.13, 0, 0.046, 0.005, 14, T.plastic, { color: 0xfafafa });
      blob(mb, [0, 0.135, 0], [0.04, 0.028, 0.04], 12, 6, 'i5_foam_whip', { v1: 0.5, disp: (d) => 1 + 0.08 * Math.sin(Math.atan2(d[2], d[0]) * 6 + d[1] * 60) });
      mb.sphere(0.006, 0.168, 0.004, 0.008, 8, 5, S_CHERRY);
      tube(mb, [[0.006, 0.175, 0.004], [0.01, 0.186, 0.0], [0.016, 0.19, -0.002]], 0.0008, 3, S_TWIG);
      mb.sphere(0, 0.135, 0, 0.046, 14, 6, T.glass, { sy: 0.85, color: 0xf6fbff });
      mb.push().translate(-0.016, 0.07, 0.006).rotateZ(0.18); mb.cylinder(0, 0, 0, 0.0035, 0.17, 6, 'i5_grip_red', { color: 0xffffff }); mb.pop();
    },
  },
  pk_cola_glass: {
    build: (mb) => {
      // a contour bottle: the waist, the shoulder, the painted band, a red crown cap
      const prof: [number, number][] = [[0, 0.028], [0.02, 0.03], [0.05, 0.025], [0.075, 0.031], [0.1, 0.029], [0.125, 0.018], [0.15, 0.0125], [0.175, 0.0115]];
      for (let i = 0; i < prof.length - 1; i++) mb.cylinder(0, prof[i][0], 0, prof[i][1], prof[i + 1][0] - prof[i][0], 14, S_COLA, { rTop: prof[i + 1][1] });
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; mb.box(Math.cos(a) * 0.0292, 0.06, Math.sin(a) * 0.0292, 0.0022, 0.05, 0.0022, S_COLA, { color: 0xd8c0b0, bevel: false }); }
      band(mb, 0.031, 0.072, 0.012, D_COLA, 14);
      mb.cylinder(0, 0.175, 0, 0.0128, 0.004, 12, S_COLA);
      crown(mb, 0.179, 0.0135, 0xd82a22);
    },
  },

  // ================================================ medical
  burn_gel: {
    build: (mb) => {
      // a squeeze tube lying on its side, crimped tail, flip cap, a dab of gel out of the nozzle
      mb.push().rotateZ(Math.PI / 2).translate(0.016, 0, 0);
      mb.cylinder(0, -0.05, 0, 0.016, 0.07, 12, D_TUBE, { fit: true, rTop: 0.016 });
      mb.cylinder(0, 0.02, 0, 0.016, 0.008, 12, T.plastic, { color: 0x2aa898, rTop: 0.007 });
      mb.cylinder(0, 0.028, 0, 0.0085, 0.018, 12, T.cap, { color: 0xf4f4f0 });
      mb.pop();
      mb.box(0.072, 0.014, 0, 0.012, 0.002, 0.03, D_TUBE, { color: 0xd8e8e8 });
      for (let i = 0; i < 5; i++) mb.box(0.074, 0.0155, -0.012 + i * 0.006, 0.006, 0.0006, 0.0012, T.plastic, { color: 0x9aa8a8, bevel: false });
      blob(mb, [-0.07, 0.004, 0.008], [0.009, 0.004, 0.007], 8, 4, S_GEL, { v1: 0.5 });
    },
  },
  butterfly_strips: {
    build: (mb) => {
      // a paper sachet, torn open; three closures laid out beside it, the narrow bridge in the middle of each
      mb.box(-0.03, 0, 0, 0.05, 0.004, 0.07, { all: T.card, top: D_STRIPS }, { color: 0xf4f0ea, fit: { top: true } });
      mb.box(-0.03, 0.004, -0.033, 0.05, 0.002, 0.006, T.card, { color: 0xe8e2d4, bevel: false });
      for (let i = 0; i < 3; i++) {
        const z = -0.024 + i * 0.024;
        mb.push().translate(0.03, 0, z).rotateY(0.12 * (i - 1));
        for (const s of [-1, 1]) mb.box(s * 0.013, 0, 0, 0.018, 0.0008, 0.012, T.card, { color: 0xe8d8c0, bevel: false });
        mb.box(0, 0, 0, 0.01, 0.0009, 0.004, T.card, { color: 0xfafaf8, bevel: false });
        mb.pop();
      }
    },
  },
  hemostatic_gauze: {
    build: (mb) => {
      // a vacuum-packed olive pouch, the gauze's folds pressed through the foil, a tear notch and a red tab
      mb.box(0, 0, 0, 0.085, 0.012, 0.11, { all: S_FOIL_OLIVE, top: D_HEMO }, { fit: { top: true } });
      mb.box(0, 0.002, -0.058, 0.088, 0.006, 0.008, S_FOIL_OLIVE, { color: 0x7a8a5a });
      mb.box(0, 0.002, 0.058, 0.088, 0.006, 0.008, S_FOIL_OLIVE, { color: 0x7a8a5a });
      for (let i = 0; i < 4; i++) mb.box(0, 0.012, -0.036 + i * 0.024, 0.07, 0.0016, 0.004, S_FOIL_OLIVE, { color: 0x8a9a6a, bevel: false });
      mb.box(0.036, 0.004, -0.063, 0.012, 0.002, 0.008, T.plastic, { color: 0xc8221e });
    },
  },
  elastic_wrap: {
    build: (mb) => {
      // a roll of tan elastic bandage with its tail unrolled across the floor and two butterfly clips
      mb.push().rotateX(Math.PI / 2).translate(0, -0.035, -0.035);
      mb.cylinder(0, -0.0, 0, 0.035, 0.075, 16, S_ELASTIC, { fit: false, caps: false });
      mb.cylinder(0, -0.0002, 0, 0.012, 0.0754, 10, T.card, { color: 0xb8a888 });
      for (const y of [0.0002, 0.0748]) mb.cylinder(0, y, 0, 0.035, 0.0004, 16, S_ELASTIC, { color: 0xe8d0b0 });
      mb.pop();
      mb.box(0, 0, 0.07, 0.075, 0.0024, 0.07, S_ELASTIC, { bevel: false });
      for (const x of [-0.02, 0.02]) {
        mb.push().translate(x, 0.0024, 0.108);
        mb.box(0, 0, 0, 0.012, 0.0012, 0.008, 'i5_metal_silver', { bevel: false });
        for (const s of [-1, 1]) mb.box(s * 0.004, 0, 0.006, 0.0016, 0.0016, 0.006, 'i5_metal_silver', { bevel: false });
        mb.pop();
      }
    },
  },
  smelling_salts: {
    build: (mb) => {
      // a faceted crystal flask of salts, a knurled brass cap, a paper tag on a thread
      mb.cylinder(0, 0, 0, 0.019, 0.05, 8, S_CRYSTAL, { color: 0xe8f4f0 });
      mb.cylinder(0, 0.003, 0, 0.016, 0.03, 8, S_CRYSTAL, { color: 0xffffff });
      mb.cylinder(0, 0.05, 0, 0.019, 0.01, 8, S_CRYSTAL, { rTop: 0.01, color: 0xe8f4f0 });
      mb.cylinder(0, 0.06, 0, 0.011, 0.016, 12, 'i5_brass_gold');
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; mb.box(Math.cos(a) * 0.0112, 0.062, Math.sin(a) * 0.0112, 0.0012, 0.012, 0.0012, 'i5_brass_gold', { color: 0xa88a40, bevel: false }); }
      tube(mb, [[0.008, 0.07, 0], [0.024, 0.06, 0.01], [0.03, 0.03, 0.022]], 0.0006, 3, T.cloth);
      mb.push().translate(0.032, 0.022, 0.024).rotateY(0.6).rotateX(-0.25); mb.box(0, 0, 0, 0.018, 0.012, 0.001, { all: T.card, south: D_SALTS }, { fit: { south: true }, bevel: false }); mb.pop();
    },
  },
  cough_syrup: {
    build: (mb) => {
      const r = 0.027;
      mb.cylinder(0, 0, 0, r, 0.09, 14, S_AMBER, { fit: true });
      band(mb, r, 0.022, 0.048, D_COUGH, 14);
      mb.cylinder(0, 0.09, 0, r, 0.016, 14, S_AMBER, { rTop: 0.013 });
      mb.cylinder(0, 0.106, 0, 0.014, 0.016, 12, T.cap, { color: 0xf4f4f0 });
      // the dosing cup over the cap: clear, ribbed with graduations
      mb.cylinder(0, 0.11, 0, 0.019, 0.026, 12, T.glass, { color: 0xf4faff, rTop: 0.021 });
      for (let k = 0; k < 4; k++) mb.box(0.0192, 0.116 + k * 0.005, 0, 0.0012, 0.0008, 0.008, T.black, { color: 0x3a6ab0, bevel: false });
    },
  },
  iron_tonic: {
    build: (mb) => {
      // a ruby pharmacy bottle, square-shouldered, a cork under red sealing wax, an engraved label
      mb.box(0, 0, 0, 0.048, 0.115, 0.032, S_RUBY);
      mb.box(0, 0.115, 0, 0.044, 0.008, 0.028, S_RUBY, { color: 0xb86070 });
      mb.cylinder(0, 0.123, 0, 0.011, 0.022, 10, S_RUBY);
      mb.cylinder(0, 0.145, 0, 0.0125, 0.005, 10, S_RUBY);
      mb.cylinder(0, 0.148, 0, 0.0095, 0.008, 10, 'i5_wood_twig', { color: 0xc8a070 });
      blob(mb, [0, 0.152, 0], [0.014, 0.008, 0.014], 10, 5, 'i5_velvet_red', { v1: 0.55 });
      mb.box(0, 0.144, 0.0128, 0.006, 0.012, 0.002, 'i5_velvet_red', { bevel: false });
      mb.push().translate(0, 0.03, 0.0165); mb.box(0, 0, 0, 0.04, 0.056, 0.001, { all: T.white, south: D_TONIC }, { fit: { south: true }, bevel: false }); mb.pop();
    },
  },
  cold_pack: {
    build: (mb) => {
      // a pillow of white plastic with the inner pouch's outline showing through, sealed ends
      mb.box(0, 0, 0, 0.11, 0.02, 0.15, { all: T.plastic, top: D_COLD }, { color: 0xf8fafc, fit: { top: true } });
      blob(mb, [0, 0.014, 0.012], [0.04, 0.008, 0.05], 10, 5, T.plastic, { v1: 0.5 });
      for (const z of [-0.077, 0.077]) { mb.box(0, 0.004, z, 0.112, 0.006, 0.012, T.plastic, { color: 0xe8ecf0 }); for (let i = 0; i < 12; i++) mb.box(-0.05 + i * 0.009, 0.0075, z, 0.0012, 0.0008, 0.01, T.plastic, { color: 0xc8d0d8, bevel: false }); }
    },
  },
  hush_lozenges: {
    build: (mb) => {
      // a round hinged tin, lid ajar on its hinge, lilac lozenges in waxed paper inside
      const r = 0.032;
      mb.cylinder(0, 0, 0, r, 0.014, 16, 'i5_metal_silver', { color: 0xd8dce0 });
      mb.cylinder(0, 0.0135, 0, r * 0.93, 0.0008, 16, T.card, { color: 0xf0ead8 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 6) * Math.PI * 2, rr = i === 6 ? 0 : 0.017;
        mb.push().translate(Math.cos(a) * rr, 0.014, Math.sin(a) * rr).rotateY(i);
        mb.sphere(0, 0.0025, 0, 0.0075, 10, 5, S_LOZENGE, { sy: 0.45 });
        mb.pop();
      }
      mb.push().translate(0, 0.014, -r).rotateX(-1.25).translate(0, 0, r);
      mb.cylinder(0, 0, 0, r * 1.03, 0.008, 16, { sides: 'i5_metal_silver', top: D_LOZ, bottom: 'i5_metal_silver' }, { fit: true, color: 0xffffff });
      mb.pop();
      mb.cylinder(0, 0.0105, -r - 0.002, 0.0028, 0.012, 8, 'i5_metal_silver', { color: 0xb8bcc0 });
    },
  },

  // ================================================ tools
  hand_drill: {
    build: (mb) => {
      // an eggbeater drill lying down: a wooden handle, the cast frame, the big crank wheel and its pinion, the chuck and a bit
      mb.push().rotateZ(Math.PI / 2).translate(0.03, 0, 0);
      mb.cylinder(0, 0.14, 0, 0.016, 0.075, 10, T.wood, { color: 0xc8884a, rTop: 0.013 });
      mb.cylinder(0, 0.215, 0, 0.014, 0.008, 10, 'i5_metal_red');
      mb.box(0, 0.03, 0, 0.012, 0.11, 0.01, 'i5_metal_red');
      mb.cylinder(0, 0.0, 0, 0.012, 0.03, 10, 'i5_metal_silver', { rTop: 0.009 });
      for (let k = 0; k < 3; k++) mb.box(0, 0.005 + k * 0.008, 0.0122, 0.003, 0.004, 0.001, 'i5_metal_knurl', { bevel: false });
      mb.cylinder(0, -0.05, 0, 0.0028, 0.05, 6, 'i5_metal_thread', { color: 0xd8dce0 });
      mb.pop();
      // the crank wheel standing on its edge, spokes and teeth, the crank arm and knob
      mb.push().translate(-0.04, 0.03, 0.03).rotateX(Math.PI / 2);
      mb.cylinder(0, -0.003, 0, 0.042, 0.006, 22, 'i5_metal_red', { caps: true });
      for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; mb.box(Math.cos(a) * 0.043, -0.003, Math.sin(a) * 0.043, 0.003, 0.006, 0.003, 'i5_metal_silver', { bevel: false }); }
      mb.cylinder(0, 0.003, 0, 0.008, 0.006, 10, 'i5_metal_silver');
      mb.pop();
      mb.box(-0.04, 0.03, 0.04, 0.003, 0.004, 0.034, 'i5_metal_red');
      mb.cylinder(-0.04, 0.03, 0.057, 0.006, 0.025, 8, T.wood, { color: 0xc8884a });
    },
  },
  tin_snips: {
    build: (mb) => {
      // aviation snips: short hooked jaws, a pivot bolt and nut, red dipped handles bowed apart, the return spring
      mb.push().rotateY(0.2);
      for (const s of [-1, 1]) {
        mb.push().rotateY(s * 0.09);
        mb.box(0.06, 0.006, 0, 0.05, 0.005, 0.012, 'i5_metal_silver');
        mb.box(0.088, 0.006, s * 0.002, 0.012, 0.005, 0.008, 'i5_metal_silver', { color: 0xe0e4e8 });
        tube(mb, [[0.035, 0.008, 0], [0.0, 0.008, s * 0.01], [-0.06, 0.008, s * 0.024], [-0.1, 0.008, s * 0.03]], 0.0065, 7, S_DIP_RED);
        mb.pop();
      }
      mb.cylinder(0.04, 0.002, 0, 0.007, 0.016, 8, 'i5_metal_silver', { color: 0xb8bcc0 });
      hex(mb, 0.016, 0.006, 0.003);
      tube(mb, [[0.02, 0.008, -0.006], [0.012, 0.012, 0], [0.02, 0.008, 0.006]], 0.0014, 4, 'i5_metal_silver');
      mb.pop();
    },
  },
  pipe_wrench: {
    build: (mb) => {
      // a Stillson wrench: the red I-beam handle, the hook jaw on its threaded shank, the knurled nut, the heel jaw
      mb.box(-0.06, 0.006, 0, 0.2, 0.012, 0.018, 'i5_metal_red');
      mb.box(-0.06, 0.006, 0, 0.2, 0.004, 0.026, 'i5_metal_red', { color: 0xa8241e });
      mb.cylinder(-0.155, 0.0, 0, 0.007, 0.012, 8, 'i5_metal_red');
      mb.box(0.06, 0.008, 0, 0.05, 0.016, 0.03, 'i5_metal_red');
      mb.box(0.1, 0.012, 0.0, 0.03, 0.024, 0.018, 'i5_metal_silver', { color: 0xa8acb0 });
      for (let i = 0; i < 6; i++) mb.box(0.088 + i * 0.004, 0.012, 0.0095, 0.0015, 0.024, 0.0015, T.black, { color: 0x3a3e42, bevel: false });
      mb.box(0.072, 0.03, 0, 0.012, 0.04, 0.012, 'i5_metal_thread', { color: 0xd0d4d8 });
      mb.box(0.104, 0.05, 0, 0.05, 0.018, 0.02, 'i5_metal_silver', { color: 0xa8acb0 });
      for (let i = 0; i < 6; i++) mb.box(0.09 + i * 0.004, 0.044, 0.0105, 0.0015, 0.012, 0.0015, T.black, { color: 0x3a3e42, bevel: false });
      mb.push().translate(0.072, 0.024, 0).rotateZ(Math.PI / 2); mb.cylinder(0, -0.012, 0, 0.012, 0.024, 12, 'i5_metal_knurl'); mb.pop();
    },
  },
  glass_cutter: {
    build: (mb) => {
      // a chrome cutter: the notched head with its little wheel, a thin neck, a black handle ending in a steel ball
      rodX(mb, -0.08, 0.03, 0.007, 0.0065, 0.0075, 10, S_DIP_BLACK);
      mb.sphere(-0.084, 0.007, 0, 0.008, 10, 6, 'i5_metal_silver');
      rodX(mb, 0.03, 0.06, 0.007, 0.0035, 0.0035, 8, 'i5_metal_silver');
      mb.box(0.07, 0.007, 0, 0.022, 0.012, 0.006, 'i5_metal_silver', { color: 0xe0e4e8 });
      for (const z of [-1, 1]) mb.box(0.074, 0.003, z * 0.004, 0.006, 0.005, 0.002, T.black, { color: 0x2a2a2e, bevel: false });
      mb.push().translate(0.082, 0.007, 0).rotateX(Math.PI / 2); mb.cylinder(0, -0.0012, 0, 0.0045, 0.0024, 10, 'i5_metal_silver', { color: 0xffffff }); mb.pop();
      mb.box(-0.02, 0.0145, 0, 0.02, 0.0008, 0.004, T.black, { color: 0xd8b048, bevel: false });
    },
  },
  hacksaw: {
    build: (mb) => {
      // a tubular steel frame, the pistol grip, the blade with its teeth, a wing nut at the front
      const H = 0.006;
      tube(mb, [[-0.12, H, -0.004], [-0.12, H, -0.07], [0.15, H, -0.07], [0.15, H, -0.004]], 0.006, 7, 'i5_metal_silver');
      mb.box(0.015, H, -0.002, 0.27, 0.0025, 0.012, 'i5_metal_silver', { color: 0xe8ecf0 });
      for (let i = 0; i < 44; i++) mb.box(-0.12 + i * 0.006, H, 0.0045, 0.003, 0.0025, 0.0026, 'i5_metal_silver', { color: 0xb8bcc0, bevel: false });
      mb.push().translate(-0.12, H, -0.012).rotateY(-0.35);
      mb.box(-0.03, 0, 0.02, 0.026, 0.016, 0.072, S_DIP_BLACK);
      mb.pop();
      mb.box(-0.12, H, -0.002, 0.014, 0.012, 0.014, S_DIP_BLACK);
      mb.box(0.158, H + 0.004, -0.004, 0.006, 0.012, 0.022, 'i5_metal_silver', { color: 0xc8ccd0 });
      for (const s of [-1, 1]) mb.box(0.165, H + 0.004, -0.004 + s * 0.012, 0.004, 0.01, 0.01, 'i5_metal_silver', { color: 0xd8dce0 });
    },
  },
  spirit_level: {
    build: (mb) => {
      // a yellow aluminium box-section level: three vials in milled windows, rubber end caps
      mb.box(0, 0, 0, 0.4, 0.05, 0.026, S_ALU);
      mb.box(0, 0.0, 0, 0.4, 0.006, 0.028, S_ALU, { color: 0xc8a828 });
      mb.box(0, 0.044, 0, 0.4, 0.006, 0.028, S_ALU, { color: 0xc8a828 });
      for (const x of [-0.204, 0.204]) mb.box(x, -0.001, 0, 0.012, 0.052, 0.03, T.rubber, { color: 0x2a2a2a });
      mb.box(0, 0.017, 0.0132, 0.07, 0.022, 0.001, T.black, { color: 0x2a2a2e, bevel: false });
      mb.push().translate(0, 0.028, 0.0135); rodX(mb, -0.026, 0.026, 0, 0.0055, 0.0055, 8, S_VIAL, { emissive: 0.2 }); mb.pop();
      mb.box(0, 0.05, 0, 0.06, 0.001, 0.018, T.black, { color: 0x2a2a2e, bevel: false });
      mb.push().translate(0, 0.05, 0); rodX(mb, -0.022, 0.022, 0.0, 0.005, 0.005, 8, S_VIAL, { emissive: 0.2 }); mb.pop();
      mb.push().translate(-0.15, 0.025, 0.0135).rotateZ(Math.PI / 2); rodX(mb, -0.012, 0.012, 0, 0.0055, 0.0055, 8, S_VIAL, { emissive: 0.2 }); mb.pop();
      mb.cylinder(-0.15, 0.025, 0.013, 0.012, 0.001, 12, T.black, { color: 0x2a2a2e });
    },
  },
  signal_lantern: {
    build: (mb) => {
      // a station signal lamp: blackened tin body, a red bullseye and a green one, a vented dome, a wire bail
      const r = 0.06;
      mb.cylinder(0, 0, 0, r + 0.004, 0.012, 14, S_TIN_BLACK);
      mb.cylinder(0, 0.012, 0, r, 0.15, 14, S_TIN_BLACK);
      mb.cylinder(0, 0.162, 0, r + 0.004, 0.008, 14, S_TIN_BLACK, { color: 0x6a6e70 });
      mb.cylinder(0, 0.17, 0, r * 0.9, 0.035, 14, S_TIN_BLACK, { rTop: 0.024 });
      mb.cylinder(0, 0.205, 0, 0.026, 0.016, 10, S_TIN_BLACK);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; mb.box(Math.cos(a) * 0.0262, 0.209, Math.sin(a) * 0.0262, 0.006, 0.006, 0.006, T.black, { color: 0x0a0a0a, bevel: false }); }
      mb.cylinder(0, 0.221, 0, 0.03, 0.004, 12, S_TIN_BLACK, { color: 0x5a5e60 });
      tube(mb, [[-0.058, 0.17, 0], [-0.05, 0.25, 0], [0, 0.275, 0], [0.05, 0.25, 0], [0.058, 0.17, 0]], 0.0028, 5, 'i5_metal_silver');
      for (const [a, lens] of [[0, D_SIGNAL_R], [Math.PI / 2, D_SIGNAL_G]] as [number, string][]) {
        mb.push().rotateY(a).translate(0, 0.09, r);
                mb.push().rotateX(Math.PI / 2); mb.cylinder(0, 0, 0, 0.033, 0.018, 16, S_TIN_BLACK, { color: 0x5a5e60 }); mb.cylinder(0, 0.018, 0, 0.028, 0.002, 16, { sides: T.glass, top: lens }, { fit: true, emissive: 0.9 }); mb.pop();
        mb.pop();
      }
      mb.box(-0.062, 0.05, 0, 0.004, 0.06, 0.02, S_TIN_BLACK, { color: 0x6a6e70 });
    },
    poi: [{ at: [0, 0.09, 0.06], label: 'LENS', note: 'Red for stop, green for go, on a turret with a thumb catch. The battery under the dome still has some of the night in it.' }],
  },
  jumper_cables: {
    build: (mb) => {
      // a red and a black lead coiled together, the four copper-jawed clamps on top
      coil(mb, 0, 0, 0.085, 2.2, 0.007, S_CABLE_R, 0.007, 0.012);
      coil(mb, 0.004, 0.006, 0.072, 2.0, 0.007, S_CABLE_B, 0.009, 0.012);
      const clamp = (x: number, z: number, a: number, grip: string) => {
        mb.push().translate(x, 0.04, z).rotateY(a);
        for (const s of [-1, 1]) { mb.push().rotateZ(s * 0.08); mb.box(0, s * 0.004, 0, 0.09, 0.006, 0.018, grip); mb.box(0.052, s * 0.004, 0, 0.026, 0.004, 0.016, 'i5_copper'); for (let i = 0; i < 4; i++) mb.box(0.045 + i * 0.006, s * 0.001, 0, 0.002, 0.004, 0.016, 'i5_copper', { color: 0xa85a2a, bevel: false }); mb.pop(); }
        mb.cylinder(0.02, -0.01, 0, 0.004, 0.02, 8, 'i5_metal_silver');
        mb.pop();
      };
      clamp(-0.02, -0.03, 0.4, S_DIP_RED); clamp(0.03, 0.02, -2.3, S_DIP_BLACK);
    },
  },

  // ================================================ materials
  spark_plug: {
    build: (mb) => {
      // lying down: the white ceramic insulator with its ribs, the steel hex, the thread, the bent ground electrode
      mb.push().rotateZ(Math.PI / 2).translate(0.011, 0.02, 0);
      mb.cylinder(0, -0.06, 0, 0.0035, 0.008, 8, 'i5_metal_silver');
      mb.cylinder(0, -0.052, 0, 0.007, 0.006, 10, 'i5_ceramic_plug');
      for (let i = 0; i < 5; i++) mb.cylinder(0, -0.046 + i * 0.006, 0, 0.0085, 0.004, 12, 'i5_ceramic_plug', { rTop: 0.0075 });
      mb.cylinder(0, -0.016, 0, 0.009, 0.006, 12, 'i5_ceramic_plug');
      hex(mb, -0.01, 0.0118, 0.012);
      mb.cylinder(0, 0.002, 0, 0.0095, 0.002, 12, 'i5_metal_silver', { color: 0xa8acb0 });
      mb.cylinder(0, 0.004, 0, 0.0072, 0.02, 10, 'i5_metal_thread');
      mb.cylinder(0, 0.024, 0, 0.0016, 0.004, 6, 'i5_metal_silver');
      mb.box(0.0045, 0.026, 0, 0.0018, 0.006, 0.003, 'i5_metal_silver', { color: 0x8a8e92 });
      mb.box(0.0018, 0.0305, 0, 0.0055, 0.0018, 0.003, 'i5_metal_silver', { color: 0x8a8e92 });
      mb.pop();
      mb.box(0.03, 0, 0.03, 0.03, 0.012, 0.02, { all: T.card, top: D_PLUGBOX }, { color: 0xc8221e, fit: { top: true } });
    },
  },
  copper_pipe: {
    build: (mb) => {
      // a cut length of copper with a soldered elbow and a stub coming off it, the flux line silver at the joint
      rodX(mb, -0.14, 0.06, 0.011, 0.011, 0.011, 12, 'i5_copper', { cz: 0 });
      mb.push().translate(0.06, 0.011, 0).rotateZ(Math.PI / 2); mb.cylinder(0, -0.016, 0, 0.013, 0.02, 12, 'i5_copper', { color: 0xe0a070 }); mb.pop();
      blob(mb, [0.075, 0.011, 0.012], [0.014, 0.013, 0.016], 10, 6, 'i5_copper', {});
      rodZ(mb, 0.016, 0.07, 0.011, 0.011, 0.011, 12, 'i5_copper', { cx: 0.075 });
      for (const [x, z, ax] of [[0.058, 0, 'x'], [0.075, 0.018, 'z']] as [number, number, string][]) {
        if (ax === 'x') { mb.push().translate(x, 0.011, z).rotateZ(Math.PI / 2); mb.cylinder(0, -0.001, 0, 0.0136, 0.002, 12, 'i5_metal_solder'); mb.pop(); }
        else { mb.push().translate(x, 0.011, z).rotateX(Math.PI / 2); mb.cylinder(0, -0.001, 0, 0.0136, 0.002, 12, 'i5_metal_solder'); mb.pop(); }
      }
      mb.push().translate(-0.14, 0.011, 0).rotateZ(Math.PI / 2); mb.cylinder(0, -0.0005, 0, 0.0085, 0.001, 12, T.black, { color: 0x3a2014 }); mb.pop();
    },
  },
  solder_spool: {
    build: (mb) => {
      // a red plastic reel on its side, silver wire wound on, a free end curling off
      mb.cylinder(0, 0, 0, 0.032, 0.004, 18, T.plastic, { color: 0xc8302a });
      mb.cylinder(0, 0.004, 0, 0.026, 0.026, 18, 'i5_metal_solder');
      for (let k = 0; k < 6; k++) mb.cylinder(0, 0.0055 + k * 0.0042, 0, 0.0262, 0.0016, 18, 'i5_metal_solder', { color: 0xe0e4e8, caps: false });
      mb.cylinder(0, 0.03, 0, 0.032, 0.004, 18, T.plastic, { color: 0xc8302a });
      mb.cylinder(0, 0.034, 0, 0.008, 0.0008, 12, T.black, { color: 0x1a1a1a });
      tube(mb, [[0.026, 0.02, 0], [0.04, 0.016, 0.012], [0.05, 0.004, 0.03], [0.07, 0.002, 0.034]], 0.0011, 4, 'i5_metal_solder');
    },
  },
  rubber_hose: {
    build: (mb) => {
      // a coil of green rubber hose, its end on a brass barb under a worm-drive clamp
      coil(mb, 0, 0, 0.09, 2.4, 0.009, S_HOSE, 0.009, 0.016);
      mb.push().translate(0.09, 0.009, 0).rotateX(Math.PI / 2);
      mb.cylinder(0, 0.0, 0, 0.011, 0.012, 12, 'i5_metal_silver', { color: 0xd8dce0 });
      mb.cylinder(0, 0.012, 0, 0.008, 0.025, 10, 'i5_brass_gold');
      for (let k = 0; k < 3; k++) mb.cylinder(0, 0.016 + k * 0.006, 0, 0.0092, 0.003, 10, 'i5_brass_gold', { rTop: 0.008 });
      mb.pop();
      mb.box(0.1, 0.02, 0.005, 0.006, 0.008, 0.008, 'i5_metal_silver');
    },
  },
  epoxy_tin: {
    build: (mb) => {
      // a two-part epoxy syringe: twin barrels (amber resin, white hardener), the yoked plunger, the cap
      for (const [z, c] of [[-0.009, 0xe8a83a], [0.009, 0xf4f0ea]] as [number, number][]) {
        rodX(mb, -0.05, 0.05, 0.009, 0.008, 0.008, 10, T.glass, { cz: z, color: 0xf4faff });
        rodX(mb, -0.035, 0.045, 0.009, 0.0065, 0.0065, 8, z < 0 ? S_RESIN : 'i5_foam_whip', { cz: z, color: c });
      }
      mb.box(-0.05, 0.009, 0, 0.004, 0.02, 0.042, T.plastic, { color: 0x2a2a30 });
      for (const z of [-0.009, 0.009]) rodX(mb, -0.08, -0.05, 0.009, 0.003, 0.003, 6, T.plastic, { cz: z, color: 0x2a2a30 });
      mb.box(-0.082, 0.009, 0, 0.004, 0.018, 0.034, T.plastic, { color: 0x2a2a30 });
      mb.box(0.055, 0.009, 0, 0.012, 0.016, 0.03, T.plastic, { color: 0x2a2a30 });
      rodX(mb, 0.061, 0.08, 0.009, 0.006, 0.003, 8, T.plastic, { color: 0xd8282a });
      mb.box(0, 0.0175, 0, 0.05, 0.0006, 0.032, D_EPOXY, { bevel: false });
    },
  },
  brass_fittings: {
    build: (mb) => {
      // a handful on a card: an elbow, a tee, a union nut, a small ball valve with its red lever
      mb.box(0, 0, 0, 0.12, 0.002, 0.08, T.card, { color: 0xd8c8a8, bevel: false });
      mb.push().translate(-0.035, 0.002, -0.015);
      rodX(mb, -0.012, 0.008, 0.009, 0.008, 0.008, 10, 'i5_brass_gold'); rodZ(mb, -0.012, 0.008, 0.009, 0.008, 0.008, 10, 'i5_brass_gold', { cx: 0.008 }); mb.sphere(0.008, 0.009, 0, 0.0088, 8, 5, 'i5_brass_gold');
      mb.pop();
      mb.push().translate(0.02, 0.002, -0.02);
      rodX(mb, -0.018, 0.018, 0.009, 0.0085, 0.0085, 10, 'i5_brass_gold'); rodZ(mb, 0, 0.016, 0.009, 0.0085, 0.0085, 10, 'i5_brass_gold');
      for (const x of [-0.018, 0.018]) { mb.push().translate(x, 0.009, 0).rotateZ(Math.PI / 2); mb.cylinder(0, -0.002, 0, 0.0095, 0.004, 6, 'i5_brass_gold', { color: 0xd8b860 }); mb.pop(); }
      mb.pop();
      mb.push().translate(-0.03, 0.002, 0.022); hex(mb, 0, 0.011, 0.008, 'i5_brass_gold'); mb.cylinder(0, 0.0001, 0, 0.007, 0.0082, 10, T.black, { color: 0x3a2a10 }); mb.pop();
      mb.push().translate(0.025, 0.002, 0.022);
      rodX(mb, -0.02, 0.02, 0.009, 0.0075, 0.0075, 10, 'i5_brass_gold'); mb.sphere(0, 0.009, 0, 0.011, 10, 6, 'i5_brass_gold');
      mb.cylinder(0, 0.018, 0, 0.0025, 0.006, 6, 'i5_metal_silver'); mb.box(0.012, 0.025, 0, 0.03, 0.003, 0.008, 'i5_metal_red');
      mb.pop();
    },
  },
  ht_stair_rod: {
    build: (mb) => {
      // a brass carpet rod with acorn finials and the two eyes it sat in on the Halcyon's stairs
      rodX(mb, -0.3, 0.3, 0.008, 0.0065, 0.0065, 10, 'i5_brass_gold');
      for (const s of [-1, 1]) {
        mb.push().translate(s * 0.31, 0.008, 0).rotateZ(s * -Math.PI / 2);
        mb.cylinder(0, -0.006, 0, 0.0085, 0.006, 10, 'i5_brass_gold', { color: 0xc8a040 });
        mb.sphere(0, 0.008, 0, 0.009, 10, 6, 'i5_brass_gold', { sy: 1.4 });
        mb.cylinder(0, 0.02, 0, 0.002, 0.006, 6, 'i5_brass_gold');
        mb.pop();
      }
      for (const x of [-0.24, 0.24]) { mb.box(x, 0, -0.008, 0.012, 0.02, 0.004, 'i5_brass_gold', { color: 0xb89038 }); mb.push().translate(x, 0.008, 0).rotateZ(Math.PI / 2); mb.cylinder(0, -0.006, 0, 0.0095, 0.012, 10, 'i5_brass_gold', { color: 0xb89038, caps: false }); mb.pop(); }
    },
  },
  pool_tiles: {
    build: (mb) => {
      // six glazed tiles taped in a stack, a seventh loose and chipped at a corner
      for (let i = 0; i < 6; i++) mb.box(0.0, i * 0.0068, 0, 0.1, 0.006, 0.1, { all: T.card, top: S_TILE }, { color: 0xd8d0c0, fit: { top: true } });
      for (const x of [-0.03, 0.03]) mb.box(x, -0.001, 0, 0.018, 0.043, 0.102, T.card, { color: 0xc8b888, bevel: false });
      mb.push().translate(0.085, 0, 0.06).rotateY(0.5);
      mb.box(0, 0, 0, 0.1, 0.006, 0.1, { all: T.card, top: S_TILE }, { color: 0xd8d0c0, fit: { top: true } });
      mb.box(0.046, 0.0055, 0.046, 0.012, 0.002, 0.012, T.card, { color: 0xe8e0d0, bevel: false });
      mb.pop();
    },
  },

  // ================================================ valuables
  ht_fountain_pen: {
    build: (mb) => {
      // the barrel and its gold bands, the gold nib with its breather hole, the cap beside it with the clip
      rodX(mb, -0.07, 0.04, 0.0065, 0.0058, 0.0065, 12, S_LACQUER);
      mb.sphere(-0.07, 0.0065, 0, 0.0058, 10, 6, S_LACQUER);
      rodX(mb, 0.04, 0.052, 0.0065, 0.0055, 0.006, 12, S_BAKELITE);
      mb.push().translate(0.052, 0.0065, 0);
      mb.push().rotateZ(-Math.PI / 2); mb.cylinder(0, 0, 0, 0.0052, 0.022, 3, 'i5_brass_gold', { rTop: 0.0004 }); mb.pop();
      mb.box(0.008, 0.002, 0, 0.0016, 0.0008, 0.0016, T.black, { color: 0x101010, bevel: false });
      mb.pop();
      for (const x of [-0.05, 0.036]) { mb.push().translate(x, 0.0065, 0).rotateZ(Math.PI / 2); mb.cylinder(0, -0.0012, 0, 0.0068, 0.0024, 12, 'i5_brass_gold'); mb.pop(); }
      mb.push().translate(-0.005, 0.0075, 0.026).rotateY(0.2);
      rodX(mb, -0.035, 0.035, 0, 0.0072, 0.0072, 12, S_LACQUER);
      mb.sphere(-0.035, 0, 0, 0.0072, 10, 6, S_LACQUER);
      mb.push().translate(0.035, 0, 0).rotateZ(Math.PI / 2); mb.cylinder(0, -0.003, 0, 0.0076, 0.004, 12, 'i5_brass_gold'); mb.pop();
      mb.box(-0.008, 0.0078, 0, 0.044, 0.0016, 0.004, 'i5_brass_gold');
      mb.sphere(0.014, 0.0072, 0, 0.0024, 6, 4, 'i5_brass_gold');
      mb.pop();
    },
    poi: [{ at: [0.06, 0.007, 0], label: 'NIB', note: 'Fourteen-carat gold, a little bent from somebody pressing hard. It writes the hotel\'s name by itself if you let it.' }],
  },
  ht_cufflinks: {
    build: (mb) => {
      // a small hinged box lined with red velvet, two oval gold links with onyx faces in their slots
      mb.box(0, 0, 0, 0.06, 0.022, 0.05, T.leather, { color: 0x2a1a14 });
      mb.box(0, 0.0215, 0, 0.054, 0.001, 0.044, S_VELVET, { bevel: false });
      mb.box(0, 0.016, 0, 0.004, 0.007, 0.044, S_VELVET, { color: 0x5a1018, bevel: false });
      mb.push().translate(0, 0.022, -0.025).rotateX(-1.7);
      mb.box(0, 0, 0.025, 0.06, 0.012, 0.05, { all: T.leather, bottom: S_VELVET }, { color: 0x2a1a14 });
      mb.box(0, 0.012, 0.047, 0.006, 0.001, 0.003, 'i5_brass_gold', { bevel: false });
      mb.pop();
      for (const x of [-0.014, 0.014]) {
        mb.push().translate(x, 0.024, 0.004).rotateX(-0.5);
        mb.cylinder(0, 0, 0, 0.0095, 0.003, 14, 'i5_brass_gold');
        mb.cylinder(0, 0.003, 0, 0.0075, 0.0008, 14, S_ONYX);
        mb.pop();
        mb.cylinder(x, 0.016, 0.0, 0.0018, 0.008, 6, 'i5_brass_gold');
      }
    },
  },
  su_conductor_watch: {
    build: (mb) => {
      // a railroad pocket watch on its back: the silver case and bezel, the white enamel dial, the crown and bow, a chain
      mb.cylinder(0, 0, 0, 0.025, 0.01, 22, 'i5_metal_silver', { rTop: 0.0255 });
      mb.cylinder(0, 0.01, 0, 0.0245, 0.003, 22, 'i5_metal_silver', { color: 0xe8ecf0, rTop: 0.023 });
      mb.cylinder(0, 0.0125, 0, 0.022, 0.0008, 22, { sides: 'i5_metal_silver', top: D_DIAL }, { fit: true });
      mb.cylinder(0, 0.0128, 0, 0.022, 0.0025, 22, T.glass, { color: 0xffffff, rTop: 0.019, caps: false });
      mb.push().translate(0, 0.0065, -0.027).rotateX(Math.PI / 2);
      mb.cylinder(0, -0.003, 0, 0.004, 0.006, 8, 'i5_metal_silver');
      mb.cylinder(0, -0.0075, 0, 0.0045, 0.005, 12, 'i5_metal_knurl');
      mb.pop();
      tube(mb, [[-0.006, 0.0065, -0.03], [-0.008, 0.0065, -0.038], [0, 0.0065, -0.042], [0.008, 0.0065, -0.038], [0.006, 0.0065, -0.03]], 0.0013, 5, 'i5_metal_silver');
      for (let i = 0; i < 14; i++) {
        const t = i / 13, x = Math.sin(t * 2.5) * 0.03 + t * 0.02, z = -0.042 - t * 0.06;
        mb.push().translate(x, 0.0018, z).rotateY(i * 0.9 + 0.5); mb.cylinder(0, -0.0012, 0, 0.0028, 0.0024, 6, 'i5_metal_silver', { color: 0xd8dce0, caps: false }); mb.pop();
      }
      mb.box(0.034, 0.002, -0.106, 0.012, 0.004, 0.004, 'i5_metal_silver');
    },
    poi: [{ at: [0, 0.013, 0], label: 'DIAL', note: 'Bold numerals for a lantern\'s light, the minute track red. It is set to Westgate time, which is not quite the time anywhere else.' }],
  },
  lb_letter_opener: {
    build: (mb) => {
      // a silver dagger for envelopes: a long flat blade with a fuller, a scrolled guard, a chased grip, a pommel
      mb.push().translate(0.04, 0.004, 0);
      mb.push().rotateZ(-Math.PI / 2); mb.cylinder(0, 0, 0, 0.007, 0.13, 4, 'i5_metal_silver', { rTop: 0.0006 }); mb.pop();
      mb.box(0.05, 0.0015, 0, 0.09, 0.0006, 0.0024, T.black, { color: 0x8a8e94, bevel: false });
      mb.pop();
      mb.box(0.036, 0.004, 0, 0.006, 0.006, 0.034, 'i5_metal_silver', { color: 0xe8ecf0 });
      for (const s of [-1, 1]) mb.sphere(0.036, 0.004, s * 0.018, 0.0042, 8, 5, 'i5_metal_silver');
      rodX(mb, -0.035, 0.033, 0.004, 0.0055, 0.0045, 10, 'i5_metal_silver', { color: 0xc8ccd2 });
      for (let i = 0; i < 6; i++) { mb.push().translate(-0.03 + i * 0.011, 0.004, 0).rotateZ(Math.PI / 2); mb.cylinder(0, -0.0012, 0, 0.0062, 0.0024, 10, 'i5_metal_silver', { color: 0xf0f4f8 }); mb.pop(); }
      mb.sphere(-0.04, 0.0055, 0, 0.008, 10, 6, 'i5_metal_silver');
    },
  },
  vacuum_tube: {
    build: (mb) => {
      // an octal radio valve: the bakelite base and its keyed spigot, the glass bottle, the grey plate and mica, the getter
      mb.cylinder(0, 0.006, 0, 0.017, 0.018, 14, { sides: D_TUBEBASE, top: S_BAKELITE, bottom: S_BAKELITE }, { fit: true });
      mb.cylinder(0, 0, 0, 0.006, 0.008, 8, S_BAKELITE);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; mb.cylinder(Math.cos(a) * 0.011, -0.006, Math.sin(a) * 0.011, 0.0012, 0.012, 5, 'i5_metal_silver'); }
      mb.cylinder(0, 0.024, 0, 0.016, 0.05, 14, T.glass, { color: 0xf0f6f4, rTop: 0.017 });
      mb.cylinder(0, 0.074, 0, 0.017, 0.012, 14, T.glass, { color: 0xf0f6f4, rTop: 0.012 });
      mb.cylinder(0, 0.086, 0, 0.012, 0.005, 12, 'i5_metal_silver', { color: 0xd8dce0, rTop: 0.004 });
      mb.cylinder(0, 0.083, 0, 0.0115, 0.003, 12, 'i5_metal_silver', { color: 0xf8fafc, caps: false });
      mb.box(0, 0.03, 0, 0.016, 0.032, 0.008, 'i5_metal_silver', { color: 0x6a6e72 });
      for (const y of [0.028, 0.064]) mb.box(0, y, 0, 0.026, 0.0008, 0.016, T.white, { color: 0xe8e0c8, bevel: false });
      mb.box(0, 0.032, 0, 0.002, 0.03, 0.0084, T.white, { color: 0xffa040, emissive: 0.8, bevel: false });
      for (const x of [-0.009, 0.009]) mb.cylinder(x, 0.024, 0, 0.0008, 0.042, 4, 'i5_metal_silver');
    },
  },
  opera_glasses: {
    build: (mb) => {
      // two short barrels in mother-of-pearl, gilt rims and bridge, the eyepieces, a folding handle
      for (const x of [-0.022, 0.022]) {
        mb.push().translate(x, 0.024, 0).rotateX(Math.PI / 2);
        mb.cylinder(0, -0.03, 0, 0.018, 0.04, 16, S_PEARL, { rTop: 0.015 });
        mb.cylinder(0, -0.034, 0, 0.0195, 0.006, 16, 'i5_brass_gold');
        mb.cylinder(0, 0.008, 0, 0.0158, 0.006, 16, 'i5_brass_gold');
        mb.cylinder(0, 0.014, 0, 0.012, 0.01, 14, 'i5_brass_gold', { color: 0xc8a040 });
        mb.cylinder(0, -0.0345, 0, 0.0165, 0.0005, 16, T.glass, { color: 0x9ac0d0 });
        mb.pop();
      }
      mb.box(0, 0.034, 0.006, 0.028, 0.006, 0.01, 'i5_brass_gold');
      mb.push().translate(0, 0.034, 0.014).rotateX(Math.PI / 2); mb.cylinder(0, 0, 0, 0.005, 0.012, 12, 'i5_metal_knurl'); mb.pop();
      mb.push().translate(0, 0.006, 0.0).rotateY(0.3);
      rodX(mb, 0.0, 0.11, 0.0, 0.0035, 0.0035, 8, S_PEARL, { cz: 0 });
      mb.box(0.002, 0.0, 0, 0.012, 0.012, 0.008, 'i5_brass_gold');
      mb.pop();
    },
  },
};
