import type { UnitId } from '@lotr-tactics/sim';

export const PORTRAIT_FRAMING: Partial<Record<UnitId, { zoom?: number; lift?: number; shift?: number; rise?: number }>> = {
  gorbag: { lift: -0.1 },
  grishnakh: { lift: -0.1 },
  lurtz: { lift: -0.05 },
  ugluk: { lift: -0.25 },
  gothmog: { lift: -0.2 },
  sharku: { lift: -0.3 },
  sauron: { lift: -0.1 },
  treebeard: { zoom: 1.35, lift: -0.2 },
  'olog-hai': { zoom: 0.65, lift: -0.2 },
  shelob: { zoom: 0.6, lift: -0.47, shift: 0.35, rise: -0.3 },
};
