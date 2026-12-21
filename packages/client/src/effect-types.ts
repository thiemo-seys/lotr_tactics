import type { GiftTier, Team } from '@lotr-tactics/sim';
import type { ProjectileKind } from './look.js';

export interface Timed {
  readonly start: number;
  end: number;
}

export interface Droppable extends Timed {
  dropped: number | null;
}

export interface Gather extends Droppable {
  readonly unit: number;
  readonly colour: number;
  readonly release: number;
}

export interface HexMark extends Droppable {
  readonly x: number;
  readonly z: number;
  readonly land: number;
  readonly colour: number;
  readonly team: Team;
}

export interface AimLine extends Droppable {
  readonly source: number;
  readonly target: number;
  readonly colour: number;
  readonly team: Team;
  readonly release: number;
}

export interface Missile extends Timed {
  readonly kind: ProjectileKind;
  readonly colour: number;
  readonly from: number;
  readonly to: number | null;
  readonly toX: number;
  readonly toZ: number;
  readonly lob: boolean;
}

export interface Ribbon extends Timed {
  readonly unit: number;
  arrive: number;
  readonly colour: number;
  readonly swap: boolean;
}

export interface KnockDust extends Timed {
  readonly unit: number;
  arrive: number;
}

export interface Thrown extends Timed {
  readonly unit: number;
  readonly source: number;
  readonly colour: number;
}

export interface ThrownState {
  lift: number;
  tumble: number;
  way: number;
}

export interface Slash extends Timed {
  readonly unit: number;
  readonly executor: number;
  readonly colour: number;
  readonly seed: number;
}

export interface Seal extends Timed {
  readonly unit: number;
}

export interface PreyMark extends Timed {
  readonly unit: number;
  readonly team: Team;
}

export interface ShrugFlare extends Timed {
  readonly unit: number;
  readonly source: number;
  readonly feet: boolean;
  readonly seed: number;
}

export type StackTrait = 'istari' | 'rohan';

export interface Burst extends Timed {
  readonly unit: number | null;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly colour: number;
  readonly count: number;
  readonly speed: number;
  readonly seed: number;
  readonly heart: boolean;
}

export interface Fizzle extends Timed {
  readonly unit: number;
  readonly colour: number;
  readonly count: number;
  readonly seed: number;
}

export interface Glow extends Timed {
  readonly unit: number | null;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly colour: number;
  readonly size: number;
}

export interface GroundRing extends Timed {
  readonly x: number;
  readonly z: number;
  readonly from: number;
  readonly to: number;
  readonly colour: number;
  readonly strength: number;
}

export interface Scorch extends Timed {
  readonly x: number;
  readonly z: number;
}

export interface Hit extends Timed {
  readonly target: number;
  readonly source: number;
  readonly lost: number;
  push: boolean;
  readonly blow: boolean;
}

export interface StatusRing extends Timed {
  readonly unit: number;
  readonly kind: 'buff' | 'slow' | 'reduce';
  readonly colour: number;
}

export interface Shake extends Timed {
  readonly amplitude: number;
}

export interface HitStop extends Timed {
  readonly units: readonly number[];
}

export interface ScreenFlash extends Timed {
  readonly colour: number;
  readonly strength: number;
}

export interface HitState {
  x: number;
  z: number;
  squash: number;
}

export interface MarkState {
  fill: number;
  edge: number;
}

export interface MissileState {
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  share: number;
}

export interface Vec3Out {
  x: number;
  y: number;
  z: number;
}

export interface ScreenState {
  colour: number;
  strength: number;
}

export interface StunState {
  age: number;
  left: number;
}

export interface GiftSweep extends Timed {
  readonly team: Team;
  readonly rows: Set<number>;
  tier: GiftTier;
  colour: number;
}

export interface GiftRing extends Timed {
  readonly unit: number;
  readonly team: Team;
  readonly x: number;
  tier: GiftTier;
  colour: number;
}

export interface GiftSparks extends Timed {
  readonly unit: number;
  readonly colour: number;
  readonly seed: number;
}

export interface GiftColumn extends Timed {
  readonly unit: number;
}

export interface HornRing extends Timed {
  readonly team: Team;
  readonly x: number;
  readonly z: number;
  readonly to: number;
}

export interface SweepState {
  head: number;
  dir: number;
  speed: number;
  strength: number;
}

export interface GiftRingState {
  size: number;
  strength: number;
}

export interface ColumnState {
  bottom: number;
  width: number;
  strength: number;
  landing: number;
}
