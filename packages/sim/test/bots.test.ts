import { describe, expect, it } from 'vitest';
import { Autopilot, playBotGame } from '../src/bots/autopilot.js';
import { Bot } from '../src/bots/bot.js';
import type { ItemId } from '../src/data/items.js';
import { BOT } from '../src/data/bots.js';
import { UNITS, type UnitId } from '../src/data/units.js';
import { createGame, type Game } from '../src/game/game.js';
import { boardPlace, ownedUnits } from '../src/game/places.js';
import { copiesIn } from '../src/game/pool.js';
import { distance, fromPlacement, inFile } from '../src/hex.js';
import { field, playerOf, poolOf, skipTo } from './fixtures.js';

/** Plays bots until the given round's planning starts, without letting them plan it. */
function botsUntil(seed: number, stage: number, round: number, players = 8): { game: Game; bots: readonly Bot[] } {
  const game = createGame({ seed, players });
  const autopilot = new Autopilot(game, seed);
  autopilot.playUntil(() => game.state.stage === stage && game.state.round === round && game.state.phase === 'planning');
  return { game, bots: autopilot.bots };
}

/** The board's units with their rows. */
function boardRows(game: Game, seat: number) {
  return game.state.players[seat]!.board.flatMap((u, i) => (u === null ? [] : [{ unit: u, row: boardPlace(i).row }]));
}

