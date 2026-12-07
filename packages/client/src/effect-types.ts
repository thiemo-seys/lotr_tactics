// The effects the viewer draws, as `Effects` keeps them, and what its queries write into for a
// frame (docs/viewer-spec.md section 5). effects.ts exports these too.

import type { GiftTier, Team } from '@lotr-tactics/sim';
import type { ProjectileKind } from './look.js';

/** Something drawn from `start` until it ends at `end`, in ticks: live while start ≤ t < end. */
export interface Timed {
  readonly start: number;
  /** Brought forward if the caster dies before it comes (`cancel`), or the fight ends first (`finish`). */
  end: number;
}

/**
 * Something of a cast's wind-up, which drops to nothing over EFFECTS.interrupt.drop from `dropped`,
 * the tick its cast is interrupted on (section 5, Interrupt); null while it isn't.
 */
export interface Droppable extends Timed {
  dropped: number | null;
}

/** The glow gathering at a caster through its wind-up, until just after its release. */
export interface Gather extends Droppable {
  readonly unit: number;
  readonly colour: number;
  readonly release: number;
}

/**
 * A hex an enemy aim locked (a telegraph): lit from the cast, building and pulsing faster towards
 * `land`, when it flashes and fades. Its fill is the ability's colour and its edge the caster's side's.
 */
export interface HexMark extends Droppable {
  readonly x: number;
  readonly z: number;
  readonly land: number;
  readonly colour: number;
  /** The caster's team; the scene edges it in the colour of the side it is drawn as. */
  readonly team: Team;
}

/** A thin line from a caster to a unit its projectile will fly to, firming up through the wind-up. */
export interface AimLine extends Droppable {
  readonly source: number;
  readonly target: number;
  readonly colour: number;
  readonly team: Team;
  /** The cast's release, which it firms up to. */
  readonly release: number;
}

/**
 * Something an ability looses or lobs: from `from`'s position at `start` (the caster, or for a
 * bounce's later hops the unit it hopped from) to `to` wherever it is, or to a point on the board,
 * landing at `end`.
 */
export interface Missile extends Timed {
  readonly kind: ProjectileKind;
  readonly colour: number;
  /** The unit it leaves from, which it leaves at the height of: the caster, or the unit a bounce hops from. */
  readonly from: number;
  /** The unit it flies to, or null for a point. */
  readonly to: number | null;
  readonly toX: number;
  readonly toZ: number;
  /** A lob, in an arc from the caster's hand or staff to the ground. */
  readonly lob: boolean;
}

/**
 * The ribbon of light a charge leaves behind it, fading once it arrives; or the faint, thinner one
 * that follows each unit of a swap to its new hex (`swap`), without the charge's dust and glow.
 */
export interface Ribbon extends Timed {
  readonly unit: number;
  arrive: number;
  readonly colour: number;
  readonly swap: boolean;
}

/**
 * The dust a knockback or pull kicks up at its unit's feet as it sets off and trails behind it along its
 * path, fading over EFFECTS.knockback.fade after it arrives (section 5, Knockback).
 */
export interface KnockDust extends Timed {
  readonly unit: number;
  arrive: number;
}

/**
 * A unit thrown in the lob's arc in place of the boulder (section 5, Travel, Throw): from its
 * `displace` event to its arrival, with the lob's thick trail in the ability's colour.
 */
export interface Thrown extends Timed {
  readonly unit: number;
  /** The caster who threw it. */
  readonly source: number;
  readonly colour: number;
}

/** Where a thrown unit is drawn above its path at a moment (`thrownInto`). */
export interface ThrownState {
  /** How high its feet are above the ground. */
  lift: number;
  /** How far it has tumbled, in radians, about the level line across its flight. */
  tumble: number;
  /** The way it flies, as an angle about the vertical, as `facing()` gives. */
  way: number;
}

/**
 * An execute (section 5, Execute): a sharp slash in the executing ability's colour across the unit,
 * from its `death` event with `executedBy`.
 */
