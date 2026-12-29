import { GIFTS, ITEMS, TRAITS, UNITS, type GiftId, type ItemId, type TraitId, type UnitId } from '@lotr-tactics/sim';
import { FPS_STEPS, LOAD_SECONDS, type BoardGroup, type Placing, type RankedTrait, type StageRow, type UseStats } from '@lotr-tactics/server/stats';

export const FEW_SEATS = 30;
const MOST_COLUMNS = 62;

export interface Compared<Row = Placing> {
  readonly key: string;
  readonly people: Row | null;
  readonly bots: Row | null;
}

export const PLACING_COLUMNS = ['pickPct', 'averagePlace', 'top4Pct', 'winPct', 'count'] as const;
export type PlacingColumn = (typeof PLACING_COLUMNS)[number];

export function compared<Row>(people: readonly Row[], bots: readonly Row[], keyOf: (row: Row) => string): Compared<Row>[] {
  const byKey = new Map<string, { people: Row | null; bots: Row | null }>();
  for (const row of people) byKey.set(keyOf(row), { people: row, bots: null });
  for (const row of bots) byKey.set(keyOf(row), { people: byKey.get(keyOf(row))?.people ?? null, bots: row });
  return [...byKey].map(([key, placings]) => ({ key, ...placings }));
}

const COUNTED: ReadonlySet<string> = new Set(['pickPct', 'count', 'fights']);

export type Numbers<Column extends string> = Readonly<Record<Column, number | null>>;

export function sorted<Column extends string, Values extends Numbers<Column>>(
  rows: readonly Compared<Values>[],
  column: Column | 'name',
  descending: boolean,
  nameOf: (key: string) => string,
): Compared<Values>[] {
  type Row = Compared<Values>;
  const byName = (a: Row, b: Row) => nameOf(a.key).localeCompare(nameOf(b.key));
  const way = descending ? -1 : 1;
  if (column === 'name') return [...rows].sort((a, b) => way * byName(a, b));
  const missing = COUNTED.has(column) ? 0 : null;
  const compare = (x: number | null, y: number | null) => (x === null || y === null ? Number(x === null) - Number(y === null) : way * (x - y));
  return [...rows].sort((a, b) => {
    const byPeople = compare(a.people?.[column] ?? missing, b.people?.[column] ?? missing);
    return byPeople || compare(a.bots?.[column] ?? missing, b.bots?.[column] ?? missing) || byName(a, b);
  });
}

export const traitKey = (row: Pick<RankedTrait, 'id' | 'level'>) => `${row.id}/${row.level}`;
export const boardKey = (group: Pick<BoardGroup, 'traits'>) => group.traits.map(({ trait, level }) => `${trait}/${level}`).sort().join('+');

export const unitName = (id: string) => UNITS[id as UnitId]?.name ?? id;
export const itemName = (id: string) => ITEMS[id as ItemId]?.name ?? id;
export const giftName = (id: string) => GIFTS[id as GiftId]?.name ?? id;

export function traitName(key: string): string {
  const [id, level] = key.split('/') as [string, string];
  const trait = TRAITS[id as TraitId];
  return trait === undefined ? key : `${trait.name} ${trait.breakpoints[Number(level)] ?? `level ${Number(level) + 1}`}`;
}

export const boardName = (key: string) => key.split('+').map(traitName).join(' + ');

export function stageSeries(people: readonly StageRow[], bots: readonly StageRow[], field: 'level' | 'gold' | 'hp' | 'rerolls'): { stages: number[]; people: (number | null)[]; bots: (number | null)[] } {
  const stages = people.map((row) => row.stage);
  const of = (rows: readonly StageRow[]) => stages.map((stage) => rows.find((row) => row.stage === stage)?.[field] ?? null);
  return { stages, people: of(people), bots: field === 'rerolls' ? stages.map(() => null) : of(bots) };
}

export interface Column {
  readonly label: string;
  readonly value: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export function shortDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return `${date} ${MONTHS[month - 1]} ${year}`;
}

export function gameDays(days: UseStats['days'], after: (day: string, n: number) => string): { by: 'day' | 'week'; columns: Column[] } {
  if (days.length === 0) return { by: 'day', columns: [] };
  const games = new Map(days.map(({ day, games }) => [day, games]));
  const all: Column[] = [];
  for (let day = days[0]!.day; day <= days.at(-1)!.day; day = after(day, 1)) all.push({ label: day, value: games.get(day) ?? 0 });
  const named = (columns: readonly Column[]) => columns.map(({ label, value }) => ({ label: shortDay(label), value }));
  if (all.length <= MOST_COLUMNS) return { by: 'day', columns: named(all) };
  const weeks: Column[] = [];
  for (let i = 0; i < all.length; i += 7) weeks.push({ label: all[i]!.label, value: all.slice(i, i + 7).reduce((sum, { value }) => sum + value, 0) });
  return { by: 'week', columns: named(weeks) };
}

export function gameLengths(lengths: UseStats['lengths']): Column[] {
  if (lengths.length === 0) return [];
  const step = 5;
  const games = new Map(lengths.map(({ minutes, games }) => [minutes, games]));
  const columns: Column[] = [];
  for (let minutes = 0; minutes <= lengths.at(-1)!.minutes; minutes += step) columns.push({ label: `${minutes}–${minutes + step}`, value: games.get(minutes) ?? 0 });
  return columns;
}

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export function hourGrid(hours: UseStats['hours']): number[][] {
  const grid = WEEKDAYS.map(() => Array.from({ length: 24 }, () => 0));
  for (const { weekday, hour, games } of hours) grid[weekday]![hour] = games;
  return grid;
}

export function stepOf(value: number, most: number, steps: number): number {
  return value === 0 ? 0 : Math.max(1, Math.ceil((steps * value) / most));
}

function ranges(steps: readonly number[], unit: string): string[] {
  return [`up to ${steps[0]} ${unit}`, ...steps.slice(1).map((step, i) => `${steps[i]}–${step} ${unit}`), `over ${steps.at(-1)} ${unit}`];
}

export const LOAD_LABELS = ranges(LOAD_SECONDS, 's');
export const FPS_LABELS = ranges(FPS_STEPS, 'fps');

export function share(part: number, whole: number): number | null {
  return whole === 0 ? null : (100 * part) / whole;
}

export function shareWithin(buckets: readonly number[], from: number, to: number): number | null {
  const total = (counts: readonly number[]) => counts.reduce((sum, count) => sum + count, 0);
  return share(total(buckets.slice(from, to)), total(buckets));
}

export function percent(value: number | null): string {
  if (value === null) return '–';
  return `${value > 0 && value < 9.95 ? value.toFixed(1) : Math.round(value)}%`;
}

export function placingText(placing: Placing | null, column: PlacingColumn): string {
  if (column === 'count') return String(placing?.count ?? 0);
  if (column === 'pickPct') return percent(placing?.pickPct ?? 0);
  if (placing === null) return '–';
  return column === 'averagePlace' ? placing.averagePlace.toFixed(2) : percent(placing[column]);
}
