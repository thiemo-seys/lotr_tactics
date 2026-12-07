// Boards to fight with: the sample boards from the sim's tests, each PvE round's monsters, or random
// ones (docs/viewer-spec.md section 6). Placements are in each team's own perspective.

import {
  BOARD_COLS,
  COMBINED_ITEM_IDS,
  MAX_ITEMS,
  PVE_ROUNDS,
  TEAM_ROWS,
  UNITS,
  boardPlace,
  createRng,
  type ItemId,
  type PlacedUnit,
  type PveRound,
  type Star,
  type FighterId,
  type Team,
  type UnitId,
} from '@lotr-tactics/sim';

function placed(unitId: FighterId, col: number, row: number, star: Star = 1, items: readonly ItemId[] = []): PlacedUnit {
  return { unitId, star, col, row, items };
}

export const PRESETS = {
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
  /** Aragorn bears the One Ring at Corruption 6 with Sam beside him; the other side gets the Eye's Nazgûl. */
  ring: [
    { ...placed('aragorn', 3, 3), ring: 6 },
    placed('sam', 2, 3),
    placed('gimli', 4, 3),
    placed('legolas', 1, 0),
    placed('gandalf', 4, 0),
  ],
  /** The Three on their own bearers, a Ring of the Seven, and two Rings of the Nine making a third Nazgûl. */
  rings: [
    placed('gimli', 2, 3, 1, ['ring-of-the-seven']),
    placed('boromir', 3, 3, 1, ['ring-of-the-nine']),
    placed('theoden', 4, 3, 1, ['ring-of-the-nine']),
    placed('ringwraith', 3, 2),
    placed('galadriel', 2, 0, 1, ['nenya']),
    placed('gandalf', 3, 0, 1, ['narya']),
    placed('elrond', 4, 0, 1, ['vilya']),
  ],
  /** Frodo, Aragorn and Éomer at 1★, 2★ and 3★ from left to right, to see how star levels show on models. */
  stars: [
    placed('eomer', 2, 3, 1),
    placed('eomer', 3, 3, 2),
    placed('eomer', 4, 3, 3),
    placed('aragorn', 2, 2, 1),
    placed('aragorn', 3, 2, 2),
    placed('aragorn', 4, 2, 3),
    placed('frodo', 2, 1, 1),
    placed('frodo', 3, 1, 2),
    placed('frodo', 4, 1, 3),
  ],
  /**
   * Two Hobbits, whose stout hearts shrug off stuns, with the Rohirrim: Théoden and Éomer, Riders who
   * make the flank charge, Háma for the tide of battle, and Théoden and Aragorn as Captains.
   */
  rohirrim: [
    placed('sam', 2, 3),
    placed('hama', 3, 3),
    placed('merry', 4, 3),
    placed('theoden', 2, 2),
    placed('aragorn', 3, 2),
    placed('eomer', 4, 2),
    placed('legolas', 3, 0),
  ],
  /**
   * Slice A2's seven: Boromir's taunt, Théoden's and Sauron's knockbacks, Treebeard's throw, Sam's
   * swap, the Ringwraith's silence and Grishnákh's execute.
   */
  control: [
    placed('boromir', 2, 3),
    placed('treebeard', 3, 3),
    placed('theoden', 4, 3),
    placed('sam', 2, 2),
    placed('sauron', 4, 2),
    placed('grishnakh', 1, 1),
    placed('ringwraith', 5, 1),
  ],
  /**
   * Roster slice B's Isengard and Mordor: Shagrat's stacks, the Olog-hai's pull, Gríma's drain, the
   * Mouth of Sauron's Despair, and the Sages feeding Lurtz, who holds the most items.
   */
  shadow: [
    placed('shagrat', 2, 3),
    placed('olog-hai', 3, 3),
    placed('sharku', 4, 3),
    placed('gothmog', 3, 2),
    placed('grima', 2, 1),
    placed('mouth-of-sauron', 4, 1),
    placed('ugluk', 1, 0),
    placed('saruman', 3, 0),
    placed('lurtz', 5, 0, 1, ['black-arrow']),
  ],
  /**
   * Roster slice C's four: Glóin's true damage and Bandobras's knockback in front, Arwen behind them
   * among allies her Evenstar's Grace can save, with the Palantír to cast sooner, and Alatar's Blue
   * fire at the back with Gandalf.
   */
  gaps: [
    placed('gloin', 2, 3),
    placed('gimli', 3, 3),
    placed('bandobras', 4, 3),
    placed('frodo', 2, 2),
    placed('arwen', 3, 2, 1, ['palantir']),
    placed('gamling', 4, 2),
    placed('alatar', 2, 0),
    placed('gandalf', 4, 0),
  ],
  /**
   * Roster slice D's Shelob with all of Mordor (docs/viewer-spec.md section 6): Shelob, Shagrat and the
   * Olog-hai in front, Gothmog and Grishnákh behind, Gorbag and the Mouth of Sauron at the back, so
   * Mordor at 6 brings 4 grunts and Shelob and Grishnákh leap as Burglars. Against gaps, her poison
   * and Wounded meet Arwen's Grace.
   */
  lair: [
    placed('shagrat', 2, 3),
    placed('shelob', 3, 3),
    placed('olog-hai', 4, 3),
    placed('gothmog', 2, 2),
    placed('grishnakh', 4, 2),
    placed('gorbag', 2, 0),
    placed('mouth-of-sauron', 4, 0),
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

/** A PvE round, as `PVE_ROUNDS` keys them: "stage-round", or `later`. */
type PveKey = keyof typeof PVE_ROUNDS;

/** A PvE round's monsters as a board: `pve-` and the round's key, such as `pve-1-1` or `pve-later`. */
export type PveChoice = `pve-${PveKey}`;

export type BoardChoice = keyof typeof PRESETS | PveChoice | 'random';

/** Each PvE round's board, in `PVE_ROUNDS`'s order. */
export const PVE_CHOICES: readonly PveChoice[] = (Object.keys(PVE_ROUNDS) as PveKey[]).map((key): PveChoice => `pve-${key}`);

export const BOARD_CHOICES: readonly BoardChoice[] = [...(Object.keys(PRESETS) as (keyof typeof PRESETS)[]), ...PVE_CHOICES, 'random'];

/** The board pickers' groups: the presets and a random board, then the PvE rounds. */
export const BOARD_GROUPS: readonly { readonly label: string; readonly choices: readonly BoardChoice[] }[] = [
  { label: 'Boards', choices: BOARD_CHOICES.filter((c) => !isPveChoice(c)) },
  { label: 'PvE rounds', choices: PVE_CHOICES },
];

export function isBoardChoice(value: string): value is BoardChoice {
  return (BOARD_CHOICES as readonly string[]).includes(value);
}

function isPveChoice(choice: BoardChoice): choice is PveChoice {
  return (PVE_CHOICES as readonly string[]).includes(choice);
}

/** What a board picker shows for a choice: a PvE round as "PvE 1-1" or "PvE later", the rest by name. */
export function boardLabel(choice: BoardChoice): string {
  return isPveChoice(choice) ? `PvE ${choice.slice('pve-'.length)}` : choice;
}

/**
 * A PvE round's monsters, placed as the game places them (docs/game-spec.md section 9.7): 1★ and
 * without items, on the hexes `PVE_ROUNDS` gives in the team's own perspective, so they fit either side.
 */
export function pveBoard(round: PveRound): PlacedUnit[] {
  return round.monsters.map(({ unitId, col, row }) => placed(unitId, col, row));
}

/** Units on a random board. */
export const RANDOM_BOARD_SIZE = 7;

/** Both teams' boards. Only one unit can bear the One Ring, so with two bearers team A keeps it. */
export function fightBoards(a: BoardChoice, b: BoardChoice, seed: number): { A: readonly PlacedUnit[]; B: readonly PlacedUnit[] } {
  const A = boardFor(a, seed, 'A');
  const B = boardFor(b, seed, 'B');
  const ringInA = A.some((p) => p.ring !== undefined);
  return { A, B: ringInA ? B.map((p) => ({ unitId: p.unitId, star: p.star, col: p.col, row: p.row, items: p.items })) : B };
}

/** A board for one team: a preset, a PvE round's monsters, or a random one from the seed and the team. */
export function boardFor(choice: BoardChoice, seed: number, team: Team): readonly PlacedUnit[] {
  if (choice === 'random') return randomBoard(seed, team);
  if (isPveChoice(choice)) return pveBoard(PVE_ROUNDS[choice.slice('pve-'.length) as PveKey]);
  return PRESETS[choice];
}

/**
 * Distinct units with random star levels on random hexes of the team's half, each with up to 3
 * random combined items. The same seed and team give the same board.
 */
export function randomBoard(seed: number, team: Team): PlacedUnit[] {
  const rng = createRng((seed ^ (team === 'A' ? 0x2545f491 : 0x6c8e9cf5)) | 0);
  const pick = <T>(list: T[]): T => list.splice(Math.floor(rng() * list.length), 1)[0]!;
  const units = Object.keys(UNITS) as UnitId[];
  const hexes = Array.from({ length: BOARD_COLS * TEAM_ROWS }, (_, i) => boardPlace(i));
  const board = Array.from({ length: RANDOM_BOARD_SIZE }, () => {
    const roll = rng();
    const star: Star = roll < 0.6 ? 1 : roll < 0.9 ? 2 : 3;
    const { col, row } = pick(hexes);
    return placed(pick(units), col, row, star);
  });
  // Items come after the units, so a seed's units are the same as before items existed.
  return board.map((p) => ({
    ...p,
    items: Array.from({ length: Math.floor(rng() * (MAX_ITEMS + 1)) }, () => COMBINED_ITEM_IDS[Math.floor(rng() * COMBINED_ITEM_IDS.length)]!),
  }));
}
