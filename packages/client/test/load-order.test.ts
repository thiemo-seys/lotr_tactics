import { COMPONENTS, MONSTERS, PVE_ROUNDS, SHOP, STARTING_KIT, SUMMONS, UNITS, type MonsterId, type UnitId } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { allItemArtUrls, itemArtUrl, tongsArtUrl } from '../src/item-art.js';
import { imageLoadOrder, modelLoadOrder, modelPriority, openingCosts } from '../src/load-order.js';
import { OPENING } from '../src/load-queue.js';
import { portraitUrl } from '../src/portraits.js';
import { FIGHTER_IDS } from '../src/units.js';

// What the pages load first (docs/game-spec.md section 12, Loading): what round 1-1's planning can show,
// which the loading screen waits for, then the rest, units by cost, monsters by the stage they first
// fight in, and the summons last.

const UNIT_IDS = Object.keys(UNITS) as UnitId[];

describe("a game's opening", () => {
  it("shows the starting unit's costs and those the first shop rolls at level 2, 1-1's level", () => {
    expect([...openingCosts()].sort()).toEqual([1]);
    expect(STARTING_KIT.costs.every((cost) => openingCosts().has(cost))).toBe(true);
    SHOP.odds[1]!.forEach((odd, index) => expect(openingCosts().has(index + 1)).toBe(odd > 0));
  });

  it('waits for the models of the units of those costs and of the monsters 1-1 fights, and no others', () => {
    const opening = modelLoadOrder().filter(({ priority }) => priority === OPENING).map(({ id }) => id);
    const monsters = new Set(PVE_ROUNDS['1-1'].monsters.map((monster) => monster.unitId));
    expect(opening.sort()).toEqual([...UNIT_IDS.filter((id) => UNITS[id].cost === 1), ...monsters].sort());
  });

  it("waits for the 1-costs' portraits, the components' art and Smith's Tongs', and no other image", () => {
    const opening = imageLoadOrder().filter(({ priority }) => priority === OPENING).map(({ url }) => url);
    const portraits = UNIT_IDS.filter((id) => UNITS[id].cost === 1).flatMap((id) => portraitUrl(id) ?? []);
    expect(opening.sort()).toEqual([...portraits, ...COMPONENTS.map(itemArtUrl), tongsArtUrl()].sort());
  });
});

describe('the load order', () => {
  it('has every unit, monster and summon once, most urgent first', () => {
    const order = modelLoadOrder();
    expect(order.map(({ id }) => id).sort()).toEqual([...FIGHTER_IDS].sort());
    for (let i = 1; i < order.length; i++) expect(order[i]!.priority).toBeGreaterThanOrEqual(order[i - 1]!.priority);
  });

  it('loads the other units by cost, the monsters by the stage they first fight in, and the summons last', () => {
    for (const id of UNIT_IDS) if (UNITS[id].cost > 1) expect(modelPriority(id)).toBe(UNITS[id].cost);
    expect(modelPriority('goblin-archer')).toBe(1);
    expect(modelPriority('warg')).toBe(2);
    expect(modelPriority('mumak')).toBe(5);
    expect(modelPriority('balrog')).toBe(6);
    for (const id of Object.keys(MONSTERS) as MonsterId[]) expect(modelPriority(id)).toBeLessThanOrEqual(6);
    for (const id of Object.keys(SUMMONS) as (keyof typeof SUMMONS)[]) expect(modelPriority(id)).toBe(6);
  });

  it('has every portrait there is and every item chip once', () => {
    const urls = imageLoadOrder().map(({ url }) => url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls.sort()).toEqual([...UNIT_IDS.flatMap((id) => portraitUrl(id) ?? []), ...allItemArtUrls()].sort());
    expect(imageLoadOrder(new Set()).some(({ url }) => url.includes('portraits/'))).toBe(false);
  });
});
