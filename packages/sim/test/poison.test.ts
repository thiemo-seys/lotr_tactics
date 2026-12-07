// Roster slice D's poison: Shelob's Sting of Shelob (docs/design.md sections 4, 5 and 7, Damage and
// Control effects; docs/sim-spec.md sections 2, 9.1, 10.2, 10.3, 10.5, 10.6, 12.1, 14 and 15's roster
// slice D items on Sting of Shelob, the poison's damage, several poisons and control effects). Wounded's
// cut of heals is in wounded.test.ts.
//
// Shelob (cost 5 Bruiser, sim-spec 7.3): 700 × 1.6 = 1,120 Health, Armor and Magic Resist 30 + 20 = 50,
// mana 10 / 80. Sting of Shelob winds up 0.5 s, 15 ticks: cast on 1, released on 16, ready on 19
// (sim-spec 10.6). At the release her target is stunned for 1.5 s, to 16 + 45 = 61, and poisoned for
// 4 s: 0.4 D at cost 5 = 0.4 × 200 × 2.0 = 160 a second at 1★ with 100 Ability Power (sim-spec 10.2),
// true damage, due on 46, 76, 106 and 136; the poison and its Wounded of 50% expire on 16 + 120 = 136.
//
// Her target is mostly Gimli (cost 3 Bruiser): 700 × 1.3 = 910 Health, Armor and Magic Resist 40, mana
// 10 / 80, on board (3, 4), axial (1, 4), next to Shelob on (3, 3), axial (2, 3), so the nearest enemy.

