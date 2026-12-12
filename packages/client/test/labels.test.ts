import { createCombat } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightBoards } from '../src/boards.js';
import { STATUS_ICONS } from '../src/icons.js';
import { STATUSES, hasStatus } from '../src/ui/labels.js';

describe('label statuses', () => {
  it('has an icon for each status it marks, silenced and taunted among them', () => {
    expect(STATUSES).toEqual(['stun', 'stunImmune', 'untargetable', 'silence', 'taunt', 'despair', 'grace', 'wounded']);
    for (const status of STATUSES) expect(STATUS_ICONS[status]).toBeDefined();
  });

  it('marks silenced from its statuses and taunted while combat.state names its taunter, dropping each as it ends', () => {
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

  it('marks Despair while it lasts, from its strongest percent', () => {
    const fight = createCombat({ seed: 4, stage: 2, teams: fightBoards('shadow', 'traits', 4) });
    const marked = (unit: number) => STATUSES.filter((s) => hasStatus(fight.state.units[unit]!, s));
    while (fight.tick < 166) fight.step();
    expect(marked(12)).not.toContain('despair');
    fight.step();
    expect(marked(12)).toContain('despair');
  });

  it('marks Grace from its status until a save spends it', () => {
    const fight = createCombat({ seed: 10, stage: 2, teams: fightBoards('gaps', 'control', 10) });
    const marked = (unit: number) => STATUSES.filter((s) => hasStatus(fight.state.units[unit]!, s));
    while (fight.tick < 285) fight.step();
    expect(marked(1)).not.toContain('grace');
    fight.step();
    expect(marked(1)).toContain('grace');
    while (fight.tick < 307) fight.step();
    expect(marked(1)).toContain('grace');
    fight.step();
    expect(fight.events).toContainEqual(expect.objectContaining({ type: 'damage', tick: 308, target: 1, savedBy: 4 }));
    expect(marked(1)).not.toContain('grace');
  });
});
