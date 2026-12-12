import { describe, expect, it } from 'vitest';
import type { CombatEvent } from '../src/combat/events.js';
import { castsOf, deathsOf, ofType, statusesOf } from './helpers.js';
import { a, b, bearing, damagesOf, healed, healsOn, poisonHit, setHealth, stage, statusEvent, stunUntil, unitOf, woundedOn } from './shelob.js';

function dealt(events: readonly CombatEvent[], sourceId: number): [number, number][] {
  return damagesOf(events).flatMap((e) => (e.source === sourceId ? [[e.tick, e.amount] as [number, number]] : []));
}

describe('Wounded cuts every heal the unit receives by 50% (sim-spec 9.2)', () => {
  it.each([
    ['Sam’s Loyal', 'sam', 3, 5, 32, 80],
    ['Elrond’s Healer of Rivendell', 'elrond', 3, 7, 35, 175],
    ['Aragorn’s Andúril', 'aragorn', 3, 7, 32, 120],
  ] as const)('an ability’s `heal`: %s', (_, healerId, col, row, release, amount) => {
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4), b(healerId, col, row)], { free: { [healerId]: 20 }, fill: [healerId] });
    const [gimli, healer] = [unitOf(s.fight, 'gimli', 'B'), unitOf(s.fight, healerId, 'B')];
    s.to(16);
    setHealth(gimli, 700);
    s.to(release);
    expect(castsOf(s.events).filter((c) => c.unit === healer.id)).toMatchObject([{ tick: 20, releaseTick: release }]);
    expect(ofType(s.events, 'heal')).toEqual([healed(release, healer, gimli, amount)]);
    expect(gimli.health).toBe(700 + amount);
  });

  it('`healFromDamage`: Gollum’s bites heal him 20, not 40', () => {
    const s = stage([a('shelob', 3, 3)], [b('gollum', 3, 4)], { free: { gollum: 70 }, fill: ['gollum'] });
    const gollum = unitOf(s.fight, 'gollum', 'B');
    s.to(16);
    setHealth(gollum, 640);
    s.to(90);
    expect(dealt(s.events, gollum.id)).toEqual([
      [82, 80],
      [85, 80],
      [88, 80],
    ]);
    expect(healsOn(s.events, gollum)).toEqual([
      [82, 20],
      [85, 20],
      [88, 20],
    ]);
  });

  it('Ent regeneration: 2% of 1,040 = 20.8 → 10.4 → 10 while Wounded, 21 after', () => {
    const s = stage([a('shelob', 3, 3)], [b('treebeard', 3, 4)]);
    const treebeard = unitOf(s.fight, 'treebeard', 'B');
    s.to(16);
    setHealth(treebeard, 800);
    s.to(150);
    expect(healsOn(s.events, treebeard)).toEqual([
      [30, 10],
      [60, 10],
      [90, 10],
      [120, 10],
      [150, 21],
    ]);
  });

  it('the Elven Cloak: 2% of 910 = 18.2 → 9.1 → 9 while Wounded, 18 after', () => {
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4, ['elven-cloak'])]);
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(16);
    setHealth(gimli, 700);
    s.to(150);
    expect(healsOn(s.events, gimli)).toEqual([
      [30, 9],
      [60, 9],
      [90, 9],
      [120, 9],
      [150, 18],
    ]);
  });

  it('Hands of the King: 1% of 910 = 9.1 → 4.55 → 5 while Wounded, 9 after, each naming the Gift', () => {
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4)], { gifts: ['hands-of-the-king'] });
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(16);
    setHealth(gimli, 700);
    s.to(150);
    expect(healsOn(s.events, gimli)).toEqual([
      [30, 5],
      [60, 5],
      [90, 5],
      [120, 5],
      [150, 9],
    ]);
    for (const e of ofType(s.events, 'heal')) expect(e.gift).toBe('hands-of-the-king');
  });

  it('Vilya: 80 → 40 while Wounded, 80 after', () => {
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4, ['vilya'])]);
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(16);
    setHealth(gimli, 700);
    s.to(180);
    expect(healsOn(s.events, gimli)).toEqual([
      [60, 40],
      [120, 40],
      [180, 80],
    ]);
  });

  it('Glamdring: 20% of 207 = 41.4 → 20.7 → 21', () => {
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4, ['glamdring'])], { free: { gimli: 70 }, fill: ['gimli'] });
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(16);
    setHealth(gimli, 700);
    s.to(82);
    expect(dealt(s.events, gimli.id)).toEqual([[82, 207]]);
    expect(healsOn(s.events, gimli)).toEqual([[82, 21]]);
  });

  it('Athelas: 200 → 100', () => {
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4, ['athelas'])], { free: { gimli: 70 }, fill: ['gimli'] });
    const gimli = unitOf(s.fight, 'gimli', 'B');
    expect(gimli.stats.maxHealth).toBe(1060);
    s.to(16);
    setHealth(gimli, 700);
    s.to(82);
    expect(healsOn(s.events, gimli)).toEqual([[82, 100]]);
  });

  it('a Grace’s heal: the poison’s damage that would kill is a save at 1 Health, and the heal of 300 is cut to 150', () => {
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4), b('arwen', 3, 5)], {
      free: { arwen: 0 },
      fill: ['arwen'],
      prepare: (f) => setHealth(unitOf(f, 'gimli', 'B'), 100),
    });
    const [gimli, arwen] = [unitOf(s.fight, 'gimli', 'B'), unitOf(s.fight, 'arwen', 'B')];
    s.to(16);
    stunUntil(s.fight, arwen, 400);
    expect(statusesOf(s.events, 'grace')).toEqual([statusEvent(16, arwen, gimli, 'grace', 300, 166)]);
    expect(statusesOf(s.events, 'wounded')).toEqual([statusEvent(16, s.shelob, gimli, 'wounded', 50, 136)]);
    s.to(46);
    const on46 = s.events.filter((e) => e.tick === 46 && (e.type === 'damage' || e.type === 'heal' || e.type === 'death'));
    expect(on46).toEqual([poisonHit(46, s.shelob, gimli, 99, { savedBy: arwen }), healed(46, arwen, gimli, 150)]);
    expect([gimli.alive, gimli.health]).toEqual([true, 151]);
    s.to(76);
    expect(damagesOf(s.events).filter((e) => e.tick === 76)).toEqual([poisonHit(76, s.shelob, gimli, 160)]);
    expect(deathsOf(s.events)).toEqual([{ type: 'death', tick: 76, unit: gimli.id, executedBy: null }]);
  });
});

