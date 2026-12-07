// Gift events and the Gift helpers the client uses (docs/sim-spec.md sections 6.2, 12.5 and 14).

import { describe, expect, it } from 'vitest';
import { Fight, simulateCombat, type CombatInput, type PlacedUnit } from '../src/combat/combat.js';
import type { CombatEvent, GiftEvent } from '../src/combat/events.js';
import { giftAmpPct, giftStatModifiers, teamGiftAmpPct, type Unit } from '../src/combat/fighters.js';
import { combineModifiers } from '../src/combat/stats.js';
import { GIFTS, GIFT_IDS, type GiftId } from '../src/data/gifts.js';
import type { UnitId } from '../src/data/units.js';
import type { Team } from '../src/types.js';
import { BOARDS, hash, input, ofType, placed } from './helpers.js';

function withGifts(fightInput: CombatInput, A: readonly GiftId[], B: readonly GiftId[] = []): CombatInput {
  return { ...fightInput, gifts: { A, B } };
}

/** The ids of a team's units in the fight, in id order, which is action-slot order within a team. */
function idsOf(fight: Fight, team: Team, which: (unitId: string) => boolean = () => true): number[] {
  return fight.state.units.filter((u) => u.team === team && which(u.unitId)).map((u) => u.id);
}

function idOf(fight: Fight, unitId: UnitId, team: Team = 'A'): number {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!.id;
}

/** Plays a fight to its end and returns all its events. */
function runOut(fight: Fight): readonly CombatEvent[] {
  while (!fight.isOver()) fight.step();
  return fight.events;
}

function giftEvents(events: readonly CombatEvent[]): Omit<GiftEvent, 'tick' | 'type'>[] {
  return ofType(events, 'gift').map(({ team, gift, units }) => ({ team, gift, units }));
}

/** Gimli in the front row, Legolas in the back row, Aragorn in neither. */
const board = [placed('gimli', 3, 3), placed('legolas', 3, 0), placed('aragorn', 2, 1)];
const enemies = [placed('sam', 3, 3), placed('pippin', 2, 0)];

/** Gifts that act in fights, apart from the crests. */
const FIGHT_GIFTS = GIFT_IDS.filter((id) => GIFTS[id].combat !== undefined && GIFTS[id].combat.crest === undefined);

