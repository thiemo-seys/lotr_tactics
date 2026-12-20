import type { Team } from '@lotr-tactics/sim';
import type { Vector3 } from 'three';
import type { Vec3Out } from './effect-types.js';
import type { Effects } from './effects.js';
import type { Layer } from './fx-parts.js';
import type { ShotLook } from './look.js';
import type { Playback } from './playback.js';
import type { StarUp, StarUpFrame } from './starup.js';

export interface FxUnits {
  count(): number;
  chest(unit: number): number;
  attackPoint(unit: number, bone: string, point: Vector3): number | null;
  bow(unit: number, out: Vec3Out): boolean;
  muzzle(unit: number, out: Vec3Out): boolean;
  shot(unit: number): ShotLook;
  facing(unit: number): number;
  livery(unit: number): number;
  team(unit: number): Team;
  breakDelay(unit: number): number;
  shielded(unit: number): boolean;
}

export interface StarUpPieces {
  readonly starUp: StarUp;
  readonly frame: StarUpFrame;
  shown: boolean;
  placed: boolean;
  x: number;
  z: number;
  chest: number;
  readonly sources: Float32Array;
}

export interface FxPart {
  readonly layers: readonly Layer[];
  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void;
}

export type Lamp = (light: 0 | 1, at: Vector3, colour: number, intensity: number) => void;
