// The Orc-origin units (docs/design.md section 5), in the order of docs/sim-spec.md section 7.1.
// All numbers are placeholders until balancing.

import { UNIT_NAMES } from '../names.js';
import type { UnitDef, UnitId } from '../units.js';
import { DASH_ADJACENT, LOWEST_HEALTH_ENEMY, SELF, TARGET, alliesWithin, buff, damage, execute, lineThroughTarget, shield, slow, step, stunImmune, summon } from './build.js';

export const ORC = {
  grishnakh: {
    id: 'grishnakh',
    name: UNIT_NAMES.grishnakh.name,
    cost: 1,
    origin: 'orc',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: { name: UNIT_NAMES.grishnakh.ability, windupSeconds: 0.35, delivery: 'strike', steps: [step(LOWEST_HEALTH_ENEMY, DASH_ADJACENT, damage(120), execute(15))] },
  },
  sharku: {
    id: 'sharku',
    name: UNIT_NAMES.sharku.name,
    cost: 2,
    origin: 'orc',
    classes: ['rider'],
    template: 'fighter',
    ability: { name: UNIT_NAMES.sharku.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(TARGET, damage(100), slow(30, 3))] },
  },
  gorbag: {
    id: 'gorbag',
    name: UNIT_NAMES.gorbag.name,
    cost: 1,
    origin: 'orc',
    classes: ['archer'],
    template: 'archer',
    ability: { name: UNIT_NAMES.gorbag.ability, windupSeconds: 0.4, delivery: 'projectile', steps: [step(TARGET, damage(40, 'physical', { hits: 3 }))] },
  },
  lurtz: {
    id: 'lurtz',
    name: UNIT_NAMES.lurtz.name,
    cost: 2,
    origin: 'orc',
    classes: ['archer'],
    template: 'archer',
    ability: { name: UNIT_NAMES.lurtz.ability, windupSeconds: 0.4, delivery: 'projectile', steps: [step(lineThroughTarget('edge'), damage(100))] },
  },
  ugluk: {
    id: 'ugluk',
    name: UNIT_NAMES.ugluk.name,
    cost: 3,
    origin: 'orc',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: UNIT_NAMES.ugluk.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(SELF, shield(100), stunImmune(4))] },
  },
  gothmog: {
    id: 'gothmog',
    name: UNIT_NAMES.gothmog.name,
    cost: 4,
    origin: 'orc',
    classes: ['captain'],
    template: 'bruiser',
    ability: {
      name: UNIT_NAMES.gothmog.ability, windupSeconds: 0.4, delivery: 'strike',
      // Summon first, so the new grunts get the buff.
      steps: [step(SELF, summon('orc-grunt', 2)), step(alliesWithin(2, 'orc'), buff('attackDamagePct', 25, 5))],
    },
  },
} satisfies Partial<Record<UnitId, UnitDef>>;
