import type { DamageType, DisplaceEvent, Team } from '@lotr-tactics/sim';
import type { Point } from './layout.js';

export interface Projectile {
  readonly source: number;
  readonly target: number;
  readonly from: Point;
  readonly startTick: number;
  readonly hitTick: number;
}

export type TextKind = DamageType | 'heal' | 'absorbed';

export interface FloatingText {
  readonly unit: number;
  readonly text: string;
  readonly kind: TextKind;
  readonly big: boolean;
  readonly startTick: number;
  readonly poison?: boolean;
  readonly offset: number;
}

export interface Lunge {
  readonly tick: number;
  readonly target: number;
}

export interface ActionRecord {
  readonly tick: number;
  readonly cast: boolean;
  readonly interrupted: number | null;
}

export type DisplaceKind = DisplaceEvent['kind'];

export interface StepRecord {
  readonly slide?: boolean;
  readonly tick: number;
  readonly endTick: number;
  readonly dash: boolean;
  readonly displace: DisplaceKind | null;
  readonly from: Point;
  readonly via: readonly Point[];
  readonly to: Point;
}

export interface StunRecord {
  readonly tick: number;
  readonly endTick: number;
  readonly starts: readonly number[];
}

export interface UnitHistory {
  readonly team: Team | null;
  readonly actions: readonly ActionRecord[];
  readonly steps: readonly StepRecord[];
  readonly stuns: readonly StunRecord[];
  readonly held: readonly StunRecord[];
  readonly death: number | null;
}

export interface History {
  team: Team | null;
  home: Point | null;
  readonly actions: { readonly tick: number; cast: boolean; interrupted: number | null }[];
  readonly steps: StepRecord[];
  readonly stuns: { readonly tick: number; endTick: number; readonly starts: number[] }[];
  readonly held: { readonly tick: number; endTick: number; readonly starts: number[] }[];
  readonly lunges: Lunge[];
  death: number | null;
}
