// The Dark Lord-origin units (docs/design.md section 5), in the order of docs/sim-spec.md section 7.1.
// All numbers are placeholders until balancing.

import { UNIT_NAMES } from '../names.js';
import type { UnitDef, UnitId } from '../units.js';
import { CONE, damage, knockback, step } from './build.js';

export const DARK_LORD = {
  sauron: {
    id: 'sauron',
    name: UNIT_NAMES.sauron.name,
    cost: 5,
    origin: 'dark-lord',
    classes: ['captain'],
    template: 'bruiser',
    range: 2,
    large: true,
    ability: { name: UNIT_NAMES.sauron.ability, windupSeconds: 0.5, delivery: 'strike', steps: [step(CONE, damage(120), knockback(2))] },
  },
} satisfies Partial<Record<UnitId, UnitDef>>;
