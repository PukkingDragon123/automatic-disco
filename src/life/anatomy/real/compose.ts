// Splices on the creature standard: a bred beast's body regions come from its donor species (Design.splice). Every
// species shares the template topology, so each region's vertices are taken from its donor, re-posed on the host's
// skeleton (the host is the torso donor) and blended over the seam rings: grown, not glued.
import type * as THREE from 'three';
import type { Design } from '../../design';
import { CREATURES } from './creatures.gen';
import type { CreatureRec } from './types';
import type { Pose } from './model';

/** the host species of a splice: its torso donor when that species is built */
export function spliceSpecies(d: Design): string | null {
  const s = d.splice;
  if (!s) return null;
  for (const c of [s.torso, s.rump, s.hind, s.fore, d.beast ?? '']) if (c && CREATURES[c]) return c;
  return null;
}

export function composeSplice(_d: Design, _sp: string, _rec: CreatureRec, _P: Pose): { geo: THREE.BufferGeometry; tex: THREE.DataTexture } | null {
  return null;
}
