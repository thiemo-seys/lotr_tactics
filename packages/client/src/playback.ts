// Plays a fight back in real time and works out what to draw at each moment
// (docs/viewer-spec.md section 5). It also keeps what each unit did, for animation.ts to work out
// which clip it plays at any display time. No Three.js and no DOM, so it can be tested.

import { TICKS_PER_SECOND, type Combat, type CombatEvent, type DamageType, type DisplaceEvent, type Outcome, type SpawnEvent, type Stats, type Team } from '@lotr-tactics/sim';
import { HEX_SPACING, hexToWorld, pointDistance, type Point } from './layout.js';

/** A point the scene writes into, so drawing a frame allocates nothing. */
export interface MutablePoint {
  x: number;
  z: number;
}

/** How long the viewer's own effects last, in ticks of fight time. */
export const EFFECT_TICKS = {
  /** A melee lunge, at its height halfway through, on the blow's `hitTick` (docs/viewer-spec.md section 5). */
  lunge: 6,
  floatingText: 24,
} as const;

/**
 * How floating texts move, in world units: how far one rises over its life, and how far apart the
 * texts on a unit stay at least (`textOffset`), about a line of numbers at the starting camera.
 */
export const FLOATING_TEXT = { rise: 0.9, gap: 0.32 } as const;

/** How far past the final tick display time runs, so effects can finish. */
const AFTERGLOW_TICKS = 30;

/** How far a melee attacker lunges towards its target, as a share of the distance, at least. */
const LUNGE_SHARE = 0.3;

/**
 * How far a melee lunge goes at its height, as a share of the distance `apart` from attacker to
 * target: LUNGE_SHARE of it at a neighbour, and further for a long-melee blow at a target farther
 * off (docs/viewer-spec.md section 5, Melee attacks), so it ends as close to the target as a blow at
 * a neighbour does and the weapon meets it.
 */
export function lungeShare(apart: number): number {
  if (apart <= HEX_SPACING) return LUNGE_SHARE;
  return Math.max(LUNGE_SHARE, 1 - ((1 - LUNGE_SHARE) * HEX_SPACING) / apart);
}

/**
 * How long after a ranged attack its projectile leaves: the attack clip looses the shot 3 ticks in
 * (docs/viewer-spec.md section 4), so the arrow flies from the loose, not from the draw.
 */
export const SHOT_DELAY_TICKS = 3;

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
  /** How far above the others' start it starts, in world units, so it doesn't print over its unit's other texts (`textOffset`). */
  readonly offset: number;
}

/** A melee lunge, from `tick` for EFFECT_TICKS.lunge ticks, at its height on the blow's `hitTick`. */
interface Lunge {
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
 * `held`, of being stunned, knocked back or thrown.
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
   * knockbacks and throws until each arrives, which carry each other on as stuns do.
   */
  readonly held: readonly StunRecord[];
  /** The tick it died on, or null. */
  readonly death: number | null;
}

interface History {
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

const NOTHING: UnitHistory = { team: null, actions: [], steps: [], stuns: [], held: [], death: null };

const NO_POINTS: readonly Point[] = [];

const NO_LUNGES: readonly Lunge[] = [];

/** What `advance` returns when no tick was processed. */
const NO_EVENTS: readonly CombatEvent[] = [];

/** Scratch points for a lunge's ends, so working one out allocates nothing. */
const lungeFrom: MutablePoint = { x: 0, z: 0 };
const lungeTo: MutablePoint = { x: 0, z: 0 };

export class Playback {
  /** Display time in ticks: the last tick processed, plus how far into the next one playback is. */
  time = 0;
  /**
   * The time units' clips follow, in ticks (docs/viewer-spec.md section 5, Animation): display time
   * until the afterglow ends, then running on for as long as the playback is advanced, so that the
   * winners' `victory`, and anyone else's `idle`, play out while the finished fight stays on screen.
   */
  poseTime = 0;
  speed = 1;
  playing = true;
  projectiles: Projectile[] = [];
  texts: FloatingText[] = [];
  /** The fight's end, once it has come. */
  ended: { readonly tick: number; readonly outcome: Outcome } | null = null;
  private readonly histories: History[] = [];
  /** Each unit's stats as it spawned, for its card to mark what buffs and statuses have changed since. */
  readonly starts = new Map<number, Stats>();
  /** How each unit spawned, for where one of the person's fighters stands in the game (tray.ts). */
  readonly spawns = new Map<number, SpawnEvent>();

