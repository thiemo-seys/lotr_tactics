import { Fight, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { GiftId } from '../src/data/gifts.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import type { Star, Team } from '../src/types.js';
import { input, ofType, placed, stepTo } from './helpers.js';

export const a = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, col, row, star, items);
export const b = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, 6 - col, 7 - row, star, items);
export const bearing = (unit: PlacedUnit, ring: number): PlacedUnit => ({ ...unit, ring });

export function unitOf(fight: Fight, unitId: string, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

export function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

export function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

export function setHealth(unit: UnitState, health: number): void {
  Object.assign(unit, { health });
}

export type Damage = Extract<CombatEvent, { type: 'damage' }> & { readonly savedBy: number | null; readonly poison: boolean };
export const damagesOf = (events: readonly CombatEvent[]): Damage[] => ofType(events, 'damage') as Damage[];
export const poisonDamagesOf = (events: readonly CombatEvent[]): Damage[] => damagesOf(events).filter((e) => e.poison === true);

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

export function statusEvent(tick: number, source: UnitState, target: UnitState, status: string, value: number | null, expiresTick: number) {
  return { type: 'status', tick, source: source.id, target: target.id, status, stat: null, value, expiresTick, trait: null };
}

export function healed(tick: number, source: UnitState, target: UnitState, amount: number, gift: GiftId | null = null) {
  return { type: 'heal', tick, source: source.id, target: target.id, amount, gift };
}

export function healsOn(events: readonly CombatEvent[], unit: UnitState): [number, number][] {
  return ofType(events, 'heal').flatMap((e) => (e.target === unit.id ? [[e.tick, e.amount] as [number, number]] : []));
}

export interface PoisonView {
  readonly source: number;
  readonly value: number;
  readonly expiresTick: number;
}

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
  readonly shelobs: readonly UnitState[];
  readonly shelob: UnitState;
  readonly events: CombatEvent[];
  to(tick: number): CombatEvent[];
}

export interface StageOptions {
  readonly casts?: readonly number[];
  readonly hold?: number;
  readonly free?: Readonly<Record<string, number>>;
  readonly fill?: readonly string[];
  readonly keepShelob?: boolean;
  readonly gifts?: readonly GiftId[];
  readonly prepare?: (fight: Fight) => void;
}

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
