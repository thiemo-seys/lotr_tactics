// What the pages load first (docs/game-spec.md section 12, Loading): what the opening of a game, round
// 1-1's planning, can show, which the loading screen waits for, and the order the rest loads in behind
// it. Worked out from the sim's data, so it follows the shop's odds, the starting kit and the PvE
// rounds. No Three.js or DOM, so it can be tested.

import { COMPONENTS, MONSTERS, PVE_ROUNDS, SHOP, STARTING_KIT, UNITS, XP, type MonsterId, type UnitId, type UnitState } from '@lotr-tactics/sim';
import { allItemArtUrls, itemArtUrl, tongsArtUrl } from './item-art.js';
import { OPENING } from './load-queue.js';
import { portraitUrl } from './portraits.js';
import { FIGHTER_IDS, isRosterUnit } from './units.js';

type Id = UnitState['unitId'];

/** The priority of what loads last: the monsters of the PvE rounds from stage 6 on, and the summons. */
const LAST = 6;

/** The priority of the item art the opening doesn't show: combined items and the One Ring. */
const LATER_ITEMS = 2;

/** The costs of the units the opening can show: the starting unit's, and those the first shop can roll at the level 1-1 starts at. */
export function openingCosts(): ReadonlySet<number> {
  const level = XP.automatic.find((step) => step.stage === 1 && step.round === 1)?.level ?? 1;
  const odds = SHOP.odds[level - 1] ?? [];
  const costs = new Set<number>(STARTING_KIT.costs);
  odds.forEach((odd, index) => odd > 0 && costs.add(index + 1));
  return costs;
}

/** The stage a monster first fights in, or `LAST` for one only in the rounds from stage 6 on. */
function firstStage(id: MonsterId): number {
  let first = LAST;
  for (const [round, { monsters }] of Object.entries(PVE_ROUNDS)) {
    if (round !== 'later' && monsters.some((monster) => monster.unitId === id)) first = Math.min(first, Number(round.split('-')[0]));
  }
  return first;
}

/**
 * How soon a unit's, monster's or summon's 1★ model loads, lowest first: `OPENING` for what the
 * opening shows, a unit's cost for the other units, a monster's first stage for the other monsters,
 * and last for the summons.
 */
export function modelPriority(id: Id, opening: ReadonlySet<number> = openingCosts()): number {
  if (isRosterUnit(id)) {
    const { cost } = UNITS[id as UnitId];
    return opening.has(cost) ? OPENING : cost;
  }
  if (Object.hasOwn(MONSTERS, id)) return PVE_ROUNDS['1-1'].monsters.some((monster) => monster.unitId === id) ? OPENING : firstStage(id as MonsterId);
  return LAST;
}

/** Every unit, monster and summon with the priority its 1★ model loads at, most urgent first. */
export function modelLoadOrder(): readonly { readonly id: Id; readonly priority: number }[] {
  const opening = openingCosts();
  return FIGHTER_IDS.map((id) => ({ id, priority: modelPriority(id, opening) })).sort((a, b) => a.priority - b.priority);
}

/**
 * Every portrait there is and every item's art, with the priority each loads at: `OPENING` for the
 * portraits of the units the first shop can show and for the item components and Smith's Tongs of
 * the starting kit and 1-1's loot, then the other portraits by their unit's cost, and the combined
 * items' and the One Ring's art.
 */
export function imageLoadOrder(available?: ReadonlySet<string>): readonly { readonly url: string; readonly priority: number }[] {
  const opening = openingCosts();
  const portraits = (Object.keys(UNITS) as UnitId[]).flatMap((id) => {
    const url = portraitUrl(id, available);
    return url === null ? [] : [{ url, priority: modelPriority(id, opening) }];
  });
  const kit = new Set([...COMPONENTS.map(itemArtUrl), tongsArtUrl()]);
  const items = allItemArtUrls().map((url) => ({ url, priority: kit.has(url) ? OPENING : LATER_ITEMS }));
  return [...portraits, ...items].sort((a, b) => a.priority - b.priority);
}
