// The Hobbit-origin units (docs/design.md section 5), in the order of docs/sim-spec.md section 7.1.
// All numbers are placeholders until balancing.

import { UNIT_NAMES } from '../names.js';
import type { UnitDef, UnitId } from '../units.js';
import { SELF, SWAP, TARGET, after, against, bounce, damage, heal, healFromDamage, knockback, lowestHealthPctAllyWithin, reduceResists, step, stun, untargetable } from './build.js';

export const HOBBIT = {
  sam: {
    id: 'sam',
    name: UNIT_NAMES.sam.name,
    cost: 1,
    origin: 'hobbit',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: UNIT_NAMES.sam.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(lowestHealthPctAllyWithin(2, false), SWAP, heal(80))] },
  },
  merry: {
    id: 'merry',
    name: UNIT_NAMES.merry.name,
    cost: 2,
    origin: 'hobbit',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: {
      name: UNIT_NAMES.merry.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(TARGET, damage(100), reduceResists(30, 4, against(['nazgul'], 60)))],
    },
  },
  pippin: {
    id: 'pippin',
    name: UNIT_NAMES.pippin.name,
    cost: 1,
    origin: 'hobbit',
    classes: ['archer'],
    template: 'archer',
    range: 3,
    ability: { name: UNIT_NAMES.pippin.ability, windupSeconds: 0.4, delivery: 'projectile', steps: [step(bounce(3, 3), damage(70))] },
  },
  frodo: {
    id: 'frodo',
    name: UNIT_NAMES.frodo.name,
    cost: 4,
    origin: 'hobbit',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: {
      name: UNIT_NAMES.frodo.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(SELF, untargetable(2)), after(2, step(TARGET, damage(150, 'physical', { bonusVs: against(['mordor', 'isengard'], 150) })))],
    },
  },
  bilbo: {
    id: 'bilbo',
    name: UNIT_NAMES.bilbo.name,
    cost: 3,
    origin: 'hobbit',
    classes: ['burglar', 'sage'],
    template: 'skirmisher',
    ability: { name: UNIT_NAMES.bilbo.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(TARGET, stun(2), damage(100))] },
  },
  gollum: {
    id: 'gollum',
    name: UNIT_NAMES.gollum.name,
    cost: 3,
    origin: 'hobbit',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: {
      name: UNIT_NAMES.gollum.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(TARGET, damage(40, 'physical', { hits: 3 }), healFromDamage(50))],
    },
  },
  bandobras: {
    id: 'bandobras',
    name: UNIT_NAMES.bandobras.name,
    cost: 2,
    origin: 'hobbit',
    classes: ['rider'],
    template: 'bruiser',
    ability: { name: UNIT_NAMES.bandobras.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(TARGET, damage(120), knockback(2))] },
  },
} satisfies Partial<Record<UnitId, UnitDef>>;
