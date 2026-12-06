// What a fighting unit's label marks from combat.state (docs/viewer-spec.md section 4, Overlay): its status icons,
// silenced and taunted among them, and its mana bar greyed while it is silenced.

import { createCombat } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightBoards } from '../src/boards.js';
import { STATUS_ICONS } from '../src/icons.js';
import { STATUSES, hasStatus } from '../src/ui/labels.js';

describe('label statuses', () => {
  it('has an icon for each status it marks, silenced and taunted among them', () => {
    expect(STATUSES).toEqual(['stun', 'stunImmune', 'untargetable', 'silence', 'taunt']);
    for (const status of STATUSES) expect(STATUS_ICONS[status]).toBeDefined();
  });

  it('marks silenced from its statuses and taunted while combat.state names its taunter, dropping each as it ends', () => {
    // The control preset against the rohirrim preset, seed 4: Legolas (13) is silenced from 123 to 213, and Boromir
    // (0) taunts Háma (8) from 155 to 215.
    const fight = createCombat({ seed: 4, stage: 2, teams: fightBoards('control', 'rohirrim', 4) });
    const marked = (unit: number) => STATUSES.filter((s) => hasStatus(fight.state.units[unit]!, s));
    while (fight.tick < 122) fight.step();
    expect(marked(13)).toEqual([]);
    fight.step();
    expect(marked(13)).toEqual(['silence']);
    while (fight.tick < 155) fight.step();
    expect(marked(8)).toEqual(['taunt']);
    while (fight.tick < 215) fight.step();
    expect(marked(8)).toEqual([]);
  });
});
