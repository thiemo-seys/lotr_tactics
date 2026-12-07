// Set-ups for roster slice D's fight tests (poison.test.ts and wounded.test.ts): Shelob's Sting of
// Shelob, the poison and Wounded (docs/sim-spec.md sections 2, 9.1, 9.2, 10.3, 10.5, 10.6, 12.1 and 14).
//
// Written from the spec before the build: `shelob`, the `poison` and `wounded` statuses, `damage`'s
// `poison` and `statuses.poisons()` and `statuses.wounded()` are read through casts, so that the tests
// compile before the data and the types have them.
//
// Boards are given in board coordinates: `b` places a team B unit by its board hex (sim-spec 5). Axial
// coordinates in comments are (q, r), with q = col − (row − (row & 1)) / 2.

import { Fight, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { GiftId } from '../src/data/gifts.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import type { Star, Team } from '../src/types.js';
import { input, ofType, placed, stepTo } from './helpers.js';

export const a = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, col, row, star, items);
export const b = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, 6 - col, 7 - row, star, items);
/** The One Ring's bearer, at Corruption `ring` (sim-spec 12.6). */
export const bearing = (unit: PlacedUnit, ring: number): PlacedUnit => ({ ...unit, ring });

export function unitOf(fight: Fight, unitId: string, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

/** Stuns a unit, from itself, so that it acts again on `tick` (its stun's expiry tick, sim-spec 12.1). */
export function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

export function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

export function setHealth(unit: UnitState, health: number): void {
  Object.assign(unit, { health });
}

/** A `damage` event with `savedBy` and, with roster slice D, `poison` (sim-spec 14). */
export type Damage = Extract<CombatEvent, { type: 'damage' }> & { readonly savedBy: number | null; readonly poison: boolean };
export const damagesOf = (events: readonly CombatEvent[]): Damage[] => ofType(events, 'damage') as Damage[];
/** The `damage` events of poisons, `poison` true. */
export const poisonDamagesOf = (events: readonly CombatEvent[]): Damage[] => damagesOf(events).filter((e) => e.poison === true);

/** The `damage` event sim-spec 9.1 and 14 give a poison's damage: kind `ability`, true damage, no crit, `poison` true. */
export function poisonHit(tick: number, source: UnitState, target: UnitState, amount: number, more: { absorbed?: number; savedBy?: UnitState } = {}) {
  return {
    type: 'damage',
    tick,
    source: source.id,
    target: target.id,
    amount,
    absorbed: more.absorbed ?? 0,
    damageType: 'true',
    crit: false,
    kind: 'ability',
    savedBy: more.savedBy?.id ?? null,
    poison: true,
  };
}

/** A `status` event with `stat` and `trait` null (sim-spec 14), such as a stun, a `poison` or a `wounded`. */
export function statusEvent(tick: number, source: UnitState, target: UnitState, status: string, value: number | null, expiresTick: number) {
  return { type: 'status', tick, source: source.id, target: target.id, status, stat: null, value, expiresTick, trait: null };
}

export function healed(tick: number, source: UnitState, target: UnitState, amount: number, gift: GiftId | null = null) {
  return { type: 'heal', tick, source: source.id, target: target.id, amount, gift };
}

/** [tick, amount] of each `heal` event on `unit`. */
export function healsOn(events: readonly CombatEvent[], unit: UnitState): [number, number][] {
  return ofType(events, 'heal').flatMap((e) => (e.target === unit.id ? [[e.tick, e.amount] as [number, number]] : []));
}

/** A poison on a unit as `statuses.poisons()` gives it (sim-spec 12.1, with roster slice D). */
export interface PoisonView {
  readonly source: number;
  readonly value: number;
  readonly expiresTick: number;
}

/** A unit's Wounded as `statuses.wounded()` gives it: its source, percent (`pct`) and expiry (sim-spec 12.1). */
export interface WoundedView {
  readonly source: number;
  readonly pct: number;
  readonly expiresTick: number;
}

export function poisonsOn(unit: UnitState): readonly PoisonView[] {
  return (unit.statuses as unknown as { poisons(): readonly PoisonView[] }).poisons();
}

export function woundedOn(unit: UnitState): WoundedView | null {
  return (unit.statuses as unknown as { wounded(): WoundedView | null }).wounded();
}

export interface Staged {
  readonly fight: Fight;
  /** Team A's Shelobs, in action-slot order. */
  readonly shelobs: readonly UnitState[];
  /** The first of them. */
  readonly shelob: UnitState;
  /** Every event from tick 1 on, as `to` steps. */
  readonly events: CombatEvent[];
  /** Steps the fight to `tick`, stunning each Shelob from her release until `hold`, and returns `events`. */
  to(tick: number): CombatEvent[];
}

export interface StageOptions {
  /** The tick each of team A's Shelobs, in action-slot order, casts on, with full mana. One left out doesn't cast. Default: the first on tick 1. */
  readonly casts?: readonly number[];
  /** Every other unit is stunned until this tick, and each Shelob from her release. Default 400. */
  readonly hold?: number;
  /** Units, by id, stunned only until the tick given (none at all for 0 or 1) rather than until `hold`. */
  readonly free?: Readonly<Record<string, number>>;
  /** Units, by id, given full mana at tick 0, so they cast at their first act. */
  readonly fill?: readonly string[];
  /** Leave the Shelobs free after their releases. */
  readonly keepShelob?: boolean;
  /** Team B's Gifts. */
  readonly gifts?: readonly GiftId[];
  /** Runs on tick 0, after the stuns. */
  readonly prepare?: (fight: Fight) => void;
}

/**
 * Team A's Shelobs cast Sting of Shelob on their `casts` ticks, each releasing 15 ticks later (0.5 s,
 * sim-spec 10.6). Every other unit is stunned until `hold`, apart from the `free` ones.
 */
export function stage(A: readonly PlacedUnit[], B: readonly PlacedUnit[], options: StageOptions = {}): Staged {
  const { casts = [1], hold = 400, free = {}, fill: filled = [] } = options;
  const fight = new Fight({ ...input(A, B), gifts: { A: [], B: options.gifts ?? [] } });
  const shelobs = fight.state.units.filter((u) => (u.unitId as string) === 'shelob' && u.team === 'A');
  for (const unit of fight.state.units) {
    const i = shelobs.indexOf(unit);
    const until = i >= 0 ? (casts[i] ?? hold) : (free[unit.unitId] ?? hold);
    if (until > 1) stunUntil(fight, unit, until);
    if (i >= 0 ? casts[i] !== undefined : filled.includes(unit.unitId)) fill(unit);
  }
  options.prepare?.(fight);
  const releases = casts.map((t) => t + 15);
  const events: CombatEvent[] = [];
  const to = (tick: number): CombatEvent[] => {
    while (fight.tick < tick) {
      events.push(...stepTo(fight, fight.tick + 1));
      if (options.keepShelob === true) continue;
      shelobs.forEach((s, i) => {
        if (fight.tick === releases[i]) stunUntil(fight, s, hold);
      });
    }
    return events;
  };
  return { fight, shelobs, shelob: shelobs[0]!, events, to };
}
