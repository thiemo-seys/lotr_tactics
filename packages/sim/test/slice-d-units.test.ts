// Roster slice D's unit, Shelob, as data and on the board (docs/design.md sections 2, 4 and 5;
// docs/sim-spec.md sections 7.1, 10.5, 10.6 and 12.2 to 12.3, and 15's roster slice D items on Sting of
// Shelob and `data.test.ts`). The poison and Wounded are in poison.test.ts and wounded.test.ts.
//
// Written from the spec before the build: `shelob` is read through casts so that this file compiles
// before the data has it.

import { describe, expect, it } from 'vitest';
import { Fight } from '../src/combat/combat.js';
import { teamTraitCounts } from '../src/combat/fighters.js';
import { UNIT_NAMES } from '../src/data/names.js';
import { UNIT_ORDER, UNITS, type UnitId } from '../src/data/units.js';
import { castsOf, dashesOf, displacesOf, input, ofType, statusesOf } from './helpers.js';
import { a, b, stage, statusEvent, unitOf } from './shelob.js';

const SHELOB: string = 'shelob';

/** A unit's definition, looked up by a string id. */
interface Def {
  readonly id: string;
  readonly cost: number;
  readonly origin: string;
  readonly classes: readonly string[];
  readonly template: string;
  readonly range?: number;
  readonly large?: boolean;
  readonly ability: { readonly name: string; readonly windupSeconds: number; readonly delivery: string; readonly steps: readonly unknown[] };
}
const units = UNITS as unknown as Readonly<Record<string, Def | undefined>>;
const roster = Object.values(units) as Def[];
const names = UNIT_NAMES as unknown as Readonly<Record<string, { readonly name: string; readonly ability: string } | undefined>>;

describe('the roster with Shelob (design 5; sim-spec 7.1)', () => {
  it('has 45 ids in section 7.1’s order, `shelob` last', () => {
    const ids = (
      'sam, merry, pippin, beregond, hama, grishnakh, sharku, gorbag, frodo, haldir, faramir, gamling, ' +
      'balin, lurtz, radagast, ringwraith, bilbo, gollum, gimli, boromir, eomer, eowyn, ugluk, khamul, ' +
      'legolas, elrond, aragorn, theoden, dain, saruman, gothmog, gandalf, galadriel, witch-king, treebeard, sauron, ' +
      'grima, shagrat, olog-hai, mouth-of-sauron, gloin, bandobras, arwen, alatar, shelob'
    ).split(', ');
    expect(ids).toHaveLength(45);
    expect([...(UNIT_ORDER as readonly string[])]).toEqual(ids);
    expect(Object.keys(UNITS)).toEqual(ids);
  });

  it('names her Shelob and her ability Sting of Shelob, not Sting', () => {
    expect(names[SHELOB]).toEqual({ name: 'Shelob', ability: 'Sting of Shelob' });
  });

  it('has 9 units at every cost', () => {
    expect([1, 2, 3, 4, 5].map((cost) => roster.filter((u) => u.cost === cost).length)).toEqual([9, 9, 9, 9, 9]);
  });

  it('has 7 Mordor units and 7 Burglars', () => {
    // Mordor: Grishnákh, Gorbag, Shagrat, Gothmog, the Olog-hai, the Mouth of Sauron and Shelob.
    // Burglar: Merry, Grishnákh, the Ringwraith, Bilbo, Gollum, Frodo and Shelob (design 4).
    expect(roster.filter((u) => u.origin === 'mordor')).toHaveLength(7);
    expect(roster.filter((u) => u.classes.includes('burglar'))).toHaveLength(7);
  });

  it('marks Treebeard, Sauron, the Olog-hai and Shelob as Large, and no others', () => {
    expect(roster.filter((u) => u.large === true).map((u) => u.id)).toEqual(['treebeard', 'sauron', 'olog-hai', 'shelob']);
  });
});

