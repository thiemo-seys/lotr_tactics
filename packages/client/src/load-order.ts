import { COMPONENTS, MONSTERS, PVE_ROUNDS, SHOP, STARTING_KIT, UNITS, XP, type MonsterId, type UnitId, type UnitState } from '@lotr-tactics/sim';
import { allItemArtUrls, itemArtUrl, tongsArtUrl } from './item-art.js';
import { OPENING } from './load-queue.js';
import { portraitUrl } from './portraits.js';
import { FIGHTER_IDS, isRosterUnit } from './units.js';

type Id = UnitState['unitId'];

const LAST = 6;

const LATER_ITEMS = 2;

export function openingCosts(): ReadonlySet<number> {
  const level = XP.automatic.find((step) => step.stage === 1 && step.round === 1)?.level ?? 1;
  const odds = SHOP.odds[level - 1] ?? [];
  const costs = new Set<number>(STARTING_KIT.costs);
  odds.forEach((odd, index) => odd > 0 && costs.add(index + 1));
  return costs;
}

function firstStage(id: MonsterId): number {
  let first = LAST;
  for (const [round, { monsters }] of Object.entries(PVE_ROUNDS)) {
    if (round !== 'later' && monsters.some((monster) => monster.unitId === id)) first = Math.min(first, Number(round.split('-')[0]));
  }
  return first;
}

export function modelPriority(id: Id, opening: ReadonlySet<number> = openingCosts()): number {
  if (isRosterUnit(id)) {
    const { cost } = UNITS[id as UnitId];
    return opening.has(cost) ? OPENING : cost;
  }
  if (Object.hasOwn(MONSTERS, id)) return PVE_ROUNDS['1-1'].monsters.some((monster) => monster.unitId === id) ? OPENING : firstStage(id as MonsterId);
  return LAST;
}

export function modelLoadOrder(): readonly { readonly id: Id; readonly priority: number }[] {
  const opening = openingCosts();
  return FIGHTER_IDS.map((id) => ({ id, priority: modelPriority(id, opening) })).sort((a, b) => a.priority - b.priority);
}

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
