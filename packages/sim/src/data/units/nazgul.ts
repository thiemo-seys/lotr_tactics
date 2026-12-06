// The Nazgûl-origin units (docs/design.md section 5), in the order of docs/sim-spec.md section 7.1.
// All numbers are placeholders until balancing.

import { UNIT_NAMES } from '../names.js';
import type { UnitDef, UnitId } from '../units.js';
import { ADJACENT_ENEMIES, DASH_ADJACENT, DASH_THROUGH_LINE, HIGHEST_HEALTH_ENEMY, TARGET, damage, lineThroughTarget, silence, slow, step } from './build.js';

export const NAZGUL = {
  ringwraith: {
    id: 'ringwraith',
    name: UNIT_NAMES.ringwraith.name,
    cost: 2,
    origin: 'nazgul',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: { name: UNIT_NAMES.ringwraith.ability, windupSeconds: 0.5, delivery: 'projectile', steps: [step(TARGET, damage(120, 'magic'), silence(3))] },
  },
  khamul: {
    id: 'khamul',
    name: UNIT_NAMES.khamul.name,
    cost: 4,
    origin: 'nazgul',
    classes: ['rider'],
    template: 'fighter',
    ability: {
      name: UNIT_NAMES.khamul.ability, windupSeconds: 0.35, delivery: 'strike',
      steps: [step(lineThroughTarget(3), damage(90, 'magic'), slow(25, 3), DASH_THROUGH_LINE)],
    },
  },
  'witch-king': {
    id: 'witch-king',
    name: UNIT_NAMES['witch-king'].name,
    cost: 5,
    origin: 'nazgul',
    classes: ['rider', 'sorcerer'],
    template: 'fighter',
    ability: {
      name: UNIT_NAMES['witch-king'].ability, windupSeconds: 0.35, delivery: 'strike',
      steps: [step(HIGHEST_HEALTH_ENEMY, DASH_ADJACENT), step(ADJACENT_ENEMIES, damage(100, 'magic'), slow(30, 3))],
      passive: { kind: 'damageReduction', pct: 50, fromOrigins: ['gondor', 'rohan'], exceptUnits: ['eowyn'] },
    },
  },
} satisfies Partial<Record<UnitId, UnitDef>>;
