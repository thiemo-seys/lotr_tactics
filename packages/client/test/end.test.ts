import { TRAITS, fromOffset, simulateCombat, type CombatEvent, type CombatInput, type OwnedUnit, type SpawnEvent, type Star, type UnitId } from '@lotr-tactics/sim';
import type { FightRecord, PublicPlayer, RoundRecord } from '@lotr-tactics/server';
import { describe, expect, it } from 'vitest';
import { LastBoards, LastFight, endPlayers, mvpIndex, mvpOf, podiumOrder, podiumStep, strongestFirst, traitMetal } from '../src/end.js';

let nextId = 1;
const unit = (unitId: UnitId, star: Star = 1): OwnedUnit => ({ id: nextId++, unitId, star, items: [] });

const player = (seat: number, hp: number, placement: number | null, board: (OwnedUnit | null)[] = [], gifts: string[] = [], level = 5): PublicPlayer =>
  ({ seat, hp, level, placement, gifts, board }) as unknown as PublicPlayer;

describe('the end of the game (game-spec section 12.11, End)', () => {
  it("remembers a player's board from while they were in, once theirs has gone back to the pool", () => {
    const boards = new LastBoards();
    const sam = unit('sam');
    const gimli = unit('gimli', 2);
    boards.see('ABCD', [player(0, 20, null, [sam, null, gimli], ['shire-folk'], 6), player(1, 80, null, [unit('legolas')])]);
    const out = player(0, -4, 2, [null, null, null], [], 6);
    boards.see('ABCD', [out, player(1, 80, 1, [unit('legolas')])]);
    expect(boards.of(out)).toEqual({ units: [sam, gimli], gifts: ['shire-folk'], level: 6 });
    const winner = player(1, 80, 1, [unit('aragorn')]);
    expect(boards.of(winner).units.map((u) => u.unitId)).toEqual(['aragorn']);
  });

  it('forgets the boards of the last game when a new one starts, and shows nothing for a player not seen in', () => {
    const boards = new LastBoards();
    boards.see('ABCD', [player(0, 20, null, [unit('sam')])]);
    boards.see('WXYZ', [player(1, 100, null, [])]);
    expect(boards.of(player(0, 0, 8, [])).units).toEqual([]);
    boards.see(null, null);
    expect(boards.of(player(3, 0, 5, [])).units).toEqual([]);
  });

  it('lists units by cost, then star level, then name', () => {
    const order = strongestFirst([unit('pippin'), unit('legolas'), unit('haldir'), unit('gimli'), unit('sam', 2), unit('gandalf')]);
    expect(order.map((u) => u.unitId)).toEqual(['gandalf', 'legolas', 'gimli', 'sam', 'haldir', 'pippin']);
  });

  it("shows an eliminated player's remembered board, strongest first, with its traits", () => {
    const boards = new LastBoards();
    boards.see('ABCD', [player(0, 12, null, [unit('sam'), null, unit('gimli', 2), unit('pippin')], [], 6)]);
    const [out] = endPlayers([player(0, -3, 8, [null, null, null, null], [], 6)], boards);
    expect(out!.units.map((u) => u.unitId)).toEqual(['gimli', 'pippin', 'sam']);
    expect(out!.traits).toContainEqual({ trait: 'guardian', count: 2, level: 0, levels: TRAITS.guardian.breakpoints.length, metal: 'bronze' });
  });

  it('gives each player in standings order their active traits, furthest along first', () => {
    const boards = new LastBoards();
    const players = [
      player(0, 0, 3, [null, null, null], [], 4),
      player(1, 30, null, [unit('beregond'), unit('sam')]),
      player(2, 55, null, [unit('legolas')]),
    ];
    const ends = endPlayers(players, boards);
    expect(ends.map((p) => p.seat)).toEqual([2, 1, 0]);
    expect(ends[2]).toMatchObject({ placement: 3, units: [], traits: [], level: 4 });
    expect(ends[1]!.traits).toEqual([{ trait: 'guardian', count: 2, level: 0, levels: TRAITS.guardian.breakpoints.length, metal: 'bronze' }]);
    const hobbits = endPlayers([player(0, 10, null, [unit('sam'), unit('merry'), unit('pippin')])], boards)[0]!;
    expect(hobbits.traits[0]).toEqual({ trait: 'hobbit', count: 3, level: 0, levels: TRAITS.hobbit.breakpoints.length, metal: 'bronze' });
  });

  it("gives a trait's level the metal it reached: bronze for its first, gold for its top one, silver between", () => {
    expect([0, 1, 2].map((level) => traitMetal(level, 3))).toEqual(['bronze', 'silver', 'gold']);
    expect([0, 1, 2, 3].map((level) => traitMetal(level, 4))).toEqual(['bronze', 'silver', 'silver', 'gold']);
    expect([0, 1].map((level) => traitMetal(level, 2))).toEqual(['bronze', 'gold']);
    expect(traitMetal(0, 1)).toBe('gold');
  });

  it('stands the top three on the podium second, first, third', () => {
    expect(podiumOrder(['a', 'b', 'c'])).toEqual(['b', 'a', 'c']);
    expect(podiumOrder(['a', 'b'])).toEqual(['b', 'a']);
    expect(podiumOrder(['a'])).toEqual(['a']);
  });

  it('puts a player still in on a plain step, not the medal step of where they stand in the standings', () => {
    expect([1, 2, 3, null].map(podiumStep)).toEqual(['rank-1', 'rank-2', 'rank-3', 'still-in']);
  });
});

