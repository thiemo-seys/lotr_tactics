// The Rohan-origin units (docs/design.md section 5), in the order of docs/sim-spec.md section 7.1.
// All numbers are placeholders until balancing.

import { UNIT_NAMES } from '../names.js';
import type { UnitDef, UnitId } from '../units.js';
import { DASH_THROUGH_LINE, SELF, TARGET, against, alliesWithin, buff, damage, knockback, lineThroughTarget, step } from './build.js';

export const ROHAN = {
  hama: {
    id: 'hama',
    name: UNIT_NAMES.hama.name,
    cost: 1,
    origin: 'rohan',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: UNIT_NAMES.hama.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(SELF, buff('armor', 40, 5)), step(TARGET, damage(80))] },
  },
  gamling: {
    id: 'gamling',
    name: UNIT_NAMES.gamling.name,
    cost: 2,
    origin: 'rohan',
    classes: ['rider'],
    template: 'fighter',
    ability: { name: UNIT_NAMES.gamling.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(alliesWithin(2), buff('attackSpeedPct', 30, 4))] },
  },
  eomer: {
    id: 'eomer',
    name: UNIT_NAMES.eomer.name,
    cost: 3,
    origin: 'rohan',
    classes: ['rider'],
    template: 'fighter',
    range: 2,
    ability: { name: UNIT_NAMES.eomer.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(lineThroughTarget(4), damage(100))] },
  },
  eowyn: {
    id: 'eowyn',
    name: UNIT_NAMES.eowyn.name,
    cost: 4,
    origin: 'rohan',
    classes: ['guardian'],
    template: 'fighter',
    ability: {
      name: UNIT_NAMES.eowyn.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [
        step(TARGET, damage(130, 'physical', { bonusVs: against(['nazgul'], 200) })),
        step(SELF, buff('armor', 30, 4), buff('magicResist', 30, 4)),
      ],
    },
  },
  theoden: {
    id: 'theoden',
    name: UNIT_NAMES.theoden.name,
    cost: 4,
    origin: 'rohan',
    classes: ['rider', 'captain'],
    template: 'fighter',
    ability: {
      name: UNIT_NAMES.theoden.ability, windupSeconds: 0.35, delivery: 'strike',
      steps: [step(lineThroughTarget(3), damage(100), knockback(1), DASH_THROUGH_LINE)],
    },
  },
} satisfies Partial<Record<UnitId, UnitDef>>;