  constructor(readonly combat: Combat) {
    this.record(combat.events);
  }

  /**
   * Moves display time on by `seconds` of real time, stepping the fight as needed. Returns the new
   * events: a new list only when a tick was processed, so a frame between ticks allocates nothing.
   */
  advance(seconds: number): readonly CombatEvent[] {
    if (!this.playing) return NO_EVENTS;
    // Once the fight has ended, its afterglow and the clips after it play no faster than normal
    // speed, so a fight watched at 2× or 4× still ends with its victory at its own pace.
    this.poseTime += seconds * TICKS_PER_SECOND * (this.combat.isOver() ? Math.min(this.speed, 1) : this.speed);
    this.time = this.poseTime;
    let events = NO_EVENTS;
    while (!this.combat.isOver() && this.combat.tick + 1 <= this.time) events = events.length === 0 ? this.stepOnce() : events.concat(this.stepOnce());
    if (this.combat.isOver()) this.time = Math.min(this.time, this.combat.tick + AFTERGLOW_TICKS);
    this.prune();
    return events;
  }

  /** Steps exactly one tick, for single-stepping while paused. */
  step(): CombatEvent[] {
    if (this.combat.isOver()) return [];
    const events = this.stepOnce();
    this.time = this.combat.tick;
    this.poseTime = this.time;
    this.prune();
    return events;
  }

  /**
   * Where a unit is drawn at display time, part-way through a step or dash. Any time up to the
   * playback's own works, from the unit's steps so far. A unit that dies stays where it was when it
   * died, part-way through a step or dash too, so it dies and breaks up there (docs/viewer-spec.md
   * section 4, Death).
   */
  position(unit: number, time = this.time): Point {
    return this.positionInto({ x: 0, z: 0 }, unit, time);
  }

  /** position(), written into `out`. */
  positionInto<T extends MutablePoint>(out: T, unit: number, time = this.time): T {
    const history = this.histories[unit];
    const death = history?.death ?? null;
    if (death !== null && time > death) time = death;
    const steps = history?.steps ?? NOTHING.steps;
    const step = lastStarted(steps, time);
    if (step !== undefined && time < step.endTick) return along(out, step, time);
    // Before its first step it stands where that step starts, which is where it spawned.
    const at = step?.to ?? steps[0]?.from ?? history?.home ?? hexToWorld(this.combat.state.units[unit]!.hex);
    out.x = at.x;
    out.z = at.z;
    return out;
  }

  /** The extra offset of a melee attacker lunging at its target. */
  lungeOffset(unit: number, time = this.time): Point {
    return this.lungeInto({ x: 0, z: 0 }, unit, time);
  }

  /** lungeOffset(), written into `out`. */
  lungeInto<T extends MutablePoint>(out: T, unit: number, time = this.time): T {
    out.x = 0;
    out.z = 0;
    const history = this.histories[unit];
    // A unit that dies mid-lunge stops there, as it does mid-step.
    const death = history?.death ?? null;
    if (death !== null && time > death) time = death;
    const lunge = lastStarted(history?.lunges ?? NO_LUNGES, time);
    if (lunge === undefined) return out;
    const progress = (time - lunge.tick) / EFFECT_TICKS.lunge;
    if (progress < 0 || progress >= 1) return out;
    const from = this.positionInto(lungeFrom, unit, time);
    const to = this.positionInto(lungeTo, lunge.target, time);
    const share = Math.sin(Math.PI * progress) * lungeShare(Math.hypot(to.x - from.x, to.z - from.z));
    out.x = (to.x - from.x) * share;
    out.z = (to.z - from.z) * share;
    return out;
  }

  /** Where a projectile is: from where it was fired to where its target is now, landing on its hit tick. */
  projectilePosition(projectile: Projectile, time = this.time): Point {
    return this.projectilePositionInto({ x: 0, z: 0 }, projectile, time);
  }

  /** projectilePosition(), written into `out`. */
  projectilePositionInto<T extends MutablePoint>(out: T, projectile: Projectile, time = this.time): T {
    const progress = clamp01((time - projectile.startTick) / (projectile.hitTick - projectile.startTick));
    const to = this.positionInto(out, projectile.target, time);
    out.x = projectile.from.x + (to.x - projectile.from.x) * progress;
    out.z = projectile.from.z + (to.z - projectile.from.z) * progress;
    return out;
  }

