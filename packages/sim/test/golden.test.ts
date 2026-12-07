// Golden hashes: one for each kind of fight, and one for whole bot games. A change that shouldn't
// alter fights or games must leave them all as they are. A change that means to alter them
// updates the hashes (vitest -u), and the diff shows which kinds of fight it altered. Its commit
// says so in a Golden trailer, with the other trailers at the end of its message, naming each
// changed key and saying why, such as
//
//   Golden: gifts, itemsAgainstTraits, mirrors: Saruman's cast events name Fire of Orthanc again
//
// CI checks each commit of a pull request for it (scripts/check-golden-trailers.ts,
// docs/sim-spec.md section 15). The bot games' hashes have no keys, so for them the trailer only
// says that they change and why.

import { describe, expect, it } from 'vitest';
import { playBotGame } from '../src/bots/autopilot.js';
import { simulateCombat, type CombatInput, type PlacedUnit } from '../src/combat/combat.js';
import { RING_OF_POWER_IDS } from '../src/combat/items.js';
import { hasTrait } from '../src/combat/traits.js';
import { GIFTS, GIFT_IDS, type GiftId } from '../src/data/gifts.js';
import { PVE_ROUNDS } from '../src/data/pve.js';
import { TRAITS, type TraitId } from '../src/data/traits.js';
import { UNITS } from '../src/data/units.js';
import { UNIT_IDS } from '../src/game/pool.js';
import { BOARDS, hash, hashEvents, input, mirrorMatch, placed } from './helpers.js';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** One hash for the event logs of a list of fights. */
function hashFights(fights: readonly CombatInput[]): string {
  return hash(fights.map((fight) => hashEvents(simulateCombat(fight).events)).join(','));
}

/** Aragorn bears the One Ring, with Sam next to him or not. */
function ringBoard(corruption: number, sam: boolean): PlacedUnit[] {
  return [
    { ...placed('aragorn', 3, 3), ring: corruption },
    ...(sam ? [placed('sam', 2, 3)] : []),
    placed('gimli', 4, 3),
    placed('legolas', 1, 0),
    placed('gandalf', 4, 0),
  ];
}

/** The Three on their own bearers, a Ring of the Seven, and two Rings of the Nine. */
const RINGS_OF_POWER: PlacedUnit[] = [
  placed('gimli', 2, 3, 1, ['ring-of-the-seven']),
  placed('boromir', 3, 3, 1, ['ring-of-the-nine']),
  placed('theoden', 4, 3, 1, ['ring-of-the-nine']),
  placed('ringwraith', 3, 2),
  placed('galadriel', 2, 0, 1, ['nenya']),
  placed('gandalf', 3, 0, 1, ['narya']),
  placed('elrond', 4, 0, 1, ['vilya']),
];

/** Units holding several items that act at the same moment, so the order they act in shows. */
const STACKED: PlacedUnit[] = [
  placed('gimli', 3, 3, 1, ['elven-cloak', 'dragon-helm', 'vilya']),
  placed('dain', 2, 3, 1, ['star-of-elendil', 'kings-banner', 'nenya']),
  placed('beregond', 4, 3, 1, ['orcrist', 'herugrim', 'oakenshield']),
  placed('theoden', 2, 2, 1, ['miruvor', 'ring-of-the-nine', 'elven-cloak']),
  placed('aragorn', 3, 2, 1, ['glamdring', 'anduril', 'black-arrow']),
  placed('boromir', 5, 2, 1, ['phial', 'mithril-shirt', 'elven-rope']),
  placed('legolas', 1, 0, 1, ['galadhrim-bow', 'grond', 'palantir']),
  placed('gandalf', 3, 0, 1, ['athelas', 'sting', 'narya']),
];

/** Gifts that act in fights, apart from the crests. */
const FIGHT_GIFTS = GIFT_IDS.filter((id) => GIFTS[id].combat !== undefined && GIFTS[id].combat.crest === undefined);

/** Crest Gifts, each with the trait it counts towards. */
const CRESTS = GIFT_IDS.flatMap((id) => {
  const crest = GIFTS[id].combat?.crest;
  return crest === undefined ? [] : [{ id, trait: crest }];
});

/**
 * Team A for a crest: one unit short of its trait's second breakpoint, or its first for a trait
 * with one (Istari) or whose fights read only whether it is active (Isengard, whose level sets only
 * the stacks the game raises), so the crest raises its level or makes it active, along the front
 * row, for Gondor, then two units without the trait behind the first two, in their files (sim-spec
 * 5, File), for Captain. The holders are the last in the roster's order, so that a lone Istari
 * lives to cast. Captain's leave out Large units: with Sauron among Shagrat and Glóin, no team A
 * unit deals damage from a living Captain's file, so the crest would change nothing; with Gothmog
 * in his place, the Captains stand in each other's files.
 */
