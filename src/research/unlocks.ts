// V9: the unlock graph is the PATH (src/research/path.ts): one ordered list whose gates are a lesson step, a CI tier,
// or RP plus a CI tier. This module stays only as the import other folders already use (the build sheet, the empire
// layer's node type): NODES / NODE / LANES / COLS / DOCK_IDS are the path's.
export { NODES, NODE, LANES, COLS, DOCK_IDS, type DockId, type Lane, type PathNode } from './path';

/** the v7 node shape (the empire layer still writes its own nodes in it; the PATH does not read them) */
export type NpcId = 'guide' | string;
export interface UnlockNode {
  id: string; name: string; lane: string; col: number; row?: number;
  model: string; icon: string;
  needs: string[];
  know?: Partial<Record<'bio' | 'geo' | 'energy' | 'xeno', number>>;
  items?: Record<string, number>;
  quest?: string;
  close?: [NpcId, number];
  grants: string[];
  install?: string[];
  start?: boolean;
  auto?: boolean;
}