export interface Slash extends Timed {
  readonly unit: number;
  readonly executor: number;
  readonly colour: number;
  /** Tilts each slash its own way. */
  readonly seed: number;
}

/** A silenced unit's seal of mist over its head, while the silence lasts (section 5, Statuses). */
export interface Seal extends Timed {
  readonly unit: number;
}

/**
 * The mark a team's Nazgûl put on their prey (section 5, The prey): from its `prey` event until it
 * dies, or a new `prey` event of the same team moves it; Infinity until then.
 */
export interface PreyMark extends Timed {
  readonly unit: number;
  /** The hunting team, whose side's colour it is drawn in. */
  readonly team: Team;
}

/**
 * A Hobbit's gold flare as it shrugs off a control effect (section 5, Shrugs): at its head for a
 * stun, silence or taunt, at its feet on the side `source` stood for a knockback, throw or pull.
 */
export interface ShrugFlare extends Timed {
  readonly unit: number;
  /** The unit whose control effect it shrugged off. */
  readonly source: number;
  readonly feet: boolean;
  /** Scatters each flare's sparks its own way. */
  readonly seed: number;
}

/** The trait stacks a unit's label counts (section 4, Overlay): growing power and the tide of battle. */
export type StackTrait = 'istari' | 'rohan';

/** A burst of sparks: at a unit's chest where it stood at `start`, or at a point at `y`. */
export interface Burst extends Timed {
  readonly unit: number | null;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly colour: number;
  readonly count: number;
  /** How far out the sparks fly, in world units a second at first. */
  readonly speed: number;
  /** Scatters each burst's sparks its own way. */
  readonly seed: number;
  /** A lob's blast, with a big glow at its heart that lights the ground round it. */
  readonly heart: boolean;
}

/**
 * A broken cast's fizzle (section 5, Interrupt): a small puff of dull sparks where its caster's glow
 * gathered, which scatter a little and fall.
 */
export interface Fizzle extends Timed {
  readonly unit: number;
  /** The ability's colour dulled towards grey and dimmed (`fizzleColour`). */
  readonly colour: number;
  readonly count: number;
  /** Scatters each fizzle's sparks its own way. */
  readonly seed: number;
}

/** A glow: at a unit's chest, following it, or at a point at `y`. */
export interface Glow extends Timed {
  readonly unit: number | null;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly colour: number;
  readonly size: number;
}

/** A ring on the ground growing from `from` to `to` in radius: a shockwave, or an ally wave. */
export interface GroundRing extends Timed {
  readonly x: number;
  readonly z: number;
  readonly from: number;
  readonly to: number;
  readonly colour: number;
  /** How bright it starts, from 0 to 1. */
  readonly strength: number;
}

/** A dark mark a lob leaves on the ground. */
export interface Scorch extends Timed {
  readonly x: number;
  readonly z: number;
}

/** A hit, from a `damage` event: the target is pushed and squashes, and its bar drains. */
export interface Hit extends Timed {
  readonly target: number;
  readonly source: number;
  /** The health it took. */
  readonly lost: number;
  /** What a shield absorbed, which ripples the shell. */
  readonly absorbed: number;
  /** Whether it pushes its target: not when a knockback moves it on the same tick (section 5, Knockback), nor a poison's tick. */
  push: boolean;
  /** Whether something struck it, which squashes it: not a poison's tick (section 5, Poison and Wounded). */
  readonly blow: boolean;
}

/** A thin ring under a unit while a buff, slow or reduction lasts. A reduction's darkens the ground. */
export interface StatusRing extends Timed {
  readonly unit: number;
  readonly kind: 'buff' | 'slow' | 'reduce';
  readonly colour: number;
}

/**
 * The shell round a shielded unit, from its first shield until the last expires; the scene shows it
 * only while the unit has a shield, so one used up is gone. A new shield while it lasts pops it again.
 */
export interface Shell extends Timed {
  readonly unit: number;
  /** The last tick a shield came, which it pops from. */
  pop: number;
}

