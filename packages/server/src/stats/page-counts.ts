import { GAME_KINDS, type GameKind } from '../played-game.js';

export const PAGE_KINDS = ['menu', ...GAME_KINDS] as const;
export type PageKind = 'menu' | GameKind;

export const PANELS = ['compendium', 'recipes', 'settings', 'about', 'other-board', 'performance'] as const;
export type Panel = (typeof PANELS)[number];

export const LOAD_SECONDS = [1, 2, 3, 5, 8, 12, 20, 30] as const;
export const FPS_STEPS = [15, 25, 35, 45, 55] as const;

const SINGLE = ['visit', 'visit-played', 'fight-mismatch'] as const;

export type PageCountName = (typeof SINGLE)[number] | `panel:${Panel}` | `load:${number}` | `fps:${number}`;
export type ServerCountName = 'error:server' | 'error:page';

const PAGE_COUNT_NAMES: ReadonlySet<string> = new Set<PageCountName>([
  ...SINGLE,
  ...PANELS.map((panel) => `panel:${panel}` as const),
  ...bucketNames('load', LOAD_SECONDS),
  ...bucketNames('fps', FPS_STEPS),
]);

export interface PageCount<Name extends string = PageCountName> {
  readonly kind: PageKind;
  readonly name: Name;
  readonly count: number;
}

export interface PageCounts {
  readonly version: string;
  readonly counts: readonly PageCount[];
}

const MAX_COUNT = 200;
const MAX_ENTRIES = 80;
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

export function isGameVersion(version: string): boolean {
  return VERSION.test(version);
}

export function bucketOf(value: number, steps: readonly number[]): number {
  const at = steps.findIndex((step) => value <= step);
  return at < 0 ? steps.length : at;
}

export function bucketNames<Prefix extends 'load' | 'fps'>(prefix: Prefix, steps: readonly number[]): `${Prefix}:${number}`[] {
  return Array.from({ length: steps.length + 1 }, (_, i) => `${prefix}:${i}` as const);
}

export function parsePageCounts(text: string): PageCounts | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const { version, counts } = data as { version?: unknown; counts?: unknown };
  if (typeof version !== 'string' || !isGameVersion(version)) return null;
  if (!Array.isArray(counts) || counts.length === 0 || counts.length > MAX_ENTRIES || !counts.every(isPageCount)) return null;
  return { version, counts: counts.map(({ kind, name, count }) => ({ kind, name, count })) };
}

function isPageCount(value: unknown): value is PageCount {
  if (typeof value !== 'object' || value === null) return false;
  const { kind, name, count } = value as { kind?: unknown; name?: unknown; count?: unknown };
  return (
    (PAGE_KINDS as readonly unknown[]).includes(kind) &&
    typeof name === 'string' &&
    PAGE_COUNT_NAMES.has(name) &&
    Number.isInteger(count) &&
    (count as number) > 0 &&
    (count as number) <= MAX_COUNT
  );
}
