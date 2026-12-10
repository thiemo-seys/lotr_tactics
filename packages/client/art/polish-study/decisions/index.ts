// The decisions of the polish study, in the order the page lists them: the ones seen in most fights first.

import type { Decision } from '../decision.js';
import shield from './shield.js';
import heal from './heal.js';
import lifesteal from './lifesteal.js';
import marks from './marks.js';
import horns from './horns.js';
import strikes from './strikes.js';
import bolts from './bolts.js';
import untargetable from './untargetable.js';
import stunImmune from './stun-immune.js';
import summon from './summon.js';
import pit from './pit.js';

export const DECISIONS: readonly Decision[] = [shield, heal, lifesteal, marks, horns, strikes, bolts, untargetable, stunImmune, summon, pit];
