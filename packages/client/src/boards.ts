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
  ring: [
    { ...placed('aragorn', 3, 3), ring: 6 },
    placed('sam', 2, 3),
    placed('gimli', 4, 3),
    placed('legolas', 1, 0),
    placed('gandalf', 4, 0),
  ],
  rings: [
    placed('gimli', 2, 3, 1, ['ring-of-the-seven']),
    placed('boromir', 3, 3, 1, ['ring-of-the-nine']),
    placed('theoden', 4, 3, 1, ['ring-of-the-nine']),
    placed('ringwraith', 3, 2),
    placed('galadriel', 2, 0, 1, ['nenya']),
    placed('gandalf', 3, 0, 1, ['narya']),
    placed('elrond', 4, 0, 1, ['vilya']),
  ],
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
  rohirrim: [
    placed('sam', 2, 3),
    placed('hama', 3, 3),
    placed('merry', 4, 3),
    placed('theoden', 2, 2),
    placed('aragorn', 3, 2),
    placed('eomer', 4, 2),
    placed('legolas', 3, 0),
  ],
  control: [
    placed('boromir', 2, 3),
    placed('treebeard', 3, 3),
    placed('theoden', 4, 3),
    placed('sam', 2, 2),
    placed('sauron', 4, 2),
    placed('grishnakh', 1, 1),
    placed('ringwraith', 5, 1),
  ],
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

type PveKey = keyof typeof PVE_ROUNDS;

export type PveChoice = `pve-${PveKey}`;

export type BoardChoice = keyof typeof PRESETS | PveChoice | 'random';

export const PVE_CHOICES: readonly PveChoice[] = (Object.keys(PVE_ROUNDS) as PveKey[]).map((key): PveChoice => `pve-${key}`);

export const BOARD_CHOICES: readonly BoardChoice[] = [...(Object.keys(PRESETS) as (keyof typeof PRESETS)[]), ...PVE_CHOICES, 'random'];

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

export function boardLabel(choice: BoardChoice): string {
  return isPveChoice(choice) ? `PvE ${choice.slice('pve-'.length)}` : choice;
}

export function pveBoard(round: PveRound): PlacedUnit[] {
  return round.monsters.map(({ unitId, col, row }) => placed(unitId, col, row));
}

export const RANDOM_BOARD_SIZE = 7;

export function fightBoards(a: BoardChoice, b: BoardChoice, seed: number): { A: readonly PlacedUnit[]; B: readonly PlacedUnit[] } {
  const A = boardFor(a, seed, 'A');
  const B = boardFor(b, seed, 'B');
  const ringInA = A.some((p) => p.ring !== undefined);
  return { A, B: ringInA ? B.map((p) => ({ unitId: p.unitId, star: p.star, col: p.col, row: p.row, items: p.items })) : B };
}

export function boardFor(choice: BoardChoice, seed: number, team: Team): readonly PlacedUnit[] {
  if (choice === 'random') return randomBoard(seed, team);
  if (isPveChoice(choice)) return pveBoard(PVE_ROUNDS[choice.slice('pve-'.length) as PveKey]);
  return PRESETS[choice];
}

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
  return board.map((p) => ({
    ...p,
    items: Array.from({ length: Math.floor(rng() * (MAX_ITEMS + 1)) }, () => COMBINED_ITEM_IDS[Math.floor(rng() * COMBINED_ITEM_IDS.length)]!),
  }));
}
