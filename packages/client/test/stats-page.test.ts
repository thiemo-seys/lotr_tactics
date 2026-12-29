import { describe, expect, it } from 'vitest';
import { GIFTS, ITEMS, TRAITS, UNITS } from '@lotr-tactics/sim';
import { FPS_STEPS, LOAD_SECONDS, type BotNumbers, type Placing } from '@lotr-tactics/server/stats';
import BOTS from '../src/stats/bot-numbers.json';
import { daysAfter, hashOf, statsQuery, viewOf } from '../src/stats/filter.js';
import {
  FPS_LABELS, LOAD_LABELS, boardKey, boardName, compared, gameDays, gameLengths, hourGrid, percent, placingText, shareWithin, sorted, stageSeries, stepOf, traitName, type PlacingColumn,
} from '../src/stats/rows.js';

const placing = (count: number, averagePlace: number, pickPct = count): Placing => ({ count, averagePlace, top4Pct: 50, winPct: 12.5, pickPct });
const row = (id: string, count: number, averagePlace: number) => ({ id, ...placing(count, averagePlace) });
const rows = compared([row('sam', 40, 4), row('frodo', 10, 2)], [row('sam', 90, 4.5), row('pippin', 30, 5)], ({ id }) => id);

describe('the statistics’ filters (data-spec section 5)', () => {
  it('keeps the page and its filters in the address, without the defaults', () => {
    expect(hashOf(viewOf(''))).toBe('#');
    const view = { page: 'use', section: '', period: 'custom', from: '2026-12-01', to: '2026-12-05', version: '0.2.0', kind: 'bots' } as const;
    expect(viewOf(hashOf(view))).toEqual(view);
    expect(viewOf('#page=secret&period=4')).toEqual(viewOf(''));
  });

  it('asks for a period of whole days that ends today', () => {
    const query = (hash: string) => statsQuery(viewOf(hash), '2027-01-02', 'Europe/Amsterdam');
    expect(query('#period=7')).toBe(`/api/stats/play?zone=Europe%2FAmsterdam&from=${daysAfter('2027-01-02', 1 - 7)}`);
    expect(daysAfter('2027-01-02', 1 - 7)).toBe('2026-12-27');
    expect(query('#period=all&version=0.2.0')).toBe('/api/stats/play?zone=Europe%2FAmsterdam&version=0.2.0');
    expect(query('#page=use&period=custom&from=2026-12-01')).toBe('/api/stats/use?zone=Europe%2FAmsterdam&from=2026-12-01');
  });
});