import { describe, expect, it } from 'vitest';
import { ABILITIES } from '../src/data/rules.js';
import type { UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import { castsOf, deathsOf, ofType, shrugEventsOf, statusesOf } from './helpers.js';
import {
  a,
  b,
  bearing,
  damagesOf,
  poisonDamagesOf,
  poisonHit,
  poisonsOn,
  setHealth,
  stage,
  statusEvent,
  stunUntil,
  unitOf,
  woundedOn,
} from './shelob.js';

/** The `status` events on `unit` on `tick`, in order. */
function statusesOn(events: readonly CombatEvent[], tick: number, unit: UnitState) {
  return ofType(events, 'status').filter((e) => e.tick === tick && e.target === unit.id);
}

/** [tick, source, amount] of each poison's damage. */
function poisonTicks(events: readonly CombatEvent[]): [number, number, number][] {
  return poisonDamagesOf(events).map((e) => [e.tick, e.source, e.amount]);
}

describe('Sting of Shelob at the release (sim-spec 10.3, 10.5, 10.6 and 14)', () => {
  it('stuns, then poisons, then Wounds the locked target, each with its `status` event, in that order', () => {
    // Gimli is stunned only until 16, so Shelob's stun takes hold with its event. Sim-spec 14: the
    // `poison` and `wounded` events come as the poison lands, `poison` first, after the stun's.
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4)], { free: { gimli: 16 } });
    const [shelob, gimli] = [s.shelob, unitOf(s.fight, 'gimli', 'B')];
    s.to(16);
    expect(castsOf(s.events)).toMatchObject([{ tick: 1, unit: shelob.id, ability: 'Sting of Shelob', releaseTick: 16, readyTick: 19 }]);
    expect(castsOf(s.events)[0]!.aims).toEqual([
      { step: 0, select: 'target', side: 'enemy', delivery: 'strike', units: [{ unit: gimli.id, landTick: 16 }], hexes: [], hits: 1, hitGap: 0, centre: null },
    ]);
    expect(statusesOn(s.events, 16, gimli)).toEqual([
      statusEvent(16, shelob, gimli, 'stun', null, 61),
      statusEvent(16, shelob, gimli, 'poison', 160, 136),
      statusEvent(16, shelob, gimli, 'wounded', 50, 136),
    ]);
    // combat.state lists both (sim-spec 12.1 and 14).
    expect(poisonsOn(gimli)).toMatchObject([{ source: shelob.id, value: 160, expiresTick: 136 }]);
    expect(woundedOn(gimli)).toEqual({ source: shelob.id, pct: 50, expiresTick: 136 });
  });

  it.each([
    // 0.4 D × 200 × cost factor 2.0 × star factor × Ability Power / 100 (sim-spec 10.2); Wounded's
    // 50% and the 4 s don't scale (sim-spec 10.2, with roster slice D).
    [1, [], 160],
    [2, [], 240],
    [3, [], 360],
    // A Staff: +15 Ability Power, 160 × 115 / 100 = 184.
    [1, ['staff'], 184],
  ] as const)('holds 0.4 D at Shelob’s star level and Ability Power: %i★ with %j, %i a second', (star, items, value) => {
    const s = stage([a('shelob', 3, 3, items, star)], [b('gimli', 3, 4)]);
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(46);
    const [poison] = statusesOf(s.events, 'poison');
    expect(poison).toMatchObject({ tick: 16, source: s.shelob.id, target: gimli.id, stat: null, expiresTick: 136, trait: null });
    expect(poison!.value).toBeCloseTo(value, 9);
    expect(statusesOf(s.events, 'wounded')).toEqual([statusEvent(16, s.shelob, gimli, 'wounded', 50, 136)]);
    expect(poisonDamagesOf(s.events)).toEqual([poisonHit(46, s.shelob, gimli, value)]);
  });

  it.each([
    ['untargetable', 'gimli'],
    ['dead', 'haldir'],
  ] as const)('stuns and poisons nothing when the locked target is %s at the release', (_, targetId) => {
    // Untargetable: Gimli, locked on tick 1, becomes untargetable on 5 for 1 s, to 35.
    // Dead: Haldir (cost 1 Archer, Armor 15) on board (3, 4), on 100 Health, is locked on tick 1; Shelob's
    // ally Beregond on (2, 3), axial (1, 3), next to him, casts Shield bash on 1 and releases on 13:
    // 200 × 100 / 115 = 173.91 → 174, which kills him. Gimli on board (3, 7) keeps team B alive.
    const B = targetId === 'gimli' ? [b('gimli', 3, 4)] : [b('haldir', 3, 4), b('gimli', 3, 7)];
    const A = targetId === 'gimli' ? [a('shelob', 3, 3)] : [a('shelob', 3, 3), a('beregond', 2, 3)];
    const s = stage(A, B, {
      free: { beregond: 0 },
      fill: ['beregond'],
      prepare: (f) => {
        if (targetId === 'haldir') setHealth(unitOf(f, 'haldir', 'B'), 100);
      },
    });
    const target = unitOf(s.fight, targetId, 'B');
    s.to(5);
    if (targetId === 'gimli') s.fight.applyStatus(target.id, target.id, { kind: 'untargetable', seconds: 1 });
    s.to(200);
    expect(castsOf(s.events).find((c) => c.unit === s.shelob.id)!.aims[0]!.units).toEqual([{ unit: target.id, landTick: 16 }]);
    if (targetId === 'haldir') expect(deathsOf(s.events)).toEqual([{ type: 'death', tick: 13, unit: target.id, executedBy: null }]);
    expect(ofType(s.events, 'status').filter((e) => e.source === s.shelob.id && e.tick === 16)).toEqual([]);
    expect([...statusesOf(s.events, 'poison'), ...statusesOf(s.events, 'wounded')]).toEqual([]);
    expect(poisonDamagesOf(s.events)).toEqual([]);
  });
});

