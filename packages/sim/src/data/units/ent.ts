// The Ent-origin units (docs/design.md section 5), in the order of docs/sim-spec.md section 7.1.
// All numbers are placeholders until balancing.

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
      // The throw chooses where its unit lands; the area round that hex is struck with the lob.
      steps: [step(TARGET, throwNearBestCluster(1)), step(areaAtThrowLanding(1), damage(100))],
    },
  },
} satisfies Partial<Record<UnitId, UnitDef>>;