describe('the statistics’ rows (data-spec section 5)', () => {
  it('sets the bots’ numbers beside the people’s, and lists what only bots play', () => {
    expect(rows.map(({ key, people, bots }) => [key, people?.count ?? null, bots?.count ?? null])).toEqual([['sam', 40, 90], ['frodo', 10, null], ['pippin', null, 30]]);
  });

  it('sorts by a column either way, with rows without a number last', () => {
    const keys = (column: PlacingColumn | 'name', descending: boolean) => sorted(rows, column, descending, (key) => key).map(({ key }) => key);
    expect(keys('pickPct', true)).toEqual(['sam', 'frodo', 'pippin']);
    expect(keys('averagePlace', false)).toEqual(['frodo', 'sam', 'pippin']);
    expect(keys('averagePlace', true)).toEqual(['sam', 'frodo', 'pippin']);
    expect(keys('name', false)).toEqual(['frodo', 'pippin', 'sam']);
  });

  it('names a trait with its breakpoint, and keeps the id of what has left the game', () => {
    expect(traitName('hobbit/0')).toBe(`${TRAITS.hobbit.name} ${TRAITS.hobbit.breakpoints[0]}`);
    expect(boardName(boardKey({ traits: [{ trait: 'hobbit', level: 0 }, { trait: 'archer', level: 1 }] }))).toBe(`${traitName('archer/1')} + ${traitName('hobbit/0')}`);
    expect(traitName('wargs/1')).toBe('wargs/1');
  });

  it('writes small shares with a decimal and a missing number as a dash', () => {
    expect([percent(0), percent(6.94), percent(9.96), percent(49.5), percent(null)]).toEqual(['0%', '6.9%', '10%', '50%', '–']);
    expect([placingText(null, 'pickPct'), placingText(null, 'averagePlace'), placingText(placing(3, 4.126), 'averagePlace')]).toEqual(['0%', '–', '4.13']);
  });

  it('lines up stages by the people’s, without the bots’ rerolls, which aren’t counted', () => {
    const stage = (n: number, level: number) => ({ stage: n, seats: 8, level, gold: 1, hp: 100, rerolls: 0 });
    expect(stageSeries([stage(1, 2), stage(2, 4)], [stage(1, 3)], 'level')).toEqual({ stages: [1, 2], people: [2, 4], bots: [3, null] });
    expect(stageSeries([stage(1, 2)], [stage(1, 3)], 'rerolls').bots).toEqual([null]);
  });

  it('shows days without games, and weeks once there are too many days', () => {
    const days = gameDays([{ day: '2026-12-30', games: 2 }, { day: '2027-01-01', games: 1 }], daysAfter);
    expect(days).toEqual({ by: 'day', columns: [{ label: '30 Dec 2026', value: 2 }, { label: '31 Dec 2026', value: 0 }, { label: '1 Jan 2027', value: 1 }] });
    const long = gameDays([{ day: '2026-10-01', games: 2 }, { day: '2026-10-07', games: 1 }, { day: '2026-12-31', games: 5 }], daysAfter);
    expect(long.by).toBe('week');
    expect(long.columns).toHaveLength(Math.ceil((31 + 30 + 31) / 7));
    expect([long.columns[0]!.value, long.columns.at(-1)!.value]).toEqual([2 + 1, 5]);
  });

  it('fills in lengths without games, and puts Monday first', () => {
    expect(gameLengths([{ minutes: 10, games: 4 }])).toEqual([{ label: '0–5', value: 0 }, { label: '5–10', value: 0 }, { label: '10–15', value: 4 }]);
    const grid = hourGrid([{ weekday: 6, hour: 23, games: 3 }]);
    expect(grid.map((hours) => hours.length)).toEqual(Array.from({ length: 7 }, () => 24));
    expect(grid[6]![23]).toBe(3);
  });

  it('shades by share of the busiest hour, and never shades an empty one', () => {
    expect([0, 1, 50, 100].map((value) => stepOf(value, 100, 5))).toEqual([0, 1, Math.ceil((5 * 50) / 100), 5]);
  });

  it('names every bucket the page counts in, and adds up a range of them', () => {
    expect(LOAD_LABELS).toHaveLength(LOAD_SECONDS.length + 1);
    expect(FPS_LABELS).toHaveLength(FPS_STEPS.length + 1);
    expect([LOAD_LABELS[0], LOAD_LABELS[3], LOAD_LABELS.at(-1)]).toEqual(['up to 1 s', '3–5 s', 'over 30 s']);
    expect(shareWithin([1, 2, 1], 0, 2)).toBe((100 * (1 + 2)) / (1 + 2 + 1));
    expect(shareWithin([0, 0], 0, 1)).toBeNull();
  });
});

describe('the bots’ numbers (data-spec section 5.1)', () => {
  const { games, stats } = BOTS as unknown as BotNumbers;

  it('come from enough games between eight bots, and name only what the game has', () => {
    expect(games).toBeGreaterThanOrEqual(1000);
    expect(stats.seats).toBe(8 * games);
    for (const [list, known] of [[stats.units, UNITS], [stats.items, ITEMS], [stats.rings, ITEMS], [stats.gifts, GIFTS], [stats.traits, TRAITS]] as const) {
      expect(list.filter(({ id }) => !(id in known))).toEqual([]);
    }
  });
});