describe('the poison’s damage (sim-spec 9.1 and 10.6, Poisons)', () => {
  it('comes once a second for 4 s, the last on the tick the poison expires: true damage of kind `ability`, `poison` set, giving mana', () => {
    // 160 true on 46, 76, 106 and 136, unreduced by Gimli's 40 Armor and Magic Resist. Each gives him
    // floor(160 × 6 / 100) = 9 mana: 10 → 19 → … → 46. 910 − 4 × 160 = 270 Health. Shelob is stunned
    // from her release, which doesn't stop it.
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4)]);
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(46);
    expect(gimli.mana).toBe(19);
    s.to(300);
    expect(poisonDamagesOf(s.events)).toEqual([46, 76, 106, 136].map((tick) => poisonHit(tick, s.shelob, gimli, 160)));
    expect(damagesOf(s.events).filter((e) => e.target === gimli.id)).toHaveLength(4);
    expect([gimli.health, gimli.mana]).toEqual([270, 46]);
    // Both statuses are gone from 136, with no event (sim-spec 12.1).
    expect(poisonsOn(gimli)).toEqual([]);
    expect(woundedOn(gimli)).toBeNull();
    expect(ofType(s.events, 'status').filter((e) => e.tick === 136)).toEqual([]);
  });

  it('comes every `ABILITIES.poisonTickSeconds`, each its share of the damage a second: at 0.5 s, 80 eight times', () => {
    // At 0.5 s apart, 15 ticks: 4 / 0.5 = 8 entries, on 31, 46, …, 136, each 160 × 0.5 = 80, the same
    // 640 in all. Each gives Gimli floor(80 × 6 / 100) = 4 mana. The status still holds 160 a second.
    const rule = ABILITIES as { poisonTickSeconds: number };
    const was = rule.poisonTickSeconds;
    rule.poisonTickSeconds = 0.5;
    try {
      const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4)]);
      const gimli = unitOf(s.fight, 'gimli', 'B');
      s.to(300);
      expect(poisonDamagesOf(s.events)).toEqual([31, 46, 61, 76, 91, 106, 121, 136].map((tick) => poisonHit(tick, s.shelob, gimli, 80)));
      expect(statusesOf(s.events, 'poison')[0]).toMatchObject({ value: 160, expiresTick: 136 });
      expect([gimli.health, gimli.mana]).toEqual([270, 10 + 8 * 4]);
    } finally {
      rule.poisonTickSeconds = was;
    }
  });

  it('takes the Dark Lord’s amp at its tick: 160 × 1.15 = 184', () => {
    // Sauron on (6, 0): Dark Lord, +15% for a Mordor source (sim-spec 9.1).
    const s = stage([a('shelob', 3, 3), a('sauron', 6, 0)], [b('gimli', 3, 4)]);
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(200);
    expect(poisonTicks(s.events)).toEqual([46, 76, 106, 136].map((tick) => [tick, s.shelob.id, 184]));
    expect(gimli.health).toBe(910 - 4 * 184);
  });

  it.each([
    // Shelob alive: the Despair counts while it lasts, to 136, and not after: 120, 120, 160, 160.
    ['alive', [120, 120, 160, 160]],
    // Shelob dead on 60: her Despair as at her death, 25%, for every entry, 166's too (sim-spec 2,
    // Poison's value; 9.1, Despair).
    ['dead on 60', [120, 120, 120, 120]],
  ] as const)('takes Shelob’s Despair at its tick, or as at her death: %s', (state, amounts) => {
    // The Mouth of Sauron (team B, cost 4) on board (3, 6), axial (0, 6), 3 from Shelob, casts on 1 and
    // releases on 16: Despair 25% on Shelob, his target, to 16 + 120 = 136. Shelob casts on 31 and
    // releases on 46: poison due on 76, 106, 136 and 166. In Despair, max(0, 100 − 25) = 75%:
    // 160 × 0.75 = 120. Haldir on (6, 0) keeps team A alive. When she is to die, Shelob is set to 1 Health
    // on 46 and Beregond (board (2, 4), axial (0, 4), 2 from her, her nearest enemy) casts on 48 and
    // releases on 60: 200 × 100 / 150 = 133. Gimli and Beregond are Guardian 2 (sim-spec 12.3): Gimli's
    // 200 shield, to 240, absorbs the first 120 and 80 of the second.
    const dies = state !== 'alive';
    const s = stage([a('shelob', 3, 3), a('haldir', 6, 0)], [b('gimli', 3, 4), b('mouth-of-sauron', 3, 6), b('beregond', 2, 4)], {
      casts: [31],
      free: dies ? { 'mouth-of-sauron': 0, beregond: 48 } : { 'mouth-of-sauron': 0 },
      fill: ['mouth-of-sauron', 'beregond'],
    });
    const [shelob, gimli, mouth] = [s.shelob, unitOf(s.fight, 'gimli', 'B'), unitOf(s.fight, 'mouth-of-sauron', 'B')];
    s.to(16);
    stunUntil(s.fight, mouth, 400);
    expect(statusesOf(s.events, 'despair')).toMatchObject([{ tick: 16, source: mouth.id, target: shelob.id, value: 25, expiresTick: 136 }]);
    s.to(46);
    if (dies) setHealth(shelob, 1);
    s.to(300);
    expect(deathsOf(s.events)).toEqual(dies ? [{ type: 'death', tick: 60, unit: shelob.id, executedBy: null }] : []);
    expect(poisonDamagesOf(s.events)).toEqual([76, 106, 136, 166].map((tick, i) => poisonHit(tick, shelob, gimli, amounts[i]!, { absorbed: [120, 80, 0, 0][i]! })));
  });

  it('rises with overtime and keeps its 4 s: 192, 208, 224 and 240', () => {
    // Shelob casts on 920 and releases on 935. The poison and Wounded expire on 935 + 120 = 1055, not
    // shortened (sim-spec 12.1). Damage × (1 + 0.1 × floor((tick − 900) / 30)) (sim-spec 6.1): on 965
    // n = 2, 192; on 995 n = 3, 208; on 1025 n = 4, 224; on 1055 n = 5, 240. 910 − 864 = 46 left.
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4)], { casts: [920], hold: 1300 });
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(1100);
    expect(statusesOf(s.events, 'poison')).toEqual([statusEvent(935, s.shelob, gimli, 'poison', 160, 1055)]);
    expect(statusesOf(s.events, 'wounded')).toEqual([statusEvent(935, s.shelob, gimli, 'wounded', 50, 1055)]);
    expect(poisonTicks(s.events)).toEqual([
      [965, s.shelob.id, 192],
      [995, s.shelob.id, 208],
      [1025, s.shelob.id, 224],
      [1055, s.shelob.id, 240],
    ]);
    expect(gimli.health).toBe(46);
  });

  it('is absorbed by shields first', () => {
    // A 100 shield on Gimli from 16 takes 100 of the 160 on 46: `amount` 160, `absorbed` 100, Health
    // 910 − 60 = 850; mana from absorbed plus Health damage, floor(160 × 6 / 100) = 9.
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4)]);
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(16);
    s.fight.addShield(gimli.id, gimli.id, 100, 10);
    s.to(46);
    expect(poisonDamagesOf(s.events)).toEqual([poisonHit(46, s.shelob, gimli, 160, { absorbed: 100 })]);
    expect([gimli.health, gimli.statuses.shield, gimli.mana]).toEqual([850, 0, 19]);
  });

  it('heals a living Shelob holding Glamdring from each of its damages', () => {
    // Glamdring's +15 Ability Power: 160 × 115 / 100 = 184 a second. Shelob, on 500 Health from her
    // release, heals 20% of each, 36.8 → 37 (sim-spec 9.1, After the damage; 12.4).
    const s = stage([a('shelob', 3, 3, ['glamdring'])], [b('gimli', 3, 4)]);
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(16);
    setHealth(s.shelob, 500);
    s.to(200);
    expect(poisonDamagesOf(s.events)).toEqual([46, 76, 106, 136].map((tick) => poisonHit(tick, s.shelob, gimli, 184)));
    expect(ofType(s.events, 'heal').map((e) => [e.tick, e.source, e.target, e.amount])).toEqual([46, 76, 106, 136].map((tick) => [tick, s.shelob.id, s.shelob.id, 37]));
    expect(s.shelob.health).toBe(500 + 4 * 37);
  });

  it('goes on while its unit is untargetable', () => {
    // Gimli becomes untargetable on 20 for 5 s, to 170: all four entries still resolve (sim-spec 2).
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4)]);
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(20);
    s.fight.applyStatus(gimli.id, gimli.id, { kind: 'untargetable', seconds: 5 });
    s.to(200);
    expect(poisonDamagesOf(s.events)).toEqual([46, 76, 106, 136].map((tick) => poisonHit(tick, s.shelob, gimli, 160)));
  });

  it('never crits, even with Sting on Shelob, and takes nothing from the generator', () => {
    // Sting gives Shelob 50% Crit Chance and her ability damage a crit roll (sim-spec 12.4), but a
    // poison's damage rolls nothing (sim-spec 9.1 and 15). Two fights the same but for the poison:
    // in the second Gimli is untargetable from 5 to 35, so Sting of Shelob misses him at 16 and no
    // poison lands. Beregond (team A, board (0, 3), axial (−1, 3)) and Háma (team B, board (0, 4), axial
    // (−2, 4)), next to each other and 3 or more from everyone else, fight on, their crits and dodges
    // drawn from the generator: if the poison drew a number, their rolls after 46 would differ. Gimli
    // and Háma are Guardian 2 (sim-spec 12.3): Gimli's 200 shield, to 240, absorbs the first 160 and 40.
    const fight = (missed: boolean) => {
      const s = stage([a('shelob', 3, 3, ['sting']), a('beregond', 0, 3)], [b('gimli', 3, 4), b('hama', 0, 4)], { free: { beregond: 0, hama: 0 } });
      s.to(5);
      const gimli = unitOf(s.fight, 'gimli', 'B');
      if (missed) s.fight.applyStatus(gimli.id, gimli.id, { kind: 'untargetable', seconds: 1 });
      s.to(400);
      const duel = new Set([unitOf(s.fight, 'beregond', 'A').id, unitOf(s.fight, 'hama', 'B').id]);
      const rolls = s.events.filter((e) => (e.type === 'attack' && duel.has(e.unit)) || (e.type === 'damage' && duel.has(e.source)) || (e.type === 'dodge' && duel.has(e.source)));
      return { s, gimli, rolls };
    };
    const poisoned = fight(false);
    const missed = fight(true);
    expect(poisonDamagesOf(poisoned.s.events)).toEqual([46, 76, 106, 136].map((tick, i) => poisonHit(tick, poisoned.s.shelob, poisoned.gimli, 160, { absorbed: [160, 40, 0, 0][i]! })));
    expect(poisonDamagesOf(missed.s.events)).toEqual([]);
    expect(poisoned.rolls.length).toBeGreaterThan(0);
    expect(poisoned.rolls).toEqual(missed.rolls);
  });
});

