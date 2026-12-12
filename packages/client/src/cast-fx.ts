// What Effects (effects.ts) keeps of a cast while its landings are still to come: its landings, and
// the effects it owns, which end with its caster's death, an interrupt or the fight's end. Moved out
// of effects.ts to keep it within its size budget; horns.ts and strikes.ts add their marks through
// Own. Types only.

import type { DamageType, Team } from '@lotr-tactics/sim';
import type { Missile, Timed } from './effect-types.js';
import type { AbilityLook } from './look.js';

/** A landing of a cast: the units its events reached on that tick, which decide its sparks and whether it is big. */
export interface Landing {
  readonly tick: number;
  /**
   * The tick its caster must be alive to for it to come: the landing itself for a strike, a dash's or
   * a charge's; a projectile's loosing, or a bounce's, line projectile's or lob's release, as what
   * has left lands anyway (sim-spec section 10.6, In flight). Of several on one tick, the soonest.
   */
  needs: number;
  /** An area of radius `big.flashRadius` or more, or a lob: a big one flashes the screen. */
  flash: boolean;
  readonly reached: number[];
  /** For each unit reached, its damage type if the ability damaged it, or null. */
  readonly types: (DamageType | null)[];
  done: boolean;
}

/**
 * An effect that needs its caster alive until `needs`: one that hasn't come by the caster's death
 * never does. `comes` is the tick of what it shows coming (a release or a landing): one that hasn't
 * by the fight's end never does either.
 */
export interface Owned {
  readonly effect: Timed;
  readonly needs: number;
  readonly comes: number;
}

/** A cast whose landings are still to come. */
export interface CastFx {
  readonly unit: number;
  readonly team: Team;
  readonly look: AbilityLook;
  readonly tick: number;
  readonly release: number;
  readonly charge: boolean;
  /** The lob that flies as a boulder unless its throw's unit flies in its place (section 5, Travel, Throw). */
  boulder: Missile | null;
  readonly landings: Landing[];
  readonly owned: Owned[];
}

/** Adds an effect of a cast to its list, owned by the cast (Owned). */
export type Own = <E extends Timed>(list: E[], effect: E, needs: number, comes: number) => void;
