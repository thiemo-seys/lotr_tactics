import { isRingOfPower, type GiftId, type ItemId, type TraitId, type UnitId } from '@lotr-tactics/sim';
import type { ActiveTrait, BoardUnit, CouncilPick, SeatRound, SeatSummary } from '../chronicle.js';
import { playedToTheEnd } from '../played-game.js';

export interface StageNumbers {
  readonly stage: number;
  readonly level: number;
  readonly gold: number;
  readonly hp: number;
  readonly rerolls: number;
}

export interface PlayedSeat {
  readonly place: number;
  readonly board: readonly BoardUnit[];
  readonly traits: readonly ActiveTrait[];
  readonly gifts: readonly GiftId[];
  readonly picks: readonly CouncilPick[];
  readonly stages: readonly StageNumbers[];
}

export interface Placing {
  readonly count: number;
  readonly averagePlace: number;
  readonly top4Pct: number;
  readonly winPct: number;
  readonly pickPct: number;
}

export interface Ranked<Id extends string = string> extends Placing {
  readonly id: Id;
}

export interface RankedTrait extends Ranked<TraitId> {
  readonly level: number;
}

export interface BoardGroup extends Placing {
  readonly traits: readonly { readonly trait: TraitId; readonly level: number }[];
  readonly units: readonly UnitId[];
}

export interface StageRow {
  readonly stage: number;
  readonly seats: number;
  readonly level: number;
  readonly gold: number;
  readonly hp: number;
  readonly rerolls: number;
}

export interface PlayStats {
  readonly seats: number;
  readonly units: readonly Ranked<UnitId>[];
  readonly traits: readonly RankedTrait[];
  readonly items: readonly Ranked<ItemId>[];
  readonly rings: readonly Ranked<ItemId>[];
  readonly gifts: readonly Ranked<GiftId>[];
  readonly councilUnits: readonly Ranked<UnitId>[];
  readonly councilItems: readonly Ranked<ItemId>[];
  readonly stages: readonly StageRow[];
  readonly boards: readonly BoardGroup[];
}

const BOARD_TRAITS = 2;
const BOARD_UNITS = 5;

class Tally {
  private count = 0;
  private sum = 0;
  private top4 = 0;
  private wins = 0;

  add(place: number): void {
    this.count++;
    this.sum += place;
    if (place <= 4) this.top4++;
    if (place === 1) this.wins++;
  }

  placing(seats: number): Placing {
    const pct = (n: number, of: number) => (100 * n) / of;
    return {
      count: this.count,
      averagePlace: this.sum / this.count,
      top4Pct: pct(this.top4, this.count),
      winPct: pct(this.wins, this.count),
      pickPct: pct(this.count, seats),
    };
  }
}

class Tallies<Id extends string> {
  private readonly tallies = new Map<Id, Tally>();

  addAll(ids: Iterable<Id>, place: number): void {
    for (const id of new Set(ids)) {
      const tally = this.tallies.get(id) ?? new Tally();
      tally.add(place);
      this.tallies.set(id, tally);
    }
  }

  ranked(seats: number): Ranked<Id>[] {
    return [...this.tallies].map(([id, tally]) => ({ id, ...tally.placing(seats) })).sort(mostPicked((row) => row.id));
  }
}

function mostPicked<T extends { readonly count: number; readonly averagePlace: number }>(key: (row: T) => string): (a: T, b: T) => number {
  return (a, b) => b.count - a.count || a.averagePlace - b.averagePlace || (key(a) < key(b) ? -1 : 1);
}

export function stageNumbers(rounds: readonly SeatRound[]): StageNumbers[] {
  const stages = new Map<number, StageNumbers>();
  for (const { stage, level, gold, hp, rerolls } of rounds) {
    const before = stages.get(stage);
    stages.set(stage, before === undefined ? { stage, level, gold, hp, rerolls } : { ...before, rerolls: before.rerolls + rerolls });
  }
  return [...stages.values()];
}

