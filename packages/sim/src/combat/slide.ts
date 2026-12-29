import { BOARD_HEXES, compareHexes, distance, hexEquals, line, type Hex } from '../hex.js';
import type { Team } from '../types.js';
import type { Candidate } from './targeting.js';

export interface Slider {
  readonly team: Team;
  readonly hex: Hex;
  readonly stats: { readonly range: number };
}

export function slideHex(slider: Slider, hexes: number, target: Hex | null, enemies: readonly Candidate[], isFree: (hex: Hex) => boolean): Hex {
  const { team, hex: from, stats } = slider;
  if (target === null) return from;
  const outOfRange = (hex: Hex) => Math.max(0, distance(hex, target) - stats.range);
  const room = (hex: Hex) => enemies.reduce((least, enemy) => Math.min(least, distance(hex, enemy.hex)), Infinity);
  const spots = BOARD_HEXES.filter((hex) => distance(from, hex) <= hexes && (hexEquals(hex, from) || isFree(hex)));
  return spots.sort(
    (a, b) => outOfRange(a) - outOfRange(b) || room(b) - room(a) || distance(from, b) - distance(from, a) || compareHexes(team, a, b),
  )[0]!;
}

export function slidePath(team: Team, from: Hex, to: Hex): Hex[] {
  return hexEquals(from, to) ? [from] : [from, ...line(team, from, to, distance(from, to))];
}

export function nearPath<U extends Candidate>(team: Team, path: readonly Hex[], radius: number, enemies: readonly U[], target: U | null): U[] {
  const end = path[path.length - 1]!;
  const gap = (unit: U) => path.reduce((least, hex) => Math.min(least, distance(hex, unit.hex)), Infinity);
  return enemies
    .filter((unit) => gap(unit) <= radius)
    .sort(
      (a, b) =>
        Number(b === target) - Number(a === target) || gap(a) - gap(b) || distance(end, a.hex) - distance(end, b.hex) || compareHexes(team, a.hex, b.hex),
    );
}

export function dealt<U>(arrows: number, units: readonly U[]): U[] {
  return units.length === 0 ? [] : Array.from({ length: arrows }, (_, arrow) => units[arrow % units.length]!);
}
