import { describe, expect, it } from 'vitest';
import type { BoardUnit, SeatRound } from '../src/chronicle.js';
import { unitStageTotals, type FoughtUnit } from '../src/fought.js';
import type { LogEntry } from '../src/log.js';
import { bucketOf, countedError, healthStats, median, parsePageCounts, playStats, stageNumbers, useStats, type PlayedSeat, type UsedGame } from '../src/stats/index.js';

const unit = (unitId: BoardUnit['unitId'], ...items: BoardUnit['items'][number][]): BoardUnit => ({ unitId, star: 1, items });
const seat = (place: number, board: BoardUnit[], more: Partial<PlayedSeat> = {}): PlayedSeat => ({ place, board, traits: [], gifts: [], picks: [], stages: [], units: [], ...more });

describe('how they play (data-spec section 5.1)', () => {
  const seats = [
    seat(1, [unit('frodo', 'narya'), unit('sam')], { traits: [{ trait: 'hobbit', count: 4, level: 1 }], stages: [{ stage: 1, level: 3, gold: 4, hp: 100, rerolls: 0 }] }),
    seat(4, [unit('frodo'), unit('frodo')], { traits: [{ trait: 'hobbit', count: 2, level: 0 }], stages: [{ stage: 1, level: 4, gold: 8, hp: 90, rerolls: 3 }] }),
    seat(8, [unit('sam')], { picks: [{ stage: 2, round: 4, unitId: 'gimli', item: 'sting', ring: false }] }),
  ];
  const stats = playStats(seats);

  it('counts a unit once for each seat, with its average place, top 4, wins and pick rate', () => {
    expect(stats.seats).toBe(3);
    expect(stats.units.map((u) => u.id)).toEqual(['frodo', 'sam']);
    expect(stats.units[0]).toEqual({ id: 'frodo', count: 2, averagePlace: (1 + 4) / 2, top4Pct: 100, winPct: 100 / 2, pickPct: (100 * 2) / 3 });
    expect(stats.units[1]).toMatchObject({ count: 2, averagePlace: (1 + 8) / 2, top4Pct: 100 / 2 });
  });

  it('keeps Rings of Power apart from items, and each level of a trait apart', () => {
    expect(stats.items).toEqual([]);
    expect(stats.rings).toMatchObject([{ id: 'narya', count: 1 }]);
    expect(stats.traits.map((t) => [t.id, t.level, t.averagePlace])).toEqual([['hobbit', 1, 1], ['hobbit', 0, 4]]);
  });

  it('counts Council picks and averages each stage over the seats that reached it', () => {
    expect(stats.councilUnits).toMatchObject([{ id: 'gimli', count: 1, averagePlace: 8 }]);
    expect(stats.stages).toEqual([{ stage: 1, seats: 2, level: (3 + 4) / 2, gold: (4 + 8) / 2, hp: (100 + 90) / 2, rerolls: 3 / 2 }]);
  });

  it("groups final boards by their two strongest traits, whichever way round they are, with the group's usual units", () => {
    const a = { trait: 'hobbit', count: 2, level: 0 } as const;
    const b = { trait: 'elf', count: 2, level: 0 } as const;
    const { boards } = playStats([seat(2, [unit('frodo'), unit('sam')], { traits: [a, b] }), seat(3, [unit('sam')], { traits: [b, a] }), seat(5, [unit('sam')])]);
    expect(boards).toHaveLength(1);
    expect(boards[0]).toMatchObject({ count: 2, averagePlace: (2 + 3) / 2, units: ['sam', 'frodo'] });
  });

  it("takes a stage's level, gold and HP from its first round, and its rerolls from all of them", () => {
    const round = (stage: number, inStage: number, gold: number, rerolls: number): SeatRound => ({ stage, round: inStage, level: 3, gold, hp: 100, rerolls, ready: false, fight: 'pvp', board: [] });
    expect(stageNumbers([round(1, 1, 5, 1), round(1, 2, 9, 2), round(2, 1, 7, 0)])).toEqual([
      { stage: 1, level: 3, gold: 5, hp: 100, rerolls: 1 + 2 },
      { stage: 2, level: 3, gold: 7, hp: 100, rerolls: 0 },
    ]);
  });

  it('is empty without games', () => {
    expect(playStats([])).toMatchObject({ seats: 0, units: [], stages: [], boards: [], fights: [] });
  });

  const fought = (unitId: FoughtUnit['unitId'], star: FoughtUnit['star'], dealt: number, taken: number, healing: number): FoughtUnit => ({ unitId, star, items: [], dealt, taken, healing });
  const round = (stage: number, fight: SeatRound['fight'], board: FoughtUnit[]): SeatRound => ({ stage, round: 1, level: 3, gold: 0, hp: 100, rerolls: 0, ready: false, fight, board });

  it("adds up each unit's fights against other players' boards by star level and stage, two of a kind as two fights, without monsters", () => {
    const totals = unitStageTotals([
      round(2, 'pve', [fought('gimli', 1, 900, 900, 900)]),
      round(2, 'pvp', [fought('gimli', 1, 100, 50, 5), fought('gimli', 1, 200, 60, 0), fought('sam', 1, 30, 80, 40)]),
      round(2, 'ghost', [fought('gimli', 1, 400, 70, 0)]),
      round(3, 'pvp', [fought('gimli', 2, 500, 90, 0)]),
      round(3, null, []),
    ]);
    expect(totals).toEqual([
      { unitId: 'gimli', star: 1, stage: 2, fights: 2 + 1, dealt: 100 + 200 + 400, taken: 50 + 60 + 70, healing: 5, teamDealt: 2 * (100 + 200 + 30) + 400 },
      { unitId: 'sam', star: 1, stage: 2, fights: 1, dealt: 30, taken: 80, healing: 40, teamDealt: 100 + 200 + 30 },
      { unitId: 'gimli', star: 2, stage: 3, fights: 1, dealt: 500, taken: 90, healing: 0, teamDealt: 500 },
    ]);
  });

  it("adds up every seat's fights, and counts a seat once for each unit it fought with", () => {
    const gimli = (star: 1 | 2, dealt: number) => ({ unitId: 'gimli', star, stage: 2, fights: 1, dealt, taken: 10, healing: 0, teamDealt: 1000 }) as const;
    const { fights } = playStats([seat(1, [], { units: [gimli(2, 300), gimli(1, 100)] }), seat(8, [], { units: [gimli(1, 200)] })]);
    expect(fights).toEqual([
      {
        id: 'gimli',
        seats: 2,
        totals: [
          { star: 1, stage: 2, fights: 1 + 1, dealt: 100 + 200, taken: 10 + 10, healing: 0, teamDealt: 1000 + 1000 },
          { star: 2, stage: 2, fights: 1, dealt: 300, taken: 10, healing: 0, teamDealt: 1000 },
        ],
      },
    ]);
  });
});