describe('gift events', () => {
  it('name the stat and mana Gifts right after the spawn events, team A first, each team in its Gift order', () => {
    const fight = new Fight(
      withGifts(input(board, enemies), ['high-ground', 'beorns-honey', 'shield-wall'], ['gandalfs-fireworks', 'shield-wall', 'swift-as-the-wind']),
    );
    const spawns = ofType(fight.events, 'spawn').length;
    // Nothing else comes between the spawns and these events.
    expect(fight.events.slice(0, spawns).every((e) => e.type === 'spawn')).toBe(true);
    const after = fight.events.slice(spawns, spawns + 6);
    expect(after.every((e) => e.type === 'gift' && e.tick === 0)).toBe(true);
    expect(giftEvents(after)).toEqual([
      { team: 'A', gift: 'high-ground', units: [idOf(fight, 'legolas')] },
      { team: 'A', gift: 'beorns-honey', units: idsOf(fight, 'A') },
      { team: 'A', gift: 'shield-wall', units: [idOf(fight, 'gimli')] },
      { team: 'B', gift: 'gandalfs-fireworks', units: idsOf(fight, 'B') },
      { team: 'B', gift: 'shield-wall', units: [idOf(fight, 'sam', 'B')] },
      { team: 'B', gift: 'swift-as-the-wind', units: idsOf(fight, 'B') },
    ]);
    // Only those six: the Gifts act at tick 0 and nowhere else.
    expect(ofType(runOut(fight), 'gift')).toHaveLength(6);
  });

  it('list a stat Gift’s units in action-slot order', () => {
    const fight = new Fight(withGifts(input(BOARDS.full, enemies), ['lore-of-the-wise']));
    const [event] = ofType(fight.events, 'gift');
    const slots = event!.units.map((id) => fight.state.units[id]!.slot);
    expect(slots).toEqual([...slots].sort((a, b) => a - b));
    expect(event!.units).toHaveLength(BOARDS.full.length);
  });

  it('leave out a Gift that reached no unit', () => {
    // Nobody in the front row for Shield Wall, nor the back row for High Ground.
    const fight = new Fight(withGifts(input([placed('aragorn', 2, 1)], enemies), ['shield-wall', 'high-ground', 'march-of-the-ents']));
    expect(giftEvents(fight.events)).toEqual([{ team: 'A', gift: 'march-of-the-ents', units: [idOf(fight, 'aragorn')] }]);
    // Monsters hold no mana, so Gandalf's Fireworks gives them none.
    const goblins: PlacedUnit[] = [{ unitId: 'goblin', star: 1, col: 3, row: 3, items: [] }];
    expect(giftEvents(new Fight(withGifts(input(goblins, enemies), ['gandalfs-fireworks'])).events)).toEqual([]);
  });

  it('name Wisdom of the Istari once, for its Ability Power and its mana', () => {
    const fight = new Fight(withGifts(input(board, enemies), ['wisdom-of-the-istari']));
    expect(giftEvents(fight.events)).toEqual([{ team: 'A', gift: 'wisdom-of-the-istari', units: idsOf(fight, 'A') }]);
  });

  it('name Light of Valinor before step 4’s shields, after the Guardian shields, and mark its shields', () => {
    // Sam, Beregond and Háma make Guardian active on team B.
    const fight = new Fight(withGifts(input(board, BOARDS.tanks), ['light-of-valinor'], ['light-of-valinor']));
    const events = fight.events;
    const gifts = events.flatMap((e, i) => (e.type === 'gift' ? [i] : []));
    expect(giftEvents(events)).toEqual([
      { team: 'A', gift: 'light-of-valinor', units: idsOf(fight, 'A') },
      { team: 'B', gift: 'light-of-valinor', units: idsOf(fight, 'B') },
    ]);
    const shields = ofType(events, 'shield').filter((e) => e.tick === 0);
    const valinor = shields.filter((e) => e.gift === 'light-of-valinor');
    expect(valinor.map((e) => e.target)).toEqual([...idsOf(fight, 'A'), ...idsOf(fight, 'B')]);
    expect(valinor.every((e) => e.amount === 200)).toBe(true);
    // The Guardian shields come first and name no Gift; the Gift events come between them and
    // the first of Light of Valinor's.
    const guardian = shields.filter((e) => e.gift === null);
    expect(guardian.length).toBeGreaterThan(0);
    expect(events.indexOf(guardian.at(-1)!)).toBeLessThan(gifts[0]!);
    expect(gifts[1]! + 1).toBe(events.indexOf(valinor[0]!));
  });

  it('name no Light of Valinor for a team with no units', () => {
    const fight = new Fight({ ...withGifts(input([], enemies), ['light-of-valinor'], ['light-of-valinor']) });
    expect(giftEvents(fight.events)).toEqual([{ team: 'B', gift: 'light-of-valinor', units: idsOf(fight, 'B') }]);
  });

  it('name Horn of Helm Hammerhand just before its stuns, with every living enemy, summons and the stun-immune too', () => {
    // Grishnákh and Gorbag bring an Orc grunt with them, and Merry's Miruvor makes him immune. Merry is the only
    // Hobbit, so no stout heart shrugs a stun off.
    const B = [placed('grishnakh', 3, 3), placed('gorbag', 4, 3), placed('merry', 2, 3, 1, ['miruvor']), placed('haldir', 0, 0)];
    const fight = new Fight(withGifts(input(board, B), ['horn-of-helm'], ['horn-of-helm']));
    const events = fight.events;
    const horns = ofType(events, 'gift');
    expect(giftEvents(horns)).toEqual([
      { team: 'A', gift: 'horn-of-helm', units: idsOf(fight, 'B') },
      { team: 'B', gift: 'horn-of-helm', units: idsOf(fight, 'A') },
    ]);
    expect(idsOf(fight, 'B', (id) => id === 'orc-grunt')).not.toHaveLength(0);
    // Each event is followed at once by its stuns, from its own team, on the units it lists bar Merry.
    for (const horn of horns) {
      const at = events.indexOf(horn);
      const stuns = events.slice(at + 1, at + 1 + horn.units.length - (horn.team === 'A' ? 1 : 0));
      expect(stuns.every((e) => e.type === 'status' && e.status === 'stun' && fight.state.units[e.source]!.team === horn.team)).toBe(true);
      expect(stuns.map((e) => (e.type === 'status' ? e.target : -1))).toEqual(horn.units.filter((id) => id !== idOf(fight, 'merry', 'B')));
    }
  });

  it('mark Hands of the King’s heals, and leave every other heal and shield unmarked', () => {
    const fight = new Fight(withGifts(input([placed('sam', 3, 3)], [placed('gimli', 3, 3, 2)]), ['hands-of-the-king']));
    const heals = ofType(runOut(fight), 'heal');
    const hands = heals.filter((e) => e.gift === 'hands-of-the-king');
    expect(hands.length).toBeGreaterThan(0);
    expect(hands.every((e) => e.tick % 30 === 0 && e.source === e.target && fight.state.units[e.target]!.team === 'A')).toBe(true);
    // Hands of the King acts through the fight, so it has no gift event.
    expect(ofType(fight.events, 'gift')).toEqual([]);

    // Heals and shields from traits, items and abilities name no Gift.
    const plain = runOut(new Fight(input(BOARDS.items, BOARDS.traits)));
    const healsAndShields = [...ofType(plain, 'heal'), ...ofType(plain, 'shield')];
    expect(healsAndShields.length).toBeGreaterThan(5);
    expect(healsAndShields.every((e) => e.gift === null)).toBe(true);
  });

  it('come from no Gift that acts through the fight, or outside it, or a crest', () => {
    const quiet: GiftId[] = ['hands-of-the-king', 'last-alliance', 'fellowship', 'guard-of-the-citadel', 'bilbos-purse', 'mirror-of-galadriel'];
    expect(ofType(new Fight(withGifts(input(board, enemies), quiet, quiet)).events, 'gift')).toEqual([]);
  });

  it('take nothing from the generator and change nothing in the fight', () => {
    // The golden hash of every fight Gift's fights (golden.test.ts) from before the Gift events
    // were added, which the fights must still give with the events and the `gift` fields taken
    // out, and the damage events' `savedBy` and `poison`, which roster slices C and D added and which
    // none of these fights uses. A change that means to alter these fights updates it with the golden
    // hashes, and its Golden trailer says so too.
    const withoutGiftEvents = (events: readonly CombatEvent[]) =>
      JSON.stringify(
        events.filter((e) => e.type !== 'gift'),
        (key, value: unknown) => (key === 'gift' || key === 'savedBy' || key === 'poison' ? undefined : value),
      );
    const fights = FIGHT_GIFTS.flatMap((id) => [1, 2, 3].map((seed) => withGifts(input(BOARDS.traits, BOARDS.full, seed), [id])));
    const hashed = hash(fights.map((fight) => hash(withoutGiftEvents(simulateCombat(fight).events))).join(','));
    expect(hashed).toMatchInlineSnapshot(`"9056749a"`);
  });
});

