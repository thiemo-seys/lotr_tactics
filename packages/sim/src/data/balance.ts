// What the balance runner checks its statistics against (docs/game-spec.md section 11, Balance
// targets). These are targets for measuring balance, not game rules: changing them changes no game.
//
// Each name is judged against the others it is fairly compared with, not against the 4.5 average
// of a lobby, since expensive units, higher breakpoints and later Gifts show up on winning boards:
// a unit against the other units of its cost tier, an active trait against the other traits at the
// same breakpoint (the first, the second and so on), a combined item against the other combined
// items, a Ring of Power against the other Rings of Power, and a Gift against the other Gifts of
// its Gift tier. The reference is the others' figure pooled over their appearances, without the
// name itself, so a name can't pull its own band towards itself. A name is outside its target when
// its figure is further from the reference than `within`.
//
// The band widths and the minimum sample come from the noise in `pnpm balance 200 1`. A final
// place has a standard deviation of about 2.3, so an average place from n appearances has a
// standard error of about 2.3/√n places, and a top-4 rate one of at most 50/√n percentage points.
// At the minimum sample of 300 that is 0.13 places and 2.9 points, and with the reference's own
// noise about 0.14 and 3.1, so the bands, 0.45 places and 10 points, are over 3 standard errors:
// even if all of the hundred or so names a run judges were at the minimum sample, noise alone
// would put one outside its band about once in five runs. The nightly run's 2,500 games give a
// typical unit about 2,400 appearances (0.05 places), a combined item about 3,200 (0.9 points) and
// a Gift about 900 (1.7 points), so there a name outside its band is a real gap. In the 200-game
// run, noise included, units' average places spread 0.25 places (one standard deviation) around
// their cost tiers' and combined items' top-4 rates 4 points around each other's: a band is about
// two of those, so it flags what stands out from the rest rather than the ordinary spread. Gifts
// spread 10 points, so a band of 10 flags many of them, as it should.

export type BalanceStat = 'averagePlace' | 'top4Pct';

export interface BalanceTarget {
  readonly stat: BalanceStat;
  /** How far the figure may be from its reference: places for an average place, percentage points for a top-4 rate. */
  readonly within: number;
}

export interface BalanceTargets {
  /** Names with fewer appearances than this aren't judged, and neither are names whose others have fewer. */
  readonly minSample: number;
  /** Against the other units of the same cost. */
  readonly units: BalanceTarget;
  /** Against the other active traits at the same breakpoint. */
  readonly traits: BalanceTarget;
  /** Against the other combined items. Components left on final boards aren't judged. */
  readonly items: BalanceTarget;
  /** Against the other Rings of Power. */
  readonly rings: BalanceTarget;
  /** Against the other Gifts of the same tier. */
  readonly gifts: BalanceTarget;
  /**
   * A whole game's length in seconds with every step running its full time, from the match
   * runner's timers (docs/server-spec.md section 2) and the fights' lengths, averaged over a run's
   * games: about 30 minutes (docs/design.md section 2).
   */
  readonly gameSeconds: { readonly target: number; readonly within: number };
}

export const BALANCE: BalanceTargets = {
  minSample: 300,
  units: { stat: 'averagePlace', within: 0.45 },
  traits: { stat: 'averagePlace', within: 0.45 },
  items: { stat: 'top4Pct', within: 10 },
  rings: { stat: 'top4Pct', within: 10 },
  gifts: { stat: 'top4Pct', within: 10 },
  gameSeconds: { target: 1800, within: 300 },
};
