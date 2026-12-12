import type { Team } from '../types.js';
import type { Unit } from './fighters.js';
import type { Happening } from './happenings.js';
import { gruntStats } from './stats.js';
import { activeTrait, type TraitLevels } from './traits.js';

// Spread round-robin over the team's living Mordor units in the fight's order.
export function orcGrunts(team: Team, living: readonly Unit[], traits: TraitLevels, stage: number): Happening[] {
  const mordor = activeTrait(traits, 'mordor');
  if (mordor === undefined) return [];
  const owners = living.filter((u) => u.origin === 'mordor');
  return Array.from({ length: mordor.grunts }, (_, i): Happening => {
    const owner = owners[i % owners.length]!;
    return { kind: 'summon', team, owner, near: owner.hex, unitId: 'orc-grunt', base: gruntStats(stage) };
  });
}
