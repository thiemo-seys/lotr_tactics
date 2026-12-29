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
    const fight = createCombat({ seed: 165, stage: 2, teams: fightBoards('control', 'tanks', 165) });
    const marked = (unit: number) => STATUSES.filter((s) => hasStatus(fight.state.units[unit]!, s));
    while (fight.tick < 198) fight.step();
    expect(marked(7)).toEqual([]);
    fight.step();
    expect(marked(7)).toEqual(['silence']);
    while (fight.tick < 214) fight.step();
    expect(marked(9)).toEqual(['taunt']);
    while (fight.tick < 274) fight.step();
    expect(marked(9)).toEqual([]);
  });

  it('marks Despair while it lasts, from its strongest percent', () => {
    const fight = createCombat({ seed: 1, stage: 2, teams: fightBoards('shadow', 'traits', 1) });
    const marked = (unit: number) => STATUSES.filter((s) => hasStatus(fight.state.units[unit]!, s));
    while (fight.tick < 450) fight.step();
    expect(marked(16)).not.toContain('despair');
    fight.step();
    expect(marked(16)).toContain('despair');
  });

  it('marks Grace from its status until a save spends it', () => {
    const fight = createCombat({ seed: 16, stage: 2, teams: fightBoards('gaps', 'control', 16) });
    const marked = (unit: number) => STATUSES.filter((s) => hasStatus(fight.state.units[unit]!, s));
    while (fight.tick < 134) fight.step();
    expect(marked(1)).not.toContain('grace');
    fight.step();
    expect(marked(1)).toContain('grace');
    while (fight.tick < 239) fight.step();
    expect(marked(1)).toContain('grace');
    fight.step();
    expect(fight.events).toContainEqual(expect.objectContaining({ type: 'damage', tick: 240, target: 1, savedBy: 4 }));
    expect(marked(1)).not.toContain('grace');
  });
});
