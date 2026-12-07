// The Elf-origin units (docs/design.md section 5), in the order of docs/sim-spec.md section 7.1.
// All numbers are placeholders until balancing.

import { UNIT_NAMES } from '../names.js';
import type { UnitDef, UnitId } from '../units.js';
import { ALL_ALLIES, TARGET, buff, damage, enemiesWithin, grace, heal, lowestHealthPctAllies, lowestHealthPctAllyWithin, nearestEnemies, shield, step } from './build.js';

export const ELF = {
  haldir: {
    id: 'haldir',
    name: UNIT_NAMES.haldir.name,
    cost: 1,
    origin: 'elf',
    classes: ['archer'],
    template: 'archer',
    ability: { name: UNIT_NAMES.haldir.ability, windupSeconds: 0.4, delivery: 'projectile', steps: [step(nearestEnemies(3), damage(70))] },
  },
  legolas: {
    id: 'legolas',
    name: UNIT_NAMES.legolas.name,
    cost: 5,
    origin: 'elf',
    classes: ['archer'],
    template: 'archer',
    ability: { name: UNIT_NAMES.legolas.ability, windupSeconds: 0.4, delivery: 'projectile', steps: [step(TARGET, damage(30, 'physical', { hits: 5, canCrit: true }))] },
  },
  elrond: {
    id: 'elrond',
    name: UNIT_NAMES.elrond.name,
    cost: 4,
    origin: 'elf',
    classes: ['sorcerer', 'sage'],
    template: 'support',
    ability: {
      name: UNIT_NAMES.elrond.ability, windupSeconds: 0.5, delivery: 'strike',
      steps: [step(lowestHealthPctAllies(2), heal(100), buff('magicResist', 30, 4))],
    },
  },
  galadriel: {
    id: 'galadriel',
    name: UNIT_NAMES.galadriel.name,
    cost: 5,
    origin: 'elf',
    classes: ['sage'],
    template: 'support',
    ability: {
      name: UNIT_NAMES.galadriel.ability, windupSeconds: 0.6, delivery: 'strike',
      steps: [step(ALL_ALLIES, shield(50)), step(enemiesWithin(3), damage(80, 'magic'))],
    },
  },
  arwen: {
    id: 'arwen',
    name: UNIT_NAMES.arwen.name,
    cost: 3,
    origin: 'elf',
    classes: ['rider', 'sage'],
    template: 'fighter',
    ability: { name: UNIT_NAMES.arwen.ability, windupSeconds: 0.5, delivery: 'strike', steps: [step(lowestHealthPctAllyWithin(2, true), grace(100, 5))] },
  },
} satisfies Partial<Record<UnitId, UnitDef>>;