describe('a kill by a poison (sim-spec 2 and 9.1)', () => {
  /**
   * Team A: Shelob on (3, 3) holding Andúril; Khamûl (2, 2) and the Witch-king (4, 2), Nazgûl 2, hunting
   * team B's prey; Éowyn (0, 0) and Háma (1, 0), Rohan 2, the tide of battle. Action slots: Shelob 0,
   * Khamûl 1, the Witch-king 2, Éowyn 3, Háma 4. Team B: Haldir on board (3, 4) holding a Blade, so the
   * prey (the most items), on 100 Health; Beregond on board (3, 5), axial (1, 5). The poison's first
   * 160, on 46, kills Haldir.
   */
  function poisonKill(shelobDies: boolean) {
    // When Shelob is to die first: set to 1 Health on 16, she is Beregond's nearest enemy (2 hexes; the
    // Nazgûl on axial (1, 2) and (3, 2) are 3): he casts on 18 and releases on 30, 200 × 100 / 150 = 133.
    const s = stage(
      [a('shelob', 3, 3, ['anduril']), a('khamul', 2, 2), a('witch-king', 4, 2), a('eowyn', 0, 0), a('hama', 1, 0)],
      [b('haldir', 3, 4, ['blade']), b('beregond', 3, 5)],
      { free: shelobDies ? { beregond: 18 } : {}, fill: ['beregond'], prepare: (f) => setHealth(unitOf(f, 'haldir', 'B'), 100) },
    );
    const [haldir, beregond] = [unitOf(s.fight, 'haldir', 'B'), unitOf(s.fight, 'beregond', 'B')];
    expect(ofType(s.fight.events, 'prey')).toMatchObject([{ tick: 0, team: 'A', unit: haldir.id }]);
    s.to(16);
    if (shelobDies) setHealth(s.shelob, 1);
    s.to(200);
    const [eowyn, hama] = [unitOf(s.fight, 'eowyn', 'A'), unitOf(s.fight, 'hama', 'A')];
    const tide = (died: UnitState) => [eowyn, hama].map((u) => ({ type: 'status', target: u.id, source: died.id, status: 'buff', stat: 'attackSpeedPct', expiresTick: null, trait: 'rohan' }));
    const after46 = s.events.filter((e) => e.tick === 46 && (e.type === 'death' || e.type === 'prey' || (e.type === 'status' && e.status !== 'stun')));
    return { s, haldir, beregond, tide, after46 };
  }

  it('is Shelob’s: Andúril, the tide of battle and a new prey follow, and no poison comes after the death', () => {
    const { s, haldir, beregond, tide, after46 } = poisonKill(false);
    expect(poisonDamagesOf(s.events)).toEqual([poisonHit(46, s.shelob, haldir, 160)]);
    expect(after46).toMatchObject([
      { type: 'death', unit: haldir.id, executedBy: null },
      ...tide(haldir),
      { type: 'status', target: s.shelob.id, status: 'buff', stat: 'attackDamagePct', value: 15, expiresTick: null, trait: null },
      { type: 'prey', team: 'A', unit: beregond.id },
    ]);
    expect(after46).toHaveLength(5);
  });

  it('is a dead Shelob’s too: the tide of battle and a new prey follow, and Andúril, which needs a living holder, doesn’t', () => {
    const { s, haldir, beregond, tide, after46 } = poisonKill(true);
    expect(deathsOf(s.events)[0]).toEqual({ type: 'death', tick: 30, unit: s.shelob.id, executedBy: null });
    expect(poisonDamagesOf(s.events)).toEqual([poisonHit(46, s.shelob, haldir, 160)]);
    expect(after46).toMatchObject([{ type: 'death', unit: haldir.id, executedBy: null }, ...tide(haldir), { type: 'prey', team: 'A', unit: beregond.id }]);
    expect(after46).toHaveLength(4);
  });
});

