import { UNIT_NAMES } from '../names.js';
import type { UnitDef, UnitId } from '../units.js';
import { TARGET, areaAtThrowLanding, damage, step, throwNearBestCluster } from './build.js';

export const ENT = {
  treebeard: {
    id: 'treebeard',
    name: UNIT_NAMES.treebeard.name,
    cost: 5,
    origin: 'ent',
    classes: ['guardian'],
    template: 'tank',
    range: 2,
    large: true,
    ability: {
      name: UNIT_NAMES.treebeard.ability, windupSeconds: 0.5, delivery: 'lob',
      steps: [step(TARGET, throwNearBestCluster(1)), step(areaAtThrowLanding(1), damage(100))],
    },
  },
} satisfies Partial<Record<UnitId, UnitDef>>;
