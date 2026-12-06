// Which effects of abilities, hits and statuses are live at a display time, and how far through
// they are (docs/viewer-spec.md section 5, Effects): the punchy style. It reads the fight's events as
// the playback processes them and keeps a list of each kind of effect; the scene draws them. Every
// effect is a function of display time, so pausing, single steps and the speed control move it as
// they move everything else, and the frame rate changes nothing. Effects come only on the ticks of
// the events that make them, so on frames between ticks this allocates nothing: the lists keep
// their arrays, ended effects are dropped in place, and the queries write into what they are given.
// No Three.js and no DOM, so it can be tested.

import {
  BOARD_COLS,
  GIFTS,
  MONSTERS,
  TEAM_ROWS,
  TICKS_PER_SECOND,
  UNITS,
  distance,
  fromPlacement,
  type AbilityDef,
  type AbilityStep,
  type BuffStat,
  type CastAim,
  type CastEvent,
  type CombatEvent,
  type DamageType,
  type DeathEvent,
  type DisplaceEvent,
  type GiftEvent,
  type GiftTier,
  type Hex,
  type InterruptEvent,
  type Team,
  type UnitState,
} from '@lotr-tactics/sim';
import { BOARD_EXTENT, HEX_SPACING, hexToWorld, type Point } from './layout.js';
import { ABILITY_LOOKS, EFFECTS, GIFT_FX, SHOT_LOOKS, type AbilityLook, type ProjectileKind, type ShotLook } from './look.js';
import type { MutablePoint, Playback } from './playback.js';

const T = TICKS_PER_SECOND;

/** Seconds of the look's times as ticks of display time. */
const ticks = (seconds: number): number => seconds * T;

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
 * The dust a knockback kicks up at its unit's feet as it sets off and trails behind it along its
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
 * stun, silence or taunt, at its feet on the side `source` stood for a knockback or throw.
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
  /** Whether it pushes its target: not when a knockback moves it on the same tick (section 5, Knockback). */
  push: boolean;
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

/** A team's half of the board (section 5, Gifts): its hexes' centres, and the line its back edge runs along. */
export interface TeamHalf {
  readonly hexes: readonly Point[];
  /** The z of the board's middle line, and of the outer edge of the team's back row. */
  readonly middle: number;
  readonly back: number;
  /** The middle of its back edge, where the Horn's rings roll out from. */
  readonly backCentre: Point;
}

/** Each team's half, in its own perspective: its back row is its row 0. */
export const TEAM_HALVES: Readonly<Record<Team, TeamHalf>> = { A: teamHalf('A'), B: teamHalf('B') };

function teamHalf(team: Team): TeamHalf {
  const hexes: Point[] = [];
  for (let row = 0; row < TEAM_ROWS; row++) for (let col = 0; col < BOARD_COLS; col++) hexes.push(hexToWorld(fromPlacement(team, { col, row })));
  const backRow = hexes.slice(0, BOARD_COLS);
  const backZ = backRow[0]!.z;
  const sign = Math.sign(backZ);
  const back = backZ + sign;
  const x = backRow.reduce((sum, h) => sum + h.x, 0) / backRow.length;
  return { hexes, middle: 0, back, backCentre: { x, z: back } };
}

const TIER_RANK: Readonly<Record<GiftTier, number>> = { silver: 0, gold: 1, mithril: 2 };

/** How far a sweep's head travels: from `pad` past one side of the board to its band past the other, with `pad`. */
const SWEEP_PATH = 2 * (BOARD_EXTENT.x + GIFT_FX.sweep.pad) + GIFT_FX.sweep.band;

/**
 * The x a sweep's head is at, `share` of the way through it, in the fight's frame, for the team
 * drawn as the near side: left to right on screen, which is +x with team A near and −x with team B
 * near, as the fight is turned half round for it.
 */
export function sweepHead(share: number, near: Team): number {
  const dir = near === 'A' ? 1 : -1;
  return dir * (-(BOARD_EXTENT.x + GIFT_FX.sweep.pad) + share * SWEEP_PATH);
}

/** How far through a sweep its head reaches `x`, from 0 to 1. */
export function sweepShareAt(x: number, near: Team): number {
  const dir = near === 'A' ? 1 : -1;
  return clamp01((dir * x + BOARD_EXTENT.x + GIFT_FX.sweep.pad) / SWEEP_PATH);
}

/**
 * How brightly a sweep lights a hex at `x` across the board, from 0 to 1: nothing before its head
 * reaches it, then lit, fading over GIFT_FX.sweep.hexFade behind it.
 */
export function sweepLight(state: SweepState, x: number): number {
  if (state.strength <= 0) return 0;
  const behind = (state.head - x) * state.dir;
  if (behind < 0) return 0;
  const seconds = behind / Math.max(1e-6, state.speed) / T;
  return state.strength * Math.min(1, behind / 0.35) * (1 - clamp01(seconds / GIFT_FX.sweep.hexFade));
}

/** Ticks a hit-stop holds, and then takes to catch up at twice the speed. */
export const HIT_STOP_TICKS = ticks(EFFECTS.big.hitStop);

/** Ticks a broken cast's telegraph, aim lines and glow take to drop to nothing (section 5, Interrupt). */
export const DROP_TICKS = ticks(EFFECTS.interrupt.drop);

/**
 * How much of a wind-up's effect is left at `time`: all of it, unless its cast was interrupted,
 * from when it drops evenly to nothing over DROP_TICKS.
 */
export function dropShare(effect: Droppable, time: number): number {
  return effect.dropped === null ? 1 : 1 - clamp01((time - effect.dropped) / DROP_TICKS);
}

