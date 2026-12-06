// The Rider's flank charge on its own (docs/sim-spec.md section 12.3, combat/rider.ts): when it is
// due, and the enemy it goes for. The charge in a fight is tested in traits.test.ts.

import { describe, expect, it } from 'vitest';
import { boardUnits, type Unit } from '../src/combat/fighters.js';
import { flankDue, flankEnemy, type FlankContext } from '../src/combat/rider.js';
import { toTicks } from '../src/combat/time.js';
import { TRAITS } from '../src/data/traits.js';
import { placed } from './helpers.js';

const FROM = toTicks(TRAITS.rider.levels[0]!.fromSeconds);
const REACH = TRAITS.rider.levels[0]!.reach;

describe('flankDue', () => {
  it('is due once a fight, from the trait’s start, for a Rider while its trait is active', () => {
    const { units, setup } = boardUnits([placed('gamling', 2, 3), placed('eomer', 3, 3), placed('hama', 4, 3)], [], 1, 0);
    const [gamling, eomer, hama] = units as [Unit, Unit, Unit];
    expect(flankDue(setup.traits, gamling, FROM - 1)).toBe(false);
    expect(flankDue(setup.traits, gamling, FROM)).toBe(true);
    expect(flankDue(setup.traits, hama, FROM)).toBe(false);
    eomer.flankCharged = true;
    expect(flankDue(setup.traits, eomer, FROM)).toBe(false);
    // One Rider alone doesn't make the trait active.
    const alone = boardUnits([placed('gamling', 2, 3)], [], 1, 0);
    expect(flankDue(alone.setup.traits, alone.units[0]!, FROM)).toBe(false);
  });
});

describe('flankEnemy', () => {
  /** A Rider on (3, 2) and three enemies 1, 3 and 4 hexes away. */
  function setUp(): { rider: Unit; near: Unit; mid: Unit; far: Unit } {
    const { units } = boardUnits([placed('gamling', 0, 3), placed('hama', 1, 3), placed('sam', 2, 3), placed('merry', 3, 3)], [], 1, 0);
    const [rider, near, mid, far] = units as [Unit, Unit, Unit, Unit];
    rider.hex = { q: 3, r: 2 };
    for (const [enemy, r] of [[near, 3], [mid, 5], [far, 6]] as const) Object.assign(enemy, { team: 'B', hex: { q: 3, r } });
    return { rider, near, mid, far };
  }
  const ctx = (enemies: readonly Unit[], over: Partial<FlankContext> = {}): FlankContext => ({ enemies, isFree: () => true, prey: null, target: () => null, ...over });

  it('goes for the farthest enemy within reach with room next to it, the prey first', () => {
    const { rider, near, mid, far } = setUp();
    const enemies = [near, mid, far];
    expect(flankEnemy(rider, REACH, ctx(enemies))).toBe(mid);
    expect(flankEnemy(rider, REACH, ctx(enemies, { prey: near }))).toBe(near);
    // A prey out of reach isn't charged.
    expect(flankEnemy(rider, REACH, ctx(enemies, { prey: far }))).toBe(mid);
  });

  it('falls back on its target with no enemy that qualifies, and charges its taunter first', () => {
    const { rider, near, mid, far } = setUp();
    const enemies = [near, mid, far];
    expect(flankEnemy(rider, REACH, ctx(enemies, { isFree: () => false, target: () => far }))).toBe(far);
    expect(flankEnemy(rider, REACH, ctx([], { target: () => null }))).toBeNull();
    rider.taunter = far.id;
    expect(flankEnemy(rider, REACH, ctx(enemies, { prey: near, target: () => far }))).toBe(far);
  });
});
