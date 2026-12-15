// src/extant/body.ts
import type * as THREE from 'three';
export type Gait = 'sneak' | 'walk' | 'trot' | 'run' | 'swim';
export type BodyAct = 'bite' | 'tear' | 'gulp' | 'drink' | 'graze' | 'call' | 'roar' | 'sniff' | 'mate' | 'lie' | 'sleep' | 'poop' | 'shake' | 'vomit';
export interface DriveState { vel: THREE.Vector3; face: number; gait: Gait; ground: (x: number, z: number) => number; water?: (x: number, z: number) => number; lookAt?: THREE.Vector3 | null }
export interface CreatureBody {
  readonly root: THREE.Object3D;
  readonly mass: number;                         // kg
  readonly socket: (name: 'jaw' | 'head' | 'chest' | 'belly' | 'tail' | 'footFL' | 'footFR' | 'footHL' | 'footHR') => THREE.Object3D | null;
  readonly regions: string[];                    // meat / hit regions, e.g. 'head','neck','torso','legFL',…,'tail'
  drive(dt: number, s: DriveState): void;        // procedural physics-based locomotion every frame
  act(a: BodyAct, intensity?: number): Promise<void>; // resolves when the action's key moment is done
  hit(point: THREE.Vector3, impulse: THREE.Vector3, region: string): void; // active-ragdoll flinch
  die(): void;                                   // full ragdoll, then the carcass (regions stay tearable)
  tear(region: string): THREE.Object3D | null;   // detach a meat chunk (gore piece); null when the region is stripped
  setAge(t01: number): void;                     // hatchling → elder proportions
  dispose(): void;
}
export type BodyFactory = (speciesId: string, genome: Record<string, number | string>) => Promise<CreatureBody>;
