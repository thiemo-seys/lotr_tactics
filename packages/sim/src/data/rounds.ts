import type { Cost } from './units.js';

export type RoundType = 'council' | 'pvp' | 'pve';

export const PLAYERS = { min: 2, max: 8 } as const;

export const SCHEDULE: { readonly firstStage: readonly RoundType[]; readonly laterStages: readonly RoundType[] } = {
  firstStage: ['pve', 'pve', 'pve'],
  laterStages: ['pvp', 'pvp', 'pvp', 'council', 'pvp', 'pvp', 'pve'],
};

export const STAGE_DAMAGE: readonly number[] = [0, 2, 5, 8, 10, 12, 17];

export const SURVIVOR_DAMAGE = [1, 2, 3] as const;

export const STARTING_KIT = {
  costs: [1] as readonly Cost[],
  components: 1,
  tongs: 1,
} as const;

export const COUNCIL = {
  options: 9,
  groupSize: 2,
  costs: [[1], [1, 2], [2, 3], [3, 4], [3, 4, 5]] as readonly (readonly Cost[])[],
  ringsOfPower: { fromStage: 2, options: 2 },
} as const;

export const MATCHMAKING = {
  recentOpponents: 3,
} as const;
