// The Dwarf-origin units (docs/design.md section 5), in the order of docs/sim-spec.md section 7.1.
// All numbers are placeholders until balancing.

import { UNIT_NAMES } from '../names.js';
import type { UnitDef, UnitId } from '../units.js';
import { ADJACENT_ENEMIES, TARGET, alliesWithin, buff, damage, slow, step } from './build.js';

export const DWARF = {
  balin: {
    id: 'balin',
    name: UNIT_NAMES.balin.name,
    cost: 2,
    origin: 'dwarf',
    classes: ['captain'],
    template: 'bruiser',
    ability: {
      name: UNIT_NAMES.balin.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(TARGET, damage(100)), step(alliesWithin(2, 'dwarf'), buff('attackSpeedPct', 30, 4))],
    },
  },
  gimli: {
    id: 'gimli',
    name: UNIT_NAMES.gimli.name,
    cost: 3,
    origin: 'dwarf',
    classes: ['guardian'],
    template: 'bruiser',
    ability: {
      name: UNIT_NAMES.gimli.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(ADJACENT_ENEMIES, damage(90, 'physical', { killBuff: { stat: 'attackDamagePct', amount: 15 } }))],
    },
  },
  dain: {
    id: 'dain',
    name: UNIT_NAMES.dain.name,
    cost: 4,
    origin: 'dwarf',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: UNIT_NAMES.dain.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(ADJACENT_ENEMIES, damage(90), slow(40, 3))] },
  },
  gloin: {
    id: 'gloin',
    name: UNIT_NAMES.gloin.name,
    cost: 1,
    origin: 'dwarf',
    classes: ['captain'],
    template: 'bruiser',
    ability: { name: UNIT_NAMES.gloin.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(TARGET, damage(90, 'true'))] },
  },
} satisfies Partial<Record<UnitId, UnitDef>>;
