export type BalanceStat = 'averagePlace' | 'top4Pct';

export interface BalanceTarget {
  readonly stat: BalanceStat;
  readonly within: number;
}

export interface FirstGameTarget {
  readonly averagePlace: { readonly min: number; readonly max: number };
  readonly minTop4Pct: number;
}

export interface BalanceTargets {
  readonly minSample: number;
  readonly units: BalanceTarget;
  readonly traits: BalanceTarget;
  readonly items: BalanceTarget;
  readonly rings: BalanceTarget;
  readonly gifts: BalanceTarget;
  readonly gameSeconds: { readonly target: number; readonly within: number };
  readonly firstGame: FirstGameTarget;
}

export const BALANCE: BalanceTargets = {
  minSample: 300,
  units: { stat: 'averagePlace', within: 0.45 },
  traits: { stat: 'averagePlace', within: 0.45 },
  items: { stat: 'top4Pct', within: 10 },
  rings: { stat: 'top4Pct', within: 10 },
  gifts: { stat: 'top4Pct', within: 10 },
  gameSeconds: { target: 1800, within: 300 },
  firstGame: { averagePlace: { min: 1.8, max: 2.6 }, minTop4Pct: 85 },
};
