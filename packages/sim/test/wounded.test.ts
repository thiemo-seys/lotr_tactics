// Roster slice D's Wounded, which Shelob's poison brings (docs/design.md section 7, Healing, and
// section 12, items 8 and 9; docs/sim-spec.md sections 2, 9.2, 12.1, 12.6 and 15's roster slice D item
// on Wounded). The poison itself is in poison.test.ts.
//
// Shelob (team A) on (3, 3), axial (2, 3), casts Sting of Shelob on 1 and releases on 16 (unless a test
// says otherwise), Wounding her target, the nearest enemy, by 50% until 16 + 120 = 136, while its poison
// deals 160 true damage on 46, 76, 106 and 136 (see poison.test.ts). Her target stands on board (3, 4),
// axial (1, 4). Wounded heals restore round(amount × (100 − 50) / 100), and in overtime
// round(amount × (100 − overtime cut) × (100 − 50) / 10,000), rounded once (sim-spec 9.2).
//
// Gimli (cost 3 Bruiser): 910 Health, Armor 40, mana 10 / 80. Where a heal needs room, a test sets the
// target's Health after the release, and the numbers below keep it alive through the poison.

import { describe, expect, it } from 'vitest';
import type { CombatEvent } from '../src/combat/events.js';
import { castsOf, deathsOf, ofType, statusesOf } from './helpers.js';
import { a, b, bearing, damagesOf, healed, healsOn, poisonHit, setHealth, stage, statusEvent, stunUntil, unitOf, woundedOn } from './shelob.js';

/** [tick, amount] of the damage `source` dealt. */
function dealt(events: readonly CombatEvent[], sourceId: number): [number, number][] {
  return damagesOf(events).flatMap((e) => (e.source === sourceId ? [[e.tick, e.amount] as [number, number]] : []));
}