describe('giftStatModifiers', () => {
  it('gives the stats of the Gifts that reach a row, front row 3 and back row 0, in the player’s perspective', () => {
    const gifts: GiftId[] = ['beorns-honey', 'shield-wall', 'high-ground', 'bilbos-purse', 'fellowship'];
    expect(giftStatModifiers(gifts, 3)).toMatchObject({ health: 120, armor: 20, magicResist: 20, attackDamagePct: 0 });
    expect(giftStatModifiers(gifts, 0)).toMatchObject({ health: 120, armor: 0, magicResist: 0, attackDamagePct: 15 });
    expect(giftStatModifiers(gifts, 1)).toMatchObject({ health: 120, armor: 0, magicResist: 0, attackDamagePct: 0 });
    expect(giftStatModifiers([], 3)).toEqual(combineModifiers());
  });

  it('is what the fight adds to a unit’s static bonuses, on either team', () => {
    const gifts: GiftId[] = ['shield-wall', 'high-ground', 'march-of-the-ents', 'swift-as-the-wind', 'wisdom-of-the-istari'];
    const without = new Fight(input(BOARDS.full, BOARDS.full));
    const withThem = new Fight(withGifts(input(BOARDS.full, BOARDS.full), gifts, gifts));
    for (const team of ['A', 'B'] as const) {
      BOARDS.full.forEach((p) => {
        const find = (fight: Fight) => fight.state.units.find((u) => u.team === team && u.unitId === p.unitId) as Unit;
        expect(find(withThem).staticBonus).toEqual(combineModifiers(find(without).staticBonus, giftStatModifiers(gifts, p.row)));
      });
    }
  });
});

describe('teamGiftAmpPct', () => {
  it('counts The Last Alliance, and The Fellowship by the distinct origins on the board', () => {
    const fellowship = GIFTS.fellowship.combat!.damageAmpPctPerOrigin!;
    const alliance = GIFTS['last-alliance'].combat!.damageAmpPct!;
    // Dwarf, Elf and Gondor; Dáin adds no new origin.
    const units = [...board, placed('dain', 4, 3)];
    expect(teamGiftAmpPct(['fellowship'], units)).toBe(3 * fellowship);
    expect(teamGiftAmpPct(['fellowship', 'last-alliance', 'beorns-honey'], units)).toBe(3 * fellowship + alliance);
    expect(teamGiftAmpPct(['beorns-honey'], units)).toBe(0);
    // A Ring of the Nine adds Nazgûl to its holder's origins.
    expect(teamGiftAmpPct(['fellowship'], [placed('gimli', 3, 3, 1, ['ring-of-the-nine'])])).toBe(2 * fellowship);
    // Monsters have no origin.
    expect(teamGiftAmpPct(['fellowship', 'last-alliance'], [{ unitId: 'goblin', items: [] }])).toBe(alliance);
    expect(teamGiftAmpPct(['fellowship'], [])).toBe(0);
  });

  it('matches the amp the fight gives its team', () => {
    const boards: PlacedUnit[][] = [board, BOARDS.full, BOARDS.traits, BOARDS.items, [placed('boromir', 3, 3, 1, ['ring-of-the-nine'])]];
    for (const units of boards) {
      const fight = new Fight(input(units, enemies));
      const started = fight.state.units.filter((u) => u.team === 'A' && !u.summon) as Unit[];
      for (const gifts of [['fellowship'], ['fellowship', 'last-alliance'], ['last-alliance']] as GiftId[][]) {
        expect(teamGiftAmpPct(gifts, units)).toBe(giftAmpPct(gifts.map((id) => GIFTS[id].combat!), started));
      }
    }
  });
});