describe('several poisons (sim-spec 10.6, Poisons, and 12.1)', () => {
  /** Two Shelobs, on (2, 3), axial (1, 3), action slot 0, and (3, 3), axial (2, 3), slot 1, both next to a 2★ Gimli: 910 × 1.8 = 1,638 Health. */
  const twoShelobs = (casts: readonly number[]) => stage([a('shelob', 2, 3), a('shelob', 3, 3)], [b('gimli', 3, 4, [], 2)], { casts });

  it('each run their own entries and status, adding up; a new Wounded runs to the later expiry, from the later poisoner', () => {
    // The first casts on 1 (release 16: entries on 46, 76, 106, 136, expiring 136), the second on 11
    // (release 26: entries on 56, 86, 116, 146, expiring 146). 8 × 160 = 1,280 in all.
    const s = twoShelobs([1, 11]);
    const [first, second] = s.shelobs as [UnitState, UnitState];
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(26);
    expect(statusesOf(s.events, 'poison')).toEqual([statusEvent(16, first, gimli, 'poison', 160, 136), statusEvent(26, second, gimli, 'poison', 160, 146)]);
    expect(statusesOf(s.events, 'wounded')).toEqual([statusEvent(16, first, gimli, 'wounded', 50, 136), statusEvent(26, second, gimli, 'wounded', 50, 146)]);
    expect(poisonsOn(gimli)).toMatchObject([
      { source: first.id, value: 160, expiresTick: 136 },
      { source: second.id, value: 160, expiresTick: 146 },
    ]);
    expect(woundedOn(gimli)).toMatchObject({ source: second.id, expiresTick: 146 });
    s.to(136);
    expect(poisonsOn(gimli)).toMatchObject([{ source: second.id, expiresTick: 146 }]);
    expect(woundedOn(gimli)).toMatchObject({ source: second.id, expiresTick: 146 });
    s.to(300);
    expect(poisonTicks(s.events)).toEqual([
      [46, first.id, 160],
      [56, second.id, 160],
      [76, first.id, 160],
      [86, second.id, 160],
      [106, first.id, 160],
      [116, second.id, 160],
      [136, first.id, 160],
      [146, second.id, 160],
    ]);
    expect(gimli.health).toBe(1638 - 1280);
    expect(poisonsOn(gimli)).toEqual([]);
    expect(woundedOn(gimli)).toBeNull();
  });

  it('due on one tick resolve in creation order', () => {
    // Both cast on 1, the slot 0 Shelob first, so her landing, and so her entries, come first.
    const s = twoShelobs([1, 1]);
    const [first, second] = s.shelobs as [UnitState, UnitState];
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(200);
    expect(ofType(s.events, 'status').filter((e) => e.tick === 16 && e.target === gimli.id)).toEqual([
      statusEvent(16, first, gimli, 'poison', 160, 136),
      statusEvent(16, first, gimli, 'wounded', 50, 136),
      statusEvent(16, second, gimli, 'poison', 160, 136),
      statusEvent(16, second, gimli, 'wounded', 50, 136),
    ]);
    expect(poisonTicks(s.events)).toEqual([46, 76, 106, 136].flatMap((tick) => [[tick, first.id, 160] as const, [tick, second.id, 160] as const]));
  });
});