  /** What a unit has done so far in the fight. */
  history(unit: number): UnitHistory {
    return this.histories[unit] ?? NOTHING;
  }

  /** From 0 when an effect started to 1 when it ends. */
  progress(startTick: number, durationTicks: number, time = this.time): number {
    return clamp01((time - startTick) / durationTicks);
  }

  private stepOnce(): CombatEvent[] {
    const events = this.combat.step();
    this.record(events);
    return events;
  }

  private record(events: readonly CombatEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case 'spawn': {
          const history = this.historyOf(e.unit);
          history.team = e.team;
          history.home = hexToWorld(e.hex);
          this.spawns.set(e.unit, e);
          const unit = this.combat.state.units[e.unit];
          if (unit !== undefined) this.starts.set(e.unit, { ...unit.stats });
          break;
        }
        case 'move':
          this.addStep(e.unit, { tick: e.tick, endTick: e.arriveTick, dash: false, displace: null, from: hexToWorld(e.from), via: NO_POINTS, to: hexToWorld(e.to) });
          break;
        case 'dash':
          // Emitted at the cast, it sets off at the release: the unit stands on `from` until then.
          this.addStep(e.unit, { tick: e.departTick, endTick: e.arriveTick, dash: true, displace: null, from: hexToWorld(e.from), via: NO_POINTS, to: hexToWorld(e.to) });
          break;
        case 'displace':
          this.displace(e);
          break;
        case 'attack':
          if (e.ranged) {
            const startTick = Math.min(e.tick + SHOT_DELAY_TICKS, e.hitTick - 1);
            this.projectiles.push({ source: e.unit, target: e.target, from: this.position(e.unit, e.tick), startTick, hitTick: e.hitTick });
          } else {
            // At its height when the blow lands.
            this.historyOf(e.unit).lunges.push({ tick: e.hitTick - EFFECT_TICKS.lunge / 2, target: e.target });
          }
          this.addAction(e.unit, e.tick, false);
          break;
        case 'damage': {
          const toHealth = e.amount - e.absorbed;
          if (toHealth > 0) this.addText(e.target, String(toHealth), e.damageType, e.crit, e.tick);
          if (e.absorbed > 0) this.addText(e.target, String(e.absorbed), 'absorbed', e.crit, e.tick);
          break;
        }
        case 'heal':
          this.addText(e.target, `+${e.amount}`, 'heal', false, e.tick);
          break;
        case 'cast':
          // Its wind-up, travel and impact are effects.ts's.
          this.addAction(e.unit, e.tick, true);
          break;
        case 'status':
          // A stun the unit is immune to, or one that doesn't outlast the current one, has no event.
          if (e.status === 'stun') {
            const history = this.historyOf(e.target);
            addStretch(history.stuns, e.tick, e.expiresTick ?? Infinity);
            addStretch(history.held, e.tick, e.expiresTick ?? Infinity);
          }
          break;
        case 'interrupt': {
          // A stun took hold in the cast's wind-up (sim-spec section 10.6, Interrupts): its clip is over,
          // and its dash or charge, which sets off at the release, still to come, never sets off.
          const history = this.historyOf(e.unit);
          const action = history.actions.findLast((a) => a.tick === e.castTick);
          if (action?.cast === true) action.interrupted = e.tick;
          const last = history.steps.at(-1);
          if (last?.dash === true && last.tick > e.tick) history.steps.pop();
          break;
        }
        case 'death': {
          const history = this.historyOf(e.unit);
          history.death = e.tick;
          // A unit that dies before its dash sets off never sets off (sim-spec section 14): it is still
          // on the dash's `from` hex, which the state shows, as nothing moves a dead unit.
          const last = history.steps.at(-1);
          if (last?.dash === true && last.tick >= e.tick && pointDistance(hexToWorld(this.combat.state.units[e.unit]!.hex), last.to) > 1e-6) history.steps.pop();
          break;
        }
        case 'end':
          this.ended = { tick: e.tick, outcome: e.outcome };
          // Nothing after the end happens (sim-spec section 13): a dash still in its caster's wind-up
          // never sets off, though display time runs on through the afterglow. One that set off on the
          // end tick itself has its unit's hex `to` in the state, as for a death above.
          this.histories.forEach((history, unit) => {
            const last = history.steps.at(-1);
            if (last?.dash !== true || last.tick < e.tick) return;
            const state = this.combat.state.units[unit];
            if (last.tick > e.tick || (state !== undefined && pointDistance(hexToWorld(state.hex), last.to) > 1e-6)) history.steps.pop();
          });
          break;
      }
    }
  }

  private historyOf(unit: number): History {
    let history = this.histories[unit];
    if (history === undefined) {
      history = { team: null, home: null, actions: [], steps: [], stuns: [], held: [], lunges: [], death: null };
      this.histories[unit] = history;
    }
    return history;
  }

  /** More attacks on a tick are one action, and a cast on the same tick as an attack wins. */
  private addAction(unit: number, tick: number, cast: boolean): void {
    const { actions } = this.historyOf(unit);
    const last = actions.at(-1);
    if (last?.tick === tick) last.cast ||= cast;
    else actions.push({ tick, cast, interrupted: null });
  }

  /**
   * Keeps the steps in the order they set off, as a dash comes at its cast and sets off later. The
   * later of two steps setting off on one tick replaces the other, as it does for the unit's position.
   */
  private addStep(unit: number, step: StepRecord): void {
    const { steps } = this.historyOf(unit);
    let at = steps.length;
    while (at > 0 && steps[at - 1]!.tick > step.tick) at--;
    if (steps[at - 1]?.tick === step.tick) steps[at - 1] = step;
    else steps.splice(at, 0, step);
  }

  /**
   * An ability moved the unit (docs/viewer-spec.md section 5, Displacement): from where it is drawn
   * on the event's tick, part-way through a move or dash or on its hex, along the rest of its path,
   * taking over from any move or dash under way. A dash still to set off, its caster displaced in its
   * wind-up, sets off from where the unit then is. A knockback or throw holds it in `stun` until it
   * arrives (docs/viewer-spec.md section 5, Animation).
   */
  private displace(e: DisplaceEvent): void {
    const history = this.historyOf(e.unit);
    const path = e.path.map(hexToWorld);
    const step: StepRecord = {
      tick: e.tick,
      endTick: e.arriveTick,
      dash: false,
      displace: e.kind,
      from: this.position(e.unit, e.tick),
      via: path.slice(1, -1),
      to: path.at(-1) ?? this.position(e.unit, e.tick),
    };
    if (e.kind !== 'swap') addStretch(history.held, e.tick, e.arriveTick);
    const { steps } = history;
    let at = steps.length;
    while (at > 0 && steps[at - 1]!.tick > step.tick) at--;
    const same = steps[at - 1];
    if (same?.tick === step.tick) {
      // A dash setting off on the same tick: it came after the displacement if the unit's hex is the
      // dash's destination, and then sets off from where the unit was; otherwise the displacement
      // came after it and takes over.
      const hex = this.combat.state.units[e.unit]?.hex;
      if (same.dash && hex !== undefined && pointDistance(hexToWorld(hex), same.to) < 1e-6 && pointDistance(same.to, step.to) > 1e-6) {
        steps[at - 1] = { ...same, from: step.from, via: NO_POINTS };
        return;
      }
      steps[at - 1] = step;
      at--;
    } else {
      steps.splice(at, 0, step);
    }
    // Dashes still to set off go from where the displacement has carried the unit by then.
    for (let i = at + 1; i < steps.length; i++) {
      const later = steps[i]!;
      if (later.dash) steps[i] = { ...later, from: along({ x: 0, z: 0 }, step, later.tick), via: NO_POINTS };
    }
  }

  private addText(unit: number, text: string, kind: TextKind, big: boolean, startTick: number): void {
    this.texts.push({ unit, text, kind, big, startTick, offset: textOffset(this.texts, unit, startTick) });
  }

  /** Drops effects that have finished. A list stays the same list while none of it has. */
  private prune(): void {
    this.projectiles = unfinished(this.projectiles, projectileEnd, this.time);
    this.texts = unfinished(this.texts, textEnd, this.time);
  }
}