const hex = fromOffset({ col: 0, row: 0 });
const spawn = (unit: number, unitId: SpawnEvent['unitId'], team: 'A' | 'B', owner: number | null = null, star: Star = 1): SpawnEvent => ({
  type: 'spawn',
  tick: 0,
  unit,
  unitId,
  team,
  hex,
  star,
  summon: owner !== null || unitId === 'eye-nazgul',
  owner,
});
const damage = (source: number, target: number, amount: number): CombatEvent => ({
  type: 'damage',
  tick: 1,
  source,
  target,
  amount,
  absorbed: 0,
  damageType: 'physical',
  crit: false,
  kind: 'attack',
  savedBy: null,
  poison: false,
});

describe("the end's MVP (game-spec section 12.11, End)", () => {
  const events: CombatEvent[] = [
    spawn(0, 'gothmog', 'A'),
    spawn(1, 'sam', 'A', null, 2),
    spawn(2, 'gimli', 'B'),
    spawn(3, 'orc-grunt', 'A', 0),
    spawn(4, 'eye-nazgul', 'B'),
    damage(1, 2, 90),
    damage(0, 2, 50),
    damage(3, 2, 60),
    damage(4, 1, 500),
    damage(2, 1, 100),
  ];

  it("is the unit that dealt the most of its team's damage, its summons' damage in its own, with its share", () => {
    expect(mvpOf(events, 'A')).toEqual({ unitId: 'gothmog', star: 1, share: Math.round(((50 + 60) * 100) / (90 + 50 + 60)) });
  });

  it('is never a summon with no owner, and there is none for a team that dealt no damage', () => {
    expect(mvpOf(events, 'B')).toEqual({ unitId: 'gimli', star: 1, share: Math.round((100 * 100) / (100 + 500)) });
    expect(mvpOf(events.slice(0, 5), 'A')).toBeNull();
  });

  it("finds the MVP's card on the board: the same unit at its star level first, else the same unit", () => {
    const board = [unit('sam'), unit('gothmog'), unit('sam', 2)];
    expect(mvpIndex(board, { unitId: 'sam', star: 2, share: 40 })).toBe(2);
    expect(mvpIndex(board, { unitId: 'gothmog', star: 2, share: 40 })).toBe(1);
    expect(mvpIndex(board, { unitId: 'gimli', star: 1, share: 40 })).toBe(-1);
    expect(mvpIndex(board, null)).toBe(-1);
  });
});

describe("the person's last fight (game-spec section 12.11, End)", () => {
  const fight = (home: number, away: number | null, outcome: 'A' | 'B' | 'draw', kind: FightRecord['kind'] = 'pvp'): FightRecord =>
    ({ kind, home, away, input: {} as CombatInput, result: { outcome, survivors: { A: [], B: [] } } }) as unknown as FightRecord;
  const round = (stage: number, n: number, fights: FightRecord[], eliminated: number[] = []): RoundRecord =>
    ({ stage, round: n, fights, eliminated }) as unknown as RoundRecord;

  it('names who beat the person in their last fight, and the round they went out in', () => {
    const last = new LastFight();
    last.see('ABCD', round(5, 1, [fight(0, 3, 'A')]), 0);
    expect(last.beatenBy(0)).toBeNull();
    expect(last.out).toBeNull();
    last.see('ABCD', round(5, 2, [fight(1, 2, 'B'), fight(4, 0, 'A')], [0]), 0);
    expect(last.beatenBy(0)).toBe(4);
    expect(last.out).toEqual({ stage: 5, round: 2 });
    last.see('ABCD', round(5, 3, [fight(4, 1, 'A')], [1]), 0);
    last.see('ABCD', null, 0);
    expect(last.beatenBy(0)).toBe(4);
    expect(last.out).toEqual({ stage: 5, round: 2 });
  });

  it('names nobody for a draw or monsters, and forgets the last game in a new one', () => {
    const last = new LastFight();
    last.see('ABCD', round(4, 1, [fight(0, 2, 'draw')]), 0);
    expect(last.beatenBy(0)).toBeNull();
    last.see('ABCD', round(4, 7, [fight(0, null, 'B', 'pve')]), 0);
    expect(last.beatenBy(0)).toBeNull();
    last.see('ABCD', round(5, 1, [fight(0, 6, 'B', 'ghost')], [0]), 0);
    expect(last.beatenBy(0)).toBe(6);
    last.see('WXYZ', null, 0);
    expect(last.beatenBy(0)).toBeNull();
    expect(last.out).toBeNull();
    expect(last.mvp()).toBeNull();
  });

  it("works out the MVP from the page's replay of the last fight, and none if the replay doesn't match the server's result", () => {
    const input: CombatInput = {
      seed: 3,
      stage: 2,
      teams: { A: [{ unitId: 'sam', star: 1, col: 3, row: 0, items: [] }, { unitId: 'legolas', star: 2, col: 4, row: 3, items: [] }], B: [{ unitId: 'gimli', star: 2, col: 3, row: 0, items: ['blade'] }] },
      gifts: { A: [], B: [] },
    };
    const replay = simulateCombat(input);
    const { outcome, survivors, finalTick } = replay;
    const sent = (result: FightRecord['result']): FightRecord => ({ kind: 'pvp', home: 2, away: 0, input, result });
    const last = new LastFight();
    last.see('ABCD', round(3, 2, [sent({ outcome, survivors, finalTick })]), 0);
    expect(last.mvp()).toEqual(mvpOf(replay.events, 'B'));
    expect(last.mvp()).toMatchObject({ unitId: 'gimli', star: 2, share: 100 });
    last.see('ABCD', round(3, 3, [sent({ outcome, survivors, finalTick: finalTick + 1 })]), 0);
    expect(last.mvp()).toBeNull();
  });
});
