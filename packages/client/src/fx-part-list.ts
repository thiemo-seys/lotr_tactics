import type { Quaternion } from 'three';
import { AuraView } from './fx-auras.js';
import { BoltView } from './fx-bolts.js';
import { EruptionView } from './fx-eruption.js';
import { GraceView } from './fx-graces.js';
import { HealView } from './fx-heals.js';
import { HornView } from './fx-horns.js';
import { IronView } from './fx-iron.js';
import { LifestealView } from './fx-lifesteal.js';
import { MaceView } from './fx-mace.js';
import { PoisonView } from './fx-poisons.js';
import { ShieldView } from './fx-shields.js';
import { StrikeView } from './fx-strikes.js';
import { SurfView } from './fx-surf.js';
import { TetherView, type SharedLayers } from './fx-tethers.js';
import { UnseenView } from './fx-unseen.js';
import type { FxPart, Lamp } from './fx-types.js';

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
    new MaceView(shared, billboard, lamp),
    new StrikeView(shared, billboard, lamp),
    new SurfView(shared),
    new BoltView(shared, billboard, lamp),
    new UnseenView(shared, billboard, lamp),
    new IronView(shared, billboard, lamp),
    new EruptionView(shared, billboard, lamp),
  ];
}