describe('Shelob (design 5, with roster slice D)', () => {
  it('is a 5-cost Mordor Burglar on the Bruiser template, Range 1, Large', () => {
    const shelob = units[SHELOB]!;
    expect({ cost: shelob.cost, origin: shelob.origin, classes: [...shelob.classes], template: shelob.template, large: shelob.large }).toEqual({
      cost: 5,
      origin: 'mordor',
      classes: ['burglar'],
      template: 'bruiser',
      large: true,
    });
  });

  it('has 1,120 Health, 88 Attack Damage, 0.65 Attack Speed, Range 1, 50 Armor and Magic Resist and mana 10 / 80 at 1★', () => {
    // sim-spec 7.3: the Bruiser's 700 and 55 × (1 + 0.15 × 4) = 1,120 and 88; 30 + 5 × 4 = 50.
    const fight = new Fight(input([a('shelob', 3, 0)], [b('gimli', 3, 7)]));
    const base = unitOf(fight, 'shelob', 'A').base;
    expect([base.maxHealth, base.attackDamage, base.attackSpeed, base.range, base.armor, base.magicResist, base.startMana, base.maxMana]).toEqual([
      1120, 88, 0.65, 1, 50, 50, 10, 80,
    ]);
  });

  it('casts Sting of Shelob: `target`, stun 1.5 s, then poison 0.4 D true a second for 4 s with Wounded 50%; a 0.5 s strike', () => {
    // sim-spec 10.3: `{ kind: 'poison', pct, seconds, type, woundedPct }`, pct the D multiple in whole percents.
    const ability = units[SHELOB]!.ability;
    expect(ability).toMatchObject({ name: 'Sting of Shelob', windupSeconds: 0.5, delivery: 'strike' });
    expect(ability.steps).toEqual([
      {
        select: { kind: 'target' },
        effects: [
          { kind: 'stun', seconds: 1.5 },
          { kind: 'poison', pct: 40, seconds: 4, type: 'true', woundedPct: 50 },
        ],
      },
    ]);
  });

  it('counts towards Mordor and Burglar', () => {
    const counts = teamTraitCounts([{ unitId: SHELOB as UnitId, items: [] }], []);
    expect(counts).toMatchObject({ mordor: 1, burglar: 1 });
    expect(Object.entries(counts).filter(([, n]) => n > 0)).toHaveLength(2);
  });

  it('with Grishnákh, Mordor 2 and Burglar 2: the grunt is spread to her, and she leaps at tick 0 though Large', () => {
    // Shelob on (3, 3) and Grishnákh on (5, 3): both row 3, so Shelob, the lower column, has action
    // slot 0. Mordor 2: 1 grunt, given to the first Mordor unit in action-slot order (sim-spec 12.3),
    // Shelob. Burglar 2: both leap at tick 0, with a `dash` of kind `leap` departing on 0; a leap is
    // her own move, not a displacement (design 4). Team B stands on board rows 7, far from both.
    const fight = new Fight(input([a('shelob', 3, 3), a('grishnakh', 5, 3)], [b('gimli', 3, 7), b('haldir', 0, 7)]));
    const [shelob, grishnakh] = [unitOf(fight, 'shelob', 'A'), unitOf(fight, 'grishnakh', 'A')];
    expect(teamTraitCounts([{ unitId: SHELOB as UnitId, items: [] }, { unitId: 'grishnakh', items: [] }], [])).toMatchObject({ mordor: 2, burglar: 2 });
    expect(ofType(fight.events, 'spawn').filter((e) => e.summon)).toMatchObject([{ unitId: 'orc-grunt', team: 'A', owner: shelob.id }]);
    const leaps = dashesOf(fight.events).filter((d) => d.kind === 'leap');
    expect(leaps).toHaveLength(2);
    expect(leaps.map((d) => [d.unit, d.departTick])).toEqual(
      expect.arrayContaining([
        [shelob.id, 0],
        [grishnakh.id, 0],
      ]),
    );
  });
});

describe('Sting of Shelob’s wind-up and Large (sim-spec 10.5 and 10.6)', () => {
  it('a stun in her 0.5 s wind-up interrupts it: nothing lands, and she casts again afresh once the stun ends', () => {
    // Beregond (team B) on board (3, 4), next to her, casts Shield bash on 1 and releases on 13, inside
    // her wind-up (1 to 15): she is stunned to 43, with the `interrupt` after the stun's `status`, and her
    // mana is back at 80. On 43 she casts again, releasing on 58, ready on 61: Beregond is stunned to
    // 103 and poisoned to 178.
    const s = stage([a('shelob', 3, 3)], [b('beregond', 3, 4)], { free: { beregond: 0 }, fill: ['beregond'], keepShelob: true });
    const [shelob, beregond] = [s.shelob, unitOf(s.fight, 'beregond', 'B')];
    s.to(13);
    expect(s.events.filter((e) => e.tick === 13 && (e.type === 'interrupt' || (e.type === 'status' && e.target === shelob.id)))).toEqual([
      statusEvent(13, beregond, shelob, 'stun', null, 43),
      { type: 'interrupt', tick: 13, unit: shelob.id, source: beregond.id, castTick: 1 },
    ]);
    expect(shelob.mana).toBe(80);
    s.to(58);
    expect(statusesOf(s.events, 'poison').filter((e) => e.tick < 58)).toEqual([]);
    expect(castsOf(s.events).filter((c) => c.unit === shelob.id)).toMatchObject([{ tick: 1 }, { tick: 43, releaseTick: 58, readyTick: 61 }]);
    expect(s.events.filter((e) => e.tick === 58 && e.type === 'status' && e.target === beregond.id)).toEqual([
      statusEvent(58, shelob, beregond, 'stun', null, 103),
      statusEvent(58, shelob, beregond, 'poison', 160, 178),
      statusEvent(58, shelob, beregond, 'wounded', 50, 178),
    ]);
  });

  it('she isn’t displaced: Bandobras’s knockback leaves her where she stands, and his blow lands', () => {
    // Bandobras (cost 2) on board (3, 4), next to her, casts Bullroarer on 1 and releases on 13: 1.2 D
    // × 1.25 = 300 physical, 300 × 100 / 150 = 200, and a knockback of 2 that a Large unit ignores,
    // emitting nothing (sim-spec 10.6, Displacement).
    const s = stage([a('shelob', 3, 3)], [b('bandobras', 3, 4)], { casts: [], free: { bandobras: 0 }, fill: ['bandobras'] });
    const [shelob, bandobras] = [s.shelob, unitOf(s.fight, 'bandobras', 'B')];
    const hex = { ...shelob.hex };
    s.to(20);
    expect(ofType(s.events, 'damage').filter((e) => e.target === shelob.id)).toMatchObject([{ tick: 13, source: bandobras.id, amount: 200, kind: 'ability' }]);
    expect(displacesOf(s.events)).toEqual([]);
    expect(shelob.hex).toEqual(hex);
  });
});