/** A fizzle's colour: the ability's, dulled towards grey by EFFECTS.interrupt.fizzle.dull and dimmed to its `dim`. */
export function fizzleColour(colour: number): number {
  const { grey, dull, dim } = EFFECTS.interrupt.fizzle;
  const channel = (shift: number): number => {
    const c = (colour >> shift) & 0xff;
    const g = (grey >> shift) & 0xff;
    return Math.round((c + (g - c) * dull) * dim) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}

/** The look of an ability: from the table by its name, or its damage type's default. */
export function abilityLook(name: string, damageType: DamageType = 'physical'): AbilityLook {
  return ABILITY_LOOKS[name] ?? EFFECTS.abilityDefault[damageType];
}

/** How a unit's or monster's ranged basic attacks look: from the table by its id, or the default. */
export function shotLook(unitId: string): ShotLook {
  return SHOT_LOOKS[unitId] ?? EFFECTS.shot.default;
}

/** A unit's or monster's ability, if it has one. */
export function abilityOf(unitId: UnitState['unitId']): AbilityDef | null {
  if (unitId in UNITS) return UNITS[unitId as keyof typeof UNITS].ability;
  if (unitId in MONSTERS) return MONSTERS[unitId as keyof typeof MONSTERS].ability ?? null;
  return null;
}

/** The damage type of an ability's first damage, physical if it deals none. */
export function damageTypeOf(ability: AbilityDef | null): DamageType {
  const first = (steps: readonly AbilityStep[]): DamageType | null => {
    for (const step of steps) {
      if ('steps' in step) {
        const type = first(step.steps);
        if (type !== null) return type;
        continue;
      }
      for (const effect of step.effects) if (effect.kind === 'damage') return effect.type;
    }
    return null;
  };
  return (ability === null ? null : first(ability.steps)) ?? 'physical';
}

/** A landing of a cast: the units its events reached on that tick, which decide its sparks and whether it is big. */
interface Landing {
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
interface Owned {
  readonly effect: Timed;
  readonly needs: number;
  readonly comes: number;
}

/** A cast whose landings are still to come. */
interface CastFx {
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

/** How far a shockwave reaches past the centre of the furthest hex: about half a hex. */
const HEX_REACH = 0.9;

/** Scratch points, so the queries allocate nothing. */
const at: MutablePoint = { x: 0, z: 0 };
const other: MutablePoint = { x: 0, z: 0 };

export class Effects {
  /** Reduced motion: no shake, hit-stop, screen flash or squash (section 5, Effects). */
  still = false;
  readonly gathers: Gather[] = [];
  readonly marks: HexMark[] = [];
  readonly aimLines: AimLine[] = [];
  readonly missiles: Missile[] = [];
  readonly ribbons: Ribbon[] = [];
  readonly bursts: Burst[] = [];
  readonly glows: Glow[] = [];
  readonly rings: GroundRing[] = [];
  readonly scorches: Scorch[] = [];
  readonly hits: Hit[] = [];
  readonly statusRings: StatusRing[] = [];
  readonly shells: Shell[] = [];
  readonly shakes: Shake[] = [];
  readonly hitStops: HitStop[] = [];
  readonly flashes: ScreenFlash[] = [];
  readonly fizzles: Fizzle[] = [];
  readonly giftSweeps: GiftSweep[] = [];
  readonly giftRings: GiftRing[] = [];
  readonly giftSparks: GiftSparks[] = [];
  readonly giftColumns: GiftColumn[] = [];
  readonly hornRings: HornRing[] = [];
  readonly preys: PreyMark[] = [];
  readonly shrugFlares: ShrugFlare[] = [];
  readonly knockDust: KnockDust[] = [];
  readonly thrown: Thrown[] = [];
  readonly slashes: Slash[] = [];
  readonly seals: Seal[] = [];
  /** How many of the fight's events have been read. */
  private read = 0;
  /** Casts with landings still to come. */
  private readonly pending: CastFx[] = [];
  /** Each unit's latest cast, while it lasts, by unit id. */
  private readonly casting: (CastFx | undefined)[] = [];
  /** Counts bursts, to scatter each one's sparks its own way. */
  private bursted = 0;
  /** Ranged basic attacks still in flight, whose landing sparks at the target if it hits. */
  private readonly shots: { readonly source: number; readonly target: number; readonly hitTick: number }[] = [];
  /** The ticks of each unit's `shrug` events, by unit id. */
  private readonly shrugTicks: number[][] = [];
  /** The ticks of each unit's stacks of growing power and the tide of battle, by trait, then unit id. */
  private readonly stackTicks: Record<StackTrait, number[][]> = { istari: [], rohan: [] };

  constructor(readonly playback: Playback) {
    this.update();
  }

  /**
   * Reads the events of the ticks processed since the last call, settles the landings that have come
   * and drops the effects that have ended. The scene calls it each frame before drawing.
   */
  update(): void {
    const { events } = this.playback.combat;
    for (; this.read < events.length; this.read++) this.record(events[this.read]!);
    this.settle(this.playback.combat.tick);
    const time = this.playback.time;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  private readonly lists: readonly Timed[][] = [
    this.gathers,
    this.marks,
    this.aimLines,
    this.missiles,
    this.ribbons,
    this.bursts,
    this.glows,
    this.rings,
    this.scorches,
    this.hits,
    this.statusRings,
    this.shells,
    this.shakes,
    this.hitStops,
    this.flashes,
    this.fizzles,
    this.giftSweeps,
    this.giftRings,
    this.giftSparks,
    this.giftColumns,
    this.hornRings,
    this.preys,
    this.shrugFlares,
    this.knockDust,
    this.thrown,
    this.slashes,
    this.seals,
  ];

  // Queries, for the scene to draw a frame. Each writes into what it is given, or returns a number.

  /** How bright a telegraphed hex is at `time`: building and pulsing faster towards its landing, then flashing and fading. */
  markInto(out: MarkState, mark: HexMark, time = this.playback.time): MarkState {
    // A broken cast's never flashes, though it lands within the drop.
    if (time < mark.land || mark.dropped !== null) {
      const x = clamp01((time - mark.start) / Math.max(1, mark.land - mark.start));
      const pulse = 0.5 + 0.5 * Math.sin(x * x * 26);
      // A broken cast's drops to nothing.
      const left = dropShare(mark, time);
      out.fill = (0.08 + 0.14 * x + 0.06 * pulse) * left;
      out.edge = (0.35 + 0.45 * x) * left;
    } else {
      const fade = 1 - easeOut((time - mark.land) / ticks(EFFECTS.telegraph.linger));
      out.fill = 0.55 * fade;
      out.edge = 0.9 * fade;
    }
    return out;
  }

  /** How firm an aim line is, from 0 as the wind-up starts to 1 at its end. */
  aimFirmness(line: AimLine, time = this.playback.time): number {
    return clamp01((time - line.start) / Math.max(1, line.release - line.start));
  }

  /** How much of an aim line shows: all of it, unless its cast was interrupted, when it drops to nothing. */
  aimStrength(line: AimLine, time = this.playback.time): number {
    return dropShare(line, time);
  }

  /** How strong the glow gathering at a caster is: up through the wind-up, then out just after the release, or to nothing as its cast is interrupted. */
  gatherStrength(gather: Gather, time = this.playback.time): number {
    if (time < gather.release || gather.dropped !== null) {
      return easeOut((Math.min(time, gather.release) - gather.start) / Math.max(1, gather.release - gather.start)) * dropShare(gather, time);
    }
    return 1 - clamp01((time - gather.release) / Math.max(1e-6, gather.end - gather.release));
  }

  /** Where a missile flies from and to along the ground at `time`, and how far along it is. */
  missileInto(out: MissileState, missile: Missile, time = this.playback.time): MissileState {
    const from = this.playback.positionInto(at, missile.from, missile.start);
    out.fromX = from.x;
    out.fromZ = from.z;
    if (missile.to === null) {
      out.toX = missile.toX;
      out.toZ = missile.toZ;
    } else {
      const to = this.playback.positionInto(other, missile.to, Math.min(time, missile.end));
      out.toX = to.x;
      out.toZ = to.z;
    }
    out.share = clamp01((time - missile.start) / Math.max(1e-6, missile.end - missile.start));
    return out;
  }

  /** How much of a ribbon shows: 1 while its charge rides, fading once it arrives. */
  ribbonStrength(ribbon: Ribbon, time = this.playback.time): number {
    return 1 - smooth((time - ribbon.arrive) / Math.max(1e-6, ribbon.end - ribbon.arrive));
  }

  /**
   * The prey's ring on the ground under it (section 5, The prey) at `time`: `grow`, from 0 at its
   * `prey` event to 1 over `EFFECTS.prey.grow` seconds, and `pulse`, how far through the ping that
   * runs out from the ring `EFFECTS.prey.pulse` times a second, from 0 to 1; under reduced motion,
   * no ping (-1). False if the mark isn't live then.
   */
  preyRingInto(out: { grow: number; pulse: number }, prey: PreyMark, time = this.playback.time): boolean {
    if (time < prey.start || time >= prey.end) return false;
    const age = time - prey.start;
    out.grow = easeOut(age / ticks(EFFECTS.prey.grow));
    out.pulse = this.still ? -1 : ((age / T) * EFFECTS.prey.pulse) % 1;
    return true;
  }

  /** The team hunting a unit as its prey at `time`, or null if it isn't one (section 5, The prey). */
  preyHunter(unit: number, time = this.playback.time): Team | null {
    for (let i = 0; i < this.preys.length; i++) {
      const prey = this.preys[i]!;
      if (prey.unit === unit && prey.start <= time && time < prey.end) return prey.team;
    }
    return null;
  }

  /**
   * Whether a unit is being thrown at `time` (section 5, Travel, Throw), and if so, how high its feet
   * are on the lob's arc, how far it has tumbled and which way it flies. A unit that dies on the way
   * stays where it died, in the air too, until it breaks up.
   */
  thrownInto(out: ThrownState, unit: number, time = this.playback.time): boolean {
    const { steps, death } = this.playback.history(unit);
    if (death !== null && time > death) time = death;
    for (let i = steps.length - 1; i >= 0; i--) {
      const step = steps[i]!;
      if (step.tick > time) continue;
      if (step.displace !== 'throw' || time >= step.endTick) return false;
      const share = clamp01((time - step.tick) / Math.max(1e-9, step.endTick - step.tick));
      out.lift = EFFECTS.lob.arc * 4 * share * (1 - share);
      out.tumble = EFFECTS.throw.tumble * 2 * Math.PI * smooth(share);
      out.way = Math.atan2(step.to.x - step.from.x, step.to.z - step.from.z);
      return true;
    }
    return false;
  }

  /**
   * Whether a caster's own boulder is hidden at `time` (section 5, Travel, Throw): for
   * EFFECTS.throw.hideBoulder from the release of a throw that flew a unit, as its cast clip would
   * show the boulder leaving its hand, until the hand tears up another.
   */
  boulderHidden(unit: number, time = this.playback.time): boolean {
    const hide = ticks(EFFECTS.throw.hideBoulder);
    for (let i = 0; i < this.thrown.length; i++) {
      const t = this.thrown[i]!;
      if (t.source === unit && t.start <= time && time < t.start + hide) return true;
    }
    return false;
  }

  /**
   * How much of an executed unit's draining chunk is left at `time` (section 5, Execute): all of what
   * its bar last showed, held, then draining, as a hit's chunk does; −1 when it isn't showing one, so
   * its label goes as any dead unit's does.
   */
  executeDrain(unit: number, time = this.playback.time): number {
    for (let i = 0; i < this.slashes.length; i++) {
      const slash = this.slashes[i]!;
      if (slash.unit !== unit) continue;
      const age = time - slash.start;
      const { hold, seconds } = EFFECTS.drain;
      if (age < 0 || age >= ticks(hold + seconds)) return -1;
      return age < ticks(hold) ? 1 : 1 - clamp01((age - ticks(hold)) / ticks(seconds));
    }
    return -1;
  }

  /**
   * The unit that taunts `unit`, while `combat.state` gives it one and both are alive (section 5,
   * Statuses, Taunt): its line ends as the taunt does, early or not, and moves with a newer taunt.
   */
  taunterOf(unit: number): number | null {
    const units = this.playback.combat.state.units;
    const state = units[unit];
    if (state === undefined || !state.alive || state.taunter === null) return null;
    return units[state.taunter]?.alive === true ? state.taunter : null;
  }

  /** How strongly a taunt's line pulses at `time`, from 1 − EFFECTS.taunt.pulse to 1; steady under reduced motion. */
  tauntPulse(time = this.playback.time): number {
    if (this.still) return 1;
    const { pulse, rate } = EFFECTS.taunt;
    return 1 - pulse * (0.5 + 0.5 * Math.cos((time / T) * rate * 2 * Math.PI));
  }

  /**
   * How many shrugs a Hobbit's stout heart has left at `time` (section 4, Overlay): what it has now,
   * in `combat.state`, and the shrugs it spent after `time`.
   */
  shrugsLeft(unit: number, time = this.playback.time): number {
    let left = this.playback.combat.state.units[unit]?.shrugs ?? 0;
    const spent = this.shrugTicks[unit];
    if (spent !== undefined) for (let i = 0; i < spent.length; i++) if (spent[i]! > time) left++;
    return left;
  }

  /**
   * A unit's stacks of growing power (Istari) or the tide of battle (Rohan) at `time`: one for each
   * `status` event with that trait it has had (section 4, Overlay). The Archer trait's and other
   * buffs for the rest of the fight count for nothing here.
   */
  stacks(unit: number, trait: StackTrait, time = this.playback.time): number {
    const ticks = this.stackTicks[trait][unit];
    if (ticks === undefined) return 0;
    let count = 0;
    for (let i = 0; i < ticks.length; i++) if (ticks[i]! <= time) count++;
    return count;
  }

  /** How a unit's hits leave it at `time`: its push, squash and its shell's ripple. */
  hitInto(out: HitState, unit: number, time = this.playback.time): HitState {
    out.x = 0;
    out.z = 0;
    out.squash = 0;
    out.ripple = 0;
    const { hit } = EFFECTS;
    const pushTicks = ticks(hit.pushSeconds);
    const squashTicks = ticks(hit.squashSeconds);
    const rippleTicks = ticks(EFFECTS.shield.ripple);
    let pushX = 0;
    let pushZ = 0;
    for (let i = 0; i < this.hits.length; i++) {
      const h = this.hits[i]!;
      if (h.target !== unit) continue;
      const age = time - h.start;
      if (age < 0) continue;
      if (!this.still) out.squash = Math.max(out.squash, kick(age, squashTicks, 0.25));
      if (h.absorbed > 0) out.ripple = Math.max(out.ripple, kick(age, rippleTicks, 0.1));
      const push = kick(age, pushTicks, 0.18);
      if (push <= 0 || h.source === unit || !h.push) continue;
      // Away from where the source stood as it struck, from where the unit stood then.
      const self = this.playback.positionInto(at, unit, h.start);
      const source = this.playback.positionInto(other, h.source, h.start);
      const dx = self.x - source.x;
      const dz = self.z - source.z;
      const length = Math.hypot(dx, dz);
      if (length < 1e-6) continue;
      pushX += (dx / length) * push;
      pushZ += (dz / length) * push;
    }
    // Several hits at once push no further than one.
    const length = Math.hypot(pushX, pushZ);
    const scale = length > 1 ? hit.push / length : hit.push;
    out.x = pushX * scale;
    out.z = pushZ * scale;
    return out;
  }

  /** How much health a unit's draining chunk shows at `time`: what it just lost, held, then draining. */
  drain(unit: number, time = this.playback.time): number {
    const hold = ticks(EFFECTS.drain.hold);
    const drain = ticks(EFFECTS.drain.seconds);
    let total = 0;
    for (let i = 0; i < this.hits.length; i++) {
      const h = this.hits[i]!;
      if (h.target !== unit || h.lost <= 0) continue;
      const age = time - h.start;
      if (age < 0) continue;
      total += h.lost * (age < hold ? 1 : 1 - clamp01((age - hold) / drain));
    }
    return total;
  }

  /**
   * The time a unit's clip is posed at: `time`, the playback's pose time (Playback.poseTime), except
   * through a big moment's hit-stop that holds it, which holds its pose for HIT_STOP_TICKS from the
   * moment, then catches it up at twice the speed, so it is back in step HIT_STOP_TICKS later. Under
   * reduced motion, `time`.
   */
  poseTime(unit: number, time = this.playback.poseTime): number {
    if (this.still) return time;
    for (let i = this.hitStops.length - 1; i >= 0; i--) {
      const stop = this.hitStops[i]!;
      const into = time - stop.start;
      if (into < 0 || into >= 2 * HIT_STOP_TICKS || !stop.units.includes(unit)) continue;
      return into < HIT_STOP_TICKS ? stop.start : stop.start + 2 * (into - HIT_STOP_TICKS);
    }
    return time;
  }

  /** How far the camera is shaken at `time`; nothing under reduced motion. */
  shakeInto(out: Vec3Out, time = this.playback.time): Vec3Out {
    out.x = 0;
    out.y = 0;
    out.z = 0;
    if (this.still) return out;
    let amplitude = 0;
    for (let i = 0; i < this.shakes.length; i++) {
      const shake = this.shakes[i]!;
      const age = (time - shake.start) / T;
      if (age < 0 || time >= shake.end) continue;
      amplitude += shake.amplitude * Math.exp(-age * 11);
    }
    if (amplitude === 0) return out;
    // Big moments together shake no further than one.
    amplitude = Math.min(amplitude, EFFECTS.big.shake);
    const seconds = time / T;
    out.x = amplitude * Math.sin(seconds * 97);
    out.y = amplitude * 0.7 * Math.sin(seconds * 131 + 1.3);
    out.z = amplitude * 0.4 * Math.sin(seconds * 71 + 2.1);
    return out;
  }

  /** The screen's flash at `time`: the strongest live one; none under reduced motion. */
  screenInto(out: ScreenState, time = this.playback.time): ScreenState {
    out.strength = 0;
    if (this.still) return out;
    for (let i = 0; i < this.flashes.length; i++) {
      const flash = this.flashes[i]!;
      if (time < flash.start || time >= flash.end) continue;
      const strength = flash.strength * (1 - (time - flash.start) / (flash.end - flash.start)) ** 2;
      if (strength > out.strength) {
        out.strength = strength;
        out.colour = flash.colour;
      }
    }
    return out;
  }

  /** How big a floating number is, from EFFECTS.numbers.pop times its size as it starts to its size. */
  numberScale(startTick: number, time = this.playback.time): number {
    const x = (time - startTick) / ticks(EFFECTS.numbers.seconds);
    return x < 0 || x >= 1 ? 1 : 1 + (EFFECTS.numbers.pop - 1) * (1 - easeOut(x));
  }

  /** Whether a unit is stunned at `time`, and if so, for how long it has been and will be, in seconds. */
  stunInto(out: StunState, unit: number, time = this.playback.time): boolean {
    const { stuns, death } = this.playback.history(unit);
    if (death !== null && death <= time) return false;
    for (let i = stuns.length - 1; i >= 0; i--) {
      const stun = stuns[i]!;
      if (stun.tick > time) continue;
      if (time >= stun.endTick) return false;
      out.age = (time - stun.tick) / T;
      out.left = (stun.endTick - time) / T;
      return true;
    }
    return false;
  }

  /** How big a status ring or shell is, from 0 as it starts to 1, and back to 0 as it ends. */
  grow(effect: Timed, seconds: number, time = this.playback.time): number {
    const span = ticks(seconds);
    return easeOut((time - effect.start) / span) * (1 - smooth((time - (effect.end - span)) / span));
  }

  /** How far a shell's pop is, from 1 as a shield comes, to 0. */
  shellPop(shell: Shell, time = this.playback.time): number {
    return kick(time - shell.pop, ticks(EFFECTS.shield.popSeconds), 0.3);
  }

  /**
   * How far a dead unit has broken up, from 0 as it breaks, where it would start to sink,
   * `delaySeconds` after its death (section 5, Death), to 1 once its shards have gone; below 0
   * before, and always below 0 for a living unit.
   */
  shardsShare(unit: number, delaySeconds: number, time = this.playback.time): number {
    const { death } = this.playback.history(unit);
    if (death === null) return -1;
    return (time - death - ticks(delaySeconds)) / ticks(EFFECTS.shards.seconds);
  }

  // Gifts (section 5, Effects, Gifts). Under reduced motion only the rings at the feet show.

  /**
   * Where a team's sweep is at `time`, for the team drawn as the near side (`near`), which decides
   * which way is left to right on screen. Its strength is 0 when it doesn't show.
   */
  sweepInto(out: SweepState, sweep: GiftSweep, near: Team, time = this.playback.time): SweepState {
    const share = (time - sweep.start) / Math.max(1e-6, sweep.end - sweep.start);
    out.dir = near === 'A' ? 1 : -1;
    out.head = sweepHead(clamp01(share), near);
    out.speed = SWEEP_PATH / Math.max(1e-6, sweep.end - sweep.start);
    out.strength = this.still || share < 0 || share >= 1 ? 0 : 1;
    return out;
  }

  /**
   * How a ring at a unit's feet is at `time`: it swells in from GIFT_FX.ring.from to `to` across and
   * fades, over GIFT_FX.ring.seconds from when the sweep passes the unit, or from its Gift under
   * reduced motion, where the sweep doesn't show.
   */
  giftRingInto(out: GiftRingState, ring: GiftRing, near: Team, time = this.playback.time): GiftRingState {
    const { ring: look, sweep } = GIFT_FX;
    const delay = this.still ? 0 : sweepShareAt(ring.x, near) * ticks(sweep.seconds);
    const x = (time - ring.start - delay) / ticks(look.seconds);
    if (x < 0 || x >= 1) {
      out.size = 0;
      out.strength = 0;
      return out;
    }
    const swell = easeOut(x / look.swell);
    out.size = look.from + (look.to - look.from) * swell;
    out.strength = Math.min(1, x / (0.4 * look.swell)) * (1 - easeIn((x - look.swell) / (1 - look.swell)));
    return out;
  }

  /** Seconds since a mana Gift's fireworks set off, or −1 when they don't show (reduced motion). */
  giftSparksAge(sparks: GiftSparks, time = this.playback.time): number {
    if (this.still || time < sparks.start || time >= sparks.end) return -1;
    return (time - sparks.start) / T;
  }

  /** Light of Valinor's column at `time`: dropping, then thinning and fading. Nothing under reduced motion. */
  columnInto(out: ColumnState, column: GiftColumn, time = this.playback.time): ColumnState {
    const { drop, height, thin } = GIFT_FX.column;
    const age = time - column.start;
    out.bottom = height;
    out.width = 1;
    out.strength = 0;
    out.landing = -1;
    if (this.still || age < 0 || time >= column.end) return out;
    const dropTicks = ticks(drop);
    out.bottom = height * (1 - easeIn(age / dropTicks));
    const after = clamp01((age - dropTicks) / Math.max(1e-6, column.end - column.start - dropTicks));
    out.width = 1 - (1 - thin) * smooth(after);
    out.strength = Math.min(1, 0.4 + age / dropTicks) * (1 - after) ** 1.5;
    out.landing = age < dropTicks ? -1 : 1 - after;
    return out;
  }

  /** One of the Horn's rings at `time`: rolling out and fading. Nothing under reduced motion. */
  hornRingInto(out: GiftRingState, ring: HornRing, time = this.playback.time): GiftRingState {
    const x = (time - ring.start) / Math.max(1e-6, ring.end - ring.start);
    if (this.still || x < 0 || x >= 1) {
      out.size = 0;
      out.strength = 0;
      return out;
    }
    out.size = 0.3 + (ring.to - 0.3) * (1 - (1 - x) ** 1.6);
    out.strength = GIFT_FX.horn.strength * Math.min(1, x * 12) * (1 - easeIn(x));
    return out;
  }

  // Recording

  private record(e: CombatEvent): void {
    switch (e.type) {
      case 'gift':
        this.gift(e);
        break;
      case 'attack':
        if (e.ranged) this.shots.push({ source: e.unit, target: e.target, hitTick: e.hitTick });
        break;
      case 'cast':
        this.cast(e);
        break;
      case 'dash': {
        // A Rider's flank charge leaves a ribbon in the Rider trait's colour, and dust (section 5, The flank charge).
        if (e.kind === 'flank') {
          if (e.arriveTick > e.departTick) this.ribbons.push({ start: e.departTick, end: e.arriveTick + ticks(EFFECTS.ribbon.fade), arrive: e.arriveTick, unit: e.unit, colour: EFFECTS.flank.colour, swap: false });
          break;
        }
        // A charge's ribbon, from its cast.
        const cast = this.casting[e.unit];
        if (cast?.charge === true && cast.tick === e.tick) {
          const ribbon: Ribbon = { start: e.departTick, end: e.arriveTick + ticks(EFFECTS.ribbon.fade), arrive: e.arriveTick, unit: e.unit, colour: cast.look.colour, swap: false };
          this.ribbons.push(ribbon);
          cast.owned.push({ effect: ribbon, needs: e.departTick, comes: e.departTick });
        }
        break;
      }
      case 'damage': {
        const { hit, drain, shield } = EFFECTS;
        const lasts = ticks(Math.max(hit.pushSeconds, hit.squashSeconds, drain.hold + drain.seconds, shield.ripple));
        this.hits.push({ start: e.tick, end: e.tick + lasts, target: e.target, source: e.source, lost: e.amount - e.absorbed, absorbed: e.absorbed, push: true });
        if (e.kind === 'ability') this.reach(e.source, e.target, e.tick, e.damageType);
        else if (e.kind === 'attack') this.shotLands(e.source, e.target, e.tick);
        // Trait damage is a flank charge's, which lands with an impact's sparks.
        else if (e.kind === 'trait') this.impact(e.target, e.tick, e.damageType);
        break;
      }
      case 'heal':
        this.reach(e.source, e.target, e.tick, null);
        break;
      case 'shield': {
        this.reach(e.source, e.target, e.tick, null);
        const shell = this.shells.find((s) => s.unit === e.target && s.end > e.tick);
        if (shell === undefined) this.shells.push({ start: e.tick, end: e.expiresTick, unit: e.target, pop: e.tick });
        else {
          shell.end = Math.max(shell.end, e.expiresTick);
          shell.pop = e.tick;
        }
        break;
      }
      case 'status':
        // A buff for the rest of the fight comes from a trait or an item, such as growing power's
        // stack on an Istari as the caster's ability goes off, never from what the ability reaches.
        if (e.expiresTick !== null) this.reach(e.source, e.target, e.tick, null);
        if (e.trait === 'istari' || e.trait === 'rohan') (this.stackTicks[e.trait][e.target] ??= []).push(e.tick);
        // A dead unit shows no status (and the sim gives it none); its marks ended as it died.
        if (this.dead(e.target, e.tick)) break;
        // Buffs for the rest of the fight (traits and items) show nothing.
        if (e.status === 'buff' && e.stat !== null) {
          if (e.expiresTick !== null) this.statusRing(e.target, 'buff', EFFECTS.buff.colours[e.stat as BuffStat], e.tick, e.expiresTick);
        } else if (e.status === 'slow' && e.expiresTick !== null) {
          this.statusRing(e.target, 'slow', EFFECTS.rings.slow, e.tick, e.expiresTick);
        } else if (e.status === 'reduce' && e.expiresTick !== null) {
          this.statusRing(e.target, 'reduce', EFFECTS.rings.reduce, e.tick, e.expiresTick);
        } else if (e.status === 'silence') {
          // A silence that comes while one lasts extends it.
          const end = e.expiresTick ?? Infinity;
          const seal = this.seals.find((s) => s.unit === e.target && s.end > e.tick);
          if (seal === undefined) this.seals.push({ start: e.tick, end, unit: e.target });
          else seal.end = Math.max(seal.end, end);
        }
        break;
      case 'displace':
        this.displace(e);
        break;
      case 'interrupt':
        this.interrupt(e);
        break;
      case 'shrug': {
        (this.shrugTicks[e.unit] ??= []).push(e.tick);
        const feet = e.status === 'knockback' || e.status === 'throw';
        this.shrugFlares.push({ start: e.tick, end: e.tick + ticks(EFFECTS.shrug.seconds), unit: e.unit, source: e.source, feet, seed: this.bursted++ });
        break;
      }
      case 'prey':
        // A new prey takes the mark from the team's last.
        for (const prey of this.preys) if (prey.team === e.team) prey.end = Math.min(prey.end, Math.max(prey.start, e.tick));
        this.preys.push({ start: e.tick, end: Infinity, unit: e.unit, team: e.team });
        break;
      case 'death': {
        const cast = this.casting[e.unit];
        if (cast !== undefined) this.cancel(cast, e.tick);
        this.endStatuses(e.unit, e.tick);
        // A Rider dying on its flank charge stops there, and a unit knocked back or thrown where it died.
        this.stopRibbons(e.unit, e.tick);
        for (const dust of this.knockDust) if (dust.unit === e.unit && dust.arrive > e.tick) dust.arrive = Math.max(dust.start, e.tick);
        for (const thrown of this.thrown) if (thrown.unit === e.unit) cut(thrown, e.tick);
        if (e.executedBy !== null) this.execute(e);
        for (const prey of this.preys) if (prey.unit === e.unit) prey.end = Math.min(prey.end, Math.max(prey.start, e.tick));
        break;
      }
      case 'end':
        this.finish(e.tick);
        break;
      default:
        break;
    }
  }

  /**
   * A Gift acting at tick 0 (section 5, Effects, Gifts): by what it gives, as the Gift data says. Stat
   * Gifts share one sweep a team and one ring a unit, in the highest tier's colour among them; mana
   * Gifts set off fireworks, Light of Valinor drops its columns, and the Horn rolls its rings. A Gift
   * with stats and mana does both. Hands of the King, The Last Alliance and The Fellowship emit none.
   */
  private gift(e: GiftEvent): void {
    const def = GIFTS[e.gift];
    const combat = def.combat;
    if (combat === undefined) return;
    const { tier } = def;
    const colour = GIFT_FX.tiers[tier];
    const { tick } = e;
    const higher = (effect: { tier: GiftTier; colour: number }): void => {
      if (TIER_RANK[tier] <= TIER_RANK[effect.tier]) return;
      effect.tier = tier;
      effect.colour = colour;
    };
    if (combat.stats !== undefined) {
      const { sweep, ring } = GIFT_FX;
      const shared = this.giftSweeps.find((s) => s.team === e.team && s.start === tick);
      if (shared === undefined) this.giftSweeps.push({ start: tick, end: tick + ticks(sweep.seconds), team: e.team, tier, colour });
      else higher(shared);
      for (const unit of e.units) {
        const own = this.giftRings.find((r) => r.unit === unit && r.start === tick);
        if (own !== undefined) {
          higher(own);
          continue;
        }
        const { x } = this.playback.positionInto(at, unit, tick);
        this.giftRings.push({ start: tick, end: tick + ticks(sweep.seconds + ring.seconds), unit, team: e.team, x, tier, colour });
      }
    }
    if (combat.startMana !== undefined) {
      for (const unit of e.units) this.giftSparks.push({ start: tick, end: tick + ticks(GIFT_FX.mana.seconds), unit, colour, seed: this.bursted++ });
    }
    if (combat.startShield !== undefined) {
      for (const unit of e.units) this.giftColumns.push({ start: tick, end: tick + ticks(GIFT_FX.column.seconds), unit });
    }
    if (combat.stunEnemiesSeconds !== undefined) {
      const { horn } = GIFT_FX;
      const { backCentre } = TEAM_HALVES[e.team];
      const enemy = TEAM_HALVES[e.team === 'A' ? 'B' : 'A'];
      let far = 0;
      for (const h of enemy.hexes) far = Math.max(far, Math.hypot(h.x - backCentre.x, h.z - backCentre.z));
      for (let i = 0; i < horn.count; i++) {
        const start = tick + ticks(i * horn.gap);
        this.hornRings.push({ start, end: start + ticks(horn.seconds), team: e.team, x: backCentre.x, z: backCentre.z, to: far + HEX_REACH });
      }
    }
  }

  /** Whether a unit has died by `tick`. */
  private dead(unit: number, tick: number): boolean {
    const { death } = this.playback.history(unit);
    return death !== null && death <= tick;
  }

  /**
   * A unit died on `tick`: its status marks end with it, rather than on its empty hex until the
   * status would have expired. Its rings shrink away over EFFECTS.rings.grow from the death, as they
   * would at their end. Stun stars and shells read the unit's state and history
   * (`stunInto`, and the scene's `shielded`), so they are gone already.
   */
  private endStatuses(unit: number, tick: number): void {
    const shrink = ticks(EFFECTS.rings.grow);
    for (const ring of this.statusRings) if (ring.unit === unit) ring.end = Math.max(ring.start, Math.min(ring.end, tick + shrink));
    const fade = ticks(EFFECTS.silence.grow);
    for (const seal of this.seals) if (seal.unit === unit) seal.end = Math.max(seal.start, Math.min(seal.end, tick + fade));
  }

  /**
   * An ability moved a unit (section 5, Displacement): a knockback's dust, a swap's faint ribbon, or
   * for a throw, the unit flying in place of the boulder, whose lob is cut before it leaves. Its hit's
   * push on the same tick is skipped for a knockback, which already moves it.
   */
  private displace(e: DisplaceEvent): void {
    switch (e.kind) {
      case 'knockback': {
        for (const h of this.hits) if (h.target === e.unit && h.start === e.tick) h.push = false;
        this.knockDust.push({ start: e.tick, end: e.arriveTick + ticks(EFFECTS.knockback.fade), unit: e.unit, arrive: e.arriveTick });
        break;
      }
      case 'swap': {
        const colour = this.lookOf(e.source).colour;
        this.ribbons.push({ start: e.tick, end: e.arriveTick + ticks(EFFECTS.ribbon.fade), arrive: e.arriveTick, unit: e.unit, colour, swap: true });
        break;
      }
      case 'throw': {
        const cast = this.casting[e.source];
        if (cast?.boulder != null) cut(cast.boulder, e.tick);
        this.thrown.push({ start: e.tick, end: e.arriveTick, unit: e.unit, source: e.source, colour: (cast?.look ?? this.lookOf(e.source)).colour });
        break;
      }
    }
  }

  /**
   * A unit executed (section 5, Execute): a slash across it in the executing ability's colour, a
   * burst of dark-red sparks, and a big moment's hit-stop on the executor and the unit, without the
   * shake. Its label's draining chunk is `executeDrain`.
   */
  private execute(e: DeathEvent): void {
    const executor = e.executedBy!;
    const { execute } = EFFECTS;
    this.slashes.push({ start: e.tick, end: e.tick + ticks(execute.seconds), unit: e.unit, executor, colour: this.lookOf(executor).colour, seed: this.bursted });
    this.bursts.push({ start: e.tick, end: e.tick + ticks(execute.sparkSeconds), unit: e.unit, x: 0, y: 0, z: 0, colour: execute.sparks, count: execute.count, speed: execute.speed, seed: this.bursted++, heart: false });
    this.hitStops.push({ start: e.tick, end: e.tick + 2 * HIT_STOP_TICKS, units: [executor, e.unit] });
  }

  /** The look of a unit's ability, from what it is. */
  private lookOf(unit: number): AbilityLook {
    const unitId = this.playback.combat.state.units[unit]?.unitId;
    if (unitId === undefined) return EFFECTS.abilityDefault.physical;
    const ability = abilityOf(unitId);
    return abilityLook(ability?.name ?? '', damageTypeOf(ability));
  }

  /** A ring under a unit, or the one it has of that kind lasting longer. */
  private statusRing(unit: number, kind: StatusRing['kind'], colour: number, tick: number, end: number): void {
    const ring = this.statusRings.find((r) => r.unit === unit && r.kind === kind && r.end > tick);
    if (ring === undefined) this.statusRings.push({ start: tick, end, unit, kind, colour });
    else ring.end = Math.max(ring.end, end);
  }

  /** What a cast shows from its wind-up to its landings, from its aims (sim-spec section 14, Aims). */
  private cast(e: CastEvent): void {
    const { playback } = this;
    const unit = playback.combat.state.units[e.unit]!;
    const look = abilityLook(e.ability, damageTypeOf(abilityOf(unit.unitId)));
    const team = playback.history(e.unit).team ?? unit.team;
    const caster = playback.position(e.unit, e.tick);
    const cast: CastFx = {
      unit: e.unit,
      team,
      look,
      tick: e.tick,
      release: e.releaseTick,
      charge: e.aims.some((aim) => aim.delivery === 'charge'),
      boulder: null,
      landings: [],
      owned: [],
    };
    const own: Own = (list, effect, needs, comes) => {
      list.push(effect);
      cast.owned.push({ effect, needs, comes });
    };
    own(this.gathers, { start: e.tick, end: e.releaseTick + ticks(EFFECTS.gather.fade), unit: e.unit, colour: look.colour, release: e.releaseTick, dropped: null }, Infinity, e.releaseTick);

    for (const aim of e.aims) {
      // Projectiles and lobs that have left land if the caster dies; strikes, dashes and charges need it.
      const flies = aim.delivery === 'projectile' || aim.delivery === 'lob';
      const area = aim.select === 'area' && aim.centre !== null && aim.hexes.some((h) => distance(h.hex, aim.centre!) >= EFFECTS.big.flashRadius);
      for (const h of aim.hexes) this.landing(cast, h.landTick, area || aim.delivery === 'lob', flies ? e.releaseTick : h.landTick);
      for (const u of aim.units) {
        for (let k = 0; k < aim.hits; k++) {
          const land = u.landTick + k * aim.hitGap;
          // A projectile needs its caster until it is loosed: a bounce's at the release, hit `k`'s `k` gaps after.
          const loosed = aim.select === 'bounce' ? e.releaseTick : e.releaseTick + k * aim.hitGap;
          this.landing(cast, land, false, aim.delivery === 'projectile' ? loosed : land);
        }
      }

      if (aim.side === 'ally') {
        // A wave on the ground from the caster through the hexes; the units reached glow as they are.
        if (aim.hexes.length > 0) {
          const centre = aim.centre === null ? caster : hexToWorld(aim.centre);
          const land = aim.hexes[0]!.landTick;
          const { wave } = EFFECTS;
          own(this.rings, { start: land, end: land + ticks(wave.seconds), x: centre.x, z: centre.z, from: 0.3, to: reach(centre, aim.hexes), colour: look.colour, strength: wave.strength }, land, land);
        }
        continue;
      }

      // Telegraph: the hexes, lit until each lands.
      for (const h of aim.hexes) {
        const { x, z } = hexToWorld(h.hex);
        own(this.marks, { start: e.tick, end: h.landTick + ticks(EFFECTS.telegraph.linger), x, z, land: h.landTick, colour: look.colour, team, dropped: null }, flies ? e.releaseTick : h.landTick, h.landTick);
      }

      if (aim.delivery === 'projectile' && aim.units.length > 0) this.projectiles(cast, aim, e, own);
      else if (aim.delivery === 'projectile' && aim.hexes.length > 0) {
        // A line projectile flies along its hexes, from the caster to the last.
        const last = aim.hexes.at(-1)!;
        const to = hexToWorld(last.hex);
        own(this.missiles, { start: e.releaseTick, end: last.landTick, kind: look.projectile ?? 'arrow', colour: look.colour, from: e.unit, to: null, toX: to.x, toZ: to.z, lob: false }, e.releaseTick, last.landTick);
      } else if (aim.delivery === 'lob' && aim.hexes.length > 0) {
        const centre = hexToWorld(aim.centre ?? aim.hexes[0]!.hex);
        const land = aim.hexes[0]!.landTick;
        const lob: Missile = { start: e.releaseTick, end: land, kind: look.projectile ?? 'fireball', colour: look.colour, from: e.unit, to: null, toX: centre.x, toZ: centre.z, lob: true };
        own(this.missiles, lob, e.releaseTick, land);
        if (e.aims.some((a) => a.delivery === 'throw')) cast.boulder = lob;
        const { scorch } = EFFECTS;
        own(this.scorches, { start: land, end: land + ticks(scorch.seconds), x: centre.x, z: centre.z }, e.releaseTick, land);
      }

      // Impact: a shockwave out to the hexes, from the centre; or at each hex of a line or charge as it
      // lands, and of a cone in a sweep out from the caster, so a cone shows its hexes, not a circle.
      if (aim.hexes.length === 0) continue;
      const { shockwave } = EFFECTS;
      const needs = flies ? e.releaseTick : 0;
      if (aim.select === 'line' || aim.select === 'cone') {
        const cone = aim.select === 'cone';
        for (const h of aim.hexes) {
          const { x, z } = hexToWorld(h.hex);
          const start = h.landTick + (cone ? ticks(shockwave.sweep) * Math.max(0, Math.hypot(x - caster.x, z - caster.z) - HEX_SPACING) : 0);
          own(this.rings, { start, end: start + ticks(shockwave.seconds) * 0.7, x, z, from: 0.2, to: 1.1, colour: look.colour, strength: 1 }, needs || h.landTick, h.landTick);
        }
      } else {
        const centre = aim.centre === null ? caster : hexToWorld(aim.centre);
        const land = aim.hexes[0]!.landTick;
        const to = reach(centre, aim.hexes);
        own(this.rings, { start: land, end: land + ticks(shockwave.seconds), x: centre.x, z: centre.z, from: 0.3, to, colour: look.colour, strength: 1 }, needs || land, land);
        // A second ring a moment behind the first, not as far.
        own(this.rings, { start: land + 1.5, end: land + 1.5 + ticks(shockwave.seconds) * 1.2, x: centre.x, z: centre.z, from: 0.3, to: to * 0.85, colour: look.colour, strength: 0.3 }, needs || land, land);
        const heart = aim.delivery === 'lob';
        own(this.bursts, { start: land, end: land + ticks(0.6), unit: null, x: centre.x, y: 0.35, z: centre.z, colour: look.colour, count: Math.min(46, 10 + 6 * aim.hexes.length), speed: 4 + 2 * to, seed: this.bursted++, heart }, needs || land, land);
      }
    }
    this.pending.push(cast);
    this.casting[e.unit] = cast;
  }

  /** An aim of units by projectile: an aim line to each, and one projectile a hit, or a bounce hopping along them. */
  private projectiles(cast: CastFx, aim: CastAim, e: CastEvent, own: Own): void {
    const { look, team } = cast;
    const kind = look.projectile ?? 'arrow';
    const bounce = aim.select === 'bounce';
    for (let i = 0; i < aim.units.length; i++) {
      const u = aim.units[i]!;
      if (!bounce || i === 0) own(this.aimLines, { start: e.tick, end: e.releaseTick, source: e.unit, target: u.unit, colour: look.colour, team, release: e.releaseTick, dropped: null }, Infinity, e.releaseTick);
      if (bounce) {
        // Hop `i` from the unit before, as that one is reached.
        const start = i === 0 ? e.releaseTick : aim.units[i - 1]!.landTick;
        const from = i === 0 ? e.unit : aim.units[i - 1]!.unit;
        own(this.missiles, { start, end: u.landTick, kind, colour: look.colour, from, to: u.unit, toX: 0, toZ: 0, lob: false }, e.releaseTick, u.landTick);
        continue;
      }
      for (let k = 0; k < aim.hits; k++) {
        const start = e.releaseTick + k * aim.hitGap;
        own(this.missiles, { start, end: u.landTick + k * aim.hitGap, kind, colour: look.colour, from: e.unit, to: u.unit, toX: 0, toZ: 0, lob: false }, start, u.landTick + k * aim.hitGap);
      }
    }
  }

  private landing(cast: CastFx, tick: number, flash: boolean, needs: number): void {
    const landing = cast.landings.find((l) => l.tick === tick);
    if (landing === undefined) cast.landings.push({ tick, needs, flash, reached: [], types: [], done: false });
    else {
      landing.flash ||= flash;
      landing.needs = Math.min(landing.needs, needs);
    }
  }

  /** A unit an event of a cast's landing reached: its sparks and glow, and whether the landing is big, come once the tick is over. */
  private reach(source: number, target: number, tick: number, type: DamageType | null): void {
    const cast = this.casting[source];
    const landing = cast?.landings.find((l) => l.tick === tick && !l.done);
    if (landing === undefined) return;
    const i = landing.reached.indexOf(target);
    if (i < 0) {
      landing.reached.push(target);
      landing.types.push(type);
    } else if (type !== null) {
      landing.types[i] = type;
    }
  }

  /**
   * A basic attack hit on `tick`: if it was a ranged one's shot landing, a few sparks and a small
   * glow at the target, in the shot's colour (section 5, Projectiles). A dodged or wasted shot has
   * none, and is dropped once its tick has passed (`settle`).
   */
  private shotLands(source: number, target: number, tick: number): void {
    const i = this.shots.findIndex((s) => s.source === source && s.target === target && s.hitTick === tick);
    if (i < 0) return;
    this.shots.splice(i, 1);
    const unitId = this.playback.combat.state.units[source]?.unitId;
    if (unitId === undefined) return;
    const { colour } = shotLook(unitId);
    const { impact } = EFFECTS.shot;
    const end = tick + ticks(impact.seconds);
    this.bursts.push({ start: tick, end, unit: target, x: 0, y: 0, z: 0, colour, count: impact.count, speed: impact.speed, seed: this.bursted++, heart: false });
    this.glows.push({ start: tick, end, unit: target, x: 0, y: 0, z: 0, colour, size: impact.glow });
  }

  /** An impact's sparks and glow at a unit hit on `tick` outside an ability: a flank charge's. */
  private impact(unit: number, tick: number, type: DamageType): void {
    const { sparks, impactGlow } = EFFECTS;
    this.bursts.push({ start: tick, end: tick + ticks(sparks.seconds), unit, x: 0, y: 0, z: 0, colour: sparks[type], count: sparks.count, speed: sparks.speed, seed: this.bursted++, heart: false });
    this.glows.push({ start: tick, end: tick + ticks(impactGlow.seconds), unit, x: 0, y: 0, z: 0, colour: 0xfff0d0, size: impactGlow.size });
  }

  /** Settles the landings of the ticks processed: sparks and glows at the units they reached, and the big moments. */
  private settle(tick: number): void {
    // Shots that have come and hit nothing: dodged, or wasted on a target gone.
    for (let i = 0; i < this.shots.length; i++) if (this.shots[i]!.hitTick <= tick) this.shots.splice(i--, 1);
    for (let c = 0; c < this.pending.length; c++) {
      const cast = this.pending[c]!;
      let left = 0;
      for (let l = 0; l < cast.landings.length; l++) {
        const landing = cast.landings[l]!;
        if (landing.done) continue;
        if (landing.tick > tick) {
          left++;
          continue;
        }
        landing.done = true;
        this.land(cast, landing);
      }
      if (left === 0) {
        this.pending.splice(c--, 1);
        if (this.casting[cast.unit] === cast) this.casting[cast.unit] = undefined;
      }
    }
  }

  private land(cast: CastFx, landing: Landing): void {
    const { big, sparks, impactGlow } = EFFECTS;
    let enemies = 0;
    for (const unit of landing.reached) if (this.playback.history(unit).team !== cast.team) enemies++;
    const isBig = enemies >= big.units || (enemies > 0 && cast.release - cast.tick >= Math.round(ticks(big.windup)));
    const { tick } = landing;
    for (let i = 0; i < landing.reached.length; i++) {
      const unit = landing.reached[i]!;
      const type = landing.types[i]!;
      if (this.playback.history(unit).team !== cast.team) {
        const colour = type === null ? cast.look.colour : sparks[type];
        this.bursts.push({ start: tick, end: tick + ticks(sparks.seconds), unit, x: 0, y: 0, z: 0, colour, count: isBig ? sparks.bigCount : sparks.count, speed: sparks.speed, seed: this.bursted++, heart: false });
        this.glows.push({ start: tick, end: tick + ticks(impactGlow.seconds), unit, x: 0, y: 0, z: 0, colour: 0xfff0d0, size: isBig ? impactGlow.bigSize : impactGlow.size });
      } else {
        this.glows.push({ start: tick, end: tick + ticks(0.4), unit, x: 0, y: 0, z: 0, colour: cast.look.colour, size: 1.6 });
      }
    }
    if (!isBig) return;
    this.shakes.push({ start: tick, end: tick + ticks(big.shakeSeconds), amplitude: big.shake });
    this.hitStops.push({ start: tick, end: tick + 2 * HIT_STOP_TICKS, units: [cast.unit, ...landing.reached] });
    if (landing.flash) this.flashes.push({ start: tick, end: tick + ticks(big.flashSeconds), colour: cast.look.colour, strength: big.flash });
  }

  /**
   * The caster died on `tick`: what of its cast needed it alive from then on never comes, and what is
   * showing ends. Its projectiles and lobs that have left land anyway, with their impacts: the cast
   * stays pending until they have, and `settle` drops it then.
   */
  private cancel(cast: CastFx, tick: number): void {
    for (const { effect, needs } of cast.owned) if (needs > tick) cut(effect, tick);
    for (const landing of cast.landings) if (landing.needs > tick) landing.done = true;
    this.stopRibbons(cast.unit, tick);
  }

  /**
   * A stun took hold in a cast's wind-up on `e.tick` (section 5, Interrupt): its telegraph, aim lines
   * and glow drop to nothing over DROP_TICKS, its glow breaks into a fizzle, and nothing more of it
   * comes: no release, ribbon, projectile, lob, impact or big moment.
   */
  private interrupt(e: InterruptEvent): void {
    const i = this.pending.findIndex((c) => c.unit === e.unit && c.tick === e.castTick);
    if (i < 0) return;
    const cast = this.pending[i]!;
    const tick = e.tick;
    for (const { effect } of cast.owned) {
      if ('dropped' in effect) {
        const droppable = effect as Droppable;
        droppable.dropped = tick;
        droppable.end = Math.min(droppable.end, tick + DROP_TICKS);
      } else {
        cut(effect, tick);
      }
    }
    for (const landing of cast.landings) landing.done = true;
    this.stopRibbons(cast.unit, tick);
    this.pending.splice(i, 1);
    if (this.casting[cast.unit] === cast) this.casting[cast.unit] = undefined;
    const { fizzle } = EFFECTS.interrupt;
    this.fizzles.push({ start: tick, end: tick + ticks(fizzle.seconds), unit: cast.unit, colour: fizzleColour(cast.look.colour), count: fizzle.count, seed: this.bursted++ });
  }

  /**
   * The fight ended on `tick`, and nothing after it happens: what of each pending cast hasn't come by
   * then never does, and what is showing ends, so none of it plays on in the afterglow. The landings
   * on `tick` itself still settle, and then every pending cast is dropped (`settle`).
   */
  private finish(tick: number): void {
    for (const cast of this.pending) {
      for (const { effect, comes } of cast.owned) if (comes > tick) cut(effect, tick);
      for (const landing of cast.landings) if (landing.tick > tick) landing.done = true;
    }
    this.stopRibbons(null, tick);
  }

  /** A charge stopping on `tick`, a unit's or (for null) every one: its ribbon fades from there. */
  private stopRibbons(unit: number | null, tick: number): void {
    for (const ribbon of this.ribbons) if ((unit === null || ribbon.unit === unit) && ribbon.arrive > tick) ribbon.arrive = Math.max(tick, ribbon.start);
  }
}

/** Adds an effect of a cast to its list, owned by the cast (Owned). */
type Own = <E extends Timed>(list: E[], effect: E, needs: number, comes: number) => void;

/** Ends an effect on `tick`, if it hasn't ended by then; one that hasn't started never shows. */
function cut(effect: Timed, tick: number): void {
  effect.end = Math.min(effect.end, Math.max(tick, effect.start));
}

/** How far a ring from `centre` reaches to cover the hexes: past the furthest hex's centre by about half a hex. */
function reach(centre: Point, hexes: readonly { readonly hex: Hex }[]): number {
  let far = 0;
  for (const h of hexes) {
    const { x, z } = hexToWorld(h.hex);
    far = Math.max(far, Math.hypot(x - centre.x, z - centre.z));
  }
  return far + HEX_REACH;
}

/** Drops the effects that have ended by `time`, or never start (`cut`), in place, so the list stays the same array. */
function prune(list: Timed[], time: number): void {
  let kept = 0;
  for (let i = 0; i < list.length; i++) {
    const effect = list[i]!;
    if (effect.end > time && effect.end > effect.start) list[kept++] = effect;
  }
  list.length = kept;
}

export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function easeOut(x: number): number {
  return 1 - (1 - clamp01(x)) ** 3;
}

export function easeIn(x: number): number {
  return clamp01(x) ** 2;
}

export function smooth(x: number): number {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
}

/** Up fast, then back down, over `span`: a hit's push. Rises over the first `rise` of it, then falls; 0 outside it. */
export function kick(age: number, span: number, rise = 0.18): number {
  const x = age / span;
  if (x < 0 || x >= 1) return 0;
  return x < rise ? easeOut(x / rise) : 1 - smooth((x - rise) / (1 - rise));
}

/** A hash of two numbers to [0, 1), for scattering sparks and shards the same way every time. */
export function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