function crestBoard(trait: TraitId): PlacedUnit[] {
  const { breakpoints } = TRAITS[trait];
  const breakpoint = breakpoints[trait === 'isengard' ? 0 : Math.min(1, breakpoints.length - 1)]!;
  const withTrait = UNIT_IDS.filter((id) => hasTrait(UNITS[id], trait) && (trait !== 'captain' || UNITS[id].large !== true));
  const holders = withTrait.slice(withTrait.length - (breakpoint - 1));
  const others = UNIT_IDS.filter((id) => !hasTrait(UNITS[id], trait)).slice(0, 2);
  return [...holders.map((id, col) => placed(id, col, 3)), ...others.map((id, col) => placed(id, col, 2))];
}

/** A crest's fights against the full board, with the crest or without it, and team A with 5 breeding pits stacks. */
function crestFights(crest: { id: GiftId; trait: TraitId }, withCrest: boolean): CombatInput[] {
  return [1, 2, 3].map((seed) => ({
    ...input(crestBoard(crest.trait), BOARDS.full, seed),
    gifts: { A: withCrest ? [crest.id] : [], B: [] },
    pits: { A: 5, B: 0 },
  }));
}

/** Every PvE round's monsters against two boards, at each stage the round comes in: the later round at two, so monsters grow. */
function monsterFights(): CombatInput[] {
  return Object.entries(PVE_ROUNDS).flatMap(([key, round]) => {
    const monsters = round.monsters.map((m): PlacedUnit => ({ ...m, star: 1, items: [] }));
    const stages = key === 'later' ? [6, 8] : [Number(key.split('-')[0])];
    return stages.flatMap((stage) =>
      [BOARDS.tanks, BOARDS.full].flatMap((board) => [1, 2, 3].map((seed) => ({ ...input(board, monsters, seed), stage }))),
    );
  });
}

describe('golden hashes', () => {
  it('cover every crest Gift and the monsters growing, which change their fights', () => {
    for (const crest of CRESTS) expect(hashFights(crestFights(crest, true)), crest.id).not.toBe(hashFights(crestFights(crest, false)));
    const later = PVE_ROUNDS.later.monsters.map((m): PlacedUnit => ({ ...m, star: 1, items: [] }));
    const at = (stage: number) => hashFights([{ ...input(BOARDS.full, later, 1), stage }]);
    expect(at(8)).not.toBe(at(6));
  });

  it('of fights', () => {
    const hashes = {
      mirrors: hashFights(Object.values(BOARDS).flatMap((board) => SEEDS.map((seed) => mirrorMatch(board, seed)))),
      itemsAgainstTraits: hashFights(SEEDS.map((seed) => input(BOARDS.items, BOARDS.traits, seed))),
      oneRing: hashFights(
        [true, false].flatMap((sam) =>
          [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((corruption) => [
            input(ringBoard(corruption, sam), BOARDS.full, corruption + 1),
            input(BOARDS.full, ringBoard(corruption, sam), corruption + 1),
          ]),
        ),
      ),
      ringsOfPower: hashFights(
        [0, 6].flatMap((oneRingCorruption) =>
          SEEDS.slice(0, 5).map((seed) => ({ ...input(RINGS_OF_POWER, BOARDS.full, seed), oneRingCorruption })),
        ),
      ),
      stackedItems: hashFights(SEEDS.flatMap((seed) => [mirrorMatch(STACKED, seed), input(STACKED, BOARDS.items, seed)])),
      gifts: hashFights(
        FIGHT_GIFTS.flatMap((id) => [1, 2, 3].map((seed) => ({ ...input(BOARDS.traits, BOARDS.full, seed), gifts: { A: [id], B: [] } }))),
      ),
      crests: hashFights(CRESTS.flatMap((crest) => crestFights(crest, true))),
      monsters: hashFights(monsterFights()),
    };
    expect(hashes).toMatchInlineSnapshot(`
      {
        "crests": "6cf71ecf",
        "gifts": "79b44b16",
        "itemsAgainstTraits": "6153c305",
        "mirrors": "941993fd",
        "monsters": "70c9b8dc",
        "oneRing": "1f8cdb4f",
        "ringsOfPower": "4abd4059",
        "stackedItems": "c200445f",
      }
    `);
  });

  it('of bot games', { timeout: 60_000 }, () => {
    const games = [1, 2, 3].map((seed) => {
      const { game, reports } = playBotGame(seed);
      const rounds = reports.map((r) => ({
        ...r,
        // The fight hashes above cover the events.
        fights: r.fights.map(({ result, ...fight }) => ({ ...fight, result: { ...result, events: undefined } })),
      }));
      const players = game.state.players.map((p) => ({
        seat: p.seat,
        hp: p.hp,
        gold: p.gold,
        level: p.level,
        board: p.board,
        bench: p.bench,
        items: p.items,
        gifts: p.gifts,
        placement: p.placement,
      }));
      const { state, holder, bearer, corruption, hobbitFights } = game.state.ring;
      const ring = { state, holder, bearer, corruption, hobbitFights };
      const ringSupply = RING_OF_POWER_IDS.map((id) => game.state.ringSupply.count(id));
      return hash(JSON.stringify({ rounds, players, ring, ringSupply }));
    });
    expect(games).toMatchInlineSnapshot(`
      [
        "d3d3df6c",
        "bdf2e6be",
        "ee2e2adf",
      ]
    `);
  });
});