describe('when Wounded ends (sim-spec 10.6, Poisons, and 12.1)', () => {
  it.each([
    [120, 135, 175],
    [121, 136, 350],
  ] as const)('a heal on the expiry tick is whole: Elrond’s cast on %i, released on %i, heals %i', (cast, release, amount) => {
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4), b('elrond', 3, 7)], { free: { elrond: cast }, fill: ['elrond'] });
    const [gimli, elrond] = [unitOf(s.fight, 'gimli', 'B'), unitOf(s.fight, 'elrond', 'B')];
    s.to(16);
    setHealth(gimli, 700);
    s.to(140);
    expect(ofType(s.events, 'heal')).toEqual([healed(release, elrond, gimli, amount)]);
    expect(gimli.health).toBe(release === 136 ? 410 : 235);
    expect(statusesOf(s.events, 'wounded')).toHaveLength(1);
    expect(woundedOn(gimli)).toBeNull();
  });

  it('a renewed Wounded still cuts after the first poison has ended', () => {
    const s = stage([a('shelob', 2, 3), a('shelob', 3, 3)], [b('gimli', 3, 4, [], 2), b('elrond', 3, 7)], {
      casts: [1, 11],
      free: { elrond: 125 },
      fill: ['elrond'],
      prepare: (f) => setHealth(unitOf(f, 'gimli', 'B'), 1500),
    });
    const [gimli, elrond] = [unitOf(s.fight, 'gimli', 'B'), unitOf(s.fight, 'elrond', 'B')];
    s.to(140);
    expect(ofType(s.events, 'heal')).toEqual([healed(140, elrond, gimli, 175)]);
    expect(gimli.health).toBe(555);
  });
});

describe('Wounded doesn’t touch shields (sim-spec 9.2 and 12.1)', () => {
  it('Galadriel’s 0.5 S shield lands whole on a Wounded unit, and takes the poison first', () => {
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4), b('galadriel', 3, 6)], { free: { galadriel: 20 }, fill: ['galadriel'] });
    const [gimli, galadriel] = [unitOf(s.fight, 'gimli', 'B'), unitOf(s.fight, 'galadriel', 'B')];
    s.to(38);
    expect(ofType(s.events, 'shield').filter((e) => e.target === gimli.id)).toEqual([
      { type: 'shield', tick: 38, source: galadriel.id, target: gimli.id, amount: 250, expiresTick: 158, gift: null },
    ]);
    expect(gimli.statuses.shield).toBe(250);
    s.to(46);
    expect(damagesOf(s.events).filter((e) => e.target === gimli.id)).toEqual([poisonHit(46, s.shelob, gimli, 160, { absorbed: 160 })]);
    expect([gimli.health, gimli.statuses.shield]).toEqual([910, 90]);
  });
});

describe('Wounded in overtime (sim-spec 9.2; design 12, item 9)', () => {
  it('multiplies with overtime’s cut, rounded once, and isn’t shortened', () => {
    const s = stage([a('shelob', 3, 3)], [b('treebeard', 3, 4)], { casts: [920], hold: 1300 });
    const treebeard = unitOf(s.fight, 'treebeard', 'B');
    s.to(935);
    setHealth(treebeard, 1000);
    expect(statusesOf(s.events, 'wounded')).toEqual([statusEvent(935, s.shelob, treebeard, 'wounded', 50, 1055)]);
    s.to(1080);
    expect(healsOn(s.events, treebeard).filter(([tick]) => tick > 935)).toEqual([
      [960, 8],
      [990, 7],
      [1020, 6],
      [1050, 5],
      [1080, 8],
    ]);
    expect(treebeard.health).toBe(170);
  });
});

describe('Wounded on the One Ring’s bearer at Grip (sim-spec 12.6)', () => {
  it('cuts the bearer’s own heals, while another unit’s heal does nothing and emits nothing', () => {
    const s = stage([a('shelob', 3, 3)], [bearing(b('treebeard', 3, 4), 7), b('elrond', 3, 7)], { casts: [100], free: { elrond: 130 }, fill: ['elrond'] });
    const [treebeard, elrond] = [unitOf(s.fight, 'treebeard', 'B'), unitOf(s.fight, 'elrond', 'B')];
    expect(treebeard.stats.maxHealth).toBe(832);
    s.to(115);
    setHealth(treebeard, 700);
    expect(statusesOf(s.events, 'wounded')).toEqual([statusEvent(115, s.shelob, treebeard, 'wounded', 50, 235)]);
    s.to(240);
    expect(castsOf(s.events).filter((c) => c.unit === elrond.id)).toMatchObject([{ tick: 130, releaseTick: 145 }]);
    expect(ofType(s.events, 'heal').filter((e) => e.source === elrond.id)).toEqual([]);
    expect(healsOn(s.events, treebeard)).toEqual([
      [120, 8],
      [150, 8],
      [180, 8],
      [210, 8],
      [240, 17],
    ]);
    expect(treebeard.health).toBe(109);
  });
});