describe('how they use the game (data-spec section 5.2)', () => {
  const played = { person: true, place: 3, left: null, readyRounds: 6, rounds: 10 } as const;
  const gone = { person: true, place: 8, left: { stage: 2, round: 3 }, readyRounds: 0, rounds: 10 } as const;
  const game = (more: Partial<UsedGame>): UsedGame => ({ day: '2026-12-01', weekday: 1, hour: 20, kind: 'bots', end: 'finished', people: 1, seconds: 1800, seats: [played], ...more });
  const stats = useStats(
    [
      game({ kind: 'friends', people: 2, seats: [played, gone], seconds: 1500 }),
      game({ day: '2026-12-02', end: 'empty', seats: [gone] }),
      game({ end: 'stopped', seats: [{ ...played, place: null }] }),
      game({ seconds: 2100 }),
    ],
    [
      { kind: 'menu', name: 'visit', count: 9 },
      { kind: 'menu', name: 'visit-played', count: 4 },
      { kind: 'bots', name: 'panel:recipes', count: 3 },
      { kind: 'friends', name: 'panel:recipes', count: 2 },
    ],
  );

  it('splits games into finished, abandoned and cut short', () => {
    expect(stats).toMatchObject({ games: 4, finished: 2, abandoned: 1, cutShort: 4 - 2 - 1 });
  });

  it('counts leavers by the round they left in, group sizes, days and kinds', () => {
    expect(stats.leavers).toEqual({ seats: 5, left: 2, rounds: [{ stage: 2, round: 3, seats: 2 }] });
    expect(stats.people).toEqual([{ people: 1, games: 3 }, { people: 2, games: 1 }]);
    expect(stats.days).toEqual([{ day: '2026-12-01', games: 3 }, { day: '2026-12-02', games: 1 }]);
    expect(stats.kinds).toEqual([{ kind: 'friends', games: 1 }, { kind: 'bots', games: 3 }, { kind: 'first', games: 0 }]);
    expect(stats.hours).toEqual([{ weekday: 1, hour: 20, games: 4 }]);
  });

  it("takes game length from finished games, and Ready from every person's rounds", () => {
    expect(stats.medianSeconds).toBe((1500 + 2100) / 2);
    expect(stats.lengths).toEqual([{ minutes: 25, games: 1 }, { minutes: 35, games: 1 }]);
    expect(stats.readyPct).toBe((100 * (6 + 0 + 0 + 6 + 6)) / (5 * 10));
  });

  it('adds up what pages counted, over every kind of game', () => {
    expect(stats).toMatchObject({ visits: 9, visitsPlayed: 4 });
    expect(stats.panels[0]).toEqual({ panel: 'recipes', opened: 3 + 2 });
  });

  it('takes the middle of an odd count and the mean of the middle two of an even one', () => {
    expect([median([]), median([3, 1, 2]), median([4, 1, 2, 3])]).toEqual([null, 2, (2 + 3) / 2]);
  });
});

