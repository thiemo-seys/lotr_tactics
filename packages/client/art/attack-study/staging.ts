import { TICKS_PER_SECOND, createCombat, type Combat, type UnitState } from '@lotr-tactics/sim';
import type { Staging } from './takes.js';

type Writable = { -readonly [K in keyof UnitState]: UnitState[K] } & {
  readonly statuses: { addShield(amount: number, expiresTick: number): void };
};

export const STUDY_SECONDS = 8;

export function stage(s: Staging): Combat {
  const combat = createCombat({ seed: 1, stage: 2, teams: s.teams });
  for (const x of combat.state.units as unknown as Writable[]) {
    if (x.team === 'A' && s.critPct !== undefined) {
      x.base = { ...x.base, critChancePct: s.critPct };
      x.stats = { ...x.stats, critChancePct: s.critPct };
    }
    if (x.team === 'B' && s.dodgePct !== undefined) {
      x.base = { ...x.base, dodgePct: s.dodgePct };
      x.stats = { ...x.stats, dodgePct: s.dodgePct };
    }
    if (x.team === 'B' && s.shield !== undefined) x.statuses.addShield(s.shield, STUDY_SECONDS * TICKS_PER_SECOND);
  }
  return combat;
}
