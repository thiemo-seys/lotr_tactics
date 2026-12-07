// What `combat.state` shows of a Grace (docs/sim-spec.md section 12.1, Grace): `statuses.grace()`
// gives its source, its heal and its expiry from the release, a newer Grace's in its place, and null
// once a save spends it or it expires.

import { describe, expect, it } from 'vitest';
import { Fight, type UnitState } from '../src/combat/combat.js';
import { input, placed, stepTo } from './helpers.js';

function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

/** Arwen (3, 2) graces Haldir (3, 3), on 50 Health, on 16; Beregond on board (3, 4) casts on `hitAt`. */
function staged(hitAt: number) {
  const fight = new Fight(input([placed('arwen', 3, 2), placed('haldir', 3, 3)], [placed('beregond', 3, 3)]));
  const [arwen, haldir, beregond] = ['arwen', 'haldir', 'beregond'].map((id) => fight.state.units.find((u) => u.unitId === id));
  stunUntil(fight, haldir!, 400);
  stunUntil(fight, beregond!, hitAt);
  Object.assign(arwen!, { mana: arwen!.base.maxMana });
  Object.assign(beregond!, { mana: beregond!.base.maxMana });
  Object.assign(haldir!, { health: 50 });
  return { fight, arwen: arwen!, haldir: haldir! };
}

describe('statuses.grace() (sim-spec 12.1)', () => {
  it('is null before the release, the Grace from it, and null once a save spends it', () => {
    const { fight, arwen, haldir } = staged(20);
    stepTo(fight, 15);
    expect(haldir.statuses.grace()).toBeNull();
    stepTo(fight, 16);
    stunUntil(fight, arwen, 400);
    expect(haldir.statuses.grace()).toEqual({ source: arwen.id, heal: 300, expiresTick: 166 });
    // Beregond's bash on 32 is a save.
    stepTo(fight, 32);
    expect([haldir.alive, haldir.health, haldir.statuses.grace()]).toEqual([true, 301, null]);
  });

  it('is null from its expiry, unspent', () => {
    const { fight, arwen, haldir } = staged(300);
    stepTo(fight, 16);
    stunUntil(fight, arwen, 400);
    stepTo(fight, 165);
    expect(haldir.statuses.grace()).not.toBeNull();
    stepTo(fight, 166);
    expect(haldir.statuses.grace()).toBeNull();
  });
});
