import type { Combat, CombatInput, Fight, PlacedUnit, StatusEffect, UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import type { Hex } from '../src/hex.js';
import type { Star } from '../src/types.js';

export function placed(unitId: UnitId, col: number, row: number, star: Star = 1, items: readonly ItemId[] = []): PlacedUnit {
  return { unitId, star, col, row, items };
}

export function input(A: readonly PlacedUnit[], B: readonly PlacedUnit[], seed = 1): CombatInput {
  return { seed, stage: 2, teams: { A, B } };
}

export function mirrorMatch(board: readonly PlacedUnit[], seed: number): CombatInput {
  return input(board, board, seed);
}

export const BOARDS = {
  duel: [placed('sam', 3, 3)],
  tanks: [placed('sam', 2, 3), placed('gimli', 3, 3), placed('hama', 4, 3)],
  archers: [placed('legolas', 1, 1), placed('haldir', 3, 1), placed('faramir', 5, 1)],
  mixed: [placed('boromir', 3, 3), placed('legolas', 2, 0), placed('eomer', 1, 3), placed('saruman', 5, 0)],
  full: [
    placed('gimli', 2, 3),
    placed('dain', 3, 3),
    placed('beregond', 4, 3),
    placed('aragorn', 1, 2),
    placed('theoden', 3, 2),
    placed('boromir', 5, 2),
    placed('legolas', 0, 0),
    placed('gandalf', 3, 0),
    placed('haldir', 6, 0),
  ],
  items: [
    placed('gimli', 2, 3, 1, ['oakenshield', 'dragon-helm', 'mithril-shirt']),
    placed('dain', 3, 3, 1, ['star-of-elendil', 'elven-cloak', 'ent-draught']),
    placed('beregond', 4, 3, 1, ['miruvor', 'kings-banner', 'herugrim']),
    placed('aragorn', 1, 2, 1, ['anduril', 'black-arrow', 'orcrist']),
    placed('theoden', 3, 2, 1, ['glamdring', 'grond']),
    placed('boromir', 5, 2, 1, ['elven-rope', 'phial']),
    placed('legolas', 0, 0, 1, ['galadhrim-bow', 'palantir']),
    placed('gandalf', 3, 0, 1, ['wizards-staff', 'athelas', 'sting']),
    placed('haldir', 6, 0, 1, ['blade', 'staff']),
  ],
  traits: [
    placed('khamul', 2, 3),
    placed('eomer', 3, 3),
    placed('sharku', 4, 3),
    placed('ringwraith', 3, 2),
    placed('merry', 1, 1),
    placed('grishnakh', 5, 1),
    placed('gandalf', 2, 0),
    placed('sauron', 3, 0),
    placed('saruman', 4, 0),
  ],
} satisfies Record<string, PlacedUnit[]>;

export function stepTo(combat: Combat, tick: number): CombatEvent[] {
  const events: CombatEvent[] = [];
  while (combat.tick < tick) events.push(...combat.step());
  return events;
}

export function ofType<T extends CombatEvent['type']>(events: readonly CombatEvent[], type: T): Extract<CombatEvent, { type: T }>[] {
  return events.filter((e): e is Extract<CombatEvent, { type: T }> => e.type === type);
}

export interface AimUnit {
  readonly unit: number;
  readonly landTick: number;
}

export interface AimHex {
  readonly hex: Hex;
  readonly landTick: number;
}

export interface Aim {
  readonly step: number;
  readonly select: string;
  readonly side: 'enemy' | 'ally';
  readonly delivery: 'strike' | 'projectile' | 'lob' | 'dash' | 'charge' | 'slide' | 'throw' | 'pull';
  readonly units: readonly AimUnit[];
  readonly hexes: readonly AimHex[];
  readonly hits: number;
  readonly hitGap: number;
  readonly centre: Hex | null;
}

export type TimedCast = Extract<CombatEvent, { type: 'cast' }> & {
  readonly releaseTick: number;
  readonly readyTick: number;
  readonly aims: readonly Aim[];
};

export type TimedDash = Extract<CombatEvent, { type: 'dash' }> & {
  readonly departTick: number;
  readonly arriveTick: number;
  readonly kind: 'ability' | 'slide' | 'leap' | 'flank';
};

export function castsOf(events: readonly CombatEvent[]): TimedCast[] {
  return ofType(events, 'cast') as unknown as TimedCast[];
}

export function dashesOf(events: readonly CombatEvent[]): TimedDash[] {
  return ofType(events, 'dash') as unknown as TimedDash[];
}

export function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16);
}

export function hashEvents(events: readonly CombatEvent[]): string {
  return hash(JSON.stringify(events));
}

export interface Displace {
  readonly type: 'displace';
  readonly tick: number;
  readonly unit: number;
  readonly source: number;
  readonly kind: 'knockback' | 'swap' | 'throw';
  readonly path: readonly Hex[];
  readonly departTick: number;
  readonly arriveTick: number;
}

export function displacesOf(events: readonly CombatEvent[]): Displace[] {
  return events.filter((e) => (e as { readonly type: string }).type === 'displace') as unknown as Displace[];
}

export function statusesOf(events: readonly CombatEvent[], status: string): Extract<CombatEvent, { type: 'status' }>[] {
  return ofType(events, 'status').filter((e) => (e.status as string) === status);
}

export function shrugEventsOf(events: readonly CombatEvent[]): (Omit<Extract<CombatEvent, { type: 'shrug' }>, 'status'> & { readonly status: string })[] {
  return ofType(events, 'shrug');
}

export type Death = Extract<CombatEvent, { type: 'death' }> & { readonly executedBy: number | null };

export function deathsOf(events: readonly CombatEvent[]): Death[] {
  return ofType(events, 'death') as Death[];
}

export function taunterOf(unit: UnitState): number | null {
  return (unit as unknown as { readonly taunter: number | null }).taunter;
}

export function shrugsLeft(unit: UnitState): number {
  return unit.shrugs;
}

export function applyControl(fight: Fight, source: UnitState, target: UnitState, kind: 'taunt' | 'silence', seconds: number): void {
  fight.applyStatus(source.id, target.id, { kind, seconds } as unknown as StatusEffect);
}