describe('how well it runs (data-spec section 5.3)', () => {
  it('has a row for each version, newest first', () => {
    const rows = healthStats(
      [{ version: '0.9.0', end: 'finished', disconnects: 2, rejoins: 1 }, { version: '0.10.0', end: 'error', disconnects: 0, rejoins: 0 }],
      [{ version: '0.10.0', kind: 'bots', name: 'error:page', count: 3 }, { version: '0.9.0', kind: 'menu', name: 'load:1', count: 2 }],
    );
    expect(rows.map((row) => row.version)).toEqual(['0.10.0', '0.9.0']);
    expect(rows[0]).toMatchObject({ games: 1, brokenGames: 1, pageErrors: 3, serverErrors: 0 });
    expect(rows[1]).toMatchObject({ disconnects: 2, rejoins: 1, loads: [0, 2, 0, 0, 0, 0, 0, 0, 0] });
  });

  it("counts errors under their game's kind and the page's own version", () => {
    const error = (event: string, more: object): LogEntry => ({ level: 'error', event, ...more });
    const game = { kind: 'friends', practice: false };
    expect(countedError(error('error', { game, report: null }), '1.0.0')).toMatchObject({ version: '1.0.0', kind: 'friends', name: 'error:server' });
    expect(countedError(error('client-report', { game: null, report: { version: '0.9.0' }, server: null }), '1.0.0')).toMatchObject({ version: '0.9.0', kind: 'menu', name: 'error:page' });
    expect(countedError(error('client-report', { game, report: { version: '<script>' }, server: null }), '1.0.0')).toMatchObject({ version: '1.0.0', kind: 'friends' });
    expect(countedError(error('client-report', { game: { kind: 'bots', practice: true }, report: {} }), '1.0.0')).toBeNull();
    expect(countedError(error('storage-failed', {}), '1.0.0')).toBeNull();
  });
});

describe("a page's counts (data-spec section 4)", () => {
  const text = (more: object = {}, count: object = {}) => JSON.stringify({ version: '0.2.0', counts: [{ kind: 'bots', name: 'panel:recipes', count: 2, ...count }], ...more });

  it('takes known names and kinds, and keeps nothing else a page sends', () => {
    expect(parsePageCounts(text({ browser: 'x' }, { id: 'y' }))).toEqual({ version: '0.2.0', counts: [{ kind: 'bots', name: 'panel:recipes', count: 2 }] });
  });

  it.each([
    ['not JSON', '{'],
    ['another name', text({}, { name: 'panel:secrets' })],
    ["an error, which only the server counts", text({}, { name: 'error:page' })],
    ['another kind', text({}, { kind: 'x' })],
    ['a count that is too high', text({}, { count: 201 })],
    ['a count that is not whole', text({}, { count: 1.5 })],
    ['a version that is not one', text({ version: '<b>' })],
    ['nothing', text({ counts: [] })],
  ])('refuses %s', (_, body) => {
    expect(parsePageCounts(body)).toBeNull();
  });

  it('puts a value in the first bucket that holds it, or the last', () => {
    expect([0, 1, 1.1, 99].map((value) => bucketOf(value, [1, 2, 3]))).toEqual([0, 0, 1, 3]);
  });
});
