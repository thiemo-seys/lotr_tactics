import { describe, expect, it } from 'vitest';
import { UNITS, type UnitId } from '@lotr-tactics/sim';
import { playStats, type BotNumbers, type PlayStats, type UnitFights } from '@lotr-tactics/server/stats';
import BOTS from '../src/stats/bot-numbers.json';
import { FEWEST_BASELINE_FIGHTS, comparedDamage, damageText, type DamageNumbers } from '../src/stats/damage.js';
import { sorted } from '../src/stats/rows.js';

type Totals = UnitFights['totals'][number];

const totals = (fights: number, dealt: number, more: Partial<Totals> = {}): Totals => ({ star: 1, stage: 2, fights, dealt: fights * dealt, taken: fights * 100, healing: 0, teamDealt: fights * 1000, ...more });
const stats = (...fights: [UnitId, ...Totals[]][]): PlayStats => ({ ...playStats([]), fights: fights.map(([id, ...each]) => ({ id, seats: 40, totals: each })) });
const rowOf = (people: PlayStats, bots: PlayStats, id: UnitId) => comparedDamage(people, bots).find(({ key }) => key === id)!;

describe('the damage of units (data-spec section 5.1)', () => {
  it("compares a unit with the bots' average fight of its cost, star level and stage, whoever played it", () => {
    expect([UNITS.sam.cost, UNITS.haldir.cost, UNITS.gimli.cost]).toEqual([1, 1, 3]);
    const bots = stats(['haldir', totals(30, 600)], ['sam', totals(90, 200)], ['gimli', totals(50, 5000)]);
    const average = (30 * 600 + 90 * 200) / (30 + 90);
    const haldir = rowOf(stats(['haldir', totals(2, 450)]), bots, 'haldir');
    expect(haldir.people!.relativeDealt).toBeCloseTo(450 / average);
    expect(haldir.bots!.relativeDealt).toBeCloseTo(600 / average);
    expect(rowOf(stats(), bots, 'gimli')).toMatchObject({ people: null, bots: { relativeDealt: 5000 / 5000 } });
  });

  it('weighs each star level and stage by the fights the unit had there', () => {
    const late = { star: 2, stage: 5 } as const;
    const bots = stats(['sam', totals(100, 200), totals(100, 1000, late)]);
    const { people } = rowOf(stats(['sam', totals(3, 200), totals(1, 2000, late)]), bots, 'sam');
    expect(people).toMatchObject({ fights: 3 + 1, dealt: (3 * 200 + 2000) / (3 + 1), sharePct: (100 * (3 * 200 + 2000)) / ((3 + 1) * 1000) });
    expect(people!.relativeDealt).toBeCloseTo((3 * 200 + 1 * 2000) / (3 * 200 + 1 * 1000));
  });

  it('compares damage taken on its own, apart from damage dealt', () => {
    const bots = stats(['haldir', totals(30, 200, { taken: 30 * 500 })], ['sam', totals(90, 200)]);
    const average = (30 * 500 + 90 * 100) / (30 + 90);
    const sam = rowOf(stats(['sam', totals(2, 200, { taken: 2 * 300 })]), bots, 'sam');
    expect(sam.people).toMatchObject({ relativeTaken: 300 / average, relativeDealt: 200 / 200 });
    expect(sam.bots).toMatchObject({ relativeTaken: 100 / average, relativeDealt: 200 / 200 });
  });

  it("gives healing and shields a fight, and the Units table's average place", () => {
    const placing = { top4Pct: 50, winPct: 0, pickPct: 10 };
    const people: PlayStats = {
      ...stats(['sam', totals(3, 200, { healing: 90 }), totals(1, 200, { stage: 3, healing: 70 })], ['haldir', totals(1, 200)]),
      units: [{ id: 'haldir', count: 4, averagePlace: 6.5, ...placing }, { id: 'sam', count: 7, averagePlace: 3.25, ...placing }],
    };
    expect(rowOf(people, stats(), 'sam').people).toMatchObject({ healing: (90 + 70) / (3 + 1), averagePlace: 3.25 });
    expect(rowOf(people, stats(), 'haldir').people).toMatchObject({ healing: 0, averagePlace: 6.5 });
  });

  it('leaves fights out of the comparison where bots had too few like them, and has none for a unit that left the game', () => {
    const rare = { star: 3, stage: 6 } as const;
    const bots = stats(['sam', totals(FEWEST_BASELINE_FIGHTS, 200), totals(FEWEST_BASELINE_FIGHTS - 1, 10, rare)]);
    expect(rowOf(stats(['sam', totals(1, 300), totals(1, 9000, rare)]), bots, 'sam').people!.relativeDealt).toBeCloseTo(300 / 200);
    expect(rowOf(stats(['sam', totals(1, 9000, rare)]), bots, 'sam').people!.relativeDealt).toBeNull();
    const gone = 'gone' as UnitId;
    expect(rowOf(stats([gone, totals(4, 300)]), bots, gone).people).toMatchObject({ relativeDealt: null, relativeTaken: null, dealt: 300 });
  });

  it("sorts what only bots play after the people's, by the bots' numbers", () => {
    const bots = stats(['haldir', totals(50, 600)], ['sam', totals(50, 200)], ['pippin', totals(50, 400)]);
    const rows = comparedDamage(stats(['sam', totals(1, 100)]), bots);
    expect(sorted(rows, 'relativeDealt', true, (key) => key).map(({ key }) => key)).toEqual(['sam', 'haldir', 'pippin']);
    expect(sorted(rows, 'relativeDealt', false, (key) => key).map(({ key }) => key)).toEqual(['sam', 'pippin', 'haldir']);
  });

  it('writes ratios with a times sign, amounts whole and a missing number as a dash', () => {
    const numbers: DamageNumbers = { relativeDealt: 1.446, dealt: 1195.4, sharePct: 25.3, relativeTaken: null, healing: 47.2, averagePlace: 4.386, fights: 5902, count: 500 };
    expect((['relativeDealt', 'dealt', 'sharePct', 'relativeTaken', 'healing', 'averagePlace', 'fights'] as const).map((column) => damageText(numbers, column)))
      .toEqual(['1.45×', '1,195', '25%', '–', '47', '4.39', '5,902']);
    expect([damageText(null, 'dealt'), damageText(null, 'fights')]).toEqual(['–', '0']);
  });

  it("has a 1× that is the average of the bots' own fights, for damage dealt and taken", () => {
    const { stats: bots } = BOTS as unknown as BotNumbers;
    expect(bots.fights.filter(({ id }) => !(id in UNITS))).toEqual([]);
    const rows = comparedDamage(playStats([]), bots);
    expect(rows.length).toBe(bots.fights.length);
    for (const column of ['relativeDealt', 'relativeTaken'] as const) {
      const ratios = rows.flatMap(({ bots: numbers }) => (numbers === null || numbers[column] === null ? [] : [numbers[column]]));
      expect(Math.min(...ratios)).toBeLessThan(1);
      expect(Math.max(...ratios)).toBeGreaterThan(1);
    }
  });
});
