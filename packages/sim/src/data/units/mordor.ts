// The Mordor-origin units (docs/design.md section 5), in the order of docs/sim-spec.md section 7.1.
// All numbers are placeholders until balancing.

import { UNIT_NAMES } from '../names.js';
import type { UnitDef, UnitId } from '../units.js';
import {
  ADJACENT_ENEMIES,
  DASH_ADJACENT,
  LOWEST_HEALTH_ENEMY,
  PULL,
  SELF,
  TARGET,
  alliesWithin,
  area,
  buff,
  damage,
  despair,
  execute,
  farthestEnemyWithin,
  step,
  summon,
} from './build.js';

export const MORDOR = {
  grishnakh: {
    id: 'grishnakh',
    name: UNIT_NAMES.grishnakh.name,
    cost: 1,
    origin: 'mordor',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: { name: UNIT_NAMES.grishnakh.ability, windupSeconds: 0.35, delivery: 'strike', steps: [step(LOWEST_HEALTH_ENEMY, DASH_ADJACENT, damage(120), execute(15))] },
  },
  gorbag: {
    id: 'gorbag',
    name: UNIT_NAMES.gorbag.name,
    cost: 1,
    origin: 'mordor',
    classes: ['archer'],
    template: 'archer',
    ability: { name: UNIT_NAMES.gorbag.ability, windupSeconds: 0.4, delivery: 'projectile', steps: [step(TARGET, damage(40, 'physical', { hits: 3 }))] },
  },
  gothmog: {
    id: 'gothmog',
    name: UNIT_NAMES.gothmog.name,
    cost: 4,
    origin: 'mordor',
    classes: ['captain'],
    template: 'bruiser',
    ability: {
      name: UNIT_NAMES.gothmog.ability, windupSeconds: 0.4, delivery: 'strike',
      // Summon first, so the new grunts get the buff.
      steps: [step(SELF, summon('orc-grunt', 2)), step(alliesWithin(2, 'mordor'), buff('attackDamagePct', 25, 5))],
    },
  },
  shagrat: {
    id: 'shagrat',
    name: UNIT_NAMES.shagrat.name,
    cost: 2,
    origin: 'mordor',
    classes: ['guardian', 'captain'],
    template: 'tank',
    ability: {
      name: UNIT_NAMES.shagrat.ability, windupSeconds: 0.4, delivery: 'strike',
      // Buffs with no seconds: they last the rest of the fight and add up over his casts.
      steps: [step(ADJACENT_ENEMIES, damage(70)), step(SELF, buff('armor', 20), buff('magicResist', 20))],
    },
  },
  'olog-hai': {
    id: 'olog-hai',
    name: UNIT_NAMES['olog-hai'].name,
    cost: 4,
    origin: 'mordor',
    classes: ['guardian'],
    template: 'bruiser',
    large: true,
    ability: { name: UNIT_NAMES['olog-hai'].ability, windupSeconds: 0.5, delivery: 'strike', steps: [step(farthestEnemyWithin(3), PULL, damage(120))] },
  },
  'mouth-of-sauron': {
    id: 'mouth-of-sauron',
    name: UNIT_NAMES['mouth-of-sauron'].name,
    cost: 4,
    origin: 'mordor',
    classes: ['sorcerer', 'sage'],
    template: 'support',
    ability: {
      name: UNIT_NAMES['mouth-of-sauron'].ability, windupSeconds: 0.5, delivery: 'strike',
      steps: [step(area(1, TARGET), damage(80, 'magic'), despair(25, 4))],
    },
  },
} satisfies Partial<Record<UnitId, UnitDef>>;
