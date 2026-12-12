import type { DamageType, Team } from '@lotr-tactics/sim';
import type { Missile, Timed } from './effect-types.js';
import type { AbilityLook } from './look.js';

export interface Landing {
  readonly tick: number;
  needs: number;
  flash: boolean;
  readonly reached: number[];
  readonly types: (DamageType | null)[];
  done: boolean;
}

export interface Owned {
  readonly effect: Timed;
  readonly needs: number;
  readonly comes: number;
}

export interface CastFx {
  readonly unit: number;
  readonly team: Team;
  readonly look: AbilityLook;
  readonly tick: number;
  readonly release: number;
  readonly charge: boolean;
  boulder: Missile | null;
  readonly landings: Landing[];
  readonly owned: Owned[];
}

export type Own = <E extends Timed>(list: E[], effect: E, needs: number, comes: number) => void;