describe('bots', () => {
  it('play a whole 8-player game, giving out every place once, ending around stage 6', () => {
    const { game, reports } = playBotGame(1);
    expect(game.isOver()).toBe(true);
    expect(game.state.players.map((p) => p.placement).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const last = reports.at(-1)!;
    expect(last.stage).toBeGreaterThanOrEqual(4);
    expect(last.stage).toBeLessThanOrEqual(8);
  });

  // Four games to stage 6 take a few seconds, more on a busy machine than the 5 s a test gets by default.
  it('play the same game for the same seed', () => {
    const summary = (seed: number) =>
      playBotGame(seed, 6).reports.map((r) => r.fights.map((f) => `${f.home}-${f.away}:${f.result.outcome}@${f.result.finalTick}`).join(','));
    expect(summary(3)).toEqual(summary(3));
    expect(summary(3)).not.toEqual(summary(4));
  }, 30_000);

  it('show the state to a watcher once a round, after planning and before the fights', () => {
    const text = (units: readonly { unitId: string; star: number; col: number; row: number }[]) =>
      units.map((u) => `${u.unitId} ${u.star} ${u.col},${u.row}`).join('; ');
    const watched: { round: string; boards: Map<number, string> }[] = [];
    const { reports } = playBotGame(1, 8, (state) => {
      expect(state.phase).toBe('planning');
      const boards = new Map<number, string>();
      for (const p of state.players) {
        if (p.placement !== null) continue;
        const units = p.board.flatMap((u, i) => (u === null ? [] : [{ ...u, ...boardPlace(i) }]));
        boards.set(p.seat, text(units));
      }
      watched.push({ round: `${state.stage}-${state.round}`, boards });
    });
    expect(watched.map((w) => w.round)).toEqual(reports.map((r) => `${r.stage}-${r.round}`));
    // Every player takes the board the watcher saw into the round's fight, so the bots had already planned.
    reports.forEach((report, i) => {
      for (const fight of report.fights) {
        expect(text(fight.input.teams.A)).toBe(watched[i]!.boards.get(fight.home));
        if (fight.away !== null) expect(text(fight.input.teams.B)).toBe(watched[i]!.boards.get(fight.away));
      }
    });
  });

  it('level towards their target and fill the board up to their level', () => {
    const { game, bots } = botsUntil(5, 2, 1);
    for (const bot of bots) bot.plan(game);
    for (const p of game.state.players) {
      expect(p.level).toBe(4);
      const owned = [...p.bench, ...p.board].filter((u) => u !== null).length;
      expect(boardRows(game, p.seat)).toHaveLength(Math.min(p.level, owned));
    }
  });

  it('place units by template and Range: Bruisers at the front, Fighters behind them, Archers and Casters at the back', () => {
    const { game, bots } = botsUntil(6, 2, 1, 2);
    const me = playerOf(game, 0);
    const pool = poolOf(game);
    me.returnEverything();
    me.level = 4;
    for (const [slot, id] of (['legolas', 'gimli', 'saruman', 'aragorn'] as const).entries()) {
      pool.take(id, copiesIn(1));
      me.bench[slot] = { id: 500 + slot, unitId: id, star: 1, items: [] };
    }
    bots[0]!.plan(game);
    const rowOf = (id: string) => boardRows(game, 0).find((b) => b.unit.unitId === id)?.row;
    expect(rowOf('gimli')).toBe(3);
    expect(rowOf('aragorn')).toBe(2);
    expect(rowOf('legolas')).toBe(0);
    expect(rowOf('saruman')).toBe(0);
  });

  it('place by template and Range, not by class, and give items by template', () => {
    // game-spec 11, Board: Tanks and Bruisers at the front, Fighters and Skirmishers behind them,
    // Range 3 or 4 at the back. Gimli is a Bruiser (row 3); Éowyn a Fighter and a Guardian (row 2);
    // Elrond a Support with Range 3 and Pippin an Archer with his own Range 3 (row 0) (sim-spec 7.2).
    // None is a Captain.
    const { game, bots } = botsUntil(6, 2, 1, 2);
    const me = playerOf(game, 0);
    const pool = poolOf(game);
    me.returnEverything();
    me.level = 4;
    for (const [slot, id] of (['pippin', 'gimli', 'elrond', 'eowyn'] as const).entries()) {
      pool.take(id, copiesIn(1));
      me.bench[slot] = { id: 600 + slot, unitId: id, star: 1, items: [] };
    }
    // game-spec 11, Items: the Staff to the strongest Caster or Support, Elrond; the Blade to the
    // strongest unit not on a Tank, Caster or Support template, Éowyn (cost 4, ahead of Gimli at 3);
    // the Mail to the strongest Tank, and with none, the strongest unit in the front row, Gimli.
    me.items.push('staff', 'blade', 'mail');
    bots[0]!.plan(game);
    const rowOf = (id: string) => boardRows(game, 0).find((b) => b.unit.unitId === id)?.row;
    expect(rowOf('gimli')).toBe(3);
    expect(rowOf('eowyn')).toBe(2);
    expect(rowOf('elrond')).toBe(0);
    expect(rowOf('pippin')).toBe(0);
    const itemsOf = (id: string) => boardRows(game, 0).find((b) => b.unit.unitId === id)!.unit.items;
    expect(itemsOf('elrond')).toEqual(['staff']);
    expect(itemsOf('eowyn')).toEqual(['blade']);
    expect(itemsOf('gimli')).toEqual(['mail']);
    expect(itemsOf('pippin')).toEqual([]);
  });

  it('give items to their attacker, caster and tank by role', () => {
    const { game, bots } = botsUntil(6, 2, 1, 2);
    const me = playerOf(game, 0);
    const pool = poolOf(game);
    me.returnEverything();
    me.level = 4;
    for (const [slot, id] of (['legolas', 'gimli', 'saruman', 'aragorn'] as const).entries()) {
      pool.take(id, copiesIn(1));
      me.bench[slot] = { id: 500 + slot, unitId: id, star: 1, items: [] };
    }
    me.items.push('blade', 'staff', 'mail', 'bow', 'cloak', 'phial', 'ent-draught', 'mail');
    bots[0]!.plan(game);
    const itemsOf = (id: string) => boardRows(game, 0).find((b) => b.unit.unitId === id)!.unit.items;
    // With Captain as a focus trait, Aragorn is the strongest attacker.
    expect(bots[0]!.focus).toContain('captain');
    expect(itemsOf('aragorn')).toEqual(['black-arrow']);
    // A combined item goes by its first component: the Phial (Cloak + Staff) to the tank.
    expect(itemsOf('gimli')).toEqual(['mithril-shirt', 'phial', 'ent-draught']);
    // The tank is full, so the last Mail goes to the strongest unit that can take it: Saruman,
    // where it completes his Staff.
    expect(itemsOf('saruman')).toEqual(['star-of-elendil']);
    expect(itemsOf('legolas')).toEqual([]);
    expect(me.items).toEqual([]);
  });

  describe("use Smith's Tongs (section 11)", () => {
    /**
     * Seat 0 of a 2-player game at 2-1, level 4, with Legolas, Gimli, Gandalf and Aragorn (its
     * attacker, with Captain as a focus trait) and any other units on its bench, holding the given
     * items, and the given number of Smith's Tongs.
     */
    function setup(tongs: number, held: Partial<Record<UnitId, ItemId[]>>, extra: UnitId[] = []) {
      const { game, bots } = botsUntil(6, 2, 1, 2);
      const me = playerOf(game, 0);
      const pool = poolOf(game);
      me.returnEverything();
      me.level = 4;
      me.tongs = tongs;
      for (const [slot, id] of (['legolas', 'gimli', 'gandalf', 'aragorn', ...extra] as const).entries()) {
        pool.take(id, copiesIn(1));
        me.bench[slot] = { id: 500 + slot, unitId: id, star: 1, items: [...(held[id] ?? [])] };
      }
      const itemsOf = (id: UnitId) => ownedUnits(me).find((o) => o.unit.unitId === id)!.unit.items;
      const onBench = (id: UnitId) => ownedUnits(me).some((o) => o.unit.unitId === id && 'bench' in o.place);
      return { game, bot: bots[0]!, me, itemsOf, onBench };
    }

    it('take the items off a board unit its first item no longer suits and give them to the unit they go to now', () => {
      const { game, bot, me, itemsOf } = setup(2, { legolas: ['black-arrow', 'blade'] });
      bot.plan(game);
      expect(bot.focus).toContain('captain');
      // Blades go to the attacker, Aragorn, not Legolas.
      expect(itemsOf('aragorn')).toEqual(['black-arrow', 'blade']);
      expect(itemsOf('legolas')).toEqual([]);
      expect(me.items).toEqual([]);
      expect(me.tongs).toBe(1);
    });

    it('move a ring to its kin, and give its other items back by role', () => {
      const { game, bot, me, itemsOf } = setup(1, { aragorn: ['narya', 'blade'] });
      bot.plan(game);
      // Narya prefers an Elf or Istari; the Blade still goes to the attacker.
      expect(itemsOf('aragorn')).toEqual(['blade']);
      expect([...itemsOf('legolas'), ...itemsOf('gandalf')]).toEqual(['narya']);
      expect(me.tongs).toBe(0);
    });

    it('take the items off a bench unit', () => {
      // With Háma too, Gandalf is left on the bench.
      const { game, bot, me, itemsOf, onBench } = setup(1, { gandalf: ['orcrist', 'bow'] }, ['hama']);
      bot.plan(game);
      expect(onBench('gandalf')).toBe(true);
      expect(itemsOf('gandalf')).toEqual([]);
      // Orcrist (Blade + Mail) and the Bow go to the attacker.
      expect(itemsOf('aragorn')).toEqual(['orcrist', 'bow']);
      expect(me.tongs).toBe(0);
    });

    it('keep them for a unit holding fewer items, one its items suit, and one whose items have nowhere better to go', () => {
      const { game, bot, me, itemsOf } = setup(1, {
        // One item only.
        legolas: ['black-arrow'],
        // The attacker's own items, and the tank's: both suit their holders.
        aragorn: ['anduril', 'sting', 'herugrim'],
        gimli: ['mithril-shirt', 'phial'],
        // Blades belong with the attacker, but he is full.
        gandalf: ['glamdring', 'blade'],
      });
      bot.plan(game);
      expect(me.tongs).toBe(1);
      expect(itemsOf('legolas')).toEqual(['black-arrow']);
      expect(itemsOf('aragorn')).toEqual(['anduril', 'sting', 'herugrim']);
      expect(itemsOf('gimli')).toEqual(['mithril-shirt', 'phial']);
      expect(itemsOf('gandalf')).toEqual(['glamdring', 'blade']);
    });

    it('use at most one a round, on a board unit before a bench unit', () => {
      const { game, bot, me, itemsOf, onBench } = setup(2, { legolas: ['black-arrow', 'blade'], gandalf: ['orcrist', 'bow'] }, ['hama']);
      bot.plan(game);
      expect(onBench('gandalf')).toBe(true);
      expect(me.tongs).toBe(1);
      expect(itemsOf('legolas')).toEqual([]);
      expect(itemsOf('aragorn')).toEqual(['black-arrow', 'blade']);
      expect(itemsOf('gandalf')).toEqual(['orcrist', 'bow']);
    });

    it('do nothing without them', () => {
      const { game, bot, itemsOf } = setup(0, { legolas: ['black-arrow', 'blade'] });
      bot.plan(game);
      expect(itemsOf('legolas')).toEqual(['black-arrow', 'blade']);
    });
  });

  describe('guard the unit that would be prey', () => {
    // game-spec 11, Guarding the prey. The unit holding the most items would be the prey (design 4,
    // Hunters of the Ring). Only Tanks and Bruisers start in the front row by their template; with
    // eight Fighters and Skirmishers, the one that doesn't fit in the row behind, the weakest, does too.
    function setUp(opponent: readonly UnitId[], units: readonly UnitId[], carrier: UnitId) {
      const game = createGame({ seed: 6, players: 2 });
      skipTo(game, 2, 1);
      const me = playerOf(game, 0);
      me.returnEverything();
      playerOf(game, 1).returnEverything();
      me.level = units.length;
      me.gold = 0;
      // On the board from the start, in the back rows, so the bot doesn't sell one off its bench to buy.
      units.forEach((id, i) => field(game, 0, id, { col: i % 7, row: i < 7 ? 0 : 1 }, id === carrier ? { items: ['blade', 'bow'] } : {}));
      opponent.forEach((id, col) => field(game, 1, id, { col, row: 3 }));
      new Bot(0, 6).plan(game);
      const rows = boardRows(game, 0);
      expect(rows).toHaveLength(units.length);
      const prey = rows.find((b) => b.unit.unitId === carrier)!;
      const hexOf = (b: (typeof rows)[number]) => fromPlacement('A', boardPlace(game.state.players[0]!.board.indexOf(b.unit)));
      const guards = rows.filter((b) => b.row === 3 && distance(hexOf(b), hexOf(prey)) === 1);
      return { prey, guards };
    }
    const crowd = ['grishnakh', 'merry', 'theoden', 'gamling', 'bilbo', 'gollum', 'eomer', 'eowyn'] as const;

    it('behind a frontliner while another player has the Nazgûl trait active', () => {
      // Gamling, a Fighter, can't hold the front as prey.
      const { prey, guards } = setUp(['ringwraith', 'khamul'], crowd, 'gamling');
      expect(prey.row).toBe(2);
      expect(guards.length).toBeGreaterThan(0);
    });

    it('but not while nobody has it active', () => {
      expect(setUp(['ringwraith', 'sam'], crowd, 'gamling').prey.row).toBe(3);
    });

    it('but not a Tank or Bruiser, which holds the front itself', () => {
      expect(setUp(['ringwraith', 'khamul'], ['gimli', 'beregond', 'gamling', 'legolas'], 'gimli').prey.row).toBe(3);
    });

    it('counting the breeding pits’ stacks, which break a tie by max Health', () => {
      // Sharku (Isengard) and Gamling, 2-cost Fighters and Riders each holding two items, tie as the
      // prey; Gamling, the younger, is the weaker and the one in the front row, which acts first and
      // so is the prey until 5 stacks give Sharku, behind it, 75 more Health. The crest of Isengard
      // makes the trait active with Sharku alone. Without a guard, Gamling holds the front row.
      function gamlingRow(stacks: number) {
        const game = createGame({ seed: 6, players: 2 });
        skipTo(game, 2, 1);
        const me = playerOf(game, 0);
        me.returnEverything();
        playerOf(game, 1).returnEverything();
        const units = ['sharku', 'gamling', 'khamul', 'witch-king', 'aragorn', 'frodo', 'gollum', 'bilbo'] as const;
        me.level = units.length;
        me.gold = 0;
        me.gifts.push('pits-of-isengard');
        me.pitsStacks = stacks;
        units.forEach((id, i) => field(game, 0, id, { col: i % 7, row: i < 7 ? 0 : 1 }, i < 2 ? { items: ['blade', 'bow'] } : { star: 2 }));
        (['ringwraith', 'khamul'] as const).forEach((id, col) => field(game, 1, id, { col, row: 3 }));
        // Isengard valued as any other trait, so the stacks don't change the focus and the layout.
        new Bot(0, 6, { ...BOT, tasteWeight: 0, isengardEarly: [0], isengardPerStack: 0 }).plan(game);
        return boardRows(game, 0).find((b) => b.unit.unitId === 'gamling')!.row;
      }
      expect(gamlingRow(0)).toBe(2);
      expect(gamlingRow(5)).toBe(3);
    });
  });

  it('put a melee Captain in front of their attacker, and a ranged Captain behind their front line', () => {
    // game-spec 11, Board. Without focus traits to sway it, strength goes by cost: Legolas is the
    // attacker (the strongest unit not on a Tank, Caster or Support template), at the back. By the
    // template rows alone, Boromir, a melee Captain, would stand in the front row's third column,
    // whose file misses Legolas, and Faramir, a ranged Captain, in the back row's second, whose file
    // holds one frontliner (design 4, The file).
    const { game } = botsUntil(6, 2, 1, 2);
    const me = playerOf(game, 0);
    me.returnEverything();
    me.level = 6;
    me.gold = 0;
    const units = ['legolas', 'treebeard', 'dain', 'eowyn', 'boromir', 'faramir'] as const;
    units.forEach((id, slot) => field(game, 0, id, { bench: slot }));
    new Bot(0, 6, { ...BOT, want: { ...BOT.want, focusTrait: 0 } }).plan(game);
    const rows = boardRows(game, 0);
    expect(rows).toHaveLength(6);
    const board = game.state.players[0]!.board;
    const hexOf = (id: UnitId) => fromPlacement('A', boardPlace(board.findIndex((u) => u?.unitId === id)));
    const rowOf = (id: UnitId) => rows.find((b) => b.unit.unitId === id)!.row;
    expect([rowOf('boromir'), rowOf('treebeard'), rowOf('dain'), rowOf('eowyn'), rowOf('legolas'), rowOf('faramir')]).toEqual([3, 3, 3, 2, 0, 0]);
    expect(inFile(hexOf('boromir'), hexOf('legolas'))).toBe(true);
    // Faramir's file holds two of the front row, as many as a back-row file can.
    const frontliners = rows.filter((b) => b.row === 3).map((b) => b.unit.unitId);
    expect(frontliners.filter((id) => inFile(hexOf('faramir'), hexOf(id)))).toHaveLength(2);
  });

  describe('value Dwarf for the forge of Erebor', () => {
    // game-spec 11, Focus traits. With no taste, the focus is the traits with the most units: the
    // Guardians, then the Dwarves (Gimli, Dáin) against the Archers (Haldir, Pippin, Faramir), and
    // the early bonus for each Dwarf and the forge's heat decide between them.
    const tuning = { ...BOT, tasteWeight: 0, dwarfEarly: [0, 1, 0.5, 0], dwarfPerHeat: 0.3 };
    function focusAt(stage: number, dwarves: readonly UnitId[], heat = 0, archers = 3) {
      const game = createGame({ seed: 9, players: 2 });
      skipTo(game, stage, 1);
      const me = playerOf(game, 0);
      me.returnEverything();
      me.forgeHeat = heat;
      const units: UnitId[] = [...dwarves, 'beregond', 'hama', 'shagrat', ...(['haldir', 'pippin', 'faramir'] as const).slice(0, archers)];
      units.forEach((id, slot) => field(game, 0, id, { bench: slot }));
      const bot = new Bot(0, 9, tuning);
      bot.plan(game);
      return bot.focus;
    }

    it('more the earlier the bot can start it', () => {
      expect(focusAt(2, ['gimli', 'dain'])).toEqual(['guardian', 'dwarf']);
      expect(focusAt(4, ['gimli', 'dain'])).toEqual(['guardian', 'archer']);
    });

    it('and keep it for the heat in the forge', () => {
      // At stage 3 Gimli alone counts 1.5 against two Archers; 3 heat adds 0.9 and tips it.
      expect(focusAt(3, ['gimli'], 0, 2)).toEqual(['guardian', 'archer']);
      expect(focusAt(3, ['gimli'], 3, 2)).toEqual(['guardian', 'dwarf']);
    });
  });

  describe('value Isengard for the breeding pits', () => {
    // game-spec 11, Focus traits, as for the Dwarves above. With no taste, Isengard (Sharku, Gríma)
    // stands against the Guardians (Beregond, Háma, Shagrat) and the Archers (Haldir, Pippin, Faramir),
    // and the early bonus for each Isengard unit and the pits' stacks decide between them.
    const tuning = { ...BOT, tasteWeight: 0, isengardEarly: [0, 1, 0.5, 0], isengardPerStack: 0.3 };
    function focusAt(stage: number, isengard: readonly UnitId[], stacks = 0, archers = 3, numbers = tuning) {
      const game = createGame({ seed: 9, players: 2 });
      skipTo(game, stage, 1);
      const me = playerOf(game, 0);
      me.returnEverything();
      me.pitsStacks = stacks;
      const units: UnitId[] = [...isengard, 'beregond', 'hama', 'shagrat', ...(['haldir', 'pippin', 'faramir'] as const).slice(0, archers)];
      units.forEach((id, slot) => field(game, 0, id, { bench: slot }));
      const bot = new Bot(0, 9, numbers);
      bot.plan(game);
      return bot.focus;
    }

    it('more the earlier the bot can start it', () => {
      // At stage 2 Sharku and Gríma count 2 each, against 3 Guardians and 3 Archers; by stage 4, 1.
      expect(focusAt(2, ['sharku', 'grima'])).toEqual(['isengard', 'guardian']);
      expect(focusAt(4, ['sharku', 'grima'])).toEqual(['guardian', 'archer']);
    });

    it('and keep it for the stacks in the pits', () => {
      // At stage 3 Sharku alone counts 1.5 against two Archers; 3 stacks add 0.9 and tip it.
      expect(focusAt(3, ['sharku'], 0, 2)).toEqual(['guardian', 'archer']);
      expect(focusAt(3, ['sharku'], 3, 2)).toEqual(['guardian', 'isengard']);
    });

    it('but as any other trait with the numbers at 0', () => {
      const off = { ...tuning, isengardEarly: [0], isengardPerStack: 0 };
      expect(focusAt(2, ['sharku', 'grima'], 0, 3, off)).toEqual(['guardian', 'archer']);
      expect(focusAt(3, ['sharku'], 3, 2, off)).toEqual(['guardian', 'archer']);
    });
  });

  it('use items in whole games', () => {
    const { reports } = playBotGame(2);
    const last = reports.at(-1)!;
    expect(last.fights.some((f) => f.input.teams.A.some((u) => u.items.length > 0))).toBe(true);
  });

  it('keep bench slots free', () => {
    const { game, bots } = botsUntil(7, 3, 2);
    for (const bot of bots) bot.plan(game);
    for (const p of game.state.players) {
      if (p.placement === null) expect(p.bench.filter((u) => u === null).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('pick the Council option that completes a merge', () => {
    const game = createGame({ seed: 8, players: 2 });
    skipTo(game, 2, 4);
    playerOf(game, 0).returnEverything();
    const option = game.state.council!.options[4]!;
    const me = playerOf(game, 0);
    const pool = poolOf(game);
    for (const slot of [0, 1]) {
      pool.take(option.unitId);
      me.bench[slot] = { id: 600 + slot, unitId: option.unitId, star: 1, items: [] };
    }
    // Make sure no earlier option is the same unit, so the choice is clear.
    const firstSame = game.state.council!.options.findIndex((o) => o.unitId === option.unitId);
    new Bot(0, 8).pick(game);
    expect(game.state.council!.options[firstSame]!.pickedBy).toBe(0);
    expect(me.bench.find((u) => u?.unitId === option.unitId)!.star).toBe(2);
    expect(UNITS[option.unitId]).toBeDefined();
  });

  it('play a whole game in well under 2 seconds', () => {
    const start = Date.now();
    for (let seed = 10; seed < 13; seed++) playBotGame(seed);
    expect((Date.now() - start) / 3).toBeLessThan(2000);
  });
});
