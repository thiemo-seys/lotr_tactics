import { TRAIT_NAMES, UNITS, type UnitId } from '@lotr-tactics/sim';

export interface NewsPost {
  readonly date: string;
  readonly title: string;
  readonly version?: string;
  readonly text: string;
  readonly points?: readonly string[];
  readonly units?: readonly UnitId[];
}

export const NEWS: readonly NewsPost[] = [
  {
    date: '2026-12-22',
    title: 'Isengard and Mordor march',
    version: '0.2.0',
    text: 'Nine new units join the roster, the Orcs split between Isengard and Mordor, and abilities can now push, pull and throw units across the board.',
    points: [
      'New units: Gríma, Glóin, Shagrat, Bandobras, Arwen, Alatar, the Olog-hai, the Mouth of Sauron and Shelob.',
      'New traits: Isengard, whose breeding pits grow each round it is active, and Sage, which feeds mana to your carry.',
      'Knockbacks, pulls, throws, Grace, Despair and poison, and Large units that can’t be knocked back, swapped, pulled or thrown.',
      'A first game for newcomers, from Learn to play: no timers, gentler bots, and Gandalf’s lessons as you play.',
      'Watch other players’ fights: click a player in the list while the fights play.',
      'Every unit rebuilt with a finer model and a new portrait, and 3★ units that move and fight in full.',
      'Six battlefields, each with scenery, ground and a bench of its own, and new effects for shields, heals, horns and spells.',
      'The Compendium, a book of every unit, trait, item and rule, opened with H, and a Recipes grid beside your items.',
      'A new menu, Gift offer, Council and end of the game; weapon sounds, and music as your fight is won or lost; and much smoother fights.',
    ],
    units: ['arwen', 'olog-hai', 'shelob'],
  },
  {
    date: '2026-12-06',
    title: 'The first version',
    version: '0.1.0',
    text: 'The game gets its first version number. Play against seven bots, or create a lobby and share its code to play with friends. From here on, each version’s changes are listed in the changelog.',
  },
];

export const NEWS_SHOWN = 4;

export function menuNews(posts: readonly NewsPost[] = NEWS): readonly NewsPost[] {
  return posts.slice(0, NEWS_SHOWN);
}

export function newsKey({ version, date, title }: NewsPost): string {
  return version ?? `${date} ${title}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function newsDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

export function versionAfter(a: string, b: string): boolean {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  return false;
}

export function versionTag(version: string, released: string): string {
  return versionAfter(version, released) ? `v${version} · in development` : `v${version}`;
}

export interface NewUnit {
  readonly id: UnitId;
  readonly name: string;
  readonly cost: number;
  readonly traits: readonly string[];
}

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