/** A big moment's camera shake, by up to `amplitude`. */
export interface Shake extends Timed {
  readonly amplitude: number;
}

/** The caster and the units a big moment reached hold their pose from `start`, then catch up. */
export interface HitStop extends Timed {
  readonly units: readonly number[];
}

/** The whole screen flashing, faintly, in an ability's colour. */
export interface ScreenFlash extends Timed {
  readonly colour: number;
  readonly strength: number;
}

/** How a hit leaves a unit at a moment (`hitInto`). */
export interface HitState {
  /** How far it is pushed, along the ground. */
  x: number;
  z: number;
  /** How far it squashes, from 0 to 1 of the look's squash. */
  squash: number;
  /** How far its shell ripples, from 0 to 1. */
  ripple: number;
}

/** How bright a telegraphed hex is (`markInto`): its fill and its edge, from 0 to 1. */
export interface MarkState {
  fill: number;
  edge: number;
}

/** Where a missile is going (`missileInto`): along the ground from and to, and how far along. */
export interface MissileState {
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  /** From 0 as it leaves to 1 as it lands. */
  share: number;
}

/** A shake's offset, or anything else in three dimensions. */
export interface Vec3Out {
  x: number;
  y: number;
  z: number;
}

/** The screen's flash at a moment (`screenInto`). */
export interface ScreenState {
  colour: number;
  strength: number;
}

/** A stun at a moment (`stunInto`): seconds since it started, and until it ends. */
export interface StunState {
  age: number;
  left: number;
}

// Gifts at tick 0 (section 5, Effects, Gifts), from their `gift` events.

/**
 * A team's stat Gifts' band of light, sweeping across its half left to right on screen. One a team,
 * in the colour of the highest tier among the stat Gifts of its tick.
 */
export interface GiftSweep extends Timed {
  readonly team: Team;
  tier: GiftTier;
  colour: number;
}

/**
 * A ring at the feet of a unit a stat Gift reached, swelling in and fading as the sweep passes it.
 * One a unit, in the colour of the highest tier among the stat Gifts that listed it.
 */
export interface GiftRing extends Timed {
  readonly unit: number;
  readonly team: Team;
  /** Where it stood across the board as its Gift came, which decides when the sweep passes it. */
  readonly x: number;
  tier: GiftTier;
  colour: number;
}

/** Fireworks over a unit a mana Gift reached, in the Gift's tier colour. */
export interface GiftSparks extends Timed {
  readonly unit: number;
  readonly colour: number;
  /** Scatters each burst's sparks its own way. */
  readonly seed: number;
}

/** Light of Valinor's column of light, dropping onto a unit as its shield comes. */
export interface GiftColumn extends Timed {
  readonly unit: number;
}

/** One of the Horn of Helm Hammerhand's rings, rolling out from the middle of its team's back edge. */
export interface HornRing extends Timed {
  readonly team: Team;
  readonly x: number;
  readonly z: number;
  /** How far it rolls: past the far edge of the enemy half. */
  readonly to: number;
}

/** A sweep at a moment (`sweepInto`): where its head is across the board, which way it goes, and how bright it is. */
export interface SweepState {
  /** The x of its bright head, in the fight's frame. */
  head: number;
  /** +1 if it moves towards +x in the fight's frame, −1 towards −x. */
  dir: number;
  /** World units a tick it moves. */
  speed: number;
  /** 0 when it doesn't show: not live, or under reduced motion. */
  strength: number;
}

/** A ring at a unit's feet, or a Horn's ring, at a moment: how big across and how bright. */
export interface GiftRingState {
  size: number;
  strength: number;
}

/** Light of Valinor's column at a moment (`columnInto`). */
export interface ColumnState {
  /** The height of its foot, falling from the top to the ground as it drops. */
  bottom: number;
  /** Its width, from 1 as it lands to GIFT_FX.column.thin as it fades. */
  width: number;
  /** How bright it is, 0 when it doesn't show. */
  strength: number;
  /** How far its landing's flash is, 1 as it lands to 0; below 0 before it lands. */
  landing: number;
}
