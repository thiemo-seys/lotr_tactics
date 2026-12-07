// What playback keeps of a fight as it plays it: each unit's actions, steps, stuns and death, the
// projectiles in flight and the floating text (docs/viewer-spec.md section 5). playback.ts exports
// these too. No Three.js and no DOM.

import type { DamageType, DisplaceEvent, Team } from '@lotr-tactics/sim';
import type { Point } from './layout.js';

export interface Projectile {
  readonly source: number;
  readonly target: number;
  /** Where the attacker stood when it fired. */
  readonly from: Point;
  /** When it leaves: SHOT_DELAY_TICKS after the attack, or a tick before it lands if that is sooner. */
  readonly startTick: number;
  readonly hitTick: number;
}

export type TextKind = DamageType | 'heal' | 'absorbed';

export interface FloatingText {
  readonly unit: number;
  readonly text: string;
  readonly kind: TextKind;
  readonly big: boolean;
  readonly startTick: number;
  /** A poison's tick, whose number has a drop before it (docs/viewer-spec.md section 5, Poison and Wounded). */
  readonly poison?: boolean;
  /** How far above the others' start it starts, in world units, so it doesn't print over its unit's other texts (`textOffset`). */
  readonly offset: number;
}

/** A melee lunge, from `tick` for EFFECT_TICKS.lunge ticks, at its height on the blow's `hitTick`. */
export interface Lunge {
  readonly tick: number;
  readonly target: number;
}

/** A unit's attack or cast. A unit acts at most once a tick; a cast on the same tick as an attack wins. */
export interface ActionRecord {
  readonly tick: number;
  readonly cast: boolean;
  /**
   * For a cast a stun interrupted in its wind-up, the tick of its `interrupt` event, when its clip
   * is over (docs/viewer-spec.md section 5, Stunned); null otherwise.
   */
  readonly interrupted: number | null;
}

/** How an ability moved a unit (docs/viewer-spec.md section 5, Displacement). */
export type DisplaceKind = DisplaceEvent['kind'];

/**
 * A unit's step, from its tick to `endTick`, its arrival; or a dash or charge, from its `departTick`
 * to its `arriveTick`, standing on `from` before it sets off; or a displacement, from its tick to its
 * `arriveTick`. A step, dash or charge goes from the centre of its `from` hex to the centre of its `to`
 * hex; a dash whose caster was displaced in its wind-up, and a displacement, from where the unit was
 * drawn as it set off, through `via` at an even pace to the centre of its last hex.
 */
export interface StepRecord {
  /** When it sets off: a step's tick, a dash's `departTick`, or a displacement's tick. */
  readonly tick: number;
  readonly endTick: number;
  /** An ability's dash or charge, or a Rider's leap or flank charge: not a step or a displacement. */
  readonly dash: boolean;
  /** For a displacement, its kind; null for the unit's own step, dash or charge. */
  readonly displace: DisplaceKind | null;
  readonly from: Point;
  /** The hexes' centres it passes between `from` and `to`: a knockback's on the way; empty otherwise. */
  readonly via: readonly Point[];
  readonly to: Point;
}

/**
 * A stretch of being stunned, from `tick` until it is gone at the start of `endTick`; or, among
 * `held`, of being stunned, knocked back, thrown or pulled.
 */
export interface StunRecord {
  readonly tick: number;
  readonly endTick: number;
  /**
   * Every tick a stun in the stretch started on, from `tick` on: a stunned unit can't act, so an
   * attack or cast on one of them came before that stun (docs/viewer-spec.md section 5, Stunned).
   */
  readonly starts: readonly number[];
}

/**
 * What a unit did in the fight, in the order it happened, so that animation.ts can work out what it
 * plays at any display time up to the playback's own (docs/viewer-spec.md section 5, Animation).
 */
export interface UnitHistory {
  /** Its team, from its spawn. */
  readonly team: Team | null;
  /** One entry per tick it acted on. */
  readonly actions: readonly ActionRecord[];
  readonly steps: readonly StepRecord[];
  /** A stun that starts while another lasts, or as it ends, extends that stretch instead of starting one. */
  readonly stuns: readonly StunRecord[];
  /**
   * The stretches it plays `stun` for (docs/viewer-spec.md section 5, Animation): its stuns, and its
   * knockbacks, throws and pulls until each arrives, which carry each other on as stuns do.
   */
  readonly held: readonly StunRecord[];
  /** The tick it died on, or null. */
  readonly death: number | null;
}

export interface History {
  team: Team | null;
  /** Where it spawned, which is where it stands until its first step. */
  home: Point | null;
  readonly actions: { readonly tick: number; cast: boolean; interrupted: number | null }[];
  readonly steps: StepRecord[];
  readonly stuns: { readonly tick: number; endTick: number; readonly starts: number[] }[];
  readonly held: { readonly tick: number; endTick: number; readonly starts: number[] }[];
  /** Its melee lunges, in tick order. */
  readonly lunges: Lunge[];
  death: number | null;
}
