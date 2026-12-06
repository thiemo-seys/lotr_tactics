// The Isengard-origin units (docs/design.md section 5), in the order of docs/sim-spec.md section 7.1.
// All numbers are placeholders until balancing.

import { UNIT_NAMES } from '../names.js';
import type { UnitDef, UnitId } from '../units.js';
import { FARTHEST_ENEMY, HIGHEST_MANA_ENEMY, TARGET, alliesWithin, area, buff, damage, drainMana, lineThroughTarget, slow, step, stunImmune } from './build.js';

export const ISENGARD = {
  sharku: {
    id: 'sharku',
    name: UNIT_NAMES.sharku.name,
    cost: 2,
    origin: 'isengard',
    classes: ['rider'],
    template: 'fighter',
    ability: { name: UNIT_NAMES.sharku.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(TARGET, damage(100), slow(30, 3))] },
  },
  lurtz: {
    id: 'lurtz',
    name: UNIT_NAMES.lurtz.name,
    cost: 2,
    origin: 'isengard',
    classes: ['archer'],
    template: 'archer',
    ability: { name: UNIT_NAMES.lurtz.ability, windupSeconds: 0.4, delivery: 'projectile', steps: [step(lineThroughTarget('edge'), damage(100))] },
  },
  ugluk: {
    id: 'ugluk',
    name: UNIT_NAMES.ugluk.name,
    cost: 3,
    origin: 'isengard',
    classes: ['archer', 'captain'],
    template: 'archer',
    range: 3,
    ability: {
      name: UNIT_NAMES.ugluk.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(alliesWithin(2, 'isengard'), stunImmune(3), buff('attackSpeedPct', 25, 4))],
    },
  },
  saruman: {
    id: 'saruman',
    name: UNIT_NAMES.saruman.name,
    cost: 5,
    origin: 'isengard',
    classes: ['sorcerer', 'sage'],
    template: 'caster',
    ability: { name: UNIT_NAMES.saruman.ability, windupSeconds: 0.5, delivery: 'lob', steps: [step(area(1, FARTHEST_ENEMY), damage(100, 'true'))] },
  },
  grima: {
    id: 'grima',
    name: UNIT_NAMES.grima.name,
    cost: 1,
    origin: 'isengard',
    classes: ['sorcerer', 'sage'],
    template: 'support',
    ability: { name: UNIT_NAMES.grima.ability, windupSeconds: 0.5, delivery: 'strike', steps: [step(HIGHEST_MANA_ENEMY, damage(80, 'magic'), drainMana(40))] },
  },
} satisfies Partial<Record<UnitId, UnitDef>>;
