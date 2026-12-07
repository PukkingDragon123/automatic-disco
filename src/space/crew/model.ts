// A MERIDIAN crew member as a model: the shared human builder (src/limbo/human) fed from the roster.
//   const m = buildCrewModel('kowalczyk');  scene.add(m.root);  m.update(dt, { speed: 0 });
//   m.rig.gesture('wave'); m.rig.say(2, 'smile'); m.die('decompression', fromPoint)
import type * as THREE from 'three';
import { buildHuman, type HumanModel } from '../../limbo/human/model';
import { ROSTER, type CrewId, type CrewDef } from './roster';

export interface CrewModel extends HumanModel { id: CrewId; def: CrewDef }
export function buildCrewModel(id: CrewId, o: { scale?: number; material?: THREE.Material; noGear?: boolean } = {}): CrewModel {
  return buildHuman(ROSTER[id], o) as CrewModel;
}
