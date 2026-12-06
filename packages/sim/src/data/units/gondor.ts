// The Gondor-origin units (docs/design.md section 5), in the order of docs/sim-spec.md section 7.1.
// All numbers are placeholders until balancing.

import { UNIT_NAMES } from '../names.js';
import type { UnitDef, UnitId } from '../units.js';
import { FARTHEST_ENEMY, TARGET, alliesWithin, buff, damage, enemiesWithin, heal, lowestHealthPctAllies, step, stun, taunt } from './build.js';

export const GONDOR = {
  beregond: {
    id: 'beregond',
    name: UNIT_NAMES.beregond.name,
    cost: 1,
    origin: 'gondor',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: UNIT_NAMES.beregond.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(TARGET, damage(100), stun(1))] },
  },
  faramir: {
    id: 'faramir',
    name: UNIT_NAMES.faramir.name,
    cost: 3,
    origin: 'gondor',
    classes: ['archer', 'captain'],
    template: 'archer',
    ability: { name: UNIT_NAMES.faramir.ability, windupSeconds: 0.4, delivery: 'projectile', steps: [step(FARTHEST_ENEMY, damage(150))] },
  },
  boromir: {
    id: 'boromir',
    name: UNIT_NAMES.boromir.name,
    cost: 3,
    origin: 'gondor',
    classes: ['captain', 'guardian'],
    template: 'bruiser',
    ability: {
      name: UNIT_NAMES.boromir.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(enemiesWithin(2), taunt(2)), step(alliesWithin(2), buff('armor', 25, 5), buff('magicResist', 25, 5))],
    },
  },
  aragorn: {
    id: 'aragorn',
    name: UNIT_NAMES.aragorn.name,
    cost: 5,
    origin: 'gondor',
    classes: ['captain'],
    template: 'fighter',
    ability: {
      name: UNIT_NAMES.aragorn.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(TARGET, damage(140)), step(lowestHealthPctAllies(2), heal(60))],
    },
  },
} satisfies Partial<Record<UnitId, UnitDef>>;
