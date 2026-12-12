import type { Cost } from './units.js';

export const PLAYER = {
  startingHp: 100,
  benchSize: 9,
  maxLevel: 9,
} as const;

export const POOL_COPIES: Readonly<Record<Cost, number>> = { 1: 22, 2: 20, 3: 17, 4: 10, 5: 9 };

export const MERGE_SIZE = 3;

export const COPIES_PER_STAR = [1, MERGE_SIZE, MERGE_SIZE * MERGE_SIZE] as const;

export const SHOP = {
  size: 5,
  rerollCost: 2,
  odds: [
    [100, 0, 0, 0, 0],
    [100, 0, 0, 0, 0],
    [75, 25, 0, 0, 0],
    [55, 30, 15, 0, 0],
    [45, 33, 20, 2, 0],
    [30, 40, 25, 5, 0],
    [19, 35, 35, 10, 1],
    [18, 25, 32, 22, 3],
    [10, 20, 25, 35, 10],
  ] as readonly (readonly number[])[],
} as const;

export const INCOME = {
  base: { '1-1': 3, '1-2': 3, '1-3': 3, '2-1': 4 } as Readonly<Record<string, number>>,
  standard: 5,
  goldPerInterest: 10,
  maxInterest: 5,
  pvpWin: 1,
} as const;

export const STREAK_GOLD: readonly { readonly from: number; readonly gold: number }[] = [
  { from: 2, gold: 1 },
  { from: 4, gold: 2 },
  { from: 5, gold: 3 },
];

export const XP = {
  buyCost: 4,
  buyAmount: 4,
  buyFromLevel: 3,
  perRound: 2,
  perRoundFromStage: 2,
  toLevel: { 4: 6, 5: 10, 6: 20, 7: 36, 8: 48, 9: 76 } as Readonly<Record<number, number>>,
  automatic: [
    { stage: 1, round: 1, level: 2 },
    { stage: 2, round: 1, level: 3 },
  ],
} as const;
