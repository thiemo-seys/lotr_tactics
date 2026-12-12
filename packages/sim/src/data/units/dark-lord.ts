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
