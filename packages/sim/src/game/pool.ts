import { COPIES_PER_STAR, POOL_COPIES, SHOP } from '../data/economy.js';
import { UNITS, type Cost, type UnitId } from '../data/units.js';
import { pickWeighted, type Rng } from '../rng.js';
import type { Star } from '../types.js';
import type { OwnedUnit } from './places.js';

export const UNIT_IDS = Object.keys(UNITS) as UnitId[];

const COSTS: readonly Cost[] = [1, 2, 3, 4, 5];

const UNITS_BY_COST: Readonly<Record<Cost, readonly UnitId[]>> = {
  1: UNIT_IDS.filter((id) => UNITS[id].cost === 1),
  2: UNIT_IDS.filter((id) => UNITS[id].cost === 2),
  3: UNIT_IDS.filter((id) => UNITS[id].cost === 3),
  4: UNIT_IDS.filter((id) => UNITS[id].cost === 4),
  5: UNIT_IDS.filter((id) => UNITS[id].cost === 5),
};

const TOP_STAR = COPIES_PER_STAR.length as Star;

const NOTHING_LEFT_OUT: ReadonlySet<UnitId> = new Set();

export function copiesIn(star: Star): number {
  return COPIES_PER_STAR[star - 1]!;
}

export function leftOutOfShop(owner: {
  readonly bench: readonly (OwnedUnit | null)[];
  readonly board: readonly (OwnedUnit | null)[];
}): ReadonlySet<UnitId> {
  const ids = new Set<UnitId>();
  for (const unit of [...owner.board, ...owner.bench]) if (unit !== null && unit.star === TOP_STAR) ids.add(unit.unitId);
  return ids;
}

export class Pool {
  private readonly copies = new Map<UnitId, number>(UNIT_IDS.map((id) => [id, POOL_COPIES[UNITS[id].cost]]));

  count(unitId: UnitId): number {
    return this.copies.get(unitId)!;
  }

  offerable(unitId: UnitId, leftOut: ReadonlySet<UnitId> = NOTHING_LEFT_OUT): number {
    return leftOut.has(unitId) ? 0 : this.count(unitId);
  }

  countOfCost(cost: Cost, leftOut: ReadonlySet<UnitId> = NOTHING_LEFT_OUT): number {
    let total = 0;
    for (const id of UNITS_BY_COST[cost]) total += this.offerable(id, leftOut);
    return total;
  }

  take(unitId: UnitId, copies = 1): void {
    const left = this.count(unitId) - copies;
    if (left < 0) throw new Error(`The pool has no ${copies} copies of ${unitId} left.`);
    this.copies.set(unitId, left);
  }

  put(unitId: UnitId, copies = 1): void {
    this.copies.set(unitId, this.count(unitId) + copies);
  }

  rollShopSlot(level: number, rng: Rng, leftOut: ReadonlySet<UnitId> = NOTHING_LEFT_OUT): UnitId | null {
    const odds = SHOP.odds[level - 1]!;
    const costIndex = pickWeighted(
      rng,
      COSTS.map((cost, i) => (this.countOfCost(cost, leftOut) > 0 ? odds[i]! : 0)),
    );
    return costIndex < 0 ? null : this.takeOfCost(COSTS[costIndex]!, rng, leftOut);
  }

  takeOfCostOrLower(cost: Cost, rng: Rng, leftOut: ReadonlySet<UnitId>): UnitId | null {
    for (let c = cost; c >= 1; c--) if (this.countOfCost(c as Cost, leftOut) > 0) return this.takeOfCost(c as Cost, rng, leftOut);
    return null;
  }

  takeOfCost(cost: Cost, rng: Rng, leftOut: ReadonlySet<UnitId> = NOTHING_LEFT_OUT): UnitId {
    const ids = UNITS_BY_COST[cost];
    const index = pickWeighted(rng, ids.map((id) => this.offerable(id, leftOut)));
    if (index < 0) throw new Error(`The pool has no ${cost}-cost units left.`);
    const unitId = ids[index]!;
    this.take(unitId);
    return unitId;
  }
}
