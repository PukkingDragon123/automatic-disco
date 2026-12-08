// GORE · what bleeds out of a body and what it looks like inside. Realistic, grim tones (V9 art bible): blood is a
// dark arterial red that pools almost black, glistens while wet and dries to a brown-black crust; arthropods bleed a
// dark olive haemolymph, molluscs a blue-grey one. Flesh is a deep raw red with fat and fascia, bone an ivory that
// yellows. Every colour here is linear-ish sRGB hex as the rest of the game uses.
import * as THREE from 'three';
import type { Creature } from '../game/creature';
import { settings } from '../settings';

export interface Fluid {
  /** fresh, wet (arterial spray, a new pool) */ wet: number;
  /** thick and deep (a pool's middle, venous) */ deep: number;
  /** dried crust */ dry: number;
  /** torn flesh, fat, fascia, bone */ flesh: number; fat: number; fascia: number; bone: number;
  /** the spray's mist */ mist: number;
  /** haemolymph and the like: no bone, no fat */ ichor: boolean;
}
export const BLOOD: Fluid = { wet: 0x6e0907, deep: 0x330303, dry: 0x2a0b07, flesh: 0x6a1612, fat: 0xb89a6e, fascia: 0x9a6a62, bone: 0xd6cbb0, mist: 0x5a0a08, ichor: false };
export const ICHOR: Fluid = { wet: 0x4c5212, deep: 0x23260a, dry: 0x2a2810, flesh: 0x6a6a3a, fat: 0xa89a5a, fascia: 0x8a8a5a, bone: 0x8a7a4a, mist: 0x4a5014, ichor: true };
export const HAEMO: Fluid = { wet: 0x2a4258, deep: 0x121e2a, dry: 0x1c2228, flesh: 0x6a7276, fat: 0xa8b0a8, fascia: 0x8a9496, bone: 0xc8c8c0, mist: 0x2a4054, ichor: true };

/** a creature's blood */
export function fluidOf(c: Creature): Fluid {
  const l = c.sp.design.lineage;
  return l === 'arthropod' ? ICHOR : l === 'mollusc' ? HAEMO : BLOOD;
}

/** the gore setting now: 'on' (full), 'reduced', 'off' (settings.ts, juice-audio's toggle) */
export type GoreLevel = 'on' | 'reduced' | 'off';
export const goreLevel = (): GoreLevel => (settings.gore === 'reduced' || settings.gore === 'off' ? settings.gore : 'on');
/** full gore: wounds on the mesh, severing, gibs */
export const goreFull = () => goreLevel() === 'on';
/** any blood at all */
export const goreAny = () => goreLevel() !== 'off';

export const col3 = (hex: number) => new THREE.Color(hex);