export function playedSeat(seat: SeatSummary): PlayedSeat | null {
  const { place, board, traits, gifts, picks, rounds } = seat;
  return !playedToTheEnd(seat) || place === null ? null : { place, board, traits, gifts, picks, stages: stageNumbers(rounds) };
}

export function playStats(seats: readonly PlayedSeat[]): PlayStats {
  const units = new Tallies<UnitId>();
  const traits = new Tallies<`${TraitId}/${number}`>();
  const items = new Tallies<ItemId>();
  const rings = new Tallies<ItemId>();
  const gifts = new Tallies<GiftId>();
  const councilUnits = new Tallies<UnitId>();
  const councilItems = new Tallies<ItemId>();
  for (const { place, board, traits: active, gifts: taken, picks } of seats) {
    const held = board.flatMap((unit) => unit.items);
    units.addAll(board.map((unit) => unit.unitId), place);
    traits.addAll(active.map(({ trait, level }) => `${trait}/${level}` as const), place);
    items.addAll(held.filter((item) => !isRingOfPower(item)), place);
    rings.addAll(held.filter(isRingOfPower), place);
    gifts.addAll(taken, place);
    councilUnits.addAll(picks.map((pick) => pick.unitId), place);
    councilItems.addAll(picks.flatMap((pick) => (pick.item === null ? [] : [pick.item])), place);
  }
  const n = seats.length;
  return {
    seats: n,
    units: units.ranked(n),
    traits: traits.ranked(n).map(({ id, ...placing }) => {
      const [trait, level] = id.split('/') as [TraitId, string];
      return { ...placing, id: trait, level: Number(level) };
    }),
    items: items.ranked(n),
    rings: rings.ranked(n),
    gifts: gifts.ranked(n),
    councilUnits: councilUnits.ranked(n),
    councilItems: councilItems.ranked(n),
    stages: stageRows(seats),
    boards: boardGroups(seats),
  };
}

function stageRows(seats: readonly PlayedSeat[]): StageRow[] {
  const byStage = new Map<number, StageNumbers[]>();
  for (const numbers of seats.flatMap((seat) => seat.stages)) byStage.set(numbers.stage, [...(byStage.get(numbers.stage) ?? []), numbers]);
  return [...byStage]
    .sort(([a], [b]) => a - b)
    .map(([stage, rows]) => {
      const mean = (field: 'level' | 'gold' | 'hp' | 'rerolls') => rows.reduce((sum, row) => sum + row[field], 0) / rows.length;
      return { stage, seats: rows.length, level: mean('level'), gold: mean('gold'), hp: mean('hp'), rerolls: mean('rerolls') };
    });
}

function boardGroups(seats: readonly PlayedSeat[]): BoardGroup[] {
  const groups = new Map<string, { traits: BoardGroup['traits']; tally: Tally; units: Map<UnitId, number> }>();
  for (const { place, board, traits } of seats) {
    const main = traits.slice(0, BOARD_TRAITS).map(({ trait, level }) => ({ trait, level }));
    if (main.length === 0) continue;
    const key = main.map(({ trait, level }) => `${trait}/${level}`).sort().join('+');
    const group = groups.get(key) ?? { traits: main, tally: new Tally(), units: new Map<UnitId, number>() };
    group.tally.add(place);
    for (const id of new Set(board.map((unit) => unit.unitId))) group.units.set(id, (group.units.get(id) ?? 0) + 1);
    groups.set(key, group);
  }
  return [...groups.values()]
    .map(({ traits, tally, units }) => ({
      ...tally.placing(seats.length),
      traits,
      units: [...units].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1)).slice(0, BOARD_UNITS).map(([id]) => id),
    }))
    .sort(mostPicked((group) => group.traits.map(({ trait, level }) => `${trait}/${level}`).join('+')));
}

export interface BotNumbers {
  readonly version: string;
  readonly games: number;
  readonly stats: PlayStats;
}