/**
 * How far up a text starting on `unit` at `startTick` starts: the lowest height, from 0 or just
 * above one of the unit's texts still showing, at least FLOATING_TEXT.gap from where each of those
 * is then. All texts rise at the same pace, so they stay that far apart for as long as they show:
 * texts that start together stack upwards, so do those of a multi-hit a few ticks apart, and one
 * that has risen out of the way leaves room below it.
 */
export function textOffset(texts: readonly FloatingText[], unit: number, startTick: number): number {
  const { gap } = FLOATING_TEXT;
  /** Where a text of the unit still showing is as this one starts, or NaN for any other. */
  const height = (t: FloatingText): number => {
    const age = startTick - t.startTick;
    return t.unit === unit && age >= 0 && age < EFFECT_TICKS.floatingText ? t.offset + (FLOATING_TEXT.rise * age) / EFFECT_TICKS.floatingText : NaN;
  };
  let best = Infinity;
  // Candidates: the bottom, and just above each text showing.
  for (let c = -1; c < texts.length; c++) {
    const below = c < 0 ? -gap : height(texts[c]!);
    if (Number.isNaN(below)) continue;
    const y = Math.max(0, below + gap);
    if (y >= best) continue;
    let clear = true;
    for (let i = 0; i < texts.length && clear; i++) clear = !(Math.abs(y - height(texts[i]!)) < gap - 1e-9);
    if (clear) best = y;
  }
  return best;
}

