import { UNITS, type UnitId } from '@lotr-tactics/sim';
import type { PlayStats, UnitFights } from '@lotr-tactics/server/stats';
import { compared, percent, type Compared } from './rows.js';

export const FEWEST_BASELINE_FIGHTS = 30;

export const DAMAGE_COLUMNS = ['relativeDealt', 'dealt', 'sharePct', 'relativeTaken', 'healing', 'averagePlace', 'fights'] as const;
export type DamageColumn = (typeof DAMAGE_COLUMNS)[number];
export type DamageNumbers = Readonly<Record<DamageColumn, number | null>> & { readonly count: number };

type Totals = UnitFights['totals'][number];
type Amount = 'dealt' | 'taken';
type Baseline = (id: UnitId, totals: Totals, amount: Amount) => number | null;

export function baselineOf(bots: readonly UnitFights[]): Baseline {
  const keyOf = (id: UnitId, { star, stage }: Totals) => `${UNITS[id].cost}/${star}/${stage}`;
  const similar = new Map<string, { fights: number; dealt: number; taken: number }>();
  for (const { id, totals } of bots) {
    if (!(id in UNITS)) continue;
    for (const each of totals) {
      const before = similar.get(keyOf(id, each)) ?? { fights: 0, dealt: 0, taken: 0 };
      similar.set(keyOf(id, each), { fights: before.fights + each.fights, dealt: before.dealt + each.dealt, taken: before.taken + each.taken });
    }
  }
  return (id, totals, amount) => {
    const found = id in UNITS ? similar.get(keyOf(id, totals)) : undefined;
    return found === undefined || found.fights < FEWEST_BASELINE_FIGHTS ? null : found[amount] / found.fights;
  };
}

function relative(id: UnitId, totals: readonly Totals[], amount: Amount, baseline: Baseline): number | null {
  let actual = 0;
  let expected = 0;
  for (const each of totals) {
    const average = baseline(id, each, amount);
    if (average === null) continue;
    actual += each[amount];
    expected += average * each.fights;
  }
  return expected === 0 ? null : actual / expected;
}

function damageNumbers(stats: PlayStats, baseline: Baseline): (DamageNumbers & { readonly id: UnitId })[] {
  const places = new Map(stats.units.map(({ id, averagePlace }) => [id, averagePlace]));
  return stats.fights.map(({ id, seats, totals }) => {
    const sum = (field: 'fights' | 'dealt' | 'healing' | 'teamDealt') => totals.reduce((total, each) => total + each[field], 0);
    const fights = sum('fights');
    const teamDealt = sum('teamDealt');
    return {
      id,
      count: seats,
      fights,
      dealt: sum('dealt') / fights,
      healing: sum('healing') / fights,
      sharePct: teamDealt === 0 ? null : (100 * sum('dealt')) / teamDealt,
      relativeDealt: relative(id, totals, 'dealt', baseline),
      relativeTaken: relative(id, totals, 'taken', baseline),
      averagePlace: places.get(id) ?? null,
    };
  });
}

export function comparedDamage(people: PlayStats, bots: PlayStats): Compared<DamageNumbers>[] {
  const baseline = baselineOf(bots.fights);
  return compared(damageNumbers(people, baseline), damageNumbers(bots, baseline), ({ id }) => id);
}

export function damageText(numbers: DamageNumbers | null, column: DamageColumn): string {
  const value = numbers?.[column] ?? null;
  if (column === 'fights') return (value ?? 0).toLocaleString('en');
  if (column === 'sharePct') return percent(value);
  if (value === null) return '–';
  if (column === 'averagePlace') return value.toFixed(2);
  return column === 'relativeDealt' || column === 'relativeTaken' ? `${value.toFixed(2)}×` : Math.round(value).toLocaleString('en');
}
