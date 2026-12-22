export const STATS_PAGES = ['play', 'use', 'health'] as const;
export type StatsPage = (typeof STATS_PAGES)[number];

const PERIODS = ['7', '30', '90', 'all', 'custom'] as const;
export type Period = (typeof PERIODS)[number];

export interface View {
  readonly page: StatsPage;
  readonly section: string;
  readonly period: Period;
  readonly from: string;
  readonly to: string;
  readonly version: string;
  readonly kind: string;
}

const DEFAULTS: View = { page: 'play', section: '', period: '30', from: '', to: '', version: '', kind: '' };

export function viewOf(hash: string): View {
  const given = new URLSearchParams(hash.replace(/^#/, ''));
  const oneOf = <T extends string>(values: readonly T[], value: string | null, otherwise: T): T => values.find((v) => v === value) ?? otherwise;
  return {
    page: oneOf(STATS_PAGES, given.get('page'), DEFAULTS.page),
    section: given.get('section') ?? '',
    period: oneOf(PERIODS, given.get('period'), DEFAULTS.period),
    from: given.get('from') ?? '',
    to: given.get('to') ?? '',
    version: given.get('version') ?? '',
    kind: given.get('kind') ?? '',
  };
}

export function hashOf(view: View): string {
  const changed = (Object.entries(view) as [keyof View, string][]).filter(([key, value]) => value !== DEFAULTS[key]);
  return `#${new URLSearchParams(changed).toString()}`;
}

export function statsQuery(view: View, today: string, zone: string): string {
  const query = new URLSearchParams({ zone });
  const [from, to] =
    view.period === 'custom' ? [view.from, view.to] : view.period === 'all' ? ['', ''] : [daysAfter(today, 1 - Number(view.period)), ''];
  for (const [key, value] of Object.entries({ from, to, version: view.version, kind: view.kind })) if (value !== '') query.set(key, value);
  return `/api/stats/${view.page}?${query.toString()}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function daysAfter(day: string, days: number): string {
  return new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
}