describe('Wounded cuts every heal the unit receives by 50% (sim-spec 9.2)', () => {
  it.each([
    // Sam (cost 1 Tank) on board (3, 5), axial (1, 5), casts Loyal on 20 and releases on 32: he swaps
    // with Gimli, the ally within 2 with the lowest Health %, and heals him 0.8 H = 160 → 80.
    ['Sam’s Loyal', 'sam', 3, 5, 32, 80],
    // Elrond (cost 4) on board (3, 7) casts on 20 and releases on 35: 1.0 H × 1.75 = 350 → 175 on Gimli,
    // and nothing on himself, at full Health, so no event.
    ['Elrond’s Healer of Rivendell', 'elrond', 3, 7, 35, 175],
    // Aragorn (cost 5) on board (3, 7) casts on 20 and releases on 32: 0.6 H × 2.0 = 240 → 120, as in
    // sim-spec 10.6's example.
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
    // Gollum (cost 3 Skirmisher: 650 Health) is Shelob's target, on 640 Health from 16. Stunned until 70
    // with full mana, he casts My precious on 70 and releases on 82: 3 bites of 0.4 D × 1.5 = 120
    // physical at Shelob, on 82, 85 and 88, each 120 × 100 / 150 = 80; 50% of 80 = 40, Wounded 20.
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
    // Treebeard (cost 5 Tank: 650 × 1.6 = 1,040 Health) regenerates on 30, 60, 90, 120 and 150; from 136
    // he isn't Wounded. On 800 Health from 16.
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
    // Gimli, a Dwarf, not kin of the Three, wears Vilya: on 60, 120 and 180 the ally with the lowest
    // Health %, Gimli, alone on his team, heals 80 (sim-spec 12.7).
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
    // Gimli with Glamdring (+15 Ability Power), stunned until 70 with full mana, casts And my axe! on 70
    // and releases on 82: 0.9 D × 1.5 × 115 / 100 = 310.5 physical at Shelob, next to him, 310.5 × 100 /
    // 150 = 207. Glamdring heals 20% of it.
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4, ['glamdring'])], { free: { gimli: 70 }, fill: ['gimli'] });
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(16);
    setHealth(gimli, 700);
    s.to(82);
    expect(dealt(s.events, gimli.id)).toEqual([[82, 207]]);
    expect(healsOn(s.events, gimli)).toEqual([[82, 21]]);
  });

  it('Athelas: 200 → 100', () => {
    // Gimli with Athelas (+150 Health: 1,060), stunned until 70 with full mana, casts on 70 and releases
    // on 82, when Athelas heals the ally with the lowest Health %, Gimli, alone on his team.
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4, ['athelas'])], { free: { gimli: 70 }, fill: ['gimli'] });
    const gimli = unitOf(s.fight, 'gimli', 'B');
    expect(gimli.stats.maxHealth).toBe(1060);
    s.to(16);
    setHealth(gimli, 700);
    s.to(82);
    expect(healsOn(s.events, gimli)).toEqual([[82, 100]]);
  });

  it('a Grace’s heal: the poison’s damage that would kill is a save at 1 Health, and the heal of 300 is cut to 150', () => {
    // Arwen (cost 3) on board (3, 5), axial (1, 5), 1 from Gimli and 2 from Shelob, casts Evenstar on 1
    // and releases on 16: Gimli, on 100 Health, the lowest Health % within 2, gains Grace holding 1.0 H
    // × 1.5 = 300, to 166. On 46 the poison's 160 would kill him: saved, taking 99, `savedBy` Arwen; he
    // heals 300 × 50 / 100 = 150, to 151 (sim-spec 9.1 and 9.2). On 76 the next 160 kills him.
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
    // Elrond casts on 120 and releases on 135: Wounded, 175. Gimli: 700 − 3 × 160 = 220, + 175 = 395.
    [120, 135, 175],
    // Elrond casts on 121 and releases on 136, when the Wounded has expired, at the start of the tick:
    // the poison's last 160 lands first (its entry is older), 220 → 60, then the whole 350, to 410.
    [121, 136, 350],
  ] as const)('a heal on the expiry tick is whole: Elrond’s cast on %i, released on %i, heals %i', (cast, release, amount) => {
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4), b('elrond', 3, 7)], { free: { elrond: cast }, fill: ['elrond'] });
    const [gimli, elrond] = [unitOf(s.fight, 'gimli', 'B'), unitOf(s.fight, 'elrond', 'B')];
    s.to(16);
    setHealth(gimli, 700);
    s.to(140);
    expect(ofType(s.events, 'heal')).toEqual([healed(release, elrond, gimli, amount)]);
    expect(gimli.health).toBe(release === 136 ? 410 : 235);
    // It ends with no event.
    expect(statusesOf(s.events, 'wounded')).toHaveLength(1);
    expect(woundedOn(gimli)).toBeNull();
  });

  it('a renewed Wounded still cuts after the first poison has ended', () => {
    // Two Shelobs on (2, 3) and (3, 3) cast on 1 and 11: the Wounded runs to 146 (poison.test.ts). Elrond
    // casts on 125 and releases on 140: 175. A 2★ Gimli (1,638 Health) on 1,500 from tick 0 has taken
    // 7 × 160 = 1,120 by then: 380 + 175 = 555.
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
    // Galadriel (cost 5) on board (3, 6), axial (0, 6), casts Light of the Eldar on 20 and releases on
    // 20 + 18 = 38: 0.5 × 250 × 2.0 = 250 on every ally for 4 s, to 158. On 46 it absorbs all 160.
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
    // Shelob casts on 920 and releases on 935: Wounded to 1055. Treebeard (1,040 Health, on 1,000 from
    // 935) regenerates 20.8 a second. Overtime's cut is 10% for each full second (sim-spec 6.1):
    //   960, n = 2: 20.8 × 80 × 50 / 10,000 = 8.32 → 8 (twice rounded, 16.64 → 17 → 8.5 → 9; cuts added,
    //   70%, 6.24 → 6; only the larger, 50%, 10.4 → 10);
    //   990, n = 3: 20.8 × 70 × 50 / 10,000 = 7.28 → 7;
    //   1020, n = 4: 20.8 × 60 × 50 / 10,000 = 6.24 → 6;
    //   1050, n = 5: 20.8 × 50 × 50 / 10,000 = 5.2 → 5;
    //   1080, n = 6, no longer Wounded: 20.8 × 40 / 100 = 8.32 → 8.
    // The poison: 192, 208, 224 and 240 (poison.test.ts). 1,000 + 34 − 864 = 170 left.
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
    // Treebeard bears the Ring at Corruption 7: Grip, and Burden of 20%, 1,040 − 208 = 832 max Health,
    // invisible until 90. Shelob casts on 100, once he can be targeted, and releases on 115: Wounded to
    // 235. His regeneration, his own heal: 2% of 832 = 16.64 → 8.32 → 8 while Wounded, 17 after.
    // Elrond (board (3, 7)) casts on 130 and releases on 145: his heal of 350 on Treebeard does nothing.
    // Team A's Eye's Nazgûl is stunned with the rest. Treebeard is on 700 from 115.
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
    // 700 + 4 × 8 + 17 − 4 × 160 = 109.
    expect(treebeard.health).toBe(109);
  });
});
