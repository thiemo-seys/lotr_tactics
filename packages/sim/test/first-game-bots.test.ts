import { describe, expect, it } from 'vitest';
import { alternating, firstGame, firstGameVerdict, loneSeat, tallyPlaces, withChanges } from '../scripts/head-to-head.js';
import { Tally } from '../scripts/targets.js';
import { playBotGame } from '../src/bots/autopilot.js';
import { BALANCE } from '../src/data/balance.js';
import { BOT, FIRST_GAME_BOTS, FIRST_GAME_BOT_TUNING, type BotTuning } from '../src/data/bots.js';
import { MAX_ITEMS } from '../src/data/items.js';

const LEVERS = ['levelTargets', 'rollFromStage', 'maxRerollsPerRound', 'panicHp', 'focusTraits', 'captainLead', 'guardPrey', 'tongsMinItems', 'gifts'];

function tallyOf(places: readonly number[]): Tally {
  const t = new Tally();
  for (const place of places) t.add(place);
  return t;
}

describe("the first game's bots (game-spec.md section 11)", () => {
  it('are FIRST_GAME_BOTS laid over BOT, with a field of BOT for each of its fields', () => {
    expect(FIRST_GAME_BOT_TUNING).toEqual({ ...BOT, ...FIRST_GAME_BOTS });
    for (const key of Object.keys(FIRST_GAME_BOTS)) expect(Object.keys(BOT)).toContain(key);
    expect(withChanges(FIRST_GAME_BOTS)).toEqual(FIRST_GAME_BOT_TUNING);
  });

  it('differ from BOT only in the listed levers, and in the Gifts only in rerollBelow', () => {
    const differ = (Object.keys(BOT) as (keyof BotTuning)[]).filter((key) => JSON.stringify(FIRST_GAME_BOT_TUNING[key]) !== JSON.stringify(BOT[key]));
    expect(differ.sort()).toEqual([...LEVERS].sort());
    expect(FIRST_GAME_BOT_TUNING.gifts).toEqual({ ...BOT.gifts, rerollBelow: 0 });
  });

  it('are gentler by each lever, as the spec says', () => {
    const gentle = FIRST_GAME_BOT_TUNING;
    expect(gentle.levelTargets.map(({ stage, round }) => ({ stage, round }))).toEqual(BOT.levelTargets.map(({ stage, round }) => ({ stage, round })));
    expect(gentle.levelTargets.map((t) => t.level)).toEqual(BOT.levelTargets.map((t) => t.level - 1));
    expect(gentle.rollFromStage).toBeGreaterThan(BOT.rollFromStage);
    expect(gentle.maxRerollsPerRound).toBeLessThan(BOT.maxRerollsPerRound);
    expect(gentle.panicHp).toBeLessThan(BOT.panicHp);
    expect([gentle.focusTraits, gentle.captainLead, gentle.guardPrey]).toEqual([1, 0, false]);
    expect(gentle.tongsMinItems).toBeGreaterThan(MAX_ITEMS);
  });

  it('still buy pairs and merge as BOT does', () => {
    expect([FIRST_GAME_BOT_TUNING.want, FIRST_GAME_BOT_TUNING.buyThreshold]).toEqual([BOT.want, BOT.buyThreshold]);
  });
});

describe('a game of 7 first-game bots and one BOT bot (game-spec.md section 13, The first game)', () => {
  const play = (seed: number) => {
    const lone = loneSeat(seed, 8);
    const { game, reports } = playBotGame(seed, 8, undefined, (seat) => (seat === lone ? BOT : FIRST_GAME_BOT_TUNING));
    return {
      over: game.isOver(),
      places: game.state.players.map((p) => p.placement),
      fights: reports.map((r) => r.fights.map((f) => `${f.home}-${f.away}:${f.result.outcome}@${f.result.finalTick}`).join(',')),
    };
  };

  it('finishes, giving out every place once, and plays the same for the same seed', () => {
    const first = play(5);
    expect(first.over).toBe(true);
    expect([...first.places].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(play(5)).toEqual(first);
  }, 30_000);
});

describe('versus --first-game (game-spec.md section 11, The first game\'s bots, Target)', () => {
  it('moves the lone seat round the table from game to game', () => {
    const seats = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => loneSeat(seed, 8));
    expect([...seats].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('puts one seat on BOT and the other seven on the first-game bots', () => {
    const matchup = firstGame(8);
    expect(matchup.tuning).toEqual({ A: BOT, B: FIRST_GAME_BOT_TUNING });
    for (let seed = 1; seed <= 8; seed++) {
      const sides = [0, 1, 2, 3, 4, 5, 6, 7].map((seat) => matchup.sideOf(seed, seat));
      expect(sides.filter((s) => s === 'A')).toHaveLength(1);
      expect(sides.indexOf('A')).toBe(loneSeat(seed, 8));
    }
  });

  it('tallies the lone seat apart from the others', () => {
    const matchup = firstGame(8);
    const totals = { A: new Tally(), B: new Tally() };
    const seed = 3;
    const places = [0, 1, 2, 3, 4, 5, 6, 7].map((seat) => ({ seat, placement: seat === loneSeat(seed, 8) ? 1 : seat + 2 }));
    tallyPlaces(matchup, seed, places, totals);
    expect([totals.A.count, totals.A.sum, totals.A.wins]).toEqual([1, 1, 1]);
    expect([totals.B.count, totals.B.sum]).toEqual([7, 2 + 3 + 4 + 6 + 7 + 8 + 9]);
  });

  it('judges the lone bot against the target in data/balance.ts', () => {
    const target = BALANCE.firstGame;
    expect(target).toEqual({ averagePlace: { min: 1.8, max: 2.6 }, minTop4Pct: 85 });
    const inside = firstGameVerdict(tallyOf([1, 2, 2, 3]), target);
    expect(inside[1]).toContain(`average place ${((1 + 2 + 2 + 3) / 4).toFixed(2)}`);
    expect(inside[1]).toMatch(/: inside$/);
    expect(inside[2]).toMatch(/: inside$/);
    expect(inside[3]).toContain(`win rate ${((100 * 1) / 4).toFixed(1)}%`);
    const gentle = firstGameVerdict(tallyOf([1, 1, 1, 2]), target);
    expect(gentle[1]).toContain('too gentle');
    const strong = firstGameVerdict(tallyOf([1, 2, 3, 5, 6]), target);
    expect(strong[1]).toContain('too strong');
    expect(strong[2]).toContain('too strong');
  });

  it("leaves the plain head to head alternating seats, with BOT's fields only", () => {
    const matchup = alternating({ panicHp: 10 });
    expect(matchup.tuning.B.panicHp).toBe(10);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((seat) => matchup.sideOf(1, seat))).toEqual(['B', 'A', 'B', 'A', 'B', 'A', 'B', 'A']);
    expect(() => withChanges({ notAField: 1 })).toThrow('BOT has no field notAField.');
  });
});