const projectileEnd = (projectile: Projectile) => projectile.hitTick;
const textEnd = (text: FloatingText) => text.startTick + EFFECT_TICKS.floatingText;

/** The effects that haven't ended by `time`: the list itself if none has, so most frames allocate nothing. */
function unfinished<T>(list: T[], end: (effect: T) => number, time: number): T[] {
  for (let i = 0; i < list.length; i++) if (end(list[i]!) <= time) return list.filter((effect) => end(effect) > time);
  return list;
}

/** The angle a unit at `from` turns to face `to`, about the vertical axis. */
export function facing(from: Point, to: Point): number | null {
  return pointDistance(from, to) < 1e-6 ? null : Math.atan2(to.x - from.x, to.z - from.z);
}

/**
 * A stun that starts while the unit is held, or as its stretch ends, carries that stretch on: a stun,
 * a knockback or a throw alike, in `held`.
 */
function addStretch(stretches: { readonly tick: number; endTick: number; readonly starts: number[] }[], tick: number, endTick: number): void {
  if (endTick <= tick) return;
  const last = stretches.at(-1);
  if (last !== undefined && tick <= last.endTick) {
    last.endTick = Math.max(last.endTick, endTick);
    if (last.starts.at(-1) !== tick) last.starts.push(tick);
  } else {
    stretches.push({ tick, endTick, starts: [tick] });
  }
}

/**
 * Where a step, dash or displacement has the unit at `time`, written into `out`: from `from` through
 * `via` to `to`, at an even pace, from its tick to `endTick`.
 */
function along<T extends MutablePoint>(out: T, step: StepRecord, time: number): T {
  const share = clamp01((time - step.tick) / Math.max(1e-9, step.endTick - step.tick));
  const { from, via, to } = step;
  if (via.length === 0) {
    out.x = from.x + (to.x - from.x) * share;
    out.z = from.z + (to.z - from.z) * share;
    return out;
  }
  // The length of the whole path, then where `share` of it falls.
  let total = 0;
  let a = from;
  for (let i = 0; i <= via.length; i++) {
    const b = via[i] ?? to;
    total += pointDistance(a, b);
    a = b;
  }
  let left = share * total;
  a = from;
  for (let i = 0; i <= via.length; i++) {
    const b = via[i] ?? to;
    const length = pointDistance(a, b);
    if (left <= length || i === via.length) {
      const k = length > 1e-9 ? Math.min(1, left / length) : 1;
      out.x = a.x + (b.x - a.x) * k;
      out.z = a.z + (b.z - a.z) * k;
      return out;
    }
    left -= length;
    a = b;
  }
  out.x = to.x;
  out.z = to.z;
  return out;
}

/** The last of a list in tick order to have started by `time`. */
function lastStarted<T extends { readonly tick: number }>(list: readonly T[], time: number): T | undefined {
  let low = 0;
  let high = list.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (list[middle]!.tick <= time) low = middle + 1;
    else high = middle;
  }
  return low > 0 ? list[low - 1] : undefined;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