describe('the poison isn’t a control effect (sim-spec 10.3 and 12.1)', () => {
  it('poisons and Wounds a Hobbit that shrugs the stun off, spending no shrug on either', () => {
    // Sam on board (3, 4) and Pippin on board (0, 7): Hobbit 2, one shrug each. Sam is stunned, by
    // himself, only until 16, so Shelob's stun would take hold: it is shrugged, with a `shrug` event in
    // place of its `status` (sim-spec 12.3), and the poison lands all the same.
    const s = stage([a('shelob', 3, 3)], [b('sam', 3, 4), b('pippin', 0, 7)], { free: { sam: 16 } });
    const sam = unitOf(s.fight, 'sam', 'B');
    expect(sam.shrugs).toBe(1);
    s.to(16);
    stunUntil(s.fight, sam, 400);
    const on16 = s.events.filter((e) => e.tick === 16 && ((e.type === 'shrug' && e.unit === sam.id) || (e.type === 'status' && e.target === sam.id)));
    expect(on16).toEqual([
      { type: 'shrug', tick: 16, unit: sam.id, source: s.shelob.id, status: 'stun', left: 0 },
      statusEvent(16, s.shelob, sam, 'poison', 160, 136),
      statusEvent(16, s.shelob, sam, 'wounded', 50, 136),
    ]);
    expect(sam.shrugs).toBe(0);
    s.to(200);
    expect(shrugEventsOf(s.events)).toHaveLength(1);
    expect(poisonDamagesOf(s.events)).toEqual([46, 76, 106, 136].map((tick) => poisonHit(tick, s.shelob, sam, 160)));
  });

  it('poisons and Wounds a stun-immune unit, whose immunity blocks only the stun', () => {
    // Gimli, free, is stun-immune for 10 s from tick 0.
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4)], {
      free: { gimli: 0 },
      prepare: (f) => {
        const gimli = unitOf(f, 'gimli', 'B');
        f.applyStatus(gimli.id, gimli.id, { kind: 'stunImmune', seconds: 10 });
      },
    });
    const gimli = unitOf(s.fight, 'gimli', 'B');
    s.to(200);
    expect(statusesOn(s.events, 16, gimli)).toEqual([statusEvent(16, s.shelob, gimli, 'poison', 160, 136), statusEvent(16, s.shelob, gimli, 'wounded', 50, 136)]);
    expect(poisonDamagesOf(s.events)).toEqual([46, 76, 106, 136].map((tick) => poisonHit(tick, s.shelob, gimli, 160)));
  });

  it.each([
    // Treebeard: Large.
    ['a Large unit, Treebeard', [a('shelob', 3, 3)], [b('treebeard', 3, 4)], 'treebeard'],
    // The Cave Troll: a monster, and Large.
    ['a monster, the Cave Troll', [a('shelob', 3, 3)], [b('cave-troll', 3, 4)], 'cave-troll'],
    // The Eye's Nazgûl: a summon. Shelob bears the One Ring at Corruption 0 (no amp, no drawback), so
    // team B, with Gimli placed on board (3, 7), gets the Eye's Nazgûl on a hex next to her on its half
    // (sim-spec 12.6), her nearest enemy.
    ['a summon, the Eye’s Nazgûl', [bearing(a('shelob', 3, 3), 0)], [b('gimli', 3, 7)], 'eye-nazgul'],
  ] as const)('poisons %s like any other', (_, A, B, id) => {
    const s = stage(A, B);
    const unit = unitOf(s.fight, id, 'B');
    s.to(46);
    expect(statusesOf(s.events, 'poison')).toEqual([statusEvent(16, s.shelob, unit, 'poison', 160, 136)]);
    expect(statusesOf(s.events, 'wounded')).toEqual([statusEvent(16, s.shelob, unit, 'wounded', 50, 136)]);
    expect(poisonDamagesOf(s.events)).toEqual([poisonHit(46, s.shelob, unit, 160)]);
  });
});

describe('`damage`’s `poison` (sim-spec 14)', () => {
  it('is false on every other damage', () => {
    // Gimli, free from 61 when Shelob's stun ends, attacks her; Shelob is stunned from 16.
    const s = stage([a('shelob', 3, 3)], [b('gimli', 3, 4)], { free: { gimli: 16 } });
    s.to(300);
    const others = damagesOf(s.events).filter((e) => e.source !== s.shelob.id);
    expect(others.length).toBeGreaterThan(0);
    for (const e of others) expect(e.poison).toBe(false);
  });
});
