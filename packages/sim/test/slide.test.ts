import { describe, expect, it } from 'vitest';
import { Fight } from '../src/combat/combat.js';
import { slideHex, slidePath } from '../src/combat/slide.js';
import type { PlacedUnit, UnitState } from '../src/combat/combat.js';
import { UNITS } from '../src/data/units.js';
import { BOARD_HEXES, distance, fromOffset, hexEquals, perspective } from '../src/hex.js';
import type { Team } from '../src/types.js';
import { castsOf, dashesOf, input, ofType, placed, stepTo } from './helpers.js';

const RELEASE = 1 + 0.4 * 30;
const GAP = 0.1 * 30;
const flight = (hexes: number) => Math.ceil((hexes * 30) / 12);
const at = (col: number, row: number) => fromOffset({ col, row });
const enemy = (unitId: Parameters<typeof placed>[0], col: number, row: number) => placed(unitId, 6 - col, 7 - row);

function surf(B: readonly PlacedUnit[], options: { col?: number; row?: number; friends?: readonly PlacedUnit[]; seed?: number; prepare?: (fight: Fight, legolas: UnitState) => void } = {}) {
  const { col = 3, row = 3, friends = [], seed = 1, prepare } = options;
  const fight = new Fight(input([placed('legolas', col, row), ...friends], B, seed));
  const legolas = fight.state.units.find((u) => u.unitId === 'legolas')!;
  for (const unit of fight.state.units) if (unit !== legolas) fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: 3 });
  Object.assign(legolas, { mana: legolas.base.maxMana });
  prepare?.(fight, legolas);
  const events = stepTo(fight, 1);
  const cast = castsOf(events)[0]!;
  return { fight, legolas, events, cast, dash: dashesOf(events)[0], unit: (id: string) => fight.state.units.find((u) => u.unitId === id)! };
}

