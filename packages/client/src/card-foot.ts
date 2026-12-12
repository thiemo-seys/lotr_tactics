import { MERGE_SIZE, type Star } from '@lotr-tactics/sim';

export const THREE_STAR_LEAVES_SHOP = 'Your shop no longer offers it while you own it at 3★.';

export function shopperFoot(owned: readonly Star[]): string[] {
  if (owned.length === 0) return [];
  const ones = owned.filter((s) => s === 1).length;
  const short = ones % MERGE_SIZE;
  const more = ones === 0 ? '' : short === 0 ? ' · they make a 2★ once the fight ends' : ` · ${MERGE_SIZE - short} more for 2★`;
  return [`You own ${owned.length}${more}`];
}

export function ownedFoot(star: Star, ring: number | null, yours: boolean): string[] {
  return [...(ring === null ? [] : [`Bears the One Ring, at Corruption ${ring}.`]), ...(yours && star === 3 ? [THREE_STAR_LEAVES_SHOP] : [])];
}
