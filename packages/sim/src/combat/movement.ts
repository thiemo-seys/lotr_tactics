import { MOVEMENT } from '../data/rules.js';
import { boardIndex, distance, hexEquals, isOnBoard, neighbours, type Hex } from '../hex.js';
import type { Team } from '../types.js';
import type { Unit } from './fighters.js';
import type { Claim } from './queue.js';
import { chooseTarget, type Candidate, type TargetingRules } from './targeting.js';
import { toTicks } from './time.js';

export const MOVE_TICKS = toTicks(MOVEMENT.secondsPerHex);

export function freeTo(mover: Unit | null, units: readonly Unit[], claims: readonly Claim[]): (hex: Hex) => boolean {
  const taken = new Set<number>();
  for (const u of units) {
    if (!u.alive || u === mover) continue;
    taken.add(boardIndex(u.hex));
    if (u.claim !== null) taken.add(boardIndex(u.claim));
  }
  for (const c of claims) {
    if (c.caster.alive && (mover === null || !(c.freeTo.includes(mover) || hexEquals(mover.hex, c.hex)))) taken.add(boardIndex(c.hex));
  }
  return (hex) => !taken.has(boardIndex(hex));
}

export interface Reach {
  readonly hexes: readonly Hex[];
  readonly firstSteps: readonly Hex[];
}

export function explore(team: Team, start: Hex, isFree: (hex: Hex) => boolean): Reach {
  const seen = new Set([boardIndex(start)]);
  const hexes: Hex[] = [];
  const firstSteps: Hex[] = [];
  const visitNeighbours = (from: Hex, firstStep: Hex | null) => {
    for (const next of neighbours(team, from)) {
      if (!isOnBoard(next) || seen.has(boardIndex(next)) || !isFree(next)) continue;
      seen.add(boardIndex(next));
      hexes.push(next);
      firstSteps.push(firstStep ?? next);
    }
  };
  visitNeighbours(start, null);
  for (let i = 0; i < hexes.length; i++) visitNeighbours(hexes[i]!, firstSteps[i]!);
  return { hexes, firstSteps };
}

export function stepTowards(reach: Reach, target: Hex, range: number): Hex | null {
  const i = reach.hexes.findIndex((hex) => distance(hex, target) <= range);
  return i < 0 ? null : reach.firstSteps[i]!;
}

export interface MovePlan<C> {
  readonly target: C;
  readonly step: Hex | null;
}

export function planMove<C extends Candidate>(
  team: Team,
  from: Hex,
  range: number,
  target: C,
  candidates: readonly C[],
  rules: TargetingRules,
  isFree: (hex: Hex) => boolean,
): MovePlan<C> | null {
  const reach = explore(team, from, isFree);
  const step = stepTowards(reach, target.hex, range);
  if (step !== null) return { target, step };

  const inRange = (c: C) => distance(from, c.hex) <= range;
  const reachable = candidates.filter((c) => inRange(c) || stepTowards(reach, c.hex, range) !== null);
  const next = chooseTarget(team, from, reachable, rules);
  if (next === null) return null;
  return { target: next, step: inRange(next) ? null : stepTowards(reach, next.hex, range) };
}
