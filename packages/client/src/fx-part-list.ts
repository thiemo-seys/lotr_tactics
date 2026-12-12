// The parts of FxView (fx.ts) that modules of their own draw, in the order they fill their layers:
// roster slices B's, C's and D's marks, then the effects polished from the study in
// art/polish-study/ (docs/viewer-spec.md section 5). Moved out of fx.ts to keep it within its size
// budget; a new part goes here.

import type { Quaternion } from 'three';
import { AuraView } from './fx-auras.js';
import { BoltView } from './fx-bolts.js';
import { EruptionView } from './fx-eruption.js';
import { GraceView } from './fx-graces.js';
import { HealView } from './fx-heals.js';
import { HornView } from './fx-horns.js';
import { IronView } from './fx-iron.js';
import { LifestealView } from './fx-lifesteal.js';
import { PoisonView } from './fx-poisons.js';
import { ShieldView } from './fx-shields.js';
import { StrikeView } from './fx-strikes.js';
import { TetherView, type SharedLayers } from './fx-tethers.js';
import { UnseenView } from './fx-unseen.js';
import type { FxPart, Lamp } from './fx-types.js';

/** FxView's parts, on its shared glows, sparks and lines, turning glows by `billboard` and lighting with `lamp`. */
export function fxParts(shared: SharedLayers, billboard: Quaternion, lamp: Lamp): FxPart[] {
  return [
    new TetherView(shared, billboard),
    new GraceView(shared, billboard),
    new PoisonView(shared, billboard),
    new ShieldView(shared, billboard),
    new HealView(shared, billboard, lamp),
    new LifestealView(shared, billboard, lamp),
    new AuraView(shared, billboard, lamp),
    new HornView(shared, billboard, lamp),
    new StrikeView(shared, billboard, lamp),
    new BoltView(shared, billboard, lamp),
    new UnseenView(shared, billboard, lamp),
    new IronView(shared, billboard, lamp),
    new EruptionView(shared, billboard, lamp),
  ];
}
