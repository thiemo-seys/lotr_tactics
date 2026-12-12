import { COMPONENTS, type ItemId } from '../data/items.js';
import { COUNCIL } from '../data/rounds.js';
import type { UnitId } from '../data/units.js';
import { randomInt, shuffle, type Rng } from '../rng.js';
import type { Pool } from './pool.js';
import { councilCosts } from './schedule.js';

export interface CouncilOption {
  unitId: UnitId;
  item: ItemId | null;
  ring: boolean;
  pickedBy: number | null;
}

export function rollCouncilOptions(pool: Pool, stage: number, rng: Rng): CouncilOption[] {
  const options: CouncilOption[] = [];
  for (let i = 0; i < COUNCIL.options; i++) {
    const costs = councilCosts(stage).filter((cost) => pool.countOfCost(cost) > 0);
    if (costs.length === 0) break;
    const unitId = pool.takeOfCost(costs[randomInt(rng, costs.length)]!, rng);
    options.push({ unitId, item: COMPONENTS[randomInt(rng, COMPONENTS.length)]!, ring: false, pickedBy: null });
  }
  return options;
}

/** The groups that pick in turn: by HP, lowest first, ties in a seeded order, in groups of two. */
export function pickGroups(players: readonly { readonly seat: number; readonly hp: number }[], rng: Rng): number[][] {
  const order = shuffle(rng, players).sort((a, b) => a.hp - b.hp);
  const groups: number[][] = [];
  for (let i = 0; i < order.length; i += COUNCIL.groupSize) groups.push(order.slice(i, i + COUNCIL.groupSize).map((p) => p.seat));
  return groups;
}
