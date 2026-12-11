// The types FxView (fx.ts) and its parts draw from: what the effects need to know of the units the
// scene draws, and a star-up's pieces, which the scene fills in. Moved out of fx.ts to keep it within
// its size budget. No Three.js and no DOM.

import type { Team } from '@lotr-tactics/sim';
import type { Vector3 } from 'three';
import type { Vec3Out } from './effect-types.js';
import type { Effects } from './effects.js';
import type { Layer } from './fx-parts.js';
import type { ShotLook } from './look.js';
import type { Playback } from './playback.js';
import type { StarUp, StarUpFrame } from './starup.js';

/** What the effects need to know of the units the scene draws, by their id in the fight. */
export interface FxUnits {
  /** How many units the fight has had so far. */
  count(): number;
  /** The height of its chest, which projectiles leave from and strike, and sparks burst at. */
  chest(unit: number): number;
  /**
   * Where its shot leaves its bow, for an archer's model: across the ground from where it stands, in
   * `out.x` and `out.z`, and the height in `out.y`. Whether it has one; if not, shots leave its chest.
   */
  bow(unit: number, out: Vec3Out): boolean;
  /**
   * Where its ranged basic attack's shot leaves, its model's muzzle or else its bow, in the same way
   * as `bow`. Whether it has one; if not, shots leave ahead of its chest.
   */
  muzzle(unit: number, out: Vec3Out): boolean;
  /** How its ranged basic attacks look. */
  shot(unit: number): ShotLook;
  /** The way it faces, as an angle about the vertical. */
  facing(unit: number): number;
  /** Its livery colour, for its shards. */
  livery(unit: number): number;
  /** Its team. */
  team(unit: number): Team;
  /** How long after its death it starts to break up, in seconds (animation.ts, sinkDelay). */
  breakDelay(unit: number): number;
  /** Whether it has a shield now, from `combat.state`, so a shield used up is gone. */
  shielded(unit: number): boolean;
}

/**
 * A star-up to draw (docs/viewer-spec.md section 4, Star-up; starup.ts): how far through it is, and
 * where its pieces are, in the scene's own frame, not the fight's turned one. The scene fills it in.
 */
export interface StarUpPieces {
  readonly starUp: StarUp;
  readonly frame: StarUpFrame;
  /** Whether its kept copy is on screen, which its pieces gather into and burst from. */
  shown: boolean;
  /** Whether the scene has worked out `sources`, which it does once, as the kept copy is first on screen. */
  placed: boolean;
  /** Where the kept copy stands, and the height of its chest. */
  x: number;
  z: number;
  chest: number;
  /** Where each spent copy's shards set off from: x, y and z for each, in the order of its spent copies. */
  readonly sources: Float32Array;
}

/**
 * A part of FxView drawn by a module of its own (fx-tethers.ts, fx-graces.ts, fx-poisons.ts,
 * fx-shields.ts, fx-heals.ts, fx-lifesteal.ts): its layers, which FxView begins, ends, compiles and disposes with its
 * others, and how it fills them from the effects live at `time`.
 */
export interface FxPart {
  readonly layers: readonly Layer[];
  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void;
}

/** Puts one of FxView's two lights, the first or the second, at a point in the fight's frame, if it isn't lit brighter already. */
export type Lamp = (light: 0 | 1, at: Vector3, colour: number, intensity: number) => void;