describe('Shield-surf (sim-spec 10.3 and 10.4, Slide)', () => {
  it('is one step: a slide of 3 hexes and 5 arrows of 0.3 D that can crit, at the enemies within 4 hexes of it', () => {
    expect(UNITS.legolas.ability.steps).toEqual([
      { select: { kind: 'nearSlide', radius: 4 }, effects: [{ kind: 'slide', hexes: 3 }, { kind: 'damage', pct: 30, type: 'physical', hits: 5, canCrit: true }] },
    ]);
  });

  it('slides up to 3 hexes to the free hex farthest from any enemy that keeps his target in range', () => {
    const { dash, legolas, unit } = surf([enemy('gimli', 3, 4)]);
    const gimli = unit('gimli');
    expect(dash).toMatchObject({ kind: 'slide', from: at(3, 3), tick: 1, departTick: RELEASE, arriveTick: RELEASE + 3 * 5 });
    expect(distance(at(3, 3), dash!.to)).toBe(3);
    expect(distance(dash!.to, gimli.hex)).toBe(legolas.stats.range);
  });

  it('goes by his nearest enemy he can target, not by his target, and no arrow seeks one he cannot', () => {
    const aimed = (fight: Fight, legolas: UnitState) => Object.assign(legolas, { target: fight.state.units.find((u) => u.unitId === 'gimli')!.id });
    const enemies = [enemy('gimli', 3, 6), enemy('sam', 0, 4)];
    const seen = surf(enemies, { prepare: aimed });
    const unseen = surf(enemies, {
      prepare: (fight, legolas) => {
        aimed(fight, legolas);
        const sam = fight.state.units.find((u) => u.unitId === 'sam')!;
        fight.applyStatus(sam.id, sam.id, { kind: 'untargetable', seconds: 3 });
      },
    });
    const [gimli, sam] = [seen.unit('gimli').hex, seen.unit('sam').hex];
    const spots = BOARD_HEXES.filter((hex) => distance(at(3, 3), hex) <= 3 && distance(hex, gimli) <= seen.legolas.stats.range && !hexEquals(hex, gimli) && !hexEquals(hex, sam));
    const nearest = (hex: typeof gimli) => Math.min(distance(hex, gimli), distance(hex, sam));
    expect(nearest(seen.dash!.to)).toBe(Math.max(...spots.map(nearest)));
    expect(distance(unseen.dash!.to, gimli)).toBe(Math.max(...spots.map((hex) => distance(hex, gimli))));
    expect(nearest(unseen.dash!.to)).toBeLessThan(nearest(seen.dash!.to));
    expect(new Set(seen.cast.aims[0]!.units.map((u) => u.unit))).toEqual(new Set([seen.unit('gimli').id, seen.unit('sam').id]));
    expect(new Set(unseen.cast.aims[0]!.units.map((u) => u.unit))).toEqual(new Set([unseen.unit('gimli').id]));
  });

  it('takes the longer slide among spots as far from the enemies, then the tie-break of section 5 in his team’s perspective', () => {
    const range = { range: 4 };
    const free = () => true;
    const from = at(3, 3);
    const foe = at(3, 7);
    const pick = (team: Team) => {
      const seen = (hex: typeof from) => perspective(team, hex);
      return slideHex({ team, hex: seen(from), stats: range }, 3, seen(foe), [{ hex: seen(foe), slot: 0 } as never], free);
    };
    const best = pick('A');
    const roomy = BOARD_HEXES.filter((hex) => distance(from, hex) <= 3 && distance(hex, foe) === 4);
    expect(roomy.length).toBeGreaterThan(1);
    expect(distance(best, foe)).toBe(4);
    expect(distance(from, best)).toBe(Math.max(...roomy.map((hex) => distance(from, hex))));
    expect(perspective('B', pick('B'))).toEqual(best);
  });

  it('goes as near his range as it can when no spot reaches his target', () => {
    const { dash, unit } = surf([enemy('gimli', 3, 7)], { row: 0, prepare: (fight, legolas) => Object.assign(legolas.stats, { range: 1 }) && fight });
    expect(distance(at(3, 0), unit('gimli').hex)).toBe(7);
    expect(distance(dash!.to, unit('gimli').hex)).toBe(7 - 3);
  });

  it('stays where he is, with no dash event, when nowhere free is better, and looses his arrows all the same', () => {
    const from = at(0, 0);
    const foe = at(3, 0);
    expect(slideHex({ team: 'A', hex: from, stats: { range: 4 } }, 3, foe, [{ hex: foe, slot: 0 } as never], () => false)).toEqual(from);
    expect(slidePath('A', from, from)).toEqual([from]);
    const { cast, dash, unit } = surf([enemy('gimli', 3, 4)], { prepare: (fight) => Object.assign(fight, { isFreeFor: () => () => false }) });
    expect(dash).toBeUndefined();
    expect(cast.aims[0]!.units.map((u) => u.unit)).toEqual(Array(5).fill(unit('gimli').id));
    expect(cast.readyTick).toBe(RELEASE + 4 * GAP + 3);
  });

  it('gives a lone enemy all 5 arrows, 3 ticks apart, flying from where the slide ends, each with its own crit', () => {
    let crits = 0;
    for (const seed of [1, 2, 3, 4]) {
      const { fight, events, cast, legolas, unit } = surf([enemy('gimli', 3, 4)], { seed });
      const gimli = unit('gimli');
      const lands = [0, 1, 2, 3, 4].map((k) => RELEASE + k * GAP + flight(4));
      expect(cast).toMatchObject({ releaseTick: RELEASE, readyTick: RELEASE + 3 * 5 + 3 });
      expect(cast.aims).toEqual([
        { step: 0, select: 'nearSlide', side: 'enemy', delivery: 'slide', units: lands.map((landTick) => ({ unit: gimli.id, landTick })), hexes: [], hits: 1, hitGap: GAP, centre: null },
      ]);
      events.push(...stepTo(fight, lands[4]!));
      const hits = ofType(events, 'damage').filter((e) => e.source === legolas.id && e.kind === 'ability');
      expect(hits.map((h) => [h.tick, h.target])).toEqual(lands.map((tick) => [tick, gimli.id]));
      for (const hit of hits) expect(hit.amount).toBe(hit.crit ? 120 : 86);
      crits += hits.filter((h) => h.crit).length;
    }
    expect(crits).toBeGreaterThan(0);
  });

  it('deals the arrows round the enemies near his path, his target first, then those nearest the path', () => {
    const { cast, unit, dash } = surf([enemy('gimli', 3, 4), enemy('haldir', 3, 6), enemy('sam', 3, 5)]);
    const path = slidePath('A', at(3, 3), dash!.to);
    const gap = (id: string) => Math.min(...path.map((hex) => distance(hex, unit(id).hex)));
    expect([gap('gimli'), gap('sam'), gap('haldir')]).toEqual([1, 2, 3]);
    expect(cast.aims[0]!.units.map((u) => u.unit)).toEqual(['gimli', 'sam', 'haldir', 'gimli', 'sam'].map((id) => unit(id).id));
  });

  it('puts his target first though another enemy is nearer, and leaves out enemies more than 4 hexes from the path', () => {
    const { cast, unit, dash } = surf([enemy('gimli', 3, 4), enemy('haldir', 3, 6), enemy('sam', 0, 7)], {
      col: 4,
      row: 1,
      prepare: (fight, legolas) => Object.assign(legolas, { target: fight.state.units.find((u) => u.unitId === 'haldir')!.id }),
    });
    const path = slidePath('A', at(4, 1), dash?.to ?? at(4, 1));
    expect(Math.min(...path.map((hex) => distance(hex, unit('sam').hex)))).toBeGreaterThan(4);
    expect(cast.aims[0]!.units.map((u) => u.unit)).toEqual(['haldir', 'gimli', 'haldir', 'gimli', 'haldir'].map((id) => unit(id).id));
  });

  it('claims where it ends from the cast, and stands there from the release', () => {
    const { fight, legolas, dash } = surf([enemy('gimli', 3, 4)]);
    expect(fight.isFreeFor(null)(dash!.to)).toBe(false);
    stepTo(fight, RELEASE - 1);
    expect(legolas.hex).toEqual(at(3, 3));
    stepTo(fight, RELEASE);
    expect(legolas.hex).toEqual(dash!.to);
  });

  it('interrupted in the wind-up, stays on its hex, frees the claim, looses nothing and has its mana back', () => {
    const { fight, legolas, dash } = surf([enemy('gimli', 3, 4)]);
    fight.applyStatus(legolas.id, legolas.id, { kind: 'stun', seconds: 2 });
    expect(legolas.mana).toBe(legolas.base.maxMana);
    expect(fight.isFreeFor(null)(dash!.to)).toBe(true);
    const events = stepTo(fight, 50);
    expect(hexEquals(legolas.hex, at(3, 3))).toBe(true);
    expect(ofType(events, 'damage')).toEqual([]);
  });

  it('stunned after the release, slides on to the end and looses every arrow', () => {
    const { fight, legolas, dash } = surf([enemy('gimli', 3, 4)]);
    stepTo(fight, RELEASE + 1);
    fight.applyStatus(legolas.id, legolas.id, { kind: 'stun', seconds: 2 });
    const events = stepTo(fight, 50);
    expect(ofType(events, 'interrupt')).toEqual([]);
    expect(legolas.hex).toEqual(dash!.to);
    expect(ofType(events, 'damage').filter((e) => e.source === legolas.id).map((e) => e.tick)).toEqual([0, 1, 2, 3, 4].map((k) => RELEASE + k * GAP + flight(4)));
  });

  it('dead on the way, lands the arrows he has loosed and no more', () => {
    const { fight, legolas } = surf([enemy('gimli', 3, 4)], { friends: [placed('sam', 0, 0)] });
    stepTo(fight, RELEASE + GAP);
    Object.assign(legolas, { alive: false });
    const events = stepTo(fight, 60);
    expect(ofType(events, 'damage').map((e) => e.tick)).toEqual([0, 1].map((k) => RELEASE + k * GAP + flight(4)));
  });
});
