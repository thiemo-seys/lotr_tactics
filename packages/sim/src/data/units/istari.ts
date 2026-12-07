// The Istari-origin units (docs/design.md section 5), in the order of docs/sim-spec.md section 7.1.
// All numbers are placeholders until balancing.

import { UNIT_NAMES } from '../names.js';
import type { UnitDef, UnitId } from '../units.js';
import { TARGET, area, bounce, damage, slow, step, stun } from './build.js';

export const ISTARI = {
  radagast: {
    id: 'radagast',
    name: UNIT_NAMES.radagast.name,
    cost: 2,
    origin: 'istari',
    classes: ['sorcerer'],
    template: 'caster',
    range: 3,
    ability: { name: UNIT_NAMES.radagast.ability, windupSeconds: 0.5, delivery: 'lob', steps: [step(area(1, TARGET), damage(80, 'magic'), slow(25, 3))] },
  },
  gandalf: {
    id: 'gandalf',
    name: UNIT_NAMES.gandalf.name,
    cost: 5,
    origin: 'istari',
    classes: ['sorcerer'],
    template: 'caster',
    ability: { name: UNIT_NAMES.gandalf.ability, windupSeconds: 0.6, delivery: 'strike', steps: [step(area(2, TARGET), damage(100, 'magic'), stun(2))] },
  },
  alatar: {
    id: 'alatar',
    name: UNIT_NAMES.alatar.name,
    cost: 3,
    origin: 'istari',
    classes: ['sorcerer'],
    template: 'caster',
    ability: { name: UNIT_NAMES.alatar.ability, windupSeconds: 0.5, delivery: 'projectile', steps: [step(bounce(4, 2), damage(60, 'magic'))] },
  },
} satisfies Partial<Record<UnitId, UnitDef>>;
