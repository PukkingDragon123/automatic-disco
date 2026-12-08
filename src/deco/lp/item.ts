// DECO (src/deco): the slice of LIMBOPHOBIA's item registry (src/items/item.ts) its item models need: the defs register
// here (key, name, category, weight, tint, model); everything else in a def (food, weapon, fluids...) is kept as data.
import type { ModelBuilder } from '../../limbo/gfx/modelBuilder';

export type ItemCat = string;
export type FoodProps = Record<string, unknown>;
export interface ItemDef {
  key: string; name: string; desc?: string; cat: ItemCat; weight: number; tags?: string[];
  model?: (mb: ModelBuilder) => void; tint?: number;
  [k: string]: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}
/** a held item (the detail models' notes read its wear) */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface Item { key: string; cond?: number; [k: string]: any }

const REG = new Map<string, ItemDef>();
export function defItem<T extends ItemDef>(d: T): T { REG.set(d.key, d); return d; }
export function itemDef(key: string): ItemDef { return REG.get(key) ?? { key, name: key, cat: 'misc', weight: 0.2 }; }
export const hasItemDef = (key: string) => REG.has(key);
export const allItemDefs = (): ItemDef[] => [...REG.values()];
