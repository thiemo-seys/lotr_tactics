// The menu's news (docs/server-spec.md section 10, Menu): posts written by hand for the people who
// play, newest first, with a post for each released version, written as it is released, and maybe
// one for the unreleased version (CHANGELOG.md, Versions). No DOM, so it can be tested.

import { TRAIT_NAMES, UNITS, type UnitId } from '@lotr-tactics/sim';

export interface NewsPost {
  /** The day it was written, as `2026-12-09`. */
  readonly date: string;
  readonly title: string;
  /** For a version's post, the version it is about, as `0.2.0`. */
  readonly version?: string;
  /** A paragraph of text. */
  readonly text: string;
  /** Short lines listed under the text, each a highlight. */
  readonly points?: readonly string[];
  /** Units shown under the text, at most 3, each with its portrait, traits and cost: for a version's post, units it adds. */
  readonly units?: readonly UnitId[];
}

/** The posts, newest first. A new post goes at the top. */
export const NEWS: readonly NewsPost[] = [
  {
    date: '2026-12-09',
    title: 'Isengard and Mordor march',
    version: '0.2.0',
    text: 'Nine new units join the roster, the Orcs split between Isengard and Mordor, and abilities can now push, pull and throw units across the board.',
    points: [
      'New units: Gríma, Shagrat, the Olog-hai, the Mouth of Sauron, Glóin, Bandobras, Arwen, Alatar and Shelob.',
      'New traits: Isengard, whose breeding pits grow each round it is active, and Sage, which feeds mana to your carry.',
      'Knockbacks, pulls, throws, Grace, Despair and poison, and Large units that can’t be knocked back, swapped, pulled or thrown.',
      'A new menu with key art and news, the Gift offer as a reveal, and the Council’s picks as wax seals.',
      'The Compendium, a book of every unit, trait, item and rule, opened with H; a Recipes grid beside your items; and a trait’s units marked while you hover it.',
      'Music as your fight is won or lost, much smoother fights, and a faster start.',
    ],
    units: ['olog-hai', 'arwen', 'shelob'],
  },
  {
    date: '2026-12-06',
    title: 'The first version',
    version: '0.1.0',
    text: 'The game gets its first version number. Play against seven bots, or create a lobby and share its code to play with friends. From here on, each version’s changes are listed in the changelog.',
  },
];

/** How many posts the menu shows: the newest open, the ones after it closed. */
export const NEWS_SHOWN = 4;

/** The posts the menu shows, newest first. */
export function menuNews(posts: readonly NewsPost[] = NEWS): readonly NewsPost[] {
  return posts.slice(0, NEWS_SHOWN);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A post's date as the menu writes it, such as `9 Dec 2026`, the same in every locale. */
export function newsDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

/** Whether version `a` comes after version `b`, both as `0.2.0`. */
export function versionAfter(a: string, b: string): boolean {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  return false;
}

/** A post's version tag, `v0.2.0`, with "in development" for one after the version being played: unreleased. */
export function versionTag(version: string, released: string): string {
  return versionAfter(version, released) ? `v${version} · in development` : `v${version}`;
}

export interface NewUnit {
  readonly id: UnitId;
  readonly name: string;
  readonly cost: number;
  /** Its origin's and its classes' names. */
  readonly traits: readonly string[];
}

/** What a post shows of each of its units. */
export function newUnits(ids: readonly UnitId[]): NewUnit[] {
  return ids.map((id) => {
    const unit = UNITS[id];
    return {
      id,
      name: unit.name,
      cost: unit.cost,
      traits: [unit.origin, ...unit.classes].map((trait) => TRAIT_NAMES[trait]),
    };
  });
}
